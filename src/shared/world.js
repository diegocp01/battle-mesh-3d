// The battlefield: height field, paint mask, trees and rocks.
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
    this.blood = new Uint8Array(MASK * MASK);    // persistent arterial blood / battle stain mask
    this.roads = new Uint8Array(MASK * MASK);    // packed-earth Roman crossroads mask
    this.generate(seed);
  }

  generate(seed) {
    this.seed = seed;
    this.n = makeNoise(seed);
    const r = mulberry(seed * 977 + 5);
    this.riv = { a: 0, b: 0, p: 0, q: 0, o: 0 };
    this.fords = [];
    this.lake = null;
    this.mask.fill(0);
    this.blood.fill(0);
    this.roads.fill(0);
    this.bridge = null;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.height[j * N + i] = this.base(i * STEP - HALF, j * STEP - HALF);
    this.treeX = []; this.treeZ = []; this.treeS = []; this.treeK = []; this.treeOn = [];
    this.rockX = []; this.rockZ = []; this.rockS = []; this.rockOn = [];
    this.landmarks = []; this.landmarkCols = [];
    this.treeCells = Array.from({ length: PG * PG }, () => null);
    this.rockCells = Array.from({ length: PG * PG }, () => null);
    this.placeLandmarks(r);
    this.buildRoads();
    this.scatter(r);
  }

  riverZ() { return 0; }

  base(x, z) {
    const { fbm, ridged } = this.n, d = Math.max(Math.abs(x), Math.abs(z)), rad = Math.hypot(x, z);
    // All-land sunlit valley floor with gentle rolling topography in the arena, framed by hills and alpine peaks
    let h = 4.2 + fbm(x * 0.01, z * 0.01, 4) * 5.2 + fbm(x * 0.045, z * 0.045, 3) * 0.75;
    const arenaOpen = smooth(45, 145, rad);
    const hill = smooth(0.08, 0.62, fbm(x * 0.0072 + 31.7, z * 0.0072 - 12.3, 3) + 0.12);
    h += hill * (5.5 + 18.5 * arenaOpen);
    // Foothills and surrounding mountain peaks beyond the arena
    h += smooth(196, 330, d) * 28 * (0.72 + fbm(x * 0.01, z * 0.01, 3));
    const m = smooth(330, 1300, rad);
    if (m > 0) h += m * (22 + 330 * Math.pow(ridged(x * 0.0021 + 3.1, z * 0.0021 + 8.7, 4), 1.5));
    return Math.max(h, 2.4);
  }

  // Bilinear terrain height
  h(x, z) {
    const fx = clamp((x + HALF) / STEP, 0, N - 1.001), fz = clamp((z + HALF) / STEP, 0, N - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, H = this.height, k = j * N + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + N] * (1 - u) + H[k + N + 1] * u) * v;
  }

  deck(x, z) {
    const b = this.bridge;
    if (!b) return -1e9;
    const dz = z - b.z;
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

  stampBlood(x, z, r, amount = 95, soft = 0.65) {
    const B = this.blood, i0 = clamp(Math.floor(x + HALF - r), 0, MASK - 1), i1 = clamp(Math.ceil(x + HALF + r), 0, MASK - 1);
    const j0 = clamp(Math.floor(z + HALF - r), 0, MASK - 1), j1 = clamp(Math.ceil(z + HALF + r), 0, MASK - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(i + 0.5 - HALF - x, j + 0.5 - HALF - z) / r;
      if (d >= 1) continue;
      const k = j * MASK + i;
      B[k] = clamp(B[k] + amount * (1 - smooth(1 - soft, 1, d)), 0, 255);
    }
  }

  toppleTree(id) { if (id >= 0 && id < this.treeOn.length) this.treeOn[id] = 0; }

  // Procedural Roman valley landmarks along the scenic flanks (never obstructing central deployment/clash)
  placeLandmarks(r) {
    const HP_MAP = { arch: 550, tower: 850, stones: 700, wall: 420, camp: 320 };
    const RAD_MAP = { arch: 9.5, tower: 5.5, stones: 8.5, wall: 8.5, camp: 7.5 };
    const addCol = (x, z, rad, lmId) => this.landmarkCols.push({ x, z, r: rad, lmId, active: true });
    const tryPlace = (kind, x, z, yaw, scale, cols) => {
      if (Math.max(Math.abs(x), Math.abs(z)) > LIMIT - 12) return;
      const id = this.landmarks.length, colStart = this.landmarkCols.length;
      const maxHp = HP_MAP[kind] || 500;
      this.landmarks.push({ id, kind, x, z, yaw, scale, hp: maxHp, maxHp, radius: RAD_MAP[kind] || 7, destroyed: false, colStart, colCount: cols.length });
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (const [lx, lz, lr] of cols) addCol(x + lx * c + lz * s, z - lx * s + lz * c, lr * scale, id);
    };
    // 1. Weathered Roman ruined archway & colonnade on the northwest flank ridge
    const rx1 = -78 - r() * 18, rz1 = -52 - r() * 14, ry1 = 0.25 + (r() - 0.5) * 0.4;
    tryPlace('arch', rx1, rz1, ry1, 1.0, [[-4.2, 0, 1.2], [4.2, 0, 1.2], [-8.8, 0.4, 0.85], [8.8, -0.3, 0.85]]);
    // 2. Ruined hilltop stone watchtower on the northeast rise
    const rx2 = 82 + r() * 18, rz2 = -62 - r() * 16, ry2 = -0.4 + (r() - 0.5) * 0.5;
    tryPlace('tower', rx2, rz2, ry2, 1.0, [[0, 0, 3.6]]);
    // 3. Ancient standing stone monolith circle on the southwest edge
    const rx3 = -88 - r() * 14, rz3 = 64 + r() * 16;
    const monoCols = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; monoCols.push([Math.cos(a) * 6.8, Math.sin(a) * 6.8, 0.9]); }
    tryPlace('stones', rx3, rz3, r() * 6.28, 1.0, monoCols);
    // 4. Low mossy Roman boundary wall ruin on the southeast flank
    const rx4 = 84 + r() * 16, rz4 = 58 + r() * 16, ry4 = 0.55 + (r() - 0.5) * 0.4;
    tryPlace('wall', rx4, rz4, ry4, 1.0, [[-6.5, 0, 1.0], [-2.5, 0, 1.0], [2.5, 0, 1.0], [6.5, 0, 1.0]]);
    // 5. Flanking war-camp palisade stakes & banner poles on far west & east edges
    tryPlace('camp', -116, 4 + (r() - 0.5) * 18, 0.12, 1.0, [[0, -6, 0.9], [0, 0, 0.9], [0, 6, 0.9]]);
    tryPlace('camp', 116, -6 + (r() - 0.5) * 18, Math.PI - 0.12, 1.0, [[0, -6, 0.9], [0, 0, 0.9], [0, 6, 0.9]]);
  }

  damageLandmark(id, dmg) {
    const lm = this.landmarks[id];
    if (!lm || lm.destroyed) return 0;
    lm.hp = Math.max(0, lm.hp - dmg);
    if (lm.hp <= 0) {
      lm.destroyed = true;
      for (let k = lm.colStart; k < lm.colStart + lm.colCount; k++) {
        if (this.landmarkCols[k]) this.landmarkCols[k].active = false;
      }
    }
    return lm.hp / lm.maxHp;
  }

  restoreLandmarks() {
    for (const lm of this.landmarks) {
      lm.hp = lm.maxHp;
      lm.destroyed = false;
      for (let k = lm.colStart; k < lm.colStart + lm.colCount; k++) {
        if (this.landmarkCols[k]) this.landmarkCols[k].active = true;
      }
    }
  }

  // Stamp organic packed-earth Roman crossroads & wagon tracks linking the valley landmarks
  buildRoads() {
    const R = this.roads, { fbm } = this.n;
    const stampPath = (ax, az, bx, bz, halfW) => {
      const len = Math.hypot(bx - ax, bz - az), steps = Math.max(12, Math.ceil(len / 1.4));
      const nx = -(bz - az) / (len || 1), nz = (bx - ax) / (len || 1);
      for (let s = 0; s <= steps; s++) {
        const u = s / steps, bend = Math.sin(u * Math.PI) * 11 * fbm(u * 2.1 + ax * 0.01, bz * 0.01, 2);
        const cx = ax + (bx - ax) * u + nx * bend, cz = az + (bz - az) * u + nz * bend;
        const r = halfW * (0.88 + 0.24 * Math.sin(u * 13 + ax));
        const i0 = clamp(Math.floor(cx + HALF - r - 1), 0, MASK - 1), i1 = clamp(Math.ceil(cx + HALF + r + 1), 0, MASK - 1);
        const j0 = clamp(Math.floor(cz + HALF - r - 1), 0, MASK - 1), j1 = clamp(Math.ceil(cz + HALF + r + 1), 0, MASK - 1);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const px = i + 0.5 - HALF, pz = j + 0.5 - HALF;
          const d = Math.hypot(px - cx, pz - cz) / r;
          if (d >= 1.15) continue;
          const wob = fbm(px * 0.09, pz * 0.09, 2) * 0.28;
          const v = Math.round(clamp((1 - smooth(0.45, 1.08, d + wob)) * 235, 0, 255));
          const k = j * MASK + i;
          if (v > R[k]) R[k] = v;
        }
      }
    };
    const byKind = (k) => this.landmarks.filter((l) => l.kind === k);
    const camps = byKind('camp'), arch = byKind('arch')[0], tower = byKind('tower')[0], wall = byKind('wall')[0], stones = byKind('stones')[0];
    // Main east-west Roman military road across the valley center
    if (camps.length >= 2) stampPath(camps[0].x + 6, camps[0].z, camps[1].x - 6, camps[1].z, 4.4);
    else stampPath(-125, 0, 125, 0, 4.4);
    // Diagonal northwest-to-southeast road through the central crossroads
    if (arch && wall) stampPath(arch.x, arch.z + 6, wall.x - 4, wall.z - 5, 3.8);
    // Winding trails to the hilltop watchtower and standing stones
    if (tower) stampPath(18, -8, tower.x - 5, tower.z + 5, 3.1);
    if (stones) stampPath(-16, 12, stones.x + 7, stones.z - 6, 2.8);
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
      let nearLm = false;
      for (const lc of this.landmarkCols) if ((lc.x - x) ** 2 + (lc.z - z) ** 2 < (lc.r + 5.5) ** 2) { nearLm = true; break; }
      if (nearLm) continue;
      // Keep Roman roads clear of tree trunks
      if (this.roads[clamp((z + HALF) | 0, 0, MASK - 1) * MASK + clamp((x + HALF) | 0, 0, MASK - 1)] > 70) continue;
      let f = fbm(x * 0.014 + 50, z * 0.014 + 20, 3) * 2.1 - 0.28;
      f = Math.max(f, smooth(178, 215, d) * 0.8);
      // keep a broad open valley plain for large land battles, with wooded flanks and hills
      f -= 1.45 * (1 - smooth(68, 122, Math.hypot(x, z)));
      f = Math.max(f, 0.008);
      if (pick > f) continue;
      const kind = h > 13 || fbm(x * 0.01 - 9, z * 0.01, 2) > 0.02 ? TREE.PINE : size < 0.28 ? TREE.BIRCH : TREE.OAK;
      if (this.treeNear(x, z, 3.3) < 0) this.addTree(x, z, 0.75 + size * 0.65, r() < 0.16 ? TREE.BUSH : kind);
    }
    for (let t = 0; t < 1500; t++) {
      const x = (r() - 0.5) * (SIZE - 12), z = (r() - 0.5) * (SIZE - 12), h = this.h(x, z), sl = this.slope(x, z), a = r(), s = r();
      const rad = Math.hypot(x, z);
      const pr = rad < 62 ? 0.004 : sl > 0.3 ? 0.32 : 0.04;
      if (a > pr || h < 0.5) continue;
      this.addRock(x, z, 0.45 + s * s * 2.5);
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
