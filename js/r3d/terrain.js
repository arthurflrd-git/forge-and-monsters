/* Forge & Monster's — rendu 3D : terrain en tronçons (sol, falaises, eau, gisements, décor, brouillard) */
const CH = 16, LIQ_BED = -.5, LIQ_TOP = -.13, EDGE = -1.3;

R3D.prepTerrain = function () {
  const S = R3D.scene; if (R3D.tg) { S.remove(R3D.tg); R3D.tg.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  const bio = BIOMES[W.biome], N = W.N, g = R3D.tg = new THREE.Group(); S.add(g);
  if (!R3D.matGround) {
    R3D.matGround = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0 });
    R3D.matGlowT = new THREE.MeshBasicMaterial({ vertexColors: true });
    R3D.matWater = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .12, metalness: .1, transparent: true, opacity: .84, normalMap: R3D.waterN, depthWrite: false });
    R3D.matSkirt = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  }
  const mw = R3D.matWater; mw.color.copy(C3(bio.l[0])); mw.normalScale.set(.55, .55);
  if (bio.glow) { mw.emissive.copy(C3(bio.l[1])).lerp(C3(bio.l[0]), .35).multiplyScalar(.75 * bio.glow); mw.opacity = .92; mw.roughness = .3; } else { mw.emissive.setRGB(0, 0, 0); mw.opacity = W.biome === 'abysses' || W.biome === 'station' ? .9 : .8; mw.roughness = .12; }
  R3D.matGround.metalness = bio.metal ? .25 : 0; R3D.matGround.roughness = bio.metal ? .7 : .92; mw.needsUpdate = true;
  /* socle sombre autour de la carte */
  R3D.matSkirt.color.copy(C3(mix(bio.g[1], '#000000', .55)));
  const sk = new THREE.Mesh(new THREE.PlaneGeometry(N + 900, N + 900), R3D.matSkirt); sk.rotation.x = -Math.PI / 2; sk.position.set(N / 2, EDGE, N / 2); sk.receiveShadow = true; g.add(sk);
  /* données fixes du monde */
  const T = R3D.terr = { N, nc: Math.ceil(N / CH), chunks: [], tchk: 0 };
  const n1 = noise2(W.seed + 5), n2 = noise2(W.seed + 9), n3 = noise2(W.seed + 21), r = rng(W.seed ^ 77);
  const hs = {}, rich = c => { c.getHSL(hs); return c.setHSL(hs.h, Math.min(1, hs.s * 1.22 + .03), hs.l * .86); } /* sol plus dense sous l'ACES, qui délave les tons clairs */, G = bio.g.map(h => rich(C3(h))), L = bio.l.map(h => C3(h)), Rk = bio.r.map(h => C3(h));
  const N1 = N + 1, ch = new Float32Array(N1 * N1 * 3), rh = new Float32Array(N1 * N1), gy = new Float32Array(N1 * N1);
  const ter = (x, y) => x < 0 || y < 0 || x >= N || y >= N ? -1 : W.ter[y * N + x];
  const tmp = new THREE.Color();
  for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) {
    const a = n1(x / 3.6, y / 3.6), b = n2(x / 1.3, y / 1.3), f = n3(x * .9, y * .9); tmp.copy(G[0]).lerp(G[a > .5 ? 2 : 1], clamp(Math.abs(a - .5) * 3.2, 0, 1)).lerp(G[1], clamp((b - .56) * 3, 0, .5)); tmp.multiplyScalar(1 + (f - .5) * .16);
    /* minerai voisin : le sol se teinte */
    let oc = -1; for (let j = -1; j <= 0; j++) for (let i = -1; i <= 0; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < N && Y < N && W.ore[Y * N + X] >= 0 && W.ter[Y * N + X] !== 2) oc = W.ore[Y * N + X]; }
    if (oc >= 0) tmp.lerp(C3(ITEMS[oc].d), .42);
    let liq = 0, rk = 0; for (let j = -1; j <= 0; j++) for (let i = -1; i <= 0; i++) { const t = ter(x + i, y + j); if (t === 1) liq++; if (t === 2) rk++; }
    if (liq && liq < 4) tmp.lerp(L[2], bio.glow ? .2 : .28).multiplyScalar(.92);
    const k = (y * N1 + x) * 3; ch[k] = tmp.r; ch[k + 1] = tmp.g; ch[k + 2] = tmp.b;
    rh[y * N1 + x] = rk === 4 ? 1.05 + n1(x * .31 + 50, y * .31) * 1.1 : .5 + n2(x * .7, y * .7 + 9) * .42;
    gy[y * N1 + x] = bio.metal || liq ? 0 : (n3(x * .45 + 3, y * .45) - .5) * .09;
  }
  T.ch = ch; T.rh = rh; T.gy = gy; T.ter = ter; T.G = G; T.L = L; T.Rk = Rk;
  /* décor : posé une fois pour toutes, caché sous les constructions */
  const deco = T.deco = new Int16Array(N * N).fill(-1), dr = T.dr = new Float32Array(N * N * 4), cc = (N - 1) / 2;
  const dv = R3D.decoT(bio.deco), nd = dv.length, dens = N > 80 ? .085 : .13;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, ok = W.ter[i] === 0 && W.ore[i] < 0 && Math.hypot(x - cc, y - cc) > 5.5 && !W.nests.some(n => Math.abs(n.x - x) < 3 && Math.abs(n.y - y) < 3);
    const p = r(), v = r(), a = r(), s = r(), ox = r(), oy = r(); if (!ok || p > dens * (.5 + n2(x / 7, y / 7))) continue;
    deco[i] = Math.floor(v * nd); dr[i * 4] = a * TAU; dr[i * 4 + 1] = .75 + s * .55; dr[i * 4 + 2] = .25 + ox * .5; dr[i * 4 + 3] = .25 + oy * .5;
  }
  T.orr = new Float32Array(N * N * 2); for (let i = 0; i < N * N; i++) { T.orr[i * 2] = r() * TAU; T.orr[i * 2 + 1] = .8 + r() * .4; }
  T.oreT = ORES.map(o => R3D.oreT(o)); T.decoV = dv; T.rub = gbRaw(g => { g.dod(.22, 0, .08, 0, bio.r[0], 1.2, .7, 1); g.dod(.14, .22, .05, .12, bio.r[2], 1, .8, 1); g.dod(.1, -.18, .04, .16, bio.r[1], 1, .9, 1); });
  for (let cy = 0; cy < T.nc; cy++) for (let cx = 0; cx < T.nc; cx++) { const c = { cx, cy, sig: -1, mesh: null, glow: null, water: null }; T.chunks.push(c); }
  for (const c of T.chunks) { c.sig = chunkSig(c); buildChunk(c); }
};

