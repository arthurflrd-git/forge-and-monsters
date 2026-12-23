/* Forge infinie — bot de test : joue un monde du début au portail avec l'API de la simulation.
   node tests/bot.js            → mondes 1 à 10, 3 graines chacun, tableau des temps
   node tests/bot.js 1..4 5     → mondes 1 à 4, 5 graines
   node tests/bot.js 2 1 v      → monde 2, 1 graine, journal détaillé
   Le personnage marche vraiment (playerMove) et ne construit qu'à portée ; une action prend ~0,6 s (joueur habile). */
const H = require('./harness');

const ITEMS_N = ['fer', 'cuivre', 'carbone', 'cristal', 'plaque', 'circuit', 'alliage', 'quantique', 'noyau', 'munition'];
const PERK_ORDER = ['mach', 'drill', 'dmg', 'belt', 'hp', 'pow', 'req', 'start', 'range', 'cost', 'calm'];

function play(o) {
  const G = o.G || H.load({ tuto: false }), log = o.verbose ? (...a) => console.log(`[${fmt(G.W ? G.W.t : 0)}]`, ...a) : () => { };
  const perks = {}; for (let i = 0; i < (o.lvl - 1); i++) { const k = PERK_ORDER[i % PERK_ORDER.length]; perks[k] = (perks[k] || 0) + 1; }
  G.newWorld(G.newRun({ mode: 'exp', seed: o.seed, lvl: o.lvl, perks }));
  const W = G.W, N = W.N, core = W.core, cx = core.x + 2, cy = core.y + 2, P = W.player;
  const { FER, CUI, CAR, CRI, PLA, CIR, ALL, QUA, NOY, MUN, B, DX, DY } = { FER: 0, CUI: 1, CAR: 2, CRI: 3, PLA: 4, CIR: 5, ALL: 6, QUA: 7, NOY: 8, MUN: 9, B: G.B, DX: G.DX, DY: G.DY };
  const S = { hot: [], busy: 0, path: null, goal: null, fails: {}, unl: {}, deaths: 0, lastDead: 0, guns: 0, notes: [] };
  const D = (x, y) => Math.hypot(x + .5 - cx, y + .5 - cy);
  const free2 = (x, y, s = 2, m = 0) => { for (let j = -m; j < s + m; j++) for (let i = -m; i < s + m; i++) { const X = x + i, Y = y + j; if (G.terAt(X, Y) !== 0 || G.at(X, Y)) return false; } return true; };
  const noOre = (x, y, s = 2, m = 0) => { for (let j = -m; j < s + m; j++) for (let i = -m; i < s + m; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < N && Y < N && W.ore[Y * N + X] >= 0) return false; } return true; };
  const count = k => W.list.filter(b => b.k === k).length;
  const pay = c => G.canPay(G.costOf ? G.costOf(c) : c);

  const bld = (k, x, y, d = 0) => { const w = G.whyNot(k, x, y); if (w) { W.why = w; return null; } return G.build(k, x, y, d); };
  /* ---------- marche du personnage : BFS vers une case à portée de la cible ---------- */
  function walkPlan(tx, ty, R) {
    const sx = Math.floor(P.x), sy = Math.floor(P.y), prev = new Int32Array(N * N).fill(-2), q = [sy * N + sx]; prev[q[0]] = -1;
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % N, y = i / N | 0;
      if (Math.hypot(x + .5 - tx, y + .5 - ty) <= R) { const out = []; for (let k = i; k >= 0; k = prev[k]) out.push(k); return out.reverse(); }
      for (let d = 0; d < 4; d++) { const X = x + DX[d], Y = y + DY[d]; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const j = Y * N + X; if (prev[j] !== -2 || !G.walk(X, Y)) continue; prev[j] = i; q.push(j); }
    }
    return null;
  }
  /* avance d'un pas vers (tx, ty) ; true quand on est à portée */
  function approach(tx, ty, R = 8) {
    if (P.dead) return false; if (Math.hypot(P.x - tx, P.y - ty) <= R) { S.path = null; return true; }
    if (!S.path || S.goalKey !== tx + ',' + ty) { S.path = walkPlan(tx, ty, R); S.goalKey = tx + ',' + ty; S.pi = 0; if (!S.path) return null; }
    while (S.pi < S.path.length) { const i = S.path[S.pi], x = i % N + .5, y = (i / N | 0) + .5; if (Math.hypot(P.x - x, P.y - y) < .2) { S.pi++; continue; } const ox = P.x, oy = P.y; G.playerMove(x - P.x, y - P.y, G.DT); if (Math.hypot(P.x - ox, P.y - oy) < 1e-4) { S.stuck = (S.stuck || 0) + 1; if (S.stuck > 20) { S.path = null; S.stuck = 0; P.x = x; P.y = y; } } else S.stuck = 0; return false; }
    S.path = null; return Math.hypot(P.x - tx, P.y - ty) <= R + .5;
  }

  /* ---------- file d'actions : chaque action attend d'être à portée puis s'exécute ---------- */
  const Q = [];
  const later = (x, y, f, why, R = 8) => Q.push({ x, y, f, why, tries: 0, R });
  function runQueue() {
    if (S.busy > 0) { S.busy -= G.DT; return; }
    const a = Q[0]; if (!a) return;
    const r = approach(a.x, a.y, a.R || 8); if (r === null) { log('inaccessible', a.why); Q.shift(); return; } if (!r) return;
    Q.shift(); W.why = ''; const ok = a.f(); S.busy = ok === 'slow' ? 1.2 : .6;
    if (!ok && W.why === 'Ressources insuffisantes' && a.tries++ < 60) { Q.unshift(a); S.busy = 2; const lack = W.inv[FER] < 15 ? FER : W.inv[CUI] < 6 ? CUI : -1; if (lack >= 0) { const c = nearestOre(lack); if (c) Q.unshift({ x: c[0], y: c[1], f: () => { for (let n = 0; n < 4; n++) { P.mt = 0; G.playerAct(c[0], c[1]); } return true; }, why: 'minage', tries: 0 }); } return; }
    if (!ok) { S.fails[a.why] = (S.fails[a.why] || 0) + 1; log('échec', a.why, W.why || ''); }
  }

  /* ---------- liaisons par convoyeur (découpe en tronçons si trop long pour la portée) ---------- */
  function connect(a, e, ex, ey) {
    const tx = ex ?? e.x + (e.s > 2 ? 1 : 0), ty = ey ?? e.y + (e.s > 2 ? 1 : 0);
    const p = (e.k === 'core' ? (corePerimFree() < 13 && G.planBelt1(a.x, a.y, tx, ty, 2)) || G.planBelt1(a.x, a.y, tx, ty, true) : null) || G.planBelt(a.x, a.y, tx, ty); if (!p) { W.why = `pas de chemin ${a.k}@${a.x},${a.y} → ${e.k}@${tx},${ty}`; return false; }
    const why = G.beltWhy(p); if (!why) return G.buildBelt(p) ? 'slow' : false;
    if (why !== 'Trop loin') { W.why = why; return false; }
    /* tronçon : on construit jusqu'à la dernière case à portée, en se plaçant au milieu */
    const mid = p[Math.min(p.length - 1, 9)]; later(mid.x, mid.y, () => { const q = G.planBelt(a.x, a.y, tx, ty); if (!q) return false; let k = 0; while (k < q.length && G.inReach(q[k].x, q[k].y, G.PLAYER.beltReach - P.reach)) k++; if (k >= q.length) return G.buildBelt(q) ? 'slow' : false; if (k < 2) return false; const part = q.slice(0, k); if (!G.buildBelt(part)) return false; const end = part[part.length - 1], eb = G.at(end.x, end.y); if (eb) later(end.x, end.y, () => connect(eb, e, tx, ty), 'suite', 3); return 'slow'; }, 'tronçon', 3);
    return true;
  }

  const corePerimFree = () => G.perim(core).filter(q => !G.at(q[0], q[1]) && G.terAt(q[0], q[1]) === 0).length;
  /* ---------- énergie : chaîne de poteaux jusqu'à un bâtiment hors réseau ---------- */
  function powerTo(b) {
    if (!b.np) return true; const bx = b.x + b.s / 2, by = b.y + b.s / 2;
    let best = null; for (let r = 1; r <= 5 && !best; r++) for (let y = Math.floor(by - r); y <= by + r; y++) for (let x = Math.floor(bx - r); x <= bx + r; x++) { if (!free2(x, y, 1) || !noOre(x, y, 1)) continue; if (G.rectD(b, x + .5, y + .5, 0) > 5.5) continue; const d = D(x, y); if (!best || d < best[2]) best = [x, y, d]; }
    if (!best) return false;
    /* du poteau voulu vers le réseau : poteaux intermédiaires tous les 7 cases */
    const chain = []; let [px, py] = best; for (let n = 0; n < 30; n++) {
      chain.push([px, py]); const linked = G.rectD(core, px, py, 1) <= G.POLE_LINK || W.list.some(q => q.k === 'pole' && q.net && Math.hypot(q.x - px, q.y - py) <= G.POLE_LINK) || chain.length > 1 && false;
      if (linked) break; const dx = cx - px, dy = cy - py, d = Math.hypot(dx, dy) || 1; let nx = Math.round(px + dx / d * 7), ny = Math.round(py + dy / d * 7), ok = null;
      for (let r = 0; r <= 3 && !ok; r++) for (let j = -r; j <= r && !ok; j++) for (let i = -r; i <= r && !ok; i++) if (free2(nx + i, ny + j, 1) && Math.hypot(nx + i - px, ny + j - py) <= G.POLE_LINK) ok = [nx + i, ny + j];
      if (!ok) return false; [px, py] = ok;
    }
    for (const [x, y] of chain.reverse()) later(x, y, () => !!bld('pole', x, y, 0) || !!(G.at(x, y)?.k === 'pole'), 'poteau');
    return true;
  }

  /* ---------- foreuses ---------- */
  function drillSpots(o, minCnt = 3) {
    const out = []; for (const p of W.patches) { if (p.o !== o) continue; const R = Math.ceil(p.R + 2); for (let y = Math.floor(p.y - R); y <= p.y + R; y++) for (let x = Math.floor(p.x - R); x <= p.x + R; x++) { if (!free2(x, y)) continue; const i = G.drillInfo(x, y); if (i.ore !== o || i.cnt < minCnt) continue; out.push({ x, y, cnt: i.cnt, q: i.q, d: D(x, y) }); } }
    return out.sort((a, b) => (a.d - b.d) - (b.cnt - a.cnt) * 2);
  }
  function addDrill(o) {
    const sp = drillSpots(o); if (!sp.length) return false;
    /* préfère une case collée à une ligne existante du même minerai (la foreuse s'y vide seule) */
    let pick = sp.find(s => s.d < sp[0].d + 8 && G.hasOut({ x: s.x, y: s.y, s: 2, k: 'drill', ore: o }, o)) || sp[0];
    later(pick.x + 1, pick.y + 1, () => {
      const b = bld('drill', pick.x, pick.y, 0); if (!b) return false;
      if (!G.hasOut(b, o)) later(b.x, b.y, () => connect(b, core), 'ligne foreuse');
      later(b.x, b.y, () => powerTo(b) || true, 'énergie foreuse'); return true;
    }, 'foreuse ' + o);
    return true;
  }

  /* ---------- machine posée sur un gisement, collée à n foreuses qui la nourrissent directement ---------- */
  function addCell(k, ore, nd) {
    let best = null;
    for (const p of W.patches) {
      if (p.o !== ore) continue; const R = Math.ceil(p.R + 4);
      for (let y = Math.floor(p.y - R); y <= p.y + R; y++) for (let x = Math.floor(p.x - R); x <= p.x + R; x++) {
        if (!free2(x, y, 2, 0) || D(x + .5, y + .5) < 7.5) continue;
        const opts = [[x - 2, y], [x + 2, y], [x, y - 2], [x, y + 2], [x - 2, y - 1], [x - 2, y + 1], [x + 2, y - 1], [x + 2, y + 1], [x - 1, y - 2], [x + 1, y - 2], [x - 1, y + 2], [x + 1, y + 2]];
        const ds = []; for (const [a, c] of opts) { if (!free2(a, c)) continue; const i = G.drillInfo(a, c); if (i.ore === ore && i.cnt >= 3) ds.push({ x: a, y: c, cnt: i.cnt }); }
        if (ds.length < nd) continue; ds.sort((a, b) => b.cnt - a.cnt); const pick = [ds[0]];
        if (nd > 1) { const d2 = ds.find(d => Math.abs(d.x - ds[0].x) >= 2 || Math.abs(d.y - ds[0].y) >= 2); if (!d2) continue; pick.push(d2); }
        /* garder un côté libre pour les convoyeurs */
        const near = k === 'synth' ? Math.min(99, ...W.list.filter(b => b.k === 'assem').map(b => Math.hypot(b.x - x, b.y - y))) : D(x, y);
        const sc = pick.reduce((n, d) => n + d.cnt, 0) - near * .2; if (!best || sc > best.sc) best = { x, y, pick, sc };
      }
    }
    if (!best) return false; const { x, y, pick } = best, Rr = B[k].r;
    later(x + 1, y + 1, () => {
      const m = bld(k, x, y, 0); if (!m) return false;
      for (const d of pick) later(d.x + 1, d.y + 1, () => { const b = bld('drill', d.x, d.y, 0); if (b) { b.feeds = 1; later(b.x, b.y, () => powerTo(b) || true, 'énergie'); } return !!b; }, 'foreuse ' + k);
      if (Rr) { for (const [i] of Rr.in) if (i !== ore) later(x, y, () => feedFrom(i, m), 'entrée ' + k); later(x, y, () => connect(m, core), 'sortie ' + k); }
      later(x, y, () => powerTo(m) || true, 'énergie ' + k); return true;
    }, k);
    return true;
  }
  const addSmelterCell = () => addCell('smelt', FER, 2);

  /* ---------- machines près du noyau, nourries par des extracteurs ---------- */
  function unloaderFor(i, fresh) {
    let u = fresh ? null : W.list.find(b => b.k === 'unload' && b.f === i); if (u) return u;
    if (!G.unlocked('unload')) return null;
    const cand = []; for (let k = 0; k < 4; k++) for (let n = -1; n < 5; n++) { const x = [core.x + 4, core.x + n, core.x - 1, core.x + n][k], y = [core.y + n, core.y + 4, core.y + n, core.y - 1][k]; if (n < 0 || n > 3) continue; if (free2(x, y, 1)) cand.push([x, y]); }
    if (!cand.length) { W.why = 'plus de place autour du noyau pour un extracteur'; return null; } const [x, y] = cand[Math.floor(cand.length / 2)];
    if (!G.canPay(G.costOf('unload'))) { W.why = 'Ressources insuffisantes'; return null; }
    if (!G.inReach(x, y)) return 'walk:' + x + ',' + y;
    u = bld('unload', x, y, 0); if (!u) return null; u.f = i; u.rv = i === PLA ? 30 : i === CUI || i === FER ? 20 : 0; return u;
  }
  /* convoyeurs qui partent de l'extracteur u (pour y brancher un répartiteur) */
  function ownLine(u) {
    const out = [], seen = new Set(); let front = [];
    for (let d = 0; d < 4; d++) { const t = G.at(u.x + DX[d], u.y + DY[d]); if (t && t.k === 'belt' && (t.d === d || t.fr & 1 << d)) front.push(t); }
    while (front.length && out.length < 60) { const t = front.shift(); if (seen.has(t)) continue; seen.add(t); if (t.k === 'belt') out.push(t); const n = G.at(t.x + DX[t.d], t.y + DY[t.d]); if (n && G.BELTLIKE[n.k] && n.k !== 'cross') front.push(n); if (t.k === 'split') for (const o of [0, 1, 3]) { const d = (t.d + o) % 4, q = G.at(t.x + DX[d], t.y + DY[d]); if (t.out & 1 << d && q && q.k === 'belt') front.push(q); } }
    return out;
  }
  function machineSpot() {
    let best = null; for (let r = 7; r < 26; r++) { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) { if (Math.abs(D(x + .5, y + .5) - r) > .7) continue; if (!free2(x, y, 2, 1) || !noOre(x, y, 2, 2)) continue; const sc = D(x, y); if (!best || sc < best[2]) best = [x, y, sc]; } if (best) break; }
    return best;
  }
  /* amène la ressource i (depuis le noyau) jusqu'à la machine m : extracteurs existants, leurs lignes, sinon un nouvel extracteur */
  function feed(i, m) {
    if (m.dead) return true;
    for (const u of W.list.filter(b => b.k === 'unload' && b.f === i)) { let r = connect(u, m); if (r) return r; for (const b of ownLine(u)) { r = connect(b, m); if (r) return r; } }
    const u = unloaderFor(i, true); if (!u || typeof u === 'string') return false; return connect(u, m);
  }
  /* d'abord une ligne directe depuis une machine qui fabrique i, sinon depuis le noyau */
  function feedFrom(i, m) {
    if (m.dead) return true; const src = W.list.filter(b => B[b.k].r?.out === i && b !== m).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y));
    for (const sm of src.slice(0, 3)) { const used = G.perim(sm).filter(q => { const t = G.at(q[0], q[1]); return t && t.k === 'belt' && (t.d === q[2] || t.fr & 1 << q[2]); }).length; if (used >= 3) continue; const r = connect(sm, m); if (r) return r; }
    return feed(i, m);
  }
  function addMachine(k) {
    const R = B[k].r, sp = machineSpot(); if (!sp) return false; const [x, y] = sp;
    later(x + 1, y + 1, () => {
      if (!G.canPay(G.costOf(k))) { W.why = 'Ressources insuffisantes'; return false; }
      const m = bld(k, x, y, 0); if (!m) return false;
      for (const [i] of R.in) later(x, y, () => feedFrom(i, m), 'entrée ' + k);
      later(x, y, () => connect(m, core), 'sortie ' + k); later(x, y, () => powerTo(m) || true, 'énergie ' + k); return true;
    }, k);
    return true;
  }

  /* ---------- énergie ---------- */
  function addSolar() { const sp = machineSpot(); if (!sp) return false; const [x, y] = sp; later(x + 1, y + 1, () => { const b = bld('solar', x, y, 0); if (b) later(x, y, () => powerTo(b) || true, 'énergie solaire'); return !!b; }, 'solaire'); return true; }
  const addGener = () => addCell('gener', CAR, 1);

  /* ---------- défense : tourelles et murs le long du trajet des vagues ---------- */
  const onPath = (x, y) => (W.paths || []).some(p => p.some(c => c[0] === x && c[1] === y));
  function gunSpot(px, py, R = 5) {
    let best = null; for (let y = Math.floor(py - R); y <= py + R; y++) for (let x = Math.floor(px - R); x <= px + R; x++) { if (!free2(x, y, 1) || onPath(x, y)) continue; const d = Math.hypot(x + .5 - px, y + .5 - py); if (d < 1.4 || d > R) continue; if (!best || d < best[2]) best = [x, y, d]; }
    return best;
  }
  function placeGun(x, y, kind) { later(x, y, () => { const b = bld(kind, x, y, 0); if (b && B[kind].pw) later(x, y, () => powerTo(b) || true, 'énergie défense'); return !!b; }, kind); }
  function addGun(kind = 'gun') {
    if (!W.paths) G.computeFlow(); const paths = W.paths.filter(p => p.length > 3); if (!paths.length) return false;
    const pi = S.guns++ % paths.length, path = paths[pi];
    let k = path.length - 1; while (k > 0 && D(path[k][0], path[k][1]) < 9 + (S.guns / paths.length | 0) % 4) k--;
    const [px, py] = path[k], best = gunSpot(px + .5, py + .5, 5); if (!best) { log('pas de place pour une tourelle'); return false; }
    placeGun(best[0], best[1], kind);
    if (S.guns % 3 === 0) { const w = path[Math.max(0, k - 2)]; later(w[0], w[1], () => !!bld('wall', w[0], w[1], 0), 'mur'); }
    return true;
  }
  /* points chauds : là où des bâtiments ont été détruits, on ajoute des tourelles */
  function hotSpot() {
    for (const f of W.fx) if (f.t === 'boom' && !f.seen) { f.seen = 1; if (!S.hot.some(h => Math.hypot(h.x - f.x, h.y - f.y) < 7)) S.hot.push({ x: f.x, y: f.y }); }
    if (S.hot.length > 30) S.hot.shift();
    for (const h of S.hot) { const n = W.list.filter(b => B[b.k].dmg && Math.hypot(b.x + .5 - h.x, b.y + .5 - h.y) < 7).length; if (n < 3) return h; }
    return null;
  }

  function nearestOre(o) { let best = null; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (W.ore[y * N + x] !== o || G.at(x, y) || G.terAt(x, y) === 2) continue; const d = D(x, y); if (!best || d < best[2]) best = [x, y, d]; } return best; }
  /* ---------- objectifs par étage ---------- */
  function targets() {
    const st = W.stage, req = W.m.req, T = { dFER: 3, dCUI: 1, smelt: 2, gun: 3 + Math.floor(W.wave * .7 * (1 + .1 * (o.lvl - 1))), solar: 0 };
    if (st >= 1) Object.assign(T, { smelt: 3, dCUI: 2, assem: 2, munit: 1 });
    if (st >= 2) Object.assign(T, { smelt: 4, assem: 2, forge: 2 });
    if (st >= 3) Object.assign(T, { smelt: 4, assem: 3, forge: 2, synth: 3 });
    if (st >= 4) Object.assign(T, { react: 2, synth: 3, forge: 2 });
    const k = Math.min(2.2, req); for (const n of ['smelt', 'assem', 'forge', 'synth']) if (T[n]) T[n] = Math.round(T[n] * k);
    /* étage qui traîne : on renforce la chaîne */
    const since = W.t - ((W.splits || []).slice(-1)[0] || 0), extra = Math.min(4, Math.floor(since / 240));
    if (extra && st >= 1) { T.assem += extra; T.smelt += extra; if (st >= 2) T.forge += extra; if (st >= 3) T.synth += extra; if (st >= 4) T.react += Math.min(2, extra); }
    return T;
  }
  const have = n => n[0] === 'd' && n.length === 4 ? W.list.filter(b => b.k === 'drill' && b.ore === { dFER: FER, dCUI: CUI, dCAR: CAR, dCRI: CRI }[n] && !b.feeds).length : count(n);

  function think() {
    if (Q.length) return;
    if (G.stageReady()) { G.doStage(); log('étage', W.stage, 'construit'); return; }
    if (W.ghosts.length && W.t - (S.gh || 0) > 10) { S.gh = W.t; const n = G.rebuildGhosts(); if (n) log('relève', n); }
    const off = W.list.find(b => b.np && W.t - b.born > 8 && !(S.pw?.[b.id] > 2)); if (off) { S.pw = S.pw || {}; S.pw[off.id] = (S.pw[off.id] || 0) + 1; if (powerTo(off)) return; }
    const T = targets(), money = (k) => G.canPay(G.costOf(k));
    /* réparation : une machine qui attend une ressource depuis longtemps reçoit une nouvelle ligne */
    S.reo = S.reo || {}; const lone = W.list.find(b => b.in && W.t - b.born > 20 && (S.reo[b.id] || [0, -99])[0] < 5 && W.t - (S.reo[b.id] || [0, -99])[1] > 30 && G.noOut(b));
    if (lone) { const r = S.reo[lone.id] = S.reo[lone.id] || [0, 0]; r[0]++; r[1] = W.t; log('sortie à refaire', lone.k); later(lone.x, lone.y, () => connect(lone, core), 'sortie ' + lone.k); return; }
    S.refed = S.refed || {}; const starving = W.list.find(b => b.in && b.st === 1 && b.ef < .05 && b.miss >= 0 && W.t - b.born > 40 && (S.refed[b.id] || 0) < 6 && W.t - (S.refT?.[b.id] || 0) > 40);
    if (starving) { S.refed[starving.id] = (S.refed[starving.id] || 0) + 1; (S.refT ||= {})[starving.id] = W.t; const i = starving.miss; log('relance', starving.k, ITEMS_N[i]); const n = S.refed[starving.id]; later(starving.x, starving.y, () => n % 2 ? feedFrom(i, starving) : feed(i, starving) || feedFrom(i, starving), 'relance ' + starving.k); return; }
    const kind = W.stage >= 3 && G.canPay(G.costOf('tesla')) && count('tesla') * 2 < count('laser') ? 'tesla' : W.stage >= 2 && G.canPay(G.costOf('laser')) && count('laser') < count('gun') ? 'laser' : 'gun';
    const h = hotSpot(); if (h && money(kind)) { const sp = gunSpot(h.x, h.y, 6); if (sp) { placeGun(sp[0], sp[1], kind); return; } }
    if (count('gun') + count('laser') + count('tesla') < T.gun && money('gun')) { addGun(kind); return; }
    if ((W.sat < .97 || W.pgen - W.puse < 4) && W.t - (S.pwT || 0) > 6) { S.pwT = W.t; if (G.unlocked('gener') && count('gener') < 6 && money('gener')) { if (addGener()) return; } if (money('solar') && addSolar()) return; }
    /* plus de fer brut pour construire : on mine à la main en attendant */
    if (W.inv[FER] < 12 && have('dFER') < 2 + W.stage) { const c = nearestOre(FER); if (c) { later(c[0], c[1], () => { for (let n = 0; n < 6; n++) { P.mt = 0; G.playerAct(c[0], c[1]); } return true; }, 'minage'); } }
    const order = [['dFER', () => addDrill(FER)], ['smelt', () => addSmelterCell()], ['dCUI', () => addDrill(CUI)], ['assem', () => addCell('assem', CUI, 1)], ['munit', () => addCell('munit', CUI, 1)], ['forge', () => addCell('forge', CAR, 1)], ['synth', () => addCell('synth', CRI, 1)], ['react', () => addMachine('react')]];
    for (const [n, f] of order) { if (!T[n] || have(n) >= T[n]) continue; const k = n[0] === 'd' && n.length === 4 ? 'drill' : n; if (!G.unlocked(k) || !money(k)) continue; if ((S.fails[n] || 0) > 6) continue; if (f()) return; S.fails[n] = (S.fails[n] || 0) + 1; log('pas de place pour', n); }
    /* surplus : recherche */
    if (W.stage >= 1) for (const t of ['mach', 'drill', 'dmg', 'belt', 'hp']) { const c = G.techCost(t); if (Object.keys(c).every(i => W.inv[i] > c[i] * 2.5 + 60)) { G.research(t); log('recherche', t); return; } }
  }

  /* ---------- boucle ---------- */
  const maxT = o.maxT || 60 * 45; let res = null, lastLog = 0;
  while (!W.over && W.t < maxT) {
    if (P.dead) { if (!S.lastDead) { S.deaths++; S.lastDead = 1; Q.length = 0; S.path = null; } } else S.lastDead = 0;
    /* pendant une vague, le personnage se replie près du noyau */
    const danger = P.hp < P.hpMax * .55 && W.foes.some(f => Math.hypot(f.x - P.x, f.y - P.y) < 9);
    if (danger && !P.dead) approach(cx, cy + 3.5, 2.5); else if (!P.dead) { runQueue(); if (!Q.length && W.t - (S.th || 0) > .5) { S.th = W.t; think(); } }
    G.tick();
    if (o.verbose && W.t - lastLog > 60) { lastLog = W.t; log(`étage ${W.stage} vague ${W.wave} bât ${W.list.length} inv ${W.inv.join(',')} énergie ${Math.round(W.puse)}/${Math.round(W.pgen)} noyau ${Math.round(W.core.hp)} morts ${S.deaths} file ${Q.length} ${Q[0] ? Q[0].why + '@' + Q[0].x + ',' + Q[0].y + ' essais ' + Q[0].tries : ''} joueur ${P.x.toFixed(1)},${P.y.toFixed(1)}`); }
  }
  res = { lvl: o.lvl, seed: o.seed, biome: W.biome, win: W.over === 1, t: W.t, stage: W.stage, wave: W.wave, deaths: S.deaths, n: W.list.length, reason: W.over === 1 ? '' : W.over === -1 ? 'noyau détruit' : `temps écoulé (étage ${W.stage})`, splits: (W.splits || []).map(Math.round) };
  return res;
}
const fmt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

