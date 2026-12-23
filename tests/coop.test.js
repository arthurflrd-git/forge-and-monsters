/* Forge & Monster's — tests du coop (node tests/coop.test.js, sans dépendance, sans PeerJS)
   Un hôte et deux invités, chacun dans sa propre copie des scripts (H.load), reliés par un faux réseau en mémoire :
   chaque message passe par JSON.stringify / JSON.parse, comme sur le vrai canal. */
const assert = require('assert');
const H = require('./harness');
const T = []; const test = (n, f) => T.push([n, f]);

/* ---------- faux réseau ---------- */
function mkNet() {
  const q = [], guests = {}; let host = null; const stats = { msgs: 0, bytes: 0, snapBytes: 0 };
  const put = (to, uid, m, drop) => { const s = JSON.stringify(m); stats.msgs++; stats.bytes += s.length; if (m.t === 'snap') stats.snapBytes = Math.max(stats.snapBytes, s.length); q.push([to, uid, s]); };
  const N = {
    stats, guests,
    hostNet: { sendTo: (uid, m, d) => { if (guests[uid] && guests[uid].up) put('g', uid, m, d); }, broadcast: (m, d) => { for (const u in guests) if (guests[u].up) put('g', u, m, d); }, sendInput() { }, leave() { } },
    setHost(G) { host = G; },
    addGuest(G, prof) {
      const g = guests[prof.uid] = { G, prof, up: true };
      const net = { sendInput: m => { if (g.up) put('h', prof.uid, m); }, leave() { g.up = false; host && host.coopLeave(prof.uid); } };
      G.coopGuest(net, prof); const why = host.coopJoin(prof.uid, prof); assert.strictEqual(why, '', 'accepté : ' + why); return g;
    },
    pump(max = 1e5) { let n = 0; while (q.length && n++ < max) { const [to, uid, s] = q.shift(); const m = JSON.parse(s); if (to === 'h') host.coopInput(uid, m); else if (guests[uid] && guests[uid].up) guests[uid].G.coopMsg(m); } return n; }
  };
  return N;
}
const P_H = { uid: 'uHOST', name: 'Hôte', col: '#ff8a3d' }, P_A = { uid: 'uKIKI', name: 'Kiki', col: '#4fb8ff' }, P_B = { uid: 'uLULU', name: 'Lulu', col: '#4fb8ff' };
/* une partie : l'hôte crée le monde, lance, deux invités arrivent */
function party(o = {}) {
  const net = mkNet(), h = H.load({ coop: true, tuto: false });
  h.coopHost(net.hostNet, P_H, 'ABCD'); net.setHost(h);
  h.newWorld(h.newRun(Object.assign({ mode: 'coop', seed: o.seed || 'COOP-1', lvl: 1 }, o.run || {}))); h.W.inv.fill(5000); h.W.nextWave = o.wave ?? 1e6;
  h.coopLaunch();
  const a = H.load({ coop: true, tuto: false }), b = H.load({ coop: true, tuto: false });
  net.addGuest(a, P_A); net.addGuest(b, P_B); net.pump();
  return { net, h, a, b };
}
/* fait tourner tout le monde n pas de simulation, avec le réseau entre chaque pas */
function run(S, n, opt = {}) {
  for (let i = 0; i < n; i++) {
    S.h.tick(); S.h.coopFrame(S.h.DT);
    for (const g of [S.a, S.b]) if (g.COOP.started && (!opt.skip || !opt.skip.includes(g))) { g.tick(); g.coopFrame(g.DT); }
    S.net.pump();
  }
}
/* une case libre où le joueur g peut poser k (vérification de l'invité lui-même) */
function spot(g, k, far = 0) {
  const W = g.W, p = W.player; for (let R = 2 + far; R < 9 + far; R++) for (let a = 0; a < 24; a++) { const x = Math.floor(p.x + Math.cos(a / 24 * 6.283) * R), y = Math.floor(p.y + Math.sin(a / 24 * 6.283) * R); if (!g.whyNot(k, x, y)) return [x, y]; } return null;
}
const sums = S => [S.h.coopSum(), S.a.coopSum(), S.b.coopSum()];

