/* Hub « Mes jeux » : menu déroulant commun à tous les jeux du site.
 * SOURCE UNIQUE : fete-de-poche/site/hub/hub.js. Forge & Monster's charge ce fichier directement en ligne ; sa copie js/hub.js
 * ne sert que de secours (hors ligne, essai local) et se met à jour avec `node tools/hub.js`. Ne modifier que l'original.
 * Utilisation : <script src=".../hub.js"></script> puis un élément vide <div data-hub></div> dans un menu.
 *   Hub.progress(id, 'texte court')  → mémorise la progression affichée sous le nom du jeu.
 *   Hub.float({ when: fn, side: 'left'|'right' }) → bouton flottant, visible quand when() est vrai.
 * Autonome : injecte son CSS, aucun autre fichier requis. Chaque jeu garde sa propre sauvegarde. */
(function () {
  'use strict';
  if (window.Hub) return;
  var BASE = 'https://arthurflrd-git.github.io/';
  var I = function (bg, body) {
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="2" y="2" width="44" height="44" rx="12" fill="' + bg + '" stroke="#1E1A3A" stroke-width="3"/>' + body + '</svg>';
  };
  var GAMES = [
    { id: 'fete', name: 'Fête de poche', tag: 'Près de 30 jeux à plusieurs, un téléphone chacun', url: BASE + 'fete-de-poche/', path: '/fete-de-poche/',
      icon: I('#FF4F9A', '<path d="M12 12h24v12c0 7-5 11-12 12-7-1-12-5-12-12z" fill="#FFF4E0" stroke="#1E1A3A" stroke-width="2.6"/><circle cx="24" cy="22" r="4.5" fill="#FFD23F" stroke="#1E1A3A" stroke-width="2.2"/>') },
    { id: 'forge', name: 'Forge & Monster’s', tag: 'Usine automatisée et défense en 3D', url: BASE + 'forge-and-monsters/', path: '/forge-and-monsters/',
      icon: I('#FF8A3D', '<path d="M10 17h22c0 4 3 6 7 6v3c-5 0-8 2-9 5H18c-1-3-4-5-8-5z" fill="#2B2F3A" stroke="#1E1A3A" stroke-width="2"/><path d="M19 31h10v5H19zM14 36h20" stroke="#1E1A3A" stroke-width="2.6" fill="#2B2F3A"/><path d="M33 10l-3 5M37 12l-5 4M27 9l1 5" stroke="#FFD23F" stroke-width="2.4" stroke-linecap="round"/>') },
    { id: 'carre', name: 'Carré Magique', tag: 'Mains de poker, charmes et combos', url: BASE + 'fete-de-poche/carre/', path: '/fete-de-poche/carre/',
      icon: I('#127A52', '<rect x="13" y="9" width="22" height="30" rx="3.5" fill="#FFF8E8" stroke="#1E1A3A" stroke-width="2.4" transform="rotate(-8 24 24)"/><path d="M24 16l5 8-5 8-5-8z" fill="#E0313E" stroke="#1E1A3A" stroke-width="1.6"/><path d="M36 8l1.3 3 3 1.3-3 1.3L36 17l-1.3-3-3-1.3 3-1.3z" fill="#FFD23F" stroke="#1E1A3A" stroke-width="1.2"/>') },
    { id: 'beton', name: 'Grand Thune City', tag: 'Ville ouverte, planques et usines à cash', url: BASE + 'fete-de-poche/gtc/', path: '/fete-de-poche/gtc/',
      icon: I('#FF3D7F', '<path d="M8 38V22h7v16M17 38V12h9v26M28 38V18h8v20M37 38V26h4v12" fill="#2A1B5C" stroke="#1E1A3A" stroke-width="1.8"/><path d="M20 16h3M20 21h3M20 26h3M31 22h2M31 27h2" stroke="#FFD23F" stroke-width="1.8"/><rect x="9" y="31" width="20" height="10" rx="2" fill="#2EE6A8" stroke="#1E1A3A" stroke-width="2"/><circle cx="19" cy="36" r="2.6" fill="none" stroke="#1E1A3A" stroke-width="1.6"/>') },
    { id: 'portes', name: 'Mille Portes', tag: 'Un manoir qui change chaque jour', url: BASE + 'fete-de-poche/portes/', path: '/fete-de-poche/portes/',
      icon: I('#1F2E5C', '<path d="M15 39V20a9 9 0 0 1 18 0v19z" fill="#C8963E" stroke="#1E1A3A" stroke-width="2.4"/><path d="M19 39V21a5 5 0 0 1 10 0v18z" fill="#3A2A1A"/><circle cx="26.5" cy="30" r="1.8" fill="#FFD23F"/><path d="M11 39h26" stroke="#1E1A3A" stroke-width="2.6"/><circle cx="36" cy="11" r="2" fill="#FFF4E0"/>') }
  ];
  var KEY = 'hub.progress.';
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function current() {
    var s = document.currentScript || document.querySelector('script[src*="hub.js"]');
    var forced = s && s.getAttribute('data-game');
    if (forced) return forced;
    var p = decodeURIComponent(location.pathname).toLowerCase();
    if (p.indexOf('/carre/') >= 0) return 'carre';
    if (p.indexOf('/portes/') >= 0) return 'portes';
    if (p.indexOf('/gtc/') >= 0) return 'beton';
    if (p.indexOf('forge') >= 0) return 'forge';
    return 'fete';
  }
  var CUR = current();
  /* Servi depuis le site Fête de poche (en ligne ou en local) : liens relatifs vers ses propres jeux. */
  (function () {
    var s = document.currentScript, src = s && s.src || '';
    var m = src.match(/^(.*\/)hub\/hub\.js(\?.*)?$/);
    if (!m || location.protocol === 'file:') return;
    GAMES.forEach(function (g) { if (g.id !== 'forge') g.url = m[1] + g.url.replace(BASE + 'fete-de-poche/', ''); });
  })();

  var css = '' +
    '.hubx{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#FFF8EC;width:100%;max-width:520px;margin:10px auto 0;text-align:left;box-sizing:border-box}' +
    '.hubx *{box-sizing:border-box}' +
    '.hubx-btn{appearance:none;display:flex;align-items:center;gap:10px;width:100%;min-height:52px;padding:7px 14px 7px 10px;border-radius:16px;border:2px solid rgba(255,248,236,.5);background:rgba(20,16,40,.55);color:inherit;font:700 15px/1 inherit;font-family:inherit;cursor:pointer;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);transition:background .15s,transform .08s}' +
    '.hubx-btn:hover{background:rgba(20,16,40,.72)}.hubx-btn:active{transform:translateY(2px)}' +
    '.hubx-btn b{flex:1;text-align:left;letter-spacing:.02em}' +
    '.hubx-minis{display:flex}.hubx-minis span{width:30px;height:30px;margin-left:-6px;filter:drop-shadow(0 2px 0 rgba(0,0,0,.3))}.hubx-minis span:first-child{margin-left:0}' +
    '.hubx svg{width:100%;height:100%;display:block}' +
    '.hubx .hubx-chev{width:14px;height:14px;flex:none;transition:transform .25s}.hubx.open .hubx-chev{transform:rotate(180deg)}' +
    '.hubx-list{display:grid;grid-template-rows:0fr;transition:grid-template-rows .28s ease}.hubx.open .hubx-list{grid-template-rows:1fr}' +
    '.hubx-in{overflow:hidden}.hubx-pad{padding-top:8px;display:flex;flex-direction:column;gap:7px}' +
    '.hubx-item{display:flex;align-items:center;gap:12px;padding:9px 12px 9px 9px;border-radius:14px;background:rgba(20,16,40,.62);border:2px solid rgba(255,248,236,.18);color:inherit;text-decoration:none;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);transition:transform .12s,border-color .15s}' +
    '.hubx-item:hover{border-color:rgba(255,248,236,.6);transform:translateX(3px)}' +
    '.hubx-item .hubx-ic{width:46px;height:46px;flex:none}' +
    '.hubx-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.hubx-txt b{font-size:15px}.hubx-txt small{font-size:12.5px;opacity:.78}' +
    '.hubx-txt em{font-style:normal;font-size:12px;font-weight:700;color:#FFD23F}' +
    '.hubx-go{font-weight:800;font-size:13px;padding:6px 10px;border-radius:99px;background:#FFF8EC;color:#1E1A3A;white-space:nowrap}' +
    '.hubx-item.here{opacity:.7;pointer-events:none}.hubx-item.here .hubx-go{background:transparent;color:#FFF8EC;border:1.5px solid rgba(255,248,236,.5)}' +
    '.hubx-float{position:fixed;z-index:2147483000;top:calc(10px + env(safe-area-inset-top,0px));width:min(340px,calc(100vw - 20px));margin:0}' +
    '.hubx-float.l{left:calc(10px + env(safe-area-inset-left,0px))}.hubx-float.r{right:calc(10px + env(safe-area-inset-right,0px))}' +
    '.hubx-float:not(.open) .hubx-btn{width:auto;margin-left:auto}.hubx-float.l:not(.open) .hubx-btn{margin-left:0}' +
    '.hubx-float[hidden]{display:none}';
  function injectCss() {
    if (document.getElementById('hubx-css')) return;
    var st = document.createElement('style'); st.id = 'hubx-css'; st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function items() {
    return GAMES.map(function (g) {
      var here = g.id === CUR, prog = store(KEY + g.id);
      return '<a class="hubx-item' + (here ? ' here' : '') + '" href="' + g.url + '"' + (here ? ' aria-current="page"' : '') + '>' +
        '<span class="hubx-ic">' + g.icon + '</span><span class="hubx-txt"><b>' + esc(g.name) + '</b><small>' + esc(g.tag) + '</small>' +
        (prog ? '<em>' + esc(prog) + '</em>' : '') + '</span><span class="hubx-go">' + (here ? 'Tu es ici' : 'Jouer ›') + '</span></a>';
    }).join('');
  }
  function build(el) {
    if (el.__hub) return; el.__hub = 1;
    injectCss();
    el.classList.add('hubx');
    el.innerHTML = '<button type="button" class="hubx-btn" aria-expanded="false">' +
      '<span class="hubx-minis">' + GAMES.map(function (g) { return '<span>' + g.icon + '</span>'; }).join('') + '</span>' +
      '<b>Mes jeux</b><svg class="hubx-chev" viewBox="0 0 14 14"><path d="M2 5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>' +
      '<div class="hubx-list"><div class="hubx-in"><div class="hubx-pad"></div></div></div>';
    var btn = el.querySelector('.hubx-btn'), pad = el.querySelector('.hubx-pad');
    function set(open) {
      if (open) pad.innerHTML = items();
      el.classList.toggle('open', open); btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    btn.addEventListener('click', function (e) { e.stopPropagation(); set(!el.classList.contains('open')); });
    el.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    el.addEventListener('click', function (e) { e.stopPropagation(); });
    el.__set = set;
  }
  function scan(root) {
    (root || document).querySelectorAll && (root || document).querySelectorAll('[data-hub]').forEach(function (el) { build(el); });
  }
  function closeAll() {
    document.querySelectorAll('.hubx.open').forEach(function (el) { el.__set && el.__set(false); });
  }
  function start() {
    document.addEventListener('pointerdown', closeAll);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeAll(); });
    scan();
    if (window.MutationObserver) new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) if (ms[i].addedNodes.length) { scan(); return; }
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.Hub = {
    games: GAMES, current: CUR,
    progress: function (id, text) { store(KEY + id, String(text || '').slice(0, 60)); },
    mount: function (el) { build(el); },
    float: function (o) {
      o = o || {};
      var go = function () {
        var el = document.createElement('div');
        el.className = 'hubx-float ' + (o.side === 'left' ? 'l' : 'r');
        document.body.appendChild(el); build(el);
        var tick = function () {
          var show = !o.when || !!o.when();
          if (el.hidden === show) { el.hidden = !show; if (!show && el.__set) el.__set(false); }
        };
        tick(); setInterval(tick, 400);
      };
      if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
    }
  };
})();
