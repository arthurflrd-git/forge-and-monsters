/* Forge & Monster's — rendu 3D : particules, météo, tirs, faisceaux, ondes, aperçus de construction */

/* ---------- nuages de points avec taille et transparence par point ---------- */
const PT_VS = 'attribute float size; attribute float alpha; attribute vec3 pcol; uniform float uScale; varying vec3 vC; varying float vA; void main(){ vC=pcol; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=max(1.0,size*uScale/-mv.z); gl_Position=projectionMatrix*mv; }';
const PT_FS = 'uniform sampler2D uTex; varying vec3 vC; varying float vA; void main(){ vec4 t=texture2D(uTex,gl_PointCoord); float a=vA*t.a; if(a<0.01) discard; gl_FragColor=vec4(vC,a); }';
class PCloud {
  constructor(cap, add) {
    this.cap = cap; this.n = 0; const g = this.g = new THREE.BufferGeometry();
    this.P = new Float32Array(cap * 3); this.S = new Float32Array(cap); this.A = new Float32Array(cap); this.C = new Float32Array(cap * 3);
    for (const [k, a, n] of [['position', this.P, 3], ['size', this.S, 1], ['alpha', this.A, 1], ['pcol', this.C, 3]]) { const at = new THREE.BufferAttribute(a, n); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, at); }
    this.mat = new THREE.ShaderMaterial({ uniforms: { uScale: { value: 400 }, uTex: { value: R3D.dotTex } }, vertexShader: PT_VS, fragmentShader: PT_FS, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.o = new THREE.Points(g, this.mat); this.o.frustumCulled = false; this.o.renderOrder = 5; R3D.scene.add(this.o);
  }
  begin() { this.n = 0; }
  add(x, y, z, s, a, r, g, b) { if (this.n >= this.cap) return; const i = this.n++, P = this.P, C = this.C; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; this.S[i] = s; this.A[i] = a; C[i * 3] = r; C[i * 3 + 1] = g; C[i * 3 + 2] = b; }
  end(scale) { const g = this.g; g.setDrawRange(0, this.n); for (const k of ['position', 'size', 'alpha', 'pcol']) { const a = g.attributes[k]; a.updateRange.offset = 0; a.updateRange.count = this.n * a.itemSize; a.needsUpdate = true; } this.mat.uniforms.uScale.value = scale; }
}
const RGBC = {}; function rgbOf(h) { let v = RGBC[h]; if (!v) { const c = new THREE.Color(h); v = RGBC[h] = [c.r, c.g, c.b]; } return v; }

/* ---------- météo : mouvement calculé dans le shader, rien à recalculer par image ---------- */
const WX_VS = 'attribute vec3 seed; attribute float e; uniform float uT; uniform vec3 uC; uniform vec3 uBox; uniform vec3 uVel; uniform float uSway; uniform float uLen; uniform float uSize; uniform float uScale; uniform vec3 uCol; uniform vec3 uCol2; varying vec3 vC; varying float vA;' +
  'void main(){ float sp=0.7+seed.x*0.6; vec3 p=seed*uBox+uVel*uT*sp; p.x+=sin(uT*1.3+seed.y*40.0)*uSway; p.z+=cos(uT*1.1+seed.z*40.0)*uSway; vec3 o=uC-uBox*0.5; p.x=mod(p.x-o.x,uBox.x)+o.x; p.z=mod(p.z-o.z,uBox.z)+o.z; p.y=mod(p.y,uBox.y); ' +
  'vec3 dir=normalize(uVel+vec3(0.0001)); p-=dir*uLen*e*sp; vC=mix(uCol,uCol2,step(0.5,fract(seed.x*7.0))); vA=1.0-smoothstep(uBox.y*0.75,uBox.y,p.y); vec4 mv=modelViewMatrix*vec4(p,1.0); gl_PointSize=max(1.0,uSize*uScale/-mv.z); gl_Position=projectionMatrix*mv; }';
const WX_FS = 'uniform sampler2D uTex; uniform float uAlpha; uniform float uPt; varying vec3 vC; varying float vA; void main(){ float t=1.0; if(uPt>0.5){ t=texture2D(uTex,gl_PointCoord).a; } float a=uAlpha*vA*t; if(a<0.01) discard; gl_FragColor=vec4(vC,a); }';
function mkWeather(cnt, lines) {
  const g = new THREE.BufferGeometry(), n = lines ? cnt * 2 : cnt, S = new Float32Array(n * 3), E = new Float32Array(n), P = new Float32Array(n * 3), r = rng(1234 + cnt);
  for (let i = 0; i < cnt; i++) { const a = r(), b = r(), c = r(); for (let k = 0; k < (lines ? 2 : 1); k++) { const j = lines ? i * 2 + k : i; S[j * 3] = a; S[j * 3 + 1] = b; S[j * 3 + 2] = c; E[j] = k; } }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('seed', new THREE.BufferAttribute(S, 3)); g.setAttribute('e', new THREE.BufferAttribute(E, 1));
  const u = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(60, 18, 60) }, uVel: { value: new THREE.Vector3(0, -10, 0) }, uSway: { value: 0 }, uLen: { value: 0 }, uSize: { value: .1 }, uScale: { value: 400 }, uCol: { value: new THREE.Color(1, 1, 1) }, uCol2: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: .5 }, uTex: { value: R3D.dotTex }, uPt: { value: lines ? 0 : 1 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: WX_VS, fragmentShader: WX_FS, transparent: true, depthWrite: false });
  const o = lines ? new THREE.LineSegments(g, m) : new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; o.visible = false; R3D.scene.add(o); return { o, u, cnt };
}
/* [lignes ou points, nombre (0..1 du max), vitesse, longueur, taille, balancement, couleur, couleur 2, opacité, additif] */
const WXC = {
  pluie: [1, .7, [-1.5, -22, .5], .7, 0, 0, '#d6eaff', '#d6eaff', .42], orage: [1, 1, [-3.5, -27, -1], .8, 0, 0, '#d6eaff', '#ffffff', .5],
  neon: [1, .6, [-1, -18, 0], .7, 0, 0, '#ff6eaa', '#50f0dc', .6], acide: [1, .6, [-.8, -17, 0], .6, 0, 0, '#d6fa5a', '#c4e03a', .55],
  sable: [1, .9, [16, -1.5, 5], 1.3, 0, .3, '#ffe2a6', '#e8b878', .3], solaire: [1, .35, [22, -.6, 3], 1.6, 0, 0, '#ffdc82', '#fff0c0', .25],
  neige: [0, .8, [-.6, -2, .3], 0, .14, .7, '#ffffff', '#eef6ff', .9], blizzard: [0, 1, [-11, -3.5, 2.5], 0, .12, .4, '#ffffff', '#e6f2ff', .9],
  cendres: [0, .7, [-.5, -1.3, .2], 0, .12, .6, '#beb4b0', '#8a8280', .8], braises: [0, .55, [.4, 1.5, .1], 0, .1, .5, '#ffaa46', '#ffeca0', .95, 1],
  spores: [0, .45, [.2, .5, .1], 0, .14, .9, '#beffaa', '#ffc8e6', .7, 1], courant: [0, .45, [.6, 1.1, -.3], 0, .1, .5, '#beffef', '#9ae8ff', .55],
  brume: [0, .1, [.8, 0, .4], 0, 7, 1.2, '#eef3f4', '#ffffff', .13], aurore: [0, .12, [0, .3, 0], 0, .08, 1.5, '#5affc0', '#d48bff', .8, 1]
};

