/* Forge & Monster's — rendu 3D : modèles low-poly construits en code, dessinés en instances */
const M_HULL = '#efe8db', M_HULL2 = '#cdc4b3', M_SIDE = '#8f8778', M_INK = '#2a2c34', M_INK2 = '#4a4e5a', M_SIG = '#ff5534', M_MET = '#9aa3ad', M_COP = '#c27a3e';

/* ---------- fabrique de géométries : on empile des formes, une couleur par forme ---------- */
const GB = {
  P: [], N: [], C: [], tf: null, _c: null,
  reset() { this.P = []; this.N = []; this.C = []; this.tf = null; return this; },
  add(geo, m, col) {
    let g = geo.index ? geo.toNonIndexed() : geo; if (g !== geo) geo.dispose(); g.applyMatrix4(m); if (this.tf) g.applyMatrix4(this.tf); g.computeVertexNormals();
    const p = g.attributes.position.array, n = g.attributes.normal.array, c = lin3(col, this._c || (this._c = new THREE.Color()));
    for (let i = 0; i < p.length; i++) { this.P.push(p[i]); this.N.push(n[i]); } for (let i = 0; i < p.length; i += 3) this.C.push(c.r, c.g, c.b); g.dispose(); return this;
  },
  raw() { return this.P.length ? { p: new Float32Array(this.P), n: new Float32Array(this.N), c: new Float32Array(this.C) } : null; },
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.computeBoundingSphere(); return g; },
  box(w, h, d, x, y, z, col, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), mt(x, y + h / 2, z, rx, ry, rz), col); },
  boxC(w, h, d, x, y, z, col, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), mt(x, y, z, rx, ry, rz), col); },
  cyl(rt, rb, h, seg, x, y, z, col) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), mt(x, y + h / 2, z), col); },
  cylC(rt, rb, h, seg, x, y, z, col, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), mt(x, y, z, rx, ry, rz), col); },
  sph(r, x, y, z, col, sx = 1, sy = 1, sz = 1, det = 1) { return this.add(new THREE.IcosahedronGeometry(r, det), mt(x, y, z, 0, 0, 0, sx, sy, sz), col); },
  sphR(r, x, y, z, col, rx, ry, rz, sx = 1, sy = 1, sz = 1, det = 1) { return this.add(new THREE.IcosahedronGeometry(r, det), mt(x, y, z, rx, ry, rz, sx, sy, sz), col); },
  dod(r, x, y, z, col, sx = 1, sy = 1, sz = 1, ry = 0) { return this.add(new THREE.DodecahedronGeometry(r, 0), mt(x, y, z, 0, ry, 0, sx, sy, sz), col); },
  oct(r, x, y, z, col, sy = 1, ry = 0, rz = 0) { return this.add(new THREE.OctahedronGeometry(r, 0), mt(x, y, z, 0, ry, rz, 1, sy, 1), col); },
  cone(r, h, seg, x, y, z, col, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.ConeGeometry(r, h, seg), mt(x, y + h / 2, z, rx, ry, rz), col); },
  coneC(r, h, seg, x, y, z, col, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.ConeGeometry(r, h, seg), mt(x, y, z, rx, ry, rz), col); },
  tor(R, r, x, y, z, col, rx = 0, ry = 0, rz = 0, arc = TAU, ts = 14, rs = 5) { return this.add(new THREE.TorusGeometry(R, r, rs, ts, arc), mt(x, y, z, rx, ry, rz), col); },
  hemi(r, x, y, z, col, sy = 1, seg = 10) { return this.add(new THREE.SphereGeometry(r, seg, 5, 0, TAU, 0, Math.PI / 2), mt(x, y, z, 0, 0, 0, 1, sy, 1), col); },
  seg(ax, ay, az, bx, by, bz, t, col, t2) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 1e-3, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L));
    const m = new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), q, new THREE.Vector3(1, 1, 1)); return this.add(t2 ? new THREE.CylinderGeometry(t2, t, L, 6) : new THREE.BoxGeometry(t, L, t), m, col);
  }
};
function mt(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz)); }
const gbBuild = fn => { GB.reset(); fn(GB); return GB.geo(); };
const gbRaw = fn => { GB.reset(); fn(GB); return GB.raw(); };

/* ---------- réserve d'instances qui grandit toute seule ---------- */
class IPool {
  constructor(geo, mat, cap = 32, shadow = true, parent) { this.geo = geo; this.mat = mat; this.shadow = shadow; this.parent = parent || R3D.mg; this.n = 0; this.cap = 0; this.m = null; this.mk(cap); }
  mk(cap) {
    const old = this.m, m = new THREE.InstancedMesh(this.geo, this.mat, cap); m.frustumCulled = false; m.castShadow = this.shadow; m.receiveShadow = this.shadow;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); m.instanceColor.array.set(old.instanceColor.array); this.parent.remove(old); old.dispose && old.dispose(); }
    m.count = 0; this.cap = cap; this.m = m; this.parent.add(m); this.A = m.instanceMatrix.array; this.Cc = m.instanceColor.array;
  }
  begin() { this.n = 0; }
  next() { if (this.n >= this.cap) this.mk(this.cap * 2); return this.n++; }
  /* rotation autour de y, échelle, position : écrit directement la matrice */
  put(x, y, z, ry, sx = 1, sy = sx, sz = sx, r = 1, g = r, b = r) {
    const i = this.next(), A = this.A, o = i * 16, c = Math.cos(ry), s = Math.sin(ry);
    A[o] = c * sx; A[o + 1] = 0; A[o + 2] = -s * sx; A[o + 3] = 0; A[o + 4] = 0; A[o + 5] = sy; A[o + 6] = 0; A[o + 7] = 0; A[o + 8] = s * sz; A[o + 9] = 0; A[o + 10] = c * sz; A[o + 11] = 0; A[o + 12] = x; A[o + 13] = y; A[o + 14] = z; A[o + 15] = 1;
    const C = this.Cc, q = i * 3; C[q] = r; C[q + 1] = g; C[q + 2] = b; return i;
  }
  putM(m, r = 1, g = r, b = r) { const i = this.next(); m.toArray(this.A, i * 16); const C = this.Cc, q = i * 3; C[q] = r; C[q + 1] = g; C[q + 2] = b; return i; }
  end() { const m = this.m; m.count = this.n; m.visible = this.n > 0; if (this.n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
  dispose() { this.parent.remove(this.m); this.m.dispose && this.m.dispose(); }
}

/* ---------- pose d'une pièce mobile ---------- */
const PO = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, sy: 1, sz: 1, hide: 0, r: 1, g: 1, b: 1 };
function poReset() { PO.x = PO.y = PO.z = PO.rx = PO.ry = PO.rz = 0; PO.s = PO.sy = PO.sz = 1; PO.hide = 0; PO.r = PO.g = PO.b = 1; return PO; }
function poMatrix(parent, out) { R3D.eu.set(PO.rx, PO.ry, PO.rz, 'YXZ'); R3D.qt.setFromEuler(R3D.eu); R3D.pv.set(PO.x, PO.y, PO.z); R3D.sv.set(PO.s, PO.sy * PO.s, PO.sz * PO.s); R3D.m4c.compose(R3D.pv, R3D.qt, R3D.sv); return out.multiplyMatrices(parent, R3D.m4c); }
const _hc = typeof THREE !== 'undefined' ? new THREE.Color() : null;
const hexRGB = (h, k = 1) => { _hc.set(h).convertSRGBToLinear(); PO.r = _hc.r * k; PO.g = _hc.g * k; PO.b = _hc.b * k; };

