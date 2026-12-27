import '@fontsource/marcellus/400.css';
import './ui/style.css';
import * as THREE from 'three/webgpu';
import { dot, float, fract, max, mix, pass, pow, rtt, saturate, sin, smoothstep, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { World, HALF } from './shared/world.js';
import { EV, FACTION_MAX, FLAG, TEAMS, UNITS, T, USTRIDE, factionInfo } from './shared/units.js';
import { clamp } from './shared/noise.js';
import { Crowd } from './render/crowd.js';
import { makePortraits } from './render/portraits.js';
import { Sky, noiseTexture } from './render/sky.js';
import { Terrain } from './render/terrain.js';
import { Props } from './render/props.js';
import { Fx } from './render/fx.js';
import { Battle } from './battle.js';
import { Rig } from './camera.js';
import { Audio } from './audio.js';
import { SCENARIOS } from './scenarios.js';
import { buildUI } from './ui/ui.js';
import { createOverlays, renderSparklineSvg } from './ui/overlays.js';
import { listSaves, saveBattle, loadSave, deleteSave, encodeBattleHash, decodeBattleHash } from './storage.js';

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

  let q = QUALITY[2], auto = true, level = 2, overlays = null;
  const applyQuality = (i, manual) => {
    level = i; q = QUALITY[i]; if (manual !== undefined) auto = !manual;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.dpr));
    const S = sky.light.shadow;
    if (S.mapSize.x !== q.shadow) { S.mapSize.set(q.shadow, q.shadow); S.map?.dispose(); S.map = null; S.camera.right = 0; }
    crowd.lodBias = q.lod; fx.quality = q.fx; props.dirty = true; compose();
  };
  const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 58 : 44; camera.updateProjectionMatrix(); overlays?.resize?.(); }; addEventListener('resize', resize);
  applyQuality(params.has('q') ? +params.get('q') : 2, params.has('q')); resize();

  // ---- portraits, rendered from the real models with full PBR IBL ----
  sky.update(0, 0, new THREE.Vector3(), 60); crowd.sun.value.copy(sky.u.dir.value); crowd.sunCol.value.copy(sky.u.sun.value);
  await say('Painting portraits'); const portraits = await makePortraits(renderer, crowd, scene).catch((e) => { console.warn('portraits', e); return []; });

  // ---- tools & click-1 / hold-stream troop dropping (zoom-only camera, no drag) ----
  const S = { tool: 'unit', type: T.LEGION, team: 0, ffa: true, r: 9, density: 3, edit: 'raise', stroke: 1, strokes: [], speed: 1 };
  const activeFaction = () => (S.ffa ? S.type : S.team);
  let en = 1, hover = null, down = null, hold = null, lastDab = null, levelH = 0, acc = 0, lineStart = null, lineEnd = null;
  let history = [], histT = 0, mapDirty = false;
  const { lineGroup, updateLinePreview } = makeLinePreview(scene, world);
  const rallyFlags = makeRallyFlags(scene);
  const clearRallies = () => {
    for (const f of rallyFlags) {
      if (f.pos) battle.cmd({ c: 'rally', team: f.idx, clear: true });
      f.pos = null; f.group.visible = false;
    }
  };
  const ray = new THREE.Raycaster(), nd = new THREE.Vector2(), gapOf = () => [2.2, 1.55, 1.15, 1, 0.86][S.density - 1] ?? 1;
  const ground = (cx, cy) => {
    nd.set(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2); ray.setFromCamera(nd, camera); const o = ray.ray.origin, d = ray.ray.direction; let t = 0, pt = 0;
    for (let i = 0; i < 260; i++) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, h = Math.max(world.ground(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF)), -0.1); if (y < h) { let a = pt, b = t; for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (o.y + d.y * m < Math.max(world.ground(clamp(o.x + d.x * m, -HALF, HALF), clamp(o.z + d.z * m, -HALF, HALF)), -0.1)) b = m; else a = m; } return { x: o.x + d.x * b, z: o.z + d.z * b }; } pt = t; t += Math.max(0.25, (y - h) * 0.45); if (t > 1500) break; } return null;
  };
  const dropUnits = (x, z, n, r, exact, seq) => {
    battle.cmd({ c: 'drop', x, z, r, type: S.type, team: activeFaction(), gap: gapOf(), stroke: S.stroke, n, exact, seq });
  };
  const dab = (p, first) => {
    if (S.tool === 'erase') battle.cmd({ c: 'erase', x: p.x, z: p.z, r: S.r });
    else if (S.tool === 'land') {
      if (S.edit === 'meteor' || S.edit === 'bolt') { if (first) battle.cmd({ c: S.edit, x: p.x, z: p.z }); return; }
      const e = { k: S.edit, x: p.x, z: p.z, r: S.r, s: 1, n: en++, h: levelH }; world.edit(e); battle.cmd({ c: 'edit', e });
      if (['raise', 'lower', 'level', 'river'].includes(e.k)) { terrain.refreshAt(p.x, p.z, S.r); props.dirty = true; mapDirty = true; } if (e.k === 'forest' || e.k === 'rocks' || e.k === 'clear' || e.k === 'lava') { props.dirty = true; mapDirty = true; } if (['lava', 'snow', 'clear'].includes(e.k)) { fx.maskDirty = true; mapDirty = true; }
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
      hold = null; lineStart = lineEnd = null; lineGroup.visible = false; down = { m: 'pinch' };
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
    } else if (S.tool === 'line') {
      lineStart = p; lineEnd = p;
      updateLinePreview(lineStart, lineEnd, S, gapOf());
    } else if (S.tool === 'rally') {
      const fac = activeFaction(), info = factionInfo(fac, S.ffa), f = rallyFlags[fac];
      if (f.pos && Math.hypot(p.x - f.pos.x, p.z - f.pos.z) < 5) {
        f.pos = null; f.group.visible = false;
        battle.cmd({ c: 'rally', team: fac, clear: true });
        ui.hint(`${info.name} rally banner removed.`, 3);
      } else {
        f.setColor(info.color);
        f.pos = { x: p.x, z: p.z };
        f.group.position.set(p.x, world.ground(p.x, p.z), p.z);
        f.group.visible = true;
        battle.cmd({ c: 'rally', team: fac, x: p.x, z: p.z });
        ui.hint(`${info.name} rally banner planted. Click Rally again or Clear to remove.`, 3.5);
      }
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
        else if (S.tool === 'line') { if (lineStart) { lineEnd = p; updateLinePreview(lineStart, lineEnd, S, gapOf()); } }
        else if (S.tool !== 'rally') stroke(p);
      }
    }
  });
  const finishPointer = (e, commit) => {
    if (ptr.delete(e.pointerId) && ptr.size === 0) {
      if (commit && down?.m === 'tool' && S.tool === 'line' && lineStart && lineEnd) {
        const dist = Math.hypot(lineEnd.x - lineStart.x, lineEnd.z - lineStart.z);
        S.strokes.push(S.stroke);
        if (dist < 1.5) {
          dropUnits(lineStart.x, lineStart.z, 1, Math.max(2, S.r), true, 0);
        } else {
          const rows = Math.max(1, Math.min(5, Math.round(S.r / 5)));
          battle.cmd({ c: 'line', x0: lineStart.x, z0: lineStart.z, x1: lineEnd.x, z1: lineEnd.z, type: S.type, team: activeFaction(), gap: gapOf(), stroke: S.stroke, rows });
        }
      }
      lineStart = lineEnd = null; lineGroup.visible = false;
      down = null; hold = null; lastDab = null; pinch = null;
    }
  };
  el.addEventListener('pointerup', (e) => finishPointer(e, true));
  el.addEventListener('pointercancel', (e) => finishPointer(e, false));
  el.addEventListener('pointerleave', (e) => { if (!down && e.pointerType === 'mouse') hover = null; });
  el.addEventListener('wheel', (e) => { e.preventDefault(); const p = ground(e.clientX, e.clientY), k = e.deltaMode ? 24 : 1; rig.zoom(Math.exp(clamp(e.deltaY * k, -220, 220) * (e.ctrlKey ? 0.008 : 0.0016)), p); }, { passive: false });

  const undo = () => { const s = S.strokes.pop(); if (s) battle.cmd({ c: 'undo', stroke: s }); };
  const resetEnv = () => {
    for (const i of props.burn.keys()) world.treeOn[i] = 1;
    props.burn.clear(); props.clearTopples?.(); props.restoreLandmarks?.(); props.dirty = true;
    for (let i = 0; i < world.mask.length; i += 4) world.mask[i] = world.mask[i + 1] = 0;
    world.blood.fill(0);
    fx.maskDirty = true;
    terrain.bloodChanged?.();
    terrain.clearEffects?.();
    clearRallies();
    lineStart = lineEnd = null; lineGroup.visible = false;
    history = []; histT = 0;
    ui.banner(''); ui.seen = [];
    overlays?.rebuildMap?.();
  };
  const snapshotBattle = () => {
    const units = [];
    if (battle.cur) {
      const U = battle.cur.U;
      for (let i = 0, o = 0; i < battle.cur.hi; i++, o += USTRIDE) {
        const type = U[o + 6];
        if (type < 0 || (U[o + 8] & FLAG.DEAD)) continue;
        units.push([type | 0, U[o + 7] | 0, Math.round(U[o] * 10) / 10, Math.round(U[o + 2] * 10) / 10, Math.round(U[o + 3] * 100) / 100]);
      }
    }
    const nFac = S.ffa ? FACTION_MAX : TEAMS.length;
    const rallies = Array(nFac).fill(null);
    const sr = battle.stats?.rallies;
    for (let tm = 0; tm < nFac; tm++) {
      const fp = rallyFlags[tm]?.pos;
      const rx = fp ? fp.x : sr ? sr[tm * 2] : NaN;
      const rz = fp ? fp.z : sr ? sr[tm * 2 + 1] : NaN;
      if (Number.isFinite(rx) && Number.isFinite(rz)) rallies[tm] = [Math.round(rx * 10) / 10, Math.round(rz * 10) / 10];
    }
    return { seed: world.seed, time: sky.name, ffa: S.ffa, units, rallies };
  };
  const restoreRallies = (rallies, ffa = S.ffa) => {
    for (const f of rallyFlags) { f.pos = null; f.group.visible = false; }
    if (!rallies) return;
    const apply = (tm, x, z) => {
      if (tm < 0 || tm >= FACTION_MAX || !Number.isFinite(x) || !Number.isFinite(z)) return;
      const f = rallyFlags[tm];
      f.setColor(factionInfo(tm, ffa).color);
      f.pos = { x, z };
      f.group.position.set(x, world.ground(x, z), z);
      f.group.visible = true;
    };
    if ((rallies.length === 8 || rallies.length === FACTION_MAX * 2) && (rallies[0] === null || rallies[0] === undefined || typeof rallies[0] === 'number')) {
      const nR = Math.min(FACTION_MAX, rallies.length >> 1);
      for (let tm = 0; tm < nR; tm++) apply(tm, rallies[tm * 2], rallies[tm * 2 + 1]);
    } else if (Array.isArray(rallies)) {
      for (let i = 0; i < rallies.length; i++) {
        const r = rallies[i];
        if (Array.isArray(r)) {
          if (r.length >= 3) apply(r[0] | 0, r[1], r[2]);
          else if (r.length === 2) apply(i, r[0], r[1]);
        } else if (r && typeof r === 'object') {
          apply(r.team ?? i, r.x, r.z);
        }
      }
    }
  };
  const loadBattleRecord = (rec, snap = false) => {
    if (!rec || !Array.isArray(rec.units)) return false;
    S.strokes.length = 0;
    resetEnv();
    const nextFfa = !!rec.ffa;
    S.ffa = nextFfa;
    battle.cmd({ c: 'mode', ffa: nextFfa });
    if (rec.seed !== undefined && rec.seed !== world.seed) {
      world.generate(rec.seed);
      battle.cmd({ c: 'world', seed: rec.seed });
      terrain.rebuild();
      terrain.roadsChanged?.();
      props.burn.clear();
      props.buildBridge();
      props.buildLandmarks?.();
      props.dirty = true;
    }
    if (rec.time && ['Dawn', 'Noon', 'Dusk', 'Night'].includes(rec.time) && sky.name !== rec.time) {
      sky.set(rec.time, snap);
    }
    battle.cmd({ c: 'load', units: rec.units, rallies: rec.rallies, ffa: nextFfa });
    restoreRallies(rec.rallies, nextFfa);
    for (const f of rallyFlags) {
      if (f.pos) battle.cmd({ c: 'rally', team: f.idx, x: f.pos.x, z: f.pos.z });
    }
    battle.cmd({ c: 'fight' });
    A.live = true; A.won = false; A.engaged = false; A.start = performance.now();
    battle.paused = false;
    overlays?.rebuildMap?.();
    if (rec.units.length > 0) {
      let sx = 0, sz = 0;
      for (const u of rec.units) { sx += u[2]; sz += u[3]; }
      const cx = sx / rec.units.length, cz = sz / rec.units.length;
      let maxR = 0;
      for (const u of rec.units) { const r = Math.hypot(u[2] - cx, u[3] - cz); if (r > maxR) maxR = r; }
      const dist = clamp(maxR * 1.75 + 48, 72, 220) * (innerWidth < innerHeight ? 1.25 : 1);
      rig.set({ x: cx, z: cz, dist }, snap);
    }
    ui.sync();
    return true;
  };
  const A = {
    live: true, engaged: false, won: false, start: performance.now(),
    setMode(ffa, silent = false) {
      const next = !!ffa;
      if (S.ffa === next && battle.ffa === next) { ui.sync(); return; }
      S.ffa = next;
      clearRallies();
      battle.cmd({ c: 'mode', ffa: next });
      A.won = false; A.engaged = false; history = []; histT = 0; ui.seen = []; ui.banner('');
      ui.sync();
      if (!silent) ui.hint(next ? 'Free-for-All: each troop type fights every other troop type automatically.' : 'Teams mode: pick Red, Blue, Gold, or Purple (keys 1–4) for custom alliances.', 4.5);
    },
    pause() { battle.paused = !battle.paused; audio.start(); ui.sync(); },
    speed(v) { S.speed = v; battle.speed = v; battle.paused = false; ui.sync(); },
    reset() { battle.cmd({ c: 'reset' }); battle.cmd({ c: 'fight' }); A.live = true; A.won = false; A.engaged = false; A.start = performance.now(); resetEnv(); battle.paused = false; ui.hint('Armies restored — battle is live!', 3); ui.sync(); },
    clear() { battle.cmd({ c: 'clear' }); battle.cmd({ c: 'fight' }); A.live = true; A.won = false; A.engaged = false; A.start = performance.now(); S.strokes.length = 0; resetEnv(); battle.paused = false; ui.sync(); },
    undo, sound: () => audio.toggle(), quality(i) { i < 0 ? (auto = true) : applyQuality(i, true); ui.sync(); },
    scenario(s, snap) { S.ffa = false; battle.cmd({ c: 'mode', ffa: false }); battle.cmd({ c: 'clear' }); S.strokes.length = 0; resetEnv(); for (const [type, team, x, d, r, gap] of s.army) { S.stroke++; battle.cmd({ c: 'paint', type, team, x, z: world.riverZ(x) + d, r, gap, stroke: S.stroke, first: true }); } battle.cmd({ c: 'fight' }); A.live = true; A.won = false; A.engaged = false; A.start = performance.now(); battle.paused = false; if (sky.name !== s.time) sky.set(s.time, snap); const c = { ...s.cam, z: s.cam.z + world.riverZ(s.cam.x) }; rig.soft = 2.4; setTimeout(() => { rig.soft = 9; }, 2600); if (innerWidth < innerHeight) c.dist *= 1.32; rig.set(c, snap); ui.sync(); },
    newWorld() { const sd = (Math.random() * 1e6) | 0; battle.cmd({ c: 'clear' }); S.strokes.length = 0; resetEnv(); world.generate(sd); battle.cmd({ c: 'world', seed: sd }); battle.cmd({ c: 'mode', ffa: S.ffa }); battle.cmd({ c: 'fight' }); A.live = true; A.won = false; A.engaged = false; A.start = performance.now(); battle.paused = false; terrain.rebuild(); terrain.roadsChanged?.(); props.burn.clear(); props.buildBridge(); props.buildLandmarks?.(); props.restoreLandmarks?.(); props.dirty = true; overlays?.rebuildMap?.(); ui.hint('New valley, seed ' + sd + '. Click or hold to drop troops!', 4); ui.sync(); },
    listSaves: () => listSaves(),
    saveBattle() {
      const snap = snapshotBattle();
      const c = battle.stats.count || [], nFac = S.ffa ? FACTION_MAX : TEAMS.length;
      let total = 0; const active = [];
      for (let i = 0; i < nFac; i++) { const n = c[i] || 0; total += n; if (n > 0) active.push(factionInfo(i, S.ffa).name); }
      const label = active.length >= 2
        ? `${active.slice(0, 2).join(' vs ')}${active.length > 2 ? ` +${active.length - 2}` : ''} (${total.toLocaleString()})`
        : total > 0 ? `${active[0] || 'Battle'} (${total.toLocaleString()})` : `Valley seed ${world.seed}`;
      saveBattle(label, snap);
      ui.renderSaves?.();
      ui.hint('Battle saved.', 3);
    },
    loadSaved(id) {
      const rec = loadSave(id);
      if (!rec || !loadBattleRecord(rec, false)) { ui.hint('Saved battle could not be loaded.', 3); return; }
      ui.hint(`Loaded "${rec.name || rec.label || 'saved battle'}" — battle is live!`, 3.5);
    },
    deleteSaved(id) {
      deleteSave(id);
      ui.renderSaves?.();
      ui.hint('Saved battle deleted.', 2.5);
    },
    shareBattle() {
      const rawHash = encodeBattleHash(snapshotBattle());
      if (!rawHash) { ui.hint('Could not encode battle link.', 3); return; }
      const hash = rawHash.startsWith('#') ? rawHash : '#battle=' + rawHash;
      try { window.history.replaceState(null, '', hash); } catch { location.hash = hash; }
      navigator.clipboard?.writeText?.(location.href).catch(() => {});
      ui.hint('Share link copied to URL.', 3.5);
    },
    stats: () => ({ backend, level: q.name, auto, level_i: level }),
  };
  const ui = buildUI({ S, A, battle, portraits, SCENARIOS, QUALITY });
  const uiEl = $('#ui');
  overlays = createOverlays({ uiRoot: uiEl, world, camera, rig, battle, onFocus: (x, z) => rig.focus(x, z) });
  overlays?.resize?.();
  battle.onEvent = (t, E, o) => {
    audio.event(t, E, o);
    const dx = E[o + 1] - camera.position.x, dy = E[o + 2] - camera.position.y, dz = E[o + 3] - camera.position.z;
    const d = Math.hypot(dx, dy * 0.5, dz);
    if (t === EV.BLAST) {
      terrain.addShockwave?.(E[o + 1], E[o + 3], E[o + 4], E[o + 5] === 3 ? 2.2 : 1.0);
      if (E[o + 5] === 3) mapDirty = true;
      if (E[o + 5] !== 4) {
        const kindMul = E[o + 5] === 3 ? 1.6 : E[o + 5] === 0 ? 1.1 : 0.85;
        rig.shake = Math.min(1.35, rig.shake + E[o + 4] * 0.55 * kindMul / (10 + d));
      }
    } else if (t === EV.FIRE) {
      terrain.addShockwave?.(E[o + 1] + E[o + 4] * 0.7, E[o + 3] + E[o + 6] * 0.7, 5.0, 0.7);
      rig.shake = Math.min(1.2, rig.shake + 0.55 / (14 + d));
    } else if (t === EV.TREE_FALL) {
      rig.shake = Math.min(1.0, rig.shake + 0.25 / (10 + d));
    } else if (t === EV.BOLT && E[o + 7] === 1) {
      rig.shake = Math.min(1.35, rig.shake + 4.5 / (14 + d));
    } else if (t === EV.SWING && (E[o + 4] === T.GIANT || E[o + 4] === T.ELEPHANT || E[o + 4] === T.DRAGON)) {
      rig.shake = Math.min(1.0, rig.shake + (E[o + 4] === T.GIANT ? 1.4 : 0.9) / (12 + d));
    } else if (t === EV.DEATH && (E[o + 4] === T.GIANT || E[o + 4] === T.ELEPHANT || E[o + 4] === T.DRAGON)) {
      rig.shake = Math.min(1.2, rig.shake + 2.2 / (12 + d));
    } else if (t === EV.LANDMARK) {
      if (E[o + 5] <= 0) {
        rig.shake = Math.min(1.1, rig.shake + 1.6 / (14 + d));
        terrain.addShockwave?.(E[o + 1], E[o + 3], 7.5, 1.3);
        overlays?.rebuildMap?.();
      }
    }
  };

  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return; const k = e.key.toLowerCase(); if (e.ctrlKey || e.metaKey) { if (k === 'z') { e.preventDefault(); undo(); } return; }
    if (e.repeat) { if (k === '[' || k === ']') ui.brush(k === '[' ? -1 : 1); return; }
    if (k === ' ') { e.preventDefault(); if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); A.pause(); } else if (k === '[' || k === ']') ui.brush(k === '[' ? -1 : 1); else if (k >= '1' && k <= '4') { if (S.ffa) A.setMode(false, true); S.team = +k - 1; ui.sync(); } else if (k === 'l') ui.pick('line'); else if (k === 'r') ui.pick('rally'); else if (k === 'x') ui.pick('erase'); else if (k === 'u') uiEl.classList.toggle('off'); else if (k === 'escape') { ui.closeMenus(); uiEl.classList.remove('off'); } else if (k === 'backspace') A.reset(); else if (k === ',' || k === '.') { const L = [0.1, 0.4, 1, 2, 4], i = clamp(L.indexOf(S.speed) + (k === '.' ? 1 : -1), 0, 4); A.speed(L[i]); }
  });

  let loadedFromHash = false;
  if (location.hash.startsWith('#battle=')) {
    try {
      const shared = decodeBattleHash(location.hash);
      if (shared && Array.isArray(shared.units)) {
        loadedFromHash = loadBattleRecord(shared, true);
        if (loadedFromHash) ui.hint('Loaded shared battle — battle is live!', 4.5);
      }
    } catch (e) { console.warn('decodeBattleHash', e); }
  }
  if (!loadedFromHash) {
    if (params.has('s')) {
      A.scenario(SCENARIOS[+params.get('s')] || SCENARIOS[0], true);
    } else {
      S.ffa = true;
      battle.cmd({ c: 'mode', ffa: true });
      A.clear();
      const baseCam = SCENARIOS[0].cam;
      const c = { ...baseCam, z: baseCam.z + world.riverZ(baseCam.x) };
      if (innerWidth < innerHeight) c.dist *= 1.32;
      rig.set(c, true);
    }
  }
  if (params.has('time')) sky.set(params.get('time'), true);
  if (params.has('cam')) { const [x, z, yaw, pitch, dist] = params.get('cam').split(',').map(Number); rig.set({ x, z, yaw, pitch, dist }, true); }

  // ---- frame loop ----
  let last = performance.now(), t = 0, slow = 0, fast = 0, maskT = 0, heatT = 0, uiT = 0, frames = 0, ema = 16, cpu = 0, armT = 0;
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
    terrain.update(t, camera, rig.target, q, dt); props.update(camera, dt, q); battle.draw(camera, dt); fx.ambient(dt, camera, sky, fx.fireHeat || 0);
    animateRallyFlags(rallyFlags, world, t);
    heatT += dt; if (heatT > 0.16) { heatT = 0; terrain.updateHeat?.(battle.heat); }
    maskT += dt; if (maskT > 0.18) { maskT = 0; if (fx.maskDirty) { fx.maskDirty = false; terrain.maskChanged(); } if (battle.bloodDirty) { battle.bloodDirty = false; terrain.bloodChanged?.(); } if (mapDirty) { mapDirty = false; overlays?.rebuildMap?.(); } }
    let hv = hover; if (hover && hover.sx !== undefined) hv = ground(hover.sx, hover.sy);
    const show = hv && (!down || down.m === 'tool') && !(S.tool === 'line' && lineGroup.visible);
    const unitMarkerR = hold && hold.t >= HOLD_DELAY
      ? Math.min(S.r * 1.25, Math.max(1.4, 2.2 + (hold.t - HOLD_DELAY) * 4.2))
      : Math.max(0.9, UNITS[S.type].r * 2.1);
    const ringR = S.tool === 'unit' || S.tool === 'line' ? unitMarkerR : S.tool === 'rally' ? 3.2 : S.tool === 'land' && S.edit === 'meteor' ? 12 : S.tool === 'land' && S.edit === 'bolt' ? 4 : S.r;
    terrain.brush.value.set(hv?.x || 0, hv?.z || 0, ringR, show ? 1 : 0);
    const curFac = activeFaction();
    const nearRally = S.tool === 'rally' && hv && rallyFlags[curFac].pos && Math.hypot(hv.x - rallyFlags[curFac].pos.x, hv.z - rallyFlags[curFac].pos.z) < 5;
    terrain.brushCol.value.set(nearRally ? '#fff3d6' : S.tool === 'unit' || S.tool === 'line' || S.tool === 'rally' ? factionInfo(curFac, S.ffa).color : S.tool === 'erase' ? '#ff5a48' : '#fff3d6');
    overlays?.tick?.(hv, uiEl.classList.contains('off'));
    const snapCounts = () => {
      const c = battle.stats.count, nFac = battle.ffa ? FACTION_MAX : TEAMS.length, arr = new Array(nFac);
      for (let i = 0; i < nFac; i++) arr[i] = c[i] || 0;
      return arr;
    };
    if (A.live && !battle.paused && A.engaged && !A.won) {
      histT += dt;
      if (histT >= 0.8) {
        histT = 0;
        history.push({ t: battle.time, c: snapCounts() });
        if (history.length > 120) history = history.filter((_, i) => i % 2 === 0);
      }
    }
    uiT += dt; if (uiT > 0.12) {
      uiT = 0; ui.tick();
      const c = battle.stats.count, nFac = battle.ffa ? FACTION_MAX : TEAMS.length, liv = [];
      for (let i = 0; i < nFac; i++) if ((c[i] || 0) > 0) liv.push(i);
      if (liv.length >= 2) {
        if (!A.engaged) { A.engaged = true; A.start = performance.now(); history = [{ t: battle.time, c: snapCounts() }]; histT = 0; }
        if (A.won) { A.won = false; ui.banner(''); }
        armT = 0;
      } else if (A.live && battle.fighting && A.engaged && !A.won && liv.length <= 1) {
        armT += 0.12;
        if (armT > 1.1) {
          A.won = true; armT = 0; const w = liv[0];
          const secs = Math.max(1, Math.round((performance.now() - A.start) / 1000));
          history.push({ t: battle.time, c: snapCounts() });
          audio.victory?.();
          const wName = w === undefined ? '' : factionInfo(w, battle.ffa).name;
          ui.banner(
            w === undefined ? 'Nobody is left' : (battle.stats.undead[w] > c[w] * 0.5 && !(battle.ffa && w === T.ZOMBIE) ? 'The undead inherit the valley' : wName + (battle.ffa ? ' hold the field' : ' holds the field')),
            w === undefined ? `Mutual annihilation after ${formatDuration(secs)}` : `${c[w].toLocaleString()} still standing after ${formatDuration(secs)}`,
            buildSummaryHtml(battle.stats, ui.seen, w, secs, history, battle.ffa)
          );
          if (S.speed < 1) A.speed(1);
        }
      } else {
        armT = 0;
      }
    }
    let heat = 0; for (let i = 0; i < 1024; i += 1) heat += battle.heat[i]; audio.update(camera, rig, heat, battle.paused || !battle.fighting, fx.fireHeat || 0);
    cpu += (performance.now() - now - cpu) * 0.05; pipe.render();
  };
  window.BM = { S, A, battle, rig, sky, world, crowd, renderer, ui, overlays, terrain, props, fx, get cpu() { return cpu; }, get ema() { return ema; }, backend, get level() { return level; }, frame, frames: () => frames, ground };
  const startEmpty = !loadedFromHash && !params.has('s');
  await say('Lighting the sky'); renderer.setAnimationLoop(frame); const wait = () => (frames > 4 && battle.cur ? ($('#boot').classList.add('gone'), setTimeout(() => $('#boot')?.remove(), 1300), ui.hint(startEmpty ? 'Free-for-All — drop any troops and different types fight automatically! Toggle Teams for colored alliances.' : 'Click to drop 1 unit, hold to stream troops, L for battle line, R for rally banner.', 6), window.READY = true) : setTimeout(wait, 50)); wait();
}