R3D.mkDyn = function () {
  R3D.dg = new THREE.Group(); R3D.scene.add(R3D.dg);
  R3D.pN = new PCloud(700, false); R3D.pA = new PCloud(900, true);
  const mob = R3D.mob; R3D.wxL = mkWeather(mob ? 700 : 1400, true); R3D.wxP = mkWeather(mob ? 900 : 1800, false);
  /* faisceaux et tirs : cylindre unité, mélange additif */
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false };
  const cg = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); R3D.beamP = new IPool(cg, new THREE.MeshBasicMaterial({ ...add, color: 0xffffff }), 64, false, R3D.dg);
  const rg = new THREE.RingGeometry(.9, 1, 48); rg.rotateX(-Math.PI / 2); R3D.ringP = new IPool(rg, new THREE.MeshBasicMaterial({ ...add, color: 0xffffff, side: THREE.DoubleSide }), 16, false, R3D.dg);
  /* aperçus au sol */
  const qg = new THREE.PlaneGeometry(1, 1); qg.rotateX(-Math.PI / 2);
  R3D.quadP = new IPool(qg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .42, depthWrite: false }), 64, false, R3D.dg);
  R3D.lineP = new IPool(qg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .95, depthWrite: false }), 64, false, R3D.dg);
  R3D.boxP = new IPool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .38, depthWrite: false }), 16, false, R3D.dg);
  const ag = gbBuild(g => { g.boxC(.34, .02, .12, -.1, 0, 0, '#ffffff'); g.coneC(.17, .22, 3, .14, 0, 0, '#ffffff', 0, 0, -Math.PI / 2); }); R3D.arrowP = new IPool(ag, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .95, depthWrite: false }), 32, false, R3D.dg);
  for (const p of [R3D.quadP, R3D.lineP, R3D.boxP, R3D.arrowP, R3D.ringP, R3D.beamP]) p.m.renderOrder = 4;
  /* cercles de portée */
  R3D.rangeM = [0, 1, 2].map(() => { const grp = new THREE.Group(), r = new THREE.Mesh(new THREE.RingGeometry(.96, 1, 72), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .75, depthWrite: false })), d = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .07, depthWrite: false })); r.rotation.x = d.rotation.x = -Math.PI / 2; grp.add(r, d); grp.renderOrder = 4; grp.visible = false; R3D.scene.add(grp); return grp; });
  /* grille de construction */
  const G = [], n = 40; for (let i = -n; i <= n; i++) G.push(i, 0, -n, i, 0, n, -n, 0, i, n, 0, i);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(G, 3)); R3D.grid = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .14, depthWrite: false })); R3D.grid.visible = false; R3D.scene.add(R3D.grid);
  R3D.ghostMat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: .62, roughness: .6, emissive: 0x113322, depthWrite: false });
  R3D.ghostG = {}; R3D.tq = new THREE.Quaternion(); R3D.up = new THREE.Vector3(0, 1, 0); R3D.tv = new THREE.Vector3(); R3D.tv2 = new THREE.Vector3();
};
R3D.prepDyn = function () { for (const k in R3D.ghostG) R3D.ghostG[k].visible = false; };

