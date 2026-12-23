/* Forge & Monster's — académie : six leçons jouables sur de petites cartes */
const nB = k => W.list.filter(b => b.k === k), hasB = (k, n = 1) => nB(k).length >= n;
const rct = b => ({ x: b.x, y: b.y, w: b.s, h: b.s }), oreR = (o, i = 0) => { const p = W.patches.filter(p => p.o === o)[i]; return { x: Math.floor(p.x - 2), y: Math.floor(p.y - 2), w: 5, h: 5 }; };
const link = (a, b) => { const p = planBelt(a.x, a.y, b.x + (b.s > 2 ? 1 : 0), b.y + (b.s > 2 ? 1 : 0)); if (p) buildBelt(p); return !!p; };
const put = (k, x, y, d = 0) => addB(k, x, y, d);
/* meilleure place libre pour une foreuse, si possible au contact d'une ligne du même minerai */
function nextDrill(o) { let best = null; for (let y = 0; y < W.N - 1; y++) for (let x = 0; x < W.N - 1; x++) { const i = drillInfo(x, y); if (i.ore !== o || i.cnt < 2 || at(x, y) || at(x + 1, y) || at(x, y + 1) || at(x + 1, y + 1)) continue; const f = { x, y, s: 2, k: 'drill', ore: o }, h = hasOut(f, o); if (i.cnt < 3 && !h) continue; const s = i.cnt * 2 + (h ? 9 : 0); if (!best || s > best.s) best = { s, r: { x, y, w: 2, h: 2 } }; } return best ? [best.r] : [oreR(o)]; }
const cardH = k => `[data-k="${k}"]`;
const LESSONS = [
  {
    id: 'flux', n: 'Premier flux', d: 'Extraire et transporter', biome: 'plaines', only: ['belt', 'drill'], map: { patches: [{ o: FER, x: 5, y: 8, R: 2.6 }] }, cam: [9, 11],
    steps: [
      { t: () => `Voici ton personnage, le pilote de l’usine. Déplace-le ${TOUCH ? 'avec la manette en bas à gauche' : 'avec ZQSD ou les flèches'} jusqu’au gisement de fer, à gauche.`, enter() { const p = W.player; if (p) W.lesson.p0 = [p.x, p.y]; }, at: () => [oreR(FER)], ok: () => { const p = W.player, o = W.lesson.p0; return !p || !o || Math.hypot(p.x - o[0], p.y - o[1]) > 2.5; } },
      { t: () => `${TOUCH ? 'Touche' : 'Clique sur'} une case de minerai près de toi : il récolte à la main. ${TOUCH ? 'Garde le doigt appuyé' : 'Garde le bouton enfoncé'} pour miner en continu.`, enter() { W.lesson.m0 = W.inv[FER]; }, at: () => [oreR(FER)], ok: () => W.inv[FER] > W.lesson.m0 },
      { t: () => 'Ton usine commence par du fer. Dans la console, onglet Production, choisis la foreuse.', ui: () => UI.cat === 'pro' ? cardH('drill') : '[data-v="pro"]', ok: () => UI.tool === 'drill' || hasB('drill') },
      { t: () => 'Pose-la sur le gisement. Vise quatre cases de minerai : c’est le débit maximum.', at: () => [oreR(FER)], ok: () => hasB('drill') },
      { t: () => 'Onglet Transport, prends le convoyeur, puis glisse de la foreuse jusqu’au noyau central. Le tracé se fait tout seul.', ui: () => UI.tool === 'belt' ? null : UI.cat === 'log' ? cardH('belt') : '[data-v="log"]', at: () => [rct(nB('drill')[0] || W.core), rct(W.core)], ok: () => W.made[FER] > 0 },
      { t: () => 'Le fer arrive. Ajoute une deuxième foreuse collée à la ligne : elle s’y vide toute seule.', at: () => nextDrill(FER), ok: () => nB('drill').filter(b => W.t - b.born > 3 && !noOut(b)).length >= 2 },
      { t: () => (TOUCH ? 'Deux doigts déplacent la vue et zooment, le bouton à flèche ronde tourne la caméra. ' : 'La molette zoome, le clic droit maintenu déplace la vue, A et E tournent la caméra. ') + `Attends 30 fer livrés : ${Math.min(30, W.made[FER])}.`, ok: () => W.made[FER] >= 30 }
    ]
  },
  {
    id: 'ratio', n: 'La bonne proportion', d: 'Transformer sans gaspiller', biome: 'canyon', only: ['belt', 'drill', 'smelt'], map: { patches: [{ o: FER, x: 4.5, y: 7, R: 2.8 }] }, cam: [9, 11], init() { W.inv[FER] = 200; put('drill', 5, 6); },
    steps: [
      { t: () => 'Cette foreuse sort 1 fer par seconde. Pose une fonderie entre elle et le noyau : elle change 2 fer en 1 plaque.', ui: () => UI.tool === 'smelt' ? null : UI.cat === 'pro' ? cardH('smelt') : '[data-v="pro"]', at: () => [{ x: 8, y: 6, w: 2, h: 2 }], ok: () => hasB('smelt') },
      { t: () => 'Relie la foreuse à la fonderie, puis la fonderie au noyau.', ui: () => UI.tool === 'belt' ? null : UI.cat === 'log' ? cardH('belt') : '[data-v="log"]', at: () => [rct(nB('drill')[0]), rct(nB('smelt')[0] || W.core), rct(W.core)], ok: () => W.made[PLA] >= 3 },
      { t: () => 'Touche le bouton Analyse, à droite. Il affiche le rendement de chaque machine.', ui: () => '#bView', ok: () => UI.view },
      { t: () => { const b = nB('smelt')[0]; return `La fonderie tourne à ${b ? Math.round(b.ef * 100) : 0} %. Il lui faut 2 fer par seconde, elle n’en reçoit qu’un. Pose une deuxième foreuse et relie-la à la fonderie.`; }, at: () => hasB('drill', 2) ? [rct(nB('drill')[1]), rct(nB('smelt')[0] || W.core)] : nextDrill(FER), ok: () => nB('smelt').some(b => b.ef > .9) },
      { t: () => `Voilà la règle : 2 foreuses pleines pour 1 fonderie. Garde le rythme jusqu’à 20 plaques : ${Math.min(20, W.made[PLA])}.`, ok: () => W.made[PLA] >= 20 }
    ]
  },
  {
    id: 'goulot', n: 'Chasser le goulot', d: 'Lire l’analyse et corriger', biome: 'neocite', only: ['belt', 'drill', 'smelt', 'split'], map: { patches: [{ o: FER, x: 4, y: 5, R: 2.8 }, { o: CUI, x: 4, y: 18, R: 2.8 }] }, cam: [9, 12],
    init() { W.inv[FER] = 260; W.inv[PLA] = 60; const a = put('assem', 7, 11), s = put('smelt', 8, 6), d1 = put('drill', 4, 4), d2 = put('drill', 4, 6); link(d1, s); link(d2, s); link(s, a); let bx = null; for (let y = 15; y < 21 && !bx; y++) for (let x = 5; x < 8; x++) { const i = drillInfo(x, y); if (i.ore === CUI && i.cnt === 2 && !whyNotFree(x, y)) { bx = [x, y]; break; } } const c = put('drill', ...(bx || [5, 16])); link(c, a); link(a, W.core); },
    steps: [
      { t: () => 'Cette usine fabrique des circuits, mais lentement. Active l’Analyse pour voir les rendements.', ui: () => '#bView', ok: () => UI.view },
      { t: () => 'Touche la jauge d’énergie en haut : elle ouvre le diagnostic, qui nomme la ressource qui manque.', ui: () => '#powChip', ok: () => UI.sheet === 'stats' || W.lesson.seen },
      { t: () => { const b = nB('assem')[0]; return `L’assembleur tourne à ${b ? Math.round(b.ef * 100) : 0} % : il manque de cuivre. Sa foreuse ne touche que deux cases de minerai. Pose une foreuse pleine sur le cuivre et relie-la à l’assembleur.`; }, at: () => { const n = nB('drill').filter(b => b.ore === CUI); return n.length > 1 ? [rct(n[1]), rct(nB('assem')[0] || W.core)] : nextDrill(CUI); }, ok: () => nB('assem').some(b => b.ef > .9) },
      { t: () => 'Ferme l’analyse, touche l’assembleur et améliore-le. Il ira 50 % plus vite.', at: () => [rct(nB('assem')[0] || W.core)], ok: () => nB('assem').some(b => b.lv > 1) },
      { t: () => { const m = diagnose()[0]; return `Un goulot corrigé en révèle un autre : ${m ? m.t.toLowerCase() : 'surveille l’analyse.'} Ajoute ce qui manque et livre 20 circuits : ${Math.min(20, W.made[CIR])}.`; }, ok: () => W.made[CIR] >= 20 }
    ]
  },
  {
    id: 'energie', n: 'Tenir le courant', d: 'Solaire, nuit et générateurs', biome: 'station', only: ['belt', 'drill', 'solar', 'gener', 'pole'], map: { patches: [{ o: FER, x: 4, y: 5, R: 3 }, { o: FER, x: 19, y: 5, R: 3 }, { o: CAR, x: 5, y: 18, R: 2.6 }] }, cam: [11.5, 11.5],
    init() { W.inv[FER] = 300; W.inv[PLA] = 120; W.inv[CUI] = 60; W.tod = .2; for (const [x0, m] of [[2, 1], [17, -1]]) { const s = put('smelt', x0 + (m > 0 ? 6 : -2), 3), s2 = put('smelt', x0 + (m > 0 ? 6 : -2), 7); const D = [[2, 3], [4, 3], [2, 5], [4, 5]].map(([x, y]) => put('drill', x0 - 2 + x, y)); link(D[1], s); link(D[0], s); link(D[3], s2); link(D[2], s2); link(s, W.core); link(s2, W.core); } },
    load: 11,
    steps: [
      { t: () => `Trop de machines, pas assez d’énergie : tout tourne à ${Math.round(W.sat * 100)} %. Dans l’onglet Énergie, pose des panneaux solaires jusqu’à 100 %.`, ui: () => UI.tool === 'solar' ? null : UI.cat === 'ene' ? cardH('solar') : '[data-v="ene"]', ok: () => W.sat > .995 && hasB('solar') && W.t > 6 },
      { t: () => `La nuit tombe et le solaire chute : ${Math.round(W.sat * 100)} %. Pose un générateur, il tourne jour et nuit.`, enter() { W.tod = .52; W.load = 20; }, ui: () => UI.tool === 'gener' ? null : UI.cat === 'ene' ? cardH('gener') : '[data-v="ene"]', ok: () => hasB('gener') },
      { t: () => 'Il brûle du carbone. Pose une foreuse sur le gisement noir et relie-la au générateur. Une seule foreuse suffit pour trois générateurs.', at: () => [oreR(CAR), rct(nB('gener')[0] || W.core)], ok: () => nB('gener').some(b => b.act) },
      { t: () => `L’énergie remonte : ${Math.round(W.sat * 100)} %. Repasse au-dessus de 95 %.`, ok: () => W.sat > .95 },
      { t: () => 'Dans une expédition, le courant ne va qu’aux machines à 8 cases du noyau. Plus loin, il faut des poteaux électriques : chacun alimente 6 cases autour de lui et se relie au noyau ou à un poteau à 8 cases. Pose un poteau.', ui: () => UI.tool === 'pole' ? null : UI.cat === 'ene' ? cardH('pole') : '[data-v="ene"]', ok: () => hasB('pole') }
    ]
  },
  {
    id: 'defense', n: 'Tenir la ligne', d: 'Tourelles, murs et réparations', biome: 'dunes', only: ['belt', 'drill', 'gun', 'wall', 'repair'], map: { patches: [{ o: FER, x: 5, y: 17, R: 2.6 }], nestAt: [[20, 3]] }, cam: [13, 9],
    init() { W.inv[FER] = 230; W.inv[PLA] = 40; W.inv[CIR] = 20; const d = put('drill', 5, 16); link(d, W.core); computeFlow(); },
    steps: [
      { t: () => 'Les ennemis sortent du nid et suivent le pointillé rouge. Ouvre l’onglet Défense pour voir leur trajet.', ui: () => '[data-v="def"]', at: () => [{ x: W.nests[0].x - 1, y: W.nests[0].y - 1, w: 3, h: 3 }], ok: () => UI.cat === 'def' },
      { t: () => `Pose trois tourelles près du trajet, groupées : elles tirent ensemble et prennent leurs munitions au noyau. ${nB('gun').length} sur 3.`, ui: () => UI.tool === 'gun' ? null : cardH('gun'), ok: () => hasB('gun', 3) },
      { t: () => `Mets deux murs sur le trajet, à portée des tourelles. L’ennemi s’arrête pour les casser. ${nB('wall').length} sur 2.`, ui: () => UI.tool === 'wall' ? null : cardH('wall'), ok: () => hasB('wall', 2) },
      { t: () => `Une vague arrive. Ton personnage tire aussi tout seul, mais garde-le derrière les tourelles : s’il tombe, il revient au noyau quelques secondes plus tard. Munitions au noyau : ${W.inv[MUN]}.`, enter() { W.wave = 2; for (let i = 0; i < 9; i++) W.spawnQ.push({ r: i % 4 === 3 ? 'so' : 'sw', t: .5 + i * .7, n: 0 }); W.fx.push({ t: 'wave' }); }, ok: () => !W.spawnQ.length && !W.foes.length },
      { t: () => 'Vague repoussée. Pose un réparateur près des murs : son drone remet tout en état. S’il manque des constructions, le bouton clé les relève d’un coup. En expédition, un atelier de munitions garde les tourelles approvisionnées.', ui: () => UI.tool === 'repair' ? null : cardH('repair'), ok: () => hasB('repair') && !W.ghosts.length }
    ]
  },
  {
    id: 'course', n: 'Mini-course', d: 'Un petit portail contre la montre', biome: 'jungle', only: ['belt', 'drill', 'smelt', 'assem', 'split', 'tun', 'solar', 'gun', 'wall', 'unload'], need: [{ 4: 20 }, { 5: 12 }], waves: 1, map: { patches: [{ o: FER, x: 5, y: 6, R: 2.8 }, { o: CUI, x: 5, y: 18, R: 2.7 }, { o: FER, x: 19, y: 18, R: 2.7 }], nestAt: [[21, 3]] }, cam: [11.5, 11.5],
    init() { W.inv[FER] = 170; W.nextWave = 100; },
    steps: [
      { t: () => `Le portail se construit par étages. Livre 20 plaques au noyau, puis touche Assembler. Ne cherche pas la perfection : chaque seconde compte.`, ui: () => stageReady() ? '#stGo' : null, ok: () => W.stage >= 1 },
      { t: () => 'Étage 2 : 12 circuits. Un assembleur veut du cuivre et des plaques. Pour les plaques, tire une ligne depuis un convoyeur existant : un répartiteur se crée tout seul.', ui: () => stageReady() ? '#stGo' : null, ok: () => W.stage >= 2 },
      { t: () => 'Le portail se charge. Protège le noyau jusqu’à l’allumage.', ok: () => W.over === 1 }
    ]
  }
];
const whyNotFree = (x, y) => { for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (at(x + i, y + j) || terAt(x + i, y + j)) return true; return false; };