function formatDuration(secs) {
  return secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${secs % 60}s`;
}

function buildSummaryHtml(st, seen, winner, secs, history, ffa = false) {
  const nFac = ffa ? FACTION_MAX : TEAMS.length;
  const c = st.count || [], kills = st.kills || [], kbt = st.killsByType;
  const sum = (v) => (typeof v === 'number' ? v : v ? [...v].reduce((a, b) => a + b, 0) : 0);
  let mvpIdx = -1, mvpTeam = -1, mvpKills = 0;
  if (kbt) {
    if (kbt.length >= nFac * UNITS.length) {
      for (let f = 0; f < nFac; f++) for (let t = 0; t < UNITS.length; t++) {
        const k = kbt[f * UNITS.length + t] || 0;
        if (k > mvpKills) { mvpKills = k; mvpIdx = t; mvpTeam = f; }
      }
    } else {
      for (let t = 0; t < UNITS.length; t++) if ((kbt[t] || 0) > mvpKills) { mvpKills = kbt[t]; mvpIdx = t; }
    }
  }
  const mvpLabel = mvpIdx >= 0
    ? (ffa
      ? `${mvpTeam >= 0 && mvpTeam !== mvpIdx ? `${factionInfo(mvpTeam, true).name} ` : ''}${UNITS[mvpIdx].plural} (${mvpKills.toLocaleString()})`
      : `${mvpTeam >= 0 ? TEAMS[mvpTeam].name + ' ' : ''}${UNITS[mvpIdx].plural} (${mvpKills.toLocaleString()})`)
    : '—';
  const survivors = winner !== undefined ? (c[winner] || 0).toLocaleString() : '0';
  const facs = [];
  for (let i = 0; i < nFac; i++) if ((kills[i] || 0) > 0 || (c[i] || 0) > 0 || seen?.[i]) facs.push(i);
  const facHtml = facs.map((i) => { const info = factionInfo(i, ffa); return `<span class="sum-fac" style="--c:${info.color}"><i></i>${info.name}: <b>${(kills[i] || 0).toLocaleString()}</b></span>`; }).join('');
  const sparkHtml = typeof renderSparklineSvg === 'function' ? renderSparklineSvg(history || [], ffa) : '';
  const fireKills = sum(st.fireKills).toLocaleString(), blastKills = sum(st.blastKills).toLocaleString();
  return `<div class="sum-grid">
    <div class="sum-stat"><label>Duration</label><strong>${formatDuration(secs)}</strong></div>
    <div class="sum-stat"><label>Survivors</label><strong>${survivors}</strong></div>
    <div class="sum-stat" style="grid-column:1/-1"><label>MVP Unit</label><strong>${mvpLabel}</strong></div>
  </div>
  ${facHtml ? `<div class="sum-kills">${facHtml}</div>` : ''}
  ${sparkHtml}
  <div class="sum-meta"><span>Fire casualties: <b>${fireKills}</b></span><span>Blast casualties: <b>${blastKills}</b></span></div>`;
}

function makeLinePreview(scene, world) {
  const SEG = 28;
  const makeRibbon = (color, opacity) => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array((SEG + 1) * 2 * 3), idx = [];
    for (let i = 0; i < SEG; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return { mesh, pos, attr: geo.attributes.position, mat };
  };
  const band = makeRibbon('#e02b22', 0.36);
  const spine = makeRibbon('#fff7e0', 0.88);
  const lineGroup = new THREE.Group();
  lineGroup.name = 'linePreview';
  lineGroup.visible = false;
  lineGroup.add(band.mesh, spine.mesh);
  scene.add(lineGroup);

  const fillStrip = (strip, a, dx, dz, nx, nz, halfW, yOff) => {
    const P = strip.pos;
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG, cx = a.x + dx * u, cz = a.z + dz * u;
      const lx = clamp(cx - nx * halfW, -HALF, HALF), lz = clamp(cz - nz * halfW, -HALF, HALF);
      const rx = clamp(cx + nx * halfW, -HALF, HALF), rz = clamp(cz + nz * halfW, -HALF, HALF);
      const o = i * 6;
      P[o] = lx; P[o + 1] = world.ground(lx, lz) + yOff; P[o + 2] = lz;
      P[o + 3] = rx; P[o + 4] = world.ground(rx, rz) + yOff; P[o + 5] = rz;
    }
    strip.attr.needsUpdate = true;
  };

  const updateLinePreview = (a, b, S, gapMul) => {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    if (len < 0.25) { lineGroup.visible = false; return; }
    const nx = -dz / len, nz = dx / len;
    const rows = Math.max(1, Math.min(5, Math.round(S.r / 5)));
    const halfW = clamp(rows * UNITS[S.type].gap * gapMul * 0.5, 0.75, 14);
    band.mat.color.set(factionInfo(S.ffa ? S.type : S.team, S.ffa).color);
    fillStrip(band, a, dx, dz, nx, nz, halfW, 0.22);
    fillStrip(spine, a, dx, dz, nx, nz, 0.26, 0.28);
    lineGroup.visible = true;
  };
  return { lineGroup, updateLinePreview };
}

function makeRallyFlags(scene) {
  const baseGeo = new THREE.CylinderGeometry(0.18, 0.34, 0.65, 10);
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.085, 6.2, 8);
  const collarGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.16, 10);
  const tipGeo = new THREE.ConeGeometry(0.19, 0.68, 6);
  const barGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.72, 8);
  const ringGeo = new THREE.RingGeometry(0.85, 1.35, 24);
  ringGeo.rotateX(-Math.PI / 2);

  const ironMat = new THREE.MeshStandardMaterial({ color: '#4c4640', roughness: 0.46, metalness: 0.72 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#e8bc52', roughness: 0.28, metalness: 0.88 });

  const goldCol = new THREE.Color('#f4cb61');
  return Array.from({ length: FACTION_MAX }, (_, idx) => {
    const group = new THREE.Group();
    group.name = `rallyFlag_${idx}`;
    group.visible = false;

    const base = new THREE.Mesh(baseGeo, ironMat); base.position.y = -0.05;
    const pole = new THREE.Mesh(poleGeo, ironMat); pole.position.y = 2.9; pole.castShadow = true;
    const collar = new THREE.Mesh(collarGeo, goldMat); collar.position.y = 5.95;
    const tip = new THREE.Mesh(tipGeo, goldMat); tip.position.y = 6.32; tip.castShadow = true;
    const bar = new THREE.Mesh(barGeo, goldMat); bar.position.y = 5.56; bar.rotation.x = Math.PI / 2;

    const clothGeo = new THREE.PlaneGeometry(3.2, 1.55, 14, 4);
    const pos = clothGeo.attributes.position, uvA = clothGeo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);
    const trimMask = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const u = uvA.getX(i), v = uvA.getY(i);
      let x = pos.getX(i) + 1.66;
      const y = pos.getY(i) + 4.82;
      if (u > 0.76) {
        const notch = Math.max(0, 1 - Math.abs(v - 0.5) / 0.36);
        x -= notch * ((u - 0.76) / 0.24) * 0.62;
      }
      pos.setXYZ(i, x, y, 0);
      trimMask[i] = (Math.abs(v - 0.5) > 0.36 || u < 0.08) ? 1 : 0;
    }
    const colorAttr = new THREE.BufferAttribute(colors, 3);
    clothGeo.setAttribute('color', colorAttr);
    clothGeo.computeVertexNormals();
    const clothBase = new Float32Array(pos.array);
    const initCol = new THREE.Color((UNITS[idx] || TEAMS[0]).color);
    const clothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.14, emissive: initCol.clone(), emissiveIntensity: 0.24, side: THREE.DoubleSide });
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.castShadow = true;

    const ringMat = new THREE.MeshBasicMaterial({ color: initCol.clone(), transparent: true, opacity: 0.68, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.14;

    const setColor = (hex) => {
      const tc = new THREE.Color(hex);
      for (let i = 0; i < pos.count; i++) {
        const c = trimMask[i] ? goldCol : tc;
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      }
      colorAttr.needsUpdate = true;
      clothMat.emissive.copy(tc);
      ringMat.color.copy(tc);
    };
    setColor(initCol);

    group.add(base, pole, collar, tip, bar, cloth, ring);
    scene.add(group);
    return { group, cloth, clothBase, idx, pos: null, setColor };
  });
}

function animateRallyFlags(flags, world, t) {
  for (const f of flags) {
    if (!f.group.visible || !f.pos) continue;
    f.group.position.y = world.ground(f.pos.x, f.pos.z);
    const pos = f.cloth.geometry.attributes.position, base = f.clothBase;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3], by = base[i * 3 + 1];
      const u = clamp((bx - 0.06) / 3.2, 0, 1);
      const w1 = Math.sin(t * 6.0 - u * 5.2 + f.idx * 1.7) * 0.24;
      const w2 = Math.sin(t * 9.6 - u * 8.4 + f.idx * 0.9) * 0.07;
      const lift = Math.cos(t * 4.4 - u * 3.6 + f.idx) * 0.07;
      pos.setXYZ(i, bx, by + lift * u, (w1 + w2) * u * u);
    }
    pos.needsUpdate = true;
    f.cloth.geometry.computeVertexNormals();
  }
}

boot().catch((e) => { console.error(e); $('#bootmsg').textContent = 'This browser could not start WebGPU or WebGL 2. ' + (e.message || e); });
