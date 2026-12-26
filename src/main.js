import '@fontsource/marcellus/400.css';
import './ui/style.css';
import * as THREE from 'three/webgpu';
import { dot, float, fract, max, mix, pass, pow, rtt, saturate, sin, smoothstep, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { World, HALF } from './shared/world.js';
import { EV, TEAMS, UNITS, T } from './shared/units.js';
import { clamp } from './shared/noise.js';
import { Crowd, rowOf } from './render/crowd.js';
import { Sky, noiseTexture } from './render/sky.js';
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
const HOLD_DELAY = 0.24;

async function boot() {
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: params.has('webgl'), powerPreference: 'high-performance' });
  await renderer.init(); $('#view').append(renderer.domElement); const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.AgXToneMapping; renderer.domElement.tabIndex = 0; renderer.domElement.setAttribute('aria-label', 'Battlefield');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, 0.25, 5000), seed = +(params.get('seed') || 7);
  await say('Raising the hills'); const world = new World(seed), noise = noiseTexture(512), sky = new Sky(scene, renderer, noise), terrain = new Terrain(scene, world, noise, sky);
  await say('Planting the forests'); const props = new Props(scene, world, noise, sky, terrain.time);
  await say('Mustering the armies'); const crowd = new Crowd(scene), fx = new Fx(scene, noise, sky, world), battle = new Battle(world, crowd, fx, terrain, props, seed), rig = new Rig(camera, world), audio = new Audio();

  // ---- cinematic photorealistic post-processing (GTAO + AgX + Bloom + Filmic Split-Tone + Micro-Grain) ----
  const pipe = new THREE.RenderPipeline(renderer), scenePass = pass(scene, camera), postTime = uniform(0);
  const sceneDepth = scenePass.getTextureNode('depth');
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
    let r = c.rgb;
    if (q.ao) {
      const aoFade = smoothstep(235, 18, vz);
      r = r.mul(mix(float(1), aoDenoised.r, aoFade.mul(0.68)));
    }
    if (q.bloom) r = r.add(bloom(c, 0.22, 0.55, 0.98).rgb);
    const lum = dot(r, vec3(0.2126, 0.7152, 0.0722));
    r = max(mix(vec3(lum), r, 1.16), 0);
    r = pow(r.div(0.2), vec3(1.14)).mul(0.2);
    const split = mix(vec3(0.95, 0.985, 1.05), vec3(1.035, 1.005, 0.96), smoothstep(0.06, 0.72, lum));
    r = r.mul(split);
    const grain = fract(sin(dot(uv().mul(vec2(1291.7, 783.3)).add(postTime.mul(13.7)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5).mul(0.009);
    const v = uv().sub(0.5).length();
    r = max(r.add(grain.mul(smoothstep(0.9, 0.05, lum))), 0).mul(smoothstep(1.12, 0.38, v).mul(0.18).add(0.82));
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

  // ---- tools & click-1 / hold-stream troop dropping (zoom-only camera, no drag) ----
  const S = { tool: 'unit', type: T.LEGION, team: 0, r: 9, density: 3, edit: 'raise', stroke: 1, strokes: [], speed: 1 };
  let en = 1, hover = null, down = null, hold = null, lastDab = null, levelH = 0, acc = 0;
  const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), gapOf = () => [2.2, 1.55, 1.15, 1, 0.86][S.density - 1] ?? 1;
  const ground = (cx, cy) => {
    nd.set(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2); ray.setFromCamera(nd, camera); const o = ray.ray.origin, d = ray.ray.direction; let t = 0, pt = 0;
    for (let i = 0; i < 260; i++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, h = Math.max(world.ground(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF)), -0.1); if (y < h) { let a = pt, b = t; for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (o.y + d.y * m < Math.max(world.ground(clamp(o.x + d.x * m, -HALF, HALF), clamp(o.z + d.z * m, -HALF, HALF)), -0.1)) b = m; else a = m; } return { x: o.x + d.x * b, z: o.z + d.z * b }; } pt = t; t += Math.max(0.25, (y - h) * 0.45); if (t > 1500) break; } return null;
  };
  const dropUnits = (x, z, n, r, exact, seq) => {
    battle.cmd({ c: 'drop', x, z, r, type: S.type, team: S.team, gap: gapOf(), stroke: S.stroke, n, exact, seq });
  };
  const dab = (p, first) => {
    if (S.tool === 'erase') battle.cmd({ c: 'erase', x: p.x, z: p.z, r: S.r });
    else if (S.tool === 'land') {
      if (S.edit === 'meteor' || S.edit === 'bolt') { if (first) battle.cmd({ c: S.edit, x: p.x, z: p.z }); return; }
      const e = { k: S.edit, x: p.x, z: p.z, r: S.r, s: 1, n: en++, h: levelH }; world.edit(e); battle.cmd({ c: 'edit', e });
      if (['raise', 'lower', 'level', 'river'].includes(e.k)) { terrain.refreshAt(p.x, p.z, S.r); props.dirty = true; } if (e.k === 'forest' || e.k === 'rocks' || e.k === 'clear' || e.k === 'lava') props.dirty = true; if (['lava', 'snow', 'clear'].includes(e.k)) fx.maskDirty = true;
    }
  };
  const stroke = (p) => {
    if (!lastDab) { dab(p, true); lastDab = p; return; } const cont = S.tool === 'land', gap = Math.max(0.8, S.r * (cont ? 0.3 : 0.55)); let d = Math.hypot(p.x - lastDab.x, p.z - lastDab.z); let n = 0; while (d > gap && n++ < 40) { const k = gap / d; lastDab = { x: lastDab.x + (p.x - lastDab.x) * k, z: lastDab.z + (p.z - lastDab.z) * k }; dab(lastDab, false); d = Math.hypot(p.x - lastDab.x, p.z - lastDab.z); }
  };
  const el = renderer.domElement, ptr = new Map(); let pinch = null;
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (e) => {
    audio.start(); ui.closeMenus(); el.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Two-finger touch pinch zooms only (no orbit/pan)
    if (ptr.size === 2) {
      if (hold && hold.t < HOLD_DELAY) undo();
      hold = null; down = { m: 'pinch' };
      const [a, b] = [...ptr.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      return;
    }
    // Primary button only — right/middle drag cannot move or orbit the camera
    if (e.button !== 0) return;
    const p = ground(e.clientX, e.clientY); if (!p) return;
    hover = p; S.stroke++; lastDab = null; levelH = world.h(p.x, p.z);
    down = { m: 'tool' };
    if (S.tool === 'unit') {
      S.strokes.push(S.stroke);
      dropUnits(p.x, p.z, 1, Math.max(2, S.r), true, 0);
      hold = { x: p.x, z: p.z, t: 0, acc: 0, seq: 1 };
    } else {
      stroke(p);
    }
  });
  el.addEventListener('pointermove', (e) => {
    const o = ptr.get(e.pointerId);
    if (!down || !o) { if (e.pointerType === 'mouse') hover = { sx: e.clientX, sy: e.clientY }; return; }
    o.x = e.clientX; o.y = e.clientY;
    if (down.m === 'pinch' && ptr.size === 2) {
      const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      const p = ground((a.x + b.x) / 2, (a.y + b.y) / 2);
      rig.zoom(pinch.d / Math.max(20, d), p);
      pinch.d = d;
    } else if (down.m === 'tool') {
      const p = ground(e.clientX, e.clientY);
      if (p) {
        hover = p;
        if (S.tool === 'unit') { if (hold) { hold.x = p.x; hold.z = p.z; } }
        else stroke(p);
      }
    }
  });
  const up = (e) => { if (ptr.delete(e.pointerId) && ptr.size === 0) { down = null; hold = null; lastDab = null; pinch = null; } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', (e) => { if (!down && e.pointerType === 'mouse') hover = null; });
  el.addEventListener('wheel', (e) => { e.preventDefault(); const p = ground(e.clientX, e.clientY), k = e.deltaMode ? 24 : 1; rig.zoom(Math.exp(clamp(e.deltaY * k, -220, 220) * (e.ctrlKey ? 0.008 : 0.0016)), p); }, { passive: false });

  const undo = () => { const s = S.strokes.pop(); if (s) battle.cmd({ c: 'undo', stroke: s }); };
  const resetEnv = () => {
    for (const i of props.burn.keys()) world.treeOn[i] = 1;
    props.burn.clear(); props.dirty = true;
    for (let i = 0; i < world.mask.length; i += 4) world.mask[i] = world.mask[i + 1] = 0;
    fx.maskDirty = true;
    ui.banner(''); ui.seen = [];
  };
  const A = {
    live: true, engaged: false, won: false, start: performance.now(),
    pause() { battle.paused = !battle.paused; audio.start(); ui.sync(); },
    speed(v) { S.speed = v; battle.speed = v; battle.paused = false; ui.sync(); },
    reset() { battle.cmd({ c: 'reset' }); battle.cmd({ c: 'fight' }); A.live = true; A.won = false; A.engaged = false; A.start = performance.now(); resetEnv(); battle.paused = false; ui.hint('Armies restored — battle is live!', 3); ui.sync(); },
    clear() { battle.cmd({ c: 'clear' }); battle.cmd({ c: 'fight' }); A.live = true; A.won = false; A.engaged = false; A.start = performance.now(); S.strokes.length = 0; resetEnv(); battle.paused = false; ui.sync(); },
    undo, sound: () => audio.toggle(), quality(i) { i < 0 ? (auto = true) : applyQuality(i, true); ui.sync(); },
    scenario(s, snap) { battle.cmd({ c: 'clear' }); S.strokes.length = 0; resetEnv(); for (const [type, team, x, d, r, gap] of s.army) { S.stroke++; battle.cmd({ c: 'paint', type, team, x, z: world.riverZ(x) + d, r, gap, stroke: S.stroke, first: true }); } battle.cmd({ c: 'fight' }); A.live = true; A.won = false; A.engaged = false; A.start = performance.now(); battle.paused = false; if (sky.name !== s.time) sky.set(s.time, snap); const c = { ...s.cam, z: s.cam.z + world.riverZ(s.cam.x) }; rig.soft = 2.4; setTimeout(() => { rig.soft = 9; }, 2600); if (innerWidth < innerHeight) c.dist *= 1.32; rig.set(c, snap); ui.sync(); },
    newWorld() { const sd = (Math.random() * 1e6) | 0; battle.cmd({ c: 'clear' }); S.strokes.length = 0; resetEnv(); world.generate(sd); battle.cmd({ c: 'world', seed: sd }); battle.cmd({ c: 'fight' }); A.live = true; A.won = false; A.engaged = false; A.start = performance.now(); battle.paused = false; terrain.rebuild(); props.burn.clear(); props.buildBridge(); props.dirty = true; ui.hint('New valley, seed ' + sd + '. Click or hold to drop opposing armies!', 4); ui.sync(); },
    stats: () => ({ backend, level: q.name, auto, level_i: level }),
  };
  const ui = buildUI({ S, A, battle, portraits, SCENARIOS, QUALITY });
  battle.onEvent = (t, E, o) => {
    audio.event(t, E, o);
    const dx = E[o + 1] - camera.position.x, dy = E[o + 2] - camera.position.y, dz = E[o + 3] - camera.position.z;
    const d = Math.hypot(dx, dy * 0.5, dz);
    if (t === EV.BLAST && E[o + 5] !== 4) {
      const kindMul = E[o + 5] === 3 ? 1.6 : E[o + 5] === 0 ? 1.1 : 0.85;
      rig.shake = Math.min(1.35, rig.shake + E[o + 4] * 0.55 * kindMul / (10 + d));
    } else if (t === EV.FIRE) {
      rig.shake = Math.min(1.2, rig.shake + 0.55 / (14 + d));
    } else if (t === EV.BOLT && E[o + 7] === 1) {
      rig.shake = Math.min(1.35, rig.shake + 4.5 / (14 + d));
    } else if (t === EV.SWING && (E[o + 4] === T.GIANT || E[o + 4] === T.ELEPHANT || E[o + 4] === T.DRAGON)) {
      rig.shake = Math.min(1.0, rig.shake + (E[o + 4] === T.GIANT ? 1.4 : 0.9) / (12 + d));
    } else if (t === EV.DEATH && (E[o + 4] === T.GIANT || E[o + 4] === T.ELEPHANT || E[o + 4] === T.DRAGON)) {
      rig.shake = Math.min(1.2, rig.shake + 2.2 / (12 + d));
    }
  };

  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return; const k = e.key.toLowerCase(); if (e.ctrlKey || e.metaKey) { if (k === 'z') { e.preventDefault(); undo(); } return; }
    if (e.repeat) { if (k === '[' || k === ']') ui.brush(k === '[' ? -1 : 1); return; }
    if (k === ' ') { e.preventDefault(); if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); A.pause(); } else if (k === '[' || k === ']') ui.brush(k === '[' ? -1 : 1); else if (k >= '1' && k <= '4') { S.team = +k - 1; ui.sync(); } else if (k === 'x') ui.pick('erase'); else if (k === 'u') $('#ui').classList.toggle('off'); else if (k === 'escape') { ui.closeMenus(); $('#ui').classList.remove('off'); } else if (k === 'backspace') A.reset(); else if (k === ',' || k === '.') { const L = [0.1, 0.4, 1, 2, 4], i = clamp(L.indexOf(S.speed) + (k === '.' ? 1 : -1), 0, 4); A.speed(L[i]); }
  });

  A.scenario(SCENARIOS[+(params.get('s') || 0)] || SCENARIOS[0], true);
  if (params.has('time')) sky.set(params.get('time'), true);
  if (params.has('cam')) { const [x, z, yaw, pitch, dist] = params.get('cam').split(',').map(Number); rig.set({ x, z, yaw, pitch, dist }, true); }

  // ---- frame loop ----
  let last = performance.now(), t = 0, slow = 0, fast = 0, maskT = 0, uiT = 0, frames = 0, ema = 16, cpu = 0, armT = 0;
  const frame = () => {
    const now = performance.now(), raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now; t += dt; frames++; ema += (Math.min(raw, 0.5) * 1000 - ema) * 0.06;
    postTime.value = t;
    if (auto && frames > 90 && !document.hidden) { if (ema > 28) { slow += dt; fast = 0; } else if (ema < 13) { fast += dt; slow = 0; } else slow = fast = 0; if (slow > 2.4 && level > 0) { applyQuality(level - 1); slow = 0; ema = 18; } else if (fast > 14 && level < 2) { applyQuality(level + 1); fast = 0; } }
    // Continuous stream of troops when holding mouse button down on the battlefield
    if (hold && S.tool === 'unit') {
      hold.t += dt;
      if (hold.t >= HOLD_DELAY) {
        const u = UNITS[S.type], held = hold.t - HOLD_DELAY;
        const baseRate = u.r > 1.2 ? 3.5 : u.r > 0.65 ? 10 : 20;
        const ramp = 1 + Math.min(2.2, held * 1.15);
        hold.acc += dt * baseRate * ramp * (0.65 + S.density * 0.2);
        if (hold.acc >= 1) {
          const n = Math.min(6, Math.floor(hold.acc)); hold.acc -= n;
          const spread = Math.min(Math.max(S.r * 1.45, u.gap * 3), Math.max(u.gap * 1.6, 2.2 + held * 5.2));
          dropUnits(hold.x, hold.z, n, spread, false, hold.seq);
          hold.seq += n;
        }
      }
    }
    if (down?.m === 'tool' && S.tool === 'land' && hover?.x !== undefined && !['forest', 'rocks', 'meteor', 'bolt'].includes(S.edit)) { acc += dt; if (acc > 0.045) { acc = 0; dab(hover, false); } }
    battle.update(dt);
    rig.update(dt); const d = rig.now.dist;
    const ph = rig.now.pitch, R = Math.round(clamp(d * (1.05 + (1 - Math.sin(ph)) * 0.55), 22, 270) / 8) * 8, fw = R * 0.28 * Math.cos(ph); sky.update(dt, t, (rig.tmp ||= new THREE.Vector3()).set(rig.now.x - Math.sin(rig.now.yaw) * fw, rig.now.y, rig.now.z - Math.cos(rig.now.yaw) * fw), R); sky.mesh.position.copy(camera.position); renderer.toneMappingExposure = sky.exposure * 1.02;
    crowd.sun.value.copy(sky.u.dir.value); crowd.sunCol.value.copy(sky.u.sun.value);
    terrain.update(t, camera, rig.target, q); props.update(camera, dt, q); battle.draw(camera, dt); fx.ambient(dt, camera, sky);
    maskT += dt; if (fx.maskDirty && maskT > 0.18) { maskT = 0; fx.maskDirty = false; terrain.maskChanged(); }
    let hv = hover; if (hover && hover.sx !== undefined) hv = ground(hover.sx, hover.sy);
    const show = hv && (!down || down.m === 'tool');
    const unitMarkerR = hold && hold.t >= HOLD_DELAY
      ? Math.min(S.r * 1.25, Math.max(1.4, 2.2 + (hold.t - HOLD_DELAY) * 4.2))
      : Math.max(0.9, UNITS[S.type].r * 2.1);
    const ringR = S.tool === 'unit' ? unitMarkerR : S.tool === 'land' && S.edit === 'meteor' ? 12 : S.tool === 'land' && S.edit === 'bolt' ? 4 : S.r;
    terrain.brush.value.set(hv?.x || 0, hv?.z || 0, ringR, show ? 1 : 0);
    terrain.brushCol.value.set(S.tool === 'unit' ? TEAMS[S.team].color : S.tool === 'erase' ? '#ff5a48' : '#fff3d6');
    uiT += dt; if (uiT > 0.12) {
      uiT = 0; ui.tick();
      const c = battle.stats.count, liv = [0, 1, 2, 3].filter((i) => c[i] > 0);
      if (liv.length >= 2) {
        if (!A.engaged) { A.engaged = true; A.start = performance.now(); }
        if (A.won) { A.won = false; ui.banner(''); }
        armT = 0;
      } else if (A.live && battle.fighting && A.engaged && !A.won && liv.length <= 1) {
        armT += 0.12;
        if (armT > 1.1) {
          A.won = true; armT = 0; const w = liv[0];
          ui.banner(w === undefined ? 'Nobody is left' : (battle.stats.undead[w] > c[w] * 0.5 ? 'The undead inherit the valley' : TEAMS[w].name + ' holds the field'), w === undefined ? '' : `${c[w].toLocaleString()} still standing after ${Math.round((performance.now() - A.start) / 1000)} seconds`);
          if (S.speed < 1) A.speed(1);
        }
      } else {
        armT = 0;
      }
    }
    let heat = 0; for (let i = 0; i < 1024; i += 1) heat += battle.heat[i]; audio.update(camera, rig, heat, battle.paused || !battle.fighting);
    cpu += (performance.now() - now - cpu) * 0.05; pipe.render();
  };
  window.BM = { S, A, battle, rig, sky, world, crowd, renderer, ui, terrain, props, fx, get cpu() { return cpu; }, get ema() { return ema; }, backend, get level() { return level; }, frame, frames: () => frames, ground };
  await say('Lighting the sky'); renderer.setAnimationLoop(frame); const wait = () => (frames > 4 && battle.cur ? ($('#boot').classList.add('gone'), setTimeout(() => $('#boot')?.remove(), 1300), ui.hint('Click to drop 1 unit, hold to stream troops, scroll to zoom. Battle is live.', 4.5), window.READY = true) : setTimeout(wait, 50)); wait();
}

