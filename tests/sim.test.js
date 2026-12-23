/* Forge infinie — tests de la simulation (node tests/sim.test.js, sans dépendance) */
const assert = require('assert'), fs = require('fs'), path = require('path');
const H = require('./harness');
const G = H.load();
const T = [];
const test = (n, f) => T.push([n, f]);

/* ---------- aides ---------- */
const ticks = n => { for (let i = 0; i < n; i++) G.tick(); };
/* petite carte plate, sans vagues, ressources à volonté, joueur au centre */
function flat(o = {}) {
  G.newWorld(G.newRun({ seed: o.seed || 'test' }), Object.assign({ N: 52, flat: true, nests: 0, noWaves: true, patches: [{ o: 0, x: 8, y: 8, R: 2.6 }] }, o));
  const W = G.W; W.inv.fill(9999); W.allPow = 1; W.pdirty = 1; W.player.reach = o.reach || 999; return W;
}
const B = G.B, at = (x, y) => G.at(x, y);
function belt(x, y, d) { const b = G.addB('belt', x, y, d); return b; }
function line(x0, y0, d, n) { const out = []; for (let k = 0; k < n; k++) out.push(belt(x0 + G.DX[d] * k, y0 + G.DY[d] * k, d)); return out; }
function countItems(W) { let n = 0; for (const b of W.list) { if (b.it) n += b.it.length; if (b.ln) for (const l of b.ln) n += l.length; if (b.in) { for (const i in b.in) n += b.in[i]; n += b.o; } if (b.c) n += b.n; if (b.k === 'arm' && b.h >= 0) n++; } return n; }
function gridOk(W) {
  const bad = [];
  for (const b of W.list) for (let j = 0; j < b.s; j++) for (let i = 0; i < b.s; i++) if (W.grid[(b.y + j) * W.N + b.x + i] !== b) bad.push(b.k + '@' + b.x + ',' + b.y);
  const set = new Set(W.list); for (const g of W.grid) if (g && (g.dead || !set.has(g))) bad.push('fantôme ' + g.k);
  return bad;
}
function orderOk(W) { for (const b of W.list) for (const a of b.ln || (b.it ? [b.it] : [])) for (let j = 0; j < a.length; j++) { if (!(a[j].p >= 0 && a[j].p <= 1.0001)) return `p hors bornes ${a[j].p} sur ${b.k}`; if (j && a[j].p > a[j - 1].p + 1e-9) return `ordre cassé sur ${b.k}@${b.x},${b.y}`; } return ''; }
const snapPos = bs => bs.map(b => b.it.map(i => i.p.toFixed(3)).join(',')).join('|');

