import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, cos, dot, exp, float, floor, fract, max, min, mix, mx_noise_float, normalGeometry, normalView, normalWorld, normalize, positionGeometry, positionWorld, pow, reflect, saturate, sin, smoothstep, texture, transformNormalToView, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { HALF, MASK, N, SIZE, STEP } from '../shared/world.js';
import { mulberry } from '../shared/noise.js';

export class Terrain {
  constructor(scene, world, noise, sky) {
    this.w = world; this.scene = scene;
    this.hd = new Uint16Array(N * N); this.htex = new THREE.DataTexture(this.hd, N, N, THREE.RedFormat, THREE.HalfFloatType); this.htex.minFilter = this.htex.magFilter = THREE.LinearFilter;
    this.mtex = new THREE.DataTexture(new Uint8Array(world.mask), MASK, MASK, THREE.RGBAFormat); this.mtex.minFilter = this.mtex.magFilter = THREE.LinearFilter;
    this.time = uniform(0); this.wind = uniform(new THREE.Vector2(1, 0.4)); this.center = uniform(new THREE.Vector2()); this.brush = uniform(new THREE.Vector4(0, 0, 0, 0)); this.brushCol = uniform(new THREE.Color('#fff')); this.grassFade = uniform(1); this.lawnOn = uniform(0);
    const U = sky.u;
    this.huv = (p) => p.add(HALF).div(STEP).add(0.5).div(N); this.muv = (p) => p.add(HALF).div(SIZE);
    const nz = (p, s) => texture(noise, p.mul(s));

    // shared by ground and grass blades so the two blend invisibly
    this.grassColor = Fn(([p]) => {
      const a = nz(p, 0.0043).r, b = nz(p, 0.021).r, d = nz(p, 0.11).r, e = nz(p, 0.42).r;
      const col = mix(vec3(0.075, 0.135, 0.024), vec3(0.195, 0.218, 0.048), smoothstep(0.32, 0.7, a.mul(0.6).add(b.mul(0.4)))).toVar();
      col.assign(mix(col, vec3(0.265, 0.245, 0.082), smoothstep(0.56, 0.8, b.mul(0.55).add(d.mul(0.45))).mul(0.42)));
      return col.mul(d.mul(0.62).add(e.mul(0.18)).add(0.6));
    });

    const mat = new THREE.MeshStandardNodeMaterial(); mat.name = 'terrain';
    const P = positionWorld, xz = P.xz, up = normalWorld.y, m = texture(this.mtex, this.muv(xz)), inside = smoothstep(HALF, HALF - 8, max(xz.x.abs(), xz.y.abs()));
    const n1 = nz(xz, 0.031), n2 = nz(xz, 0.17), n3 = nz(xz, 0.9), n4 = nz(xz, 2.6);
    const snowM = smoothstep(0.25, 0.6, m.a.mul(inside).add(n1.r.sub(0.5).mul(0.3))).add(smoothstep(92, 152, P.y.add(nz(xz, 0.006).r.mul(62)).add(up.mul(32))).mul(smoothstep(0.52, 0.78, up.add(nz(xz, 0.012).r.mul(0.25))))).saturate();

    // Organic domain-warped granite cliff strata (no artificial horizontal zebra banding!)
    const warp = nz(xz, 0.0085).ba.sub(0.5).mul(26);
    const wXZ = xz.add(warp), wY = P.y.add(nz(xz, 0.013).r.sub(0.5).mul(22));
    const rockA1 = nz(vec2(wXZ.x.mul(0.65).add(wXZ.y.mul(0.45)), wY.mul(0.38)), 0.022).r;
    const rockA2 = nz(vec2(wXZ.x.mul(0.42).sub(wXZ.y.mul(0.75)), wY.mul(0.75)), 0.068).r;
    const rockA3 = nz(vec2(xz.x.add(P.y.mul(0.6)), xz.y.sub(P.y.mul(0.6))), 0.28).r;
    const rockN = rockA1.mul(0.48).add(rockA2.mul(0.34)).add(rockA3.mul(0.18));
    const rock = mix(vec3(0.095, 0.088, 0.078), vec3(0.32, 0.285, 0.24), smoothstep(0.24, 0.78, rockN)).mul(n3.r.mul(0.32).add(0.84));
    const dirt = mix(vec3(0.115, 0.072, 0.038), vec3(0.23, 0.158, 0.09), n2.r).mul(n3.r.mul(0.52).add(n4.r.mul(0.16)).add(0.64));
    const sand = mix(vec3(0.31, 0.25, 0.155), vec3(0.44, 0.365, 0.24), n2.r).mul(n3.g.mul(0.32).add(n4.r.mul(0.14)).add(0.78));
    const rockA = smoothstep(0.86, 0.71, up.add(n1.r.sub(0.5).mul(0.16)).add(n2.r.sub(0.5).mul(0.08)));
    const trample = smoothstep(0.18, 0.75, m.g.mul(inside).add(n2.r.sub(0.5).mul(0.35)));
    let col = this.grassColor(xz);
    col = mix(col, vec3(0.068, 0.108, 0.044), smoothstep(200, 420, max(xz.x.abs(), xz.y.abs())).mul(0.68).mul(smoothstep(0.38, 0.56, n1.r)));
    col = mix(col, dirt, trample.mul(0.88));
    col = mix(col, rock, rockA);
    const shore = smoothstep(1.38, 0.35, P.y.add(n1.r.sub(0.5).mul(1.1))); col = mix(col, sand, shore);
    const wet = smoothstep(0.34, -0.1, P.y); col = mix(col, col.mul(vec3(0.38, 0.42, 0.41)), wet);
    col = mix(col, vec3(0.68, 0.74, 0.84), snowM.mul(smoothstep(0.4, 0.66, up)).mul(n3.r.mul(0.12).add(0.94)));
    const scorch = smoothstep(0.1, 0.75, m.r.mul(inside).add(n2.r.sub(0.5).mul(0.3).mul(m.r))); col = mix(col, vec3(0.016, 0.013, 0.011).mul(n3.r.add(0.58)), scorch.mul(0.94));
    // lava: dark basalt crust split by moving incandescent seams
    const lm = smoothstep(0.24, 0.42, m.b.mul(inside).add(n1.r.sub(0.5).mul(0.16))), fl = vec2(this.time.mul(0.012), this.time.mul(0.007));
    const crack = nz(xz.add(n1.ba.mul(3)), 0.021).r.mul(0.75).add(texture(noise, xz.mul(0.062).add(fl)).r.mul(0.25)), seam = smoothstep(0.035, 0.004, crack.sub(0.5).abs()), glow = seam.add(smoothstep(0.09, 0.0, crack.sub(0.5).abs()).mul(0.42));
    col = mix(col, vec3(0.024, 0.018, 0.016), lm);
    const embers = scorch.mul(smoothstep(0.62, 0.7, n3.g)).mul(sin(this.time.mul(2).add(n2.r.mul(30))).mul(0.5).add(0.5)).mul(smoothstep(0.75, 1, m.r)).mul(0.45);
    // brush ring drawn cleanly on ground
    const bd = xz.distance(this.brush.xy), br = this.brush.z, ringW = max(br.mul(0.02), 0.09), ring = smoothstep(ringW, 0, bd.sub(br).abs()).add(smoothstep(br, 0, bd).mul(0.1).mul(smoothstep(br.add(0.01), br, bd))).mul(this.brush.w);
    mat.colorNode = mix(col, this.brushCol, ring.saturate().mul(0.6));
    mat.emissiveNode = mix(vec3(1.2, 0.1, 0.0), vec3(4.0, 1.15, 0.08), seam).mul(glow).mul(lm).add(vec3(1.6, 0.3, 0.04).mul(embers)).add(this.brushCol.mul(ring).mul(0.35));

    // Biome-specific PBR roughness: damp trampled mud, fractured mineral granite, wet riverbanks, sparkling snow
    const mudWet = trample.mul(smoothstep(0.56, 0.84, n2.r)).mul(0.45);
    const rockGlint = rockA.mul(smoothstep(0.42, 0.8, rockN)).mul(0.24);
    const snowSparkle = snowM.mul(smoothstep(0.68, 0.9, n4.g)).mul(0.4);
    let tRough = float(0.95).sub(mudWet).sub(rockGlint);
    tRough = mix(tRough, float(0.24), wet);
    tRough = mix(tRough, float(0.72).sub(snowSparkle), snowM);
    tRough = mix(tRough, float(0.97), scorch.mul(0.8));
    mat.roughnessNode = max(float(0.18), tRough);
    mat.metalnessNode = float(0);

    // Multi-scale crisp micro-normal relief (medium earth + fine pebbles/grass soil + ultra-fine rock grain)
    const camDist = P.distance(cameraPosition);
    const detailFade = smoothstep(220, 26, camDist);
    const microFade = smoothstep(55, 6, camDist);
    const bump = n2.ba.sub(0.5).mul(0.9)
      .add(n3.ba.sub(0.5).mul(0.7))
      .add(n4.ba.sub(0.5).mul(0.55).mul(microFade))
      .mul(mix(float(0.62), 1.65, max(rockA, trample.mul(0.55).add(lm.mul(0.8)))))
      .mul(detailFade);
    mat.normalNode = transformNormalToView(normalize(vec3(normalGeometry.x.sub(bump.x), normalGeometry.y, normalGeometry.z.sub(bump.y))));

    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(N * N * 3); this.nor = new Float32Array(N * N * 3); const idx = new Uint32Array((N - 1) * (N - 1) * 6);
    for (let j = 0, q = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; if ((i + j) & 1) { idx.set([a, a + N, a + 1, a + 1, a + N, a + N + 1], q); } else idx.set([a, a + N, a + N + 1, a, a + N + 1, a + 1], q); q += 6; }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 420);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.receiveShadow = this.mesh.castShadow = true; scene.add(this.mesh);
    this.skirt = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.skirt.receiveShadow = false; scene.add(this.skirt);

