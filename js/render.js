/* Forge & Monster's — affichage du monde */
const V = { cx: 26, cy: 26, z: 38, w: 390, h: 800, dpr: 2, top: 0, bot: 0, shake: 0, rot: 0, free: 0 };
let cv, ctx, terrain = null, parts = [], beams = [], rings = [], floats = [];
const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function resize() {
  V.w = innerWidth; V.h = innerHeight; V.dpr = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(V.w * V.dpr); cv.height = Math.round(V.h * V.dpr); if (R3D.ok) R3D.resize();
}
const minZoom = () => R3D.ok ? (R3D.mob ? 9 : 8) : Math.max(9, Math.min(V.w, V.h - V.top - V.bot) / (W.N + 1));
function clampCam() { V.z = clamp(V.z, minZoom(), 92); V.cx = clamp(V.cx, -1, W.N + 1); V.cy = clamp(V.cy, -1, W.N + 1); }
const midY = () => (V.top + V.h - V.bot) / 2;
const sx = x => (x - V.cx) * V.z + V.w / 2, sy = y => (y - V.cy) * V.z + midY();
const wx = X => (X - V.w / 2) / V.z + V.cx, wy = Y => (Y - midY()) / V.z + V.cy;
function centerOn(x, y, z) { const p = W && W.player; if (p && Math.hypot(p.x - x, p.y - y) > 3) V.free = 1; V.cx = x; V.cy = y; if (z) V.z = z; }

/* convoyeurs orientés une fois pour toutes */
function beltRot(sh, f, d) { return spr('br' + sh + f + d, 1, 1, g => { g.translate(.5, .5); g.rotate(d * Math.PI / 2); g.translate(-.5, -.5); track(g, sh, f); }, 0, 72); }
function outputs(t, e, n = 0) { if (!t) return false; switch (t.k) { case 'belt': return t.d === e; case 'tun': return t.d === e && !!t.rl; case 'split': case 'sort': return !!(t.out & 1 << e); case 'cross': return n < 6 && outputs(at(t.x - DX[e], t.y - DY[e]), e, n + 1); default: return false; } }
function beltShape(b) {
  const d = b.d; if (outputs(at(b.x - DX[d], b.y - DY[d]), d) || b.fr >> d & 1) return 0; let s = 0, n = 0;
  for (const [r, sh] of [[1, 1], [3, 2]]) { const e = (d + r) % 4; if (outputs(at(b.x - DX[e], b.y - DY[e]), e) || b.fr >> e & 1) { s = sh; n++; } } return n === 1 ? s : 0;
}
function itemPos(b, it, p, sh) {
  const d = b.d, x = b.x + .5, y = b.y + .5; if (it.e === d) return [x + DX[d] * (p - .5), y + DY[d] * (p - .5)];
  if (sh) { const a = Math.PI - p * Math.PI / 2; let X = .5 + Math.cos(a) * .5, Y = -.5 + Math.sin(a) * .5; if (sh === 2) Y = -Y; const c = [1, 0, -1, 0][d], s = [0, 1, 0, -1][d]; return [x + X * c - Y * s, y + X * s + Y * c]; }
  return p < .5 ? [x - DX[it.e] * (.5 - p), y - DY[it.e] * (.5 - p)] : [x + DX[d] * (p - .5), y + DY[d] * (p - .5)];
}

function burst(x, y, n, c, sp = 2, s = .09, l = .6) { for (let k = 0; k < n && parts.length < 260; k++) { const a = Math.random() * TAU, v = sp * (.3 + Math.random() * .7); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l, m: l, c: Array.isArray(c) ? c[Math.random() * c.length | 0] : c, s: s * (.6 + Math.random() * .8) }); } }
function eatFx() {
  for (const f of W.fx) switch (f.t) {
    case 'place': rings.push({ x: f.x, y: f.y, r: f.s * .5, R: f.s * .95, l: .3, m: .3, c: '#ffffff' }); burst(f.x, f.y, 6, ['#cfc6b6', '#ffffff'], 1.6, .07, .4); sfx('place'); break;
    case 'belt': sfx('belt'); break;
    case 'sell': burst(f.x, f.y, 8, '#cfc6b6', 2, .08, .4); sfx('sell'); break;
    case 'up': rings.push({ x: f.x, y: f.y, r: .3, R: f.s * 1.2, l: .5, m: .5, c: SIG }); burst(f.x, f.y, 14, ['#ffd36b', SIG], 2.4, .08, .7); sfx('up'); break;
    case 'gun': sfx('gun', f); break;
    case 'laser': beams.push({ pts: [[f.x, f.y], [f.X, f.Y]], l: .16, m: .16, c: '#63cdfb', w: .13 }); burst(f.X, f.Y, 5, '#c9f1ff', 2, .06, .3); sfx('laser', f); break;
    case 'tesla': beams.push({ pts: f.pts, l: .2, m: .2, c: '#b9a6ff', w: .09, zig: 1 }); sfx('tesla', { x: f.pts[0][0], y: f.pts[0][1] }); break;
    case 'hit': burst(f.x, f.y, 3, f.c === 2 ? BIOMES[W.biome].f[2] : '#ffe2a8', 1.6, .05, .25); break;
    case 'bite': burst(f.x, f.y, 3, '#d8cfbf', 1.5, .06, .3); sfx('bite', f); break;
    case 'kill': burst(f.x, f.y, f.boss ? 40 : f.el ? 16 : 9, f.el ? [ELITES[f.el]?.c || '#fff', BIOMES[W.biome].f[2], '#ffffff'] : [BIOMES[W.biome].f[0], BIOMES[W.biome].f[1], BIOMES[W.biome].f[2]], f.boss ? 5 : 2.6, .11 * (1 + f.r), f.boss ? 1.3 : .7); if (f.boss) { rings.push({ x: f.x, y: f.y, r: .5, R: 4, l: .8, m: .8, c: '#ffd36b' }); V.shake = Math.max(V.shake, .8); sfx('boom', f); if (W.launch < 0) toast('Colosse abattu !', 'good'); } sfx('kill', f); break;
    case 'blast': rings.push({ x: f.x, y: f.y, r: .2, R: 1.8, l: .45, m: .45, c: '#ff6a3d' }); burst(f.x, f.y, 20, ['#ff6a3d', '#ffd36b', '#3a3034'], 3.6, .13, .8); V.shake = Math.max(V.shake, .4); sfx('boom', f); break;
    case 'boom': rings.push({ x: f.x, y: f.y, r: .2, R: f.s * 1.3, l: .45, m: .45, c: '#ffb35a' }); burst(f.x, f.y, 18, ['#ffb35a', '#4a4650', '#ffe7b0'], 3.4, .14, .9); V.shake = Math.max(V.shake, f.s > 2 ? 1 : .35); sfx('boom', f); break;
    case 'meteor': rings.push({ x: f.x, y: f.y, r: .2, R: 2.4, l: .6, m: .6, c: '#ffd9a0' }); burst(f.x, f.y, 26, ['#ffb35a', '#8d8a86', '#ffffff'], 4.5, .16, 1); V.shake = Math.max(V.shake, .6); sfx('boom', f); break;
    case 'stage': rings.push({ x: W.core.x + 2, y: W.core.y + 2, r: 1, R: 9, l: 1.1, m: 1.1, c: BIOMES[W.biome].acc }); burst(W.core.x + 2, W.core.y + 2, 40, ['#ffffff', BIOMES[W.biome].acc, SIG], 6, .14, 1.3); sfx('stage'); onStage(f.n); break;
    case 'wave': sfx('wave'); toast(f.boss ? `Vague ${W.wave} : un colosse arrive !` : 'Vague ' + W.wave + (eliteP(W.wave) > 0 ? ', avec des élites' : ''), 'warn'); break;
    case 'weather': toast('Météo : ' + WEATHER[W.we].n + '. ' + WEATHER[W.we].d); break;
  } W.fx.length = 0;
}

