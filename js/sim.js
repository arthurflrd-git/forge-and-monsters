/* Forge & Monster's — simulation (sans aucun affichage, pas fixe de 1/30 s) */
let W = null;
const DT = 1 / 30, OUTCAP = 4;
let sfx = () => { };
let ID = 1;

/* ---------- création d'une partie ---------- */
function newRun(o = {}) { return Object.assign({ mode: 'exp', lvl: 1, seed: 1, total: 0, perks: {}, times: [], kills: 0 }, o); }

function newWorld(run, o = {}) {
  const seed = hashStr(run.seed + '#' + run.lvl), r = rng(seed ^ 0xabc), cm = run.camp ? campById(run.camp) : null;
  const biome = o.biome || (cm && BIOMES[cm.biome] ? cm.biome : '') || run.biome || pickBiome(run, r), bio = BIOMES[biome];
  o = Object.assign({}, o); if (!o.N) o.N = o.lesson || run.mode === 'lesson' ? MAP : BIG;
  const g = genWorld(seed, biome, run.lvl, o);
  W = {
    run, seed, biome, N: g.N, ter: g.ter, ore: g.ore, nests: g.nests, patches: g.patches, shape: g.shape,
    grid: new Array(g.N * g.N).fill(null), list: [], foes: [], shots: [], ghosts: [], undo: [], fx: [],
    inv: new Array(NI).fill(0), made: new Array(NI).fill(0), t: 0, tod: .12 + r() * .25, stage: 0, tech: { drill: 0, mach: 0, belt: 0, pow: 0, dmg: 0, hp: 0 },
    pb: [], cb: [], sec: 0, sat: 1, pgen: CORE_POWER, puse: 0, m: {}, wave: 0, nextWave: 0, spawnQ: [], flow: null, dirty: true,
    we: 'clair', weI: 0, weT: 0, weN: '', launch: -1, over: 0, kills: 0, free: 0, lesson: o.lesson || null, noWaves: !!o.noWaves, r,
    rich: g.rich, reveal: new Uint8Array(g.N * g.N), revN: 0, wires: [], pdirty: 1, allPow: o.lesson ? 1 : 0, player: null, why: '', others: [], fid: 0
  };
  W.inv[FER] = 130; W.inv[PLA] = 12; W.inv[CUI] = 10; W.inv[MUN] = 30;
  const st = run.perks.start || 0; W.inv[FER] += 60 * st; W.inv[PLA] += 15 * st;
  const c = (W.N - 1) / 2; W.core = addB('core', c - 1.5, c - 1.5, 0);
  const we0 = bio.we[Math.floor(r() * bio.we.length)]; W.we = o.weather || (cm && WEATHER[cm.we] ? cm.we : '') || we0; W.weT = 80 + r() * 50; W.weI = 1;
  /* règles : bac à sable, survie, mission de campagne (voir data.js) */
  W.sb = run.sb && !o.lesson ? 1 : 0; W.surv = run.surv && !o.lesson ? 1 : 0; W.goal = cm && !o.lesson ? cm.goal : null; W.ban = cm && cm.ban ? cm.ban.slice() : null; W.eliteK = 0; W.bossK = 0;
  if (W.sb) { W.noWaves = !run.waves; W.inv.fill(5000); }
  if (cm) { if (cm.noWaves) W.noWaves = true; for (const i in cm.inv || {}) W.inv[i] += cm.inv[i]; if (cm.night) W.tod = .56; }
  refreshMods(); W.nextWave = W.surv ? SURV.first : waveGap(0) + 80;
  for (const b of W.list) b.hp = b.mhp = maxHp(b);
  W.player = newPlayer(); reveal(W.player.x, W.player.y, FOG_R);
  return W;
}
function pickBiome(run, r) { let b; do b = BIOME_IDS[Math.floor(r() * BIOME_IDS.length)]; while (b === run.last && BIOME_IDS.length > 1); return b; }
const waveGap = () => (W.surv ? Math.max(SURV.gapMin, SURV.gap - W.wave * SURV.shrink) : Math.max(WAVE.gapMin, WAVE.gap - W.run.lvl * WAVE.gapLvl)) * (1 + (W.m.calm || 0));
const isLast = () => W.stage >= STAGES.length;

/* ---------- multiplicateurs : recherche, bonus, biome, météo ---------- */
function refreshMods() {
  const P = {}, bm = BIOMES[W.biome].mod, wm = WEATHER[W.we].m, I = W.weI;
  for (const k in W.run.perks) if (PERKS[k]) for (const j in PERKS[k].m) P[j] = (P[j] || 0) + PERKS[k].m[j] * W.run.perks[k];
  const p = k => 1 + (P[k] || 0) + (bm[k] || 0), t = k => 1 + W.tech[k] * TECH[k].v, w = k => 1 + ((wm[k] ?? 1) - 1) * I;
  const day = Math.max(0, Math.sin(W.tod * Math.PI * 2)); W.day = clamp(day * 1.8, 0, 1);
  W.m = {
    drill: p('drill') * t('drill'), mach: p('mach') * t('mach') * w('mach'), belt: p('belt') * t('belt') * w('belt'),
    pow: (1 + (P.pow || 0)) * t('pow'), solar: Math.max(.1, (1 + (bm.solar || 0)) * w('solar') * lerp(.4, 1, W.day)), gen: (1 + (bm.gen || 0)) * w('gen'),
    dmg: p('dmg') * t('dmg'), hp: p('hp') * t('hp'), range: p('range') * w('range'), tesla: w('tesla'), laser: w('laser'), frag: w('frag'),
    foe: (1 + (bm.foe || 0)) * w('foe'), crystal: 1 + (bm.crystal || 0), calm: P.calm || 0,
    cost: Math.max(.4, 1 + (bm.cost || 0) + (P.cost || 0)), req: Math.max(.4, 1 + (P.req || 0)) * (1 + WAVE.req * (W.run.lvl - 1))
  };
}
const lvlK = b => 1 + (b.lv - 1) * .5;
const maxHp = b => B[b.k].hp * W.m.hp * (1 + (b.lv - 1) * .4);
const costOf = (k, mul = 1) => { const o = {}; for (const i in B[k].cost) o[i] = Math.max(1, Math.round(B[k].cost[i] * W.m.cost * mul)); return o; };
const upCost = b => { const o = {}; for (const i in B[b.k].cost) o[i] = Math.ceil(B[b.k].cost[i] * 1.8 * b.lv * W.m.cost); if (b.lv === 2) o[ALL] = (o[ALL] || 0) + 4; else o[PLA] = (o[PLA] || 0) + 5; return o; };
const techCost = k => { const o = {}; for (const i in TECH[k].cost) o[i] = Math.round(TECH[k].cost[i] * Math.pow(TECH_G, W.tech[k])); return o; };
const canPay = c => { for (const i in c) if (W.inv[i] < c[i]) return false; return true; };
const pay = (c, s = 1) => { for (const i in c) W.inv[i] -= c[i] * s; };
const stageNeed = () => { const o = {}, s = STAGES[W.stage]; if (!s) return o; if (W.lesson?.need) return W.lesson.need[W.stage] || {}; for (const i in s.need) o[i] = Math.ceil(s.need[i] * W.m.req); return o; };
const unlocked = k => W.lesson?.only ? W.lesson.only.includes(k) : W.ban && W.ban.includes(k) ? false : W.sb ? true : B[k].st <= W.stage;
/* objectif d'une mission de campagne : valeur atteinte (voir CAMPAIGN.goal) */
function goalVal() {
  const g = W.goal; if (!g) return 0;
  if (g.t === 'make') return W.made[g.i] || 0; if (g.t === 'kills') return W.kills; if (g.t === 'stage') return W.stage;
  if (g.t === 'waves') return Math.max(0, W.wave - (W.foes.length || W.spawnQ.length ? 1 : 0)); return W.stage;
}
const goalN = () => !W.goal ? 0 : W.goal.t === 'portal' ? STAGES.length : W.goal.n;
const goalDone = () => !!W.goal && W.goal.t !== 'portal' && goalVal() >= W.goal.n;
const catOf = k => B[k].cat;

/* ---------- pose et retrait ---------- */
const at = (x, y) => x < 0 || y < 0 || x >= W.N || y >= W.N ? null : W.grid[y * W.N + x];
const terAt = (x, y) => x < 0 || y < 0 || x >= W.N || y >= W.N ? 2 : W.ter[y * W.N + x];
function addB(k, x, y, d = 0, lv = 1, id = 0) {
  if (id >= ID) ID = id + 1; const D = B[k], b = { id: id || ID++, k, x, y, s: D.s, d, lv, hp: 1, mhp: 1, ef: 0, st: 0, rr: 0, a: 0, born: W.t };
  if (BELTLIKE[k]) { b.it = []; b.seen = 0; b.fr = 0; if (k === 'cross') b.ln = [[], [], [], []]; if (k === 'sort') b.f = -1; if (k === 'tun') b.rl = 0; if (k === 'split' || k === 'sort') b.out = 15 & ~(1 << (d + 2) % 4); }
  if (D.r) { b.in = {}; for (const [i] of D.r.in) b.in[i] = 0; b.o = 0; b.pr = 0; b.on = 0; b.miss = -1; }
  if (k === 'drill') { b.o = 0; b.pr = 0; Object.assign(b, drillInfo(x, y)); }
  if (k === 'gener') { b.fuel = 0; b.burn = 0; }
  if (k === 'unload') { b.f = -1; b.pr = 0; b.rv = 25; }
  if (k === 'arm') { b.h = -1; b.sw = 0; b.f = -1; }
  if (k === 'chest') { b.c = new Array(NI).fill(0); b.n = 0; }
  if (k === 'gun') b.am = 20;
  if (D.rng) { b.cd = 0; b.tg = null; b.a = -Math.PI / 2; }
  for (let j = 0; j < D.s; j++) for (let i = 0; i < D.s; i++) W.grid[(y + j) * W.N + x + i] = b;
  W.list.push(b); b.mhp = b.hp = W.m.hp ? maxHp(b) : D.hp; W.dirty = true; W.pdirty = 1; W.topo = (W.topo || 0) + 1;
  if (W.reveal) reveal(x + D.s / 2, y + D.s / 2, FOG_R);
  if (W.player && !BELTLIKE[k]) unstick(b);
  if (W.nl) W.nl.t.add(b);
  return b;
}
function removeB(b) {
  /* on ne vide que les cases qui pointent encore vers ce bâtiment (voir fits plus bas) */
  for (let j = 0; j < b.s; j++) for (let i = 0; i < b.s; i++) { const n = (b.y + j) * W.N + b.x + i; if (W.grid[n] === b) W.grid[n] = null; }
  const n = W.list.indexOf(b); if (n >= 0) W.list.splice(n, 1); b.dead = 1; W.dirty = true; W.pdirty = 1; W.topo = (W.topo || 0) + 1;
  if (W.nl) W.nl.rm.push(b);
}
/* coop : signale à l'hôte qu'un réglage du bâtiment a changé (sens, filtre, sorties…) */
const touchB = b => { if (W.nl && b) W.nl.t.add(b); };
/* l'empreinte entière est-elle libre et constructible ?
   CAUSE DES CONVOYEURS BLOQUÉS : rebuildGhosts (bouton clé) et undo ne vérifiaient que la case en haut à gauche.
   Une machine 2×2 détruite puis relevée écrasait dans W.grid les convoyeurs posés entre-temps sur ses trois autres cases.
   Ces convoyeurs restaient dans W.list (ils tournaient et s'affichaient) mais la grille ne les voyait plus : la ligne en amont
   livrait dans la machine (refus, donc arrêt définitif), et à la démolition de la machine removeB vidait les cases,
   laissant des convoyeurs fantômes impossibles à sélectionner. Le joueur devait reposer une ligne à côté. */
function fits(k, x, y) {
  const s = B[k].s;
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const X = x + i, Y = y + j, t = terAt(X, Y); if (t === 2 || (t === 1 && !BELTLIKE[k]) || at(X, Y)) return false; }
  return true;
}
function drillInfo(x, y) {
  const c = [0, 0, 0, 0], q = [0, 0, 0, 0]; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const n = (y + j) * W.N + x + i, o = terAt(x + i, y + j) === 2 ? -1 : W.ore[n]; if (o >= 0) { c[o]++; q[o] += W.rich ? W.rich[n] / 10 : 1; } }
  let o = 0; for (let i = 1; i < 4; i++) if (c[i] > c[o]) o = i; return { ore: o, cnt: c[o], q: c[o] ? q[o] / c[o] : 1 };
}
const drillRate = b => b.cnt * .25 * (b.q || 1) * (b.ore === CRI ? .7 * W.m.crystal : 1) * W.m.drill * lvlK(b);
const defRv = i => i <= ALL ? 25 : 0;
const nearCore = (x, y) => { for (let d = 0; d < 4; d++) if (at(x + DX[d], y + DY[d])?.k === 'core') return true; return false; };