test('arrivée : instantané complet chez les deux invités', () => {
  const S = party(), { h, a, b } = S; run(S, 4); /* Kiki est arrivé avant Lulu : il la voit au premier état */
  for (const g of [a, b]) {
    assert.ok(g.COOP.started, 'invité en jeu'); assert.strictEqual(g.W.net, 'guest');
    assert.strictEqual(g.W.list.length, h.W.list.length); assert.strictEqual(g.W.biome, h.W.biome); assert.strictEqual(g.W.N, h.W.N);
    assert.strictEqual(g.coopSum(), h.coopSum(), 'même structure'); assert.deepStrictEqual(Array.from(g.W.ter.slice(0, 2000)), Array.from(h.W.ter.slice(0, 2000)), 'même carte recréée par la graine');
    assert.strictEqual(g.W.others.length, 2, 'voit les deux autres personnages');
  }
  assert.strictEqual(h.W.others.length, 2, 'l’hôte a deux personnages distants'); assert.ok(h.W.others.every(p => p.on));
  assert.notStrictEqual(h.COOP.players[P_B.uid].c, h.COOP.players[P_A.uid].c, 'couleurs distinctes (Lulu a demandé la même que Kiki)');
  console.log(`      instantané : ${(S.net.stats.snapBytes / 1024).toFixed(1)} Ko`);
});

test('construction par un invité : visible chez l’hôte et chez l’autre invité', () => {
  const S = party(), { h, a, b } = S; const sp = spot(a, 'solar'); assert.ok(sp, 'case libre');
  const n0 = a.W.list.length, r = a.build('solar', sp[0], sp[1], 0); assert.ok(r && r.net, 'commande envoyée');
  assert.strictEqual(a.W.list.length, n0, 'l’invité ne pose rien lui-même'); S.net.pump();
  const hb = h.at(sp[0], sp[1]); assert.ok(hb && hb.k === 'solar', 'posé chez l’hôte');
  for (const g of [a, b]) { const q = g.at(sp[0], sp[1]); assert.ok(q && q.k === 'solar' && q.id === hb.id, 'même bâtiment, même identifiant'); }
  assert.deepStrictEqual(sums(S), [h.coopSum(), h.coopSum(), h.coopSum()]);
  /* refus côté hôte (case prise entre-temps) : l'invité reçoit la raison */
  const sp2 = spot(a, 'solar'); h.build('wall', sp2[0], sp2[1]); const msgs = []; a.CO_UI.no = s => msgs.push(s); a.build('solar', sp2[0], sp2[1]); S.net.pump();
  assert.ok(msgs.length === 1 && /occupée/i.test(msgs[0]), 'refus expliqué : ' + msgs);
});

test('réplication des commandes : tracé, rotation, filtre, amélioration, démolition, annulation, recherche', () => {
  const S = party(), { h, a, b } = S, W = h.W;
  /* le joueur A pose une foreuse sur le fer le plus proche puis trace un convoyeur jusqu'au noyau */
  const p = a.W.player; let best = null; for (let y = 0; y < W.N; y++) for (let x = 0; x < W.N; x++) if (!a.whyNot('drill', x, y) && a.drillInfo(x, y).cnt === 4) { const d = Math.hypot(x - p.x, y - p.y); if (!best || d < best[2]) best = [x, y, d]; }
  if (best) {
    a.W.player.x = best[0] + .5; a.W.player.y = best[1] - .5; run(S, 3);
    assert.ok(a.build('drill', best[0], best[1]), 'foreuse'); S.net.pump(); const dr = h.at(best[0], best[1]); assert.ok(dr && dr.k === 'drill', 'foreuse posée');
    const plan = a.planBelt(best[0], best[1], best[0] + 4, best[1]); if (plan) { a.W.player.reach = 30; assert.ok(a.buildBelt(plan), 'tracé accepté localement : ' + a.W.why); S.net.pump(); }
  }
  const sp = spot(a, 'gun'); assert.ok(a.build('gun', sp[0], sp[1])); S.net.pump(); const g = h.at(sp[0], sp[1]); assert.ok(g, 'tourelle');
  assert.ok(a.upgrade(a.at(sp[0], sp[1]))); S.net.pump(); assert.strictEqual(g.lv, 2, 'améliorée chez l’hôte'); assert.strictEqual(b.at(sp[0], sp[1]).lv, 2, 'améliorée chez B');
  const t0 = W.tech.dmg; assert.ok(a.research('dmg')); S.net.pump(); assert.strictEqual(W.tech.dmg, t0 + 1, 'recherche'); run(S, 4); assert.strictEqual(b.W.tech.dmg, t0 + 1, 'recherche relayée par l’état');
  /* trieur posé par B : filtre et sorties */
  const so = spot(b, 'sort', 1); if (so) { assert.ok(b.build('sort', so[0], so[1], 1)); S.net.pump(); const s = h.at(so[0], so[1]); assert.ok(s, 'trieur'); assert.ok(b.setF(b.at(so[0], so[1]), 2)); assert.ok(b.togOut(b.at(so[0], so[1]), 0)); assert.ok(b.turnB(b.at(so[0], so[1]))); S.net.pump(); assert.strictEqual(s.f, 2); assert.strictEqual(a.at(so[0], so[1]).f, 2, 'filtre relayé'); assert.strictEqual(a.at(so[0], so[1]).d, s.d, 'sens relayé'); assert.strictEqual(a.at(so[0], so[1]).out, s.out, 'sorties relayées'); }
  /* démolition puis annulation (pile d'annulation propre à A) */
  const n = W.list.length; assert.ok(a.sell(a.at(sp[0], sp[1]))); return Promise.resolve().then(() => {
    S.net.pump(); assert.ok(!h.at(sp[0], sp[1]), 'démolie chez l’hôte'); assert.ok(!b.at(sp[0], sp[1]), 'démolie chez B'); assert.strictEqual(W.list.length, n - 1);
    assert.ok(a.undo()); S.net.pump(); assert.ok(h.at(sp[0], sp[1]) && h.at(sp[0], sp[1]).k === 'gun', 'annulation : tourelle revenue'); assert.ok(b.at(sp[0], sp[1]), 'revenue chez B');
    run(S, 70); const s = sums(S); assert.ok(s[0] === s[1] && s[1] === s[2], 'sommes égales ' + s);
  });
});