let liqT = null;
function prepWorld() { if (R3D.ok) { terrain = true; parts = []; beams = []; rings = []; floats = []; R3D.prep(); V.free = 0; return; } terrain = paintTerrain(W); parts = []; beams = []; rings = []; floats = []; liqT = null; for (const k of [...CACHE.keys()]) if (k.startsWith('foe') && !k.includes(W.biome)) CACHE.delete(k); }

function render(dt, acc) {
  if (!W || !terrain) return; if (R3D.ok) { eatFx(); R3D.frame(dt, acc); drawOverlay3(dt); return; } const g = ctx, z = V.z, bio = BIOMES[W.biome], N = W.N, T = W.t + acc; eatFx();
  g.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); g.fillStyle = mix(bio.g[2], '#000000', .62); g.fillRect(0, 0, V.w, V.h);
  let ox = 0, oy = 0; if (V.shake > 0) { V.shake = Math.max(0, V.shake - dt * 2); if (!REDUCED) { ox = (Math.random() - .5) * V.shake * 10; oy = (Math.random() - .5) * V.shake * 10; } } g.translate(ox, oy);
  const x0 = Math.max(0, wx(0)), y0 = Math.max(0, wy(0)), x1 = Math.min(N, wx(V.w)), y1 = Math.min(N, wy(V.h)); if (x1 <= x0 || y1 <= y0) return;
  g.imageSmoothingEnabled = true; g.drawImage(terrain, x0 * TU, y0 * TU, (x1 - x0) * TU, (y1 - y0) * TU, sx(x0), sy(y0), (x1 - x0) * z, (y1 - y0) * z);
  const X0 = Math.floor(x0), Y0 = Math.floor(y0), X1 = Math.min(N - 1, Math.ceil(x1)), Y1 = Math.min(N - 1, Math.ceil(y1)); g.lineCap = 'round';
  /* reflets des liquides */
  if (z > 14) { g.lineWidth = Math.max(1, z * .045); for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) if (W.ter[y * N + x] === 1) { const h = (x * 73 + y * 151) % 7; if (h > 2) continue; const s = Math.sin(T * (bio.glow ? 1.1 : 1.6) + x * 1.3 + y * 2.1); if (s < .1) continue; g.globalAlpha = s * (bio.glow ? .5 : .4); g.strokeStyle = bio.l[2]; const a = sx(x + .3 + h * .1 + s * .1), b = sy(y + .4 + h * .12); g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + z * .18, b - z * .07, a + z * .38, b); g.stroke(); } g.globalAlpha = 1; }
  /* grille pendant la construction */
  if (UI.tool) { g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 1; g.beginPath(); for (let x = X0; x <= X1 + 1; x++) { g.moveTo(sx(x), sy(y0)); g.lineTo(sx(x), sy(y1)); } for (let y = Y0; y <= Y1 + 1; y++) { g.moveTo(sx(x0), sy(y)); g.lineTo(sx(x1), sy(y)); } g.stroke(); if (UI.tool === 'drill') { const a = .32 + Math.sin(performance.now() / 260) * .14; for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const o = W.ore[y * N + x]; if (o >= 0 && !at(x, y)) { g.fillStyle = rgba(ITEMS[o].c === '#5a5964' ? '#d9d7e6' : ITEMS[o].c, a); g.fillRect(sx(x) + 1, sy(y) + 1, z - 2, z - 2); } } } }
  /* trajet des ennemis */
  if (W.paths && !W.noWaves && (UI.cat === 'def' || W.nextWave < 15 || UI.view)) { g.strokeStyle = 'rgba(255,60,50,.6)'; g.lineWidth = Math.max(2, z * .09); g.setLineDash([z * .22, z * .3]); g.lineDashOffset = -performance.now() / 1000 * z * .8; for (const p of W.paths) { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(sx(q[0] + .5), sy(q[1] + .5)) : g.moveTo(sx(q[0] + .5), sy(q[1] + .5))); g.stroke(); } g.setLineDash([]); }
  /* fantômes des constructions détruites */
  for (const q of W.ghosts) if (!at(q.x, q.y)) { g.globalAlpha = .3; const s = B[q.k].s; g.strokeStyle = '#ff8a70'; g.lineWidth = 2; g.setLineDash([5, 4]); g.strokeRect(sx(q.x) + 3, sy(q.y) + 3, s * z - 6, s * z - 6); g.setLineDash([]); g.globalAlpha = 1; }

  const vis = [], tall = []; for (const b of W.list) if (b.x + b.s >= X0 - 1 && b.x <= X1 + 1 && b.y + b.s >= Y0 - 1 && b.y <= Y1 + 1) (BELTLIKE[b.k] ? vis : tall).push(b);
  const bv = BELT_V * W.m.belt, fr = Math.floor(T * bv * 16) % 8, big = z > 13;
  for (const b of vis) { if (b.k === 'belt') { b.sh = beltShape(b); const jam = b.it.length && !b.it[0].v && b.it[0].p >= 1; g.drawImage(beltRot(b.sh, jam ? 0 : fr, b.d).c, sx(b.x), sy(b.y), z + .7, z + .7); } else if (b.k === 'tun') g.drawImage(beltRot(0, fr, b.d).c, sx(b.x), sy(b.y), z + .7, z + .7); else drawSpr(buildSpr(b), b); }
  if (big) { const q = z * .5, e = acc * bv; for (const b of vis) { if (b.k === 'split' || b.k === 'sort') continue; const ls = b.k === 'cross' ? b.ln : [b.it]; for (let l = 0; l < ls.length; l++) for (const it of ls[l]) { const p = Math.min(1, it.p + (it.v ? e : 0)); if (b.k === 'tun' && (b.rl ? p < .45 : p > .55)) continue; const P = b.k === 'cross' ? [b.x + .5 + DX[l] * (p - .5), b.y + .5 + DY[l] * (p - .5)] : itemPos(b, it, p, b.sh); if (b.k === 'cross' && Math.abs(p - .5) < .22) continue; g.drawImage(itemSpr(it.i).c, sx(P[0]) - q / 2, sy(P[1]) - q / 2, q, q); } } }
  for (const b of vis) if (b.k === 'tun') drawTunnel(g, b, z);
  tall.sort((a, b) => a.y + a.s - b.y - b.s);
  for (const b of tall) {
    drawSpr(buildSpr(b), b); const X = sx(b.x), Y = sy(b.y);
    if (b.k === 'core') drawCore(g, X, Y, z, T);
    else if (B[b.k].dmg) { const s = PARTS[b.k](), k = z * (b.k === 'tesla' ? 1 : .95), rc = (b.rec || 0) * .08 * z; g.save(); g.translate(X + z / 2, Y + z * .46); if (b.k !== 'tesla') { g.rotate(b.a); g.drawImage(s.c, -k * .5 - rc, -k * .4, k * 1.4, k * .8); } else g.drawImage(s.c, -k / 2, -k / 2, k, k); g.restore(); }
    else if (b.k === 'repair') { const r = b.a; g.fillStyle = INK; const dx = X + z * (.5 + Math.cos(r) * .55), dy = Y + z * (.35 + Math.sin(r) * .4); disc(g, dx, dy, z * .13, INK2); disc(g, dx, dy, z * .07, b.act ? '#7dffbe' : HULL); }
    else if (b.s === 2) { liveParts(g, b, X, Y, z, b.a + (b.act ? acc * 2 : 0), b.act); if (b.act && big && !REDUCED && (b.k === 'smelt' || b.k === 'gener') && Math.random() < dt * 2.2) parts.push({ x: b.x + (b.k === 'smelt' ? 1.59 : .4), y: b.y + .3, vx: .15 + Math.random() * .2, vy: -.55, l: 1.5, m: 1.5, c: '#d8d3cc', s: .16, sm: 1 }); }
    if (b.hit) { g.globalAlpha = Math.min(.5, b.hit * 2.5); g.fillStyle = '#fff'; g.fillRect(X, Y, b.s * z, b.s * z); g.globalAlpha = 1; }
    if (b.hp < b.mhp - 1) bar(g, X + b.s * z / 2, Y - z * .08, b.s * z * .8, b.hp / b.mhp, b.k === 'core' ? 6 : 4);
  }
  for (const b of vis) if (b.hp < b.mhp - 1) bar(g, sx(b.x + .5), sy(b.y + .05), z * .7, b.hp / b.mhp, 3);
  /* ennemis */
  for (const pass of [0, 1]) for (const f of W.foes) { const fly = ROLES[f.role].fly; if (!!fly !== !!pass) continue; if (f.x < X0 - 2 || f.x > X1 + 2 || f.y < Y0 - 2 || f.y > Y1 + 2) continue; const s = f.r * z, X = sx(f.x), Y = sy(f.y), h = fly ? s * (.8 + Math.sin(T * 3 + f.ph) * .15) : 0; g.fillStyle = 'rgba(8,6,14,.3)'; g.beginPath(); g.ellipse(X + s * .15, Y + s * .3, s * .95, s * .6, 0, 0, TAU); g.fill(); g.save(); g.translate(X, Y - h); g.rotate(f.a); const k = 1.5 * s * (1 + (f.at || 0) * .12); g.drawImage(foeSpr(f.k, W.biome, Math.floor(fly ? T * 7 + f.ph : f.ph) % 4, f.fl > 0).c, -k, -k, k * 2, k * 2); g.restore(); if (f.hp < f.mhp) bar(g, X, Y - h - s * 1.25, Math.max(16, s * 1.7), f.hp / f.mhp, f.role === 'boss' ? 6 : 3, '#ff5a4a'); }
  for (const s of W.shots) { const c = s.c === 2 ? bio.f[2] : s.c === 1 ? '#ffffff' : '#ffe08a', X = sx(s.x), Y = sy(s.y), a = s.a || 0, l = z * (s.c === 2 ? .12 : .32); g.strokeStyle = c; g.lineWidth = z * (s.c === 2 ? .18 : .085); g.beginPath(); g.moveTo(X, Y); g.lineTo(X - Math.cos(a) * l, Y - Math.sin(a) * l); g.stroke(); }
  for (const o of W.others || []) if (o.on && !o.dead && o.name) { const X = sx(o.x), Y = sy(o.y); disc(g, X, Y, z * .32, '#16171c'); disc(g, X, Y, z * .24, o.col || '#fff'); pill(g, X, Y - z * .7, o.name, o.col || '#fff', '#16171c', 12); }
  if (W.mets) for (const m of W.mets) { const k = 1 - m.t / 2; g.strokeStyle = `rgba(255,70,40,${.4 + k * .5})`; g.lineWidth = 2; g.beginPath(); g.arc(sx(m.x), sy(m.y), 1.6 * z, 0, TAU); g.stroke(); g.beginPath(); g.arc(sx(m.x), sy(m.y), 1.6 * z * (1 - k), 0, TAU); g.stroke(); if (m.t < .5) { const q = m.t / .5; g.strokeStyle = '#ffcf8a'; g.lineWidth = z * .22; g.beginPath(); g.moveTo(sx(m.x + q * 5), sy(m.y - q * 9)); g.lineTo(sx(m.x + q * 5 + 1), sy(m.y - q * 9 - 1.8)); g.stroke(); } }
  /* effets */
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.l -= dt; if (p.l <= 0) { parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; if (!p.sm) { p.vx *= 1 - dt * 3; p.vy *= 1 - dt * 3; } const k = p.l / p.m; g.globalAlpha = p.sm ? k * .35 : k; const s = p.s * z * (p.sm ? 2 - k : 1); g.fillStyle = p.c; if (p.sm) { g.beginPath(); g.arc(sx(p.x), sy(p.y), s, 0, TAU); g.fill(); } else g.fillRect(sx(p.x) - s / 2, sy(p.y) - s / 2, s, s); } g.globalAlpha = 1;
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.l -= dt; if (r.l <= 0) { rings.splice(i, 1); continue; } const k = 1 - r.l / r.m; g.globalAlpha = 1 - k; g.strokeStyle = r.c; g.lineWidth = z * .1 * (1 - k) + 1; g.beginPath(); g.arc(sx(r.x), sy(r.y), lerp(r.r, r.R, 1 - (1 - k) * (1 - k)) * z, 0, TAU); g.stroke(); } g.globalAlpha = 1;
  /* nuit, lueurs, météo */
  const dark = (1 - W.day) * (bio.sky[0] === '#0d0d14' || bio.sky[0] === '#05060d' ? .26 : .36); if (dark > .02) { const tw = clamp(1 - Math.abs(W.day - .35) * 3.4, 0, 1); if (tw > 0) { g.fillStyle = `rgba(255,120,60,${tw * .12})`; g.fillRect(0, 0, V.w, V.h); } g.fillStyle = `rgba(12,12,44,${dark})`; g.fillRect(-9, -9, V.w + 18, V.h + 18); }
  g.globalCompositeOperation = 'lighter'; const gl = (c, x, y, r, a) => { g.globalAlpha = a; const R = r * z; g.drawImage(glowSpr(c).c, sx(x) - R, sy(y) - R, R * 2, R * 2); }, ga = .25 + dark * 1.3;
  for (const b of tall) { if (b.k === 'core') gl(bio.acc, b.x + 2, b.y + 1.94, 2.4 + W.stage * .25, ga * (.35 + W.stage * .1)); else if (b.act) { const c = { smelt: '#ff7a2a', forge: '#ffb52e', react: '#ff6aa8', synth: '#63cdfb', gener: '#ff8a4a' }[b.k]; if (c) gl(c, b.x + 1, b.y + 1, 1.5, ga * .55); } else if (b.k === 'laser') gl('#63cdfb', b.x + .5, b.y + .5, .8, ga * .4); }
  if (bio.glow && z > 12) for (let y = Y0; y <= Y1; y += 2) for (let x = X0 + (y >> 1 & 1); x <= X1; x += 2) if (W.ter[y * N + x] === 1) gl(bio.l[0], x + .5, y + .5, 2, (.05 + dark * .3) * bio.glow);
  if (dark > .1) for (const n of W.nests) gl(bio.f[2], n.x + .5, n.y + .5, 2.4, dark);
  for (let i = beams.length - 1; i >= 0; i--) { const b = beams[i]; b.l -= dt; if (b.l <= 0) { beams.splice(i, 1); continue; } const k = b.l / b.m; for (const [w, c, a] of [[b.w * 3.2, b.c, .35], [b.w, '#ffffff', 1]]) { g.globalAlpha = k * a; g.strokeStyle = c; g.lineWidth = w * z; g.beginPath(); b.pts.forEach((p, j) => { if (!j) return g.moveTo(sx(p[0]), sy(p[1])); if (b.zig) { const q = b.pts[j - 1]; for (let s = 1; s < 5; s++) g.lineTo(sx(lerp(q[0], p[0], s / 5) + (Math.random() - .5) * .35), sy(lerp(q[1], p[1], s / 5) + (Math.random() - .5) * .35)); } g.lineTo(sx(p[0]), sy(p[1])); }); g.stroke(); } }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; drawWeather(g, T);
  drawOverlay(g, z, X0, Y0, X1, Y1, tall, vis);
}
function drawSpr(s, b) { ctx.drawImage(s.c, sx(b.x - s.pad), sy(b.y - s.pad), s.w * V.z, s.h * V.z); }
function bar(g, x, y, w, k, h, c) { g.fillStyle = 'rgba(12,12,18,.75)'; g.fillRect(x - w / 2 - 1, y - h - 1, w + 2, h + 2); g.fillStyle = c || (k > .5 ? '#6fd08c' : k > .25 ? '#ffc04d' : '#ff5a4a'); g.fillRect(x - w / 2, y - h, w * clamp(k, 0, 1), h); }
function drawTunnel(g, b, z) { const s = spr('tun' + b.rl + b.d, 1, 1, g => { g.translate(.5, .5); g.rotate(b.d * Math.PI / 2); if (b.rl) g.rotate(Math.PI); g.translate(-.5, -.5); rr(g, .42, .02, .56, .96, .12); g.fillStyle = lin(g, .4, 0, 1, 0, HULL, HSIDE); g.fill(); g.fillStyle = '#121318'; rr(g, .34, .16, .24, .68, .08); g.fill(); poly(g, b.rl ? [[.68, .5], [.86, .34], [.86, .66]] : [[.86, .5], [.68, .34], [.68, .66]]); g.fillStyle = SIG; g.fill(); }, 0); g.drawImage(s.c, sx(b.x), sy(b.y), z, z); }
function drawCore(g, X, Y, z, T) {
  const acc = BIOMES[W.biome].acc, cx = X + 2 * z, cy = Y + 1.94 * z, st = W.stage, n = STAGES.length, L = W.launch >= 0; let pw = st / n * .6; if (L) pw = .7 + (1 - W.launch / LAUNCH_T) * .3;
  g.save(); g.translate(cx, cy); disc(g, 0, 0, 1.1 * z, rad(g, 0, 0, 1.15 * z, rgba('#ffffff', .12 + pw * .75), rgba(acc, .18 + pw * .4))); g.lineCap = 'round';
  for (let k = 0; k < 3 + st; k++) { const a = T * (L ? 5 : .9) + k * 1.3, q = z * (.22 + k * .13); if (q > 1.05 * z) break; g.beginPath(); g.arc(0, 0, q, a, a + 1.4); g.strokeStyle = rgba(k % 2 ? '#ffffff' : acc, .45 + pw * .4); g.lineWidth = z * .07; g.stroke(); }
  /* anneau du portail : un segment par étage construit */
  g.lineCap = 'butt'; for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + k * TAU / n + .07, b = a + TAU / n - .14, on = k < st; g.beginPath(); g.arc(0, on ? -.08 * z : 0, 1.62 * z, a, b); g.strokeStyle = on ? 'rgba(10,8,16,.35)' : 'rgba(38,40,48,.32)'; g.lineWidth = (on ? .34 : .1) * z; if (!on) g.setLineDash([z * .16, z * .12]); g.stroke(); g.setLineDash([]); if (on) { g.beginPath(); g.arc(0, -.14 * z, 1.62 * z, a, b); g.strokeStyle = HULL; g.lineWidth = .28 * z; g.stroke(); g.beginPath(); g.arc(0, -.14 * z, 1.62 * z, a + .12, b - .12); g.strokeStyle = acc; g.lineWidth = .1 * z; g.stroke(); } }
  if (W.core.pulse > 0) { g.globalAlpha = W.core.pulse * .5; g.beginPath(); g.arc(0, 0, 1.24 * z, 0, TAU); g.strokeStyle = '#fff'; g.lineWidth = .06 * z; g.stroke(); } g.restore();
}

