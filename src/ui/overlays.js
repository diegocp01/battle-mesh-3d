// Tactical HUD overlays: world-space titan/siege HP bars, hover unit inspector,
// interactive valley minimap, and battle strength timeline sparkline.
import { FACTION_MAX, FLAG, UNITS, USTRIDE, factionInfo, hpPctOf } from '../shared/units.js';
import { HALF, LIMIT, MASK } from '../shared/world.js';
import { clamp } from '../shared/noise.js';

const MAP_SIZE = 152;
const MAP_SPAN = LIMIT * 2;
const INV_SPAN = 1 / MAP_SPAN;
const MAP_INTERVAL_MS = 100; // ~10 Hz minimap redraw budget (< 0.15 ms)
const INSPECT_RADIUS = 3.6;

const STATUS_DEFS = [
  [FLAG.BUFF, 'Rallied', 'b-buff'],
  [FLAG.BURN, 'Burning', 'b-burn'],
  [FLAG.UNDEAD, 'Undead', 'b-undead'],
  [FLAG.WEB, 'Webbed', 'b-web'],
  [FLAG.FLEE, 'Fleeing', 'b-flee'],
  [FLAG.AIR, 'Airborne', 'b-air'],
];
const STATUS_MASK = FLAG.BUFF | FLAG.BURN | FLAG.UNDEAD | FLAG.WEB | FLAG.FLEE | FLAG.AIR;

const FALLBACK_CSS = `@layer overlays-fallback {
  #hudOverlay {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 0;
  }
  #inspector {
    position: fixed;
    left: 14px;
    top: 62px;
    z-index: 3;
    pointer-events: none;
    min-width: 184px;
    max-width: 256px;
    padding: 8px 11px;
    border-radius: 11px;
    background: var(--panel, rgba(22, 24, 20, .74));
    backdrop-filter: blur(14px) saturate(1.2);
    -webkit-backdrop-filter: blur(14px) saturate(1.2);
    border: 1px solid var(--line, rgba(255, 250, 235, .14));
    box-shadow: 0 6px 20px rgba(0, 0, 0, .34);
    color: var(--ink, #f6f1e4);
    font: 13px/1.3 var(--sans, system-ui, sans-serif);
  }
  #inspector .insp-head {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  #inspector .insp-dot {
    width: 9px;
    height: 9px;
    border-radius: 2.5px;
    flex: none;
    box-shadow: 0 0 0 1px rgba(255, 250, 235, .28);
  }
  #inspector .insp-name {
    font: 400 15px/1.15 var(--disp, Georgia, serif);
    color: var(--ink, #f6f1e4);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  #inspector .insp-team {
    margin-left: auto;
    font-size: 11px;
    letter-spacing: .05em;
    text-transform: uppercase;
    color: var(--dim, #c6c1b1);
    white-space: nowrap;
  }
  #inspector .insp-bar-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
  }
  #inspector .insp-track {
    flex: 1;
    height: 5px;
    border-radius: 3px;
    background: rgba(12, 14, 11, .76);
    border: 1px solid rgba(255, 250, 235, .09);
    overflow: hidden;
  }
  #inspector .insp-fill {
    height: 100%;
    border-radius: 2px;
    transition: width .08s linear;
  }
  #inspector .insp-hp {
    font-size: 11.5px;
    color: var(--dim, #c6c1b1);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  #inspector .insp-badges {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 6px;
  }
  #inspector .insp-badges:empty {
    display: none;
  }
  #inspector .insp-badge {
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: .03em;
    border: 1px solid rgba(255, 250, 235, .16);
    background: rgba(255, 250, 235, .1);
    color: var(--ink, #f6f1e4);
  }
  #inspector .insp-badge.b-buff { background: rgba(230, 184, 79, .24); border-color: rgba(246, 212, 121, .42); color: #f6d479; }
  #inspector .insp-badge.b-burn { background: rgba(235, 86, 36, .26); border-color: rgba(255, 148, 102, .42); color: #ff9c70; }
  #inspector .insp-badge.b-undead { background: rgba(128, 188, 144, .22); border-color: rgba(181, 224, 190, .38); color: #bce6c5; }
  #inspector .insp-badge.b-web { background: rgba(220, 224, 230, .2); border-color: rgba(227, 231, 237, .36); color: #e4e8ee; }
  #inspector .insp-badge.b-flee { background: rgba(240, 182, 54, .22); border-color: rgba(245, 202, 105, .38); color: #f5ca69; }
  #inspector .insp-badge.b-air { background: rgba(110, 182, 240, .22); border-color: rgba(155, 208, 255, .38); color: #a4d4ff; }
  #minimap {
    position: fixed;
    right: 14px;
    top: 62px;
    z-index: 3;
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 6px;
    border-radius: 12px;
    background: var(--panel, rgba(22, 24, 20, .72));
    backdrop-filter: blur(14px) saturate(1.2);
    -webkit-backdrop-filter: blur(14px) saturate(1.2);
    border: 1px solid var(--line, rgba(255, 250, 235, .14));
    box-shadow: 0 8px 24px rgba(0, 0, 0, .36);
  }
  #ui.off #minimap {
    pointer-events: none;
  }
  #minimap .map-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 2px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: .08em;
    color: var(--dim, #c6c1b1);
  }
  #mapToggle {
    min-height: 22px;
    min-width: 22px;
    padding: 0 5px;
    border-radius: 6px;
    font-size: 14px;
    line-height: 1;
    color: var(--ink, #f6f1e4);
  }
  #mapCanvas {
    display: block;
    width: 152px;
    height: 152px;
    border-radius: 8px;
    cursor: crosshair;
    border: 1px solid rgba(255, 250, 235, .12);
    touch-action: none;
  }
  #minimap.folded #mapCanvas {
    display: none;
  }
  .sum-spark {
    display: block;
    width: 100%;
    height: 56px;
    margin: 8px 0 6px;
    border-radius: 8px;
    background: rgba(12, 14, 11, .35);
    border: 1px solid rgba(255, 250, 235, .08);
  }
  @media (max-width: 760px) {
    #minimap, #inspector { top: 116px; }
  }
}`;

