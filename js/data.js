/* Forge & Monster's — données du jeu : ressources, machines, biomes, météo, ennemis, bonus */
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- ressources ---------- */
const FER = 0, CUI = 1, CAR = 2, CRI = 3, PLA = 4, CIR = 5, ALL = 6, QUA = 7, NOY = 8, MUN = 9;
const ITEMS = [
  { n: 'Fer', p: 'fer', c: '#8fa9c2', d: '#4f667d' },
  { n: 'Cuivre', p: 'cuivre', c: '#ec8a4e', d: '#8f4520' },
  { n: 'Carbone', p: 'carbone', c: '#5a5964', d: '#1f1e25' },
  { n: 'Cristal', p: 'cristal', c: '#c58bff', d: '#6a37a8' },
  { n: 'Plaque', p: 'plaques', c: '#dfe7ee', d: '#7f8f9e' },
  { n: 'Circuit', p: 'circuits', c: '#4cc88d', d: '#1c6b47' },
  { n: 'Alliage', p: 'alliages', c: '#f4bd4b', d: '#94621a' },
  { n: 'Quantique', p: 'modules quantiques', c: '#63cdfb', d: '#1b6a9a' },
  { n: 'Noyau', p: 'noyaux', c: '#ff6aa8', d: '#9c1f59' },
  { n: 'Munitions', p: 'munitions', c: '#d9a441', d: '#7a5418' }
];
const NI = ITEMS.length; /* nombre de ressources (inventaires, statistiques) */
const ORES = [FER, CUI, CAR, CRI];

