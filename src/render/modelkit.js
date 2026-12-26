// High-detail procedural modelling kit: spline-subdivided tubes, beveled boxes, sculpted blades,
// thick membranes, 2-bone smooth skinning, material classes and baked geometric ambient occlusion.
import * as THREE from 'three/webgpu';

const tmpC = new THREE.Color();
export const rgb = (hex) => { tmpC.set(hex); return [tmpC.r, tmpC.g, tmpC.b]; }; // three converts sRGB to linear
const cache = new Map();
const col = (c) => { if (Array.isArray(c)) return c; let v = cache.get(c); if (!v) cache.set(c, v = rgb(c)); return v; };
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (t) => t * t * (3 - 2 * t);

// Material classes for procedural PBR micro-relief, roughness modulation, sheen, clearcoat and SSS
export const MAT = { SKIN: 0, STEEL: 1, GOLD: 2, CLOTH: 3, LEATHER: 4, FUR: 5, CHITIN: 6, WOOD: 7 };

function inferMat(o, k) {
  if (o.mat !== undefined) return o.mat;
  const m = o.metal ?? 0, r = o.rough ?? 0.78;
  if (m > 0.45) return k[0] > k[2] * 1.18 ? MAT.GOLD : MAT.STEEL;
  if (o.team > 0.5 && r >= 0.7) return MAT.CLOTH;
  if (r <= 0.42) return MAT.CHITIN;
  if (r >= 0.94) return MAT.FUR;
  return MAT.SKIN;
}

// Catmull-Rom scalar/vector interpolation
function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export class Skeleton {
  constructor() { this.names = {}; this.list = []; }
  bone(name, parent, x, y, z) { this.names[name] = this.list.length; this.list.push({ parent: parent ? this.names[parent] : -1, p: [x, y, z] }); return this; }
}

export class Kit {
  constructor(skel, detail) {
    this.s = skel; this.detail = detail;
    this.pos = []; this.nor = []; this.col = []; this.mat = []; this.skin = []; this.idx = [];
    this.parts = []; this.partId = 0; this.def = {};
  }
  b(name) { if (typeof name === 'number') return name; const i = this.s.names[name]; if (i === undefined) throw new Error('no bone ' + name); return i; }
  seg(n, exact = false) {
    if (exact) return this.detail === 0 ? n : this.detail === 1 ? Math.max(4, Math.round(n * 0.7)) : Math.max(3, Math.round(n * 0.45));
    return this.detail === 0 ? Math.max(6, Math.round(n * 1.65)) : this.detail === 1 ? Math.max(5, Math.round(n * 0.8)) : Math.max(3, Math.round(n * 0.4));
  }
  nextPart() { return ++this.partId; }
  vert(p, bone, c, o = {}) {
    const k = col(c), b0 = this.b(bone), b1 = o.b2 !== undefined ? this.b(o.b2) : b0, w1 = b1 === b0 ? 0 : clamp01(o.w2 ?? 0);
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(0, 0, 0);
    this.col.push(k[0], k[1], k[2], o.team || 0);
    this.mat.push(o.rough ?? 0.78, o.metal ?? 0, o.glow ?? 0, inferMat(o, k));
    this.skin.push(b0, b1, w1, o.ao ?? 1);
    this.parts.push(this.partId);
    return this.pos.length / 3 - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  smooth(v0, i0) { // area-weighted normals for vertices added since v0
    const P = this.pos, N = this.nor, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = i0; i < this.idx.length; i += 3) {
      const x = this.idx[i], y = this.idx[i + 1], z = this.idx[i + 2];
      a.fromArray(P, x * 3); b.fromArray(P, y * 3).sub(a); c.fromArray(P, z * 3).sub(a); b.cross(c);
      for (const q of [x, y, z]) { N[q * 3] += b.x; N[q * 3 + 1] += b.y; N[q * 3 + 2] += b.z; }
    }
    for (let v = v0; v < P.length / 3; v++) {
      a.fromArray(N, v * 3); const l = a.length();
      if (l > 1e-10) { N[v * 3] = a.x / l; N[v * 3 + 1] = a.y / l; N[v * 3 + 2] = a.z / l; } else { N[v * 3] = 0; N[v * 3 + 1] = 1; N[v * 3 + 2] = 0; }
    }
  }

