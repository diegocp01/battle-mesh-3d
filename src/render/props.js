// High-detail trees, stratified rocks and carved masonry stone bridge with procedural PBR relief.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cameraPosition, cos, cross, dFdx, dFdy, dot, float, length, max, min, mix,
  normalLocal, normalView, normalize, positionLocal, positionView, positionViewDirection,
  positionWorld, pow, saturate, sin, smoothstep, texture, uniform, varying, vec3,
} from 'three/tsl';
import { makeNoise, mulberry } from '../shared/noise.js';
import { rgb } from './modelkit.js';

class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  v(p, n, c, leaf) { this.p.push(...p); this.n.push(...n); this.c.push(c[0], c[1], c[2], leaf); return this.p.length / 3 - 1; }
  trunk(pts, c, seg, stripe = 0) {
    const b = this.p.length / 3;
    pts.forEach(([x, y, z, r], j) => {
      for (let k = 0; k < seg; k++) {
        const a = k / seg * 6.2832;
        const bark = 0.78 + 0.34 * Math.sin(k * 5 + y * 3.2) - (stripe && Math.sin(y * 9 + k * 0.7) > 0.75 ? 0.55 : 0);
        const flare = j === 0 ? 1 + 0.16 * Math.sin(a * 4) : 1;
        this.v([x + Math.cos(a) * r * flare, y, z + Math.sin(a) * r * flare], [Math.cos(a), 0, Math.sin(a)], c.map((v) => v * Math.max(0.2, bark)), 0);
      }
    });
    for (let j = 0; j < pts.length - 1; j++) for (let k = 0; k < seg; k++) {
      const a = b + j * seg + k, d = b + j * seg + (k + 1) % seg;
      this.i.push(a, a + seg, d, d, a + seg, d + seg);
    }
  }
  // Fine overlapping leaf clusters on an ellipsoid shell with soft outward normals
  leaves(c, r, n, size, col, rnd, hang = 0) {
    for (let q = 0; q < n; q++) {
      const y = 1 - 2 * (q + 0.5) / n, a = q * 2.39996, s = Math.sqrt(1 - y * y), d = [s * Math.cos(a), y, s * Math.sin(a)];
      const k = 0.7 + rnd() * 0.36, p = d.map((v, i) => c[i] + v * r[i] * k);
      const nn = [d[0], d[1] * 0.8 + 0.35, d[2]], L = Math.hypot(...nn); nn.forEach((v, i) => { nn[i] = v / L; });
      const t = [rnd() - 0.5, rnd() - 0.5 - hang, rnd() - 0.5];
      const w = [d[1] * t[2] - d[2] * t[1], d[2] * t[0] - d[0] * t[2], d[0] * t[1] - d[1] * t[0]];
      const wl = Math.hypot(...w) || 1, tl = Math.hypot(...t) || 1, z = size * (0.68 + rnd() * 0.58);
      const sh = (0.56 + 0.48 * (d[1] * 0.5 + 0.5)) * (0.8 + rnd() * 0.38), cc = col.map((v) => v * sh);
      const P = (a1, b1) => p.map((v, i) => v + t[i] / tl * a1 * z + w[i] / wl * b1 * z + d[i] * 0.12 * z * (a1 ? 1 : 0));
      const i0 = this.v(P(-1, 0), nn, cc, 1);
      this.v(P(0, -0.58), nn, cc, 1);
      this.v(P(1, 0), nn, cc.map((v) => v * 1.22), 1);
      this.v(P(0, 0.58), nn, cc, 1);
      this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
  }
  blob(c, r, col, rnd, seg = 8) {
    const b = this.p.length / 3, h = 6;
    for (let j = 0; j <= h; j++) for (let k = 0; k <= seg; k++) {
      const v = j / h * Math.PI, u = k / seg * 6.2832, d = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)];
      const q = 0.86 + 0.22 * Math.sin(k % seg * 2.7 + j * 1.9), sh = 0.56 + 0.44 * (d[1] * 0.5 + 0.5);
      this.v(d.map((x, i) => c[i] + x * r[i] * q), [d[0], d[1] * 0.8 + 0.3, d[2]], col.map((x) => x * sh), 1);
      if (j < h && k < seg) { const a = b + j * (seg + 1) + k; this.i.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1); }
    }
    void rnd;
  }
  cone(y0, y1, r, col, seg, drop) {
    const b = this.p.length / 3;
    for (let k = 0; k <= seg; k++) {
      const u = k / seg * 6.2832, w = r * (k % 2 ? 1 : 0.72);
      this.v([Math.cos(u) * w, y0 - (k % 2 ? drop : 0), Math.sin(u) * w], [Math.cos(u) * 0.8, 0.6, Math.sin(u) * 0.8], col.map((v) => v * 0.68), 1);
      this.v([Math.cos(u) * 0.04, y1, Math.sin(u) * 0.04], [Math.cos(u) * 0.6, 0.8, Math.sin(u) * 0.6], col.map((v) => v * 1.15), 1);
      if (k < seg) { const a = b + k * 2; this.i.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    }
  }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.c, 4)); g.setIndex(this.i); return g; }
}