/* renvoie '' si la pose est possible, sinon la raison */
function whyNot(k, x, y, ext = 0) {
  const s = B[k].s; let ground = 0;
  if (!unlocked(k)) return 'Pas encore débloqué';
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
    const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= W.N || Y >= W.N) return 'Hors de la carte';
    const t = terAt(X, Y); if (t === 2) return 'La roche bloque';
    if (t === 1 && !BELTLIKE[k]) return 'Seuls les convoyeurs passent ici';
    const b = at(X, Y); if (b && !(BELTLIKE[k] && BELTLIKE[b.k] && b.k !== k)) return 'Case occupée'; ground++;
  }
  if (k === 'drill' && !drillInfo(x, y).cnt) return 'À poser sur un gisement';
  if (k === 'unload' && !nearCore(x, y)) return 'À coller contre le noyau central';
  const pl = W.player; if (pl && !W.lesson) { if (pl.dead) return 'Personnage à terre'; if (!inReach(x + s / 2 - .5, y + s / 2 - .5, Math.max(ext, BELTLIKE[k] ? Math.max(0, PLAYER.beltReach - pl.reach) : 0))) return 'Trop loin'; }
  if (!canPay(costOf(k))) return 'Ressources insuffisantes';
  return '';
}
const snap = b => ({ k: b.k, x: b.x, y: b.y, d: b.d, lv: b.lv, f: b.f, rv: b.rv, out: b.out, fr: b.fr, rl: b.rl });
const restore = (b, s) => { if (s.f !== undefined) b.f = s.f; if (s.rv !== undefined) b.rv = s.rv; if (s.out !== undefined) b.out = s.out; if (s.fr) b.fr = s.fr; if (s.rl) b.rl = s.rl; return b; };
function pushUndo(ops) { if (ops.length) { W.undo.push(ops); if (W.undo.length > 40) W.undo.shift(); } }
/* contenu d'un bâtiment rendu au stock du noyau (démolition) : rien ne se perd, rien ne se duplique */
function refund(b) {
  const g = (i, n = 1) => { if (i >= 0 && n > 0) W.inv[i] += n; };
  if (b.it) for (const t of b.it) g(t.i); if (b.ln) for (const l of b.ln) for (const t of l) g(t.i);
  if (b.in) { for (const i in b.in) g(+i, b.in[i]); g(B[b.k].r.out, b.o); if (b.on) for (const [i, n] of B[b.k].r.in) g(i, n); }
  if (b.k === 'drill') g(b.ore, b.o); if (b.k === 'gener') g(CAR, b.fuel); if (b.c) b.c.forEach((n, i) => g(i, n)); if (b.k === 'arm') g(b.h);
}
/* un convoyeur remplacé par un autre élément de transport garde ses objets */
function moveItems(o, b) {
  const src = (o.ln ? o.ln.flat() : o.it || []).sort((u, v) => v.p - u.p), a = []; o.it = []; if (o.ln) o.ln = [[], [], [], []];
  for (const t of src) { if (a.length && t.p > a[a.length - 1].p - GAP) t.p = a[a.length - 1].p - GAP; if (t.p < 0) W.inv[t.i]++; else a.push(t); }
  if (b.ln) b.ln[o.d] = a; else if (b.it) { b.it = a; for (const t of a) b.seen |= 1 << t.i; } else for (const t of a) W.inv[t.i]++;
}
function build(k, x, y, d = 0, ops = null) {
  if (whyNot(k, x, y)) return null; const own = !ops; ops = ops || [];
  const old = at(x, y); if (old) { ops.push({ t: 'del', s: snap(old) }); pay(costOf(old.k), -1); if (BELTLIKE[k]) d = old.d; removeB(old); }
  pay(costOf(k)); const b = addB(k, x, y, d); ops.push({ t: 'add', b });
  if (old) { if (BELTLIKE[k]) moveItems(old, b); else refund(old); if (old.fr && k === 'belt') b.fr = old.fr; }
  if (k === 'unload') b.f = PLA;
  W.fx.push({ t: 'place', x: x + b.s / 2, y: y + b.s / 2, s: b.s }); if (own) pushUndo(ops); return b;
}
function sell(b, ops = null) {
  if (!b || b.k === 'core' || b.lock || b.dead) return false; const own = !ops; ops = ops || []; ops.push({ t: 'del', s: snap(b) });
  pay(costOf(b.k), -1); refund(b); removeB(b); W.fx.push({ t: 'sell', x: b.x + b.s / 2, y: b.y + b.s / 2 }); if (own) pushUndo(ops); return true;
}
function undo() {
  const ops = W.undo.pop(); if (!ops) return false;
  for (const o of ops.reverse()) {
    if (o.t === 'add') { const b = o.b; if (!b.dead) { pay(costOf(b.k), -1); refund(b); removeB(b); } }
    else if (o.t === 'del') { const s = o.s; if (fits(s.k, s.x, s.y) && canPay(costOf(s.k))) { pay(costOf(s.k)); restore(addB(s.k, s.x, s.y, s.d, s.lv), s); } }
    else if (o.t === 'dir') { if (!o.b.dead) { o.b.d = o.d; W.dirty = true; touchB(o.b); } }
    else if (o.t === 'fr') { if (!o.b.dead) { o.b.fr = o.v; touchB(o.b); } }
    else if (o.t === 'out') { if (!o.b.dead) { o.b.out = o.v; touchB(o.b); } }
    else if (o.t === 'cfg') { if (!o.b.dead) { o.b[o.f] = o.v; touchB(o.b); } }
  }
  return true;
}
function upgrade(b) { if (!b || b.dead || b.lv >= 3) return false; const c = upCost(b); if (!canPay(c)) return false; pay(c); b.lv++; b.mhp = maxHp(b); b.hp = b.mhp; W.pdirty = 1; touchB(b); W.fx.push({ t: 'up', x: b.x + b.s / 2, y: b.y + b.s / 2, s: b.s }); return true; }
function research(k) { const c = techCost(k); if (!canPay(c)) return false; pay(c); W.tech[k]++; refreshMods(); if (k === 'hp') for (const b of W.list) { const m = maxHp(b); b.hp *= m / b.mhp; b.mhp = m; } return true; }
/* réglages d'un bâtiment (passent par ici pour pouvoir être relayés en coop) */
function turnBelt(b) { if (!b || b.dead || b.k !== 'belt') return false; pushUndo([{ t: 'dir', b, d: b.d }]); b.d = (b.d + 1) % 4; W.dirty = true; touchB(b); return true; }
function turnB(b) { if (!b || b.dead || !B[b.k].dir) return false; const o = b.out; b.d = (b.d + 1) % 4; if (o !== undefined) b.out = ((o << 1) | (o >> 3)) & 15; W.dirty = true; touchB(b); return true; }
function setF(b, v) { if (!b || b.dead || b.f === undefined) return false; v = +v; b.f = b.f === v ? -1 : v; if (b.k === 'unload') b.rv = defRv(b.f); touchB(b); return true; }
function setRv(b, v) { if (!b || b.dead || b.k !== 'unload') return false; b.rv = +v || 0; touchB(b); return true; }
function togOut(b, d) { if (!b || b.dead || b.out === undefined) return false; b.out ^= 1 << (d & 3); touchB(b); return true; }
function rebuildGhosts() {
  let n = 0; const ops = []; for (const g of W.ghosts.slice()) { if (!B[g.k] || !fits(g.k, g.x, g.y) || !canPay(costOf(g.k))) continue; pay(costOf(g.k)); const b = restore(addB(g.k, g.x, g.y, g.d, g.lv), g); ops.push({ t: 'add', b }); W.fx.push({ t: 'place', x: g.x + b.s / 2, y: g.y + b.s / 2, s: b.s }); W.ghosts.splice(W.ghosts.indexOf(g), 1); n++; }
  pushUndo(ops); return n;
}
/* ---------- plans : copier une zone, la coller ailleurs (en coop : commande « bp » exécutée par l'hôte) ----------
   bp = { w, h, L: [[k, dx, dy, d, lv, cfg]] }, positions relatives au coin haut gauche ; cfg = [f, rv, out, fr, rl] comme en coop.
   Seuls les bâtiments entièrement dans la zone sont copiés (pas le noyau). Le collage saute les cases occupées ou interdites,
   compte ce qui est trop loin ou trop cher, et forme une seule étape d'annulation. */
const BP_MAX = 400;
function copyBP(x0, y0, x1, y1) {
  if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; const L = [], seen = new Set();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const b = at(x, y); if (!b || seen.has(b) || b.k === 'core') continue; seen.add(b); if (b.x < x0 || b.y < y0 || b.x + b.s - 1 > x1 || b.y + b.s - 1 > y1) continue;
    L.push([b.k, b.x - x0, b.y - y0, b.d, 1, [b.f ?? null, b.rv ?? null, b.out ?? null, b.fr || 0, b.rl || 0]]);
  }
  return L.length ? { w: x1 - x0 + 1, h: y1 - y0 + 1, L: L.slice(0, BP_MAX) } : null;
}
const rot4 = m => ((m << 1) | (m >> 3)) & 15;
/* quart de tour horaire : (dx, dy) -> (h - dy - s, dx), sens +1, masques de sorties et d'entrées décalés d'un cran */
function rotBP(bp) {
  return { w: bp.h, h: bp.w, L: bp.L.map(([k, dx, dy, d, lv, c]) => { const s = B[k] ? B[k].s : 1, n = Array.isArray(c) ? c.slice() : [null, null, null, 0, 0]; if (n[2] !== null && n[2] !== undefined) n[2] = rot4(n[2]); n[3] = rot4(n[3] || 0); return [k, bp.h - dy - s, dx, (d + 1) & 3, lv, n]; }) };
}
const bpCost = bp => { const c = {}; for (const e of bp.L) if (B[e[0]] && e[0] !== 'core') { const o = costOf(e[0]); for (const i in o) c[i] = (c[i] || 0) + o[i]; } return c; };
function pasteBP(bp, x, y) {
  const ops = [], res = { n: 0, miss: 0, far: 0, poor: 0 }; if (!bp || !Array.isArray(bp.L)) return res; x |= 0; y |= 0;
  const ext = W.player ? Math.max(0, PLAYER.beltReach - W.player.reach) : 0;
  const L = bp.L.slice(0, BP_MAX).filter(e => Array.isArray(e)).sort((a, b) => (BELTLIKE[a[0]] ? 1 : 0) - (BELTLIKE[b[0]] ? 1 : 0));
  for (const [k, dx, dy, d, , c] of L) {
    if (typeof k !== 'string' || !Object.prototype.hasOwnProperty.call(B, k) || k === 'core') { res.miss++; continue; } const X = x + (dx | 0), Y = y + (dy | 0);
    if (!fits(k, X, Y)) { res.miss++; continue; } const w = whyNot(k, X, Y, ext);
    if (w) { if (w === 'Trop loin') res.far++; else if (w === 'Ressources insuffisantes') res.poor++; else res.miss++; continue; }
    const b = build(k, X, Y, d & 3, ops); if (!b) { res.miss++; continue; } res.n++;
    if (Array.isArray(c)) { if (c[0] !== null && c[0] !== undefined && b.f !== undefined) b.f = clamp(c[0] | 0, -1, NI - 1); if (c[1] !== null && c[1] !== undefined && b.k === 'unload') b.rv = +c[1] || 0; if (c[2] !== null && c[2] !== undefined && b.out !== undefined) b.out = c[2] & 15; if (b.it) b.fr = (c[3] | 0) & 15; if (b.k === 'tun') b.rl = c[4] ? 1 : 0; touchB(b); }
  }
  pushUndo(ops); W.dirty = true; W.bpN = (W.bpN || 0) + (res.n ? 1 : 0); return res;
}
function mineHand(x, y) { if (W.player && !W.lesson && !inReach(x, y)) return -1; const o = terAt(x, y) < 2 && !at(x, y) ? W.ore[y * W.N + x] : -1; if (o < 0) return -1; W.inv[o]++; stat(W.pb, o, 1); return o; }