test('sommes de contrôle égales après 40 s de jeu avec une vague, inventaires et ennemis synchronisés', () => {
  const S = party({ wave: 6 }), { h, a, b } = S;
  for (let k = 0; k < 6; k++) { const sp = spot(a, k % 2 ? 'gun' : 'solar'); if (sp) a.build(k % 2 ? 'gun' : 'solar', sp[0], sp[1]); const q = spot(b, 'wall'); if (q) b.build('wall', q[0], q[1]); S.net.pump(); }
  const sp = spot({ W: h.W, whyNot: h.whyNot }, 'gun'); if (sp) h.build('gun', sp[0], sp[1]);
  let foes = 0; for (let i = 0; i < 40; i++) { run(S, 30); foes = Math.max(foes, h.W.foes.length); }
  assert.ok(h.W.wave >= 1 && foes > 0, 'une vague est passée'); const s = sums(S); assert.ok(s[0] === s[1] && s[1] === s[2], 'sommes ' + s);
  assert.strictEqual(a.COOP.resyncs + b.COOP.resyncs, 0, 'aucune resynchronisation nécessaire');
  assert.deepStrictEqual(a.W.inv, h.W.inv, 'stock du noyau'); assert.strictEqual(a.W.wave, h.W.wave);
  assert.deepStrictEqual(a.W.foes.map(f => f.id).sort(), h.W.foes.map(f => f.id).sort(), 'mêmes ennemis');
  for (const f of a.W.foes) { const o = h.W.foes.find(q => q.id === f.id); assert.ok(Math.hypot(o.x - f.tx, o.y - f.ty) < 1.5, 'position proche'); }
  const pa = h.W.others.find(p => p.uid === P_A.uid); assert.ok(Math.hypot(pa.x - a.W.player.x, pa.y - a.W.player.y) < .5, 'position de Kiki connue de l’hôte');
  const pb = a.W.others.find(p => p.uid === P_B.uid); assert.ok(pb && pb.on && Math.hypot(pb.x - b.W.player.x, pb.y - b.W.player.y) < .6, 'Kiki voit Lulu');
  console.log(`      ${S.net.stats.msgs} messages, ${(S.net.stats.bytes / 1024 / 40).toFixed(1)} Ko/s pour 2 invités`);
});

test('resynchronisation automatique après une divergence', () => {
  const S = party(), { h, a, b } = S; const sp = spot(a, 'solar'); a.build('solar', sp[0], sp[1]); S.net.pump();
  b.removeB(b.at(sp[0], sp[1])); /* divergence forcée chez B */
  assert.notStrictEqual(b.coopSum(), h.coopSum()); run(S, 30 * 3);
  assert.ok(b.COOP.resyncs >= 1, 'B a demandé un instantané'); assert.strictEqual(b.coopSum(), h.coopSum(), 'B est revenu en accord'); assert.ok(b.at(sp[0], sp[1]), 'bâtiment revenu');
  assert.strictEqual(a.COOP.resyncs, 0, 'A n’a rien demandé');
});