/* aperçu d'une construction : le modèle en transparence */
function ghostModel(k) {
  if (R3D.ghostG[k]) return R3D.ghostG[k]; const grp = new THREE.Group(), bm = R3D.bm(k);
  if (BELTLIKE[k]) { const bg = R3D.bg; for (const g of k === 'belt' ? [bg.frame0, bg.surf0] : k === 'cross' ? [bg.cross] : k === 'tun' ? [bg.frame0, bg.tun] : [bg.frame0, bg[k] || bg.split]) grp.add(new THREE.Mesh(g, R3D.ghostMat)); }
  else {
    grp.add(new THREE.Mesh(bm.body.geo, R3D.ghostMat)); if (bm.glow) grp.add(new THREE.Mesh(bm.glow.geo, R3D.ghostMat));
    const fake = { k, x: 0, y: 0, s: bm.s, d: 0, a: -Math.PI / 2, lv: 1, act: 0, rec: 0, id: 0 };
    for (const p of bm.parts) for (let i = 0; i < p.n; i++) { poReset(); p.pose(fake, 0, i); if (PO.hide) continue; const m = new THREE.Mesh(p.pool.geo, R3D.ghostMat); R3D.m4b.identity(); poMatrix(R3D.m4b, m.matrix); m.matrixAutoUpdate = false; grp.add(m); }
  }
  grp.renderOrder = 3; R3D.scene.add(grp); return (R3D.ghostG[k] = grp);
}

