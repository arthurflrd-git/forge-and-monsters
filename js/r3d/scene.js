/* Forge & Monster's — rendu 3D : moteur, caméra, lumières, ciel, qualité automatique
   Repère : case (x, y) du monde -> (x, hauteur, y) en Three.js ; une case = 1 unité. */
const R3D = {
  ok: false, t: 0, dt: 0, yaw: 0, pitch: 0, dist: 30,
  q: { lvl: 2, shadows: true, pr: 1, t: 0, n: 0, warm: 0, log: [] },
  view: { x0: 0, y0: 0, x1: 0, y1: 0 },
  sx: 0, sy: 0, fps: 0
};
const C3 = h => new THREE.Color(h).convertSRGBToLinear();
const _c3a = typeof THREE !== 'undefined' ? new THREE.Color() : null, _c3b = typeof THREE !== 'undefined' ? new THREE.Color() : null;
function lin3(h, out) { return (out || new THREE.Color()).set(h).convertSRGBToLinear(); }

R3D.init = function () {
  if (typeof THREE === 'undefined' || !THREE.WebGLRenderer) return false;
  const cvs = document.getElementById('gl'); if (!cvs) return false;
  let r; try { r = new THREE.WebGLRenderer({ canvas: cvs, antialias: true, powerPreference: 'high-performance', stencil: false }); } catch (e) { return false; }
  if (!r.getContext()) return false;
  const mob = TOUCH || /iPhone|iPad|Android/i.test(navigator.userAgent);
  R3D.mob = mob; R3D.r = r;
  r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.setClearColor(0x17181d, 1);
  R3D.q.pr = Math.min(devicePixelRatio || 1, mob ? 2 : 2);
  const S = R3D.scene = new THREE.Scene();
  S.fog = new THREE.Fog(0x88aacc, 40, 120);
  const cam = R3D.cam = new THREE.PerspectiveCamera(36, 1, .5, 700);
  const hemi = R3D.hemi = new THREE.HemisphereLight(0xbcd4ff, 0x4a4030, .8); S.add(hemi);
  const sun = R3D.sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
  sun.castShadow = true; const sm = mob ? 1024 : 2048; sun.shadow.mapSize.set(sm, sm); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
  sun.shadow.radius = 3; const sc = sun.shadow.camera; sc.near = 1; sc.far = 160; S.add(sun); S.add(sun.target);
  R3D.amb = new THREE.AmbientLight(0xffffff, .12); S.add(R3D.amb);
  R3D.coreLight = new THREE.PointLight(0xffffff, 0, 14, 2); S.add(R3D.coreLight);
  R3D.sunDir = new THREE.Vector3(-.55, 1, .38).normalize();
  R3D.ray = new THREE.Raycaster(); R3D.v2 = new THREE.Vector2(); R3D.v3 = new THREE.Vector3(); R3D.v3b = new THREE.Vector3(); R3D.pk = [0, 0];
  R3D.m4 = new THREE.Matrix4(); R3D.m4b = new THREE.Matrix4(); R3D.m4c = new THREE.Matrix4(); R3D.eu = new THREE.Euler(); R3D.qt = new THREE.Quaternion();
  R3D.sv = new THREE.Vector3(1, 1, 1); R3D.pv = new THREE.Vector3();
  R3D.ok = true; R3D.resize();
  try { R3D.mkShared(); } catch (e) { console.error(e); R3D.ok = false; return false; }
  return true;
};