async function makePortraits(renderer, crowd, scene) {
  const N = 256, rt = new THREE.RenderTarget(N, N, { samples: 4, type: THREE.UnsignedByteType, colorSpace: THREE.NoColorSpace }), s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 100), out = []; s.environment = scene.environment; s.environmentIntensity = 0.9; s.add(new THREE.HemisphereLight('#dfeaff', '#8d7f66', 1.5)); const L = new THREE.DirectionalLight('#fff1dc', 3.0); L.position.set(3, 5, 5); s.add(L); const L2 = new THREE.DirectionalLight('#bcd4ff', 1.65); L2.position.set(-4, 3, -4); s.add(L2); s.add(crowd.group);
  const bias = crowd.lodBias, tm = renderer.toneMapping, ca = new THREE.Color(); crowd.lodBias = 1e-4; renderer.toneMapping = THREE.NoToneMapping; renderer.getClearColor(ca); const al = renderer.getClearAlpha(); renderer.setClearColor('#000', 0);
  const view = { 0: [0, 0.95, 2.25, 0.5], 1: [4, 0.95, 2.3, 0.9], 2: [0, 1.35, 3.9, 1.0], 3: [0, 2.5, 7.6, 0.8], 4: [1, 0.22, 1.15, 0.9], 5: [0, 0.5, 2.9, 0.55], 6: [0, 0.62, 1.9, 1.0], 7: [0, 0.88, 2.5, 0.7], 8: [0, 4.7, 11, 0.5], 9: [1, 0.95, 2.3, 0.75], 10: [10, 3.0, 17, 0.62], 11: [0, 1.05, 2.7, 0.5] };
  for (let t = 0; t < 12; t++) { const [clip, h, size, yaw] = view[t], d = size / 2 / Math.tan(12 * Math.PI / 180); cam.position.set(0, h + d * 0.14, d); cam.lookAt(0, h, 0); cam.updateMatrixWorld(); crowd.begin(cam); crowd.add(t, 0, 0, 0, yaw, rowOf(t, clip) + (t === 1 ? 11 : t === 10 ? 3.6 : 3), 0, 1, 1, 0, 0, 0, 0.6, 0, 0, 0, 0); crowd.end(); renderer.setRenderTarget(rt); renderer.render(s, cam); const px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, N, N); const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), flip = !renderer.backend.isWebGPUBackend; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = ((flip ? N - 1 - y : y) * N + x) * 4, b = (y * N + x) * 4, al2 = px[a + 3] / 255; for (let k = 0; k < 3; k++) im.data[b + k] = 255 * Math.pow(al2 ? Math.min(1, px[a + k] / 255 / al2) : 0, 1 / 2.2); im.data[b + 3] = px[a + 3]; } g.putImageData(im, 0, 0); out.push(c); }
  renderer.setRenderTarget(null); renderer.setClearColor(ca, al); renderer.toneMapping = tm; crowd.lodBias = bias; scene.add(crowd.group); rt.dispose(); return out;
}

boot().catch((e) => { console.error(e); $('#bootmsg').textContent = 'This browser could not start WebGPU or WebGL 2. ' + (e.message || e); });
