// Photorealistic wind-sculpted trees, stratified mossy boulders and weathered stone arch bridge.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cameraPosition, cos, cross, dFdx, dFdy, dot, float, length, max, min, mix,
  normalLocal, normalView, normalize, positionLocal, positionView, positionViewDirection,
  positionWorld, pow, saturate, sin, smoothstep, texture, uniform, varying, vec2, vec3,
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
        const bark = 0.72 + 0.36 * Math.sin(k * 5 + y * 3.4) - (stripe && Math.sin(y * 9.5 + k * 0.7) > 0.72 ? 0.58 : 0);
        const flare = j === 0 ? 1 + 0.22 * Math.sin(a * 4) + 0.1 * Math.cos(a * 7) : 1;
        this.v([x + Math.cos(a) * r * flare, y, z + Math.sin(a) * r * flare], [Math.cos(a), 0, Math.sin(a)], c.map((v) => v * Math.max(0.18, bark)), 0);
      }
    });
    for (let j = 0; j < pts.length - 1; j++) for (let k = 0; k < seg; k++) {
      const a = b + j * seg + k, d = b + j * seg + (k + 1) % seg;
      this.i.push(a, a + seg, d, d, a + seg, d + seg);
    }
  }
  // Fine overlapping natural foliage cards with deep interior canopy AO and sunlit outer tips
  leaves(c, r, n, size, col, rnd, hang = 0) {
    for (let q = 0; q < n; q++) {
      const y = 1 - 2 * (q + 0.5) / n, a = q * 2.39996, s = Math.sqrt(1 - y * y), d = [s * Math.cos(a), y, s * Math.sin(a)];
      const k = 0.62 + rnd() * 0.44, p = d.map((v, i) => c[i] + v * r[i] * k);
      const nn = [d[0], d[1] * 0.8 + 0.35, d[2]], L = Math.hypot(...nn); nn.forEach((v, i) => { nn[i] = v / L; });
      const t = [rnd() - 0.5, rnd() - 0.5 - hang, rnd() - 0.5];
      const w = [d[1] * t[2] - d[2] * t[1], d[2] * t[0] - d[0] * t[2], d[0] * t[1] - d[1] * t[0]];
      const wl = Math.hypot(...w) || 1, tl = Math.hypot(...t) || 1, z = size * (0.65 + rnd() * 0.6);
      const depthAO = 0.55 + 0.45 * Math.min(1, (k - 0.55) / 0.45);
      const sh = depthAO * (0.52 + 0.5 * (d[1] * 0.5 + 0.5)) * (0.78 + rnd() * 0.42), cc = col.map((v) => v * sh);
      const P = (a1, b1) => p.map((v, i) => v + t[i] / tl * a1 * z + w[i] / wl * b1 * z + d[i] * 0.14 * z * (a1 ? 1 : 0));
      const i0 = this.v(P(-1, 0), nn, cc, 1);
      this.v(P(0, -0.56), nn, cc, 1);
      this.v(P(1, 0), nn, cc.map((v) => v * 1.24), 1);
      this.v(P(0, 0.56), nn, cc, 1);
      this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
  }
  blob(c, r, col, rnd, seg = 8) {
    const b = this.p.length / 3, h = 6;
    for (let j = 0; j <= h; j++) for (let k = 0; k <= seg; k++) {
      const v = j / h * Math.PI, u = k / seg * 6.2832, d = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)];
      const q = 0.84 + 0.24 * Math.sin(k % seg * 2.7 + j * 1.9), sh = 0.52 + 0.48 * (d[1] * 0.5 + 0.5);
      this.v(d.map((x, i) => c[i] + x * r[i] * q), [d[0], d[1] * 0.8 + 0.3, d[2]], col.map((x) => x * sh), 1);
      if (j < h && k < seg) { const a = b + j * (seg + 1) + k; this.i.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1); }
    }
    void rnd;
  }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.c, 4)); g.setIndex(this.i); return g; }
}

function treeGeo(kind, lod) {
  const g = new Geo(), r = mulberry(kind * 31 + 7), hi = lod === 0;
  if (kind === 0) {
    // Wind-sculpted realistic alpine spruce (ragged irregular boughs at BOTH LOD 0 and LOD 1 — NO cartoon cones!)
    const col = rgb('#1e4f21'), bark = rgb('#4d311f');
    g.trunk([[0, -0.45, 0, 0.3], [0.03, 1.4, -0.02, 0.22], [0.07, 4.4, 0.03, 0.13], [0.02, 7.2, 0.01, 0.06], [0, 9.2, 0, 0.02]], bark, hi ? 10 : 5);
    // Dead woody lower branch stubs for realism
    if (hi) for (let s = 0; s < 5; s++) {
      const a = s * 1.38 + 0.4, y = 1.0 + s * 0.24, len = 0.55 + r() * 0.45;
      g.trunk([[0, y, 0, 0.04], [Math.cos(a) * len, y - 0.18, Math.sin(a) * len, 0.01]], bark, 4);
    }
    const tiers = hi ? 11 : 7;
    for (let k = 0; k < tiers; k++) {
      const f = k / tiers, y = 1.65 + f * 7.2, R = (2.35 * Math.pow(1 - f, 0.78) + 0.22) * (0.88 + 0.24 * Math.sin(k * 2.1));
      const n = hi ? Math.round(34 * (1 - f * 0.68) + 12) : Math.round(14 * (1 - f * 0.55) + 7);
      for (let q = 0; q < n; q++) {
        const a = q / n * 6.2832 + k * 1.15 + (r() - 0.5) * 0.34;
        const asym = 0.72 + r() * 0.52;
        const L = R * asym, x = Math.cos(a), z = Math.sin(a);
        const sh = (0.58 + r() * 0.48) * (0.7 + f * 0.42), c = col.map((v) => v * sh);
        const nn = [x * 0.55, 0.82, z * 0.55];
        const w1 = (hi ? 0.26 : 0.38) + (1 - f) * 0.16, dy = -0.34 - (1 - f) * 0.24 + (r() - 0.5) * 0.16;
        const i0 = g.v([x * 0.06, y + 0.58, z * 0.06], nn, c.map((v) => v * 0.42), 1);
        g.v([x * L * 0.48 - z * w1, y + 0.18, z * L * 0.48 + x * w1], nn, c.map((v) => v * 0.88), 1);
        g.v([x * L * 0.82 - z * w1 * 0.58, y + dy * 0.55, z * L * 0.82 + x * w1 * 0.58], nn, c.map((v) => v * 1.16), 1);
        g.v([x * L, y + dy, z * L], nn, c.map((v) => v * 1.38), 1);
        g.v([x * L * 0.82 + z * w1 * 0.58, y + dy * 0.55, z * L * 0.82 - x * w1 * 0.58], nn, c.map((v) => v * 1.16), 1);
        g.v([x * L * 0.48 + z * w1, y + 0.18, z * L * 0.48 - x * w1], nn, c.map((v) => v * 0.88), 1);
        g.i.push(i0, i0 + 1, i0 + 5, i0 + 1, i0 + 2, i0 + 5, i0 + 2, i0 + 4, i0 + 5, i0 + 2, i0 + 3, i0 + 4);
      }
    }
  } else if (kind === 1) {
    // Ancient oak: buttressed trunk, gnarled multi-tier limbs, deep woodland olive canopy
    const col = rgb('#3b6e22'), bark = rgb('#4a3726');
    g.trunk([[0, -0.45, 0, 0.54], [0.04, 0.65, 0, 0.33], [0.12, 2.35, 0.05, 0.24], [0.1, 4.4, 0, 0.08]], bark, hi ? 12 : 5);
    if (hi) for (const [x, y, z] of [[1.65, 4.2, 0.45], [-1.55, 4.0, 0.72], [0.22, 4.3, -1.58], [0.35, 3.9, 1.48], [-0.85, 4.7, -0.8]]) {
      g.trunk([[0.1, 2.15, 0, 0.145], [x * 0.54, 3.2, z * 0.54, 0.095], [x, y, z, 0.03]], bark, 6);
    }
    for (const [x, y, z, q] of [[0, 5.1, 0, 2.02], [1.58, 4.22, 0.42, 1.56], [-1.5, 4.12, 0.62, 1.54], [0.22, 4.22, -1.54, 1.5], [0.32, 4.02, 1.5, 1.42], [-0.8, 4.7, -0.75, 1.3]]) {
      hi ? (g.blob([x, y, z], [q * 0.62, q * 0.52, q * 0.62], col.map((v) => v * 0.46), r, 8), g.leaves([x, y, z], [q, q * 0.84, q], Math.round(q * 110), 0.26, col, r)) : g.leaves([x, y, z], [q, q * 0.84, q], Math.round(q * 26), 0.54, col, r);
    }
  } else if (kind === 2) {
    // Silver birch: pale lenticel-striped trunk + delicate weeping foliage
    const col = rgb('#66942a'), bark = rgb('#d8d3c4');
    g.trunk([[0, -0.35, 0, 0.18], [0.06, 1.6, 0.02, 0.135], [0.09, 3.6, 0.03, 0.09], [-0.04, 6.5, 0, 0.025]], bark, hi ? 9 : 5, 1);
    for (const [x, y, z, q] of [[0, 5.95, 0, 1.05], [0.48, 4.72, 0.2, 1.2], [-0.48, 4.22, -0.25, 1.2], [0.1, 3.42, 0.32, 0.98]]) {
      hi ? (g.blob([x, y, z], [q * 0.5, q * 0.68, q * 0.5], col.map((v) => v * 0.52), r, 7), g.leaves([x, y, z], [q, q * 1.18, q], 108, 0.18, col, r, 0.46)) : g.leaves([x, y, z], [q, q * 1.16, q], 28, 0.42, col, r, 0.42);
    }
  } else {
    const col = rgb('#3f6b26');
    for (const [x, y, z, q] of [[0, 0.55, 0, 0.84], [0.62, 0.4, 0.25, 0.64], [-0.54, 0.4, -0.3, 0.64]]) hi ? g.leaves([x, y, z], [q, q * 0.8, q], 88, 0.16, col, r) : g.leaves([x, y, z], [q, q * 0.8, q], 26, 0.34, col, r);
  }
  return g.done();
}

// Stratified high-poly angular alpine boulders
function rockGeo(seed, detail) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, { noise, fbm } = makeNoise(seed), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n1 = fbm(v.x * 1.28 + seed, v.y * 1.38 + v.z * 1.55, 4);
    const ridge = 1 - Math.abs(noise(v.x * 2.5 + seed * 0.5, v.z * 2.5 - v.y * 1.9));
    const strata = Math.sin(v.y * 11 + n1 * 3.8) * 0.045;
    const k = 0.76 + n1 * 0.38 + ridge * 0.2 + strata;
    p.setXYZ(i, v.x * k, v.y * k * 0.72, v.z * k);
  }
  g.computeVertexNormals();
  const c = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) c.set([0.26, 0.255, 0.24, 0], i * 4);
  g.setAttribute('aCol', new THREE.BufferAttribute(c, 4)); g.deleteAttribute('uv'); return g;
}