function ensureFallbackStyles() {
  if (typeof document === 'undefined' || document.getElementById('overlays-fallback-css')) return;
  const style = document.createElement('style');
  style.id = 'overlays-fallback-css';
  style.textContent = FALLBACK_CSS;
  document.head.append(style);
}

function hpColor(pct) {
  return pct > 60 ? '#4fd86a' : pct >= 30 ? '#f0b636' : '#e83d2e';
}

export function createOverlays({ uiRoot, world, camera, rig, battle, onFocus }) {
  ensureFallbackStyles();
  const root = uiRoot || document.body;

  // ---- 1. World-space injured Titan/Siege HP bars canvas ----
  const hudCanvas = document.createElement('canvas');
  hudCanvas.id = 'hudOverlay';
  hudCanvas.setAttribute('aria-hidden', 'true');
  root.prepend(hudCanvas);
  const hudCtx = hudCanvas.getContext('2d');

  let cssW = 0;
  let cssH = 0;
  let dpr = 1;
  let forcedHidden = false;

  function resize() {
    cssW = Math.max(1, window.innerWidth || 1);
    cssH = Math.max(1, window.innerHeight || 1);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (hudCanvas.width !== pw || hudCanvas.height !== ph) {
      hudCanvas.width = pw;
      hudCanvas.height = ph;
    }
    hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();

  function drawWorldHpBars() {
    const injured = battle?.injuredBig;
    if (!injured || !injured.length || !camera?.matrixWorldInverse || !camera?.projectionMatrix) return;

    const me = camera.matrixWorldInverse.elements;
    const pe = camera.projectionMatrix.elements;
    const camPos = camera.position;
    const camX = camPos ? camPos.x : 0;
    const camY = camPos ? camPos.y : 0;
    const camZ = camPos ? camPos.z : 0;

    hudCtx.lineWidth = 1;

    for (let i = 0; i < injured.length; i++) {
      const u = injured[i];
      if (!u) continue;
      const meta = UNITS[u.t];
      if (!meta) continue;
      if (!Number.isFinite(u.x) || !Number.isFinite(u.y) || !Number.isFinite(u.z)) continue;

      const hpPct = clamp(Number.isFinite(u.hpPct) ? u.hpPct : 0, 0, 100);
      if (hpPct <= 0 || hpPct >= 100) continue;

      const wx = u.x;
      const wy = u.y + meta.h + 0.85;
      const wz = u.z;

      // View space transform (camera looks along -Z)
      const vx = me[0] * wx + me[4] * wy + me[8] * wz + me[12];
      const vy = me[1] * wx + me[5] * wy + me[9] * wz + me[13];
      const vz = me[2] * wx + me[6] * wy + me[10] * wz + me[14];
      if (vz >= -0.05) continue;
      const vw = me[3] * wx + me[7] * wy + me[11] * wz + me[15];

      // Clip / NDC projection
      const cx = pe[0] * vx + pe[4] * vy + pe[8] * vz + pe[12] * vw;
      const cy = pe[1] * vx + pe[5] * vy + pe[9] * vz + pe[13] * vw;
      const cz = pe[2] * vx + pe[6] * vy + pe[10] * vz + pe[14] * vw;
      const cw = pe[3] * vx + pe[7] * vy + pe[11] * vz + pe[15] * vw;
      if (!(cw > 1e-5)) continue;

      const ndcZ = cz / cw;
      if (ndcZ < -1 || ndcZ > 1) continue;

      const sx = ((cx / cw) * 0.5 + 0.5) * cssW;
      const sy = (-(cy / cw) * 0.5 + 0.5) * cssH;
      if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;
      if (sx < -64 || sx > cssW + 64 || sy < -20 || sy > cssH + 20) continue;

      const dist = Math.max(1, Math.hypot(wx - camX, wy - camY, wz - camZ));
      const bw = Math.round(clamp((48 * 75) / dist, 28, 56));
      const bh = 4.5;
      const bx = Math.round(sx - bw * 0.5) + 0.5;
      const by = Math.round(sy - bh * 0.5) + 0.5;

      // Dark translucent backing
      hudCtx.fillStyle = 'rgba(16, 18, 15, 0.78)';
      hudCtx.fillRect(bx - 0.5, by - 0.5, bw + 1, bh + 1);

      // Smooth HP fill
      const fw = Math.max(1, (bw - 1) * (hpPct / 100));
      hudCtx.fillStyle = hpColor(hpPct);
      hudCtx.fillRect(bx + 0.5, by + 0.5, fw, bh - 1);

      // Subtle top highlight for crispness
      hudCtx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      hudCtx.fillRect(bx + 0.5, by + 0.5, fw, 1);

      // Subtle 1 px faction-colored border
      hudCtx.strokeStyle = factionInfo(u.team, battle?.ffa).color || '#e6b84f';
      hudCtx.globalAlpha = 0.88;
      hudCtx.strokeRect(bx, by, bw, bh);
      hudCtx.globalAlpha = 1;
    }
  }

  // ---- 2. Unobtrusive Hover Unit Inspector Pill (#inspector) ----
  const inspector = document.createElement('div');
  inspector.id = 'inspector';
  inspector.hidden = true;

  const inspHead = document.createElement('div');
  inspHead.className = 'insp-head';
  const inspDot = document.createElement('span');
  inspDot.className = 'insp-dot';
  const inspName = document.createElement('strong');
  inspName.className = 'insp-name';
  const inspTeam = document.createElement('span');
  inspTeam.className = 'insp-team';
  inspHead.append(inspDot, inspName, inspTeam);

  const inspBarRow = document.createElement('div');
  inspBarRow.className = 'insp-bar-row';
  const inspTrack = document.createElement('div');
  inspTrack.className = 'insp-track';
  const inspFill = document.createElement('div');
  inspFill.className = 'insp-fill';
  inspTrack.append(inspFill);
  const inspHp = document.createElement('span');
  inspHp.className = 'insp-hp';
  inspBarRow.append(inspTrack, inspHp);

  const inspBadges = document.createElement('div');
  inspBadges.className = 'insp-badges';

  inspector.append(inspHead, inspBarRow, inspBadges);
  root.append(inspector);

  let lastInspKey = '';

  function updateInspector(hoverGround, isHidden) {
    if (isHidden || !hoverGround || !battle?.inspectAt || !Number.isFinite(hoverGround.x) || !Number.isFinite(hoverGround.z)) {
      if (!inspector.hidden) inspector.hidden = true;
      return;
    }

    const info = battle.inspectAt(hoverGround.x, hoverGround.z, INSPECT_RADIUS);
    if (!info || !UNITS[info.type]) {
      if (!inspector.hidden) inspector.hidden = true;
      return;
    }

    const u = UNITS[info.type];
    const ffa = !!battle?.ffa;
    const team = factionInfo(info.team, ffa);
    const flags = info.flags | 0;
    const rawPct = Number.isFinite(info.hpPct) ? info.hpPct : hpPctOf(flags);
    const hpPct = clamp(Math.round(rawPct), 0, 100);
    const statusBits = flags & STATUS_MASK;
    const key = `${ffa ? 1 : 0}|${info.type}|${info.team}|${hpPct}|${statusBits}`;

    if (inspector.hidden) inspector.hidden = false;
    if (key === lastInspKey) return;
    lastInspKey = key;

    inspDot.style.background = team.color;
    inspName.textContent = u.name;
    inspTeam.textContent = team.name;
    inspFill.style.width = `${hpPct}%`;
    inspFill.style.background = hpColor(hpPct);
    const curHp = Math.max(1, Math.round((u.hp * hpPct) / 100));
    inspHp.textContent = `${curHp.toLocaleString()} / ${u.hp.toLocaleString()}`;

    if (statusBits === 0) {
      if (inspBadges.childNodes.length) inspBadges.textContent = '';
    } else {
      inspBadges.textContent = '';
      for (let i = 0; i < STATUS_DEFS.length; i++) {
        const [bit, label, cls] = STATUS_DEFS[i];
        if (statusBits & bit) {
          const pill = document.createElement('span');
          pill.className = `insp-badge ${cls}`;
          pill.textContent = label;
          inspBadges.append(pill);
        }
      }
    }
  }

  // ---- 3. Interactive Tactical Minimap (#minimap) ----
  const minimap = document.createElement('div');
  minimap.id = 'minimap';

  const mapHead = document.createElement('div');
  mapHead.className = 'map-head';
  const mapTitle = document.createElement('span');
  mapTitle.textContent = 'Valley';
  const mapToggle = document.createElement('button');
  mapToggle.id = 'mapToggle';
  mapToggle.type = 'button';
  mapToggle.title = 'Toggle minimap';
  mapToggle.setAttribute('aria-expanded', 'true');
  mapToggle.textContent = '−';
  mapHead.append(mapTitle, mapToggle);

  const mapCanvas = document.createElement('canvas');
  mapCanvas.id = 'mapCanvas';
  mapCanvas.width = MAP_SIZE;
  mapCanvas.height = MAP_SIZE;
  mapCanvas.style.cursor = 'crosshair';
  const mapCtx = mapCanvas.getContext('2d');

  minimap.append(mapHead, mapCanvas);
  root.append(minimap);

  // Offscreen static valley terrain canvas
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = MAP_SIZE;
  baseCanvas.height = MAP_SIZE;
  const baseCtx = baseCanvas.getContext('2d');

  // Reusable per-faction coordinate buffers for fast zero-GC unit dot batching
  const MAX_DOTS = 3600;
  const teamBuf = Array.from({ length: FACTION_MAX }, () => new Int16Array(MAX_DOTS * 3));
  const teamLen = new Int32Array(FACTION_MAX);

  let lastMapMs = 0;
  let dragging = false;

  const worldToMapX = (wx) => (wx + LIMIT) * INV_SPAN * MAP_SIZE;
  const worldToMapY = (wz) => (wz + LIMIT) * INV_SPAN * MAP_SIZE;

  function drawLandmarks(ctx) {
    const lms = world?.landmarks;
    if (!lms || !lms.length) return;
    for (let i = 0; i < lms.length; i++) {
      const lm = lms[i];
      if (!lm || !Number.isFinite(lm.x) || !Number.isFinite(lm.z)) continue;
      const lx = worldToMapX(lm.x);
      const ly = worldToMapY(lm.z);
      if (lx < -4 || lx > MAP_SIZE + 4 || ly < -4 || ly > MAP_SIZE + 4) continue;

      ctx.fillStyle = lm.destroyed ? '#5a5248' : '#d8cdb8';
      ctx.strokeStyle = lm.destroyed ? 'rgba(18, 16, 12, 0.72)' : 'rgba(24, 21, 16, 0.82)';
      ctx.lineWidth = 1;

      if (lm.kind === 'tower') {
        ctx.beginPath();
        ctx.arc(lx, ly, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (lm.kind === 'stones') {
        ctx.beginPath();
        ctx.arc(lx, ly, 3.1, 0, Math.PI * 2);
        ctx.strokeStyle = lm.destroyed ? '#5a5248' : '#d8cdb8';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        ctx.fillRect(lx - 2.3, ly - 2.3, 4.6, 4.6);
        ctx.strokeRect(lx - 2.3, ly - 2.3, 4.6, 4.6);
      }
    }
  }

  function rebuildMap() {
    if (!world) return;
    const img = baseCtx.createImageData(MAP_SIZE, MAP_SIZE);
    const data = img.data;
    const roads = world.roads;
    const mask = world.mask;
    const eps = 2.6;
    const twoEps = eps * 2;
    // NW sunlight direction (normalized)
    const lx = -0.58;
    const ly = 0.57;
    const lz = -0.58;

    for (let py = 0; py < MAP_SIZE; py++) {
      const wz = (((py + 0.5) / MAP_SIZE) * 2 - 1) * LIMIT;
      const mj = clamp((wz + HALF) | 0, 0, MASK - 1) * MASK;
      for (let px = 0; px < MAP_SIZE; px++) {
        const wx = (((px + 0.5) / MAP_SIZE) * 2 - 1) * LIMIT;
        const h = world.h(wx, wz);

        // Simple NW hillshade
        const hx = world.h(wx + eps, wz) - world.h(wx - eps, wz);
        const hz = world.h(wx, wz + eps) - world.h(wx, wz - eps);
        const invN = 1 / Math.hypot(hx, twoEps, hz);
        const ndotl = (-hx * lx + twoEps * ly - hz * lz) * invN;
        const shade = clamp(0.68 + ndotl * 0.58, 0.65, 1.24);

        let r, g, b;
        if (h < 0.05) {
          r = 56; g = 96; b = 122;
        } else {
          const t = clamp((h - 3.2) / 24, 0, 1);
          if (t < 0.72) {
            const k = t / 0.72;
            r = 64 + k * 38;
            g = 96 + k * 19;
            b = 54 + k * 21;
          } else {
            const k = (t - 0.72) / 0.28;
            r = 102 + k * 34;
            g = 115 + k * 17;
            b = 75 + k * 39;
          }
        }

        r *= shade;
        g *= shade;
        b *= shade;

        const mi = mj + clamp((wx + HALF) | 0, 0, MASK - 1);
        if (roads) {
          const rv = roads[mi] * (0.74 / 255);
          if (rv > 0.01) {
            const rr = 172 * (0.82 + 0.18 * shade);
            const rg = 148 * (0.82 + 0.18 * shade);
            const rb = 110 * (0.82 + 0.18 * shade);
            r = r + (rr - r) * rv;
            g = g + (rg - g) * rv;
            b = b + (rb - b) * rv;
          }
        }
        if (mask) {
          const q = mi * 4;
          const lava = mask[q + 2] / 255;
          if (lava > 0.05) {
            r = r + (222 - r) * lava * 0.85;
            g = g + (88 - g) * lava * 0.85;
            b = b + (32 - b) * lava * 0.85;
          }
          const snow = mask[q + 3] / 255;
          if (snow > 0.05) {
            r = r + (214 - r) * snow * 0.75;
            g = g + (222 - g) * snow * 0.75;
            b = b + (226 - b) * snow * 0.75;
          }
        }

        const idx = (py * MAP_SIZE + px) * 4;
        data[idx] = clamp(r | 0, 0, 255);
        data[idx + 1] = clamp(g | 0, 0, 255);
        data[idx + 2] = clamp(b | 0, 0, 255);
        data[idx + 3] = 255;
      }
    }

    baseCtx.putImageData(img, 0, 0);

    // Subtle inset vignette border on the static terrain map
    baseCtx.strokeStyle = 'rgba(12, 14, 10, 0.38)';
    baseCtx.lineWidth = 2;
    baseCtx.strokeRect(1, 1, MAP_SIZE - 2, MAP_SIZE - 2);

    lastMapMs = 0;
    if (!minimap.classList.contains('folded') && !forcedHidden) {
      mapCtx.drawImage(baseCanvas, 0, 0);
      drawLandmarks(mapCtx);
    }
  }
  rebuildMap();

  function drawMinimap() {
    mapCtx.drawImage(baseCanvas, 0, 0);

    // 1. Subtle soft orange fire heat spots from battle.heat (> 2.5)
    const heat = battle?.heat;
    if (heat && heat.length >= 1024) {
      for (let q = 0; q < 1024; q++) {
        const hv = heat[q];
        if (!(hv > 2.5)) continue;
        const a = q & 31;
        const b = q >> 5;
        const px = worldToMapX((a + 0.5) * 12.5 - 200);
        const py = worldToMapY((b + 0.5) * 12.5 - 200);
        const k = clamp((hv - 2.5) / 14, 0.14, 0.72);
        const rad = 4.2 + k * 6.8;
        mapCtx.fillStyle = `rgba(255, 114, 28, ${(k * 0.42).toFixed(3)})`;
        mapCtx.beginPath();
        mapCtx.arc(px, py, rad, 0, Math.PI * 2);
        mapCtx.fill();
        mapCtx.fillStyle = `rgba(255, 192, 76, ${(k * 0.36).toFixed(3)})`;
        mapCtx.beginPath();
        mapCtx.arc(px, py, rad * 0.48, 0, Math.PI * 2);
        mapCtx.fill();
      }
    }

    // 2. Weathered stone landmarks (live intact vs destroyed state)
    drawLandmarks(mapCtx);

    // 3. Living unit dots from battle.cur (strided for 3000+ units)
    const ffa = !!battle?.ffa;
    const nFac = ffa ? FACTION_MAX : 4;
    const cur = battle?.cur;
    if (cur && cur.U && cur.hi > 0) {
      const U = cur.U;
      const hi = cur.hi | 0;
      const stride = hi > 6000 ? 3 : hi > 3000 ? 2 : 1;
      teamLen.fill(0);

      for (let i = 0; i < hi; i += stride) {
        const o = i * USTRIDE;
        const t = U[o + 6] | 0;
        if (t < 0 || t >= UNITS.length) continue;
        const f = U[o + 8] | 0;
        if (f & FLAG.DEAD) continue;
        const tm = U[o + 7] | 0;
        if (tm < 0 || tm >= FACTION_MAX) continue;
        const x = U[o];
        const z = U[o + 2];
        if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
        const px = Math.round(worldToMapX(x));
        const py = Math.round(worldToMapY(z));
        if (px < 0 || px >= MAP_SIZE || py < 0 || py >= MAP_SIZE) continue;
        const n = teamLen[tm];
        if (n >= MAX_DOTS) continue;
        const buf = teamBuf[tm];
        const k = n * 3;
        buf[k] = px;
        buf[k + 1] = py;
        buf[k + 2] = UNITS[t].r >= 1.1 ? 3 : 2;
        teamLen[tm] = n + 1;
      }

      for (let tm = 0; tm < FACTION_MAX; tm++) {
        const len = teamLen[tm];
        if (!len) continue;
        mapCtx.fillStyle = factionInfo(tm, ffa).color;
        const buf = teamBuf[tm];
        for (let i = 0, k = 0; i < len; i++, k += 3) {
          const sz = buf[k + 2];
          const off = sz >> 1;
          mapCtx.fillRect(buf[k] - off, buf[k + 1] - off, sz, sz);
        }
      }
    }

    // 4. Active faction Rally Flags (small bright white-rimmed diamonds)
    const rallies = battle?.stats?.rallies;
    if (rallies && rallies.length >= 8) {
      const rCount = Math.min(nFac, rallies.length >> 1);
      mapCtx.lineWidth = 1.4;
      mapCtx.strokeStyle = '#ffffff';
      for (let tm = 0; tm < rCount; tm++) {
        const rx = rallies[tm * 2];
        const rz = rallies[tm * 2 + 1];
        if (!Number.isFinite(rx) || !Number.isFinite(rz)) continue;
        const px = worldToMapX(rx);
        const py = worldToMapY(rz);
        if (px < -6 || px > MAP_SIZE + 6 || py < -6 || py > MAP_SIZE + 6) continue;
        const d = 4.4;
        mapCtx.fillStyle = factionInfo(tm, ffa).color;
        mapCtx.beginPath();
        mapCtx.moveTo(px, py - d);
        mapCtx.lineTo(px + d, py);
        mapCtx.lineTo(px, py + d);
        mapCtx.lineTo(px - d, py);
        mapCtx.closePath();
        mapCtx.fill();
        mapCtx.stroke();
      }
    }

    // 5. Crisp translucent ivory camera focus reticle
    const now = rig?.now;
    if (now && Number.isFinite(now.x) && Number.isFinite(now.z)) {
      const cx = clamp(worldToMapX(now.x), 4, MAP_SIZE - 4);
      const cy = clamp(worldToMapY(now.z), 4, MAP_SIZE - 4);
      const dist = Number.isFinite(now.dist) ? now.dist : 96;
      const halfW = clamp(dist * 0.145, 7, 34);
      const halfH = halfW * 0.72;
      const tick = Math.min(6, halfH * 0.45);
      const x0 = cx - halfW;
      const y0 = cy - halfH;
      const x1 = cx + halfW;
      const y1 = cy + halfH;

      mapCtx.fillStyle = 'rgba(246, 241, 228, 0.08)';
      mapCtx.fillRect(x0, y0, halfW * 2, halfH * 2);

      mapCtx.strokeStyle = 'rgba(246, 241, 228, 0.88)';
      mapCtx.lineWidth = 1.25;
      mapCtx.beginPath();
      // Top-left bracket
      mapCtx.moveTo(x0, y0 + tick); mapCtx.lineTo(x0, y0); mapCtx.lineTo(x0 + tick, y0);
      // Top-right bracket
      mapCtx.moveTo(x1 - tick, y0); mapCtx.lineTo(x1, y0); mapCtx.lineTo(x1, y0 + tick);
      // Bottom-right bracket
      mapCtx.moveTo(x1, y1 - tick); mapCtx.lineTo(x1, y1); mapCtx.lineTo(x1 - tick, y1);
      // Bottom-left bracket
      mapCtx.moveTo(x0 + tick, y1); mapCtx.lineTo(x0, y1); mapCtx.lineTo(x0, y1 - tick);
      // Center reticle cross
      mapCtx.moveTo(cx - 2.5, cy); mapCtx.lineTo(cx + 2.5, cy);
      mapCtx.moveTo(cx, cy - 2.5); mapCtx.lineTo(cx, cy + 2.5);
      mapCtx.stroke();
    }
  }

  // ---- Minimap pointer interaction & strict event isolation ----
  function focusFromEvent(e) {
    const rect = mapCanvas.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return;
    const u = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const v = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    const wx = (u * 2 - 1) * LIMIT;
    const wz = (v * 2 - 1) * LIMIT;
    if (Number.isFinite(wx) && Number.isFinite(wz)) onFocus?.(wx, wz);
  }

  const stopOnly = (e) => { e.stopPropagation(); };
  for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'click', 'dblclick']) {
    minimap.addEventListener(ev, stopOnly);
  }
  minimap.addEventListener('wheel', (e) => { e.stopPropagation(); e.preventDefault(); }, { passive: false });
  minimap.addEventListener('contextmenu', (e) => { e.stopPropagation(); e.preventDefault(); });

  mapCanvas.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragging = true;
    try { mapCanvas.setPointerCapture(e.pointerId); } catch {}
    focusFromEvent(e);
  });
  mapCanvas.addEventListener('pointermove', (e) => {
    e.stopPropagation();
    if (!dragging) return;
    focusFromEvent(e);
  });
  const endDrag = (e) => {
    e.stopPropagation();
    if (!dragging) return;
    dragging = false;
    try { mapCanvas.releasePointerCapture(e.pointerId); } catch {}
  };
  mapCanvas.addEventListener('pointerup', endDrag);
  mapCanvas.addEventListener('pointercancel', endDrag);

  mapToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const folded = minimap.classList.toggle('folded');
    mapToggle.setAttribute('aria-expanded', String(!folded));
    mapToggle.textContent = folded ? '+' : '−';
    if (!folded) lastMapMs = 0;
  });

  function setHidden(v) {
    forcedHidden = !!v;
    minimap.hidden = forcedHidden;
    if (forcedHidden) {
      hudCtx.clearRect(0, 0, cssW, cssH);
      inspector.hidden = true;
    } else {
      lastMapMs = 0;
    }
  }

  function tick(hoverGround, uiHidden) {
    if ((window.innerWidth || 1) !== cssW || (window.innerHeight || 1) !== cssH) resize();

    const isHidden = !!(uiHidden || forcedHidden || root?.classList?.contains('off'));
    hudCtx.clearRect(0, 0, cssW, cssH);

    if (isHidden) {
      if (!inspector.hidden) inspector.hidden = true;
      return;
    }

    drawWorldHpBars();
    updateInspector(hoverGround, false);

    if (!minimap.classList.contains('folded')) {
      const now = performance.now();
      if (now - lastMapMs >= MAP_INTERVAL_MS) {
        lastMapMs = now;
        drawMinimap();
      }
    }
  }

  return { tick, rebuildMap, resize, setHidden };
}