test('main, fabrication, étage et vie : décidés par l’hôte', () => {
  const S = party(), { h, a } = S, W = h.W, pA = h.W.others.find(p => p.uid === P_A.uid);
  /* minage à la main */
  const p = a.W.player; let ore = null; for (let R = 1; R < 10 && !ore; R++) for (let y = Math.floor(p.y) - R; y <= p.y + R && !ore; y++) for (let x = Math.floor(p.x) - R; x <= p.x + R; x++) if (a.W.ore[y * a.W.N + x] >= 0 && !a.at(x, y) && a.terAt(x, y) < 2 && a.inReach(x, y)) { ore = [x, y]; break; }
  if (ore) { const o = a.W.ore[ore[1] * a.W.N + ore[0]], n0 = W.inv[o]; assert.ok(a.playerAct(ore[0], ore[1]) >= 0); S.net.pump(); assert.strictEqual(W.inv[o], n0 + 1, 'minerai ajouté au stock commun'); }
  /* fabrication à la main : file propre au joueur */
  assert.ok(a.craft(h.MUN)); S.net.pump(); assert.strictEqual(pA.cq.length, 1, 'file de Kiki chez l’hôte'); assert.strictEqual(h.W.player.cq.length, 0, 'pas celle de l’hôte');
  const m0 = W.inv[h.MUN]; run(S, 30 * 3); assert.strictEqual(W.inv[h.MUN], m0 + 1, 'munition fabriquée'); assert.strictEqual(a.W.player.cq.length, 0);
  /* étage */
  const s0 = W.stage; if (h.stageReady()) { assert.ok(a.doStage()); S.net.pump(); assert.strictEqual(W.stage, s0 + 1, 'étage assemblé'); run(S, 4); assert.strictEqual(a.W.stage, s0 + 1); }
  /* dégâts : l'hôte blesse Kiki, Kiki le voit ; à terre puis réapparition au noyau */
  h.hurtP(9999, pA); run(S, 4); assert.ok(a.W.player.dead, 'Kiki à terre chez lui'); assert.ok(a.playerAct(0, 0) < 0, 'pas d’action à terre');
  run(S, 30 * 6); assert.ok(!pA.dead && !a.W.player.dead, 'réapparu'); assert.ok(Math.hypot(a.W.player.x - pA.x, a.W.player.y - pA.y) < .2, 'replacé au noyau'); assert.strictEqual(a.W.player.hp, pA.hpMax);
});

test('pause de l’hôte : tout le monde est en pause ; fin de partie propre', () => {
  const S = party(), { h, a, b } = S; const ps = []; a.CO_UI.pause = v => ps.push(v);
  h.COOP.hpause = 1; run(S, 5, { skip: [] }); assert.strictEqual(a.COOP.hpause, 1); assert.deepStrictEqual(ps, [1]);
  h.COOP.hpause = 0; run(S, 5); assert.strictEqual(a.COOP.hpause, 0);
  const ends = []; a.CO_UI.end = s => ends.push(s); b.CO_UI.end = s => ends.push(s);
  h.coopClose(); S.net.pump(); assert.strictEqual(ends.length, 2, 'écran de fin chez les deux invités'); assert.ok(/sauvegard/.test(ends[0]));
  assert.ok(h.coopLoadSave(), 'monde sauvé chez l’hôte'); assert.ok(!h.COOP.on);
});