/* ---------- tracé automatique d'un convoyeur ---------- */
const feeds = b => { const t = at(b.x + DX[b.d], b.y + DY[b.d]); if (!t) return false; if (BELTLIKE[t.k]) return t.k === 'cross' || takes(t, b.d); return t.k === 'core' || !!t.in || t.k === 'gener' || t.k === 'chest' || t.k === 'gun'; };
function planBelt(sx, sy, ex, ey) { const p = planBelt1(sx, sy, ex, ey, false); return p || (at(ex, ey)?.k !== 'core' ? null : planBelt1(sx, sy, ex, ey, true)); }
function toCore(b) { let n = 0; while (b && (b.k === 'belt' || b.k === 'tun') && n++ < 200) b = b.k === 'tun' && !b.rl ? mate(b) : at(b.x + DX[b.d], b.y + DY[b.d]); return !!b && b.k === 'core'; }
/* join : true = peut aussi finir sur une ligne qui mène au noyau ; 2 = doit finir sur une telle ligne (laisse les côtés du noyau libres) */
function planBelt1(sx, sy, ex, ey, join) {
  const N = W.N, S = at(sx, sy), E = at(ex, ey); if (S && E && S === E) return S && BELTLIKE[S.k] ? null : null;
  if (!S && sx === ex && sy === ey) return terAt(sx, sy) === 2 ? null : [{ x: sx, y: sy, d: -1, op: 'new' }];
  const free = (x, y) => x >= 0 && y >= 0 && x < N && y < N && terAt(x, y) !== 2 && !at(x, y);
  const D = new Map(), P = new Map(), h = new Heap(), key = (x, y, d) => (y * N + x) * 4 + d, near = new Map();
  /* éviter de longer une foreuse étrangère ou une machine : ça mélangerait les flux */
  const side = (x, y) => { const i = y * N + x; if (near.has(i)) return near.get(i); let c = 0; for (let d = 0; d < 4; d++) { const b = at(x + DX[d], y + DY[d]); if (b && b !== S && b !== E && (b.k === 'drill' || b.in)) c += b.k === 'drill' ? 2.2 : .9; } if (W.ore[i] >= 0) c += .25; if (nearCore(x, y)) c += 1.5; near.set(i, c); return c; };
  const LY = N * N * 4, tun = unlocked('tun'), hx = (x, y) => Math.max(0, Math.abs(x - ex) - 2) + Math.max(0, Math.abs(y - ey) - 2);
  const push = (x, y, d, c, p, op) => { const k = key(x, y, d); if ((D.get(k) ?? 1e9) <= c) return; D.set(k, c); P.set(k, { p, op }); const hx = Math.max(0, Math.abs(x - ex) - 2) + Math.max(0, Math.abs(y - ey) - 2); h.push([k, c], c + hx); };
  const enter = (x, y, d, c, p) => {
    if (x < 0 || y < 0 || x >= N || y >= N) return; const b = at(x, y);
    if (!b) { if (terAt(x, y) !== 2) push(x, y, d, c + 1 + side(x, y), p, 'new'); return; }
    if (b === E || b === S) return;
    if (b.k === 'cross' || (b.k === 'belt' && b.d % 2 !== d % 2 && straight(b))) push(x, y, d, c + 2.2, p, 'cross');
  };
  let startOp = null;
  if (!S) { if (!free(sx, sy)) return null; for (let d = 0; d < 4; d++) push(sx, sy, d, 1, null, 'new'); }
  else if (BELTLIKE[S.k]) {
    if (S.k === 'cross') return null; const fl = feeds(S) || S.k !== 'belt'; startOp = S.k !== 'belt' ? null : fl ? 'split' : 'turn';
    if (startOp === 'split' && !unlocked('split')) return null;
    for (let d = 0; d < 4; d++) { if (d === (S.d + 2) % 4 || (S.k === 'belt' && fl && d === S.d)) continue; enter(sx + DX[d], sy + DY[d], d, d === S.d ? 0 : .3, { root: d }); }
  } else if (E && E.k === 'belt' && perim(S).some(q => at(q[0], q[1]) === E && takes(E, q[2]))) return [{ x: E.x, y: E.y, d: E.d, op: 'link', fr: perim(S).find(q => at(q[0], q[1]) === E && takes(E, q[2]))[2] }];
  else for (let i = 0; i < S.s; i++) { const c = [[S.x + S.s, S.y + i, 0], [S.x + i, S.y + S.s, 1], [S.x - 1, S.y + i, 2], [S.x + i, S.y - 1, 3]]; for (const [x, y, d] of c) enter(x, y, d, 0, { root: d }); }
  const goal = (x, y, d) => { if (!E) return x === ex && y === ey; const X = x + DX[d], Y = y + DY[d], t = at(X, Y); if (join && t && t.k === 'belt' && t !== S && takes(t, d) && toCore(t)) return true; if (t !== E || (join === 2 && E.k === 'core')) return false; if (E.k === 'cross') return false; if (BELTLIKE[E.k]) return takes(E, d); return true; };
  let end = null, n = 0;
  while (h.size && n++ < 14000) {
    const [k, c] = h.pop(); if (D.get(k) < c) continue; const ly = k / LY | 0, k0 = k % LY, d = k0 & 3, i = k0 >> 2, x = i % N, y = i / N | 0, op = P.get(k).op;
    if (ly === 1) { for (let n = 2; n <= TUN; n++) { const X = x + DX[d] * n, Y = y + DY[d] * n, m = at(X - DX[d], Y - DY[d]); if (m && m.k === 'tun' && m.d % 2 === d % 2) break; if (!free(X, Y)) continue; const kk = key(X, Y, d) + 2 * LY, cc = c + n * .8 + side(X, Y); if ((D.get(kk) ?? 1e9) > cc) { D.set(kk, cc); P.set(kk, { p: { k }, op: 'tout' }); h.push([kk, cc], cc + hx(X, Y)); } } continue; }
    if (goal(x, y, d) && op !== 'none') { if (!(op === 'cross' && !E)) { end = k; break; } }
    if (op === 'cross' || op === 'tout') { enter(x + DX[d], y + DY[d], d, c, { k }); continue; }
    enter(x + DX[d], y + DY[d], d, c, { k });
    if (tun && op === 'new' && P.get(k).ed === undefined) { const kk = k0 + LY, cc = c + 5; if ((D.get(kk) ?? 1e9) > cc) { D.set(kk, cc); P.set(kk, { p: P.get(k).p, op: 'tin' }); h.push([kk, cc], cc + hx(x, y)); } }
    for (const t of [(d + 1) % 4, (d + 3) % 4]) { const kk = key(x, y, t), cc = c + .7; if ((D.get(kk) ?? 1e9) > cc) { D.set(kk, cc); P.set(kk, { p: P.get(k).p, op: 'new', ed: 1 }); h.push([kk, cc], cc + Math.max(0, Math.abs(x - ex) - 2) + Math.max(0, Math.abs(y - ey) - 2)); } }
  }
  if (end === null) return null;
  const out = []; let k = end, root = -1;
  for (; ;) { const k0 = k % LY, d = k0 & 3, i = k0 >> 2, q = P.get(k); out.push({ x: i % N, y: i / N | 0, d, op: q.op }); if (!q.p) break; if (q.p.root !== undefined) { root = q.p.root; break; } k = q.p.k; }
  out.reverse(); if (S && !BELTLIKE[S.k]) out[0].fr = root; if (startOp) out.unshift({ x: sx, y: sy, d: startOp === 'turn' ? root : S.d, op: startOp, br: root });
  else if (S && (S.k === 'split' || S.k === 'sort')) out.unshift({ x: sx, y: sy, d: S.d, op: 'open', br: root });
  return out;
}
function straight(b) { /* convoyeur droit, sans apport latéral */
  for (const e of [(b.d + 1) % 4, (b.d + 3) % 4]) { const t = at(b.x - DX[e], b.y - DY[e]); if (t && BELTLIKE[t.k] && (t.k === 'cross' ? t.ln[e].length : t.k === 'belt' || t.k === 'tun' ? t.d === e && !(t.k === 'tun' && !t.rl) : t.out & 1 << e)) return false; } return true;
}
function planCost(plan) { const c = {}; const add = (k, s = 1) => { const o = costOf(k); for (const i in o) c[i] = (c[i] || 0) + o[i] * s; }; for (const p of plan) { if (p.op === 'new') add('belt'); else if (p.op === 'tin' || p.op === 'tout') add('tun'); else if (p.op === 'cross' && at(p.x, p.y)?.k !== 'cross') { add('cross'); add('belt', -1); } else if (p.op === 'split') { add('split'); add('belt', -1); } } return c; }
/* raison pour laquelle un tracé ne peut pas être construit ('' si possible) */
function beltWhy(plan) {
  if (!plan || !plan.length) return 'Aucun chemin possible jusque-là';
  const pl = W.player; if (pl && !W.lesson) { if (pl.dead) return 'Personnage à terre'; for (const p of plan) if (p.op !== 'link' && p.op !== 'open' && !inReach(p.x, p.y, Math.max(0, PLAYER.beltReach - pl.reach))) return 'Trop loin'; }
  if (!canPay(planCost(plan))) return 'Ressources insuffisantes';
  return '';
}
function buildBelt(plan, rot = 0) {
  W.why = beltWhy(plan); if (W.why) return false; const ops = [];
  for (const p of plan) {
    const o = at(p.x, p.y);
    if (p.op === 'new') { if (o) continue; pay(costOf('belt')); const b = addB('belt', p.x, p.y, p.d < 0 ? rot : p.d); if (p.fr >= 0) b.fr = 1 << p.fr; ops.push({ t: 'add', b }); W.fx.push({ t: 'belt', x: p.x + .5, y: p.y + .5 }); }
    else if (p.op === 'tin' || p.op === 'tout') { if (o) continue; pay(costOf('tun')); const b = addB('tun', p.x, p.y, p.d); b.rl = p.op === 'tout' ? 1 : 0; if (p.fr >= 0) b.fr = 1 << p.fr; ops.push({ t: 'add', b }); }
    else if (p.op === 'turn') { ops.push({ t: 'dir', b: o, d: o.d }); o.d = p.d; W.dirty = true; touchB(o); }
    else if (o && ((p.op === 'cross' && o.k !== 'cross') || p.op === 'split')) { ops.push({ t: 'del', s: snap(o) }); pay(costOf('belt'), -1); removeB(o); pay(costOf(p.op)); const b = addB(p.op, p.x, p.y, o.d); moveItems(o, b); if (p.op === 'split') b.out = 1 << o.d | 1 << p.br; ops.push({ t: 'add', b }); }
    else if (p.op === 'link') { ops.push({ t: 'fr', b: o, v: o.fr }); o.fr |= 1 << p.fr; touchB(o); }
    else if (p.op === 'open') { ops.push({ t: 'out', b: o, v: o.out }); o.out |= 1 << p.br; touchB(o); }
  }
  pushUndo(ops); return true;
}

/* ---------- circulation des ressources ---------- */
function stat(buf, i, n) { (buf[W.sec % 30] ||= new Array(NI).fill(0))[i] += n; }
const rate = (buf, i) => { let s = 0; for (const b of buf) if (b) s += b[i] || 0; return s / clamp(W.t, 5, 30) * 60; };
const takes = (t, e) => { const f = (e + 2) % 4; if (t.k === 'tun') return !t.rl && e === t.d; return f !== t.d && (t.k === 'belt' || e === t.d || !(t.out & 1 << f)); };
const TP = -7; /* passage souterrain */
function mate(b) { if (b.mt && !b.mt.dead && b.mt.d === b.d) return b.mt; b.mt = null; for (let n = 1; n <= TUN; n++) { const t = at(b.x + DX[b.d] * n, b.y + DY[b.d] * n); if (t && t.k === 'tun' && t.d === b.d) { if (t.rl) b.mt = t; break; } } return b.mt; }
/* Espacement des objets (deuxième cause de blocage, plus rare) : un objet qui entre sur un convoyeur doit rester à GAP
   du dernier objet déjà présent, ET l'objet de tête d'une file ne doit pas s'approcher à moins de GAP du dernier objet
   de la file suivante. Avant, l'objet de tête avançait jusqu'au bout (p = 1) sans regarder la file suivante, et une entrée
   se faisait jusqu'à p = 0,3 avec un voisin à 0,34 : les écarts fondaient à chaque jonction. Sur une boucle fermée (ou
   alimentée par le côté) la boucle finissait surchargée et se figeait pour toujours, chaque tête attendant la suivante.
   room(a) : position maximale qu'un objet entrant peut prendre sur la file a (négative = pas encore de place). */
const room = a => a.length ? a[a.length - 1].p - GAP : 9;
function roomTo(t, e) { if (!t) return 9; if (t.k === 'cross') return room(t.ln[e]); if (t.it && BELTLIKE[t.k] && takes(t, e)) return room(t.it); return 9; }
/* objet de tête du convoyeur en amont dans l'axe, exprimé dans le repère de t (≤ 0), -9 s'il n'y en a pas */
function upFront(t) {
  const u = at(t.x - DX[t.d], t.y - DY[t.d]); if (!u) return -9;
  if (u.k === 'cross') { const l = u.ln[t.d]; return l.length ? l[0].p - 1 : -9; }
  if ((u.k === 'belt' || (u.k === 'tun' && u.rl)) && u.d === t.d && u.it.length) return u.it[0].p - 1;
  return -9;
}
/* accept(t, i, e, p, dry) : fait entrer la ressource i venant de la direction e ; dry = simple question, sans effet */
function accept(t, i, e, p = 0, dry = false) {
  if (!t) return false; const k = t.k;
  if (k === 'belt' || k === 'split' || k === 'sort' || k === 'tun') {
    const tp = p === TP; if (!tp && !takes(t, e)) return false; if (tp) p = 0;
    const a = t.it, r = room(a); if (r < 0) return false; const q = Math.max(0, Math.min(p, .3, r));
    if (!tp && e !== t.d && upFront(t) > q - GAP) return false;
    if (dry) return true; a.push({ i, p: q, e, v: 1 }); t.seen |= 1 << i; return true;
  }
  if (k === 'cross') { const a = t.ln[e], r = room(a); if (r < 0) return false; if (dry) return true; a.push({ i, p: Math.max(0, Math.min(p, r)), e, v: 1 }); return true; }
  if (k === 'core') { if (dry) return true; W.inv[i]++; W.made[i]++; t.pulse = 1; return true; }
  if (t.in) { if (t.in[i] === undefined) return false; const need = B[k].r.in.find(r => r[0] === i)[1]; if (t.in[i] >= need * 3) return false; if (!dry) t.in[i]++; return true; }
  if (k === 'gener') { if (i !== CAR || t.fuel >= 4) return false; if (!dry) t.fuel++; return true; }
  if (k === 'chest') { if (t.n >= B.chest.cap) return false; if (!dry) { t.c[i]++; t.n++; } return true; }
  if (k === 'gun') { if (i !== MUN || t.am > B.gun.ammo - 10) return false; if (!dry) t.am += 10; return true; }
  return false;
}
/* Destination finale d'une ligne (noyau, machine, coffre…), en suivant convoyeurs, tunnels et croisements ; null si
   elle se perd ou se partage (répartiteur, trieur). Mis en cache une seconde par convoyeur. */