  // rings: [{p:[x,y,z], r:radius|[side,up], b:bone, b2?:bone, w2?:0..1, c:color}]
  tube(rings, o = {}) {
    if ((o.max ?? 2) < this.detail) return this;
    this.nextPart();
    const seg = this.seg(o.seg || 10, o.exactSeg), v0 = this.pos.length / 3, i0 = this.idx.length;
    let src = rings;
    if (this.detail === 2 && rings.length > 4 && !o.keep) src = rings.filter((_, i) => i === 0 || i === rings.length - 1 || i % 2 === 0);

    // Resolve ring properties first so spline subdivision interpolates smoothly
    let curB = o.b, curC = o.c;
    const baseRings = src.map((r) => {
      if (r.b !== undefined) curB = r.b;
      if (r.c !== undefined) curC = r.c;
      const rx = Array.isArray(r.r) ? r.r[0] : r.r, ry = Array.isArray(r.r) ? r.r[1] : r.r;
      return { ...r, p: r.p, rx, ry, b: curB, c: curC };
    });

    // Subdivide along length with Catmull-Rom at LOD 0 (and light smooth blend at LOD 1)
    let R = baseRings;
    const sub = o.subdiv === false ? 1 : this.detail === 0 ? (o.subdiv ?? (baseRings.length >= 3 ? 2 : 2)) : this.detail === 1 ? (o.subdiv1 ?? 1) : 1;
    if (sub > 1 && baseRings.length >= 2) {
      R = [];
      const m = baseRings.length;
      for (let i = 0; i < m - 1; i++) {
        const r0 = baseRings[Math.max(0, i - 1)], r1 = baseRings[i], r2 = baseRings[i + 1], r3 = baseRings[Math.min(m - 1, i + 2)];
        const c1 = typeof r1.c === 'function' ? null : col(r1.c), c2 = typeof r2.c === 'function' ? null : col(r2.c);
        for (let s = 0; s < sub; s++) {
          const f = s / sub;
          if (s === 0) { R.push(r1); continue; }
          const px = cr(r0.p[0], r1.p[0], r2.p[0], r3.p[0], f);
          const py = cr(r0.p[1], r1.p[1], r2.p[1], r3.p[1], f);
          const pz = cr(r0.p[2], r1.p[2], r2.p[2], r3.p[2], f);
          const rx = Math.max(0.001, r1.rx + (r2.rx - r1.rx) * f);
          const ry = Math.max(0.001, r1.ry + (r2.ry - r1.ry) * f);
          const cc = c1 && c2 ? [c1[0] + (c2[0] - c1[0]) * f, c1[1] + (c2[1] - c1[1]) * f, c1[2] + (c2[2] - c1[2]) * f] : r1.c;
          const bDiff = r1.b !== r2.b;
          R.push({
            ...r1, p: [px, py, pz], rx, ry, c: cc,
            b: r1.b, b2: bDiff ? r2.b : r1.b2, w2: bDiff ? ss(f) : (r1.w2 ?? 0) + ((r2.w2 ?? 0) - (r1.w2 ?? 0)) * f,
            ao: (r1.ao ?? o.ao ?? 1) + ((r2.ao ?? o.ao ?? 1) - (r1.ao ?? o.ao ?? 1)) * f,
            rough: (r1.rough ?? o.rough) !== undefined && (r2.rough ?? o.rough) !== undefined ? (r1.rough ?? o.rough) + ((r2.rough ?? o.rough) - (r1.rough ?? o.rough)) * f : (r1.rough ?? o.rough),
          });
        }
      }
      R.push(baseRings[m - 1]);
    }

    // Parallel-transport frame along the tube so sharp 3D curves never twist or pinch
    const up = V(o.up || [0, 1, 0]).normalize();
    const spanDir = V(R[R.length - 1].p).sub(V(R[0].p));
    const spanLen = spanDir.length();
    if (spanLen > 1e-6) spanDir.divideScalar(spanLen); else spanDir.set(0, 1, 0);
    const alt = Math.abs(spanDir.dot(up)) > 0.85 ? new THREE.Vector3(0, 0, 1) : up;

    const side = new THREE.Vector3(), prevSide = new THREE.Vector3(), t = new THREE.Vector3(), u2 = new THREE.Vector3(), p = new THREE.Vector3();
    const n = R.length;
    const frames = [];

    for (let i = 0; i < n; i++) {
      const pPrev = V(R[Math.max(0, i - 1)].p), pNext = V(R[Math.min(n - 1, i + 1)].p);
      t.copy(pNext).sub(pPrev);
      if (t.lengthSq() < 1e-10) t.copy(spanDir); else t.normalize();
      if (i === 0) {
        side.crossVectors(alt, t);
        if (side.lengthSq() < 1e-6) side.crossVectors(new THREE.Vector3(1, 0, 0), t);
        side.normalize();
      } else {
        // Project previous side perpendicular to new tangent (parallel transport)
        side.copy(prevSide).addScaledVector(t, -prevSide.dot(t));
        if (side.lengthSq() < 1e-6) side.crossVectors(alt, t);
        side.normalize();
      }
      prevSide.copy(side);
      u2.crossVectors(t, side).normalize();
      frames.push({ t: t.clone(), side: side.clone(), u2: u2.clone() });

      const r = R[i], base = V(r.p), frac = n > 1 ? i / (n - 1) : 0;
      const wrinkle = o.wrinkle ? 1 + Math.sin(frac * Math.PI * 2 * o.wrinkle) * (o.wrinkleAmp ?? 0.055) : 1;
      for (let k = 0; k < seg; k++) {
        const a = k / seg * Math.PI * 2 + (o.twist || 0), ca = Math.cos(a), sa = Math.sin(a);
        const pf = o.profile ? o.profile(a, frac) : 1;
        const sc = pf * wrinkle;
        p.copy(base).addScaledVector(side, ca * r.rx * sc).addScaledVector(u2, sa * r.ry * sc);
        let cc = r.c;
        if (o.belly && sa < -0.25) cc = o.belly;
        else if (o.back && sa > 0.52) cc = o.back;
        if (typeof cc === 'function') cc = cc(p, a, frac);
        const vo = { ...o, ...r };
        if (o.bA && o.bB && r.b2 === undefined) { vo.b2 = o.bB; vo.w2 = ss(frac); }
        this.vert(p, r.b, cc, vo);
      }
    }

    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) {
      const a = v0 + i * seg + k, b = v0 + i * seg + (k + 1) % seg;
      this.tri(a, b, a + seg); this.tri(b, b + seg, a + seg);
    }

