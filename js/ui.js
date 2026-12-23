/* Forge & Monster's — interface : console, fiches, écrans */
const $ = id => document.getElementById(id);
let TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const setT = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
const setH = (e, h) => { if (e._h !== h) { e._h = h; e.innerHTML = h; hydrate(e); } };
const S = (d, w = 2.2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const IC = {
  pause: S('<path d="M8 5v14M16 5v14"/>', 3.4), bolt: S('<path d="M13 3 6 13.5h5L10 21l8-11h-5.5z" fill="currentColor"/>', 1.4), alert: S('<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.4M12 17v.1"/>'), close: S('<path d="M6 6l12 12M18 6 6 18"/>', 2.8),
  undo: S('<path d="M8 5 4 9l4 4"/><path d="M4 9h9.5a5.5 5.5 0 0 1 0 11H9"/>'), target: S('<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'), chart: S('<path d="M5 20v-7M12 20V5M19 20v-10"/>', 3.4), flask: S('<path d="M9.5 3h5M10.5 3v6L5 19a1.4 1.4 0 0 0 1.2 2h11.6A1.4 1.4 0 0 0 19 19L13.5 9V3M7.5 15h9"/>'),
  wrench: S('<path d="M14.5 6.5a4.3 4.3 0 0 1 5.6-1L17 8.6l.4 2 2 .4 1.9-2.3a4.5 4.5 0 0 1-6 5.3L9 20.2a2 2 0 0 1-3-3L12.3 11a4.4 4.4 0 0 1 2.2-4.5z"/>'), trash: S('<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10.5 11v5M13.5 11v5"/>'), rot: S('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L20 9.4"/><path d="M20 4v5.4h-5.4"/>'), check: S('<path d="M4.5 12.5 10 18 20 6.5"/>', 3.2),
  sun: S('<circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"/>'), moon: S('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" fill="currentColor"/>', 1.4),
  rain: S('<path d="M7 14.5a4 4 0 0 1 .3-8 5.3 5.3 0 0 1 10-.2A4.2 4.2 0 0 1 17 14.5zM8 18l-1 3M12.5 18l-1 3M17 18l-1 3"/>'), storm: S('<path d="M7 13.5a4 4 0 0 1 .3-8 5.3 5.3 0 0 1 10-.2 4.2 4.2 0 0 1-.3 8.2"/><path d="M13 11l-3 5h4l-2.5 5"/>'), snow: S('<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/>'), wind: S('<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h6"/>'), fog: S('<path d="M4 7h16M7 12h13M4 17h13"/>'), star: S('<path d="M12 3l2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3z" fill="currentColor"/>', 1.4), pin: S('<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.3"/>'), flag: S('<path d="M5 21V4h13l-3 4.5 3 4.5H5"/>'), hand: S('<path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5M14 10.5V5.5a1.5 1.5 0 0 1 3 0V13M8 12V9.5a1.5 1.5 0 0 0-3 0V14a7 7 0 0 0 7 7h1a6 6 0 0 0 6-6v-4a1.5 1.5 0 0 0-3 0"/>'), gear: S('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>')
};
IC.users = S('<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2"/><circle cx="17" cy="9" r="2.4"/><path d="M16.4 13.9c2.4.1 4.1 1.7 4.6 4.6"/>');
IC.share = S('<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v7.5h14V12"/>');
const WIC = { clair: 'sun', pluie: 'rain', orage: 'storm', sable: 'wind', canicule: 'sun', neige: 'snow', blizzard: 'snow', cendres: 'fog', braises: 'star', acide: 'rain', brume: 'fog', spores: 'star', aurore: 'star', meteores: 'star', solaire: 'wind', courant: 'wind', neon: 'rain' };
function hydrate(r) { for (const e of r.querySelectorAll('i[data-i]')) if (e._i !== e.dataset.i) { e._i = e.dataset.i; e.innerHTML = IC[e.dataset.i]; } for (const e of r.querySelectorAll('.it[data-n]')) if (!e.style.backgroundImage) e.style.backgroundImage = `url(${itemURL(+e.dataset.n)})`; for (const e of r.querySelectorAll('img[data-b]')) if (!e.src) e.src = buildURL(e.dataset.b); for (const e of r.querySelectorAll('img[data-f]')) if (!e.src) e.src = foeSpr(...e.dataset.f.split(','), 0).c.toDataURL(); }
const URLS = {};
const itemURL = i => URLS['i' + i] ||= (() => { const c = mkCanvas(72, 72), g = c.getContext('2d'); g.translate(36, 36); drawItem(g, i, 31); return c.toDataURL(); })();
const buildURL = k => URLS['b' + k] ||= (() => { const c = mkCanvas(132, 132), g = c.getContext('2d'), s = B[k].s, z = 132 / (s + .3), b = { k, s, lv: 1, d: 0, out: 11, f: -1, ore: 0, a: .5 }; g.translate(.1 * z, .08 * z); if (k === 'belt') { g.drawImage(beltSpr(0, 2).c, 0, 0, z, z); g.drawImage(itemSpr(PLA).c, .25 * z, .25 * z, .5 * z, .5 * z); } else { const q = buildSpr(b); g.drawImage(q.c, -q.pad * z, -q.pad * z, q.w * z, q.h * z); if (B[k].dmg) { const p = PARTS[k](); g.save(); g.translate(z / 2, z * .5); g.rotate(-.7); if (k === 'tesla') g.drawImage(p.c, -z / 2, -z / 2, z, z); else g.drawImage(p.c, -z * .5, -z * .4, z * 1.4, z * .8); g.restore(); } liveParts(g, b, 0, 0, z, .5, 1); } return c.toDataURL(); })();
const itH = i => `<span class="it" data-n="${i}"></span>`;
const costH = (c, big) => Object.keys(c).map(i => `<u class="${W.inv[i] < c[i] ? 'no' : ''}">${itH(i)}${c[i]}</u>`).join('');

const UI = {
  tool: null, rot: 0, cat: 'pro', sel: null, plan: null, ghost: null, erase: null, view: false, hint: null, sheet: null, screen: 'home',
  reset() { Object.assign(this, { tool: null, sel: null, plan: null, ghost: null, erase: null, view: false, hint: null, cat: 'pro' }); closeSheet(); $('bView').classList.remove('on'); $('coach').hidden = true; for (const e of document.querySelectorAll('.glow')) e.classList.remove('glow'); trayKey = ''; }
};
function toast(t, k = '') { const e = document.createElement('div'); e.className = k; e.textContent = t; const b = $('toasts'); if ([...b.children].some(c => c.textContent === t)) return; b.append(e); while (b.children.length > 2) b.firstChild.remove(); setTimeout(() => e.remove(), k === 'warn' ? 2200 : 3400); }

/* ---------- console ---------- */
let trayKey = '';
function drawTray() {
  const list = Object.keys(B).filter(k => !B[k].hid && B[k].cat === UI.cat && unlocked(k)), key = UI.cat + list.join() + UI.tool + W.stage + (TOUCH ? 1 : 0);
  if (key !== trayKey) {
    trayKey = key; const x = $('tray').scrollLeft;
    $('tabs').innerHTML = CATS.map(([c, n]) => `<button data-a="cat" data-v="${c}" class="${UI.cat === c && UI.tool !== 'erase' ? 'on' : ''}">${n}</button>`).join('') + `<button class="del ${UI.tool === 'erase' ? 'on' : ''}" data-a="erase" aria-label="Démolir"><i data-i="trash"></i></button>`;
    $('tray').innerHTML = list.map((k, i) => `<button class="card ${UI.tool === k ? 'on' : ''}" data-a="tool" data-k="${k}" data-v="${k}"><kbd>${i + 1}</kbd><img data-b="${k}" alt=""><span>${B[k].n}</span><small>${costH(costOf(k))}</small></button>`).join(''); hydrate($('console')); $('tray').scrollLeft = x; layout();
  }
  for (const e of $('tray').children) { const c = costOf(e.dataset.k), p = canPay(c); e.classList.toggle('poor', !p); const us = e.querySelectorAll('small u'); Object.keys(c).forEach((i, n) => us[n]?.classList.toggle('no', W.inv[i] < c[i])); }
}
function setTool(t) { UI.tool = UI.tool === t ? null : t; UI.plan = UI.ghost = UI.erase = null; UI.sel = null; closeSheet(); if (UI.tool && B[UI.tool]) UI.cat = B[UI.tool].cat; tip(); drawTray(); sfx('tap'); }
const tipH0 = () => { const e = $('tip'); document.documentElement.style.setProperty('--tip', (e.firstElementChild ? e.offsetHeight + 10 : 0) + 'px'); }; /* la manette remonte au-dessus de l'aide de l'outil */
function tip() { tip0(); tipH0(); }
function tip0() {
  const t = UI.tool, e = $('tip'); if (!t || W.lesson) { e.innerHTML = t && (t === 'split' || t === 'sort') ? tipH(t, 1) : ''; hydrate(e); e._h = ''; return; } e._h = ''; e.innerHTML = tipH(t); hydrate(e);
}
function tipH(t, mini) { const er = t === 'erase', D = B[t], rot = !er && D.dir; const use = er ? (TOUCH ? 'Touche ou glisse sur ce que tu veux retirer. Tout est remboursé.' : 'Clique ou glisse sur ce que tu veux retirer. Tout est remboursé.') : D.d; if (mini) return `<div style="width:max-content"><div>Sens</div><button class="ic" data-a="rot" aria-label="Tourner"><i data-i="rot"></i></button></div>`; return `<div><div><b>${er ? 'Démolir' : D.n}</b>${use}</div>${rot ? '<button class="ic" data-a="rot" aria-label="Tourner"><i data-i="rot"></i></button>' : ''}<button class="ic" data-a="untool" aria-label="Terminer"><i data-i="check"></i></button></div>`; }
function layout() { const c = $('console'), h = c.hidden ? 0 : c.offsetHeight; document.documentElement.style.setProperty('--con', h + 'px'); V.bot = h; V.top = $('hud').hidden ? 0 : W?.lesson ? 176 : Math.min(150, $('hud').offsetHeight + 6); }

/* ---------- bandeau ---------- */
let hudT = 0;
function drawHud() {
  if (!W) return; setT('clock', fmtT(W.t)); const bio = BIOMES[W.biome]; setT('wname', W.lesson ? 'Académie' : (W.run.mode === 'exp' ? 'Monde ' + W.run.lvl + ', ' : W.run.mode === 'daily' ? 'Défi du jour, ' : W.run.mode === 'coop' ? 'Coop, ' : '') + bio.n);
  coopHud();
  setT('pow', W.sat < .985 ? Math.round(W.sat * 100) + ' %' : Math.max(0, Math.floor(W.pgen - W.puse)) + ''); $('powChip').classList.toggle('bad', W.sat < .95);
  const wi = W.we === 'clair' && W.day < .25 ? 'moon' : WIC[W.we] || 'sun'; if ($('weI').dataset.i !== wi) { $('weI').dataset.i = wi; hydrate($('weChip')); }
  $('waChip').hidden = W.noWaves || W.nextWave > 1e6; setT('wave', W.launch > 0 ? Math.ceil(W.launch) + ' s' : W.foes.length ? W.foes.length + '' : fmtT(W.nextWave)); $('waChip').classList.toggle('bad', W.foes.length > 0 || W.nextWave < 10);
  const sg = $('stage'), need = stageNeed(), les = W.lesson; sg.hidden = les && !les.need; if (!sg.hidden) {
    if (W.launch > 0) { setT('stName', `Portail en charge : tiens ${Math.ceil(W.launch)} s`); setH($('stNeed'), `<div class="need"><u style="width:120px"><s style="width:${(1 - W.launch / (les ? 12 : LAUNCH_T)) * 100}%"></s></u></div>`); $('stGo').hidden = true; }
    else if (W.free) { setT('stName', 'Portail ouvert, mode libre'); setH($('stNeed'), ''); $('stGo').hidden = false; setT('stGo', 'Partir'); }
    else { const n = les ? les.need.length : STAGES.length; setT('stName', `Étage ${W.stage + 1} sur ${n}`); setH($('stNeed'), Object.keys(need).map(i => { const h = Math.min(W.inv[i], need[i]); return `<div class="need ${h >= need[i] ? 'ok' : ''}">${itH(i)}${h}/${need[i]}<u><s style="width:${h / need[i] * 100}%"></s></u></div>`; }).join('')); $('stGo').hidden = !stageReady(); setT('stGo', 'Assembler'); }
  }
  const v = $('inv'), show = W.inv.map((n, i) => n > 0 || W.made[i] > 0 || i === FER ? i : -1).filter(i => i >= 0); if (v._k !== show.join()) { v._k = show.join(); v.innerHTML = show.map(i => `<span>${itH(i)}<b></b></span>`).join(''); hydrate(v); } show.forEach((i, n) => { const e = v.children[n].lastChild, t = W.inv[i] > 9999 ? (W.inv[i] / 1000).toFixed(1).replace('.', ',') + 'k' : W.inv[i] + ''; if (e.textContent !== t) e.textContent = t; });
  const pl = W.player, ph = $('php'); ph.hidden = !pl || !!W.lesson; if (pl) { const r = pl.hp / pl.hpMax; ph.firstChild.style.width = (r * 100).toFixed(1) + '%'; ph.classList.toggle('l', r < .35); }
  const dn = !!(pl && pl.dead); if ($('down').hidden === dn) { $('down').hidden = !dn; document.body.classList.toggle('dead', dn); } if (dn) setT('downT', Math.max(1, Math.ceil(pl.respawn)) + '');
  $('bCraft').hidden = !pl || !!les; if (pl) { const n = pl.cq.length; $('nCraft').hidden = !n; setT('nCraft', n + ''); }
  const g = W.ghosts.filter(q => !at(q.x, q.y)).length; $('bGhost').hidden = !g; setT('nGhost', g + ''); $('bTech').hidden = !!les; drawTray(); if (UI.sheet) liveSheet();
}
function onStage(n) { trayKey = ''; if (W.lesson) return; if (n >= STAGES.length) { toast('Le portail se charge. Défends le noyau !', 'warn'); centerOn(W.core.x + 2, W.core.y + 2); } else toast(`Étage ${n} construit. ${STAGES[n - 1].gives}.`, 'good'); }

/* ---------- fiches ---------- */
function openSheet(k) { UI.sheet = k; const e = $('sheet'); e.hidden = false; e.scrollTop = 0; sheetKey = ''; liveSheet(); }
function closeSheet() { UI.sheet = null; UI.sel = null; $('sheet').hidden = true; }
let sheetKey = '';
const headH = (img, t, s) => `<header>${img ? `<img data-b="${img}" alt="">` : ''}<div><h2>${t}</h2>${s ? `<span class="sub" id="shSub">${s}</span>` : ''}</div><button class="ic" data-a="closeSheet" aria-label="Fermer"><i data-i="close"></i></button></header>`;
function liveX(b) {
  const net = b.np ? 'Hors réseau : rapproche un poteau électrique relié au noyau. ' : '';
  if (b.k === 'arm') return net + (b.h >= 0 ? `Tient : ${ITEMS[b.h].n.toLowerCase()}.` : b.st === 1 && !b.np ? 'Attend une ressource derrière lui.' : 'En marche.');
  if (b.k === 'chest') { const c = (b.c || []).map((n, i) => n > 0 ? `${n} ${ITEMS[i].p}` : '').filter(Boolean); return `${b.n || 0} sur ${B.chest.cap}${c.length ? ' : ' + c.join(', ') : ', vide'}. Touche-le avec le personnage pour tout verser au noyau.`; }
  if (b.k === 'gun') return `Munitions : ${b.am || 0}. ${b.am > 0 ? 'Tir normal.' : 'À sec, elle tire trois fois moins vite.'} Réserve au noyau : ${W.inv[MUN]}.`;
  if (b.k === 'pole') return b.net ? 'Relié au réseau.' : 'Pas relié : place-le à 8 cases ou moins du noyau ou d’un poteau relié.';
  return net || 'Alimenté.';
}
const STT = b => b.k === 'core' ? '' : b.np ? 'Hors réseau : pose un poteau électrique' : b.st === 1 ? `Attend : ${ITEMS[b.miss]?.p || ''}` : b.st === 2 ? noOut(b) ? 'Sortie reliée à rien' : 'Sortie pleine' : b.st === 3 ? 'Manque d’énergie' : 'En marche';
function liveSheet() {
  const e = $('sheet'), k = UI.sheet;
  if (k === 'b') {
    const b = UI.sel; if (!b || b.dead) return closeSheet(); const D = B[b.k], up = D.cat && !BELTLIKE[b.k] && b.k !== 'unload' && !W.lesson?.noUp && b.lv < 3, uc = up ? upCost(b) : {}, key = [b.id, b.lv, b.f, b.rv, b.out, up && canPay(uc)].join();
    if (key !== sheetKey) {
      sheetKey = key; let h = headH(b.k, D.n + (b.lv > 1 ? ` niv. ${b.lv}` : ''), D.d);
      if (b.in || b.k === 'drill' || b.k === 'gener') h += `<div class="key" style="justify-content:space-between"><span id="shSt"></span><b id="shEf"></b></div><div class="meter" id="shM"><s></s></div><p class="sub" id="shIn"></p>`;
      if (b.k === 'unload' || b.k === 'sort') h += `<p>${b.k === 'sort' ? 'Ressource qui va tout droit' : 'Ressource à sortir'}</p><div class="pick">${ITEMS.map((_, i) => `<button data-a="filter" data-v="${i}" class="${b.f === i ? 'on' : ''}" aria-label="${ITEMS[i].n}">${itH(i)}</button>`).join('')}</div>`;
      if (b.k === 'arm') h += `<p>Ne prendre que</p><div class="pick">${ITEMS.map((_, i) => `<button data-a="filter" data-v="${i}" class="${b.f === i ? 'on' : ''}" aria-label="${ITEMS[i].n}">${itH(i)}</button>`).join('')}</div><p class="sub">${b.f < 0 ? 'Aucun choix : il prend tout ce que la destination accepte.' : 'Touche à nouveau la ressource pour tout reprendre.'}</p>`;
      if (b.k === 'arm' || b.k === 'chest' || b.k === 'gun' || b.k === 'pole' || ((D.pw || D.gen) && !b.in && b.k !== 'drill' && b.k !== 'gener')) h += `<p class="sub" id="shX"></p>`;
      if (b.k === 'unload') h += `<p>Garder en réserve dans le noyau</p><div class="pick">${[0, 25, 100].map(v => `<button class="w ${b.rv === v ? 'on' : ''}" data-a="reserve" data-v="${v}">${v || 'Rien'}</button>`).join('')}</div>`;
      if (b.k === 'split' || b.k === 'sort') h += `<p>Sorties ouvertes</p><div class="pick">${[[3, 'Gauche'], [0, 'Devant'], [1, 'Droite']].map(([r, n]) => { const d = (b.d + r) % 4; return `<button class="w ${b.out >> d & 1 ? 'on' : ''}" data-a="outd" data-v="${d}">${n}</button>`; }).join('')}</div>`;
      if (b.k === 'core') h += `<div class="meter" id="shM"><s></s></div><p class="sub" id="shIn"></p>`; if (D.rng) h += `<p class="sub" id="shIn"></p>`;
      h += '<div class="btns">'; if (up) h += `<button class="sec" data-a="up" ${canPay(uc) ? '' : 'disabled'}>Améliorer, niv. ${b.lv + 1}<small class="cost">${costH(uc)}</small></button>`; if (D.dir) h += `<button class="sec" data-a="turnSel">Tourner</button>`; if (b.k !== 'core' && !b.lock) h += `<button class="sec" data-a="sellSel">Démolir</button>`; h += '</div>'; e.innerHTML = h; hydrate(e);
    }
    const st = $('shSt'); if (st) { setT('shSt', STT(b)); setT('shEf', Math.round(b.ef * 100) + ' %'); const m = $('shM'); m.className = 'meter ' + (b.ef > .84 ? '' : b.ef > .45 ? 'm' : 'l'); m.firstChild.style.width = b.ef * 100 + '%'; let t = ''; if (b.k === 'drill') t = `${ITEMS[b.ore].n} : ${(drillRate(b) * 60 * (b.np ? 0 : W.sat)).toFixed(0)} par minute, ${b.cnt} case${b.cnt > 1 ? 's' : ''} sur 4`; else if (b.in) { const r = D.r, sp = W.m.mach * lvlK(b) / r.t * 60; t = `À plein régime, chaque minute : ${r.in.map(([i, n]) => `${(n * sp).toFixed(0)} ${ITEMS[i].p}`).join(' et ')} donnent ${sp.toFixed(0)} ${ITEMS[r.out].p}.`; } else t = `Réserve : ${b.fuel} carbone.`; setT('shIn', t); }
    if ($('shX')) setT('shX', liveX(b));
    if (b.k === 'core') { $('shM').firstChild.style.width = b.hp / b.mhp * 100 + '%'; setT('shIn', `Solidité : ${Math.ceil(b.hp)} sur ${Math.round(b.mhp)}`); }
    if (D.rng && $('shIn')) setT('shIn', D.dmg ? `Dégâts par seconde : ${(D.dmg * W.m.dmg * (1 + (b.lv - 1) * .7) / D.cd * (W.m[b.k] || 1)).toFixed(0)}. Portée : ${(D.rng * W.m.range * (1 + (b.lv - 1) * .1)).toFixed(1).replace('.', ',')} cases.` : `Rayon : ${D.rng} cases.`);
  } else if (k === 'stats') {
    if (W.lesson) W.lesson.seen = 1; const di = diagnose(), rows = ITEMS.map((_, i) => [i, rate(W.pb, i), rate(W.cb, i)]).filter(r => r[1] > .5 || r[2] > .5), mx = Math.max(30, ...rows.map(r => Math.max(r[1], r[2])));
    if (!sheetKey) { sheetKey = 's'; e.innerHTML = headH('', 'Analyse', 'Débits par minute, mesurés sur 30 secondes') + '<div class="diag" id="dg"></div><div id="pwr"></div><p style="margin-top:12px" class="key"><span><s></s>Produit</span><span><s class="r"></s>Consommé</span></p><div class="flow" id="fl"></div>'; hydrate(e); }
    setH($('dg'), di.length ? di.slice(0, 4).map((d, i) => `<button data-a="goto" data-v="${i}">${esc(d.t)}<small>${esc(d.f)}</small></button>`).join('') : W.list.some(b => b.in) ? '<div class="good">Aucun goulot. Tes machines tournent bien.<small>Pour aller plus vite, ajoute des machines ou améliore-les.</small></div>' : '<div>Pas encore de machine à analyser.<small>Pose une fonderie et relie-la.</small></div>'); UI.diag = di;
    setH($('pwr'), `<div class="key" style="justify-content:space-between"><b>Énergie</b><span>${Math.round(W.puse)} utilisée sur ${Math.round(W.pgen)}</span></div><div class="meter ${W.sat < .95 ? 'l' : W.puse / W.pgen > .85 ? 'm' : ''}"><s style="width:${Math.min(100, W.puse / W.pgen * 100).toFixed(0)}%"></s></div>`);
    setH($('fl'), rows.map(([i, p, c]) => `${itH(i)}<div class="bars"><s style="width:${(p / mx * 100).toFixed(0)}%"></s><s style="width:${(c / mx * 100).toFixed(0)}%"></s></div><span>${p.toFixed(0)} / ${c.toFixed(0)}</span>`).join(''));
  } else if (k === 'craft') {
    const p = W.player; if (!p) return closeSheet(); const ks = Object.keys(HAND).map(Number), rec = i => B[Object.keys(B).find(q => B[q].r?.out === i)], key = 'c' + ks.map(i => { const D = rec(i); const c = {}; for (const [j, n] of D.r.in) c[j] = n; return canPay(c) + '' + (W.lesson || unlocked(Object.keys(B).find(q => B[q] === D))); }).join() + p.dead;
    if (key !== sheetKey) { sheetKey = key; e.innerHTML = headH('', 'Fabriquer à la main', 'Plus lent qu’une machine, pratique au démarrage. Le résultat va au noyau.') + `<div class="craft">${ks.map(i => { const D = rec(i), c = {}; for (const [j, n] of D.r.in) c[j] = n; const kk = Object.keys(B).find(q => B[q] === D), ok = W.lesson || unlocked(kk); return `<button class="sec" data-a="craft" data-v="${i}" ${ok && canPay(c) && !p.dead ? '' : 'disabled'}>${itH(i)}<span><b>${ITEMS[i].n}</b><small>${ok ? HAND[i].toString().replace('.', ',') + ' s, ou ' + D.n.toLowerCase() : 'Se débloque avec : ' + D.n.toLowerCase()}</small></span><span class="cost">${costH(c)}</span></button>`; }).join('')}</div><p>File d’attente</p><div class="queue" id="cq"></div>`; hydrate(e); }
    setH($('cq'), p.cq.length ? p.cq.map(q => itH(q.i)).join('') + `<span class="sub">${Math.ceil(p.cq.reduce((a, q) => a + q.t, 0))} s</span>` : '<span class="sub">Vide</span>');
  } else if (k === 'tech') {
    const key = 't' + Object.keys(TECH).map(t => W.tech[t] + '' + canPay(techCost(t))).join(); if (key !== sheetKey) { const y = e.scrollTop; sheetKey = key; e.innerHTML = headH('', 'Recherche', 'Niveaux sans limite, valables sur ce monde') + `<div class="tech">${Object.keys(TECH).map(t => { const T = TECH[t], c = techCost(t); return `<button class="sec" data-a="research" data-v="${t}" ${canPay(c) ? '' : 'disabled'}><b>${T.n}</b><span class="lv">niv. ${W.tech[t]}</span><em>+${Math.round(T.v * 100)} % ${T.e}</em><span class="cost">${costH(c)}</span></button>`; }).join('')}</div>`; hydrate(e); e.scrollTop = y; }
  }
}

/* ---------- écrans ---------- */
const MED = [['Platine', .62], ['Or', .9], ['Argent', 1.4], ['Bronze', 1e9]];
const parT = l => 780 * (1 + .1 * (l - 1)); /* temps de référence en secondes */
const medal = (t, l) => MED.findIndex(m => t <= parT(l) * m[1]);
const btn = (a, t, s = '', c = 'ply', v = '') => `<button class="${c}" data-a="${a}" data-v="${v}">${t}${s ? `<small>${s}</small>` : ''}</button>`;
let posterBio = 'plaines', posterO = {};
function showScreen(n, d = {}) {
  UI.screen = n; UI.sd = d; $('down').hidden = true; document.body.classList.remove('dead'); const p = $('panel'); $('screen').hidden = false; closeSheet(); p.scrollTop = 0; $('poster').hidden = false; for (const id of ['hud', 'console', 'side', 'coach']) if (n !== 'pause') $(id).hidden = true;
  if (W && n !== 'home') posterBio = W.biome; posterO = { power: .55 }; document.documentElement.style.setProperty('--acc', BIOMES[posterBio].acc);
  p.innerHTML = SCR[n](d); hydrate(p); posterDraw(0, true);
}
function hideScreen() { UI.screen = null; $('screen').hidden = true; for (const id of ['hud', 'console', 'side']) $(id).hidden = false; $('coach').hidden = !W.lesson; document.documentElement.style.setProperty('--acc', BIOMES[W.biome].acc); drawHud(); layout(); }
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const SCR = {
  home() {
    const s = P.save, o = P.side, nx = P.pend, done = LESSONS.filter(l => P.lessons[l.id]).length, bw = P.best[1], neuf = !done && !P.wins && !s, big = s || nx || neuf;
    return `<h1>Forge &amp;<br>Monster's</h1><p class="lead">Construis ton usine, ouvre le portail, recommence plus vite.</p><div class="grow"></div><div class="menu">
    ${s ? btn('resume', 'Reprendre', `Monde ${s.run.lvl}, ${BIOMES[s.biome]?.n || ''}, ${fmtT(s.t)}`, 'go wide') : nx ? btn('pend', `Partir vers le monde ${nx.run.lvl + 1}`, 'Ton bonus t’attend', 'go wide') : neuf ? btn('lesson', 'Apprendre à jouer', 'Six parties courtes, on commence par la première', 'go wide', 0) : ''}${o ? btn('resumeSide', o.run.mode === 'daily' ? 'Reprendre le défi' : 'Reprendre le monde choisi', `${BIOMES[o.biome]?.n || ''}, ${fmtT(o.t)}`, 'ply wide') : ''}
    ${btn('newExp', 'Nouvelle expédition', s || nx ? 'Remplace l’expédition en cours' : bw ? 'Record du premier monde : ' + fmtT(bw) : 'Des mondes au hasard, à l’infini', big ? 'ply wide' : 'go wide')}
    ${btn('coop', 'Coop en ligne', 'De 2 à 4 joueurs, chacun sur son appareil', 'ply wide')}
    ${btn('academy', 'Académie', `${done} leçon${done > 1 ? 's' : ''} sur ${LESSONS.length}`)}${btn('daily', 'Défi du jour', P.daily[today()] ? 'Ton temps : ' + fmtT(P.daily[today()]) : 'Un monde, un chrono')}${btn('custom', 'Monde choisi', 'Biome et graine')}${btn('records', 'Records', `${P.wins} portail${P.wins > 1 ? 's' : ''} ouvert${P.wins > 1 ? 's' : ''}`)}${btn('settings', 'Réglages et aide', '', 'ply wide')}</div><div data-hub></div>`;
  },
  academy: () => `<div class="grow"></div><div class="pan"><h2>Académie</h2><p class="sub">Six parties courtes pour prendre l’usine en main, de la première foreuse au portail.</p><div class="less">${LESSONS.map((l, i) => `<button class="ply" data-a="lesson" data-v="${i}"><span class="big">${i + 1}</span><span>${l.n}<small>${l.d}</small></span>${P.lessons[l.id] ? '<i data-i="check"></i>' : '<i></i>'}</button>`).join('')}</div><div class="btns">${btn('home', 'Retour', '', 'sec')}</div></div>`,
  lessonDone: ({ i, t }) => `<h1 class="w">Leçon ${i + 1} réussie</h1><p class="lead">${LESSONS[i].n}, en ${fmtT(t)}.</p><div class="grow"></div><div class="menu">${i + 1 < LESSONS.length ? btn('lesson', 'Leçon suivante', LESSONS[i + 1].n + ' : ' + LESSONS[i + 1].d.toLowerCase(), 'go wide', i + 1) : btn('newExp', 'Lancer une expédition', 'Tu as tout ce qu’il faut', 'go wide')}${btn('lesson', 'Rejouer', '', 'ply', i)}${btn('academy', 'Académie')}</div>`,
  intro() {
    const b = BIOMES[W.biome], L = W.run.lvl, F = [...new Set([b.foes.sw, b.foes.so, b.foes.ra, b.foes.fl, b.foes.ta])], n = W.nests.length, best = W.run.mode === 'daily' ? P.daily[today()] : P.best[L];
    return `<p class="lead" style="margin:0 0 4px">${W.run.mode === 'daily' ? 'Défi du jour' : W.run.mode === 'custom' ? 'Monde choisi' : 'Monde ' + L}</p><h1 class="w">${b.n}</h1><div class="grow" style="min-height:26vh"></div><div class="pan"><div class="facts"><div><i data-i="pin"></i><span><b>${SHAPES[W.shape]}.</b> ${b.md}</span></div><div><i data-i="${WIC[W.we]}"></i><span><b>${WEATHER[W.we].n}.</b> ${WEATHER[W.we].d}</span></div><div><i data-i="alert"></i><span><b>${b.era === 'arc' ? 'Ennemis archéologiques' : 'Ennemis futuristes'}</b>, ${n > 1 ? n + ' nids' : 'un nid'}. Première vague dans ${fmtT(W.nextWave)}.</span></div></div>
    <div class="foes">${F.map((f, i) => `<figure><img data-f="${f},${W.biome},1" alt="">${FOES[f]}</figure>`).join('')}</div><div class="medals">${MED.slice(0, 3).map(m => `<div><b>${fmtT(parT(L) * m[1])}</b>${m[0]}</div>`).join('')}<div><b>${best ? fmtT(best) : 'Aucun'}</b>Record</div></div><button class="go" data-a="land">Atterrir, lancer le chrono</button></div>`;
  },
  pause: () => COOP.on ? coopPauseH() : `<div class="grow"></div><div class="pan"><h2>Pause</h2><p class="sub">${W.lesson ? LESSONS[W.lesson.i].n : `${BIOMES[W.biome].n}, graine ${esc(W.run.seed)}`}. Chrono arrêté à ${fmtT(W.t)}.</p><button class="go" data-a="play">Continuer</button><div class="btns">${W.lesson ? btn('lesson', 'Recommencer', '', 'sec', W.lesson.i) : btn('retry', 'Recommencer ce monde', '', 'sec')}${btn('saveQuit', W.lesson ? 'Quitter la leçon' : 'Sauver et quitter', '', 'sec')}</div>${togs()}<div data-hub></div></div>`,
  win() {
    const L = W.run.lvl, t = W.t, m = medal(t, L), sp = W.splits || [], q = sp.map((v, i) => v - (sp[i - 1] || 0)), mx = Math.max(...q, 1), wk = q.indexOf(Math.max(...q)), exp = W.run.mode === 'exp';
    return `<h1 class="w">Portail ouvert</h1><p class="lead"><b class="huge">${fmtTd(t)}</b>${UI.sd.rec ? 'Nouveau record !' : UI.sd.best ? `Ton record est ${fmtT(UI.sd.best)}.` : ''}</p><div class="grow"></div><div class="pan"><div class="medals">${MED.map((x, i) => `<div class="${i === m ? 'got' : ''}"><b>${x[1] > 9 ? fmtT(t) : fmtT(parT(L) * x[1])}</b>${x[0]}</div>`).join('').replace(m < 3 ? new RegExp(`<div class=""><b>${fmtT(t)}</b>Bronze</div>`) : /$^/, '')}</div><div class="splits">${q.map((v, i) => `<div><span>${STAGES[i].n}</span><s style="width:${v / mx * 100}%"></s><span>${fmtT(v)}</span></div>`).join('')}</div><p class="sub">L’étage « ${STAGES[wk]?.n} » t’a pris le plus de temps : c’est là que tu peux gagner.</p>
    ${exp ? `<h2>Choisis un bonus</h2><div class="perks">${UI.sd.perks.map(k => `<button class="ply" data-a="perk" data-v="${k}">${PERKS[k].n}${W.run.perks[k] ? ` (déjà ${W.run.perks[k]})` : ''}<small>${PERKS[k].d}</small></button>`).join('')}</div>` : ''}<div class="btns">${exp ? '' : btn('retry', 'Rejouer ce monde', '', 'go')}${btn('stay', 'Rester et agrandir', '', 'sec')}${btn('home', 'Accueil', '', 'sec')}</div></div>`;
  },
  bonus: () => `<h1 class="w">Monde ${P.pend.run.lvl} terminé</h1><div class="grow"></div><div class="pan"><h2>Choisis un bonus</h2><div class="perks">${P.pend.perks.map(k => `<button class="ply" data-a="perk" data-v="${k}">${PERKS[k].n}<small>${PERKS[k].d}</small></button>`).join('')}</div><div class="btns">${btn('home', 'Retour', '', 'sec')}</div></div>`,
  lose: () => `<h1 class="w">Noyau détruit</h1><p class="lead">Tu as tenu ${fmtT(W.t)}, jusqu’à la vague ${W.wave}.</p><div class="grow"></div><div class="pan"><p>${W.stage < 2 ? 'Pose quatre tourelles groupées sur le trajet rouge avant la première vague.' : W.list.some(b => b.k === 'repair') ? 'Améliore tes tourelles et la recherche Armement : les ennemis gagnent en solidité à chaque vague.' : 'Ajoute un réparateur et des murs devant tes tourelles, elles tiendront bien plus longtemps.'}</p><button class="go" data-a="retry">Recommencer ce monde</button><div class="btns">${btn('newExp', 'Nouvelle expédition', '', 'sec')}${btn('home', 'Accueil', '', 'sec')}</div></div>`,
  custom: () => `<div class="grow"></div><div class="pan"><h2>Monde choisi</h2><label>Biome<select id="cBio"><option value="">Au hasard</option>${BIOME_IDS.map(b => `<option value="${b}">${BIOMES[b].n}</option>`).join('')}</select></label><label>Graine<input id="cSeed" maxlength="24" autocomplete="off" value="${seedName(Math.random)}"></label><label>Difficulté<select id="cLvl">${[1, 2, 3, 5, 8, 12].map(l => `<option value="${l}">Comme le monde ${l}</option>`).join('')}</select></label><p class="sub">La même graine redonne toujours la même carte. Partage-la pour comparer vos temps.</p><button class="go" data-a="goCustom">Créer</button><div class="btns">${btn('home', 'Retour', '', 'sec')}</div></div>`,
  records() { const b = Object.keys(P.best).sort((a, b) => a - b), bi = Object.keys(P.biome).filter(k => BIOMES[k]); return `<div class="grow"></div><div class="pan"><h2>Records</h2>${b.length ? `<div class="recs"><span>Monde le plus loin</span><b>${P.far}</b><span>Portails ouverts</span><b>${P.wins}</b><span>Ennemis détruits</span><b>${P.kills}</b></div><h2>Par monde</h2><div class="recs">${b.map(l => `<span>Monde ${l}, ${MED[medal(P.best[l], +l)][0].toLowerCase()}</span><b>${fmtTd(P.best[l])}</b>`).join('')}</div><h2>Par biome</h2><div class="recs">${bi.map(k => `<span>${BIOMES[k].n}</span><b>${fmtTd(P.biome[k])}</b>`).join('')}</div><p class="sub">${bi.length} biome${bi.length > 1 ? 's' : ''} terminé${bi.length > 1 ? 's' : ''} sur ${BIOME_IDS.length}.</p>` : '<p>Aucun portail ouvert pour l’instant. Ton premier temps s’affichera ici.</p>'}<div class="btns">${btn('home', 'Retour', '', 'sec')}</div></div>`; },
  coop() {
    const me = coopMe(), sv = coopLoadSave(), code = UI.sd.code || '';
    return `<div class="grow"></div><div class="pan"><h2>Coop en ligne</h2><p class="sub">Construisez la même usine à plusieurs, chacun sur son appareil : 2 à 4 joueurs, connexion Internet nécessaire.</p>
    <label>Ton pseudo<input id="coName" maxlength="14" autocomplete="off" value="${esc(me.name)}" placeholder="Ton pseudo"></label><div class="cols" role="radiogroup" aria-label="Couleur">${COOP_COLS.map(c => `<button data-a="coCol" data-v="${c}" class="${me.col === c ? 'on' : ''}" style="--c:${c}" aria-label="Couleur ${c}"></button>`).join('')}</div>
    <button class="go" data-a="coNew">Créer une partie</button>${sv ? btn('coResume', 'Reprendre la partie coop', `${BIOMES[sv.w.biome].n}, ${fmtT(sv.w.t)}${Object.keys(sv.pl || {}).length ? ', avec ' + Object.values(sv.pl).map(q => esc(q.n)).join(', ') : ''}`, 'sec') : ''}
    <h2>Rejoindre</h2><div class="join"><input id="coCode" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" value="${esc(code)}" aria-label="Code de la partie"><button class="go" data-a="coJoin">Rejoindre</button></div>
    <p class="sub" id="coMsg">${esc(UI.sd.msg || '')}</p><div class="btns">${btn('home', 'Retour', '', 'sec')}</div></div>`;
  },
  coopNew: () => `<div class="grow"></div><div class="pan"><h2>Nouvelle partie coop</h2><label>Biome<select id="cBio"><option value="">Au hasard</option>${BIOME_IDS.map(b => `<option value="${b}">${BIOMES[b].n}</option>`).join('')}</select></label><label>Graine<input id="cSeed" maxlength="24" autocomplete="off" value="${seedName(Math.random)}"></label><label>Difficulté<select id="cLvl">${[1, 2, 3, 5, 8].map(l => `<option value="${l}">Comme le monde ${l}</option>`).join('')}</select></label><p class="sub">${coopLoadSave() ? 'Attention : la partie coop sauvée sera remplacée.' : 'Le monde sera sauvegardé sur cet appareil : tu pourras la reprendre plus tard.'}</p><button class="go" data-a="coOpen">Ouvrir le salon</button><div class="btns">${btn('coop', 'Retour', '', 'sec')}</div></div>`,
  lobby() {
    const h = COOP.host, c = COOP.code;
    return `<div class="grow"></div><div class="pan"><h2>Salon coop</h2><div class="lob"><div class="code"><span>Code de la partie</span><b id="coCodeB">${c ? esc(c) : '····'}</b></div><div id="coQR" class="qr" aria-label="QR code de l’invitation"></div></div>
    <div class="btns">${btn('coShare', 'Partager le lien', '', 'sec')}</div><div class="plist" id="coList">${coopListH()}</div><p class="sub" id="coMsg">${esc(UI.sd.msg || (c ? '' : h ? 'Ouverture du salon…' : 'Connexion…'))}</p>
    ${h ? `<button class="go" data-a="coLaunch" ${c ? '' : 'disabled'}>Lancer la partie</button><p class="sub">Tes amis peuvent aussi arriver en cours de partie, avec le même code.</p>` : '<p><b>En attente de l’hôte…</b> La partie démarre quand il la lance.</p>'}
    <div class="btns">${btn('coQuit', 'Quitter', '', 'sec')}</div></div>`;
  },
  coopEnd: d => `<h1 class="w">Partie terminée</h1><p class="lead">${esc(d.s || '')}</p><div class="grow"></div><div class="menu">${btn('coop', 'Coop en ligne', '', 'go wide')}${btn('home', 'Accueil', '', 'ply wide')}</div>`,
  coopWin: () => `<h1 class="w">Portail ouvert</h1><p class="lead"><b class="huge">${fmtTd(W.t)}</b>Ensemble : ${coopNames()}.</p><div class="grow"></div><div class="pan"><div class="plist">${coopListH()}</div>${COOP.host ? `<div class="btns">${btn('coStay', 'Rester et agrandir', '', 'go')}${btn('coFinish', 'Terminer la partie', '', 'sec')}</div>` : `<p class="sub">L’hôte choisit la suite : rester et agrandir, ou terminer.</p><div class="btns">${btn('coQuit', 'Quitter la partie', '', 'sec')}</div>`}</div>`,
  coopLose: () => `<h1 class="w">Noyau détruit</h1><p class="lead">Vous avez tenu ${fmtT(W.t)}, jusqu’à la vague ${W.wave}.</p><div class="grow"></div><div class="pan">${COOP.host ? `<button class="go" data-a="coRetry">Recommencer ce monde</button><div class="btns">${btn('coFinish', 'Terminer la partie', '', 'sec')}</div>` : `<p class="sub">L’hôte peut recommencer ce monde : tu repartiras avec lui.</p><div class="btns">${btn('coQuit', 'Quitter la partie', '', 'sec')}</div>`}</div>`,
  settings: () => `<div class="grow"></div><div class="pan"><h2>Réglages</h2>${togs()}<h2>${TOUCH ? 'Gestes' : 'Souris et clavier'}</h2>${TOUCH ? `<div class="facts"><div><i data-i="target"></i><span><b>Un doigt</b> déplace la carte, ou construit quand un outil est choisi.</span></div><div><i data-i="rot"></i><span><b>La manette</b> en bas à gauche déplace ton personnage, le bouton de rotation tourne la caméra.</span></div><div><i data-i="pin"></i><span><b>Deux doigts</b> déplacent et zooment à tout moment.</span></div><div><i data-i="gear"></i><span><b>Glisser d’une machine à l’autre</b> avec le convoyeur trace la ligne, avec croisements et tunnels si besoin.</span></div><div><i data-i="star"></i><span><b>Toucher un minerai</b> en récolte à la main, utile à sec.</span></div></div>` : `<div class="keys"><kbd>1 à 9</kbd><span>Choisir une construction</span><kbd>Tab</kbd><span>Changer d’onglet</span><kbd>Clic droit</kbd><span>Lâcher l’outil, ou démolir</span><kbd>Clic droit glissé</kbd><span>Déplacer la vue</span><kbd>ZQSD ou flèches</kbd><span>Déplacer le personnage</span><kbd>Molette</kbd><span>Zoomer</span><kbd>A et E</kbd><span>Tourner la caméra (Q et E en QWERTY)</span><kbd>R</kbd><span>Tourner la construction</span><kbd>X</kbd><span>Démolir</span><kbd>F</kbd><span>Analyse</span><kbd>T</kbd><span>Recherche</span><kbd>C</kbd><span>Recentrer</span><kbd>Entrée</kbd><span>Assembler l’étage</span><kbd>Ctrl Z</kbd><span>Annuler</span><kbd>Espace</kbd><span>Pause</span></div>`}<p class="sub">Extensions installées : ${PACKS.map(p => esc(p.n)).join(', ')}. ${CLOUD.ok ? 'Ta partie se synchronise entre tes appareils.' : 'Ta partie est gardée sur cet appareil.'}</p><div class="btns"><claude-share hidden><button class="sec" style="width:100%">Partager le jeu</button></claude-share>${btn('home', 'Retour', '', 'sec')}</div></div>`
};
const togs = () => `<button class="tog sec ${AU.on ? 'on' : ''}" style="background:none;color:inherit" data-a="snd">Sons<u></u></button><button class="tog sec ${AU.mus ? 'on' : ''}" style="background:none;color:inherit" data-a="mus">Musique<u></u></button>`;
let posterT = 0;
function posterDraw(dt, force) { if (!UI.screen) return; const c = $('poster'), d = Math.min(devicePixelRatio || 1, 2), w = Math.round(V.w * d), h = Math.round(V.h * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } if (UI.screen === 'pause') { if (force) { const g = c.getContext('2d'); g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(20,20,26,.45)'; g.fillRect(0, 0, w, h); } $('screen').style.background = 'none'; return; } $('screen').style.background = '#17181d'; if (REDUCED && !force) return; posterT += dt; const o = UI.screen === 'win' || UI.screen === 'lessonDone' ? { power: 1 } : UI.screen === 'lose' ? { power: 0 } : { power: .6 }; if (['home', 'win', 'lose', 'lessonDone'].includes(UI.screen)) o.hz = V.h < 600 ? .44 : .45; else o.hz = .36; const g = c.getContext('2d'); drawPoster(g, w, h, posterBio, posterT, o); const k = mix(BIOMES[posterBio].sky[0], '#000000', .45); g.fillStyle = lin(g, 0, 0, 0, h * .34, rgba(k, .72), rgba(k, 0)); g.fillRect(0, 0, w, h * .34); }

/* ---------- coop : bandeau, liste des joueurs, menu de pause ---------- */
const coopNames = () => coopOnline().map(r => esc(r.n)).join(', ');
function coopListH() {
  const L = Object.values(COOP.players).sort((a, b) => (b.h - a.h) || (b.on - a.on)); if (!L.length) return '<p class="sub">Personne pour l’instant.</p>';
  return L.map(r => `<div class="${r.on ? '' : 'off'}"><s style="background:${r.c}"></s><b>${esc(r.n)}${r.u === COOP.me ? ' (toi)' : ''}</b><span>${r.h ? 'hôte' : !r.on ? 'absent' : r.ping ? r.ping + ' ms' : 'connecté'}</span></div>`).join('');
}
function coopPauseH() {
  const h = COOP.host;
  return `<div class="grow"></div><div class="pan"><h2>Pause</h2><p class="sub">${h ? 'La partie est en pause pour tout le monde.' : 'Le monde continue pour les autres pendant que tu es dans ce menu.'} ${BIOMES[W.biome].n}, ${fmtT(W.t)}.</p>
  <div class="lob sm"><div class="code"><span>Code pour inviter</span><b>${esc(COOP.code)}</b></div>${h ? '<div id="coQR" class="qr"></div>' : ''}</div><div class="plist" id="coList">${coopListH()}</div>
  <button class="go" data-a="play">Continuer</button><div class="btns">${h ? btn('coShare', 'Partager le lien', '', 'sec') : ''}${btn('coQuit', h ? 'Sauver et fermer la partie' : 'Quitter la partie', '', 'sec')}</div>${togs()}<div data-hub></div></div>`;
}
function coopHud() {
  const c = $('coChip'); if (!c) return; const on = COOP.on && COOP.started; if (c.hidden === on) c.hidden = !on; if (!on) return;
  const n = coopOnline().length, pg = COOP.host ? 0 : COOP.ping; setT('coN', n + ''); setT('coP', COOP.host ? '' : pg ? pg + ' ms' : '…');
  c.classList.toggle('bad', !COOP.host && pg > 250); $('coWait').hidden = !(COOP.hpause && !COOP.host);
}