    // ---- Enhanced PBR River & Lake Water (4-octave ripples, shallow caustics, depth absorption, shoreline foam) ----
    const wm = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false }); wm.name = 'water';
    const wp = positionWorld.xz, tt = this.time, inF = smoothstep(HALF, HALF - 20, max(wp.x.abs(), wp.y.abs()));
    const depth = mix(float(2.5), texture(this.htex, this.huv(wp)).r.negate(), inF).toVar();
    const w1 = texture(noise, wp.mul(0.052).add(vec2(tt.mul(0.022), tt.mul(0.006)))).ba;
    const w2 = texture(noise, wp.mul(0.14).add(vec2(tt.mul(0.036), tt.mul(-0.018)))).ba;
    const w3 = texture(noise, wp.mul(0.42).add(vec2(tt.mul(0.052), tt.mul(0.042)))).ba;
    const w4 = texture(noise, wp.mul(1.15).add(vec2(tt.mul(-0.06), tt.mul(0.075)))).ba;
    const wDist = positionWorld.distance(cameraPosition), far = smoothstep(260, 35, wDist), nearW = smoothstep(65, 8, wDist);
    const nn = w1.add(w2).add(w3).sub(1.5).mul(0.28).add(w4.sub(0.5).mul(0.18).mul(nearW)).mul(far.mul(0.82).add(0.18));
    const wn = normalize(vec3(nn.x, 1, nn.y));
    const vd = normalize(positionWorld.sub(cameraPosition)), fres = pow(saturate(dot(vd.negate(), wn)).oneMinus(), 4.2).mul(0.92).add(0.04), r0 = reflect(vd, wn), rf = sky.gradient(normalize(vec3(r0.x, max(r0.y, 0.03), r0.z)));
    const foamN = texture(noise, wp.mul(0.25).add(vec2(tt.mul(0.032), 0))).r;
    const foam = smoothstep(0.36, 0.0, depth.add(foamN.sub(0.5).mul(0.55))).mul(smoothstep(0.34, 0.66, texture(noise, wp.mul(0.65).sub(vec2(tt.mul(0.05), 0))).r)).mul(smoothstep(-0.22, 0.05, depth));
    const amb = mix(float(1), 0.12, U.night);
    // Sunlit shallow caustic shimmer where river bed is close to the surface
    const c1 = texture(noise, wp.mul(0.38).add(vec2(tt.mul(0.035), tt.mul(0.02)))).r;
    const c2 = texture(noise, wp.mul(0.52).sub(vec2(tt.mul(0.025), tt.mul(0.04)))).r;
    const caustic = pow(saturate(float(1).sub(c1.sub(c2).abs().mul(5.5))), 3).mul(smoothstep(1.35, 0.15, depth)).mul(smoothstep(0.0, 0.15, depth)).mul(nearW).mul(amb);
    const body = mix(vec3(0.08, 0.22, 0.19), vec3(0.01, 0.048, 0.078), smoothstep(0.18, 2.5, depth)).mul(amb).mul(U.hor.mul(0.5).add(0.58)).add(U.sun.mul(caustic).mul(0.28));
    const spec = pow(saturate(dot(r0, U.dir)), 520).mul(11).add(pow(saturate(dot(r0, U.dir)), 70).mul(0.42)), a = smoothstep(0.0, 1.45, depth).mul(0.66).add(0.24);
    wm.colorNode = vec3(0); wm.roughnessNode = float(1); wm.metalnessNode = float(0); wm.envMapIntensity = 0;
    wm.emissiveNode = mix(body, rf, fres).add(U.sun.mul(spec)).add(vec3(0.78, 0.83, 0.86).mul(amb).mul(foam).mul(0.8));
    wm.opacityNode = max(max(a, fres), foam.mul(0.92)).mul(smoothstep(-0.1, 0.04, depth));
    const wg = new THREE.PlaneGeometry(4200, 4200, 1, 1); wg.rotateX(-Math.PI / 2); this.water = new THREE.Mesh(wg, wm); this.water.position.y = 0; this.water.renderOrder = 2; scene.add(this.water);

    this.grass = this.makeGrass(noise, sky, 104, 250, 1); this.lawn = this.makeGrass(noise, sky, 30, 195, 0); this.rebuild();
    void attribute; void cos; void exp; void min; void mx_noise_float; void normalView; void positionGeometry; void varying; void vec4; void floor; void fract;
  }

  makeGrass(noise, sky, L, n, far) {
    // Finer curved 7-vertex multi-segment grass blades (smaller triangles, graceful organic arch!)
    const blades = far ? 4 : 5, thin = far ? 1 : 0.5, r = mulberry(31), g = new THREE.InstancedBufferGeometry(), pos = [], idx = [], tip = [];
    for (let b = 0; b < blades; b++) {
      const a = r() * 6.28, ox = (r() - 0.5) * (far ? 0.36 : 0.2), oz = (r() - 0.5) * (far ? 0.36 : 0.2);
      const w = (0.021 + r() * 0.017) * thin, h = 0.21 + r() * 0.23, lean = 0.06 + r() * 0.16;
      const c = Math.cos(a), s = Math.sin(a), la = r() * 6.28, lx = Math.cos(la) * lean, lz = Math.sin(la) * lean, v = pos.length / 3;
      const pts = far
        ? [[-1, 0], [1, 0], [-0.7, 0.55], [0.7, 0.55], [0, 1]]
        : [[-1, 0], [1, 0], [-0.82, 0.35], [0.82, 0.35], [-0.48, 0.72], [0.48, 0.72], [0, 1]];
      for (const [k, t] of pts) { pos.push(ox + c * w * k + lx * t * t, h * t, oz + s * w * k + lz * t * t); tip.push(t); }
      if (far) idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4);
      else idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4, v + 3, v + 5, v + 4, v + 4, v + 5, v + 6);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1)); g.setIndex(idx);
    const inst = new Float32Array(n * n * 4), order = Array.from({ length: n * n }, (_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]]; }
    order.forEach((q, i) => { inst[i * 4] = ((q % n) + r()) * L / n; inst[i * 4 + 1] = (((q / n) | 0) + r()) * L / n; inst[i * 4 + 2] = r(); inst[i * 4 + 3] = r(); });
    g.setAttribute('gi', new THREE.InstancedBufferAttribute(inst, 4)); g.instanceCount = g.userData.max = n * n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const mat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }); mat.name = 'grass'; const gi = attribute('gi', 'vec4'), t = attribute('tip', 'float');
    const base = gi.xy.add(floor(this.center.sub(gi.xy).div(L).add(0.5)).mul(L)), y = texture(this.htex, this.huv(base)).level(0).r, mk = texture(this.mtex, this.muv(base)).level(0);
    const e = 1.6, sl = vec2(texture(this.htex, this.huv(base.add(vec2(e, 0)))).level(0).r.sub(y), texture(this.htex, this.huv(base.add(vec2(0, e)))).level(0).r.sub(y)).length();
    const patch = texture(noise, base.mul(0.021)).level(0).r, d = base.distance(this.center);
    const keep = smoothstep(L * 0.5, L * (far ? 0.3 : 0.38), d).mul(far ? smoothstep(8, 14, d).mul(this.lawnOn).add(this.lawnOn.oneMinus()) : this.lawnOn).mul(smoothstep(0.75, 1.5, y)).mul(smoothstep(1.05, 0.7, sl)).mul(mk.r.mul(3).saturate().oneMinus()).mul(mk.b.mul(4).saturate().oneMinus()).mul(mk.g.mul(1.35).saturate().oneMinus()).mul(smoothstep(0.9, 0.3, mk.a)).mul(this.grassFade);
    const ht = keep.mul(gi.z.mul(0.75).add(0.55)).mul(smoothstep(0.25, 0.7, patch).mul(0.85).add(0.6));
    const gust = texture(noise, base.mul(0.012).sub(this.wind.mul(this.time.mul(0.045)))).level(0).r.sub(0.35).mul(1.3), ang = gi.w.mul(6.28), ca = cos(ang), sa = sin(ang), q = positionGeometry;
    const wv = this.wind.mul(gust.add(sin(this.time.mul(2.6).add(gi.w.mul(20))).mul(0.12))).mul(t.mul(t)).mul(0.17);
    mat.positionNode = vec3(base.x.add(q.x.mul(ca).sub(q.z.mul(sa)).mul(keep.mul(0.6).add(0.4)).mul(1.15)).add(wv.x.mul(ht)), y.add(q.y.mul(ht)).sub(keep.oneMinus().mul(0.12)), base.y.add(q.x.mul(sa).add(q.z.mul(ca)).mul(keep.mul(0.6).add(0.4)).mul(1.15)).add(wv.y.mul(ht)));
    mat.normalNode = transformNormalToView(vec3(0, 1, 0)); const fl = varying(gi.w), fz = varying(gi.z), bv = varying(base), tv = varying(t), sn = varying(mk.a);
    const flower = smoothstep(0.972, 0.974, fl).mul(smoothstep(0.7, 0.85, tv)), fc = mix(vec3(0.75, 0.62, 0.12), mix(vec3(0.62, 0.12, 0.1), vec3(0.7, 0.68, 0.72), smoothstep(0.5, 0.52, fz)), smoothstep(0.985, 0.986, fl));
    mat.colorNode = mix(mix(this.grassColor(bv).mul(far ? tv.mul(1.25).add(0.62) : tv.mul(1.5).add(0.32)).mul(mix(vec3(0.86, 1.02, 0.8), vec3(1.16, 1.04, 0.9), fl)), vec3(0.6, 0.66, 0.74), sn.mul(tv)), fc, flower); mat.roughnessNode = float(0.86);
    const view = normalize(positionWorld.sub(cameraPosition)); mat.emissiveNode = this.grassColor(bv).mul(sky.u.sun).mul(pow(saturate(dot(view, sky.u.dir)), 3).mul(tv).mul(1.15));
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; this.scene.add(mesh); return mesh;
  }

  rebuild() { this.refresh(0, 0, N - 1, N - 1); this.maskChanged(); this.buildSkirt(); }
  refreshAt(x, z, r) { const f = (v) => Math.round((v + HALF) / STEP); this.refresh(Math.max(0, f(x - r) - 2), Math.max(0, f(z - r) - 2), Math.min(N - 1, f(x + r) + 2), Math.min(N - 1, f(z + r) + 2)); }
  refresh(i0, j0, i1, j1) {
    const H = this.w.height, P = this.pos, Q = this.nor;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * N + i, h = H[k]; P[k * 3] = i * STEP - HALF; P[k * 3 + 1] = h; P[k * 3 + 2] = j * STEP - HALF; this.hd[k] = THREE.DataUtils.toHalfFloat(h);
      const l = H[k - (i ? 1 : 0)], r = H[k + (i < N - 1 ? 1 : 0)], d = H[k - (j ? N : 0)], u = H[k + (j < N - 1 ? N : 0)], nx = (l - r) / (STEP * (i && i < N - 1 ? 2 : 1)), nz = (d - u) / (STEP * (j && j < N - 1 ? 2 : 1)), s = 1 / Math.sqrt(nx * nx + nz * nz + 1); Q[k * 3] = nx * s; Q[k * 3 + 1] = s; Q[k * 3 + 2] = nz * s;
    }
    const a = this.mesh.geometry.attributes; for (const at of [a.position, a.normal]) { if (at.updateRanges.length > 30) { at.clearUpdateRanges(); at.addUpdateRange(0, N * N * 3); } else at.addUpdateRange((j0 * N) * 3, (j1 - j0 + 1) * N * 3); at.needsUpdate = true; } this.htex.needsUpdate = true;
  }
  maskChanged() { this.mtex.image.data.set(this.w.mask); this.mtex.needsUpdate = true; }

  buildSkirt() { // high-density alpine mountain rings from the arena edge out to the peaks
    const per = 920, rings = 152, w = this.w, pos = [], nor = [], idx = [];
    const edge = (k) => { const s = k / per * 4, q = s | 0, t = (s - q) * 2 - 1; return q === 0 ? [t, -1] : q === 1 ? [1, t] : q === 2 ? [-t, 1] : [-1, -t]; };
    for (let r = 0; r < rings; r++) {
      const f = r / (rings - 1), R = r === 0 ? HALF - 3 : HALF * (1 + Math.pow(f, 1.45) * 6.4);
      for (let k = 0; k < per; k++) {
        const [a, b] = edge(k), l = Math.hypot(a, b), rd = Math.min(1, f * 2.2), x = a * R * (1 - rd + rd / l * 1.15), z = b * R * (1 - rd + rd / l * 1.15), h = w.base(x, z);
        const e = 1.6 + f * 6.5; let nx = w.base(x - e, z) - w.base(x + e, z), nz = w.base(x, z - e) - w.base(x, z + e); const s = Math.hypot(nx, 2 * e, nz);
        pos.push(x, r === 0 ? h - 0.9 : h, z); nor.push(nx / s, 2 * e / s, nz / s);
      }
    }
    for (let r = 0; r < rings - 1; r++) for (let k = 0; k < per; k++) { const a = r * per + k, b = r * per + (k + 1) % per; idx.push(a, b, a + per, b, b + per, a + per); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); this.skirt.geometry.dispose(); this.skirt.geometry = g; this.skirt.material.side = THREE.DoubleSide;
  }
  update(time, camera, target, quality) {
    this.time.value = time; const d = camera.position.distanceTo(target), h = Math.max(0, camera.position.y - this.w.h(camera.position.x, camera.position.z));
    this.grassFade.value = Math.min(1, Math.max(0, (95 - h) / 45)); this.grass.visible = this.grassFade.value > 0 && quality.grass > 0; for (const m of [this.grass, this.lawn]) m.geometry.instanceCount = Math.floor(m.geometry.userData.max * quality.grass);
    this.lawnOn.value = quality.grass > 0.4 ? Math.min(1, Math.max(0, (17 - h) / 6)) : 0; this.lawn.visible = this.lawnOn.value > 0;
    const k = Math.min(1, (this.lawn.visible ? 11 + h * 0.8 : 36) / Math.max(1, d)); this.center.value.set(camera.position.x + (target.x - camera.position.x) * k, camera.position.z + (target.z - camera.position.z) * k);
  }
}