function treeGeo(kind, lod) {
  const g = new Geo(), r = mulberry(kind * 31 + 7), hi = lod === 0;
  if (kind === 0) { // Alpine spruce/pine: lush drooping radial needle boughs (NO solid cartoon cone at LOD 0!)
    const col = rgb('#3a6534');
    g.trunk([[0, -0.4, 0, 0.28], [0.02, 1.4, 0, 0.2], [0.01, 4.6, 0.02, 0.12], [0, 8.8, 0, 0.025]], rgb('#563c2b'), hi ? 10 : 5);
    const tiers = hi ? 10 : 5;
    for (let k = 0; k < tiers; k++) {
      const f = k / tiers, y = 1.4 + f * 7.3, R = 2.25 * Math.pow(1 - f, 0.82) + 0.24;
      if (hi) {
        // Dark inner needle core + dense drooping radial needle bough fans
        g.cone(y + 0.15, y + 1.45, R * 0.45, col.map((v) => v * 0.52), 10, 0.18);
        const n = Math.round(36 * (1 - f * 0.72) + 12);
        for (let q = 0; q < n; q++) {
          const a = q / n * 6.2832 + k * 0.9 + (r() - 0.5) * 0.22, L = R * (0.78 + r() * 0.36);
          const x = Math.cos(a), z = Math.sin(a), sh = (0.7 + r() * 0.52) * (0.78 + f * 0.32);
          const c = col.map((v) => v * sh), nn = [x * 0.55, 0.82, z * 0.55];
          const w1 = 0.22 + (1 - f) * 0.14, dy = -0.32 - (1 - f) * 0.2;
          const i0 = g.v([x * 0.08, y + 0.65, z * 0.08], nn, c.map((v) => v * 0.5), 1);
          g.v([x * L * 0.52 - z * w1, y + 0.22, z * L * 0.52 + x * w1], nn, c.map((v) => v * 0.92), 1);
          g.v([x * L * 0.85 - z * w1 * 0.55, y + dy * 0.55, z * L * 0.85 + x * w1 * 0.55], nn, c.map((v) => v * 1.18), 1);
          g.v([x * L, y + dy, z * L], nn, c.map((v) => v * 1.42), 1);
          g.v([x * L * 0.85 + z * w1 * 0.55, y + dy * 0.55, z * L * 0.85 - x * w1 * 0.55], nn, c.map((v) => v * 1.18), 1);
          g.v([x * L * 0.52 + z * w1, y + 0.22, z * L * 0.52 - x * w1], nn, c.map((v) => v * 0.92), 1);
          g.i.push(i0, i0 + 1, i0 + 5, i0 + 1, i0 + 2, i0 + 5, i0 + 2, i0 + 4, i0 + 5, i0 + 2, i0 + 3, i0 + 4);
        }
      } else g.cone(y, y + 2.6, R * 1.05, col, 8, 0.38);
    }
  } else if (kind === 1) { // Ancient oak: gnarled spreading boughs + dense fine foliage clusters
    const col = rgb('#587d34');
    g.trunk([[0, -0.4, 0, 0.48], [0.04, 0.65, 0, 0.31], [0.12, 2.4, 0.05, 0.23], [0.1, 4.4, 0, 0.08]], rgb('#5a4635'), hi ? 11 : 5);
    if (hi) for (const [x, y, z] of [[1.6, 4.2, 0.45], [-1.5, 4.0, 0.72], [0.22, 4.3, -1.55], [0.35, 3.9, 1.45]]) {
      g.trunk([[0.1, 2.1, 0, 0.14], [x * 0.52, 3.15, z * 0.52, 0.095], [x, y, z, 0.03]], rgb('#5a4635'), 6);
    }
    for (const [x, y, z, q] of [[0, 5.05, 0, 1.98], [1.55, 4.2, 0.42, 1.52], [-1.48, 4.1, 0.62, 1.52], [0.22, 4.2, -1.52, 1.48], [0.32, 4.0, 1.48, 1.38]]) {
      hi ? (g.blob([x, y, z], [q * 0.68, q * 0.56, q * 0.68], col.map((v) => v * 0.55), r, 8), g.leaves([x, y, z], [q, q * 0.84, q], Math.round(q * 96), 0.31, col, r)) : g.blob([x, y, z], [q, q * 0.82, q], col, r, 6);
    }
  } else if (kind === 2) { // Silver birch: striped pale bark + fine cascading crown
    const col = rgb('#889d42');
    g.trunk([[0, -0.3, 0, 0.17], [0.06, 1.6, 0.02, 0.13], [0.08, 3.5, 0.03, 0.09], [-0.04, 6.4, 0, 0.025]], rgb('#d4cfc0'), hi ? 9 : 5, 1);
    for (const [x, y, z, q] of [[0, 5.9, 0, 1.02], [0.46, 4.7, 0.2, 1.18], [-0.46, 4.2, -0.25, 1.18], [0.1, 3.4, 0.32, 0.96]]) {
      hi ? (g.blob([x, y, z], [q * 0.55, q * 0.72, q * 0.55], col.map((v) => v * 0.6), r, 7), g.leaves([x, y, z], [q, q * 1.16, q], 92, 0.21, col, r, 0.42)) : g.blob([x, y, z], [q, q * 1.15, q], col, r, 5);
    }
  } else { // Dense woody shrub
    const col = rgb('#647f3c');
    for (const [x, y, z, q] of [[0, 0.55, 0, 0.82], [0.6, 0.4, 0.25, 0.62], [-0.52, 0.4, -0.3, 0.62]]) hi ? g.leaves([x, y, z], [q, q * 0.8, q], 76, 0.18, col, r) : g.blob([x, y, z], [q, q * 0.8, q], col, r, 5);
  }
  return g.done();
}

