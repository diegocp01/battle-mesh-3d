// GPU crowd: one draw call per unit type and detail level. Skeletal clips are baked into a single
// float texture; each instance picks its frame, so thousands of soldiers animate independently.
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, cameraPosition, color, dot, float, floor, fract, int, ivec2, mix, normalLocal, normalView, positionLocal, positionViewDirection, positionWorld, pow, saturate, sin, smoothstep, textureLoad, uniform, uniformArray, varying, vec3, vec4, cos } from 'three/tsl';
import { Kit, Pose } from './modelkit.js';
import { MODELS } from './models/index.js';
import { CLIP, CLIP_COUNT, TEAMS, UNITS } from '../shared/units.js';

export const FRAMES = 20, ROWS = FRAMES + 1, ISTRIDE = 16;
const LOOPING = new Set([CLIP.IDLE, CLIP.WALK, CLIP.RUN, CLIP.GUARD, CLIP.ROOF, CLIP.AIR, CLIP.FLY]);
export const rowOf = (type, clip) => (type * CLIP_COUNT + clip) * ROWS;
export const looping = (type, clip) => LOOPING.has(clip) || (type === 10 && clip === CLIP.TAUNT);
const LOD_DIST = UNITS.map((u) => { const s = Math.max(u.h, u.r * 1.6); return [13 + s * 9, 42 + s * 26]; });