/* météo : calculée depuis l'heure, sans rien mémoriser */
function drawWeather(g, T) {
  const w = W.we, I = W.weI, H = V.h, X = V.w; if (w === 'clair' || I <= .02) return; g.save(); g.lineCap = 'round';
  const n = Math.round((X * H / 5200) * I), hs = k => { const s = Math.sin(k * 127.1) * 43758.5453; return s - Math.floor(s); }, md = (v, m) => ((v % m) + m) % m, px = -V.cx * V.z * .8, py = -V.cy * V.z * .8;
  const fall = (cnt, vx, vy, len, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); const q = Math.hypot(vx, vy); for (let k = 0; k < cnt; k++) { const s = .7 + hs(k + 9) * .6, x = md(hs(k) * X + T * vx * s + px, X + 60) - 30, y = md(hs(k + 500) * H + T * vy * s + py, H + 60) - 30; g.moveTo(x, y); g.lineTo(x - vx / q * len, y - vy / q * len); } g.stroke(); };
  const dots = (cnt, vx, vy, r, c, sw = 0) => { g.fillStyle = c; for (let k = 0; k < cnt; k++) { const s = .6 + hs(k + 9) * .8, x = md(hs(k) * X + T * vx * s + px + Math.sin(T * 1.2 + k) * sw, X + 40) - 20, y = md(hs(k + 500) * H + T * vy * s + py, H + 40) - 20, q = r * s; g.fillRect(x, y, q, q); } };
  const veil = (c, a) => { g.fillStyle = rgba(c, a * I); g.fillRect(-9, -9, X + 18, H + 18); };
  switch (w) {
    case 'pluie': veil('#2b4a66', .12); fall(n, -120, 760, 15, 'rgba(214,234,255,.45)', 1.3); break;
    case 'orage': { veil('#1a2440', .24); fall(n * 1.3, -190, 880, 18, 'rgba(214,234,255,.5)', 1.4); const f = T % 7.3; if (f < .12 && !REDUCED) { g.fillStyle = `rgba(235,240,255,${(.12 - f) * 3})`; g.fillRect(-9, -9, X + 18, H + 18); } break; }
    case 'neon': veil('#ff4d8d', .05); fall(n * .5, -60, 620, 16, 'rgba(255,110,170,.6)', 1.4); fall(n * .5, -60, 680, 14, 'rgba(80,240,220,.5)', 1.4); break;
    case 'acide': veil('#9bbd1f', .1); fall(n * .8, -50, 640, 14, 'rgba(214,250,90,.55)', 1.5); break;
    case 'sable': veil('#d99a4a', .24); fall(n * 1.1, 720, 60, 34, 'rgba(255,226,166,.35)', 1.4); break;
    case 'canicule': veil('#ff9a3c', .08); break;
    case 'neige': dots(n * .8, -26, 74, 3.4, 'rgba(255,255,255,.9)', 14); break;
    case 'blizzard': veil('#dff0fa', .2); dots(n, -340, 170, 3.6, 'rgba(255,255,255,.95)', 8); fall(n * .6, -620, 200, 26, 'rgba(255,255,255,.4)', 1.2); break;
    case 'cendres': veil('#2a2024', .16); dots(n * .8, -34, 62, 3.4, 'rgba(190,180,176,.8)', 16); break;
    case 'braises': dots(n * .6, 40, -86, 3, 'rgba(255,170,70,.95)', 18); dots(n * .3, 30, -60, 2, 'rgba(255,236,160,1)', 10); break;
    case 'brume': { veil('#e6ecee', .1); for (let k = 0; k < 7; k++) { const x = md(hs(k) * X * 1.6 + T * (12 + k * 3) + px, X + 500) - 250, y = hs(k + 40) * H, r = 150 + hs(k + 7) * 120; g.globalAlpha = .26 * I; g.drawImage(glowSpr('#eef3f4').c, x - r * 1.5, y - r * .5, r * 3, r); } g.globalAlpha = 1; break; }
    case 'spores': dots(n * .5, 14, -20, 3.6, 'rgba(190,255,170,.75)', 26); dots(n * .3, -10, -14, 4.6, 'rgba(255,200,230,.6)', 22); break;
    case 'aurore': for (let k = 0; k < 3; k++) { g.beginPath(); const y = H * (.1 + k * .16); for (let x = -10; x <= X + 10; x += 20) g.lineTo(x, y + Math.sin(x * .012 + T * .5 + k * 2) * 26); for (let x = X + 10; x >= -10; x -= 20) g.lineTo(x, y + 120 + Math.sin(x * .014 + T * .4 + k) * 30); g.closePath(); g.fillStyle = lin(g, 0, y - 20, 0, y + 140, rgba(['#5affc0', '#7fb4ff', '#d48bff'][k], .26 * I), rgba('#5affc0', 0)); g.fill(); } break;
    case 'meteores': fall(6, 420, 900, 60, 'rgba(255,214,160,.5)', 2); break;
    case 'solaire': fall(n * .4, 900, -120, 60, 'rgba(255,220,130,.28)', 1.4); break;
    case 'courant': dots(n * .5, 60, -34, 3.6, 'rgba(190,255,240,.5)', 14); break;
  } g.restore();
}