function revealAt(x, y) { const N = W.N; if (x < 0 || y < 0 || x >= N || y >= N) return 0; const R = W.reveal; return !R ? 1 : R[y * N + x] ? 1 : 0; }
function chunkSig(c) {
  const N = W.N, x0 = c.cx * CH, y0 = c.cy * CH, x1 = Math.min(N, x0 + CH), y1 = Math.min(N, y0 + CH), R = W.reveal; let s = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * N + x; if (W.grid[i]) s += (i % 9973) * 7 + 3; if (R && R[i]) s += 1 + (i % 7) * 131071; s += (W.ore[i] + 1) * (i % 13 + 1) * 977 + W.ter[i] * 53; }
  return s;
}

/* ---------- assemblage d'un tronçon ---------- */
const TB = { p: [], n: [], c: [], uv: [] };
function tbReset(b) { b.p.length = 0; b.n.length = 0; b.c.length = 0; if (b.uv) b.uv.length = 0; }
function tri(b, ax, ay, az, bx, by, bz, cx, cy, cz, ca, cb, cc) {
  const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  b.p.push(ax, ay, az, bx, by, bz, cx, cy, cz); b.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz); b.c.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
}
/* quadrilatère a b c d ; si la normale ne pointe pas vers (ox, oy, oz), on retourne l'ordre */
function quad(b, A, Bv, Cv, D, ca, cb, cc, cd, ox, oy, oz) {
  if (ox !== undefined) { const ux = Bv[0] - A[0], uy = Bv[1] - A[1], uz = Bv[2] - A[2], vx = Cv[0] - A[0], vy = Cv[1] - A[1], vz = Cv[2] - A[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * ox + ny * oy + nz * oz < 0) { [A, D] = [D, A]; [Bv, Cv] = [Cv, Bv]; [ca, cd] = [cd, ca]; [cb, cc] = [cc, cb]; } }
  tri(b, A[0], A[1], A[2], Bv[0], Bv[1], Bv[2], Cv[0], Cv[1], Cv[2], ca, cb, cc); tri(b, A[0], A[1], A[2], Cv[0], Cv[1], Cv[2], D[0], D[1], D[2], ca, cc, cd);
}
const _q = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], _k = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
const setV = (v, x, y, z) => { v[0] = x; v[1] = y; v[2] = z; return v; };
const setC = (v, c, m) => { v[0] = c.r * m; v[1] = c.g * m; v[2] = c.b * m; return v; };
function stamp(b, t, x, y, z, a, s, m, h) {
  /* recopie un gabarit (positions, normales, couleurs) tourné, mis à l'échelle et assombri par m */
  if (!t) return; const P = t.p, Nn = t.n, Cc = t.c, c = Math.cos(a), si = Math.sin(a), hs = h || s;
  for (let i = 0; i < P.length; i += 3) { const px = P[i], py = P[i + 1], pz = P[i + 2]; b.p.push(x + (c * px + si * pz) * s, y + py * hs, z + (-si * px + c * pz) * s); const nx = Nn[i], nz = Nn[i + 2]; b.n.push(c * nx + si * nz, Nn[i + 1], -si * nx + c * nz); b.c.push(Cc[i] * m, Cc[i + 1] * m, Cc[i + 2] * m); }
}
function mkGeo(b, uv) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.computeBoundingSphere(); return g;
}
const SB = { p: [], n: [], c: [] }, GL = { p: [], n: [], c: [] }, WB = { p: [], n: [], c: [], uv: [] };
function buildChunk(c) {
  const T = R3D.terr, N = T.N, x0 = c.cx * CH, y0 = c.cy * CH, x1 = Math.min(N, x0 + CH), y1 = Math.min(N, y0 + CH), N1 = N + 1, ter = T.ter, bio = BIOMES[W.biome];
  tbReset(SB); tbReset(GL); tbReset(WB);
  const rv = (x, y) => { const s = revealAt(x - 1, y - 1) + revealAt(x, y - 1) + revealAt(x - 1, y) + revealAt(x, y); return .05 + .95 * (s / 4); };
  const gc = (out, x, y, m) => { const k = (y * N1 + x) * 3; out[0] = T.ch[k] * m; out[1] = T.ch[k + 1] * m; out[2] = T.ch[k + 2] * m; return out; };
  const rk = T.Rk, cl = [0, 0, 0], tA = [0, 0, 0], tB = [0, 0, 0], tC = [0, 0, 0], tD = [0, 0, 0];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * N + x, t = W.ter[i], r00 = rv(x, y), r10 = rv(x + 1, y), r11 = rv(x + 1, y + 1), r01 = rv(x, y + 1), cf = 1 + (((x * 73856093) ^ (y * 19349663)) & 7) / 7 * .05 - .025;
    const mt = bio.metal ? ((x >> 1) + (y >> 1)) & 1 ? .93 : 1.04 : cf;
    if (t === 0) {
      const h00 = T.gy[y * N1 + x], h10 = T.gy[y * N1 + x + 1], h11 = T.gy[(y + 1) * N1 + x + 1], h01 = T.gy[(y + 1) * N1 + x];
      quad(SB, setV(_q[0], x, h00, y), setV(_q[1], x, h01, y + 1), setV(_q[2], x + 1, h11, y + 1), setV(_q[3], x + 1, h10, y), gc(tA, x, y, r00 * mt), gc(tB, x, y + 1, r01 * mt), gc(tC, x + 1, y + 1, r11 * mt), gc(tD, x + 1, y, r10 * mt));
      /* berges vers l'eau et bord de carte */
      for (let d = 0; d < 4; d++) { const nt = ter(x + DX[d], y + DY[d]); if (nt === 0 || nt === 2) continue; side(x, y, d, nt === -1 ? EDGE : LIQ_BED, (cx, cy) => T.gy[cy * N1 + cx], T.G[1], .62, r00); }
    } else if (t === 1) {
      const bed = T.L[1]; quad(SB, setV(_q[0], x, LIQ_BED, y), setV(_q[1], x, LIQ_BED, y + 1), setV(_q[2], x + 1, LIQ_BED, y + 1), setV(_q[3], x + 1, LIQ_BED, y), setC(tA, bed, r00 * .7), setC(tB, bed, r01 * .7), setC(tC, bed, r11 * .7), setC(tD, bed, r10 * .7));
      for (let d = 0; d < 4; d++) if (ter(x + DX[d], y + DY[d]) === -1) side(x, y, d, EDGE, () => LIQ_BED, T.L[1], .5, r00);
      /* surface : plus claire près des rives (écume) */
      const sh = (cx, cy) => { let n = 0; for (let j = -1; j <= 0; j++) for (let k = -1; k <= 0; k++) { const q = ter(cx + k, cy + j); if (q === 0 || q === 2) n++; } return n ? 1.25 + n * .12 : 1; };
      const w0 = WB.p.length; quad(WB, setV(_q[0], x, LIQ_TOP, y), setV(_q[1], x, LIQ_TOP, y + 1), setV(_q[2], x + 1, LIQ_TOP, y + 1), setV(_q[3], x + 1, LIQ_TOP, y), setV(tA, 1, 1, 1).fill(r00 * sh(x, y)), setV(tB, 1, 1, 1).fill(r01 * sh(x, y + 1)), setV(tC, 1, 1, 1).fill(r11 * sh(x + 1, y + 1)), setV(tD, 1, 1, 1).fill(r10 * sh(x + 1, y)));
      for (let k = w0; k < WB.p.length; k += 3) WB.uv.push(WB.p[k] / 5, WB.p[k + 2] / 5);
    } else {
      const h00 = T.rh[y * N1 + x], h10 = T.rh[y * N1 + x + 1], h11 = T.rh[(y + 1) * N1 + x + 1], h01 = T.rh[(y + 1) * N1 + x];
      const top = (h, m) => { cl[0] = 0; return h > 1 ? m * 1 : m * .93; };
      const ta = tA, tb = tB, tc = tC, td = tD, mix2 = (o, h, m) => { const k = clamp((h - .5) / 1.4, 0, 1); o[0] = (rk[0].r * (1 - k * .5) + rk[2].r * k * .5) * m; o[1] = (rk[0].g * (1 - k * .5) + rk[2].g * k * .5) * m; o[2] = (rk[0].b * (1 - k * .5) + rk[2].b * k * .5) * m; return o; };
      const hh = ((x * 2654435761) ^ (y * 40503)) >>> 0, rc = .86 + (hh & 31) / 31 * .26;
      quad(SB, setV(_q[0], x, h00, y), setV(_q[1], x, h01, y + 1), setV(_q[2], x + 1, h11, y + 1), setV(_q[3], x + 1, h10, y), mix2(ta, h00, r00 * rc), mix2(tb, h01, r01 * rc), mix2(tc, h11, r11 * rc), mix2(td, h10, r10 * rc), 0, 1, 0);
      if ((hh >> 5 & 7) === 0 && h00 > 1) stamp(SB, T.rub, x + .5, (h00 + h10 + h11 + h01) / 4 - .05, y + .5, (hh >> 8 & 63) / 10, .9 + (hh >> 14 & 7) / 10, (r00 + r11) / 2);
      for (let d = 0; d < 4; d++) { const nt = ter(x + DX[d], y + DY[d]); if (nt === 2) continue; side(x, y, d, nt === -1 ? EDGE : nt === 1 ? LIQ_BED : 0, (cx, cy) => T.rh[cy * N1 + cx], T.Rk[1], 1, r00, T.Rk[0]); }
    }
    /* gisements et décor (cachés sous une construction) */
    if (!W.grid[i] && t !== 2) {
      const o = W.ore[i], m = (r00 + r10 + r11 + r01) / 4;
      if (o >= 0 && t === 0) { const ot = T.oreT[o] || T.oreT[0]; stamp(SB, ot.s, x + .5, 0, y + .5, T.orr[i * 2], T.orr[i * 2 + 1], m); if (ot.g) stamp(GL, ot.g, x + .5, 0, y + .5, T.orr[i * 2], T.orr[i * 2 + 1], m); }
      else if (T.deco[i] >= 0 && t === 0) { const v = T.decoV[T.deco[i]], k = i * 4; stamp(SB, v.s, x + T.dr[k + 2], T.gy[y * N1 + x], y + T.dr[k + 3], T.dr[k], T.dr[k + 1], m); if (v.g) stamp(GL, v.g, x + T.dr[k + 2], T.gy[y * N1 + x], y + T.dr[k + 3], T.dr[k], T.dr[k + 1], m); }
    }
  }
  function side(x, y, d, base, hf, col, mul, rvv, col2) {
    /* paroi verticale du bord d de la case (x, y), du sommet (hf aux coins) jusqu'à base */
    let ax, az, bx, bz; if (d === 0) { ax = x + 1; az = y; bx = x + 1; bz = y + 1; } else if (d === 1) { ax = x + 1; az = y + 1; bx = x; bz = y + 1; } else if (d === 2) { ax = x; az = y + 1; bx = x; bz = y; } else { ax = x; az = y; bx = x + 1; bz = y; }
    const ha = hf(ax, az), hb = hf(bx, bz), m = mul * rvv, top = col2 || col;
    quad(SB, setV(_k[0], ax, ha, az), setV(_k[1], bx, hb, bz), setV(_k[2], bx, base, bz), setV(_k[3], ax, base, az), setC(tA, top, m * .82), setC(tB, top, m * .82), setC(tC, col, m * .55), setC(tD, col, m * .55), DX[d], 0, DY[d]);
  }
  for (const k of ['mesh', 'glow', 'water']) if (c[k]) { R3D.tg.remove(c[k]); c[k].geometry.dispose(); c[k] = null; }
  if (SB.p.length) { const m = c.mesh = new THREE.Mesh(mkGeo(SB), R3D.matGround); m.castShadow = m.receiveShadow = true; R3D.tg.add(m); }
  if (GL.p.length) { const m = c.glow = new THREE.Mesh(mkGeo(GL), R3D.matGlowT); R3D.tg.add(m); }
  if (WB.p.length) { const m = c.water = new THREE.Mesh(mkGeo(WB, 1), R3D.matWater); m.receiveShadow = true; m.renderOrder = 2; R3D.tg.add(m); }
}

R3D.terrainTick = function (dt, T) {
  const tr = R3D.terr; if (!tr) return; const wn = R3D.waterN; wn.offset.set((T * .021) % 1, (T * .013) % 1);
  tr.tchk -= dt; if (tr.tchk > 0) return; tr.tchk = .3; let n = 0; const v = R3D.view;
  /* les tronçons visibles d'abord */
  for (let pass = 0; pass < 2 && n < 4; pass++) for (const c of tr.chunks) {
    const vis = c.cx * CH < v.x1 && (c.cx + 1) * CH > v.x0 && c.cy * CH < v.y1 && (c.cy + 1) * CH > v.y0; if (vis !== !pass) continue;
    const s = chunkSig(c); if (s !== c.sig) { c.sig = s; buildChunk(c); if (++n >= 4) { tr.tchk = .05; break; } }
  }
};