/* ---------- constructions ---------- */
const plinth = (g, s) => g.box(s * .97, .08, s * .97, 0, 0, 0, M_INK2);
const act = (b, t, i = 0) => b.act ? 1.6 + Math.sin(t * 6 + i) * .35 : .16;
const MDEF = {
  drill: {
    body: g => { plinth(g, 2); g.box(1.56, .52, 1.56, 0, .08, 0, M_HULL); g.box(1.6, .07, 1.6, 0, .42, 0, M_SIG); g.box(1.3, .12, 1.3, 0, .6, 0, M_HULL2); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(.13, 1.15, .13, x * .62, .1, z * .62, M_INK); g.box(1.38, .1, .14, 0, 1.2, -.62, M_INK); g.box(1.38, .1, .14, 0, 1.2, .62, M_INK); g.box(.14, .1, 1.38, -.62, 1.2, 0, M_INK); g.box(.14, .1, 1.38, .62, 1.2, 0, M_INK); g.cylC(.12, .12, .5, 6, .86, .3, 0, M_INK2, 0, 0, Math.PI / 2); },
    glow: g => g.sph(.07, .62, .8, .62, '#7dffae', 1, 1, 1, 0),
    gc: (b, t) => b.act ? (W.sat < .95 ? [1.8, 1.4, .2] : [1, 1.8, 1]) : [1.8, .3, .2],
    parts: [{ geo: g => { g.cyl(.44, .44, .1, 8, 0, 0, 0, M_INK); for (let k = 0; k < 3; k++) g.box(.86, .06, .1, 0, .1, 0, M_SIG, 0, k * TAU / 3); g.cyl(.08, .08, .55, 6, 0, .1, 0, M_MET); g.coneC(.2, .35, 6, 0, -.1, 0, M_MET, Math.PI); }, pose: (b, t) => { PO.y = .72 + (b.act ? Math.sin(t * 9) * .025 : 0); PO.ry = b.a || 0; } }]
  },
  smelt: {
    body: g => { plinth(g, 2); g.box(1.76, .34, 1.66, 0, .08, 0, '#5b4a44'); g.box(1.42, .68, 1.3, -.05, .4, 0, M_HULL); g.box(1.52, .1, 1.4, -.05, 1.08, 0, M_HULL2); g.cyl(.17, .21, 1.05, 8, -.45, 1.08, -.42, M_INK); g.cyl(.23, .23, .08, 8, -.45, 2.08, -.42, M_SIG); g.box(.12, .5, .86, .68, .38, 0, M_INK); g.cyl(.34, .38, .12, 10, .25, 1.16, .25, M_INK2); },
    glow: g => { g.box(.06, .38, .66, .74, .44, 0, '#ff7a2a'); g.cyl(.27, .27, .03, 10, .25, 1.27, .25, '#ffc04d'); },
    gc: (b, t) => { const k = act(b, t); return [k, k * .9, k * .8]; }
  },
  assem: {
    body: g => { plinth(g, 2); g.box(1.74, .3, 1.74, 0, .08, 0, M_HULL2); g.box(1.2, .07, 1.2, 0, .38, 0, M_INK2); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(.17, .85, .17, x * .72, .38, z * .72, M_HULL); g.box(1.62, .1, .18, 0, 1.23, -.72, M_HULL); g.box(1.62, .1, .18, 0, 1.23, .72, M_HULL); g.box(.18, .1, 1.62, -.72, 1.23, 0, M_HULL); g.box(.18, .1, 1.62, .72, 1.23, 0, M_HULL); g.box(1.64, .05, .05, 0, 1.18, -.72, M_SIG); g.box(1.64, .05, .05, 0, 1.18, .72, M_SIG); },
    glow: g => g.sph(.12, 0, .55, 0, '#5dffb0', 1, 1, 1, 0),
    gc: (b, t) => { const k = b.act ? 1.2 + Math.abs(Math.sin(t * 5)) * 1.2 : .12; return [k, k, k]; },
    parts: [{ n: 2, geo: g => { g.cyl(.11, .13, .22, 8, 0, 0, 0, M_INK); g.box(.62, .08, .08, .3, .22, 0, M_SIG); g.seg(.6, .26, 0, .62, .05, 0, .06, M_INK); g.sph(.06, .62, .04, 0, M_HULL, 1, 1, 1, 0); }, pose: (b, t, i) => { const s = i ? -1 : 1; PO.x = s * .5; PO.z = s * .5; PO.y = .42; PO.ry = (i ? Math.PI : 0) + Math.PI / 4 + (b.act ? Math.sin(t * 5 + i * 2) * .9 : .5); } }]
  },
  forge: {
    body: g => { plinth(g, 2); g.cyl(.92, .96, .34, 8, 0, .08, 0, M_INK2); g.cyl(.7, .82, .55, 8, 0, .42, 0, M_HULL); g.cyl(.56, .66, .12, 8, 0, .97, 0, M_HULL2); for (let k = 0; k < 4; k++) g.box(.1, .5, .34, Math.cos(k * TAU / 4 + .4) * .8, .42, Math.sin(k * TAU / 4 + .4) * .8, M_SIG, 0, -(k * TAU / 4 + .4)); },
    glow: g => g.sph(.27, 0, 1.38, 0, '#ffb52e', 1, 1, 1, 1),
    gc: (b, t) => { const k = act(b, t); return [k, k, k]; },
    parts: [{ n: 3, geo: g => g.tor(1, .07, 0, 0, 0, '#d8b45a', 0, 0, 0, TAU * .72, 16, 4), pose: (b, t, i) => { const sp = b.act ? 1 : .15; PO.y = 1.38; PO.s = .5 + i * .1; PO.rx = t * (1.1 + i * .4) * sp + i; PO.rz = t * (.7 + i * .3) * sp + i * 2; PO.ry = i * 1.3; } }]
  },
  synth: {
    body: g => { plinth(g, 2); g.cyl(.86, .92, .3, 6, 0, .08, 0, M_HULL2); g.cyl(.5, .6, .14, 6, 0, .38, 0, M_INK2); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.box(.15, 1.12, .15, x * .6, .38, z * .6, M_HULL); g.box(.17, .12, .17, x * .6, 1.5, z * .6, M_SIG); } g.tor(.62, .05, 0, 1.58, 0, M_INK, Math.PI / 2); },
    glow: g => g.tor(.42, .03, 0, .53, 0, '#63cdfb', Math.PI / 2),
    gc: (b, t) => { const k = act(b, t) * .8; return [k, k, k]; },
    parts: [{ glow: 1, geo: g => g.oct(.26, 0, 0, 0, '#7fe0ff', 1.7), pose: (b, t) => { PO.y = 1.05 + (b.act ? Math.sin(t * 3) * .06 : 0); PO.ry = t * (b.act ? 1.6 : .2); const k = b.act ? 1.6 : .35; PO.r = PO.g = PO.b = k; } }]
  },
  react: {
    body: g => { plinth(g, 2); g.cyl(.96, 1, .3, 10, 0, .08, 0, M_INK2); g.cyl(.74, .86, .58, 10, 0, .38, 0, M_HULL); g.hemi(.66, 0, .96, 0, M_HULL2, .55); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.cyl(.15, .19, .82, 8, x * .74, .08, z * .74, M_HULL); g.cyl(.2, .2, .07, 8, x * .74, .6, z * .74, M_SIG); } },
    glow: g => g.sph(.24, 0, 1.42, 0, '#ff6aa8', 1, 1, 1, 1),
    gc: (b, t) => { const k = act(b, t); return [k, k, k]; },
    parts: [{ n: 3, glow: 1, geo: g => g.sph(.075, 0, 0, 0, '#ffd1e4', 1, 1, 1, 0), pose: (b, t, i) => { const q = t * (b.act ? 2.4 : .3) + i * 2.094; PO.x = Math.cos(q) * .48; PO.z = Math.sin(q) * .48; PO.y = 1.42 + Math.sin(q * 2) * .1; const k = b.act ? 1.5 : .3; PO.r = PO.g = PO.b = k; } }]
  },
  solar: {
    body: g => { plinth(g, 2); g.cyl(.08, .11, .55, 6, 0, .08, 0, M_MET); g.tf = mt(0, .66, 0, 0, 0, .32); g.boxC(1.86, .06, 1.86, 0, 0, 0, M_HULL2); g.boxC(1.76, .04, 1.76, 0, .04, 0, '#1f3b70'); for (let k = -1; k <= 1; k++) { g.boxC(.025, .02, 1.76, k * .44, .065, 0, '#9fb7dd'); g.boxC(1.76, .02, .025, 0, .065, k * .44, '#9fb7dd'); } g.tf = null; }
  },
  gener: {
    body: g => { plinth(g, 2); g.box(1.6, .62, 1.12, 0, .08, 0, M_HULL2); for (const z of [-1, 1]) g.cylC(.25, .25, 1.42, 10, 0, .44, z * .66, M_INK2, 0, 0, Math.PI / 2); for (const z of [-1, 1]) { g.cyl(.1, .12, .75, 6, -.56, .7, z * .3, M_INK); g.cyl(.13, .13, .06, 6, -.56, 1.45, z * .3, M_SIG); } g.cyl(.44, .44, .1, 10, .2, .7, 0, M_INK); },
    glow: g => { g.box(.04, .16, .8, .81, .32, 0, '#ff8a4a'); },
    gc: (b, t) => { const k = act(b, t); return [k, k, k]; },
    parts: [{ geo: g => { g.cyl(.07, .07, .08, 6, 0, 0, 0, M_INK2); for (let k = 0; k < 4; k++) g.box(.38, .025, .13, .2, .02, 0, M_MET, .35, k * Math.PI / 2); }, pose: (b, t) => { PO.x = .2; PO.y = .8; PO.ry = b.a || 0; } }]
  },
  gun: {
    body: g => { g.cyl(.4, .46, .16, 8, 0, 0, 0, M_INK2); g.cyl(.31, .35, .12, 8, 0, .16, 0, M_HULL2); },
    parts: [
      { geo: g => { g.box(.44, .26, .4, -.03, 0, 0, M_HULL); g.box(.3, .06, .42, -.08, .26, 0, M_SIG); for (const z of [-1, 1]) { g.cylC(.045, .05, .48, 6, .38, .15, z * .08, M_INK, 0, 0, Math.PI / 2); g.cylC(.06, .06, .08, 6, .6, .15, z * .08, M_INK2, 0, 0, Math.PI / 2); } }, pose: (b) => { PO.y = .28; PO.ry = -(b.a || 0); const r = (b.rec || 0) * .07; PO.x = -Math.cos(b.a || 0) * r; PO.z = -Math.sin(b.a || 0) * r; } },
      { glow: 1, geo: g => { g.oct(.11, 0, 0, 0, '#ffd27a', .7); g.oct(.07, .1, 0, 0, '#fff4c0', .6); }, pose: (b) => { const r = b.rec || 0; if (r < .55) { PO.hide = 1; return; } const a = b.a || 0; PO.x = Math.cos(a) * .72; PO.z = Math.sin(a) * .72; PO.y = .43; PO.ry = -a; PO.s = .6 + (r - .55) * 3; PO.r = PO.g = PO.b = 2.2; } }
    ]
  },
  laser: {
    body: g => { g.cyl(.4, .46, .16, 6, 0, 0, 0, M_INK2); g.cyl(.2, .27, .36, 6, 0, .16, 0, M_HULL); g.cyl(.24, .24, .05, 6, 0, .46, 0, M_SIG); },
    parts: [
      { geo: g => { g.box(.32, .28, .3, 0, 0, 0, M_HULL); g.cylC(.075, .09, .52, 8, .36, .15, 0, M_HULL2, 0, 0, Math.PI / 2); for (const z of [-1, 1]) g.box(.3, .2, .03, .05, .04, z * .17, M_INK); }, pose: (b) => { PO.y = .5; PO.ry = -(b.a || 0); } },
      { glow: 1, geo: g => g.sph(.07, 0, 0, 0, '#63cdfb', 1, 1, 1, 0), pose: (b) => { const a = b.a || 0; PO.x = Math.cos(a) * .63; PO.z = Math.sin(a) * .63; PO.y = .65; const k = .7 + (b.rec || 0) * 2; PO.r = PO.g = PO.b = k; } }
    ]
  },
  tesla: {
    body: g => { g.cyl(.38, .44, .16, 8, 0, 0, 0, M_INK2); g.cyl(.09, .13, .82, 6, 0, .16, 0, M_MET); for (const [y, r] of [[.38, .22], [.58, .18], [.78, .14]]) g.tor(r, .05, 0, y, 0, M_COP, Math.PI / 2, 0, 0, TAU, 10, 4); },
    glow: g => g.sph(.15, 0, 1.06, 0, '#c4b2ff', 1, 1, 1, 1),
    gc: (b, t) => { const k = .7 + (b.rec || 0) * 2 + (Math.sin(t * 23 + b.id) > .7 ? .5 : 0); return [k, k, k]; }
  },
  wall: { body: g => { g.box(.98, .62, .98, 0, 0, 0, M_HULL2); g.box(.84, .12, .84, 0, .62, 0, M_HULL); g.box(.99, .05, .99, 0, .44, 0, M_SIDE); } },
  repair: {
    body: g => { g.box(.82, .12, .82, 0, 0, 0, M_INK2); g.cyl(.32, .34, .05, 10, 0, .12, 0, M_HULL); g.box(.42, .02, .1, 0, .17, 0, M_SIG); g.box(.1, .02, .42, 0, .17, 0, M_SIG); },
    parts: [
      { geo: g => { g.sph(.11, 0, 0, 0, M_HULL, 1.2, .55, 1.2); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(.14, .02, .03, x * .1, .03, z * .1, M_INK, 0, Math.PI / 4); }, pose: (b, t) => { const r = b.a || 0; PO.x = Math.cos(r) * .42; PO.z = Math.sin(r) * .36; PO.y = .72 + Math.sin(t * 3) * .05; PO.ry = -r; } },
      { glow: 1, geo: g => g.sph(.05, 0, 0, 0, '#7dffbe', 1, 1, 1, 0), pose: (b, t) => { const r = b.a || 0; PO.x = Math.cos(r) * .42; PO.z = Math.sin(r) * .36; PO.y = .66 + Math.sin(t * 3) * .05; const k = b.act ? 2 : .5; PO.r = PO.g = PO.b = k; } }
    ]
  },
  unload: {
    body: g => { g.box(.88, .42, .88, 0, 0, 0, M_HULL); g.box(.9, .06, .9, 0, .32, 0, M_SIG); g.coneC(.3, .3, 4, 0, .58, 0, M_INK2, Math.PI, Math.PI / 4); g.box(.26, .1, .12, .2, .43, 0, M_INK); },
    glow: g => g.tor(.33, .035, 0, .45, 0, '#ffffff', Math.PI / 2, 0, 0, TAU, 12, 3),
    gc: (b) => { if (b.f >= 0 && ITEMS[b.f]) { hexRGB(ITEMS[b.f].c, 1.5); return [PO.r, PO.g, PO.b]; } return [.4, .4, .4]; }
  },
  arm: {
    body: g => { g.cyl(.3, .34, .12, 8, 0, 0, 0, M_INK2); g.cyl(.12, .14, .22, 8, 0, .12, 0, M_HULL2); g.box(.1, .02, .5, .3, .121, 0, M_SIG); },
    parts: [{ geo: g => { g.cylC(.08, .08, .14, 8, 0, 0, 0, M_INK, Math.PI / 2); g.box(.62, .08, .08, .3, -.04, 0, M_SIG); g.seg(.6, 0, 0, .62, -.22, 0, .05, M_INK); g.box(.06, .08, .16, .64, -.3, 0, M_HULL); }, pose: (b, t) => { PO.y = .4; const sw = b.act || b.hold ? (Math.sin(t * 4 + b.id) + 1) / 2 : 0; PO.ry = Math.PI * (1 - sw); } }]
  },
  munit: {
    body: g => { plinth(g, 2); g.box(1.7, .32, 1.6, 0, .08, 0, M_HULL2); g.box(1.3, .5, 1.1, -.1, .4, 0, M_HULL); g.box(1.36, .06, 1.16, -.1, .78, 0, M_SIG); for (let k = 0; k < 4; k++) { g.cyl(.07, .07, .3, 6, .62, .4, -.45 + k * .3, '#c9a44a'); g.cone(.07, .1, 6, .62, .7, -.45 + k * .3, '#8a7a6a'); } g.cyl(.12, .14, .5, 6, -.5, .9, .3, M_INK); },
    glow: g => g.box(.04, .12, .7, .56, .55, 0, '#ffd27a'),
    gc: (b, t) => { const k = act(b, t); return [k, k, k]; },
    parts: [{ geo: g => { g.box(.5, .08, .1, .22, 0, 0, M_INK); g.box(.1, .18, .14, .45, -.14, 0, M_SIG); }, pose: (b, t) => { PO.x = -.1; PO.y = 1.0; PO.ry = b.act ? Math.sin(t * 3) * 1.2 : 0; } }]
  },
  chest: { body: g => { g.box(.82, .5, .78, 0, 0, 0, '#a5774a'); g.box(.86, .1, .82, 0, .5, 0, M_HULL2); for (const x of [-.3, .3]) g.box(.06, .52, .8, x, 0, 0, M_INK); g.box(.12, .14, .04, 0, .36, .4, M_SIG); } },
  pole: {
    body: g => { g.box(.3, .06, .3, 0, 0, 0, M_INK2); g.cyl(.045, .065, 1.65, 6, 0, .06, 0, '#6d5a45'); g.box(.56, .06, .06, 0, 1.55, 0, '#6d5a45'); for (const x of [-.24, .24]) g.cyl(.035, .045, .1, 6, x, 1.61, 0, M_HULL); },
    glow: g => g.sph(.04, 0, 1.75, 0, '#7fdcff', 1, 1, 1, 0),
    gc: () => { const k = (W.sat ?? 1) > .95 ? 1.5 : .35; return [k, k, k]; }
  },
  generic: {
    body: (g, s = 1) => { plinth(g, s); g.box(s * .8, .55, s * .8, 0, .08, 0, M_HULL); g.box(s * .82, .06, s * .82, 0, .45, 0, M_SIG); g.box(s * .55, .12, s * .55, 0, .63, 0, M_INK2); },
    glow: (g, s = 1) => g.sph(.06, s * .32, .7, s * .32, '#7dffae', 1, 1, 1, 0),
    gc: (b, t) => { const k = act(b, t); return [k, k, k]; }
  }
};
/* modèle par défaut quand une extension ajoute une construction sans modèle 3D */
function mkBM(k) {
  const D = MDEF[k] || MDEF.generic, s = B[k]?.s || 1, gen = !MDEF[k];
  const bm = { k, s, def: D, dir: !!(B[k]?.dir) || k === 'arm' };
  bm.body = new IPool(gbBuild(g => D.body(g, s)), R3D.matSolid, 16);
  if (D.glow) bm.glow = new IPool(gbBuild(g => D.glow(g, s)), R3D.matGlow, 16, false);
  bm.parts = (D.parts || []).map(p => ({ n: p.n || 1, pose: p.pose, pool: new IPool(gbBuild(p.geo), p.glow ? R3D.matGlow : R3D.matSolid, 16, !p.glow), glow: p.glow, geo: p.geo }));
  bm.gen = gen; return bm;
}
R3D.bm = k => R3D.BM[k] || (R3D.BM[k] = mkBM(k));