/* ---------- couche d'aide : états, aperçus, sélection ---------- */
function pill(g, x, y, t, bg, fg = '#fff', s = 13) { g.font = `600 ${s}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(t).width + 12; rr(g, x - w / 2, y - s * .8, w, s * 1.6, s * .5); g.fillStyle = bg; g.fill(); g.fillStyle = fg; g.fillText(t, x, y + .5); return w; }
const FONT = '"Saira Semi Condensed","Arial Narrow",sans-serif';
function drawOverlay(g, z, X0, Y0, X1, Y1, tall, vis) {
  const now = performance.now() / 1000;
  /* portée */
  const range = (x, y, r) => { g.beginPath(); g.arc(sx(x), sy(y), r * z, 0, TAU); g.fillStyle = 'rgba(255,255,255,.08)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.5; g.setLineDash([6, 5]); g.stroke(); g.setLineDash([]); };
  if (UI.view && z > 14) for (const b of tall) { if (!B[b.k].r && b.k !== 'drill' && b.k !== 'gener') continue; const X = sx(b.x + 1), Y = sy(b.y + 1), e = Math.round(b.ef * 100); g.fillStyle = e > 84 ? 'rgba(40,150,90,.42)' : e > 45 ? 'rgba(235,160,30,.45)' : 'rgba(230,50,40,.48)'; rr(g, sx(b.x) + 2, sy(b.y) + 2, z * 2 - 4, z * 2 - 4, z * .24); g.fill(); pill(g, X, Y, e + ' %', 'rgba(16,16,22,.88)', '#fff', clamp(z * .36, 12, 17)); }
  if (z > 17) for (const b of tall) { if (!(B[b.k].r || b.k === 'drill' || b.k === 'gener') || W.t - b.born < 5 || b.ef > .6 || !b.st) continue; const X = sx(b.x + b.s) - z * .12, Y = sy(b.y) + z * .06, r = clamp(z * .27, 8, 15), bl = .75 + Math.sin(now * 4) * .25; g.globalAlpha = bl; disc(g, X, Y, r, '#17171d'); g.beginPath(); g.arc(X, Y, r, 0, TAU); g.strokeStyle = b.st === 1 ? '#ff5a4a' : b.st === 3 ? '#ffd54d' : '#ff9f3d'; g.lineWidth = 2; g.stroke(); g.save(); g.translate(X, Y); if (b.st === 1 && b.miss >= 0) drawItem(g, b.miss, r * .56); else if (b.st === 3) { poly(g, [[r * .1, -r * .65], [-r * .42, r * .1], [-r * .02, r * .1], [-r * .1, r * .65], [r * .42, -r * .12], [r * .02, -r * .12]]); g.fillStyle = '#ffd54d'; g.fill(); } else { g.fillStyle = '#ff9f3d'; g.fillRect(-r * .45, -r * .4, r * .26, r * .8); g.fillRect(r * .19, -r * .4, r * .26, r * .8); } g.restore(); g.globalAlpha = 1; }
  if (UI.sel && !UI.sel.dead) { const b = UI.sel; g.strokeStyle = '#fff'; g.lineWidth = 2.5; rr(g, sx(b.x) - 2, sy(b.y) - 2, b.s * z + 4, b.s * z + 4, 7); g.stroke(); if (B[b.k].rng) range(b.x + b.s / 2, b.y + b.s / 2, B[b.k].rng * W.m.range * (1 + (b.lv - 1) * .1)); if (b.k === 'unload' || b.in) for (const q of perim(b)) { const t = at(q[0], q[1]); if (t && t.k === 'belt' && t.fr >> q[2] & 1) { g.fillStyle = SIG; disc(g, sx(q[0] + .5), sy(q[1] + .5), 4, SIG); } } }
  /* aperçu du tracé */
  if (UI.plan) {
    const ok = canPay(planCost(UI.plan)), P = UI.plan; g.lineJoin = g.lineCap = 'round'; for (const p of P) { g.fillStyle = ok ? 'rgba(255,255,255,.28)' : 'rgba(255,60,50,.4)'; rr(g, sx(p.x) + 2, sy(p.y) + 2, z - 4, z - 4, z * .16); g.fill(); }
    g.strokeStyle = ok ? SIG : '#ff3b30'; g.lineWidth = Math.max(3, z * .13); g.beginPath(); P.forEach((p, i) => { const x = sx(p.x + .5), y = sy(p.y + .5); i ? g.lineTo(x, y) : g.moveTo(x, y); }); const e = P[P.length - 1]; if (e.d >= 0) g.lineTo(sx(e.x + .5 + DX[e.d] * .42), sy(e.y + .5 + DY[e.d] * .42)); g.stroke();
    if (e.d >= 0) { const x = sx(e.x + .5 + DX[e.d] * .5), y = sy(e.y + .5 + DY[e.d] * .5), a = e.d * Math.PI / 2, q = z * .24; poly(g, [[x + Math.cos(a) * q, y + Math.sin(a) * q], [x + Math.cos(a + 2.3) * q, y + Math.sin(a + 2.3) * q], [x + Math.cos(a - 2.3) * q, y + Math.sin(a - 2.3) * q]]); g.fillStyle = ok ? SIG : '#ff3b30'; g.fill(); }
    for (const p of P) if (p.op === 'cross' || p.op === 'split' || p.op === 'tin' || p.op === 'tout') { const x = sx(p.x + .5), y = sy(p.y + .5); disc(g, x, y, z * .24, '#fff'); g.fillStyle = INK; g.font = `700 ${Math.round(z * .34)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.op === 'cross' ? '+' : p.op === 'split' ? 'Y' : 'T', x, y + 1); }
  }
  if (UI.ghost) {
    const q = UI.ghost, s = B[q.k].s, bad = q.why, X = sx(q.x), Y = sy(q.y), D = B[q.k]; const fake = { k: q.k, x: q.x, y: q.y, s, lv: 1, d: UI.rot, out: q.k === 'split' || q.k === 'sort' ? 15 & ~(1 << (UI.rot + 2) % 4) : undefined, f: q.k === 'sort' || q.k === 'unload' ? -1 : undefined, a: 0, ore: q.k === 'drill' ? drillInfo(q.x, q.y).ore : undefined };
    if (D.rng) range(q.x + s / 2, q.y + s / 2, D.rng * W.m.range); g.globalAlpha = .82; if (q.k === 'belt') g.drawImage(beltRot(0, 0, UI.rot).c, X, Y, z, z); else drawSpr(buildSpr(fake), fake); if (D.dmg) { const p = PARTS[q.k](); g.save(); g.translate(X + z / 2, Y + z / 2); g.rotate(-Math.PI / 2); g.drawImage(p.c, q.k === 'tesla' ? -z / 2 : -z * .5, q.k === 'tesla' ? -z / 2 : -z * .4, z * p.w, z * p.h); g.restore(); } g.globalAlpha = 1;
    g.fillStyle = bad ? 'rgba(255,50,40,.34)' : 'rgba(80,220,130,.2)'; rr(g, X, Y, s * z, s * z, 6); g.fill(); g.strokeStyle = bad ? '#ff3b30' : '#7dffae'; g.lineWidth = 2.5; g.stroke(); const ty = Y - 20 < V.top + 14 ? Y + s * z + 20 : Y - 20; let t = bad; if (!bad && q.k === 'drill') { const I = drillInfo(q.x, q.y); t = `${ITEMS[I.ore].n} ${(drillRate({ ...I, lv: 1 }) * 60).toFixed(0)} par min`; } if (t) pill(g, clamp(X + s * z / 2, 90, V.w - 90), ty, t, bad ? '#d92c20' : 'rgba(16,16,22,.9)', '#fff', 14);
  }
  if (UI.erase) for (const b of UI.erase) if (!b.dead) { g.fillStyle = 'rgba(255,50,40,.45)'; rr(g, sx(b.x), sy(b.y), b.s * z, b.s * z, 6); g.fill(); }
  /* cible du tutoriel */
  if (UI.hint) for (const h of UI.hint) { const k = (now * 1.3) % 1, X = sx(h.x), Y = sy(h.y), w = h.w * z, q = h.h * z; g.strokeStyle = '#fff'; g.lineWidth = 3; g.setLineDash([9, 6]); g.lineDashOffset = -now * 24; rr(g, X, Y, w, q, 8); g.stroke(); g.setLineDash([]); g.globalAlpha = 1 - k; const e = k * z * .5; g.strokeStyle = SIG; rr(g, X - e, Y - e, w + e * 2, q + e * 2, 10); g.stroke(); g.globalAlpha = 1; }
  for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.l -= 1 / 60; if (f.l <= 0) { floats.splice(i, 1); continue; } g.globalAlpha = Math.min(1, f.l * 2); pill(g, sx(f.x), sy(f.y) - (1 - f.l) * 34, f.t, 'rgba(16,16,22,.85)', '#fff', 14); g.globalAlpha = 1; }
  /* flèches vers les ennemis hors champ */
  if (W.foes.length) { const seen = {}; for (const f of W.foes) { const X = sx(f.x), Y = sy(f.y); if (X > 0 && X < V.w && Y > V.top && Y < V.h - V.bot) continue; const a = Math.atan2(Y - midY(), X - V.w / 2), k = Math.round(a * 1.2); (seen[k] ||= { n: 0, a: 0 }).n++; seen[k].a = a; } for (const k in seen) { const { a, n } = seen[k], hw = V.w / 2 - 26, hh = (V.h - V.top - V.bot) / 2 - 26, s = Math.min(hw / Math.abs(Math.cos(a) || .001), hh / Math.abs(Math.sin(a) || .001)), X = V.w / 2 + Math.cos(a) * s, Y = midY() + Math.sin(a) * s; g.save(); g.translate(X, Y); g.rotate(a); poly(g, [[17, 0], [-4, -13], [-4, 13]]); g.fillStyle = '#ff3b30'; g.fill(); g.restore(); disc(g, X - Math.cos(a) * 8, Y - Math.sin(a) * 8, 11, '#d92c20'); g.fillStyle = '#fff'; g.font = `700 13px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, X - Math.cos(a) * 8, Y - Math.sin(a) * 8 + .5); } }
}


/* ---------- 3D : textes, jauges et flèches dessinés à plat par-dessus la scène ---------- */
const SCR3 = [0, 0];
function scr3(x, h, y) { const ok = R3D.toScr(x, h, y); SCR3[0] = R3D.sx; SCR3[1] = R3D.sy; return ok; }
function drawOverlay3(dt) {
  const g = ctx, z = V.z, now = performance.now() / 1000, W2 = V.w, H = V.h; g.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); g.clearRect(0, 0, W2, H); g.lineCap = 'round';
  const near = R3D.dist < 48, k = clamp(38 / R3D.dist, .5, 1.6), onS = (X, Y, m = 0) => X > -m && X < W2 + m && Y > -m && Y < H + m;
  /* jauges de vie */
  for (const b of W.list) { if (!(b.hp < b.mhp - 1) || !inView(b.x + b.s / 2, b.y + b.s / 2)) continue; const tall = BELTLIKE[b.k] ? .35 : b.k === 'core' ? 3.4 : b.s === 2 ? 1.6 : 1.1; if (!scr3(b.x + b.s / 2, tall, b.y + b.s / 2) || !onS(SCR3[0], SCR3[1])) continue; bar(g, SCR3[0], SCR3[1] - 4, Math.max(18, b.s * 30 * k), b.hp / b.mhp, b.k === 'core' ? 6 : 4); }
  for (const f of W.foes) { if (!(f.hp < f.mhp) || !inView(f.x, f.y)) continue; if (W.reveal && !W.reveal[clamp(f.y | 0, 0, W.N - 1) * W.N + clamp(f.x | 0, 0, W.N - 1)]) continue; const fly = ROLES[f.role] && ROLES[f.role].fly; if (!scr3(f.x, (fly ? 1.4 : .5) + f.r * 2.4, f.y) || !onS(SCR3[0], SCR3[1])) continue; bar(g, SCR3[0], SCR3[1], Math.max(16, f.r * 60 * k), f.hp / f.mhp, f.role === 'boss' ? 6 : 3, '#ff5a4a'); }
  /* élites : pastille colorée (nom du trait de près) */
  for (const f of W.foes) { const E = f.el && ELITES[f.el]; if (!E || !inView(f.x, f.y)) continue; if (W.reveal && !W.reveal[clamp(f.y | 0, 0, W.N - 1) * W.N + clamp(f.x | 0, 0, W.N - 1)]) continue; const fly = ROLES[f.role] && ROLES[f.role].fly; if (!scr3(f.x, (fly ? 1.4 : .5) + f.r * 2.4, f.y) || !onS(SCR3[0], SCR3[1])) continue; if (near) pill(g, SCR3[0], SCR3[1] - 13, E.n, E.c, '#16171c', 11); else disc(g, SCR3[0], SCR3[1] - 9, 4, E.c); }
  const pl = W.player; if (pl && !pl.dead && pl.hpMax && pl.hp < pl.hpMax && scr3(pl.x, 1.15, pl.y)) bar(g, SCR3[0], SCR3[1], 34, pl.hp / pl.hpMax, 5, pl.hp / pl.hpMax > .35 ? '#6fd08c' : '#ff5a4a');
  /* coop : pseudo au-dessus de chaque coéquipier (et flèche au bord de l'écran s'il est hors champ) */
  for (const o of W.others || []) { if (!o.on || o.dead || !o.name) continue; const ok = scr3(o.x, 1.3, o.y); let X = SCR3[0], Y = SCR3[1]; if (ok && onS(X, Y, -20) && Y > V.top + 10 && Y < H - V.bot) { pill(g, X, Y - 8, o.name, o.col || '#fff', '#16171c', 13); if (o.hp < o.hpMax) bar(g, X, Y + 8, 30, o.hp / o.hpMax, 4, o.hp / o.hpMax > .35 ? '#6fd08c' : '#ff5a4a'); } else { if (!ok) { X = W2 - X; Y = H - Y; } const cy0 = (V.top + H - V.bot) / 2, a = Math.atan2(Y - cy0, X - W2 / 2), hw = W2 / 2 - 46, hh = (H - V.top - V.bot) / 2 - 22, k2 = Math.min(hw / Math.abs(Math.cos(a) || .001), hh / Math.abs(Math.sin(a) || .001)); pill(g, W2 / 2 + Math.cos(a) * k2, cy0 + Math.sin(a) * k2, (Math.cos(a) < -.4 ? '‹ ' : '') + o.name + (Math.cos(a) > .4 ? ' ›' : ''), o.col || '#fff', '#16171c', 12); } }
  /* états des machines : manque, sortie pleine, énergie */
  if (near) for (const b of W.list) { if (!B[b.k] || !(B[b.k].r || b.k === 'drill' || b.k === 'gener') || W.t - b.born < 5 || b.ef > .6 || !b.st || !inView(b.x + 1, b.y + 1)) continue; if (!scr3(b.x + b.s, b.s === 2 ? 1.7 : 1.1, b.y)) continue; const X = SCR3[0], Y = SCR3[1], r = clamp(11 * k, 8, 15), bl = .75 + Math.sin(now * 4) * .25; g.globalAlpha = bl; disc(g, X, Y, r, '#17171d'); g.beginPath(); g.arc(X, Y, r, 0, TAU); g.strokeStyle = b.st === 1 ? '#ff5a4a' : b.st === 3 ? '#ffd54d' : '#ff9f3d'; g.lineWidth = 2; g.stroke(); g.save(); g.translate(X, Y); if (b.st === 1 && b.miss >= 0 && ITEMS[b.miss]) drawItem(g, b.miss, r * .56); else if (b.st === 3) { poly(g, [[r * .1, -r * .65], [-r * .42, r * .1], [-r * .02, r * .1], [-r * .1, r * .65], [r * .42, -r * .12], [r * .02, -r * .12]]); g.fillStyle = '#ffd54d'; g.fill(); } else { g.fillStyle = '#ff9f3d'; g.fillRect(-r * .45, -r * .4, r * .26, r * .8); g.fillRect(r * .19, -r * .4, r * .26, r * .8); } g.restore(); g.globalAlpha = 1; }
  if (UI.view && R3D.dist < 60) for (const b of W.list) { if (!B[b.k] || (!B[b.k].r && b.k !== 'drill' && b.k !== 'gener') || !inView(b.x + 1, b.y + 1)) continue; if (!scr3(b.x + b.s / 2, b.s === 2 ? 1.9 : 1, b.y + b.s / 2)) continue; pill(g, SCR3[0], SCR3[1], Math.round((b.ef || 0) * 100) + ' %', 'rgba(16,16,22,.88)', '#fff', clamp(14 * k, 12, 17)); }
  /* repères du tracé */
  if (UI.plan) for (const p of UI.plan) if (p.op === 'cross' || p.op === 'split' || p.op === 'tin' || p.op === 'tout') { if (!scr3(p.x + .5, .25, p.y + .5)) continue; const r = clamp(10 * k, 8, 14); disc(g, SCR3[0], SCR3[1], r, '#fff'); g.fillStyle = INK; g.font = `700 ${Math.round(r * 1.3)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.op === 'cross' ? '+' : p.op === 'split' ? 'Y' : 'T', SCR3[0], SCR3[1] + 1); }
  if (UI.ghost) { const q = UI.ghost, s = B[q.k] ? B[q.k].s : 1; let t = q.why; if (!t && q.k === 'drill') { const I = drillInfo(q.x, q.y); t = `${ITEMS[I.ore].n} ${(drillRate({ ...I, lv: 1 }) * 60).toFixed(0)} par min`; } if (t && scr3(q.x + s / 2, s === 2 ? 2 : 1.3, q.y + s / 2)) { const ty = SCR3[1] - 14 < V.top + 14 ? SCR3[1] + 60 : SCR3[1] - 14; pill(g, clamp(SCR3[0], 90, W2 - 90), ty, t, q.why ? '#d92c20' : 'rgba(16,16,22,.9)', '#fff', 14); } }
  for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.l -= dt || 1 / 60; if (f.l <= 0) { floats.splice(i, 1); continue; } if (!scr3(f.x, .8 + (1 - f.l) * 1.2, f.y)) continue; g.globalAlpha = Math.min(1, f.l * 2); pill(g, SCR3[0], SCR3[1], f.t, 'rgba(16,16,22,.85)', '#fff', 14); g.globalAlpha = 1; }
  /* flèches vers les ennemis hors champ */
  if (W.foes.length) { const seen = {}, cy0 = (V.top + H - V.bot) / 2; for (const f of W.foes) { const ok = scr3(f.x, .5, f.y); let X = SCR3[0], Y = SCR3[1]; if (ok && X > 0 && X < W2 && Y > V.top && Y < H - V.bot) continue; if (!ok) { X = W2 - X; Y = H - Y; } const a = Math.atan2(Y - cy0, X - W2 / 2), kk = Math.round(a * 1.2); (seen[kk] ||= { n: 0, a: 0 }).n++; seen[kk].a = a; } for (const kk in seen) { const { a, n } = seen[kk], hw = W2 / 2 - 26, hh = (H - V.top - V.bot) / 2 - 26, s = Math.min(hw / Math.abs(Math.cos(a) || .001), hh / Math.abs(Math.sin(a) || .001)), X = W2 / 2 + Math.cos(a) * s, Y = cy0 + Math.sin(a) * s; g.save(); g.translate(X, Y); g.rotate(a); poly(g, [[17, 0], [-4, -13], [-4, 13]]); g.fillStyle = '#ff3b30'; g.fill(); g.restore(); disc(g, X - Math.cos(a) * 8, Y - Math.sin(a) * 8, 11, '#d92c20'); g.fillStyle = '#fff'; g.font = `700 13px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, X - Math.cos(a) * 8, Y - Math.sin(a) * 8 + .5); } }
}
