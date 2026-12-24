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
      const a = nz(p, 0.0043).r, b = nz(p, 0.021).r, d = nz(p, 0.11).r;
      const col = mix(vec3(0.085, 0.142, 0.026), vec3(0.205, 0.222, 0.052), smoothstep(0.32, 0.7, a.mul(0.6).add(b.mul(0.4)))).toVar();
      col.assign(mix(col, vec3(0.27, 0.25, 0.085), smoothstep(0.56, 0.8, b.mul(0.55).add(d.mul(0.45))).mul(0.42)));
      return col.mul(d.mul(0.75).add(0.62));
    });

    const mat = new THREE.MeshStandardNodeMaterial(); mat.name = 'terrain';
    const P = positionWorld, xz = P.xz, up = normalWorld.y, m = texture(this.mtex, this.muv(xz)), inside = smoothstep(HALF, HALF - 8, max(xz.x.abs(), xz.y.abs()));
    const n1 = nz(xz, 0.031), n2 = nz(xz, 0.17), n3 = nz(xz, 0.9), snowM = smoothstep(0.25, 0.6, m.a.mul(inside).add(n1.r.sub(0.5).mul(0.3))).add(smoothstep(95, 150, P.y.add(nz(xz, 0.006).r.mul(60)).add(up.mul(30))).mul(smoothstep(0.55, 0.8, up.add(nz(xz, 0.012).r.mul(0.25))))).saturate();
    const rockN = nz(vec2(xz.x.add(xz.y).mul(0.7), P.y.mul(1.6)), 0.05).r.mul(0.6).add(nz(vec2(xz.x.sub(xz.y), P.y.mul(2.4)), 0.17).r.mul(0.4));
    const rock = mix(vec3(0.115, 0.1, 0.085), vec3(0.34, 0.3, 0.25), smoothstep(0.25, 0.75, rockN));
    const dirt = mix(vec3(0.13, 0.082, 0.045), vec3(0.24, 0.165, 0.095), n2.r).mul(n3.r.mul(0.6).add(0.7));
    const sand = mix(vec3(0.33, 0.265, 0.165), vec3(0.45, 0.375, 0.25), n2.r).mul(n3.g.mul(0.35).add(0.82));
    const rockA = smoothstep(0.86, 0.72, up.add(n1.r.sub(0.5).mul(0.16)).add(n2.r.sub(0.5).mul(0.08)));
    const trample = smoothstep(0.18, 0.75, m.g.mul(inside).add(n2.r.sub(0.5).mul(0.35)));
    let col = this.grassColor(xz);
    col = mix(col, vec3(0.075, 0.115, 0.05), smoothstep(200, 420, max(xz.x.abs(), xz.y.abs())).mul(0.65).mul(smoothstep(0.4, 0.55, n1.r)));     // distant forest tone
    col = mix(col, dirt, trample.mul(0.88));
    col = mix(col, rock, rockA);
    const shore = smoothstep(1.35, 0.35, P.y.add(n1.r.sub(0.5).mul(1.1))); col = mix(col, sand, shore);
    const wet = smoothstep(0.32, -0.1, P.y); col = mix(col, col.mul(vec3(0.42, 0.45, 0.44)), wet);
    col = mix(col, vec3(0.66, 0.72, 0.82), snowM.mul(smoothstep(0.42, 0.68, up)).mul(n3.r.mul(0.12).add(0.94)));
    const scorch = smoothstep(0.1, 0.75, m.r.mul(inside).add(n2.r.sub(0.5).mul(0.3).mul(m.r))); col = mix(col, vec3(0.018, 0.015, 0.013).mul(n3.r.add(0.6)), scorch.mul(0.93));
    // lava: dark crust split by moving molten seams
    const lm = smoothstep(0.24, 0.42, m.b.mul(inside).add(n1.r.sub(0.5).mul(0.16))), fl = vec2(this.time.mul(0.012), this.time.mul(0.007));
    const crack = nz(xz.add(n1.ba.mul(3)), 0.021).r.mul(0.75).add(texture(noise, xz.mul(0.062).add(fl)).r.mul(0.25)), seam = smoothstep(0.035, 0.004, crack.sub(0.5).abs()), glow = seam.add(smoothstep(0.09, 0.0, crack.sub(0.5).abs()).mul(0.4));
    col = mix(col, vec3(0.028, 0.02, 0.018), lm);
    const embers = scorch.mul(smoothstep(0.62, 0.7, n3.g)).mul(sin(this.time.mul(2).add(n2.r.mul(30))).mul(0.5).add(0.5)).mul(smoothstep(0.75, 1, m.r)).mul(0.4);
    // brush ring and grid lines, drawn on the ground so they hug every hill
    const bd = xz.distance(this.brush.xy), br = this.brush.z, ringW = max(br.mul(0.02), 0.09), ring = smoothstep(ringW, 0, bd.sub(br).abs()).add(smoothstep(br, 0, bd).mul(0.1).mul(smoothstep(br.add(0.01), br, bd))).mul(this.brush.w);
    mat.colorNode = mix(col, this.brushCol, ring.saturate().mul(0.6));
    mat.emissiveNode = mix(vec3(1.2, 0.1, 0.0), vec3(3.8, 1.1, 0.07), seam).mul(glow).mul(lm).add(vec3(1.6, 0.3, 0.04).mul(embers)).add(this.brushCol.mul(ring).mul(0.35));
    mat.roughnessNode = mix(mix(float(0.96), 0.4, wet), 0.72, snowM); mat.metalnessNode = float(0);
    const bump = n2.ba.sub(0.5).mul(0.85).add(n3.ba.sub(0.5).mul(0.6)).mul(mix(float(0.55), 1.5, max(rockA, trample.mul(0.5)))).mul(smoothstep(170, 30, P.distance(cameraPosition)));
    mat.normalNode = transformNormalToView(normalize(vec3(normalGeometry.x.sub(bump.x), normalGeometry.y, normalGeometry.z.sub(bump.y))));
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(N * N * 3); this.nor = new Float32Array(N * N * 3); const idx = new Uint32Array((N - 1) * (N - 1) * 6);
    for (let j = 0, q = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; if ((i + j) & 1) { idx.set([a, a + N, a + 1, a + 1, a + N, a + N + 1], q); } else idx.set([a, a + N, a + N + 1, a, a + N + 1, a + 1], q); q += 6; }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 420);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.receiveShadow = this.mesh.castShadow = true; scene.add(this.mesh);
    this.skirt = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.skirt.receiveShadow = false; scene.add(this.skirt);

    // ---- water ----
    const wm = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false }); wm.name = 'water';
    const wp = positionWorld.xz, tt = this.time, inF = smoothstep(HALF, HALF - 20, max(wp.x.abs(), wp.y.abs()));
    const depth = mix(float(2.5), texture(this.htex, this.huv(wp)).r.negate(), inF).toVar();
    const w1 = texture(noise, wp.mul(0.052).add(vec2(tt.mul(0.021), tt.mul(0.006)))).ba, w2 = texture(noise, wp.mul(0.13).add(vec2(tt.mul(0.034), tt.mul(-0.017)))).ba, w3 = texture(noise, wp.mul(0.41).add(vec2(tt.mul(0.05), tt.mul(0.04)))).ba;
    const far = smoothstep(260, 40, positionWorld.distance(cameraPosition)), nn = w1.add(w2).add(w3).sub(1.5).mul(0.28).mul(far.mul(0.8).add(0.2)), wn = normalize(vec3(nn.x, 1, nn.y));
    const vd = normalize(positionWorld.sub(cameraPosition)), fres = pow(saturate(dot(vd.negate(), wn)).oneMinus(), 4).mul(0.92).add(0.045), r0 = reflect(vd, wn), rf = sky.gradient(normalize(vec3(r0.x, max(r0.y, 0.03), r0.z)));
    const foamN = texture(noise, wp.mul(0.23).add(vec2(tt.mul(0.03), 0))).r, foam = smoothstep(0.34, 0.0, depth.add(foamN.sub(0.5).mul(0.55))).mul(smoothstep(0.35, 0.65, texture(noise, wp.mul(0.6).sub(vec2(tt.mul(0.05), 0))).r)).mul(smoothstep(-0.25, 0.05, depth));
    const amb = mix(float(1), 0.12, U.night), body = mix(vec3(0.07, 0.2, 0.19), vec3(0.012, 0.055, 0.085), smoothstep(0.2, 2.6, depth)).mul(amb).mul(U.hor.mul(0.5).add(0.6));
    const spec = pow(saturate(dot(r0, U.dir)), 420).mul(9).add(pow(saturate(dot(r0, U.dir)), 60).mul(0.35)), a = smoothstep(0.0, 1.5, depth).mul(0.62).add(0.26);
    wm.colorNode = vec3(0); wm.roughnessNode = float(1); wm.metalnessNode = float(0); wm.envMapIntensity = 0;
    wm.emissiveNode = mix(body, rf, fres).add(U.sun.mul(spec)).add(vec3(0.75, 0.8, 0.82).mul(amb).mul(foam).mul(0.75));
    wm.opacityNode = max(max(a, fres), foam.mul(0.9)).mul(smoothstep(-0.12, 0.04, depth));
    const wg = new THREE.PlaneGeometry(4200, 4200, 1, 1); wg.rotateX(-Math.PI / 2); this.water = new THREE.Mesh(wg, wm); this.water.position.y = 0; this.water.renderOrder = 2; scene.add(this.water);

    this.grass = this.makeGrass(noise, sky, 104, 250, 1); this.lawn = this.makeGrass(noise, sky, 30, 190, 0); this.rebuild();
    void attribute; void cos; void exp; void min; void mx_noise_float; void normalView; void positionGeometry; void varying; void vec4; void floor; void fract;
  }

  makeGrass(noise, sky, L, n, far) {
    const blades = far ? 4 : 5, thin = far ? 1 : 0.52, r = mulberry(31), g = new THREE.InstancedBufferGeometry(), pos = [], idx = [], tip = [];
    for (let b = 0; b < blades; b++) { const a = r() * 6.28, ox = (r() - 0.5) * (far ? 0.36 : 0.2), oz = (r() - 0.5) * (far ? 0.36 : 0.2), w = (0.022 + r() * 0.018) * thin, h = 0.2 + r() * 0.22, lean = 0.05 + r() * 0.14, c = Math.cos(a), s = Math.sin(a), la = r() * 6.28, lx = Math.cos(la) * lean, lz = Math.sin(la) * lean, v = pos.length / 3;
      for (const [k, t] of [[-1, 0], [1, 0], [-0.7, 0.55], [0.7, 0.55], [0, 1]]) { pos.push(ox + c * w * k + lx * t * t, h * t, oz + s * w * k + lz * t * t); tip.push(t); } idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1)); g.setIndex(idx);
    const inst = new Float32Array(n * n * 4), order = Array.from({ length: n * n }, (_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]]; } // shuffled so lowering the count thins evenly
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
    mat.colorNode = mix(mix(this.grassColor(bv).mul(far ? tv.mul(1.25).add(0.62) : tv.mul(1.5).add(0.32)).mul(mix(vec3(0.86, 1.02, 0.8), vec3(1.16, 1.04, 0.9), fl)), vec3(0.6, 0.66, 0.74), sn.mul(tv)), fc, flower); mat.roughnessNode = float(0.9);
    const view = normalize(positionWorld.sub(cameraPosition)); mat.emissiveNode = this.grassColor(bv).mul(sky.u.sun).mul(pow(saturate(dot(view, sky.u.dir)), 3).mul(tv).mul(1.1));   // light through blades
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

  buildSkirt() { // rings of terrain from the arena edge out to the mountains
    const per = 600, rings = 110, w = this.w, pos = [], nor = [], idx = [];
    const edge = (k) => { const s = k / per * 4, q = s | 0, t = (s - q) * 2 - 1; return q === 0 ? [t, -1] : q === 1 ? [1, t] : q === 2 ? [-t, 1] : [-1, -t]; };
    for (let r = 0; r < rings; r++) { const f = r / (rings - 1), R = r === 0 ? HALF - 3 : HALF * (1 + Math.pow(f, 1.45) * 6.4); for (let k = 0; k < per; k++) { const [a, b] = edge(k), l = Math.hypot(a, b), rd = Math.min(1, f * 2.2), x = a * R * (1 - rd + rd / l * 1.15), z = b * R * (1 - rd + rd / l * 1.15), h = w.base(x, z); const e = 2 + f * 9; let nx = w.base(x - e, z) - w.base(x + e, z), nz = w.base(x, z - e) - w.base(x, z + e); const s = Math.hypot(nx, 2 * e, nz); pos.push(x, r === 0 ? h - 0.9 : h, z); nor.push(nx / s, 2 * e / s, nz / s); } }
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