R3D.resize = function () {
  if (!R3D.ok) return; const r = R3D.r; r.setPixelRatio(R3D.q.pr); r.setSize(innerWidth, innerHeight, false);
  R3D.cam.aspect = innerWidth / Math.max(1, innerHeight); R3D.cam.updateProjectionMatrix();
};
R3D.setQuality = function (l) {
  const q = R3D.q; if (l === q.lvl) return; q.lvl = l;
  q.shadows = l >= 2; R3D.r.shadowMap.enabled = q.shadows; R3D.sun.castShadow = q.shadows;
  const pr = l >= 1 ? Math.min(devicePixelRatio || 1, R3D.mob ? 2 : 2) : 1; if (l === 1) q.pr = Math.min(pr, 1.5); else q.pr = l === 0 ? 1 : pr;
  /* les matériaux doivent être recompilés quand les ombres changent */
  R3D.scene.traverse(o => { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.needsUpdate = true); } });
  R3D.resize(); q.log.push({ t: Math.round(performance.now() / 100) / 10, lvl: l, fps: Math.round(R3D.fps) }); console.info('[3D] qualité', l, 'fps', Math.round(R3D.fps));
};
/* mesure les images par seconde par fenêtres de 3 s ; baisse la qualité si ça rame */
R3D.watch = function (dt) {
  const q = R3D.q; q.t += dt; q.n++; if (q.t < 3) return; R3D.fps = q.n / q.t; q.t = 0; q.n = 0; q.warm++;
  if (document.hidden || q.warm < 2) { q.low = 0; return; } q.low = R3D.fps < 40 ? (q.low || 0) + 1 : 0; if (q.low >= 2 && q.lvl > 0) { q.low = 0; R3D.setQuality(q.lvl - 1); }
};

/* ---------- caméra : V.z garde son sens (pixels par case au centre de la vue) ---------- */
R3D.camSync = function (dt) {
  const cam = R3D.cam, z = clamp(V.z, 4, 120), H = innerHeight, fov = cam.fov * Math.PI / 180;
  const D = H / (2 * Math.tan(fov / 2) * z); R3D.dist = D;
  const tgt = (V.rot || 0) * Math.PI / 2; if (dt === undefined) R3D.yaw = tgt; else { let d = tgt - R3D.yaw; R3D.yaw += d * Math.min(1, dt * 9); if (Math.abs(d) < .0005) R3D.yaw = tgt; }
  const zk = clamp((D - 14) / 70, 0, 1), ph = (50 + zk * 14) * Math.PI / 180; R3D.pitch = ph;
  const ps = Math.sin(ph), pc = Math.cos(ph), ys = Math.sin(R3D.yaw), yc = Math.cos(R3D.yaw);
  if (dt && V.shake > 0) V.shake = Math.max(0, V.shake - dt * 2);
  let ox = 0, oy = 0; if (V.shake > 0 && !REDUCED) { ox = (Math.random() - .5) * V.shake * .5; oy = (Math.random() - .5) * V.shake * .5; }
  const th = .4;
  cam.position.set(V.cx + ys * pc * D + ox, th + ps * D, V.cy + yc * pc * D + oy); cam.lookAt(V.cx + ox, th, V.cy + oy);
  const off = ((V.top || 0) - (V.bot || 0)) / 2; cam.setViewOffset(innerWidth, H, 0, -off, innerWidth, H);
  cam.near = Math.max(.5, D * .1); cam.far = D * 4 + 60; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
};
/* écran -> sol (plan y = h) ; renvoie un tableau partagé [x, y] en cases */
R3D.pick = function (X, Y, h = 0) {
  const v = R3D.v2, ray = R3D.ray; v.set(X / innerWidth * 2 - 1, -(Y / innerHeight) * 2 + 1); ray.setFromCamera(v, R3D.cam);
  const o = ray.ray.origin, d = ray.ray.direction; let t = d.y < -1e-4 ? (h - o.y) / d.y : 1e4; if (t < 0) t = 1e4;
  R3D.pk[0] = o.x + d.x * t; R3D.pk[1] = o.z + d.z * t; return R3D.pk;
};
/* monde -> écran ; écrit R3D.sx, R3D.sy, renvoie false si derrière la caméra */
R3D.toScr = function (x, h, y) { const v = R3D.v3.set(x, h, y).project(R3D.cam); R3D.sx = (v.x + 1) / 2 * innerWidth; R3D.sy = (1 - v.y) / 2 * innerHeight; return v.z < 1; };
/* rectangle du sol visible (cases), avec une marge */
R3D.viewRect = function () {
  const W2 = innerWidth, H = innerHeight, vr = R3D.view; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let k = 0; k < 4; k++) { const p = R3D.pick(k & 1 ? W2 : 0, k & 2 ? H : 0, 0); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  vr.x0 = x0 - 3; vr.y0 = y0 - 3; vr.x1 = x1 + 3; vr.y1 = y1 + 4; return vr;
};
const inView = (x, y, m = 0) => { const v = R3D.view; return x >= v.x0 - m && x <= v.x1 + m && y >= v.y0 - m && y <= v.y1 + m; };

