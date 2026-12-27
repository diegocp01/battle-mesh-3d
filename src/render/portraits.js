// Single-pass 4x4 batched portrait atlas renderer.
// Renders all unit portraits into one 1024x1024 MSAA RenderTarget and performs a single GPU readback.
import * as THREE from 'three/webgpu';
import { UNITS } from '../shared/units.js';
import { rowOf } from './crowd.js';

const TILE = 256;
const COLS = 4;
const ATLAS = TILE * COLS;
const INV_GAMMA = 1 / 2.2;

// [clip, lookHeight, frameSize, yaw] for all 15 unit types (0..14)
const VIEW = {
  0: [0, 0.95, 2.25, 0.5],
  1: [4, 0.95, 2.3, 0.9],
  2: [0, 1.42, 4.1, 1.0],
  3: [0, 2.7, 8.2, 0.8],
  4: [1, 0.12, 0.62, 0.9],
  5: [0, 0.24, 1.35, 0.55],
  6: [0, 0.47, 1.48, 1.0],
  7: [0, 0.74, 2.1, 0.7],
  8: [0, 4.7, 11, 0.5],
  9: [1, 0.95, 2.3, 0.75],
  10: [10, 3.0, 17, 0.62],
  11: [0, 1.05, 2.7, 0.5],
  12: [0, 1.4, 5.6, 0.72],
  13: [0, 0.94, 3.85, 0.72],
  14: [0, 1.4, 3.6, 0.52],
};

export async function makePortraits(renderer, crowd, scene) {
  const rt = new THREE.RenderTarget(ATLAS, ATLAS, {
    samples: 4,
    type: THREE.UnsignedByteType,
    colorSpace: THREE.NoColorSpace,
  });

  const s = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  s.environment = scene.environment;
  s.environmentIntensity = 0.9;
  s.add(new THREE.HemisphereLight('#dfeaff', '#8d7f66', 1.5));
  const L = new THREE.DirectionalLight('#fff1dc', 3.0);
  L.position.set(3, 5, 5);
  s.add(L);
  const L2 = new THREE.DirectionalLight('#bcd4ff', 1.65);
  L2.position.set(-4, 3, -4);
  s.add(L2);

  // Snapshot renderer & crowd state so finally always restores cleanly even on error
  const prevLodBias = crowd.lodBias;
  const prevToneMapping = renderer.toneMapping;
  const prevAutoClear = renderer.autoClear;
  const prevScissorTest = renderer.getScissorTest();
  const prevClearColor = new THREE.Color();
  renderer.getClearColor(prevClearColor);
  const prevClearAlpha = renderer.getClearAlpha();
  const prevViewport = new THREE.Vector4();
  renderer.getViewport(prevViewport);
  const prevScissor = new THREE.Vector4();
  renderer.getScissor(prevScissor);

  const fovScale = Math.tan(12 * Math.PI / 180) / Math.tan(0.4);
  const out = [];

  try {
    s.add(crowd.group);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor('#000', 0);

    // Clear the full 1024x1024 atlas once before tiling all 15 portraits
    renderer.setRenderTarget(rt);
    renderer.setScissorTest(false);
    rt.viewport.set(0, 0, ATLAS, ATLAS);
    rt.scissor.set(0, 0, ATLAS, ATLAS);
    rt.scissorTest = false;
    renderer.clear(true, true, true);

    renderer.autoClear = false;
    renderer.setScissorTest(true);
    rt.scissorTest = true;

    for (let t = 0; t < UNITS.length; t++) {
      const col = t % COLS;
      const row = Math.floor(t / COLS);
      const vx = col * TILE;
      const vy = row * TILE;

      // Three.js WebGPURenderer uses renderTarget.viewport / renderTarget.scissor (top-left origin)
      rt.viewport.set(vx, vy, TILE, TILE);
      rt.scissor.set(vx, vy, TILE, TILE);

      const [clip, h, size, yaw] = VIEW[t] || [0, 1.2, 3.0, 0.6];
      const d = size / 2 / Math.tan(12 * Math.PI / 180);
      const u = UNITS[t];
      const span = Math.max(u.h, u.r * 1.6);
      const camDist = Math.hypot(h + d * 0.14, d);

      // Render portraits cleanly at LOD 1 (fast boot without triggering 15 lazy LOD 0 builds)
      crowd.lodBias = ((18 + span * 11) * 1.5) / Math.max(0.01, camDist * fovScale);
      cam.position.set(0, h + d * 0.14, d);
      cam.lookAt(0, h, 0);
      cam.updateMatrixWorld();

      crowd.begin(cam);
      crowd.add(t, 0, 0, 0, yaw, rowOf(t, clip) + (t === 1 ? 11 : t === 10 ? 3.6 : 3), 0, 1, 1, 0, 0, 0, 0.6, 0, 0, 0, 0);
      crowd.end();

      renderer.clearDepth();
      renderer.render(s, cam);
    }

    // Exactly one GPU readback for the entire 4x4 portrait atlas
    const px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, ATLAS, ATLAS);

    // WebGPURenderer viewport y=0 is top-left on both backends (WebGLBackend flips internally to GL bottom-left).
    // copyTextureToBuffer returns top-down rows on WebGPU and bottom-up rows on WebGL 2,
    // so atlasY = row * TILE + y reads directly on WebGPU and from (ATLAS - 1 - atlasY) on WebGL 2.
    const flip = !renderer.backend.isWebGPUBackend;

    for (let t = 0; t < UNITS.length; t++) {
      const col = t % COLS;
      const row = Math.floor(t / COLS);
      const ox = col * TILE;
      const oy = row * TILE;

      const c = document.createElement('canvas');
      c.width = c.height = TILE;
      const g = c.getContext('2d');
      const im = g.createImageData(TILE, TILE);
      const dst = im.data;

      for (let y = 0; y < TILE; y++) {
        const atlasY = oy + y;
        const srcY = flip ? (ATLAS - 1 - atlasY) : atlasY;
        const srcRow = (srcY * ATLAS + ox) * 4;
        const dstRow = y * TILE * 4;

        for (let x = 0; x < TILE; x++) {
          const a = srcRow + x * 4;
          const b = dstRow + x * 4;
          const alpha = px[a + 3];
          if (alpha === 0) {
            dst[b] = dst[b + 1] = dst[b + 2] = dst[b + 3] = 0;
            continue;
          }
          const al2 = alpha / 255;
          dst[b] = 255 * Math.pow(Math.min(1, px[a] / 255 / al2), INV_GAMMA);
          dst[b + 1] = 255 * Math.pow(Math.min(1, px[a + 1] / 255 / al2), INV_GAMMA);
          dst[b + 2] = 255 * Math.pow(Math.min(1, px[a + 2] / 255 / al2), INV_GAMMA);
          dst[b + 3] = alpha;
        }
      }

      g.putImageData(im, 0, 0);
      out.push(c);
    }

    return out;
  } finally {
    renderer.setRenderTarget(null);
    renderer.setScissorTest(prevScissorTest);
    renderer.setViewport(prevViewport);
    renderer.setScissor(prevScissor);
    renderer.autoClear = prevAutoClear;
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.toneMapping = prevToneMapping;
    crowd.lodBias = prevLodBias;
    scene.add(crowd.group);
    rt.dispose();
  }
}