/* ---------- convoyeurs ---------- */
test('beltResumesAfterBlock (machine pleine puis vidée)', () => {
  const W = flat(); const s = G.addB('smelt', 20, 10); const L = line(10, 10, 0, 10);
  for (let k = 0; k < 30 * 25; k++) { G.tick(); G.accept(L[0], 0, 0, 0); } /* la fonderie n'a pas de sortie : elle se remplit, la ligne s'arrête */
  assert.ok(s.o >= 4, 'fonderie pleine'); const stuck = snapPos(L); ticks(60); assert.strictEqual(snapPos(L), stuck, 'ligne arrêtée');
  /* on relie la sortie au noyau : tout doit repartir */
  const p = G.planBelt(s.x, s.y, W.core.x + 1, W.core.y + 1); assert.ok(p, 'tracé vers le noyau'); assert.ok(G.buildBelt(p), 'construit: ' + W.why);
  const before = W.made[G.PLA]; ticks(30 * 30);
  assert.ok(W.made[G.PLA] > before + 5, 'plaques livrées après déblocage');
  assert.ok(L.every(b => b.it.length === 0), 'ligne vidée : ' + snapPos(L));
});
test('beltResumesAfterBlock (coffre plein puis vidé, tourelle en bout)', () => {
  const W = flat(); const ch = G.addB('chest', 20, 12); const L = line(10, 12, 0, 10); ch.c[0] = 200; ch.n = 200;
  for (let k = 0; k < 20; k++) for (let q = 0; q < 3; q++) { G.accept(L[0], 0, 0, 0); ticks(8); }
  const n0 = countItems(W); ticks(300); assert.strictEqual(countItems(W), n0, 'rien ne se perd'); assert.ok(L[9].it.length > 0 && L[9].it[0].p === 1, 'bloqué en bout');
  ch.c[0] = 0; ch.n = 0; ticks(30 * 10); assert.ok(L.every(b => b.it.length === 0), 'reparti dans le coffre'); assert.strictEqual(ch.n, n0 - 200, 'tout est dans le coffre');
});
test('drillDoesNotPoisonMachineLine (ligne bloquée par un minerai refusé)', () => {
  /* une ligne de cuivre vers un assembleur passe le long d'une foreuse de fer : le fer ne doit pas s'y glisser */
  const W = flat({ patches: [{ o: 0, x: 15, y: 9, R: 2.4 }] }); const as = G.addB('assem', 24, 12); const ch = G.addB('chest', 8, 12); ch.c[1] = 200; ch.n = 200;
  const arm = G.addB('arm', 9, 12, 0); const L = line(10, 12, 0, 14); const d = G.addB('drill', 14, 10); assert.strictEqual(d.ore, 0);
  ticks(30 * 60); const iron = L.reduce((n, b) => n + b.it.filter(t => t.i === 0).length, 0);
  assert.strictEqual(iron, 0, 'pas de fer sur la ligne de l’assembleur'); assert.ok(as.in[1] > 0, 'le cuivre arrive');
  /* la même foreuse peut toujours longer une ligne qui va au noyau */
  const W2 = flat({ patches: [{ o: 0, x: 15, y: 20, R: 2.4 }] }); const d2 = G.addB('drill', 14, 21); const p = G.planBelt(14, 23, W2.core.x + 1, W2.core.y + 1); assert.ok(p && G.buildBelt(p)); ticks(30 * 20); assert.ok(W2.made[0] > 3, 'fer livré au noyau par la ligne longée');
});
test('blockedLineDiagnosed', () => {
  const W = flat(); const as = G.addB('assem', 24, 12); const L = line(18, 12, 0, 6); L[0].it.push({ i: 2, p: .5, e: 0, v: 0 }); ticks(200);
  const d = G.diagnose().find(x => /bloquée/.test(x.t)); assert.ok(d, 'diagnostic présent'); assert.strictEqual(d.b, L[5]);
});
test('rebuildGhostsNoOverlap (cause des convoyeurs bloqués)', () => {
  const W = flat(); const s = G.build('smelt', 30, 30, 0); G.hurt(s, 1e9); assert.strictEqual(W.ghosts.length, 1);
  G.build('belt', 31, 31, 0); assert.strictEqual(G.rebuildGhosts(), 0, 'la fonderie ne doit pas écraser le convoyeur'); assert.deepStrictEqual(gridOk(W), []);
  const s2 = G.build('smelt', 30, 20, 0); G.sell(s2); G.build('belt', 31, 20, 0); W.undo.pop(); G.undo(); assert.deepStrictEqual(gridOk(W), [], 'annuler ne superpose rien');
});
test('noItemDupOrLoss (boucle fermée, 600 pas)', () => {
  const W = flat(); const ring = [...line(10, 10, 0, 4), ...line(14, 10, 1, 3), ...line(14, 13, 2, 4), ...line(10, 13, 3, 3)];
  for (const b of ring) { b.it.push({ i: 0, p: .9, e: b.d, v: 0 }, { i: 1, p: .4, e: b.d, v: 0 }); }
  const n0 = countItems(W), p0 = snapPos(ring); ticks(600); assert.strictEqual(countItems(W), n0); assert.notStrictEqual(snapPos(ring), p0, 'ça bouge'); assert.strictEqual(orderOk(W), '');
});
test('loopFedFromSideNeverFreezes', () => {
  const W = flat(); const ring = [...line(10, 10, 0, 3), ...line(13, 10, 1, 3), ...line(13, 13, 2, 3), ...line(10, 13, 3, 3)];
  let fed = 0; for (let k = 0; k < 30 * 120; k++) { G.tick(); if (G.accept(ring[1], 0, 1, 0)) fed++; }
  assert.strictEqual(countItems(W), fed, 'objets conservés'); const p = snapPos(ring); ticks(30); assert.notStrictEqual(snapPos(ring), p, 'la boucle pleine tourne encore'); assert.strictEqual(orderOk(W), '');
});
test('headOnBeltsNoFreeze', () => {
  const W = flat(); const a = line(10, 20, 0, 5), b = line(19, 20, 2, 5); const c = G.planBelt(8, 8, W.core.x + 1, W.core.y + 1);
  for (let k = 0; k < 30 * 20; k++) { G.tick(); G.accept(a[0], 2, 0, 0); G.accept(b[0], 3, 2, 0); }
  const n = countItems(W); ticks(300); assert.strictEqual(countItems(W), n, 'conservé'); assert.strictEqual(orderOk(W), '');
  const d = G.build('drill', 6, 6, 0); assert.ok(d); const p = G.planBelt(d.x, d.y, W.core.x + 1, W.core.y + 1); assert.ok(G.buildBelt(p)); const m = W.made[0]; ticks(30 * 20); assert.ok(W.made[0] > m, 'le reste de l’usine tourne');
});
test('splitterAllBlockedNoLoss', () => {
  const W = flat(); const L = line(10, 20, 0, 3); const sp = G.addB('split', 13, 20, 0);
  const o1 = belt(14, 20, 2), o2 = belt(13, 21, 3), o3 = belt(13, 19, 1); /* les trois sorties pointent vers le répartiteur : bloquées */
  for (let k = 0; k < 30 * 15; k++) { G.tick(); G.accept(L[0], 0, 0, 0); }
  const n = countItems(W); ticks(300); assert.strictEqual(countItems(W), n, 'conservé'); assert.ok(sp.it.length > 0);
  G.sell(o1); const out = line(14, 20, 0, 3); ticks(30 * 5); assert.ok(out.some(b => b.it.length), 'reparti par la sortie ouverte'); assert.strictEqual(orderOk(W), '');
});
test('tunnelAndCrossKeepFlowing', () => {
  const W = flat(); const d = G.build('drill', 6, 6, 0); const wall = []; for (let y = 2; y < 16; y++) wall.push(G.addB('wall', 15, y, 0));
  const p = G.planBelt(d.x, d.y, W.core.x + 1, W.core.y + 1); assert.ok(p && G.buildBelt(p), 'tracé'); const p2 = G.planBelt(4, 12, 22, 12); if (p2) G.buildBelt(p2);
  ticks(30 * 40); assert.ok(W.made[0] > 10, 'le fer arrive : ' + W.made[0]); assert.deepStrictEqual(gridOk(W), []);
});
test('sellRefundsContents', () => {
  const W = flat(); const L = line(10, 10, 0, 3); L[0].it.push({ i: 1, p: .5, e: 0, v: 0 }); const c0 = W.inv[1]; G.sell(L[0]); assert.strictEqual(W.inv[1], c0 + 1);
});
test('saveLoadRoundTrip (v2)', () => {
  const W = flat({ N: 160, flat: false, patches: undefined, nests: undefined, noWaves: false });
  const d = G.build('drill', ...nearOre(W)); assert.ok(d, 'foreuse'); const p = G.planBelt(d.x, d.y, W.core.x + 1, W.core.y + 1); assert.ok(p && G.buildBelt(p), 'ligne ' + W.why);
  const ch = G.build('chest', W.core.x - 2, W.core.y - 2, 0); ch.c[3] = 7; ch.n = 7; G.build('pole', W.core.x + 7, W.core.y, 0); ticks(30 * 20);
  W.player.x += 2.25; const s = JSON.parse(JSON.stringify(G.saveState())); assert.strictEqual(s.v, 2); assert.strictEqual(s.N, 160);
  const n = G.W.list.length, items = countItems(G.W); G.loadState(s); const V = G.W;
  assert.strictEqual(V.N, 160); assert.strictEqual(V.list.length, n); assert.ok(Math.abs(countItems(V) - items) <= 2, 'objets ' + countItems(V) + ' / ' + items);
  assert.strictEqual(V.list.find(b => b.k === 'chest').c[3], 7); assert.ok(Math.abs(V.player.x - W.player.x) < .01, 'joueur'); assert.ok(V.reveal.some(v => v)); ticks(300); assert.deepStrictEqual(gridOk(V), []);
});
function nearOre(W) { let best = null; for (let y = 0; y < W.N - 1; y++) for (let x = 0; x < W.N - 1; x++) { const i = G.drillInfo(x, y); if (i.ore !== 0 || i.cnt < 3 || G.whyNot('drill', x, y)) continue; const d = Math.hypot(x - W.core.x, y - W.core.y); if (!best || d < best[2]) best = [x, y, d]; } return [best[0], best[1]]; }
test('v1SaveLoads', () => {
  const s = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'v1-save.json'), 'utf8')); assert.strictEqual(s.v, 1);
  G.loadState(s); const W = G.W; assert.strictEqual(W.N, 52); assert.strictEqual(W.list.length, s.L.length + 1, 'tous les bâtiments reviennent'); assert.strictEqual(W.inv.length, G.NI);
  assert.ok(W.list.every(b => !b.np), 'ancienne partie : énergie partout'); const m = W.made[0]; ticks(30 * 30); assert.ok(W.made[0] > m, 'l’usine tourne'); assert.deepStrictEqual(gridOk(W), []);
  /* objet v1 minimal ou abîmé : pas d'exception */
  G.loadState({ v: 1, run: { mode: 'exp', lvl: 1, seed: 'X', perks: { inconnu: 2 } }, biome: 'plaines', inv: [5], L: [['belt', 30, 30, 0, 1, 40, null], ['truc', 1, 1], null], core: 900 });
  assert.strictEqual(G.W.list.length, 2); ticks(10);
  /* et une sauvegarde v2 fraîche se recharge */
  G.newWorld(G.newRun({ seed: 'Z' })); G.loadState(JSON.parse(JSON.stringify(G.saveState()))); ticks(10);
});

