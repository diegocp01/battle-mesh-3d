// Photorealistic terrain splatting, curved-normal meadow grass, and physical Beer-Lambert alpine water.
import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, cos, dot, exp, float, floor, fract, max, min, mix, mx_noise_float, normalGeometry, normalView, normalWorld, normalize, positionGeometry, positionWorld, pow, reflect, saturate, sin, smoothstep, texture, transformNormalToView, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { HALF, MASK, N, SIZE, STEP } from '../shared/world.js';
import { mulberry } from '../shared/noise.js';

export class Terrain {
  constructor(scene, world, noise, sky) {
    this.w = world; this.scene = scene;
    this.hd = new Uint16Array(N * N); this.htex = new THREE.DataTexture(this.hd, N, N, THREE.RedFormat, THREE.HalfFloatType); this.htex.minFilter = this.htex.magFilter = THREE.LinearFilter;
    this.mtex = new THREE.DataTexture(new Uint8Array(world.mask), MASK, MASK, THREE.RGBAFormat); this.mtex.minFilter = this.mtex.magFilter = THREE.LinearFilter;
    this.btex = new THREE.DataTexture(new Uint8Array(world.blood), MASK, MASK, THREE.RedFormat); this.btex.minFilter = this.btex.magFilter = THREE.LinearFilter;
    this.rtex = new THREE.DataTexture(new Uint8Array(world.roads), MASK, MASK, THREE.RedFormat); this.rtex.minFilter = this.rtex.magFilter = THREE.LinearFilter;
    this.heatData = new Uint8Array(32 * 32 * 4);
    this.heatTex = new THREE.DataTexture(this.heatData, 32, 32, THREE.RGBAFormat); this.heatTex.minFilter = this.heatTex.magFilter = THREE.LinearFilter;
    this.blasts = Array.from({ length: 8 }, () => uniform(new THREE.Vector4(0, 0, 1, 0)));
    this.blastMeta = Array.from({ length: 8 }, () => ({ x: 0, z: 0, r: 1, maxR: 1, str: 0, age: 0, dur: 1 }));
    this.blastCursor = 0;
    this.time = uniform(0); this.wind = uniform(new THREE.Vector2(1, 0.4)); this.center = uniform(new THREE.Vector2()); this.brush = uniform(new THREE.Vector4(0, 0, 0, 0)); this.brushCol = uniform(new THREE.Color('#fff')); this.grassFade = uniform(1); this.lawnOn = uniform(0);
    const U = sky.u;
    this.huv = (p) => p.add(HALF).div(STEP).add(0.5).div(N); this.muv = (p) => p.add(HALF).div(SIZE);
    const nz = (p, s) => texture(noise, p.mul(s));

    // Slow-drifting 2-octave volumetric cloud shadows shared by terrain ground and meadow grass
    this.cloudShadow = (p) => {
      const c1 = texture(noise, p.mul(0.0022).add(vec2(this.time.mul(0.0038), this.time.mul(0.0018)))).r;
      const c2 = texture(noise, p.mul(0.0058).sub(vec2(this.time.mul(0.0014), this.time.mul(-0.0026)))).r;
      const cNoise = c1.mul(0.68).add(c2.mul(0.32));
      const cloudCov = smoothstep(0.44, 0.72, cNoise).mul(U.night.oneMinus());
      return mix(vec3(1), vec3(0.72, 0.78, 0.86), cloudCov.mul(0.75));
    };

    // Rich photorealistic sunlit meadow ecology shared seamlessly by ground and blades
    this.grassColor = Fn(([p]) => {
      const a = nz(p, 0.0042).r, b = nz(p, 0.022).r, d = nz(p, 0.12).r, e = nz(p, 0.48).r;
      const lush = vec3(0.042, 0.165, 0.022), clover = vec3(0.105, 0.235, 0.036), sunlitGold = vec3(0.22, 0.255, 0.055);
      const col = mix(lush, clover, smoothstep(0.26, 0.74, a.mul(0.58).add(b.mul(0.42)))).toVar();
      col.assign(mix(col, sunlitGold, smoothstep(0.58, 0.86, b.mul(0.55).add(d.mul(0.45))).mul(0.38)));
      return col.mul(d.mul(0.46).add(e.mul(0.18)).add(0.66));
    });

    const mat = new THREE.MeshStandardNodeMaterial(); mat.name = 'terrain';
    const P = positionWorld, xz = P.xz, up = normalWorld.y, m = texture(this.mtex, this.muv(xz)), inside = smoothstep(HALF, HALF - 8, max(xz.x.abs(), xz.y.abs()));
    const n1 = nz(xz, 0.028), n2 = nz(xz, 0.16), n3 = nz(xz, 0.85), n4 = nz(xz, 2.8);

    // Organic domain-warped alpine granite ledges + fine fracture scree
    const warp = nz(xz, 0.0085).ba.sub(0.5).mul(28);
    const wXZ = xz.add(warp), wY = P.y.add(nz(xz, 0.013).r.sub(0.5).mul(24));
    const rockA1 = nz(vec2(wXZ.x.mul(0.65).add(wXZ.y.mul(0.45)), wY.mul(0.36)), 0.021).r;
    const rockA2 = nz(vec2(wXZ.x.mul(0.42).sub(wXZ.y.mul(0.75)), wY.mul(0.72)), 0.068).r;
    const rockA3 = nz(vec2(xz.x.add(P.y.mul(0.65)), xz.y.sub(P.y.mul(0.65))), 0.3).r;
    const rockN = rockA1.mul(0.46).add(rockA2.mul(0.34)).add(rockA3.mul(0.2));
    // Granite dark fissures, warm weathered face & alpine lichen patches on upper shelves
    let rock = mix(vec3(0.068, 0.068, 0.072), vec3(0.32, 0.3, 0.27), smoothstep(0.22, 0.78, rockN)).mul(n3.r.mul(0.32).add(n4.g.mul(0.18)).add(0.78));
    const rockMoss = smoothstep(0.56, 0.86, up).mul(smoothstep(0.46, 0.74, n2.r)).mul(smoothstep(55, 16, P.y));
    rock = mix(rock, vec3(0.055, 0.145, 0.028), rockMoss.mul(0.55));

    // Churned mud, soil & hoof-trampled battlefield earth with damp puddle hollows
    const dirt = mix(vec3(0.095, 0.055, 0.026), vec3(0.22, 0.145, 0.075), n2.r).mul(n3.r.mul(0.5).add(n4.g.mul(0.24)).add(0.62));
    // Riverbank pebbles & shingle gravel (crisp cellular pebble grain!)
    const pebble = smoothstep(0.3, 0.78, n4.g);
    const sand = mix(vec3(0.22, 0.185, 0.125), vec3(0.39, 0.335, 0.24), n2.r.mul(0.5).add(pebble.mul(0.5))).mul(n3.r.mul(0.34).add(0.8));

    // Height-contrast material splatting: rocks poke crisply through turf, mud settles in hollows
    const rockSlope = smoothstep(0.86, 0.68, up.add(n1.r.sub(0.5).mul(0.14)).add(rockN.sub(0.5).mul(0.2)));
    const trample = smoothstep(0.16, 0.68, m.g.mul(inside).add(n2.r.sub(0.5).mul(0.32)));
    const snowM = smoothstep(0.24, 0.56, m.a.mul(inside).add(n1.r.sub(0.5).mul(0.28)))
      .add(smoothstep(88, 148, P.y.add(nz(xz, 0.0065).r.mul(64)).add(up.mul(36)).sub(rockN.mul(18))).mul(smoothstep(0.48, 0.74, up.add(nz(xz, 0.014).r.mul(0.26)))))
      .saturate();

    let col = this.grassColor(xz);
    // Darker pine-needle forest floor tint in distant foothills
    col = mix(col, vec3(0.038, 0.102, 0.028), smoothstep(190, 400, max(xz.x.abs(), xz.y.abs())).mul(0.7).mul(smoothstep(0.36, 0.56, n1.r)));
    // Subtle organic meadow soil peeking through turf in worn patches
    col = mix(col, dirt, smoothstep(0.72, 0.9, n2.r.mul(0.6).add(n3.r.mul(0.4))).mul(0.22));
    // Weathered sun-baked Roman packed-earth crossroads, feathered dirt shoulders & twin wagon ruts
    const roadRaw = texture(this.rtex, this.muv(xz)).r.mul(inside);
    const roadEdge = n1.r.sub(0.5).mul(0.24).add(n2.r.sub(0.5).mul(0.32)).add(n3.r.sub(0.5).mul(0.18));
    const roadField = roadRaw.add(roadEdge.mul(smoothstep(0.02, 0.36, roadRaw)));
    const roadShoulder = smoothstep(0.08, 0.34, roadField).mul(smoothstep(0.72, 0.36, roadField));
    const roadMask = smoothstep(0.2, 0.72, roadField);
    const roadBase = mix(vec3(0.145, 0.096, 0.048), vec3(0.26, 0.19, 0.102), n2.r.mul(0.58).add(pebble.mul(0.42))).mul(n3.r.mul(0.32).add(0.82));
    const rutBand = smoothstep(0.44, 0.64, roadRaw).mul(smoothstep(0.9, 0.72, roadRaw)).mul(n2.r.mul(0.35).add(0.65));
    const roadCol = mix(roadBase, roadBase.mul(0.7), rutBand.mul(0.76));
    col = mix(col, dirt, roadShoulder.mul(0.52));
    col = mix(col, roadCol, roadMask);
    col = mix(col, dirt, trample.mul(0.9));
    // Damp puddle darkening in trampled churned mud hollows
    const puddle = trample.mul(smoothstep(0.62, 0.84, n2.r.mul(0.65).add(n1.r.mul(0.35)))).mul(smoothstep(0.88, 0.96, up));
    col = mix(col, col.mul(0.42), puddle.mul(0.75));
    col = mix(col, rock, rockSlope);

    const shore = smoothstep(1.32, 0.25, P.y.add(n1.r.sub(0.5).mul(1.05)).add(pebble.sub(0.5).mul(0.22)));
    col = mix(col, sand, shore);
    const wet = smoothstep(0.42, -0.08, P.y);
    col = mix(col, col.mul(vec3(0.34, 0.37, 0.37)), wet);

    // Alpine snowpack with crisp sunlit snow crest and subtle cool-blue ice tint
    const snowCov = snowM.mul(smoothstep(0.36, 0.64, up.add(n2.r.sub(0.5).mul(0.18))));
    col = mix(col, mix(vec3(0.64, 0.72, 0.84), vec3(0.82, 0.86, 0.92), smoothstep(0.3, 0.75, n3.r)), snowCov);

    // Battle scorch, molten basalt lava, persistent arterial blood stains & smoke ground shadows
    const scorch = smoothstep(0.1, 0.74, m.r.mul(inside).add(n2.r.sub(0.5).mul(0.3).mul(m.r)));
    col = mix(col, vec3(0.014, 0.012, 0.01).mul(n3.r.add(0.55)), scorch.mul(0.94));
    const lm = smoothstep(0.24, 0.42, m.b.mul(inside).add(n1.r.sub(0.5).mul(0.16))), fl = vec2(this.time.mul(0.012), this.time.mul(0.007));
    const crack = nz(xz.add(n1.ba.mul(3)), 0.021).r.mul(0.75).add(texture(noise, xz.mul(0.062).add(fl)).r.mul(0.25)), seam = smoothstep(0.035, 0.004, crack.sub(0.5).abs()), glow = seam.add(smoothstep(0.09, 0.0, crack.sub(0.5).abs()).mul(0.42));
    col = mix(col, vec3(0.022, 0.016, 0.014), lm);
    const embers = scorch.mul(smoothstep(0.58, 0.72, n3.g.mul(0.75).add(n4.g.mul(0.25)))).mul(sin(this.time.mul(2.4).add(n2.r.mul(30))).mul(0.45).add(0.55)).mul(smoothstep(0.55, 0.96, m.r)).mul(0.65);

    const bloodRaw = texture(this.btex, this.muv(xz)).r.mul(inside);
    const bloodNoise = n2.r.mul(0.55).add(n3.r.mul(0.45));
    const blood = smoothstep(0.06, 0.5, bloodRaw.mul(bloodNoise.mul(0.9).add(0.5))).mul(smoothstep(0.01, 0.08, bloodRaw)).mul(lm.oneMinus()).mul(scorch.mul(0.7).oneMinus());
    const bloodCol = mix(vec3(0.058, 0.004, 0.003), vec3(0.112, 0.008, 0.007), n3.r);
    col = mix(col, bloodCol, blood.mul(0.92));

    const heatUV = xz.add(200).div(400);
    const inHeat = smoothstep(200, 186, max(xz.x.abs(), xz.y.abs()));
    const smokeShadow = texture(this.heatTex, heatUV.saturate()).r.mul(inHeat).mul(0.18);
    col = col.mul(smokeShadow.oneMinus()).mul(this.cloudShadow(xz));

    // Brush indicator ring
    const bd = xz.distance(this.brush.xy), br = this.brush.z, ringW = max(br.mul(0.02), 0.09), ring = smoothstep(ringW, 0, bd.sub(br).abs()).add(smoothstep(br, 0, bd).mul(0.1).mul(smoothstep(br.add(0.01), br, bd))).mul(this.brush.w);
    mat.colorNode = mix(col, this.brushCol, ring.saturate().mul(0.6));
    mat.emissiveNode = mix(vec3(1.2, 0.1, 0.0), vec3(4.2, 1.2, 0.08), seam).mul(glow).mul(lm).add(vec3(1.9, 0.36, 0.04).mul(embers)).add(this.brushCol.mul(ring).mul(0.35));

    // Photorealistic biome roughness: matte grass, packed gravel road, glossy wet mud puddles & blood, gleaming shingle shore, mineral granite, sparkling snow
    const rockGlint = rockSlope.mul(smoothstep(0.42, 0.82, rockN)).mul(0.28);
    const snowSparkle = snowCov.mul(smoothstep(0.72, 0.92, n4.g)).mul(0.48);
    let tRough = float(0.94).sub(rockGlint);
    tRough = mix(tRough, float(0.86).sub(pebble.mul(0.06)), roadMask.mul(rockSlope.oneMinus()));
    tRough = mix(tRough, float(0.14), puddle);
    tRough = mix(tRough, float(0.18), wet);
    tRough = mix(tRough, float(0.72).sub(snowSparkle), snowCov);
    tRough = mix(tRough, float(0.97), scorch.mul(0.85));
    tRough = mix(tRough, float(0.14), blood.mul(0.92));
    mat.roughnessNode = max(float(0.12), tRough);
    mat.metalnessNode = float(0);

    // Sharp 3-tier micro-normal detail (flattens naturally across wet puddles & glossy blood pools!)
    const camDist = P.distance(cameraPosition);
    const detailFade = smoothstep(260, 24, camDist), microFade = smoothstep(65, 5, camDist);
    const bump = n2.ba.sub(0.5).mul(0.95)
      .add(n3.ba.sub(0.5).mul(0.8))
      .add(n4.ba.sub(0.5).mul(0.72).mul(microFade))
      .mul(mix(float(0.68), 1.85, max(rockSlope, max(shore.mul(0.85), max(roadMask.mul(0.55), trample.mul(0.6).add(lm.mul(0.9)))))))
      .mul(max(puddle.mul(0.85), blood.mul(0.42)).oneMinus())
      .mul(detailFade);
    mat.normalNode = transformNormalToView(normalize(vec3(normalGeometry.x.sub(bump.x), normalGeometry.y, normalGeometry.z.sub(bump.y))));

    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(N * N * 3); this.nor = new Float32Array(N * N * 3); const idx = new Uint32Array((N - 1) * (N - 1) * 6);
    for (let j = 0, q = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; if ((i + j) & 1) { idx.set([a, a + N, a + 1, a + 1, a + N, a + N + 1], q); } else idx.set([a, a + N, a + N + 1, a, a + N + 1, a + 1], q); q += 6; }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 420);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.receiveShadow = this.mesh.castShadow = true; scene.add(this.mesh);
    this.skirt = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.skirt.receiveShadow = false; scene.add(this.skirt);