function lineDest(t) {
  if (t.dsT === W.sec && t.dsV === W.topo) return t.ds; let b = t, e = t.d, n = 0, out = null;
  while (b && n++ < 400) {
    if (b.k === 'belt') { e = b.d; b = at(b.x + DX[e], b.y + DY[e]); }
    else if (b.k === 'tun') { e = b.d; b = b.rl ? at(b.x + DX[e], b.y + DY[e]) : mate(b); }
    else if (b.k === 'cross') b = at(b.x + DX[e], b.y + DY[e]);
    else { out = BELTLIKE[b.k] ? null : b; break; }
  }
  t.ds = out; t.dsT = W.sec; t.dsV = W.topo; return out;
}
const destTakes = (t, i) => { const d = lineDest(t); return !!d && (d.k === 'core' || d.k === 'chest' || (d.in && d.in[i] !== undefined) || (d.k === 'gener' && i === CAR) || (d.k === 'gun' && i === MUN)); };
function perim(b) { if (b.pm) return b.pm; const o = []; for (let i = 0; i < b.s; i++) o.push([b.x + b.s, b.y + i, 0], [b.x + i, b.y + b.s, 1], [b.x - 1, b.y + i, 2], [b.x + i, b.y - 1, 3]); return b.pm = o; }
function leads(t, e) { while (t && t.k === 'cross') t = at(t.x + DX[e], t.y + DY[e]); return !!t && (BELTLIKE[t.k] ? takes(t, e) : t.k === 'core' || !!t.in || t.k === 'gener'); }
/* une sortie existe-t-elle ? (sans tenir compte de l'encombrement) */
function hasOut(b, i) { return perim(b).some(q => { const t = at(q[0], q[1]); if (!t || t === b) return false; if (t.k === 'arm') return t.d === q[2]; if (t.k === 'cross') return leads(t, q[2]); if (BELTLIKE[t.k]) return takes(t, q[2]) && (t.k !== 'belt' || t.d === q[2] || !!(t.fr & 1 << q[2]) || b.k === 'drill' && !(t.seen & ~(1 << i)) && destTakes(t, i)); return t.k === 'core' || t.in && t.in[i] !== undefined || t.k === 'gener' && i === CAR; }); }
function dump(b, i) {
  const pm = perim(b), n = pm.length;
  for (let j = 0; j < n; j++) {
    const q = pm[(b.rr + j) % n], t = at(q[0], q[1]); if (!t || t === b || (b.k === 'unload' && t.k === 'core') || t.k === 'chest' || t.k === 'gun') continue;
    if (t.k === 'cross' && !leads(t, q[2])) continue;
    /* une machine ne sort que dans une ligne qui part d'elle ; une foreuse accepte aussi de longer une ligne du même minerai.
       TROISIÈME CAUSE DE LIGNES BLOQUÉES : la foreuse versait aussi son minerai sur une ligne neuve qui passait à côté
       vers une machine qui n'en veut pas (fer sur la ligne de cuivre d'un assembleur) : l'objet refusé arrivé en tête
       arrêtait la ligne pour toujours. Elle ne longe plus qu'une ligne dont la destination accepte ce minerai. */
    if (t.k === 'belt' && t.d !== q[2] && !(t.fr & 1 << q[2]) && (b.k !== 'drill' || t.seen & ~(1 << i) || !destTakes(t, i))) continue;
    if (accept(t, i, q[2])) { b.rr = (b.rr + j + 1) % n; return true; }
  }
  return false;
}
/* fait avancer une file triée (tête en premier). lim(it) : place libre sur la file suivante (voir room) */
function moveLine(a, v, out, lim) {
  for (let j = 0; j < a.length; j++) {
    const it = a[j]; let p = it.p + v;
    if (j === 0) {
      if (lim && p > 1 - GAP) { const r = lim(it); if (r < 0) p = Math.min(p, 1 + r); }
      if (p >= 1) { if (out(it, p - 1)) { a.shift(); j = -1; continue; } p = 1; }
    } else p = Math.min(p, a[j - 1].p - GAP);
    if (p <= it.p) it.v = 0; else { it.v = 1; it.p = p; }
  }
}
function stepMach(b, dt) {
  const D = B[b.k], R = D.r, sat = b.np ? 0 : W.sat, sp = W.m.mach * lvlK(b);
  let act = 0;
  if (b.on) { act = sat > 0 ? 1 : 0; b.pr += dt * sp * sat / R.t; b.a += dt * sp * sat; if (b.pr >= 1) { if (b.o < OUTCAP) { b.o++; b.on = 0; b.pr = 0; stat(W.pb, R.out, 1); } else { b.pr = 1; act = 0; } } }
  if (!b.on && b.o < OUTCAP && sat > 0) { b.miss = -1; for (const [i, n] of R.in) if (b.in[i] < n) { b.miss = i; break; } if (b.miss < 0) { for (const [i, n] of R.in) { b.in[i] -= n; stat(W.cb, i, n); } b.on = 1; b.pr = 0; act = 1; } }
  if (b.o > 0 && dump(b, R.out)) b.o--;
  b.act = act; b.st = b.np ? 3 : act ? (sat < .95 ? 3 : 0) : b.o >= OUTCAP ? 2 : 1; b.ef += ((act ? sat : 0) - b.ef) * dt / 5;
}
/* ce qu'une destination réclame (pour un bras qui puise dans le noyau sans filtre) */
const wants = t => !t ? [] : t.in ? Object.keys(t.in).map(Number) : t.k === 'gun' ? [MUN] : t.k === 'gener' ? [CAR] : [];
/* le bras prend dans s une ressource que t peut recevoir ; renvoie son numéro ou -1 */
function armTake(s, t, b) {
  if (!s || !t || s === t) return -1; const ok = i => (b.f < 0 || i === b.f) && accept(t, i, b.d, 0, true);
  if (s.it || s.ln) { for (const a of s.ln || [s.it]) for (let j = 0; j < a.length; j++) if (ok(a[j].i)) return a.splice(j, 1)[0].i; return -1; }
  if (s.k === 'chest') { for (let n = 0; n < NI; n++) { const i = (s.rr + n) % NI; if (s.c[i] > 0 && ok(i)) { s.c[i]--; s.n--; s.rr = (i + 1) % NI; return i; } } return -1; }
  if (s.in || s.k === 'drill') { const i = s.k === 'drill' ? s.ore : B[s.k].r.out; if (s.o > 0 && ok(i)) { s.o--; return i; } return -1; }
  if (s.k === 'core') { for (const i of b.f >= 0 ? [b.f] : wants(t)) if (W.inv[i] > 0 && accept(t, i, b.d, 0, true)) { W.inv[i]--; return i; } }
  return -1;
}
function stepArm(b, dt) {
  const sp = 2.4 * lvlK(b) * (b.np ? 0 : W.sat) * dt, fx = b.x + DX[b.d], fy = b.y + DY[b.d];
  if (b.h < 0) { if (b.sw > 0) b.sw = Math.max(0, b.sw - sp); else if (sp > 0) { const i = armTake(at(b.x - DX[b.d], b.y - DY[b.d]), at(fx, fy), b); if (i >= 0) b.h = i; } }
  else if (b.sw < 1) b.sw = Math.min(1, b.sw + sp); else if (accept(at(fx, fy), b.h, b.d, 0)) b.h = -1;
  b.act = (b.h >= 0 && b.sw < 1) || (b.h < 0 && b.sw > 0) ? 1 : 0; b.st = b.np ? 3 : b.act ? 0 : 1; b.ef += (b.act - b.ef) * dt / 3;
}
function stepB(b, dt) {
  const k = b.k, v = BELT_V * W.m.belt * dt;
  if (k === 'belt') { if (b.it.length) { const t = at(b.x + DX[b.d], b.y + DY[b.d]); moveLine(b.it, v, (it, p) => accept(t, it.i, b.d, p), () => roomTo(t, b.d)); } }
  else if (k === 'tun') { if (b.it.length) { if (b.rl) { const t = at(b.x + DX[b.d], b.y + DY[b.d]); moveLine(b.it, v, (it, p) => accept(t, it.i, b.d, p), () => roomTo(t, b.d)); } else { const m = mate(b); moveLine(b.it, v, it => !!m && accept(m, it.i, b.d, TP), () => m ? room(m.it) : 9); } } }
  else if (k === 'split') { if (b.it.length) moveLine(b.it, v, (it, p) => { for (let j = 0; j < 3; j++) { const q = (b.rr + j) % 3, d = (b.d + [0, 1, 3][q]) % 4; if (b.out & 1 << d && accept(at(b.x + DX[d], b.y + DY[d]), it.i, d, p)) { b.rr = (q + 1) % 3; return true; } } return false; }, () => { let r = -9; for (const o of [0, 1, 3]) { const d = (b.d + o) % 4; if (b.out & 1 << d) r = Math.max(r, roomTo(at(b.x + DX[d], b.y + DY[d]), d)); } return r; }); }
  else if (k === 'sort') { if (b.it.length) moveLine(b.it, v, (it, p) => { if (b.f < 0 || it.i === b.f) return accept(at(b.x + DX[b.d], b.y + DY[b.d]), it.i, b.d, p); for (let j = 0; j < 2; j++) { const q = (b.rr + j) % 2, d = (b.d + (q ? 3 : 1)) % 4; if (b.out & 1 << d && accept(at(b.x + DX[d], b.y + DY[d]), it.i, d, p)) { b.rr = q + 1; return true; } } return false; }, it => { if (b.f < 0 || it.i === b.f) return roomTo(at(b.x + DX[b.d], b.y + DY[b.d]), b.d); let r = -9; for (const o of [1, 3]) { const d = (b.d + o) % 4; if (b.out & 1 << d) r = Math.max(r, roomTo(at(b.x + DX[d], b.y + DY[d]), d)); } return r; }); }
  else if (k === 'cross') { for (let e = 0; e < 4; e++) if (b.ln[e].length) { const t = at(b.x + DX[e], b.y + DY[e]); moveLine(b.ln[e], v, (it, p) => accept(t, it.i, e, p), () => roomTo(t, e)); } }
  else if (k === 'drill') {
    const sat = b.np ? 0 : W.sat, act = b.o < OUTCAP && sat > 0; if (act) { const r = drillRate(b) * sat; b.pr += r * dt; b.a += dt * (1 + r) * 2.2; if (b.pr >= 1) { b.pr -= 1; b.o++; stat(W.pb, b.ore, 1); } }
    if (b.o > 0 && dump(b, b.ore)) b.o--; b.act = act; b.st = b.np ? 3 : act ? (sat < .95 ? 3 : 0) : 2; b.ef += ((act ? sat : 0) - b.ef) * dt / 5;
  }
  else if (B[k].r) stepMach(b, dt);
  else if (k === 'arm') stepArm(b, dt);
  else if (k === 'unload') { b.pr = Math.min(1, b.pr + dt * 4); if (b.pr >= 1 && b.f >= 0 && W.inv[b.f] > b.rv && dump(b, b.f)) { W.inv[b.f]--; b.pr = 0; } }
  else if (k === 'gener') { if (b.np) { b.act = false; b.st = 3; b.ef += (0 - b.ef) * dt / 5; return; } if (b.burn <= 0 && b.fuel > 0) { b.fuel--; b.burn = 3; stat(W.cb, CAR, 1); } b.act = b.burn > 0; if (b.act) { b.burn -= dt; b.a += dt * 6; } b.st = b.act ? 0 : 1; b.miss = CAR; b.ef += ((b.act ? 1 : 0) - b.ef) * dt / 5; }
  else if (k === 'solar') { b.act = b.np ? 0 : 1; b.st = b.np ? 3 : 0; b.ef = b.np ? 0 : clamp(W.m.solar, 0, 1); }
  else if (k === 'pole') { b.act = b.net ? 1 : 0; }
  else if (B[k].dmg) stepTurret(b, dt);
  else if (k === 'core') { b.pulse = Math.max(0, (b.pulse || 0) - dt * 3); coreGun(b, dt); }
  else if (k === 'repair') { const sat = b.np ? 0 : W.sat; b.a += dt * 1.6 * sat; b.cd -= dt; if (b.cd <= 0) { b.cd = .5; b.act = 0; if (!sat) return; const cx = b.x + .5, cy = b.y + .5; for (const o of W.list) if (o.hp < o.mhp && o !== W.core && Math.hypot(o.x + o.s / 2 - cx, o.y + o.s / 2 - cy) < B.repair.rng) { o.hp = Math.min(o.mhp, o.hp + (4 + o.mhp * .02) * lvlK(b) * sat); b.act = 1; } if (W.core.hp < W.core.mhp && Math.hypot(W.core.x + 2 - cx, W.core.y + 2 - cy) < B.repair.rng) { W.core.hp = Math.min(W.core.mhp, W.core.hp + 3 * lvlK(b)); b.act = 1; } } }
}
const noOut = b => (b.k === 'drill' || !!b.in) && !hasOut(b, b.k === 'drill' ? b.ore : B[b.k].r.out);