if (require.main === module) {
  const a = process.argv.slice(2), r = (a[0] || '1..10').split('..').map(Number), lv = r.length > 1 ? r : [r[0], r[0]], ns = +(a[1] || 3), v = a[2] === 'v';
  const rows = [];
  for (let l = lv[0]; l <= lv[1]; l++) {
    const res = []; for (let s = 0; s < ns; s++) { const t0 = Date.now(); const x = play({ lvl: l, seed: 'BOT-' + l + '-' + (a[3] !== undefined ? +a[3] + s : s), verbose: v, maxT: a[4] ? +a[4] * 60 : undefined }); x.ms = Date.now() - t0; res.push(x); console.log(`monde ${l} graine ${s} ${x.biome.padEnd(9)} ${x.win ? 'GAGNÉ ' + fmt(x.t) : 'PERDU ' + fmt(x.t) + ' ' + x.reason} vagues ${x.wave} morts ${x.deaths} bât ${x.n} étages ${x.splits.map(fmt).join(' ')} (${x.ms} ms)`); }
    const w = res.filter(x => x.win), avg = w.length ? w.reduce((s, x) => s + x.t, 0) / w.length : NaN; rows.push([l, w.length + '/' + res.length, isNaN(avg) ? '-' : fmt(avg)]);
  }
  console.log('\nmonde | gagnés | temps moyen'); for (const r of rows) console.log(String(r[0]).padStart(5), '|', r[1].padStart(6), '|', r[2]);
}
module.exports = { play };
