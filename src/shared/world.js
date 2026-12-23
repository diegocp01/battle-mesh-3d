// The battlefield: height field, paint mask, trees, rocks and the bridge.
// Both the worker and the renderer own a copy and apply the same ordered edits, so they never drift.
import { makeNoise, mulberry, clamp, lerp, smooth } from './noise.js';

export const SIZE = 512;        // metres covered by the editable field
export const N = 321;           // vertices per side
export const STEP = SIZE / (N - 1);
export const HALF = SIZE / 2;
export const LIMIT = 196;       // units stay inside +-LIMIT
export const MASK = 512;        // mask texels per side (1 m)
export const WATER = 0;
export const TREE = { PINE: 0, OAK: 1, BIRCH: 2, BUSH: 3 };
const PCELL = 4, PG = SIZE / PCELL;

export class World {
  constructor(seed = 7) {
    this.height = new Float32Array(N * N);
    this.mask = new Uint8Array(MASK * MASK * 4); // R scorch, G trample, B lava, A snow
    this.generate(seed);
  }

  generate(seed) {
    this.seed = seed;
    this.n = makeNoise(seed);
    const r = mulberry(seed * 977 + 5);
    this.riv = { a: 20 + r() * 14, b: 8 + r() * 9, p: r() * 6.28, q: r() * 6.28, o: (r() - 0.5) * 16 };
    this.fords = [-104 + r() * 26, 82 + r() * 30];
    this.lake = { x: (r() < 0.5 ? -1 : 1) * (115 + r() * 20), z: -112 + r() * 14, r: 24 + r() * 8 };
    this.mask.fill(0);
    const bx = -8 + r() * 16, bz = this.riverZ(bx);
    this.bridge = { x: bx, z: bz, half: 19, w: 3.6, base: 2.1, rise: 2.0 };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.height[j * N + i] = this.base(i * STEP - HALF, j * STEP - HALF);
    this.treeX = []; this.treeZ = []; this.treeS = []; this.treeK = []; this.treeOn = [];
    this.rockX = []; this.rockZ = []; this.rockS = []; this.rockOn = [];
    this.treeCells = Array.from({ length: PG * PG }, () => null);
    this.rockCells = Array.from({ length: PG * PG }, () => null);
    this.scatter(r);
  }

  riverZ(x) { const v = this.riv; return v.o + v.a * Math.sin(x * 0.0125 + v.p) + v.b * Math.sin(x * 0.031 + v.q); }

  base(x, z) {
    const { fbm, ridged } = this.n, d = Math.max(Math.abs(x), Math.abs(z)), rad = Math.hypot(x, z);
    let h = 3.6 + fbm(x * 0.011, z * 0.011, 4) * 6 + fbm(x * 0.05, z * 0.05, 3) * 0.9;
    const hill = smooth(0.08, 0.62, fbm(x * 0.0072 + 31.7, z * 0.0072 - 12.3, 3) + 0.12);
    h += hill * 24;
    const rz = this.riverZ(x), dr = Math.abs(z - rz);
    // foothills and then mountains beyond the arena, parted where the river leaves the valley
    const gap = lerp(0.12, 1, smooth(40, 330, dr));
    h += smooth(196, 330, d) * 26 * gap * (0.7 + fbm(x * 0.01, z * 0.01, 3));
    const m = smooth(330, 1300, rad);
    if (m > 0) h += m * gap * (20 + 330 * Math.pow(ridged(x * 0.0021 + 3.1, z * 0.0021 + 8.7, 4), 1.5));
    h = Math.max(h, 1.15);
    const lk = this.lake, dl = Math.hypot(x - lk.x, (z - lk.z) * 1.25) + fbm(x * 0.05, z * 0.05, 2) * 9;
    h = lerp(-2.6, h, smooth(lk.r * 0.45, lk.r * 1.5, dl));
    const wob = fbm(x * 0.03 + 9, z * 0.03, 3) * 7;
    let bed = -3.1;
    for (const f of this.fords) bed = lerp(-0.32, bed, smooth(8, 24, Math.abs(x - f)));
    h = lerp(bed, h, smooth(6 + Math.max(0, rad - 300) * 0.02, 32 + Math.max(0, rad - 260) * 0.12, dr + wob * smooth(4, 20, dr)));
    const b = this.bridge, bdx = Math.abs(x - b.x), bdz = Math.abs(z - b.z);
    if (bdx < 14 && bdz < 40) h = lerp(b.base, h, Math.max(smooth(5, 14, bdx), smooth(26, 40, bdz), 1 - smooth(13, 19, bdz)));
    return h;
  }