    // Smooth domed multi-ring caps at LOD 0, simple rounded cap at LOD 1/2
    const cap = (ri, flip) => {
      const r = R[ri], fr = frames[ri], dir = fr.t.clone().multiplyScalar(flip ? -1 : 1);
      const minR = Math.min(r.rx, r.ry), rnd = o.round ?? 0.55;
      const capCol = typeof r.c === 'function' ? r.c(V(r.p), 0, ri ? 1 : 0) : r.c;
      const vo = { ...o, ...r };
      let prevRingStart = v0 + ri * seg;

      if (this.detail === 0 && rnd > 0.08 && minR > 0.004) {
        const steps = 2;
        for (let s = 1; s <= steps; s++) {
          const ang = (s / (steps + 1)) * (Math.PI * 0.5);
          const crA = Math.cos(ang), srA = Math.sin(ang);
          const ringStart = this.pos.length / 3;
          const center = V(r.p).addScaledVector(dir, minR * rnd * srA);
          for (let k = 0; k < seg; k++) {
            const a = k / seg * Math.PI * 2 + (o.twist || 0), ca = Math.cos(a), sa = Math.sin(a);
            p.copy(center).addScaledVector(fr.side, ca * r.rx * crA).addScaledVector(fr.u2, sa * r.ry * crA);
            let cc = capCol;
            if (o.belly && sa < -0.25) cc = o.belly;
            else if (o.back && sa > 0.52) cc = o.back;
            if (typeof cc === 'function') cc = cc(p, a, ri ? 1 : 0);
            this.vert(p, r.b, cc, vo);
          }
          for (let k = 0; k < seg; k++) {
            const a = prevRingStart + k, b = prevRingStart + (k + 1) % seg;
            const c2 = ringStart + k, d2 = ringStart + (k + 1) % seg;
            if (flip) { this.tri(b, a, c2); this.tri(b, c2, d2); } else { this.tri(a, b, c2); this.tri(b, d2, c2); }
          }
          prevRingStart = ringStart;
        }
      }
      const pole = V(r.p).addScaledVector(dir, minR * rnd);
      const j = this.vert(pole, r.b, capCol, vo);
      for (let k = 0; k < seg; k++) {
        const a = prevRingStart + k, b = prevRingStart + (k + 1) % seg;
        flip ? this.tri(b, a, j) : this.tri(a, b, j);
      }
    };
    if (o.capA !== false) cap(0, true);
    if (o.capB !== false) cap(n - 1, false);
    this.smooth(v0, i0);
    return this;
  }

  limb(b, a, z, ra, rb, c, o = {}) {
    const mid = (t) => [0, 1, 2].map((k) => a[k] * (1 - t) + z[k] * t);
    const rings = [{ p: a, r: ra }];
    if (o.bulge) rings.push({ p: mid(0.38), r: (ra * 0.62 + rb * 0.38) * o.bulge });
    else if (this.detail === 0) rings.push({ p: mid(0.5), r: (ra + rb) * 0.5 });
    rings.push({ p: z, r: rb, ...(o.bEnd ? { b: o.bEnd } : {}) });
    return this.tube(rings, { b, c, seg: 9, ...o });
  }

  ball(b, p, r, c, o = {}) {
    if ((o.max ?? 2) < this.detail) return this;
    this.nextPart();
    const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r];
    const W = this.seg(o.seg || 10, o.exactSeg), H = Math.max(4, Math.round(W * 0.68));
    const v0 = this.pos.length / 3, i0 = this.idx.length, q = new THREE.Vector3(), E = new THREE.Euler(...(o.rot || [0, 0, 0]), 'YXZ'), lo = o.from ?? 0, hi = o.to ?? 1;
    if (o.flat) {
      // Faceted crystal / chiseled rock with crisp face normals
      const pts = [];
      for (let j = 0; j <= H; j++) {
        const row = [];
        for (let i = 0; i <= W; i++) {
          const v = (lo + (hi - lo) * j / H) * Math.PI, u = i / W * Math.PI * 2;
          const pt = new THREE.Vector3(Math.sin(v) * Math.cos(u) * rx, Math.cos(v) * ry, Math.sin(v) * Math.sin(u) * rz);
          if (o.deform) o.deform(pt, u, v);
          pt.applyEuler(E); pt.x += p[0]; pt.y += p[1]; pt.z += p[2];
          row.push({ pt, u, v });
        }
        pts.push(row);
      }
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const a = pts[j][i], b2 = pts[j][i + 1], d = pts[j + 1][i], e = pts[j + 1][i + 1];
        for (const tri of [[a, b2, d], [b2, e, d]]) {
          const tv0 = this.pos.length / 3, ti0 = this.idx.length;
          for (const q2 of tri) this.vert(q2.pt, b, typeof c === 'function' ? c(q2.pt, q2.u, q2.v) : c, o);
          this.tri(tv0, tv0 + 1, tv0 + 2); this.smooth(tv0, ti0);
        }
      }
      return this;
    }
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
      const v = (lo + (hi - lo) * j / H) * Math.PI, u = i / W * Math.PI * 2;
      q.set(Math.sin(v) * Math.cos(u) * rx, Math.cos(v) * ry, Math.sin(v) * Math.sin(u) * rz);
      if (o.deform) o.deform(q, u, v);
      q.applyEuler(E); q.x += p[0]; q.y += p[1]; q.z += p[2];
      this.vert(q, b, typeof c === 'function' ? c(q, u, v) : c, o);
      if (j < H && i < W) { const a = v0 + j * (W + 1) + i; this.tri(a, a + 1, a + W + 1); this.tri(a + 1, a + W + 2, a + W + 1); }
    }
    this.smooth(v0, i0);
    // weld the seam normals and normalize
    for (let j = 0; j <= H; j++) {
      const a = (v0 + j * (W + 1)) * 3, z = a + W * 3;
      const mx = this.nor[a] + this.nor[z], my = this.nor[a + 1] + this.nor[z + 1], mz = this.nor[a + 2] + this.nor[z + 2];
      const l = Math.hypot(mx, my, mz) || 1;
      this.nor[a] = this.nor[z] = mx / l; this.nor[a + 1] = this.nor[z + 1] = my / l; this.nor[a + 2] = this.nor[z + 2] = mz / l;
    }
    return this;
  }

  // Oriented torus ring around local Y axis (rotated by o.rot) — clean for crowns, cuffs, collars, shield rims
  torus(b, p, R, r, c, o = {}) {
    if ((o.max ?? 2) < this.detail) return this;
    this.nextPart();
    const [Rx, Rz] = Array.isArray(R) ? R : [R, R], [rx, ry] = Array.isArray(r) ? r : [r, r];
    const segU = this.seg(o.seg || 14, o.exactSeg), segV = this.seg(o.tseg || 6, o.exactSeg);
    const v0 = this.pos.length / 3, i0 = this.idx.length, E = new THREE.Euler(...(o.rot || [0, 0, 0]), 'YXZ'), q = new THREE.Vector3();
    for (let i = 0; i < segU; i++) {
      const u = i / segU * Math.PI * 2, cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j < segV; j++) {
        const v = j / segV * Math.PI * 2, cv = Math.cos(v), sv = Math.sin(v);
        q.set((Rx + cv * rx) * cu, sv * ry, (Rz + cv * rx) * su).applyEuler(E);
        q.x += p[0]; q.y += p[1]; q.z += p[2];
        this.vert(q, b, typeof c === 'function' ? c(q, u, v) : c, o);
      }
    }
    for (let i = 0; i < segU; i++) {
      const ni = (i + 1) % segU;
      for (let j = 0; j < segV; j++) {
        const nj = (j + 1) % segV;
        const a = v0 + i * segV + j, d = v0 + ni * segV + j, e = v0 + ni * segV + nj, f = v0 + i * segV + nj;
        this.tri(a, f, e); this.tri(a, e, d);
      }
    }
    this.smooth(v0, i0);
    return this;
  }

  // Sculpted diamond-section double-edged blade along +Z (origin at base, tip at +len)
  blade(b, p, len, w0, w1, thick, c, o = {}) {
    if ((o.max ?? 2) < this.detail) return this;
    this.nextPart();
    const E = new THREE.Euler(...(o.rot || [0, 0, 0]), 'YXZ'), P0 = V(p);
    const tf = (x, y, z) => new THREE.Vector3(x, y, z).applyEuler(E).add(P0);
    const tipFrac = o.tip ?? 0.78, segs = this.detail === 0 ? 6 : 3;
    const rings = [];
    for (let i = 0; i <= segs; i++) {
      const f = i / segs, z = f * len;
      let w, th;
      if (f <= tipFrac) {
        const u = f / tipFrac;
        const leaf = o.leaf ? 1 + Math.sin(u * Math.PI) * o.leaf : 1;
        w = (w0 + (w1 - w0) * u) * leaf * 0.5;
        th = thick * (1 - u * 0.28) * 0.5;
      } else {
        const u = (f - tipFrac) / (1 - tipFrac);
        w = w1 * 0.5 * (1 - u * u);
        th = thick * 0.36 * (1 - u);
      }
      rings.push({ z, w, th });
    }
    // 4 crisp beveled planes (upper-left, upper-right, lower-right, lower-left) for sharp metallic glint
    const prof = (r) => [[0, r.th, r.z], [r.w, 0, r.z], [0, -r.th, r.z], [-r.w, 0, r.z]];
    for (let s = 0; s < 4; s++) {
      const s2 = (s + 1) % 4;
      for (let i = 0; i < segs; i++) {
        const A = prof(rings[i]), B = prof(rings[i + 1]);
        const tv0 = this.pos.length / 3, ti0 = this.idx.length;
        this.vert(tf(...A[s]), b, c, o); this.vert(tf(...A[s2]), b, c, o);
        this.vert(tf(...B[s2]), b, c, o); this.vert(tf(...B[s]), b, c, o);
        this.tri(tv0, tv0 + 2, tv0 + 1); this.tri(tv0, tv0 + 3, tv0 + 2);
        this.smooth(tv0, ti0);
      }
    }
    // base cap
    const A0 = prof(rings[0]), tv0 = this.pos.length / 3, ti0 = this.idx.length;
    for (const q of A0) this.vert(tf(...q), b, c, o);
    this.tri(tv0, tv0 + 1, tv0 + 2); this.tri(tv0, tv0 + 2, tv0 + 3);
    this.smooth(tv0, ti0);
    return this;
  }

  // Chamfered/beveled box at LOD 0 so every plate, crossguard, strap and timber catches crisp PBR edge highlights
  box(b, p, s, c, o = {}) {
    if ((o.max ?? 2) < this.detail) return this;
    this.nextPart();
    const E = new THREE.Euler(...(o.rot || [0, 0, 0]), 'YXZ'), t = o.taper ?? 1, tz = o.taperZ ?? t, P0 = V(p);
    const pt = (x, y, z) => {
      const k = y > 0 ? (1 + (t - 1) * y) : 1, kz = y > 0 ? (1 + (tz - 1) * y) : 1;
      const yf = y > 0 ? y : 0;
      return new THREE.Vector3(x * s[0] * 0.5 * k + yf * (o.sx || 0), y * s[1] * 0.5, z * s[2] * 0.5 * kz + yf * (o.sz || 0)).applyEuler(E).add(P0);
    };
    const minS = Math.min(s[0], s[1], s[2]);
    if (this.detail === 0 && !o.sharp && minS > 0.005) {
      const bv = Math.min(0.32, o.bevel ?? 0.18);
      const bx = Math.min(0.42, bv * minS / Math.max(s[0], 1e-5)), by = Math.min(0.42, bv * minS / Math.max(s[1], 1e-5)), bz = Math.min(0.42, bv * minS / Math.max(s[2], 1e-5));
      const ix = 1 - bx, iy = 1 - by, iz = 1 - bz;
      // 6 inset faces, each with 4 vertices
      const addQuad = (q0, q1, q2, q3) => {
        const tv0 = this.pos.length / 3, ti0 = this.idx.length;
        for (const q of [q0, q1, q2, q3]) this.vert(pt(...q), b, c, o);
        this.tri(tv0, tv0 + 1, tv0 + 2); this.tri(tv0, tv0 + 2, tv0 + 3);
        this.smooth(tv0, ti0);
      };
      const addTri = (q0, q1, q2) => {
        const tv0 = this.pos.length / 3, ti0 = this.idx.length;
        for (const q of [q0, q1, q2]) this.vert(pt(...q), b, c, o);
        this.tri(tv0, tv0 + 1, tv0 + 2);
        this.smooth(tv0, ti0);
      };
      // Main 6 faces (outward CCW)
      addQuad([-ix, -iy, 1], [ix, -iy, 1], [ix, iy, 1], [-ix, iy, 1]);       // +Z
      addQuad([ix, -iy, -1], [-ix, -iy, -1], [-ix, iy, -1], [ix, iy, -1]);   // -Z
      addQuad([1, -iy, iz], [1, -iy, -iz], [1, iy, -iz], [1, iy, iz]);       // +X
      addQuad([-1, -iy, -iz], [-1, -iy, iz], [-1, iy, iz], [-1, iy, -iz]);   // -X
      addQuad([-ix, 1, iz], [ix, 1, iz], [ix, 1, -iz], [-ix, 1, -iz]);       // +Y
      addQuad([-ix, -1, -iz], [ix, -1, -iz], [ix, -1, iz], [-ix, -1, iz]);   // -Y
      // 12 beveled edges
      addQuad([-ix, iy, 1], [ix, iy, 1], [ix, 1, iz], [-ix, 1, iz]);         // +Z/+Y
      addQuad([ix, -iy, 1], [-ix, -iy, 1], [-ix, -1, iz], [ix, -1, iz]);     // +Z/-Y
      addQuad([ix, iy, -1], [-ix, iy, -1], [-ix, 1, -iz], [ix, 1, -iz]);     // -Z/+Y
      addQuad([-ix, -iy, -1], [ix, -iy, -1], [ix, -1, -iz], [-ix, -1, -iz]); // -Z/-Y
      addQuad([1, iy, iz], [1, iy, -iz], [ix, 1, -iz], [ix, 1, iz]);         // +X/+Y
      addQuad([1, -iy, -iz], [1, -iy, iz], [ix, -1, iz], [ix, -1, -iz]);     // +X/-Y
      addQuad([-1, iy, -iz], [-1, iy, iz], [-ix, 1, iz], [-ix, 1, -iz]);     // -X/+Y
      addQuad([-1, -iy, iz], [-1, -iy, -iz], [-ix, -1, -iz], [-ix, -1, iz]); // -X/-Y
      addQuad([ix, -iy, 1], [1, -iy, iz], [1, iy, iz], [ix, iy, 1]);         // +Z/+X
      addQuad([-1, -iy, iz], [-ix, -iy, 1], [-ix, iy, 1], [-1, iy, iz]);     // +Z/-X
      addQuad([1, -iy, -iz], [ix, -iy, -1], [ix, iy, -1], [1, iy, -iz]);     // -Z/+X
      addQuad([-ix, -iy, -1], [-1, -iy, -iz], [-1, iy, -iz], [-ix, iy, -1]); // -Z/-X
      // 8 corner bevel triangles
      addTri([ix, iy, 1], [1, iy, iz], [ix, 1, iz]);
      addTri([-ix, iy, 1], [-ix, 1, iz], [-1, iy, iz]);
      addTri([ix, -iy, 1], [ix, -1, iz], [1, -iy, iz]);
      addTri([-ix, -iy, 1], [-1, -iy, iz], [-ix, -1, iz]);
      addTri([ix, iy, -1], [ix, 1, -iz], [1, iy, -iz]);
      addTri([-ix, iy, -1], [-1, iy, -iz], [-ix, 1, -iz]);
      addTri([ix, -iy, -1], [1, -iy, -iz], [ix, -1, -iz]);
      addTri([-ix, -iy, -1], [-ix, -1, -iz], [-1, -iy, -iz]);
      return this;
    }
    const F = [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]];
    for (const f of F) { const v0 = this.pos.length / 3, i0 = this.idx.length; for (const q of f) this.vert(pt(...q), b, c, o); this.tri(v0, v0 + 1, v0 + 2); this.tri(v0, v0 + 2, v0 + 3); this.smooth(v0, i0); }
    return this;
  }

  // Two-sided or solid-thickened sheet from a grid of points; automatically subdivides at LOD 0 for silky smooth curves
  sheet(rows, c, o = {}) {
    if ((o.max ?? 2) < this.detail) return this;
    this.nextPart();
    let grid = rows;
    const sub = o.subdiv === false ? 1 : this.detail === 0 ? (o.subdiv ?? 2) : 1;
    if (sub > 1 && rows.length >= 2 && rows[0].length >= 2) {
      const H0 = rows.length, W0 = rows[0].length;
      const interp = (A, B, f) => {
        const bDiff = (A.b ?? o.b) !== (B.b ?? o.b);
        const w2 = bDiff ? ss(f) : ((A.w2 ?? 0) + ((B.w2 ?? 0) - (A.w2 ?? 0)) * f);
        return {
          ...A,
          p: [A.p[0] + (B.p[0] - A.p[0]) * f, A.p[1] + (B.p[1] - A.p[1]) * f, A.p[2] + (B.p[2] - A.p[2]) * f],
          b: A.b ?? o.b, b2: bDiff ? (B.b ?? o.b) : (A.b2 ?? B.b2), w2,
          ao: (A.ao ?? o.ao ?? 1) + ((B.ao ?? o.ao ?? 1) - (A.ao ?? o.ao ?? 1)) * f,
        };
      };
      // Smooth Catmull-Rom along rows first, then cols
      const refine1D = (arr) => {
        const out = [], m = arr.length;
        for (let i = 0; i < m - 1; i++) {
          const a0 = arr[Math.max(0, i - 1)], a1 = arr[i], a2 = arr[i + 1], a3 = arr[Math.min(m - 1, i + 2)];
          out.push(a1);
          for (let s = 1; s < sub; s++) {
            const f = s / sub, q = interp(a1, a2, f);
            q.p = [cr(a0.p[0], a1.p[0], a2.p[0], a3.p[0], f), cr(a0.p[1], a1.p[1], a2.p[1], a3.p[1], f), cr(a0.p[2], a1.p[2], a2.p[2], a3.p[2], f)];
            out.push(q);
          }
        }
        out.push(arr[m - 1]);
        return out;
      };
      const horiz = rows.map(refine1D);
      const W1 = horiz[0].length, cols = [];
      for (let i = 0; i < W1; i++) cols.push(refine1D(horiz.map((r) => r[i])));
      const H1 = cols[0].length;
      grid = Array.from({ length: H1 }, (_, j) => Array.from({ length: W1 }, (_, i) => cols[i][j]));
      void H0; void W0;
    }

    const H = grid.length, W = grid[0].length, thick = this.detail === 0 ? (o.thick || 0) : 0;
    if (thick > 0) {
      // Compute smooth surface normals to offset front & back faces and stitch rim
      const nrm = Array.from({ length: H }, (_, j) => Array.from({ length: W }, (_, i) => {
        const L = V(grid[j][Math.max(0, i - 1)].p), R = V(grid[j][Math.min(W - 1, i + 1)].p);
        const U = V(grid[Math.max(0, j - 1)][i].p), D = V(grid[Math.min(H - 1, j + 1)][i].p);
        const n = R.sub(L).cross(D.sub(U));
        return n.lengthSq() > 1e-10 ? n.normalize() : new THREE.Vector3(0, 1, 0);
      }));
      const half = thick * 0.5;
      const vFront = this.pos.length / 3, iFront = this.idx.length;
      grid.forEach((row, j) => row.forEach((q, i) => {
        const colV = q.c ?? (typeof c === 'function' ? c(j / (H - 1), i / (W - 1)) : c);
        this.vert(V(q.p).addScaledVector(nrm[j][i], half), q.b ?? o.b, colV, { ...o, ...q });
      }));
      for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = vFront + j * W + i; this.tri(a, a + 1, a + W); this.tri(a + 1, a + W + 1, a + W); }
      this.smooth(vFront, iFront);

      const vBack = this.pos.length / 3, iBack = this.idx.length;
      grid.forEach((row, j) => row.forEach((q, i) => {
        const colV = o.backCol ?? q.c ?? (typeof c === 'function' ? c(j / (H - 1), i / (W - 1)) : c);
        this.vert(V(q.p).addScaledVector(nrm[j][i], -half), q.b ?? o.b, colV, { ...o, ...q, ...(o.backMat !== undefined ? { mat: o.backMat } : {}), ...(o.backTeam !== undefined ? { team: o.backTeam } : {}) });
      }));
      for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = vBack + j * W + i; this.tri(a, a + W, a + 1); this.tri(a + 1, a + W, a + W + 1); }
      this.smooth(vBack, iBack);

      // Stitch perimeter rim
      const vRim = this.pos.length / 3, iRim = this.idx.length;
      const edge = [];
      for (let i = 0; i < W; i++) edge.push([0, i]);
      for (let j = 1; j < H; j++) edge.push([j, W - 1]);
      for (let i = W - 2; i >= 0; i--) edge.push([H - 1, i]);
      for (let j = H - 2; j >= 0; j--) edge.push([j, 0]);
      for (let e = 0; e < edge.length - 1; e++) {
        const [j0, i0] = edge[e], [j1, i1] = edge[e + 1];
        const q0 = grid[j0][i0], q1 = grid[j1][i1];
        const c0 = o.rimCol ?? (q0.c ?? (typeof c === 'function' ? c(j0 / (H - 1), i0 / (W - 1)) : c));
        const c1 = o.rimCol ?? (q1.c ?? (typeof c === 'function' ? c(j1 / (H - 1), i1 / (W - 1)) : c));
        const r0 = this.pos.length / 3;
        this.vert(V(q0.p).addScaledVector(nrm[j0][i0], half), q0.b ?? o.b, c0, { ...o, ...q0 });
        this.vert(V(q1.p).addScaledVector(nrm[j1][i1], half), q1.b ?? o.b, c1, { ...o, ...q1 });
        this.vert(V(q1.p).addScaledVector(nrm[j1][i1], -half), q1.b ?? o.b, c1, { ...o, ...q1 });
        this.vert(V(q0.p).addScaledVector(nrm[j0][i0], -half), q0.b ?? o.b, c0, { ...o, ...q0 });
        this.tri(r0, r0 + 2, r0 + 1); this.tri(r0, r0 + 3, r0 + 2);
      }
      this.smooth(vRim, iRim);
      return this;
    }

    for (const side of [0, 1]) {
      const v0 = this.pos.length / 3, i0 = this.idx.length;
      grid.forEach((row, j) => row.forEach((q, i) => {
        const colV = side && o.backCol ? o.backCol : (q.c ?? (typeof c === 'function' ? c(j / (H - 1), i / (W - 1)) : c));
        this.vert(V(q.p), q.b ?? o.b, colV, { ...o, ...q, ...(side && o.backTeam !== undefined ? { team: o.backTeam } : {}) });
      }));
      for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
        const a = v0 + j * W + i;
        if (side) { this.tri(a, a + 1, a + W); this.tri(a + 1, a + W + 1, a + W); }
        else { this.tri(a, a + W, a + 1); this.tri(a + 1, a + W, a + W + 1); }
      }
      this.smooth(v0, i0);
    }
    return this;
  }

  // Fast baked geometric & contact ambient occlusion across intersecting procedural parts
  bakeAO() {
    const n = this.pos.length / 3, P = this.pos, N = this.nor, S = this.skin, PT = this.parts;
    if (n === 0) return;
    let minY = 1e9, maxY = -1e9;
    for (let i = 0; i < n; i++) { const y = P[i * 3 + 1]; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    const H = Math.max(0.35, maxY - minY);
    if (this.detail >= 2) {
      for (let i = 0; i < n; i++) {
        const ny = N[i * 3 + 1], hFrac = clamp01((P[i * 3 + 1] - minY) / H);
        S[i * 4 + 3] = clamp01(S[i * 4 + 3] * (0.8 + 0.2 * (ny * 0.5 + 0.5)) * (0.85 + 0.15 * Math.min(1, hFrac * 4)));
      }
      return;
    }
    const R = Math.min(0.42, Math.max(0.055, H * 0.068)), invR = 1 / R, R2 = R * R;
    const MAX_PER_CELL = 16;
    const step = n > 14000 ? 4 : n > 6000 ? 2 : 1;
    const occW = step === 4 ? 0.34 : step === 2 ? 0.28 : 0.25;
    const maxSamples = Math.ceil(n / step);

    // Fixed-size open-addressed spatial hash table with flat intrusive sample buckets (zero GC)
    let tableSize = 512;
    while (tableSize < maxSamples * 2) tableSize <<= 1;
    const mask = tableSize - 1;
    const keys = new Int32Array(tableSize);
    keys.fill(-1);
    const head = new Int32Array(tableSize);
    const cnt = new Uint8Array(tableSize);
    const sPos = new Float32Array(maxSamples * 3);
    const sPid = new Int32Array(maxSamples);
    const sNext = new Int32Array(maxSamples);
    let sc = 0;

    for (let i = 0; i < n; i += step) {
      const i3 = i * 3;
      const px = P[i3], py = P[i3 + 1], pz = P[i3 + 2];
      const cx = Math.floor(px * invR) | 0, cy = Math.floor(py * invR) | 0, cz = Math.floor(pz * invR) | 0;
      const k = ((cx + 512) & 1023) | (((cy + 512) & 1023) << 10) | (((cz + 512) & 1023) << 20);
      let h = (Math.imul(k, 0x9e3779b1) >>> 0) & mask;
      let kh = keys[h];
      while (kh !== -1 && kh !== k) {
        h = (h + 1) & mask;
        kh = keys[h];
      }
      if (kh === -1) {
        keys[h] = k;
        head[h] = -1;
      }
      if (cnt[h] < MAX_PER_CELL) {
        cnt[h]++;
        const s = sc++;
        const s3 = s * 3;
        sPos[s3] = px; sPos[s3 + 1] = py; sPos[s3 + 2] = pz;
        sPid[s] = PT[i];
        sNext[s] = head[h];
        head[h] = s;
      }
    }

    // For very dense LOD 0 meshes (>15k verts), compute exact neighbor AO on every 2nd vertex
    // and reuse within the same part & tight spatial radius while keeping exact per-vertex hemi/ground AO
    const evalStride = n > 15000 ? 2 : 1;
    const reuseR2 = R2 * 0.2;
    const invGroundH = 1 / (H * 0.18);
    let prevPid = -1, prevOcc = 0, lpx = 0, lpy = 0, lpz = 0;

    for (let i = 0; i < n; i++) {
      const i3 = i * 3;
      const px = P[i3], py = P[i3 + 1], pz = P[i3 + 2];
      const nx = N[i3], ny = N[i3 + 1], nz = N[i3 + 2], pid = PT[i];
      let occ = 0;
      const canReuse = evalStride > 1 && (i & 1) === 1 && pid === prevPid &&
        ((px - lpx) * (px - lpx) + (py - lpy) * (py - lpy) + (pz - lpz) * (pz - lpz)) < reuseR2;
      if (canReuse) {
        occ = prevOcc;
      } else {
        const cx = Math.floor(px * invR) | 0, cy = Math.floor(py * invR) | 0, cz = Math.floor(pz * invR) | 0;
        outer: for (let dz = -1; dz <= 1; dz++) {
          const kz = ((cz + dz + 512) & 1023) << 20;
          for (let dy = -1; dy <= 1; dy++) {
            const kyz = kz | (((cy + dy + 512) & 1023) << 10);
            for (let dx = -1; dx <= 1; dx++) {
              const k = kyz | ((cx + dx + 512) & 1023);
              let h = (Math.imul(k, 0x9e3779b1) >>> 0) & mask;
              let kh = keys[h];
              while (kh !== -1 && kh !== k) {
                h = (h + 1) & mask;
                kh = keys[h];
              }
              if (kh === -1) continue;
              for (let s = head[h]; s !== -1; s = sNext[s]) {
                if (sPid[s] === pid) continue;
                const s3 = s * 3;
                const vx = sPos[s3] - px, vy = sPos[s3 + 1] - py, vz = sPos[s3 + 2] - pz;
                const d2 = vx * vx + vy * vy + vz * vz;
                if (d2 >= R2 || d2 < 1e-8) continue;
                const dotN = vx * nx + vy * ny + vz * nz;
                if (dotN <= 0 || dotN * dotN <= 0.0036 * d2) continue;
                const d = Math.sqrt(d2);
                occ += (1 - d * invR) * (dotN / d);
              }
              if (occ > 18) break outer;
            }
          }
        }
        occ *= occW;
        prevPid = pid; prevOcc = occ; lpx = px; lpy = py; lpz = pz;
      }
      const hemi = 0.8 + 0.2 * (ny * 0.5 + 0.5);
      const ground = 0.82 + 0.18 * clamp01((py - minY) * invGroundH);
      const contact = 1 / (1 + occ * 1.15);
      S[i * 4 + 3] = Math.max(0.28, clamp01(S[i * 4 + 3] * hemi * ground * (0.38 + 0.62 * contact)));
    }
  }

  geometry() {
    this.bakeAO();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 4));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 4));
    g.setAttribute('aSkin', new THREE.Float32BufferAttribute(this.skin, 4));
    g.setIndex(this.idx);
    return g;
  }
}