/* ---------- constructions ---------- */
const GAP = 0.34, BELT_V = 1.7, CORE_POWER = 14, CYCLE = 240;
/* grande carte, réseau électrique, personnage */
const BIG = 160, CORE_ZONE = 8, POLE_LINK = 8, FOG_R = 14;
const PLAYER = { hp: 250, sp: 5, reach: 10, beltReach: 16, regenWait: 5, regen: 14, aggro: 6, lose: 9, respawn: 5, dmg: 8, cd: .35, rng: 6, r: .3 };
const B = {
  core: { n: 'Noyau central', s: 4, hp: 1000, hid: 1, d: 'Tout ce qui arrive ici est stocké et sert à construire.' },
  belt: { n: 'Convoyeur', s: 1, cat: 'log', cost: { 0: 1 }, hp: 45, dir: 1, st: 0, d: 'Glisse d’une machine à une autre : le tracé se fait tout seul.' },
  split: { n: 'Répartiteur', s: 1, cat: 'log', cost: { 0: 3 }, hp: 60, dir: 1, st: 1, d: 'Partage un flux entre trois sorties. Se crée aussi tout seul en tirant une ligne depuis un convoyeur.' },
  sort: { n: 'Trieur', s: 1, cat: 'log', cost: { 0: 3, 1: 2 }, hp: 60, dir: 1, st: 2, d: 'La ressource choisie va tout droit, le reste part sur les côtés.' },
  arm: { n: 'Bras robotisé', s: 1, cat: 'log', cost: { 0: 6, 4: 2 }, hp: 60, dir: 1, pw: .4, st: 0, d: 'Prend ce qui est derrière lui et le pose devant : convoyeur, machine, coffre ou tourelle.' },
  chest: { n: 'Coffre', s: 1, cat: 'log', cost: { 0: 8 }, hp: 120, st: 0, cap: 200, d: 'Garde jusqu’à 200 ressources. Les convoyeurs et les bras le remplissent, les bras le vident.' },
  unload: { n: 'Extracteur', s: 1, cat: 'log', cost: { 4: 8 }, hp: 90, st: 1, d: 'Collé au noyau central, il ressort la ressource de ton choix.' },
  cross: { n: 'Croisement', s: 1, cat: 'log', cost: { 0: 2 }, hp: 60, hid: 1, st: 0, d: 'Deux lignes se croisent sans se mélanger.' },
  tun: { n: 'Tunnel', s: 1, cat: 'log', cost: { 0: 4 }, hp: 70, hid: 1, st: 1, d: 'Fait passer un convoyeur sous un obstacle. Se crée tout seul quand la voie est bloquée.' },
  drill: { n: 'Foreuse', s: 2, cat: 'pro', cost: { 0: 10 }, hp: 130, pw: 1, st: 0, d: 'À poser sur un gisement. Quatre cases de minerai : une unité par seconde.' },
  smelt: { n: 'Fonderie', s: 2, cat: 'pro', cost: { 0: 20 }, hp: 170, pw: 2, st: 0, r: { in: [[FER, 2]], out: PLA, t: 1 }, d: '2 fer donnent 1 plaque chaque seconde. Il faut deux foreuses pleines pour la nourrir.' },
  assem: { n: 'Assembleur', s: 2, cat: 'pro', cost: { 0: 20, 4: 10 }, hp: 170, pw: 3, st: 1, r: { in: [[PLA, 1], [CUI, 2]], out: CIR, t: 2 }, d: '1 plaque et 2 cuivre donnent 1 circuit toutes les 2 secondes.' },
  munit: { n: 'Atelier de munitions', s: 2, cat: 'pro', cost: { 0: 15, 4: 6 }, hp: 160, pw: 2, st: 0, r: { in: [[PLA, 1], [CUI, 1]], out: MUN, t: 2 }, d: '1 plaque et 1 cuivre donnent 1 munition. Le noyau en ravitaille les tourelles.' },
  forge: { n: 'Forge plasma', s: 2, cat: 'pro', cost: { 4: 20, 5: 8 }, hp: 200, pw: 4, st: 2, r: { in: [[PLA, 1], [CAR, 2]], out: ALL, t: 2 }, d: '1 plaque et 2 carbone donnent 1 alliage toutes les 2 secondes.' },
  synth: { n: 'Synthétiseur', s: 2, cat: 'pro', cost: { 4: 25, 6: 8 }, hp: 200, pw: 5, st: 3, r: { in: [[CIR, 1], [CRI, 1]], out: QUA, t: 2.5 }, d: '1 circuit et 1 cristal donnent 1 module quantique.' },
  react: { n: 'Réacteur', s: 2, cat: 'pro', cost: { 6: 20, 5: 15 }, hp: 260, pw: 8, st: 4, r: { in: [[ALL, 1], [QUA, 1]], out: NOY, t: 3 }, d: '1 alliage et 1 module quantique donnent 1 noyau stellaire.' },
  solar: { n: 'Panneau solaire', s: 2, cat: 'ene', cost: { 0: 10, 4: 4 }, hp: 90, gen: 6, st: 0, d: 'Donne 6 d’énergie le jour, beaucoup moins la nuit ou par mauvais temps.' },
  gener: { n: 'Générateur', s: 2, cat: 'ene', cost: { 4: 15, 1: 10 }, hp: 160, gen: 24, st: 2, d: 'Brûle 1 carbone toutes les 3 secondes et donne 24 d’énergie, jour et nuit.' },
  pole: { n: 'Poteau électrique', s: 1, cat: 'ene', cost: { 0: 2, 1: 1 }, hp: 50, st: 0, rng: 6, d: 'Alimente les machines à 6 cases. Se relie au noyau ou à un autre poteau à 8 cases ou moins.' },
  gun: { n: 'Tourelle', s: 1, cat: 'def', cost: { 0: 20 }, hp: 150, st: 0, rng: 5.5, dmg: 9, cd: .45, ammo: 40, d: 'Tir rapide, sans énergie. Prend ses munitions au noyau ou sur un convoyeur ; sans munitions, elle tire trois fois moins vite.' },
  laser: { n: 'Laser', s: 1, cat: 'def', cost: { 4: 12, 5: 6 }, hp: 170, pw: 3, st: 2, rng: 7, dmg: 46, cd: 1, d: 'Longue portée, perce les blindés. Consomme de l’énergie.' },
  tesla: { n: 'Arc tesla', s: 1, cat: 'def', cost: { 6: 8, 5: 6 }, hp: 190, pw: 4, st: 3, rng: 4.5, dmg: 24, cd: .8, d: 'La foudre saute sur quatre ennemis à la fois.' },
  wall: { n: 'Mur', s: 1, cat: 'def', cost: { 0: 5 }, hp: 420, st: 0, d: 'Ralentit les ennemis pendant que les tourelles tirent.' },
  repair: { n: 'Réparateur', s: 1, cat: 'def', cost: { 4: 8, 5: 4 }, hp: 120, pw: 1, st: 2, rng: 5, d: 'Un drone répare tout ce qui l’entoure.' }
};
const CATS = [['log', 'Transport'], ['pro', 'Production'], ['ene', 'Énergie'], ['def', 'Défense']];
const BELTLIKE = { belt: 1, split: 1, sort: 1, cross: 1, tun: 1 };
const TUN = 5;