/* ---------- réseau électrique ----------
   Une machine qui consomme (pw) ou produit (gen) n'est reliée que si son emprise est à CORE_ZONE (8) cases ou moins du noyau,
   ou à B.pole.rng (6, +1 par niveau) cases ou moins du centre d'un poteau relié. Un poteau est relié s'il est à POLE_LINK (8)
   cases du noyau, ou à 8 cases (centre à centre) d'un poteau relié. Sinon b.np = 1 (hors réseau : elle ne tourne pas).
   W.wires = paires [a, b] reliées (noyau ou poteaux), pour dessiner les câbles. Leçons et anciennes sauvegardes : W.allPow. */
function rectD(a, x, y, s) { const dx = Math.max(a.x - (x + s), x - (a.x + a.s), 0), dy = Math.max(a.y - (y + s), y - (a.y + a.s), 0); return Math.hypot(dx, dy); }
const poleR = p => B.pole.rng + (p.lv - 1);
function powerNet() {
  W.pdirty = 0; const L = W.list, c = W.core, poles = [], wires = [], q = [];
  for (const b of L) if (b.k === 'pole') { b.net = 0; poles.push(b); }
  for (const p of poles) if (rectD(c, p.x, p.y, 1) <= POLE_LINK) { p.net = 1; q.push(p); wires.push([c, p]); }
  for (let n = 0; n < q.length; n++) { const a = q[n]; for (const p of poles) if (!p.net && Math.hypot(p.x - a.x, p.y - a.y) <= POLE_LINK) { p.net = 1; q.push(p); wires.push([a, p]); } }
  W.wires = wires; const S = 11, G = new Map();
  for (const p of q) { const k = (p.x / S | 0) * 4096 + (p.y / S | 0); if (!G.has(k)) G.set(k, []); G.get(k).push(p); }
  for (const b of L) {
    const D = B[b.k]; if (!D.pw && !D.gen) { b.np = 0; continue; }
    if (W.allPow || rectD(c, b.x, b.y, b.s) <= CORE_ZONE) { b.np = 0; continue; }
    let ok = 0; const gx = b.x / S | 0, gy = b.y / S | 0;
    for (let j = -1; j <= 1 && !ok; j++) for (let i = -1; i <= 1 && !ok; i++) for (const p of G.get((gx + i) * 4096 + gy + j) || []) if (rectD(b, p.x + .5, p.y + .5, 0) <= poleR(p)) { ok = 1; break; }
    b.np = ok ? 0 : 1;
  }
}
/* la case (x, y) serait-elle alimentée ? (aperçu pour l'interface) */
function powered(x, y, s = 1) { if (W.pdirty) powerNet(); if (W.allPow || rectD(W.core, x, y, s) <= CORE_ZONE) return true; const f = { x, y, s }; return W.list.some(p => p.k === 'pole' && p.net && rectD(f, p.x + .5, p.y + .5, 0) <= poleR(p)); }
function stepPower() {
  if (W.pdirty) powerNet();
  let g = CORE_POWER, u = W.load || 0;
  for (const b of W.list) { if (b.np) continue; const D = B[b.k]; if (D.gen) { if (b.k === 'solar') g += D.gen * lvlK(b) * W.m.solar * W.m.pow; else if (b.burn > 0) g += D.gen * lvlK(b) * W.m.gen * W.m.pow; } else if (D.pw) u += D.pw * (1 + (b.lv - 1) * .3) * (b.act || b.tg ? 1 : .15); }
  W.pgen = g; W.puse += (u - W.puse) * .15; const s = W.puse > g ? g / W.puse : 1; W.sat += (s - W.sat) * .2; if (W.sat > .985) W.sat = 1;
}

/* ---------- défense ---------- */
/* pierce : le tir traverse les blindages (laser, météores) */
function hitFoe(f, d, pierce) {
  f.fl = .12; if (W.net === 'guest') return; if (f.el === 'blinde' && !pierce) d *= .5; f.hp -= d; f.lh = W.t;
  if (f.hp <= 0 && !f.dead) { f.dead = 1; W.kills++; W.run.kills++; if (f.el) W.eliteK = (W.eliteK || 0) + 1; if (f.role === 'boss') W.bossK = (W.bossK || 0) + 1; W.fx.push({ t: 'kill', x: f.x, y: f.y, r: f.r, el: f.el || '', boss: f.role === 'boss' ? 1 : 0 }); foeDeath(f); }
}
/* traits des élites à leur mort : le scindeur se divise, le kamikaze explose */
function foeDeath(f) {
  if (f.el === 'scinde') for (let k = 0; k < 3; k++) { const q = spawnFoe('sw', { x: f.x - .5, y: f.y - .5 }), a = k * 2.1 + f.a; q.x = f.x + Math.cos(a) * .45; q.y = f.y + Math.sin(a) * .45; q.hp = q.mhp = q.mhp * .6; }
  else if (f.el === 'explo') {
    const dm = 45 * (1 + .06 * (W.run.lvl - 1)); for (const b of W.list.slice()) if (b.k !== 'core' && rectD(b, f.x, f.y, 0) < 1.6) hurt(b, dm);
    for (const p of allPl()) if (p && !p.dead && Math.hypot(p.x - f.x, p.y - f.y) < 1.8) hurtP(dm * .6, p); W.fx.push({ t: 'blast', x: f.x, y: f.y });
  }
}
function hurt(b, d) {
  if (b.dead) return; b.hit = .2; if (W.net === 'guest') return; b.hp -= d * W.m.frag; if (b.hp > 0) return;
  W.fx.push({ t: 'boom', x: b.x + b.s / 2, y: b.y + b.s / 2, s: b.s });
  if (b.k === 'core') { b.dead = 1; W.over = -1; return; } W.ghosts.push(snap(b)); if (W.ghosts.length > 80) W.ghosts.shift(); b.boom = 1; removeB(b);
}
function target(x, y, r) { let best = null, bd = 1e9; const c = W.core; for (const f of W.foes) { if (f.dead) continue; const d = Math.hypot(f.x - x, f.y - y); if (d > r + f.r) continue; const s = Math.hypot(f.x - c.x - 2, f.y - c.y - 2) + d * .3; if (s < bd) { bd = s; best = f; } } return best; }
function turnTo(b, f, dt, sp) { let a = Math.atan2(f.y - b.y - b.s / 2, f.x - b.x - b.s / 2) - b.a; a = Math.atan2(Math.sin(a), Math.cos(a)); b.a += clamp(a, -sp * dt, sp * dt); return Math.abs(a) < .35; }
function stepTurret(b, dt) {
  const D = B[b.k], x = b.x + .5, y = b.y + .5, rg = D.rng * W.m.range * (1 + (b.lv - 1) * .1); b.cd -= dt * (D.pw ? (b.np ? 0 : W.sat) : 1); b.rec = Math.max(0, (b.rec || 0) - dt * 6);
  /* tourelle : 1 munition = 10 tirs, prise au stock du noyau quand le chargeur baisse ; sans munitions, tir trois fois plus lent */
  if (b.k === 'gun' && b.am <= 10 && W.inv[MUN] > 0) { W.inv[MUN]--; b.am += 10; stat(W.cb, MUN, 1); }
  if (D.pw && b.np) { b.st = 3; return; }
  if (!b.tg || b.tg.dead || Math.hypot(b.tg.x - x, b.tg.y - y) > rg + b.tg.r || b.cd <= 0 && b.k !== 'laser') b.tg = target(x, y, rg);
  if (!b.tg) return; const ok = turnTo(b, b.tg, dt, 9), dmg = D.dmg * W.m.dmg * (1 + (b.lv - 1) * .7); if (b.cd > 0 || !ok) return; b.cd = D.cd; b.rec = 1;
  if (b.k === 'gun') { if (b.am > 0) b.am--; else b.cd = D.cd * 3; W.shots.push({ x: x + Math.cos(b.a) * .5, y: y + Math.sin(b.a) * .5, f: b.tg, d: dmg, v: 15, c: 0 }); W.fx.push({ t: 'gun', x, y }); }
  else if (b.k === 'laser') { hitFoe(b.tg, dmg * W.m.laser, 1); W.fx.push({ t: 'laser', x: x + Math.cos(b.a) * .4, y: y + Math.sin(b.a) * .4, X: b.tg.x, Y: b.tg.y }); }
  else { let px = x, py = y, f = b.tg, dm = dmg * W.m.tesla; const seen = new Set(), pts = [[x, y]]; for (let n = 0; n < 4 && f; n++) { hitFoe(f, dm); seen.add(f); pts.push([f.x, f.y]); px = f.x; py = f.y; dm *= .8; f = null; let bd = 2.8; for (const o of W.foes) if (!o.dead && !seen.has(o)) { const q = Math.hypot(o.x - px, o.y - py); if (q < bd) { bd = q; f = o; } } } W.fx.push({ t: 'tesla', pts }); }
}
function coreGun(b, dt) { b.cd = (b.cd || 0) - dt; if (b.cd > 0) return; const f = target(b.x + 2, b.y + 2, 6); if (!f) { b.cd = .2; return; } b.cd = .5; W.shots.push({ x: b.x + 2, y: b.y + 2, f, d: 7 * W.m.dmg, v: 14, c: 1 }); W.fx.push({ t: 'gun', x: b.x + 2, y: b.y + 2 }); }

/* ---------- personnage ----------
   W.player = { x, y (centre, en cases), hp, hpMax, dir (angle en radians), inv: {} (réservé : tout va au stock du noyau),
   reach, dead (0/1), respawn (secondes restantes), cq: file de fabrication [{ i, t, T }], why: dernière raison d'échec } */