// ---- 4. Battle Strength Timeline Sparkline ----
export function renderSparklineSvg(history, ffa = false) {
  if (!Array.isArray(history) || history.length < 2) return '';

  // Downsample long histories gently while preserving endpoints
  let samples = history;
  if (history.length > 96) {
    samples = [];
    const last = history.length - 1;
    for (let i = 0; i < 96; i++) samples.push(history[Math.round((i / 95) * last)]);
  }

  let nFac = 4;
  for (let i = 0; i < samples.length; i++) {
    const c = samples[i]?.c;
    if (c && c.length > nFac) nFac = Math.min(FACTION_MAX, c.length);
  }
  const active = new Uint8Array(nFac);
  let maxCount = 0;
  for (let i = 0; i < samples.length; i++) {
    const c = samples[i]?.c;
    if (!c) continue;
    for (let tm = 0; tm < nFac && tm < c.length; tm++) {
      const v = c[tm];
      if (Number.isFinite(v) && v > 0) {
        active[tm] = 1;
        if (v > maxCount) maxCount = v;
      }
    }
  }
  if (maxCount <= 0) return '';

  const W = 280;
  const H = 56;
  const padX = 2;
  const padTop = 5;
  const yBase = H - 4;
  const plotW = W - padX * 2;
  const plotH = yBase - padTop;

  const t0 = samples[0]?.t;
  const t1 = samples[samples.length - 1]?.t;
  const useTime = Number.isFinite(t0) && Number.isFinite(t1) && t1 - t0 > 1e-6;
  const tSpan = useTime ? t1 - t0 : samples.length - 1;

  const xs = new Float64Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const rawT = useTime && Number.isFinite(samples[i]?.t) ? (samples[i].t - t0) / tSpan : i / (samples.length - 1);
    xs[i] = padX + clamp(rawT, 0, 1) * plotW;
  }

  let defs = '';
  let areas = '';
  let lines = '';
  const xFirst = xs[0].toFixed(1);
  const xLast = xs[samples.length - 1].toFixed(1);

  for (let tm = 0; tm < nFac; tm++) {
    if (!active[tm]) continue;
    const col = factionInfo(tm, ffa).color;
    const pts = new Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
      const raw = samples[i]?.c?.[tm];
      const v = Number.isFinite(raw) && raw > 0 ? raw : 0;
      const y = yBase - clamp(v / maxCount, 0, 1) * plotH;
      pts[i] = `${xs[i].toFixed(1)},${y.toFixed(1)}`;
    }
    const poly = pts.join(' ');
    defs += `<linearGradient id="spg-${tm}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${col}" stop-opacity="0.28"/><stop offset="100%" stop-color="${col}" stop-opacity="0.02"/></linearGradient>`;
    areas += `<polygon points="${xFirst},${yBase} ${poly} ${xLast},${yBase}" fill="url(#spg-${tm})"/>`;
    lines += `<polyline points="${poly}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  const yMid = ((padTop + yBase) * 0.5).toFixed(1);
  return `<svg class="sum-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Battle strength over time"><defs>${defs}</defs><line x1="${padX}" y1="${yMid}" x2="${W - padX}" y2="${yMid}" stroke="rgba(255,250,235,0.07)" stroke-width="1" stroke-dasharray="3 3"/><line x1="${padX}" y1="${yBase}" x2="${W - padX}" y2="${yBase}" stroke="rgba(255,250,235,0.16)" stroke-width="1"/>${areas}${lines}</svg>`;
}
