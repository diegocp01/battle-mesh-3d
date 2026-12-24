// Trees, rocks and the stone bridge.
import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, cos, dot, mix, normalLocal, normalView, positionLocal, positionViewDirection, positionWorld, pow, saturate, sin, smoothstep, texture, uniform, varying, vec3, float } from 'three/tsl';
import { makeNoise, mulberry } from '../shared/noise.js';
import { rgb } from './modelkit.js';

class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  v(p, n, c, leaf) { this.p.push(...p); this.n.push(...n); this.c.push(c[0], c[1], c[2], leaf); return this.p.length / 3 - 1; }
  trunk(pts, c, seg) { const b = this.p.length / 3; pts.forEach(([x, y, z, r]) => { for (let k = 0; k < seg; k++) { const a = k / seg * 6.2832; this.v([x + Math.cos(a) * r, y, z + Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], c.map((v) => v * (0.8 + 0.35 * Math.sin(k * 5 + y * 3))), 0); } }); for (let j = 0; j < pts.length - 1; j++) for (let k = 0; k < seg; k++) { const a = b + j * seg + k, d = b + j * seg + (k + 1) % seg; this.i.push(a, a + seg, d, d, a + seg, d + seg); } }
  // cloud of small leaf cards on an ellipsoid shell, normals radiating from the centre for soft shading
  leaves(c, r, n, size, col, rnd, hang = 0) { for (let q = 0; q < n; q++) { const y = 1 - 2 * (q + 0.5) / n, a = q * 2.39996, s = Math.sqrt(1 - y * y), d = [s * Math.cos(a), y, s * Math.sin(a)], k = 0.74 + rnd() * 0.32, p = d.map((v, i) => c[i] + v * r[i] * k), nn = [d[0], d[1] * 0.8 + 0.35, d[2]], L = Math.hypot(...nn); nn.forEach((v, i) => { nn[i] = v / L; }); const t = [rnd() - 0.5, rnd() - 0.5 - hang, rnd() - 0.5], w = [d[1] * t[2] - d[2] * t[1], d[2] * t[0] - d[0] * t[2], d[0] * t[1] - d[1] * t[0]], wl = Math.hypot(...w) || 1, tl = Math.hypot(...t) || 1, z = size * (0.7 + rnd() * 0.6), sh = (0.62 + 0.42 * (d[1] * 0.5 + 0.5)) * (0.82 + rnd() * 0.36), cc = col.map((v) => v * sh); const P = (a1, b1) => p.map((v, i) => v + t[i] / tl * a1 * z + w[i] / wl * b1 * z + d[i] * 0.1 * z * (a1 ? 1 : 0)); const i0 = this.v(P(-1, 0), nn, cc, 1); this.v(P(0, -0.62), nn, cc, 1); this.v(P(1, 0), nn, cc.map((v) => v * 1.18), 1); this.v(P(0, 0.62), nn, cc, 1); this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); } }
  blob(c, r, col, rnd, seg = 7) { const b = this.p.length / 3, h = 5; for (let j = 0; j <= h; j++) for (let k = 0; k <= seg; k++) { const v = j / h * Math.PI, u = k / seg * 6.2832, d = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)], q = 0.88 + 0.2 * Math.sin(k % seg * 2.7 + j * 1.9), sh = 0.6 + 0.42 * (d[1] * 0.5 + 0.5); this.v(d.map((x, i) => c[i] + x * r[i] * q), [d[0], d[1] * 0.8 + 0.3, d[2]], col.map((x) => x * sh), 1); if (j < h && k < seg) { const a = b + j * (seg + 1) + k; this.i.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1); } } void rnd; }
  cone(y0, y1, r, col, seg, drop) { const b = this.p.length / 3; for (let k = 0; k <= seg; k++) { const u = k / seg * 6.2832, w = r * (k % 2 ? 1 : 0.78); this.v([Math.cos(u) * w, y0 - (k % 2 ? drop : 0), Math.sin(u) * w], [Math.cos(u) * 0.8, 0.6, Math.sin(u) * 0.8], col.map((v) => v * 0.7), 1); this.v([Math.cos(u) * 0.04, y1, Math.sin(u) * 0.04], [Math.cos(u) * 0.6, 0.8, Math.sin(u) * 0.6], col.map((v) => v * 1.15), 1); if (k < seg) { const a = b + k * 2; this.i.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.c, 4)); g.setIndex(this.i); return g; }
}