/* ---------- personnage ---------- */
test('playerDiesRespawns', () => {
  const W = flat({ noWaves: true }); const p = W.player; assert.ok(p && p.hp === 250);
  p.x = 10.5; p.y = 40.5; const f = G.spawnFoe('so', { x: 12, y: 40 }); f.x = 12; f.y = 40.5; f.hp = f.mhp = 1e6;
  let t = 0; while (!p.dead && t++ < 30 * 120) G.tick(); assert.ok(p.dead, 'tué par l’ennemi proche'); assert.ok(p.respawn > 0);
  assert.strictEqual(G.whyNot('belt', 20, 20), 'Personnage à terre'); f.dead = 1; W.foes = []; ticks(30 * 5 + 5);
  assert.ok(!p.dead, 'réapparu'); assert.strictEqual(p.hp, p.hpMax); assert.ok(isFinite(p.x) && isFinite(p.y)); assert.ok(Math.hypot(p.x - W.core.x - 2, p.y - W.core.y - 2) < 12, 'près du noyau');
  p.hp = 100; p.hitT = W.t; ticks(30 * 4); assert.strictEqual(Math.round(p.hp), 100, 'pas de régénération avant 5 s'); ticks(30 * 3); assert.ok(p.hp > 110, 'régénération');
});
test('playerMoveCollidesAndReach', () => {
  const W = flat({ reach: 10 }); const p = W.player; p.x = 20.5; p.y = 40.5; G.addB('wall', 22, 40, 0);
  for (let k = 0; k < 30; k++) G.playerMove(1, 0, 1 / 30); assert.ok(p.x < 22 - .29, 'le mur bloque : ' + p.x);
  for (let k = 0; k < 30; k++) G.playerMove(0, -1, 1 / 30); assert.ok(p.y < 40 && p.y > 34, 'avance vers le haut (≈5 cases/s) : ' + p.y);
  p.x = 10.5; p.y = 40.5; assert.strictEqual(G.whyNot('wall', 30, 40), 'Trop loin'); assert.strictEqual(G.whyNot('wall', 15, 40), ''); assert.ok(!G.inReach(30, 40));
  assert.strictEqual(G.mineHand(8, 8), -1, 'minage hors de portée refusé'); p.x = 8.5; p.y = 10.5; const n = W.inv[0]; assert.strictEqual(G.playerAct(8, 8), 0); assert.strictEqual(W.inv[0], n + 1);
  assert.strictEqual(G.playerAct(8, 8), -1, 'cadence de minage'); ticks(10); assert.strictEqual(G.playerAct(8, 8), 0);
  p.x = 12.5; p.y = 40.5; G.build('smelt', 12, 40, 0); assert.ok(G.walk(Math.floor(p.x), Math.floor(p.y)), 'poussé hors de la fonderie');
  const pl = G.planBelt(30, 10, 31, 30); assert.ok(pl); assert.strictEqual(G.buildBelt(pl), false); assert.strictEqual(W.why, 'Trop loin');
  assert.ok(G.craft(G.PLA)); ticks(50); assert.strictEqual(W.player.cq.length, 0, 'fabriqué');
});
test('fogReveal', () => {
  G.newWorld(G.newRun({ seed: 'fog' })); const W = G.W, p = W.player, N = W.N; assert.strictEqual(W.reveal.length, N * N);
  assert.strictEqual(W.reveal[Math.floor(p.y) * N + Math.floor(p.x)], 1); assert.strictEqual(W.reveal[5 * N + 5], 0, 'coin caché');
  const n0 = W.revN; for (let k = 0; k < 90; k++) G.playerMove(1, 0, 1 / 30); if (p.x > W.core.x + 8) assert.ok(W.revN > n0);
});

