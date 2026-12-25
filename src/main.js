import '@fontsource/marcellus/400.css';
import './ui/style.css';
import * as THREE from 'three/webgpu';
import { dot, float, fract, max, mix, pass, pow, rtt, saturate, sin, smoothstep, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { World, HALF } from './shared/world.js';
import { EV, TEAMS, UNITS, T } from './shared/units.js';
import { clamp } from './shared/noise.js';
import { Crowd, rowOf } from './render/crowd.js';
import { Sky, TIMES, noiseTexture } from './render/sky.js';
import { Terrain } from './render/terrain.js';
import { Props } from './render/props.js';
import { Fx } from './render/fx.js';
import { Battle } from './battle.js';
import { Rig } from './camera.js';
import { Audio } from './audio.js';
import { SCENARIOS } from './scenarios.js';
import { buildUI } from './ui/ui.js';

const params = new URLSearchParams(location.search), $ = (s) => document.querySelector(s), say = (t) => { $('#bootmsg').textContent = t; return new Promise((r) => setTimeout(r, 16)); };
const QUALITY = [
  { name: 'Low', dpr: 0.85, shadow: 1024, grass: 0.25, tree: 42, bloom: false, ao: false, fx: 0.5, lod: 1.8 },
  { name: 'Medium', dpr: 1, shadow: 2048, grass: 0.65, tree: 75, bloom: true, ao: true, fx: 0.8, lod: 1.2 },
  { name: 'High', dpr: 1.5, shadow: 3072, grass: 1, tree: 118, bloom: true, ao: true, fx: 1, lod: 0.92 },
  { name: 'Ultra', dpr: 2, shadow: 4096, grass: 1, tree: 165, bloom: true, ao: true, fx: 1.35, lod: 0.7 },
];

async function boot() {
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: params.has('webgl'), powerPreference: 'high-performance' });
  await renderer.init(); $('#view').append(renderer.domElement); const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.AgXToneMapping; renderer.domElement.tabIndex = 0; renderer.domElement.setAttribute('aria-label', 'Battlefield');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, 0.25, 5000), seed = +(params.get('seed') || 7);
  await say('Raising the hills'); const world = new World(seed), noise = noiseTexture(512), sky = new Sky(scene, renderer, noise), terrain = new Terrain(scene, world, noise, sky);
  await say('Planting the forests'); const props = new Props(scene, world, noise, sky, terrain.time);
  await say('Mustering the armies'); const crowd = new Crowd(scene), fx = new Fx(scene, noise, sky, world), battle = new Battle(world, crowd, fx, terrain, props, seed), rig = new Rig(camera, world), audio = new Audio();

  // ---- cinematic photorealistic post-processing (GTAO + AgX + Bloom + Filmic Split-Tone + Micro-Grain) ----
  const pipe = new THREE.RenderPipeline(renderer), scenePass = pass(scene, camera), focus = uniform(100), range = uniform(60), lens = { on: false }, bk = uniform(2), postTime = uniform(0);
  const sceneDepth = scenePass.getTextureNode('depth');
  // WebGPU MSAA depth cannot be passed to WGSL textureGather in GTAO; resolve to a single-sample 32-bit float depth texture while preserving 4x MSAA on scenePass
  const aoDepth = renderer.backend.isWebGPUBackend
    ? rtt(sceneDepth, null, null, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    : sceneDepth;
  const aoPass = ao(aoDepth, null, camera);
  aoPass.resolutionScale = 0.5; aoPass.radius.value = 1.15; aoPass.thickness.value = 1.35; aoPass.scale.value = 1.25; aoPass.samples.value = 12;
  const aoDenoised = denoise(aoPass.getTextureNode(), aoDepth, null, camera);
  aoDenoised.radius.value = 4; aoDenoised.lumaPhi.value = 6; aoDenoised.depthPhi.value = 4;

  const compose = () => {
    const c = scenePass.getTextureNode('output');
    const vz = scenePass.getViewZNode().negate();
    let o = c;
    if (lens.on) {
      const off = vz.sub(focus), dead = focus.mul(0.16);
      o = dof(c, focus.add(off.sign().mul(max(off.abs().sub(dead), 0))).negate(), focus, range, bk);
    }
    let r = o.rgb;
    // Distance-faded Ground Truth Ambient Occlusion: grounds boots, horses, rocks, trees & bridge arches
    if (q.ao) {
      const aoFade = smoothstep(175, 14, vz);
      r = r.mul(mix(float(1), aoDenoised.r, aoFade.mul(0.58)));
    }
    // Physical optical bloom on sunlit steel glints, river sparkles, fire, lightning & magic
    if (q.bloom) r = r.add(bloom(c, 0.24, 0.55, 0.96).rgb);
    // Filmic AgX contrast, natural saturation & warm-sun / cool-alpine shadow split-toning
    const lum = dot(r, vec3(0.2126, 0.7152, 0.0722));
    r = max(mix(vec3(lum), r, lens.on ? 1.18 : 1.07), 0);
    r = pow(r.div(0.22), vec3(1.06)).mul(0.22);
    const split = mix(vec3(0.955, 0.985, 1.045), vec3(1.03, 1.0, 0.955), smoothstep(0.06, 0.7, lum));
    r = r.mul(split);
    // Ultra-fine cinema film grain (eliminates 8-bit sky/mist banding) + soft optical lens vignette
    const grain = fract(sin(dot(uv().mul(vec2(1291.7, 783.3)).add(postTime.mul(13.7)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5).mul(0.011);
    const v = uv().sub(0.5).length();
    r = max(r.add(grain.mul(smoothstep(0.9, 0.05, lum))), 0).mul(smoothstep(1.04, 0.34, v).mul(0.28).add(0.72));
    pipe.outputNode = vec4(saturate(r.div(60)).mul(60), float(1));
    pipe.needsUpdate = true;
  };

  let q = QUALITY[2], auto = true, level = 2;
  const applyQuality = (i, manual) => {
    level = i; q = QUALITY[i]; if (manual !== undefined) auto = !manual;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.dpr));
    const S = sky.light.shadow;
    if (S.mapSize.x !== q.shadow) { S.mapSize.set(q.shadow, q.shadow); S.map?.dispose(); S.map = null; S.camera.right = 0; }
    crowd.lodBias = q.lod; fx.quality = q.fx; props.dirty = true; compose();
  };
  const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 58 : 44; camera.updateProjectionMatrix(); }; addEventListener('resize', resize);
  applyQuality(params.has('q') ? +params.get('q') : 2, params.has('q')); resize();

  // ---- portraits, rendered from the real models with full PBR IBL ----
  sky.update(0, 0, new THREE.Vector3(), 60); crowd.sun.value.copy(sky.u.dir.value); crowd.sunCol.value.copy(sky.u.sun.value);
  await say('Painting portraits'); const portraits = await makePortraits(renderer, crowd, scene).catch((e) => { console.warn('portraits', e); return []; });

  // ---- tools ----
  const S = { tool: 'unit', type: T.LEGION, team: 0, r: 9, density: 3, edit: 'raise', stroke: 1, strokes: [], speed: 1, follow: false, director: false, dirT: 0, dirStep: 0 };
  let en = 1, hover = null, down = null, lastDab = null, levelH = 0, acc = 0;
  const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), gapOf = () => [2.2, 1.55, 1.15, 1, 0.86][S.density - 1] ?? 1;
  const ground = (cx, cy) => { // march the ray through the height field, then bisect
    nd.set(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2); ray.setFromCamera(nd, camera); const o = ray.ray.origin, d = ray.ray.direction; let t = 0, pt = 0;
    for (let i = 0; i < 260; i++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, h = Math.max(world.ground(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF)), -0.1); if (y < h) { let a = pt, b = t; for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (o.y + d.y * m < Math.max(world.ground(clamp(o.x + d.x * m, -HALF, HALF), clamp(o.z + d.z * m, -HALF, HALF)), -0.1)) b = m; else a = m; } return { x: o.x + d.x * b, z: o.z + d.z * b }; } pt = t; t += Math.max(0.25, (y - h) * 0.45); if (t > 1500) break; } return null;
  };
  const dab = (p, first) => {
    if (S.tool === 'unit') battle.cmd({ c: 'paint', x: p.x, z: p.z, r: S.r, type: S.type, team: S.team, gap: gapOf(), stroke: S.stroke, first });
    else if (S.tool === 'erase') battle.cmd({ c: 'erase', x: p.x, z: p.z, r: S.r });
    else if (S.tool === 'land') {
      if (S.edit === 'meteor' || S.edit === 'bolt') { if (first) battle.cmd({ c: S.edit, x: p.x, z: p.z }); return; }
      const e = { k: S.edit, x: p.x, z: p.z, r: S.r, s: 1, n: en++, h: levelH }; world.edit(e); battle.cmd({ c: 'edit', e });
      if (['raise', 'lower', 'level', 'river'].includes(e.k)) { terrain.refreshAt(p.x, p.z, S.r); props.dirty = true; } if (e.k === 'forest' || e.k === 'rocks' || e.k === 'clear' || e.k === 'lava') props.dirty = true; if (['lava', 'snow', 'clear'].includes(e.k)) fx.maskDirty = true;
    }
  };
  const stroke = (p) => { // evenly spaced dabs along the drag
    if (!lastDab) { dab(p, true); lastDab = p; return; } const cont = S.tool === 'land', gap = Math.max(0.8, S.r * (cont ? 0.3 : 0.55)); let d = Math.hypot(p.x - lastDab.x, p.z - lastDab.z); let n = 0; while (d > gap && n++ < 40) { const k = gap / d; lastDab = { x: lastDab.x + (p.x - lastDab.x) * k, z: lastDab.z + (p.z - lastDab.z) * k }; dab(lastDab, false); d = Math.hypot(p.x - lastDab.x, p.z - lastDab.z); }
  };
  const el = renderer.domElement, ptr = new Map(); let pinch = null, moved = 0;
  const stopAuto = () => { if (S.director) ui.toggle('director', false); rig.soft = 9; };
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (e) => {
    audio.start(); ui.closeMenus(); el.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0;
    if (ptr.size === 2) { if (down?.m === 'tool' && lastDab && S.tool === 'unit' && down.n < 3) undo(); down = { m: 'pinch' }; const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a: Math.atan2(b.y - a.y, b.x - a.x) }; return; }
    const m = e.button === 2 || (e.button === 0 && S.tool === 'hand' && !e.shiftKey) ? 'orbit' : e.button === 1 || e.shiftKey ? 'pan' : 'tool'; down = { m, n: 0 }; if (m !== 'tool') { stopAuto(); return; }
    const p = ground(e.clientX, e.clientY); if (!p) { down.m = 'orbit'; return; } hover = p; S.stroke++; lastDab = null; levelH = world.h(p.x, p.z); if (S.tool === 'unit') S.strokes.push(S.stroke); stroke(p);
  });
  el.addEventListener('pointermove', (e) => {
    const o = ptr.get(e.pointerId); if (!down || !o) { if (e.pointerType === 'mouse') hover = { sx: e.clientX, sy: e.clientY }; return; } const dx = e.clientX - o.x, dy = e.clientY - o.y; o.x = e.clientX; o.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (down.m === 'pinch' && ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, an = Math.atan2(b.y - a.y, b.x - a.x); stopAuto(); rig.zoom(pinch.d / Math.max(20, d)); let r = an - pinch.a; if (r > 3.14) r -= 6.283; if (r < -3.14) r += 6.283; rig.goal.yaw += r; rig.pan(x - pinch.x, 0); rig.goal.pitch = clamp(rig.goal.pitch + (y - pinch.y) * 0.004, 0.015, 1.53); pinch = { d, x, y, a: an }; }
    else if (down.m === 'orbit') rig.orbit(dx, dy); else if (down.m === 'pan') { rig.pan(dx, dy); ui.toggle('follow', false); } else if (down.m === 'tool') { down.n++; for (const c of (e.getCoalescedEvents?.() || []).slice(-6).concat(e)) { const p = ground(c.clientX, c.clientY); if (p) { hover = p; stroke(p); } } }
  });
  const up = (e) => { if (ptr.delete(e.pointerId) && down) { if (S.tool === 'hand' && down.m === 'orbit' && moved < 5 && e.button === 0) { const p = ground(e.clientX, e.clientY); if (p) startFollow(p); } if (ptr.size === 0) { down = null; lastDab = null; } } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', (e) => { if (!down && e.pointerType === 'mouse') hover = null; });
  el.addEventListener('wheel', (e) => { e.preventDefault(); stopAuto(); const p = ground(e.clientX, e.clientY), k = e.deltaMode ? 24 : 1; rig.zoom(Math.exp(clamp(e.deltaY * k, -220, 220) * (e.ctrlKey ? 0.008 : 0.0016)), p); }, { passive: false });

  const undo = () => { const s = S.strokes.pop(); if (s) battle.cmd({ c: 'undo', stroke: s }); };
  const startFollow = (p) => { const id = battle.pick(p.x, p.z); if (id < 0) return; battle.follow = id; ui.toggle('follow', true); if (rig.goal.dist > 26) rig.goal.dist = 15; rig.goal.pitch = Math.min(rig.goal.pitch, 0.32); };
  const A = {
    fight() { audio.start(); if (!battle.fighting && !A.live) { const c = battle.stats.count; if ([...c].filter((v) => v > 0).length < 2) { ui.hint('Paint at least two factions first. Pick a colour, pick a unit, then drag across the ground.', 4); return; } A.live = true; battle.cmd({ c: 'fight' }); battle.paused = false; A.start = performance.now(); audio.horn(); A.won = false; if (S.director) S.dirT = Math.min(S.dirT, 0.9); } else battle.paused = !battle.paused; ui.sync(); },
    speed(v) { S.speed = v; battle.speed = v; battle.paused = false; ui.sync(); },
    reset() { const had = A.live; battle.cmd({ c: 'reset' }); A.live = A.won = false; for (const i of props.burn.keys()) world.treeOn[i] = 1; props.burn.clear(); props.dirty = true; for (let i = 0; i < world.mask.length; i += 4) world.mask[i] = world.mask[i + 1] = 0; fx.maskDirty = true; battle.paused = false; ui.banner(''); if (had) ui.hint('The armies are back where you placed them.', 3); ui.sync(); },
    clear() { battle.cmd({ c: 'clear' }); A.live = A.won = false; S.strokes.length = 0; for (const i of props.burn.keys()) world.treeOn[i] = 1; props.burn.clear(); props.dirty = true; for (let i = 0; i < world.mask.length; i += 4) world.mask[i] = world.mask[i + 1] = 0; fx.maskDirty = true; battle.paused = false; ui.banner(''); ui.sync(); },
    undo, time(n) { sky.set(n); ui.sync(); }, lens() { lens.on = !lens.on; compose(); return lens.on; }, sound: () => audio.toggle(), quality(i) { i < 0 ? (auto = true) : applyQuality(i, true); ui.sync(); },
    scenario(s, snap) { A.clear(); for (const [type, team, x, d, r, gap] of s.army) { S.stroke++; battle.cmd({ c: 'paint', type, team, x, z: world.riverZ(x) + d, r, gap, stroke: S.stroke, first: true }); } if (sky.name !== s.time) sky.set(s.time, snap); const c = { ...s.cam, z: s.cam.z + world.riverZ(s.cam.x) }; rig.soft = 2.4; setTimeout(() => { if (!S.director) rig.soft = 9; }, 2600); if (innerWidth < innerHeight) c.dist *= 1.35; rig.set(c, snap); S.dirStep = 0; S.dirT = 2.6; ui.toggle('follow', false); ui.sync(); },
    newWorld() { const sd = (Math.random() * 1e6) | 0; A.clear(); world.generate(sd); battle.cmd({ c: 'world', seed: sd }); terrain.rebuild(); props.burn.clear(); props.buildBridge(); props.dirty = true; ui.hint('New valley, seed ' + sd + '.', 3); },
    follow(on) { if (on === false) { battle.follow = -1; rig.lock = false; rig.lift = undefined; } else startFollow({ x: rig.now.x, z: rig.now.z }); },
    director(on) { S.director = on; if (on) { S.dirT = Math.min(S.dirT, 1.4); ui.toggle('follow', false); } else rig.soft = 9; },
    stats: () => ({ backend, level: q.name, auto, level_i: level }),
  };
  const ui = buildUI({ S, A, battle, portraits, SCENARIOS, TIMES, QUALITY });
  battle.onEvent = (t, E, o) => { audio.event(t, E, o); if (t === EV.BLAST && E[o + 5] !== 4) { const d = Math.hypot(E[o + 1] - camera.position.x, E[o + 3] - camera.position.z); rig.shake = Math.min(1.2, rig.shake + E[o + 4] * 0.5 / (12 + d)); } };

  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return; const k = e.key.toLowerCase(); if (e.ctrlKey || e.metaKey) { if (k === 'z') { e.preventDefault(); undo(); } return; }
    if ('wasdqerv'.includes(k) && k.length === 1 || k.startsWith('arrow') || k === 'shift') { rig.keys.add(k); if (k !== 'shift') { if (S.director) stopAuto(); if (!'qerv'.includes(k)) ui.toggle('follow', false); } if (k.startsWith('arrow')) e.preventDefault(); return; }
    if (e.repeat) { if (k === '[' || k === ']') ui.brush(k === '[' ? -1 : 1); return; }
    if (k === ' ') { e.preventDefault(); if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); A.fight(); } else if (k === '[' || k === ']') ui.brush(k === '[' ? -1 : 1); else if (k >= '1' && k <= '4') { S.team = +k - 1; ui.sync(); } else if (k === 'h') ui.pick('hand'); else if (k === 'x') ui.pick('erase'); else if (k === 'f') ui.toggle('follow'); else if (k === 'c') ui.toggle('director'); else if (k === 'u') $('#ui').classList.toggle('off'); else if (k === 'escape') { ui.closeMenus(); ui.toggle('follow', false); $('#ui').classList.remove('off'); } else if (k === 'backspace') A.reset(); else if (k === ',' || k === '.') { const L = [0.1, 0.4, 1, 2, 4], i = clamp(L.indexOf(S.speed) + (k === '.' ? 1 : -1), 0, 4); A.speed(L[i]); }
  });
  addEventListener('keyup', (e) => rig.keys.delete(e.key.toLowerCase())); addEventListener('blur', () => rig.keys.clear());

  A.scenario(SCENARIOS[+(params.get('s') || 0)] || SCENARIOS[0], true);
  if (params.has('time')) sky.set(params.get('time'), true);
  if (params.has('cam')) { const [x, z, yaw, pitch, dist] = params.get('cam').split(',').map(Number); rig.set({ x, z, yaw, pitch, dist }, true); }
  else {
    // Start in cinematic Director view by default (smooth low sweep across the bridge and armies)
    const b = world.bridge;
    rig.set({ x: b.x, z: b.z + 6, yaw: 0.52, pitch: 0.17, dist: 38 }, true);
    ui.toggle('director', true);
    S.dirT = 3.8; S.dirStep = 1;
  }

  // ---- frame loop ----
  let last = performance.now(), t = 0, slow = 0, fast = 0, maskT = 0, uiT = 0, frames = 0, ema = 16, cpu = 0, armT = 0;
  const frame = () => {
    const now = performance.now(), raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now; t += dt; frames++; ema += (Math.min(raw, 0.5) * 1000 - ema) * 0.06;
    postTime.value = t;
    if (auto && frames > 90 && !document.hidden) { if (ema > 28) { slow += dt; fast = 0; } else if (ema < 13) { fast += dt; slow = 0; } else slow = fast = 0; if (slow > 2.4 && level > 0) { applyQuality(level - 1); slow = 0; ema = 18; } else if (fast > 14 && level < 2) { applyQuality(level + 1); fast = 0; } }
    if (down?.m === 'tool' && S.tool === 'land' && hover?.x !== undefined && !['forest', 'rocks', 'meteor', 'bolt'].includes(S.edit)) { acc += dt; if (acc > 0.045) { acc = 0; dab(hover, false); } }
    battle.update(dt);
    if (battle.follow > 0) { const u = battle.focusUnit; if (u) { rig.lock = true; rig.goal.x = u.x; rig.goal.z = u.z; rig.lift = Math.max(0.6, u.y - world.h(u.x, u.z) + UNITS[u.t].h * 0.72); if (!down) { let d = u.yaw + Math.PI - rig.goal.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); rig.goal.yaw += d * Math.min(1, dt * 0.9); } } else if (battle.cur && frames % 30 === 0) { const id = battle.pick(rig.now.x, rig.now.z, 60); if (id >= 0) battle.follow = id; else ui.toggle('follow', false); } }
    if (S.director) {
      S.dirT -= dt;
      rig.goal.yaw += dt * 0.065;
      if (S.dirT <= 0) {
        const h = battle.hotspot();
        if (h) {
          rig.soft = 1.2;
          const roll = Math.random();
          const dist = roll < 0.25 ? 72 + Math.random() * 36 : roll < 0.6 ? 26 + Math.random() * 18 : 14 + Math.random() * 11;
          const pitch = roll < 0.25 ? 0.3 + Math.random() * 0.14 : roll < 0.6 ? 0.18 + Math.random() * 0.1 : 0.08 + Math.random() * 0.09;
          rig.set({ x: h.x, z: h.z, dist, pitch, yaw: rig.goal.yaw + (Math.random() - 0.5) * 1.2 });
          S.dirT = 6.0 + Math.random() * 3.5;
        } else {
          const sh = battle.showcase(S.dirStep++);
          if (sh) {
            rig.soft = 1.05;
            rig.set({ x: sh.x, z: sh.z, dist: sh.dist, pitch: sh.pitch, yaw: sh.yaw });
            S.dirT = 6.5;
          } else S.dirT = 0.6;
        }
      }
    }
    rig.update(dt); const d = rig.now.dist;
    const ph = rig.now.pitch, R = Math.round(clamp(d * (1.05 + (1 - Math.sin(ph)) * 0.55), 22, 270) / 8) * 8, fw = R * 0.28 * Math.cos(ph); sky.update(dt, t, (rig.tmp ||= new THREE.Vector3()).set(rig.now.x - Math.sin(rig.now.yaw) * fw, rig.now.y, rig.now.z - Math.cos(rig.now.yaw) * fw), R); sky.mesh.position.copy(camera.position); renderer.toneMappingExposure = sky.exposure * 1.02;
    crowd.sun.value.copy(sky.u.dir.value); crowd.sunCol.value.copy(sky.u.sun.value);
    terrain.update(t, camera, rig.target, q); props.update(camera, dt, q); battle.draw(camera, dt); fx.ambient(dt, camera, sky);
    maskT += dt; if (fx.maskDirty && maskT > 0.18) { maskT = 0; fx.maskDirty = false; terrain.maskChanged(); }
    let hv = hover; if (hover && hover.sx !== undefined) hv = ground(hover.sx, hover.sy); const show = hv && S.tool !== 'hand' && (!down || down.m === 'tool'); terrain.brush.value.set(hv?.x || 0, hv?.z || 0, S.tool === 'land' && S.edit === 'meteor' ? 12 : S.tool === 'land' && S.edit === 'bolt' ? 4 : S.r, show ? 1 : 0); terrain.brushCol.value.set(S.tool === 'unit' ? TEAMS[S.team].color : S.tool === 'erase' ? '#ff5a48' : '#fff3d6');
    focus.value = camera.position.distanceTo(rig.target); range.value = focus.value * 0.55 + 2;
    uiT += dt; if (uiT > 0.12) { uiT = 0; ui.tick(); const c = battle.stats.count, liv = [0, 1, 2, 3].filter((i) => c[i] > 0); if (A.live && battle.fighting && !A.won && liv.length <= 1) { armT += 0.12; if (armT > 1.1) { A.won = true; armT = 0; const w = liv[0]; ui.banner(w === undefined ? 'Nobody is left' : (battle.stats.undead[w] > c[w] * 0.5 ? 'The undead inherit the valley' : TEAMS[w].name + ' holds the field'), w === undefined ? '' : `${c[w].toLocaleString()} still standing after ${Math.round((performance.now() - A.start) / 1000)} seconds`); if (S.speed < 1) A.speed(1); } } else { armT = 0; if (A.won && liv.length > 1) { A.won = false; ui.banner(''); } } }
    let heat = 0; for (let i = 0; i < 1024; i += 1) heat += battle.heat[i]; audio.update(camera, rig, heat, battle.paused || !battle.fighting);
    cpu += (performance.now() - now - cpu) * 0.05; pipe.render();
  };
  window.BM = { S, A, battle, rig, sky, world, crowd, renderer, ui, terrain, props, fx, get cpu() { return cpu; }, get ema() { return ema; }, backend, get level() { return level; }, frame, frames: () => frames, ground };
  await say('Lighting the sky'); renderer.setAnimationLoop(frame); const wait = () => (frames > 4 && battle.cur ? ($('#boot').classList.add('gone'), setTimeout(() => $('#boot')?.remove(), 1300), ui.hint('Director camera active. Press Fight to watch the clash, or drag to take control.', 10), window.READY = true) : setTimeout(wait, 50)); wait();
}

