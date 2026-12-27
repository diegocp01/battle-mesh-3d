// Development page: /models.html?t=10&clip=3&n=6 lays out one unit across a clip. Without t it shows every unit.
import * as THREE from 'three/webgpu';
import { Crowd, FRAMES, rowOf } from '../render/crowd.js';
import { Sky, noiseTexture } from '../render/sky.js';
import { UNITS } from '../shared/units.js';
const q = new URLSearchParams(location.search), renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: !q.has('gpu') });
await renderer.init(); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.05; document.body.append(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#9db0c2'); const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 500);
const sky = new Sky(scene, renderer, noiseTexture()); sky.set('Noon', true); sky.update(0, 0, new THREE.Vector3(), 28); sky.mesh.visible = false; scene.fogNode = null;
scene.remove(sky.light, sky.light.target, sky.hemi);
scene.add(new THREE.HemisphereLight('#d4e5ff', '#72674e', 1.65)); const sun = new THREE.DirectionalLight('#fff2dc', 3.6); sun.position.set(8, 14, 10); sun.castShadow = true; sun.shadow.normalBias = 0.04; sun.shadow.bias = -0.0004; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30 }); scene.add(sun);
const fl = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#8a9170', roughness: 0.92 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; scene.add(fl);
const crowd = new Crowd(scene); crowd.sun.value.copy(sun.position).normalize();
const yaw = +(q.get('yaw') ?? 0.6), lod = +(q.get('lod') ?? 0); crowd.lodBias = lod === 0 ? 0.001 : lod === 1 ? 1 : 100; const team = +(q.get('team') ?? 0), und = +(q.get('und') ?? 0);
const showcase = [4, 5, 6, 0, 1, 14, 11, 9, 7, 2, 13, 12, 3, 8];
if (lod === 0) {
  if (q.has('t')) crowd.ensureLod0?.(+q.get('t'));
  else showcase.forEach((t) => crowd.ensureLod0?.(t));
}
console.log('tris', crowd.types.map((T, i) => UNITS[i].key + ':' + T.map((L) => L?.tris ?? 0).join('/')).join(' '));
const place = () => {
  crowd.begin(cam); crowd.lodBias = lod ? crowd.lodBias : 0.0001;
  if (q.has('t')) { const t = +q.get('t'), c = +(q.get('clip') ?? 0), n = +(q.get('n') ?? 6), gap = +(q.get('gap') ?? UNITS[t].r * 3 + 0.8); if (lod === 0) crowd.ensureLod0?.(t); for (let i = 0; i < n; i++) crowd.add(t, (i - (n - 1) / 2) * gap, 0, 0, yaw, rowOf(t, c) + i / Math.max(1, n - (q.has('end') ? 1 : 0)) * FRAMES * 0.999, 0, 1, 1, 0, 0, q.has('team') ? team : i % 4, 0.5, und, 0, 0, 0); }
  else { let x = -18; showcase.forEach((t, i) => { if (lod === 0) crowd.ensureLod0?.(t); const w = Math.max(UNITS[t].r * 1.5, 0.75); x += w; crowd.add(t, x, 0, 0, yaw, rowOf(t, 0), 0, 1, 1, 0, 0, i % 4, 0.5, und, 0, 0, 0); x += w; }); }
  crowd.end();
};
const h = +(q.get('h') ?? 1), dist = +(q.get('d') ?? 12); cam.position.set(+(q.get('cx') ?? 0), h + dist * 0.18, dist); cam.lookAt(0, h, 0); cam.updateMatrixWorld();
place(); await renderer.renderAsync?.(scene, cam) ?? renderer.render(scene, cam); renderer.setAnimationLoop(() => { place(); renderer.render(scene, cam); }); setTimeout(() => { window.READY = true; }, 1500);