function treeGeo(kind, lod) {
  const g = new Geo(), r = mulberry(kind * 31 + 7), hi = lod === 0;
  if (kind === 0) { // pine: drooping needle tiers
    const col = rgb('#3f6a38'); g.trunk([[0, -0.4, 0, 0.24], [0.02, 2, 0, 0.17], [0, 8.6, 0, 0.03]], rgb('#5b4130'), hi ? 7 : 4); const tiers = hi ? 8 : 4;
    for (let k = 0; k < tiers; k++) { const f = k / tiers, y = 1.5 + f * 7.2, R = 2.15 * Math.pow(1 - f, 0.85) + 0.22; if (hi) { g.cone(y, y + 1.9, R * 0.82, col, 11, 0.28); const n = Math.round(30 * (1 - f) + 9); for (let q = 0; q < n; q++) { const a = q / n * 6.28 + k, L = R * (0.85 + r() * 0.3), x = Math.cos(a), z = Math.sin(a), sh = 0.75 + r() * 0.5, c = col.map((v) => v * sh), nn = [x * 0.6, 0.8, z * 0.6], i0 = g.v([x * 0.1, y + 0.75, z * 0.1], nn, c.map((v) => v * 0.6), 1); g.v([x * L * 0.62 - z * 0.24, y + 0.16, z * L * 0.62 + x * 0.24], nn, c, 1); g.v([x * L, y - 0.34, z * L], nn, c.map((v) => v * 1.4), 1); g.v([x * L * 0.62 + z * 0.24, y + 0.16, z * L * 0.62 - x * 0.24], nn, c, 1); g.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); } } else g.cone(y, y + 3, R * 1.05, col, 7, 0.4); }
  } else if (kind === 1) { // oak
    const col = rgb('#5d8238'); g.trunk([[0, -0.4, 0, 0.42], [0.05, 0.7, 0, 0.28], [0.12, 2.6, 0.05, 0.22], [0.1, 4.4, 0, 0.08]], rgb('#5e4a38'), hi ? 8 : 4); if (hi) for (const [x, y, z] of [[1.5, 4.2, 0.4], [-1.4, 4.0, 0.7], [0.2, 4.3, -1.5]]) g.trunk([[0.1, 2.2, 0, 0.13], [x * 0.5, 3.2, z * 0.5, 0.09], [x, y, z, 0.03]], rgb('#5e4a38'), 5);
    for (const [x, y, z, q] of [[0, 5.0, 0, 1.95], [1.5, 4.2, 0.4, 1.5], [-1.45, 4.1, 0.6, 1.5], [0.2, 4.2, -1.5, 1.45], [0.3, 4.0, 1.5, 1.35]]) hi ? (g.blob([x, y, z], [q * 0.74, q * 0.6, q * 0.74], col.map((v) => v * 0.62), r, 7), g.leaves([x, y, z], [q, q * 0.82, q], Math.round(q * 62), 0.4, col, r)) : g.blob([x, y, z], [q, q * 0.82, q], col, r, 6);
  } else if (kind === 2) { // birch
    const col = rgb('#8ba046'); g.trunk([[0, -0.3, 0, 0.15], [0.08, 2.5, 0.03, 0.11], [-0.04, 6.4, 0, 0.03]], rgb('#cfcabb'), hi ? 6 : 4); for (const [x, y, z, q] of [[0, 5.9, 0, 1.0], [0.45, 4.7, 0.2, 1.15], [-0.45, 4.2, -0.25, 1.15], [0.1, 3.4, 0.3, 0.95]]) hi ? (g.blob([x, y, z], [q * 0.6, q * 0.75, q * 0.6], col.map((v) => v * 0.65), r, 6), g.leaves([x, y, z], [q, q * 1.15, q], 60, 0.27, col, r, 0.4)) : g.blob([x, y, z], [q, q * 1.15, q], col, r, 5);
  } else { const col = rgb('#6a8440'); for (const [x, y, z, q] of [[0, 0.55, 0, 0.8], [0.6, 0.4, 0.25, 0.6], [-0.5, 0.4, -0.3, 0.6]]) hi ? g.leaves([x, y, z], [q, q * 0.8, q], 48, 0.23, col, r) : g.blob([x, y, z], [q, q * 0.8, q], col, r, 5); }
  return g.done();
}
function rockGeo(seed, detail) { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, { noise } = makeNoise(seed), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.82 + noise(v.x * 1.3 + seed, v.y * 1.3 + v.z * 1.7) * 0.42 + noise(v.x * 3.7, v.z * 3.7 + v.y * 2) * 0.12; p.setXYZ(i, v.x * k, v.y * k * 0.72, v.z * k); } g.computeVertexNormals(); const c = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) c.set([0.29, 0.27, 0.24, 0], i * 4); g.setAttribute('aCol', new THREE.BufferAttribute(c, 4)); g.deleteAttribute('uv'); return g; }

