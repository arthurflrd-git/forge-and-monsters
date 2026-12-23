/* Forge infinie — banc d'essai Node : charge data.js, world.js, sim.js (et tuto.js) sans DOM.
   Usage : const H = require('./harness'); const G = H.load(); G.newWorld(G.newRun({ seed: 'x' })); G.tick(); G.W ...
   G est un proxy : G.nom lit n'importe quelle déclaration globale des scripts (const/let/function),
   G.set('W', v) écrit une variable, G.ev('code') évalue du code dans la portée des scripts.
   H.load({ coop: true }) charge aussi coop.js ; chaque chargement a son propre localStorage en mémoire.
   Les scripts sont concaténés dans une seule fonction (même portée lexicale partagée que dans le navigateur) :
   c'est bien plus rapide qu'un contexte vm, où chaque accès global passe par un intercepteur. */
const fs = require('fs'), path = require('path');
const JS = path.join(__dirname, '..', 'js');

function load(opt = {}) {
  const files = ['data.js', 'world.js', 'sim.js'].concat(opt.tuto === false ? [] : ['tuto.js'], opt.coop ? ['coop.js'] : []);
  const src = files.map(f => `/* ---- ${f} ---- */\n` + fs.readFileSync(path.join(opt.dir || JS, f), 'utf8')).join('\n;\n');
  /* stubs minimaux (pas de DOM) pour l'académie, si un test lance une leçon */
  const stubs = `var UI = { reset() {}, view: false, cat: 'pro', tool: null, sheet: null, screen: null };
    var TOUCH = false, V = { w: 1000, z: 30 }, P = { lessons: {} }, document = { querySelectorAll: () => [], querySelector: () => null };
    function prepWorld() {} function hideScreen() {} function layout() {} function centerOn() {} function saveMeta() {} function showScreen() {}
    function $() { return { hidden: true }; } function setT() {}
    var localStorage = (() => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, _m: m }; })();` + (opt.stubs || '');
  const fn = new Function(src + '\n;\n' + stubs + '\n;return { get: n => eval(n), set: (n, v) => { globalThis.__fv = v; eval(n + " = globalThis.__fv"); }, ev: s => eval(s) };');
  const api = fn();
  return new Proxy({ set: api.set, ev: api.ev }, {
    get(t, k) { if (k in t) return t[k]; if (typeof k !== 'string') return undefined; try { return api.get(k); } catch { return undefined; } }
  });
}
module.exports = { load };
