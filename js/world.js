/* Forge & Monster's — fabrication d'un monde à partir d'une graine */
const MAP = 52;

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(v, k) {
    const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v);
    while (i) { const p = i - 1 >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v;
  }
  pop() {
    const K = this.k, V = this.v, top = V[0]; this.min = K[0]; const k = K.pop(), v = V.pop(), n = K.length;
    if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; }
    return top;
  }
}

/* chemin le moins cher entre deux cases, en creusant si besoin */
function carvePath(N, ter, sx, sy, gx, gy, cost, r) {
  const D = new Float32Array(N * N).fill(1e9), P = new Int32Array(N * N).fill(-1), h = new Heap(), s = sy * N + sx, g = gy * N + gx;
  D[s] = 0; h.push(s, 0);
  while (h.size) {
    const i = h.pop(); if (i === g) break; const x = i % N, y = i / N | 0;
    for (let d = 0; d < 4; d++) {
      const X = x + DX[d], Y = y + DY[d]; if (X < 1 || Y < 1 || X >= N - 1 || Y >= N - 1) continue;
      const j = Y * N + X, c = D[i] + cost[ter[j]] + r() * .5; if (c < D[j]) { D[j] = c; P[j] = i; h.push(j, c); }
    }
  }
  const out = []; for (let i = g; i >= 0; i = P[i]) out.push(i); return out;
}

/* Les petites cartes (académie, anciennes sauvegardes v1 en 52×52) gardent exactement l'ancien générateur :
   une sauvegarde v1 ne stocke que la graine, le terrain doit donc être recréé à l'identique. */
/* arbre des chemins les moins chers depuis (sx, sy) vers toute la carte : P[i] = case précédente */
function carveTree(N, ter, sx, sy, cost, r) {
  const D = new Float32Array(N * N).fill(1e9), P = new Int32Array(N * N).fill(-1), h = new Heap(), s = sy * N + sx; D[s] = 0; h.push(s, 0);
  while (h.size) {
    const i = h.pop(); if (h.min > D[i]) continue; const x = i % N, y = i / N | 0;
    for (let d = 0; d < 4; d++) { const X = x + DX[d], Y = y + DY[d]; if (X < 1 || Y < 1 || X >= N - 1 || Y >= N - 1) continue; const j = Y * N + X, c = D[i] + cost[ter[j]] + r() * .5; if (c < D[j]) { D[j] = c; P[j] = i; h.push(j, c); } }
  }
  return P;
}
function genWorld(seed, biome, lvl, opt = {}) {
  const N = opt.N || MAP; if (N > 64 && !opt.patches) return genBig(seed, biome, lvl, opt);
  const g = genSmall(seed, biome, lvl, opt); g.rich = new Uint8Array(N * N).fill(10); return g;
}
function genSmall(seed, biome, lvl, opt = {}) {
  const N = opt.N || MAP, r = rng(seed), bio = BIOMES[biome], ter = new Uint8Array(N * N), ore = new Int8Array(N * N).fill(-1);
  const c = (N - 1) / 2, ids = Object.keys(SHAPES), shape = opt.shape || ids[Math.floor(r() * ids.length)];
  const n1 = noise2(seed ^ 0x51ab), n2 = noise2(seed ^ 0x7f31), sc = shape === 'ilots' ? 5 : 8 + r() * 3;
  const h = new Float32Array(N * N), m = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; h[i] = n1(x / sc, y / sc) * .65 + n1(x / sc * 2.1 + 40, y / sc * 2.1) * .35;
    m[i] = n2(x / 6, y / 6) * .6 + n2(x / 2.8, y / 2.8 + 70) * .4;
  }
  const q = (a, f) => Float32Array.from(a).sort()[clamp(Math.floor(a.length * f), 0, a.length - 1)];
  const lf = bio.liq * (shape === 'ilots' ? 1.35 : shape === 'massif' ? .7 : 1), rf = bio.rock * (shape === 'massif' ? 1.5 : shape === 'ouvert' ? .7 : 1);
  const lt = q(h, lf), rt = q(m, 1 - rf);
  if (!opt.flat) for (let i = 0; i < N * N; i++) ter[i] = h[i] < lt ? 1 : m[i] > rt ? 2 : 0;
  if (!opt.flat && shape === 'riviere') {
    const a = r() * Math.PI, off = (r() < .5 ? -1 : 1) * (8 + r() * 4), w = 1.1 + r() * .9, ph = r() * 9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x - c) * Math.cos(a) + (y - c) * Math.sin(a), v = -(x - c) * Math.sin(a) + (y - c) * Math.cos(a);
      if (Math.abs(v - off - Math.sin(u / 5 + ph) * 2.4) < w) ter[y * N + x] = 1;
    }
  }
  const clear = (cx, cy, R) => { for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) if (x >= 0 && y >= 0 && x < N && y < N && Math.hypot(x - cx, y - cy) <= R) ter[y * N + x] = 0; };
  clear(c, c, 7.5);
  /* gisements : proches d'abord, cristal plus loin */
  const patches = opt.patches || [], P = [];
  if (!opt.patches) {
    const far = Math.min(1.5, (lvl - 1) * .2);
    const want = [[FER, 8.5, 10], [CUI, 9, 11.5], [FER, 11, 15], [CAR, 11, 14.5], [CRI, 13, 17], [CUI, 14, 19], [FER, 16, 21], [CAR, 17, 21], [CRI, 18, 22]];
    for (const [o, a, b] of want) for (let t = 0; t < 80; t++) {
      const an = r() * Math.PI * 2, d = a + far + r() * (b - a), x = c + Math.cos(an) * d, y = c + Math.sin(an) * d;
      if (x < 4 || y < 4 || x > N - 5 || y > N - 5 || P.some(p => Math.hypot(p.x - x, p.y - y) < 6.3 - t * .02)) continue;
      P.push({ o, x, y, R: 2.35 + r() * .5 }); break;
    }
  } else for (const p of patches) P.push(p);
  for (const p of P) {
    clear(p.x, p.y, p.R + 1.3);
    for (let y = Math.floor(p.y - 4); y <= p.y + 4; y++) for (let x = Math.floor(p.x - 4); x <= p.x + 4; x++) {
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      if (Math.hypot(x - p.x, y - p.y) < p.R + (n2(x * .9 + p.o * 13, y * .9) - .5) * .7) ore[y * N + x] = p.o;
    }
  }
  /* nids ennemis au bord, reliés au centre par la terre */
  const nests = [], K = opt.nests ?? Math.min(4, 1 + Math.floor((lvl - 1) / 2)), a0 = r() * Math.PI * 2;
  if (opt.nestAt) nests.push(...opt.nestAt.map(p => ({ x: p[0], y: p[1] })));
  else for (let k = 0; k < K; k++) {
    let best = null;
    for (let t = 0; t < 24; t++) {
      const a = a0 + k / K * Math.PI * 2 + (r() - .5) * 1.1, x = Math.round(clamp(c + Math.cos(a) * c * 1.3, 2, N - 3)), y = Math.round(clamp(c + Math.sin(a) * c * 1.3, 2, N - 3));
      const s = Math.min(99, ...P.map(p => Math.hypot(p.x - x, p.y - y))); if (!best || s > best.s) best = { x, y, s };
    }
    nests.push({ x: best.x, y: best.y });
  }
  for (const s of nests) {
    clear(s.x, s.y, 2.2);
    for (const i of carvePath(N, ter, s.x, s.y, Math.round(c), Math.round(c), [1, 7, 6], r)) { const x = i % N, y = i / N | 0; ter[i] = 0; for (let d = 0; d < 2; d++) { const X = x + DX[d], Y = y + DY[d]; if (X < N - 1 && Y < N - 1) ter[Y * N + X] = 0; } }
  }
  for (const p of P) for (const i of carvePath(N, ter, Math.round(p.x), Math.round(p.y), Math.round(c), Math.round(c), [1, 1.3, 7], r)) if (ter[i] === 2) ter[i] = 0;
  /* petites cases isolées : on les gomme */
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; if (ter[i] && ter[i - 1] !== ter[i] && ter[i + 1] !== ter[i] && ter[i - N] !== ter[i] && ter[i + N] !== ter[i]) ter[i] = 0; }
  return { N, ter, ore, nests, patches: P, shape };
}