test('sauvegarde coop : aller-retour JSON, reprise, et retour d’un invité avec son personnage', () => {
  const S = party(), { h, a, b } = S; const sp = spot(a, 'solar'); a.build('solar', sp[0], sp[1]); S.net.pump();
  /* Kiki se déplace, se fait un peu mal, puis quitte */
  const ap = a.W.player; for (let i = 0; i < 25; i++) { a.playerMove(1, 0, .05); run(S, 1); } run(S, 10); const pA = h.W.others.find(p => p.uid === P_A.uid); h.hurtP(40, pA); run(S, 3);
  const want = [pA.x, pA.y, pA.hp]; assert.ok(Math.hypot(ap.x - pA.x, ap.y - pA.y) < .3);
  S.net.guests[P_A.uid].G.COOP.net.leave(); S.net.pump(); assert.strictEqual(pA.on, 0, 'Kiki hors ligne'); assert.ok(!h.allPl().includes(pA), 'plus visé par les ennemis');
  assert.ok(h.coopSave()); const raw = h.localStorage.getItem('forge.coop.v1'); assert.ok(raw && raw.length > 100); const sv = JSON.parse(raw);
  assert.strictEqual(sv.v, 1); assert.ok(sv.pl[P_A.uid] && sv.pl[P_B.uid], 'les deux amis sont dans la sauvegarde'); assert.strictEqual(sv.pl[P_A.uid].hp, Math.round(want[2]));
  assert.strictEqual(h.localStorage.getItem('forge-infinie-v1'), null, 'la sauvegarde solo n’est jamais touchée');
  const n = h.W.list.length, sum0 = h.coopSum.call ? null : null, kinds = h.W.list.map(q => q.k + q.x + ',' + q.y).sort().join();
  /* un nouvel hôte (même appareil : même localStorage) reprend la partie */
  const net = mkNet(), h2 = H.load({ coop: true, tuto: false }); h2.localStorage.setItem('forge.coop.v1', raw);
  const s2 = h2.coopLoadSave(); assert.ok(s2, 'sauvegarde lisible'); h2.coopHost(net.hostNet, P_H, 'WXYZ'); net.setHost(h2); h2.coopResume(s2); h2.coopLaunch();
  assert.strictEqual(h2.W.list.length, n, 'tous les bâtiments'); assert.strictEqual(h2.W.list.map(q => q.k + q.x + ',' + q.y).sort().join(), kinds, 'aux mêmes places');
  assert.ok(h2.W.others.every(p => !p.on), 'amis hors ligne jusqu’à leur retour');
  /* Kiki revient (nouveau code, même identifiant) : son personnage est restauré */
  const a2 = H.load({ coop: true, tuto: false }); net.addGuest(a2, P_A); net.pump();
  const q = h2.W.others.find(p => p.uid === P_A.uid); assert.ok(q.on, 'en ligne'); assert.ok(Math.hypot(q.x - want[0], q.y - want[1]) < .05, 'même position chez l’hôte');
  assert.ok(Math.hypot(a2.W.player.x - want[0], a2.W.player.y - want[1]) < .05, 'même position chez Kiki'); assert.strictEqual(a2.W.player.hp, Math.round(want[2]), 'même vie');
  assert.strictEqual(a2.coopSum(), h2.coopSum());
});

test('un invité qui revient pendant la partie retrouve son personnage', () => {
  const S = party(), { h, a } = S; for (let i = 0; i < 20; i++) { a.playerMove(0, 1, .05); run(S, 1); } run(S, 8);
  const pA = h.W.others.find(p => p.uid === P_A.uid), at0 = [pA.x, pA.y]; S.net.guests[P_A.uid].G.COOP.net.leave(); S.net.pump(); run(S, 30);
  const a2 = H.load({ coop: true, tuto: false }); S.net.addGuest(a2, P_A); S.net.pump();
  assert.strictEqual(h.W.others.filter(p => p.uid === P_A.uid).length, 1, 'pas de doublon'); assert.ok(Math.hypot(a2.W.player.x - at0[0], a2.W.player.y - at0[1]) < .05, 'position retrouvée');
  /* partie complète : un 5e joueur est refusé */
  const c = H.load({ coop: true, tuto: false }), d = H.load({ coop: true, tuto: false }); S.net.addGuest(c, { uid: 'u3', name: 'Trois', col: '#62d26f' });
  assert.ok(/complète/.test(h.coopJoin('u4', { name: 'Quatre' })), 'cinquième refusé');
});