/* ---------- lumière, ciel et météo de l'ambiance ---------- */
const OVERCAST = { pluie: .45, orage: .7, sable: .55, neige: .35, blizzard: .7, cendres: .6, brume: .55, acide: .4, spores: .3, neon: .35, courant: .2 };
R3D.light = function () {
  const bio = BIOMES[W.biome], day = W.day ?? 1, tw = clamp(1 - Math.abs(day - .35) * 3.4, 0, 1), I = W.weI ?? 0, oc = (OVERCAST[W.we] || 0) * I;
  const darkSky = lum(bio.sky[0]) < .12, S = R3D.scene, cA = _c3a, cB = _c3b;
  /* soleil : blanc chaud le jour, orange au crépuscule, bleu de lune la nuit */
  cA.set('#fff1dc'); cB.set('#ff9a58'); cA.lerp(cB, tw * .8); cB.set('#7f98ff'); cA.lerp(cB, clamp(1 - day * 2.2, 0, 1)); R3D.sun.color.copy(cA).convertSRGBToLinear();
  let si = lerp(.25, 1.75, Math.pow(day, .8)) * (1 - oc * .55); if (darkSky) si *= .9; R3D.sun.intensity = si;
  cA.set(bio.sky[1]); cB.set(bio.sky[0]); cA.lerp(cB, .35); cB.set('#ffffff'); cA.lerp(cB, .3); cB.set('#33406e'); cA.lerp(cB, 1 - day); R3D.hemi.color.copy(cA).convertSRGBToLinear();
  cA.set(bio.g[1]); cB.set('#1a1830'); cA.lerp(cB, (1 - day) * .7); R3D.hemi.groundColor.copy(cA).convertSRGBToLinear();
  let hi = lerp(.36, .62, day) * (1 - oc * .2); if (W.we === 'orage' && I > .3 && !REDUCED) { const f = (W.t + 3) % 7.3; if (f < .14) hi += (.14 - f) * 22 * I; }
  if (W.we === 'aurore') { cB.set(['#5affc0', '#7fb4ff', '#d48bff'][Math.floor(W.t / 4) % 3]); R3D.hemi.color.lerp(cB.convertSRGBToLinear(), .18 * I * (1 - day)); hi += .12 * I * (1 - day); }
  if (W.we === 'solaire') si *= 1 + .25 * I;
  R3D.hemi.intensity = hi; R3D.amb.intensity = .04 + (1 - day) * .06;
  /* brouillard : couleur du ciel bas, plus dense par mauvais temps */
  cA.set(bio.sky[1]); cB.set(bio.sky[0]); cA.lerp(cB, .45); cB.set('#0b0d1c'); cA.lerp(cB, (1 - day) * .75);
  const wc = { sable: '#d9a25a', brume: '#dfe6ea', blizzard: '#e6f1f8', cendres: '#3a3034', neon: '#5a2d55', acide: '#9fae3a', spores: '#a8b9a0' }[W.we]; if (wc) { cB.set(wc); cA.lerp(cB, oc * .8); }
  S.fog.color.copy(cA).convertSRGBToLinear(); R3D.r.setClearColor(cA, 1);
  const D = R3D.dist, fk = 1 - oc * .45; S.fog.near = D * (1.05 + .5 * fk); S.fog.far = D * (2.6 + 2.2 * fk) + 25;
  R3D.r.toneMappingExposure = (.92 + (W.we === 'canicule' ? .12 * I : 0)) * (darkSky ? .95 : 1);
  /* le soleil et sa carte d'ombre suivent la vue, calés sur les texels pour éviter le scintillement */
  const sd = R3D.sunDir, el = lerp(.55, 1.15, day); sd.set(-.6, el, .42).normalize();
  const half = clamp(D * .95, 12, 60), sc = R3D.sun.shadow.camera, ms = R3D.sun.shadow.mapSize.x, tex = half * 2 / ms;
  const tx = Math.round(V.cx / tex) * tex, ty = Math.round(V.cy / tex) * tex;
  R3D.sun.target.position.set(tx, 0, ty); R3D.sun.position.set(tx + sd.x * 80, sd.y * 80, ty + sd.z * 80); R3D.sun.target.updateMatrixWorld();
  if (sc.right !== half) { sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.updateProjectionMatrix(); }
  R3D.sun.castShadow = R3D.q.shadows && D < 75;
};

