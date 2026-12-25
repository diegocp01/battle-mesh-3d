// GPU crowd: one draw call per unit type and detail level. Skeletal clips are baked into a single
// float texture with 2-bone smooth skinning and full procedural PBR material classes.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, attribute, cameraPosition, cos, cross, dFdx, dFdy, dot, float, floor,
  int, ivec2, length, max, min, mix, normalLocal, normalView, normalize,
  positionLocal, positionView, positionViewDirection, positionWorld, pow, saturate,
  sin, smoothstep, textureLoad, uniform, uniformArray, varying, vec3, vec4,
} from 'three/tsl';
import { Kit, Pose } from './modelkit.js';
import { MODELS } from './models/index.js';
import { CLIP, CLIP_COUNT, TEAMS, UNITS } from '../shared/units.js';

export const FRAMES = 20, ROWS = FRAMES + 1, ISTRIDE = 16;
const LOOPING = new Set([CLIP.IDLE, CLIP.WALK, CLIP.RUN, CLIP.GUARD, CLIP.ROOF, CLIP.AIR, CLIP.FLY]);
export const rowOf = (type, clip) => (type * CLIP_COUNT + clip) * ROWS;
export const looping = (type, clip) => LOOPING.has(clip) || (type === 10 && clip === CLIP.TAUNT);
const LOD_DIST = UNITS.map((u) => { const s = Math.max(u.h, u.r * 1.6); return [18 + s * 11, 52 + s * 30]; });