// High-subdivision stratified alpine boulders (smaller triangles, angular fracture planes)
function rockGeo(seed, detail) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, { noise, fbm } = makeNoise(seed), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n1 = fbm(v.x * 1.25 + seed, v.y * 1.35 + v.z * 1.55, 3);
    const ridge = 1 - Math.abs(noise(v.x * 2.4 + seed * 0.5, v.z * 2.4 - v.y * 1.8));
    const strata = Math.sin(v.y * 10 + n1 * 3.5) * 0.04;
    const k = 0.78 + n1 * 0.38 + ridge * 0.18 + strata;
    p.setXYZ(i, v.x * k, v.y * k * 0.72, v.z * k);
  }
  g.computeVertexNormals();
  const c = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) c.set([0.28, 0.26, 0.23, 0], i * 4);
  g.setAttribute('aCol', new THREE.BufferAttribute(c, 4)); g.deleteAttribute('uv'); return g;
}

// Reusable screen-space tangent-free PBR micro-normal perturbation helper
function screenBump(hField, amp, fade) {
  const dPx = dFdx(positionView), dPy = dFdy(positionView);
  const r1 = cross(dPy, normalView), r2 = cross(normalView, dPx);
  const det = dot(dPx, r1);
  const invDet = det.sign().div(max(det.abs(), float(1e-5)));
  const g = r1.mul(dFdx(hField)).add(r2.mul(dFdy(hField))).mul(invDet);
  const gl = length(g);
  return normalize(normalView.sub(g.mul(min(float(1), float(1.4).div(max(gl, float(1e-4))))).mul(amp).mul(fade)));
}

