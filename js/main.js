/* Forge & Monster's — démarrage, commandes, boucle, sauvegarde */
const P = { best: {}, biome: {}, daily: {}, lessons: {}, camp: {}, ach: {}, surv: 0, wins: 0, far: 0, kills: 0, save: null, side: null, pend: null, at: 0, snd: true, mus: true };
const CLOUD = { ok: false, db: null, id: '', busy: false, want: null, t: 0 };
const KEY = 'forge-infinie-v1';

/* ---------- sauvegarde : sur l'appareil, et sur le compte quand c'est possible ---------- */
function mergeMeta(o) {
  if (!o || typeof o !== 'object') return; for (const k of ['best', 'biome', 'daily', 'lessons', 'camp']) for (const i in o[k] || {}) { const v = +o[k][i]; if (v > 0 && (!P[k][i] || v < P[k][i])) P[k][i] = v; }
  for (const k of ['wins', 'far', 'kills', 'surv']) P[k] = Math.max(P[k], +o[k] || 0); for (const i in o.ach || {}) if (!P.ach[i]) P.ach[i] = +o.ach[i] || 1; if ((+o.at || 0) > P.at) { P.at = +o.at; const okS = s => s && (s.v === 1 || s.v === 2) && BIOMES[s.biome] ? s : null; P.save = okS(o.save); P.side = okS(o.side); P.pend = o.pend?.run && o.pend.perks?.every(k => PERKS[k]) ? o.pend : null; if (o.snd !== undefined) P.snd = !!o.snd; if (o.mus !== undefined) P.mus = !!o.mus; }
}
function saveMeta() { try { window.Hub && Hub.progress('forge', P.wins ? `Monde ${Math.max(P.far, 1)} atteint · ${P.wins} portail${P.wins > 1 ? 's' : ''}` : ''); } catch { } P.at = Date.now(); P.snd = AU.on; P.mus = AU.mus; const s = JSON.stringify(P); try { localStorage.setItem(KEY, s); } catch { } cloudPush(s); }
const slot = () => W.run.mode === 'exp' ? 'save' : 'side';
function saveRun() { if (COOP.on) { coopSave(); return; } if (W && !W.lesson && !W.over && W.t > 3) { P[slot()] = saveState(); if (slot() === 'save') P.pend = null; saveMeta(); } }
async function cloudPush(s) { if (!CLOUD.db) return; CLOUD.want = s; if (CLOUD.busy) return; CLOUD.busy = true; try { while (CLOUD.want) { const w = CLOUD.want; CLOUD.want = null; await CLOUD.db.doc(`data/users/${CLOUD.id}/partie`).set({ j: w, at: Date.now() }); } } catch { } CLOUD.busy = false; }
async function cloudInit() {
  try { const c = window.claude; if (!c?.use) return; const [db, us] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !us) return; const id = await us.id(); if (!id) return; const sn = await db.doc(`data/users/${id}/partie`).get(); if (sn.metadata?.fromCache && !sn.exists) return; if (sn.exists) { const d = sn.data(); mergeMeta(JSON.parse(d.j)); } CLOUD.db = db; CLOUD.id = id; CLOUD.ok = true; try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { } if (UI.screen === 'home') showScreen('home'); } catch { }
}