/* ---------- portail : cinq étages puis lancement ---------- */
const STAGES = [
  { n: 'Fondations', need: { 4: 55 }, gives: 'Assembleur, répartiteur et extracteur débloqués' },
  { n: 'Réseau neuronal', need: { 5: 50, 4: 28 }, gives: 'Forge plasma, générateur, laser, trieur et réparateur débloqués' },
  { n: 'Anneau blindé', need: { 6: 50, 5: 22 }, gives: 'Synthétiseur et arc tesla débloqués' },
  { n: 'Lentille quantique', need: { 7: 40, 6: 22 }, gives: 'Réacteur débloqué' },
  { n: 'Cœur stellaire', need: { 8: 16 }, gives: 'Le portail s’allume' }
];
const LAUNCH_T = 40;

/* ---------- recherche, niveaux sans limite ---------- */
const TECH = {
  drill: { n: 'Forage', e: 'vitesse des foreuses', v: .15, cost: { 0: 40, 4: 8 } },
  mach: { n: 'Production', e: 'vitesse des machines', v: .12, cost: { 4: 20, 1: 20 } },
  belt: { n: 'Convoyage', e: 'vitesse des convoyeurs', v: .15, cost: { 0: 50, 4: 6 } },
  pow: { n: 'Énergie', e: 'énergie produite', v: .15, cost: { 1: 25, 4: 12 } },
  dmg: { n: 'Armement', e: 'dégâts des tourelles', v: .2, cost: { 4: 15, 1: 15 } },
  hp: { n: 'Blindage', e: 'solidité des constructions', v: .2, cost: { 4: 20 } }
};
const TECH_G = 1.55;

/* ---------- bonus choisis entre deux mondes, cumulables à l'infini ---------- */
const PERKS = {
  drill: { n: 'Têtes en diamant', d: '+12 % de vitesse pour les foreuses', m: { drill: .12 } },
  mach: { n: 'Cadence d’usine', d: '+10 % de vitesse pour les machines', m: { mach: .10 } },
  belt: { n: 'Rails magnétiques', d: '+15 % de vitesse pour les convoyeurs', m: { belt: .15 } },
  pow: { n: 'Cellules denses', d: '+20 % d’énergie produite', m: { pow: .20 } },
  dmg: { n: 'Munitions lourdes', d: '+18 % de dégâts pour les tourelles', m: { dmg: .18 } },
  hp: { n: 'Coques renforcées', d: '+25 % de solidité', m: { hp: .25 } },
  range: { n: 'Optiques longues', d: '+8 % de portée pour les tourelles', m: { range: .08 } },
  cost: { n: 'Plans allégés', d: 'Constructions 7 % moins chères', m: { cost: -.07 } },
  req: { n: 'Portail compact', d: 'Le portail demande 6 % de pièces en moins', m: { req: -.06 } },
  start: { n: 'Soute garnie', d: '+60 fer et +15 plaques au départ', m: { start: 1 } },
  calm: { n: 'Brouillage', d: 'Les vagues arrivent 10 % moins vite', m: { calm: .10 } }
};