/* ---------- convoyeurs ---------- */
function beltGeos() {
  /* droit : de -x à +x ; courbe 1 : entre par -z (haut), sort par +x ; courbe 2 : entre par +z */
  const out = {};
  out.frame0 = gbBuild(g => { g.box(1.0, .06, .84, 0, 0, 0, M_INK2); for (const z of [-1, 1]) { g.box(1.0, .1, .08, 0, .04, z * .42, M_INK); g.box(1.0, .02, .09, 0, .14, z * .42, M_SIDE); } });
  const curveFrame = sgn => gbBuild(g => {
    const cx = .5, cz = -.5 * sgn; g.box(.84, .06, .84, .04, 0, -.04 * sgn, M_INK2);
    for (const R of [.08, .92]) for (let k = 0; k < 5; k++) { const a0 = k / 5 * Math.PI / 2, a1 = (k + 1) / 5 * Math.PI / 2, am = (a0 + a1) / 2, L = R * (a1 - a0) + .02; const px = cx - Math.cos(am) * R, pz = cz + Math.sin(am) * R * sgn; if (R < .1) continue; g.box(L, .1, .08, px, .04, pz, M_INK, 0, sgn > 0 ? am - Math.PI / 2 : -(am - Math.PI / 2)); g.box(L, .02, .09, px, .14, pz, M_SIDE, 0, sgn > 0 ? am - Math.PI / 2 : -(am - Math.PI / 2)); }
    g.cyl(.08, .08, .16, 6, cx, 0, cz, M_INK);
  });
  out.frame1 = curveFrame(1); out.frame2 = curveFrame(-1);
  /* surfaces texturées : u le long du tapis */
  const strip = (pts) => { const g = new THREE.BufferGeometry(), P = [], U = [], Nn = []; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]]; const quad = [[a.l, a.ul, 0], [a.r, a.ul, 1], [b.r, b.ul, 1], [a.l, a.ul, 0], [b.r, b.ul, 1], [b.l, b.ul, 0]]; for (const [p, u, v] of quad) { P.push(p[0], .125, p[1]); U.push(u, v); Nn.push(0, 1, 0); } } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeBoundingSphere(); return g; };
  const w = .37; out.surf0 = strip([0, 1].map(k => ({ l: [-.5 + k, -w], r: [-.5 + k, w], ul: k })));
  for (const sgn of [1, -1]) { const pts = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI / 2, cx = .5, cz = -.5 * sgn; const ca = Math.cos(a), sa = Math.sin(a); /* centre de l'arc à (cx, cz), rayon .5 */ const px = (R) => [cx - ca * R, cz + sa * R * sgn]; pts.push(sgn > 0 ? { l: px(.5 - w), r: px(.5 + w), ul: k / 8 * .8 } : { l: px(.5 + w), r: px(.5 - w), ul: k / 8 * .8 }); } out['surf' + (sgn > 0 ? 1 : 2)] = strip(pts); }
  /* les courbes partent du bord -z ou +z : on les fait pivoter pour que u avance dans le sens du tapis */
  out.pont = gbBuild(g => { g.box(.92, .16, .92, 0, -.17, 0, '#6b5a45'); g.box(.95, .03, .95, 0, -.02, 0, '#3e342b'); });
  out.split = gbBuild(g => { g.box(.5, .34, .9, 0, .1, 0, M_HULL); g.box(.52, .05, .92, 0, .3, 0, M_SIG); g.box(.16, .2, .16, -.1, .44, 0, M_INK); });
  out.sort = gbBuild(g => { g.box(.5, .34, .9, 0, .1, 0, M_HULL2); g.box(.52, .05, .92, 0, .3, 0, M_INK); g.cyl(.12, .14, .08, 8, 0, .44, 0, M_INK2); });
  out.sortG = gbBuild(g => g.sph(.09, 0, .56, 0, '#ffffff', 1, .7, 1, 1));
  out.arrow = gbBuild(g => { g.boxC(.2, .03, .06, -.06, .16, 0, '#ffffff'); g.coneC(.09, .14, 3, .07, .16, 0, '#ffffff', 0, 0, -Math.PI / 2); });
  out.cross = gbBuild(g => { g.box(1, .06, 1, 0, 0, 0, M_INK2); g.box(.92, .05, .2, 0, .05, 0, '#34363e'); for (const z of [-1, 1]) g.box(.78, .26, .07, 0, .04, z * .43, M_HULL2); g.box(.82, .05, .82, 0, .27, 0, M_INK); g.box(.86, .04, .86, 0, .32, 0, M_HULL); g.box(.6, .01, .1, 0, .36, 0, M_SIG, 0, Math.PI / 2); });
  out.tun = gbBuild(g => { g.box(.5, .48, .94, .22, 0, 0, M_HULL); g.box(.52, .06, .96, .22, .42, 0, M_SIG); g.box(.06, .3, .66, -.04, .05, 0, '#121318'); g.coneC(.12, .18, 3, .28, .52, 0, M_INK, 0, 0, -Math.PI / 2); });
  return out;
}

/* ---------- ressources sur les tapis ---------- */
function itemGeo(i) {
  const c = ITEMS[i] ? ITEMS[i].c : '#cccccc', d = ITEMS[i] ? ITEMS[i].d : '#666666';
  return gbBuild(g => {
    switch (i) {
      case FER: case CUI: case CAR: g.dod(.13, 0, .1, 0, c, 1, .8, 1); g.dod(.07, .07, .16, .04, d, 1, 1, 1, 1); break;
      case CRI: g.oct(.11, 0, .14, 0, c, 1.5); g.oct(.06, .07, .1, .05, d, 1.4); break;
      case PLA: g.box(.3, .05, .3, 0, .03, 0, c); g.box(.3, .04, .3, .02, .08, .02, d, 0, .3); break;
      case CIR: g.box(.3, .04, .24, 0, .03, 0, c); g.box(.08, .04, .08, .04, .07, 0, '#e8c35a'); g.box(.24, .015, .02, 0, .07, .07, '#e8c35a'); break;
      case ALL: g.box(.3, .1, .16, 0, .03, 0, c); g.box(.24, .04, .12, 0, .13, 0, mix(c, '#ffffff', .3)); break;
      case QUA: g.oct(.12, 0, .15, 0, c, 1.3); break;
      case NOY: g.sph(.12, 0, .14, 0, c, 1, 1, 1, 1); break;
      default: if (i === 9) { for (let k = 0; k < 3; k++) { g.cyl(.04, .04, .16, 6, (k - 1) * .09, .03, 0, '#c9a44a'); g.cone(.04, .06, 6, (k - 1) * .09, .19, 0, '#8a7a6a'); } } else g.box(.2, .2, .2, 0, .03, 0, c);
    }
  });
}