/* ---------- déroulé d'une partie ---------- */
function startWorld(run) { newWorld(run); run.last = W.biome; UI.reset(); prepWorld(); V.z = clamp(V.w / 11, 32, 46); showScreen('intro'); }
function resumeRun(s) { loadState(s); UI.reset(); prepWorld(); V.z = clamp(V.w / 11, 32, 46); hideScreen(); centerOn(W.core.x + 2, W.core.y + 2); toast('Partie reprise.'); }
function rollPerks() { const k = Object.keys(PERKS), o = []; while (o.length < 3) { const p = k[Math.random() * k.length | 0]; if (!o.includes(p) && !(p === 'cost' && (W.run.perks.cost || 0) > 6) && !(p === 'req' && (W.run.perks.req || 0) > 7)) o.push(p); } return o; }
function endWorld() {
  if (UI.screen) return; const r = W.run;
  if (COOP.on) { if (COOP.host) { if (W.over === 1) { sfx('win'); showScreen('coopWin'); } else { sfx('lose'); W.over = -2; setTimeout(() => COOP.on && W && showScreen('coopLose'), 900); } } return; }
  if (W.over === 1) {
    if (W.lesson) return; const L = r.lvl; let best, rec = false;
    if (r.camp) { best = P.camp[r.camp]; if (!best || W.t < best) { P.camp[r.camp] = W.t; rec = true; } P.kills += W.kills; P[slot()] = null; saveMeta(); achCheck(); sfx('win'); return showScreen('campWin', { rec: rec && !!best, best }); } if (r.mode === 'daily') { best = P.daily[today()]; if (!best || W.t < best) { P.daily[today()] = W.t; rec = true; } } else { best = P.best[L]; if (!best || W.t < best) { P.best[L] = W.t; rec = true; } if (!P.biome[W.biome] || W.t < P.biome[W.biome]) P.biome[W.biome] = W.t; if (r.mode === 'exp') P.far = Math.max(P.far, L); }
    P.wins++; P.kills += W.kills; achCheck(); r.total += W.t; r.times.push(Math.round(W.t)); P[slot()] = null; const perks = rollPerks(); if (r.mode === 'exp') P.pend = { run: r, perks }; saveMeta(); sfx('win'); showScreen('win', { rec: rec && !!best, best, perks });
  } else { if (W.lesson) return startLesson(W.lesson.i); let rec = false; if (W.surv) { const v = Math.max(0, W.wave - 1); if (v > P.surv) { rec = true; P.surv = v; } } P.kills += W.kills; P[slot()] = null; saveMeta(); achCheck(); sfx('lose'); setTimeout(() => showScreen('lose', { rec }), 900); W.over = -2; }
}
const pick = b => { UI.sel = b; openSheet('b'); UI.sel = b; sfx('tap'); };
const ACT = {
  pause() { if (!W || UI.screen) return; saveRun(); showScreen('pause'); if (COOP.on && COOP.host) coopQR(); }, play() { hideScreen(); }, home() { if (COOP.on) return ACT.coQuit(); W = W && (W.over || W.lesson) ? null : W; if (W && !W.lesson && !W.over) saveRun(); W = null; posterBio = BIOME_IDS[Math.random() * BIOME_IDS.length | 0]; showScreen('home'); },
  saveQuit() { if (W?.lesson) { W = null; showScreen('academy'); } else ACT.home(); }, quitLesson() { showScreen('pause'); },
  resume() { P.save ? resumeRun(P.save) : showScreen('home'); }, resumeSide() { P.side ? resumeRun(P.side) : showScreen('home'); }, pend() { posterBio = P.pend.run.last || posterBio; showScreen('bonus'); }, newExp() { startWorld(newRun({ mode: 'exp', seed: seedName(Math.random) })); },
  daily() { startWorld(newRun({ mode: 'daily', seed: 'jour-' + today(), lvl: 2 })); }, custom: () => showScreen('custom', { kind: 'custom' }),
  goCustom(v) { const k = v || 'custom', o = { mode: 'custom', seed: $('cSeed').value.trim().toUpperCase() || 'VEGA-100', biome: $('cBio').value || undefined, lvl: $('cLvl') ? +$('cLvl').value : 1 }; if (k === 'surv') o.surv = 1; if (k === 'sb') { o.sb = 1; o.waves = $('cWav') && +$('cWav').value ? 1 : 0; } startWorld(newRun(o)); },
  modes: () => showScreen('modes'), campaign: () => showScreen('campaign'), survStart: () => showScreen('custom', { kind: 'surv' }), sbStart: () => showScreen('custom', { kind: 'sb' }),
  camp(v) { const i = +v, c = CAMPAIGN[i]; if (!c || !campOpen(i)) return; startWorld(newRun({ mode: 'camp', camp: c.id, seed: c.seed, lvl: c.lvl })); },
  plans() { UI.sheet === 'plans' ? closeSheet() : openSheet('plans'); }, copyTool() { UI.tool = null; setTool('copy'); }, pasteTool() { if (!UI.clip) return; UI.tool = null; setTool('paste'); },
  bpKeep() { if (!UI.clip) return; const a = bpLib(); a.unshift({ n: bpName(UI.clip), bp: UI.clip, at: Date.now() }); bpSave(a); toast('Plan gardé dans la bibliothèque.', 'good'); sheetKey = ''; },
  bpUse(v) { const q = bpLib()[+v]; if (!q) return; UI.clip = q.bp; UI.tool = null; setTool('paste'); }, bpDel(v) { const a = bpLib(); a.splice(+v, 1); bpSave(a); sheetKey = ''; sfx('sell'); },
  academy: () => showScreen('academy'), lesson: v => startLesson(+v), records: () => showScreen('records'), settings: () => showScreen('settings'),
  land() { hideScreen(); centerOn(W.core.x + 2, W.core.y + 2); if (W.run.lvl === 1 && !P.wins) toast((TOUCH ? 'La manette' : 'ZQSD') + ' déplace ton personnage : il construit dans le cercle bleu. Commence par deux foreuses sur le fer, reliées au noyau.'); saveRun(); },
  retry() { const r = W.run; newWorld(r, { biome: W.biome }); UI.reset(); prepWorld(); V.z = clamp(V.w / 11, 32, 46); showScreen('intro'); },
  perk(k) { const r = W ? W.run : P.pend.run; P.pend = null; r.perks[k] = (r.perks[k] || 0) + 1; r.lvl++; r.seed = seedName(Math.random); sfx('up'); startWorld(r); },
  stay() { P.pend = null; W.over = 0; W.free = 1; W.launch = 0; W.nextWave = 60; hideScreen(); toast('Agrandis ton usine tant que tu veux. « Partir » ouvre le monde suivant.'); },
  stage() { if (W.free && COOP.on) { if (COOP.host) { W.over = 1; sfx('win'); showScreen('coopWin'); } else toast('Seul l’hôte peut partir.'); return; } if (W.free) { W.over = 1; const perks = rollPerks(); if (W.run.mode === 'exp') { P.pend = { run: W.run, perks }; P.save = null; saveMeta(); } return showScreen('win', { best: P.best[W.run.lvl], perks }); } if (doStage()) { UI.tool = null; tip(); trayKey = ''; } else sfx('no'); },
  cat(v) { UI.cat = v; if (UI.tool) UI.tool = null; UI.ghost = UI.plan = null; tip(); drawTray(); $('tray').scrollLeft = 0; sfx('tap'); }, tool: v => setTool(v), untool: () => setTool(UI.tool), erase: () => setTool('erase'), rot() { if (UI.tool === 'paste' && UI.clip) { UI.clip = rotBP(UI.clip); if (UI.pasteAt) UI.pasteAt = { x: UI.pasteAt.x, y: UI.pasteAt.y, ok: pasteCheck(UI.clip, UI.pasteAt.x, UI.pasteAt.y) }; sfx('tap'); toast('Plan tourné.'); return; } UI.rot = (UI.rot + 1) % 4; if (UI.ghost) UI.ghost.why = whyNot(UI.ghost.k, UI.ghost.x, UI.ghost.y); toast('Sens : ' + ['droite', 'bas', 'gauche', 'haut'][UI.rot]); sfx('tap'); },
  undo() { undo() ? sfx('sell') : sfx('no'); }, center() { if (W.player && !W.player.dead) { V.free = 0; if (V.z < 24) V.z = 38; } else centerOn(W.core.x + 2, W.core.y + 2, V.z < 24 ? 38 : V.z); }, rotCam(v) { V.rot = (V.rot || 0) + (+v || 1); sfx('tap'); }, rebuild() { const n = rebuildGhosts(); toast(n ? `${n} construction${n > 1 ? 's' : ''} relevée${n > 1 ? 's' : ''}.` : 'Ressources insuffisantes.', n ? 'good' : ''); },
  view() { UI.view = !UI.view; $('bView').classList.toggle('on', UI.view); sfx('tap'); }, stats() { UI.sheet === 'stats' ? closeSheet() : openSheet('stats'); }, tech() { UI.sheet === 'tech' ? closeSheet() : openSheet('tech'); }, craftSheet() { UI.sheet === 'craft' ? closeSheet() : openSheet('craft'); }, craft(v) { if (craft(+v)) { sfx('tap'); sheetKey = ''; } else { sfx('no'); toast(W.player?.dead ? 'Personnage à terre.' : 'Ressources insuffisantes.'); } }, weather() { toast(`${WEATHER[W.we].n}, ${W.day > .6 ? 'jour' : W.day > .1 ? 'crépuscule' : 'nuit'}. ${WEATHER[W.we].d}`); }, wave() { if (W.foes.length) { const f = W.foes[0]; centerOn(f.x, f.y); } else { const n = W.nests[0], q = W.wave + 1; if (n) { centerOn(n.x, n.y); toast(`Vague ${q} dans ${fmtT(W.nextWave)}.` + (bossWave(q) ? ' Un colosse la mènera.' : eliteP(q) > 0 ? ' Élites possibles.' : '')); } } },
  closeSheet, up() { upgrade(UI.sel) ? sfx('up') : sfx('no'); }, sellSel() { sell(UI.sel); closeSheet(); }, turnSel() { turnB(UI.sel); sfx('tap'); }, filter(v) { setF(UI.sel, v); sfx('tap'); }, reserve(v) { setRv(UI.sel, v); sfx('tap'); }, outd(v) { togOut(UI.sel, +v); sfx('tap'); }, research(v) { research(v) ? sfx('up') : sfx('no'); }, goto(v) { const d = UI.diag?.[+v]; if (d?.b) { closeSheet(); centerOn(d.b.x + 1, d.b.y + 1, Math.max(V.z, 36)); UI.view = true; $('bView').classList.add('on'); } },
  snd() { AU.on = !AU.on; saveMeta(); showScreen(UI.screen, UI.sd); }, mus() { AU.mus = !AU.mus; saveMeta(); showScreen(UI.screen, UI.sd); }
};
addEventListener('click', e => { audioStart(); const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; if (UI.screen) sfx('tap'); b.blur?.(); ACT[b.dataset.a]?.(b.dataset.v); });