/* ---------- météo ---------- */
const WEATHER = {
  clair: { n: 'Ciel clair', d: 'Aucun effet.', m: {} },
  pluie: { n: 'Pluie', d: 'Panneaux solaires −30 %.', m: { solar: .7 } },
  orage: { n: 'Orage', d: 'Panneaux solaires −50 %, arcs tesla +50 %.', m: { solar: .5, tesla: 1.5 } },
  sable: { n: 'Tempête de sable', d: 'Panneaux solaires −50 %, portée des tourelles −12 %.', m: { solar: .5, range: .88 } },
  canicule: { n: 'Canicule', d: 'Panneaux solaires +40 %.', m: { solar: 1.4 } },
  neige: { n: 'Neige', d: 'Panneaux solaires −25 %.', m: { solar: .75 } },
  blizzard: { n: 'Blizzard', d: 'Convoyeurs −12 %, ennemis −15 % de vitesse.', m: { belt: .88, foe: .85, solar: .6 } },
  cendres: { n: 'Pluie de cendres', d: 'Panneaux solaires −40 %.', m: { solar: .6 } },
  braises: { n: 'Pluie de braises', d: 'Générateurs +25 %.', m: { gen: 1.25 } },
  acide: { n: 'Pluie acide', d: 'Les constructions encaissent 20 % de dégâts en plus.', m: { frag: 1.2, solar: .8 } },
  brume: { n: 'Brume', d: 'Portée des tourelles −15 %, ennemis −10 % de vitesse.', m: { range: .85, foe: .9 } },
  spores: { n: 'Nuage de spores', d: 'Ennemis −15 % de vitesse.', m: { foe: .85 } },
  aurore: { n: 'Aurore', d: 'Machines +10 %.', m: { mach: 1.1 } },
  meteores: { n: 'Pluie de météores', d: 'Des impacts frappent au hasard, tes machines comme les ennemis.', m: {} },
  solaire: { n: 'Vent solaire', d: 'Panneaux solaires +60 %.', m: { solar: 1.6 } },
  courant: { n: 'Courants chauds', d: 'Convoyeurs +10 %.', m: { belt: 1.1 } },
  neon: { n: 'Pluie de néon', d: 'Panneaux solaires −20 %, lasers +20 %.', m: { solar: .8, laser: 1.2 } }
};

/* ---------- ennemis ---------- */
const FOES = {
  scarab: 'Scarabée sacré', trilo: 'Trilobite', nano: 'Nanites', worm: 'Ver fouisseur', raptor: 'Raptor fossile',
  spider: 'Araignée-sonde', golem: 'Golem runique', mammoth: 'Mammouth fossile', ammon: 'Ammonite cuirassée',
  hover: 'Char à sustentation', obelisk: 'Obélisque marcheur', mask: 'Idole flottante', drone: 'Drone chasseur', jelly: 'Méduse ionique'
};
/* intervalle entre vagues : max(gapMin, gap − gapLvl·niveau) secondes.
   force des vagues : budget = (b0 + n·bn + n^1,55·bp)·(1 + bLvl·(niveau − 1)) ; PV ×(1 + hpWave·(n − 1))·(1 + hpLvl·(niveau − 1)) */
const WAVE = { b0: 2.4, bn: 1.7, bp: .22, bLvl: .06, hpWave: .055, hpLvl: .045, req: .07, gap: 60, gapLvl: 1.2, gapMin: 40 };
const ROLES = {
  sw: { hp: 26, sp: 1.35, dmg: 4, r: .28, w: 1, cd: .6 },
  so: { hp: 62, sp: .95, dmg: 9, r: .36, w: 2, cd: .8 },
  ra: { hp: 52, sp: .8, dmg: 8, r: .36, w: 2.5, cd: 1.3, rng: 3.6 },
  fl: { hp: 40, sp: 1.25, dmg: 6, r: .34, w: 2, cd: .9, fly: 1, rng: 1.3 },
  ta: { hp: 250, sp: .5, dmg: 24, r: .52, w: 6, cd: 1.2 },
  boss: { hp: 1500, sp: .42, dmg: 60, r: .95, w: 30, cd: 1.3 }
};

/* ---------- biomes ----------
   g sol, l liquide [bord, fond, écume], r roche [dessus, face, arête], f palette ennemis [corps, ombre, lueur] */
