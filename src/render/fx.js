// Particles (stateless, animated in the vertex shader), projectiles, spent arrows and ward domes.
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, cross, dot, exp, float, fract, length, max, mix, normalView, normalize, positionGeometry, positionViewDirection, positionWorld, pow, saturate, sin, smoothstep, texture, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { EV, PK, PSTRIDE, TEAMS } from '../shared/units.js';

const CAP = 16384, R = Math.random, TAU = 6.2832;
export class Fx {
  constructor(scene, noise, sky, world) {
    this.w = world; this.time = uniform(0); this.now = 0; this.head = 0; this.lo = 1e9; this.hi = -1; this.scene = scene; this.quality = 1; this.focus = new THREE.Vector3();
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.arr = new Float32Array(CAP * 16).fill(-1e6); for (let i = 0; i < CAP; i++) this.arr[i * 16 + 7] = 0.001; this.ib = new THREE.InstancedInterleavedBuffer(this.arr, 16, 1); this.ib.setUsage(THREE.DynamicDrawUsage); ['p0', 'p1', 'p2', 'p3'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4))); g.instanceCount = CAP; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    // p0: origin, birth | p1: velocity or axis, life | p2: rgb, additive | p3: size0, size1, gravity, mode (0 billboard, 1 streak, 2 static segment)
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }); m.name = 'particles'; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    const p0 = attribute('p0', 'vec4'), p1 = attribute('p1', 'vec4'), p2 = attribute('p2', 'vec4'), p3 = attribute('p3', 'vec4');
    const age = this.time.sub(p0.w).div(p1.w), vAge = varying(age), vCol = varying(p2), vSeed = varying(fract(p0.x.mul(7.31).add(p0.z.mul(3.17)).add(p0.w.mul(13.7)))), vMode = varying(p3.w);
    m.vertexNode = Fn(() => {
      const t = max(this.time.sub(p0.w), 0).toVar(), alive = age.greaterThanEqual(0).and(age.lessThan(1)), a = saturate(age), q = positionGeometry, drag = float(1).sub(exp(t.mul(-1.6))).div(1.6);
      const size = mix(p3.x, p3.y, pow(a, 0.6)).toVar(), c = p0.xyz.add(p1.xyz.mul(drag)).add(vec3(0, p3.z.mul(t).mul(t).mul(0.5), 0)).toVar(), out = vec4(0, 0, 2, 1).toVar();
      If(alive, () => {
        If(p3.w.lessThan(0.5), () => { const vp = cameraViewMatrix.mul(vec4(c, 1)).toVar(), an = p0.x.mul(9).add(t.mul(p0.z.mul(3.3).sin()).mul(0.9)); vp.x.addAssign(q.x.mul(cos(an)).sub(q.y.mul(sin(an))).mul(size)); vp.y.addAssign(q.x.mul(sin(an)).add(q.y.mul(cos(an))).mul(size)); out.assign(cameraProjectionMatrix.mul(vp)); })
          .Else(() => { const ax = p1.xyz.toVar(); If(p3.w.lessThan(1.5), () => { ax.assign(p1.xyz.mul(exp(t.mul(-1.6))).add(vec3(0, p3.z.mul(t), 0)).mul(0.055)); }).Else(() => { c.assign(p0.xyz.add(p1.xyz.mul(0.5))); }); const sd = normalize(cross(ax, cameraPosition.sub(c)).add(vec3(1e-5, 0, 0))); out.assign(cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(c.add(ax.mul(q.y)).add(sd.mul(q.x.mul(size))), 1))); });
      });
      return out;
    })();
    const u = uv().sub(0.5), rr = length(u).mul(2), n = texture(noise, uv().mul(0.33).add(vec2(vSeed, vSeed.mul(3.7))).add(vec2(0, vAge.mul(-0.12)))).r, body = smoothstep(1, 0.15, rr.add(n.sub(0.5).mul(1.35)));
    const fade = smoothstep(0, 0.07, vAge).mul(smoothstep(1, 0.35, vAge)), soft = mix(body, smoothstep(0.5, 0, u.x.abs()).mul(smoothstep(0.5, 0.36, u.y.abs())), smoothstep(0.4, 0.6, vMode)), al = soft.mul(fade).mul(mix(0.62, 1, vCol.w));
    const lit = mix(vec3(1), sky.u.hor.mul(0.45).add(sky.u.sun.mul(0.75)).mul(mix(1, 0.16, sky.u.night)), vCol.w.oneMinus());
    const heat = mix(vCol.rgb, vCol.rgb.mul(vec3(1.25, 0.55, 0.22)), smoothstep(0.1, 0.75, vAge).mul(vCol.w)); // flames redden as they cool
    const puff = mix(float(1), n.mul(2.1).add(uv().y.mul(0.9)).sub(0.45).max(0.25), vCol.w.oneMinus().mul(smoothstep(0.5, 0.3, vMode))); // smoke catches light on top
    m.outputNode = vec4(heat.mul(lit).mul(puff).mul(al), al.mul(vCol.w.oneMinus()));
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; scene.add(this.mesh);

    // missiles in flight and arrows left standing: detailed shaft, steel broadhead tip & 3 feather fletching vanes
    const arrowGeo = () => {
      const P = [], N = [], C = [], I = [];
      const add = (g, colFn) => {
        const o = P.length / 3, p = g.attributes.position, n = g.attributes.normal;
        for (let i = 0; i < p.count; i++) {
          P.push(p.getX(i), p.getY(i), p.getZ(i));
          N.push(n.getX(i), n.getY(i), n.getZ(i));
          C.push(...colFn(p, i));
        }
        if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o);
        else for (let i = 0; i < p.count; i++) I.push(i + o);
      };
      const sh = new THREE.CylinderGeometry(0.014, 0.016, 0.86, 8); sh.rotateX(Math.PI / 2); sh.translate(0, 0, -0.02);
      add(sh, () => [0.34, 0.22, 0.11]);
      const hd = new THREE.ConeGeometry(0.036, 0.16, 4); hd.rotateX(Math.PI / 2); hd.scale(1, 0.48, 1); hd.translate(0, 0, 0.47);
      add(hd, () => [0.68, 0.72, 0.78]);
      for (let k = 0; k < 3; k++) {
        const fl = new THREE.BoxGeometry(0.004, 0.048, 0.16); fl.translate(0, 0.026, -0.36); fl.rotateZ(k * Math.PI * 2 / 3);
        add(fl, () => [0.82, 0.78, 0.68]);
      }
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g2.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g2.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g2.setIndex(I);
      return g2;
    };
    const shaft = arrowGeo(), mt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 });
    const mk = (geo, mat, cap, sh = true) => { const o = new THREE.InstancedMesh(geo, mat, cap); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.count = 0; o.frustumCulled = false; o.castShadow = sh; scene.add(o); return o; };
    this.arrows = mk(shaft, mt, 3000); this.stuck = mk(shaft, mt, 2600, false); this.stuckN = 0;
    const rock = new THREE.IcosahedronGeometry(1, 2); { const p = rock.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.84 + 0.24 * Math.sin(p.getX(i) * 5 + p.getY(i) * 7 + p.getZ(i) * 3) + 0.08 * Math.cos(p.getX(i) * 11 - p.getZ(i) * 9); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } rock.computeVertexNormals(); }
    this.stones = mk(rock, new THREE.MeshStandardMaterial({ color: '#77736b', roughness: 0.95 }), 400); const hot = new THREE.MeshBasicNodeMaterial(); hot.colorNode = vec3(6, 2.4, 0.5); this.fire = mk(new THREE.IcosahedronGeometry(1, 2), hot, 300, false); this.webs = mk(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 1, flatShading: true }), 300);
    const dm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }); const fr = pow(saturate(dot(normalView, positionViewDirection).abs()).oneMinus(), 2.4), hx = texture(noise, positionWorld.xy.add(positionWorld.z).mul(0.09).add(this.time.mul(0.05))).r;
    dm.colorNode = vec3(0.35, 0.75, 1.0).mul(fr.mul(1.5).add(smoothstep(0.53, 0.6, hx).mul(0.32)).add(0.035)); this.domes = mk(new THREE.SphereGeometry(7, 40, 20), dm, 64, false); this.domes.renderOrder = 9;
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3(); this.D = new THREE.Vector3(); this.Z = new THREE.Vector3(0, 0, 1);
    this.flash = new THREE.PointLight('#ff9040', 0, 60, 1.6); scene.add(this.flash); void positionWorld; void max;
    this.teamC = TEAMS.map((t) => new THREE.Color(t.color));
  }
  emit(x, y, z, vx, vy, vz, life, r, g, b, add, s0, s1, grav, mode = 0, delay = 0) {
    const i = this.head; this.head = (this.head + 1) % CAP; const a = this.arr, o = i * 16;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = this.now + delay; a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = life; a[o + 8] = r; a[o + 9] = g; a[o + 10] = b; a[o + 11] = add; a[o + 12] = s0; a[o + 13] = s1; a[o + 14] = grav; a[o + 15] = mode; if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
  }
  // detail thins out with distance so a huge battle seen from above stays cheap
  n(x, y, z, k) { const d = Math.hypot(x - this.cam.x, y - this.cam.y, z - this.cam.z), v = k * this.quality * Math.min(1, 55 / (d + 8)); return Math.floor(v) + (R() < v % 1 ? 1 : 0); }
  dust(x, y, z, s, k = 5, up = 1) { for (let q = this.n(x, y, z, k); q > 0; q--) { const a = R() * TAU, v = s * (0.6 + R()); this.emit(x + Math.cos(a) * s * 0.4, y + 0.15, z + Math.sin(a) * s * 0.4, Math.cos(a) * v, (0.4 + R() * 0.9) * up * Math.sqrt(s), Math.sin(a) * v, 0.9 + R() * 1.1, 0.42, 0.34, 0.24, 0, 0.35 * s, 1.5 * s, -0.4); } }
  flame(x, y, z, s, k, life = 0.7) { for (let q = this.n(x, y, z, k); q > 0; q--) this.emit(x + (R() - 0.5) * s, y + R() * s * 0.6, z + (R() - 0.5) * s, (R() - 0.5) * s, 0.8 + R() * 1.6 * s, (R() - 0.5) * s, life * (0.6 + R() * 0.7), 3.2, 1.45, 0.35, 0.92, 0.35 * s + 0.12, 0.12 * s, 1.2); }
  bolt(ax, ay, az, bx, by, bz, w, col, life) { const n = Math.max(4, Math.min(16, Math.round(Math.hypot(bx - ax, by - ay, bz - az) / 1.1))); let px = ax, py = ay, pz = az; const j = Math.hypot(bx - ax, by - ay, bz - az) / n * 0.55; for (let i = 1; i <= n; i++) { const t = i / n, e = i === n ? 0 : 1, x = ax + (bx - ax) * t + (R() - 0.5) * 2 * j * e, y = ay + (by - ay) * t + (R() - 0.5) * 2 * j * e, z = az + (bz - az) * t + (R() - 0.5) * 2 * j * e; this.emit(px, py, pz, x - px, y - py, z - pz, life, ...col, 1, w, w * 0.4, 0, 2); if (R() < 0.3) this.emit(x, y, z, (R() - 0.5) * j * 3, (R() - 0.7) * j * 3, (R() - 0.5) * j * 3, life * 0.7, ...col, 1, w * 0.5, 0.01, 0, 2); px = x; py = y; pz = z; } }
  blast(x, y, z, r, kind) {
    if (kind === 4) { for (let q = 0; q < 8; q++) { const a = R() * TAU; this.emit(x, y + 0.4, z, Math.cos(a) * 2, 1 + R(), Math.sin(a) * 2, 0.8, 0.9, 0.9, 0.88, 0, 0.12, 0.9, -5); } return; }
    if (kind === 2) { this.dust(x, y, z, Math.sqrt(r) * 1.1, 10 + r * 5, 1.4); for (let q = this.n(x, y, z, r * 9); q > 0; q--) { const a = R() * TAU, v = 2 + R() * r * 2; this.emit(x, y + 0.2, z, Math.cos(a) * v, 3 + R() * 6, Math.sin(a) * v, 1 + R(), 0.14, 0.1, 0.06, 0, 0.1 + R() * 0.16, 0.1, -14); } return; }
    if (kind === 3) { // meteor: shock ring, dirt curtain and a standing smoke column
      for (let q = this.n(x, y, z, 260) + 40; q > 0; q--) { const a = R() * TAU, v = r * (2.4 + R() * 0.5); this.emit(x + Math.cos(a) * r * 0.4, y + 0.6 + R(), z + Math.sin(a) * r * 0.4, Math.cos(a) * v, 1.5 + R() * 2, Math.sin(a) * v, 0.9 + R() * 0.7, 0.4, 0.33, 0.24, 0, r * 0.14, r * 0.5, 0.2); }
      for (let q = this.n(x, y, z, 320) + 40; q > 0; q--) { const a = R() * TAU, v = r * (0.3 + R() * 1.2); this.emit(x, y + 0.5, z, Math.cos(a) * v, r * (1.2 + R() * 2.2), Math.sin(a) * v, 1.6 + R() * 1.4, 0.13, 0.09, 0.055, 0, 0.15 + R() * 0.5, 0.2, -13); }
      for (let q = 0; q < 90; q++) { const h = R(), a = R() * TAU, w = r * (0.15 + h * 0.4) * R(); this.emit(x + Math.cos(a) * w, y + 1, z + Math.sin(a) * w, Math.cos(a) * w * 0.5, r * (0.35 + h * 1.15), Math.sin(a) * w * 0.5, 3.5 + R() * 4, 0.05 + h * 0.09, 0.045 + h * 0.085, 0.042 + h * 0.08, 0, r * 0.35, r * (0.9 + h * 0.7), 0.15, 0, R() * 0.7); }
      for (let q = 0; q < 60; q++) { const a = R() * TAU, w = r * R() * 0.7; this.emit(x + Math.cos(a) * w, y + 0.5, z + Math.sin(a) * w, Math.cos(a) * w * 0.6, r * (0.5 + R() * 1.3), Math.sin(a) * w * 0.6, 0.7 + R() * 0.9, 6, 2.4, 0.5, 0.94, r * 0.35, r * 0.8, 0.5); }
    }
    const big = kind === 3 ? 2.6 : 1, K = kind === 1 ? [2.2, 2.8, 5] : [5, 2.2, 0.55];
    this.emit(x, y + r * 0.2, z, 0, 0, 0, 0.16 * big, K[0] * 2, K[1] * 2, K[2] * 2, 1, r * 0.8, r * 3.4, 0);
    for (let q = this.n(x, y, z, 46 * big); q > 0; q--) { const a = R() * TAU, e = R(), v = r * (0.7 + R() * 2.1); this.emit(x + Math.cos(a) * r * 0.2, y + 0.4, z + Math.sin(a) * r * 0.2, Math.cos(a) * v, e * r * 2.4, Math.sin(a) * v, 0.35 + R() * 0.55 * big, ...K, 0.94, r * 0.3, r * 0.75, 0.6); }
    for (let q = this.n(x, y, z, 26 * big); q > 0; q--) { const a = R() * TAU, v = r * (0.3 + R() * 0.8); this.emit(x, y + r * 0.2, z, Math.cos(a) * v, r * (0.4 + R() * 0.8), Math.sin(a) * v, 1.6 + R() * 2 * big, 0.09, 0.08, 0.075, 0, r * 0.4, r * 1.35, 0.7, 0, 0.08 + R() * 0.2); }
    for (let q = this.n(x, y, z, 42 * big); q > 0; q--) { const a = R() * TAU, v = r * (2 + R() * 4.5); this.emit(x, y + 0.3, z, Math.cos(a) * v, 3 + R() * r * 3.4, Math.sin(a) * v, 0.6 + R() * 0.9, K[0], K[1], K[2], 1, 0.07 * Math.sqrt(big * r), 0.02, -13, 1); }
    this.light(x, y + r * 0.6, z, kind === 1 ? '#8fb4ff' : '#ff8a36', r * 190 * big);
  }
  light(x, y, z, c, i) { if (i < this.flash.intensity) return; this.flash.position.set(x, y, z); this.flash.color.set(c); this.flash.intensity = i; this.flash.distance = 30 + Math.sqrt(i); }
  event(t, e, o) {
    const x = e[o + 1], y = e[o + 2], z = e[o + 3], a = e[o + 4], b = e[o + 5], c = e[o + 6], d = e[o + 7];
    if (t === EV.HIT) {
      if (d === 1) for (let q = this.n(x, y, z, 5); q > 0; q--) this.emit(x, y, z, (R() - 0.5) * 5 + a * 2, R() * 4, (R() - 0.5) * 5 + b * 2, 0.22 + R() * 0.25, 4, 2.7, 1.1, 1, 0.035, 0.01, -9, 1);
      else if (d === 3) for (let q = 0; q < 4; q++) this.emit(x, y, z, (R() - 0.5) * 3, R() * 3, (R() - 0.5) * 3, 0.35, 0.6, 1.5, 2.4, 1, 0.12, 0.3, 0);
      else { const k = Math.min(9, 2 + c * 0.06), g = d === 2; for (let q = this.n(x, y, z, k); q > 0; q--) this.emit(x, y, z, a * (1.5 + R() * 3) + (R() - 0.5) * 2, R() * 2.6, b * (1.5 + R() * 3) + (R() - 0.5) * 2, 0.4 + R() * 0.4, g ? 0.12 : 0.24, g ? 0.16 : 0.012, g ? 0.03 : 0.01, 0, 0.07, 0.2, -10); }
    } else if (t === EV.BLAST) { this.blast(x, y, z, a, b); if (b === 0 || b === 3 || b === 1) { this.w.stampMask(x, z, a * 1.15, 0, b === 1 ? 90 : 150); this.maskDirty = true; } }
    else if (t === EV.BOLT) { const gl = d === 1; this.bolt(x, y, z, a, b, c, gl ? 0.75 : 0.13, gl ? [5, 6, 11] : [2.4, 3.6, 8], gl ? 0.38 : 0.24); if (gl) this.bolt(x, y, z, a, b, c, 0.4, [6, 7, 12], 0.2); this.light(a, b + 1, c, '#a8c4ff', gl ? 5000 : 420); }
    else if (t === EV.FIRE) { const L = Math.hypot(a, b, c); for (let q = this.n(x, y, z, 15) + 3; q > 0; q--) { const s = 1.35 + R() * 0.5, sp = 0.13, dl = R() * 0.07; this.emit(x + (R() - 0.5) * 0.3, y + (R() - 0.5) * 0.3, z + (R() - 0.5) * 0.3, (a + (R() - 0.5) * L * sp) * s * 1.55, (b + (R() - 0.5) * L * sp) * s * 1.55, (c + (R() - 0.5) * L * sp) * s * 1.55, 0.6 + R() * 0.35, 4.6, 1.9, 0.42, 0.93, 0.45, 3.3, 1.5, 0, dl); } if (R() < 0.5) this.emit(x + a, y + b + 1, z + c, (R() - 0.5) * 3, 2.5 + R() * 2, (R() - 0.5) * 3, 2.4 + R(), 0.07, 0.065, 0.06, 0, 1.6, 5, 0.5); this.light(x + a * 0.7, y + b * 0.7 + 1.5, z + c * 0.7, '#ff7a2a', 650); this.w.stampMask(x + a, z + c, 3.8, 0, 26); this.maskDirty = true; this.flame(x + a, y + b, z + c, 2.4, 3, 1.2); }
    else if (t === EV.DUST) this.dust(x, y, z, a, 3);
    else if (t === EV.SPLASH) for (let q = this.n(x, 0, z, 5 + a * 6); q > 0; q--) { const k = R() * TAU, v = 0.6 + R() * a; this.emit(x + Math.cos(k) * a * 0.3, 0.05, z + Math.sin(k) * a * 0.3, Math.cos(k) * v, 1.5 + R() * 2 * Math.sqrt(a), Math.sin(k) * v, 0.5 + R() * 0.3, 0.72, 0.8, 0.85, 0, 0.1, 0.35, -9); }
    else if (t === EV.STICK) { const m = this.stuck, i = this.stuckN++ % 2600; this.D.set(a, b, c).normalize(); this.Q.setFromUnitVectors(this.Z, this.D); const L = d === PK.PILUM ? 1.8 : 0.78; this.P.set(x, y, z).addScaledVector(this.D, -L * 0.32); this.M.compose(this.P, this.Q, this.S.set(1, 1, L)); m.setMatrixAt(i, this.M); m.count = Math.max(m.count, i + 1); m.instanceMatrix.needsUpdate = true; }
    else if (t === EV.BLINK) for (let q = 0; q < 34; q++) { const k = R() * TAU, h = R() * 2; this.emit(x + Math.cos(k) * 0.6, y - 1 + h, z + Math.sin(k) * 0.6, Math.cos(k + 1.5) * 2, 1 + R() * 2, Math.sin(k + 1.5) * 2, 0.5 + R() * 0.5, 1.6, 0.9, 3.6, 1, 0.16, 0.03, 0); }
    else if (t === EV.CAST) for (let q = 0; q < 30; q++) { const k = R() * TAU; this.emit(x, y, z, Math.cos(k) * 7, R() * 5, Math.sin(k) * 7, 0.6, 0.6, 1.6, 3, 1, 0.2, 0.05, 0); }
    else if (t === EV.RISE) { if (c === 1) { const T = this.teamC[b]; for (let q = this.n(x, y, z, 9); q > 0; q--) this.emit(x + (R() - 0.5) * 0.8, y + R(), z + (R() - 0.5) * 0.8, 0, 2 + R() * 3, 0, 0.5 + R() * 0.4, T.r * 2.2, T.g * 2.2, T.b * 2.2, 1, 0.07, 0.02, 0, 1); } else for (let q = this.n(x, y, z, 14); q > 0; q--) this.emit(x + (R() - 0.5), y + 0.2, z + (R() - 0.5), (R() - 0.5), 0.6 + R(), (R() - 0.5), 1.4, 0.16, 0.42, 0.07, 0.45, 0.3, 1.2, 0.2); }
  }
  missiles(P, n, back, dt) {
    let a = 0, s = 0, f = 0, w = 0;
    for (let i = 0, o = 0; i < n; i++, o += PSTRIDE) {
      const k = P[o + 6], x = P[o] - P[o + 3] * back, y = P[o + 1] - P[o + 4] * back, z = P[o + 2] - P[o + 5] * back; this.D.set(P[o + 3], P[o + 4], P[o + 5]).normalize(); this.Q.setFromUnitVectors(this.Z, this.D); this.P.set(x, y, z);
      if (k <= PK.PILUM) { if (a < 3000) this.arrows.setMatrixAt(a++, this.M.compose(this.P, this.Q, k ? this.S.set(1.2, 1.2, 1.9) : this.S.set(1, 1, 0.85))); }
      else if (k === PK.FIREBALL || k === PK.METEOR) { const q = k === PK.METEOR ? 3.2 : 0.32; if (f < 300) this.fire.setMatrixAt(f++, this.M.compose(this.P, this.Q, this.S.setScalar(q))); if (dt > 0) { this.flame(x, y, z, k === PK.METEOR ? 6 : 0.9, k === PK.METEOR ? 26 : 4, 0.6); if (k === PK.METEOR) { this.emit(x, y, z, (R() - 0.5) * 3, 1, (R() - 0.5) * 3, 3, 0.08, 0.07, 0.07, 0, 3, 9, 0.4); this.light(x, y, z, '#ff8030', 5000); } } }
      else if (k === PK.WEB) { if (w < 300) this.webs.setMatrixAt(w++, this.M.compose(this.P, this.Q, this.S.set(0.22, 0.22, 0.4))); }
      else if (s < 400) { this.Q.setFromAxisAngle(this.S.set(0.6, 0.64, 0.48), this.now * 5 + i); this.stones.setMatrixAt(s++, this.M.compose(this.P, this.Q, this.S.setScalar(k === PK.BOULDER ? 0.75 : 0.28))); }
    }
    for (const [m, c] of [[this.arrows, a], [this.stones, s], [this.fire, f], [this.webs, w]]) { m.count = c; m.visible = c > 0; if (c) m.instanceMatrix.needsUpdate = true; }
  }
  setDomes(list) { this.domes.count = Math.min(64, list.length / 3); this.domes.visible = this.domes.count > 0; for (let i = 0; i < this.domes.count; i++) this.domes.setMatrixAt(i, this.M.makeTranslation(list[i * 3], list[i * 3 + 1], list[i * 3 + 2])); if (this.domes.count) this.domes.instanceMatrix.needsUpdate = true; }
  begin(simTime, cam) { this.now = simTime; this.time.value = simTime; this.cam = cam.position; }
  // Subtle sunlit atmospheric dust motes & valley haze wisps around low cinematic camera shots
  ambient(dt, cam, sky) {
    if (this.quality < 0.7 || dt <= 0) return;
    const h = cam.position.y - this.w.h(cam.position.x, cam.position.z);
    if (h > 36) return;
    this.moteAcc = (this.moteAcc || 0) + dt * (this.quality * 16);
    const sc = sky.u.sun.value;
    while (this.moteAcc >= 1) {
      this.moteAcc -= 1;
      const a = R() * TAU, rad = 3 + R() * 24;
      const mx = cam.position.x + Math.cos(a) * rad, mz = cam.position.z + Math.sin(a) * rad;
      const my = Math.max(0.4, this.w.h(mx, mz)) + 0.4 + R() * 9;
      this.emit(mx, my, mz, 0.6 + (R() - 0.5) * 0.5, 0.08 + (R() - 0.5) * 0.14, 0.25 + (R() - 0.5) * 0.5, 2.8 + R() * 2.4, sc.r * 1.4, sc.g * 1.25, sc.b * 0.95, 0.75, 0.035 + R() * 0.04, 0.055 + R() * 0.05, 0.02);
    }
  }
  end(dt) { this.flash.intensity *= Math.exp(-dt * 9); if (this.flash.intensity < 1) this.flash.intensity = 0; this.stuck.visible = this.stuck.count > 0; if (this.hi >= 0) { if (this.ib.updateRanges.length > 40) { this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, CAP * 16); } else this.ib.addUpdateRange(this.lo * 16, (this.hi - this.lo + 1) * 16); this.ib.needsUpdate = true; this.lo = 1e9; this.hi = -1; } }
  clear() { this.stuckN = 0; this.stuck.count = 0; for (let i = 0; i < CAP; i++) this.arr[i * 16 + 3] = -1e6; this.lo = 0; this.hi = CAP - 1; }
}
