/* Forge & Monster's — coop en ligne (2 à 4 joueurs) : synchronisation, sans aucun affichage
   ----------------------------------------------------------------------------------------------
   Modèle : HÔTE AUTORITAIRE. La simulation n'est pas déterministe (hasard des vagues, des météores, positions des
   ennemis), donc pas de « lockstep » : seul l'hôte décide de ce qui compte.
   - À l'arrivée, l'invité reçoit un instantané complet ('snap' : saveState(true) avec les identifiants des
     bâtiments, le contenu des tapis et des machines, ennemis, fantômes, brouillard compressé). La carte elle-même
     n'est pas envoyée : elle est recréée à l'identique à partir de la graine.
   - Commandes : l'invité ne modifie jamais l'usine lui-même. build, buildBelt, pasteBP (plans), sell, undo, upgrade, research,
     doStage, rebuildGhosts, craft, playerAct et les réglages (turnBelt, turnB, setF, setRv, togOut) sont remplacés
     chez lui par des versions qui vérifient localement (pour répondre tout de suite « Trop loin », « Ressources
     insuffisantes »…) puis envoient la commande à l'hôte. L'hôte l'exécute avec les fonctions normales, en se
     mettant à la place du joueur (portée, file de fabrication, pile d'annulation propres à chacun).
   - Événements : tout changement de structure chez l'hôte (addB, removeB, touchB) est noté dans W.nl puis diffusé
     dans l'ordre ('ev' : ajout complet, retrait, réglages). Les invités les appliquent tels quels, sans vérifier.
   - État léger, ~10 fois par seconde ('st', peut être sauté si le canal sature) : horloge, météo, vague, stock du
     noyau, recherche, étage, personnages (vie, mort, file de fabrication), ennemis (positions interpolées chez
     l'invité), bâtiments abîmés.
   - Contenu tournant ('ct', 4 fois par seconde, 40 bâtiments à chaque fois) : objets sur les tapis, machines,
     coffres, munitions… L'invité fait tourner la même simulation pour que tout bouge en douceur ; ce rafraîchissement
     corrige peu à peu les petits écarts.
   - Somme de contrôle de la structure ('ck', toutes les 2 s) : si elle diffère, l'invité redemande un instantané.
   - Chaque joueur décide de la position de son propre personnage (envoyée ~12 fois par seconde) ; l'hôte décide de
     sa vie, de sa mort et de sa réapparition (compteur life).
   Transport : COOP.net = { sendTo(uid, m, droppable), broadcast(m, droppable), sendInput(m), leave() } (js/net.js
   avec PeerJS, ou un faux réseau en mémoire dans tests/coop.test.js). */
const COOP_KEY = 'forge.coop.v1', COOP_ME = 'forge.coop.me', COOP_V = 1, COOP_MAX = 4;
const COOP_COLS = ['#ff8a3d', '#4fb8ff', '#ff5f8f', '#62d26f', '#b78cff', '#ffd23f'];
const COOP = { on: false, host: false, me: '', code: '', started: false, players: {}, net: null, hpause: 0, ping: 0, idx: null, idxV: -1, idxW: null, fxq: [], tm: {}, sum: 0, sync: 0, resyncs: 0, cur: 0, ghSig: '', lastPos: null, notes: {}, pend: {}, pick: null, fresh: 0 };
/* crochets d'interface (remplacés par main.js dans le navigateur) */
const CO_UI = { toast() { }, no() { }, enter() { }, roster() { }, over() { }, end() { }, pick() { }, pause() { } };
const coopStore = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { } }
};
const r2 = v => Math.round(v * 100) / 100;

