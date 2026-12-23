/* Forge & Monster's — extensions (DLC).
   Une extension est un fichier js/ext-nom.js chargé après celui-ci dans index.html, qui appelle registerPack :
   registerPack({ id: 'glaces', n: 'Terres de glace', biomes: { … }, foes: { yeti: 'Yéti' }, drawFoes: { yeti(g, P, f) { … } },
     build: { … }, drawBuild: { … }, perks: { … }, weather: { … }, deco: { … } });
   Même format que data.js et art.js. Le jeu de base n'a pas besoin d'être modifié. */
const PACKS = [{ id: 'base', n: 'Jeu de base' }];
/* d : courte description affichée dans les menus */
function registerPack(p) {
  if (PACKS.some(q => q.id === p.id)) return; PACKS.push({ id: p.id, n: p.n, d: p.d || '' });
  Object.assign(FOES, p.foes); Object.assign(FD, p.drawFoes); Object.assign(WEATHER, p.weather); Object.assign(DECO, p.deco);
  Object.assign(B, p.build); Object.assign(SP, p.drawBuild); Object.assign(PERKS, p.perks);
  for (const id in p.biomes || {}) { BIOMES[id] = Object.assign({ pack: p.id }, p.biomes[id]); if (!BIOME_IDS.includes(id)) BIOME_IDS.push(id); }
}