/* ---------- ennemis : silhouettes par type, palette du biome ---------- */
function legGeo(len, t, col) { return gbBuild(g => { g.seg(0, 0, 0, 0, .25 * len, .55 * len, t, col); g.seg(0, .25 * len, .55 * len, 0, -.55 * len, .95 * len, t * .8, col); }); }
function foeDef(k, P) {
  const [b, s, gl] = P, light = mix(b, '#ffffff', .3), wl = (f, t, i, q) => Math.sin((f.ph || 0) * 1.57 + i * 2.1 + q);
  const side = i => (i % 2 ? -1 : 1);
  switch (k) {
    case 'scarab': return { body: g => { g.sph(.72, -.1, .48, 0, b, 1.1, .6, .9); g.box(1.3, .04, .05, -.15, .88, 0, s); g.sph(.32, .62, .38, 0, s, 1, .7, 1); for (const z of [-1, 1]) g.sph(.26, -.25, .62, z * .3, light, 1.1, .4, .6); }, glow: g => { g.coneC(.1, .55, 5, .95, .58, 0, gl, 0, 0, -1.1); for (const z of [-1, 1]) g.sph(.06, .86, .44, z * .14, gl, 1, 1, 1, 0); },
      parts: [{ n: 6, geo: g => { g.seg(0, 0, 0, 0, .1, .5, .09, s); g.seg(0, .1, .5, 0, -.3, .75, .07, s); }, pose: (f, t, i) => { const q = side(i), k2 = i >> 1; PO.x = .35 - k2 * .38; PO.y = .32; PO.ry = (q > 0 ? 0 : Math.PI) + wl(f, t, k2, q) * .35; } }] };
    case 'trilo': return { body: g => { for (let i = 0; i < 6; i++) g.sph(.26, .5 - i * .27, .3, 0, i % 2 ? s : b, .55, .5, 1 - i * .11); g.sph(.48, .72, .26, 0, b, .7, .38, 1); g.box(1.6, .03, .04, -.1, .5, 0, light); }, glow: g => { for (const z of [-1, 1]) g.sph(.06, .98, .36, z * .2, gl, 1, 1, 1, 0); },
      parts: [{ n: 10, geo: g => g.seg(0, 0, 0, 0, -.18, .55, .06, s), pose: (f, t, i) => { const q = side(i), k2 = i >> 1; PO.x = .55 - k2 * .3; PO.y = .22; PO.ry = (q > 0 ? 0 : Math.PI) + Math.sin((f.ph || 0) * 3 + k2 * 1.3 + q) * .4; } }] };
    case 'nano': return { body: g => g.sph(.16, 0, .55, 0, s, 1, 1, 1, 0), glow: g => g.sph(.12, 0, .55, 0, gl, 1, 1, 1, 0),
      parts: [{ n: 7, geo: g => g.boxC(.34, .34, .34, 0, 0, 0, b, .6, .6, 0), pose: (f, t, i) => { const a = i / 7 * TAU + t * 2.2 + (f.ph || 0), r = i ? .5 + (i % 2) * .18 : 0; PO.x = Math.cos(a) * r; PO.z = Math.sin(a) * r; PO.y = .55 + Math.sin(t * 4 + i) * .2; PO.rx = t * 3 + i; PO.ry = t * 2 + i; } },
        { n: 7, glow: 1, geo: g => g.sph(.1, 0, 0, 0, gl, 1, 1, 1, 0), pose: (f, t, i) => { const a = i / 7 * TAU + t * 2.2 + (f.ph || 0), r = i ? .5 + (i % 2) * .18 : 0; PO.x = Math.cos(a) * r; PO.z = Math.sin(a) * r; PO.y = .55 + Math.sin(t * 4 + i) * .2; PO.s = 1.9; } }] };
    case 'worm': return { body: g => { g.sph(.42, .72, .45, 0, s, 1, .95, 1); for (let k = 0; k < 6; k++) g.coneC(.07, .3, 4, .95, .45 + Math.sin(k / 6 * TAU) * .28, Math.cos(k / 6 * TAU) * .28, light, 0, 0, -Math.PI / 2); }, glow: g => g.sph(.2, .98, .45, 0, gl, .4, 1, 1, 0),
      parts: [{ n: 6, geo: g => { g.sph(.4, 0, 0, 0, b, 1, 1, 1); g.tor(.36, .06, 0, 0, 0, s, 0, Math.PI / 2, 0, TAU, 10, 3); }, pose: (f, t, i) => { const ph = (f.ph || 0) * 1.5; PO.x = .38 - i * .34; PO.z = Math.sin(i * 1.2 + ph) * .22 * (i / 5 + .2); PO.y = .38 + Math.abs(Math.sin(ph + i)) * .08; PO.s = 1 - i * .08; } }] };
    case 'raptor': return { body: g => { g.sph(.45, 0, .82, 0, b, 1.25, .78, .7); g.coneC(.28, 1.15, 6, -.85, .9, 0, b, 0, 0, Math.PI / 2 + .1); g.seg(.35, .95, 0, .62, 1.25, 0, .2, b); g.sph(.24, .78, 1.3, 0, b, 1.5, .8, .8); g.box(.32, .08, .22, .86, 1.12, 0, s); for (let k = 0; k < 5; k++) g.coneC(.06, .25, 4, .2 - k * .25, 1.22 - k * .02, 0, s); for (const z of [-1, 1]) g.seg(.35, .75, z * .18, .55, .55, z * .2, .07, s); }, glow: g => { for (const z of [-1, 1]) g.sph(.05, .95, 1.36, z * .12, gl, 1, 1, 1, 0); },
      parts: [{ n: 2, geo: g => { g.seg(0, 0, 0, .12, -.42, 0, .17, s); g.seg(.12, -.42, 0, -.08, -.75, 0, .12, s); g.box(.32, .07, .16, .04, -.82, 0, s); }, pose: (f, t, i) => { PO.y = .82; PO.z = i ? -.24 : .24; PO.rz = Math.sin((f.ph || 0) * 1.5 + i * Math.PI) * .55; } }] };
    case 'spider': return { body: g => { g.sph(.42, 0, .62, 0, s, 1, .6, 1); g.sph(.55, -.6, .7, 0, b, 1.15, .75, 1); g.box(.4, .08, .5, -.6, 1.05, 0, light); }, glow: g => { g.sph(.13, .38, .68, 0, gl, 1, 1, 1, 0); for (const z of [-1, 1]) g.sph(.05, .34, .78, z * .2, gl, 1, 1, 1, 0); },
      parts: [{ n: 8, geo: g => { g.seg(0, 0, 0, 0, .38, .55, .09, s); g.seg(0, .38, .55, 0, -.62, .95, .07, b); }, pose: (f, t, i) => { const q = side(i), k2 = i >> 1; PO.x = .25 - k2 * .2; PO.y = .62; PO.ry = (q > 0 ? -(k2 - 1.5) * .38 : Math.PI + (k2 - 1.5) * .38) + Math.sin((f.ph || 0) * 1.57 + k2 * 2 + q) * .22; } }] };
    case 'golem': return { body: g => { g.box(.95, .85, 1.15, 0, .55, 0, b, 0, .08, .05); g.box(.98, .05, .3, 0, 1.2, 0, s, 0, .1); g.box(.42, .36, .46, .28, 1.4, 0, s, 0, -.08); g.box(.6, .3, .9, -.05, .55, 0, s); }, glow: g => { g.box(.05, .34, .34, .52, .85, 0, gl, 0, 0, .05); for (const z of [-1, 1]) g.box(.04, .07, .08, .5, 1.55, z * .1, gl); },
      parts: [{ n: 2, geo: g => { g.box(.34, .78, .34, 0, -.78, 0, b, 0, 0, .05); g.box(.38, .22, .38, 0, -.95, 0, s); }, pose: (f, t, i) => { PO.y = 1.28; PO.z = i ? -.78 : .78; PO.rz = Math.sin((f.ph || 0) * 1.57 + i * Math.PI) * .45 + (f.at || 0) * 1.3; } },
        { n: 2, geo: g => g.box(.34, .55, .34, 0, -.55, 0, s), pose: (f, t, i) => { PO.y = .6; PO.z = i ? -.3 : .3; PO.rz = Math.sin((f.ph || 0) * 1.57 + i * Math.PI) * .4; } }] };
    case 'mammoth': return { body: g => { g.sph(.78, -.12, 1.12, 0, b, 1.25, .85, .78); g.sph(.5, .8, 1.25, 0, b, 1, .95, .9); g.box(1.6, .1, .3, -.2, 1.78, 0, s); for (let k = 0; k < 4; k++) g.seg(1.18, 1.15 - k * .22, 0, 1.24 + k * .04, .93 - k * .22, 0, .2 - k * .03, s); for (const z of [-1, 1]) { g.tor(.42, .06, .95, .95, z * .26, '#f3e4c8', 0, 0, Math.PI * .45, Math.PI * .7, 8, 4); g.sph(.25, .7, 1.35, z * .45, s, .4, 1, .9); } }, glow: g => { for (const z of [-1, 1]) g.sph(.05, 1.2, 1.42, z * .24, gl, 1, 1, 1, 0); },
      parts: [{ n: 4, geo: g => g.cyl(.17, .2, .8, 7, 0, -.8, 0, s), pose: (f, t, i) => { PO.x = i < 2 ? .45 : -.6; PO.z = i % 2 ? -.4 : .4; PO.y = .82; PO.rz = Math.sin((f.ph || 0) * 1.57 + i * 1.7) * .32; } }] };
    case 'ammon': return { body: g => { g.tor(.5, .26, -.2, .8, 0, b, 0, 0, 0, TAU, 14, 6); g.tor(.25, .15, -.2, .8, 0, s, 0, 0, 0, TAU, 10, 5); g.sph(.14, -.2, .8, 0, light); for (let k = 0; k < 8; k++) g.tor(.5, .28, -.2, .8, 0, s, 0, 0, k / 8 * TAU, .07, 2, 6); g.sph(.32, .42, .48, 0, s, 1.2, .8, 1); }, glow: g => g.sph(.08, .68, .6, 0, gl, 1, 1, 1, 0),
      parts: [{ n: 5, geo: g => { g.seg(0, 0, 0, .45, 0, 0, .1, s, .05); g.seg(.45, 0, 0, .85, -.05, 0, .06, light, .025); }, pose: (f, t, i) => { PO.x = .55; PO.y = .35 + (i - 2) * .06; PO.z = (i - 2) * .12; PO.ry = Math.sin(t * 3 + i) * .35 - (i - 2) * .18; PO.rz = -.3 + Math.sin(t * 2.4 + i * 1.3) * .25; } }] };
    case 'hover': return { body: g => { g.box(1.5, .12, 1.32, 0, .22, 0, s); g.box(1.36, .36, 1.0, 0, .34, 0, b); g.box(1.0, .14, .8, -.08, .7, 0, light); for (const z of [-1, 1]) g.box(1.44, .26, .28, 0, .28, z * .64, s); }, glow: g => { for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.cyl(.16, .2, .05, 8, x * .5, .16, z * .5, gl); g.box(.04, .1, .7, .7, .45, 0, gl); },
      parts: [{ geo: g => { g.box(.55, .26, .5, 0, 0, 0, b); g.cylC(.07, .08, .7, 6, .5, .14, 0, s, 0, 0, Math.PI / 2); g.box(.2, .1, .52, -.15, .26, 0, s); }, pose: (f, t) => { PO.y = .84; PO.ry = Math.sin(t * .7 + (f.ph || 0)) * .5; } }], bob: .12 };
    case 'obelisk': return { body: g => { g.cylC(.34, .5, 1.6, 4, 0, 1.25, 0, b, 0, Math.PI / 4); g.coneC(.36, .4, 4, 0, 2.25, 0, light, 0, Math.PI / 4); g.box(.8, .2, .8, 0, .45, 0, s, 0, Math.PI / 4); }, glow: g => { for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.box(.04, .6, .12, Math.cos(a) * .36, 1.0, Math.sin(a) * .36, gl, 0, -a); } g.oct(.1, 0, 2.55, 0, gl, 1.4); },
      parts: [{ n: 4, geo: g => { g.seg(0, 0, 0, 0, .2, .5, .14, s); g.seg(0, .2, .5, 0, -.55, .78, .12, s); }, pose: (f, t, i) => { PO.y = .55; PO.ry = i * Math.PI / 2 + Math.PI / 4 + Math.sin((f.ph || 0) * 1.57 + i * 1.6) * .25; } }] };
    case 'mask': return { body: g => { g.box(.26, 1.0, .9, 0, .0, 0, b); g.box(.3, .16, .96, .02, .78, 0, s); g.box(.1, .14, .3, .16, .25, 0, s); g.coneC(.1, .4, 4, 0, 1.15, 0, light); for (const z of [-1, 1]) g.coneC(.08, .3, 4, 0, 1.08, z * .3, light, z * .3); }, glow: g => { for (const z of [-1, 1]) g.box(.06, .1, .16, .15, .58, z * .2, gl); },
      parts: [{ n: 6, geo: g => g.box(.06, .85, .16, 0, 0, 0, mix(b, gl, .3)), pose: (f, t, i) => { PO.x = -.12; PO.y = .5; PO.rx = (i - 2.5) * .45 + Math.sin(t * 4) * .1; } }], bob: .15, fly: 1 };
    case 'drone': return { body: g => { g.sph(.38, 0, .5, 0, b, 1, .45, 1); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.seg(0, .52, 0, x * .55, .58, z * .55, .07, s); g.cyl(.07, .07, .1, 6, x * .55, .53, z * .55, s); } g.box(.3, .12, .3, .25, .42, 0, s); }, glow: g => { g.sph(.08, .4, .44, 0, gl, 1, 1, 1, 0); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.cyl(.34, .34, .005, 10, x * .55, .66, z * .55, mix(gl, '#000000', .6)); },
      parts: [{ n: 4, geo: g => g.boxC(.66, .02, .08, 0, 0, 0, s), pose: (f, t, i) => { PO.x = (i & 1 ? 1 : -1) * .55; PO.z = (i & 2 ? 1 : -1) * .55; PO.y = .66; PO.ry = t * 30 + i; } }], fly: 1 };
    case 'jelly': return { body: g => { g.hemi(.7, 0, .45, 0, b, .7); g.tor(.66, .06, 0, .45, 0, s, Math.PI / 2, 0, 0, TAU, 14, 3); }, glow: g => { g.sph(.3, 0, .62, 0, gl, 1, .7, 1, 1); },
      parts: [{ n: 6, geo: g => { g.seg(0, 0, 0, 0, -.45, .05, .06, mix(b, gl, .35), .03); g.seg(0, -.45, .05, 0, -.85, -.05, .04, gl, .015); }, pose: (f, t, i) => { const a = i / 6 * TAU; PO.x = Math.cos(a) * .42; PO.z = Math.sin(a) * .42; PO.y = .45; PO.rx = Math.sin(t * 2.6 + i) * .3; PO.rz = Math.cos(t * 2.1 + i) * .3; } }], fly: 1 };
    default: return { body: g => { g.sph(.6, 0, .6, 0, b, 1.1, .8, .9); }, glow: g => g.sph(.1, .55, .7, 0, gl, 1, 1, 1, 0), parts: [] };
  }
}
function mkFM(k) {
  const P = BIOMES[W.biome].f, d = foeDef(k, P), fm = { k, def: d };
  fm.body = new IPool(gbBuild(d.body), R3D.matSolid, 16, true, R3D.fg); fm.glow = d.glow ? new IPool(gbBuild(d.glow), R3D.matGlow, 16, false, R3D.fg) : null;
  fm.parts = (d.parts || []).map(p => ({ n: p.n || 1, pose: p.pose, pool: new IPool(gbBuild(p.geo), p.glow ? R3D.matGlow : R3D.matSolid, 16, !p.glow, R3D.fg) })); return fm;
}