  // Bilinear terrain height
  h(x, z) {
    const fx = clamp((x + HALF) / STEP, 0, N - 1.001), fz = clamp((z + HALF) / STEP, 0, N - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, H = this.height, k = j * N + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + N] * (1 - u) + H[k + N + 1] * u) * v;
  }

  deck(x, z) {
    const b = this.bridge, dz = z - b.z;
    if (Math.abs(x - b.x) > b.w || Math.abs(dz) > b.half) return -1e9;
    const t = dz / b.half;
    return b.base + b.rise * (1 - t * t) + 0.12;
  }

  ground(x, z) { return Math.max(this.h(x, z), this.deck(x, z)); }

  slope(x, z) { const e = 1.4; return Math.hypot(this.h(x + e, z) - this.h(x - e, z), this.h(x, z + e) - this.h(x, z - e)) / (2 * e); }

  maskAt(x, z, c) {
    const i = clamp((x + HALF) | 0, 0, MASK - 1), j = clamp((z + HALF) | 0, 0, MASK - 1);
    return this.mask[(j * MASK + i) * 4 + c];
  }

  stampMask(x, z, r, c, amount, soft = 0.6) {
    const M = this.mask, i0 = clamp(Math.floor(x + HALF - r), 0, MASK - 1), i1 = clamp(Math.ceil(x + HALF + r), 0, MASK - 1);
    const j0 = clamp(Math.floor(z + HALF - r), 0, MASK - 1), j1 = clamp(Math.ceil(z + HALF + r), 0, MASK - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(i + 0.5 - HALF - x, j + 0.5 - HALF - z) / r;
      if (d >= 1) continue;
      const k = (j * MASK + i) * 4 + c;
      M[k] = clamp(M[k] + amount * (1 - smooth(1 - soft, 1, d)), 0, 255);
    }
  }

  cell(x, z) { return clamp((z + HALF) / PCELL | 0, 0, PG - 1) * PG + clamp((x + HALF) / PCELL | 0, 0, PG - 1); }

  addTree(x, z, s, k) {
    const id = this.treeX.length, c = this.cell(x, z);
    this.treeX.push(x); this.treeZ.push(z); this.treeS.push(s); this.treeK.push(k); this.treeOn.push(1);
    (this.treeCells[c] ||= []).push(id);
    return id;
  }

  addRock(x, z, s) {
    const id = this.rockX.length, c = this.cell(x, z);
    this.rockX.push(x); this.rockZ.push(z); this.rockS.push(s); this.rockOn.push(1);
    (this.rockCells[c] ||= []).push(id);
  }

  treeNear(x, z, r) {
    const n = Math.ceil(r / PCELL), ci = clamp((x + HALF) / PCELL | 0, 0, PG - 1), cj = clamp((z + HALF) / PCELL | 0, 0, PG - 1);
    for (let j = Math.max(0, cj - n); j <= Math.min(PG - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(PG - 1, ci + n); i++) {
      const L = this.treeCells[j * PG + i];
      if (L) for (const t of L) if (this.treeOn[t] && (this.treeX[t] - x) ** 2 + (this.treeZ[t] - z) ** 2 < r * r) return t;
    }
    return -1;
  }

  scatter(r) {
    const { fbm } = this.n;
    for (let t = 0; t < 9000; t++) {
      const x = (r() - 0.5) * (SIZE - 12), z = (r() - 0.5) * (SIZE - 12), d = Math.max(Math.abs(x), Math.abs(z));
      const h = this.h(x, z), pick = r(), size = r();
      if (h < 1.0 || this.slope(x, z) > 0.62) continue;
      let f = fbm(x * 0.014 + 50, z * 0.014 + 20, 3) * 2.1 - 0.28;
      f = Math.max(f, smooth(178, 215, d) * 0.8);
      // keep two broad meadows open for armies
      f -= 1.3 * (1 - smooth(55, 105, Math.hypot(x, z)));
      f = Math.max(f, 0.012);
      if (pick > f) continue;
      const kind = h > 13 || fbm(x * 0.01 - 9, z * 0.01, 2) > 0.02 ? TREE.PINE : size < 0.28 ? TREE.BIRCH : TREE.OAK;
      if (this.treeNear(x, z, 3.3) < 0) this.addTree(x, z, 0.75 + size * 0.65, r() < 0.16 ? TREE.BUSH : kind);
    }
    for (let t = 0; t < 1500; t++) {
      const x = (r() - 0.5) * (SIZE - 12), z = (r() - 0.5) * (SIZE - 12), h = this.h(x, z), sl = this.slope(x, z), a = r(), s = r();
      const near = Math.abs(z - this.riverZ(x)) < 22;
      const pr = near ? 0.24 : sl > 0.4 ? 0.3 : 0.035;
      if (a > pr || h < -1.3 || Math.abs(x - this.bridge.x) < 9 && Math.abs(z - this.bridge.z) < 40) continue;
      this.addRock(x, z, near ? 0.35 + s * 0.9 : 0.4 + s * s * 2.6);
    }
  }

  clearProps(x, z, r) {
    let n = 0;
    for (let t = 0; t < this.treeX.length; t++) if (this.treeOn[t] && Math.hypot(this.treeX[t] - x, this.treeZ[t] - z) < r) { this.treeOn[t] = 0; n++; }
    for (let t = 0; t < this.rockX.length; t++) if (this.rockOn[t] && Math.hypot(this.rockX[t] - x, this.rockZ[t] - z) < r) { this.rockOn[t] = 0; n++; }
    return n;
  }

  // One brush dab. `e.n` is a counter that seeds any randomness.
  edit(e) {
    const { x, z, r, k } = e, H = this.height;
    const s = e.s ?? 1;
    if (k === 'lava' || k === 'snow') { this.stampMask(x, z, r, k === 'lava' ? 2 : 3, 90 * s); if (k === 'lava') this.clearProps(x, z, r * 0.8); return; }
    if (k === 'clear') { this.clearProps(x, z, r); for (let c = 0; c < 4; c++) this.stampMask(x, z, r, c, -120); return; }
    if (k === 'forest' || k === 'rocks') {
      const rnd = mulberry(e.n * 7919 + 13), tries = Math.max(1, Math.round(r * r * 0.02 * s));
      for (let t = 0; t < tries; t++) {
        const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, sz = rnd(), kd = rnd();
        if (Math.max(Math.abs(px), Math.abs(pz)) > HALF - 4 || this.deck(px, pz) > -1e8) continue;
        const h = this.h(px, pz);
        if (k === 'forest') { if (h > 0.5 && this.treeNear(px, pz, 2.6) < 0) this.addTree(px, pz, 0.7 + sz * 0.7, h > 13 || kd < 0.4 ? TREE.PINE : kd < 0.8 ? TREE.OAK : kd < 0.92 ? TREE.BIRCH : TREE.BUSH); }
        else if (t < tries * 0.35 + 1) this.addRock(px, pz, 0.4 + sz * sz * 3);
      }
      return;
    }
    const i0 = clamp(Math.floor((x - r + HALF) / STEP), 1, N - 2), i1 = clamp(Math.ceil((x + r + HALF) / STEP), 1, N - 2);
    const j0 = clamp(Math.floor((z - r + HALF) / STEP), 1, N - 2), j1 = clamp(Math.ceil((z + r + HALF) / STEP), 1, N - 2);
    const mid = e.h ?? this.h(x, z);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = i * STEP - HALF, pz = j * STEP - HALF, d = Math.hypot(px - x, pz - z) / r;
      if (d >= 1) continue;
      const edge = 1 - smooth(HALF - 26, HALF - 6, Math.max(Math.abs(px), Math.abs(pz)));
      const w = (1 - d * d) * (1 - d * d) * s * edge, q = j * N + i;
      if (k === 'raise') H[q] = Math.min(60, H[q] + w * 0.62 * Math.min(1.6, r / 12) * (1 + 0.5 * this.n.fbm(px * 0.09, pz * 0.09, 3)));
      else if (k === 'lower') H[q] = Math.max(-5, H[q] - w * 0.55);
      else if (k === 'river') { const bed = -3 + 2.6 * smooth(0.35, 1, d); if (H[q] > bed) H[q] = lerp(H[q], bed, Math.min(1, (1 - smooth(0.55, 1, d)) * 0.5 * s * edge)); }
      else if (k === 'level') H[q] = lerp(H[q], mid, Math.min(1, w * 0.45));
      else if (k === 'crater') H[q] = Math.max(-2.5, H[q] - s * edge * (Math.cos(Math.min(1, d * 1.25) * 3.14) * 0.5 + 0.18) * r * 0.2);
    }
    if (k === 'river' || k === 'crater') this.clearProps(x, z, r * 0.7);
  }
}