export class Props {
  constructor(scene, world, noise, sky, time) {
    this.w = world; this.scene = scene; this.burn = new Map(); this.wind = uniform(1);
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), aCol = attribute('aCol', 'vec4');
    const make = (leafy) => {
      const m = new THREE.MeshStandardNodeMaterial({ side: leafy ? THREE.DoubleSide : THREE.FrontSide }); m.name = leafy ? 'tree' : 'rock';
      m.positionNode = Fn(() => {
        const p = positionLocal.toVar(), n = normalLocal.toVar(), c = cos(iB.x), s = sin(iB.x), gone = iB.z.mul(aCol.w);
        p.mulAssign(gone.mul(0.96).oneMinus().mul(leafy ? 1 : 1)); if (leafy) p.y.addAssign(gone.mul(2.2));
        const q = vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s))).mul(iA.w).toVar(); normalLocal.assign(vec3(n.x.mul(c).add(n.z.mul(s)), n.y, n.z.mul(c).sub(n.x.mul(s))).normalize());
        if (leafy) { const h = q.y.mul(0.13), k = h.mul(h).mul(0.1), t = time.mul(1.25).add(iA.x.mul(0.11)).add(iA.z.mul(0.07)); q.x.addAssign(sin(t).mul(k).add(k.mul(0.7))); q.z.addAssign(cos(t.mul(0.8)).mul(k).mul(0.6)); q.y.addAssign(sin(time.mul(3.4).add(p.x.mul(5)).add(p.z.mul(4))).mul(0.018).mul(aCol.w)); }
        return q.add(iA.xyz);
      })();
      const vc = varying(aCol), tint = varying(iB.y), burn = varying(iB.z), P = positionWorld;
      if (leafy) {
        const autumn = smoothstep(0.86, 1, tint).mul(vc.a); let col = mix(vc.rgb.mul(tint.mul(0.5).add(0.72)), vec3(0.36, 0.17, 0.04).mul(vc.g.mul(5)), autumn.mul(0.85)); col = mix(col, vec3(0.02, 0.016, 0.014), burn.mul(0.95));
        m.colorNode = col; m.roughnessNode = float(0.86); const v = P.sub(cameraPosition).normalize(); m.emissiveNode = col.mul(sky.u.sun).mul(vc.a).mul(pow(saturate(dot(v, sky.u.dir)), 4).mul(0.55).add(0.03));
      } else { const nn = texture(noise, P.xz.mul(0.35).add(P.y.mul(0.27))).r, moss = smoothstep(0.55, 0.95, normalLocal.y.add(nn.mul(0.3))).mul(smoothstep(0.35, 0.65, texture(noise, P.xz.mul(0.09)).r)); m.colorNode = mix(vc.rgb.mul(nn.mul(1.1).add(0.45)).mul(tint.mul(0.35).add(0.85)), vec3(0.09, 0.135, 0.035), moss.mul(0.8)).mul(smoothstep(-0.2, 0.35, P.y).mul(0.55).add(0.45)); m.roughnessNode = float(0.92); }
      return m;
    };
    const tm = make(true), rm = make(false), mesh = (g, m) => { const o = { base: g, cap: 0, n: 0, mesh: new THREE.Mesh(undefined, m) }; o.mesh.castShadow = o.mesh.receiveShadow = true; o.mesh.frustumCulled = false; this.grow(o, 256); scene.add(o.mesh); return o; };
    this.trees = [0, 1, 2, 3].map((k) => [mesh(treeGeo(k, 0), tm), mesh(treeGeo(k, 1), tm)]); this.rocks = [0, 1, 2].map((k) => mesh(rockGeo(k * 17 + 3, 2), rm));
    this.bridgeMat = new THREE.MeshStandardNodeMaterial(); const bp = positionWorld, bn = texture(noise, bp.xz.mul(0.3).add(bp.y.mul(0.4))).r; this.bridgeMat.colorNode = attribute('color', 'vec3').mul(bn.mul(0.9).add(0.55)); this.bridgeMat.roughnessNode = float(0.9);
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
    const b = this.w.bridge, P = [], C = [], I = [], rnd = mulberry(5), A = rgb('#a2927a'), box = (x, y, z, sx, sy, sz, ry = 0, rx = 0, k = 1) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); const o = P.length / 3, p = g.attributes.position, sh = (0.78 + rnd() * 0.4) * k; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); C.push(A[0] * sh, A[1] * sh, A[2] * sh); } for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o); };
    const n = 34, top = (z) => b.base + b.rise * (1 - (z / b.half) ** 2) + 0.12;
    for (let i = 0; i < n; i++) { const z = (i + 0.5) / n * b.half * 2 - b.half, dz = b.half * 2 / n, a = Math.atan(-2 * b.rise * z / (b.half * b.half)), y = top(z); for (let q = 0; q < 4; q++) box(b.x - b.w + b.w * 2 * (q + 0.5) / 4, y - 0.3 - rnd() * 0.02, b.z + z, b.w / 2 - 0.02, 0.6, dz * 1.02, 0, -a, 0.95); for (const s of [-1, 1]) { box(b.x + s * (b.w + 0.12), y + 0.22, b.z + z, 0.44, 1.35, dz * 0.985, 0, -a); if (i % 2 === 0) box(b.x + s * (b.w + 0.12), y + 0.96, b.z + z, 0.56, 0.18, dz * 1.9, 0, -a, 1.12); } }
    // two arches: spandrel blocks above a pair of semicircular openings
    const sh = new THREE.Shape(), R = 4.9, sy = 0.92, spring = -1.4; sh.moveTo(-b.half, -3.8); for (const c of [-6.2, 6.2]) { sh.lineTo(c - R, -3.8); for (let q = 0; q <= 18; q++) { const t = Math.PI * (1 - q / 18); sh.lineTo(c + Math.cos(t) * R, spring + Math.sin(t) * R * sy); } sh.lineTo(c + R, -3.8); } sh.lineTo(b.half, -3.8); for (let q = 0; q <= 24; q++) { const z = b.half * (1 - q / 12); sh.lineTo(z, top(z) - 0.42); }
    const body = new THREE.ExtrudeGeometry(sh, { depth: b.w * 2 - 0.1, bevelEnabled: false, curveSegments: 1 }); body.translate(0, 0, -b.w + 0.05); body.rotateY(-Math.PI / 2); body.translate(b.x, 0, b.z); { const p = body.attributes.position, o = P.length / 3; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); C.push(A[0] * 0.93, A[1] * 0.93, A[2] * 0.93); I.push(i + o); } }
    for (const s of [-1, 1]) for (const c of [-6.2, 6.2]) for (let q = 0; q < 17; q++) { const t = Math.PI * (q + 0.5) / 17, key = q === 8 ? 1.35 : 1, r = R + 0.3 * key; box(b.x + s * (b.w + 0.02), spring + Math.sin(t) * r * sy, b.z + c + Math.cos(t) * r, 0.36 * key, 0.62 * key, Math.PI * R / 17 - 0.05, 0, Math.PI / 2 - t, 1.1); }
    for (const c of [-12.6, 0, 12.6]) for (const s of [-1, 1]) box(b.x + s * (b.w + 0.5), -1.1, b.z + c, 1.6, 4.6, 1.5, Math.PI / 4); for (const c of [-12.6, 0, 12.6]) box(b.x, -1.2, b.z + c, b.w * 2, 5.2, 2.3, 0, 0, 0.8);
    for (const e of [-1, 1]) for (const s of [-1, 1]) { box(b.x + s * (b.w + 0.2), b.base + 0.9, b.z + e * (b.half + 0.3), 1.0, 2.2, 1.0); box(b.x + s * (b.w + 0.2), b.base + 2.1, b.z + e * (b.half + 0.3), 1.25, 0.25, 1.25, 0, 0, 1.15); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals(); this.bridge = new THREE.Mesh(f, this.bridgeMat); this.bridge.castShadow = this.bridge.receiveShadow = true; this.scene.add(this.bridge);
  }
}
