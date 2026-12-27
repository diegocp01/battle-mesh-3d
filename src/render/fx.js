// Particles (stateless, animated in the vertex shader), projectiles, spent arrows and ward domes.
import * as THREE from 'three/webgpu';
import {
  Fn, If, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, cross, dot,
  exp, float, fract, length, max, min, mix, normalView, normalize, positionGeometry, positionLocal,
  positionViewDirection, positionWorld, pow, saturate, sin, smoothstep, texture, uniform, uv,
  varying, vec2, vec3, vec4,
} from 'three/tsl';
import { EV, PK, PSTRIDE, T, PALETTE_COLORS, UNITS, colorIdxOf } from '../shared/units.js';

const CAP = 24576, CAP_DEB = 600, LIGHT_COUNT = 6, R = Math.random, TAU = 6.2832;

export class Fx {
  constructor(scene, noise, sky, world) {
    this.w = world; this.time = uniform(0); this.now = 0; this.head = 0; this.lo = 1e9; this.hi = -1;
    this.scene = scene; this.quality = 1; this.focus = new THREE.Vector3(); this.cam = new THREE.Vector3(0, 50, 50);

    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.arr = new Float32Array(CAP * 16).fill(-1e6);
    for (let i = 0; i < CAP; i++) this.arr[i * 16 + 7] = 0.001;
    this.ib = new THREE.InstancedInterleavedBuffer(this.arr, 16, 1);
    this.ib.setUsage(THREE.DynamicDrawUsage);
    ['p0', 'p1', 'p2', 'p3'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4)));
    g.instanceCount = CAP; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    // p0: origin, birth | p1: velocity or axis, life | p2: rgb, additive | p3: size0, size1, gravity, mode
    // mode: 0 = turbulent volumetric billboard, 1 = velocity streak, 2 = static segment, 3 = ground shockwave ring
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    m.name = 'particles';
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;

    const p0 = attribute('p0', 'vec4'), p1 = attribute('p1', 'vec4'), p2 = attribute('p2', 'vec4'), p3 = attribute('p3', 'vec4');
    const age = this.time.sub(p0.w).div(p1.w);
    const vAge = varying(age), vCol = varying(p2);
    const vSeed = varying(fract(p0.x.mul(7.31).add(p0.z.mul(3.17)).add(p0.w.mul(13.7))));
    const vMode = varying(p3.w);

    m.vertexNode = Fn(() => {
      const t = max(this.time.sub(p0.w), 0).toVar();
      const alive = age.greaterThanEqual(0).and(age.lessThan(1));
      const a = saturate(age), q = positionGeometry;
      const drag = float(1).sub(exp(t.mul(-1.6))).div(1.6);
      const size = mix(p3.x, p3.y, pow(max(a, 0.0001), 0.6)).toVar();
      const c = p0.xyz.add(p1.xyz.mul(drag)).add(vec3(0, p3.z.mul(t).mul(t).mul(0.5), 0)).toVar();
      const out = vec4(0, 0, 2, 1).toVar();

      If(alive, () => {
        If(p3.w.lessThan(0.5), () => {
          // Mode 0: upright-biased turbulent billboard (keeps upward flame advection & top-sun smoke shading true)
          const vp = cameraViewMatrix.mul(vec4(c, 1)).toVar();
          const swayMax = mix(float(0.55), float(0.24), smoothstep(0.45, 0.7, p2.w));
          const an = sin(p0.x.mul(7.3).add(p0.z.mul(5.1))).mul(swayMax).add(t.mul(sin(p0.z.mul(3.3)).mul(0.38)));
          const riseStretch = mix(float(1.0), float(1.32), smoothstep(0.4, 2.2, p1.y.add(p3.z)).mul(smoothstep(0.5, 0.85, p2.w)).mul(pow(max(a, 0.0001), 0.55)));
          const sx = q.x.mul(size), sy = q.y.mul(size).mul(riseStretch);
          vp.x.addAssign(sx.mul(cos(an)).sub(sy.mul(sin(an))));
          vp.y.addAssign(sx.mul(sin(an)).add(sy.mul(cos(an))));
          out.assign(cameraProjectionMatrix.mul(vp));
        }).Else(() => {
          If(p3.w.lessThan(2.5), () => {
            // Mode 1: velocity-aligned motion streak | Mode 2: static line segment (lightning)
            const ax = p1.xyz.toVar();
            If(p3.w.lessThan(1.5), () => {
              const vel = p1.xyz.mul(exp(t.mul(-1.6))).add(vec3(0, p3.z.mul(t), 0));
              const spd = length(vel);
              const dir = vel.div(max(spd, 0.001));
              ax.assign(dir.mul(min(max(spd, 1.8).mul(0.064), float(2.8))));
            }).Else(() => {
              c.assign(p0.xyz.add(p1.xyz.mul(0.5)));
            });
            const sd = normalize(cross(ax, cameraPosition.sub(c)).add(vec3(1e-5, 1e-6, 0)));
            out.assign(cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(c.add(ax.mul(q.y)).add(sd.mul(q.x.mul(size))), 1)));
          }).Else(() => {
            // Mode 3: horizontal ground-hugging expanding shockwave ring in XZ plane
            const rSize = mix(p3.x, p3.y, pow(max(a, 0.0001), 0.42));
            const anR = p0.x.mul(5.3).add(p0.z.mul(3.7));
            const rx = q.x.mul(cos(anR)).sub(q.y.mul(sin(anR))).mul(rSize);
            const rz = q.x.mul(sin(anR)).add(q.y.mul(cos(anR))).mul(rSize);
            out.assign(cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(c.add(vec3(rx, 0, rz)), 1)));
          });
        });
      });
      return out;
    })();

    // Fragment shading: dual-octave turbulent blackbody fire, 3D-lit volumetric smoke, tapered streaks & shockwave rings
    const u = uv().sub(0.5), rr = length(u).mul(2);
    const isFire = smoothstep(0.45, 0.65, vCol.w);
    const isWarm = smoothstep(0.0, 0.45, vCol.r.sub(vCol.b));
    const isBill = smoothstep(0.5, 0.3, vMode);
    const isStreak = smoothstep(0.5, 0.7, vMode).mul(smoothstep(2.5, 2.3, vMode));
    const isBolt = smoothstep(1.5, 1.7, vMode).mul(smoothstep(2.5, 2.3, vMode));
    const isRing = smoothstep(2.5, 2.7, vMode);

    // Dual-octave upward-advecting turbulent noise (r = 6-oct FBM, g = fine high-freq eddies)
    const uv1 = uv().mul(0.46).add(vec2(vSeed.mul(1.7), vSeed.mul(3.7).sub(vAge.mul(0.52))));
    const n1 = texture(noise, uv1).r;
    const uv2 = uv().mul(1.18).add(vec2(n1.sub(0.5).mul(0.28).add(vSeed.mul(5.3)), vSeed.mul(2.1).sub(vAge.mul(1.18))));
    const t2 = texture(noise, uv2), n2 = t2.r, nFine = t2.g;
    const turb = n1.mul(0.58).add(n2.mul(0.32)).add(nFine.mul(0.1));

    // Mode 0 silhouettes: ragged licking fire tongues vs billowy volumetric smoke clouds
    const flameTip = smoothstep(0.18, 0.96, uv().y).mul(0.24);
    const fireShape = smoothstep(0.95, 0.22, rr.add(flameTip).add(turb.sub(0.5).mul(1.52)));
    const smokeShape = smoothstep(1.0, 0.14, rr.add(turb.sub(0.5).mul(1.28)));
    const billShape = mix(smokeShape, fireShape, isFire);

    // Mode 1 (tapered bright-head streak) & Mode 2 (electric plasma bolt)
    const sparkShape = smoothstep(0.5, 0.0, u.x.abs()).mul(smoothstep(0.0, 0.52, uv().y)).mul(smoothstep(1.0, 0.74, uv().y));
    const boltShape = pow(max(smoothstep(0.5, 0.0, u.x.abs()), 0.0001), 1.25).mul(smoothstep(0.5, 0.36, u.y.abs()));
    const streakShape = mix(sparkShape, boltShape, isBolt);

    // Mode 3: crisp expanding ground shockwave ring with turbulent leading pressure crest
    const rDist = rr.add(n2.sub(0.5).mul(0.09));
    const ringOuter = smoothstep(0.99, 0.84, rDist);
    const ringInner = smoothstep(mix(float(0.3), float(0.74), pow(max(saturate(vAge), 0.0001), 0.55)), float(0.86), rDist);
    const ringCrest = smoothstep(0.7, 0.87, rDist).mul(ringOuter);
    const ringShape = ringOuter.mul(ringInner).mul(n1.mul(0.42).add(0.74));

    const soft = mix(mix(billShape, streakShape, isStreak), ringShape, isRing);
    const stdFade = smoothstep(0, 0.06, vAge).mul(smoothstep(1, 0.28, vAge));
    const ringFade = smoothstep(0, 0.04, vAge).mul(pow(max(smoothstep(1, 0.06, vAge), 0.0001), 1.35));
    const fade = mix(stdFade, ringFade, isRing);
    const al = soft.mul(fade).mul(mix(0.68, 1.0, vCol.w));

    // Physically inspired blackbody fire temperature curve (incandescent white-yellow -> molten gold-orange -> fiery crimson -> soot)
    const filament = smoothstep(0.3, 0.78, n2.mul(0.65).add(nFine.mul(0.35)));
    const cool = saturate(rr.mul(0.66).add(vAge.mul(0.84)).sub(filament.mul(0.22)));
    const luma = max(vCol.r, max(vCol.g, vCol.b)).mul(0.42).add(0.58);
    const coreCol = vec3(1.82, 1.46, 0.95).mul(luma);
    const midCol = vCol.rgb.mul(vec3(1.12, 0.92, 0.56));
    const tailCol = vec3(0.95, 0.14, 0.02).mul(luma);
    const sootCol = vec3(0.08, 0.038, 0.028);
    const bbFire = mix(
      mix(mix(coreCol, midCol, smoothstep(0.08, 0.36, cool)), tailCol, smoothstep(0.36, 0.74, cool)),
      sootCol,
      smoothstep(0.74, 0.98, vAge).mul(isBill),
    );
    const coolPlasma = mix(vCol.rgb.mul(1.45).add(vec3(0.45, 0.65, 0.95)), vCol.rgb, smoothstep(0.06, 0.48, rr));
    const streakHeat = mix(
      vCol.rgb.mul(mix(float(1.35), float(0.85), uv().y.oneMinus())),
      vCol.rgb.mul(vec3(1.25, 0.45, 0.14)),
      smoothstep(0.18, 0.85, vAge).mul(isWarm),
    );
    const emissiveCol = mix(
      mix(coolPlasma, bbFire, isWarm),
      streakHeat,
      isStreak,
    ).add(vec3(1.4, 1.1, 0.7).mul(ringCrest.mul(isRing).mul(isFire).mul(0.65)));

    // Sculpted 3D-lit volumetric smoke / dust / blood shading (sunlit crown, dark shadowed belly, subtle rim light)
    const billTop = saturate(uv().y.mul(0.92).add(n1.sub(0.5).mul(0.82)).add(n2.sub(0.5).mul(0.42)));
    const domeTop = mix(billTop, saturate(ringCrest.mul(0.58).add(n1.mul(0.42)).add(0.18)), isRing);
    const dayScale = mix(float(1.0), float(0.18), sky.u.night);
    const sunLit = sky.u.sun.mul(0.82).add(sky.u.hor.mul(0.32));
    const bellyLit = sky.u.hor.mul(0.28).add(sky.u.gnd.mul(0.22));
    const rim = smoothstep(0.32, 0.9, rr).mul(smoothstep(0.35, 0.86, uv().y)).mul(0.36).mul(isBill);
    const smokeLit = mix(bellyLit, sunLit, smoothstep(0.12, 0.88, domeTop)).add(sky.u.sun.mul(rim)).mul(dayScale);
    const puffAO = mix(float(0.62), float(1.18), saturate(domeTop.mul(0.78).add(nFine.mul(0.36))));
    const matCol = vCol.rgb.mul(smokeLit).mul(mix(float(1.0), puffAO, saturate(isBill.add(isRing))));

    const finalCol = mix(matCol, emissiveCol, isFire);
    // Flames (add ~0.90) softly pick up dark soot opacity at very end of life while pure additive flashes (add = 1) stay pure additive
    const isFlameBody = isWarm.mul(isBill).mul(smoothstep(0.99, 0.95, vCol.w)).mul(isFire);
    const effAdd = vCol.w.mul(mix(float(1.0), smoothstep(0.98, 0.68, vAge), isFlameBody));
    m.outputNode = vec4(finalCol.mul(al), al.mul(effAdd.oneMinus()));

    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; scene.add(this.mesh);

    // missiles in flight and arrows left standing: detailed shaft, steel broadhead tip & 3 feather fletching vanes
    const arrowGeo = () => {
      const P = [], N = [], C = [], I = [];
      const add = (geo, colFn) => {
        const o = P.length / 3, p = geo.attributes.position, n = geo.attributes.normal;
        for (let i = 0; i < p.count; i++) {
          P.push(p.getX(i), p.getY(i), p.getZ(i));
          N.push(n.getX(i), n.getY(i), n.getZ(i));
          C.push(...colFn(p, i));
        }
        if (geo.index) for (let i = 0; i < geo.index.count; i++) I.push(geo.index.getX(i) + o);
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

    const rock = new THREE.IcosahedronGeometry(1, 2);
    { const p = rock.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.84 + 0.24 * Math.sin(p.getX(i) * 5 + p.getY(i) * 7 + p.getZ(i) * 3) + 0.08 * Math.cos(p.getX(i) * 11 - p.getZ(i) * 9); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } rock.computeVertexNormals(); }
    this.stones = mk(rock, new THREE.MeshStandardMaterial({ color: '#77736b', roughness: 0.95 }), 400);

    // Turbulent animated molten-plasma fireball & meteor shader (boiling cracks + incandescent core + Fresnel blaze)
    const hot = new THREE.MeshBasicNodeMaterial({ fog: false });
    const pL = normalize(positionLocal);
    const fUv1 = vec2(pL.x.mul(0.85).add(pL.z.mul(0.55)), pL.y.mul(0.85)).add(vec2(this.time.mul(0.45), this.time.mul(-0.72)));
    const fUv2 = vec2(pL.z.mul(1.45).sub(pL.x.mul(0.7)), pL.y.mul(1.45).add(pL.x.mul(0.55))).add(vec2(this.time.mul(-0.78), this.time.mul(-1.22)));
    const fn1 = texture(noise, fUv1).r, fn2 = texture(noise, fUv2).r;
    const plasma = fn1.mul(0.58).add(fn2.mul(0.42));
    const fRim = pow(max(saturate(dot(normalize(normalView), normalize(positionViewDirection)).abs()).oneMinus(), 0.0001), 2.1);
    const pulse = sin(this.time.mul(14).add(fn1.mul(6))).mul(0.12).add(1.0);
    const magmaCrust = vec3(1.5, 0.2, 0.03);
    const magmaMolten = vec3(5.6, 1.95, 0.26);
    const magmaWhite = vec3(10.5, 8.2, 4.0);
    const magmaCol = mix(
      mix(magmaCrust, magmaMolten, smoothstep(0.24, 0.56, plasma)),
      magmaWhite,
      smoothstep(0.56, 0.84, plasma),
    );
    hot.colorNode = magmaCol.add(vec3(7.2, 3.2, 0.65).mul(fRim)).mul(pulse);
    this.fire = mk(new THREE.IcosahedronGeometry(1, 3), hot, 300, false);

    this.webs = mk(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 1, flatShading: true }), 300);

    const dm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    const fr = pow(max(saturate(dot(normalView, positionViewDirection).abs()).oneMinus(), 0.0001), 2.4);
    const hx = texture(noise, positionWorld.xy.add(positionWorld.z).mul(0.09).add(this.time.mul(0.05))).r;
    dm.colorNode = vec3(0.35, 0.75, 1.0).mul(fr.mul(1.5).add(smoothstep(0.53, 0.6, hx).mul(0.32)).add(0.035));
    this.domes = mk(new THREE.SphereGeometry(7, 40, 20), dm, 64, false); this.domes.renderOrder = 9;

    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3(); this.D = new THREE.Vector3(); this.Z = new THREE.Vector3(0, 0, 1);
    this.Y = new THREE.Vector3(0, 1, 0); this._E = new THREE.Euler(); this._Q2 = new THREE.Quaternion(); this._N = new THREE.Vector3(); this._fwd = new THREE.Vector3(); this._col = new THREE.Color();

    // 6-light dynamic fire & spell lighting pool
    this.lights = [];
    for (let i = 0; i < LIGHT_COUNT; i++) {
      const l = new THREE.PointLight('#ff6d1f', 0, 44, 1.9);
      scene.add(l);
      this.lights.push({ light: l, intensity: 0, base: 0, decayRate: 8, phase: i * 1.13, warm: true });
    }
    this.flash = this.lights[0].light;
    this.fireHeat = 0;
    this.ffa = false;
    this.teamC = PALETTE_COLORS.map((c) => new THREE.Color(c));

    // Physical 3D ballistic battle debris: battered curved shields/armor plates & jagged wood/stone chunks
    const shieldDebrisGeo = () => {
      const geo = new THREE.BoxGeometry(0.46, 0.62, 0.036, 4, 3, 1);
      const p = geo.attributes.position, C = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        let px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
        const nx = px / 0.23, ny = py / 0.31;
        // Gently curved scutum profile with slightly tapered/battered corners and central boss
        const taper = 1 - 0.14 * ny * ny;
        px *= taper;
        const curve = -0.095 * nx * nx;
        const boss = Math.exp(-(nx * nx * 4.5 + ny * ny * 4.5)) * (pz > 0 ? 0.042 : 0.01);
        const dent = Math.sin(px * 19 + py * 13) * 0.008;
        p.setXYZ(i, px, py, pz + curve + boss + dent);
        const edge = Math.max(Math.abs(nx), Math.abs(ny));
        const shade = edge > 0.85 ? 0.68 : boss > 0.018 ? 1.05 : 0.94;
        C[i * 3] = shade; C[i * 3 + 1] = shade; C[i * 3 + 2] = shade;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
      geo.computeVertexNormals();
      return geo;
    };
    const woodDebrisGeo = () => {
      const geo = new THREE.BoxGeometry(0.54, 0.085, 0.145, 3, 1, 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
        const end = Math.abs(px) / 0.27;
        const jag = 1 - 0.34 * end * end + 0.16 * Math.sin(px * 17 + pz * 23);
        const twist = Math.sin(px * 9.5 + py * 14) * 0.018;
        p.setXYZ(i, px * (0.92 + 0.14 * Math.cos(pz * 25 + py * 19)), py * jag + twist, pz * (0.78 + 0.3 * Math.sin(px * 13 - py * 11)));
      }
      geo.computeVertexNormals();
      return geo;
    };
    const mkDebris = (geo, mat, isShield) => {
      const m = new THREE.InstancedMesh(geo, mat, CAP_DEB);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0; m.visible = false; m.frustumCulled = false;
      m.castShadow = false; m.receiveShadow = true;
      const initCol = new THREE.Color(isShield ? '#cccccc' : '#6e4c2e');
      for (let i = 0; i < CAP_DEB; i++) m.setColorAt(i, initCol);
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor.needsUpdate = true;
      scene.add(m);
      return {
        mesh: m, isShield, head: 0, count: 0, movingN: 0, dirty: false,
        x: new Float32Array(CAP_DEB), y: new Float32Array(CAP_DEB), z: new Float32Array(CAP_DEB),
        vx: new Float32Array(CAP_DEB), vy: new Float32Array(CAP_DEB), vz: new Float32Array(CAP_DEB),
        rx: new Float32Array(CAP_DEB), ry: new Float32Array(CAP_DEB), rz: new Float32Array(CAP_DEB),
        wx: new Float32Array(CAP_DEB), wy: new Float32Array(CAP_DEB), wz: new Float32Array(CAP_DEB),
        sx: new Float32Array(CAP_DEB), sy: new Float32Array(CAP_DEB), sz: new Float32Array(CAP_DEB),
        bounces: new Uint8Array(CAP_DEB), moving: new Uint8Array(CAP_DEB), movingIdx: new Int16Array(CAP_DEB),
      };
    };
    this._debShieldPool = mkDebris(shieldDebrisGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.42 }), true);
    this._debWoodPool = mkDebris(woodDebrisGeo(), new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.04 }), false);
    this.debrisShields = this._debShieldPool.mesh;
    this.debrisWood = this._debWoodPool.mesh;
  }

  emit(x, y, z, vx, vy, vz, life, r, g, b, add, s0, s1, grav, mode = 0, delay = 0) {
    const i = this.head; this.head = (this.head + 1) % CAP; const a = this.arr, o = i * 16;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = this.now + delay;
    a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = life;
    a[o + 8] = r; a[o + 9] = g; a[o + 10] = b; a[o + 11] = add;
    a[o + 12] = s0; a[o + 13] = s1; a[o + 14] = grav; a[o + 15] = mode;
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
  }

  // Smart distance scaling: full richness from angled top-view (dist 65-115), gracefully thins when far out
  n(x, y, z, k) {
    const d = Math.hypot(x - this.cam.x, y - this.cam.y, z - this.cam.z);
    const v = k * this.quality * Math.min(1, 95 / (d + 12));
    return Math.floor(v) + (R() < v % 1 ? 1 : 0);
  }

  dust(x, y, z, s, k = 5, up = 1) {
    for (let q = this.n(x, y, z, k); q > 0; q--) {
      const a = R() * TAU, v = s * (0.6 + R());
      this.emit(x + Math.cos(a) * s * 0.42, y + 0.16, z + Math.sin(a) * s * 0.42, Math.cos(a) * v, (0.45 + R() * 0.95) * up * Math.sqrt(s), Math.sin(a) * v, 0.95 + R() * 1.15, 0.44, 0.36, 0.26, 0, 0.36 * s, 1.6 * s, -0.35);
    }
  }

  flame(x, y, z, s, k, life = 0.72) {
    this.fireHeat = Math.min(25, this.fireHeat + Math.min(0.6, s * k * 0.015));
    // Roaring turbulent fire tongues
    for (let q = this.n(x, y, z, k); q > 0; q--) {
      this.emit(
        x + (R() - 0.5) * s * 0.9, y + R() * s * 0.55, z + (R() - 0.5) * s * 0.9,
        (R() - 0.5) * s * 1.1, 0.95 + R() * 1.85 * s, (R() - 0.5) * s * 1.1,
        life * (0.62 + R() * 0.72), 3.8, 1.55, 0.32, 0.91, 0.36 * s + 0.14, 0.15 * s + 0.05, 1.55,
      );
    }
    // Curling dark soot smoke rising above the flame
    for (let q = this.n(x, y, z, k * 0.36); q > 0; q--) {
      const sh = 0.065 + R() * 0.045;
      this.emit(
        x + (R() - 0.5) * s * 0.7, y + s * (0.4 + R() * 0.4), z + (R() - 0.5) * s * 0.7,
        (R() - 0.5) * (0.7 + s * 0.6), 1.35 + R() * 1.5 * Math.sqrt(s), (R() - 0.5) * (0.7 + s * 0.6),
        life * (1.7 + R() * 1.3), sh, sh * 0.94, sh * 0.9, 0, 0.32 * s + 0.14, 1.25 * s + 0.36, 0.65, 0, 0.08 + R() * 0.12,
      );
    }
    // Bright upward-drifting incandescent ember streaks
    for (let q = this.n(x, y, z, k * 0.62); q > 0; q--) {
      const sw = R() * TAU, sp = 0.5 + R() * (1.0 + s * 0.9);
      this.emit(
        x + (R() - 0.5) * s * 0.8, y + R() * s * 0.6, z + (R() - 0.5) * s * 0.8,
        Math.cos(sw) * sp, 1.9 + R() * 3.2 * Math.sqrt(s), Math.sin(sw) * sp,
        0.55 + R() * 0.85, 5.8, 2.7, 0.65, 1, 0.045 + R() * 0.03, 0.012, 0.35 - R() * 1.2, 1,
      );
    }
  }

  bolt(ax, ay, az, bx, by, bz, w, col, life) {
    const n = Math.max(4, Math.min(16, Math.round(Math.hypot(bx - ax, by - ay, bz - az) / 1.1)));
    let px = ax, py = ay, pz = az;
    const j = Math.hypot(bx - ax, by - ay, bz - az) / n * 0.55;
    for (let i = 1; i <= n; i++) {
      const t = i / n, e = i === n ? 0 : 1;
      const x = ax + (bx - ax) * t + (R() - 0.5) * 2 * j * e;
      const y = ay + (by - ay) * t + (R() - 0.5) * 2 * j * e;
      const z = az + (bz - az) * t + (R() - 0.5) * 2 * j * e;
      this.emit(px, py, pz, x - px, y - py, z - pz, life, ...col, 1, w, w * 0.4, 0, 2);
      if (R() < 0.35) this.emit(x, y, z, (R() - 0.5) * j * 3, (R() - 0.7) * j * 3, (R() - 0.5) * j * 3, life * 0.72, ...col, 1, w * 0.52, 0.01, 0, 2);
      px = x; py = y; pz = z;
    }
  }

  blast(x, y, z, r, kind) {
    const gy = Math.max(y, this.w.ground(x, z)) + 0.16;
    if (kind === 4) {
      // Spider web burst: gossamer cloud + sticky strands
      for (let q = this.n(x, y, z, 9); q > 0; q--) { const a = R() * TAU; this.emit(x, y + 0.4, z, Math.cos(a) * 2.2, 1 + R() * 1.2, Math.sin(a) * 2.2, 0.85, 0.92, 0.92, 0.9, 0, 0.14, 0.95, -4.5); }
      for (let q = this.n(x, y, z, 6); q > 0; q--) { const a = R() * TAU; this.emit(x, y + 0.35, z, Math.cos(a) * (2 + R() * 3), 1.5 + R() * 2, Math.sin(a) * (2 + R() * 3), 0.55, 0.95, 0.95, 0.92, 0, 0.04, 0.02, -8, 1); }
      return;
    }
    if (kind === 2) {
      // Blunt / Boulder / Gorilla Slam / Heavy Crash: ground shockwave ring + earth clods + sunlit dust
      this.emit(x, gy, z, 0, 0.05, 0, 0.56 + r * 0.06, 0.56, 0.46, 0.34, 0, r * 0.55, r * 3.5, 0, 3);
      this.dust(x, y, z, Math.sqrt(r) * 1.25, 14 + r * 6, 1.55);
      for (let q = this.n(x, y, z, 10 + r * 11); q > 0; q--) {
        const a = R() * TAU, v = 2.2 + R() * r * 2.2, pebble = R() < 0.3;
        this.emit(x + Math.cos(a) * r * 0.25, y + 0.22, z + Math.sin(a) * r * 0.25, Math.cos(a) * v, 3.5 + R() * (5.2 + r * 1.3), Math.sin(a) * v, 0.95 + R() * 0.95, pebble ? 0.34 : 0.14, pebble ? 0.3 : 0.095, pebble ? 0.25 : 0.058, 0, 0.1 + R() * 0.16, 0.08, -14.5, q & 1);
      }
      // Physical 3D stone chips hurled out by heavy boulder / slam impacts
      const chips = Math.min(8, Math.max(3, Math.round(r * 1.6)));
      for (let q = this.n(x, y, z, chips); q > 0; q--) {
        const a = R() * TAU, v = 2.5 + R() * (3.2 + r * 1.4);
        this.spawnDebris(x + Math.cos(a) * r * 0.25, gy + 0.25, z + Math.sin(a) * r * 0.25, Math.cos(a) * v, 4.2 + R() * (4.5 + r), Math.sin(a) * v, 2, 0);
      }
      return;
    }

    const big = kind === 3 ? 2.5 : 1;
    const K = kind === 1 ? [2.2, 3.0, 6.0] : [5.2, 2.15, 0.46];
    if (kind === 0 || kind === 3) this.fireHeat = Math.min(25, this.fireHeat + (kind === 3 ? 6.0 : 1.8));

    // Expanding horizontal ground shockwave ring (incandescent blast front + trailing dust wave)
    this.emit(x, gy, z, 0, 0.08, 0, 0.46 * Math.sqrt(big), K[0] * 1.2, K[1] * 1.2, K[2] * 1.2, 1, r * 0.5, r * (kind === 3 ? 4.4 : 3.3), 0, 3);
    this.emit(x, gy + 0.04, z, 0, 0.05, 0, 0.88 * Math.sqrt(big), 0.5, 0.41, 0.3, 0, r * 0.65, r * (kind === 3 ? 5.0 : 3.7), 0, 3, 0.05);

    if (kind === 3) {
      // Meteor: colossal ejecta curtain, dirt spray & towering mushroom smoke column
      for (let q = this.n(x, y, z, 240) + 45; q > 0; q--) { const a = R() * TAU, v = r * (2.4 + R() * 0.6); this.emit(x + Math.cos(a) * r * 0.4, y + 0.6 + R(), z + Math.sin(a) * r * 0.4, Math.cos(a) * v, 1.8 + R() * 2.2, Math.sin(a) * v, 1.0 + R() * 0.8, 0.42, 0.34, 0.25, 0, r * 0.15, r * 0.55, 0.2); }
      for (let q = this.n(x, y, z, 280) + 45; q > 0; q--) { const a = R() * TAU, v = r * (0.3 + R() * 1.25); this.emit(x, y + 0.5, z, Math.cos(a) * v, r * (1.3 + R() * 2.3), Math.sin(a) * v, 1.6 + R() * 1.4, 0.13, 0.09, 0.055, 0, 0.16 + R() * 0.48, 0.18, -13.5, q & 1); }
      for (let q = 0; q < 95; q++) { const h = R(), a = R() * TAU, w = r * (0.14 + h * 0.44) * R(); this.emit(x + Math.cos(a) * w, y + 1, z + Math.sin(a) * w, Math.cos(a) * w * 0.5, r * (0.38 + h * 1.2), Math.sin(a) * w * 0.5, 3.6 + R() * 4.2, 0.05 + h * 0.09, 0.045 + h * 0.085, 0.042 + h * 0.08, 0, r * 0.38, r * (0.95 + h * 0.78), 0.22, 0, R() * 0.72); }
      for (let q = 0; q < 68; q++) { const a = R() * TAU, w = r * R() * 0.72; this.emit(x + Math.cos(a) * w, y + 0.5, z + Math.sin(a) * w, Math.cos(a) * w * 0.65, r * (0.55 + R() * 1.4), Math.sin(a) * w * 0.65, 0.75 + R() * 0.95, 6.2, 2.5, 0.5, 0.92, r * 0.36, r * 0.88, 0.9); }
    }

    // Brilliant flash core
    this.emit(x, y + r * 0.22, z, 0, 0, 0, 0.17 * big, K[0] * 2.1, K[1] * 2.1, K[2] * 2.1, 1, r * 0.75, r * 3.5, 0);
    // Stage 1: turbulent expanding fireball tongues
    for (let q = this.n(x, y, z, 44 * big); q > 0; q--) {
      const a = R() * TAU, e = R(), v = r * (0.65 + R() * 2.15);
      this.emit(x + Math.cos(a) * r * 0.22, y + 0.38, z + Math.sin(a) * r * 0.22, Math.cos(a) * v, e * r * 2.5, Math.sin(a) * v, 0.38 + R() * 0.56 * big, ...K, 0.91, r * 0.3, r * 0.82, 1.2);
    }
    // Stage 2: rising buoyant inferno crown
    for (let q = this.n(x, y, z, 22 * big); q > 0; q--) {
      const a = R() * TAU, v = r * (0.2 + R() * 0.75);
      this.emit(x + Math.cos(a) * r * 0.18, y + 0.5, z + Math.sin(a) * r * 0.18, Math.cos(a) * v, r * (0.85 + R() * 1.55), Math.sin(a) * v, 0.55 + R() * 0.65 * big, ...K, 0.9, r * 0.34, r * 0.95, 1.8, 0, 0.05 + R() * 0.14);
    }
    // Buoyant rising black soot/smoke mushroom plume
    for (let q = this.n(x, y, z, 32 * big); q > 0; q--) {
      const a = R() * TAU, v = r * (0.28 + R() * 0.85), sh = 0.065 + R() * 0.055;
      this.emit(x + Math.cos(a) * r * 0.2, y + r * 0.25, z + Math.sin(a) * r * 0.2, Math.cos(a) * v, r * (0.5 + R() * 1.0), Math.sin(a) * v, 1.9 + R() * 2.2 * big, sh, sh * 0.93, sh * 0.88, 0, r * 0.4, r * 1.55, 0.85, 0, 0.1 + R() * 0.26);
    }
    // Blazing shower of glowing ember streaks
    for (let q = this.n(x, y, z, 48 * big); q > 0; q--) {
      const a = R() * TAU, v = r * (2.0 + R() * 4.6);
      this.emit(x, y + 0.32, z, Math.cos(a) * v, 3.4 + R() * r * 3.6, Math.sin(a) * v, 0.62 + R() * 1.05, K[0] * 1.15, K[1] * 1.1, K[2], 1, 0.075 * Math.sqrt(big * r), 0.016, -12.8, 1);
    }
    // Flying dark turf clods on fireballs & lightning craters
    if (kind !== 3) {
      for (let q = this.n(x, y, z, 18); q > 0; q--) {
        const a = R() * TAU, v = r * (0.9 + R() * 2.2);
        this.emit(x + Math.cos(a) * r * 0.2, y + 0.2, z + Math.sin(a) * r * 0.2, Math.cos(a) * v, 3.8 + R() * (4.2 + r * 1.2), Math.sin(a) * v, 0.85 + R() * 0.85, 0.12, 0.085, 0.055, 0, 0.1 + R() * 0.13, 0.07, -14.8, 1);
      }
    }
    if (kind === 3) {
      for (let q = this.n(x, y, z, 10); q > 0; q--) {
        const a = R() * TAU, v = 4.5 + R() * r * 1.6;
        this.spawnDebris(x + Math.cos(a) * r * 0.3, gy + 0.4, z + Math.sin(a) * r * 0.3, Math.cos(a) * v, 6.5 + R() * 7.5, Math.sin(a) * v, 2, 0);
      }
    }
    const maxInt = kind === 3 ? 340 : 260;
    this.light(x, y + r * 0.65, z, kind === 1 ? '#8cb8ff' : '#ff6d1f', Math.min(maxInt, r * 36 * big), kind === 3 ? 3.2 : 6.5);
  }

  light(x, y, z, col, intensity, decayRate = 8) {
    if (!(intensity > 0)) return;
    const capped = Math.min(340, intensity);
    const tc = this._col.set(col);
    const warm = tc.r > tc.b + 0.15;
    // Reuse/boost an active nearby light of similar hue to prevent flicker-popping on continuous flames
    for (let i = 0; i < LIGHT_COUNT; i++) {
      const s = this.lights[i];
      if (s.intensity <= 1) continue;
      const lp = s.light.position;
      const dx = lp.x - x, dy = lp.y - y, dz = lp.z - z;
      if (dx * dx + dy * dy + dz * dz < 49) {
        const lc = s.light.color;
        if (Math.abs(lc.r - tc.r) + Math.abs(lc.g - tc.g) + Math.abs(lc.b - tc.b) < 0.7) {
          const w = Math.min(0.6, capped / (s.intensity + capped + 1));
          lp.set(lp.x + (x - lp.x) * w, lp.y + (y - lp.y) * w, lp.z + (z - lp.z) * w);
          lc.lerp(tc, 0.35);
          s.intensity = Math.min(340, Math.max(s.intensity, capped * 0.92));
          s.base = Math.min(340, Math.max(s.base, s.intensity));
          s.decayRate = Math.min(s.decayRate, decayRate);
          s.warm = warm;
          s.light.distance = 20 + Math.sqrt(s.intensity) * 1.4;
          return;
        }
      }
    }
    // Allocate the dimmest / inactive slot in the 6-light pool
    let best = this.lights[0];
    for (let i = 1; i < LIGHT_COUNT; i++) if (this.lights[i].intensity < best.intensity) best = this.lights[i];
    if (best.intensity > capped) return;
    best.light.position.set(x, y, z);
    best.light.color.copy(tc);
    best.intensity = capped;
    best.base = capped;
    best.decayRate = decayRate;
    best.warm = warm;
    best.light.intensity = capped;
    best.light.distance = 20 + Math.sqrt(capped) * 1.4;
  }

  spawnDebris(x, y, z, vx, vy, vz, kind = 0, team = 0, scale = 1) {
    const isShield = kind === 0;
    const pool = isShield ? this._debShieldPool : this._debWoodPool;
    const i = pool.head;
    pool.head = (pool.head + 1) % CAP_DEB;
    if (pool.count < CAP_DEB) pool.count++;
    pool.x[i] = x; pool.y[i] = Math.max(y, this.w.ground(x, z) + 0.08); pool.z[i] = z;
    pool.vx[i] = vx; pool.vy[i] = vy; pool.vz[i] = vz;
    pool.rx[i] = R() * TAU; pool.ry[i] = R() * TAU; pool.rz[i] = R() * TAU;
    pool.wx[i] = (R() - 0.5) * 14; pool.wy[i] = (R() - 0.5) * 12; pool.wz[i] = (R() - 0.5) * 14;
    if (isShield) {
      const sc = (0.88 + R() * 0.26) * scale;
      pool.sx[i] = sc; pool.sy[i] = sc; pool.sz[i] = sc;
      const tc = this.teamC[colorIdxOf(team, this.ffa)] || this.teamC[0];
      const v = 0.84 + R() * 0.22;
      this._col.setRGB(tc.r * v, tc.g * v, tc.b * v);
    } else if (kind === 2) {
      // Rugged weathered stone chip / masonry rubble block
      pool.sx[i] = (0.36 + R() * 0.36) * scale; pool.sy[i] = (0.95 + R() * 0.75) * scale; pool.sz[i] = (0.75 + R() * 0.65) * scale;
      const g = 0.42 + R() * 0.18;
      this._col.setRGB(g * 1.05, g, g * 0.91);
    } else {
      // Jagged wood/bark splinter or broken timber plank
      pool.sx[i] = (0.75 + R() * 0.85) * scale; pool.sy[i] = (0.72 + R() * 0.58) * scale; pool.sz[i] = (0.65 + R() * 0.62) * scale;
      const g = 0.82 + R() * 0.36;
      this._col.setRGB(0.38 * g, 0.25 * g, 0.13 * g);
    }
    pool.mesh.setColorAt(i, this._col);
    pool.mesh.instanceColor.needsUpdate = true;
    pool.bounces[i] = 0;
    if (!pool.moving[i]) { pool.moving[i] = 1; pool.movingIdx[pool.movingN++] = i; }
    this._E.set(pool.rx[i], pool.ry[i], pool.rz[i]);
    this.Q.setFromEuler(this._E);
    this.M.compose(this.P.set(pool.x[i], pool.y[i], pool.z[i]), this.Q, this.S.set(pool.sx[i], pool.sy[i], pool.sz[i]));
    pool.mesh.setMatrixAt(i, this.M);
    pool.mesh.count = pool.count;
    pool.mesh.visible = true;
    pool.dirty = true;
  }

  _stepDebris(pool, dt) {
    if (pool.movingN === 0) {
      if (pool.dirty) { pool.mesh.instanceMatrix.needsUpdate = true; pool.dirty = false; }
      return;
    }
    const { x, y, z, vx, vy, vz, rx, ry, rz, wx, wy, wz, sx, sy, sz, bounces, moving, movingIdx, mesh, isShield } = pool;
    const grav = -15.5;
    for (let k = pool.movingN - 1; k >= 0; k--) {
      const i = movingIdx[k];
      vy[i] += grav * dt;
      x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt;
      rx[i] += wx[i] * dt; ry[i] += wy[i] * dt; rz[i] += wz[i] * dt;
      const gy = this.w.ground(x[i], z[i]);
      const restH = gy + (isShield ? 0.055 : 0.045 * sy[i]);
      if (y[i] <= restH) {
        y[i] = restH;
        if (bounces[i] === 0 && Math.abs(vy[i]) > 1.8) {
          bounces[i] = 1;
          vy[i] = Math.abs(vy[i]) * (0.28 + R() * 0.14);
          vx[i] *= 0.44; vz[i] *= 0.44;
          wx[i] *= 0.52; wy[i] *= 0.52; wz[i] *= 0.52;
        } else {
          // Settle flat onto local terrain slope and disable further CPU updates
          const dhx = this.w.ground(x[i] + 0.45, z[i]) - this.w.ground(x[i] - 0.45, z[i]);
          const dhz = this.w.ground(x[i], z[i] + 0.45) - this.w.ground(x[i], z[i] - 0.45);
          this._N.set(-dhx / 0.9, 1, -dhz / 0.9).normalize();
          const baseAxis = isShield ? this.Z : this.Y;
          this.Q.setFromUnitVectors(baseAxis, this._N);
          this._Q2.setFromAxisAngle(baseAxis, ry[i]);
          this.Q.multiply(this._Q2);
          this.M.compose(this.P.set(x[i], y[i], z[i]), this.Q, this.S.set(sx[i], sy[i], sz[i]));
          mesh.setMatrixAt(i, this.M);
          moving[i] = 0;
          movingIdx[k] = movingIdx[--pool.movingN];
          continue;
        }
      }
      this._E.set(rx[i], ry[i], rz[i]);
      this.Q.setFromEuler(this._E);
      this.M.compose(this.P.set(x[i], y[i], z[i]), this.Q, this.S.set(sx[i], sy[i], sz[i]));
      mesh.setMatrixAt(i, this.M);
    }
    mesh.count = pool.count;
    mesh.visible = pool.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    pool.dirty = false;
  }

  event(t, e, o) {
    const x = e[o + 1], y = e[o + 2], z = e[o + 3], a = e[o + 4], b = e[o + 5], c = e[o + 6], d = e[o + 7];
    if (t === EV.HIT) {
      if (d === 1) {
        // Steel-on-steel / shield parry / armor clang: crisp flash core + 8-14 incandescent sparks + subtle metallic dust
        if (this.n(x, y, z, 1.2) > 0) {
          this.emit(x, y, z, 0, 0.1, 0, 0.085, 7.5, 5.2, 2.2, 1, 0.12, 0.46, 0);
          this.emit(x, y, z, -a * 0.8 + (R() - 0.5), 0.4 + R() * 0.6, -b * 0.8 + (R() - 0.5), 0.38, 0.55, 0.5, 0.44, 0, 0.12, 0.42, -0.6);
        }
        for (let q = this.n(x, y, z, 8 + R() * 6); q > 0; q--) {
          const hotWhite = R() < 0.45;
          this.emit(
            x, y, z,
            -a * (1.2 + R() * 3.8) + (R() - 0.5) * 6.4, 1.1 + R() * 5.0, -b * (1.2 + R() * 3.8) + (R() - 0.5) * 6.4,
            0.22 + R() * 0.34, hotWhite ? 6.4 : 5.2, hotWhite ? 4.6 : 2.1, hotWhite ? 1.85 : 0.45, 1, 0.044 + R() * 0.024, 0.01, -11.5, 1,
          );
        }
      } else if (d === 3) {
        // Arcane ward deflection: shimmering cyan-blue ripple + core flash + directional arcane sparks
        this.emit(x, y, z, 0, 0, 0, 0.12, 2.4, 4.5, 6.8, 1, 0.12, 0.52, 0);
        this.emit(x, y, z, 0, 0.08, 0, 0.28, 0.8, 2.4, 4.8, 1, 0.16, 1.18, 0);
        for (let q = this.n(x, y, z, 7); q > 0; q--) {
          const k = R() * TAU, sp = 2.0 + R() * 4.0;
          this.emit(x, y, z, Math.cos(k) * sp, (R() - 0.3) * 4.0, Math.sin(k) * sp, 0.28 + R() * 0.24, 0.9, 2.8, 5.5, 1, 0.052, 0.01, -2.5, 1);
        }
      } else {
        // Flesh / gore / undead ichor hits: directional arterial droplet streaks + tight spray mist (+ heavy splatter)
        const g = d === 2, heavy = c > 35, ds = Math.min(2.2, 0.75 + c * 0.028);
        const rC = g ? 0.12 : 0.28, gC = g ? 0.22 : 0.012, bC = g ? 0.03 : 0.01;
        for (let q = this.n(x, y, z, (heavy ? 11 : 5) + Math.min(7, c * 0.09)); q > 0; q--) {
          this.emit(
            x, y, z,
            a * (2.6 + R() * 4.6 * ds) + (R() - 0.5) * 2.5, 0.8 + R() * 3.3 * Math.sqrt(ds), b * (2.6 + R() * 4.6 * ds) + (R() - 0.5) * 2.5,
            0.32 + R() * 0.34, rC, gC, bC, 0, 0.045 + R() * 0.034, 0.018, -13, 1,
          );
        }
        for (let q = this.n(x, y, z, heavy ? 5 : 2 + c * 0.045); q > 0; q--) {
          this.emit(
            x, y, z,
            a * (1.1 + R() * 2.2) + (R() - 0.5) * 1.4, 0.3 + R() * 1.4, b * (1.1 + R() * 2.2) + (R() - 0.5) * 1.4,
            0.36 + R() * 0.3, rC * 0.92, gC, bC, 0, 0.09 * ds, 0.34 * ds, -4.5,
          );
        }
        if (heavy) this.dust(x, Math.max(this.w.ground(x, z), y - 1.0), z, Math.min(1.6, 0.65 + c * 0.012), 4, 0.9);
      }
    } else if (t === EV.DEATH) {
      // Lethal impact finisher: blood/ichor burst + ground impact dust (massive shockwave & earth upheaval for titans)
      const u = UNITS[a | 0] || UNITS[0], und = c > 0.5;
      const huge = a === T.ELEPHANT || a === T.GIANT || a === T.DRAGON, big = u.r >= 1.2;
      const rC = und ? 0.11 : 0.25, gC = und ? 0.2 : 0.01, bC = und ? 0.028 : 0.008;
      const gy = this.w.ground(x, z), by = y + Math.min(u.h * 0.42, 2.2);
      for (let q = this.n(x, y, z, huge ? 12 : big ? 6 : 3); q > 0; q--) {
        const k = R() * TAU, sp = 1.4 + R() * (2.6 + u.r);
        this.emit(x, by, z, Math.cos(k) * sp, 1.0 + R() * (2.2 + u.r), Math.sin(k) * sp, 0.35 + R() * 0.35, rC, gC, bC, 0, 0.055 + u.r * 0.02, 0.02, -12.5, 1);
      }
      for (let q = this.n(x, y, z, huge ? 6 : 2); q > 0; q--) {
        this.emit(x + (R() - 0.5) * u.r, by, z + (R() - 0.5) * u.r, (R() - 0.5) * 1.5, 0.4 + R() * 1.1, (R() - 0.5) * 1.5, 0.45 + R() * 0.3, rC, gC, bC, 0, 0.14 + u.r * 0.16, 0.45 + u.r * 0.36, -3.5);
      }
      if (huge) {
        const del = y - gy > 2 ? 0.05 : 0.42;
        this.emit(x, gy + 0.16, z, 0, 0.04, 0, 0.92, 0.52, 0.42, 0.31, 0, u.r * 0.8, u.r * 5.2, 0, 3, del);
        for (let q = this.n(x, gy, z, 20); q > 0; q--) {
          const k = R() * TAU, v = u.r * (1.2 + R() * 2.2);
          this.emit(x + Math.cos(k) * u.r * 0.6, gy + 0.2, z + Math.sin(k) * u.r * 0.6, Math.cos(k) * v, 1.2 + R() * 2.4, Math.sin(k) * v, 1.2 + R() * 1.2, 0.45, 0.37, 0.27, 0, 0.55 * u.r, 2.0 * u.r, -0.35, 0, del + R() * 0.12);
        }
        for (let q = this.n(x, gy, z, 16); q > 0; q--) {
          const k = R() * TAU, v = 2.0 + R() * u.r * 2.8;
          this.emit(x + Math.cos(k) * u.r * 0.4, gy + 0.2, z + Math.sin(k) * u.r * 0.4, Math.cos(k) * v, 3.2 + R() * 5.4, Math.sin(k) * v, 0.9 + R() * 0.8, 0.14, 0.095, 0.058, 0, 0.14 + R() * 0.16, 0.08, -14.5, 1, del);
        }
      } else {
        for (let q = this.n(x, gy, z, big ? 5 : 2.5); q > 0; q--) {
          const k = R() * TAU, v = (0.6 + R() * 1.1) * (0.6 + u.r);
          this.emit(x + Math.cos(k) * u.r * 0.4, gy + 0.14, z + Math.sin(k) * u.r * 0.4, Math.cos(k) * v, 0.4 + R() * 0.8, Math.sin(k) * v, 0.8 + R() * 0.7, 0.44, 0.36, 0.26, 0, 0.25 * u.r + 0.16, 0.95 * u.r + 0.42, -0.35, 0, 0.25 + R() * 0.2);
        }
      }
      if (a === T.CATAPULT || a === T.BALLISTA) {
        // Shatter destroyed siege engine into physical broken timber planks & flying wood splinters
        for (let q = this.n(x, y, z, 7) + 2; q > 0; q--) {
          const k = R() * TAU, v = 2.4 + R() * 4.8;
          this.spawnDebris(x + (R() - 0.5) * u.r, by, z + (R() - 0.5) * u.r, Math.cos(k) * v, 3.8 + R() * 5.2, Math.sin(k) * v, 1, 0);
        }
        for (let q = this.n(x, y, z, 14); q > 0; q--) {
          const k = R() * TAU, v = 3.0 + R() * 6.5;
          this.emit(x, by, z, Math.cos(k) * v, 2.5 + R() * 5.5, Math.sin(k) * v, 0.75 + R() * 0.65, 0.34, 0.22, 0.11, 0, 0.08 + R() * 0.07, 0.03, -14, 1);
        }
      }
    } else if (t === EV.BLAST) {
      this.blast(x, y, z, a, b);
      if (b === 0 || b === 3 || b === 1) { this.w.stampMask(x, z, a * 1.15, 0, b === 1 ? 90 : 150); this.maskDirty = true; }
    } else if (t === EV.BOLT) {
      const gl = d === 1;
      this.bolt(x, y, z, a, b, c, gl ? 0.78 : 0.14, gl ? [5, 6.2, 11.5] : [2.4, 3.8, 8.5], gl ? 0.38 : 0.24);
      if (gl) this.bolt(x, y, z, a, b, c, 0.42, [6.5, 7.5, 12.5], 0.22);
      this.light(a, b + 1, c, '#8cb8ff', gl ? 320 : 120, gl ? 7 : 12);
    } else if (t === EV.FIRE) {
      this.fireHeat = Math.min(25, this.fireHeat + 1.4);
      // Multi-layered roaring dragon breath inferno: white-gold jet core + billowing flame tongues + curling dark smoke + embers + ground fire
      const L = Math.hypot(a, b, c);
      for (let q = this.n(x, y, z, 8) + 2; q > 0; q--) {
        const s = 1.65 + R() * 0.45, sp = 0.06, dl = R() * 0.04;
        this.emit(
          x + (R() - 0.5) * 0.2, y + (R() - 0.5) * 0.2, z + (R() - 0.5) * 0.2,
          (a + (R() - 0.5) * L * sp) * s, (b + (R() - 0.5) * L * sp) * s, (c + (R() - 0.5) * L * sp) * s,
          0.34 + R() * 0.18, 7.2, 5.4, 2.2, 0.96, 0.34, 1.75, 0.9, 0, dl,
        );
      }
      for (let q = this.n(x, y, z, 18) + 4; q > 0; q--) {
        const s = 1.32 + R() * 0.52, sp = 0.15, dl = R() * 0.065;
        this.emit(
          x + (R() - 0.5) * 0.35, y + (R() - 0.5) * 0.35, z + (R() - 0.5) * 0.35,
          (a + (R() - 0.5) * L * sp) * s * 1.5, (b + (R() - 0.5) * L * sp) * s * 1.5, (c + (R() - 0.5) * L * sp) * s * 1.5,
          0.58 + R() * 0.4, 4.8, 1.85, 0.36, 0.91, 0.5, 3.6, 1.8, 0, dl,
        );
      }
      for (let q = this.n(x, y, z, 10) + 2; q > 0; q--) {
        const s = 1.5 + R() * 0.55, sp = 0.2;
        this.emit(
          x + (R() - 0.5) * 0.4, y + (R() - 0.5) * 0.4, z + (R() - 0.5) * 0.4,
          (a + (R() - 0.5) * L * sp) * s, (b + (R() - 0.5) * L * sp) * s, (c + (R() - 0.5) * L * sp) * s,
          0.55 + R() * 0.55, 6.0, 2.8, 0.7, 1, 0.08, 0.018, -4.5, 1,
        );
      }
      for (let q = this.n(x, y, z, 4); q > 0; q--) {
        const f = 0.55 + R() * 0.5, sh = 0.065 + R() * 0.035;
        this.emit(x + a * f, y + b * f + 0.9, z + c * f, (R() - 0.5) * 3.4, 2.6 + R() * 2.4, (R() - 0.5) * 3.4, 2.3 + R() * 1.3, sh, sh * 0.93, sh * 0.88, 0, 1.4, 5.2, 0.7);
      }
      this.light(x + a * 0.65, y + b * 0.65 + 1.8, z + c * 0.65, '#ff6a1c', 190, 7.5);
      this.w.stampMask(x + a, z + c, 4.0, 0, 28); this.maskDirty = true;
      this.flame(x + a, y + b, z + c, 2.6, 5, 1.35);
    } else if (t === EV.DUST) {
      this.dust(x, y, z, a, 3.5);
    } else if (t === EV.SPLASH) {
      for (let q = this.n(x, 0, z, 5 + a * 6); q > 0; q--) { const k = R() * TAU, v = 0.6 + R() * a; this.emit(x + Math.cos(k) * a * 0.3, 0.05, z + Math.sin(k) * a * 0.3, Math.cos(k) * v, 1.5 + R() * 2 * Math.sqrt(a), Math.sin(k) * v, 0.5 + R() * 0.3, 0.72, 0.8, 0.85, 0, 0.1, 0.35, -9); }
    } else if (t === EV.STICK) {
      const m = this.stuck, i = this.stuckN++ % 2600;
      this.D.set(a, b, c);
      if (this.D.lengthSq() > 1e-8) this.D.normalize(); else this.D.set(0, -1, 0);
      this.Q.setFromUnitVectors(this.Z, this.D);
      const hv = d === PK.BOLT_HV;
      const L = hv ? 2.4 : d === PK.PILUM ? 1.8 : 0.78;
      const W = hv ? 1.65 : d === PK.PILUM ? 1.15 : 1;
      this.P.set(x, y, z).addScaledVector(this.D, -L * (hv ? 0.28 : 0.32));
      this.M.compose(this.P, this.Q, this.S.set(W, W, L)); m.setMatrixAt(i, this.M); m.count = Math.max(m.count, i + 1); m.instanceMatrix.needsUpdate = true;
      if (hv) this.dust(x, this.w.ground(x, z), z, 0.85, 5, 1.1);
    } else if (t === EV.TREE_FALL) {
      // Snapping trunk: flying bark/wood splinters + 3D debrisWood chunks + torn green leaves + snap & fall dust
      const sc = e[o + 8] > 0 ? e[o + 8] : 1;
      const gy = this.w.ground(x, z);
      const dl = Math.hypot(b, c);
      const fx = dl > 1e-4 ? b / dl : Math.cos(R() * TAU), fz = dl > 1e-4 ? c / dl : Math.sin(R() * TAU);
      const pine = (d | 0) === 0;
      for (let q = this.n(x, y, z, 7) + 2; q > 0; q--) {
        const k = R() * TAU, sp = 2.0 + R() * 4.5 * sc;
        this.spawnDebris(x + (R() - 0.5) * 0.5, gy + 0.7 * sc + R() * 0.8, z + (R() - 0.5) * 0.5, Math.cos(k) * sp + fx * 1.6, 3.2 + R() * 4.8 * Math.sqrt(sc), Math.sin(k) * sp + fz * 1.6, 1, 0);
      }
      for (let q = this.n(x, y, z, 18); q > 0; q--) {
        const k = R() * TAU, sp = 2.5 + R() * 6.0;
        this.emit(x + (R() - 0.5) * 0.4, gy + 0.6 + R() * 1.4 * sc, z + (R() - 0.5) * 0.4, Math.cos(k) * sp + fx * 2.0, 2.2 + R() * 5.2, Math.sin(k) * sp + fz * 2.0, 0.7 + R() * 0.65, 0.3, 0.19, 0.095, 0, 0.075 + R() * 0.06, 0.025, -13.5, 1);
      }
      for (let q = this.n(x, y, z, 28); q > 0; q--) {
        const along = R() * 4.5 * sc, k = R() * TAU, rad = R() * 1.8 * sc;
        const lr = pine ? 0.09 + R() * 0.06 : 0.16 + R() * 0.12;
        const lg = pine ? 0.24 + R() * 0.1 : 0.34 + R() * 0.14;
        const lb = pine ? 0.08 + R() * 0.04 : 0.07 + R() * 0.05;
        this.emit(
          x + fx * along + Math.cos(k) * rad, gy + (2.0 + R() * 3.4) * sc, z + fz * along + Math.sin(k) * rad,
          fx * (1.4 + R() * 2.2) + (R() - 0.5) * 2.4, 0.5 + R() * 1.8, fz * (1.4 + R() * 2.2) + (R() - 0.5) * 2.4,
          1.3 + R() * 1.4, lr, lg, lb, 0, 0.16 + R() * 0.18, 0.12 + R() * 0.14, -2.4, 0, R() * 0.28,
        );
      }
      this.dust(x, gy, z, 1.3 * sc, 9, 1.2);
      // Delayed crown-impact turf dust along fall direction
      for (let q = this.n(x + fx * 3.8 * sc, gy, z + fz * 3.8 * sc, 10); q > 0; q--) {
        const k = R() * TAU, v = 1.2 + R() * 2.4 * sc;
        this.emit(x + fx * (3.2 + R() * 2.0) * sc, gy + 0.18, z + fz * (3.2 + R() * 2.0) * sc, Math.cos(k) * v, 0.8 + R() * 1.5, Math.sin(k) * v, 1.1 + R() * 0.9, 0.44, 0.36, 0.26, 0, 0.55 * sc, 2.2 * sc, -0.35, 0, 0.5 + R() * 0.22);
      }
    } else if (t === EV.DEBRIS) {
      this.spawnDebris(x, y, z, a, b, c, d | 0, e[o + 8] | 0);
    } else if (t === EV.LANDMARK) {
      // Destructible Roman landmark structural damage & total masonry collapse
      const hpFrac = b, kindCode = e[o + 8] | 0, isPalisade = kindCode === 4;
      const groundY = this.w.ground(x, z), baseY = Math.max(y, groundY);
      const dl = Math.hypot(c, d);
      const fx = dl > 1e-4 ? c / dl : 0, fz = dl > 1e-4 ? d / dl : 0;
      if (hpFrac > 0) {
        // Structural hit: 4-6 flying weathered stone chips / splinters + crisp masonry dust puff
        const chips = 4 + Math.floor(R() * 3);
        for (let q = chips; q > 0; q--) {
          const k = R() * TAU, sp = 2.0 + R() * 4.2;
          const debKind = isPalisade && (q & 1) ? 1 : 2;
          this.spawnDebris(
            x + (R() - 0.5) * 1.6, baseY + 1.0 + R() * 2.2, z + (R() - 0.5) * 1.6,
            Math.cos(k) * sp + fx * (1.5 + R() * 2.4), 3.2 + R() * 4.6, Math.sin(k) * sp + fz * (1.5 + R() * 2.4),
            debKind, 0, 1.0,
          );
        }
        this.dust(x, baseY + 1.5, z, 2.2, 8, 1.3);
        for (let q = this.n(x, baseY + 1.5, z, 8); q > 0; q--) {
          const k = R() * TAU, sp = 2.2 + R() * 4.4;
          this.emit(
            x + (R() - 0.5) * 1.2, baseY + 1.2 + R() * 1.6, z + (R() - 0.5) * 1.2,
            Math.cos(k) * sp + fx * 1.8, 2.2 + R() * 4.2, Math.sin(k) * sp + fz * 1.8,
            0.55 + R() * 0.45, 0.54, 0.49, 0.41, 0, 0.08 + R() * 0.07, 0.03, -14, 1,
          );
        }
      } else {
        // Total collapse: ground shockwave dust ring + massive billowing grey-tan dust cloud + 22 tumbling rubble blocks
        this.emit(x, groundY + 0.18, z, 0, 0.04, 0, 1.15, 0.55, 0.5, 0.42, 0, 2.5, 16, 0, 3);
        for (let q = 0; q < 28; q++) {
          const k = (q / 28) * TAU + (R() - 0.5) * 0.35;
          const rad = 0.6 + R() * 3.4, sp = 2.0 + R() * 4.8;
          const sh = 0.44 + R() * 0.16;
          this.emit(
            x + Math.cos(k) * rad, baseY + 1.0 + R() * 3.0, z + Math.sin(k) * rad,
            Math.cos(k) * sp + fx * 1.4, 1.4 + R() * 3.6, Math.sin(k) * sp + fz * 1.4,
            2.2 + R() * 2.0, sh * 1.06, sh * 0.98, sh * 0.85, 0,
            1.4 + R() * 1.3, 4.4 + R() * 2.6, -0.25, 0, R() * 0.24,
          );
        }
        for (let q = 0; q < 22; q++) {
          const k = (q / 22) * TAU + (R() - 0.5) * 0.4;
          const rad = 0.4 + R() * 2.8, sp = 2.6 + R() * 6.4;
          const debKind = isPalisade && (q % 3 !== 0) ? 1 : 2;
          this.spawnDebris(
            x + Math.cos(k) * rad, baseY + 1.2 + R() * 3.6, z + Math.sin(k) * rad,
            Math.cos(k) * sp + fx * (1.2 + R() * 2.8), 4.2 + R() * 7.2, Math.sin(k) * sp + fz * (1.2 + R() * 2.8),
            debKind, 0, 1.25 + R() * 0.55,
          );
        }
        for (let q = this.n(x, baseY + 2.0, z, 24); q > 0; q--) {
          const k = R() * TAU, sp = 3.0 + R() * 7.2;
          this.emit(
            x + (R() - 0.5) * 3.2, baseY + 1.0 + R() * 3.2, z + (R() - 0.5) * 3.2,
            Math.cos(k) * sp + fx * 2.0, 3.2 + R() * 6.8, Math.sin(k) * sp + fz * 2.0,
            0.85 + R() * 0.8, 0.5, 0.45, 0.37, 0, 0.1 + R() * 0.12, 0.04, -14.5, 1,
          );
        }
      }
    } else if (t === EV.BLINK) {
      for (let q = 0; q < 34; q++) { const k = R() * TAU, h = R() * 2; this.emit(x + Math.cos(k) * 0.6, y - 1 + h, z + Math.sin(k) * 0.6, Math.cos(k + 1.5) * 2, 1 + R() * 2, Math.sin(k + 1.5) * 2, 0.5 + R() * 0.5, 1.6, 0.9, 3.6, 1, 0.16, 0.03, 0); }
    } else if (t === EV.CAST) {
      for (let q = 0; q < 30; q++) { const k = R() * TAU; this.emit(x, y, z, Math.cos(k) * 7, R() * 5, Math.sin(k) * 7, 0.6, 0.6, 1.6, 3, 1, 0.2, 0.05, 0); }
    } else if (t === EV.RISE) {
      if (c === 1) { const tc = this.teamC[colorIdxOf(b, this.ffa)] || this.teamC[0]; for (let q = this.n(x, y, z, 9); q > 0; q--) this.emit(x + (R() - 0.5) * 0.8, y + R(), z + (R() - 0.5) * 0.8, 0, 2 + R() * 3, 0, 0.5 + R() * 0.4, tc.r * 2.2, tc.g * 2.2, tc.b * 2.2, 1, 0.07, 0.02, 0, 1); }
      else for (let q = this.n(x, y, z, 14); q > 0; q--) this.emit(x + (R() - 0.5), y + 0.2, z + (R() - 0.5), (R() - 0.5), 0.6 + R(), (R() - 0.5), 1.4, 0.16, 0.42, 0.07, 0.45, 0.3, 1.2, 0.2);
    }
  }

  missiles(P, n, back, dt) {
    let a = 0, s = 0, f = 0, w = 0;
    for (let i = 0, o = 0; i < n; i++, o += PSTRIDE) {
      const k = P[o + 6], vx = P[o + 3], vy = P[o + 4], vz = P[o + 5];
      const x = P[o] - vx * back, y = P[o + 1] - vy * back, z = P[o + 2] - vz * back;
      this.D.set(vx, vy, vz);
      if (this.D.lengthSq() > 1e-8) this.D.normalize(); else this.D.set(0, 0, 1);
      this.Q.setFromUnitVectors(this.Z, this.D); this.P.set(x, y, z);
      if (k <= PK.PILUM) {
        if (a < 3000) this.arrows.setMatrixAt(a++, this.M.compose(this.P, this.Q, k ? this.S.set(1.2, 1.2, 1.9) : this.S.set(1, 1, 0.85)));
        // Subtle kinetic speed-glint trail on nearby fast arrows/pila
        if (dt > 0 && R() < 0.22 * this.quality) {
          const d2 = (x - this.cam.x) ** 2 + (y - this.cam.y) ** 2 + (z - this.cam.z) ** 2;
          if (d2 < 2200) this.emit(x - this.D.x * 0.3, y - this.D.y * 0.3, z - this.D.z * 0.3, vx * 0.45, vy * 0.45, vz * 0.45, 0.11, 0.94, 0.9, 0.8, 0.65, k ? 0.032 : 0.022, 0.005, 0, 1);
        }
      } else if (k === PK.BOLT_HV) {
        // Heavy ballista iron siege bolt: scaled thick & long with supersonic wind-streak glint
        if (a < 3000) this.arrows.setMatrixAt(a++, this.M.compose(this.P, this.Q, this.S.set(1.7, 1.7, 2.5)));
        if (dt > 0) {
          if (this.n(x, y, z, 2.4) > 0) {
            this.emit(
              x - this.D.x * 0.9, y - this.D.y * 0.9, z - this.D.z * 0.9,
              vx * 0.32 + (R() - 0.5) * 0.8, vy * 0.32 + (R() - 0.5) * 0.8, vz * 0.32 + (R() - 0.5) * 0.8,
              0.16 + R() * 0.08, 1.45, 1.52, 1.65, 0.82, 0.068, 0.012, 0, 1,
            );
          }
          if (R() < 0.55 && this.n(x, y, z, 1.2) > 0) {
            this.emit(
              x - this.D.x * 1.15, y - this.D.y * 1.15, z - this.D.z * 1.15,
              (R() - 0.5) * 1.1, 0.25 + R() * 0.4, (R() - 0.5) * 1.1,
              0.26 + R() * 0.18, 0.78, 0.82, 0.88, 0.3, 0.11, 0.42, 0.1, 0,
            );
          }
        }
      } else if (k === PK.PITCH) {
        // Catapult flaming pitch pot: larger molten core + roaring flame plume + thick dark oil smoke + dripping pitch embers
        if (f < 300) this.fire.setMatrixAt(f++, this.M.compose(this.P, this.Q, this.S.setScalar(0.58)));
        if (dt > 0) {
          this.fireHeat = Math.min(25, this.fireHeat + dt * 2.2);
          this.flame(x, y, z, 1.45, 7, 0.62);
          for (let m = this.n(x, y, z, 3.2); m > 0; m--) {
            const sh = 0.045 + R() * 0.035;
            this.emit(
              x - this.D.x * 0.45 + (R() - 0.5) * 0.35, y - this.D.y * 0.45 + (R() - 0.5) * 0.35, z - this.D.z * 0.45 + (R() - 0.5) * 0.35,
              -vx * 0.1 + (R() - 0.5) * 1.6, 1.1 + R() * 1.4, -vz * 0.1 + (R() - 0.5) * 1.6,
              1.55 + R() * 1.1, sh, sh * 0.92, sh * 0.86, 0, 0.48, 2.15, 0.72,
            );
          }
          for (let m = this.n(x, y, z, 3.6); m > 0; m--) {
            this.emit(
              x + (R() - 0.5) * 0.35, y - 0.15, z + (R() - 0.5) * 0.35,
              vx * 0.2 + (R() - 0.5) * 2.2, vy * 0.15 - (1.2 + R() * 2.5), vz * 0.2 + (R() - 0.5) * 2.2,
              0.55 + R() * 0.55, 6.0, 2.35, 0.42, 1, 0.075, 0.018, -11.5, 1,
            );
          }
          this.light(x, y, z, '#ff7020', 95, 10);
        }
      } else if (k === PK.FIREBALL || k === PK.METEOR) {
        const met = k === PK.METEOR, q = met ? 3.2 : 0.35;
        if (f < 300) this.fire.setMatrixAt(f++, this.M.compose(this.P, this.Q, this.S.setScalar(q)));
        if (dt > 0) {
          this.fireHeat = Math.min(25, this.fireHeat + dt * (met ? 6.0 : 1.4));
          this.flame(x, y, z, met ? 6.2 : 0.95, met ? 26 : 5, met ? 0.72 : 0.52);
          if (met) {
            for (let m = 0; m < 2; m++) this.emit(x + (R() - 0.5) * 2.5, y + (R() - 0.5) * 2.5, z + (R() - 0.5) * 2.5, -vx * 0.08 + (R() - 0.5) * 3.5, 1.4 + R() * 1.5, -vz * 0.08 + (R() - 0.5) * 3.5, 3.2 + R() * 1.4, 0.075, 0.068, 0.065, 0, 3.2, 10.5, 0.5);
            for (let m = this.n(x, y, z, 6); m > 0; m--) this.emit(x + (R() - 0.5) * 3, y + (R() - 0.5) * 3, z + (R() - 0.5) * 3, -vx * 0.25 + (R() - 0.5) * 9, -vy * 0.25 + (R() - 0.5) * 9, -vz * 0.25 + (R() - 0.5) * 9, 0.6 + R() * 0.6, 6.2, 2.8, 0.6, 1, 0.16, 0.03, -6, 1);
            this.light(x, y, z, '#ff7020', 280, 9);
          } else {
            // Billowing dark smoke trail & streaming embers behind fireballs
            if (this.n(x, y, z, 2) > 0) this.emit(x, y, z, -vx * 0.12 + (R() - 0.5) * 1.4, 0.8 + R() * 1.0, -vz * 0.12 + (R() - 0.5) * 1.4, 1.1 + R() * 0.7, 0.085, 0.078, 0.074, 0, 0.34, 1.4, 0.6);
            for (let m = this.n(x, y, z, 2.5); m > 0; m--) this.emit(x, y, z, -vx * 0.22 + (R() - 0.5) * 3.2, -vy * 0.22 + (R() - 0.5) * 3.2, -vz * 0.22 + (R() - 0.5) * 3.2, 0.35 + R() * 0.35, 5.8, 2.6, 0.55, 1, 0.055, 0.012, -5, 1);
            this.light(x, y, z, '#ff7020', 75, 11);
          }
        }
      } else if (k === PK.WEB) {
        if (w < 300) this.webs.setMatrixAt(w++, this.M.compose(this.P, this.Q, this.S.set(0.22, 0.22, 0.4)));
      } else if (s < 400) {
        this.Q.setFromAxisAngle(this.S.set(0.6, 0.64, 0.48), this.now * 5 + i);
        this.stones.setMatrixAt(s++, this.M.compose(this.P, this.Q, this.S.setScalar(k === PK.BOULDER ? 0.75 : 0.28)));
      }
    }
    for (const [m, c] of [[this.arrows, a], [this.stones, s], [this.fire, f], [this.webs, w]]) { m.count = c; m.visible = c > 0; if (c) m.instanceMatrix.needsUpdate = true; }
  }

  setDomes(list) { this.domes.count = Math.min(64, list.length / 3); this.domes.visible = this.domes.count > 0; for (let i = 0; i < this.domes.count; i++) this.domes.setMatrixAt(i, this.M.makeTranslation(list[i * 3], list[i * 3 + 1], list[i * 3 + 2])); if (this.domes.count) this.domes.instanceMatrix.needsUpdate = true; }
  begin(simTime, cam) { this.now = simTime; this.time.value = simTime; this.cam = cam.position; }

  // Sunlit atmospheric dust motes (low camera) & wind-blown drifting valley embers + ash flakes during fiery battles
  ambient(dt, cam, sky, fireHeat = 0) {
    if (dt <= 0) return;
    const h = cam.position.y - this.w.h(cam.position.x, cam.position.z);
    if (this.quality >= 0.7 && h <= 36) {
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
    const heat = Math.max(fireHeat, this.fireHeat);
    if (heat > 0.4 && this.quality >= 0.5) {
      const fInt = Math.min(1, (heat - 0.4) / 4.5);
      this.emberAcc = (this.emberAcc || 0) + dt * this.quality * (5 + 24 * fInt);
      cam.getWorldDirection(this._fwd);
      const reach = Math.min(Math.max(12, h * 0.9), 64);
      const cx = cam.position.x + this._fwd.x * reach;
      const cz = cam.position.z + this._fwd.z * reach;
      const spread = 14 + reach * 0.65;
      while (this.emberAcc >= 1) {
        this.emberAcc -= 1;
        const a = R() * TAU, rad = Math.sqrt(R()) * spread;
        const ex = cx + Math.cos(a) * rad, ez = cz + Math.sin(a) * rad;
        const gy = Math.max(0.2, this.w.h(ex, ez));
        const ey = gy + 0.8 + R() * (10 + reach * 0.35);
        if (R() < 0.64) {
          // Glowing orange-red floating cinders carried on the valley wind
          const hot = R();
          this.emit(
            ex, ey, ez,
            2.4 + (R() - 0.5) * 1.8, 0.65 + R() * 1.45, 0.95 + (R() - 0.5) * 1.6,
            2.1 + R() * 2.2, 5.4 + hot * 1.4, 1.5 + hot * 1.2, 0.28 + hot * 0.18, 1,
            0.055 + R() * 0.065, 0.015, 0.18, R() < 0.55 ? 1 : 0,
          );
        } else {
          // Dark curling ash flakes drifting across the smoky battlefield
          const sh = 0.06 + R() * 0.055;
          this.emit(
            ex, ey + 1.5, ez,
            1.9 + (R() - 0.5) * 1.5, -0.25 + (R() - 0.5) * 0.75, 0.8 + (R() - 0.5) * 1.4,
            2.6 + R() * 2.4, sh, sh * 0.94, sh * 0.88, 0,
            0.09 + R() * 0.11, 0.16 + R() * 0.14, -0.08, 0,
          );
        }
      }
    }
  }

  end(dt) {
    const safeDt = Math.max(0, dt || 0);
    // Smoothly decay all 6 dynamic lights with subtle fire-flicker modulation on warm lights
    for (let i = 0; i < LIGHT_COUNT; i++) {
      const s = this.lights[i];
      if (s.intensity > 0) {
        s.intensity *= Math.exp(-safeDt * s.decayRate);
        if (s.intensity < 1) {
          s.intensity = 0; s.base = 0; s.light.intensity = 0;
        } else {
          const flick = s.warm ? (0.88 + 0.12 * Math.sin(this.now * 28 + s.phase)) : 1;
          s.light.intensity = s.intensity * flick;
          s.light.distance = 20 + Math.sqrt(s.intensity) * 1.4;
        }
      }
    }
    this.fireHeat *= Math.exp(-safeDt * 0.45);
    if (this.fireHeat < 1e-4) this.fireHeat = 0;

    // Step only currently airborne/bouncing 3D debris pieces (zero CPU cost for resting debris)
    if (safeDt > 0) {
      this._stepDebris(this._debShieldPool, safeDt);
      this._stepDebris(this._debWoodPool, safeDt);
    }

    this.stuck.visible = this.stuck.count > 0;
    if (this.hi >= 0) {
      if (this.ib.updateRanges.length > 40) { this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, CAP * 16); }
      else this.ib.addUpdateRange(this.lo * 16, (this.hi - this.lo + 1) * 16);
      this.ib.needsUpdate = true; this.lo = 1e9; this.hi = -1;
    }
  }

  clear() {
    this.stuckN = 0; this.stuck.count = 0; this.stuck.visible = false;
    this.fireHeat = 0;
    for (let i = 0; i < LIGHT_COUNT; i++) { const s = this.lights[i]; s.intensity = 0; s.base = 0; s.light.intensity = 0; }
    for (const p of [this._debShieldPool, this._debWoodPool]) {
      p.head = 0; p.count = 0; p.movingN = 0; p.dirty = false; p.moving.fill(0);
      p.mesh.count = 0; p.mesh.visible = false;
    }
    for (let i = 0; i < CAP; i++) this.arr[i * 16 + 3] = -1e6;
    this.lo = 0; this.hi = CAP - 1;
  }
}