// Jagged splintered tree stump: flared buttress bark roots + broken raw heartwood cap (#b89464)
function stumpGeo() {
  const g = new Geo(), seg = 12;
  const norm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  const bark = rgb('#4b3321');
  const heart = rgb('#b89464');
  const sap = rgb('#cba675');
  const breakH = [];
  const topR = [];
  for (let k = 0; k < seg; k++) {
    const spike = k % 4 === 0 ? 0.34 : k % 3 === 1 ? 0.16 : k % 2 === 0 ? 0.05 : -0.05;
    breakH.push(0.74 + spike + 0.09 * Math.sin(k * 2.4 + 0.7));
    topR.push(0.285 * (0.93 + 0.11 * Math.cos(k * 3.1 + 0.4)));
  }

  // 4-ring flared bark trunk embedded cleanly into sloped terrain (y = -0.45 .. jagged breakH)
  const rings = [
    { y: -0.45, r: 0.56, flareA: 0.32, flareB: 0.14 },
    { y: 0.08, r: 0.40, flareA: 0.20, flareB: 0.08 },
    { y: 0.46, r: 0.31, flareA: 0.08, flareB: 0.04 },
    { y: null, r: 0.285, flareA: 0.03, flareB: 0.02 },
  ];
  const baseIdx = g.p.length / 3;
  for (let j = 0; j < rings.length; j++) {
    const R = rings[j];
    for (let k = 0; k < seg; k++) {
      const a = k / seg * 6.2832;
      const ca = Math.cos(a), sa = Math.sin(a);
      const flare = 1 + R.flareA * Math.sin(a * 4 + 0.35) + R.flareB * Math.cos(a * 7 - 0.5);
      const rad = (R.y === null ? topR[k] : R.r) * flare;
      const y = R.y === null ? breakH[k] : R.y;
      const shade = 0.72 + 0.28 * Math.sin(k * 5 + y * 3.8);
      g.v([ca * rad, y, sa * rad], norm(ca, j === 0 ? 0.18 : 0.05, sa), bark.map((v) => v * shade), 0);
    }
  }
  for (let j = 0; j < rings.length - 1; j++) {
    for (let k = 0; k < seg; k++) {
      const a = baseIdx + j * seg + k;
      const d = baseIdx + j * seg + (k + 1) % seg;
      g.i.push(a, a + seg, d, d, a + seg, d + seg);
    }
  }

  // Jagged raw heartwood cap (aCol.w = 1 flags fresh fractured wood for clean pale shading)
  const capOuter = g.p.length / 3;
  for (let k = 0; k < seg; k++) {
    const a = k / seg * 6.2832;
    const ca = Math.cos(a), sa = Math.sin(a);
    const flare = 1 + 0.03 * Math.sin(a * 4 + 0.35) + 0.02 * Math.cos(a * 7 - 0.5);
    const rad = topR[k] * flare * 0.985;
    const sh = 0.92 + 0.12 * Math.sin(k * 2.1);
    g.v([ca * rad, breakH[k], sa * rad], norm(ca * 0.15, 0.98, sa * 0.15), sap.map((v) => v * sh), 1);
  }
  const capInner = g.p.length / 3;
  for (let k = 0; k < seg; k++) {
    const a = k / seg * 6.2832;
    const ca = Math.cos(a), sa = Math.sin(a);
    const rad = topR[k] * 0.48;
    const y = breakH[k] * 0.62 + 0.30;
    const sh = 0.86 + 0.14 * Math.cos(k * 1.9);
    g.v([ca * rad, y, sa * rad], norm(ca * 0.08, 0.99, sa * 0.08), heart.map((v) => v * sh), 1);
  }
  const capCenter = g.v([0.02, 0.88, -0.01], [0, 1, 0], heart.map((v) => v * 0.82), 1);
  for (let k = 0; k < seg; k++) {
    const kn = (k + 1) % seg;
    // Outward-upward (+Y) winding for cap ring & center fan
    g.i.push(capOuter + k, capInner + k, capOuter + kn);
    g.i.push(capInner + k, capInner + kn, capOuter + kn);
    g.i.push(capCenter, capInner + kn, capInner + k);
  }

  // Sharp protruding jagged wood splinters along the snapped break teeth
  for (let s = 0; s < 4; s++) {
    const k = s * 3;
    const a = k / seg * 6.2832;
    const ca = Math.cos(a), sa = Math.sin(a);
    const tx = -sa, tz = ca;
    const r0 = topR[k] * 0.84;
    const y0 = breakH[k] - 0.08;
    const hSp = 0.28 + (s % 2) * 0.14;
    const wSp = 0.065;
    const pL = [ca * r0 - tx * wSp, y0, sa * r0 - tz * wSp];
    const pR = [ca * r0 + tx * wSp, y0, sa * r0 + tz * wSp];
    const pI = [ca * (r0 * 0.68), y0 + 0.03, sa * (r0 * 0.68)];
    const pT = [ca * (r0 * 0.88) + tx * (s % 2 ? 0.03 : -0.03), y0 + hSp, sa * (r0 * 0.88) + tz * (s % 2 ? 0.03 : -0.03)];
    const o = g.v(pL, norm(ca, 0.35, sa), sap, 1);
    g.v(pR, norm(ca, 0.35, sa), sap, 1);
    g.v(pI, norm(-ca, 0.45, -sa), heart.map((v) => v * 0.92), 1);
    g.v(pT, norm(ca * 0.4, 0.9, sa * 0.4), sap.map((v) => v * 1.08), 1);
    g.i.push(o, o + 3, o + 1, o + 1, o + 3, o + 2, o + 2, o + 3, o);
  }

  return g.done();
}

function screenBump(hField, amp, fade) {
  const dPx = dFdx(positionView), dPy = dFdy(positionView);
  const r1 = cross(dPy, normalView), r2 = cross(normalView, dPx);
  const det = dot(dPx, r1);
  const invDet = det.sign().div(max(det.abs(), float(1e-5)));
  const g = r1.mul(dFdx(hField)).add(r2.mul(dFdy(hField))).mul(invDet);
  const gl = length(g);
  return normalize(normalView.sub(g.mul(min(float(1), float(1.45).div(max(gl, float(1e-4))))).mul(amp).mul(fade)));
}