/* ---------- personnage ---------- */
function mkPlayer(col) {
  const grp = new THREE.Group(), mat = R3D.matSolid, gm = R3D.matGlow, add = (geo, m = mat, sh = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = sh; grp.add(o); return o; };
  const P = { grp };
  /* coop : un coéquipier porte sa couleur (sac à dos, brassards, anneau au sol) */
  if (col) { const cm = new THREE.MeshStandardMaterial({ color: new THREE.Color(col), roughness: .55, metalness: .1 }); P.pack = add(new THREE.BoxGeometry(.2, .28, .3), cm); P.pack.position.set(-.2, .46, 0); P.band = add(new THREE.BoxGeometry(.38, .07, .28), cm); P.band.position.set(0, .6, 0); P.cm = cm; }
  P.body = add(gbBuild(g => { g.box(.34, .36, .24, 0, .42, 0, M_HULL); g.box(.36, .08, .26, 0, .56, 0, M_SIG); g.box(.18, .3, .2, -.2, .44, 0, M_INK2); g.cyl(.05, .05, .12, 6, -.2, .74, .05, M_INK); g.box(.26, .1, .22, 0, .32, 0, M_INK2); }));
  P.head = add(gbBuild(g => { g.box(.26, .22, .24, 0, 0, 0, M_HULL2); g.box(.04, .03, .03, 0, .22, 0, M_INK); g.cyl(.012, .012, .14, 4, -.05, .22, .06, M_INK); g.sph(.025, -.05, .37, .06, M_SIG, 1, 1, 1, 0); }));
  P.visor = add(gbBuild(g => g.box(.03, .09, .19, .13, .06, 0, '#7fdcff')), gm, false);
  P.legs = [0, 1].map(i => add(gbBuild(g => { g.box(.1, .32, .1, 0, -.32, 0, M_INK); g.box(.16, .07, .12, .03, -.36, 0, M_INK2); })));
  P.arms = [0, 1].map(i => add(gbBuild(g => { g.box(.08, .3, .08, 0, -.3, 0, M_HULL2); g.box(.1, .08, .1, 0, -.36, 0, M_INK); })));
  P.ring = new THREE.Mesh(new THREE.RingGeometry(.3, .38, 24), new THREE.MeshBasicMaterial({ color: col ? new THREE.Color(col) : 0xffffff, transparent: true, opacity: col ? .6 : .35, depthWrite: false })); P.col = col; P.ring.rotation.x = -Math.PI / 2; P.ring.position.y = .03; grp.add(P.ring);
  P.lx = null; P.ly = null; P.face = 0; P.ph = 0; P.mv = 0; return P;
}

/* ---------- noyau et portail en cinq étages ---------- */
function mkCore() {
  const bio = BIOMES[W.biome], acc = bio.acc, grp = new THREE.Group(), add = (geo, m, sh = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = sh; o.receiveShadow = sh; grp.add(o); return o; };
  const C = { grp, accC: C3(acc) };
  add(gbBuild(g => {
    g.cyl(2.1, 2.2, .3, 8, 0, 0, 0, M_INK2); g.cyl(1.9, 2.0, .2, 8, 0, .3, 0, M_HULL2); g.cyl(1.25, 1.35, .22, 12, 0, .5, 0, M_HULL);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 1.62, z = Math.sin(a) * 1.62; g.box(.42, .9, .42, x, .3, z, M_HULL, 0, -a); g.box(.46, .08, .46, x, 1.2, z, M_SIG, 0, -a); g.box(.2, .3, .2, x, 1.28, z, M_INK, 0, -a); }
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.box(.5, .06, .12, Math.cos(a) * 1.95, .5, Math.sin(a) * 1.95, M_SIG, 0, -a); }
    g.cyl(.55, .7, .5, 10, 0, .6, 0, M_INK);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; g.seg(Math.cos(a) * 1.62, 1.5, Math.sin(a) * 1.62, Math.cos(a) * 1.5, 2.3, Math.sin(a) * 1.5, .1, M_INK); }
  }), R3D.matSolid);
  /* anneau du portail : un segment par étage */
  const n = STAGES.length; C.segs = []; C.seg0 = [];
  for (let k = 0; k < n; k++) {
    const a0 = Math.PI / 2 - (k + 1) / n * TAU + .05, arc = TAU / n - .1;
    const on = add(gbBuild(g => { g.tor(1.55, .2, 0, 0, 0, M_HULL, 0, 0, a0, arc, 10, 6); g.tor(1.55, .21, 0, 0, 0, M_INK2, 0, 0, a0 + .02, .05, 2, 6); g.tor(1.55, .21, 0, 0, 0, M_INK2, 0, 0, a0 + arc - .07, .05, 2, 6); }), R3D.matSolid);
    const gl = add(gbBuild(g => g.tor(1.55, .07, 0, 0, .18, acc, 0, 0, a0 + .08, arc - .16, 10, 4)), new THREE.MeshBasicMaterial({ vertexColors: true }), false);
    const ghost = add(gbBuild(g => g.tor(1.55, .09, 0, 0, 0, '#5a5c66', 0, 0, a0, arc, 10, 4)), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: .45, roughness: .8 }), false);
    for (const o of [on, gl, ghost]) { o.position.set(0, 2.4, 0); o.rotation.x = -Math.PI / 2; } C.segs.push({ on, gl, ghost });
  }
  C.disc = add(new THREE.CircleGeometry(1.36, 32), new THREE.MeshBasicMaterial({ color: C3(acc), transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }), false); C.disc.position.set(0, 2.4, 0); C.disc.rotation.x = -Math.PI / 2;
  C.orb = add(new THREE.IcosahedronGeometry(.42, 2), new THREE.MeshBasicMaterial({ color: C3(acc) }), false); C.orb.position.set(0, 1.3, 0);
  C.gyro = [0, 1, 2, 3, 4, 5].map(i => { const o = add(new THREE.TorusGeometry(.55 + i * .13, .03, 4, 28), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffffff : C3(acc) }), false); o.position.set(0, 1.3, 0); return o; });
  C.beam = add(new THREE.CylinderGeometry(.5, 1.2, 40, 16, 1, true), new THREE.MeshBasicMaterial({ color: C3(acc), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), false); C.beam.position.set(0, 20, 0);
  return C;
}
function mkNest(P) {
  const grp = new THREE.Group(), r = rng(hashStr(W.biome)), o = new THREE.Mesh(gbBuild(g => {
    g.cyl(1.5, 1.8, .2, 9, 0, -.05, 0, mix(P[1], '#000000', .3));
    for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + r(), d = .9 + r() * .5, h = .8 + r() * 1.1; g.coneC(.28, h, 4, Math.cos(a) * d, h / 2 * .9, Math.sin(a) * d, k % 2 ? P[0] : mix(P[0], P[1], .5), Math.sin(a) * .5, 0, -Math.cos(a) * .5); }
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + r(); g.dod(.25 + r() * .15, Math.cos(a) * .5, .15, Math.sin(a) * .5, P[1]); }
  }), R3D.matSolid); o.castShadow = o.receiveShadow = true; grp.add(o);
  const gl = new THREE.Mesh(new THREE.IcosahedronGeometry(.38, 1), new THREE.MeshBasicMaterial({ color: C3(P[2]) })); gl.position.y = .4; grp.add(gl); grp.userData.gl = gl; grp.userData.gc = C3(P[2]); return grp;
}