/* segment lumineux entre deux points */
function beam(x1, h1, y1, x2, h2, y2, w, r, g, b) {
  const v = R3D.tv.set(x2 - x1, h2 - h1, y2 - y1), L = v.length(); if (L < 1e-3) return; v.divideScalar(L); R3D.tq.setFromUnitVectors(R3D.up, v);
  R3D.pv.set((x1 + x2) / 2, (h1 + h2) / 2, (y1 + y2) / 2); R3D.sv.set(w, L, w); R3D.m4.compose(R3D.pv, R3D.tq, R3D.sv); R3D.beamP.putM(R3D.m4, r, g, b);
}
const quadAt = (P, x, y, w, d, h, ry, r, g, b) => P.put(x, h, y, ry, w, 1, d, r, g, b);
function outline(x, y, w, d, h, th, r, g, b) { const P = R3D.lineP; P.put(x + w / 2, h, y, 0, w + th, 1, th, r, g, b); P.put(x + w / 2, h, y + d, 0, w + th, 1, th, r, g, b); P.put(x, h, y + d / 2, 0, th, 1, d, r, g, b); P.put(x + w, h, y + d / 2, 0, th, 1, d, r, g, b); }
function rangeRing(i, x, y, r, col) { const o = R3D.rangeM[i]; o.visible = true; o.position.set(x, .09, y); o.scale.set(r, 1, r); o.children[0].material.color.set(col || 0xffffff); }
const MGLOW = { smelt: '#ff7a2a', forge: '#ffb52e', react: '#ff6aa8', synth: '#63cdfb', gener: '#ff8a4a', assem: '#5dffb0' };