/* ---------- nouveaux bâtiments ---------- */
test('armMovesItem', () => {
  const W = flat(); const L = line(10, 30, 0, 3); const arm = G.addB('arm', 13, 30, 0); const ch = G.addB('chest', 14, 30, 0);
  for (let k = 0; k < 5; k++) { G.accept(L[0], 1, 0, 0); ticks(12); } ticks(30 * 8); assert.strictEqual(ch.c[1], 5, 'tapis → bras → coffre'); assert.strictEqual(countItems(W), 5);
  /* coffre → bras → fonderie (le bras ne prend que ce que la fonderie accepte) */
  ch.c[0] = 6; ch.n += 6; const a2 = G.addB('arm', 14, 31, 1); const s = G.addB('smelt', 14, 32, 0); ticks(30 * 8); assert.ok(s.in[0] + (s.on ? 2 : 0) + s.o * 2 >= 6, 'la fonderie a reçu le fer'); assert.strictEqual(ch.c[1], 5, 'le cuivre reste');
  /* noyau → bras → tourelle, sans filtre : munitions */
  const c = W.core; const g = G.addB('gun', c.x + 6, c.y, 0); g.am = 0; W.inv[G.MUN] = 3; const a3 = G.addB('arm', c.x + 4, c.y, 0); G.addB('belt', c.x + 5, c.y, 0); /* sortie sur un tapis vers la tourelle */
  ticks(30 * 6); assert.ok(g.am >= 10 || W.inv[G.MUN] < 3, 'munitions passées');
  const rate = (() => { const W2 = flat(); const src = G.addB('chest', 10, 10); src.c[0] = 200; src.n = 200; const a = G.addB('arm', 11, 10, 0); const dst = G.addB('chest', 12, 10); ticks(30 * 10); return dst.n / 10; })();
  assert.ok(rate > 1 && rate < 1.4, 'environ 1,2 par seconde : ' + rate);
});
test('poleRange', () => {
  const W = flat({ N: 80 }); W.allPow = 0; W.pdirty = 1; W.t = 10; const c = W.core; const far = G.addB('smelt', c.x + 20, c.y, 0); const near = G.addB('smelt', c.x + 7, c.y, 0); G.tick();
  assert.strictEqual(near.np, 0, 'à 8 cases du noyau : alimentée'); assert.strictEqual(far.np, 1, 'trop loin : hors réseau'); assert.strictEqual(far.st, 3);
  const p1 = G.addB('pole', c.x + 10, c.y, 0); G.tick(); assert.strictEqual(p1.net, 1); assert.strictEqual(far.np, 1, 'un poteau ne suffit pas');
  const p2 = G.addB('pole', c.x + 17, c.y, 0); G.tick(); assert.strictEqual(p2.net, 1, 'chaîne de poteaux'); assert.strictEqual(far.np, 0, 'alimentée par la chaîne');
  assert.ok(W.wires.length >= 2); G.sell(p1); G.tick(); assert.strictEqual(far.np, 1, 'chaîne coupée'); assert.strictEqual(p2.net, 0);
  const sol = G.addB('solar', c.x + 30, c.y + 10, 0); G.tick(); assert.strictEqual(sol.np, 1); ticks(30 * 4); assert.ok(W.pgen <= G.CORE_POWER + 1e-6, 'un panneau hors réseau ne compte pas');
  assert.ok(G.diagnose().some(d => /réseau électrique/.test(d.t)), 'diagnostic poteaux');
});
test('gunAmmo', () => {
  const W = flat(); const c = W.core; const g = G.addB('gun', c.x + 6, c.y + 6, 0); W.inv[G.MUN] = 0; g.am = 0;
  const f = G.spawnFoe('ta', { x: c.x + 9, y: c.y + 6 }); f.x = c.x + 9.5; f.y = c.y + 6.5; f.hp = f.mhp = 1e6; W.player.x = 2; W.player.y = 2; const shots = () => W.fx.filter(e => e.t === 'gun').length;
  const hold = n => { for (let k = 0; k < n; k++) { f.x = c.x + 9.5; f.y = c.y + 6.5; G.tick(); } };
  W.fx = []; hold(180); const slow = W.fx.filter(e => e.t === 'gun' && Math.abs(e.x - g.x - .5) < .01).length; W.inv[G.MUN] = 5; hold(45); W.fx = []; hold(180); const fast = W.fx.filter(e => e.t === 'gun' && Math.abs(e.x - g.x - .5) < .01).length;
  assert.ok(slow >= 1, 'tire encore sans munitions'); assert.ok(fast >= slow * 2, `plus vite avec munitions (${slow} → ${fast})`);
  assert.ok(G.diagnose !== undefined);
});