export class Props {
  constructor(scene, world, noise, sky, time) {
    this.w = world; this.scene = scene; this.burn = new Map(); this.fallen = new Map(); this.wind = uniform(1);
    this.landmarkRoot = new THREE.Group(); this.scene.add(this.landmarkRoot); this.landmarks = [];
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), aCol = attribute('aCol', 'vec4');
    const make = (leafy) => {
      const m = new THREE.MeshStandardNodeMaterial({ side: leafy ? THREE.DoubleSide : THREE.FrontSide }); m.name = leafy ? 'tree' : 'rock';
      m.positionNode = Fn(() => {
        const p = positionLocal.toVar(), n = normalLocal.toVar(), c = cos(iB.x), s = sin(iB.x), gone = iB.z.mul(aCol.w);
        const fallA = iB.w;
        const upright = smoothstep(float(0.02), float(0.28), fallA).oneMinus();
        const burnShrink = gone.mul(upright);
        p.mulAssign(burnShrink.mul(0.96).oneMinus()); if (leafy) p.y.addAssign(burnShrink.mul(2.2));
        if (leafy) {
          // Physically tip around local +X by fallAngle so trunk tips cleanly along local +Z before Y-yaw aims it at (dirX, dirZ)
          const cf = cos(fallA), sf = sin(fallA);
          const py = p.y.mul(cf).sub(p.z.mul(sf)), pz = p.y.mul(sf).add(p.z.mul(cf));
          p.y.assign(py); p.z.assign(pz);
          const ny = n.y.mul(cf).sub(n.z.mul(sf)), nz = n.y.mul(sf).add(n.z.mul(cf));
          n.y.assign(ny); n.z.assign(nz);
        }
        const q = vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s))).mul(iA.w).toVar(); normalLocal.assign(vec3(n.x.mul(c).add(n.z.mul(s)), n.y, n.z.mul(c).sub(n.x.mul(s))).normalize());
        if (leafy) {
          const h = q.y.mul(0.13), k = h.mul(h).mul(0.1).mul(upright), t = time.mul(1.25).add(iA.x.mul(0.11)).add(iA.z.mul(0.07));
          q.x.addAssign(sin(t).mul(k).add(k.mul(0.7)));
          q.z.addAssign(cos(t.mul(0.8)).mul(k).mul(0.6));
          q.y.addAssign(sin(time.mul(3.4).add(p.x.mul(5)).add(p.z.mul(4))).mul(0.018).mul(aCol.w).mul(upright));
          // Lift fallen trunks/canopies slightly so boughs rest naturally above the meadow
          q.y.addAssign(smoothstep(0.2, 1.4, iB.w).mul(0.58).mul(iA.w));
        }
        return q.add(iA.xyz);
      })();
      const vc = varying(aCol), tint = varying(iB.y), burn = varying(iB.z), baseY = varying(iA.y), P = positionWorld;
      const distFade = smoothstep(85, 6, P.distance(cameraPosition));
      if (leafy) {
        const autumn = smoothstep(0.87, 1, tint).mul(vc.a);
        let col = mix(vc.rgb.mul(tint.mul(0.46).add(0.74)), vec3(0.36, 0.15, 0.032).mul(vc.g.mul(5.2)), autumn.mul(0.85));
        // Subtle emerald moss creeping up lower bark trunks
        const barkH = texture(noise, P.xz.mul(2.1).add(P.y.mul(0.5))).r;
        const barkMoss = vc.a.oneMinus().mul(smoothstep(2.4, 0.4, P.y.sub(baseY))).mul(smoothstep(0.44, 0.72, texture(noise, P.xz.mul(0.8).add(P.y.mul(0.5))).r));
        col = mix(col, vec3(0.075, 0.118, 0.032), barkMoss.mul(0.55));
        // Textured charcoal bark & foliage instead of flat pitch-black silhouette
        const charCol = mix(vec3(0.09, 0.074, 0.06), vec3(0.105, 0.088, 0.072), vc.a).mul(barkH.mul(0.48).add(0.72));
        col = mix(col, charCol, burn.mul(0.9));
        m.colorNode = col; m.roughnessNode = mix(float(0.93), float(0.76), vc.a);
        m.normalNode = screenBump(barkH, float(0.022).mul(vc.a.oneMinus()), distFade);
        const v = P.sub(cameraPosition).normalize();
        const sss = col.mul(sky.u.sun).mul(vc.a).mul(pow(saturate(dot(v, sky.u.dir)), 4).mul(0.62).add(0.025));
        // Warm smoldering orange-red ember cracks along burning/charred logs
        const emberPulse = sin(time.mul(3.1).add(P.x.mul(1.7)).add(P.z.mul(1.3))).mul(0.22).add(0.92);
        const embers = vec3(2.4, 0.52, 0.06)
          .mul(smoothstep(0.42, 0.72, barkH))
          .mul(burn)
          .mul(smoothstep(1.0, 0.15, burn).add(0.32))
          .mul(emberPulse);
        m.emissiveNode = sss.add(embers);
      } else {
        const nn = texture(noise, P.xz.mul(0.34).add(P.y.mul(0.28))).r;
        const micro = texture(noise, P.xz.mul(2.2).sub(P.y.mul(1.7))).g;
        const moss = smoothstep(0.52, 0.92, normalLocal.y.add(nn.mul(0.32))).mul(smoothstep(0.34, 0.66, texture(noise, P.xz.mul(0.09)).r));
        const lichen = smoothstep(0.64, 0.88, micro).mul(smoothstep(0.35, 0.75, normalLocal.y)).mul(moss.oneMinus());
        const wet = smoothstep(0.38, -0.15, P.y);
        let rCol = vc.rgb.mul(nn.mul(0.92).add(micro.mul(0.32)).add(0.36)).mul(tint.mul(0.35).add(0.85));
        rCol = mix(rCol, vec3(0.36, 0.38, 0.28), lichen.mul(0.35));
        rCol = mix(rCol, vec3(0.055, 0.145, 0.025), moss.mul(0.84));
        m.colorNode = rCol.mul(wet.mul(-0.52).add(1));
        m.roughnessNode = mix(mix(float(0.9), float(0.62), smoothstep(0.45, 0.85, nn)), float(0.22), wet);
        m.normalNode = screenBump(nn.mul(0.6).add(micro.mul(0.4)), float(0.032), distFade);
      }
      return m;
    };
    // Crisp bark & fresh snapped heartwood instanced material for toppled tree stumps
    const stumpMat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }); stumpMat.name = 'stump';
    stumpMat.positionNode = Fn(() => {
      const p = positionLocal, n = normalLocal.toVar(), c = cos(iB.x), s = sin(iB.x);
      const q = vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s))).mul(iA.w);
      normalLocal.assign(vec3(n.x.mul(c).add(n.z.mul(s)), n.y, n.z.mul(c).sub(n.x.mul(s))).normalize());
      return q.add(iA.xyz);
    })();
    const sVc = varying(aCol), sTint = varying(iB.y), sBurn = varying(iB.z), sBaseY = varying(iA.y), sP = positionWorld;
    const sFade = smoothstep(85, 6, sP.distance(cameraPosition));
    const sBarkH = texture(noise, sP.xz.mul(2.4).add(sP.y.mul(0.55))).r;
    const sGrain = texture(noise, sP.xz.mul(5.8).sub(sP.y.mul(1.2))).g;
    let sCol = sVc.rgb.mul(sTint.mul(0.26).add(0.86)).mul(mix(sBarkH.mul(0.38).add(0.76), sGrain.mul(0.2).add(0.9), sVc.a));
    const sMoss = sVc.a.oneMinus().mul(smoothstep(0.52, 0.06, sP.y.sub(sBaseY))).mul(smoothstep(0.46, 0.74, sBarkH));
    sCol = mix(sCol, vec3(0.075, 0.118, 0.032), sMoss.mul(0.55));
    const sChar = vec3(0.09, 0.074, 0.06).mul(sBarkH.mul(0.48).add(0.72));
    sCol = mix(sCol, sChar, sBurn.mul(0.9));
    stumpMat.colorNode = sCol;
    stumpMat.roughnessNode = mix(float(0.94), float(0.8), sVc.a);
    stumpMat.metalnessNode = float(0);
    stumpMat.normalNode = screenBump(sBarkH.mul(0.75).add(sGrain.mul(0.25)), mix(float(0.028), float(0.01), sVc.a), sFade);
    const sPulse = sin(time.mul(3.1).add(sP.x.mul(1.7)).add(sP.z.mul(1.3))).mul(0.22).add(0.92);
    stumpMat.emissiveNode = vec3(2.4, 0.52, 0.06).mul(smoothstep(0.42, 0.72, sBarkH)).mul(sBurn).mul(smoothstep(1.0, 0.15, sBurn).add(0.32)).mul(sPulse);

    const tm = make(true), rm = make(false), mesh = (g, m) => { const o = { base: g, cap: 0, n: 0, mesh: new THREE.Mesh(undefined, m) }; o.mesh.castShadow = o.mesh.receiveShadow = true; o.mesh.frustumCulled = false; this.grow(o, 256); scene.add(o.mesh); return o; };
    this.trees = [0, 1, 2, 3].map((k) => [mesh(treeGeo(k, 0), tm), mesh(treeGeo(k, 1), tm)]);
    this.rocks = [0, 1, 2].map((k) => mesh(rockGeo(k * 17 + 3, 3), rm));
    this.stumps = mesh(stumpGeo(), stumpMat);

    // Photorealistic Weathered Ancient Stone Masonry PBR (bridge & Roman valley ruins)
    this.bridgeMat = new THREE.MeshStandardNodeMaterial(); this.bridgeMat.name = 'bridge';
    const bp = positionWorld;
    const bn = texture(noise, bp.xz.mul(0.3).add(bp.y.mul(0.4))).r;
    const bMicro = texture(noise, bp.xz.mul(2.1).sub(bp.y.mul(1.8))).g;
    // Recessed staggered ashlar stone courses + rainwater drip streaks + hillside & river moss
    const mortarY = smoothstep(0.04, 0.13, sin(bp.y.mul(7.2)).abs());
    const mortarH = smoothstep(0.035, 0.11, sin(bp.x.add(bp.z).mul(2.35).add(sin(bp.y.mul(3.6)).sign().mul(1.57))).abs());
    const mortar = mortarY.mul(mortarH);
    const streak = smoothstep(0.38, 0.72, texture(noise, vec2(bp.x.add(bp.z).mul(0.55), bp.y.mul(0.12))).r).mul(0.24);
    const bWet = smoothstep(0.62, -0.35, bp.y);
    const topMoss = smoothstep(0.56, 0.9, normalLocal.y).mul(smoothstep(0.45, 0.76, bn)).mul(0.5);
    const bMoss = max(smoothstep(0.48, 0.78, bn).mul(smoothstep(2.6, 0.25, bp.y)).mul(0.55), topMoss);
    const roadWet = smoothstep(0.58, 0.82, bn).mul(smoothstep(2.8, 3.4, bp.y)).mul(smoothstep(4.6, 3.7, bp.y)).mul(0.45);
    let bCol = attribute('color', 'vec3').mul(bn.mul(0.7).add(bMicro.mul(0.3)).add(0.48)).mul(mortar.mul(0.34).add(0.66)).mul(streak.oneMinus());
    bCol = mix(bCol, vec3(0.075, 0.125, 0.03), bMoss);
    bCol = bCol.mul(bWet.mul(-0.48).add(1)).mul(roadWet.mul(-0.22).add(1));
    this.bridgeMat.colorNode = bCol;
    this.bridgeMat.roughnessNode = mix(mix(float(0.88).sub(bMicro.mul(0.18)), float(0.34), roadWet), float(0.24), bWet);
    this.bridgeMat.normalNode = screenBump(bn.mul(0.4).add(bMicro.mul(0.38)).add(mortar.mul(0.38)), float(0.03), smoothstep(105, 8, bp.distance(cameraPosition)));

    // Weathered Oak Timber PBR for camp palisade stakes, cross-beams & banner poles
    this.woodMat = new THREE.MeshStandardNodeMaterial(); this.woodMat.name = 'landmarkWood';
    const wp = positionWorld;
    const wGrain = texture(noise, vec2(wp.x.add(wp.z).mul(2.4), wp.y.mul(0.42))).r;
    const wFine = texture(noise, vec2(wp.x.sub(wp.z).mul(5.2), wp.y.mul(1.1))).g;
    let wCol = attribute('color', 'vec3').mul(wGrain.mul(0.52).add(wFine.mul(0.22)).add(0.62));
    const wMoss = smoothstep(0.52, 0.88, normalLocal.y).mul(smoothstep(0.5, 0.8, wGrain)).mul(0.32);
    wCol = mix(wCol, vec3(0.075, 0.12, 0.03), wMoss);
    this.woodMat.colorNode = wCol;
    this.woodMat.roughnessNode = float(0.88).sub(wFine.mul(0.12));
    this.woodMat.metalnessNode = float(0);
    this.woodMat.normalNode = screenBump(wGrain.mul(0.65).add(wFine.mul(0.35)), float(0.025), smoothstep(95, 6, wp.distance(cameraPosition)));

    // Wind-rippling weathered Roman crimson & gold camp banners
    this.bannerMat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }); this.bannerMat.name = 'landmarkBanner';
    this.bannerMat.positionNode = Fn(() => {
      const p = positionLocal.toVar(), wv = attribute('aWave', 'float');
      const ph = time.mul(3.6).add(p.x.mul(0.32)).add(p.z.mul(0.32)).sub(wv.mul(3.8));
      const fl = sin(ph).mul(0.22).add(sin(ph.mul(2.15).add(1.2)).mul(0.075)).mul(wv).mul(wv);
      p.x.addAssign(fl.mul(0.75));
      p.z.addAssign(fl);
      p.y.addAssign(cos(ph.mul(0.9)).mul(0.06).mul(wv));
      return p;
    })();
    const cp = positionWorld;
    const clothN = texture(noise, cp.xz.mul(2.8).add(cp.y.mul(2.4))).r;
    const clothCol = attribute('color', 'vec3').mul(clothN.mul(0.24).add(0.86));
    this.bannerMat.colorNode = clothCol;
    this.bannerMat.roughnessNode = float(0.84);
    this.bannerMat.metalnessNode = float(0);
    const bv = cp.sub(cameraPosition).normalize();
    this.bannerMat.emissiveNode = clothCol.mul(sky.u.sun).mul(pow(saturate(dot(bv, sky.u.dir)), 3).mul(0.28));

    this.dirty = true; this.last = new THREE.Vector3(1e9, 0, 0); this.buildBridge(); this.buildLandmarks(); void normalView; void positionViewDirection;
  }
  grow(o, need) { let cap = Math.max(256, o.cap); while (cap < need) cap *= 2; if (cap === o.cap) return; const g = new THREE.InstancedBufferGeometry(); g.index = o.base.index; for (const n in o.base.attributes) g.setAttribute(n, o.base.attributes[n]); o.arr = new Float32Array(cap * 8); o.ib = new THREE.InstancedInterleavedBuffer(o.arr, 8, 1); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(o.ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(o.ib, 4, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); o.mesh.geometry = g; o.cap = cap; }
  put(o, x, y, z, s, yaw, tint, burn, fall = 0) { const a = o.arr, q = o.n++ * 8; a[q] = x; a[q + 1] = y; a[q + 2] = z; a[q + 3] = s; a[q + 4] = yaw; a[q + 5] = tint; a[q + 6] = burn; a[q + 7] = fall; }
  update(camera, dt, quality) {
    // Animate collapsing or shuddering destructible landmarks every frame
    for (const L of this.landmarks) {
      if (L.collapsed && L.collapseT > 0 && L.collapseT < 1) {
        L.collapseT = Math.min(1, L.collapseT + dt / 0.65);
        const u = L.collapseT;
        const fall = u * u;
        const shake = (1 - u) * 0.15;
        L.intact.position.set(
          Math.sin(u * 48 + L.id * 3.1) * shake,
          -fall * L.sinkDist,
          Math.cos(u * 41 + L.id * 5.7) * shake,
        );
        L.intact.rotation.set(
          L.tiltX * (0.06 + fall * 0.34) + Math.sin(u * 34) * 0.024 * (1 - u),
          (L.id % 2 ? 1 : -1) * fall * 0.14,
          L.tiltZ * (0.06 + fall * 0.34) + Math.cos(u * 29) * 0.024 * (1 - u),
        );
        if (L.collapseT >= 1) {
          L.intact.visible = false;
          L.intact.position.set(0, -L.sinkDist, 0);
        }
      } else if (!L.collapsed && L.shakeT > 0) {
        L.shakeT = Math.max(0, L.shakeT - dt);
        const s = L.shakeT / 0.24;
        const dmg = L.hpFrac < 0.7 ? (0.7 - L.hpFrac) / 0.7 : 0;
        L.intact.position.set(
          Math.sin(L.shakeT * 75 + L.id * 2.3) * 0.08 * s,
          -dmg * 0.14,
          Math.cos(L.shakeT * 68 + L.id * 4.1) * 0.08 * s,
        );
        L.intact.rotation.set(
          L.tiltX * dmg * 0.055 + Math.sin(L.shakeT * 62) * 0.015 * s,
          (L.id % 2 ? 1 : -1) * dmg * 0.025,
          L.tiltZ * dmg * 0.055 + Math.cos(L.shakeT * 57) * 0.015 * s,
        );
      }
    }

    for (const [i, b] of this.burn) if (b.t < 1) { b.t = Math.min(1, b.t + dt / 6); this.dirty = true; void i; }
    for (const [i, f] of this.fallen) {
      if (f.t < f.dur) {
        f.t = Math.min(f.dur, f.t + dt);
        const u = f.t / f.dur;
        if (u < 0.82) {
          const k = u / 0.82;
          f.angle = f.target * k * k;
        } else {
          const bu = (u - 0.82) / 0.18;
          f.angle = f.target - Math.sin(bu * Math.PI) * (1 - bu * 0.35) * f.bounce;
        }
        this.dirty = true;
      } else {
        f.angle = f.target;
      }
      void i;
    }
    if (!this.dirty && this.last.distanceToSquared(camera.position) < 64) return;
    this.dirty = false; this.last.copy(camera.position); const w = this.w, all = [...this.trees.flat(), ...this.rocks, this.stumps]; for (const o of all) o.n = 0;
    for (const k of this.trees) for (const o of k) this.grow(o, w.treeX.length + 1); for (const o of this.rocks) this.grow(o, w.rockX.length + 1); this.grow(this.stumps, this.fallen.size + 1);
    const R = quality.tree ** 2;
    for (let i = 0; i < w.treeX.length; i++) {
      const b = this.burn.get(i), f = this.fallen.get(i);
      if (!w.treeOn[i] && !b && !f) continue;
      const x = w.treeX[i], z = w.treeZ[i], y = w.h(x, z), s = w.treeS[i];
      const d = (x - camera.position.x) ** 2 + (z - camera.position.z) ** 2 + (y - camera.position.y) ** 2;
      const yaw = f ? f.yaw : i * 2.4;
      const fall = f ? f.angle : 0;
      const yOff = f ? -0.06 + Math.sin(fall) * 0.16 * s : -0.1;
      this.put(this.trees[w.treeK[i]][d < R ? 0 : 1], x, y + yOff, z, s, yaw, (i * 0.618) % 1, b ? b.t : 0, fall);
    }
    for (const [i, f] of this.fallen) {
      if (i < 0 || i >= w.treeX.length) continue;
      const x = w.treeX[i], z = w.treeZ[i], y = w.h(x, z), s = w.treeS[i];
      const b = this.burn.get(i);
      this.put(this.stumps, x, y - 0.1, z, s, f.yaw, (i * 0.618) % 1, b ? b.t : 0, 0);
    }
    for (let i = 0; i < w.rockX.length; i++) if (w.rockOn[i]) this.put(this.rocks[i % 3], w.rockX[i], w.h(w.rockX[i], w.rockZ[i]) + w.rockS[i] * 0.12, w.rockZ[i], w.rockS[i], i * 1.7, (i * 0.618) % 1, 0, 0);
    for (const o of all) { o.mesh.visible = o.n > 0; o.mesh.geometry.instanceCount = o.n; if (o.n > 0) { o.ib.clearUpdateRanges(); o.ib.addUpdateRange(0, o.n * 8); o.ib.needsUpdate = true; } }
  }
  ignite(i) { this.burn.set(i, { t: 0 }); this.dirty = true; }
  topple(i, dirX = 0, dirZ = 0) {
    if (i < 0 || i >= this.w.treeX.length || this.fallen.has(i)) return;
    this.w.treeOn[i] = 0;
    let dx = Number(dirX) || 0, dz = Number(dirZ) || 0;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) {
      const a = (i * 2.39996 + 0.7) % 6.283185;
      dx = Math.cos(a); dz = Math.sin(a);
    } else {
      dx /= len; dz /= len;
    }
    const x = this.w.treeX[i], z = this.w.treeZ[i];
    const y0 = this.w.h(x, z), y1 = this.w.h(x + dx * 4.5, z + dz * 4.5);
    const slopeTilt = Math.atan2(y0 - y1, 4.5);
    const target = Math.max(1.22, Math.min(1.66, 1.46 + slopeTilt * 0.72));
    this.fallen.set(i, {
      dirX: dx,
      dirZ: dz,
      yaw: Math.atan2(dx, dz),
      t: 0,
      dur: 0.95 + (i % 5) * 0.08,
      bounce: 0.085 + (i % 3) * 0.015,
      target,
      angle: 0,
    });
    this.dirty = true;
  }
  clearTopples() { this.fallen.clear(); this.dirty = true; }
  buildBridge() {
    if (this.bridge) { this.scene.remove(this.bridge); this.bridge.geometry.dispose(); this.bridge = null; }
    const b = this.w.bridge;
    if (!b) return;
    const P = [], C = [], I = [], rnd = mulberry(5), A = rgb('#978770');
    const pushGeo = (g, k = 1) => {
      const o = P.length / 3, p = g.attributes.position, sh = (0.76 + rnd() * 0.42) * k;
      for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); C.push(A[0] * sh, A[1] * sh, A[2] * sh); }
      if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o);
      else for (let i = 0; i < p.count; i++) I.push(i + o);
    };
    const box = (x, y, z, sx, sy, sz, ry = 0, rx = 0, k = 1) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); pushGeo(g, k); };
    const n = 42, top = (z) => b.base + b.rise * (1 - (z / b.half) ** 2) + 0.12;
    for (let i = 0; i < n; i++) {
      const z = (i + 0.5) / n * b.half * 2 - b.half, dz = b.half * 2 / n, a = Math.atan(-2 * b.rise * z / (b.half * b.half)), y = top(z);
      for (let q = 0; q < 6; q++) box(b.x - b.w + b.w * 2 * (q + 0.5) / 6, y - 0.3 - rnd() * 0.025, b.z + z, b.w / 3 - 0.02, 0.6, dz * 0.985, 0, -a, 0.92);
      for (const s of [-1, 1]) {
        box(b.x + s * (b.w - 0.25), y + 0.06, b.z + z, 0.32, 0.14, dz * 0.97, 0, -a, 1.05);
        box(b.x + s * (b.w + 0.12), y + 0.24, b.z + z, 0.46, 1.38, dz * 0.975, 0, -a);
        if (i % 2 === 0) {
          box(b.x + s * (b.w + 0.12), y + 0.98, b.z + z, 0.58, 0.16, dz * 1.92, 0, -a, 1.12);
          box(b.x + s * (b.w + 0.12), y + 1.09, b.z + z, 0.46, 0.08, dz * 1.86, 0, -a, 1.18);
        }
      }
    }
    const sh = new THREE.Shape(), R = 4.9, sy = 0.92, spring = -1.4; sh.moveTo(-b.half, -3.8);
    for (const c of [-6.2, 6.2]) { sh.lineTo(c - R, -3.8); for (let q = 0; q <= 28; q++) { const t = Math.PI * (1 - q / 28); sh.lineTo(c + Math.cos(t) * R, spring + Math.sin(t) * R * sy); } sh.lineTo(c + R, -3.8); }
    sh.lineTo(b.half, -3.8); for (let q = 0; q <= 32; q++) { const z = b.half * (1 - q / 16); sh.lineTo(z, top(z) - 0.42); }
    const body = new THREE.ExtrudeGeometry(sh, { depth: b.w * 2 - 0.1, bevelEnabled: false, curveSegments: 1 }); body.translate(0, 0, -b.w + 0.05); body.rotateY(-Math.PI / 2); body.translate(b.x, 0, b.z); pushGeo(body, 0.93);
    for (const s of [-1, 1]) for (const c of [-6.2, 6.2]) for (let q = 0; q < 21; q++) {
      const t = Math.PI * (q + 0.5) / 21, key = q === 10 ? 1.4 : 1, r = R + 0.3 * key;
      box(b.x + s * (b.w + 0.03), spring + Math.sin(t) * r * sy, b.z + c + Math.cos(t) * r, 0.38 * key, 0.64 * key, Math.PI * R / 21 - 0.04, 0, Math.PI / 2 - t, 1.12);
    }
    for (const c of [-12.6, 0, 12.6]) {
      box(b.x, -1.2, b.z + c, b.w * 2, 5.2, 2.35, 0, 0, 0.8);
      for (const s of [-1, 1]) {
        box(b.x + s * (b.w + 0.52), -1.1, b.z + c, 1.65, 4.6, 1.55, Math.PI / 4);
        const cap = new THREE.ConeGeometry(1.18, 0.85, 4); cap.rotateY(Math.PI / 4); cap.translate(b.x + s * (b.w + 0.52), 1.62, b.z + c); pushGeo(cap, 1.1);
      }
    }
    for (const e of [-1, 1]) for (const s of [-1, 1]) {
      box(b.x + s * (b.w + 0.2), b.base + 0.9, b.z + e * (b.half + 0.3), 1.04, 2.24, 1.04);
      box(b.x + s * (b.w + 0.2), b.base + 2.12, b.z + e * (b.half + 0.3), 1.28, 0.22, 1.28, 0, 0, 1.14);
      const finial = new THREE.ConeGeometry(0.76, 0.34, 4); finial.rotateY(Math.PI / 4); finial.translate(b.x + s * (b.w + 0.2), b.base + 2.4, b.z + e * (b.half + 0.3)); pushGeo(finial, 1.18);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals(); this.bridge = new THREE.Mesh(f, this.bridgeMat); this.bridge.castShadow = this.bridge.receiveShadow = true; this.scene.add(this.bridge);
  }

  buildLandmarks() {
    if (!this.landmarkRoot) {
      this.landmarkRoot = new THREE.Group();
      this.scene.add(this.landmarkRoot);
    }
    if (this.landmarks) {
      for (const L of this.landmarks) {
        for (const grp of [L.intact, L.rubble]) {
          grp.traverse((ch) => { if (ch.isMesh && ch.geometry) ch.geometry.dispose(); });
        }
        this.landmarkRoot.remove(L.pivot);
      }
      this.landmarks.length = 0;
    }
    const list = this.w.landmarks;
    if (!list || !list.length) return;

    const rnd = mulberry((this.w.seed || 7) * 131 + 19);

    const STONE_WARM = rgb('#9e8f77');
    const STONE_GRANITE = rgb('#79766f');
    const STONE_DARK = rgb('#161412');
    const OAK = rgb('#5b3e24');
    const OAK_PALE = rgb('#8a6842');
    const GOLD = rgb('#c99a32');
    const CRIMSON = rgb('#8c1914');

    const push = (buf, geo, col, k = 1, jitter = 0.24) => {
      const o = buf.P.length / 3, p = geo.attributes.position, n = geo.attributes.normal;
      const sh = (1 - jitter * 0.5 + rnd() * jitter) * k;
      for (let i = 0; i < p.count; i++) {
        buf.P.push(p.getX(i), p.getY(i), p.getZ(i));
        buf.N.push(n.getX(i), n.getY(i), n.getZ(i));
        buf.C.push(col[0] * sh, col[1] * sh, col[2] * sh);
      }
      if (geo.index) for (let i = 0; i < geo.index.count; i++) buf.I.push(geo.index.getX(i) + o);
      else for (let i = 0; i < p.count; i++) buf.I.push(i + o);
      geo.dispose();
    };

    const emitToGroup = (group, buf, mat, withWave = false) => {
      if (!buf.P.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(buf.P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.N, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(buf.C, 3));
      if (withWave) g.setAttribute('aWave', new THREE.Float32BufferAttribute(buf.W, 1));
      g.setIndex(buf.I);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    };

    const SINK_MAP = { arch: 8.6, tower: 9.8, stones: 7.2, wall: 3.9, camp: 8.2 };

    for (const lm of list) {
      const stone = { P: [], N: [], C: [], I: [] };
      const wood = { P: [], N: [], C: [], I: [] };
      const banner = { P: [], N: [], C: [], W: [], I: [] };
      const rStone = { P: [], N: [], C: [], I: [] };
      const rWood = { P: [], N: [], C: [], I: [] };
      const rBanner = { P: [], N: [], C: [], W: [], I: [] };

      const baseY = this.w.h(lm.x, lm.z);
      const pivot = new THREE.Group();
      pivot.position.set(lm.x, baseY, lm.z);
      this.landmarkRoot.add(pivot);

      const intact = new THREE.Group();
      const rubble = new THREE.Group();
      rubble.visible = false;
      pivot.add(intact, rubble);

      const cy = Math.cos(lm.yaw), sy = Math.sin(lm.yaw), sc = lm.scale || 1;
      const wx = (lx, lz) => lm.x + (lx * cy + lz * sy) * sc;
      const wz = (lx, lz) => lm.z + (-lx * sy + lz * cy) * sc;
      const gh = (lx, lz) => this.w.h(wx(lx, lz), wz(lx, lz));

      // Place geometry in pivot-local coordinates so world position is exact and intact pivots cleanly around (lm.x, baseY, lm.z)
      const place = (buf, geo, lx, wy, lz, rx = 0, ry = 0, rz = 0, col = STONE_WARM, k = 1, jitter = 0.24) => {
        if (sc !== 1) geo.scale(sc, sc, sc);
        if (rx) geo.rotateX(rx);
        if (rz) geo.rotateZ(rz);
        if (ry) geo.rotateY(ry);
        if (lm.yaw) geo.rotateY(lm.yaw);
        geo.translate(wx(lx, lz) - lm.x, wy - baseY, wz(lx, lz) - lm.z);
        push(buf, geo, col, k, jitter);
      };

      const box = (buf, lx, wy, lz, sx, sy2, sz, rx = 0, ry = 0, rz = 0, col = STONE_WARM, k = 1, jitter = 0.24) => {
        place(buf, new THREE.BoxGeometry(sx, sy2, sz), lx, wy, lz, rx, ry, rz, col, k, jitter);
      };

      const cyl = (buf, lx, wy, lz, rt, rb, h, seg = 12, rx = 0, ry = 0, rz = 0, col = STONE_WARM, k = 1, jitter = 0.2) => {
        place(buf, new THREE.CylinderGeometry(rt, rb, h, seg), lx, wy, lz, rx, ry, rz, col, k, jitter);
      };

      const cone = (buf, lx, wy, lz, r, h, seg = 8, rx = 0, ry = 0, rz = 0, col = STONE_WARM, k = 1, jitter = 0.2) => {
        place(buf, new THREE.ConeGeometry(r, h, seg), lx, wy, lz, rx, ry, rz, col, k, jitter);
      };

      const addBannerQuadTo = (buf, p0, p1, p2, p3, w0, w1, col) => {
        const o = buf.P.length / 3;
        const pts = [p0, p1, p2, p3];
        const ws = [w0, w1, w1, w0];
        const wp0 = [wx(p0[0], p0[2]), p0[1], wz(p0[0], p0[2])];
        const wp1 = [wx(p1[0], p1[2]), p1[1], wz(p1[0], p1[2])];
        const wp3 = [wx(p3[0], p3[2]), p3[1], wz(p3[0], p3[2])];
        const ex = wp1[0] - wp0[0], ey = wp1[1] - wp0[1], ez = wp1[2] - wp0[2];
        const fx = wp3[0] - wp0[0], fy = wp3[1] - wp0[1], fz = wp3[2] - wp0[2];
        let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
        const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        for (let q = 0; q < 4; q++) {
          buf.P.push(wx(pts[q][0], pts[q][2]) - lm.x, pts[q][1] - baseY, wz(pts[q][0], pts[q][2]) - lm.z);
          buf.N.push(nx, ny, nz);
          buf.C.push(col[0], col[1], col[2]);
          buf.W.push(ws[q]);
        }
        buf.I.push(o, o + 1, o + 2, o, o + 2, o + 3);
      };

      if (lm.kind === 'arch') {
        // Weathered Roman Triumphal / Aqueduct Stone Archway + flanking ruined columns
        const yL = gh(-4.2, 0), yR = gh(4.2, 0);
        const footY = Math.min(yL, yR) - 1.3;
        const springY = Math.max(yL, yR) + 4.35;
        const pierH = springY - footY;

        // Twin stepped plinths, fluted ashlar piers & carved impost capitals
        for (const s of [-1, 1]) {
          const px = s * 4.2, gy = s < 0 ? yL : yR;
          const baseTop = gy + 0.52, baseH = baseTop - footY;
          box(stone, px, footY + baseH * 0.5, 0, 2.55, baseH, 2.35, 0, 0, 0, STONE_WARM, 0.86);
          box(stone, px, gy + 0.82, 0, 2.2, 0.62, 2.02, 0, 0, 0, STONE_WARM, 0.96);
          box(stone, px, gy + 1.24, 0, 1.94, 0.24, 1.78, 0, 0, 0, STONE_WARM, 1.05);
          box(stone, px, footY + pierH * 0.5, 0, 1.68, pierH, 1.56, 0, 0, 0, STONE_WARM, 1.0);
          for (const fz of [-0.78, 0.78]) for (const fx of [-0.46, 0, 0.46]) {
            const flH = Math.max(1.2, springY - (gy + 1.34));
            box(stone, px + fx, gy + 1.34 + flH * 0.5, fz, 0.22, flH, 0.14, 0, 0, 0, STONE_WARM, 1.08);
          }
          box(stone, px, springY + 0.14, 0, 2.08, 0.28, 1.92, 0, 0, 0, STONE_WARM, 1.12);
          box(stone, px, springY + 0.38, 0, 2.26, 0.2, 2.08, 0, 0, 0, STONE_WARM, 1.16);
        }

        // Curved stone voussoir arch spanning from lx = -4.2 to +4.2
        const archCY = springY + 0.42, R = 3.72, segs = 17;
        for (let q = 0; q < segs; q++) {
          const theta = Math.PI * (q + 0.5) / segs;
          const isKey = q === 8;
          const rad = R + (isKey ? 0.12 : 0);
          const vx = Math.cos(theta) * rad, vy = archCY + Math.sin(theta) * rad;
          const bw = Math.PI * (R + 0.35) / segs * (isKey ? 1.16 : 0.98);
          const bh = isKey ? 1.18 : 0.94;
          const bd = isKey ? 1.72 : 1.52;
          box(stone, vx, vy, 0, bw, bh, bd, 0, 0, theta - Math.PI / 2, STONE_WARM, isKey ? 1.16 : 1.04);
        }

        // Spandrel masonry shoulders & broken weathered cornice entablature
        const entY = archCY + R + 0.58;
        for (const s of [-1, 1]) {
          const spH = entY - (springY + 0.48);
          box(stone, s * 4.45, springY + 0.48 + spH * 0.5, 0, 1.25, spH, 1.44, 0, 0, 0, STONE_WARM, 0.95);
          box(stone, s * 3.15, entY - 0.85, 0, 1.65, 1.55, 1.4, 0, 0, 0, STONE_WARM, 0.93);
          box(stone, s * 1.85, entY - 0.42, 0, 1.45, 0.78, 1.38, 0, 0, 0, STONE_WARM, 0.96);
        }
        const corniceBlocks = [
          [-4.55, 0.25, 1.65, 0.48, 1.85, 1.08],
          [-2.75, 0.28, 2.0, 0.54, 1.85, 1.05],
          [-0.55, 0.3, 2.4, 0.56, 1.88, 1.1],
          [1.85, 0.22, 2.1, 0.44, 1.82, 1.02],
          [3.75, 0.1, 1.45, 0.26, 1.65, 0.94],
          [-3.8, 0.76, 2.8, 0.52, 1.55, 1.12],
          [-0.9, 0.78, 2.6, 0.56, 1.55, 1.14],
          [1.55, 0.62, 1.35, 0.32, 1.48, 1.0],
        ];
        for (const [cx, dy, sx, sy2, sz, shade] of corniceBlocks) {
          box(stone, cx, entY + dy, 0, sx, sy2, sz, 0, 0, (rnd() - 0.5) * 0.03, STONE_WARM, shade);
        }

        // Flanking intact left column & broken right column
        const gyCL = gh(-8.8, 0.4);
        box(stone, -8.8, gyCL - 0.25, 0.4, 1.58, 1.65, 1.58, 0, 0, 0, STONE_WARM, 0.9);
        box(stone, -8.8, gyCL + 0.72, 0.4, 1.28, 0.32, 1.28, 0, 0, 0, STONE_WARM, 1.04);
        cyl(stone, -8.8, gyCL + 3.4, 0.4, 0.46, 0.53, 5.1, 12, 0, 0, 0, STONE_WARM, 1.06);
        box(stone, -8.8, gyCL + 6.08, 0.4, 1.26, 0.34, 1.26, 0, 0.05, 0, STONE_WARM, 1.14);

        const gyCR = gh(8.8, -0.3);
        box(stone, 8.8, gyCR - 0.25, -0.3, 1.56, 1.65, 1.56, 0, 0, 0, STONE_WARM, 0.9);
        box(stone, 8.8, gyCR + 0.7, -0.3, 1.26, 0.3, 1.26, 0, 0, 0, STONE_WARM, 1.02);
        cyl(stone, 8.8, gyCR + 2.05, -0.3, 0.49, 0.53, 2.45, 12, 0, 0, 0, STONE_WARM, 1.04);
        box(stone, 8.68, gyCR + 3.36, -0.36, 0.62, 0.36, 0.58, 0.22, 0.4, -0.28, STONE_WARM, 0.96);

        const gyDrum = gh(10.55, 1.25);
        cyl(stone, 10.55, gyDrum + 0.28, 1.25, 0.46, 0.49, 2.35, 12, Math.PI / 2, 0.48, 0.06, STONE_WARM, 1.02);

        const baseRubble = [[-6.5, 1.4, 0.9, 0.52, 0.68], [6.2, -1.5, 1.05, 0.48, 0.72], [8.1, 1.65, 0.78, 0.44, 0.65], [-2.1, 1.9, 0.85, 0.38, 0.62]];
        for (const [rx, rz, sx, sy2, sz] of baseRubble) {
          box(stone, rx, gh(rx, rz) + sy2 * 0.28, rz, sx, sy2, sz, (rnd() - 0.5) * 0.24, rnd() * 3.14, (rnd() - 0.5) * 0.22, STONE_WARM, 0.92);
        }

        // ---- Collapsed Arch Rubble Pile ----
        // Jagged shattered pier & column footing stumps embedded in terrain
        for (const [px, pz, w, d, h] of [[-4.2, 0, 2.45, 2.25, 1.25], [4.2, 0, 2.4, 2.2, 1.05], [-8.8, 0.4, 1.5, 1.5, 0.85], [8.8, -0.3, 1.48, 1.48, 0.75]]) {
          const gy = gh(px, pz);
          box(rStone, px, gy - 0.35 + h * 0.5, pz, w, h + 0.7, d, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.08, STONE_WARM, 0.84);
        }
        // Shattered fallen column drums
        for (const [dx, dz, len, ry] of [[-7.2, 1.8, 2.4, 0.65], [-9.6, -1.7, 2.0, -0.45], [9.8, 1.3, 2.35, 0.48], [6.8, -1.5, 1.6, 1.15]]) {
          cyl(rStone, dx, gh(dx, dz) + 0.28, dz, 0.46, 0.51, len, 10, Math.PI / 2, ry, (rnd() - 0.5) * 0.14, STONE_WARM, 0.96);
        }
        // Cracked fallen lintels & arch voussoir slabs
        for (const [lx, lz, sx, sy2, sz, rx, ry, rz] of [
          [-1.5, 0.6, 2.8, 0.72, 1.65, 0.18, 0.25, -0.22],
          [1.9, -0.8, 2.5, 0.68, 1.55, -0.22, -0.35, 0.18],
          [-4.8, -1.6, 2.1, 0.58, 1.35, 0.14, 0.6, 0.24],
          [3.6, 1.9, 2.2, 0.62, 1.45, -0.16, -0.5, -0.18],
        ]) {
          box(rStone, lx, gh(lx, lz) + sy2 * 0.34, lz, sx, sy2, sz, rx, ry, rz, STONE_WARM, 0.98);
        }
        // Scattered weathered ashlar blocks across the collapsed footprint
        for (let q = 0; q < 28; q++) {
          const rx = (rnd() - 0.5) * 19.2;
          const rz = (rnd() - 0.5) * 6.8;
          const sx = 0.62 + rnd() * 0.92, sy2 = 0.34 + rnd() * 0.55, sz = 0.52 + rnd() * 0.84;
          box(rStone, rx, gh(rx, rz) + sy2 * 0.26, rz, sx, sy2, sz, (rnd() - 0.5) * 0.48, rnd() * 3.14, (rnd() - 0.5) * 0.48, STONE_WARM, 0.86);
        }
      } else if (lm.kind === 'tower') {
        // Ruined Hilltop Roman Stone Watchtower
        let minY = gh(0, 0), maxY = minY;
        for (let k = 0; k < 8; k++) {
          const a = k / 8 * Math.PI * 2;
          const gy = gh(Math.cos(a) * 3.6, Math.sin(a) * 3.6);
          if (gy < minY) minY = gy;
          if (gy > maxY) maxY = gy;
        }
        const footY = minY - 1.3;
        const plinthTop = maxY + 2.15;
        const plinthH = plinthTop - footY;
        const wallTop = maxY + 8.35;
        const wallH = wallTop - plinthTop;

        cyl(stone, 0, footY + plinthH * 0.5, 0, 3.38, 3.92, plinthH, 12, 0, 0, 0, STONE_WARM, 0.9);
        cyl(stone, 0, plinthTop + 0.12, 0, 3.52, 3.52, 0.28, 12, 0, 0, 0, STONE_WARM, 1.08);
        cyl(stone, 0, wallTop - 1.15, 0, 2.86, 2.86, 0.42, 12, 0, 0, 0, STONE_GRANITE, 0.72);

        const segs = 12, rWall = 3.16, bayW = 1.78, wallT = 0.66;
        for (let k = 0; k < segs; k++) {
          const a = k / segs * Math.PI * 2;
          const bx = Math.sin(a) * rWall, bz = Math.cos(a) * rWall;
          const isDoor = k === 0;
          const isSlit = k === 2 || k === 5 || k === 8 || k === 10;
          const isBreach = k === 3 || k === 4;

          if (isDoor) {
            const doorH = 2.4, upperH = Math.max(1.2, wallH - doorH);
            box(stone, bx - Math.cos(a) * 0.72, plinthTop + doorH * 0.5, bz + Math.sin(a) * 0.72, 0.36, doorH, wallT, 0, a, 0, STONE_WARM, 1.02);
            box(stone, bx + Math.cos(a) * 0.72, plinthTop + doorH * 0.5, bz - Math.sin(a) * 0.72, 0.36, doorH, wallT, 0, a, 0, STONE_WARM, 1.02);
            box(stone, Math.sin(a) * (rWall - 0.32), plinthTop + doorH * 0.5, Math.cos(a) * (rWall - 0.32), 1.18, doorH, 0.14, 0, a, 0, STONE_DARK, 1.0, 0.05);
            box(stone, bx, plinthTop + doorH + 0.24, bz, bayW + 0.12, 0.46, wallT + 0.14, 0, a, 0, STONE_WARM, 1.12);
            box(stone, bx, plinthTop + doorH + upperH * 0.5, bz, bayW, upperH, wallT, 0, a, 0, STONE_WARM, 0.98);
          } else if (isSlit) {
            const slitBot = plinthTop + wallH * 0.32, slitTop = plinthTop + wallH * 0.68;
            const lowH = slitBot - plinthTop, midH = slitTop - slitBot, highH = wallTop - slitTop;
            box(stone, bx, plinthTop + lowH * 0.5, bz, bayW, lowH, wallT, 0, a, 0, STONE_WARM, 0.98);
            box(stone, bx, slitTop + highH * 0.5, bz, bayW, highH, wallT, 0, a, 0, STONE_WARM, 1.0);
            box(stone, bx - Math.cos(a) * 0.52, slitBot + midH * 0.5, bz + Math.sin(a) * 0.52, 0.76, midH, wallT, 0, a, 0, STONE_WARM, 1.02);
            box(stone, bx + Math.cos(a) * 0.52, slitBot + midH * 0.5, bz - Math.sin(a) * 0.52, 0.76, midH, wallT, 0, a, 0, STONE_WARM, 1.02);
            box(stone, Math.sin(a) * (rWall - 0.28), slitBot + midH * 0.5, Math.cos(a) * (rWall - 0.28), 0.52, midH + 0.1, 0.14, 0, a, 0, STONE_DARK, 1.0, 0.05);
          } else if (isBreach) {
            const hBay = wallH * (k === 3 ? 0.66 : 0.78);
            box(stone, bx, plinthTop + hBay * 0.5, bz, bayW, hBay, wallT, 0, a, 0, STONE_WARM, 0.94);
          } else {
            box(stone, bx, plinthTop + wallH * 0.5, bz, bayW, wallH, wallT, 0, a, 0, STONE_WARM, 0.98);
          }

          if (!isBreach) {
            const cx = Math.sin(a) * (rWall + 0.22), cz = Math.cos(a) * (rWall + 0.22);
            box(stone, cx, wallTop - 0.18, cz, 0.44, 0.5, 0.52, 0, a, 0, STONE_WARM, 1.08);
            const parapH = (k === 2 || k === 5) ? 0.58 : 0.92;
            box(stone, Math.sin(a) * (rWall + 0.08), wallTop + parapH * 0.5, Math.cos(a) * (rWall + 0.08), bayW + 0.08, parapH, 0.56, 0, a, 0, STONE_WARM, 1.04);
            if (k % 2 === 0 && k !== 2) {
              const mx = Math.sin(a) * (rWall + 0.08), mz = Math.cos(a) * (rWall + 0.08);
              box(stone, mx, wallTop + parapH + 0.46, mz, 1.08, 0.92, 0.54, 0, a, 0, STONE_WARM, 1.08);
              box(stone, mx, wallTop + parapH + 0.98, mz, 1.2, 0.16, 0.66, 0, a, 0, STONE_WARM, 1.15);
            }
          }
        }

        for (let q = 0; q < 9; q++) {
          const a = q * 0.72 + 1.15, dist = 4.15 + rnd() * 1.9;
          const rx = Math.sin(a) * dist, rz = Math.cos(a) * dist;
          const sx = 0.65 + rnd() * 0.65, sy2 = 0.36 + rnd() * 0.42, sz = 0.55 + rnd() * 0.55;
          box(stone, rx, gh(rx, rz) + sy2 * 0.26, rz, sx, sy2, sz, (rnd() - 0.5) * 0.28, rnd() * 3.14, (rnd() - 0.5) * 0.28, STONE_WARM, 0.88);
        }

        // ---- Collapsed Watchtower Rubble Mound ----
        // Broken jagged circular base plinth stump & central stone fill mound
        const lowPlinthH = (maxY + 0.95) - footY;
        cyl(rStone, 0, footY + lowPlinthH * 0.5, 0, 3.55, 4.05, lowPlinthH, 12, 0, 0, 0, STONE_WARM, 0.84);
        cyl(rStone, 0, maxY + 0.65, 0, 1.8, 3.3, 1.35, 9, 0.06, 0.4, -0.05, STONE_GRANITE, 0.82);
        // Jagged surviving tooth segments around the shattered rim
        for (let k = 0; k < 10; k++) {
          if (k % 3 === 1) continue;
          const a = k / 10 * Math.PI * 2;
          const bx = Math.sin(a) * 3.25, bz = Math.cos(a) * 3.25;
          const sh = 0.85 + rnd() * 1.15;
          box(rStone, bx, gh(bx, bz) + sh * 0.35, bz, 1.55, sh, 0.78, (rnd() - 0.5) * 0.22, a, (rnd() - 0.5) * 0.2, STONE_WARM, 0.92);
        }
        // Fallen cracked parapet slabs & heavy lintels tumbled outward
        for (let q = 0; q < 5; q++) {
          const a = q * 1.25 + 0.4, dist = 2.6 + rnd() * 2.8;
          const rx = Math.sin(a) * dist, rz = Math.cos(a) * dist;
          box(rStone, rx, gh(rx, rz) + 0.34, rz, 1.85 + rnd() * 0.7, 0.54, 1.15 + rnd() * 0.4, (rnd() - 0.5) * 0.4, a + 0.4, (rnd() - 0.5) * 0.4, STONE_WARM, 0.98);
        }
        // 30 tumbled weathered ashlar stone blocks spread across the hilltop
        for (let q = 0; q < 30; q++) {
          const a = rnd() * 6.2832, dist = 0.8 + Math.sqrt(rnd()) * 5.6;
          const rx = Math.sin(a) * dist, rz = Math.cos(a) * dist;
          const sx = 0.55 + rnd() * 0.85, sy2 = 0.34 + rnd() * 0.52, sz = 0.48 + rnd() * 0.78;
          box(rStone, rx, gh(rx, rz) + sy2 * 0.28 + (dist < 2.8 ? 0.45 : 0), rz, sx, sy2, sz, (rnd() - 0.5) * 0.55, rnd() * 3.14, (rnd() - 0.5) * 0.55, STONE_WARM, 0.88);
        }
      } else if (lm.kind === 'stones') {
        // Circle of 6 towering tilted mossy granite monoliths
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2 + 0.3;
          const mx = Math.cos(a) * 6.8, mz = Math.sin(a) * 6.8;
          const gy = gh(mx, mz);
          const h = 4.6 + ((i * 1.37) % 1) * 1.9;
          const embed = 1.15;
          const totH = h + embed;
          const tiltIn = (i % 2 === 0 ? 1 : -1) * (0.05 + (i % 3) * 0.028);
          const tiltSide = ((i % 3) - 1) * 0.045;
          const mono = new THREE.CylinderGeometry(0.56 + (i % 2) * 0.1, 0.78 + (i % 3) * 0.08, totH, 6);
          mono.scale(1.22, 1, 0.72);
          const mYaw = -a + Math.PI / 2;
          place(stone, mono, mx, gy - embed + totH * 0.5, mz, tiltIn, mYaw, tiltSide, STONE_GRANITE, 0.94);

          if (i === 0 || i === 2 || i === 4) {
            const halfH = totH * 0.5;
            const lxOff = -Math.sin(tiltSide) * halfH, lzOff = Math.sin(tiltIn) * halfH;
            const cm = Math.cos(mYaw), sm = Math.sin(mYaw);
            const capX = mx + lxOff * cm + lzOff * sm, capZ = mz - lxOff * sm + lzOff * cm;
            const topY = gy - embed + totH * 0.5 + halfH * Math.cos(tiltIn) * Math.cos(tiltSide) - 0.08;
            box(stone, capX, topY + 0.2, capZ, 2.05, 0.48, 1.36, tiltIn * 0.4, mYaw, tiltSide * 0.4, STONE_GRANITE, 1.06);
          }

          // ---- Collapsed Monolith Stump + Shattered Toppled Shaft ----
          const stumpH = 0.75 + (i % 3) * 0.28;
          const stGeo = new THREE.CylinderGeometry(0.68, 0.84, stumpH + 0.9, 6);
          stGeo.scale(1.2, 1, 0.72);
          place(rStone, stGeo, mx, gy - 0.45 + stumpH * 0.5, mz, (rnd() - 0.5) * 0.18, mYaw, (rnd() - 0.5) * 0.18, STONE_GRANITE, 0.88);
          const fDist = 2.1 + rnd() * 1.4;
          const fx = mx + Math.cos(a + 0.45) * fDist * (i % 2 ? 1 : -0.8);
          const fz = mz + Math.sin(a + 0.45) * fDist * (i % 2 ? 1 : -0.8);
          const shaft = new THREE.CylinderGeometry(0.54, 0.68, 2.8 + rnd() * 1.2, 6);
          shaft.scale(1.15, 1, 0.72);
          place(rStone, shaft, fx, gh(fx, fz) + 0.34, fz, Math.PI / 2 + (rnd() - 0.5) * 0.16, a + 0.6, (rnd() - 0.5) * 0.18, STONE_GRANITE, 0.94);
          if (i === 0 || i === 2 || i === 4) {
            const cx = fx + Math.cos(a) * 1.2, cz = fz + Math.sin(a) * 1.2;
            box(rStone, cx, gh(cx, cz) + 0.24, cz, 1.95, 0.46, 1.28, (rnd() - 0.5) * 0.28, a + 0.8, (rnd() - 0.5) * 0.26, STONE_GRANITE, 1.0);
          }
        }
        const fmx = Math.cos(1.35) * 5.2, fmz = Math.sin(1.35) * 5.2;
        box(stone, fmx, gh(fmx, fmz) + 0.22, fmz, 2.15, 0.48, 1.28, 0.08, 0.72, -0.1, STONE_GRANITE, 0.92);

        const gyC = gh(0, 0);
        const dais = new THREE.CylinderGeometry(2.55, 2.95, 1.25, 8);
        place(stone, dais, 0, gyC - 0.45, 0, 0, 0.3, 0, STONE_GRANITE, 0.86);
        box(stone, -1.05, gyC + 0.52, 0, 0.62, 0.95, 1.48, 0, 0, 0, STONE_GRANITE, 0.92);
        box(stone, 1.05, gyC + 0.52, 0, 0.62, 0.95, 1.48, 0, 0, 0, STONE_GRANITE, 0.92);
        box(stone, 0, gyC + 1.16, 0, 3.25, 0.46, 1.92, 0.02, 0, -0.02, STONE_GRANITE, 1.08);

        // Cracked central altar & scattered granite boulders in rubble
        const rDais = new THREE.CylinderGeometry(2.45, 2.9, 0.9, 8);
        place(rStone, rDais, 0, gyC - 0.38, 0, 0, 0.3, 0, STONE_GRANITE, 0.82);
        box(rStone, -0.95, gyC + 0.28, 0.2, 1.75, 0.46, 1.85, 0.14, 0.18, -0.24, STONE_GRANITE, 0.96);
        box(rStone, 1.1, gyC + 0.24, -0.25, 1.65, 0.44, 1.75, -0.18, -0.22, 0.28, STONE_GRANITE, 0.92);
        for (let q = 0; q < 18; q++) {
          const a = rnd() * 6.2832, dist = 1.8 + rnd() * 6.8;
          const rx = Math.cos(a) * dist, rz = Math.sin(a) * dist;
          const sx = 0.58 + rnd() * 0.82, sy2 = 0.34 + rnd() * 0.48, sz = 0.52 + rnd() * 0.72;
          box(rStone, rx, gh(rx, rz) + sy2 * 0.25, rz, sx, sy2, sz, (rnd() - 0.5) * 0.45, rnd() * 3.14, (rnd() - 0.5) * 0.45, STONE_GRANITE, 0.88);
        }
      } else if (lm.kind === 'wall') {
        // Low weathered mossy Roman stone boundary wall
        for (const wing of [-1, 1]) {
          const ex = wing * 7.4, gyE = gh(ex, 0);
          box(stone, ex, gyE + 0.65, 0, 1.22, 3.1, 1.22, 0, 0, 0, STONE_WARM, 1.02);
          box(stone, ex, gyE + 2.28, 0, 1.42, 0.22, 1.42, 0, 0, 0, STONE_WARM, 1.12);
          cone(stone, ex, gyE + 2.6, 0, 0.88, 0.44, 4, 0, Math.PI / 4, 0, STONE_WARM, 1.16);

          for (let b = 0; b < 5; b++) {
            const lx = wing * (6.2 - b * 1.22);
            const gy = gh(lx, 0);
            const bayH = b === 4 ? 0.82 : b === 3 ? 1.38 : 1.92 + (b % 2) * 0.18;
            const embed = 0.95;
            box(stone, lx, gy - embed + (bayH + embed) * 0.5, 0, 1.28, bayH + embed, 0.92, 0, 0, 0, STONE_WARM, 0.94 + (b % 2) * 0.08);
            if (b < 3) {
              box(stone, lx, gy + bayH + 0.1, 0, 1.32, 0.24, 1.12, 0, 0, (rnd() - 0.5) * 0.04, STONE_WARM, 1.12);
            } else if (b === 3) {
              box(stone, lx + wing * 0.14, gy + bayH + 0.14, 0, 0.72, 0.34, 0.86, 0, 0.08, -wing * 0.12, STONE_WARM, 1.0);
            }
          }
        }
        const wallRubble = [
          [-0.45, 0.2, 0.86, 0.44, 0.62], [0.42, -0.35, 0.78, 0.4, 0.58], [0.05, 0.95, 0.92, 0.36, 0.66],
          [-2.2, 1.05, 0.74, 0.42, 0.55], [2.6, -0.92, 0.82, 0.38, 0.6], [-4.8, -1.1, 0.68, 0.34, 0.52],
        ];
        for (const [rx, rz, sx, sy2, sz] of wallRubble) {
          box(stone, rx, gh(rx, rz) + sy2 * 0.24, rz, sx, sy2, sz, (rnd() - 0.5) * 0.24, rnd() * 3.14, (rnd() - 0.5) * 0.24, STONE_WARM, 0.9);
        }

        // ---- Collapsed Boundary Wall Rubble Line ----
        for (const wing of [-1, 1]) {
          const ex = wing * 7.4;
          box(rStone, ex, gh(ex, 0) + 0.18, 0, 1.28, 1.1, 1.28, (rnd() - 0.5) * 0.12, 0.06, (rnd() - 0.5) * 0.14, STONE_WARM, 0.88);
          cone(rStone, ex + wing * 0.7, gh(ex + wing * 0.7, 1.15) + 0.24, 1.15, 0.84, 0.44, 4, 0.9, 0.5, 0.4, STONE_WARM, 1.06);
          for (let b = 0; b < 4; b++) {
            const lx = wing * (6.0 - b * 1.45);
            const gy = gh(lx, 0);
            const h = 0.42 + rnd() * 0.38;
            box(rStone, lx, gy - 0.25 + h * 0.5, 0, 1.38, h + 0.55, 0.95, 0, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.12, STONE_WARM, 0.88);
          }
        }
        // Fallen coping lintels & scattered ashlar masonry along the demolished wall line
        for (let q = 0; q < 24; q++) {
          const rx = (rnd() - 0.5) * 16.4;
          const rz = (rnd() - 0.5) * 4.8;
          const sx = 0.58 + rnd() * 0.88, sy2 = 0.26 + rnd() * 0.44, sz = 0.48 + rnd() * 0.72;
          box(rStone, rx, gh(rx, rz) + sy2 * 0.25, rz, sx, sy2, sz, (rnd() - 0.5) * 0.45, rnd() * 3.14, (rnd() - 0.5) * 0.45, STONE_WARM, 0.9);
        }
      } else if (lm.kind === 'camp') {
        // Defensive sharpened wooden oak palisade stakes, cross-beams, braces & tall twin camp banner poles
        const stakes = 26;
        for (let i = 0; i < stakes; i++) {
          const f = i / (stakes - 1);
          const lz = -7.8 + f * 15.6;
          if (Math.abs(lz) < 0.75) continue;
          const lx = (rnd() - 0.5) * 0.24;
          const gy = gh(lx, lz);
          const h = 2.45 + rnd() * 0.65;
          const embed = 0.95;
          const rad = 0.13 + rnd() * 0.045;
          const tilt = 0.26 + rnd() * 0.1;
          const totH = h + embed;
          const cx = lx + Math.sin(tilt) * (h * 0.5 - embed * 0.5);
          const cy2 = gy + Math.cos(tilt) * (h * 0.5 - embed * 0.5);
          cyl(wood, cx, cy2, lz, rad * 0.88, rad, totH, 7, 0, 0, -tilt, OAK, 0.92);
          const tipX = lx + Math.sin(tilt) * (h + 0.24);
          const tipY = gy + Math.cos(tilt) * (h + 0.24);
          cone(wood, tipX, tipY, lz, rad * 0.9, 0.54, 7, 0, 0, -tilt, OAK_PALE, 1.06);
        }

        for (const s of [-1, 1]) {
          const zMid = s * 4.35, gyM = gh(0, zMid);
          const zLo = s > 0 ? 1.2 : -7.5, zHi = s > 0 ? 7.5 : -1.2;
          const rxBeam = -Math.atan2(gh(0, zHi) - gh(0, zLo), 6.3);
          box(wood, -0.04, gyM + 0.88, zMid, 0.22, 0.22, 6.7, rxBeam, 0, 0, OAK, 0.84);
          box(wood, 0.26, gyM + 1.68, zMid, 0.2, 0.2, 6.6, rxBeam, 0, 0, OAK, 0.88);
          for (const bz of [s * 2.1, s * 5.8]) {
            const gyBr = gh(-0.7, bz);
            cyl(wood, -0.56, gyBr + 0.66, bz, 0.11, 0.13, 2.55, 6, 0, 0, -0.63, OAK, 0.8);
          }
        }

        for (const pz of [-6.2, 6.2]) {
          const px = 0.15, gyP = gh(px, pz);
          const poleH = 7.4, embed = 1.0;
          cyl(stone, px, gyP + 0.05, pz, 0.55, 0.78, 0.72, 7, 0, 0, 0, STONE_GRANITE, 0.85);
          cyl(wood, px, gyP - embed + (poleH + embed) * 0.5, pz, 0.085, 0.125, poleH + embed, 8, 0, 0, 0, OAK, 0.9);
          const topY = gyP + poleH;
          cyl(wood, px + 0.04, topY - 0.95, pz, 0.045, 0.045, 1.48, 6, Math.PI / 2, 0, 0, GOLD, 1.05);
          cone(wood, px, topY + 0.28, pz, 0.11, 0.56, 6, 0, 0, 0, GOLD, 1.15);

          const vTop = topY - 0.98, vH = 1.65, vW = 0.62, vSegs = 6;
          for (let s = 0; s < vSegs; s++) {
            const t0 = s / vSegs, t1 = (s + 1) / vSegs;
            const y0 = vTop - t0 * vH, y1 = vTop - t1 * vH;
            const col = (s === 0 || s === vSegs - 1) ? GOLD : CRIMSON;
            addBannerQuadTo(banner, [px + 0.08, y0, pz - vW], [px + 0.08, y1, pz - vW], [px + 0.08, y1, pz + vW], [px + 0.08, y0, pz + vW], t0 * 0.72, t1 * 0.72, col);
          }

          const pY = topY - 0.34, pLen = 2.65, pSegs = 7;
          for (let s = 0; s < pSegs; s++) {
            const u0 = s / pSegs, u1 = (s + 1) / pSegs;
            const x0 = px + 0.06 + u0 * pLen, x1 = px + 0.06 + u1 * pLen;
            const z0 = pz + u0 * 0.45, z1 = pz + u1 * 0.45;
            const hh0 = 0.27 * (1 - u0 * 0.52), hh1 = 0.27 * (1 - u1 * 0.52);
            const col = s === 0 || s === pSegs - 1 ? GOLD : CRIMSON;
            if (s < pSegs - 1) {
              addBannerQuadTo(banner, [x0, pY + hh0, z0], [x1, pY + hh1, z1], [x1, pY - hh1, z1], [x0, pY - hh0, z0], u0, u1, col);
            } else {
              addBannerQuadTo(banner, [x0, pY + hh0, z0], [x1, pY + hh1 * 0.95, z1], [x1, pY + hh1 * 0.12, z1], [x0, pY + 0.02, z0], u0, u1, col);
              addBannerQuadTo(banner, [x0, pY - 0.02, z0], [x1, pY - hh1 * 0.12, z1], [x1, pY - hh1 * 0.95, z1], [x0, pY - hh0, z0], u0, u1, col);
            }
          }
        }

        // ---- Shattered Palisade & Broken Banner Rubble ----
        // Snapped jagged palisade stake stubs embedded along the line
        for (let i = 0; i < 14; i++) {
          const lz = -7.4 + i * (14.8 / 13);
          if (Math.abs(lz) < 0.8) continue;
          const lx = (rnd() - 0.5) * 0.3;
          const gy = gh(lx, lz), sh = 0.42 + rnd() * 0.55;
          cyl(rWood, lx, gy - 0.25 + sh * 0.5, lz, 0.11, 0.15, sh + 0.55, 6, (rnd() - 0.5) * 0.35, 0, -0.25 + (rnd() - 0.5) * 0.35, OAK, 0.88);
        }
        // Shattered wooden palisade stakes & splintered cross-beams scattered on the grass
        for (let q = 0; q < 22; q++) {
          const lx = (rnd() - 0.5) * 4.8;
          const lz = (rnd() - 0.5) * 16.2;
          const len = 1.45 + rnd() * 1.95;
          const ry = rnd() * 3.14;
          const gy = gh(lx, lz);
          cyl(rWood, lx, gy + 0.12, lz, 0.1, 0.14, len, 6, Math.PI / 2 + (rnd() - 0.5) * 0.12, ry, (rnd() - 0.5) * 0.15, q % 3 === 0 ? OAK_PALE : OAK, 0.9);
          if (q % 2 === 0) {
            const tx = lx + Math.sin(ry) * (len * 0.5 + 0.22), tz = lz + Math.cos(ry) * (len * 0.5 + 0.22);
            cone(rWood, tx, gh(tx, tz) + 0.12, tz, 0.11, 0.48, 6, Math.PI / 2, ry, 0, OAK_PALE, 1.04);
          }
        }
        // Shattered banner poles, tumbled cairn stones & torn fallen crimson/gold pennons
        for (const pz of [-6.2, 6.2]) {
          for (let k = 0; k < 5; k++) {
            const a = k * 1.25 + rnd() * 0.4, d = 0.45 + rnd() * 0.85;
            const rx = 0.15 + Math.cos(a) * d, rz = pz + Math.sin(a) * d;
            box(rStone, rx, gh(rx, rz) + 0.18, rz, 0.45 + rnd() * 0.35, 0.3 + rnd() * 0.22, 0.4 + rnd() * 0.32, (rnd() - 0.5) * 0.4, rnd() * 3.14, (rnd() - 0.5) * 0.4, STONE_GRANITE, 0.86);
          }
          const bx = 1.8, bz = pz + (pz > 0 ? 0.5 : -0.5);
          cyl(rWood, bx, gh(bx, bz) + 0.11, bz, 0.08, 0.12, 4.4, 7, Math.PI / 2, 1.15, 0.05, OAK, 0.88);
          // Fallen torn banner cloth resting on the grass
          const gyB0 = gh(2.1, bz - 0.55) + 0.12, gyB1 = gh(3.9, bz + 0.45) + 0.12;
          addBannerQuadTo(rBanner, [2.1, gyB0, bz - 0.55], [3.9, gyB1, bz - 0.15], [3.75, gyB1, bz + 0.55], [1.95, gyB0, bz + 0.15], 0.04, 0.1, CRIMSON);
          addBannerQuadTo(rBanner, [1.85, gyB0 + 0.02, bz - 0.52], [2.18, gyB0 + 0.02, bz - 0.45], [2.05, gyB0 + 0.02, bz + 0.18], [1.75, gyB0 + 0.02, bz + 0.12], 0.02, 0.04, GOLD);
        }
      }

      emitToGroup(intact, stone, this.bridgeMat, false);
      emitToGroup(intact, wood, this.woodMat, false);
      emitToGroup(intact, banner, this.bannerMat, true);

      emitToGroup(rubble, rStone, this.bridgeMat, false);
      emitToGroup(rubble, rWood, this.woodMat, false);
      emitToGroup(rubble, rBanner, this.bannerMat, true);

      const tiltA = (lm.id * 2.1 + 0.65) % 6.2832;
      const entry = {
        id: lm.id,
        lm,
        pivot,
        intact,
        rubble,
        hpFrac: lm.maxHp ? lm.hp / lm.maxHp : 1,
        collapseT: lm.destroyed ? 1 : 0,
        collapsed: !!lm.destroyed,
        shakeT: 0,
        tiltX: Math.cos(tiltA),
        tiltZ: Math.sin(tiltA),
        sinkDist: SINK_MAP[lm.kind] || 7.5,
      };
      if (entry.collapsed) {
        intact.visible = false;
        rubble.visible = true;
      }
      this.landmarks.push(entry);
    }
  }

  setLandmarkState(id, hpFrac) {
    const L = this.landmarks.find((e) => e.id === id);
    if (!L) return;
    const hp = Math.max(0, Math.min(1, Number(hpFrac) || 0));
    const prev = L.hpFrac;
    L.hpFrac = hp;
    if (hp <= 0 && !L.collapsed) {
      L.collapsed = true;
      L.collapseT = 0.001;
      L.shakeT = 0;
      L.rubble.visible = true;
    } else if (hp < 0.7 && hp > 0 && !L.collapsed) {
      const dmg = (0.7 - hp) / 0.7;
      L.intact.position.set(0, -dmg * 0.14, 0);
      L.intact.rotation.set(L.tiltX * dmg * 0.055, (L.id % 2 ? 1 : -1) * dmg * 0.025, L.tiltZ * dmg * 0.055);
      if (hp < prev) L.shakeT = 0.24;
    } else if (hp >= 0.7 && !L.collapsed) {
      L.shakeT = 0;
      L.intact.position.set(0, 0, 0);
      L.intact.rotation.set(0, 0, 0);
    }
  }

  restoreLandmarks() {
    for (const L of this.landmarks) {
      L.hpFrac = 1;
      L.collapsed = false;
      L.collapseT = 0;
      L.shakeT = 0;
      L.intact.visible = true;
      L.intact.position.set(0, 0, 0);
      L.intact.rotation.set(0, 0, 0);
      L.rubble.visible = false;
    }
  }
}