/* ---------- profil local : identifiant stable, pseudo, couleur, statistiques personnelles ---------- */
function coopMe() {
  let m = coopStore.get(COOP_ME);
  if (!m || typeof m !== 'object' || !m.uid) { m = { uid: 'u' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4), name: '', col: COOP_COLS[Math.random() * COOP_COLS.length | 0] }; }
  m.st = Object.assign({ games: 0, built: 0, mined: 0 }, m.st || {}); if (!COOP_COLS.includes(m.col)) m.col = COOP_COLS[0]; coopStore.set(COOP_ME, m); return m;
}
function coopSetMe(o) { const m = Object.assign(coopMe(), o); coopStore.set(COOP_ME, m); return m; }
function coopStat(k, n = 1) { const m = coopMe(); m.st[k] = (m.st[k] || 0) + n; coopStore.set(COOP_ME, m); }
const coopName = s => String(s || '').replace(/[<>&"'\u0000-\u001f]/g, '').trim().slice(0, 14) || 'Joueur';

/* ---------- index des bâtiments par identifiant ---------- */
function coopById(id) {
  if (COOP.idxW !== W || COOP.idxV !== W.topo || !COOP.idx) { COOP.idx = new Map(); for (const b of W.list) COOP.idx.set(b.id, b); COOP.idxV = W.topo; COOP.idxW = W; }
  return COOP.idx.get(+id) || null;
}
const cfgOf = b => [b.f ?? null, b.rv ?? null, b.out ?? null, b.fr || 0, b.rl || 0];
function cfgSet(b, c) { if (!Array.isArray(c)) return; if (c[0] !== null && c[0] !== undefined) b.f = c[0]; if (c[1] !== null && c[1] !== undefined) b.rv = c[1]; if (c[2] !== null && c[2] !== undefined) b.out = c[2]; b.fr = c[3] || 0; b.rl = c[4] || 0; W.dirty = true; }
const KH = {}; const kHash = k => KH[k] ??= hashStr(k);
/* somme de contrôle de la structure (indépendante de l'ordre de W.list) */
function coopSum() {
  let s = W.list.length >>> 0;
  for (const b of W.list) { let h = Math.imul(b.id, 2654435761) ^ kHash(b.k); for (const v of [b.x, b.y, b.d, b.lv, b.f ?? 9, b.rv ?? 9, b.out ?? 99, b.fr || 0, b.rl || 0]) { h ^= (v + 7) | 0; h = Math.imul(h, 16777619); } s = (s + (h >>> 0)) >>> 0; }
  return s;
}

/* ---------- personnages ---------- */
function coopTag(p, r) { p.uid = r.u; p.name = r.n; p.col = r.c; return p; }
function coopNewRemote(r) {
  const p = newPlayer(); p.undo = []; p.life = 0; p.on = r.on ? 1 : 0;
  const s = r.sv; if (s) { if (isFinite(s.x) && isFinite(s.y) && walk(Math.floor(s.x), Math.floor(s.y))) { p.x = clamp(+s.x, .3, W.N - .3); p.y = clamp(+s.y, .3, W.N - .3); } p.hp = clamp(+s.hp || p.hpMax, 1, p.hpMax); if (s.dead) { p.dead = 1; p.respawn = PLAYER.respawn; } r.sv = null; }
  p.tx = p.x; p.ty = p.y; return coopTag(p, r);
}
/* [uid, x, y, dir, hp, hpMax, mort, réapparition, life, en ligne, file de fabrication] */
const pEnc = (r, p) => [r.u, r2(p.x), r2(p.y), r2(p.dir || 0), Math.round(p.hp), p.hpMax, p.dead ? 1 : 0, r2(p.respawn || 0), p.life || 0, r.on ? 1 : 0, p.cq.map(q => [q.i, r2(q.t), q.T])];
function coopPlayersEnc() { const o = []; for (const u in COOP.players) { const r = COOP.players[u]; if (r.p) o.push(pEnc(r, r.p)); } return o; }
function coopRosterEnc() { return Object.values(COOP.players).map(r => [r.u, r.n, r.c, r.on ? 1 : 0, r.h ? 1 : 0, r.ping | 0]); }
function coopRoster() { if (COOP.host && COOP.net) COOP.net.broadcast({ t: 'ro', l: coopRosterEnc(), code: COOP.code, s: COOP.started ? 1 : 0 }); CO_UI.roster(); }
const coopOnline = () => Object.values(COOP.players).filter(r => r.on);

/* ======================================================================== HÔTE */
function coopHost(net, prof, code = '') {
  coopReset(); Object.assign(COOP, { on: true, host: true, net, me: prof.uid, code });
  COOP.players[prof.uid] = { u: prof.uid, n: coopName(prof.name), c: prof.col || COOP_COLS[0], on: 1, h: 1, ping: 0, p: null, st: {} };
}
function coopReset() {
  coopWrap(false);
  Object.assign(COOP, { on: false, host: false, me: '', code: '', started: false, players: {}, net: null, hpause: 0, ping: 0, idx: null, idxV: -1, idxW: null, fxq: [], tm: {}, sum: 0, sync: 0, resyncs: 0, cur: 0, ghSig: '', lastPos: null, notes: {}, pend: {}, pick: null, fresh: 0, ending: 0 });
}
/* reprise d'une partie sauvée : le monde et les personnages des amis (hors ligne jusqu'à leur retour) */
function coopResume(s) {
  loadState(s.w);
  for (const u in s.pl || {}) { if (u === COOP.me) continue; const q = s.pl[u]; COOP.players[u] = { u, n: coopName(q.n), c: COOP_COLS.includes(q.c) ? q.c : COOP_COLS[1], on: 0, h: 0, ping: 0, p: null, st: q.st || {}, sv: q }; }
  return W;
}
/* le monde W est prêt chez l'hôte : on branche le journal réseau et les personnages */
function coopAttach() {
  W.net = 'host'; W.nl = { t: new Set(), rm: [] }; W.run.mode = 'coop'; W.undo = [];
  const me = COOP.players[COOP.me]; me.p = coopTag(W.player, me); W.player.on = 1; W.player.life = W.player.life || 0;
  W.others = []; for (const u in COOP.players) { if (u === COOP.me) continue; const r = COOP.players[u]; r.p = coopNewRemote(r); W.others.push(r.p); }
  for (const b of W.list) b.nk = 1;
  const fx = W.fx; fx.push = function (o) { Array.prototype.push.call(this, o); if (CO_FWD[o.t] && (o.t !== 'hit' || o.c === 2) && COOP.fxq.length < 60) COOP.fxq.push(o); return this.length; };
  COOP.started = true; COOP.tm = {}; COOP.ghSig = ''; COOP.fxq = [];
}
const CO_FWD = { kill: 1, boom: 1, bite: 1, hit: 1, wave: 1, stage: 1, weather: 1, meteor: 1, pdie: 1, prespawn: 1 };
function coopLaunch() { coopAttach(); for (const r of coopOnline()) if (!r.h) coopSendSnap(r.u); coopRoster(); coopSave(); }
function coopSnap(uid) { coopFlush(null); return { t: 'snap', w: saveState(true), you: uid, pl: coopPlayersEnc(), ro: coopRosterEnc(), code: COOP.code }; }
function coopSendSnap(uid) { if (COOP.net) COOP.net.sendTo(uid, coopSnap(uid)); }
/* arrivée (ou retour) d'un joueur. Renvoie '' si accepté, sinon la raison du refus */
function coopJoin(uid, prof = {}, dry = false) {
  if (!COOP.host) return 'Pas de partie.'; let r = COOP.players[uid];
  if (r && r.h) return 'Cet appareil est déjà l’hôte de la partie.';
  if ((!r || !r.on) && coopOnline().length >= COOP_MAX) return `La partie est complète (${COOP_MAX} joueurs maximum).`;
  if (dry) return '';
  if (!r) r = COOP.players[uid] = { u: uid, n: '', c: '', on: 0, h: 0, ping: 0, p: null, st: {} };
  const was = r.on; r.n = coopName(prof.name); r.on = 1; r.ping = 0;
  const taken = new Set(coopOnline().filter(o => o !== r).map(o => o.c)); r.c = COOP_COLS.includes(prof.col) && !taken.has(prof.col) ? prof.col : (COOP_COLS.find(c => !taken.has(c)) || COOP_COLS[0]);
  if (COOP.started) { if (!r.p) { r.p = coopNewRemote(r); W.others.push(r.p); } coopTag(r.p, r); r.p.on = 1; r.p.tx = r.p.x; r.p.ty = r.p.y; coopSendSnap(uid); }
  if (!was) coopNote(`${r.n} a rejoint la partie.`, 'good');
  coopRoster(); return '';
}
function coopLeave(uid) {
  const r = COOP.players[uid]; if (!r || !r.on || r.h) return; r.on = 0; if (r.p) r.p.on = 0;
  coopNote(`${r.n} a quitté la partie.`); coopRoster(); coopSave();
}
/* message à tous (et à l'hôte lui-même) */
function coopNote(s, k = '', by = '') { if (COOP.net) COOP.net.broadcast({ t: 'n', s, k, by }); if (by !== COOP.me) CO_UI.toast(s, k); }
const CO_FEM = { drill: 1, smelt: 1, forge: 1, gun: 1 };
function coopNotable(by, b) {
  if (!by || BELTLIKE[b.k] || b.k === 'wall' || b.k === 'pole' || b.k === 'core') return; const r = COOP.players[by]; if (!r) return;
  const t = COOP.notes[by] || -1e9; if (W.t - t < 30) return; COOP.notes[by] = W.t;
  coopNote(`${r.n} a posé ${CO_FEM[b.k] ? 'une' : 'un'} ${B[b.k].n.toLowerCase()}.`, '', by);
}
/* diffuse les changements de structure notés depuis le dernier appel */
function coopFlush(by) {
  const nl = W && W.nl; if (!nl || (!nl.t.size && !nl.rm.length)) return; const e = [];
  for (const b of nl.rm) if (b.nk && !b.rs) { b.rs = 1; e.push(['r', b.id, b.boom ? 1 : 0]); }
  for (const b of nl.t) { if (b.dead) continue; if (!b.nk) { b.nk = 1; e.push(['a', b.id, b.k, b.x, b.y, b.d, b.lv, cfgOf(b)]); coopNotable(by, b); } else e.push(['s', b.id, b.d, b.lv, cfgOf(b)]); }
  nl.t.clear(); nl.rm.length = 0; if (e.length && COOP.net) COOP.net.broadcast({ t: 'ev', by: by || '', e });
}
/* commandes reçues d'un invité : exécutées avec les fonctions normales, à la place de son personnage */
const CO_PLAN_OPS = { new: 1, tin: 1, tout: 1, turn: 1, cross: 1, split: 1, link: 1, open: 1 };
function coopPlanOk(plan) {
  if (!Array.isArray(plan) || !plan.length || plan.length > 600) return null; const out = [];
  for (const q of plan) {
    if (!q || !CO_PLAN_OPS[q.op]) return null; const x = q.x | 0, y = q.y | 0, o = at(x, y), p = { x, y, d: q.d | 0, op: q.op }; if (q.fr !== undefined && q.fr !== null) p.fr = q.fr | 0; if (q.br !== undefined && q.br !== null) p.br = q.br | 0;
    if (p.op === 'turn' || p.op === 'link' || p.op === 'split') { if (!o || o.k !== 'belt') return null; }
    else if (p.op === 'open') { if (!o || (o.k !== 'split' && o.k !== 'sort')) return null; }
    else if (p.op === 'cross') { if (!o || (o.k !== 'belt' && o.k !== 'cross')) return null; }
    out.push(p);
  }
  return out;
}
/* plan (copier-coller) reçu d'un invité : on ne garde que des entrées bien formées */
function coopBpOk(bp) {
  if (!bp || typeof bp !== 'object' || !Array.isArray(bp.L)) return null; const L = [];
  for (const e of bp.L.slice(0, BP_MAX)) { if (!Array.isArray(e) || typeof e[0] !== 'string' || !Object.prototype.hasOwnProperty.call(B, e[0])) continue; const c = Array.isArray(e[5]) ? e[5].slice(0, 5).map(v => v === null || v === undefined ? null : +v || 0) : null; L.push([e[0], e[1] | 0, e[2] | 0, e[3] & 3, 1, c]); }
  return { w: bp.w | 0, h: bp.h | 0, L };
}
const CO_EXEC = {
  b(m) { const k = String(m.k); if (!B[k] || B[k].hid || k === 'core') return 'Construction inconnue'; const x = m.x | 0, y = m.y | 0, w = whyNot(k, x, y); if (w) return w; build(k, x, y, m.d & 3); return ''; },
  bp(m) { const r = pasteBP(coopBpOk(m.bp), m.x | 0, m.y | 0); return r.n ? '' : r.far ? 'Trop loin' : r.poor ? 'Ressources insuffisantes' : 'Rien à poser ici'; },
  bb(m) { const p = coopPlanOk(m.plan); if (!p) return 'Le terrain a changé, retrace la ligne'; return buildBelt(p, m.rot & 3) ? '' : (W.why || 'Impossible ici'); },
  s(m) { const ops = []; for (const id of (Array.isArray(m.ids) ? m.ids : []).slice(0, 400)) sell(coopById(id), ops); pushUndo(ops); return ''; },
  u() { return undo() ? '' : 'Rien à annuler'; },
  up(m) { return upgrade(coopById(m.id)) ? '' : 'Amélioration impossible'; },
  res(m) { return TECH[m.k] && research(m.k) ? '' : 'Ressources insuffisantes'; },
  st(m, r) { if (!doStage()) return 'Il manque des ressources pour cet étage'; coopNote(`${r.n} a assemblé l’étage ${W.stage}.`, 'good', r.u); return ''; },
  rg() { rebuildGhosts(); return ''; },
  cr(m) { return craft(+m.i) ? '' : 'Ressources insuffisantes'; },
  a(m, r) { const p = W.player; p.mt = 0; const o = playerAct(m.x | 0, m.y | 0); if (o >= 0) { r.st.mined = (r.st.mined || 0) + 1; p.mt = .15; } return ''; },
  tb(m) { turnBelt(coopById(m.id)); return ''; }, tr(m) { turnB(coopById(m.id)); return ''; },
  f(m) { setF(coopById(m.id), m.v); return ''; }, rv(m) { setRv(coopById(m.id), m.v); return ''; }, o(m) { togOut(coopById(m.id), m.v); return ''; }
};
function coopInput(uid, m) {
  const r = COOP.players[uid]; if (!r || !m || typeof m !== 'object') return;
  if (m.c === 'ping') { r.ping = m.rtt | 0; return; }
  if (!COOP.started || !W) return; const p = r.p; if (!p) return;
  if (m.c === 'p') { if (!p.dead && (m.l | 0) === (p.life || 0) && isFinite(m.x) && isFinite(m.y)) { p.tx = clamp(+m.x, .3, W.N - .3); p.ty = clamp(+m.y, .3, W.N - .3); p.dir = +m.d || 0; const k = Math.floor(p.tx) * 4096 + Math.floor(p.ty); if (k !== p.rc) { p.rc = k; reveal(p.tx, p.ty, FOG_R); } } return; }
  if (m.c === 'sync') { COOP.resyncs++; coopSendSnap(uid); return; }
  const f = CO_EXEC[m.c]; if (!f || W.over) return;
  /* on se met à la place du joueur : sa position la plus récente (un peu de marge pour le délai), sa pile d'annulation */
  const me = W.player, und = W.undo; p.x = p.tx ?? p.x; p.y = p.ty ?? p.y; p.reach += 1.5; W.player = p; W.undo = p.undo || (p.undo = []); let why = '';
  try { why = f(m, r) || ''; } catch (e) { why = 'Action impossible'; } finally { p.reach -= 1.5; W.player = me; W.undo = und; }
  if (m.c === 'b' && !why) r.st.built = (r.st.built || 0) + 1;
  if (why && COOP.net && m.c !== 'a') COOP.net.sendTo(uid, { t: 'no', s: why });
  coopFlush(uid);
}
const ROLE_K = Object.keys(ROLES);
function coopStateMsg() {
  const F = W.foes.map(f => [f.id, ROLE_K.indexOf(f.role), r2(f.x), r2(f.y), Math.round(f.hp), Math.round(f.mhp), r2(f.a), f.at > .5 ? 1 : 0, ELITE_IDS.indexOf(f.el)]), D = [];
  for (const b of W.list) if (b.hp < b.mhp - .5 && D.length < 200) D.push([b.id, Math.round(b.hp)]);
  return { t: 'st', T: r2(W.t), tod: +W.tod.toFixed(4), we: W.we, weN: W.weN, weI: r2(W.weI), wv: W.wave, nw: r2(W.nextWave), la: r2(W.launch), ov: W.over, sg: W.stage, te: W.tech, inv: W.inv, made: W.made, k: W.kills, sat: r2(W.sat), pg: Math.round(W.pgen), pu: Math.round(W.puse), fr: W.free || 0, ch: Math.round(W.core.hp), P: coopPlayersEnc(), F, D, hp: COOP.hpause ? 1 : 0, mt: (W.mets || []).map(m => [r2(m.x), r2(m.y), r2(m.t)]) };
}
/* contenu d'un bâtiment (objets, stocks, progression) */
function cEnc(b) {
  const o = { i: b.id, h: Math.round(b.hp) };
  if (b.ln) o.ln = b.ln.map(l => l.map(t => [t.i, r2(t.p)])); else if (b.it) o.it = b.it.map(t => [t.i, r2(t.p), t.e]);
  if (b.in) o.m = [Object.keys(b.in).map(i => [+i, b.in[i]]), b.o, r2(b.pr), b.on]; if (b.k === 'drill') o.dr = [b.o, r2(b.pr)];
  if (b.c) o.c = b.c.slice(); if (b.k === 'gun') o.am = b.am; if (b.k === 'gener') o.g = [b.fuel, r2(b.burn)]; if (b.k === 'arm') o.a = [b.h, r2(b.sw)];
  return o;
}
function coopContents() { const L = W.list, n = Math.min(40, L.length), o = []; for (let k = 0; k < n; k++) { COOP.cur = (COOP.cur + 1) % L.length; o.push(cEnc(L[COOP.cur])); } return { t: 'ct', L: o }; }
function coopGhSig() { let s = W.ghosts.length * 1e6; for (const g of W.ghosts) s += g.x * 997 + g.y * 13 + (g.lv || 1); return s + ''; }
function coopHostFrame(dt) {
  if (!W || !COOP.started) return; coopFlush(COOP.me); const T = COOP.tm, n = COOP.net; for (const k of ['st', 'fx', 'ct', 'ck', 'gh', 'ro']) T[k] = (T[k] || 0) + dt;
  if (T.fx >= .1 && COOP.fxq.length) { T.fx = 0; n.broadcast({ t: 'fx', f: COOP.fxq.splice(0).map(o => { const q = Object.assign({}, o); if (q.t === 'wave') q.n = W.wave; if (q.t === 'weather') q.we = W.we; return q; }) }); }
  if (T.st >= .1) { T.st = 0; n.broadcast(coopStateMsg(), true); }
  if (T.ct >= .25) { T.ct = 0; if (W.list.length) n.broadcast(coopContents(), true); }
  if (T.ck >= 2) { T.ck = 0; n.broadcast({ t: 'ck', h: coopSum(), n: W.list.length }); }
  if (T.gh >= .5) { T.gh = 0; const s = coopGhSig(); if (s !== COOP.ghSig) { COOP.ghSig = s; n.broadcast({ t: 'gh', g: W.ghosts }); } }
  if (T.ro >= 3) { T.ro = 0; coopRoster(); }
}
/* ---------- sauvegarde de la partie coop, chez l'hôte (jamais à la place de la partie solo) ---------- */
function coopSave() {
  if (!COOP.on || !COOP.host || !W || !COOP.started || W.over || W.lesson) return false; const pl = {};
  for (const u in COOP.players) { const r = COOP.players[u]; if (u === COOP.me) continue; const p = r.p, q = p ? { x: r2(p.x), y: r2(p.y), hp: Math.round(p.hp), dead: p.dead ? 1 : 0 } : (r.sv || {}); pl[u] = Object.assign({ n: r.n, c: r.c, st: r.st || {} }, q); }
  return coopStore.set(COOP_KEY, { v: COOP_V, at: Date.now(), me: COOP.me, w: saveState(), pl });
}
function coopLoadSave() { const s = coopStore.get(COOP_KEY); return s && s.v === COOP_V && s.w && s.w.run && BIOMES[s.w.biome] ? s : null; }
function coopDropSave() { coopStore.del(COOP_KEY); }
/* recommencer le même monde (après une défaite) : chacun repart du noyau */
function coopRestart() {
  const run = W.run, bio = W.biome; newWorld(run, { biome: bio }); for (const u in COOP.players) COOP.players[u].p = null;
  coopAttach(); for (const r of coopOnline()) if (!r.h) coopSendSnap(r.u); coopRoster(); coopSave();
}

/* ======================================================================== INVITÉ */
function coopGuest(net, prof, code = '') { coopReset(); Object.assign(COOP, { on: true, host: false, net, me: prof.uid, code }); }
function coopSend(m) { if (COOP.net) COOP.net.sendInput(m); }
function coopRosterSet(l) {
  const seen = {}; for (const e of l || []) { const [u, n, c, on, h, ping] = e; seen[u] = 1; const r = COOP.players[u] || (COOP.players[u] = { u, p: null }); Object.assign(r, { n, c, on, h, ping }); if (r.p) coopTag(r.p, r); }
  for (const u in COOP.players) if (!seen[u]) delete COOP.players[u];
}
function coopMsg(m) {
  if (!m || typeof m !== 'object' || COOP.host) return;
  switch (m.t) {
    case 'ro': coopRosterSet(m.l); if (m.code) COOP.code = m.code; CO_UI.roster(); break;
    case 'snap': coopLoadSnap(m); break;
    case 'ev': if (COOP.started && !COOP.sync) coopApplyEv(m); break;
    case 'st': if (COOP.started && !COOP.sync) coopApplyState(m); break;
    case 'ct': if (COOP.started && !COOP.sync) for (const o of m.L || []) cDec(o); break;
    case 'ck': if (COOP.started && !COOP.sync) { const h = coopSum(); if (h !== m.h) { COOP.sync = 1; COOP.resyncs++; coopSend({ c: 'sync' }); } } break;
    case 'gh': if (COOP.started && Array.isArray(m.g)) W.ghosts = m.g.filter(g => g && B[g.k]); break;
    case 'fx': if (COOP.started) for (const f of m.f || []) { if (f.t === 'wave' && f.n) W.wave = f.n; if (f.t === 'stage' && f.n) W.stage = Math.max(W.stage, f.n); if (f.t === 'weather' && WEATHER[f.we]) W.we = f.we; W.fx.push(f); } break;
    case 'n': if (m.by !== COOP.me) CO_UI.toast(m.s, m.k); break;
    case 'no': CO_UI.no(m.s); break;
    case 'end': CO_UI.end(m.s || 'La partie est terminée.'); break;
  }
}
function coopLoadSnap(m) {
  const first = !COOP.started; coopWrap(true); coopRosterSet(m.ro); if (m.code) COOP.code = m.code;
  loadState(m.w); W.net = 'guest'; W.others = []; W.run.mode = 'coop'; COOP.idx = null; COOP.started = true; COOP.sync = 0; COOP.lastPos = null; COOP.pend = {};
  for (const f of W.foes) { f.tx = f.x; f.ty = f.y; }
  W.player.uid = COOP.me; W.player.life = 0; W.player.on = 1; const r = COOP.players[COOP.me]; if (r) coopTag(W.player, r);
  coopApplyPlayers(m.pl, true); CO_UI.enter(first);
}
function coopApplyPlayers(P, force) {
  const seen = {};
  for (const e of P || []) {
    const [u, x, y, dir, hp, hpMax, dead, resp, life, on, cq] = e; seen[u] = 1;
    if (u === COOP.me) {
      const p = W.player; p.hp = hp; p.hpMax = hpMax; if (dead && !p.dead) p.respawn = resp; p.dead = dead; if (dead) p.respawn = Math.min(p.respawn, resp) || resp;
      if (force || life !== (p.life || 0)) { p.x = x; p.y = y; p.life = life; reveal(x, y, FOG_R); COOP.lastPos = null; }
      p.cq = (cq || []).map(q => ({ i: q[0], t: q[1], T: q[2] })); continue;
    }
    const r = COOP.players[u] || { u, n: 'Joueur', c: COOP_COLS[1] }; let p = W.others.find(o => o.uid === u);
    if (!p) { p = { x, y, tx: x, ty: y, dir, hp, hpMax, dead, on, cq: [], reach: PLAYER.reach, mt: 0, hit: 0 }; coopTag(p, r); W.others.push(p); r.p = p; }
    if (force || Math.hypot(p.x - x, p.y - y) > 8 || (p.dead && !dead)) { p.x = x; p.y = y; }
    p.tx = x; p.ty = y; p.dir = dir; if (hp < p.hp) p.hit = .2; p.hp = hp; p.hpMax = hpMax; p.dead = dead; p.on = on;
    const k = Math.floor(x) * 4096 + Math.floor(y); if (k !== p.rc) { p.rc = k; reveal(x, y, FOG_R); }
  }
  for (const p of W.others) if (!seen[p.uid]) p.on = 0;
}
function coopApplyEv(m) {
  for (const e of m.e || []) {
    try {
      if (e[0] === 'r') { const b = coopById(e[1]); if (b) { if (!e[2]) W.fx.push({ t: 'sell', x: b.x + b.s / 2, y: b.y + b.s / 2 }); removeB(b); } }
      else if (e[0] === 'a') {
        const [, id, k, x, y, d, lv, c] = e; if (!B[k]) continue; const old = coopById(id); if (old) removeB(old);
        for (let j = 0; j < B[k].s; j++) for (let i = 0; i < B[k].s; i++) { const q = at(x + i, y + j); if (q && q.k !== 'core') removeB(q); }
        const b = addB(k, x, y, d & 3, lv || 1, id); cfgSet(b, c); W.fx.push(BELTLIKE[k] ? { t: 'belt', x: x + .5, y: y + .5 } : { t: 'place', x: x + b.s / 2, y: y + b.s / 2, s: b.s });
        if (m.by === COOP.me && COOP.pick && COOP.pick.k === k && COOP.pick.x === x && COOP.pick.y === y) { COOP.pick = null; CO_UI.pick(b); }
      } else if (e[0] === 's') {
        const b = coopById(e[1]); if (!b) continue; if (b.d !== e[2]) { b.d = e[2]; W.dirty = true; }
        if (e[3] !== b.lv) { b.lv = e[3]; b.mhp = maxHp(b); b.hp = b.mhp; W.pdirty = 1; W.fx.push({ t: 'up', x: b.x + b.s / 2, y: b.y + b.s / 2, s: b.s }); } cfgSet(b, e[4]);
      }
    } catch (err) { }
  }
}
function coopApplyState(m) {
  if (Math.abs(m.T - W.t) > 1) W.t = m.T; else W.t += (m.T - W.t) * .1;
  W.tod = m.tod; W.weN = m.weN || ''; W.weI = m.weI; if (WEATHER[m.we]) W.we = m.we; W.wave = m.wv; W.nextWave = m.nw; W.launch = m.la; W.stage = m.sg; W.kills = m.k; W.sat = m.sat; W.pgen = m.pg; W.puse = m.pu; W.free = m.fr;
  if (Array.isArray(m.inv)) W.inv = m.inv.slice(); if (Array.isArray(m.made)) W.made = m.made.slice();
  if (m.te && JSON.stringify(m.te) !== JSON.stringify(W.tech)) { const h0 = W.tech.hp; W.tech = Object.assign({}, m.te); refreshMods(); if (W.tech.hp !== h0) for (const b of W.list) { const x = maxHp(b); b.hp *= x / b.mhp; b.mhp = x; } }
  W.core.hp = m.ch;
  /* bâtiments abîmés : ceux qui ne sont plus dans la liste sont réparés */
  const dm = new Set(); for (const [id, hp] of m.D || []) { const b = coopById(id); if (b) { b.hp = Math.min(hp, b.mhp); dm.add(b); } } for (const b of COOP.dmg || []) if (!dm.has(b) && !b.dead) b.hp = b.mhp; COOP.dmg = dm;
  /* ennemis */
  const have = new Map(); for (const f of W.foes) have.set(f.id, f); const nf = [];
  for (const e of m.F || []) {
    const [id, ri, x, y, hp, mhp, a, att, ei] = e, role = ROLE_K[ri] || 'sw'; let f = have.get(id);
    if (!f) { const R = ROLES[role]; f = { id, k: BIOMES[W.biome].foes[role === 'boss' ? 'ta' : role], role, x, y, tx: x, ty: y, hp, mhp, r: R.r, a, cd: 0, ph: Math.random() * 6, off: 0, fl: 0, at: 0 }; }
    else have.delete(id);
    f.el = ELITE_IDS[ei] || ''; if (hp < f.hp) f.fl = .12; f.tx = x; f.ty = y; f.hp = hp; f.mhp = mhp; f.ta = a; if (att) f.at = 1; nf.push(f);
  }
  for (const f of have.values()) { f.dead = 1; f.gone = 1; } W.foes = nf;
  W.mets = (m.mt || []).map(q => ({ x: q[0], y: q[1], t: q[2] }));
  coopApplyPlayers(m.P, false);
  if (COOP.hpause !== m.hp) { COOP.hpause = m.hp; CO_UI.pause(m.hp); }
  if (m.ov !== W.over) { const o = W.over; W.over = m.ov; CO_UI.over(m.ov, o); }
}
function cDec(o) {
  const b = coopById(o.i); if (!b) return; if (o.h !== undefined) b.hp = Math.min(o.h, b.mhp);
  if (o.ln && b.ln) b.ln = o.ln.map(l => l.map(t => ({ i: t[0], p: t[1], e: 0, v: 1 })));
  else if (o.it && b.it) { b.it = o.it.map(t => ({ i: t[0], p: t[1], e: t[2], v: 1 })); for (const t of b.it) b.seen |= 1 << t.i; }
  if (o.m && b.in) { for (const [i, n] of o.m[0]) if (b.in[i] !== undefined) b.in[i] = n; b.o = o.m[1]; b.pr = o.m[2]; b.on = o.m[3]; }
  if (o.dr && b.k === 'drill') { b.o = o.dr[0]; b.pr = o.dr[1]; }
  if (o.c && b.c) { b.c = o.c.slice(); b.n = b.c.reduce((a, c) => a + c, 0); }
  if (o.am !== undefined && b.k === 'gun') b.am = o.am; if (o.g && b.k === 'gener') { b.fuel = o.g[0]; b.burn = o.g[1]; } if (o.a && b.k === 'arm') { b.h = o.a[0]; b.sw = o.a[1]; }
}
function coopGuestFrame(dt) {
  if (!W || !COOP.started) return; const p = W.player, T = COOP.tm; T.pos = (T.pos || 0) + dt; T.ping = (T.ping || 0) + dt;
  if (T.pos >= .08) { const L = COOP.lastPos; if (!L || Math.abs(L[0] - p.x) + Math.abs(L[1] - p.y) > .01 || T.pos > 1) { T.pos = 0; COOP.lastPos = [p.x, p.y]; coopSend({ c: 'p', x: r2(p.x), y: r2(p.y), d: r2(p.dir || 0), l: p.life || 0 }); } }
  if (T.ping >= 2) { T.ping = 0; coopSend({ c: 'ping', rtt: COOP.ping | 0 }); }
}

/* ---------- commandes de l'invité : vérification locale, puis envoi à l'hôte ---------- */
const CO_SOLO = {};
const CO_SET = {
  build: v => build = v, buildBelt: v => buildBelt = v, sell: v => sell = v, undo: v => undo = v, upgrade: v => upgrade = v, research: v => research = v, doStage: v => doStage = v,
  rebuildGhosts: v => rebuildGhosts = v, pasteBP: v => pasteBP = v, craft: v => craft = v, playerAct: v => playerAct = v, turnBelt: v => turnBelt = v, turnB: v => turnB = v, setF: v => setF = v, setRv: v => setRv = v, togOut: v => togOut = v
};
const CO_GET = { build: () => build, buildBelt: () => buildBelt, sell: () => sell, undo: () => undo, upgrade: () => upgrade, research: () => research, doStage: () => doStage, rebuildGhosts: () => rebuildGhosts, pasteBP: () => pasteBP, craft: () => craft, playerAct: () => playerAct, turnBelt: () => turnBelt, turnB: () => turnB, setF: () => setF, setRv: () => setRv, togOut: () => togOut };
let coopSellQ = null;
const CO_WRAP = {
  build(k, x, y, d = 0) {
    if (whyNot(k, x, y)) return null; const key = k + ':' + x + ':' + y, t = W.t; if (COOP.pend[key] > t - .8) return null; COOP.pend[key] = t;
    coopSend({ c: 'b', k, x, y, d }); coopStat('built'); if (k === 'unload' || k === 'sort') COOP.pick = { k, x, y }; return { net: 1, k, x, y, s: B[k].s };
  },
  buildBelt(plan, rot = 0) { W.why = beltWhy(plan); if (W.why) return false; coopSend({ c: 'bb', plan: plan.map(p => ({ x: p.x, y: p.y, d: p.d, op: p.op, fr: p.fr, br: p.br })), rot }); return true; },
  sell(b, ops) {
    if (!b || b.k === 'core' || b.lock || b.dead) return false; if (!coopSellQ) { coopSellQ = []; Promise.resolve().then(() => { const q = coopSellQ; coopSellQ = null; if (q.length) coopSend({ c: 's', ids: q }); }); }
    if (!coopSellQ.includes(b.id)) coopSellQ.push(b.id); return true;
  },
  undo() { coopSend({ c: 'u' }); return true; },
  upgrade(b) { if (!b || b.dead || b.lv >= 3 || !canPay(upCost(b))) return false; coopSend({ c: 'up', id: b.id }); return true; },
  research(k) { if (!TECH[k] || !canPay(techCost(k))) return false; coopSend({ c: 'res', k }); return true; },
  doStage() { if (!stageReady() || W.over) return false; coopSend({ c: 'st' }); return true; },
  rebuildGhosts() { let n = 0; const inv = W.inv.slice(); for (const g of W.ghosts) { if (!B[g.k] || !fits(g.k, g.x, g.y)) continue; const c = costOf(g.k); if (Object.keys(c).some(i => inv[i] < c[i])) continue; for (const i in c) inv[i] -= c[i]; n++; } if (n) coopSend({ c: 'rg' }); return n; },
  /* estimation locale (cases libres, portée, coût) puis envoi : l'hôte pose pour de vrai */
  pasteBP(bp, x, y) {
    const res = { n: 0, miss: 0, far: 0, poor: 0, net: 1 }; if (!bp || !Array.isArray(bp.L)) return res; const ext = Math.max(0, PLAYER.beltReach - W.player.reach), inv = W.inv.slice();
    for (const [k, dx, dy] of bp.L) { if (!B[k] || k === 'core') { res.miss++; continue; } const X = x + dx, Y = y + dy; if (!fits(k, X, Y)) { res.miss++; continue; } const w = whyNot(k, X, Y, ext); if (w === 'Trop loin') { res.far++; continue; } if (w && w !== 'Ressources insuffisantes') { res.miss++; continue; } const c = costOf(k); if (Object.keys(c).some(i => inv[i] < c[i])) { res.poor++; continue; } for (const i in c) inv[i] -= c[i]; res.n++; }
    if (res.n) coopSend({ c: 'bp', bp: { w: bp.w, h: bp.h, L: bp.L }, x: x | 0, y: y | 0 }); return res;
  },
  craft(i) {
    const p = W.player; if (!p || p.dead || HAND[i] === undefined) return false; const k = Object.keys(B).find(q => B[q].r?.out === i); if (!k || !unlocked(k) || p.cq.length >= 20) return false;
    const c = {}; for (const [j, n] of B[k].r.in) c[j] = n; if (!canPay(c)) return false; coopSend({ c: 'cr', i }); p.cq.push({ i, t: HAND[i], T: HAND[i] }); return true;
  },
  playerAct(x, y) {
    const p = W.player; p.why = ''; if (p.dead) { p.why = 'Personnage à terre'; return -1; } if (!inReach(x, y)) { p.why = 'Trop loin'; return -1; } if (p.mt > 0) return -1;
    const b = at(x, y); let o = -1;
    if (b && b.k === 'chest') { if (!b.n) return -1; let best = -1; b.c.forEach((n, i) => { if (n > 0 && (best < 0 || n > b.c[best])) best = i; }); o = best; }
    else { o = terAt(x, y) < 2 && !b ? W.ore[y * W.N + x] : -1; if (o < 0) return -1; p.dir = Math.atan2(y + .5 - p.y, x + .5 - p.x); W.fx.push({ t: 'mine', x: x + .5, y: y + .5, o }); coopStat('mined'); }
    p.mt = .3; coopSend({ c: 'a', x, y }); return o;
  },
  turnBelt(b) { if (!b || b.dead || b.k !== 'belt') return false; coopSend({ c: 'tb', id: b.id }); return true; },
  turnB(b) { if (!b || b.dead) return false; coopSend({ c: 'tr', id: b.id }); return true; },
  setF(b, v) { if (!b || b.dead) return false; coopSend({ c: 'f', id: b.id, v: +v }); return true; },
  setRv(b, v) { if (!b || b.dead) return false; coopSend({ c: 'rv', id: b.id, v: +v }); return true; },
  togOut(b, d) { if (!b || b.dead) return false; coopSend({ c: 'o', id: b.id, v: d & 3 }); return true; }
};
function coopWrap(on) {
  if (on === !!COOP.wrapped) return; COOP.wrapped = on;
  for (const k in CO_SET) { if (on) { CO_SOLO[k] = CO_GET[k](); CO_SET[k](CO_WRAP[k]); } else if (CO_SOLO[k]) CO_SET[k](CO_SOLO[k]); }
}

/* ======================================================================== commun */
/* à appeler à chaque image (et aussi en pause) */
function coopFrame(dt) {
  if (!COOP.on || !COOP.net) return;
  if (W && COOP.started) { const k = Math.min(1, dt * 12); for (const o of W.others) { if (o.tx === undefined) continue; const dx = o.tx - o.x, dy = o.ty - o.y; if (Math.abs(dx) + Math.abs(dy) > 6) { o.x = o.tx; o.y = o.ty; } else { o.x += dx * k; o.y += dy * k; } } }
  if (COOP.host) coopHostFrame(dt); else coopGuestFrame(dt);
}
/* l'hôte ferme la partie : tout le monde reçoit un écran de fin propre, le monde reste sauvé chez l'hôte */
function coopClose(msg) {
  if (!COOP.on) return; if (COOP.host) { coopSave(); if (COOP.net) COOP.net.broadcast({ t: 'end', s: msg || 'L’hôte a fermé la partie. Le monde est sauvegardé chez lui : il pourra la reprendre plus tard.' }); }
  const n = COOP.net; coopReset(); if (W) { W.net = undefined; W.nl = null; W.others = []; } try { n && n.leave && n.leave(); } catch { }
}