    // ---- Photorealistic Alpine River & Lake Water (5-octave directional flow, Beer-Lambert absorption, riverbed caustics) ----
    const wm = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false }); wm.name = 'water';
    const wp = positionWorld.xz, tt = this.time, inF = smoothstep(HALF, HALF - 20, max(wp.x.abs(), wp.y.abs()));
    const depth = mix(float(-2.0), texture(this.htex, this.huv(wp)).r.negate(), inF).toVar();
    const wDist = positionWorld.distance(cameraPosition), far = smoothstep(280, 32, wDist), nearW = smoothstep(75, 6, wDist);
    // Faster riffles over shallow fords and river edges
    const shallowRiffle = smoothstep(0.9, 0.05, depth).mul(0.55).add(1);
    const w1 = texture(noise, wp.mul(0.048).add(vec2(tt.mul(0.028), tt.mul(0.007)))).ba;
    const w2 = texture(noise, wp.mul(0.135).add(vec2(tt.mul(0.044), tt.mul(-0.02)))).ba;
    const w3 = texture(noise, wp.mul(0.38).add(vec2(tt.mul(0.062), tt.mul(0.038)))).ba;
    const w4 = texture(noise, wp.mul(1.05).add(vec2(tt.mul(-0.075), tt.mul(0.085)))).ba;
    const w5 = texture(noise, wp.mul(2.45).add(vec2(tt.mul(0.11), tt.mul(-0.09)))).ba;
    const nn = w1.add(w2).add(w3).sub(1.5).mul(0.28).add(w4.sub(0.5).mul(0.22).mul(nearW)).add(w5.sub(0.5).mul(0.14).mul(nearW)).mul(shallowRiffle).mul(far.mul(0.84).add(0.16));
    const wn = normalize(vec3(nn.x, 1, nn.y));

    const vd = normalize(positionWorld.sub(cameraPosition)), fres = pow(saturate(dot(vd.negate(), wn)).oneMinus(), 4.6).mul(0.94).add(0.028);
    const r0 = reflect(vd, wn), rf = sky.gradient(normalize(vec3(r0.x, max(r0.y, 0.025), r0.z)));
    const amb = mix(float(1), 0.12, U.night);

    // Crystal-clear shallow riverbed pebbles + dual-layer sunlit underwater caustics + physical Beer-Lambert extinction
    const bedPeb = texture(noise, wp.mul(1.6).add(nn.mul(0.2))).g;
    const bedCol = mix(vec3(0.17, 0.145, 0.1), vec3(0.28, 0.24, 0.16), bedPeb).mul(amb).mul(U.hor.mul(0.45).add(0.55));
    const c1 = texture(noise, wp.mul(0.36).add(vec2(tt.mul(0.042), tt.mul(0.022)))).r;
    const c2 = texture(noise, wp.mul(0.54).sub(vec2(tt.mul(0.03), tt.mul(0.045)))).r;
    const caustic = pow(saturate(float(1).sub(c1.sub(c2).abs().mul(6.2))), 3.2).mul(smoothstep(1.5, 0.1, depth)).mul(smoothstep(0.0, 0.12, depth)).mul(nearW).mul(amb);
    const absorb = exp(max(depth, 0).mul(vec3(-0.62, -0.22, -0.14)));
    const deepCol = vec3(0.008, 0.036, 0.062).mul(amb).mul(U.hor.mul(0.45).add(0.55));
    const body = mix(deepCol, bedCol.add(U.sun.mul(caustic).mul(0.42)), absorb);

    // Shoreline & shallow-ford organic whitewater foam
    const foamN = texture(noise, wp.mul(0.26).add(vec2(tt.mul(0.042), 0))).r;
    const foamFine = texture(noise, wp.mul(0.9).sub(vec2(tt.mul(0.065), tt.mul(0.02)))).r;
    const foam = smoothstep(0.38, 0.0, depth.add(foamN.sub(0.5).mul(0.52))).mul(smoothstep(0.3, 0.68, foamFine)).mul(smoothstep(-0.18, 0.05, depth));

    // Dual-lobe crisp solar diamond glints on water ripples
    const spec = pow(saturate(dot(r0, U.dir)), 780).mul(16).add(pow(saturate(dot(r0, U.dir)), 85).mul(0.48));
    const alpha = smoothstep(0.0, 1.15, depth).mul(0.76).add(0.18);
    wm.colorNode = vec3(0); wm.roughnessNode = float(1); wm.metalnessNode = float(0); wm.envMapIntensity = 0;
    wm.emissiveNode = mix(body, rf, fres).add(U.sun.mul(spec)).add(vec3(0.8, 0.85, 0.88).mul(amb).mul(foam).mul(0.82));
    wm.opacityNode = max(max(alpha, fres), foam.mul(0.94)).mul(smoothstep(-0.08, 0.04, depth));
    const wg = new THREE.PlaneGeometry(4200, 4200, 1, 1); wg.rotateX(-Math.PI / 2); this.water = new THREE.Mesh(wg, wm); this.water.position.y = 0; this.water.renderOrder = 2; scene.add(this.water);

    this.grass = this.makeGrass(noise, sky, 108, 260, 1); this.lawn = this.makeGrass(noise, sky, 32, 230, 0); this.rebuild();
    void attribute; void cos; void exp; void min; void mx_noise_float; void normalView; void positionGeometry; void varying; void vec4; void floor; void fract;
  }

  makeGrass(noise, sky, L, n, far) {
    // High-density curved 7-vertex meadow blades with true curved shading normals so wind waves catch sunlight
    const blades = far ? 4 : 6, thin = far ? 0.95 : 0.46, r = mulberry(31), g = new THREE.InstancedBufferGeometry(), pos = [], nor = [], idx = [], tip = [];
    for (let b = 0; b < blades; b++) {
      const a = r() * 6.28, ox = (r() - 0.5) * (far ? 0.38 : 0.22), oz = (r() - 0.5) * (far ? 0.38 : 0.22);
      const w = (0.02 + r() * 0.016) * thin, h = 0.2 + r() * 0.26, lean = 0.06 + r() * 0.18;
      const c = Math.cos(a), s = Math.sin(a), la = r() * 6.28, lx = Math.cos(la) * lean, lz = Math.sin(la) * lean, v = pos.length / 3;
      const pts = far
        ? [[-1, 0], [1, 0], [-0.7, 0.55], [0.7, 0.55], [0, 1]]
        : [[-1, 0], [1, 0], [-0.82, 0.35], [0.82, 0.35], [-0.46, 0.72], [0.46, 0.72], [0, 1]];
      for (const [k, t] of pts) {
        pos.push(ox + c * w * k + lx * t * t, h * t, oz + s * w * k + lz * t * t);
        // Slightly curved normal leaning along the blade arch + edge curl for specular shimmer
        const nx = Math.cos(la) * 0.35 * t + c * k * 0.22, nz = Math.sin(la) * 0.35 * t + s * k * 0.22, ny = 0.88;
        const nl = Math.hypot(nx, ny, nz); nor.push(nx / nl, ny / nl, nz / nl);
        tip.push(t);
      }
      if (far) idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4);
      else idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4, v + 3, v + 5, v + 4, v + 4, v + 5, v + 6);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aNorm', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
    g.setIndex(idx);
    const inst = new Float32Array(n * n * 4), order = Array.from({ length: n * n }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]]; }
    order.forEach((q, i) => { inst[i * 4] = ((q % n) + r()) * L / n; inst[i * 4 + 1] = (((q / n) | 0) + r()) * L / n; inst[i * 4 + 2] = r(); inst[i * 4 + 3] = r(); });
    g.setAttribute('gi', new THREE.InstancedBufferAttribute(inst, 4)); g.instanceCount = g.userData.max = n * n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const mat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }); mat.name = 'grass';
    const gi = attribute('gi', 'vec4'), t = attribute('tip', 'float'), aN = attribute('aNorm', 'vec3');
    const base = gi.xy.add(floor(this.center.sub(gi.xy).div(L).add(0.5)).mul(L)), y = texture(this.htex, this.huv(base)).level(0).r, mk = texture(this.mtex, this.muv(base)).level(0);
    const roadG = texture(this.rtex, this.muv(base)).level(0).r;
    const heatUV = base.add(200).div(400), inHeat = smoothstep(200, 186, max(base.x.abs(), base.y.abs()));
    const heat = texture(this.heatTex, heatUV.saturate()).level(0).mul(inHeat);
    const tramp = saturate(mk.g.mul(1.15).add(heat.g.mul(0.9)));
    const e = 1.6, sl = vec2(texture(this.htex, this.huv(base.add(vec2(e, 0)))).level(0).r.sub(y), texture(this.htex, this.huv(base.add(vec2(0, e)))).level(0).r.sub(y)).length();
    const patch = texture(noise, base.mul(0.021)).level(0).r, d = base.distance(this.center);
    const keep = smoothstep(L * 0.5, L * (far ? 0.3 : 0.38), d).mul(far ? smoothstep(9, 15, d).mul(this.lawnOn).add(this.lawnOn.oneMinus()) : this.lawnOn).mul(smoothstep(0.75, 1.5, y)).mul(smoothstep(1.05, 0.7, sl)).mul(smoothstep(0.58, 0.18, roadG)).mul(mk.r.mul(3).saturate().oneMinus()).mul(mk.b.mul(4).saturate().oneMinus()).mul(mk.g.mul(1.25).saturate().mul(0.82).oneMinus()).mul(smoothstep(0.9, 0.3, mk.a)).mul(this.grassFade);
    const ht = keep.mul(gi.z.mul(0.8).add(0.52)).mul(smoothstep(0.22, 0.72, patch).mul(0.9).add(0.55));
    const gust = texture(noise, base.mul(0.012).sub(this.wind.mul(this.time.mul(0.045)))).level(0).r.sub(0.35).mul(1.3), ang = gi.w.mul(6.28), ca = cos(ang), sa = sin(ang), q = positionGeometry;
    const t2 = t.mul(t);
    const wv = this.wind.mul(gust.add(sin(this.time.mul(2.6).add(gi.w.mul(20))).mul(0.12))).mul(t2).mul(0.18);
    // Radial shockwave push-down from all 8 dynamic blast rings + army trample parting/flattening
    let bpx = float(0), bpz = float(0), bdn = float(0);
    for (let i = 0; i < 8; i++) {
      const b = this.blasts[i];
      const dv = base.sub(b.xy);
      const dist = max(dv.length(), float(0.05));
      const dir = dv.div(dist);
      const br = max(b.z, float(0.25));
      const ring = smoothstep(br.mul(0.65), float(0), dist.sub(br).abs()).add(smoothstep(br, float(0), dist).mul(0.45));
      const f = ring.mul(b.w);
      bpx = bpx.add(dir.x.mul(f));
      bpz = bpz.add(dir.y.mul(f));
      bdn = bdn.add(f);
    }
    const bVec = vec2(bpx, bpz);
    const bLen = bVec.length();
    const bPush = bVec.mul(min(bLen, float(1.6)).div(max(bLen, float(0.001))));
    const bFlat = min(bdn.mul(0.75), float(0.9));
    const push = bPush.mul(0.58).add(vec2(ca, sa).mul(tramp.mul(0.32))).mul(t2).mul(ht);
    const flatY = max(float(0.14), float(1).sub(bFlat.mul(t)).sub(tramp.mul(0.62).mul(t)));
    mat.positionNode = vec3(
      base.x.add(q.x.mul(ca).sub(q.z.mul(sa)).mul(keep.mul(0.6).add(0.4)).mul(1.15)).add(wv.x.mul(ht)).add(push.x),
      y.add(q.y.mul(ht).mul(flatY)).sub(keep.oneMinus().mul(0.12)),
      base.y.add(q.x.mul(sa).add(q.z.mul(ca)).mul(keep.mul(0.6).add(0.4)).mul(1.15)).add(wv.y.mul(ht)).add(push.y)
    );
    const rotN = varying(normalize(vec3(
      aN.x.mul(ca).sub(aN.z.mul(sa)).add(bPush.x.mul(t).mul(0.42)),
      max(float(0.2), aN.y),
      aN.x.mul(sa).add(aN.z.mul(ca)).add(bPush.y.mul(t).mul(0.42))
    )));
    mat.normalNode = transformNormalToView(normalize(rotN));
    const fl = varying(gi.w), fz = varying(gi.z), bv = varying(base), tv = varying(t), sn = varying(mk.a);
    const flower = smoothstep(0.975, 0.977, fl).mul(smoothstep(0.7, 0.85, tv));
    const fc = mix(vec3(0.76, 0.6, 0.14), mix(vec3(0.58, 0.14, 0.1), vec3(0.76, 0.74, 0.78), smoothstep(0.5, 0.52, fz)), smoothstep(0.986, 0.988, fl));
    // Root AO darkness at bottom of blades, warm golden dry stalks & sunlit emerald tips + drifting cloud shadows
    const dryStalk = smoothstep(0.8, 0.95, fz).mul(0.34);
    const cloudTint = this.cloudShadow(bv);
    const bladeCol = mix(this.grassColor(bv), vec3(0.25, 0.26, 0.065), dryStalk)
      .mul(far ? tv.mul(1.2).add(0.5) : tv.mul(1.42).add(0.28))
      .mul(mix(vec3(0.82, 1.05, 0.78), vec3(1.14, 1.06, 0.86), fl));
    mat.colorNode = mix(mix(bladeCol, vec3(0.64, 0.7, 0.78), sn.mul(tv)), fc, flower).mul(cloudTint);
    mat.roughnessNode = mix(float(0.88), float(0.62), tv);
    const view = normalize(positionWorld.sub(cameraPosition));
    mat.emissiveNode = bladeCol.mul(cloudTint).mul(sky.u.sun).mul(pow(saturate(dot(view, sky.u.dir)), 3).mul(tv).mul(1.25));
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; this.scene.add(mesh); return mesh;
  }

  rebuild() { this.refresh(0, 0, N - 1, N - 1); this.maskChanged(); this.bloodChanged(); this.roadsChanged(); this.buildSkirt(); }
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
  bloodChanged() { this.btex.image.data.set(this.w.blood); this.btex.needsUpdate = true; }
  roadsChanged() { this.rtex.image.data.set(this.w.roads); this.rtex.needsUpdate = true; }
  addShockwave(x, z, radius, strength = 1) {
    const rad = Math.max(0.5, Number(radius) || 2), str = Math.max(0, Number(strength) || 1);
    const slot = this.blastCursor; this.blastCursor = (this.blastCursor + 1) & 7;
    const m = this.blastMeta[slot];
    m.x = x; m.z = z; m.r = 0.5; m.maxR = rad * 2.1; m.str = str; m.age = 0; m.dur = 0.75 + rad * 0.08;
    this.blasts[slot].value.set(x, z, 0.5, str);
  }
  updateHeat(heatFloat32Array) {
    if (!heatFloat32Array || heatFloat32Array.length < 1024) return;
    const D = this.heatData;
    for (let j = 0; j < 32; j++) {
      const jm = j > 0 ? j - 1 : 0, jp = j < 31 ? j + 1 : 31;
      for (let i = 0; i < 32; i++) {
        const im = i > 0 ? i - 1 : 0, ip = i < 31 ? i + 1 : 31;
        const idx = j * 32 + i, h = heatFloat32Array[idx];
        // 3x3 smoothed heat for soft smoke ground shadow & grass trample flattening
        const avg = Math.max(0, (
          h * 4 +
          (heatFloat32Array[j * 32 + im] + heatFloat32Array[j * 32 + ip] + heatFloat32Array[jm * 32 + i] + heatFloat32Array[jp * 32 + i]) * 2 +
          heatFloat32Array[jm * 32 + im] + heatFloat32Array[jm * 32 + ip] + heatFloat32Array[jp * 32 + im] + heatFloat32Array[jp * 32 + ip]
        ) * 0.0625);
        const q = idx * 4;
        const smoke = Math.min(255, Math.round(255 * (avg / (avg + 6.5))));
        const trampTarget = Math.min(255, Math.round(255 * (avg / (avg + 3.2))));
        D[q] = smoke;
        D[q + 1] = Math.max(0, Math.min(255, Math.round(D[q + 1] + (trampTarget - D[q + 1]) * 0.28)));
        D[q + 2] = 0;
        D[q + 3] = 255;
      }
    }
    this.heatTex.needsUpdate = true;
  }
  clearEffects() {
    for (let i = 0; i < 8; i++) {
      const m = this.blastMeta[i];
      m.x = 0; m.z = 0; m.r = 1; m.maxR = 1; m.str = 0; m.age = 0; m.dur = 1;
      this.blasts[i].value.set(0, 0, 1, 0);
    }
    this.heatData.fill(0);
    this.heatTex.needsUpdate = true;
    this.bloodChanged();
  }

  buildSkirt() { // high-density alpine mountain rings from the arena edge out to the peaks
    const per = 960, rings = 160, w = this.w, pos = [], nor = [], idx = [];
    const edge = (k) => { const s = k / per * 4, q = s | 0, t = (s - q) * 2 - 1; return q === 0 ? [t, -1] : q === 1 ? [1, t] : q === 2 ? [-t, 1] : [-1, -t]; };
    for (let r = 0; r < rings; r++) {
      const f = r / (rings - 1), R = r === 0 ? HALF - 3 : HALF * (1 + Math.pow(f, 1.45) * 6.4);
      for (let k = 0; k < per; k++) {
        const [a, b] = edge(k), l = Math.hypot(a, b), rd = Math.min(1, f * 2.2), x = a * R * (1 - rd + rd / l * 1.15), z = b * R * (1 - rd + rd / l * 1.15), h = w.base(x, z);
        const e = 1.5 + f * 6.0; let nx = w.base(x - e, z) - w.base(x + e, z), nz = w.base(x, z - e) - w.base(x, z + e); const s = Math.hypot(nx, 2 * e, nz);
        pos.push(x, r === 0 ? h - 0.9 : h, z); nor.push(nx / s, 2 * e / s, nz / s);
      }
    }
    for (let r = 0; r < rings - 1; r++) for (let k = 0; k < per; k++) { const a = r * per + k, b = r * per + (k + 1) % per; idx.push(a, b, a + per, b, b + per, a + per); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); this.skirt.geometry.dispose(); this.skirt.geometry = g; this.skirt.material.side = THREE.DoubleSide;
  }
  update(time, camera, target, quality, dt = 0.016) {
    this.time.value = time;
    const step = Math.min(0.1, Math.max(0, dt));
    for (let i = 0; i < 8; i++) {
      const m = this.blastMeta[i], u = this.blasts[i].value;
      if (m.str <= 0) continue;
      m.age += step;
      if (m.age >= m.dur) {
        m.str = 0;
        u.set(m.x, m.z, m.maxR, 0);
      } else {
        const f = m.age / m.dur;
        const expand = 1 - (1 - f) * (1 - f);
        m.r = 0.5 + (m.maxR - 0.5) * expand;
        const decay = (1 - f) * (1 - f * 0.45);
        u.set(m.x, m.z, m.r, m.str * decay);
      }
    }
    const d = camera.position.distanceTo(target), h = Math.max(0, camera.position.y - this.w.h(camera.position.x, camera.position.z));
    this.grassFade.value = Math.min(1, Math.max(0, (105 - h) / 48)); this.grass.visible = this.grassFade.value > 0 && quality.grass > 0; for (const m of [this.grass, this.lawn]) m.geometry.instanceCount = Math.floor(m.geometry.userData.max * quality.grass);
    this.lawnOn.value = quality.grass > 0.4 ? Math.min(1, Math.max(0, (20 - h) / 7)) : 0; this.lawn.visible = this.lawnOn.value > 0;
    const k = Math.min(1, (this.lawn.visible ? 12 + h * 0.8 : 38) / Math.max(1, d)); this.center.value.set(camera.position.x + (target.x - camera.position.x) * k, camera.position.z + (target.z - camera.position.z) * k);
  }
}