/* ---------- gabarits de terrain : gisements et décor ---------- */
R3D.oreT = function (o) {
  const it = ITEMS[o] || ITEMS[0], c = it.c, d = it.d;
  if (o === CRI) return { s: gbRaw(g => { g.dod(.12, -.2, .06, .15, '#3d3550'); g.dod(.1, .22, .05, -.2, '#3d3550'); }), g: gbRaw(g => { for (const [x, z, h, rz] of [[-.12, -.05, .5, .25], [.12, .1, .38, -.3], [.02, .2, .3, .1], [.2, -.18, .26, -.5]]) g.oct(.1, x, h * .5, z, mix(c, '#ffffff', .15), h * 6, 0, rz); }) };
  const sh = o === CAR ? '#24232b' : d;
  return { s: gbRaw(g => { g.dod(.2, -.12, .1, .08, c, 1, .75, 1); g.dod(.15, .18, .08, -.12, mix(c, d, .4), 1, .8, 1, 1); g.dod(.11, .05, .06, .24, sh, 1, .8, 1, 2); g.dod(.08, -.2, .05, -.2, mix(c, '#ffffff', .25)); }), g: o === CAR ? null : null };
};
R3D.decoT = function (type) {
  R3D.decoC = R3D.decoC || {}; const key = type + W.biome; if (R3D.decoC[key]) return R3D.decoC[key];
  const bio = BIOMES[W.biome], rk = bio.r, gr = bio.g, V = [], add = (s, g) => V.push({ s: gbRaw(s), g: g ? gbRaw(g) : null });
  const boulder = () => add(g => { g.dod(.22, 0, .1, 0, rk[0], 1.2, .7, 1); g.dod(.12, .2, .05, .1, rk[2], 1, .8, 1, 1); });
  switch (type) {
    case 'fleurs': add(g => { for (let k = 0; k < 5; k++) g.cone(.04, .28, 3, Math.cos(k) * .12, 0, Math.sin(k * 1.7) * .12, mix(gr[1], '#2f5a20', .5)); for (const [x, z, c] of [[.1, .05, '#fff4d6'], [-.08, .12, '#ff8d6b'], [.02, -.12, '#ffd84d']]) g.sph(.05, x, .3, z, c, 1, .6, 1, 0); }); add(g => { g.sph(.3, 0, .2, 0, mix(gr[1], '#2b5a22', .5), 1, .75, 1); g.sph(.2, .18, .3, .1, mix(gr[2], '#3f7a2a', .4), 1, .8, 1); }); boulder(); break;
    case 'ruines': add(g => { g.cyl(.17, .19, .7, 7, 0, 0, 0, '#d9b27c'); g.box(.45, .1, .45, 0, .7, 0, '#c89a62'); }); add(g => { g.box(.5, .3, .32, 0, 0, 0, '#d9b27c', 0, .3); g.box(.3, .22, .26, .3, 0, .25, '#b8875a', 0, -.4); }); boulder(); break;
    case 'fumerolles': add(g => { g.cone(.3, .3, 6, 0, 0, 0, '#2a1d1e'); g.cyl(.12, .12, .02, 6, 0, .3, 0, '#1a1112'); }, g => g.cyl(.1, .1, .03, 6, 0, .3, 0, '#ff8a34')); add(g => { g.dod(.25, 0, .12, 0, '#3a2a2b', 1.2, .6, 1); }, g => g.box(.5, .02, .04, 0, .02, 0, '#ff7a2a', 0, .6)); boulder(); break;
    case 'palmiers': add(g => { let x = 0, y = 0; for (let k = 0; k < 5; k++) { g.seg(x, y, 0, x + .06, y + .3, 0, .09 - k * .008, '#8a6440'); x += .06; y += .3; } for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; g.seg(x, y, 0, x + Math.cos(a) * .6, y - .2, Math.sin(a) * .6, .05, k % 2 ? '#3f8a4c' : '#6cb75d'); } g.sph(.06, x, y - .05, 0, '#7a5230'); }); add(g => { g.sph(.2, 0, .1, 0, '#6cb75d', 1.3, .6, 1.3); }); boulder(); break;
    case 'fougeres': add(g => { for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.seg(0, 0, 0, Math.cos(a) * .4, .25, Math.sin(a) * .4, .05, k % 2 ? '#2f7a3d' : '#4c8f35'); } }); add(g => { g.seg(0, 0, 0, 0, .9, 0, .1, '#4a3a28'); g.sph(.4, 0, 1.0, 0, '#2f6a35', 1, .7, 1); g.sph(.28, .2, 1.2, .1, '#4c8f35', 1, .7, 1); }); boulder(); break;
    case 'glace': add(g => { for (let k = 0; k < 3; k++) g.oct(.12, (k - 1) * .16, .25 + k * .05, (k % 2) * .1, k % 2 ? '#e8f6ff' : '#a5d2ea', 3 + k, k, (k - 1) * .25); }); add(g => g.dod(.28, 0, .12, 0, '#d9eef8', 1.3, .55, 1)); boulder(); break;
    case 'roseaux': add(g => { for (let k = 0; k < 6; k++) { const x = Math.cos(k * 2.3) * .14, z = Math.sin(k * 1.7) * .14, h = .45 + (k % 3) * .12; g.seg(x, 0, z, x + .03, h, z, .025, '#4d5a25'); g.cylC(.035, .035, .12, 5, x + .03, h, z, '#7a4a22'); } }); boulder(); break;
    case 'os': add(g => { for (let k = 0; k < 4; k++) g.tor(.32, .04, -.3 + k * .2, .05, 0, '#f3e4c8', 0, Math.PI / 2, 0, Math.PI, 8, 4); g.seg(-.45, .05, 0, .45, .08, 0, .06, '#efe0c0'); }); add(g => g.dod(.2, 0, .08, 0, '#e8d7b4', 1.3, .5, 1)); boulder(); break;
    case 'cristaux': add(g => g.dod(.12, 0, .05, 0, '#3b2a66'), g => { const c = ['#8ff0ff', '#d79bff', '#ff9ee0'][Math.floor(Math.random() * 3)]; for (let k = 0; k < 4; k++) g.oct(.09, Math.cos(k * 1.6) * .1, .25, Math.sin(k * 1.6) * .1, c, 3.5 - k * .5, 0, (k - 1.5) * .3); }); boulder(); boulder(); break;
    case 'circuits': add(g => { g.box(.3, .2, .3, 0, 0, 0, '#2b3340'); g.box(.32, .03, .32, 0, .2, 0, '#5a6779'); g.cyl(.02, .02, .4, 4, .1, .2, .1, '#8d9db3'); }, g => { g.sph(.035, .1, .62, .1, '#ff4d8d', 1, 1, 1, 0); g.box(.24, .02, .02, 0, .1, .155, '#38e8d0'); }); add(g => g.box(.6, .04, .12, 0, 0, 0, '#3d4856'), g => g.box(.5, .02, .03, 0, .04, 0, '#38e8d0')); break;
    case 'crateres': add(g => { g.tor(.32, .08, 0, 0, 0, '#a8a6a1', Math.PI / 2, 0, 0, TAU, 12, 3); }); add(g => g.dod(.18, 0, .06, 0, '#8f8d89', 1.2, .5, 1)); boulder(); break;
    case 'coraux': add(g => { const c = '#ff7f9e'; g.seg(0, 0, 0, 0, .35, 0, .06, c); g.seg(0, .35, 0, .15, .55, 0, .04, c); g.seg(0, .35, 0, -.12, .6, .05, .04, c); g.seg(0, .2, 0, .05, .4, .15, .04, c); }); add(g => { g.sph(.25, 0, .12, 0, '#ffb35a', 1, .6, 1); }, null); add(g => g.seg(0, 0, 0, 0, .5, 0, .05, '#5affd8')); break;
    case 'champignons': add(g => { g.cyl(.06, .08, .35, 6, 0, 0, 0, '#ead6cf'); g.hemi(.24, 0, .33, 0, '#d6487f', .6); g.cyl(.05, .06, .2, 6, .25, 0, .1, '#ead6cf'); g.hemi(.14, .25, .19, .1, '#ff86b3', .6); }, g => { g.sph(.035, .1, .44, .05, '#ffffff', 1, 1, 1, 0); g.sph(.03, -.08, .45, -.06, '#ffffff', 1, 1, 1, 0); }); boulder(); break;
    case 'trappes': add(g => { g.box(.7, .03, .7, 0, 0, 0, '#69727e'); g.box(.6, .02, .6, 0, .03, 0, '#8d96a2'); }); add(g => { g.cylC(.08, .08, .8, 6, 0, .1, 0, '#a9b3bf', 0, 0, Math.PI / 2); g.box(.2, .2, .2, .4, 0, 0, '#2a2f37'); }); boulder(); break;
    case 'sapins': for (const c of ['#c8662a', '#3f6440', '#d99a32']) add(g => { g.cyl(.05, .06, .25, 5, 0, 0, 0, '#5a3e28'); g.cone(.38, .5, 7, 0, .2, 0, mix(c, '#2a1a10', .25)); g.cone(.28, .42, 7, 0, .48, 0, c); g.cone(.17, .34, 7, 0, .74, 0, mix(c, '#ffffff', .2)); }); break;
    case 'acacias': add(g => { g.seg(0, 0, 0, .1, .6, 0, .07, '#6b4a2a'); g.seg(.1, .6, 0, -.15, .8, .05, .05, '#6b4a2a'); g.sph(.45, .05, .95, 0, '#6f8036', 1.3, .35, 1.2); g.sph(.3, .25, 1.02, .1, '#95a548', 1.2, .3, 1); }); add(g => { for (let k = 0; k < 5; k++) g.cone(.04, .3, 3, Math.cos(k) * .1, 0, Math.sin(k * 2) * .1, '#c9a24a'); }); boulder(); break;
    default: boulder();
  }
  return (R3D.decoC[key] = V);
};