export class Pose {
  constructor(skel) { this.s = skel; this.n = skel.list.length; this.rot = new Float32Array(this.n * 3); this.mov = new Float32Array(this.n * 3); this.sc = new Float32Array(this.n).fill(1); this.w = skel.list.map(() => new THREE.Matrix4()); this.t = new THREE.Matrix4(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); }
  clear() { this.rot.fill(0); this.mov.fill(0); this.sc.fill(1); }
  has(n) { return this.s.names[n] !== undefined; }
  r(n, x = 0, y = 0, z = 0) { const i = this.s.names[n]; if (i === undefined) return this; this.rot[i * 3] += x; this.rot[i * 3 + 1] += y; this.rot[i * 3 + 2] += z; return this; }
  m(n, x = 0, y = 0, z = 0) { const i = this.s.names[n]; if (i === undefined) return this; this.mov[i * 3] += x; this.mov[i * 3 + 1] += y; this.mov[i * 3 + 2] += z; return this; }
  k(n, s) { const i = this.s.names[n]; if (i !== undefined) this.sc[i] = s; return this; }
  bake(out, o) {
    const L = this.s.list;
    for (let i = 0; i < this.n; i++) {
      const b = L[i], pp = b.parent >= 0 ? L[b.parent].p : [0, 0, 0], w = this.w[i];
      this.e.set(this.rot[i * 3], this.rot[i * 3 + 1], this.rot[i * 3 + 2], 'YXZ'); w.makeRotationFromEuler(this.e); if (this.sc[i] !== 1) w.scale(new THREE.Vector3(this.sc[i], this.sc[i], this.sc[i]));
      w.setPosition(b.p[0] - pp[0] + this.mov[i * 3], b.p[1] - pp[1] + this.mov[i * 3 + 1], b.p[2] - pp[2] + this.mov[i * 3 + 2]);
      if (b.parent >= 0) w.premultiply(this.w[b.parent]);
      const e = this.t.makeTranslation(-b.p[0], -b.p[1], -b.p[2]).premultiply(w).elements;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[o++] = e[c * 4 + r];
    }
  }
}