const BIOMES = {
  plaines: { n: 'Grandes plaines', era: 'fut', ln: 'Lac', liq: .10, rock: .07, g: ['#8db35a', '#78a04b', '#a8c66d'], l: ['#64b6da', '#2f7cb0', '#e3f3d6'], r: ['#9c998b', '#5a584f', '#c9c6b7'], acc: '#ee5a3c', sky: ['#4f9fd0', '#f6e3b0'], f: ['#565c70', '#2b2f3d', '#ff4d5e'], deco: 'fleurs', we: ['clair', 'clair', 'pluie', 'orage', 'brume'], foes: { sw: 'nano', so: 'spider', ra: 'hover', fl: 'drone', ta: 'hover' }, mod: {}, md: 'Climat doux, sans surprise.' },
  dunes: { n: 'Mer de dunes', era: 'arc', ln: 'Oasis', liq: .05, rock: .09, g: ['#e2b169', '#d1994f', '#f1cf90'], l: ['#5cbcab', '#2a7f86', '#f8e8ba'], r: ['#bd7a4b', '#77432a', '#e8aa75'], acc: '#e8662f', sky: ['#c8532f', '#ffd68a'], f: ['#c9a24a', '#6e4a1c', '#3fe0d0'], deco: 'ruines', we: ['clair', 'canicule', 'sable', 'sable'], foes: { sw: 'scarab', so: 'raptor', ra: 'obelisk', fl: 'mask', ta: 'golem' }, mod: { solar: .4 }, md: 'Soleil écrasant : panneaux solaires +40 %.' },
  caldeira: { n: 'Caldeira', era: 'arc', ln: 'Lave', liq: .15, rock: .10, glow: 1, g: ['#43302f', '#533935', '#2f2224'], l: ['#ffab45', '#e63f1c', '#ffe08c'], r: ['#6a504b', '#251a1c', '#94736a'], acc: '#ff7b36', sky: ['#33101c', '#ff6f38'], f: ['#3c2b30', '#191014', '#ff8a2e'], deco: 'fumerolles', we: ['cendres', 'braises', 'braises', 'clair'], foes: { sw: 'scarab', so: 'worm', ra: 'obelisk', fl: 'mask', ta: 'golem' }, mod: { solar: -.25, gen: .3 }, md: 'Chaleur du sol : générateurs +30 %, solaire −25 %.' },
  archipel: { n: 'Archipel', era: 'arc', ln: 'Océan', liq: .30, rock: .04, g: ['#ead79d', '#d9c281', '#a6c878'], l: ['#6fd9cf', '#1b7fa8', '#fbfff2'], r: ['#a1957f', '#5f5647', '#cfc3aa'], acc: '#12a5b5', sky: ['#1f8fb8', '#ffe9b8'], f: ['#8a6f58', '#46352a', '#7dffe0'], deco: 'palmiers', we: ['clair', 'pluie', 'orage', 'brume'], foes: { sw: 'trilo', so: 'raptor', ra: 'jelly', fl: 'jelly', ta: 'ammon' }, mod: {}, md: 'Peu de terre ferme : les convoyeurs flottent, les ennemis non.' },
  jungle: { n: 'Canopée engloutie', era: 'arc', ln: 'Rivière', liq: .13, rock: .11, g: ['#41703c', '#315a33', '#5d8747'], l: ['#4a9d93', '#1e5a60', '#9dd3a5'], r: ['#74835f', '#394534', '#9fae85'], acc: '#f0b429', sky: ['#1d5a4c', '#d6e88a'], f: ['#7a7f5a', '#3a4030', '#ffd23f'], deco: 'fougeres', we: ['pluie', 'orage', 'brume', 'clair'], foes: { sw: 'scarab', so: 'raptor', ra: 'obelisk', fl: 'mask', ta: 'golem' }, mod: { drill: .08 }, md: 'Sol meuble : foreuses +8 %.' },
  banquise: { n: 'Banquise', era: 'arc', ln: 'Eau glaciale', liq: .14, rock: .09, g: ['#dde9f0', '#c3d8e5', '#f4fafc'], l: ['#62afd0', '#1c4f7a', '#ffffff'], r: ['#adc7d8', '#5b7d96', '#eef8fd'], acc: '#1f86d1', sky: ['#5b9fc9', '#f3fbff'], f: ['#e6dcc6', '#8b7c63', '#4fd2ff'], deco: 'glace', we: ['neige', 'blizzard', 'aurore', 'clair'], foes: { sw: 'trilo', so: 'raptor', ra: 'obelisk', fl: 'jelly', ta: 'mammoth' }, mod: { mach: .06 }, md: 'Froid utile : machines +6 %.' },
  marais: { n: 'Marais toxique', era: 'fut', ln: 'Acide', liq: .20, rock: .06, glow: .6, g: ['#646a3d', '#4d5233', '#7d844b'], l: ['#c4e03a', '#64921d', '#ecf98a'], r: ['#635d4e', '#332f28', '#8b8470'], acc: '#b5d61f', sky: ['#3c4a26', '#dbe66a'], f: ['#4e5a3a', '#232b1c', '#d6ff3f'], deco: 'roseaux', we: ['acide', 'brume', 'spores', 'clair'], foes: { sw: 'nano', so: 'worm', ra: 'jelly', fl: 'jelly', ta: 'golem' }, mod: { gen: .15 }, md: 'Tourbe riche : générateurs +15 %.' },
  canyon: { n: 'Canyon rouge', era: 'arc', ln: 'Ravin', liq: .08, rock: .19, g: ['#c86b41', '#b15636', '#df8d58'], l: ['#6b352c', '#2c1417', '#eda877'], r: ['#dc8656', '#8a3e28', '#f7b683'], acc: '#ffb347', sky: ['#8c3246', '#ffc27a'], f: ['#e8d7b4', '#8c6f4c', '#ff5b3a'], deco: 'os', we: ['clair', 'canicule', 'sable', 'orage'], foes: { sw: 'scarab', so: 'raptor', ra: 'obelisk', fl: 'mask', ta: 'mammoth' }, mod: { solar: .15 }, md: 'Défilés étroits : parfaits pour les tourelles.' },
  geode: { n: 'Géode', era: 'fut', ln: 'Eau cristalline', liq: .11, rock: .15, glow: .7, g: ['#4e406c', '#3d3157', '#635285'], l: ['#8aeaee', '#3a7fb8', '#dcfcff'], r: ['#8068b0', '#382958', '#c5abec'], acc: '#d07bff', sky: ['#251a44', '#b98af0'], f: ['#5d4b8a', '#2a1f49', '#7ff3ff'], deco: 'cristaux', we: ['aurore', 'clair', 'brume'], foes: { sw: 'nano', so: 'spider', ra: 'spider', fl: 'drone', ta: 'golem' }, mod: { crystal: .5, solar: -.2 }, md: 'Cristal pur : extraction de cristal +50 %.' },
  neocite: { n: 'Néo-cité', era: 'fut', ln: 'Canal de refroidissement', liq: .10, rock: .15, glow: .8, metal: 1, g: ['#333c49', '#3d4856', '#29313d'], l: ['#38e8d0', '#0e7c86', '#b6fff3'], r: ['#5a6779', '#1b212b', '#8d9db3'], acc: '#ff4d8d', sky: ['#1b1838', '#ff5f8f'], f: ['#3b4254', '#171a24', '#ff3d7f'], deco: 'circuits', we: ['neon', 'neon', 'orage', 'clair', 'brume'], foes: { sw: 'nano', so: 'spider', ra: 'hover', fl: 'drone', ta: 'hover' }, mod: { belt: .1 }, md: 'Rails urbains : convoyeurs +10 %.' },
  lune: { n: 'Mer lunaire', era: 'fut', ln: 'Cratère', liq: .10, rock: .08, g: ['#b9b7b2', '#a4a29e', '#cecbc4'], l: ['#6d6b6d', '#2c2b30', '#efece5'], r: ['#918f8c', '#48474a', '#e4e1da'], acc: '#f2453a', sky: ['#0d0d14', '#4b4b5c'], f: ['#d9d9de', '#6b6c78', '#ff3b30'], deco: 'crateres', we: ['clair', 'solaire', 'meteores', 'meteores'], foes: { sw: 'nano', so: 'spider', ra: 'hover', fl: 'drone', ta: 'hover' }, mod: { drill: .1, foe: .08 }, md: 'Faible gravité : foreuses +10 %, ennemis +8 % de vitesse.' },
  abysses: { n: 'Fosse abyssale', era: 'arc', ln: 'Gouffre', liq: .14, rock: .11, g: ['#245468', '#1b4356', '#316b7d'], l: ['#123247', '#050d18', '#52cfc4'], r: ['#467a7c', '#14303a', '#7dbcb0'], acc: '#3fe0bd', sky: ['#04101f', '#1f7d8c'], f: ['#6b4f7a', '#2b1d38', '#52ffd9'], deco: 'coraux', we: ['courant', 'courant', 'brume', 'spores'], foes: { sw: 'trilo', so: 'worm', ra: 'jelly', fl: 'jelly', ta: 'ammon' }, mod: { solar: -.4, gen: .2 }, md: 'Peu de lumière : solaire −40 %, générateurs +20 %.' },
  mycelium: { n: 'Forêt mycélienne', era: 'fut', ln: 'Sève', liq: .12, rock: .08, glow: .6, g: ['#54415a', '#42334a', '#6b546a'], l: ['#ff9fca', '#a53d80', '#ffdcea'], r: ['#97798a', '#432f40', '#d3b1be'], acc: '#ff8dc2', sky: ['#2a1a3a', '#ff9fc4'], f: ['#7c4a68', '#381d30', '#9dffb0'], deco: 'champignons', we: ['spores', 'spores', 'brume', 'clair'], foes: { sw: 'trilo', so: 'worm', ra: 'jelly', fl: 'jelly', ta: 'ammon' }, mod: { hp: .15 }, md: 'Réseau vivant : constructions +15 % de solidité.' },
  station: { n: 'Station brisée', era: 'fut', ln: 'Vide spatial', liq: .17, rock: .09, metal: 1, g: ['#8d96a2', '#7b8490', '#a2abb6'], l: ['#23263a', '#06060d', '#ffd25e'], r: ['#69727e', '#2a2f37', '#a9b3bf'], acc: '#ffb100', sky: ['#05060d', '#3a4d8c'], f: ['#e8e4da', '#77736a', '#ff7a1f'], deco: 'trappes', we: ['solaire', 'clair', 'meteores'], foes: { sw: 'nano', so: 'spider', ra: 'hover', fl: 'drone', ta: 'hover' }, mod: { solar: .25 }, md: 'Hors atmosphère : panneaux solaires +25 %.' },
  taiga: { n: 'Taïga d’automne', era: 'arc', ln: 'Lac noir', liq: .12, rock: .10, g: ['#8a7f49', '#74703f', '#b08a48'], l: ['#4c8a94', '#1f4a5c', '#cfe0c0'], r: ['#8b8779', '#4d4b44', '#b9b5a5'], acc: '#e07b2a', sky: ['#40607a', '#ffcb8e'], f: ['#d8cbb0', '#7e6d52', '#66ffb8'], deco: 'sapins', we: ['pluie', 'brume', 'neige', 'aurore', 'clair'], foes: { sw: 'scarab', so: 'raptor', ra: 'obelisk', fl: 'mask', ta: 'mammoth' }, mod: { cost: -.05 }, md: 'Bois à profusion : constructions 5 % moins chères.' },
  savane: { n: 'Savane dorée', era: 'arc', ln: 'Point d’eau', liq: .06, rock: .08, g: ['#cfae58', '#bd9846', '#e0c677'], l: ['#6fb3a4', '#33757c', '#f3e8b5'], r: ['#a8835a', '#614630', '#d3ad80'], acc: '#d9482b', sky: ['#d65a31', '#ffe08f'], f: ['#b5613a', '#5c2c1b', '#ffe14d'], deco: 'acacias', we: ['clair', 'canicule', 'orage', 'sable'], foes: { sw: 'scarab', so: 'raptor', ra: 'obelisk', fl: 'mask', ta: 'mammoth' }, mod: { solar: .2, foe: .05 }, md: 'Grand soleil : solaire +20 %, ennemis +5 % de vitesse.' }
};
const BIOME_IDS = Object.keys(BIOMES);
const SHAPES = { ouvert: 'Terrain ouvert', riviere: 'Traversé par un courant', ilots: 'Îlots', massif: 'Massifs rocheux' };