/* ---------- création des réserves ---------- */
R3D.mkModels = function () {
  R3D.matSolid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58, metalness: .14 });
  R3D.matGlow = new THREE.MeshBasicMaterial({ vertexColors: true });
  R3D.matBelt = new THREE.MeshStandardMaterial({ map: R3D.beltTex, roughness: .8, metalness: .05 });
  const still = R3D.beltTex.clone(); still.needsUpdate = true; R3D.matBeltStill = new THREE.MeshStandardMaterial({ map: still, roughness: .8, metalness: .05, color: 0xd8c8c8 });
  R3D.matChip = new THREE.MeshBasicMaterial({ color: C3(M_SIG) });
  R3D.mg = new THREE.Group(); R3D.scene.add(R3D.mg); R3D.fg = new THREE.Group(); R3D.scene.add(R3D.fg);
  R3D.BM = {}; for (const k of Object.keys(B)) if (k !== 'core' && !BELTLIKE[k]) R3D.bm(k);
  const bg = R3D.bg = beltGeos(), P = (g, m, sh = true) => new IPool(g, m, 64, sh);
  R3D.BP = {
    frame: [P(bg.frame0, R3D.matSolid), P(bg.frame1, R3D.matSolid), P(bg.frame2, R3D.matSolid)],
    surf: [P(bg.surf0, R3D.matBelt, false), P(bg.surf1, R3D.matBelt, false), P(bg.surf2, R3D.matBelt, false)],
    still: [P(bg.surf0, R3D.matBeltStill, false), P(bg.surf1, R3D.matBeltStill, false), P(bg.surf2, R3D.matBeltStill, false)],
    pont: P(bg.pont, R3D.matSolid), split: P(bg.split, R3D.matSolid), sort: P(bg.sort, R3D.matSolid), sortG: P(bg.sortG, R3D.matGlow, false), arrow: P(bg.arrow, R3D.matGlow, false), cross: P(bg.cross, R3D.matSolid), tun: P(bg.tun, R3D.matSolid)
  };
  R3D.IP = []; for (let i = 0; i < Math.max(10, ITEMS.length); i++) R3D.IP.push(new IPool(itemGeo(i), i === QUA || i === NOY || i === CRI ? R3D.matGlow : R3D.matSolid, 64, i !== QUA && i !== NOY));
  R3D.chip = new IPool(gbBuild(g => g.box(.12, .04, .12, 0, 0, 0, '#ffffff')), R3D.matChip, 32, false);
  R3D.wireMat = new THREE.LineBasicMaterial({ color: 0x1c1d22 });
};
R3D.prepModels = function () {
  /* ennemis : palette du biome, donc refaits à chaque monde */
  if (R3D.FM) for (const k in R3D.FM) { const f = R3D.FM[k]; f.body.dispose(); f.glow && f.glow.dispose(); f.parts.forEach(p => p.pool.dispose()); }
  R3D.FM = {};
  const bio = BIOMES[W.biome]; for (const r in bio.foes) { const k = bio.foes[r]; if (!R3D.FM[k]) R3D.FM[k] = mkFM(k); }
  if (R3D.core) R3D.scene.remove(R3D.core.grp); R3D.core = mkCore(); R3D.scene.add(R3D.core.grp);
  if (R3D.nests) R3D.nests.forEach(n => R3D.scene.remove(n)); R3D.nests = W.nests.map(n => { const o = mkNest(bio.f); o.position.set(n.x + .5, 0, n.y + .5); R3D.scene.add(o); return o; });
  if (R3D.pl) R3D.scene.remove(R3D.pl.grp); R3D.pl = mkPlayer(); R3D.scene.add(R3D.pl.grp); R3D.pl.grp.visible = false;
  if (R3D.ops) for (const M of R3D.ops.values()) R3D.scene.remove(M.grp); R3D.ops = new Map();
  if (R3D.wires) { R3D.scene.remove(R3D.wires); R3D.wires.geometry.dispose(); R3D.wires = null; } R3D.wireSig = -1; R3D.listSig = -1;
  if (ITEMS.length > R3D.IP.length) for (let i = R3D.IP.length; i < ITEMS.length; i++) R3D.IP.push(new IPool(itemGeo(i), R3D.matSolid, 64));
};

/* ---------- position d'une ressource sur un tapis (comme en 2D) ---------- */
const _ip = [0, 0];
function itemPos3(b, it, p, sh) {
  const d = b.d, x = b.x + .5, y = b.y + .5; if (it.e === d || it.e === undefined) { _ip[0] = x + DX[d] * (p - .5); _ip[1] = y + DY[d] * (p - .5); return _ip; }
  if (sh) { const a = Math.PI - p * Math.PI / 2; let X = .5 + Math.cos(a) * .5, Y = -.5 + Math.sin(a) * .5; if (sh === 2) Y = -Y; const c = [1, 0, -1, 0][d], s = [0, 1, 0, -1][d]; _ip[0] = x + X * c - Y * s; _ip[1] = y + X * s + Y * c; return _ip; }
  if (p < .5) { _ip[0] = x - DX[it.e] * (.5 - p); _ip[1] = y - DY[it.e] * (.5 - p); } else { _ip[0] = x + DX[d] * (p - .5); _ip[1] = y + DY[d] * (p - .5); } return _ip;
}

/* ---------- image : toutes les instances ---------- */
const LVT = [[1, 1, 1], [1, 1, 1], [1.02, .95, .84], [1.05, .9, .72]];
R3D.modelsTick = function (dt, T, acc) {
  const t = R3D.t, BM = R3D.BM, BP = R3D.BP, IP = R3D.IP, m4b = R3D.m4b, m4 = R3D.m4;
  for (const k in BM) { const bm = BM[k]; bm.body.begin(); bm.glow && bm.glow.begin(); bm.parts.forEach(p => p.pool.begin()); }
  for (const k in BP) { const v = BP[k]; Array.isArray(v) ? v.forEach(p => p.begin()) : v.begin(); }
  IP.forEach(p => p.begin()); R3D.chip.begin();
  const bv = BELT_V * (W.m.belt || 1), e = acc * bv, big = R3D.dist < 70;
  R3D.matBelt.map.offset.x = -((T * bv) % 1);
  for (const b of W.list) {
    const cx = b.x + b.s / 2, cy = b.y + b.s / 2; if (b.k === 'core' || !inView(cx, cy, b.s)) continue;
    const hit = b.hit > 0 ? 1 + b.hit * 9 : 1;
    if (BELTLIKE[b.k]) { beltInst(b, cx, cy, hit, big, e); continue; }
    const bm = R3D.bm(b.k), ry = bm.dir ? -b.d * Math.PI / 2 : 0, lv = LVT[Math.min(3, b.lv || 1)];
    bm.body.put(cx, 0, cy, ry, 1, 1, 1, lv[0] * hit, lv[1] * hit, lv[2] * hit);
    if (bm.glow) { const c = bm.def.gc ? bm.def.gc(b, t) : [1, 1, 1]; bm.glow.put(cx, 0, cy, ry, 1, 1, 1, c[0], c[1], c[2]); }
    if (bm.parts.length) { m4b.makeRotationY(ry); m4b.setPosition(cx, 0, cy); for (const p of bm.parts) for (let i = 0; i < p.n; i++) { poReset(); p.pose(b, t, i); if (PO.hide) continue; poMatrix(m4b, m4); p.pool.putM(m4, PO.r * (p.glow ? 1 : hit), PO.g * (p.glow ? 1 : hit), PO.b * (p.glow ? 1 : hit)); } }
    if (b.lv > 1 && big) for (let i = 0; i < b.lv - 1; i++) R3D.chip.put(b.x + .18 + i * .17, b.s === 2 ? .17 : .66, b.y + b.s - .12, 0);
  }
  for (const k in BM) { const bm = BM[k]; bm.body.end(); bm.glow && bm.glow.end(); bm.parts.forEach(p => p.pool.end()); }
  for (const k in BP) { const v = BP[k]; Array.isArray(v) ? v.forEach(p => p.end()) : v.end(); }
  IP.forEach(p => p.end()); R3D.chip.end();
  foesTick(t); coreTick(t, T); playerTick(dt, t); othersTick(dt, t); nestTick(t); wiresTick();
};
function beltInst(b, cx, cy, hit, big, e) {
  const BP = R3D.BP, IP = R3D.IP, ry = -b.d * Math.PI / 2, onW = terAt(b.x, b.y) === 1;
  if (onW) BP.pont.put(cx, 0, cy, 0);
  if (b.k === 'belt' || b.k === 'tun' || b.k === 'split' || b.k === 'sort') {
    const sh = b.k === 'belt' ? beltShape(b) : 0; b.sh = sh; const it0 = b.it && b.it[0], jam = it0 && !it0.v && it0.p >= 1;
    BP.frame[sh].put(cx, 0, cy, ry, 1, 1, 1, hit); (jam ? BP.still : BP.surf)[sh].put(cx, 0, cy, ry, 1, 1, 1, hit);
  }
  if (b.k === 'split' || b.k === 'sort') {
    BP[b.k].put(cx, 0, cy, ry, 1, 1, 1, hit); for (let k = 0; k < 4; k++) if (b.out >> k & 1) BP.arrow.put(cx + DX[k] * .36, .24, cy + DY[k] * .36, -k * Math.PI / 2, 1, 1, 1, 1.4, .5, .35);
    if (b.k === 'sort') { if (b.f >= 0 && ITEMS[b.f]) { hexRGB(ITEMS[b.f].c, 1.6); BP.sortG.put(cx, 0, cy, 0, 1, 1, 1, PO.r, PO.g, PO.b); } else BP.sortG.put(cx, 0, cy, 0, 1, 1, 1, .5); }
  } else if (b.k === 'cross') BP.cross.put(cx, 0, cy, 0, 1, 1, 1, hit);
  else if (b.k === 'tun') BP.tun.put(cx, 0, cy, b.rl ? ry + Math.PI : ry, 1, 1, 1, hit);
  else if (b.k !== 'belt') { const bm = R3D.bm(b.k); bm.body.put(cx, 0, cy, ry, 1, 1, 1, hit); }
  if (!big || b.k === 'split' || b.k === 'sort') return;
  const ls = b.k === 'cross' ? b.ln : [b.it]; if (!ls) return;
  for (let l = 0; l < ls.length; l++) { const L = ls[l]; if (!L) continue; for (const it of L) {
    const p = Math.min(1, it.p + (it.v ? e : 0)); if (b.k === 'tun' && (b.rl ? p < .45 : p > .55)) continue;
    let x, y, h = .03; if (b.k === 'cross') { x = b.x + .5 + DX[l] * (p - .5); y = b.y + .5 + DY[l] * (p - .5); if (l % 2) { h = .27; } else if (Math.abs(p - .5) < .3) continue; } else { const q = itemPos3(b, it, p, b.sh); x = q[0]; y = q[1]; }
    const pool = IP[it.i] || IP[0]; pool.put(x, .1 + h, y, (it.i * 1.3 + p * .4), 1, 1, 1, pool.mat === R3D.matGlow ? 1.4 : 1);
  } }
}
/* forme d'un convoyeur : droit ou virage (même règle que la 2D) */
function outputs3(t, e, n = 0) { if (!t) return false; switch (t.k) { case 'belt': return t.d === e; case 'tun': return t.d === e && !!t.rl; case 'split': case 'sort': return !!(t.out & 1 << e); case 'cross': return n < 6 && outputs3(at(t.x - DX[e], t.y - DY[e]), e, n + 1); default: return false; } }
function beltShape(b) {
  const d = b.d; if (outputs3(at(b.x - DX[d], b.y - DY[d]), d) || b.fr >> d & 1) return 0; let s = 0, n = 0;
  for (const [r, sh] of [[1, 1], [3, 2]]) { const e = (d + r) % 4; if (outputs3(at(b.x - DX[e], b.y - DY[e]), e) || b.fr >> e & 1) { s = sh; n++; } } return n === 1 ? s : 0;
}