/* ---------- textures générées à l'exécution ---------- */
function texCanvas(w, h, fn) { const c = mkCanvas(w, h), g = c.getContext('2d'); fn(g, w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
R3D.mkShared = function () {
  /* tapis : bande sombre, chevrons clairs vers +u */
  R3D.beltTex = texCanvas(64, 64, (g, w, h) => {
    g.fillStyle = '#2a2c33'; g.fillRect(0, 0, w, h); g.fillStyle = '#34363e'; for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 3);
    g.fillStyle = '#5d6170'; for (const o of [0, 32]) { g.beginPath(); g.moveTo(o + 6, 12); g.lineTo(o + 20, 32); g.lineTo(o + 6, 52); g.lineTo(o + 14, 52); g.lineTo(o + 28, 32); g.lineTo(o + 14, 12); g.closePath(); g.fill(); }
    g.fillStyle = '#1b1c21'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
  }); R3D.beltTex.encoding = THREE.sRGBEncoding;
  /* normales de l'eau : petites vagues */
  R3D.waterN = texCanvas(128, 128, (g, w, h) => {
    const im = g.createImageData(w, h), d = im.data, n = noise2(77), n2 = noise2(91);
    const H = (x, y) => n(x / 13, y / 13) * .6 + n2(x / 5.3, y / 5.3) * .4;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = (x + w) % w, q = (y + h) % h, hx = H((p + 1) % w, q) - H((p + w - 1) % w, q), hy = H(p, (q + 1) % h) - H(p, (q + h - 1) % h), i = (y * w + x) * 4;
      d[i] = 128 - hx * 300; d[i + 1] = 128 - hy * 300; d[i + 2] = 255; d[i + 3] = 255;
    } g.putImageData(im, 0, 0);
  });
  /* point lumineux doux pour les particules */
  R3D.dotTex = texCanvas(64, 64, (g, w) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.35, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
  R3D.mkModels(); R3D.mkDyn();
};

/* ---------- préparation d'un monde ---------- */
R3D.prep = function () {
  if (!R3D.ok || !W) return; R3D.prepTerrain(); R3D.prepModels(); R3D.prepDyn();
  R3D.q.t = 0; R3D.q.n = 0; R3D.q.warm = 0; R3D.q.low = 0; R3D.camSync();
};
/* ---------- image ---------- */
R3D.frame = function (dt, acc) {
  if (!R3D.ok || !W) return; R3D.dt = dt; R3D.t += dt; const T = W.t + acc;
  R3D.watch(dt); R3D.follow(dt); R3D.camSync(dt); R3D.viewRect(); R3D.light();
  R3D.terrainTick(dt, T); R3D.modelsTick(dt, T, acc); R3D.dynTick(dt, T, acc);
  R3D.r.render(R3D.scene, R3D.cam);
};
/* la caméra suit le personnage, sauf si l'on a déplacé la vue à la main */
R3D.follow = function (dt) {
  const p = W.player; if (!p || V.free || !isFinite(p.x) || !isFinite(p.y)) return;
  const k = Math.min(1, dt * 6); V.cx += (p.x - V.cx) * k; V.cy += (p.y - V.cy) * k;
};
