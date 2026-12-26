// Analytic physical sky, self-shadowed multi-layer clouds, valley mist, Mie aerial perspective,
// grounded PBR IBL environment, and cinematic time-of-day light rig.
import * as THREE from 'three/webgpu';
import { Fn, cameraPosition, dot, exp, float, fog, fract, length, max, mix, normalize, positionWorld, pow, saturate, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { makeNoise } from '../shared/noise.js';

export function noiseTexture(size = 512) {
  const { fbm, noise } = makeNoise(4242), d = new Uint8Array(size * size * 4), P = 8, h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = fbm(x / size * P, y / size * P, 6, P);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = (y * size + x) * 4, u = x / size, v = y / size, a = h[y * size + x];
    const dx = h[y * size + (x + 1) % size] - a, dy = h[((y + 1) % size) * size + x] - a;
    const fine = noise(u * 96, v * 96, 96) * 0.65 + noise(u * 192, v * 192, 192) * 0.35;
    d[o] = Math.max(0, Math.min(255, 127.5 + a * 190));
    d[o + 1] = Math.max(0, Math.min(255, 127.5 + fine * 145));
    d[o + 2] = Math.max(0, Math.min(255, 127.5 + dx * 2800));
    d[o + 3] = Math.max(0, Math.min(255, 127.5 + dy * 2800));
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

const c = (h) => new THREE.Color(h);
export const TIMES = {
  Dawn: { az: 1.05, el: 0.34, sun: c('#ffc488'), si: 5.4, zen: c('#2a62b0'), hor: c('#f2c090'), fog: c('#c9b2a0'), hemi: 0.52, gnd: c('#44402a'), night: 0, exp: 1.06, fd: 0.00024, mist: 0.14 },
  Noon: { az: 0.78, el: 0.66, sun: c('#fff4df'), si: 5.7, zen: c('#1858c2'), hor: c('#a0cef0'), fog: c('#94bddc'), hemi: 0.42, gnd: c('#364424'), night: 0, exp: 0.87, fd: 0.00018, mist: 0.05 },
  Dusk: { az: -2.15, el: 0.22, sun: c('#ff944d'), si: 5.2, zen: c('#223c84'), hor: c('#eb925c'), fog: c('#8c7288'), hemi: 0.68, gnd: c('#3d3234'), night: 0.1, exp: 1.18, fd: 0.0003, mist: 0.16 },
  Night: { az: 0.6, el: 0.62, sun: c('#9ec0ff'), si: 2.1, zen: c('#060d24'), hor: c('#172c54'), fog: c('#12203d'), hemi: 0.68, gnd: c('#141d2e'), night: 1, exp: 1.55, fd: 0.00042, mist: 0.14 },
};

export class Sky {
  constructor(scene, renderer, noise) {
    this.scene = scene; this.renderer = renderer;
    const U = this.u = {
      dir: uniform(new THREE.Vector3(0, 1, 0)), sun: uniform(c('#fff')), zen: uniform(c('#48f')),
      hor: uniform(c('#abc')), fog: uniform(c('#abc')), gnd: uniform(c('#605542')),
      night: uniform(0), fd: uniform(0.0004), mist: uniform(0.35), time: uniform(0), amb: uniform(1),
    };

    // Physical Rayleigh-like horizon gradient + Mie forward solar scattering corona
    this.gradient = Fn(([d]) => {
      const h = max(d.y, 0), s = saturate(dot(d, U.dir)), low = pow(h.oneMinus(), 5.2);
      const mid = pow(h.oneMinus(), 2.1).mul(0.22);
      const base = mix(U.zen, U.hor, low.add(mid).saturate());
      const mie = U.sun.mul(pow(s, 5).mul(0.14).add(pow(s, 42).mul(0.42)).add(pow(s, 220).mul(0.65)).mul(mix(1, 0.32, U.night)).mul(low.mul(0.75).add(0.35)));
      return base.add(mie);
    });

    // Multi-layered self-shadowed cumulus clouds + high wispy alpine cirrus + stars + crisp sun disk
    const dome = Fn(([d]) => {
      const col = this.gradient(d).toVar(), s = saturate(dot(d, U.dir));
      const uv = d.xz.div(max(d.y, 0.025).add(0.085)), w = U.time.mul(0.0018);
      const sampleCloud = (p) => texture(noise, p.mul(0.052).add(w)).r.mul(0.52)
        .add(texture(noise, p.mul(0.155).add(w.mul(1.65))).r.mul(0.29))
        .add(texture(noise, p.mul(0.44).sub(w.mul(0.9))).r.mul(0.13))
        .add(texture(noise, p.mul(1.18).add(w.mul(0.7))).r.mul(0.06));
      const n = sampleCloud(uv);
      // Directional step toward sun for realistic volumetric cloud top-lit / bottom-shadow contrast
      const sunStep = U.dir.xz.div(max(U.dir.y, 0.16)).mul(0.18);
      const nSun = sampleCloud(uv.add(sunStep));
      const selfShadow = smoothstep(-0.14, 0.18, n.sub(nSun)).mul(0.65).add(0.35);
      const cover = smoothstep(0.49, 0.67, n).mul(smoothstep(0.015, 0.22, d.y)).mul(0.92);
      const thick = smoothstep(0.54, 0.84, n);
      const silver = U.sun.mul(pow(s, 14).mul(0.72).add(pow(s, 4).mul(0.16)).mul(thick.oneMinus().mul(0.65).add(0.35)));
      const cloudTop = U.hor.mul(0.68).add(U.sun.mul(0.72));
      const cloudBase = U.zen.mul(0.44).add(U.hor.mul(0.34));
      const lit = mix(cloudBase, cloudTop, selfShadow.mul(thick.mul(0.42).oneMinus())).add(silver);

      // High-altitude wispy cirrus streaks
      const cirrusUV = vec2(uv.x.mul(0.18).add(w.mul(0.6)), uv.y.mul(0.045).sub(w.mul(0.3)));
      const cir = smoothstep(0.58, 0.84, texture(noise, cirrusUV).r.mul(0.7).add(texture(noise, cirrusUV.mul(2.7)).r.mul(0.3))).mul(smoothstep(0.08, 0.45, d.y)).mul(0.36);
      const cirCol = mix(U.hor, U.sun, 0.45).mul(mix(1, 0.28, U.night));

      const stars = pow(texture(noise, uv.mul(3.4)).g, 24).mul(420).mul(fract(sin(uv.x.mul(91).add(uv.y.mul(37))).mul(0.5).add(U.time.mul(0.1))).mul(0.5).add(0.5)).mul(U.night).mul(smoothstep(0.06, 0.42, d.y));
      col.addAssign(vec3(0.82, 0.9, 1).mul(stars));
      col.addAssign(U.sun.mul(smoothstep(0.99935, 0.99972, dot(d, U.dir)).mul(mix(18, 4, U.night))));
      col.assign(mix(col, cirCol, cir));
      return mix(col, lit.mul(mix(1, 0.3, U.night)), cover);
    });
    const geo = new THREE.SphereGeometry(3000, 64, 32), mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
    mat.colorNode = dome(normalize(positionWorld.sub(cameraPosition)));
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; scene.add(this.mesh);

    // Grounded full-sphere PBR IBL dome (sky + crisp solar specular reflection + rich earth bounce)
    const envCol = Fn(([d]) => {
      const s = saturate(dot(d, U.dir));
      const skyPart = this.gradient(vec3(d.x, max(d.y, 0.001), d.z))
        .add(U.sun.mul(pow(s, 26).mul(2.1).add(pow(s, 180).mul(7.5)).mul(mix(1, 0.25, U.night))));
      const groundPart = mix(U.gnd.mul(0.38), U.hor.mul(0.46), smoothstep(-0.44, 0.02, d.y));
      return mix(groundPart, skyPart, smoothstep(-0.04, 0.06, d.y)).mul(U.amb);
    });
    const m2 = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false });
    m2.colorNode = envCol(normalize(positionWorld));
    this.envScene = new THREE.Scene();
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24), m2));
    this.pmrem = new THREE.PMREMGenerator(renderer);

    // Physical aerial perspective kept cleanly beyond the active battlefield so near/mid contrast stays crisp
    const v = positionWorld.sub(cameraPosition), dist = length(v), dir = v.div(max(dist, float(0.001)));
    const hf = exp(max(positionWorld.y, 0).mul(-0.013)).mul(0.82).add(0.18);
    const baseFog = exp(max(dist.sub(165), 0).mul(U.fd).mul(hf).negate()).oneMinus();
    // Subtle distant valley mist restricted to far horizons (>185 m) so fighting armies never wash out
    const mistNoise = texture(noise, positionWorld.xz.mul(0.009).add(vec2(U.time.mul(0.0025), U.time.mul(0.0012)))).r;
    const valleyMist = exp(max(positionWorld.y.sub(2.0), 0).mul(-0.14)).mul(smoothstep(185, 520, dist)).mul(U.mist).mul(mistNoise.mul(0.55).add(0.65)).mul(0.28);
    this.fogAmount = saturate(baseFog.add(valleyMist.mul(baseFog.oneMinus())));

    const sunInScatter = pow(saturate(dot(dir, U.dir)), 5.5).mul(mix(0.32, 0.1, U.night));
    const aerialBase = mix(U.fog, this.gradient(vec3(dir.x, max(dir.y, 0.015), dir.z)), smoothstep(220, 1300, dist));
    const mistCol = mix(aerialBase, U.hor.mul(0.88).add(U.sun.mul(0.28)), saturate(valleyMist.mul(1.8)));
    const fogCol = mistCol.add(U.sun.mul(sunInScatter).mul(smoothstep(140, 420, dist)));
    this.fogColor = fogCol;
    scene.fogNode = fog(fogCol, this.fogAmount);

    this.light = new THREE.DirectionalLight('#fff', 5.8); this.light.castShadow = true; this.light.shadow.mapSize.set(2048, 2048); this.light.shadow.normalBias = 0.06; this.light.shadow.bias = -0.0003; this.light.shadow.radius = 2; scene.add(this.light, this.light.target);
    this.hemi = new THREE.HemisphereLight('#fff', '#453', 0.44); scene.add(this.hemi);
    this.cur = { ...TIMES.Noon, sun: c('#fff'), zen: c('#fff'), hor: c('#fff'), fog: c('#fff'), gnd: c('#fff') }; this.exposure = 1; this.set('Noon', true); void float; void vec2; void vec4;
  }
  set(name, now = false) { this.name = name; this.to = TIMES[name]; this.from = { ...this.cur, sun: this.cur.sun.clone(), zen: this.cur.zen.clone(), hor: this.cur.hor.clone(), fog: this.cur.fog.clone(), gnd: this.cur.gnd.clone() }; this.t = now ? 1 : 0; this.envAt = 0; this.apply(); }
  apply() {
    const k = this.t * this.t * (3 - 2 * this.t), a = this.from, b = this.to, C = this.cur, U = this.u;
    for (const n of ['az', 'el', 'si', 'hemi', 'night', 'exp', 'fd', 'mist']) C[n] = a[n] + (b[n] - a[n]) * k;
    for (const n of ['sun', 'zen', 'hor', 'fog', 'gnd']) C[n].copy(a[n]).lerp(b[n], k);
    U.dir.value.set(Math.sin(C.az) * Math.cos(C.el), Math.sin(C.el), Math.cos(C.az) * Math.cos(C.el));
    U.sun.value.copy(C.sun); U.zen.value.copy(C.zen); U.hor.value.copy(C.hor); U.fog.value.copy(C.fog); U.gnd.value.copy(C.gnd); U.night.value = C.night; U.fd.value = C.fd; U.mist.value = C.mist; U.amb.value = 1;
    this.light.color.copy(C.sun); this.light.intensity = C.si; this.hemi.color.copy(C.zen).lerp(C.hor, 0.38); this.hemi.groundColor.copy(C.gnd); this.hemi.intensity = C.hemi; this.exposure = C.exp;
    this.dirty = true;
  }
  update(dt, time, focus, radius) {
    this.u.time.value = time;
    if (this.t < 1) { this.t = Math.min(1, this.t + dt / 2.2); this.apply(); }
    if (this.dirty && (this.t === 1 || this.t > this.envAt)) {
      this.envAt = this.t + 0.34; if (this.t === 1) this.dirty = false;
      const old = this.env; this.env = this.pmrem.fromScene(this.envScene, 0.02);
      this.scene.environment = this.env.texture;
      this.scene.environmentIntensity = 0.56 - this.cur.night * 0.22;
      old?.dispose();
    }
    // fit the shadow frustum to what the camera is looking at, snapped to texels so it does not swim
    const L = this.light, S = L.shadow.camera, d = this.u.dir.value, R = radius, tx = 2 * R / L.shadow.mapSize.x;
    if (S.right !== R) { S.left = S.bottom = -R; S.right = S.top = R; S.near = 1; S.far = 900; S.updateProjectionMatrix(); L.shadow.normalBias = 0.018 + tx * 0.78; }
    const right = this._r ||= new THREE.Vector3(), up = this._u ||= new THREE.Vector3(); right.set(0, 1, 0).cross(d).normalize(); up.crossVectors(d, right);
    const a = Math.round(focus.dot(right) / tx) * tx - focus.dot(right), b = Math.round(focus.dot(up) / tx) * tx - focus.dot(up);
    L.target.position.copy(focus).addScaledVector(right, a).addScaledVector(up, b); L.position.copy(L.target.position).addScaledVector(d, 420); L.target.updateMatrixWorld();
  }
}