test('plans et élites : un invité colle un plan, les traits des ennemis sont relayés', () => {
  const S = party(), { h, a, b } = S, W = h.W; W.stage = 5; a.W.stage = 5; b.W.stage = 5;
  const p = a.W.player; let o = null; for (let R = 3; R < 9 && !o; R++) for (let k = 0; k < 24 && !o; k++) { const x = Math.floor(p.x + Math.cos(k / 24 * 6.28) * R), y = Math.floor(p.y + Math.sin(k / 24 * 6.28) * R); let ok = true; for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) if (h.terAt(x + i, y + j) !== 0 || h.at(x + i, y + j)) ok = false; if (ok) o = [x, y]; }
  assert.ok(o, 'zone libre');
  const bp = { w: 4, h: 2, L: [['belt', 0, 0, 0, 1, [null, null, null, 0, 0]], ['belt', 1, 0, 0, 1, [null, null, null, 0, 0]], ['sort', 2, 0, 0, 1, [3, null, 11, 0, 0]], ['wall', 0, 1, 0, 1, null], ['wall', 3, 1, 0, 1, null]] };
  const r = a.pasteBP(bp, o[0], o[1]); assert.ok(r.net && r.n === 5, 'estimation locale : ' + JSON.stringify(r)); assert.ok(!a.at(o[0], o[1]), 'l’invité ne pose rien lui-même'); S.net.pump();
  const so = h.at(o[0] + 2, o[1]); assert.ok(so && so.k === 'sort' && so.f === 3, 'posé et réglé chez l’hôte'); assert.strictEqual(b.at(o[0] + 2, o[1]).f, 3, 'réglage relayé à B');
  run(S, 3); assert.deepStrictEqual(sums(S), [h.coopSum(), h.coopSum(), h.coopSum()]);
  assert.ok(a.undo()); S.net.pump(); assert.ok(!h.at(o[0], o[1]), 'annulation du plan entier'); run(S, 2); assert.deepStrictEqual(sums(S), [h.coopSum(), h.coopSum(), h.coopSum()]);
  const f = h.spawnFoe('so', h.W.nests[0], 0, 'blinde'); run(S, 4); const g = a.W.foes.find(q => q.id === f.id); assert.ok(g && g.el === 'blinde', 'trait relayé');
});

test('règles de partie en coop : bac à sable et survie arrivent chez les invités', () => {
  const S = party({ run: { sb: 1 } }), { h, a } = S; run(S, 3); assert.ok(h.W.sb && a.W.sb, 'bac à sable des deux côtés'); assert.ok(a.unlocked('react'), 'tout débloqué chez l’invité');
  const sp = spot(a, 'tesla'); assert.ok(sp && a.build('tesla', sp[0], sp[1]), 'arc tesla posé sans étage'); S.net.pump(); assert.ok(h.at(sp[0], sp[1]) && h.at(sp[0], sp[1]).k === 'tesla');
  const T = party({ run: { surv: 1 } }); run(T, 3); assert.ok(T.a.W.surv && T.b.W.surv, 'survie chez les invités');
});

test('grande usine (jouée par le bot) : instantané, puis 20 s sans écart', () => {
  const { play } = require('./bot'), h = H.load({ coop: true, tuto: false }); play({ G: h, lvl: 1, seed: 'BOT-1-0', maxT: 9 * 60 });
  const net = mkNet(); h.coopHost(net.hostNet, P_H, 'BIGG'); net.setHost(h); h.coopLaunch();
  const a = H.load({ coop: true, tuto: false }), b = H.load({ coop: true, tuto: false }); const t0 = Date.now(); net.addGuest(a, P_A); net.pump(); const tj = Date.now() - t0; net.addGuest(b, P_B); net.pump();
  const S = { net, h, a, b }; assert.strictEqual(a.coopSum(), h.coopSum());
  let items = 0; for (const q of h.W.list) if (q.it) items += q.it.length;
  const t1 = Date.now(); run(S, 30 * 20); const ms = (Date.now() - t1) / (30 * 20);
  const s = sums(S); assert.ok(s[0] === s[1] && s[1] === s[2], 'sommes ' + s); assert.strictEqual(a.COOP.resyncs + b.COOP.resyncs, 0, 'aucune resynchronisation');
  let ia = 0; for (const q of a.W.list) if (q.it) ia += q.it.length; let ih = 0; for (const q of h.W.list) if (q.it) ih += q.it.length;
  assert.ok(Math.abs(ia - ih) <= Math.max(6, ih * .1), `objets sur les tapis proches : ${ia} / ${ih}`);
  console.log(`      ${h.W.list.length} bâtiments, ${items} objets sur les tapis : instantané ${(net.stats.snapBytes / 1024).toFixed(0)} Ko, arrivée en ${tj} ms, ${ms.toFixed(2)} ms par pas pour 3 simulations + réseau`);
});

/* ---------- lancement ---------- */
(async () => {
  let ok = 0; for (const [n, f] of T) { try { await f(); ok++; console.log('  ok  ' + n); } catch (e) { console.log('  ÉCHEC  ' + n + '\n' + (e.stack || e).toString().split('\n').slice(0, 6).join('\n')); } }
  console.log(`${ok}/${T.length} tests réussis`); process.exit(ok === T.length ? 0 : 1);
})();
