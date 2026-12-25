// Analytic sky, clouds, stars, physically grounded PBR IBL environment, light rig and time of day.
import * as THREE from 'three/webgpu';
import { Fn, cameraPosition, dot, exp, float, fog, fract, length, max, mix, normalize, positionWorld, pow, saturate, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { makeNoise } from '../shared/noise.js';

export function noiseTexture(size = 256) {
  const { fbm, noise } = makeNoise(4242), d = new Uint8Array(size * size * 4), P = 8, h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = fbm(x / size * P, y / size * P, 6, P);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = (y * size + x) * 4, u = x / size, v = y / size, a = h[y * size + x], dx = h[y * size + (x + 1) % size] - a, dy = h[((y + 1) % size) * size + x] - a;
    d[o] = Math.max(0, Math.min(255, 127.5 + a * 190)); d[o + 1] = Math.max(0, Math.min(255, 127.5 + noise(u * 64, v * 64, 64) * 120)); d[o + 2] = Math.max(0, Math.min(255, 127.5 + dx * 1900)); d[o + 3] = Math.max(0, Math.min(255, 127.5 + dy * 1900));
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const c = (h) => new THREE.Color(h);
export const TIMES = {
  Dawn: { az: 1.15, el: 0.2, sun: c('#ffc091'), si: 3.7, zen: c('#4b7cb5'), hor: c('#f3c49d'), fog: c('#d8beac'), hemi: 0.92, gnd: c('#685d48'), night: 0, exp: 1.2, fd: 0.00046 },
  Noon: { az: 0.72, el: 0.88, sun: c('#fff3de'), si: 5.4, zen: c('#2b6cc0'), hor: c('#b6d4eb'), fog: c('#b0cbe0'), hemi: 0.6, gnd: c('#706c4b'), night: 0, exp: 0.82, fd: 0.00025 },
  Dusk: { az: -2.2, el: 0.115, sun: c('#ff9858'), si: 4.0, zen: c('#385092'), hor: c('#ed9e72'), fog: c('#9b8694'), hemi: 1.42, gnd: c('#635252'), night: 0.12, exp: 1.36, fd: 0.0006 },
  Night: { az: 0.6, el: 0.62, sun: c('#9db9ff'), si: 1.25, zen: c('#070d22'), hor: c('#1a2b4c'), fog: c('#16223c'), hemi: 0.98, gnd: c('#19202e'), night: 1, exp: 1.65, fd: 0.00078 },
};

export class Sky {
  constructor(scene, renderer, noise) {
    this.scene = scene; this.renderer = renderer;
    const U = this.u = {
      dir: uniform(new THREE.Vector3(0, 1, 0)), sun: uniform(c('#fff')), zen: uniform(c('#48f')),
      hor: uniform(c('#abc')), fog: uniform(c('#abc')), gnd: uniform(c('#685d48')),
      night: uniform(0), fd: uniform(0.001), time: uniform(0), amb: uniform(1),
    };
    // smooth gradient plus sun glow: also used for fog and water reflections
    this.gradient = Fn(([d]) => {
      const h = max(d.y, 0), s = saturate(dot(d, U.dir)), low = pow(h.oneMinus(), 5);
      const base = mix(U.zen, U.hor, low.add(pow(h.oneMinus(), 2).mul(0.18)).saturate());
      const g = U.sun.mul(pow(s, 6).mul(0.11).add(pow(s, 48).mul(0.36)).mul(mix(1, 0.35, U.night)).mul(low.mul(0.8).add(0.35)));
      return base.add(g);
    });
    const dome = Fn(([d]) => {
      const col = this.gradient(d).toVar(), s = saturate(dot(d, U.dir));
      const uv = d.xz.div(max(d.y, 0.02).add(0.09)), w = U.time.mul(0.0022);
      const n = texture(noise, uv.mul(0.055).add(w)).r.mul(0.56)
        .add(texture(noise, uv.mul(0.17).add(w.mul(1.7))).r.mul(0.28))
        .add(texture(noise, uv.mul(0.48).sub(w)).r.mul(0.11))
        .add(texture(noise, uv.mul(1.15).add(w.mul(0.8))).r.mul(0.05));
      const cover = smoothstep(0.49, 0.68, n).mul(smoothstep(0.015, 0.2, d.y)).mul(0.9), thick = smoothstep(0.54, 0.85, n);
      const silver = U.sun.mul(pow(s, 14).mul(0.58).add(pow(s, 5).mul(0.14)).mul(thick.oneMinus().mul(0.6).add(0.4)));
      const lit = mix(U.hor.mul(0.75).add(U.sun.mul(0.64)), U.zen.mul(0.52).add(U.hor.mul(0.4)), thick.mul(0.78)).add(silver);
      const stars = pow(texture(noise, uv.mul(3.1)).g, 22).mul(340).mul(fract(sin(uv.x.mul(91).add(uv.y.mul(37))).mul(0.5).add(U.time.mul(0.1))).mul(0.5).add(0.5)).mul(U.night).mul(smoothstep(0.05, 0.4, d.y));
      col.addAssign(vec3(0.8, 0.9, 1).mul(stars));
      col.addAssign(U.sun.mul(smoothstep(0.99935, 0.9997, dot(d, U.dir)).mul(mix(16, 3.5, U.night))));
      return mix(col, lit.mul(mix(1, 0.32, U.night)), cover);
    });
    const geo = new THREE.SphereGeometry(3000, 64, 32), mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
    mat.colorNode = dome(normalize(positionWorld.sub(cameraPosition)));
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; scene.add(this.mesh);

    // Physically grounded PBR IBL environment dome: bright sky + crisp solar specular lobe + warm earth bounce
    const envCol = Fn(([d]) => {
      const s = saturate(dot(d, U.dir));
      const skyPart = this.gradient(vec3(d.x, max(d.y, 0.001), d.z))
        .add(U.sun.mul(pow(s, 28).mul(1.8).add(pow(s, 180).mul(6.5)).mul(mix(1, 0.25, U.night))));
      const groundPart = mix(U.gnd.mul(0.42), U.hor.mul(0.48), smoothstep(-0.42, 0.02, d.y));
      return mix(groundPart, skyPart, smoothstep(-0.04, 0.06, d.y)).mul(U.amb);
    });
    const m2 = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false });
    m2.colorNode = envCol(normalize(positionWorld));
    this.envScene = new THREE.Scene();
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24), m2));
    this.pmrem = new THREE.PMREMGenerator(renderer);

    const v = positionWorld.sub(cameraPosition), dist = length(v), dir = v.div(dist);
    const hf = exp(max(positionWorld.y, 0).mul(-0.012)).mul(0.8).add(0.2);
    this.fogAmount = exp(max(dist.sub(38), 0).mul(U.fd).mul(hf).negate()).oneMinus();
    const fogCol = mix(U.fog, this.gradient(vec3(dir.x, max(dir.y, 0.02), dir.z)), smoothstep(160, 1400, dist)); this.fogColor = fogCol;
    scene.fogNode = fog(fogCol, this.fogAmount);

    this.light = new THREE.DirectionalLight('#fff', 4); this.light.castShadow = true; this.light.shadow.mapSize.set(2048, 2048); this.light.shadow.normalBias = 0.08; this.light.shadow.bias = -0.00035; this.light.shadow.radius = 2; scene.add(this.light, this.light.target);
    this.hemi = new THREE.HemisphereLight('#fff', '#776', 0.5); scene.add(this.hemi);
    this.cur = { ...TIMES.Noon, sun: c('#fff'), zen: c('#fff'), hor: c('#fff'), fog: c('#fff'), gnd: c('#fff') }; this.exposure = 1; this.set('Dawn', true); void float; void vec2; void vec4;
  }
  set(name, now = false) { this.name = name; this.to = TIMES[name]; this.from = { ...this.cur, sun: this.cur.sun.clone(), zen: this.cur.zen.clone(), hor: this.cur.hor.clone(), fog: this.cur.fog.clone(), gnd: this.cur.gnd.clone() }; this.t = now ? 1 : 0; this.envAt = 0; this.apply(); }
  apply() {
    const k = this.t * this.t * (3 - 2 * this.t), a = this.from, b = this.to, C = this.cur, U = this.u;
    for (const n of ['az', 'el', 'si', 'hemi', 'night', 'exp', 'fd']) C[n] = a[n] + (b[n] - a[n]) * k;
    for (const n of ['sun', 'zen', 'hor', 'fog', 'gnd']) C[n].copy(a[n]).lerp(b[n], k);
    U.dir.value.set(Math.sin(C.az) * Math.cos(C.el), Math.sin(C.el), Math.cos(C.az) * Math.cos(C.el));
    U.sun.value.copy(C.sun); U.zen.value.copy(C.zen); U.hor.value.copy(C.hor); U.fog.value.copy(C.fog); U.gnd.value.copy(C.gnd); U.night.value = C.night; U.fd.value = C.fd; U.amb.value = 1;
    this.light.color.copy(C.sun); this.light.intensity = C.si; this.hemi.color.copy(C.zen).lerp(C.hor, 0.4); this.hemi.groundColor.copy(C.gnd); this.hemi.intensity = C.hemi; this.exposure = C.exp;
    this.dirty = true;
  }
  update(dt, time, focus, radius) {
    this.u.time.value = time;
    if (this.t < 1) { this.t = Math.min(1, this.t + dt / 2.2); this.apply(); }
    if (this.dirty && (this.t === 1 || this.t > this.envAt)) {
      this.envAt = this.t + 0.34; if (this.t === 1) this.dirty = false;
      const old = this.env; this.env = this.pmrem.fromScene(this.envScene, 0.02);
      this.scene.environment = this.env.texture;
      this.scene.environmentIntensity = 0.72 - this.cur.night * 0.28;
      old?.dispose();
    }
    // fit the shadow frustum to what the camera is looking at, snapped to texels so it does not swim
    const L = this.light, S = L.shadow.camera, d = this.u.dir.value, R = radius, tx = 2 * R / L.shadow.mapSize.x;
    if (S.right !== R) { S.left = S.bottom = -R; S.right = S.top = R; S.near = 1; S.far = 900; S.updateProjectionMatrix(); L.shadow.normalBias = 0.02 + tx * 0.85; }
    const right = this._r ||= new THREE.Vector3(), up = this._u ||= new THREE.Vector3(); right.set(0, 1, 0).cross(d).normalize(); up.crossVectors(d, right);
    const a = Math.round(focus.dot(right) / tx) * tx - focus.dot(right), b = Math.round(focus.dot(up) / tx) * tx - focus.dot(up);
    L.target.position.copy(focus).addScaledVector(right, a).addScaledVector(up, b); L.position.copy(L.target.position).addScaledVector(d, 420); L.target.updateMatrixWorld();
  }
}