function spawnAt() {
  const c = W.core, cx = c.x + 2, cy = c.y + 2;
  for (let R = 3; R < 12; R++) for (let k = 0; k < 16; k++) { const a = Math.PI / 2 + k / 16 * Math.PI * 2 * (k % 2 ? -1 : 1), x = Math.floor(cx + Math.cos(a) * R), y = Math.floor(cy + Math.sin(a) * R); if (walk(x, y)) return [x + .5, y + .5]; }
  return [cx, c.y + 4.5];
}
function newPlayer() { const [x, y] = spawnAt(); return { x, y, hp: PLAYER.hp, hpMax: PLAYER.hp, dir: Math.PI / 2, inv: {}, reach: PLAYER.reach, dead: 0, respawn: 0, hitT: -99, cd: 0, mt: 0, cq: [], why: '' }; }
/* case praticable à pied : sol nu, ou eau couverte d'un convoyeur ; les bâtiments bloquent, pas les convoyeurs */
function walk(x, y) { const t = terAt(x, y); if (t === 2) return false; const b = at(x, y); if (b) return !!BELTLIKE[b.k]; return t === 0; }
/* un bâtiment posé sur le personnage le pousse vers la case praticable la plus proche (sinon il pourrait rester enfermé) */
function unstick(b) {
  const p = W.player, r = PLAYER.r; if (p.x + r <= b.x || p.x - r >= b.x + b.s || p.y + r <= b.y || p.y - r >= b.y + b.s) return;
  let best = null; for (let R = 1; R < 8 && !best; R++) for (let y = Math.floor(p.y) - R; y <= Math.floor(p.y) + R; y++) for (let x = Math.floor(p.x) - R; x <= Math.floor(p.x) + R; x++) { if (!walk(x, y)) continue; const d = Math.hypot(x + .5 - p.x, y + .5 - p.y); if (!best || d < best[2]) best = [x + .5, y + .5, d]; }
  if (best) { p.x = best[0]; p.y = best[1]; }
}
function inReach(x, y, extra = 0) { const p = W.player; if (!p || W.lesson) return true; if (p.dead) return false; return Math.hypot(p.x - x - .5, p.y - y - .5) <= p.reach + extra; }
function playerMove(dx, dy, dt) {
  const p = W.player; if (!p || p.dead || W.over) return false; dx = +dx || 0; dy = +dy || 0; dt = clamp(+dt || 0, 0, .1); const m = Math.hypot(dx, dy); if (m < .01 || !dt) return false;
  if (m > 1) { dx /= m; dy /= m; } p.dir = Math.atan2(dy, dx); const r = PLAYER.r, sp = PLAYER.sp * dt;
  /* collision : chaque coin de la boîte du personnage doit rester praticable (une case déjà occupée au départ ne bloque pas, pour pouvoir en sortir) */
  const okAt = (nx, ny) => { for (const [ox, oy] of [[-r, -r], [r, -r], [-r, r], [r, r]]) { const X = Math.floor(nx + ox), Y = Math.floor(ny + oy); if (X === Math.floor(p.x + ox) && Y === Math.floor(p.y + oy)) continue; if (!walk(X, Y)) return false; } return true; };
  let moved = false; const nx = clamp(p.x + dx * sp, r, W.N - r), ny = clamp(p.y + dy * sp, r, W.N - r);
  if (nx !== p.x && okAt(nx, p.y)) { p.x = nx; moved = true; } if (ny !== p.y && okAt(p.x, ny)) { p.y = ny; moved = true; }
  if (moved) { const k = Math.floor(p.x) * 4096 + Math.floor(p.y); if (k !== p.rc) { p.rc = k; reveal(p.x, p.y, FOG_R); } }
  return moved;
}
/* action à la main sur une case : piller un coffre, sinon miner le minerai (vers le stock du noyau). Renvoie la ressource ou -1. */
function playerAct(x, y) {
  const p = W.player; if (!p) return mineHand(x, y); p.why = '';
  if (p.dead) { p.why = 'Personnage à terre'; return -1; } if (!inReach(x, y)) { p.why = 'Trop loin'; return -1; } if (p.mt > 0) return -1;
  const b = at(x, y);
  if (b && b.k === 'chest') { if (!b.n) return -1; let best = -1; b.c.forEach((n, i) => { if (n > 0) { W.inv[i] += n; if (best < 0 || n > b.c[best]) best = i; } }); const m = best; b.c.fill(0); b.n = 0; p.mt = .3; return m; }
  const o = mineHand(x, y); if (o >= 0) { p.mt = .3; p.dir = Math.atan2(y + .5 - p.y, x + .5 - p.x); W.fx.push({ t: 'mine', x: x + .5, y: y + .5, o }); } return o;
}
/* fabrication à la main, plus lente qu'une machine ; le résultat va au stock du noyau */
const HAND = { [PLA]: 1.5, [MUN]: 2, [CIR]: 3 };
function craft(i) {
  const p = W.player; if (!p || p.dead || HAND[i] === undefined) return false; const k = Object.keys(B).find(q => B[q].r?.out === i);
  if (!k || (!W.lesson && !unlocked(k)) || p.cq.length >= 20) return false; const c = {}; for (const [j, n] of B[k].r.in) c[j] = n; if (!canPay(c)) return false;
  pay(c); p.cq.push({ i, t: HAND[i], T: HAND[i] }); return true;
}
/* tous les personnages présents (coop : W.others = joueurs distants connectés) */
const allPl = () => W.others && W.others.length ? [W.player].concat(W.others.filter(o => o.on)) : [W.player];
function hurtP(d, p = W.player) { if (!p || p.dead) return; p.hit = .2; if (W.net === 'guest') return; p.hp -= d; p.hitT = W.t; if (p.hp <= 0) { p.hp = 0; p.dead = 1; p.respawn = PLAYER.respawn; p.cq.forEach(q => { const k = Object.keys(B).find(z => B[z].r?.out === q.i); for (const [j, n] of B[k].r.in) W.inv[j] += n; }); p.cq = []; W.fx.push({ t: 'pdie', x: p.x, y: p.y }); } }
function stepPlayer(dt, p = W.player) {
  if (!p) return; if (!isFinite(p.x) || !isFinite(p.y)) [p.x, p.y] = spawnAt();
  p.hit = Math.max(0, (p.hit || 0) - dt); p.mt = Math.max(0, p.mt - dt); const g = W.net === 'guest';
  /* coop, invité : vie, mort et fabrication sont décidées par l'hôte ; ici seulement l'affichage et le tir (sans dégâts) */
  if (p.dead) { p.respawn -= dt; if (g) { p.respawn = Math.max(.1, p.respawn); return; } if (p.respawn <= 0) { [p.x, p.y] = spawnAt(); p.dead = 0; p.respawn = 0; p.hp = p.hpMax; p.hitT = -99; p.life = (p.life || 0) + 1; reveal(p.x, p.y, FOG_R); W.fx.push({ t: 'prespawn', x: p.x, y: p.y }); } return; }
  if (g) { p.cd -= dt; if (p.cd <= 0 && W.foes.length) { let f = null, bd = PLAYER.rng; for (const o of W.foes) { const d = Math.hypot(o.x - p.x, o.y - p.y) - o.r; if (d < bd) { bd = d; f = o; } } if (f) { p.cd = PLAYER.cd; p.aim = Math.atan2(f.y - p.y, f.x - p.x); W.shots.push({ x: p.x, y: p.y, f, d: 0, v: 16, c: 3 }); W.fx.push({ t: 'pgun', x: p.x, y: p.y }); } } return; }
  if (W.t - p.hitT > PLAYER.regenWait && p.hp < p.hpMax) p.hp = Math.min(p.hpMax, p.hp + PLAYER.regen * dt);
  if (p.cq.length) { const q = p.cq[0]; q.t -= dt; if (q.t <= 0) { p.cq.shift(); W.inv[q.i]++; stat(W.pb, q.i, 1); W.fx.push({ t: 'craft', x: p.x, y: p.y, i: q.i }); } }
  /* arme de poing : tire seul sur l'ennemi le plus proche */
  p.cd -= dt; if (p.cd <= 0 && W.foes.length) { let f = null, bd = PLAYER.rng; for (const o of W.foes) { if (o.dead) continue; const d = Math.hypot(o.x - p.x, o.y - p.y) - o.r; if (d < bd) { bd = d; f = o; } } if (f) { p.cd = PLAYER.cd; p.aim = Math.atan2(f.y - p.y, f.x - p.x); W.shots.push({ x: p.x, y: p.y, f, d: PLAYER.dmg * W.m.dmg, v: 16, c: 3 }); W.fx.push({ t: 'pgun', x: p.x, y: p.y }); } }
}
/* brouillard : W.reveal[i] = 1 une fois la case vue ; W.revN augmente à chaque changement */
function reveal(cx, cy, R) {
  const N = W.N, A = W.reveal; if (!A) return; let ch = 0;
  for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(N - 1, cy + R); y++) { const dy = y + .5 - cy, w = R * R - dy * dy; if (w < 0) continue; const h = Math.sqrt(w); for (let x = Math.max(0, Math.floor(cx - h)); x <= Math.min(N - 1, cx + h); x++) { const i = y * N + x; if (!A[i]) { A[i] = 1; ch = 1; } } }
  if (ch) W.revN++;
}