function startLesson(i) {
  const L = LESSONS[i], run = newRun({ mode: 'lesson', seed: 'academie' + i, lvl: 1, lesson: i }), les = { i, id: L.id, only: L.only, need: L.need || null, s: 0, seen: 0 };
  newWorld(run, { N: 24, flat: true, nests: 0, biome: L.biome, weather: 'clair', noWaves: !L.waves, lesson: les, ...L.map }); W.weT = 1e9; W.tod = .2; W.nextWave = 1e9; UI.reset(); L.init?.(); W.undo = []; W.load = L.load || 0; for (const b of W.list) b.born = -9; W.fx = [];
  prepWorld(); hideScreen(); V.z = clamp(V.w / 17, 20, 46); layout(); centerOn(...L.cam); lessonStep(0);
}
function lessonStep(s) { const L = LESSONS[W.lesson.i]; W.lesson.s = s; W.lesson.t0 = W.t; const st = L.steps[s]; st.enter?.(); $('coach').hidden = false; lessonDraw(); }
function lessonDraw() { const L = LESSONS[W.lesson.i], st = L.steps[W.lesson.s]; if (!st) return; setT('cTitle', `Leçon ${W.lesson.i + 1}, ${L.n} (${W.lesson.s + 1} sur ${L.steps.length})`); setT('cText', st.t()); UI.hint = UI.sheet ? null : st.at?.() || null; const q = UI.sheet ? null : st.ui?.(); for (const e of document.querySelectorAll('.glow')) if (!q || !e.matches(q)) e.classList.remove('glow'); if (q) { const e = document.querySelector(q); if (e && !e.classList.contains('glow')) { e.classList.add('glow'); if (e.closest('.tray')) e.scrollIntoView({ inline: 'center', block: 'nearest' }); } } }
function lessonTick() {
  if (!W.lesson || UI.screen) return; const L = LESSONS[W.lesson.i], st = L.steps[W.lesson.s]; if (!st) return; lessonDraw();
  if (st.ok() && W.t - W.lesson.t0 > .6) { sfx('up'); if (W.lesson.s + 1 < L.steps.length) lessonStep(W.lesson.s + 1); else if (!W.lesson.done) { W.lesson.done = 1; P.lessons[L.id] = Math.round(W.t); saveMeta(); setTimeout(() => showScreen('lessonDone', { i: W.lesson.i, t: W.t }), 700); } }
}