async function makePortraits(renderer, crowd, scene) {
  const N = 256, rt = new THREE.RenderTarget(N, N, { samples: 4, type: THREE.UnsignedByteType, colorSpace: THREE.NoColorSpace }), s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 100), out = []; s.environment = scene.environment; s.environmentIntensity = 0.9; s.add(new THREE.HemisphereLight('#dfeaff', '#8d7f66', 1.5)); const L = new THREE.DirectionalLight('#fff1dc', 3.0); L.position.set(3, 5, 5); s.add(L); const L2 = new THREE.DirectionalLight('#bcd4ff', 1.65); L2.position.set(-4, 3, -4); s.add(L2); s.add(crowd.group);
  const bias = crowd.lodBias, tm = renderer.toneMapping, ca = new THREE.Color(); crowd.lodBias = 1e-4; renderer.toneMapping = THREE.NoToneMapping; renderer.getClearColor(ca); const al = renderer.getClearAlpha(); renderer.setClearColor('#000', 0);
  const view = { 0: [0, 0.95, 2.25, 0.5], 1: [4, 0.95, 2.3, 0.9], 2: [0, 1.35, 3.9, 1.0], 3: [0, 2.5, 7.6, 0.8], 4: [1, 0.22, 1.15, 0.9], 5: [0, 0.5, 2.9, 0.55], 6: [0, 0.62, 1.9, 1.0], 7: [0, 0.88, 2.5, 0.7], 8: [0, 4.7, 11, 0.5], 9: [1, 0.95, 2.3, 0.75], 10: [10, 3.0, 17, 0.62], 11: [0, 1.05, 2.7, 0.5] };
  for (let t = 0; t < 12; t++) { const [clip, h, size, yaw] = view[t], d = size / 2 / Math.tan(12 * Math.PI / 180); cam.position.set(0, h + d * 0.14, d); cam.lookAt(0, h, 0); cam.updateMatrixWorld(); crowd.begin(cam); crowd.add(t, 0, 0, 0, yaw, rowOf(t, clip) + (t === 1 ? 11 : t === 10 ? 3.6 : 3), 0, 1, 1, 0, 0, 0, 0.6, 0, 0, 0, 0); crowd.end(); renderer.setRenderTarget(rt); renderer.render(s, cam); const px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, N, N); const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), flip = !renderer.backend.isWebGPUBackend; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = ((flip ? N - 1 - y : y) * N + x) * 4, b = (y * N + x) * 4, al2 = px[a + 3] / 255; for (let k = 0; k < 3; k++) im.data[b + k] = 255 * Math.pow(al2 ? Math.min(1, px[a + k] / 255 / al2) : 0, 1 / 2.2); im.data[b + 3] = px[a + 3]; } g.putImageData(im, 0, 0); out.push(c); }
  renderer.setRenderTarget(null); renderer.setClearColor(ca, al); renderer.toneMapping = tm; crowd.lodBias = bias; scene.add(crowd.group); rt.dispose(); return out;
}

boot().catch((e) => { console.error(e); $('#bootmsg').textContent = 'This browser could not start WebGPU or WebGL 2. ' + (e.message || e); });
