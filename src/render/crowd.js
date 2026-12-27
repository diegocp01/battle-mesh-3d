// GPU crowd: one draw call per unit type and detail level. Skeletal clips are baked into a single
// float texture with 2-bone smooth skinning and film-grade procedural PBR materiality.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, attribute, cameraPosition, cos, cross, dFdx, dFdy, dot, float, floor,
  int, ivec2, length, max, min, mix, normalLocal, normalView, normalize,
  positionLocal, positionView, positionViewDirection, positionWorld, pow, saturate,
  sin, smoothstep, step, textureLoad, uniform, uniformArray, varying, vec3, vec4,
} from 'three/tsl';
import { Kit, Pose } from './modelkit.js';
import { MODELS } from './models/index.js';
import { CLIP, CLIP_COUNT, PALETTE_COLORS, UNITS } from '../shared/units.js';

export const FRAMES = 20, ROWS = FRAMES + 1, ISTRIDE = 16;
const LOOPING = new Set([CLIP.IDLE, CLIP.WALK, CLIP.RUN, CLIP.GUARD, CLIP.ROOF, CLIP.AIR, CLIP.FLY]);
export const rowOf = (type, clip) => (type * CLIP_COUNT + clip) * ROWS;
export const looping = (type, clip) => LOOPING.has(clip) || (type === 10 && clip === CLIP.TAUNT);
const LOD_DIST = UNITS.map((u) => {
  const s = Math.max(u.h, u.r * 1.6);
  if (u.r >= 0.75 || u.h >= 2.4) return [26 + s * 13, 72 + s * 36];
  if (u.r < 0.4) return [18 + s * 10, 52 + s * 28];
  return [22 + s * 11.5, 62 + s * 32];
});

