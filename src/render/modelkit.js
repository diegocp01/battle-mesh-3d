// Small procedural modelling kit: tubes, ellipsoids, boxes and membranes, each vertex tagged with a bone,
// a team-colour weight and surface parameters. Poses are evaluated on the CPU once and baked into a texture.
import * as THREE from 'three/webgpu';

const tmpC = new THREE.Color();
export const rgb = (hex) => { tmpC.set(hex); return [tmpC.r, tmpC.g, tmpC.b]; }; // three converts sRGB to linear
const cache = new Map();
const col = (c) => { if (Array.isArray(c)) return c; let v = cache.get(c); if (!v) cache.set(c, v = rgb(c)); return v; };
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export class Skeleton {
  constructor() { this.names = {}; this.list = []; }
  bone(name, parent, x, y, z) { this.names[name] = this.list.length; this.list.push({ parent: parent ? this.names[parent] : -1, p: [x, y, z] }); return this; }
}

export class Kit {
  constructor(skel, detail) { this.s = skel; this.detail = detail; this.pos = []; this.nor = []; this.col = []; this.mat = []; this.idx = []; this.def = {}; }
  b(name) { if (typeof name === 'number') return name; const i = this.s.names[name]; if (i === undefined) throw new Error('no bone ' + name); return i; }
  seg(n) { return this.detail === 0 ? n : this.detail === 1 ? Math.max(4, Math.round(n * 0.6)) : Math.max(3, Math.round(n * 0.36)); }
  vert(p, bone, c, o) { const k = col(c); this.pos.push(p.x, p.y, p.z); this.nor.push(0, 0, 0); this.col.push(k[0], k[1], k[2], o.team || 0); this.mat.push(this.b(bone), o.rough ?? 0.78, o.metal ?? 0, o.glow ?? 0); return this.pos.length / 3 - 1; }
  tri(a, b, c) { this.idx.push(a, b, c); }
  smooth(v0, i0) { // area-weighted normals for vertices added since v0
    const P = this.pos, N = this.nor, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = i0; i < this.idx.length; i += 3) {
      const [x, y, z] = [this.idx[i], this.idx[i + 1], this.idx[i + 2]];
      a.fromArray(P, x * 3); b.fromArray(P, y * 3).sub(a); c.fromArray(P, z * 3).sub(a); b.cross(c);
      for (const q of [x, y, z]) { N[q * 3] += b.x; N[q * 3 + 1] += b.y; N[q * 3 + 2] += b.z; }
    }
    for (let v = v0; v < P.length / 3; v++) { a.fromArray(N, v * 3).normalize(); if (!a.lengthSq()) a.set(0, 1, 0); a.toArray(N, v * 3); }
  }
  // rings: [{p:[x,y,z], r:radius|[side,up], b:bone, c:color}]
  tube(rings, o = {}) {
    if ((o.max ?? 2) < this.detail) return this;
    const seg = this.seg(o.seg || 9), v0 = this.pos.length / 3, i0 = this.idx.length;
    let R = rings; if (this.detail === 2 && rings.length > 4 && !o.keep) R = rings.filter((_, i) => i === 0 || i === rings.length - 1 || i % 2 === 0);
    const up = V(o.up || [0, 1, 0]), side = new THREE.Vector3(), t = new THREE.Vector3(), u2 = new THREE.Vector3(), p = new THREE.Vector3();
    const alt = Math.abs(V(R[R.length - 1].p).sub(V(R[0].p)).normalize().dot(up)) > 0.85 ? new THREE.Vector3(0, 0, 1) : up;
    let bone = o.b, c = o.c;
    R.forEach((r, i) => {
      if (r.b !== undefined) bone = r.b; if (r.c !== undefined) c = r.c;
      t.copy(V(R[Math.min(R.length - 1, i + 1)].p)).sub(V(R[Math.max(0, i - 1)].p)).normalize();
      side.crossVectors(alt, t).normalize(); u2.crossVectors(t, side).normalize();
      const rx = Array.isArray(r.r) ? r.r[0] : r.r, ry = Array.isArray(r.r) ? r.r[1] : r.r, base = V(r.p);
      for (let k = 0; k < seg; k++) {
        const a = k / seg * Math.PI * 2 + (o.twist || 0), ca = Math.cos(a), sa = Math.sin(a);
        p.copy(base).addScaledVector(side, ca * rx).addScaledVector(u2, sa * ry);
        const cc = o.belly && sa < -0.3 ? o.belly : o.back && sa > 0.55 ? o.back : c;
        this.vert(p, bone, typeof cc === 'function' ? cc(p, a, i / (R.length - 1)) : cc, { ...o, ...r });
      }
    });
    const n = R.length;
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = v0 + i * seg + k, b = v0 + i * seg + (k + 1) % seg; this.tri(a, b, a + seg); this.tri(b, b + seg, a + seg); }
    const cap = (ri, flip) => { const r = R[ri], j = this.vert(V(r.p).addScaledVector(t.copy(V(R[ri].p)).sub(V(R[ri === 0 ? 1 : n - 2].p)).normalize(), (Array.isArray(r.r) ? Math.min(...r.r) : r.r) * (o.round ?? 0.55)), r.b ?? (ri ? bone : R[0].b ?? o.b), typeof c === 'function' ? c(V(r.p), 0, ri ? 1 : 0) : r.c ?? c, { ...o, ...r }); for (let k = 0; k < seg; k++) { const a = v0 + ri * seg + k, b = v0 + ri * seg + (k + 1) % seg; flip ? this.tri(b, a, j) : this.tri(a, b, j); } };
    if (o.capA !== false) cap(0, true); if (o.capB !== false) cap(n - 1, false);
    this.smooth(v0, i0); return this;
  }
  limb(b, a, z, ra, rb, c, o = {}) { const m = o.bulge ? [{ p: [0, 1, 2].map((k) => a[k] * 0.62 + z[k] * 0.38), r: (ra * 0.62 + rb * 0.38) * o.bulge }] : []; return this.tube([{ p: a, r: ra }, ...m, { p: z, r: rb }], { b, c, seg: 8, ...o }); }
  ball(b, p, r, c, o = {}) {
    if ((o.max ?? 2) < this.detail) return this;
    const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r], W = this.seg(o.seg || 10), H = Math.max(3, Math.round(W * 0.62)), v0 = this.pos.length / 3, i0 = this.idx.length, q = new THREE.Vector3(), E = new THREE.Euler(...(o.rot || [0, 0, 0]), 'YXZ'), lo = o.from ?? 0, hi = o.to ?? 1;
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
      const v = (lo + (hi - lo) * j / H) * Math.PI, u = i / W * Math.PI * 2; q.set(Math.sin(v) * Math.cos(u) * rx, Math.cos(v) * ry, Math.sin(v) * Math.sin(u) * rz).applyEuler(E); q.x += p[0]; q.y += p[1]; q.z += p[2];
      this.vert(q, b, typeof c === 'function' ? c(q, u, v) : c, o);
      if (j < H && i < W) { const a = v0 + j * (W + 1) + i; this.tri(a, a + 1, a + W + 1); this.tri(a + 1, a + W + 2, a + W + 1); }
    }
    this.smooth(v0, i0);
    // weld the seam normals
    for (let j = 0; j <= H; j++) { const a = (v0 + j * (W + 1)) * 3, z = a + W * 3; for (let k = 0; k < 3; k++) { const m = this.nor[a + k] + this.nor[z + k]; this.nor[a + k] = this.nor[z + k] = m; } }
    return this;
  }
  // box with optional taper of the top (+y) face
  box(b, p, s, c, o = {}) {
    if ((o.max ?? 2) < this.detail) return this;
    const E = new THREE.Euler(...(o.rot || [0, 0, 0]), 'YXZ'), t = o.taper ?? 1, tz = o.taperZ ?? t, pt = (x, y, z) => { const k = y > 0 ? t : 1, kz = y > 0 ? tz : 1; return new THREE.Vector3(x * s[0] / 2 * k + (y > 0 ? o.sx || 0 : 0), y * s[1] / 2, z * s[2] / 2 * kz + (y > 0 ? o.sz || 0 : 0)).applyEuler(E).add(V(p)); };
    const F = [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]];
    for (const f of F) { const v0 = this.pos.length / 3, i0 = this.idx.length; for (const q of f) this.vert(pt(...q), b, c, o); this.tri(v0, v0 + 1, v0 + 2); this.tri(v0, v0 + 2, v0 + 3); this.smooth(v0, i0); }
    return this;
  }
  // two-sided sheet from a grid of points; pts[row][col] = {p, b}
  sheet(rows, c, o = {}) {
    if ((o.max ?? 2) < this.detail) return this;
    for (const side of [0, 1]) {
      const v0 = this.pos.length / 3, i0 = this.idx.length, W = rows[0].length;
      rows.forEach((row, j) => row.forEach((q, i) => this.vert(V(q.p), q.b ?? o.b, q.c ?? (typeof c === 'function' ? c(j / (rows.length - 1), i / (W - 1)) : c), { ...o, ...q })));
      for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = v0 + j * W + i; if (side) { this.tri(a, a + 1, a + W); this.tri(a + 1, a + W + 1, a + W); } else { this.tri(a, a + W, a + 1); this.tri(a + 1, a + W, a + W + 1); } }
      this.smooth(v0, i0);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 4)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 4)); g.setIndex(this.idx);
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