/* ---------- doigts et souris sur la carte ---------- */
const pts = new Map(); let G = null, hover = null;
const cell = v => Math.floor(v);
/* action à la main (miner, vider un coffre) ; msg : expliquer un échec */
function handAct(x, y, msg) {
  const p = W.player, o = p ? playerAct(x, y) : mineHand(x, y);
  if (o >= 0 && ITEMS[o]) { floats.push({ x: x + .5, y: y + .5, t: '+1 ' + ITEMS[o].n.toLowerCase(), l: 1 }); burst(x + .5, y + .5, 4, ITEMS[o].c, 1.6, .07, .35); sfx('mine'); }
  else if (msg && p && p.why) { sfx('no'); toast(p.why + '.'); }
  return o;
}
/* garder le doigt (ou le clic) sur un minerai : minage continu */
function holdMine(now) {
  if (!G || !G.pan || G.pinch || G.btn > 0 || G.mv > 9 || UI.tool || pts.size !== 1 || now - G.t < 280) return;
  const p = w2(G.x, G.y), x = cell(p[0]), y = cell(p[1]); if (x < 0 || y < 0 || x >= W.N || y >= W.N || (at(x, y) ? at(x, y).k !== 'chest' : !(W.ore[y * W.N + x] >= 0))) return;
  if (W.player && W.player.mt > 0) return; handAct(x, y, !G.mined); G.mined = 1;
}
/* écran -> case : rayon 3D ou ancienne vue de dessus */
const _w2 = [0, 0];
function w2(X, Y) { if (R3D.ok) return R3D.pick(X, Y); _w2[0] = wx(X); _w2[1] = wy(Y); return _w2; }
/* 3D : déplacer la vue pour que le point sous (X0, Y0) passe sous (X1, Y1) */
function pan3(X0, Y0, X1, Y1) { const a = R3D.pick(X0, Y0), ax = a[0], ay = a[1], b = R3D.pick(X1, Y1); V.cx += ax - b[0]; V.cy += ay - b[1]; clampCam(); R3D.camSync(0); }
function zoomAt(X, Y, nz) { nz = clamp(nz, minZoom(), 92); if (!R3D.ok) { const ux = wx(X), uy = wy(Y); V.z = nz; V.cx = ux - (X - V.w / 2) / V.z; V.cy = uy - (Y - midY()) / V.z; clampCam(); return; } if (W.player && !V.free) { V.z = nz; return; } const a = R3D.pick(X, Y), ax = a[0], ay = a[1]; V.z = nz; R3D.camSync(0); const b = R3D.pick(X, Y); V.cx += ax - b[0]; V.cy += ay - b[1]; clampCam(); R3D.camSync(0); }
/* écran -> monde pour un déplacement (tient compte de la rotation de la caméra) */
const _sw = [0, 0];
function scrDir(dx, dy) { const a = R3D.ok ? R3D.yaw : 0, c = Math.cos(a), s = Math.sin(a); _sw[0] = c * dx + s * dy; _sw[1] = c * dy - s * dx; return _sw; }
function snapTo(k, x, y) {
  const s = B[k].s, X = s === 2 ? Math.round(x - 1) : cell(x), Y = s === 2 ? Math.round(y - 1) : cell(y); let best = { x: X, y: Y, why: whyNot(k, X, Y) }; if (k === 'drill' ? best.why === '' && drillInfo(X, Y).cnt === 4 : !best.why) return best; let bs = best.why ? -9 : k === 'drill' ? drillInfo(X, Y).cnt : 0; const R = k === 'unload' ? 2 : 1; if (s === 1 && k !== 'unload') return best;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { if (!i && !j) continue; const w = whyNot(k, X + i, Y + j); if (w) continue; const d = Math.hypot(i, j), sc = (k === 'drill' ? drillInfo(X + i, Y + j).cnt : 0) - d * .6 - (k === 'drill' ? 0 : 1); if (sc > bs) { bs = sc; best = { x: X + i, y: Y + j, why: '' }; } } return best;
}
/* plans : position du collage (plan centré sous le doigt) et état de chaque élément : 1 posable, 2 trop loin ou trop cher, 0 bloqué */
function pasteCheck(bp, x, y) {
  const inv = W.inv.slice(), ext = W.player ? Math.max(0, PLAYER.beltReach - W.player.reach) : 0;
  return bp.L.map(([k, dx, dy]) => { if (!B[k] || !fits(k, x + dx, y + dy)) return 0; const w = whyNot(k, x + dx, y + dy, ext); if (w === 'Trop loin') return 2; if (w && w !== 'Ressources insuffisantes') return 0; const c = costOf(k); if (Object.keys(c).some(i => inv[i] < c[i])) return 2; for (const i in c) inv[i] -= c[i]; return 1; });
}
function aimPaste(X, Y) { const bp = UI.clip; if (!bp) return; const p = w2(X, Y), x = cell(p[0]) - (bp.w >> 1), y = cell(p[1]) - (bp.h >> 1); if (UI.pasteAt && UI.pasteAt.x === x && UI.pasteAt.y === y && W.t - UI.pasteAt.t < 1) return; UI.pasteAt = { x, y, t: W.t, ok: pasteCheck(bp, x, y) }; }
function aim(X, Y) { const t = UI.tool; if (t === 'paste') return aimPaste(X, Y); const p = w2(X, Y), x = p[0], y = p[1]; if (!t || t === 'erase' || t === 'copy') return; if (t === 'belt' && !G?.drag) { const q = at(cell(x), cell(y)); UI.ghost = q ? null : { k: 'belt', x: cell(x), y: cell(y), why: whyNot('belt', cell(x), cell(y)) }; return; } if (t !== 'belt') UI.ghost = { k: t, ...snapTo(t, x, y) }; }
function beltDrag(X, Y) { const q = w2(X, Y), x = cell(q[0]), y = cell(q[1]); if (G.bx === x && G.by === y && UI.plan) return; G.bx = x; G.by = y; UI.ghost = null; if (x === G.sx && y === G.sy) { UI.plan = null; return; } const p = planBelt(G.sx, G.sy, x, y); UI.plan = p; G.bad = !p; }
function eraseAt(X, Y) { const p = w2(X, Y), b = at(cell(p[0]), cell(p[1])); if (b && b.k !== 'core' && !b.lock && !UI.erase.includes(b)) { UI.erase.push(b); sfx('tap'); } }
R3D.init(); cv = $('cv'); ctx = cv.getContext('2d', { alpha: R3D.ok }); if (R3D.ok) { document.body.classList.add('r3d'); $('bRot').hidden = false; }
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  audioStart(); if (UI.screen || !W) return; TOUCH = e.pointerType !== 'mouse' ? true : TOUCH && e.pointerType !== 'mouse'; try { cv.setPointerCapture(e.pointerId); } catch { } pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pts.size === 2) { UI.plan = UI.ghost = UI.erase = UI.selR = null; const [a, b] = [...pts.values()]; G = { pinch: 1, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: V.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; return; } if (pts.size > 2) return;
  const X = e.clientX, Y = e.clientY; G = { x: X, y: Y, lx: X, ly: Y, mv: 0, btn: e.button, t: performance.now() }; if (e.button > 0) { G.pan = 1; return; }
  const t = UI.tool; if (!t) { G.pan = 1; return; } if (t === 'erase') { UI.erase = []; eraseAt(X, Y); return; } if (t === 'copy') { const p = w2(X, Y); G.sel = 1; UI.selR = { x0: cell(p[0]), y0: cell(p[1]), x1: cell(p[0]), y1: cell(p[1]) }; return; } if (t === 'paste') { G.paste = 1; aimPaste(X, Y); return; } if (t === 'belt') { const p = w2(X, Y); G.sx = cell(p[0]); G.sy = cell(p[1]); G.drag = 1; UI.ghost = null; return; } aim(X, Y); if (t === 'wall') { G.paint = []; paint(); }
});
function paint() { const q = UI.ghost; if (q && !q.why) { const b = build(q.k, q.x, q.y, UI.rot, G.paint); if (b) UI.ghost = null; } }
cv.addEventListener('pointermove', e => {
  if (!W || UI.screen) return; const X = e.clientX, Y = e.clientY; if (!pts.has(e.pointerId)) { if (e.pointerType === 'mouse') { hover = [X, Y]; aim(X, Y); } return; } pts.set(e.pointerId, { x: X, y: Y }); if (!G) return;
  if (G.pinch) { if (pts.size < 2) return; const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if (R3D.ok) { G.pm = (G.pm || 0) + Math.hypot(mx - G.mx, my - G.my); if (!W.player || V.free || G.pm > 14) { if (W.player) V.free = 1; pan3(G.mx, G.my, mx, my); } zoomAt(mx, my, G.z * d / G.d); } else { const ux = wx(G.mx), uy = wy(G.my); V.z = clamp(G.z * d / G.d, minZoom(), 92); V.cx = ux - (mx - V.w / 2) / V.z; V.cy = uy - (my - midY()) / V.z; clampCam(); } G.mx = mx; G.my = my; return; }
  G.mv = Math.max(G.mv, Math.hypot(X - G.x, Y - G.y)); if (G.pan) { if (G.mv > 7) { if (R3D.ok) { V.free = 1; pan3(G.lx, G.ly, X, Y); } else { V.cx -= (X - G.lx) / V.z; V.cy -= (Y - G.ly) / V.z; clampCam(); } } G.lx = X; G.ly = Y; return; } G.lx = X; G.ly = Y; toolMove(X, Y);
});
function toolMove(X, Y) { if (G.sel && UI.selR) { const p = w2(X, Y); UI.selR.x1 = cell(p[0]); UI.selR.y1 = cell(p[1]); } else if (G.paste) aimPaste(X, Y); else if (UI.erase) eraseAt(X, Y); else if (G.drag) { if (G.mv > 6) beltDrag(X, Y); } else { aim(X, Y); if (G.paint) paint(); } }
const up = e => {
  if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (!G) return; if (G.pinch) { if (!pts.size) G = null; else { const p = [...pts.values()][0]; G = { x: p.x, y: p.y, lx: p.x, ly: p.y, mv: 99, pan: 1 }; } return; }
  const g = G; G = null; if (e.type === 'pointercancel') { UI.plan = UI.ghost = UI.erase = null; return; } const X = e.clientX, Y = e.clientY, wp = w2(X, Y), x = cell(wp[0]), y = cell(wp[1]), b = at(x, y), tap = g.mv < 9;
  if (g.btn > 0) { if (tap && g.btn === 2) { if (UI.tool) setTool(UI.tool); else if (b && b.k !== 'core') { sell(b); closeSheet(); } } return; }
  if (g.sel) { const r = UI.selR; UI.selR = null; if (!r) return; const bp = copyBP(r.x0, r.y0, r.x1, r.y1); if (!bp) { sfx('no'); toast('Rien à copier dans cette zone.'); return; } UI.clip = bp; sfx('up'); toast(`Plan copié : ${bp.L.length} construction${bp.L.length > 1 ? 's' : ''}. ${TOUCH ? 'Touche' : 'Clique'} où le coller.`, 'good'); UI.tool = null; setTool('paste'); return; }
  if (g.paste) { const q = UI.pasteAt; if (!q || !UI.clip || Y > V.h - V.bot) return; const r = pasteBP(UI.clip, q.x, q.y); if (r.n) { sfx('place'); toast(`${r.n} construction${r.n > 1 ? 's' : ''} posée${r.n > 1 ? 's' : ''}` + (r.far ? `, ${r.far} trop loin` : '') + (r.poor ? `, ${r.poor} faute de ressources` : '') + '.', r.far || r.poor ? '' : 'good'); } else { sfx('no'); toast(r.far ? 'Trop loin : approche ton personnage.' : r.poor ? 'Ressources insuffisantes.' : 'Rien à poser ici.'); } UI.pasteAt = null; if (!TOUCH) aimPaste(X, Y); return; }
  if (UI.erase) { const o = []; for (const q of UI.erase) if (!q.dead) sell(q, o); pushUndo(o); UI.erase = null; return; }
  if (g.pan) { if (!tap) return; if (b) return b === UI.sel ? closeSheet() : pick(b); if (g.mined) return; if (UI.sheet) return closeSheet(); handAct(x, y, 1); return; }
  if (g.drag) { const p = UI.plan; UI.plan = null; if (p) { if (!buildBelt(p, UI.rot)) { sfx('no'); toast((W.why || 'Impossible ici') + '.'); } return; } if (!tap || (x !== g.sx || y !== g.sy)) { if (g.bad) { sfx('no'); toast('Aucun chemin possible jusque-là.'); } return; } if (b && b.k === 'belt') { turnBelt(b); sfx('tap'); } else if (b) pick(b), UI.tool = null, tip(), drawTray(); else if (!build('belt', x, y, UI.rot)) { sfx('no'); toast(whyNot('belt', x, y) + '.'); } return; }
  if (g.paint) { pushUndo(g.paint); if (!g.paint.length && UI.ghost?.why) { sfx('no'); toast(UI.ghost.why + '.'); } UI.ghost = null; return; }
  const q = UI.ghost; if (TOUCH) UI.ghost = null; if (!q) return; if (tap && b && !BELTLIKE[b.k] && q.why) { pick(b); UI.tool = null; UI.ghost = null; tip(); drawTray(); return; } if (Y > V.h - V.bot) return; const n = build(q.k, q.x, q.y, UI.rot); if (!n) { sfx('no'); if (q.why) toast(q.why + '.'); } else if (q.k === 'unload' || q.k === 'sort') { UI.tool = null; tip(); drawTray(); if (!n.net) pick(n); } if (!TOUCH) aim(X, Y);
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { if (!pts.size) UI.ghost = null; });
cv.addEventListener('wheel', e => { e.preventDefault(); if (!W || UI.screen) return; zoomAt(e.clientX, e.clientY, V.z * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0014))); aim(e.clientX, e.clientY); }, { passive: false });
for (const t of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (!e.target.closest('#tray,#inv,#sheet,#panel')) e.preventDefault(); }, { passive: false });
$('tray').addEventListener('wheel', e => { $('tray').scrollLeft += e.deltaY; }, { passive: true });