export class Crowd {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.name = 'crowd'; scene.add(this.group);
    this.sun = uniform(new THREE.Vector3(0, 1, 0)); this.rim = uniform(0.16); this.time = uniform(0);
    this.scales = MODELS.map((m) => m.scale || 1);
    const skels = MODELS.map((m) => m.skeleton()), maxB = Math.max(...skels.map((s) => s.list.length));
    const W = maxB * 3, H = MODELS.length * CLIP_COUNT * ROWS, data = new Float32Array(W * H * 4);
    MODELS.forEach((m, t) => {
      const P = new Pose(skels[t]);
      for (let c = 0; c < CLIP_COUNT; c++) for (let f = 0; f <= FRAMES; f++) { P.clear(); m.pose(P, c, f / FRAMES); P.bake(data, (rowOf(t, c) + f) * W * 4); }
    });
    this.tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    this.material = this.makeMaterial();
    this.types = MODELS.map((m, t) => [0, 1, 2].map((d) => {
      const k = new Kit(skels[t], d); m.build(k); const base = k.geometry();
      const mesh = new THREE.Mesh(undefined, this.material); mesh.frustumCulled = false; mesh.castShadow = d < 2 || UNITS[t].r > 0.5; mesh.receiveShadow = d < 2; mesh.name = UNITS[t].key + d;
      const L = { base, mesh, cap: 0, n: 0, buf: null, tris: base.index.count / 3 }; this.grow(L, 64); mesh.visible = false; this.group.add(mesh); return L;
    }));
    this.fr = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.sph = new THREE.Sphere(); this.lodBias = 1; this.drawn = 0;
  }

  grow(L, need) {
    let cap = Math.max(64, L.cap); while (cap < need) cap *= 2; if (cap === L.cap) return;
    const g = new THREE.InstancedBufferGeometry(); g.index = L.base.index; for (const n of ['position', 'normal', 'aCol', 'aMat']) g.setAttribute(n, L.base.attributes[n]);
    const arr = new Float32Array(cap * ISTRIDE); if (L.arr) arr.set(L.arr); const ib = new THREE.InstancedInterleavedBuffer(arr, ISTRIDE, 1); ib.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC', 'iD'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, 4, i * 4)));
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const old = L.mesh.geometry; L.mesh.geometry = g; L.arr = arr; L.ib = ib; L.cap = cap; if (old?.isInstancedBufferGeometry) { old.index = null; old.dispose(); }
  }

  makeMaterial() {
    const mat = new THREE.MeshStandardNodeMaterial(); mat.name = 'crowd'; mat.side = THREE.FrontSide;
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4'), iD = attribute('iD', 'vec4'), aMat = attribute('aMat', 'vec4'), aCol = attribute('aCol', 'vec4');
    const tex = this.tex, teams = uniformArray(TEAMS.map((t) => new THREE.Color(t.color)), 'color');
    mat.positionNode = Fn(() => {
      const bx = int(aMat.x.add(0.5)).mul(3).toVar(), f0 = floor(iB.x).toVar(), fr = iB.x.sub(f0).toVar(), r0 = int(f0).toVar();
      const row = (k, r) => textureLoad(tex, ivec2(bx.add(k), r));
      const a = mix(row(0, r0), row(0, r0.add(1)), fr).toVar(), b = mix(row(1, r0), row(1, r0.add(1)), fr).toVar(), c = mix(row(2, r0), row(2, r0.add(1)), fr).toVar();
      If(iB.z.lessThan(0.999), () => { const r1 = int(iB.y.add(0.5)).toVar(); a.assign(mix(row(0, r1), a, iB.z)); b.assign(mix(row(1, r1), b, iB.z)); c.assign(mix(row(2, r1), c, iB.z)); });
      const p4 = vec4(positionLocal, 1).toVar(), n0 = normalLocal.toVar();
      const p = vec3(dot(a, p4), dot(b, p4), dot(c, p4)).mul(iB.w).toVar(), n = vec3(dot(a.xyz, n0), dot(b.xyz, n0), dot(c.xyz, n0)).toVar();
      const rot = (v) => { // roll, pitch, yaw
        const cz = cos(iC.y), sz = sin(iC.y), cx = cos(iC.x), sx = sin(iC.x), cy = cos(iA.w), sy = sin(iA.w);
        const q = vec3(v.x.mul(cz).sub(v.y.mul(sz)), v.x.mul(sz).add(v.y.mul(cz)), v.z).toVar();
        const w = vec3(q.x, q.y.mul(cx).add(q.z.mul(sx)), q.z.mul(cx).sub(q.y.mul(sx))).toVar();
        return vec3(w.x.mul(cy).add(w.z.mul(sy)), w.y, w.z.mul(cy).sub(w.x.mul(sy)));
      };
      normalLocal.assign(rot(n).normalize());
      return rot(p).add(iA.xyz);
    })();
    const team = varying(teams.element(int(iC.z.add(0.5)))), S = varying(iD), seed = varying(iC.w), surf = varying(aMat), vc = varying(aCol), local = varying(attribute('position', 'vec3'));
    const dist = positionWorld.distance(cameraPosition), far = smoothstep(45, 230, dist);
    const lum = dot(vc.rgb, vec3(0.3, 0.6, 0.1));
    let base = mix(vc.rgb, team.mul(lum.mul(1.25)), vc.a);
    base = base.mul(seed.mul(0.32).add(0.84));                                                    // every body slightly different
    base = mix(base, mix(team, base, 0.45), far.mul(0.55));                                          // factions stay readable from the air
    const g = dot(base, vec3(0.34, 0.5, 0.16)); base = mix(base, vec3(0.42, 0.62, 0.3).mul(g.mul(1.25).add(0.02)), S.x.mul(0.62).mul(vc.a.mul(0.7).oneMinus()));
    const sx9 = seed.mul(40), blot = smoothstep(0.22, 0.42, sin(local.x.mul(15).add(sin(local.z.mul(9).add(sx9)).mul(1.9))).mul(sin(local.y.mul(12).add(sin(local.x.mul(11)).mul(1.8)).add(sx9.mul(0.4)))).mul(sin(local.z.mul(13).add(sin(local.y.mul(8).add(sx9)).mul(1.7)))));
    base = mix(base, vec3(0.16, 0.015, 0.012), blot.mul(saturate(S.w)).mul(vc.a.mul(-0.45).add(0.85)));                  // wounds
    base = mix(base, vec3(0.012, 0.011, 0.01), saturate(S.y).mul(0.82));                            // char
    mat.colorNode = base; mat.roughnessNode = surf.y; mat.metalnessNode = surf.z;
    const fres = pow(saturate(dot(normalView, positionViewDirection)).oneMinus(), 3);
    mat.emissiveNode = base.mul(fres).mul(this.rim).add(vc.rgb.mul(surf.w)).add(vec3(1, 0.5, 0.36).mul(S.z.mul(0.13))).add(vec3(0.35, 0.5, 0.06).mul(S.x.mul(fres).mul(0.06))).add(team.mul(far).mul(0.07));
    void fract; void color; void float;
    return mat;
  }

  begin(camera) {
    this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m4, camera.coordinateSystem, camera.reversedDepth);
    this.cx = camera.position.x; this.cy = camera.position.y; this.cz = camera.position.z; this.fov = Math.tan(camera.fov * Math.PI / 360) / Math.tan(0.4); this.drawn = 0;
    for (const T of this.types) for (const L of T) L.n = 0;
  }
  // rowA is an absolute fractional row, rowB an absolute integer row blended out as blend goes 0..1
  add(type, x, y, z, yaw, rowA, rowB, blend, scale, pitch, roll, team, seed, und, char, flash, wound, shadowPad = 14) {
    const u = UNITS[type], R = Math.max(u.h, u.r * 2) * (type === 10 ? 2.4 : 1);
    this.sph.center.set(x, y + u.h * 0.5, z); this.sph.radius = R + shadowPad; if (!this.fr.intersectsSphere(this.sph)) return;
    const dx = x - this.cx, dy = y - this.cy, dz = z - this.cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz) * this.fov * this.lodBias, D = LOD_DIST[type], L = this.types[type][d < D[0] ? 0 : d < D[1] ? 1 : 2];
    if (L.n >= L.cap) this.grow(L, L.n + 1);
    const a = L.arr, o = L.n++ * ISTRIDE; this.drawn++;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = yaw; a[o + 4] = rowA; a[o + 5] = rowB; a[o + 6] = blend; a[o + 7] = scale * this.scales[type]; a[o + 8] = pitch; a[o + 9] = roll; a[o + 10] = team; a[o + 11] = seed; a[o + 12] = und; a[o + 13] = char; a[o + 14] = flash; a[o + 15] = wound;
  }
  end() {
    this.tris = 0;
    for (const T of this.types) for (const L of T) { L.mesh.visible = L.n > 0; L.mesh.geometry.instanceCount = L.n; if (L.n) { L.ib.clearUpdateRanges(); L.ib.addUpdateRange(0, L.n * ISTRIDE); L.ib.needsUpdate = true; this.tris += L.n * L.tris; } }
  }
}