R3D.dynTick = function (dt, T, acc) {
  const bio = BIOMES[W.biome], scale = R3D.r.getDrawingBufferSize(R3D.v2).y / (2 * Math.tan(R3D.cam.fov * Math.PI / 360)), t = R3D.t, night = 1 - (W.day ?? 1);
  /* particules venues de la simulation (même tableau qu'en 2D) */
  const pN = R3D.pN, pA = R3D.pA; pN.begin(); pA.begin();
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.l -= dt; if (p.l <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
    if (p.z === undefined) { p.z = p.sm ? (p.h || 1.2) : .35 + Math.random() * .3; p.vz = p.sm ? .55 : 1 + Math.random() * 2.2; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (!p.sm) { p.vx *= 1 - dt * 2.5; p.vy *= 1 - dt * 2.5; p.vz -= 7 * dt; if (p.z < .05) { p.z = .05; p.vz *= -.35; } } else { p.vx *= 1 - dt * .6; p.vy *= 1 - dt * .6; }
    const k = p.l / p.m, c = rgbOf(p.c);
    if (p.sm) pN.add(p.x, p.z, p.y, (p.s * 3) * (2.2 - k), k * .3, c[0], c[1], c[2]); else (p.gl ? pA : pN).add(p.x, p.z, p.y, p.s * 1.7, Math.min(1, k * 1.4), c[0], c[1], c[2]);
  }
  /* lueurs : machines actives, noyau, nids la nuit, liquides lumineux */
  const ga = .3 + night * .6;
  for (const b of W.list) {
    const cx = b.x + b.s / 2, cy = b.y + b.s / 2; if (!inView(cx, cy, 1)) continue;
    if (b.act && MGLOW[b.k]) { const c = rgbOf(MGLOW[b.k]); pA.add(cx, b.k === 'react' || b.k === 'forge' ? 1.4 : .9, cy, 2.6, ga * .5, c[0], c[1], c[2]); if (!REDUCED && (b.k === 'smelt' || b.k === 'gener' || b.k === 'forge') && Math.random() < dt * (b.k === 'smelt' ? 2.6 : 1.6) && parts.length < 240) parts.push({ x: b.k === 'smelt' ? b.x + .55 : b.x + .44, y: b.k === 'smelt' ? b.y + .58 : b.y + (Math.random() < .5 ? .7 : 1.3), vx: .2 + Math.random() * .15, vy: -.05, l: 2.2, m: 2.2, c: b.k === 'forge' ? '#ffd9a0' : '#d8d3cc', s: .22, sm: 1, h: b.k === 'smelt' ? 2.15 : b.k === 'gener' ? 1.5 : 1.6 }); if (b.k === 'smelt' && Math.random() < dt * 3) parts.push({ x: cx + .75, y: cy + (Math.random() - .5) * .5, vx: 1.2 + Math.random(), vy: (Math.random() - .5) * .6, l: .45, m: .45, c: '#ffcf6a', s: .05, gl: 1 }); }
    else if (b.k === 'laser') { const c = rgbOf('#63cdfb'); pA.add(cx + Math.cos(b.a || 0) * .63, .65, cy + Math.sin(b.a || 0) * .63, .5, ga * .5, c[0], c[1], c[2]); }
    else if (b.k === 'tesla') { const c = rgbOf('#b9a6ff'); pA.add(cx, 1.06, cy, 1.2 + Math.sin(t * 9 + b.id) * .2, ga * .6, c[0], c[1], c[2]); }
    if (b.k === 'gun' && b.rec > .7) { const c = rgbOf('#ffd27a'); pA.add(cx + Math.cos(b.a) * .72, .43, cy + Math.sin(b.a) * .72, 1.1, 1, c[0], c[1], c[2]); }
  }
  if (W.core) { const c = rgbOf(bio.acc), k = W.stage / STAGES.length; pA.add(W.core.x + 2, 1.3, W.core.y + 2, 3.2 + W.stage * .4, ga * (.45 + k * .4) + (W.core.pulse || 0) * .3, c[0], c[1], c[2]); if (W.launch >= 0) pA.add(W.core.x + 2, 2.6, W.core.y + 2, 6, .5, c[0], c[1], c[2]); }
  if (night > .2) for (const n of W.nests) { const c = rgbOf(bio.f[2]); pA.add(n.x + .5, .5, n.y + .5, 3.5, night * .6, c[0], c[1], c[2]); }
  /* faisceaux, tirs, ondes, météores */
  const BP = R3D.beamP, RP = R3D.ringP; BP.begin(); RP.begin();
  for (let i = beams.length - 1; i >= 0; i--) {
    const b = beams[i]; b.l -= dt; if (b.l <= 0) { beams.splice(i, 1); continue; } const k = b.l / b.m, c = rgbOf(b.c), P = b.pts;
    for (let j = 1; j < P.length; j++) { const q = P[j - 1], p = P[j], h0 = j === 1 ? (b.zig ? 1.06 : .65) : .5; if (b.zig) { let px = q[0], py = q[1], ph = h0; for (let s = 1; s <= 5; s++) { const u = s / 5, nx = lerp(q[0], p[0], u) + (s < 5 ? (Math.random() - .5) * .4 : 0), ny = lerp(q[1], p[1], u) + (s < 5 ? (Math.random() - .5) * .4 : 0), nh = lerp(h0, .5, u) + (s < 5 ? (Math.random() - .5) * .3 : 0); beam(px, ph, py, nx, nh, ny, .07, c[0] * k * 2, c[1] * k * 2, c[2] * k * 2); beam(px, ph, py, nx, nh, ny, .025, k * 2, k * 2, k * 2); px = nx; py = ny; ph = nh; } } else { beam(q[0], h0, q[1], p[0], .5, p[1], b.w * 1.1, c[0] * k * 1.6, c[1] * k * 1.6, c[2] * k * 1.6); beam(q[0], h0, q[1], p[0], .5, p[1], b.w * .35, k * 2.5, k * 2.5, k * 2.5); } }
  }
  for (const s of W.shots) { const a = s.a || 0, c = s.c === 2 ? rgbOf(bio.f[2]) : s.c === 1 ? rgbOf('#ffffff') : rgbOf('#ffd36b'), L = s.c === 2 ? .2 : .38, h = s.c === 2 ? .6 : .45; beam(s.x - Math.cos(a) * L, h, s.y - Math.sin(a) * L, s.x, h, s.y, s.c === 2 ? .07 : .035, c[0] * 2.2, c[1] * 2.2, c[2] * 2.2); pA.add(s.x, h, s.y, s.c === 2 ? .45 : .3, .9, c[0], c[1], c[2]); }
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.l -= dt; if (r.l <= 0) { rings.splice(i, 1); continue; } const k = 1 - r.l / r.m, R = lerp(r.r, r.R, 1 - (1 - k) * (1 - k)), c = rgbOf(r.c), a = (1 - k) * 1.3; RP.put(r.x, .12, r.y, 0, R, 1, R, c[0] * a, c[1] * a, c[2] * a); }
  /* élites et colosses : halo coloré au sol */
  for (const f of W.foes) { if ((!f.el && f.role !== 'boss') || !inView(f.x, f.y, 1)) continue; if (W.reveal && !W.reveal[clamp(f.y | 0, 0, W.N - 1) * W.N + clamp(f.x | 0, 0, W.N - 1)]) continue; const c = rgbOf(f.role === 'boss' ? '#ff3b30' : ELITES[f.el].c), R = f.r * 2.2 + Math.sin(t * 5 + f.id) * .08; RP.put(f.x, .1, f.y, 0, R, 1, R, c[0] * 1.6, c[1] * 1.6, c[2] * 1.6); pA.add(f.x, .35, f.y, f.r * 4, .35 + night * .3, c[0], c[1], c[2]); }
  if (W.mets) for (const m of W.mets) { const k = 1 - m.t / 2; RP.put(m.x, .1, m.y, 0, 1.6, 1, 1.6, 1.4 * (.4 + k), .3, .2); RP.put(m.x, .1, m.y, 0, 1.6 * (1 - k) + .05, 1, 1.6 * (1 - k) + .05, 1.2, .4, .25); if (m.t < .6) { const q = m.t / .6, x = m.x + q * 6, y = m.y - q * 3, h = q * 14; beam(x, h, y, x + 1.2, h + 2.6, y - .6, .16, 2, 1.3, .6); pA.add(x, h, y, 1.5, 1, 1, .8, .5); } }
  BP.end(); RP.end();
  /* météo */
  wxTick(T);
  overlayTick(t);
  pN.end(scale); pA.end(scale);
};