/* ---------- clavier ---------- */
const held = new Set();
addEventListener('keydown', e => {
  if (/INPUT|SELECT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (e.code === 'Space') { e.preventDefault(); if (UI.screen === 'pause') hideScreen(); else if (!UI.screen) ACT.pause(); return; } if (!W || UI.screen) { if (k === 'escape' && UI.screen === 'pause') hideScreen(); return; }
  if ((e.ctrlKey || e.metaKey)) { if (k === 'z') { e.preventDefault(); ACT.undo(); } else if (k === 'c' && !W.lesson) { e.preventDefault(); ACT.copyTool(); } else if (k === 'v' && UI.clip && !W.lesson) { e.preventDefault(); ACT.pasteTool(); } return; } TOUCH = false; if (/^(Key[WASD]|Arrow)/.test(e.code)) { held.add(e.code); return; } if (R3D.ok && (e.code === 'KeyQ' || e.code === 'KeyE')) { ACT.rotCam(e.code === 'KeyQ' ? -1 : 1); return; }
  if (/^(Digit|Numpad)[1-9]$/.test(e.code)) { const c = $('tray').children[+e.code.slice(-1) - 1]; if (c) setTool(c.dataset.k); return; }
  if (k === 'tab') { e.preventDefault(); const i = CATS.findIndex(c => c[0] === UI.cat); ACT.cat(CATS[(i + (e.shiftKey ? 3 : 1)) % 4][0]); } else if (k === 'escape') { if (UI.tool) setTool(UI.tool); else if (UI.sheet) closeSheet(); else ACT.pause(); } else if (k === 'r') { ACT.rot(); } else if (k === 'x' || k === 'delete' || (!R3D.ok && k === 'e')) setTool('erase'); else if (k === 'f') ACT.view(); else if (k === 't' && !W.lesson) ACT.tech(); else if ((k === 'i' || k === 'g') && W.player && !W.lesson) ACT.craftSheet(); else if (k === 'c') ACT.center(); else if (k === 'b' && !W.lesson) ACT.plans(); else if (k === 'enter' && (stageReady() || W.free)) ACT.stage(); if (hover) aim(...hover);
});
addEventListener('keyup', e => held.delete(e.code)); addEventListener('blur', () => held.clear());

/* ---------- personnage : clavier et manette tactile ---------- */
const JOY = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
function moveTick(dt) {
  let dx = 0, dy = 0; if (held.size) { if (held.has('KeyW') || held.has('ArrowUp')) dy -= 1; if (held.has('KeyS') || held.has('ArrowDown')) dy += 1; if (held.has('KeyA') || held.has('ArrowLeft')) dx -= 1; if (held.has('KeyD') || held.has('ArrowRight')) dx += 1; }
  if (JOY.id !== null) { dx = JOY.x; dy = JOY.y; } const l = Math.hypot(dx, dy); if (l < .12) return;
  const n = l > 1 ? l : 1, d = scrDir(dx / n, dy / n);
  if (W.player && typeof playerMove === 'function') { if (!W.player.dead) { playerMove(d[0], d[1], dt); V.free = 0; } return; }
  const pan = 13 * dt * 38 / V.z; V.cx += d[0] * pan; V.cy += d[1] * pan; clampCam();
}
{
  const J = $('joy'), K = $('joyK'), rad = () => J.offsetWidth / 2 || 60;
  const set = (e) => { const r = J.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = rad(); let x = (e.clientX - cx) / R, y = (e.clientY - cy) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } JOY.x = x; JOY.y = y; K.style.transform = `translate(${x * R * .55}px,${y * R * .55}px)`; };
  J.addEventListener('pointerdown', e => { e.preventDefault(); audioStart(); JOY.id = e.pointerId; try { J.setPointerCapture(e.pointerId); } catch { } J.classList.add('on'); set(e); });
  J.addEventListener('pointermove', e => { if (e.pointerId === JOY.id) set(e); });
  const end = e => { if (e.pointerId !== JOY.id) return; JOY.id = null; JOY.x = JOY.y = 0; K.style.transform = ''; J.classList.remove('on'); };
  J.addEventListener('pointerup', end); J.addEventListener('pointercancel', end);
}
function joyVis() { const show = !!(W && W.player && !UI.screen && TOUCH); const J = $('joy'); if (J.hidden === show) { J.hidden = !show; document.body.classList.toggle('joy', show); if (!show) { JOY.id = null; JOY.x = JOY.y = 0; } } }