/* ---------- ennemis ---------- */
function computeFlow() {
  const N = W.N, F = new Float32Array(N * N).fill(1e9), h = new Heap(), c = W.core;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const k = (c.y + j) * N + c.x + i; F[k] = 0; h.push(k, 0); }
  while (h.size) {
    const i = h.pop(), d0 = h.min; if (d0 > F[i]) continue; const x = i % N, y = i / N | 0;
    for (let d = 0; d < 4; d++) { const X = x + DX[d], Y = y + DY[d]; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const j = Y * N + X; if (W.ter[j]) continue; const b = W.grid[j], w = 1 + (b && b.k !== 'core' ? b.k === 'wall' ? 7 : BELTLIKE[b.k] ? 1.5 : 5 : 0); if (d0 + w < F[j]) { F[j] = d0 + w; h.push(j, F[j]); } }
  }
  W.flow = F; W.dirty = false; W.paths = W.nests.map(n => { const p = [[n.x, n.y]]; let x = n.x, y = n.y; for (let s = 0; s < N * 4; s++) { let b = F[y * N + x], bx = x, by = y; for (let d = 0; d < 4; d++) { const X = x + DX[d], Y = y + DY[d]; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; if (F[Y * N + X] < b) { b = F[Y * N + X]; bx = X; by = Y; } } if (bx === x && by === y) break; x = bx; y = by; p.push([x, y]); if (F[y * N + x] < 1) break; } return p; });
}
/* boss : 1 = gardien du portail, 2 = colosse d'une vague de boss (PV réduits) ; el : trait d'élite (ELITES) */
function spawnFoe(role, nest, boss, el) {
  const R = ROLES[boss ? 'boss' : role], L = W.run.lvl, k = BIOMES[W.biome].foes[boss ? 'ta' : role], E = ELITES[el];
  const hpk = (1 + WAVE.hpWave * Math.max(0, W.wave - 1)) * (1 + WAVE.hpLvl * (L - 1)) * (boss === 2 ? BOSS_WAVE_HP : 1) * (E ? E.hp : 1);
  const f = { id: W.fid = (W.fid || 0) + 1, k, role: boss ? 'boss' : role, x: nest.x + .5 + (Math.random() - .5) * 1.6, y: nest.y + .5 + (Math.random() - .5) * 1.6, hp: R.hp * hpk, mhp: R.hp * hpk, r: R.r, a: 0, cd: 0, ph: Math.random() * 6, off: (Math.random() - .5) * .5, fl: 0, el: E ? el : '' }; W.foes.push(f); return f;
}
function planWave(n) {
  const L = W.run.lvl, out = []; let bud = (WAVE.b0 + n * WAVE.bn + Math.pow(n, 1.55) * WAVE.bp) * (1 + WAVE.bLvl * (L - 1)) * (W.surv ? SURV.bud : 1);
  const pool = ['sw']; if (n >= 2) pool.push('so', 'so'); if (n >= 4) pool.push('ra'); if (n >= 5) pool.push('fl'); if (n >= 6) pool.push('ta');
  if (n % 5 === 0) { out.push('ta'); bud -= 5; } let g = 0;
  while (bud > .5 && g++ < 200) { const r = pool[Math.floor(Math.random() * pool.length)], w = ROLES[r].w; if (w > bud + .6) { if (bud < 1.2) break; continue; } out.push(r); bud -= w; } return out.slice(0, 70);
}
/* probabilité qu'un ennemi de la vague n soit une élite */
const eliteP = n => n < ELITE_FROM ? 0 : Math.min(.4, .03 + (n - ELITE_FROM) * .022 + .02 * (W.run.lvl - 1)) * (W.surv ? 1.25 : 1);
const bossWave = n => n > 0 && n % BOSS_EVERY === 0;
function callWave() {
  W.wave++; const n = W.wave, a = planWave(n), pe = eliteP(n);
  a.forEach((r, i) => W.spawnQ.push({ r, t: i * Math.min(.5, 9 / a.length), n: i % W.nests.length, el: pe && r !== 'ta' && Math.random() < pe ? ELITE_IDS[Math.random() * ELITE_IDS.length | 0] : '' }));
  if (bossWave(n) && W.nests.length) W.spawnQ.push({ r: 'ta', boss: 2, t: 4, n: n / BOSS_EVERY % W.nests.length | 0 });
  W.nextWave = waveGap(); W.fx.push({ t: 'wave', boss: bossWave(n) ? 1 : 0 });
}
function stepFoes(dt) {
  /* champ de trajets (≈5 ms sur 160×160) : au plus une fois par seconde pendant une vague, toutes les 3 s sinon */
  if (!W.flow || (W.dirty && W.sec !== W.fs && (W.foes.length || W.spawnQ.length || W.sec - W.fs >= 3))) { computeFlow(); W.fs = W.sec; }
  for (let i = W.spawnQ.length - 1; i >= 0; i--) { const q = W.spawnQ[i]; q.t -= dt; if (q.t <= 0) { const n = W.nests[q.n] || W.nests[0]; if (n) spawnFoe(q.r, n, q.boss, q.el); W.spawnQ.splice(i, 1); } }
  const N = W.N, F = W.flow, core = W.core, cx = core.x + 2, cy = core.y + 2, PL = allPl().filter(p => p && !p.dead);
  for (const f of W.foes) {
    const R = ROLES[f.role], sp = R.sp * W.m.foe * dt * (f.el === 'rapide' ? ELITES.rapide.sp : 1); f.cd -= dt;
    if (f.el === 'regen' && f.hp < f.mhp && W.t - (f.lh || 0) > 2) f.hp = Math.min(f.mhp, f.hp + f.mhp * .08 * dt); f.fl = Math.max(0, f.fl - dt); let tg = null, gx = cx, gy = cy, mv = 1, tp = null;
    /* le personnage attire les ennemis qui passent à moins de 6 cases (ils le lâchent au-delà de 9) */
    /* coop : l'ennemi poursuit le personnage le plus proche */
    let dp = 1e9, pl = null; for (const q of PL) { const d = Math.hypot(q.x - f.x, q.y - f.y); if (d < dp) { dp = d; pl = q; } }
    if (pl) { if (dp < PLAYER.aggro) f.ch = 1; else if (dp > PLAYER.lose) f.ch = 0; } else f.ch = 0;
    if (f.ch) {
      const reach = R.rng || f.r + PLAYER.r + .3;
      if (dp <= reach) { tp = pl; mv = 0; }
      else { const d = dp || 1, nx = f.x + (pl.x - f.x) / d * Math.min(sp, d), ny = f.y + (pl.y - f.y) / d * Math.min(sp, d), X = Math.floor(nx), Y = Math.floor(ny); if (R.fly || (terAt(X, Y) === 0 && (!at(X, Y) || BELTLIKE[at(X, Y).k]))) { gx = pl.x; gy = pl.y; } else f.ch = 0; }
    }
    if (tp) { }
    else if (f.ch) { }
    else if (R.fly) {
      if (!f.tb || f.tb.dead) { let bd = 1e9; f.tb = core; for (const b of W.list) { if (BELTLIKE[b.k] || b.k === 'wall') continue; const d = Math.hypot(b.x + b.s / 2 - f.x, b.y + b.s / 2 - f.y); if (d < bd) { bd = d; f.tb = b; } } }
      gx = f.tb.x + f.tb.s / 2; gy = f.tb.y + f.tb.s / 2; const d = Math.hypot(gx - f.x, gy - f.y); if (d < R.rng + f.tb.s / 2) { tg = f.tb; mv = 0; }
    } else {
      const x = clamp(Math.floor(f.x), 0, N - 1), y = clamp(Math.floor(f.y), 0, N - 1), i = y * N + x; let b = 1e9, bx = x, by = y;
      for (let q = 0; q < 8; q++) { const ax = [1, 0, -1, 0, 1, 1, -1, -1][q], ay = [0, 1, 0, -1, 1, -1, 1, -1][q], X = x + ax, Y = y + ay; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const j = Y * N + X; if (ax && ay && (F[y * N + X] > 1e8 || F[Y * N + x] > 1e8 || W.grid[y * N + X] || W.grid[Y * N + x])) continue; const v = F[j] + (ax && ay ? .1 : 0); if (v < b) { b = v; bx = X; by = Y; } }
      gx = bx + .5 + f.off * .8; gy = by + .5 + f.off * .8; const o = W.grid[by * N + bx], here = W.grid[i];
      if (R.rng) { let bd = R.rng + .5; for (let Y = Math.max(0, y - 4); Y <= Math.min(N - 1, y + 4); Y++) for (let X = Math.max(0, x - 4); X <= Math.min(N - 1, x + 4); X++) { const u = W.grid[Y * N + X]; if (u && !BELTLIKE[u.k]) { const d = Math.hypot(u.x + u.s / 2 - f.x, u.y + u.s / 2 - f.y) - u.s / 2 - (B[u.k].dmg ? .8 : 0); if (d < bd) { bd = d; tg = u; } } } if (tg) mv = 0; }
      if (mv && o && Math.hypot(gx - f.x, gy - f.y) < .75 + f.r) { tg = o; mv = 0; } else if (here && !tg) tg = here;
    }
    if (mv) { const dx = gx - f.x, dy = gy - f.y, d = Math.hypot(dx, dy) || 1; f.x += dx / d * Math.min(sp, d); f.y += dy / d * Math.min(sp, d); let a = Math.atan2(dy, dx) - f.a; a = Math.atan2(Math.sin(a), Math.cos(a)); f.a += a * Math.min(1, dt * 8); f.ph += dt * R.sp * 7; }
    else if (tp) { let a = Math.atan2(tp.y - f.y, tp.x - f.x) - f.a; a = Math.atan2(Math.sin(a), Math.cos(a)); f.a += a * Math.min(1, dt * 8); }
    else if (tg) { let a = Math.atan2(tg.y + tg.s / 2 - f.y, tg.x + tg.s / 2 - f.x) - f.a; a = Math.atan2(Math.sin(a), Math.cos(a)); f.a += a * Math.min(1, dt * 8); }
    if ((tg || tp) && f.cd <= 0) { f.cd = R.cd; f.at = 1; const dm = R.dmg * (1 + .06 * (W.run.lvl - 1)); if (R.rng && !R.fly) { W.shots.push(tp ? { x: f.x, y: f.y, p: tp, d: dm, v: 7, c: 2 } : { x: f.x, y: f.y, b: tg, d: dm, v: 7, c: 2 }); } else { if (tp) hurtP(dm, tp); else hurt(tg, dm); W.fx.push({ t: 'bite', x: f.x + Math.cos(f.a) * f.r, y: f.y + Math.sin(f.a) * f.r }); } }
    f.at = Math.max(0, (f.at || 0) - dt * 4);
  }
  /* écartement léger pour éviter l'empilement */
  const A = W.foes; for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const p = A[i], q = A[j], dx = q.x - p.x, dy = q.y - p.y, m = (p.r + q.r) * .8; if (Math.abs(dx) > m || Math.abs(dy) > m) continue; const d = Math.hypot(dx, dy) || .01; if (d < m) { const u = (m - d) * .12 / d; const mvp = (o, sx, sy) => { const X = o.x + sx, Y = o.y + sy; if (ROLES[o.role].fly || terAt(Math.floor(X), Math.floor(Y)) === 0) { o.x = X; o.y = Y; } }; mvp(p, -dx * u, -dy * u); mvp(q, dx * u, dy * u); } }
  stepShots(dt);
  if (W.foes.some(f => f.dead)) W.foes = W.foes.filter(f => !f.dead);
}
function stepShots(dt) {
  for (let i = W.shots.length - 1; i >= 0; i--) {
    const s = W.shots[i], t = s.f || s.b || (s.p ? (s.p === 1 ? W.player : s.p) : null); if (!t || t.dead || (s.f && s.f.gone)) { W.shots.splice(i, 1); continue; } const X = s.b ? t.x + t.s / 2 : t.x, Y = s.b ? t.y + t.s / 2 : t.y, dx = X - s.x, dy = Y - s.y, d = Math.hypot(dx, dy), v = s.v * dt; s.a = Math.atan2(dy, dx);
    if (d <= v + .15) { if (s.f) hitFoe(t, s.d); else if (s.p) hurtP(s.d, t); else hurt(t, s.d); W.fx.push({ t: 'hit', x: X, y: Y, c: s.c }); W.shots.splice(i, 1); } else { s.x += dx / d * v; s.y += dy / d * v; }
  }
}
/* coop, invité : les ennemis sont des marionnettes ; leur position arrive de l'hôte (tx, ty) et on glisse vers elle */
function guestFoes(dt) {
  if (!W.flow || (W.dirty && W.sec - (W.fs || 0) >= 2)) { computeFlow(); W.fs = W.sec; }
  const k = Math.min(1, dt * 10);
  for (const f of W.foes) {
    const R = ROLES[f.role] || ROLES.sw, dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy);
    if (d > 6) { f.x = f.tx; f.y = f.ty; } else { f.x += dx * k; f.y += dy * k; }
    if (d > .02) { let a = Math.atan2(dy, dx) - f.a; a = Math.atan2(Math.sin(a), Math.cos(a)); f.a += a * Math.min(1, dt * 8); f.ph += dt * R.sp * 7; }
    else if (f.ta !== undefined) { let a = f.ta - f.a; a = Math.atan2(Math.sin(a), Math.cos(a)); f.a += a * Math.min(1, dt * 8); }
    f.fl = Math.max(0, f.fl - dt); f.at = Math.max(0, (f.at || 0) - dt * 4);
  }
  stepShots(dt);
}

/* ---------- météo, étages, boucle ---------- */
function stepWeather(dt) {
  W.weT -= dt; if (W.weN) { W.weI -= dt / 4; if (W.weI <= 0) { W.we = W.weN; W.weN = ''; W.weI = 0; W.weT = 70 + W.r() * 60; W.fx.push({ t: 'weather' }); } } else if (W.weI < 1) W.weI = Math.min(1, W.weI + dt / 4);
  if (W.weT <= 0 && !W.weN) { const l = BIOMES[W.biome].we, n = l[Math.floor(W.r() * l.length)]; if (n === W.we) W.weT = 40; else W.weN = n; }
  if (W.we === 'meteores' && !W.lesson && W.t > 60) { W.met = (W.met ?? 6) - dt; if (W.met <= 0) { W.met = 5 + Math.random() * 6; const c = W.core, a = Math.random() * 6.28, d = 5 + Math.random() * 14; W.mets = W.mets || []; W.mets.push({ x: c.x + 2 + Math.cos(a) * d, y: c.y + 2 + Math.sin(a) * d, t: 2 }); } }
  if (W.mets) { for (const m of W.mets) { m.t -= dt; if (m.t <= 0) { for (const f of W.foes) if (Math.hypot(f.x - m.x, f.y - m.y) < 1.8) hitFoe(f, 80, 1); for (const b of W.list.slice()) if (b.k !== 'core' && Math.hypot(b.x + b.s / 2 - m.x, b.y + b.s / 2 - m.y) < 1.5) hurt(b, 34); W.fx.push({ t: 'meteor', x: m.x, y: m.y }); } } W.mets = W.mets.filter(m => m.t > 0); }
}
const stageReady = () => W.stage < STAGES.length && canPay(stageNeed());
function doStage() {
  if (!stageReady() || W.over) return false; pay(stageNeed()); W.stage++; W.splits = W.splits || []; W.splits.push(W.t);
  W.fx.push({ t: 'stage', n: W.stage }); const last = W.lesson?.need ? W.stage >= W.lesson.need.length : isLast();
  if (last && (W.sb || W.surv)) { /* bac à sable et survie : le portail ne s'ouvre pas, la partie continue */ }
  else if (last) { W.launch = W.lesson ? 12 : LAUNCH_T; if (!W.noWaves && !W.lesson) { W.nests.forEach((n, i) => W.spawnQ.push({ r: 'ta', boss: 1, t: 2 + i * 6, n: i })); W.nextWave = 1; } }
  return true;
}
/* un convoyeur n'oublie plus jamais un minerai vu une fois (b.seen) : une foreuse refusait alors pour toujours d'y vider
   son minerai. On ne garde que ce qui est passé depuis les 10 dernières secondes. */
function forget() { for (const b of W.list) if (b.it) { let m = 0; for (const t of b.it) m |= 1 << t.i; b.seen = m | (b.seen2 || 0); b.seen2 = m; } }
function tick() {
  if (W.over) return; const dt = DT, g = W.net === 'guest'; W.t += dt; W.tod = (W.tod + dt / CYCLE) % 1;
  const s = Math.floor(W.t); if (s !== W.sec) { W.sec = s; W.pb[s % 30] = null; W.cb[s % 30] = null; refreshMods(); if (s % 10 === 0) forget(); if (W.sb && !g) for (let i = 0; i < NI; i++) if (W.inv[i] < 5000) W.inv[i] = 5000; }
  if (!g) stepWeather(dt); stepPower(); const L = W.list; for (let i = 0; i < L.length; i++) { const b = L[i]; if (b.hit) b.hit = Math.max(0, b.hit - dt); stepB(b, dt); }
  /* coop, invité : vagues, ennemis, météo et fin de partie viennent de l'hôte */
  if (g) { W.nextWave -= dt; guestFoes(dt); stepPlayer(dt); if (W.fx.length > 200) W.fx.splice(0, W.fx.length - 200); return; }
  if (!W.noWaves) { W.nextWave -= dt; if (W.nextWave <= 0) { callWave(); if (W.launch > 0) W.nextWave = 14; } }
  stepFoes(dt); stepPlayer(dt); for (const o of W.others) if (o.on) stepPlayer(dt, o);
  if (W.launch > 0 && !W.over) { W.launch -= dt; if (W.launch <= 0) { W.launch = 0; if (!W.free) W.over = 1; } }
  if (W.goal && !W.over && !W.free && goalDone()) W.over = 1;
  if (W.fx.length > 200) W.fx.splice(0, W.fx.length - 200);
}