export class Props {
  constructor(scene, world, noise, sky, time) {
    this.w = world; this.scene = scene; this.burn = new Map(); this.wind = uniform(1);
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), aCol = attribute('aCol', 'vec4');
    const make = (leafy) => {
      const m = new THREE.MeshStandardNodeMaterial({ side: leafy ? THREE.DoubleSide : THREE.FrontSide }); m.name = leafy ? 'tree' : 'rock';
      m.positionNode = Fn(() => {
        const p = positionLocal.toVar(), n = normalLocal.toVar(), c = cos(iB.x), s = sin(iB.x), gone = iB.z.mul(aCol.w);
        p.mulAssign(gone.mul(0.96).oneMinus()); if (leafy) p.y.addAssign(gone.mul(2.2));
        const q = vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s))).mul(iA.w).toVar(); normalLocal.assign(vec3(n.x.mul(c).add(n.z.mul(s)), n.y, n.z.mul(c).sub(n.x.mul(s))).normalize());
        if (leafy) { const h = q.y.mul(0.13), k = h.mul(h).mul(0.1), t = time.mul(1.25).add(iA.x.mul(0.11)).add(iA.z.mul(0.07)); q.x.addAssign(sin(t).mul(k).add(k.mul(0.7))); q.z.addAssign(cos(t.mul(0.8)).mul(k).mul(0.6)); q.y.addAssign(sin(time.mul(3.4).add(p.x.mul(5)).add(p.z.mul(4))).mul(0.018).mul(aCol.w)); }
        return q.add(iA.xyz);
      })();
      const vc = varying(aCol), tint = varying(iB.y), burn = varying(iB.z), P = positionWorld;
      const distFade = smoothstep(70, 8, P.distance(cameraPosition));
      if (leafy) {
        const autumn = smoothstep(0.86, 1, tint).mul(vc.a);
        let col = mix(vc.rgb.mul(tint.mul(0.5).add(0.72)), vec3(0.38, 0.17, 0.04).mul(vc.g.mul(5)), autumn.mul(0.85));
        col = mix(col, vec3(0.02, 0.016, 0.014), burn.mul(0.95));
        m.colorNode = col; m.roughnessNode = mix(float(0.94), float(0.82), vc.a);
        const barkH = texture(noise, P.xz.mul(1.8).add(P.y.mul(0.45))).r;
        m.normalNode = screenBump(barkH, float(0.018).mul(vc.a.oneMinus()), distFade);
        const v = P.sub(cameraPosition).normalize();
        m.emissiveNode = col.mul(sky.u.sun).mul(vc.a).mul(pow(saturate(dot(v, sky.u.dir)), 4).mul(0.58).add(0.03));
      } else {
        const nn = texture(noise, P.xz.mul(0.35).add(P.y.mul(0.27))).r;
        const micro = texture(noise, P.xz.mul(1.9).sub(P.y.mul(1.4))).r;
        const moss = smoothstep(0.54, 0.94, normalLocal.y.add(nn.mul(0.32))).mul(smoothstep(0.34, 0.66, texture(noise, P.xz.mul(0.09)).r));
        const wet = smoothstep(0.35, -0.15, P.y);
        m.colorNode = mix(vc.rgb.mul(nn.mul(0.95).add(micro.mul(0.28)).add(0.38)).mul(tint.mul(0.35).add(0.85)), vec3(0.085, 0.132, 0.032), moss.mul(0.82)).mul(wet.mul(-0.48).add(1));
        m.roughnessNode = mix(mix(float(0.9), float(0.68), smoothstep(0.45, 0.85, nn)), float(0.28), wet);
        m.normalNode = screenBump(nn.mul(0.65).add(micro.mul(0.35)), float(0.026), distFade);
      }
      return m;
    };
    const tm = make(true), rm = make(false), mesh = (g, m) => { const o = { base: g, cap: 0, n: 0, mesh: new THREE.Mesh(undefined, m) }; o.mesh.castShadow = o.mesh.receiveShadow = true; o.mesh.frustumCulled = false; this.grow(o, 256); scene.add(o.mesh); return o; };
    this.trees = [0, 1, 2, 3].map((k) => [mesh(treeGeo(k, 0), tm), mesh(treeGeo(k, 1), tm)]);
    this.rocks = [0, 1, 2].map((k) => mesh(rockGeo(k * 17 + 3, 3), rm));

    // Carved Stone Masonry Bridge PBR (mortar grooves, rough granite micro-normals, river waterline wetness, mossy parapets)
    this.bridgeMat = new THREE.MeshStandardNodeMaterial(); this.bridgeMat.name = 'bridge';
    const bp = positionWorld, bn = texture(noise, bp.xz.mul(0.32).add(bp.y.mul(0.42))).r, bMicro = texture(noise, bp.xz.mul(1.85).sub(bp.y.mul(1.6))).r;
    const mortar = smoothstep(0.05, 0.12, sin(bp.y.mul(6.8)).abs()).mul(smoothstep(0.04, 0.1, sin(bp.z.mul(2.4).add(sin(bp.y.mul(3.4)).sign().mul(1.57))).abs()));
    const bWet = smoothstep(0.55, -0.35, bp.y), bMoss = smoothstep(0.55, 0.82, bn).mul(smoothstep(2.4, 0.4, bp.y)).mul(0.42);
    let bCol = attribute('color', 'vec3').mul(bn.mul(0.75).add(bMicro.mul(0.25)).add(0.52)).mul(mortar.mul(0.28).add(0.72));
    bCol = mix(bCol, vec3(0.09, 0.13, 0.04), bMoss);
    bCol = bCol.mul(bWet.mul(-0.45).add(1));
    this.bridgeMat.colorNode = bCol;
    this.bridgeMat.roughnessNode = mix(float(0.88).sub(bMicro.mul(0.14)), float(0.32), bWet);
    this.bridgeMat.normalNode = screenBump(bn.mul(0.45).add(bMicro.mul(0.35)).add(mortar.mul(0.32)), float(0.024), smoothstep(90, 10, bp.distance(cameraPosition)));

    this.dirty = true; this.last = new THREE.Vector3(1e9, 0, 0); this.buildBridge(); void normalView; void positionViewDirection;
  }
  grow(o, need) { let cap = Math.max(256, o.cap); while (cap < need) cap *= 2; if (cap === o.cap) return; const g = new THREE.InstancedBufferGeometry(); g.index = o.base.index; for (const n in o.base.attributes) g.setAttribute(n, o.base.attributes[n]); o.arr = new Float32Array(cap * 8); o.ib = new THREE.InstancedInterleavedBuffer(o.arr, 8, 1); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(o.ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(o.ib, 4, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); o.mesh.geometry = g; o.cap = cap; }
  put(o, x, y, z, s, yaw, tint, burn) { const a = o.arr, q = o.n++ * 8; a[q] = x; a[q + 1] = y; a[q + 2] = z; a[q + 3] = s; a[q + 4] = yaw; a[q + 5] = tint; a[q + 6] = burn; }
  update(camera, dt, quality) {
    for (const [i, b] of this.burn) if (b.t < 1) { b.t = Math.min(1, b.t + dt / 6); this.dirty = true; void i; }
    if (!this.dirty && this.last.distanceToSquared(camera.position) < 64) return;
    this.dirty = false; this.last.copy(camera.position); const w = this.w, all = [...this.trees.flat(), ...this.rocks]; for (const o of all) o.n = 0;
    for (const k of this.trees) for (const o of k) this.grow(o, w.treeX.length + 1); for (const o of this.rocks) this.grow(o, w.rockX.length + 1);
    const R = quality.tree ** 2;
    for (let i = 0; i < w.treeX.length; i++) { const b = this.burn.get(i); if (!w.treeOn[i] && !b) continue; const x = w.treeX[i], z = w.treeZ[i], y = w.h(x, z), d = (x - camera.position.x) ** 2 + (z - camera.position.z) ** 2 + (y - camera.position.y) ** 2; this.put(this.trees[w.treeK[i]][d < R ? 0 : 1], x, y - 0.1, z, w.treeS[i], i * 2.4, (i * 0.618) % 1, b ? b.t : 0); }
    for (let i = 0; i < w.rockX.length; i++) if (w.rockOn[i]) this.put(this.rocks[i % 3], w.rockX[i], w.h(w.rockX[i], w.rockZ[i]) + w.rockS[i] * 0.12, w.rockZ[i], w.rockS[i], i * 1.7, (i * 0.618) % 1, 0);
    for (const o of all) { o.mesh.visible = o.n > 0; o.mesh.geometry.instanceCount = o.n; o.ib.clearUpdateRanges(); o.ib.addUpdateRange(0, o.n * 8); o.ib.needsUpdate = true; }
  }
  ignite(i) { this.burn.set(i, { t: 0 }); this.dirty = true; }
  buildBridge() {
    if (this.bridge) { this.scene.remove(this.bridge); this.bridge.geometry.dispose(); }
    const b = this.w.bridge, P = [], C = [], I = [], rnd = mulberry(5), A = rgb('#a09078');
    const pushGeo = (g, k = 1) => {
      const o = P.length / 3, p = g.attributes.position, sh = (0.8 + rnd() * 0.36) * k;
      for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); C.push(A[0] * sh, A[1] * sh, A[2] * sh); }
      if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o);
      else for (let i = 0; i < p.count; i++) I.push(i + o);
    };
    const box = (x, y, z, sx, sy, sz, ry = 0, rx = 0, k = 1) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); pushGeo(g, k); };
    const n = 38, top = (z) => b.base + b.rise * (1 - (z / b.half) ** 2) + 0.12;
    for (let i = 0; i < n; i++) {
      const z = (i + 0.5) / n * b.half * 2 - b.half, dz = b.half * 2 / n, a = Math.atan(-2 * b.rise * z / (b.half * b.half)), y = top(z);
      // Individual staggered cobble deck slabs + raised curb stones
      for (let q = 0; q < 6; q++) box(b.x - b.w + b.w * 2 * (q + 0.5) / 6, y - 0.3 - rnd() * 0.025, b.z + z, b.w / 3 - 0.02, 0.6, dz * 0.99, 0, -a, 0.94);
      for (const s of [-1, 1]) {
        box(b.x + s * (b.w - 0.25), y + 0.06, b.z + z, 0.32, 0.14, dz * 0.97, 0, -a, 1.06); // wheel curb
        box(b.x + s * (b.w + 0.12), y + 0.24, b.z + z, 0.46, 1.38, dz * 0.975, 0, -a);
        if (i % 2 === 0) {
          box(b.x + s * (b.w + 0.12), y + 0.98, b.z + z, 0.58, 0.16, dz * 1.92, 0, -a, 1.12);
          box(b.x + s * (b.w + 0.12), y + 1.09, b.z + z, 0.46, 0.08, dz * 1.86, 0, -a, 1.18); // beveled coping crown
        }
      }
    }
    // Two smoothly arched spandrel spans with higher curve segments
    const sh = new THREE.Shape(), R = 4.9, sy = 0.92, spring = -1.4; sh.moveTo(-b.half, -3.8);
    for (const c of [-6.2, 6.2]) { sh.lineTo(c - R, -3.8); for (let q = 0; q <= 28; q++) { const t = Math.PI * (1 - q / 28); sh.lineTo(c + Math.cos(t) * R, spring + Math.sin(t) * R * sy); } sh.lineTo(c + R, -3.8); }
    sh.lineTo(b.half, -3.8); for (let q = 0; q <= 32; q++) { const z = b.half * (1 - q / 16); sh.lineTo(z, top(z) - 0.42); }
    const body = new THREE.ExtrudeGeometry(sh, { depth: b.w * 2 - 0.1, bevelEnabled: false, curveSegments: 1 }); body.translate(0, 0, -b.w + 0.05); body.rotateY(-Math.PI / 2); body.translate(b.x, 0, b.z); pushGeo(body, 0.93);
    // Detailed protruding arch voussoirs & sculpted keystones
    for (const s of [-1, 1]) for (const c of [-6.2, 6.2]) for (let q = 0; q < 21; q++) {
      const t = Math.PI * (q + 0.5) / 21, key = q === 10 ? 1.4 : 1, r = R + 0.3 * key;
      box(b.x + s * (b.w + 0.03), spring + Math.sin(t) * r * sy, b.z + c + Math.cos(t) * r, 0.38 * key, 0.64 * key, Math.PI * R / 21 - 0.04, 0, Math.PI / 2 - t, 1.12);
    }
    // Flared stone cutwater piers with pyramidal stone caps
    for (const c of [-12.6, 0, 12.6]) {
      box(b.x, -1.2, b.z + c, b.w * 2, 5.2, 2.35, 0, 0, 0.8);
      for (const s of [-1, 1]) {
        box(b.x + s * (b.w + 0.52), -1.1, b.z + c, 1.65, 4.6, 1.55, Math.PI / 4);
        const cap = new THREE.ConeGeometry(1.18, 0.85, 4); cap.rotateY(Math.PI / 4); cap.translate(b.x + s * (b.w + 0.52), 1.62, b.z + c); pushGeo(cap, 1.1);
      }
    }
    // Beveled entrance pillars with tiered stone caps
    for (const e of [-1, 1]) for (const s of [-1, 1]) {
      box(b.x + s * (b.w + 0.2), b.base + 0.9, b.z + e * (b.half + 0.3), 1.04, 2.24, 1.04);
      box(b.x + s * (b.w + 0.2), b.base + 2.12, b.z + e * (b.half + 0.3), 1.28, 0.22, 1.28, 0, 0, 1.14);
      const finial = new THREE.ConeGeometry(0.76, 0.34, 4); finial.rotateY(Math.PI / 4); finial.translate(b.x + s * (b.w + 0.2), b.base + 2.4, b.z + e * (b.half + 0.3)); pushGeo(finial, 1.18);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals(); this.bridge = new THREE.Mesh(f, this.bridgeMat); this.bridge.castShadow = this.bridge.receiveShadow = true; this.scene.add(this.bridge);
  }
}