/* ---------- boucle ---------- */
let last = 0, acc = 0, autoT = 0, achT = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
  /* coop : réseau à chaque image, même en pause ; l'hôte en pause met tout le monde en pause, l'invité dans son menu laisse le monde tourner */
  if (COOP.on) { if (COOP.host) COOP.hpause = UI.screen === 'pause' ? 1 : 0; coopFrame(dt); }
  if (UI.screen && UI.screen !== 'pause') { posterDraw(dt); return; } if (!W || !terrain) return;
  if (!UI.screen || (COOP.on && COOP.started && !COOP.host && UI.screen === 'pause')) {
    if (!(COOP.on && !COOP.host && COOP.hpause)) { acc += dt; let n = 0; while (acc >= DT && n++ < 5) { tick(); acc -= DT; } if (acc > DT) acc = 0; if (!UI.screen) { moveTick(dt); holdMine(now); } } else acc = 0;
    /* la vue suit le doigt près des bords pendant un tracé */
    if (G && !G.pan && !G.pinch && G.mv > 9) { const m = 34, X = G.lx, Y = G.ly, s = 7 * dt * 38 / V.z; let q = 0; let ex = 0, ey = 0; if (X < m) { ex = -s; q = 1; } if (X > V.w - m) { ex = s; q = 1; } if (Y < V.top + m) { ey = -s; q = 1; } if (Y > V.h - V.bot - m && Y < V.h - V.bot + 20) { ey = s; q = 1; } if (q) { const d = scrDir(ex, ey); V.cx += d[0]; V.cy += d[1]; if (W.player) V.free = 1; clampCam(); if (R3D.ok) R3D.camSync(0); toolMove(X, Y); } }
    hudT += dt; if (hudT > .15) { hudT = 0; drawHud(); lessonTick(); joyVis(); } achT += dt; if (achT > 1) { achT = 0; achCheck(); } autoT += dt; if (autoT > 12) { autoT = 0; saveRun(); } music(); if (W.over && W.over !== -2) endWorld();
  } if (W) render(dt, UI.screen ? 0 : acc);
}
addEventListener('resize', () => { resize(); if (W) { layout(); clampCam(); trayKey = ''; if (!UI.screen) drawTray(); } posterDraw(0, true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (W && !UI.screen) ACT.pause(); else saveRun(); } }); addEventListener('pagehide', saveRun);