export class Crowd {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.name = 'crowd'; scene.add(this.group);
    this.sun = uniform(new THREE.Vector3(0.4, 0.75, 0.5).normalize());
    this.sunCol = uniform(new THREE.Color('#fff2dc'));
    this.rim = uniform(0.14);
    this.time = uniform(0);
    this.scales = MODELS.map((m) => m.scale || 1);
    this.skels = MODELS.map((m) => m.skeleton());
    const maxB = Math.max(...this.skels.map((s) => s.list.length));
    const W = maxB * 3, H = MODELS.length * CLIP_COUNT * ROWS, data = new Float32Array(W * H * 4);
    MODELS.forEach((m, t) => {
      const P = new Pose(this.skels[t]);
      for (let c = 0; c < CLIP_COUNT; c++) for (let f = 0; f <= FRAMES; f++) { P.clear(); m.pose(P, c, f / FRAMES); P.bake(data, (rowOf(t, c) + f) * W * 4); }
    });
    this.tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    this.material = this.makeMaterial();
    // Eagerly build fast LOD 1 & LOD 2 for instant boot; LOD 0 builds lazily on close-up demand
    this.types = MODELS.map((m, t) => [null, this._buildLod(t, 1, 64), this._buildLod(t, 2, 64)]);
    this.fr = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.sph = new THREE.Sphere(); this.lodBias = 1; this.drawn = 0; this.lodBuiltThisFrame = 0;
  }

  _buildLod(t, d, initCap = 64) {
    const k = new Kit(this.skels[t], d); MODELS[t].build(k); const base = k.geometry();
    const mesh = new THREE.Mesh(undefined, this.material); mesh.frustumCulled = false; mesh.castShadow = d < 2 || UNITS[t].r > 0.5; mesh.receiveShadow = d < 2; mesh.name = UNITS[t].key + d;
    const L = { base, mesh, cap: 0, n: 0, buf: null, tris: base.index.count / 3 }; this.grow(L, initCap); mesh.visible = false; this.group.add(mesh); return L;
  }

  ensureLod0(type) {
    let L = this.types[type][0];
    if (L) return L;
    L = this._buildLod(type, 0, 32);
    this.types[type][0] = L;
    return L;
  }

  grow(L, need) {
    let cap = Math.max(32, L.cap); while (cap < need) cap *= 2; if (cap === L.cap) return;
    const g = new THREE.InstancedBufferGeometry(); g.index = L.base.index;
    for (const n of ['position', 'normal', 'aCol', 'aMat', 'aSkin']) g.setAttribute(n, L.base.attributes[n]);
    const arr = new Float32Array(cap * ISTRIDE); if (L.arr) arr.set(L.arr); const ib = new THREE.InstancedInterleavedBuffer(arr, ISTRIDE, 1); ib.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC', 'iD'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, 4, i * 4)));
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const old = L.mesh.geometry; L.mesh.geometry = g; L.arr = arr; L.ib = ib; L.cap = cap; if (old?.isInstancedBufferGeometry) { old.index = null; old.dispose(); }
  }

  makeMaterial() {
    const mat = new THREE.MeshPhysicalNodeMaterial(); mat.name = 'crowd'; mat.side = THREE.FrontSide;
    mat.iridescenceIOR = 1.48;
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4'), iD = attribute('iD', 'vec4');
    const aMat = attribute('aMat', 'vec4'), aCol = attribute('aCol', 'vec4'), aSkin = attribute('aSkin', 'vec4');
    const tex = this.tex, teams = uniformArray(PALETTE_COLORS.map((c) => new THREE.Color(c)), 'color');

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

    // ---- Fragment Photorealistic PBR ----
    const teamRaw = varying(teams.element(int(iC.z.add(0.5)))), S = varying(iD), seed = varying(iC.w);
    const surf = varying(aMat), vc = varying(aCol), ao = varying(aSkin.w);
    const localM = varying(attribute('position', 'vec3').mul(iB.w));
    const dist = positionWorld.distance(cameraPosition), far = smoothstep(52, 240, dist), near = smoothstep(38, 2.8, dist);

    // Seamless 3D gyroid harmonics in rest-pose meters (zero swimming across bones)
    const gyr = (v) => dot(sin(v), cos(v.yzx));
    const pOff = localM.add(vec3(seed.mul(13.7), seed.mul(5.3), seed.mul(19.1)));

    // Material class weights (0:skin, 1:steel, 2:gold, 3:cloth, 4:leather, 5:fur, 6:chitin, 7:wood)
    const mId = surf.w;
    const mW = (id) => saturate(float(1).sub(abs(mId.sub(id)).mul(2)));
    const wSkin = mW(0), wSteel = mW(1), wGold = mW(2), wCloth = mW(3), wLeather = mW(4), wFur = mW(5), wChitin = mW(6), wWood = mW(7);

    // Rich multi-octave procedural height fields for tactile surface realism
    const gMacro = gyr(pOff.mul(7.5)), gMed = gyr(pOff.mul(18)), gFine = gyr(pOff.mul(42)), gMicro = gyr(pOff.mul(96));
    // Skin: pores + subtle subdermal organic variation
    const hSkin = gFine.mul(0.32).add(gMicro.mul(0.24)).add(gMacro.mul(0.18));
    // Steel: directional brushed grain + forged hammer dimples + micro-scratches
    const scratch = pow(saturate(sin(pOff.x.mul(190).add(pOff.y.mul(85)).add(gMed.mul(4.5))).abs().oneMinus()), 6);
    const hSteel = sin(pOff.y.mul(165).add(gMed.mul(3.1))).mul(0.26).add(gyr(pOff.mul(28)).mul(0.52)).sub(scratch.mul(0.45));
    // Gold/Bronze: hand-chased hammered metalwork
    const hGold = gyr(pOff.mul(32)).mul(0.5).add(gFine.mul(0.3));
    // Cloth: warp & weft woven linen cross-hatch + subtle fabric crease slub
    const hCloth = sin(pOff.x.add(pOff.z).mul(145)).mul(sin(pOff.y.mul(145))).mul(0.52).add(gMed.mul(0.34)).add(gMacro.mul(0.18));
    // Leather & Elephant hide: organic pebble grain + deep wrinkled fold troughs
    const hLeather = sin(pOff.y.mul(26).add(gyr(pOff.mul(8.5)).mul(2.8))).mul(0.56).add(gFine.mul(0.42)).add(gMicro.mul(0.18));
    // Fur & Hair: fine layered clumped directional strands
    const hFur = gyr(vec3(pOff.x.mul(82), pOff.y.mul(18), pOff.z.mul(82))).mul(0.6).add(gyr(vec3(pOff.x.mul(165), pOff.y.mul(38), pOff.z.mul(165))).mul(0.34));
    // Chitin & Dragon Scales: overlapping diamond/scalloped armor plates + micro-striation
    const hChitin = abs(sin(pOff.x.add(pOff.z).mul(20).add(sin(pOff.y.mul(19)).mul(0.8))).mul(cos(pOff.y.mul(23).sub(pOff.x.sub(pOff.z).mul(10))))).mul(1.22).sub(0.56).add(gFine.mul(0.22));
    // Wood & Stone: elongated growth-ring fibers + rough grain
    const hWood = sin(pOff.x.add(pOff.z).mul(52).add(gyr(vec3(pOff.x.mul(14), pOff.y.mul(3.5), pOff.z.mul(14))).mul(3.8))).mul(0.6).add(gMed.mul(0.34));

    const microH = hSkin.mul(wSkin).add(hSteel.mul(wSteel)).add(hGold.mul(wGold)).add(hCloth.mul(wCloth))
      .add(hLeather.mul(wLeather)).add(hFur.mul(wFur)).add(hChitin.mul(wChitin)).add(hWood.mul(wWood));

    const bumpAmp = float(0.003).mul(wSkin).add(float(0.0062).mul(wSteel)).add(float(0.005).mul(wGold))
      .add(float(0.0068).mul(wCloth)).add(float(0.0098).mul(wLeather)).add(float(0.0105).mul(wFur))
      .add(float(0.012).mul(wChitin)).add(float(0.0088).mul(wWood));

    // Tangent-free screen-space surface-gradient bump perturbation (Morten Mikkelsen)
    const dPx = dFdx(positionView), dPy = dFdy(positionView);
    const r1 = cross(dPy, normalView), r2 = cross(normalView, dPx);
    const det = dot(dPx, r1);
    const invDet = det.sign().div(max(det.abs(), float(1e-5)));
    const sGrad = r1.mul(dFdx(microH)).add(r2.mul(dFdy(microH))).mul(invDet);
    const sLen = length(sGrad);
    const clampedGrad = sGrad.mul(min(float(1), float(1.5).div(max(sLen, float(1e-4)))));
    mat.normalNode = normalize(normalView.sub(clampedGrad.mul(bumpAmp).mul(near)));

    // ---- Crisp Faction Pigments, Weathering, Dirt, Blood & Contact Grounding ----
    // Deep saturated pigments that stay rich crimson/cobalt/burnished-gold under bright sunlight & AgX tone mapping
    const team = mix(pow(teamRaw, vec3(1.22)).mul(0.86), pow(teamRaw, vec3(1.12)).mul(0.95), far.mul(0.55));
    const lum = dot(vc.rgb, vec3(0.3, 0.6, 0.1));
    let base = mix(vc.rgb, team.mul(lum.mul(1.24).add(0.03)), vc.a);
    base = base.mul(seed.mul(0.24).add(0.88));

    // Crisp forged steel highlights & bronze patina in crevices
    const metalMask = wSteel.add(wGold);
    base = mix(base, base.mul(0.94), wSteel);
    base = base.mul(mix(float(1), float(0.72).add(ao.mul(0.36)), metalMask));
    // Subtle skin anatomical warmth/coolness variation & cloth sun-bleaching on upper folds
    base = mix(base, base.mul(mix(vec3(0.95, 0.92, 0.9), vec3(1.06, 0.96, 0.91), gMacro.mul(0.35).add(0.5))), wSkin.mul(near));
    base = base.mul(float(1).add(smoothstep(0.6, 1.7, localM.y).mul(0.08).mul(wCloth)));

    // Surface micro-contrast from procedural grain
    const grainTint = float(1).add(microH.mul(float(0.07).mul(wCloth.add(wLeather).add(wWood)).add(float(0.115).mul(wFur.add(wChitin))).add(float(0.055).mul(wSteel.add(wGold)))).mul(near));
    base = base.mul(grainTint);

    // Organic battlefield mud & dust splatter creeping up boots, greaves, hooves, paws & cloak hems
    const mudNoise = smoothstep(-0.3, 0.65, gMed.add(gFine.mul(0.5)));
    const footDust = smoothstep(0.42, 0.02, localM.y).mul(mudNoise.mul(0.45).add(0.2)).mul(0.3).mul(metalMask.mul(0.45).oneMinus());
    base = mix(base, vec3(0.18, 0.135, 0.09), footDust);
    base = mix(base, mix(team, base, 0.44), far.mul(0.38));

    // Undead rot tint
    const g = dot(base, vec3(0.34, 0.5, 0.16));
    base = mix(base, vec3(0.38, 0.55, 0.25).mul(g.mul(1.25).add(0.02)), S.x.mul(0.64).mul(vc.a.mul(0.7).oneMinus()));

    // Wounds: glistening wet arterial crimson blood
    const sx9 = seed.mul(40);
    const blot = smoothstep(0.2, 0.42, sin(localM.x.mul(13).add(sin(localM.z.mul(8).add(sx9)).mul(1.9))).mul(sin(localM.y.mul(11).add(sin(localM.x.mul(10)).mul(1.8)).add(sx9.mul(0.4)))).mul(sin(localM.z.mul(12).add(sin(localM.y.mul(7).add(sx9)).mul(1.7)))));
    const blood = blot.mul(saturate(S.w)).mul(vc.a.mul(-0.4).add(0.88));
    base = mix(base, vec3(0.11, 0.008, 0.007), blood);

    // Fire char: deep rough charcoal soot
    const charAmt = saturate(S.y);
    base = mix(base, vec3(0.01, 0.009, 0.008), charAmt.mul(0.86));

    // Ground contact shadow + direct cavity AO for film-grade solidity
    const groundAO = smoothstep(0.0, 0.22, localM.y).mul(0.26).add(0.74);
    const finalAO = ao.mul(groundAO);
    mat.colorNode = base.mul(finalAO.mul(0.42).add(0.58));
    mat.aoNode = finalAO;

    // ---- Physical Roughness, Metalness, Clearcoat, Sheen & Thin-Film Iridescence ----
    const roughVar = microH.mul(float(0.09).mul(wSteel.add(wGold).add(wLeather)).add(float(0.055).mul(wSkin.add(wChitin).add(wWood)))).mul(near);
    let rough = saturate(surf.x.add(roughVar).sub(scratch.mul(0.1).mul(wSteel)).add(ao.oneMinus().mul(0.22).mul(metalMask)));
    rough = mix(rough, float(0.88), footDust.mul(0.65));
    rough = mix(rough, float(0.11), blood);
    rough = mix(rough, float(0.98), charAmt.mul(0.88));
    mat.roughnessNode = clamp01Node(rough, 0.07, 0.99);

    const metal = surf.y.mul(blood.mul(0.88).oneMinus()).mul(charAmt.mul(0.92).oneMinus()).mul(footDust.mul(0.6).oneMinus());
    mat.metalnessNode = saturate(metal);

    // Clearcoat: glossy dragon scales/chitin, forged armor gleam, wet arterial blood
    const baseCC = wChitin.mul(0.64).add(wSteel.mul(0.2)).add(wGold.mul(0.26));
    const cc = max(baseCC.mul(ao), blood.mul(0.92)).mul(charAmt.mul(0.95).oneMinus());
    mat.clearcoatNode = saturate(cc);
    mat.clearcoatRoughnessNode = mix(float(0.2), float(0.08), blood);

    // Subtle organic thin-film iridescence on dragon scales & glossy chitin carapaces
    mat.iridescenceNode = wChitin.mul(0.32).mul(ao).mul(charAmt.oneMinus()).mul(blood.oneMinus());

    // Grazing velvet/fiber sheen on woven cloth, capes, robes, fur & horsehair plumes
    const sheenAmt = wCloth.mul(0.55).add(wFur.mul(0.65)).mul(charAmt.oneMinus()).mul(blood.oneMinus());
    mat.sheenNode = mix(base, vec3(0.95, 0.91, 0.85), 0.4).mul(sheenAmt);
    mat.sheenRoughnessNode = mix(float(0.72), float(0.48), wFur);

    // ---- Subsurface Scattering (skin, ears, backlit dragon wings), Fresnel Rim & Emissive ----
    const fres = pow(saturate(dot(normalView, positionViewDirection)).oneMinus(), 3.2);
    const viewDirW = normalize(cameraPosition.sub(positionWorld));
    const backSun = pow(saturate(dot(viewDirW, this.sun.negate())), 2.6);
    const sssCol = mix(vec3(0.64, 0.16, 0.05), vec3(0.16, 0.34, 0.06), S.x);
    const sss = sssCol.mul(this.sunCol).mul(wSkin.mul(0.2).add(wLeather.mul(vc.a).mul(0.28))).mul(fres.mul(0.65).add(backSun.mul(0.8))).mul(ao);
    const ember = vec3(1.8, 0.34, 0.04).mul(smoothstep(0.56, 0.92, charAmt)).mul(smoothstep(0.32, 0.72, gFine)).mul(0.5);
    const isBuff = step(float(1.75), S.z);
    const hitFlash = max(S.z.sub(isBuff.mul(2.0)), float(0));
    const rallyRim = vec3(0.95, 0.7, 0.18).mul(fres.mul(0.22).add(0.014)).mul(isBuff);
    mat.emissiveNode = base.mul(fres).mul(this.rim).mul(finalAO)
      .add(sss)
      .add(vc.rgb.mul(surf.z))
      .add(vec3(1, 0.52, 0.36).mul(hitFlash.mul(0.14)))
      .add(rallyRim)
      .add(vec3(0.35, 0.5, 0.06).mul(S.x.mul(fres).mul(0.06)))
      .add(ember)
      .add(team.mul(far).mul(0.025));
    return mat;
  }

  begin(camera) {
    this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m4, camera.coordinateSystem, camera.reversedDepth);
    this.cx = camera.position.x; this.cy = camera.position.y; this.cz = camera.position.z; this.fov = Math.tan(camera.fov * Math.PI / 360) / Math.tan(0.4); this.drawn = 0; this.lodBuiltThisFrame = 0;
    for (const T of this.types) for (const L of T) if (L) L.n = 0;
  }
  add(type, x, y, z, yaw, rowA, rowB, blend, scale, pitch, roll, team, seed, und, char, flash, wound, shadowPad = 14, buff = 0) {
    const u = UNITS[type], R = Math.max(u.h, u.r * 2) * (type === 10 ? 2.4 : 1);
    this.sph.center.set(x, y + u.h * 0.5, z); this.sph.radius = R + shadowPad; if (!this.fr.intersectsSphere(this.sph)) return;
    const dx = x - this.cx, dy = y - this.cy, dz = z - this.cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz) * this.fov * this.lodBias, D = LOD_DIST[type];
    const lod = d < D[0] ? 0 : d < D[1] ? 1 : 2;
    let L = this.types[type][lod];
    if (!L) {
      if (this.lodBias < 0.01 || this.lodBuiltThisFrame < 2) { L = this.ensureLod0(type); this.lodBuiltThisFrame++; }
      else L = this.types[type][1];
    }
    if (L.n >= L.cap) this.grow(L, L.n + 1);
    const a = L.arr, o = L.n++ * ISTRIDE; this.drawn++;
    const fl = flash > 0 ? (flash > 1.5 ? 1.5 : flash) : 0;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = yaw; a[o + 4] = rowA; a[o + 5] = rowB; a[o + 6] = blend; a[o + 7] = scale * this.scales[type]; a[o + 8] = pitch; a[o + 9] = roll; a[o + 10] = team; a[o + 11] = seed; a[o + 12] = und; a[o + 13] = char; a[o + 14] = fl + (buff ? 2.0 : 0); a[o + 15] = wound;
  }
  end() {
    this.tris = 0;
    for (const T of this.types) for (const L of T) { if (!L) continue; L.mesh.visible = L.n > 0; L.mesh.geometry.instanceCount = L.n; if (L.n) { L.ib.clearUpdateRanges(); L.ib.addUpdateRange(0, L.n * ISTRIDE); L.ib.needsUpdate = true; this.tris += L.n * L.tris; } }
  }
}

function clamp01Node(v, lo, hi) { return min(max(v, float(lo)), float(hi)); }