/* ---------- robustesse : opérations au hasard, la grille reste cohérente ---------- */
test('fuzzGridAndItems', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const W = flat({ seed: 'fz' + seed, patches: [{ o: 0, x: 8, y: 8, R: 2.6 }, { o: 1, x: 40, y: 40, R: 2.6 }] }); W.player.reach = 999;
    let r = seed * 7919; const rnd = n => { r = (r * 16807) % 2147483647; return r % n; };
    const kinds = ['belt', 'belt', 'belt', 'split', 'sort', 'smelt', 'drill', 'wall', 'arm', 'chest', 'pole', 'gun', 'assem', 'munit'];
    for (let step = 0; step < 900; step++) {
      const op = rnd(10), x = 2 + rnd(46), y = 2 + rnd(46);
      if (op < 4) G.build(kinds[rnd(kinds.length)], x, y, rnd(4));
      else if (op < 6) { const p = G.planBelt(x, y, 2 + rnd(46), 2 + rnd(46)); if (p) G.buildBelt(p, rnd(4)); }
      else if (op === 6) { const b = at(x, y); if (b) G.sell(b); }
      else if (op === 7) G.undo();
      else if (op === 8) { const b = W.list[rnd(W.list.length)]; if (b && b.k !== 'core') G.hurt(b, 1e9); }
      else G.rebuildGhosts();
      for (const b of W.list) if (b.it && b.it.length < 3 && rnd(4) === 0) G.accept(b, rnd(4), b.d, 0);
      ticks(3);
      const g = gridOk(W); if (g.length) assert.fail(`graine ${seed}, pas ${step}, op ${op} : ${g.slice(0, 3)}`);
      const o = orderOk(W); if (o) assert.fail(`graine ${seed}, pas ${step} : ${o}`);
    }
    const s = JSON.parse(JSON.stringify(G.saveState())); G.loadState(s); assert.deepStrictEqual(gridOk(G.W), []);
  }
});