function wxTick(T) {
  const c = WXC[W.we], I = W.weI ?? 0, L = R3D.wxL, P = R3D.wxP; L.o.visible = P.o.visible = false; if (!c || I < .02 || REDUCED && c[0]) return;
  const D = R3D.dist, box = clamp(D * 1.7, 30, 110), w = c[0] ? L : P; w.o.visible = true; const u = w.u;
  u.uT.value = T % 1000; u.uC.value.set(V.cx, 0, V.cy); u.uBox.value.set(box, c[0] ? 16 : (W.we === 'brume' ? 4 : 12), box); u.uVel.value.set(c[2][0], c[2][1], c[2][2]); u.uLen.value = c[3]; u.uSize.value = c[4]; u.uSway.value = c[5];
  u.uCol.value.set(c[6]); u.uCol2.value.set(c[7]); u.uAlpha.value = c[8] * I * (W.day < .3 && !c[9] ? .7 : 1); u.uScale.value = R3D.r.getDrawingBufferSize(R3D.v2).y / (2 * Math.tan(R3D.cam.fov * Math.PI / 360));
  w.o.material.blending = c[9] ? THREE.AdditiveBlending : THREE.NormalBlending;
  const k = clamp(c[1] * (R3D.q.lvl >= 1 ? 1 : .5) * (box / 60) ** 2, .05, 1); w.o.geometry.setDrawRange(0, Math.floor(w.cnt * k) * (c[0] ? 2 : 1));
  if (W.we === 'blizzard' && I > .2) { /* traînées en plus des flocons */ L.o.visible = true; const v = L.u; v.uT.value = T % 1000; v.uC.value.copy(u.uC.value); v.uBox.value.set(box, 12, box); v.uVel.value.set(-16, -4, 3); v.uLen.value = 1.4; v.uCol.value.set('#ffffff'); v.uCol2.value.set('#ffffff'); v.uAlpha.value = .3 * I; v.uSway.value = 0; L.o.geometry.setDrawRange(0, Math.floor(L.cnt * .5) * 2); }
}

