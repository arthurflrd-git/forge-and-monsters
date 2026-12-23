/* Forge & Monster's — extension gratuite « Frontières » : trois biomes aux confins de la carte et deux bonus.
   Elle ne touche pas au jeu de base : tout passe par registerPack (voir packs.js). Les sauvegardes faites dans ces biomes
   restent lisibles tant que l'extension est chargée (sinon le menu ignore simplement la partie). */
registerPack({
  id: 'frontieres', n: 'Frontières', d: 'Trois biomes inédits et deux bonus d’expédition.',
  biomes: {
    salines: { n: 'Désert de sel', era: 'arc', ln: 'Saumure', liq: .12, rock: .08, g: ['#efe6dc', '#e2d5c6', '#fbf6ef'], l: ['#eaa3b6', '#b45c78', '#fff0f3'], r: ['#c9b6a6', '#7d6a5d', '#efe2d6'], acc: '#e0457b', sky: ['#c97893', '#fff1df'], f: ['#d9c7b0', '#6e5a46', '#ff5fa2'], deco: 'cristaux', we: ['clair', 'canicule', 'sable', 'clair'], foes: { sw: 'scarab', so: 'raptor', ra: 'obelisk', fl: 'mask', ta: 'golem' }, mod: { solar: .3, drill: -.05 }, md: 'Sol éblouissant : solaire +30 %, foreuses −5 %.' },
    recif: { n: 'Récif luminescent', era: 'fut', ln: 'Lagon', liq: .26, rock: .06, glow: .9, g: ['#2c4a5e', '#223c4e', '#3b5f73'], l: ['#4ff0d8', '#0b6f86', '#d6fff6'], r: ['#4e7d8a', '#1b3a44', '#8fc7cc'], acc: '#3ff0c8', sky: ['#071a2e', '#2fb6c9'], f: ['#5a4b8a', '#241b45', '#7dffea'], deco: 'coraux', we: ['courant', 'brume', 'neon', 'clair'], foes: { sw: 'nano', so: 'spider', ra: 'jelly', fl: 'drone', ta: 'ammon' }, mod: { belt: .08, gen: .1 }, md: 'Courants porteurs : convoyeurs +8 %, générateurs +10 %.' },
    casse: { n: 'Cimetière mécanique', era: 'fut', ln: 'Huile', liq: .09, rock: .17, metal: 1, glow: .5, g: ['#5b5248', '#4a4239', '#6d6357'], l: ['#3a3226', '#0d0b09', '#d8ad55'], r: ['#7a6f63', '#2f2a25', '#a89a8a'], acc: '#ffb000', sky: ['#3d2f2a', '#f2a65a'], f: ['#8a8d92', '#3a3c40', '#ffb000'], deco: 'trappes', we: ['cendres', 'clair', 'orage', 'acide'], foes: { sw: 'nano', so: 'spider', ra: 'hover', fl: 'drone', ta: 'hover' }, mod: { cost: -.1, foe: .06 }, md: 'Pièces de récupération partout : constructions 10 % moins chères, ennemis +6 % de vitesse.' }
  },
  perks: {
    salve: { n: 'Salves croisées', d: '+10 % de dégâts et +4 % de portée pour les tourelles', m: { dmg: .1, range: .04 } },
    recup: { n: 'Récupération', d: 'Constructions 4 % moins chères, machines +8 % de vitesse', m: { cost: -.04, mach: .08 } }
  }
});