export class Crowd {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.name = 'crowd'; scene.add(this.group);
    this.sun = uniform(new THREE.Vector3(0.4, 0.75, 0.5).normalize());
    this.sunCol = uniform(new THREE.Color('#fff2dc'));
    this.rim = uniform(0.15);
    this.time = uniform(0);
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
    const g = new THREE.InstancedBufferGeometry(); g.index = L.base.index;
    for (const n of ['position', 'normal', 'aCol', 'aMat', 'aSkin']) g.setAttribute(n, L.base.attributes[n]);
    const arr = new Float32Array(cap * ISTRIDE); if (L.arr) arr.set(L.arr); const ib = new THREE.InstancedInterleavedBuffer(arr, ISTRIDE, 1); ib.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC', 'iD'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, 4, i * 4)));
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const old = L.mesh.geometry; L.mesh.geometry = g; L.arr = arr; L.ib = ib; L.cap = cap; if (old?.isInstancedBufferGeometry) { old.index = null; old.dispose(); }
  }

  makeMaterial() {
    const mat = new THREE.MeshPhysicalNodeMaterial(); mat.name = 'crowd'; mat.side = THREE.FrontSide;
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4'), iD = attribute('iD', 'vec4');
    const aMat = attribute('aMat', 'vec4'), aCol = attribute('aCol', 'vec4'), aSkin = attribute('aSkin', 'vec4');
    const tex = this.tex, teams = uniformArray(TEAMS.map((t) => new THREE.Color(t.color)), 'color');

    // ---- 2-bone smooth linear blend skinning + clip blending ----
    mat.positionNode = Fn(() => {
      const f0 = floor(iB.x).toVar(), fr = iB.x.sub(f0).toVar(), r0 = int(f0).toVar();
      const hasBlend = iB.z.lessThan(0.999);
      const r1 = int(iB.y.add(0.5)).toVar();
      const loadBone = (bx) => {
        const row = (k, r) => textureLoad(tex, ivec2(bx.add(k), r));
        const m0 = mix(row(0, r0), row(0, r0.add(1)), fr).toVar();
        const m1 = mix(row(1, r0), row(1, r0.add(1)), fr).toVar();
        const m2 = mix(row(2, r0), row(2, r0.add(1)), fr).toVar();
        If(hasBlend, () => {
          m0.assign(mix(row(0, r1), m0, iB.z));
          m1.assign(mix(row(1, r1), m1, iB.z));
          m2.assign(mix(row(2, r1), m2, iB.z));
        });
        return [m0, m1, m2];
      };
      const bx0 = int(aSkin.x.add(0.5)).mul(3).toVar();
      const [a, b, c] = loadBone(bx0);
      If(aSkin.z.greaterThan(0.001), () => {
        const bx1 = int(aSkin.y.add(0.5)).mul(3).toVar();
        const [a2, b2, c2] = loadBone(bx1);
        a.assign(mix(a, a2, aSkin.z));
        b.assign(mix(b, b2, aSkin.z));
        c.assign(mix(c, c2, aSkin.z));
      });
      const p4 = vec4(positionLocal, 1).toVar(), n0 = normalLocal.toVar();
      const p = vec3(dot(a, p4), dot(b, p4), dot(c, p4)).mul(iB.w).toVar();
      const n = vec3(dot(a.xyz, n0), dot(b.xyz, n0), dot(c.xyz, n0)).toVar();
      const rot = (v) => { // roll, pitch, yaw
        const cz = cos(iC.y), sz = sin(iC.y), cx = cos(iC.x), sx = sin(iC.x), cy = cos(iA.w), sy = sin(iA.w);
        const q = vec3(v.x.mul(cz).sub(v.y.mul(sz)), v.x.mul(sz).add(v.y.mul(cz)), v.z).toVar();
        const w = vec3(q.x, q.y.mul(cx).add(q.z.mul(sx)), q.z.mul(cx).sub(q.y.mul(sx))).toVar();
        return vec3(w.x.mul(cy).add(w.z.mul(sy)), w.y, w.z.mul(cy).sub(w.x.mul(sy)));
      };
      normalLocal.assign(rot(n).normalize());
      return rot(p).add(iA.xyz);
    })();

    // ---- Fragment PBR: per-material micro-detail, normal perturbation, baked AO, clearcoat, sheen, SSS ----
    const team = varying(teams.element(int(iC.z.add(0.5)))), S = varying(iD), seed = varying(iC.w);
    const surf = varying(aMat), vc = varying(aCol), ao = varying(aSkin.w);
    const localM = varying(attribute('position', 'vec3').mul(iB.w));
    const dist = positionWorld.distance(cameraPosition), far = smoothstep(48, 240, dist), near = smoothstep(34, 3.2, dist);

    // 3D seamless gyroid noise helper in rest-pose world-meter coordinates (zero texture swimming)
    const gyr = (v) => dot(sin(v), cos(v.yzx));
    const pOff = localM.add(vec3(seed.mul(13.7), seed.mul(5.3), seed.mul(19.1)));

    // Material class weights (0:skin, 1:steel, 2:gold, 3:cloth, 4:leather, 5:fur, 6:chitin, 7:wood)
    const mId = surf.w;
    const mW = (id) => saturate(float(1).sub(abs(mId.sub(id)).mul(2)));
    const wSkin = mW(0), wSteel = mW(1), wGold = mW(2), wCloth = mW(3), wLeather = mW(4), wFur = mW(5), wChitin = mW(6), wWood = mW(7);

    // Per-material procedural micro-height fields
    const gFine = gyr(pOff.mul(36)), gMed = gyr(pOff.mul(16));
    const hSkin = gFine.mul(0.35).add(gyr(pOff.mul(82)).mul(0.2));
    const hSteel = sin(pOff.y.mul(145).add(gMed.mul(2.8))).mul(0.28).add(gyr(pOff.mul(26)).mul(0.55));
    const hGold = gyr(pOff.mul(30)).mul(0.52).add(gyr(pOff.mul(70)).mul(0.26));
    const hCloth = sin(pOff.x.add(pOff.z).mul(135)).mul(sin(pOff.y.mul(135))).mul(0.5).add(gMed.mul(0.35));
    const hLeather = sin(pOff.y.mul(28).add(gyr(pOff.mul(8.5)).mul(2.6))).mul(0.55).add(gFine.mul(0.45));
    const hFur = gyr(vec3(pOff.x.mul(78), pOff.y.mul(18), pOff.z.mul(78))).mul(0.62).add(gyr(vec3(pOff.x.mul(155), pOff.y.mul(36), pOff.z.mul(155))).mul(0.32));
    const hChitin = abs(sin(pOff.x.add(pOff.z).mul(19).add(sin(pOff.y.mul(18)).mul(0.75))).mul(cos(pOff.y.mul(22).sub(pOff.x.sub(pOff.z).mul(9.5))))).mul(1.15).sub(0.55).add(gFine.mul(0.22));
    const hWood = sin(pOff.x.add(pOff.z).mul(48).add(gyr(vec3(pOff.x.mul(14), pOff.y.mul(3.5), pOff.z.mul(14))).mul(3.6))).mul(0.58).add(gMed.mul(0.35));

    const microH = hSkin.mul(wSkin).add(hSteel.mul(wSteel)).add(hGold.mul(wGold)).add(hCloth.mul(wCloth))
      .add(hLeather.mul(wLeather)).add(hFur.mul(wFur)).add(hChitin.mul(wChitin)).add(hWood.mul(wWood));

    const bumpAmp = float(0.0028).mul(wSkin).add(float(0.0055).mul(wSteel)).add(float(0.0046).mul(wGold))
      .add(float(0.0062).mul(wCloth)).add(float(0.0088).mul(wLeather)).add(float(0.0096).mul(wFur))
      .add(float(0.011).mul(wChitin)).add(float(0.008).mul(wWood));

    // Tangent-free screen-space surface-gradient bump perturbation (Morten Mikkelsen)
    const dPx = dFdx(positionView), dPy = dFdy(positionView);
    const r1 = cross(dPy, normalView), r2 = cross(normalView, dPx);
    const det = dot(dPx, r1);
    const invDet = det.sign().div(max(det.abs(), float(1e-5)));
    const sGrad = r1.mul(dFdx(microH)).add(r2.mul(dFdy(microH))).mul(invDet);
    const sLen = length(sGrad);
    const clampedGrad = sGrad.mul(min(float(1), float(1.45).div(max(sLen, float(1e-4)))));
    mat.normalNode = normalize(normalView.sub(clampedGrad.mul(bumpAmp).mul(near)));

    // ---- Base Albedo + Material Tonal Depth + Ground Dust + Battle Weathering ----
    const lum = dot(vc.rgb, vec3(0.3, 0.6, 0.1));
    let base = mix(vc.rgb, team.mul(lum.mul(1.25)), vc.a);
    base = base.mul(seed.mul(0.28).add(0.86));                                                      // individual variation
    // Subtle micro-contrast from surface grain + metal cavity patina / edge wear
    const grainTint = float(1).add(microH.mul(float(0.065).mul(wCloth.add(wLeather).add(wWood)).add(float(0.11).mul(wFur.add(wChitin))).add(float(0.045).mul(wSteel.add(wGold)))).mul(near));
    base = base.mul(grainTint);
    const metalMask = wSteel.add(wGold);
    base = base.mul(mix(float(1), float(0.76).add(ao.mul(0.3)), metalMask));                        // oil/patina in armor crevices, bright edges
    // Subtle battlefield dust on boots, hooves & paws
    const footDust = smoothstep(0.36, 0.02, localM.y).mul(0.24).mul(metalMask.mul(0.5).oneMinus());
    base = mix(base, vec3(0.25, 0.2, 0.14), footDust);
    base = mix(base, mix(team, base, 0.48), far.mul(0.38));                                         // factions stay readable from high altitude

    // Undead rot tint
    const g = dot(base, vec3(0.34, 0.5, 0.16));
    base = mix(base, vec3(0.4, 0.58, 0.28).mul(g.mul(1.25).add(0.02)), S.x.mul(0.62).mul(vc.a.mul(0.7).oneMinus()));

    // Wounds: wet glistening arterial blood blotches
    const sx9 = seed.mul(40);
    const blot = smoothstep(0.2, 0.42, sin(localM.x.mul(13).add(sin(localM.z.mul(8).add(sx9)).mul(1.9))).mul(sin(localM.y.mul(11).add(sin(localM.x.mul(10)).mul(1.8)).add(sx9.mul(0.4)))).mul(sin(localM.z.mul(12).add(sin(localM.y.mul(7).add(sx9)).mul(1.7)))));
    const blood = blot.mul(saturate(S.w)).mul(vc.a.mul(-0.4).add(0.88));
    base = mix(base, vec3(0.14, 0.011, 0.009), blood);

    // Fire char: dark rough soot
    const charAmt = saturate(S.y);
    base = mix(base, vec3(0.012, 0.011, 0.01), charAmt.mul(0.84));

    // Apply subtle direct cavity darkening so AO reads even under direct sunlight
    mat.colorNode = base.mul(ao.mul(0.34).add(0.66));
    mat.aoNode = ao;

    // ---- Physically Based Roughness, Metalness, Clearcoat & Fabric/Fur Sheen ----
    const roughVar = microH.mul(float(0.075).mul(wSteel.add(wGold).add(wLeather)).add(float(0.05).mul(wSkin.add(wChitin).add(wWood)))).mul(near);
    let rough = saturate(surf.x.add(roughVar).add(ao.oneMinus().mul(0.18).mul(metalMask)));
    rough = mix(rough, float(0.92), footDust.mul(0.7));
    rough = mix(rough, float(0.13), blood);                                                         // wet glossy blood
    rough = mix(rough, float(0.97), charAmt.mul(0.85));                                             // dry charcoal soot
    mat.roughnessNode = clamp01Node(rough, 0.08, 0.99);

    let metal = surf.y.mul(blood.mul(0.85).oneMinus()).mul(charAmt.mul(0.9).oneMinus());
    mat.metalnessNode = saturate(metal);

    // Clearcoat: chitin/scales, polished armor sheen, wet blood
    const baseCC = wChitin.mul(0.58).add(wSteel.mul(0.16)).add(wGold.mul(0.22));
    const cc = max(baseCC.mul(ao), blood.mul(0.88)).mul(charAmt.mul(0.95).oneMinus());
    mat.clearcoatNode = saturate(cc);
    mat.clearcoatRoughnessNode = mix(float(0.22), float(0.09), blood);

    // Sheen: woven cloth & animal fur/plumes catch grazing velvet light
    const sheenAmt = wCloth.mul(0.52).add(wFur.mul(0.62)).mul(charAmt.oneMinus()).mul(blood.oneMinus());
    mat.sheenNode = mix(base, vec3(0.95, 0.92, 0.88), 0.42).mul(sheenAmt);
    mat.sheenRoughnessNode = mix(float(0.74), float(0.52), wFur);

    // ---- Subsurface Scattering (skin/ears/wings), Fresnel Rim, Emissive Glow ----
    const fres = pow(saturate(dot(normalView, positionViewDirection)).oneMinus(), 3);
    const viewDirW = normalize(cameraPosition.sub(positionWorld));
    const backSun = pow(saturate(dot(viewDirW, this.sun.negate())), 2.8);
    const sssCol = mix(vec3(0.58, 0.16, 0.06), vec3(0.16, 0.34, 0.06), S.x);
    const sss = sssCol.mul(this.sunCol).mul(wSkin.mul(0.16).add(wLeather.mul(vc.a).mul(0.22))).mul(fres.mul(0.7).add(backSun.mul(0.65))).mul(ao);
    const ember = vec3(1.6, 0.32, 0.04).mul(smoothstep(0.58, 0.92, charAmt)).mul(smoothstep(0.35, 0.72, gFine)).mul(0.45);
    mat.emissiveNode = base.mul(fres).mul(this.rim).mul(ao)
      .add(sss)
      .add(vc.rgb.mul(surf.z))
      .add(vec3(1, 0.52, 0.36).mul(S.z.mul(0.14)))
      .add(vec3(0.35, 0.5, 0.06).mul(S.x.mul(fres).mul(0.06)))
      .add(ember)
      .add(team.mul(far).mul(0.03));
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

function clamp01Node(v, lo, hi) { return min(max(v, float(lo)), float(hi)); }