/* ---------- diagnostic de l'usine ---------- */
function diagnose() {
  const out = [], by = {}, def = new Array(NI).fill(0); let idle = 0; const lone = W.list.filter(b => W.t - b.born > 6 && noOut(b));
  const off = W.list.filter(b => b.np && W.t - b.born > 3);
  if (off.length) out.push({ s: 3, w: 11, t: off.length > 1 ? `${off.length} machines hors du réseau électrique.` : `${B[off[0].k].n} : hors du réseau électrique.`, f: `Pose des poteaux électriques : chacun alimente ${B.pole.rng} cases autour de lui et se relie au noyau ou à un autre poteau à ${POLE_LINK} cases.`, b: off[0] });
  /* ligne arrêtée par un objet que la destination refuse */
  const jam = W.list.filter(b => (b.k === 'belt' || (b.k === 'tun' && b.rl)) && b.it.length && b.it[0].p >= 1 && b.it[0].v === 0 && (() => { const t = at(b.x + DX[b.d], b.y + DY[b.d]); return t && !BELTLIKE[t.k] && !accept(t, b.it[0].i, b.d, 0, true) && (t.in ? t.in[b.it[0].i] === undefined : t.k !== 'core' && t.k !== 'chest'); })());
  if (jam.length) { const b = jam[0], t = at(b.x + DX[b.d], b.y + DY[b.d]); out.push({ s: 3, w: 12, t: `Ligne bloquée : ${B[t.k].n.toLowerCase()} refuse ${b.it[0].i > CRI ? 'les ' : 'le '}${ITEMS[b.it[0].i].p}.`, f: 'Démolis le convoyeur en bout de ligne (son contenu revient au noyau), puis évite de mélanger les ressources sur cette ligne.', b }); }
  const dry = W.list.filter(b => b.k === 'gun' && b.am <= 0);
  if (dry.length && !W.inv[MUN]) out.push({ s: 2, w: 7 + dry.length, t: `${dry.length > 1 ? dry.length + ' tourelles' : 'Une tourelle'} sans munitions : tir trois fois plus lent.`, f: unlocked('munit') ? 'Pose un atelier de munitions (1 plaque et 1 cuivre) et relie sa sortie au noyau.' : 'Les munitions se fabriquent à la main ou en atelier.', b: dry[0] });
  if (lone.length) out.push({ s: 2, w: 9, t: lone.length > 1 ? `${lone.length} machines ne sont reliées à rien.` : `${B[lone[0].k].n} : sortie reliée à rien.`, f: 'Glisse avec le convoyeur depuis la machine jusqu’à sa destination.', b: lone[0] });
  if (W.sat < .97) { const m = Math.ceil((W.puse - W.pgen) / (B.solar.gen * W.m.solar * W.m.pow)); out.push({ s: 3, w: 10, t: `Énergie insuffisante : tout tourne à ${Math.round(W.sat * 100)} %.`, f: `Ajoute ${Math.max(1, m)} panneau${m > 1 ? 'x' : ''} solaire${m > 1 ? 's' : ''}${unlocked('gener') ? ' ou un générateur' : ''}, près du noyau ou d’un poteau.` }); }
  for (const b of W.list) { const D = B[b.k]; if (D.r && W.t - b.born > 8) { const o = by[b.k] ||= { n: 0, ef: 0, miss: {}, full: 0 }; o.n++; o.ef += b.ef; if (b.ef < .85) { if (b.st === 2) o.full++; else if (b.st === 1 && b.miss >= 0) { o.miss[b.miss] = (o.miss[b.miss] || 0) + 1; const nd = D.r.in.find(r => r[0] === b.miss)[1] / D.r.t * W.m.mach * lvlK(b) * (1 - b.ef); def[b.miss] += nd; } } } if (lone.includes(b)) continue; if (b.k === 'drill' && b.st === 2 && W.t - b.born > 8) idle++; if (b.k === 'gener' && !b.act && W.t - b.born > 8) (by.gener ||= { n: 0, ef: 0, miss: {}, full: 0 }).miss[CAR] = 1; }
  for (const k in by) { const o = by[k], nm = B[k].n; for (const i in o.miss) { const n = o.miss[i], it = ITEMS[i].p, src = Object.keys(B).find(q => B[q].r?.out === +i); let f; if (src) { const c = Math.max(1, Math.ceil(def[i] / (1 / B[src].r.t * W.m.mach) - .05)); f = `Il faut ${c} ${B[src].n.toLowerCase()}${c > 1 ? 's' : ''} de plus, ou un convoyeur mieux partagé.`; } else { const c = Math.max(1, Math.ceil(def[i] / W.m.drill - .05)); f = k === 'gener' ? 'Amène-lui du carbone.' : `Il manque ${(def[i] * 60).toFixed(0)} ${it} par minute, soit ${c} foreuse${c > 1 ? 's' : ''}.`; } out.push({ s: 1, w: 6 + n, t: `${nm} : ${n > 1 ? n + ' attendent' : 'attend'} ${i > CRI ? 'des ' : 'du '}${it}.`, f, b: W.list.find(b => b.k === k && b.st === 1 && (b.miss === +i)) }); } if (o.full) out.push({ s: 2, w: 5 + o.full, t: `${nm} : ${o.full > 1 ? o.full + ' ont leur ' : ''}sortie pleine.`, f: 'Relie la sortie à un convoyeur, ou ajoute des machines qui consomment.', b: W.list.find(b => b.k === k && b.st === 2) }); }
  if (idle) out.push({ s: 2, w: 4 + idle, t: `${idle} foreuse${idle > 1 ? 's' : ''} à l’arrêt, sortie pleine.`, f: 'Relie-les, ajoute des fonderies, ou accélère les convoyeurs.', b: W.list.find(b => b.k === 'drill' && b.st === 2) });
  return out.sort((a, b) => b.w - a.w);
}

/* ---------- sauvegarde ----------
   v: 2 ajoute N (taille), player, reveal (brouillard compressé), et o[10] = extras par bâtiment (coffre, munitions, bras, croisement).
   loadState accepte aussi les sauvegardes v1 (carte 52×52 recréée par l'ancien générateur, énergie partout, carte révélée). */
const rle = A => { const o = []; let v = 0, n = 0; for (let i = 0; i < A.length; i++) { if (A[i] === v) n++; else { o.push(n); v = A[i]; n = 1; } } o.push(n); return o.join(','); };
const unrle = (s, A) => { let i = 0, v = 0; for (const n of String(s).split(',')) { const k = +n || 0; if (v) A.fill(1, i, Math.min(A.length, i + k)); i += k; v ^= 1; } return A; };
function saveState(net) {
  const L = W.list.filter(b => b.k !== 'core').map(b => {
    const o = [b.k, b.x, b.y, b.d, b.lv, Math.round(b.hp), b.k === 'unload' ? [b.f, b.rv] : b.out !== undefined ? [b.f, 0, b.out] : b.f ?? null];
    if (b.fr) o[8] = b.fr; if (b.rl) o[9] = b.rl; if (b.it?.length) o[7] = b.it.map(i => [i.i, +i.p.toFixed(2), i.e]); if (b.in) o[7] = [b.in, b.o];
    const x = {}; if (b.c && b.n) x.c = b.c.slice(); if (b.k === 'gun') x.am = b.am; if (b.k === 'arm' && b.h >= 0) x.h = b.h; if (b.ln && b.ln.some(l => l.length)) x.ln = b.ln.map(l => l.map(i => [i.i, +i.p.toFixed(2)])); if (b.k === 'drill' && b.o) x.o = b.o; if (b.k === 'gener' && b.fuel) x.fu = b.fuel;
    if (Object.keys(x).length) o[10] = x; if (net) { o[11] = b.id; if (b.in) o[12] = [+b.pr.toFixed(3), b.on]; else if (b.k === 'drill') o[12] = [+b.pr.toFixed(3)]; } return o;
  });
  const p = W.player;
  const s = { v: 2, N: W.N, run: W.run, biome: W.biome, t: W.t, tod: W.tod, stage: W.stage, tech: W.tech, inv: W.inv, made: W.made, wave: W.wave, nextWave: W.nextWave, we: W.we, weT: W.weT, launch: W.launch, kills: W.kills, free: W.free, splits: W.splits, eliteK: W.eliteK, bossK: W.bossK, core: W.core.hp, L };
  if (p) s.player = [+p.x.toFixed(2), +p.y.toFixed(2), Math.round(p.hp), p.dead ? 1 : 0, +(p.respawn || 0).toFixed(1)];
  s.reveal = rle(W.reveal);
  s.foes = W.foes.map(f => [f.role, +f.x.toFixed(1), +f.y.toFixed(1), Math.round(f.hp), Math.round(f.mhp), f.id, f.el || '']);
  if (net) { s.cid = W.core.id; s.fid = W.fid; s.ghosts = W.ghosts; s.mets = W.mets || null; s.weN = W.weN; s.weI = W.weI; }
  return s;
}
function loadState(s) {
  if (!s || typeof s !== 'object' || !s.run || typeof s.run !== 'object') throw new Error('Sauvegarde illisible');
  const v = +s.v || 1, run = Object.assign(newRun(), s.run); if (!run.perks || typeof run.perks !== 'object') run.perks = {}; if (!Array.isArray(run.times)) run.times = [];
  const N = v >= 2 ? clamp(+s.N || BIG, 16, 400) : MAP;
  newWorld(run, { biome: BIOMES[s.biome] ? s.biome : undefined, N });
  for (const k of ['t', 'tod', 'stage', 'tech', 'inv', 'made', 'wave', 'nextWave', 'we', 'weT', 'launch', 'kills', 'free', 'splits', 'eliteK', 'bossK']) if (s[k] !== undefined && s[k] !== null) W[k] = s[k];
  if (!WEATHER[W.we]) W.we = 'clair'; W.tech = Object.assign({ drill: 0, mach: 0, belt: 0, pow: 0, dmg: 0, hp: 0 }, W.tech);
  for (const k of ['inv', 'made']) { const a = Array.isArray(W[k]) ? W[k].slice(0, NI) : []; while (a.length < NI) a.push(0); W[k] = a.map(n => +n || 0); }
  if (v < 2) { W.allPow = 1; W.reveal.fill(1); W.inv[MUN] = Math.max(W.inv[MUN], 30); }
  W.sec = Math.floor(W.t); refreshMods();
  for (const o of Array.isArray(s.L) ? s.L : []) {
    try {
      if (!Array.isArray(o) || !B[o[0]] || o[0] === 'core' || !fits(o[0], o[1], o[2])) continue;
      const b = addB(o[0], o[1], o[2], o[3] & 3, clamp(o[4] | 0, 1, 3), o[11] > 0 ? o[11] | 0 : 0); b.hp = Math.min(b.mhp, +o[5] || b.mhp); if (Array.isArray(o[12])) { b.pr = +o[12][0] || 0; if (b.in) b.on = o[12][1] ? 1 : 0; }
      if (Array.isArray(o[6])) { if (o[6][0] !== null && o[6][0] !== undefined) b.f = o[6][0]; if (b.k === 'unload') b.rv = o[6][1]; if (o[6][2] !== undefined) b.out = o[6][2]; } else if (o[6] !== null && o[6] !== undefined) b.f = o[6];
      if (o[7]) { if (b.it && !b.ln) { b.it = o[7].map(i => ({ i: i[0], p: clamp(+i[1] || 0, 0, 1), e: i[2], v: 0 })).sort((a, c) => c.p - a.p); for (let j = 1; j < b.it.length; j++) b.it[j].p = Math.min(b.it[j].p, Math.max(0, b.it[j - 1].p - GAP)); for (const i of b.it) b.seen |= 1 << i.i; } else if (b.in) { for (const i in b.in) b.in[i] = +o[7][0]?.[i] || 0; b.o = +o[7][1] || 0; } }
      if (o[8]) b.fr = o[8]; if (o[9]) b.rl = o[9]; b.born = -99;
      const x = o[10]; if (x) { if (x.c && b.c) { b.c = x.c.slice(0, NI).map(n => +n || 0); while (b.c.length < NI) b.c.push(0); b.n = b.c.reduce((a, c) => a + c, 0); } if (x.am !== undefined && b.k === 'gun') b.am = +x.am || 0; if (x.h !== undefined && b.k === 'arm') { b.h = x.h; b.sw = 1; } if (x.ln && b.ln) b.ln = x.ln.map(l => l.map(i => ({ i: i[0], p: i[1], e: 0, v: 0 }))); if (x.o && b.k === 'drill') b.o = x.o; if (x.fu && b.k === 'gener') b.fuel = x.fu; }
    } catch (e) { }
  }
  W.core.mhp = maxHp(W.core); W.core.hp = clamp(+s.core || W.core.mhp, 1, W.core.mhp);
  for (const f of Array.isArray(s.foes) ? s.foes : []) { if (!ROLES[f[0]]) continue; const q = spawnFoe(f[0] === 'boss' ? 'ta' : f[0], { x: f[1], y: f[2] }, f[0] === 'boss'); q.x = f[1]; q.y = f[2]; q.hp = f[3]; q.mhp = f[4]; if (f[5] > 0) q.id = f[5]; if (ELITES[f[6]]) q.el = f[6]; }
  if (s.cid > 0) { W.core.id = s.cid; if (s.cid >= ID) ID = s.cid + 1; } if (s.fid > 0) W.fid = Math.max(W.fid, s.fid); if (Array.isArray(s.ghosts)) W.ghosts = s.ghosts.filter(g => g && B[g.k]); if (s.weN !== undefined) { W.weN = s.weN || ''; W.weI = +s.weI || 0; }
  if (v >= 2 && s.reveal) unrle(s.reveal, W.reveal);
  const pp = s.player; if (Array.isArray(pp) && isFinite(pp[0]) && isFinite(pp[1])) { const p = W.player; p.x = clamp(+pp[0], .3, W.N - .3); p.y = clamp(+pp[1], .3, W.N - .3); p.hp = clamp(+pp[2] || p.hpMax, 0, p.hpMax); p.dead = pp[3] ? 1 : 0; p.respawn = p.dead ? Math.max(.1, +pp[4] || PLAYER.respawn) : 0; }
  reveal(W.player.x, W.player.y, FOG_R); W.pdirty = 1; W.fx = []; return W;
}