/* ---------- coop en ligne : écrans, salon, liaison avec coop.js et net.js ---------- */
const coopLink = () => location.origin + location.pathname + '?coop=' + COOP.code;
function coopQR() { if (!COOP.code) return; CoopNet.loadQR().then(() => { const e = $('coQR'); if (!e || e.firstChild) return; new QRCode(e, { text: coopLink(), width: 256, height: 256, colorDark: '#21232a', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M }); }).catch(() => { }); }
function coopNeedName() { const e = $('coName'); if (e) coopSetMe({ name: e.value.replace(/[<>&"]/g, '').trim().slice(0, 14) }); const m = coopMe(); if (!m.name) { toast('Choisis d’abord un pseudo.', 'warn'); e?.focus(); return null; } return m; }
function coopFail(t) { coopReset(); try { CoopNet.leave(true); } catch { } W = null; showScreen('coop', { msg: t }); }
function coopStatus(st) {
  const msg = t => { const e = $('coMsg'); if (e) e.textContent = t; };
  if (st.type === 'joined') { if (st.rejoin) toast('Reconnecté.', 'good'); else if (!COOP.started) showScreen('lobby'); }
  else if (st.type === 'reconnecting') { toast(st.text, 'warn'); msg(st.text); }
  else if (st.type === 'error') { if (COOP.host && COOP.code) { toast(st.text, 'warn'); msg(st.text); } else coopFail(st.text); }
  else if (st.type === 'lost') CO_UI.end(st.text);
}
function coopOpen(start, want) {
  const me = coopMe(); coopHost(CoopNet.T, { uid: me.uid, name: me.name, col: me.col }); COOP.start = start; CoopNet.onStatus = coopStatus; showScreen('lobby');
  CoopNet.load().then(() => CoopNet.host(me, code => { COOP.code = code; if (UI.screen === 'lobby') { showScreen('lobby'); coopQR(); } coopRoster(); }, want)).catch(() => coopFail('Impossible de charger la bibliothèque réseau. Vérifie ta connexion Internet.'));
}
function coopIn() { UI.reset(); prepWorld(); V.z = clamp(V.w / 11, 32, 46); V.free = 0; hideScreen(); }
Object.assign(ACT, {
  coop() { if (COOP.on) coopClose(); showScreen('coop', { code: UI.sd?.code || '' }); },
  coCol(v) { const e = $('coName'), c = $('coCode'); if (e) coopSetMe({ name: e.value.replace(/[<>&"]/g, '').trim().slice(0, 14) }); coopSetMe({ col: v }); showScreen('coop', { code: c ? c.value : '' }); },
  coNew() { if (coopNeedName()) showScreen('coopNew'); },
  coOpen() { const ru = $('cRule') ? $('cRule').value : '', o = { mode: 'coop', seed: $('cSeed').value.trim().toUpperCase() || seedName(Math.random), biome: $('cBio').value || undefined, lvl: +$('cLvl').value || 1 }; if (ru === 'surv') o.surv = 1; if (ru === 'sb' || ru === 'sbw') { o.sb = 1; o.waves = ru === 'sbw' ? 1 : 0; } coopOpen({ run: newRun(o) }); },
  coResume() { if (!coopNeedName()) return; const s = coopLoadSave(); if (!s) return toast('Aucune partie coop sauvée.'); let want = ''; try { want = sessionStorage.getItem('forge.coop.room') || ''; } catch { } coopOpen({ save: s }, want); },
  coJoin() {
    const m = coopNeedName(); if (!m) return; const code = CoopNet.normCode($('coCode').value); if (!CoopNet.validCode(code)) { toast('Le code fait 4 lettres.', 'warn'); return; }
    coopGuest(CoopNet.T, { uid: m.uid, name: m.name, col: m.col }, code); CoopNet.onStatus = coopStatus; showScreen('lobby', { msg: 'Connexion à la partie ' + code + '…' });
    CoopNet.load().then(() => COOP.on && CoopNet.join(code, m)).catch(() => coopFail('Impossible de charger la bibliothèque réseau. Vérifie ta connexion Internet.'));
  },
  coLaunch() {
    if (!COOP.host || !COOP.code) return; const st = COOP.start || {}; try { if (st.save) coopResume(st.save); else newWorld(st.run || newRun({ mode: 'coop', seed: seedName(Math.random) })); } catch (e) { coopFail('Sauvegarde coop illisible.'); return; }
    coopLaunch(); coopStat('games'); coopIn(); toast(`Partie lancée. Code pour inviter : ${COOP.code}`, 'good');
  },
  coShare() { const u = coopLink(); if (navigator.share) navigator.share({ title: 'Forge & Monster’s', text: `Rejoins ma partie coop de Forge & Monster’s : code ${COOP.code}`, url: u }).catch(() => { }); else if (navigator.clipboard) navigator.clipboard.writeText(u).then(() => toast('Lien copié.', 'good'), () => toast(u)); else toast(u); },
  coQuit() { const h = COOP.host; coopClose(); W = null; posterBio = BIOME_IDS[Math.random() * BIOME_IDS.length | 0]; showScreen('coop'); if (h) toast('Partie sauvegardée sur cet appareil.', 'good'); },
  coStay() { if (!COOP.host) return; W.over = 0; W.free = 1; W.launch = 0; W.nextWave = 60; hideScreen(); toast('Agrandissez l’usine tant que vous voulez. « Partir » termine la partie.'); },
  coFinish() { coopClose('L’hôte a terminé la partie.'); coopDropSave(); W = null; showScreen('coop'); },
  coRetry() { if (!COOP.host) return; coopRestart(); coopIn(); toast('Même monde, on recommence.'); }
});
Object.assign(CO_UI, {
  toast: (s, k) => toast(s, k),
  no(s) { sfx('no'); toast(/[.!?…]$/.test(s) ? s : s + '.'); },
  enter(first) {
    const sc = UI.screen; coopIn(); if (sc === 'pause' && !first) showScreen('pause');
    if (first) { const h = Object.values(COOP.players).find(r => r.h); toast(`Bienvenue dans la partie de ${h ? h.n : 'l’hôte'} !`, 'good'); } else toast('Partie resynchronisée.');
  },
  roster() { if (!['lobby', 'pause', 'coopWin'].includes(UI.screen)) return; const e = $('coList'); if (e) e.innerHTML = coopListH(); const b = $('coCodeB'); if (b && COOP.code) b.textContent = COOP.code; },
  over(ov) { if (ov === 1) { sfx('win'); showScreen('coopWin'); } else if (ov < 0) { if (UI.screen !== 'coopLose') { sfx('lose'); showScreen('coopLose'); } } else if (UI.screen === 'coopWin' || UI.screen === 'coopLose') { hideScreen(); toast('L’hôte continue la partie.', 'good'); } },
  end(s) { coopReset(); try { CoopNet.leave(true); } catch { } W = null; showScreen('coopEnd', { s }); },
  pick(b) { if (!UI.screen && !b.dead) pick(b); }
});

/* ---------- succès (gardés dans la méta, sur l'appareil et le compte) ---------- */
const live = () => W && !W.lesson && !W.over;
const ACH = [
  { id: 'portail', n: 'Premier portail', d: 'Ouvre ton premier portail.', ok: () => P.wins >= 1 },
  { id: 'monde5', n: 'Grand voyageur', d: 'Atteins le monde 5 en expédition.', ok: () => P.far >= 5 },
  { id: 'monde10', n: 'Sans limite', d: 'Atteins le monde 10.', ok: () => P.far >= 10 },
  { id: 'platine', n: 'Chrono de platine', d: 'Décroche une médaille de platine.', ok: () => Object.keys(P.best).some(l => medal(P.best[l], +l) === 0) },
  { id: 'chasseur', n: 'Chasseur', d: 'Détruis 1 000 ennemis au total.', ok: () => P.kills + (live() ? W.kills : 0) >= 1000 },
  { id: 'colosse', n: 'Tueur de colosse', d: 'Abats un colosse ou un gardien du portail.', ok: () => live() && W.bossK > 0 },
  { id: 'elites', n: 'Briseur d’élites', d: 'Abats 40 élites dans un même monde.', ok: () => live() && W.eliteK >= 40 },
  { id: 'usine', n: 'Mégausine', d: 'Aie 300 constructions dans un même monde.', ok: () => live() && W.list.length >= 300 },
  { id: 'stellaire', n: 'Cœur d’étoile', d: 'Livre un noyau stellaire au noyau central.', ok: () => live() && W.made[NOY] > 0 },
  { id: 'recherche', n: 'Savant fou', d: 'Pousse une recherche au niveau 8.', ok: () => live() && Object.values(W.tech).some(v => v >= 8) },
  { id: 'plan', n: 'Architecte', d: 'Colle un plan copié.', ok: () => live() && W.bpN > 0 },
  { id: 'acad', n: 'Diplômé', d: 'Réussis les six leçons de l’académie.', ok: () => LESSONS.every(l => P.lessons[l.id]) },
  { id: 'camp1', n: 'Recrue', d: 'Réussis une mission de campagne.', ok: () => Object.keys(P.camp).length >= 1 },
  { id: 'campagne', n: 'Héros de campagne', d: 'Réussis les huit missions.', ok: () => CAMPAIGN.every(c => P.camp[c.id]) },
  { id: 'etoiles', n: 'Constellation', d: 'Trois étoiles à chaque mission.', ok: () => CAMPAIGN.every(c => campStars(c, P.camp[c.id]) === 3) },
  { id: 'survie', n: 'Increvable', d: 'Repousse 20 vagues en survie infinie.', ok: () => P.surv >= 20 || (live() && W.surv && W.wave - 1 >= 20) },
  { id: 'biomes', n: 'Globe-trotteur', d: 'Ouvre un portail dans 8 biomes différents.', ok: () => Object.keys(P.biome).length >= 8 },
  { id: 'coop', n: 'Esprit d’équipe', d: 'Assemble un étage du portail en coop.', ok: () => live() && COOP.on && W.stage > 0 },
  { id: 'frontieres', n: 'Aux frontières', d: 'Pose-toi dans un biome de l’extension Frontières.', ok: () => live() && W.t > 30 && BIOMES[W.biome].pack === 'frontieres' }
];
function achCheck() { let ch = 0; for (const a of ACH) { if (P.ach[a.id]) continue; let ok = false; try { ok = a.ok(); } catch { } if (ok) { P.ach[a.id] = Date.now(); ch = 1; toast('Succès débloqué : ' + a.n, 'good'); sfx('up'); } } if (ch) saveMeta(); }
/* bibliothèque de plans : sur l'appareil, commune à tous les mondes */
const BPK = 'forge.plans.v1';
function bpLib() { try { const a = JSON.parse(localStorage.getItem(BPK) || '[]'); return Array.isArray(a) ? a.filter(q => q && q.bp && Array.isArray(q.bp.L) && q.bp.L.length).slice(0, 12) : []; } catch { return []; } }
function bpSave(a) { try { localStorage.setItem(BPK, JSON.stringify(a.slice(0, 12))); } catch { } }
const bpName = bp => { const c = {}; for (const e of bp.L) if (B[e[0]] && !BELTLIKE[e[0]]) c[e[0]] = (c[e[0]] || 0) + 1; const k = Object.keys(c).sort((a, b) => c[b] - c[a])[0]; return k ? `${B[k].n} ×${c[k]}` + (Object.keys(c).length > 1 ? ' et plus' : '') : 'Convoyeurs'; };

function boot(d) {
  try { mergeMeta(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { } if (d?.p) mergeMeta(d.p); AU.on = P.snd; AU.mus = P.mus; resize(); hydrate(document.body); let cq = ''; try { cq = CoopNet.normCode(new URLSearchParams(location.search).get('coop')); if (cq) history.replaceState(null, '', location.pathname); } catch { }
  if (d?.run && BIOMES[d.run.biome] && d.run.run?.mode !== 'coop') { resumeRun(d.run); showScreen('pause'); } else { posterBio = BIOME_IDS[Math.random() * BIOME_IDS.length | 0]; if (CoopNet.validCode(cq)) showScreen('coop', { code: cq, msg: 'Invitation reçue : choisis ton pseudo puis « Rejoindre ».' }); else showScreen('home'); }
  requestAnimationFrame(frame); cloudInit();
}
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ p: P, run: W && !W.lesson && !W.over && W.t > 3 && !COOP.on ? saveState() : null })); if (hot?.ready) hot.ready(boot); else boot(hot?.data);