/* ---------- grande carte (160×160) : gisements plus nombreux et plus riches au loin, nids dispersés ---------- */
function genBig(seed, biome, lvl, opt = {}) {
  const N = opt.N, r = rng(seed ^ 0x2b16), bio = BIOMES[biome], ter = new Uint8Array(N * N), ore = new Int8Array(N * N).fill(-1), rich = new Uint8Array(N * N).fill(10);
  const c = (N - 1) / 2, ids = Object.keys(SHAPES), shape = opt.shape || ids[Math.floor(r() * ids.length)];
  const n1 = noise2(seed ^ 0x51ab), n2 = noise2(seed ^ 0x7f31), n3 = noise2(seed ^ 0x1d07), sc = shape === 'ilots' ? 7 : 11 + r() * 4;
  const h = new Float32Array(N * N), m = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; h[i] = n1(x / sc, y / sc) * .55 + n1(x / sc * 2.1 + 40, y / sc * 2.1) * .3 + n3(x / (sc * 3), y / (sc * 3)) * .15;
    m[i] = n2(x / 7, y / 7) * .6 + n2(x / 3, y / 3 + 70) * .4;
  }
  const q = (a, f) => Float32Array.from(a).sort()[clamp(Math.floor(a.length * f), 0, a.length - 1)];
  const lf = bio.liq * (shape === 'ilots' ? 1.35 : shape === 'massif' ? .7 : 1), rf = bio.rock * (shape === 'massif' ? 1.5 : shape === 'ouvert' ? .7 : 1);
  const lt = q(h, lf), rt = q(m, 1 - rf);
  if (!opt.flat) for (let i = 0; i < N * N; i++) ter[i] = h[i] < lt ? 1 : m[i] > rt ? 2 : 0;
  if (!opt.flat && shape === 'riviere') {
    const a = r() * Math.PI, off = (r() < .5 ? -1 : 1) * (12 + r() * 8), w = 1.3 + r() * 1.1, ph = r() * 9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x - c) * Math.cos(a) + (y - c) * Math.sin(a), v = -(x - c) * Math.sin(a) + (y - c) * Math.cos(a);
      if (Math.abs(v - off - Math.sin(u / 7 + ph) * 3.5) < w) ter[y * N + x] = 1;
    }
  }
  const clear = (cx, cy, R) => { for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) if (x >= 0 && y >= 0 && x < N && y < N && Math.hypot(x - cx, y - cy) <= R) ter[y * N + x] = 0; };
  clear(c, c, 9);
  /* gisements : le premier anneau ressemble à l'ancienne carte, puis des gisements plus gros et plus riches au loin */
  const P = [], far = Math.min(1.5, (lvl - 1) * .2);
  const place = (o, a, b, R0, tries = 80) => {
    for (let t = 0; t < tries; t++) {
      const an = r() * Math.PI * 2, d = a + r() * (b - a), x = c + Math.cos(an) * d, y = c + Math.sin(an) * d;
      if (x < 5 || y < 5 || x > N - 6 || y > N - 6 || P.some(p => Math.hypot(p.x - x, p.y - y) < p.R + R0 + 2.6 - t * .02)) continue;
      const dist = Math.hypot(x - c, y - c), p = { o, x, y, R: R0 + r() * .5, q: Math.min(3, 1 + Math.max(0, dist - 24) / 40) }; P.push(p); return p;
    }
    return null;
  };
  for (const [o, a, b] of [[FER, 8.5, 10], [CUI, 9, 11.5], [FER, 11, 15], [CAR, 11, 14.5], [CRI, 13, 17], [CUI, 14, 19], [FER, 16, 21], [CAR, 17, 21], [CRI, 18, 22]]) place(o, a + far, b + far, 2.35);
  for (let ring = 0; ring < 6; ring++) { const a = 26 + ring * 9, n = 5 + ring * 2, R0 = 2.6 + ring * .35; for (let k = 0; k < n; k++) place(ORES[(k + ring) % 4], a, a + 9, R0, 40); }
  for (const p of P) {
    clear(p.x, p.y, p.R + 1.3); const R4 = Math.ceil(p.R + 2);
    for (let y = Math.floor(p.y - R4); y <= p.y + R4; y++) for (let x = Math.floor(p.x - R4); x <= p.x + R4; x++) {
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      if (Math.hypot(x - p.x, y - p.y) < p.R + (n2(x * .9 + p.o * 13, y * .9) - .5) * .7) { ore[y * N + x] = p.o; rich[y * N + x] = Math.round(p.q * 10); }
    }
  }
  /* nids : dispersés loin du centre, de plus en plus nombreux */
  const nests = [], K = opt.nests ?? Math.min(6, 1 + Math.floor((lvl - 1) / 2)), a0 = r() * Math.PI * 2;
  if (opt.nestAt) nests.push(...opt.nestAt.map(p => ({ x: p[0], y: p[1] })));
  else for (let k = 0; k < K; k++) {
    let best = null;
    for (let t = 0; t < 24; t++) {
      const a = a0 + k / K * Math.PI * 2 + (r() - .5) * 1.1, d = 40 + r() * 18 + k * 3, x = Math.round(clamp(c + Math.cos(a) * d, 3, N - 4)), y = Math.round(clamp(c + Math.sin(a) * d, 3, N - 4));
      const s = Math.min(99, ...P.map(p => Math.hypot(p.x - x, p.y - y) - p.R)); if (!best || s > best.s) best = { x, y, s };
    }
    nests.push({ x: best.x, y: best.y });
  }
  for (const s of nests) {
    clear(s.x, s.y, 2.6);
    for (const i of carvePath(N, ter, s.x, s.y, Math.round(c), Math.round(c), [1, 7, 6], r)) { const x = i % N, y = i / N | 0; ter[i] = 0; for (let d = 0; d < 2; d++) { const X = x + DX[d], Y = y + DY[d]; if (X < N - 1 && Y < N - 1) ter[Y * N + X] = 0; } }
  }
  /* chaque gisement reste accessible à pied depuis le noyau (on creuse la roche, l'eau se franchit en convoyeur) */
  const T = carveTree(N, ter, Math.round(c), Math.round(c), [1, 1.3, 7], r);
  for (const p of P) for (let i = Math.round(p.y) * N + Math.round(p.x); i >= 0; i = T[i]) if (ter[i] === 2) ter[i] = 0;
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; if (ter[i] && ter[i - 1] !== ter[i] && ter[i + 1] !== ter[i] && ter[i - N] !== ter[i] && ter[i + N] !== ter[i]) ter[i] = 0; }
  return { N, ter, ore, rich, nests, patches: P, shape };
}