function foesTick(t) {
  const FM = R3D.FM, m4b = R3D.m4b, m4 = R3D.m4; for (const k in FM) { const f = FM[k]; f.body.begin(); f.glow && f.glow.begin(); f.parts.forEach(p => p.pool.begin()); }
  for (const f of W.foes) {
    if (!inView(f.x, f.y, 2)) continue; if (W.reveal && !W.reveal[clamp(Math.floor(f.y), 0, W.N - 1) * W.N + clamp(Math.floor(f.x), 0, W.N - 1)]) continue;
    let fm = FM[f.k]; if (!fm) fm = FM[f.k] = mkFM(f.k); const R = ROLES[f.role] || {}, fly = R.fly || fm.def.fly;
    const sc = (f.r || .3) * 1.45 * (f.el ? 1.18 : 1), hy = fly ? .9 + Math.sin(t * 3 + (f.ph || 0)) * .15 : (fm.def.bob ? .1 + Math.sin(t * 4 + (f.ph || 0)) * .04 : 0), lunge = (f.at || 0) * .18 * sc;
    const a = f.a || 0, x = f.x + Math.cos(a) * lunge, y = f.y + Math.sin(a) * lunge, fl = f.fl > 0 ? 4 : 1;
    m4b.makeRotationY(-a); m4b.scale(R3D.sv.set(sc, sc, sc)); m4b.setPosition(x, hy, y);
    fm.body.putM(m4b, fl); if (fm.glow) fm.glow.putM(m4b, 1.5);
    for (const p of fm.parts) for (let i = 0; i < p.n; i++) { poReset(); p.pose(f, t, i); if (PO.hide) continue; poMatrix(m4b, m4); p.pool.putM(m4, PO.r * fl, PO.g * fl, PO.b * fl); }
  }
  for (const k in FM) { const f = FM[k]; f.body.end(); f.glow && f.glow.end(); f.parts.forEach(p => p.pool.end()); }
}
function coreTick(t, T) {
  const C = R3D.core, c = W.core; if (!C || !c) return; const st = W.stage, n = STAGES.length, L = W.launch >= 0, lk = L ? 1 - W.launch / (W.lesson ? 12 : LAUNCH_T) : 0;
  C.grp.position.set(c.x + 2, 0, c.y + 2); C.grp.visible = !c.dead;
  const yaw = R3D.yaw; for (let k = 0; k < n; k++) { const s = C.segs[k], on = k < st; s.on.visible = on; s.gl.visible = on; s.ghost.visible = !on; for (const o of [s.on, s.gl, s.ghost]) o.rotation.z = t * .05; s.gl.material.color.setScalar(on ? 1.2 + Math.sin(t * 3 + k) * .3 + lk : 1); }
  C.disc.material.opacity = L ? .35 + lk * .55 : st >= n ? .25 : st / n * .15; C.disc.scale.setScalar(L ? .9 + Math.sin(t * 8) * .04 : 1);
  const pw = st / n, puls = (c.pulse || 0); C.orb.scale.setScalar(1 + puls * .25 + Math.sin(t * 2) * .04 + (L ? lk * .5 : 0)); C.orb.material.color.copy(C.accC).multiplyScalar(1.2 + pw + puls * 1.5 + lk * 2);
  C.gyro.forEach((g, i) => { g.visible = i < 2 + st; const sp = L ? 5 : .9; g.rotation.x = t * sp * (.6 + i * .17) + i; g.rotation.y = t * sp * (.4 + i * .11); });
  C.beam.material.opacity = L ? lk * .5 + Math.sin(t * 20) * .05 : 0; C.beam.visible = L; C.beam.scale.set(.6 + lk, 1, .6 + lk);
  const cl = R3D.coreLight; cl.position.set(c.x + 2, 2.4, c.y + 2); cl.color.copy(C.accC); cl.intensity = R3D.q.lvl >= 1 ? (1.2 + pw * 2 + lk * 4 + puls) * (1.4 - (W.day ?? 1) * .6) : 0; cl.distance = 10 + pw * 6 + lk * 10;
}
function nestTick(t) { if (!R3D.nests) return; R3D.nests.forEach((n, i) => { const g = n.userData.gl; g.scale.setScalar(1 + Math.sin(t * 2.5 + i) * .12); g.material.color.copy(n.userData.gc).multiplyScalar(1.3 + (1 - (W.day ?? 1)) * .8 + (W.nextWave < 10 ? Math.abs(Math.sin(t * 6)) : 0)); }); }
function playerTick(dt, t) { animPl(R3D.pl, W.player, dt, t); }
/* coop : les autres joueurs (positions interpolées par coop.js) */
function othersTick(dt, t) {
  if (!R3D.ops) return; const seen = new Set();
  for (const p of W.others || []) { if (!p.on || !p.uid) continue; let M = R3D.ops.get(p.uid); if (!M || M.col !== p.col) { if (M) R3D.scene.remove(M.grp); M = mkPlayer(p.col || '#4fb8ff'); R3D.ops.set(p.uid, M); R3D.scene.add(M.grp); } seen.add(p.uid); animPl(M, p, dt, t); }
  for (const [u, M] of R3D.ops) if (!seen.has(u)) { M.grp.visible = false; M.lx = null; }
}
function animPl(P, p, dt, t) {
  if (!P) return; P.grp.visible = !!p && !p.dead && isFinite(p.x) && isFinite(p.y); if (!P.grp.visible) { P.lx = null; return; }
  if (P.lx === null) { P.lx = p.x; P.ly = p.y; }
  const dx = p.x - P.lx, dy = p.y - P.ly, d = Math.hypot(dx, dy); P.lx = p.x; P.ly = p.y; const sp = d / Math.max(dt, 1e-3);
  if (d > 1e-4) { const a = Math.atan2(dy, dx); let q = a - P.face; q = Math.atan2(Math.sin(q), Math.cos(q)); P.face += q * Math.min(1, dt * 14); } else if (typeof p.dir === 'number' && P.mv < .05 && p.dir !== P.dir0) { P.dir0 = p.dir; }
  P.mv += (Math.min(1, sp / 3) - P.mv) * Math.min(1, dt * 10); P.ph += dt * (4 + sp * 3.2) * (P.mv > .05 ? 1 : 0);
  const sw = Math.sin(P.ph) * .6 * P.mv, bob = Math.abs(Math.cos(P.ph)) * .05 * P.mv + Math.sin(t * 2) * .01;
  P.grp.position.set(p.x, 0, p.y); P.grp.rotation.y = -P.face;
  P.body.position.y = bob; P.head.position.set(0, .64 + bob, 0); P.visor.position.set(0, .64 + bob, 0);
  P.legs.forEach((l, i) => { l.position.set(0, .36, i ? -.08 : .08); l.rotation.z = i ? sw : -sw; });
  P.arms.forEach((a, i) => { a.position.set(0, .7 + bob, i ? -.21 : .21); a.rotation.z = i ? -sw * .8 : sw * .8; });
  const hurt = p.hpMax ? p.hp / p.hpMax : 1; P.visor.material === R3D.matGlow;
  P.ring.material.opacity = (P.col ? .5 : .25) + (hurt < .35 ? Math.abs(Math.sin(t * 6)) * .4 : 0); if (P.col) { if (hurt < .35) P.ring.material.color.setRGB(1, .3, .25); else P.ring.material.color.set(P.col); } else P.ring.material.color.setRGB(1, hurt < .35 ? .3 : 1, hurt < .35 ? .25 : 1);
}
/* câbles entre poteaux électriques (portée du poteau) */
function wiresTick() {
  /* les câbles suivent exactement le réseau calculé par la simulation (W.wires : paires noyau/poteau reliées) */
  const L = W.wires || []; let s = L.length * 100003; for (const [a, b] of L) s += a.id * 7 + b.id * 131 + a.x * 3 + b.y * 17; if (s === R3D.wireSig) return; R3D.wireSig = s;
  if (R3D.wires) { R3D.scene.remove(R3D.wires); R3D.wires.geometry.dispose(); R3D.wires = null; } if (!L.length) return;
  const P = [];
  const link = (ax, ay, ah, bx, by, bh) => { let px = ax, py = ah, pz = ay; for (let k = 1; k <= 6; k++) { const q = k / 6, x = lerp(ax, bx, q), z = lerp(ay, by, q), y = lerp(ah, bh, q) - Math.sin(q * Math.PI) * .25; P.push(px, py, pz, x, y, z); px = x; py = y; pz = z; } };
  const end = o => o.k === 'core' ? [o.x + 2, o.y + 2, 1.3] : [o.x + .5, o.y + .5, 1.62];
  for (const [a, b] of L) { const p = end(a), q = end(b); link(p[0], p[1], p[2], q[0], q[1], q[2]); }
  if (!P.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); R3D.wires = new THREE.LineSegments(g, R3D.wireMat); R3D.scene.add(R3D.wires);
}