/* ---------- aperçus : outil, tracé, démolition, sélection, analyse, tutoriel ---------- */
function overlayTick(t) {
  const Q = R3D.quadP, Ln = R3D.lineP, Bx = R3D.boxP, Ar = R3D.arrowP; Q.begin(); Ln.begin(); Bx.begin(); Ar.begin();
  R3D.rangeM.forEach(o => o.visible = false); for (const k in R3D.ghostG) R3D.ghostG[k].visible = false;
  const v = R3D.view, x0 = Math.max(0, Math.floor(v.x0)), y0 = Math.max(0, Math.floor(v.y0)), x1 = Math.min(W.N - 1, Math.ceil(v.x1)), y1 = Math.min(W.N - 1, Math.ceil(v.y1)), H = .09;
  const g = R3D.grid; g.visible = !!UI.tool && R3D.dist < 80; if (g.visible) g.position.set(Math.round(V.cx), .07, Math.round(V.cy));
  /* minerai en surbrillance avec la foreuse */
  if (UI.tool === 'drill' && (x1 - x0) * (y1 - y0) < 9000) { const a = .55 + Math.sin(t * 4) * .25; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const o = W.ore[y * W.N + x]; if (o >= 0 && !at(x, y) && W.ter[y * W.N + x] === 0) { hexRGB(ITEMS[o].c === '#5a5964' ? '#d9d7e6' : ITEMS[o].c, a * 1.4); quadAt(Q, x + .5, y + .5, .92, .92, H, 0, PO.r, PO.g, PO.b); } } }
  /* trajet des ennemis */
  if (W.paths && !W.noWaves && (UI.cat === 'def' || W.nextWave < 15 || UI.view)) for (const p of W.paths) for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], ph = ((t * 1.6 - i * .5) % 1 + 1) % 1; if (ph > .55) continue; const u = ph / .55, x = lerp(a[0], b[0], u) + .5, y = lerp(a[1], b[1], u) + .5; if (!inView(x, y)) continue; const ry = -Math.atan2(b[1] - a[1], b[0] - a[0]); Ar.put(x, H + .02, y, ry, 1.2, 1, 1.2, 1.4, .18, .12); }
  /* constructions détruites à relever */
  for (const q of W.ghosts) if (!at(q.x, q.y) && inView(q.x, q.y)) { const s = B[q.k] ? B[q.k].s : 1; quadAt(Q, q.x + s / 2, q.y + s / 2, s * .94, s * .94, H, 0, 1, .35, .25); outline(q.x + .04, q.y + .04, s - .08, s - .08, H + .01, .05, 1, .55, .45); }
  /* analyse : rendement sous chaque machine */
  if (UI.view) for (const b of W.list) { if (!B[b.k] || (!B[b.k].r && b.k !== 'drill' && b.k !== 'gener') || !inView(b.x + 1, b.y + 1)) continue; const e = b.ef || 0; const c = e > .84 ? [.15, .75, .35] : e > .45 ? [1, .62, .1] : [1, .18, .12]; quadAt(Q, b.x + b.s / 2, b.y + b.s / 2, b.s + .2, b.s + .2, .06, 0, c[0] * 1.3, c[1] * 1.3, c[2] * 1.3); outline(b.x - .1, b.y - .1, b.s + .2, b.s + .2, .07, .08, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5); }
  /* sélection */
  const sel = UI.sel; if (sel && !sel.dead) { const p = .06 + Math.sin(t * 5) * .03; outline(sel.x - p, sel.y - p, sel.s + p * 2, sel.s + p * 2, H + .02, .07, 1, 1, 1); const D = B[sel.k]; if (D && D.rng) rangeRing(0, sel.x + sel.s / 2, sel.y + sel.s / 2, D.rng * (W.m.range || 1) * (1 + ((sel.lv || 1) - 1) * .1)); if (typeof perim === 'function' && (sel.k === 'unload' || sel.in)) for (const q of perim(sel)) { const tt = at(q[0], q[1]); if (tt && tt.k === 'belt' && tt.fr >> q[2] & 1) quadAt(Q, q[0] + .5, q[1] + .5, .3, .3, .2, Math.PI / 4, 1.5, .4, .25); } }
  /* portée du personnage pendant la construction */
  const pl = W.player; if (pl && !pl.dead && UI.tool && pl.reach && !W.lesson) rangeRing(2, pl.x, pl.y, pl.reach, 0x9fe6ff);
  /* tracé du convoyeur */
  if (UI.plan) {
    const ok = canPay(planCost(UI.plan)), P = UI.plan; for (const p of P) { quadAt(Q, p.x + .5, p.y + .5, .9, .9, .16, 0, ok ? 1.3 : 1.5, ok ? 1.3 : .25, ok ? 1.3 : .2); const d = p.d >= 0 ? p.d : UI.rot; Ar.put(p.x + .5, .2, p.y + .5, -d * Math.PI / 2, 1, 1, 1, ok ? 1.5 : 1.6, ok ? .45 : .2, ok ? .3 : .15); if (p.op === 'cross' || p.op === 'split' || p.op === 'tin' || p.op === 'tout') outline(p.x + .1, p.y + .1, .8, .8, .2, .06, 1.6, 1.6, 1.6); }
  }
  /* aperçu de pose */
  if (UI.ghost) {
    const q = UI.ghost, D = B[q.k] || { s: 1 }, s = D.s, bad = !!q.why, gm = ghostModel(q.k); gm.visible = true; const ry = (BELTLIKE[q.k] || D.dir || q.k === 'arm') ? -UI.rot * Math.PI / 2 : 0; gm.position.set(q.x + s / 2, 0, q.y + s / 2); gm.rotation.y = ry;
    R3D.ghostMat.emissive.setRGB(bad ? .5 : .05, bad ? .04 : .35, bad ? .02 : .12); R3D.ghostMat.color.setRGB(bad ? 1 : .8, bad ? .45 : 1, bad ? .4 : .85);
    quadAt(Q, q.x + s / 2, q.y + s / 2, s, s, .05, 0, bad ? 1.6 : .3, bad ? .2 : 1.3, bad ? .15 : .5); outline(q.x, q.y, s, s, .1, .06, bad ? 1.8 : .5, bad ? .25 : 1.8, bad ? .2 : .7);
    if (D.rng) rangeRing(1, q.x + s / 2, q.y + s / 2, D.rng * (W.m.range || 1), bad ? 0xff6a5a : 0xffffff);
  }
  /* plans : zone en cours de copie, aperçu du collage */
  if (UI.selR) { const r = UI.selR, x = Math.min(r.x0, r.x1), y = Math.min(r.y0, r.y1), w = Math.abs(r.x1 - r.x0) + 1, h = Math.abs(r.y1 - r.y0) + 1; quadAt(Q, x + w / 2, y + h / 2, w, h, .06, 0, .1, .55, 1); outline(x, y, w, h, .12, .08, .4, 1.2, 1.8); }
  if (UI.tool === 'paste' && UI.clip && UI.pasteAt) {
    const bp = UI.clip, ox = UI.pasteAt.x, oy = UI.pasteAt.y, ok = UI.pasteAt.ok || []; outline(ox - .08, oy - .08, bp.w + .16, bp.h + .16, .14, .07, 1.6, 1.6, 1.6);
    bp.L.forEach((e, i) => { const D = B[e[0]]; if (!D) return; const s = D.s, X = ox + e[1] + s / 2, Y = oy + e[2] + s / 2, g = ok[i] === 1, c = g ? [.12, .95, .38] : ok[i] === 2 ? [1, .62, .05] : [1, .1, .08]; quadAt(Q, X, Y, s * .94, s * .94, .1, 0, c[0], c[1], c[2]); if (!BELTLIKE[e[0]]) Bx.put(X, s * .3, Y, 0, s * .82, s * .6, s * .82, c[0], c[1], c[2]); if (BELTLIKE[e[0]] || D.dir || e[0] === 'arm') Ar.put(X, .22, Y, -e[3] * Math.PI / 2, 1, 1, 1, c[0], c[1], c[2]); });
  }
  if (UI.erase) for (const b of UI.erase) if (!b.dead) Bx.put(b.x + b.s / 2, b.s === 2 ? .7 : .4, b.y + b.s / 2, 0, b.s + .06, b.s === 2 ? 1.5 : .9, b.s + .06, 1.6, .15, .1);
  /* cible du tutoriel */
  if (UI.hint) for (const h of UI.hint) { const k = (t * 1.3) % 1, e = k * .5; outline(h.x, h.y, h.w, h.h, .12, .08, 1.6, 1.6, 1.6); outline(h.x - e, h.y - e, h.w + e * 2, h.h + e * 2, .12, .07 * (1 - k) + .01, 1.6 * (1 - k), .5 * (1 - k), .3 * (1 - k)); }
  Q.end(); Ln.end(); Bx.end(); Ar.end();
}