/* ---------- hasard reproductible ---------- */
function hashStr(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function noise2(seed) {
  const h = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y); let u = x - X, v = y - Y; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return lerp(lerp(h(X, Y), h(X + 1, Y), u), lerp(h(X, Y + 1), h(X + 1, Y + 1), u), v);
  };
}
function seedName(r) { const A = ['VEGA', 'ORION', 'NOVA', 'TITAN', 'LYRA', 'ATLAS', 'HELIOS', 'KRONOS', 'RIGEL', 'CERES', 'ARGOS', 'ONYX']; return A[Math.floor(r() * A.length)] + '-' + Math.floor(100 + r() * 900); }
const fmtT = s => { s = Math.max(0, s); const m = Math.floor(s / 60), c = Math.floor(s % 60); return m + ':' + String(c).padStart(2, '0'); };
const fmtTd = s => fmtT(s) + ',' + Math.floor((s % 1) * 10);

/* ---------- élites et colosses (vagues) ----------
   À partir de la vague ELITE_FROM, une partie des ennemis reçoit un trait. Toutes les BOSS_EVERY vagues, un colosse
   (rôle boss, PV ×BOSS_WAVE_HP) mène la vague. hp : multiplicateur de PV ; sp : multiplicateur de vitesse. */
const ELITES = {
  blinde: { n: 'Blindé', d: 'Les balles lui font moitié moins mal. Le laser le perce.', c: '#a9c6e0', hp: 1.5 },
  rapide: { n: 'Véloce', d: 'Court 60 % plus vite.', c: '#ffd23f', hp: 1.1, sp: 1.6 },
  regen: { n: 'Régénérant', d: 'Se soigne s’il n’est pas touché pendant deux secondes.', c: '#6dff9e', hp: 1.35 },
  scinde: { n: 'Scindeur', d: 'Se divise en trois petits à sa mort.', c: '#ff8ad8', hp: 1.25 },
  explo: { n: 'Kamikaze', d: 'Explose à sa mort et abîme ce qui l’entoure.', c: '#ff6a3d', hp: 1.15 }
};
const ELITE_IDS = Object.keys(ELITES), ELITE_FROM = 6, BOSS_EVERY = 10, BOSS_WAVE_HP = .5;