/* ---------- leçons ---------- */
test('lessonsStillStart', () => {
  for (let i = 0; i < G.LESSONS.length; i++) { G.startLesson(i); const W = G.W; assert.strictEqual(W.N, 24); assert.ok(W.allPow); ticks(30 * 5); assert.ok(W.list.every(b => !b.np)); assert.strictEqual(G.whyNot('belt', 0, 0) === 'Trop loin', false); }
});

/* ---------- performance ---------- */
test('tickPerfMidFactory', () => {
  const bot = require('./bot'); const r = bot.play({ lvl: 3, seed: 'PERF-1', maxT: 60 * 12, quiet: true, G });
  const W = G.W; const n = W.list.length; const t0 = process.hrtime.bigint(); ticks(600); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 600;
  console.log(`      ${n} bâtiments, ${W.foes.length} ennemis : ${ms.toFixed(3)} ms par pas`); assert.ok(ms < 2, 'moins de 2 ms par pas : ' + ms);
});

/* ---------- élites, colosses, modes, campagne, plans ---------- */
test('eliteTraits (blindé, scindeur, kamikaze, régénérant, véloce)', () => {
  const W = flat(); W.wave = 3; const nest = { x: 30, y: 30 };
  const a = G.spawnFoe('so', nest, 0, 'blinde'), n = G.spawnFoe('so', nest, 0, '');
  assert.ok(Math.abs(a.mhp / n.mhp - G.ELITES.blinde.hp) < 1e-6, 'PV de l’élite');
  const h0 = a.hp; G.hitFoe(a, 20); assert.ok(Math.abs(h0 - a.hp - 10) < 1e-6, 'balle divisée par deux'); G.hitFoe(a, 20, 1); assert.ok(Math.abs(h0 - a.hp - 30) < 1e-6, 'laser entier');
  const sc = G.spawnFoe('so', nest, 0, 'scinde'), c0 = W.foes.length; G.hitFoe(sc, 1e6); assert.strictEqual(W.foes.length, c0 + 3, 'trois petits'); assert.ok(W.foes.slice(-3).every(f => f.role === 'sw' && f.hp > 0));
  const wl = G.addB('wall', 40, 40), ex = G.spawnFoe('sw', nest, 0, 'explo'); ex.x = 40.5; ex.y = 41.6; const hw = wl.hp; G.hitFoe(ex, 1e6); assert.ok(wl.hp < hw, 'le mur encaisse l’explosion');
  const rg = G.spawnFoe('so', nest, 0, 'regen'); rg.x = rg.y = 2; rg.hp = rg.mhp / 2; rg.lh = W.t - 5; G.set('W', W); ticks(30); assert.ok(rg.dead || rg.hp > rg.mhp / 2, 'se soigne');
  assert.strictEqual(W.eliteK, 2, 'élites tuées comptées');
});
test('bossWaveAndElitesInWaves', () => {
  G.newWorld(G.newRun({ seed: 'BOSS', lvl: 3 })); const W = G.W; W.wave = 9; G.callWave();
  assert.ok(W.spawnQ.some(q => q.boss === 2), 'vague 10 : colosse'); assert.ok(W.spawnQ.some(q => q.el), 'des élites à la vague 10');
  for (let i = 0; i < 30 * 8; i++) G.stepFoes(G.DT); const bo = W.foes.find(f => f.role === 'boss'); assert.ok(bo, 'colosse sur la carte');
  assert.ok(bo.mhp < G.ROLES.boss.hp * 2, 'PV réduits pour un colosse de vague');
  const s = JSON.parse(JSON.stringify(G.saveState())); G.loadState(s); assert.ok(G.W.foes.some(f => f.el), 'traits gardés dans la sauvegarde');
});
test('sandboxAndSurvivalRules', () => {
  G.newWorld(G.newRun({ seed: 'SB', sb: 1 })); let W = G.W; assert.ok(W.sb && W.noWaves, 'bac à sable sans vagues'); assert.ok(G.unlocked('react') && G.unlocked('tesla'), 'tout débloqué');
  W.inv[0] = 3; ticks(40); assert.ok(W.inv[0] >= 5000, 'stock rechargé');
  G.newWorld(G.newRun({ seed: 'SB2', sb: 1, waves: 1 })); assert.ok(!G.W.noWaves, 'bac à sable avec vagues');
  G.newWorld(G.newRun({ seed: 'SV', surv: 1 })); W = G.W; assert.strictEqual(W.nextWave, G.SURV.first); W.inv.fill(99999); W.stage = 4; assert.ok(G.doStage()); assert.strictEqual(W.launch, -1, 'pas de lancement en survie');
  W.wave = 30; assert.ok(G.waveGap() <= G.SURV.gap - 30 * G.SURV.shrink + 1e-9 || G.waveGap() === G.SURV.gapMin, 'vagues de plus en plus serrées');
  const s = JSON.parse(JSON.stringify(G.saveState())); G.loadState(s); assert.ok(G.W.surv, 'règle gardée par la sauvegarde');
});
test('campaignGoals', () => {
  for (const c of G.CAMPAIGN) { G.newWorld(G.newRun({ mode: 'camp', camp: c.id, seed: c.seed, lvl: c.lvl })); assert.strictEqual(G.W.biome, c.biome, c.id + ' biome'); assert.ok(G.W.goal, c.id + ' objectif'); }
  G.newWorld(G.newRun({ mode: 'camp', camp: 'c1', seed: 'CAMP-AUBE' })); let W = G.W; assert.ok(W.noWaves, 'mission 1 sans vagues'); W.made[G.PLA] = 59; G.tick(); assert.strictEqual(W.over, 0); W.made[G.PLA] = 60; G.tick(); assert.strictEqual(W.over, 1, 'objectif atteint');
  G.newWorld(G.newRun({ mode: 'camp', camp: 'c6', seed: 'CAMP-FOSSE', lvl: 2 })); W = G.W; assert.ok(!G.unlocked('solar'), 'solaire interdit'); assert.strictEqual(G.whyNot('solar', 5, 5), 'Pas encore débloqué');
  G.newWorld(G.newRun({ mode: 'camp', camp: 'c2', seed: 'CAMP-DEFILE' })); W = G.W; W.wave = 8; W.foes.length = 0; W.spawnQ.length = 0; assert.strictEqual(G.goalVal(), 8); G.tick(); assert.strictEqual(W.over, 1, 'huit vagues repoussées');
});
test('blueprintCopyPasteRotateUndo', () => {
  const W = flat(); W.stage = 5; W.ore.fill(0); const dr = G.addB('drill', 8, 8), L = line(10, 8, 0, 4), sp = G.addB('split', 14, 8, 0), so = G.addB('sort', 15, 10, 1); so.f = 2; sp.out = 1 | 2; L[0].fr = 4;
  const bp = G.copyBP(8, 8, 15, 10); assert.ok(bp && bp.L.length === 7, 'sept bâtiments copiés : ' + (bp && bp.L.length)); assert.strictEqual(bp.w, 8); assert.strictEqual(bp.h, 3);
  const inv0 = W.inv.slice(), n0 = W.list.length; const r = G.pasteBP(bp, 8, 20); assert.strictEqual(r.n, 7, 'tout collé'); assert.strictEqual(W.list.length, n0 + 7);
  const so2 = at(15, 22); assert.ok(so2 && so2.k === 'sort' && so2.f === 2 && so2.d === 1, 'réglages du trieur'); assert.strictEqual(at(14, 20).out, 3, 'sorties du répartiteur'); assert.strictEqual(at(10, 20).fr, 4, 'entrée latérale');
  assert.ok(G.undo(), 'annuler'); assert.strictEqual(W.list.length, n0, 'collage annulé d’un coup'); assert.deepStrictEqual(W.inv, inv0, 'remboursé');
  const rb = G.rotBP(bp); assert.strictEqual(rb.w, 3); assert.strictEqual(rb.h, 8); const r2 = G.pasteBP(rb, 30, 20); assert.strictEqual(r2.n, 7, 'collé tourné');
  assert.ok(at(32, 20) && at(32, 20).k === 'drill' && at(32, 20).x === 31, 'foreuse tournée en place'); assert.strictEqual(at(32, 22).d, 1, 'convoyeur tourné vers le bas'); assert.strictEqual(at(32, 22).fr, 8, 'entrée tournée');
  const r3 = G.pasteBP(rb, 30, 20); assert.strictEqual(r3.n, 0); assert.strictEqual(r3.miss, 7, 'cases occupées sautées'); assert.deepStrictEqual(gridOk(W), []);
  W.player.reach = 10; W.player.x = 5; W.player.y = 45; const r4 = G.pasteBP(bp, 40, 2); assert.ok(r4.far > 0 && r4.n === 0, 'trop loin');
  assert.strictEqual(G.pasteBP({ L: [['__proto__', 0, 0, 0]] }, 3, 3).n, 0, 'entrée invalide ignorée');
});

/* ---------- lancement ---------- */
let ok = 0; const only = process.argv[2];
for (const [n, f] of T) {
  if (only && !n.includes(only)) continue;
  try { f(); ok++; console.log('  ok  ' + n); } catch (e) { console.log('  ÉCHEC  ' + n + '\n        ' + (e.stack || e).toString().split('\n').slice(0, 3).join('\n        ')); process.exitCode = 1; }
}
console.log(`${ok}/${only ? T.filter(t => t[0].includes(only)).length : T.length} tests réussis`);