/* ---------- règles de partie (drapeaux de run, valables en solo comme en coop) ----------
   run.sb = bac à sable (tout débloqué, stock illimité, vagues au choix run.waves) ; run.surv = survie (pas de portail,
   vagues sans fin, de plus en plus serrées) ; run.camp = identifiant d'une mission de campagne. */
const SURV = { first: 100, gap: 48, gapMin: 26, shrink: .6, bud: 1.25 };

/* ---------- campagne : missions écrites à la main (graine, biome et objectif fixes) ----------
   goal.t : portal (ouvrir le portail), make (produire n de la ressource i), waves (repousser n vagues),
   kills (détruire n ennemis), stage (assembler n étages). st : temps (s) pour 3 et 2 étoiles. */
const CAMPAIGN = [
  { id: 'c1', n: 'Premier contact', biome: 'plaines', seed: 'CAMP-AUBE', lvl: 1, noWaves: 1, goal: { t: 'make', i: PLA, n: 60 }, st: [300, 480], d: 'Une plaine paisible, aucun nid à l’horizon. Monte ta première chaîne : foreuses, fonderie, noyau.' },
  { id: 'c2', n: 'Ligne de front', biome: 'canyon', seed: 'CAMP-DEFILE', lvl: 1, goal: { t: 'waves', n: 8 }, st: [560, 700], d: 'Les défilés du canyon canalisent les monstres. Tiens huit vagues avec tes tourelles et tes munitions.' },
  { id: 'c3', n: 'Circuits imprimés', biome: 'neocite', seed: 'CAMP-NEON', lvl: 1, goal: { t: 'make', i: CIR, n: 40 }, st: [600, 840], d: 'La néo-cité réclame de l’électronique. Produis quarante circuits : plaques et cuivre doivent arriver ensemble.' },
  { id: 'c4', n: 'Nuit polaire', biome: 'banquise', seed: 'CAMP-GIVRE', lvl: 2, we: 'blizzard', night: 1, goal: { t: 'portal' }, st: [900, 1200], d: 'Tu te poses en pleine nuit, sous le blizzard. Le solaire faiblit : prévois des générateurs.' },
  { id: 'c5', n: 'Îles en péril', biome: 'archipel', seed: 'CAMP-RECIF', lvl: 2, goal: { t: 'kills', n: 160 }, st: [720, 960], d: 'Les nids pullulent sur l’archipel. Détruis cent soixante ennemis : les convoyeurs flottent, pas eux.' },
  { id: 'c6', n: 'Sans soleil', biome: 'abysses', seed: 'CAMP-FOSSE', lvl: 2, ban: ['solar'], inv: { 2: 40 }, goal: { t: 'stage', n: 3 }, st: [840, 1100], d: 'Aucun panneau solaire au fond de la fosse. Le noyau seul t’alimente jusqu’aux générateurs : économise chaque watt.' },
  { id: 'c7', n: 'La horde', biome: 'savane', seed: 'CAMP-HORDE', lvl: 4, inv: { 0: 260, 4: 40 }, goal: { t: 'waves', n: 16 }, st: [900, 1060], d: 'Seize vagues, des élites, un colosse. Murs, lasers et réparateurs seront tes meilleurs amis.' },
  { id: 'c8', n: 'Cœur stellaire', biome: 'caldeira', seed: 'CAMP-COEUR', lvl: 5, goal: { t: 'portal' }, st: [1080, 1440], d: 'La dernière mission : ouvre le portail au cœur du volcan, toute la chaîne jusqu’au réacteur.' }
];
const campById = id => CAMPAIGN.find(c => c.id === id) || null;
