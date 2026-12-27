import { MAT, Skeleton } from '../modelkit.js';
import { CLIP } from '../../shared/units.js';
import { arm, bump, humanBody, humanBones, humanCommon, legs, seg, skirt, SKIN } from './human.js';
import { BR, DARK_LEATHER, DARK_STEEL, GOLD, LEATHER, M, RED, STEEL } from './soldiers.js';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2;
const OAK = '#5a3a20', DARK_OAK = '#3f2715', ASH = '#8a6036', IRON = '#4b525c';
const HEMP = '#9e8355', DARK_HEMP = '#78613a', BRONZE = '#c9933b', BRIGHT_GOLD = '#f4d474';
const W = { mat: MAT.WOOD, rough: 0.84 };
const IR = { metal: 0.82, rough: 0.44, mat: MAT.STEEL };
const BZ = { metal: 0.9, rough: 0.28, mat: MAT.GOLD };

// Shared iron-rimmed spoked oak siege wheel centered at [cx, cy, cz] on bone `b` (axle along X, rolls along Z)
function siegeWheel(k, b, cx, cy, cz, radius, width = 0.11, spokes = 8) {
  const rimR = radius - 0.052;
  // Heavy wooden felloe rim
  k.torus(b, [cx, cy, cz], rimR, [0.048, width * 0.5], OAK, { rot: [0, 0, Math.PI * 0.5], ...W, seg: 14, tseg: 6 });
  // Outer forged-iron tire hoop
  k.torus(b, [cx, cy, cz], radius - 0.014, [0.016, width * 0.54], IRON, { rot: [0, 0, Math.PI * 0.5], ...IR, seg: 14, tseg: 5, max: 1 });
  // Iron tire rivets around circumference
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    k.ball(b, [cx, cy + S(a) * (radius - 0.004), cz + C(a) * (radius - 0.004)], [0.012, 0.012, 0.012], DARK_STEEL, { seg: 4, ...IR, max: 0 });
  }
  // Turned heavy oak hub + iron hub bands + brass hubcap dome + linchpin
  const sx = cx < 0 ? -1 : 1;
  k.tube([
    { p: [cx - width * 0.85, cy, cz], r: 0.102 },
    { p: [cx, cy, cz], r: 0.118 },
    { p: [cx + width * 0.85, cy, cz], r: 0.102 },
  ], { b, c: DARK_OAK, ...W, seg: 10 });
  for (const dx of [-width * 0.62, width * 0.62]) {
    k.torus(b, [cx + dx, cy, cz], 0.112, 0.012, IRON, { rot: [0, 0, Math.PI * 0.5], ...IR, seg: 10, tseg: 4, max: 0 });
  }
  k.ball(b, [cx + sx * (width * 0.92), cy, cz], [0.046, 0.072, 0.072], GOLD, { ...BR, seg: 8, max: 1 });
  k.box(b, [cx + sx * (width * 1.15), cy, cz], [0.018, 0.125, 0.02], IRON, { ...IR, max: 0 });
  // Radial turned oak spokes
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * TAU;
    const sa = S(a), ca = C(a);
    k.limb(b, [cx, cy + sa * 0.088, cz + ca * 0.088], [cx, cy + sa * (rimR - 0.018), cz + ca * (rimR - 0.018)], 0.025, 0.021, ASH, { ...W, seg: 6, max: 1 });
  }
}

// Compact armored Roman siege engineer bound to a single bone `b`, standing with boots on y = 0
function siegeCrew(k, b, ox, oz, yaw = 0, reachZ = 0.24, reachY = 1.02) {
  const cy = C(yaw), sy = S(yaw);
  const pt = (x, y, z) => [ox + x * cy + z * sy, y, oz - x * sy + z * cy];
  const rotY = (rx = 0, ry = 0, rz = 0) => [rx, ry + yaw, rz];

  // Legs & boots (max: 1 so LOD 2 stays ultra-fast while keeping torso/head silhouette)
  for (const sx of [-1, 1]) {
    const lx = sx * 0.115;
    k.tube([
      { p: pt(lx, 0.92, 0), r: 0.082 },
      { p: pt(lx, 0.5, 0.015), r: 0.06 },
      { p: pt(lx, 0.08, 0), r: 0.045, c: DARK_LEATHER, mat: MAT.LEATHER },
    ], { b, c: '#5c4b3a', mat: MAT.CLOTH, rough: 0.88, seg: 8, max: 1 });
    k.box(b, pt(lx, 0.04, 0.05), [0.095, 0.08, 0.22], '#3a2214', { rot: rotY(0, 0, 0), mat: MAT.LEATHER, rough: 0.65, max: 1 });
    // Bronze shin greave front plate
    k.tube([
      { p: pt(lx, 0.16, 0.022), r: [0.042, 0.032] },
      { p: pt(lx, 0.46, 0.028), r: [0.052, 0.038] },
    ], { b, c: BRONZE, ...BZ, seg: 7, capA: false, capB: false, max: 0 });
  }

  // Pleated Roman team tunic skirt + leather brigandine jerkin torso (present at all LODs for clear crew silhouette)
  k.tube([
    { p: pt(0, 0.62, 0), r: [0.225, 0.195], c: '#d0d0d0', team: 0.95, mat: MAT.CLOTH },
    { p: pt(0, 0.96, 0), r: [0.168, 0.132], c: '#c8c8c8', team: 0.95, mat: MAT.CLOTH },
    { p: pt(0, 1.24, 0.01), r: [0.196, 0.142], c: '#5d391e', team: 0, mat: MAT.LEATHER, rough: 0.65 },
    { p: pt(0, 1.44, 0), r: [0.17, 0.118], c: '#5d391e', team: 0, mat: MAT.LEATHER, rough: 0.65 },
  ], { b, c: '#5d391e', mat: MAT.LEATHER, rough: 0.72, seg: 10 });

  // Studded leather waist belt + brass buckle + jerkin studs
  k.torus(b, pt(0, 0.98, 0), [0.172, 0.138], 0.016, DARK_LEATHER, { rot: rotY(0, 0, 0), mat: MAT.LEATHER, seg: 10, tseg: 4, max: 0 });
  k.box(b, pt(0, 0.98, 0.145), [0.044, 0.044, 0.014], GOLD, { rot: rotY(0, 0, 0), ...BR, max: 0 });
  for (let r = 0; r < 2; r++) for (let i = -2; i <= 2; i++) {
    const a = i * 0.36;
    k.ball(b, pt(S(a) * 0.188, 1.15 + r * 0.12, 0.008 + C(a) * 0.142), 0.007, GOLD, { seg: 4, ...BR, max: 0 });
  }

  // Arms reaching naturally toward winch/stock + shoulder pauldrons
  for (const sx of [-1, 1]) {
    k.ball(b, pt(sx * 0.205, 1.41, 0), [0.088, 0.056, 0.098], STEEL, { seg: 8, to: 0.58, rot: rotY(0, 0, sx * -0.22), ...M, max: 1 });
    k.tube([
      { p: pt(sx * 0.215, 1.38, 0), r: 0.058, c: '#d2d2d2', team: 0.95, mat: MAT.CLOTH },
      { p: pt(sx * 0.23, 1.16, reachZ * 0.45), r: 0.048, c: SKIN, team: 0, mat: MAT.SKIN },
      { p: pt(sx * 0.17, reachY, reachZ), r: 0.036, c: DARK_LEATHER, team: 0, mat: MAT.LEATHER },
    ], { b, c: SKIN, seg: 7, max: 1 });
    k.ball(b, pt(sx * 0.165, reachY, reachZ + 0.025), 0.038, DARK_LEATHER, { seg: 6, mat: MAT.LEATHER, max: 0 });
  }

  // Neck, sculpted head & steel Roman Galea helmet with brass brow trim & rear neck guard
  k.tube([{ p: pt(0, 1.44, 0), r: 0.055 }, { p: pt(0, 1.56, 0.01), r: 0.05 }], { b, c: SKIN, mat: MAT.SKIN, seg: 7, max: 1 });
  k.ball(b, pt(0, 1.64, 0.01), [0.082, 0.106, 0.095], SKIN, { seg: 9, mat: MAT.SKIN, rough: 0.62 });
  k.ball(b, pt(0, 1.675, 0.005), [0.104, 0.11, 0.118], STEEL, { seg: 10, to: 0.56, ...M });
  k.torus(b, pt(0, 1.662, 0.005), [0.106, 0.12], 0.011, GOLD, { rot: rotY(0, 0, 0), ...BR, seg: 10, tseg: 4, max: 1 });
  // Flared steel neck guard & side cheekplates
  k.box(b, pt(0, 1.59, -0.105), [0.15, 0.07, 0.045], STEEL, { rot: rotY(0.55, 0, 0), ...M, max: 1 });
  for (const sx of [-1, 1]) {
    k.box(b, pt(sx * 0.086, 1.595, 0.045), [0.014, 0.095, 0.064], STEEL, { rot: rotY(0, sx * 0.18, sx * -0.12), ...M, max: 0 });
  }
  k.ball(b, pt(0, 1.785, 0.005), 0.018, GOLD, { seg: 6, ...BR, max: 0 });
}

// ============================================================================
// 1. CATAPULT — Heavy Roman Onager / Mangonel Catapult (T.CATAPULT = 12)
// ============================================================================
export const catapult = {
  scale: 1.04,
  skeleton() {
    return new Skeleton()
      .bone('base', null, 0, 0.55, 0)
      .bone('arm', 'base', 0, 0.85, 0.55)
      .bone('pot', 'arm', 0, 2.45, -0.75)
      .bone('wFR', 'base', -1.18, 0.48, 1.12)
      .bone('wFL', 'base', 1.18, 0.48, 1.12)
      .bone('wHR', 'base', -1.18, 0.48, -1.12)
      .bone('wHL', 'base', 1.18, 0.48, -1.12)
      .bone('crew', 'base', -1.08, 0, -0.45);
  },
  build(k) {
    // ---- 4 Iron-Rimmed Spoked Oak Wheels ----
    siegeWheel(k, 'wFR', -1.18, 0.48, 1.12, 0.48, 0.12, 8);
    siegeWheel(k, 'wFL', 1.18, 0.48, 1.12, 0.48, 0.12, 8);
    siegeWheel(k, 'wHR', -1.18, 0.48, -1.12, 0.48, 0.12, 8);
    siegeWheel(k, 'wHL', 1.18, 0.48, -1.12, 0.48, 0.12, 8);

    // ---- Heavy Axles & Mortised Dark-Oak Siege Chassis ----
    for (const az of [1.12, -1.12]) {
      k.box('base', [0, 0.48, az], [2.36, 0.13, 0.14], DARK_OAK, { ...W });
      for (const sx of [-1, 1]) {
        // Forged-iron U-strap clamping axle to longitudinal sled beam
        k.box('base', [sx * 0.84, 0.55, az], [0.25, 0.24, 0.16], IRON, { ...IR, max: 1 });
        k.ball('base', [sx * 0.97, 0.56, az], 0.016, GOLD, { ...BR, seg: 5, max: 0 });
      }
    }

    // Twin massive longitudinal sled beams + armored front prows
    for (const sx of [-1, 1]) {
      const bx = sx * 0.84;
      k.box('base', [bx, 0.65, 0.04], [0.22, 0.24, 3.26], OAK, { ...W });
      // Tapered front sled prow & forged iron nose cap
      k.box('base', [bx, 0.69, 1.75], [0.21, 0.18, 0.34], OAK, { rot: [-0.28, 0, 0], ...W, max: 1 });
      k.box('base', [bx, 0.72, 1.88], [0.22, 0.19, 0.12], IRON, { rot: [-0.28, 0, 0], ...IR, max: 1 });
      // Rear sled iron end-cap & tow ring
      k.box('base', [bx, 0.65, -1.6], [0.23, 0.25, 0.08], IRON, { ...IR, max: 1 });
      k.torus('base', [bx, 0.65, -1.68], 0.055, 0.012, IRON, { rot: [Math.PI * 0.5, 0, 0], ...IR, seg: 8, tseg: 4, max: 0 });
      // Riveted iron corner L-brackets & brass bolt heads along beam flanks
      for (const bz of [-1.35, -0.45, 0.55, 1.38]) {
        k.box('base', [bx, 0.65, bz], [0.25, 0.26, 0.14], IRON, { ...IR, max: 1 });
        for (const dy of [-0.07, 0.07]) {
          k.ball('base', [bx + sx * 0.13, 0.65 + dy, bz], 0.015, GOLD, { ...BR, seg: 5, max: 0 });
          k.ball('base', [bx, 0.785, bz + dy * 0.6], 0.014, GOLD, { ...BR, seg: 5, max: 0 });
        }
      }
    }

    // 4 heavy mortised transverse cross-beams + solid planked oak floor deck
    for (const bz of [1.38, 0.55, -0.45, -1.35]) {
      k.box('base', [0, 0.62, bz], [1.98, 0.18, 0.2], DARK_OAK, { ...W });
    }
    k.box('base', [0, 0.56, -0.42], [1.48, 0.065, 1.86], '#4d3019', { ...W });
    // Plank seam ribs & diagonal X-bracing under floor
    for (let i = -3; i <= 3; i++) {
      k.box('base', [i * 0.2, 0.598, -0.42], [0.016, 0.012, 1.82], DARK_OAK, { ...W, max: 0 });
    }
    for (const sx of [-1, 1]) {
      k.box('base', [0, 0.57, 0.96], [0.12, 0.1, 1.62], DARK_OAK, { rot: [0, sx * 0.84, 0], ...W, max: 1 });
    }

    // ---- Sturdy A-Frame Uprights, Diagonal Braces & Padded Crossbar Bumper ----
    for (const sx of [-1, 1]) {
      const bx = sx * 0.84;
      // Vertical main upright
      k.box('base', [bx, 1.54, 0.72], [0.2, 1.72, 0.22], OAK, { ...W });
      // Gilded bronze upright finial cap
      k.box('base', [bx, 2.42, 0.72], [0.23, 0.07, 0.25], IRON, { ...IR, max: 1 });
      k.ball('base', [bx, 2.49, 0.72], [0.075, 0.065, 0.075], GOLD, { ...BR, seg: 8, max: 1 });
      // Front angled strut bracing upright down to front sled nose
      k.limb('base', [bx, 0.74, 1.56], [bx, 2.08, 0.74], 0.088, 0.082, DARK_OAK, { ...W, seg: 8 });
      // Rear long diagonal brace bracing upright back to mid/rear chassis
      k.limb('base', [bx, 0.74, -0.68], [bx, 2.12, 0.68], 0.092, 0.084, OAK, { ...W, seg: 8 });
      // Iron L-brackets & brass bolts at upright base & brace junctions
      k.box('base', [bx, 0.82, 0.72], [0.24, 0.16, 0.34], IRON, { ...IR, max: 1 });
      k.box('base', [bx, 2.15, 0.72], [0.24, 0.26, 0.26], IRON, { ...IR, max: 1 });
      for (const py of [0.84, 1.48, 2.15]) {
        k.ball('base', [bx + sx * 0.125, py, 0.72], 0.017, GOLD, { ...BR, seg: 5, max: 0 });
      }
      // Angled corner knee-gusset under top crossbar
      k.limb('base', [sx * 0.74, 1.78, 0.72], [sx * 0.44, 2.08, 0.72], 0.068, 0.068, DARK_OAK, { ...W, seg: 6, max: 1 });
    }

    // Heavy horizontal top crossbar beam at [0, 2.15, 0.72]
    k.box('base', [0, 2.15, 0.72], [1.98, 0.22, 0.22], DARK_OAK, { ...W });
    // Padded leather crossbar bumper cushion absorbing the throwing arm slam
    k.box('base', [0, 2.14, 0.59], [0.68, 0.28, 0.15], LEATHER, { mat: MAT.LEATHER, rough: 0.62 });
    k.tube([
      { p: [-0.32, 2.14, 0.54], r: [0.11, 0.12] },
      { p: [0, 2.14, 0.52], r: [0.12, 0.135] },
      { p: [0.32, 2.14, 0.54], r: [0.11, 0.12] },
    ], { b: 'base', c: '#4d2b16', mat: MAT.LEATHER, rough: 0.58, seg: 10, max: 1 });
    // 4 leather & brass cinch straps lashing the bumper pad to the crossbar
    for (const cx of [-0.26, -0.09, 0.09, 0.26]) {
      k.box('base', [cx, 2.15, 0.65], [0.038, 0.3, 0.32], DARK_LEATHER, { mat: MAT.LEATHER, rough: 0.55, max: 0 });
      k.ball('base', [cx, 2.15, 0.84], 0.016, GOLD, { ...BR, seg: 5, max: 0 });
    }
    // Central gilded Roman legion plaque mounted on front face of crossbar
    k.box('base', [0, 2.15, 0.84], [0.46, 0.16, 0.025], GOLD, { ...BR, max: 1 });
    k.ball('base', [0, 2.15, 0.86], [0.055, 0.055, 0.024], RED, { seg: 6, rough: 0.22, mat: MAT.CHITIN, max: 0 });

    // ---- Thick Braided Hemp Torsion Skein across z = 0.55 ----
    k.tube([
      { p: [-0.88, 0.85, 0.55], r: 0.145 },
      { p: [-0.4, 0.85, 0.55], r: 0.162 },
      { p: [0, 0.85, 0.55], r: 0.172 },
      { p: [0.4, 0.85, 0.55], r: 0.162 },
      { p: [0.88, 0.85, 0.55], r: 0.145 },
    ], { b: 'base', c: HEMP, mat: MAT.CLOTH, rough: 0.94, seg: 12, wrinkle: 11, wrinkleAmp: 0.075 });
    // Braided helical hemp strands wrapping the torsion bundle
    for (let strand = 0; strand < 2; strand++) {
      const rings = [];
      for (let i = 0; i <= 14; i++) {
        const f = i / 14, x = -0.78 + f * 1.56, ang = f * TAU * 3.5 + strand * Math.PI;
        rings.push({ p: [x, 0.85 + S(ang) * 0.145, 0.55 + C(ang) * 0.145], r: 0.042 });
      }
      k.tube(rings, { b: 'base', c: strand ? DARK_HEMP : '#b29768', mat: MAT.CLOTH, rough: 0.95, seg: 6, subdiv: 1, max: 0 });
    }
    // Exterior iron tensioning capstan hubs & cross-bars on outside of sled beams
    for (const sx of [-1, 1]) {
      k.torus('base', [sx * 0.98, 0.85, 0.55], 0.145, 0.028, IRON, { rot: [0, 0, Math.PI * 0.5], ...IR, seg: 12, tseg: 5, max: 1 });
      k.box('base', [sx * 1.03, 0.85, 0.55], [0.05, 0.34, 0.05], DARK_STEEL, { rot: [0.35, 0, 0], ...IR, max: 0 });
      k.ball('base', [sx * 1.05, 0.85, 0.55], 0.042, GOLD, { ...BR, seg: 6, max: 0 });
    }

    // ---- Rear Iron Ratchet Winch Wheel & Winding Crank (z = -1.25) ----
    for (const sx of [-1, 1]) {
      k.box('base', [sx * 0.84, 0.9, -1.25], [0.16, 0.36, 0.18], DARK_OAK, { ...W, max: 1 });
      k.box('base', [sx * 0.84, 1.02, -1.25], [0.18, 0.09, 0.2], IRON, { ...IR, max: 0 });
    }
    // Horizontal windlass drum wrapped in coiled pullback rope
    k.tube([
      { p: [-1.02, 0.96, -1.25], r: 0.055, c: IRON, ...IR },
      { p: [-0.74, 0.96, -1.25], r: 0.095, c: OAK, ...W },
      { p: [-0.45, 0.96, -1.25], r: 0.12, c: HEMP, mat: MAT.CLOTH },
      { p: [0.45, 0.96, -1.25], r: 0.12, c: HEMP, mat: MAT.CLOTH },
      { p: [0.74, 0.96, -1.25], r: 0.095, c: OAK, ...W },
      { p: [1.02, 0.96, -1.25], r: 0.055, c: IRON, ...IR },
    ], { b: 'base', c: HEMP, mat: MAT.CLOTH, rough: 0.92, seg: 10, wrinkle: 8, wrinkleAmp: 0.06 });
    // Iron ratchet gear wheel, locking pawl & twin crank handles
    k.torus('base', [-0.96, 0.96, -1.25], 0.175, 0.022, IRON, { rot: [0, 0, Math.PI * 0.5], ...IR, seg: 12, tseg: 4, max: 1 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      k.box('base', [-0.96, 0.96 + S(a) * 0.195, -1.25 + C(a) * 0.195], [0.026, 0.036, 0.026], DARK_STEEL, { rot: [a, 0, 0], ...IR, max: 0 });
    }
    for (const sx of [-1, 1]) {
      k.limb('base', [sx * 1.02, 0.96, -1.25], [sx * 1.04, 1.24, -1.12], 0.022, 0.02, IRON, { ...IR, seg: 6, max: 1 });
      k.limb('base', [sx * 1.04, 1.24, -1.12], [sx * 1.22, 1.24, -1.12], 0.022, 0.022, ASH, { ...W, seg: 6, max: 1 });
    }
    // Iron release trigger hook on rear crossbeam
    k.box('base', [0, 0.78, -1.34], [0.16, 0.18, 0.16], IRON, { ...IR, max: 0 });

    // ---- Team-Colored Gilded Side Pavise Armor Plates & Heraldic Side Pennons ----
    for (const sx of [-1, 1]) {
      // Large angled team-colored side pavise shield plate covering torsion skein & A-frame flank (clear of crew at z = -0.45!)
      k.box('base', [sx * 1.01, 1.24, 0.44], [0.055, 0.84, 1.22], '#d8d8d8', {
        team: 0.96, mat: MAT.LEATHER, rough: 0.54, rot: [0, 0, sx * -0.14],
      });
      // Gilded brass perimeter rails & corner plates
      for (const dy of [-0.41, 0.41]) {
        k.box('base', [sx * (1.01 - dy * 0.14), 1.24 + dy, 0.44], [0.072, 0.044, 1.26], GOLD, { ...BR, rot: [0, 0, sx * -0.14], max: 1 });
      }
      for (const dz of [-0.6, 0.6]) {
        k.box('base', [sx * 1.01, 1.24, 0.44 + dz], [0.072, 0.86, 0.048], GOLD, { ...BR, rot: [0, 0, sx * -0.14], max: 1 });
      }
      // Central embossed golden boss medallion & diagonal wing reliefs on pavise
      k.ball('base', [sx * 1.045, 1.24, 0.44], [0.036, 0.15, 0.15], GOLD, { ...BR, seg: 9, max: 1 });
      k.torus('base', [sx * 1.04, 1.24, 0.44], 0.18, 0.018, BRIGHT_GOLD, { rot: [0, 0, Math.PI * 0.5 - sx * 0.14], ...BR, seg: 12, tseg: 4, max: 0 });
      k.ball('base', [sx * 1.075, 1.24, 0.44], [0.022, 0.06, 0.06], RED, { seg: 6, rough: 0.22, mat: MAT.CHITIN, max: 0 });
      for (const sz of [-1, 1]) {
        k.limb('base', [sx * 1.04, 1.24, 0.44 + sz * 0.2], [sx * 1.02, 1.38, 0.44 + sz * 0.5], 0.02, 0.01, GOLD, { ...BR, seg: 5, max: 0 });
        k.limb('base', [sx * 1.04, 1.24, 0.44 + sz * 0.2], [sx * 1.06, 1.1, 0.44 + sz * 0.5], 0.02, 0.01, GOLD, { ...BR, seg: 5, max: 0 });
      }
      // Steel mounting brackets bolting pavise solidly to uprights & chassis
      k.box('base', [sx * 0.92, 1.12, 0.72], [0.22, 0.07, 0.12], IRON, { ...IR, max: 0 });
      k.box('base', [sx * 0.92, 1.02, 0.02], [0.22, 0.07, 0.12], IRON, { ...IR, max: 0 });

      // Heraldic fluttering team-colored side pennon mounted cleanly atop each upright
      k.limb('base', [sx * 0.84, 2.48, 0.72], [sx * 0.84, 3.04, 0.72], 0.02, 0.016, OAK, { ...W, seg: 6, max: 1 });
      k.ball('base', [sx * 0.84, 3.06, 0.72], 0.032, GOLD, { ...BR, seg: 6, max: 1 });
      const rows = [[], [], []];
      for (let i = 0; i < 5; i++) {
        const f = i / 4, z = 0.71 - f * 0.88, wx = S(f * 5.0 + sx) * 0.065 * f;
        const hh = 0.17 * (1 - 0.55 * f);
        rows[0].push({ p: [sx * 0.84 + wx, 2.86 + hh, z], b: 'base' });
        rows[1].push({ p: [sx * 0.84 + wx * 1.1, 2.86, z], b: 'base' });
        rows[2].push({ p: [sx * 0.84 + wx, 2.86 - hh, z], b: 'base' });
      }
      k.sheet(rows, (v) => (v < 0.12 || v > 0.88 ? GOLD : '#e8e8e8'), {
        team: 1, mat: MAT.CLOTH, rough: 0.86, thick: 0.01, rimCol: GOLD, subdiv: 1, max: 1,
      });
    }

    // ---- Heavy Timber Throwing Arm (`arm` bone, pivot [0, 0.85, 0.55]) ----
    // Main ash/oak throwing beam extending from torsion skein up & back to launch spoon [0, 2.45, -0.75]
    k.tube([
      { p: [0, 0.72, 0.65], r: [0.1, 0.108] },
      { p: [0, 0.85, 0.55], r: [0.105, 0.115] },
      { p: [0, 1.38, 0.12], r: [0.092, 0.1] },
      { p: [0, 1.92, -0.32], r: [0.078, 0.086] },
      { p: [0, 2.34, -0.66], r: [0.068, 0.074] },
    ], { b: 'arm', c: ASH, ...W, seg: 10 });
    // Forged-iron reinforcement bands & brass rivets gripping the throwing beam
    for (const f of [0.18, 0.42, 0.68, 0.88]) {
      const py = 0.85 + f * 1.49, pz = 0.55 - f * 1.21, rad = 0.105 - f * 0.032;
      k.torus('arm', [0, py, pz], [rad + 0.01, rad + 0.014], 0.018, IRON, { rot: [-0.68, 0, 0], ...IR, seg: 10, tseg: 4, max: 1 });
      for (const sx of [-1, 1]) {
        k.ball('arm', [sx * (rad + 0.022), py, pz], 0.012, GOLD, { ...BR, seg: 4, max: 0 });
      }
    }
    // Iron pull-down hook ring on underside of arm
    k.torus('arm', [0, 2.18, -0.66], 0.05, 0.012, IRON, { rot: [0.7, 0, 0], ...IR, seg: 8, tseg: 4, max: 0 });

    // Carved iron-banded launch spoon / cup cradling the pitch pot at [0, 2.45, -0.75]
    k.ball('arm', [0, 2.48, -0.76], [0.275, 0.25, 0.29], DARK_OAK, { seg: 12, from: 0.45, to: 1.0, rot: [-0.25, 0, 0], ...W });
    k.torus('arm', [0, 2.51, -0.76], [0.272, 0.286], 0.026, IRON, { rot: [-0.25, 0, 0], ...IR, seg: 12, tseg: 5, max: 1 });
    // Forged iron basket ribs wrapping beneath the wooden spoon
    for (const sx of [-1, 0, 1]) {
      k.tube([
        { p: [sx * 0.18, 2.52, -0.52], r: 0.018 },
        { p: [sx * 0.14, 2.24, -0.74], r: 0.02 },
        { p: [sx * 0.18, 2.52, -1.0], r: 0.018 },
      ], { b: 'arm', c: IRON, ...IR, seg: 6, max: 0 });
    }

    // ---- Blazing Glowing Pitch Pot (`pot` bone, child of `arm` at [0, 2.45, -0.75]) ----
    // Dark stoneware amphora body nestled snugly inside launch cup
    k.ball('pot', [0, 2.57, -0.76], [0.195, 0.205, 0.195], '#3a302b', { seg: 10, ...W, rough: 0.88 });
    k.torus('pot', [0, 2.75, -0.76], 0.125, 0.026, '#4d3b30', { ...W, seg: 10, tseg: 4, max: 1 });
    // Twin amphora handles & tar-soaked rope net
    for (const sx of [-1, 1]) {
      k.tube([
        { p: [sx * 0.11, 2.74, -0.76], r: 0.016 },
        { p: [sx * 0.21, 2.68, -0.76], r: 0.016 },
        { p: [sx * 0.18, 2.56, -0.76], r: 0.016 },
      ], { b: 'pot', c: '#4d3b30', ...W, seg: 6, max: 0 });
    }
    // Blazing glowing fiery pitch core & roaring flames (glow: 2.8!)
    k.ball('pot', [0, 2.76, -0.76], [0.16, 0.18, 0.16], '#ffd447', { seg: 8, glow: 2.8 });
    k.ball('pot', [0, 2.88, -0.76], [0.105, 0.15, 0.105], '#fff29c', { seg: 7, glow: 3.2, max: 1 });
    // Swirling fiery orange-gold flame tongues rising from pot mouth
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU, r0 = 0.095, hF = 0.26 + (i % 2) * 0.12;
      k.tube([
        { p: [S(a) * r0, 2.74, -0.76 + C(a) * r0], r: 0.052, c: '#ff5a0e', glow: 2.6 },
        { p: [S(a + 0.35) * r0 * 0.72, 2.74 + hF * 0.55, -0.76 + C(a + 0.35) * r0 * 0.72], r: 0.038, c: '#ffaa1e', glow: 2.8 },
        { p: [S(a + 0.6) * r0 * 0.2, 2.74 + hF, -0.76 + C(a + 0.6) * r0 * 0.2], r: 0.008, c: '#fff085', glow: 3.0 },
      ], { b: 'pot', c: '#ff7a14', glow: 2.8, seg: 6, subdiv: 1, max: i < 3 ? 1 : 0 });
    }
    // Dripping molten glowing pitch streaks down amphora sides
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.3;
      k.tube([
        { p: [S(a) * 0.14, 2.74, -0.76 + C(a) * 0.14], r: 0.018 },
        { p: [S(a) * 0.2, 2.62, -0.76 + C(a) * 0.2], r: 0.014 },
        { p: [S(a) * 0.19, 2.52, -0.76 + C(a) * 0.19], r: 0.009 },
      ], { b: 'pot', c: '#ff4b0a', glow: 2.4, seg: 5, subdiv: 1, max: 0 });
    }

    // ---- Armored Roman Siege Engineer Standing Beside the Rear Winch ----
    // Positioned cleanly between front & rear wheels, clear of sled beam & front side pavise
    siegeCrew(k, 'crew', -1.24, -0.42, 0.55, 0.22, 1.02);
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    P.k('pot', 1);
    if (clip === CLIP.DIE) {
      const k = seg(t, 0.05, 0.85);
      P.k('pot', 0.001);
      P.m('base', 0.12 * k, -0.34 * k, -0.1 * k);
      P.r('base', 0.22 * k, 0.18 * k, 0.46 * k);
      P.r('arm', -0.82 * k, 0.32 * k, -0.52 * k);
      P.r('wFR', 0.55 * k, 0.25 * k, 0.38 * k);
      P.r('wFL', -0.4 * k, -0.2 * k, -0.32 * k);
      P.r('wHR', -0.6 * k, 0.18 * k, 0.28 * k);
      P.r('wHL', 0.45 * k, -0.22 * k, -0.35 * k);
      P.m('crew', -0.28 * k, -0.46 * k, -0.2 * k);
      P.r('crew', -1.25 * k, 0, 0.65 * k);
      return;
    }
    if (clip === CLIP.WALK || clip === CLIP.RUN) {
      const spin = clip === CLIP.RUN ? a * 3 : a * 2;
      for (const w of ['wFR', 'wFL', 'wHR', 'wHL']) P.r(w, spin);
      const bob = Math.abs(S(a * 2));
      P.m('base', 0, bob * 0.025, 0);
      P.r('base', S(a * 2) * 0.014, 0, C(a) * 0.018);
      P.r('arm', -0.22 + S(a * 2) * 0.05);
      P.r('crew', 0.1 + S(a * 2) * 0.05, 0, C(a) * 0.03);
      return;
    }
    if (clip === CLIP.ATTACK || clip === CLIP.SPECIAL) {
      const wind = seg(t, 0, 0.44);
      const snap = seg(t, 0.44, 0.55);
      const bounce = bump(t, 0.54, 0.62, 0.78);
      const reset = seg(t, 0.72, 1.0);
      // Arm winds back to -0.68, whips violently forward to +0.72 slamming crossbar, rebounds & resets
      const armX = -0.22 - 0.46 * wind + 1.40 * snap - 0.16 * bounce - 0.94 * reset;
      const kick = bump(t, 0.48, 0.56, 0.86);
      P.r('arm', armX);
      P.k('pot', t < 0.52 ? 1 : 0.001);
      P.m('base', 0, 0.085 * kick, -0.18 * kick);
      P.r('base', -0.04 * wind * (1 - snap) - 0.095 * kick);
      for (const w of ['wFR', 'wFL', 'wHR', 'wHL']) P.r(w, -0.28 * kick);
      P.r('crew', 0.16 * wind * (1 - snap) - 0.14 * kick, 0.14 * wind * (1 - snap));
      return;
    }
    // IDLE / GUARD / TAUNT / fallback
    P.r('arm', -0.22 + s * 0.025);
    P.r('crew', s * 0.02, 0, C(a) * 0.015);
  },
};

// ============================================================================
// 2. BALLISTA — Heavy Roman Scorpio / Torsion Ballista (T.BALLISTA = 13)
// ============================================================================
export const ballista = {
  scale: 0.94,
  skeleton() {
    return new Skeleton()
      .bone('base', null, 0, 0.5, 0)
      .bone('carriage', 'base', 0, 1.05, 0)
      .bone('bowR', 'carriage', -0.42, 1.12, 0.65)
      .bone('bowL', 'carriage', 0.42, 1.12, 0.65)
      .bone('slider', 'carriage', 0, 1.14, 0.1)
      .bone('bolt', 'slider', 0, 1.14, 0.1)
      .bone('wR', 'base', -0.95, 0.45, 0.25)
      .bone('wL', 'base', 0.95, 0.45, 0.25)
      .bone('crew', 'base', 0, 0, -1.05);
  },
  build(k) {
    // ---- 2 Iron-Rimmed Spoked Oak Wheels ----
    siegeWheel(k, 'wR', -0.95, 0.45, 0.25, 0.45, 0.1, 8);
    siegeWheel(k, 'wL', 0.95, 0.45, 0.25, 0.45, 0.1, 8);

    // ---- Heavy 2-Wheeled Oak Gun-Carriage & Rear Trail Spade (`base` bone) ----
    // Heavy main axle spanning between wheels at [0, 0.45, 0.25]
    k.box('base', [0, 0.45, 0.25], [1.9, 0.13, 0.14], DARK_OAK, { ...W });
    for (const sx of [-1, 1]) {
      // Twin sturdy oak carriage trail cheeks sweeping back & down to rear trail spade
      k.tube([
        { p: [sx * 0.42, 0.56, 0.52], r: [0.075, 0.09] },
        { p: [sx * 0.38, 0.53, 0.25], r: [0.082, 0.098] },
        { p: [sx * 0.22, 0.3, -0.32], r: [0.072, 0.085] },
        { p: [sx * 0.12, 0.11, -0.74], r: [0.068, 0.075] },
      ], { b: 'base', c: OAK, ...W, seg: 8 });
      // Iron axle clamp bracket
      k.box('base', [sx * 0.38, 0.5, 0.25], [0.18, 0.22, 0.17], IRON, { ...IR, max: 1 });
      k.ball('base', [sx * 0.48, 0.51, 0.25], 0.015, GOLD, { ...BR, seg: 5, max: 0 });
      // Angled front stabilizing strut up to pedestal
      k.limb('base', [sx * 0.4, 0.58, 0.42], [sx * 0.12, 0.92, 0.1], 0.048, 0.044, DARK_OAK, { ...W, seg: 6, max: 1 });
    }
    // Heavy forged-iron rear trail spade anchoring carriage to the ground (clear of crew at z = -1.05!)
    k.box('base', [0, 0.12, -0.74], [0.56, 0.14, 0.22], DARK_OAK, { ...W });
    k.box('base', [0, 0.06, -0.78], [0.64, 0.12, 0.06], IRON, { rot: [-0.35, 0, 0], ...IR, max: 1 });
    for (const sx of [-1, 1]) {
      k.ball('base', [sx * 0.24, 0.12, -0.82], 0.016, GOLD, { ...BR, seg: 5, max: 0 });
    }
    // Central oak pedestal column + bronze swivel yoke supporting `carriage` at [0, 1.05, 0]
    k.tube([
      { p: [0, 0.46, 0.24], r: 0.125 },
      { p: [0, 0.76, 0.11], r: 0.11 },
      { p: [0, 1.02, 0], r: 0.105 },
    ], { b: 'base', c: DARK_OAK, ...W, seg: 10 });
    k.torus('base', [0, 0.99, 0], 0.118, 0.022, BRONZE, { ...BZ, seg: 12, tseg: 5, max: 1 });
    // Rear diagonal pedestal support brace
    k.limb('base', [0, 0.34, -0.26], [0, 0.92, -0.02], 0.062, 0.056, OAK, { ...W, seg: 7, max: 1 });
    // Forged-iron U-yoke cradling carriage pivot
    for (const sx of [-1, 1]) {
      k.box('base', [sx * 0.13, 1.05, 0], [0.032, 0.14, 0.14], IRON, { ...IR, max: 1 });
      k.ball('base', [sx * 0.155, 1.05, 0], 0.02, GOLD, { ...BR, seg: 5, max: 0 });
    }

    // ---- Slotted Hardwood Stock / Trough & Brass Ratchet Winch (`carriage` bone) ----
    // Main slotted oak stock bed (`mensa`) extending from rear winch (-0.78) through front frame (+0.86)
    k.box('carriage', [0, 1.06, 0.04], [0.22, 0.11, 1.66], OAK, { ...W });
    // Twin raised hardwood guide rails flanking the recessed steel-lined bolt channel
    for (const sx of [-1, 1]) {
      k.box('carriage', [sx * 0.088, 1.135, 0.04], [0.048, 0.055, 1.64], DARK_OAK, { ...W, max: 1 });
      // Brass side trim bar & rivets along the stock
      k.box('carriage', [sx * 0.114, 1.07, -0.08], [0.012, 0.036, 1.28], GOLD, { ...BR, max: 0 });
    }
    // Polished steel bolt channel floor lining
    k.box('carriage', [0, 1.116, 0.04], [0.125, 0.014, 1.62], STEEL, { ...M, max: 1 });

    // Rear brass-and-iron ratchet winch & winding cranks at z = -0.76
    k.box('carriage', [0, 1.07, -0.78], [0.3, 0.16, 0.12], IRON, { ...IR, max: 1 });
    k.tube([
      { p: [-0.22, 1.07, -0.76], r: 0.032, c: IRON, ...IR },
      { p: [-0.12, 1.07, -0.76], r: 0.052, c: HEMP, mat: MAT.CLOTH },
      { p: [0.12, 1.07, -0.76], r: 0.052, c: HEMP, mat: MAT.CLOTH },
      { p: [0.22, 1.07, -0.76], r: 0.032, c: IRON, ...IR },
    ], { b: 'carriage', c: HEMP, mat: MAT.CLOTH, seg: 8, max: 1 });
    k.torus('carriage', [-0.18, 1.07, -0.76], 0.072, 0.014, GOLD, { rot: [0, 0, Math.PI * 0.5], ...BR, seg: 10, tseg: 4, max: 0 });
    for (const sx of [-1, 1]) {
      k.limb('carriage', [sx * 0.21, 1.07, -0.76], [sx * 0.22, 1.22, -0.82], 0.015, 0.014, IRON, { ...IR, seg: 5, max: 0 });
      k.limb('carriage', [sx * 0.22, 1.22, -0.82], [sx * 0.31, 1.22, -0.82], 0.015, 0.015, ASH, { ...W, seg: 5, max: 0 });
    }

    // ---- Iron-Framed Front Torsion Box (`modiolus`) & Twin Vertical Torsion Rope Springs ----
    // Upper and lower heavy timber-and-iron lintel beams at z = 0.65
    for (const ly of [0.78, 1.46]) {
      k.box('carriage', [0, ly, 0.65], [1.34, 0.11, 0.28], DARK_OAK, { ...W });
      k.box('carriage', [0, ly, 0.65], [1.36, 0.055, 0.3], IRON, { ...IR, max: 1 });
    }
    // 4 vertical forged-iron frame stanchions creating the central firing slot
    for (const sx of [-0.63, -0.2, 0.2, 0.63]) {
      k.box('carriage', [sx, 1.12, 0.65], [0.068, 0.68, 0.22], IRON, { ...IR, max: 1 });
    }
    // Twin reinforced brass-capped cylindrical vertical torsion rope springs at x = ±0.42, z = 0.65
    for (const sx of [-1, 1]) {
      const tx = sx * 0.42;
      k.tube([
        { p: [tx, 0.8, 0.65], r: 0.112 },
        { p: [tx, 1.12, 0.65], r: 0.124 },
        { p: [tx, 1.44, 0.65], r: 0.112 },
      ], { b: 'carriage', c: HEMP, mat: MAT.CLOTH, rough: 0.94, seg: 12, wrinkle: 10, wrinkleAmp: 0.07 });
      // Cast-bronze cylindrical tensioning caps (modiolus) & iron lever crossbars at top & bottom
      for (const cy of [0.74, 1.5]) {
        k.torus('carriage', [tx, cy, 0.65], 0.118, 0.026, GOLD, { ...BR, seg: 12, tseg: 5, max: 1 });
        k.ball('carriage', [tx, cy + (cy > 1 ? 0.025 : -0.025), 0.65], [0.11, 0.032, 0.11], BRONZE, { ...BZ, seg: 8, max: 1 });
        k.box('carriage', [tx, cy + (cy > 1 ? 0.048 : -0.048), 0.65], [0.26, 0.03, 0.034], IRON, { rot: [0, sx * 0.4, 0], ...IR, max: 0 });
      }
      // Diagonal iron tensioning braces tying front frame back to stock
      k.limb('carriage', [sx * 0.58, 1.12, 0.56], [sx * 0.1, 1.06, -0.22], 0.024, 0.022, IRON, { ...IR, seg: 6, max: 1 });
    }
    // Ornate golden legion eagle-crest sighting arch atop the central firing window
    k.torus('carriage', [0, 1.54, 0.66], 0.09, 0.016, GOLD, { rot: [Math.PI * 0.5, 0, 0], ...BR, seg: 10, tseg: 4, max: 0 });
    k.ball('carriage', [0, 1.64, 0.66], [0.036, 0.044, 0.036], BRIGHT_GOLD, { ...BR, seg: 6, max: 0 });

    // ---- Gilded Team-Colored Front Mantlet Shield Plates ----
    for (const sx of [-1, 1]) {
      k.box('carriage', [sx * 0.47, 1.14, 0.84], [0.56, 0.78, 0.048], '#dcdcdc', {
        team: 0.96, mat: MAT.LEATHER, rough: 0.52, rot: [0, sx * -0.24, 0],
      });
      // Golden perimeter rim bars & central golden boss + thunderbolt bars
      for (const dy of [-0.38, 0.38]) {
        k.box('carriage', [sx * 0.47, 1.14 + dy, 0.84], [0.58, 0.04, 0.062], GOLD, { ...BR, rot: [0, sx * -0.24, 0], max: 1 });
      }
      k.ball('carriage', [sx * 0.47, 1.14, 0.875], [0.095, 0.095, 0.035], GOLD, { ...BR, seg: 8, max: 1 });
      k.ball('carriage', [sx * 0.47, 1.14, 0.9], 0.04, RED, { seg: 6, rough: 0.2, mat: MAT.CHITIN, max: 0 });
      for (const sy of [-1, 1]) {
        k.limb('carriage', [sx * 0.36, 1.14 + sy * 0.08, 0.88], [sx * 0.64, 1.14 + sy * 0.28, 0.82], 0.015, 0.008, BRIGHT_GOLD, { ...BR, seg: 4, max: 0 });
      }
    }

    // ---- Sweeping Laminated Ash-Wood & Iron-Tipped Throwing Arms (`bowR`, `bowL`) ----
    for (const [bName, sx] of [['bowR', -1], ['bowL', 1]]) {
      k.tube([
        { p: [sx * 0.42, 1.12, 0.65], r: [0.056, 0.066] },
        { p: [sx * 0.72, 1.125, 0.6], r: [0.048, 0.058] },
        { p: [sx * 1.06, 1.135, 0.52], r: [0.038, 0.045] },
        { p: [sx * 1.36, 1.14, 0.43], r: [0.026, 0.03], c: IRON, ...IR },
      ], { b: bName, c: ASH, ...W, seg: 9 });
      // Iron & brass arm reinforcement bands
      for (const f of [0.35, 0.72]) {
        const px = sx * (0.42 + f * 0.94), pz = 0.65 - f * 0.22;
        k.torus(bName, [px, 1.13, pz], 0.052 - f * 0.016, 0.01, GOLD, { rot: [0, sx * 0.22, Math.PI * 0.5], ...BR, seg: 8, tseg: 4, max: 1 });
      }
      // Sculpted bronze horned string-nock tip
      k.ball(bName, [sx * 1.38, 1.14, 0.425], [0.038, 0.034, 0.034], GOLD, { ...BR, seg: 7, max: 1 });
      k.limb(bName, [sx * 1.37, 1.14, 0.43], [sx * 1.44, 1.14, 0.48], 0.016, 0.007, IRON, { ...IR, seg: 5, max: 0 });
    }

    // ---- Crisp Taut Crossed-Ribbon Bowstring Skinned Across `bowR` -> `slider` -> `bowL` ----
    const strPts = [
      { p: [-1.36, 1.14, 0.43], b: 'bowR' },
      { p: [0, 1.14, 0.1], b: 'slider' },
      { p: [1.36, 1.14, 0.43], b: 'bowL' },
    ];
    // Vertical + horizontal crossed ribbons so bowstring stays crisp from side AND overhead top views
    k.sheet([
      strPts.map(({ p, b }) => ({ p: [p[0], p[1] + 0.011, p[2]], b })),
      strPts.map(({ p, b }) => ({ p: [p[0], p[1] - 0.011, p[2]], b })),
    ], '#ede3cc', { mat: MAT.CLOTH, rough: 0.85, subdiv: 1, max: 1 });
    k.sheet([
      strPts.map(({ p, b }) => ({ p: [p[0], p[1], p[2] + 0.011], b })),
      strPts.map(({ p, b }) => ({ p: [p[0], p[1], p[2] - 0.011], b })),
    ], '#ede3cc', { mat: MAT.CLOTH, rough: 0.85, subdiv: 1, max: 1 });

    // ---- Sliding Trigger Nut (`slider`) & Heavy Gleaming Siege Bolt (`bolt`) ----
    k.box('slider', [0, 1.135, 0.05], [0.165, 0.072, 0.22], DARK_OAK, { ...W });
    k.box('slider', [0, 1.16, 0.08], [0.12, 0.036, 0.09], IRON, { ...IR, max: 1 });
    // Twin bronze string-claw hooks gripping bowstring
    for (const sx of [-1, 1]) {
      k.box('slider', [sx * 0.044, 1.165, 0.11], [0.022, 0.044, 0.042], GOLD, { ...BR, max: 0 });
    }

    // Heavy siege bolt (`bolt` child of `slider`): turned ash shaft + massive steel bodkin spearhead + 3 metal fins
    k.limb('bolt', [0, 1.182, 0.1], [0, 1.182, 1.18], 0.022, 0.024, ASH, { ...W, seg: 7 });
    k.torus('bolt', [0, 1.182, 1.15], 0.028, 0.008, GOLD, { rot: [Math.PI * 0.5, 0, 0], ...BR, seg: 8, tseg: 4, max: 0 });
    // Massive forged-steel heavy bodkin spearhead
    k.blade('bolt', [0, 1.182, 1.16], 0.4, 0.086, 0.058, 0.036, '#e4eaf2', { metal: 0.95, rough: 0.18, mat: MAT.STEEL, tip: 0.22 });
    k.blade('bolt', [0, 1.182, 1.16], 0.4, 0.086, 0.058, 0.036, '#d6dde6', { rot: [0, 0, Math.PI * 0.5], metal: 0.95, rough: 0.18, mat: MAT.STEEL, tip: 0.22, max: 1 });
    // 3 radial metal stabilizer tail fins (generous clearance above trough rails)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      k.box('bolt', [S(a) * 0.046, 1.182 + C(a) * 0.046, 0.26], [0.008, 0.072, 0.22], '#d4d4d4', {
        team: 0.9, rot: [0, 0, -a], metal: 0.65, rough: 0.35, mat: MAT.STEEL, sharp: true, max: 1,
      });
    }

    // ---- Armored Crewman Sighting Behind the Stock (`crew` at [0, 0, -1.05]) ----
    siegeCrew(k, 'crew', 0, -1.05, 0, 0.26, 1.06);
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    P.k('bolt', 1);
    if (clip === CLIP.DIE) {
      const k = seg(t, 0.05, 0.85);
      P.k('bolt', 0.001);
      P.m('base', 0.1 * k, -0.32 * k, -0.14 * k);
      P.r('base', 0.32 * k, 0.24 * k, 0.72 * k);
      P.r('carriage', 0.42 * k, -0.38 * k, 0.28 * k);
      P.r('bowR', 0, 0.35 * k, -0.3 * k);
      P.r('bowL', 0, -0.35 * k, 0.3 * k);
      P.r('wR', 0.4 * k, 0.2 * k, 0.35 * k);
      P.r('wL', -0.45 * k, -0.2 * k, -0.35 * k);
      P.m('crew', 0.18 * k, -0.46 * k, -0.35 * k);
      P.r('crew', -1.35 * k, 0.2 * k, -0.32 * k);
      return;
    }
    if (clip === CLIP.WALK || clip === CLIP.RUN) {
      const spin = clip === CLIP.RUN ? a * 3 : a * 2;
      P.r('wR', spin); P.r('wL', spin);
      P.m('base', 0, Math.abs(S(a * 2)) * 0.025, 0);
      P.r('base', S(a * 2) * 0.015, 0, C(a) * 0.02);
      P.r('carriage', -0.02 + S(a * 2) * 0.02);
      P.r('bowR', 0, -0.08); P.r('bowL', 0, 0.08);
      P.m('slider', 0, 0, -0.1);
      P.r('crew', 0.12 + S(a * 2) * 0.05, 0, C(a) * 0.03);
      return;
    }
    if (clip === CLIP.ATTACK || clip === CLIP.SPECIAL) {
      const pull = seg(t, 0, 0.45) * (1 - seg(t, 0.45, 0.5));
      const snap = bump(t, 0.46, 0.51, 0.74);
      const kick = bump(t, 0.46, 0.53, 0.82);
      const recock = seg(t, 0.74, 1.0) * 0.22;
      const draw = pull + recock;
      P.m('slider', 0, 0, -0.6 * draw + 0.06 * snap);
      // bowR (-X) bends backward with negative ry; bowL (+X) bends backward with positive ry
      P.r('bowR', 0, -0.36 * draw + 0.1 * snap);
      P.r('bowL', 0, 0.36 * draw - 0.1 * snap);
      P.k('bolt', t < 0.5 ? 1 : 0.001);
      P.m('carriage', 0, 0.02 * kick, -0.14 * kick);
      P.r('carriage', -0.06 * draw - 0.11 * kick);
      P.r('wR', -0.18 * kick); P.r('wL', -0.18 * kick);
      P.r('crew', 0.14 * pull - 0.15 * kick);
      return;
    }
    // IDLE / GUARD / TAUNT / fallback — slight ready draw
    const ready = 0.22 + s * 0.025;
    P.m('slider', 0, 0, -0.58 * ready);
    P.r('bowR', 0, -0.34 * ready);
    P.r('bowL', 0, 0.34 * ready);
    P.r('carriage', -0.03 + s * 0.015, s * 0.04);
    P.r('crew', 0.06 + s * 0.02, s * 0.03);
  },
};

// ============================================================================
// 3. BANNER — Roman Aquila Centurion Standard-Bearer (T.BANNER = 14)
// ============================================================================
export const banner = {
  skeleton: () => humanBones().bone('flag', 'handL', 0.257, 2.25, 0.08),
  build(k) {
    const WOLF = '#7a7368', WOLF_DARK = '#4a443d', WOLF_LIGHT = '#b8b0a0', FANG = '#f4eedd';
    humanBody(k, {
      torso: '#c8c8c8', torsoTeam: 0.92, torsoMat: MAT.CLOTH,
      sleeve: '#d2d2d2', sleeveTeam: 0.95, sleeveMat: MAT.CLOTH,
      calf: SKIN, shoe: LEATHER, sandal: true,
    });

    // ---- Bronze Shin Greaves, Embossed Knee Poleyns & Caligae Straps ----
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      for (const y of [0.095, 0.14, 0.18]) {
        k.torus('shin' + n, [x * 0.107, y, 0.002], [0.046, 0.048], 0.007, DARK_LEATHER, { mat: MAT.LEATHER, rough: 0.62, seg: 10, tseg: 4, max: 0 });
      }
      k.tube([
        { p: [x * 0.107, 0.19, 0.018], r: [0.046, 0.038] },
        { p: [x * 0.106, 0.34, 0.02], r: [0.058, 0.046] },
        { p: [x * 0.105, 0.485, 0.024], r: [0.058, 0.046] },
      ], { b: 'shin' + n, c: GOLD, ...BR, seg: 10, capA: false, capB: false, max: 1 });
      // Sculpted bronze knee poleyn with central embossed crest
      k.ball('shin' + n, [x * 0.105, 0.508, 0.046], [0.06, 0.058, 0.044], GOLD, { seg: 9, rot: [0.14, 0, 0], ...BR, max: 1 });
      k.box('shin' + n, [x * 0.105, 0.508, 0.084], [0.015, 0.076, 0.016], BRIGHT_GOLD, { ...BR, max: 0 });
    }

    // ---- Sculpted Gilded Bronze Muscled Cuirass (`lorica musculata`) ----
    k.tube([
      { p: [0, 1.0, 0.008], r: [0.168, 0.128] },
      { p: [0, 1.15, 0.014], r: [0.178, 0.138] },
      { p: [0, 1.32, 0.018], r: [0.214, 0.152] },
      { p: [0, 1.425, 0.008], r: [0.2, 0.132] },
      { p: [0, 1.475, 0.002], r: [0.106, 0.096] },
    ], {
      b: 'torso', c: '#d6a244', ...BZ, seg: 14, capA: false, capB: false,
      profile: (a, f) => {
        const chest = Math.exp(-Math.pow((f - 0.65) / 0.18, 2));
        const pec = Math.max(0, -S(a)) * 0.065 * chest * (0.65 + 0.35 * C(a * 2));
        return 1 + pec;
      },
    });
    // Sculpted bronze pectoral plates, abdominal muscle reliefs & gilded gorgoneion chest medallion
    for (const sx of [-1, 1]) {
      k.ball('torso', [sx * 0.082, 1.32, 0.136], [0.082, 0.066, 0.036], GOLD, { seg: 9, ...BR, max: 1 });
      for (let i = 0; i < 3; i++) {
        k.ball('torso', [sx * 0.046, 1.2 - i * 0.056, 0.138 - i * 0.004], [0.038, 0.026, 0.02], BRONZE, { seg: 6, ...BZ, max: 0 });
      }
    }
    k.torus('torso', [0, 1.476, 0.002], [0.104, 0.094], 0.012, BRIGHT_GOLD, { ...BR, seg: 12, tseg: 5, max: 1 });
    // Central embossed chest eagle/medallion relief
    k.ball('torso', [0, 1.325, 0.165], [0.044, 0.044, 0.016], BRIGHT_GOLD, { ...BR, seg: 8, max: 1 });
    k.ball('torso', [0, 1.325, 0.178], 0.018, RED, { seg: 6, rough: 0.2, mat: MAT.CHITIN, max: 0 });

    // Iconic officer team-colored command sash (`cinctorium`) tied crisply around waist
    k.torus('torso', [0, 1.075, 0.01], [0.182, 0.144], 0.026, '#e2e2e2', { team: 1, mat: MAT.CLOTH, rough: 0.88, seg: 14, tseg: 5, max: 1 });
    k.ball('torso', [0.145, 1.06, 0.112], [0.045, 0.042, 0.034], '#ececec', { team: 1, mat: MAT.CLOTH, seg: 7, max: 1 });
    k.box('hips', [0.165, 0.9, 0.125], [0.068, 0.28, 0.014], '#e2e2e2', { team: 1, mat: MAT.CLOTH, rot: [-0.14, 0.45, -0.1], max: 0 });
    k.box('hips', [0.175, 0.76, 0.142], [0.07, 0.032, 0.016], GOLD, { ...BR, rot: [-0.14, 0.45, -0.1], max: 0 });

    // Ornate gilded bronze shoulder pauldrons + scalloped pteruges + bronze forearm bracers
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      for (let i = 0; i < 3; i++) {
        k.ball('arm' + n, [x * (0.195 + i * 0.016), 1.448 - i * 0.042, 0.004], [0.098 - i * 0.004, 0.052, 0.108 - i * 0.004], i % 2 ? BRIGHT_GOLD : GOLD, {
          seg: 10, to: 0.56, rot: [0, 0, x * (-0.18 - i * 0.09)], ...BR, max: 1,
        });
      }
      // Leather & gold subarmalis shoulder strips
      for (let si = 0; si < 5; si++) {
        const sa = -1.0 + (si / 4) * 2.0;
        k.box('arm' + n, [x * (0.232 + C(sa) * 0.068), 1.3, 0.004 + S(sa) * 0.072], [0.012, 0.072, 0.03], '#5c2214', { rot: [0, -x * sa, x * 0.22], mat: MAT.LEATHER, max: 0 });
      }
      // Chased bronze forearm bracer
      k.tube([
        { p: [x * 0.251, 1.045, 0.005], r: 0.056 },
        { p: [x * 0.255, 0.925, 0.009], r: 0.044 },
      ], { b: 'fore' + n, c: BRONZE, ...BZ, seg: 10, capA: false, capB: false, max: 1 });
    }

    // ---- Pleated Team-Colored Tunic Skirt, Ornate Belt & 12 Gilded Pteruges ----
    skirt(k, 1.0, 0.6, 0.182, 0.246, '#d8d8d8', { team: 0.96, pleats: 14, pleatAmp: 0.026 });
    k.tube([{ p: [0, 0.625, 0], r: [0.245, 0.232] }, { p: [0, 0.598, 0], r: [0.25, 0.236] }], { b: 'hips', c: GOLD, ...BR, seg: 14, capA: false, capB: false, max: 1 });
    k.tube([{ p: [0, 0.96, 0.005], r: [0.186, 0.146] }, { p: [0, 1.025, 0.005], r: [0.182, 0.142] }], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.56, seg: 12, capA: false, capB: false, max: 1 });
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * TAU, sa = S(a), ca = C(a);
      k.box('hips', [sa * 0.232, 0.825, 0.005 + ca * 0.205], [0.046, 0.255, 0.015], '#5c2614', { rot: [-0.22, a, 0], mat: MAT.LEATHER, rough: 0.62, max: 1 });
      k.ball('hips', [sa * 0.256, 0.704, 0.005 + ca * 0.232], [0.02, 0.02, 0.012], BRIGHT_GOLD, { ...BR, seg: 6, max: 0 });
    }
    // Gladius scabbard on right hip
    k.tube([
      { p: [-0.198, 0.98, 0.04], r: [0.028, 0.015] },
      { p: [-0.208, 0.75, -0.05], r: [0.026, 0.014] },
      { p: [-0.214, 0.58, -0.12], r: [0.012, 0.01], c: GOLD, ...BR },
    ], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, seg: 7, max: 0 });

    // ---- Iconic Wolf-Pelt Cloak (`cape`) & Knotted Wolf Forepaws (`torso`) ----
    // Draped fur-backed cloak with team-colored crimson/faction silk inner lining!
    {
      const rows = [
        [{ p: [-0.22, 1.44, -0.09], b: 'torso' }, { p: [0, 1.46, -0.11], b: 'torso' }, { p: [0.22, 1.44, -0.09], b: 'torso' }],
        [{ p: [-0.26, 1.32, -0.155], b: 'cape' }, { p: [0, 1.34, -0.175], b: 'cape' }, { p: [0.26, 1.32, -0.155], b: 'cape' }],
        [{ p: [-0.31, 0.96, -0.225], b: 'cape' }, { p: [0, 0.96, -0.255], b: 'cape' }, { p: [0.31, 0.96, -0.225], b: 'cape' }],
        [{ p: [-0.35, 0.56, -0.28], b: 'cape' }, { p: [0, 0.52, -0.32], b: 'cape' }, { p: [0.35, 0.56, -0.28], b: 'cape' }],
        [{ p: [-0.32, 0.28, -0.31], b: 'cape' }, { p: [0, 0.22, -0.35], b: 'cape' }, { p: [0.32, 0.28, -0.31], b: 'cape' }],
      ];
      k.sheet(rows, (v) => (v > 0.72 ? WOLF_DARK : WOLF), {
        mat: MAT.FUR, rough: 0.96, thick: 0.022, subdiv: 1,
        backCol: '#dfdfdf', backTeam: 0.96, backMat: MAT.CLOTH, rimCol: WOLF_LIGHT,
      });
    }
    // Thick wolf-fur shoulder mantle collar & knotted wolf forepaws pinned across upper chest
    k.tube([
      { p: [-0.23, 1.42, 0.07], r: [0.068, 0.056] },
      { p: [-0.24, 1.46, -0.06], r: [0.078, 0.064] },
      { p: [0, 1.48, -0.125], r: [0.088, 0.072] },
      { p: [0.24, 1.46, -0.06], r: [0.078, 0.064] },
      { p: [0.23, 1.42, 0.07], r: [0.068, 0.056] },
    ], { b: 'torso', c: WOLF, mat: MAT.FUR, rough: 0.96, seg: 9, wrinkle: 5, wrinkleAmp: 0.09, max: 1 });
    for (const sx of [-1, 1]) {
      k.tube([
        { p: [sx * 0.22, 1.43, 0.08], r: 0.044 },
        { p: [sx * 0.13, 1.42, 0.148], r: 0.036 },
        { p: [sx * 0.04, 1.4, 0.158], r: 0.032, c: WOLF_DARK },
      ], { b: 'torso', c: WOLF_LIGHT, mat: MAT.FUR, rough: 0.95, seg: 7, max: 1 });
    }
    // Ornate golden wolf-pelt chest brooch clasp
    k.ball('torso', [0, 1.405, 0.168], [0.034, 0.034, 0.018], BRIGHT_GOLD, { ...BR, seg: 8, max: 1 });

    // ---- Imperial Centurion Helmet, Wolf-Head Hood Crest & Broad Transverse Plume (`head`) ----
    k.ball('head', [0, 1.705, 0.005], [0.106, 0.114, 0.122], GOLD, { seg: 12, to: 0.55, ...BR });
    k.torus('head', [0, 1.692, 0.006], [0.109, 0.124], 0.012, BRIGHT_GOLD, { ...BR, seg: 12, tseg: 5, max: 1 });
    // Sculpted cheekplates (bucculae) & rear neck guard
    for (const x of [-1, 1]) {
      k.box('head', [x * 0.088, 1.622, 0.056], [0.014, 0.114, 0.072], GOLD, { taper: 1.22, rot: [0.08, x * 0.2, x * -0.14], ...BR, max: 1 });
    }
    // Wolf-head / wolf-skull hood pelt crowning the helmet brow (iconic Roman Signifer / Aquilifer!)
    k.ball('head', [0, 1.755, 0.012], [0.118, 0.095, 0.135], WOLF, { seg: 11, to: 0.62, mat: MAT.FUR, rough: 0.96, max: 1 });
    // Snarling wolf snout & upper jaw crest projecting cleanly over helmet visor
    k.tube([
      { p: [0, 1.765, 0.075], r: [0.068, 0.056] },
      { p: [0, 1.748, 0.155], r: [0.048, 0.042] },
      { p: [0, 1.735, 0.205], r: [0.028, 0.026], c: '#231e1b' },
    ], { b: 'head', c: WOLF_LIGHT, mat: MAT.FUR, rough: 0.95, seg: 8, max: 1 });
    // Sculpted wolf eyes (dark amber sockets), pointed furry ears & pale ivory fangs!
    for (const sx of [-1, 1]) {
      // Pointed wolf ears framing the helmet temples
      k.tube([
        { p: [sx * 0.086, 1.78, 0.02], r: [0.032, 0.022] },
        { p: [sx * 0.112, 1.855, 0.018], r: [0.02, 0.014] },
        { p: [sx * 0.124, 1.905, 0.016], r: 0.006 },
      ], { b: 'head', c: WOLF_DARK, mat: MAT.FUR, rough: 0.96, seg: 6, max: 1 });
      // Ivory upper canine fangs framing the officer's brow
      k.limb('head', [sx * 0.042, 1.732, 0.165], [sx * 0.04, 1.695, 0.172], 0.0085, 0.0025, FANG, { mat: MAT.CHITIN, rough: 0.35, seg: 5, max: 0 });
      k.ball('head', [sx * 0.052, 1.768, 0.12], 0.012, '#1d1612', { seg: 5, rough: 0.2, mat: MAT.CHITIN, max: 0 });
    }

    // Broad TRANSVERSE Golden-Trimmed Centurion Plume (`crista transversa` along X — unmistakable from overhead!)
    k.box('head', [0, 1.845, -0.02], [0.24, 0.036, 0.028], GOLD, { ...BR, max: 1 });
    {
      const rows = [[], [], []], n = k.detail === 0 ? 13 : 6;
      for (let i = 0; i < n; i++) {
        const a = -1.25 + (i / (n - 1)) * 2.5;
        const r0 = 0.115, r1 = 0.195, r2 = 0.268;
        rows[0].push({ p: [S(a) * r0, 1.78 + C(a) * r0, -0.02], b: 'head' });
        rows[1].push({ p: [S(a) * r1, 1.78 + C(a) * r1, -0.02], b: 'head' });
        rows[2].push({ p: [S(a) * r2, 1.78 + C(a) * r2, -0.02], b: 'head' });
      }
      k.sheet(rows, (v) => (v > 0.72 ? '#f6d878' : '#e0e0e0'), {
        team: 1, rough: 0.9, mat: MAT.FUR, thick: 0.044, subdiv: 1,
      });
      // Golden outer crest trim arch crowning the transverse plume
      const trim = [];
      for (let i = 0; i < n; i++) {
        const a = -1.2 + (i / (n - 1)) * 2.4, rT = 0.27;
        trim.push({ p: [S(a) * rT, 1.78 + C(a) * rT, -0.02], r: 0.014 });
      }
      k.tube(trim, { b: 'head', c: BRIGHT_GOLD, ...BR, seg: 5, subdiv: 1, max: 1 });
    }

    // ---- Gleaming Officer Gladius in `handR` ----
    k.blade('handR', [-0.257, 0.87, 0.09], 0.54, 0.056, 0.046, 0.016, '#e8edf4', { metal: 0.95, rough: 0.16, mat: MAT.STEEL, tip: 0.74, leaf: -0.05 });
    k.ball('handR', [-0.257, 0.87, 0.086], [0.064, 0.025, 0.024], GOLD, { ...BR, seg: 8, max: 1 });
    k.tube([{ p: [-0.257, 0.87, 0.072], r: 0.018 }, { p: [-0.257, 0.87, -0.04], r: 0.016 }], { b: 'handR', c: '#ede0c2', mat: MAT.CHITIN, rough: 0.42, seg: 8, wrinkle: 4, wrinkleAmp: 0.12, max: 0 });
    k.ball('handR', [-0.257, 0.87, -0.062], [0.034, 0.034, 0.03], BRIGHT_GOLD, { ...BR, seg: 8, max: 1 });

    // ---- Towering Golden Roman Aquila Eagle Standard (`handL` & `flag`) ----
    const sx0 = 0.257, sz0 = 0.075;
    // Iron-shod oak standard pole seated squarely in handL's grip, reaching y = 2.84 (Aquila top y ≈ 3.16!)
    k.tube([
      { p: [sx0, 0.08, sz0], r: 0.021 },
      { p: [sx0, 0.88, sz0], r: 0.023, c: DARK_LEATHER, mat: MAT.LEATHER },
      { p: [sx0, 1.65, sz0], r: 0.021, c: OAK, ...W },
      { p: [sx0, 2.55, sz0], r: 0.02, c: OAK, ...W },
      { p: [sx0, 2.84, sz0], r: 0.026, c: GOLD, ...BR },
    ], { b: 'handL', c: OAK, ...W, seg: 8 });
    // Pointed forged-iron & brass butt-spike at bottom of pole
    k.tube([{ p: [sx0, 0.14, sz0], r: 0.024 }, { p: [sx0, -0.03, sz0], r: 0.004 }], { b: 'handL', c: STEEL, ...M, seg: 6, max: 1 });
    // Twin golden grip collars framing `handL`
    for (const gy of [0.78, 0.98]) {
      k.torus('handL', [sx0, gy, sz0], 0.027, 0.008, GOLD, { ...BR, seg: 9, tseg: 4, max: 0 });
    }

    // 3 Gleaming Golden Phalerae War-Discs cleanly stacked below the vexillum banner
    for (const py of [1.14, 1.32, 1.5]) {
      k.ball('handL', [sx0, py, sz0], [0.068, 0.068, 0.024], GOLD, { ...BR, seg: 9, max: 1 });
      k.torus('handL', [sx0, py, sz0], 0.07, 0.011, BRIGHT_GOLD, { rot: [Math.PI * 0.5, 0, 0], ...BR, seg: 10, tseg: 4, max: 0 });
      k.ball('handL', [sx0, py, sz0 + 0.022], 0.02, RED, { seg: 6, rough: 0.2, mat: MAT.CHITIN, max: 0 });
      k.ball('handL', [sx0, py, sz0 - 0.022], 0.02, RED, { seg: 6, rough: 0.2, mat: MAT.CHITIN, max: 0 });
    }

    // Ornate Golden Banner Crossbar at y = 2.27 with sculpted acorn finials & suspension rings
    k.tube([
      { p: [sx0 - 0.4, 2.27, sz0], r: 0.016 },
      { p: [sx0, 2.27, sz0], r: 0.02 },
      { p: [sx0 + 0.4, 2.27, sz0], r: 0.016 },
    ], { b: 'handL', c: GOLD, ...BR, seg: 8 });
    for (const dx of [-0.42, 0.42]) {
      k.ball('handL', [sx0 + dx, 2.27, sz0], [0.032, 0.024, 0.024], BRIGHT_GOLD, { ...BR, seg: 7, max: 1 });
      // Hanging golden cord & weighted tassel at each end of crossbar
      k.limb('handL', [sx0 + dx * 0.9, 2.26, sz0], [sx0 + dx * 0.92, 2.02, sz0 - 0.02], 0.006, 0.006, GOLD, { ...BR, seg: 4, max: 0 });
      k.ball('handL', [sx0 + dx * 0.92, 1.99, sz0 - 0.02], [0.022, 0.038, 0.022], BRIGHT_GOLD, { ...BR, seg: 6, max: 0 });
    }
    for (let i = -2; i <= 2; i++) {
      k.torus('handL', [sx0 + i * 0.145, 2.265, sz0 - 0.012], 0.02, 0.005, BRIGHT_GOLD, { rot: [0, 0, Math.PI * 0.5], ...BR, seg: 7, tseg: 4, max: 0 });
    }

    // Sculpted Golden Laurel Wreath encircling the pole at y = 2.55
    k.torus('handL', [sx0, 2.55, sz0], 0.145, 0.018, GOLD, { rot: [Math.PI * 0.5, 0, 0], ...BR, seg: 14, tseg: 5, max: 1 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      k.ball('handL', [sx0 + S(a) * 0.155, 2.55 + C(a) * 0.155, sz0], [0.022, 0.014, 0.012], BRIGHT_GOLD, { rot: [0, 0, -a + 0.4], ...BR, seg: 5, max: 0 });
    }

    // ---- Sculpted Spread-Winged Golden Imperial Eagle (`Aquila`, y = 2.82..3.15) ----
    // Golden thunderbolt orb perch atop pole
    k.ball('handL', [sx0, 2.84, sz0], [0.056, 0.044, 0.056], GOLD, { ...BR, seg: 9, max: 1 });
    k.box('handL', [sx0, 2.84, sz0], [0.24, 0.024, 0.024], BRIGHT_GOLD, { ...BR, max: 1 });
    // Eagle muscular body, proud chest, talons, tail fan & fierce hooked-beak head
    k.ball('handL', [sx0, 2.97, sz0 + 0.01], [0.068, 0.105, 0.078], GOLD, { rot: [0.22, 0, 0], ...BR, seg: 10 });
    k.ball('handL', [sx0, 3.09, sz0 + 0.052], [0.044, 0.046, 0.054], BRIGHT_GOLD, { ...BR, seg: 8 });
    // Fierce hooked golden eagle beak
    k.tube([
      { p: [sx0, 3.092, sz0 + 0.095], r: 0.02 },
      { p: [sx0, 3.084, sz0 + 0.135], r: 0.013 },
      { p: [sx0, 3.058, sz0 + 0.145], r: 0.004 },
    ], { b: 'handL', c: BRIGHT_GOLD, ...BR, seg: 6, max: 1 });
    // Fanned golden eagle tail feathers
    k.box('handL', [sx0, 2.87, sz0 - 0.075], [0.13, 0.022, 0.15], GOLD, { rot: [0.52, 0, 0], taper: 1.4, ...BR, max: 1 });
    // Sweeping spread golden eagle wings (0.78 m wingspan, soaring proudly to y = 3.16!)
    for (const wx of [-1, 1]) {
      const wRows = [[], [], []];
      for (let i = 0; i < 5; i++) {
        const f = i / 4;
        const xW = sx0 + wx * (0.045 + f * 0.36);
        const yTop = 2.99 + S(f * Math.PI * 0.85) * 0.15 + f * 0.06;
        const yBot = 2.91 + f * 0.14;
        const zArch = sz0 + 0.01 - S(f * Math.PI) * 0.07 - f * 0.04;
        wRows[0].push({ p: [xW, yTop, zArch + 0.015], b: 'handL' });
        wRows[1].push({ p: [xW, (yTop + yBot) * 0.5, zArch], b: 'handL' });
        wRows[2].push({ p: [xW, yBot, zArch - 0.018], b: 'handL' });
      }
      k.sheet(wRows, (v) => (v < 0.35 ? BRIGHT_GOLD : GOLD), { ...BR, thick: 0.022, subdiv: 1 });
      // Individual sculpted primary flight feathers along wing trailing tips
      for (let fi = 0; fi < 5; fi++) {
        const f = 0.25 + (fi / 4) * 0.72;
        const fx = sx0 + wx * (0.06 + f * 0.34);
        const fy = 2.94 + f * 0.16;
        const fz = sz0 - 0.03 - f * 0.04;
        k.limb('handL', [fx, fy, fz], [fx + wx * 0.065, fy - 0.075 + f * 0.04, fz - 0.035], 0.015, 0.005, BRIGHT_GOLD, { ...BR, seg: 5, max: 0 });
      }
    }

    // ---- Billowing Gold-Fringed Team-Colored Silk Vexillum Banner (`flag` bone at [0.257, 2.25, 0.08]) ----
    // Draped cleanly behind the pole (z = sz0 - 0.018) from crossbar y = 2.25 down to y = 1.61 (above phalerae!)
    {
      const fz0 = sz0 - 0.018;
      const rows = [], H = 5, Wc = 5;
      for (let j = 0; j < H; j++) {
        const v = j / (H - 1), row = [];
        const y = 2.25 - v * 0.64;
        const waveZ = S(v * Math.PI * 1.4) * -0.068 * v;
        for (let i = 0; i < Wc; i++) {
          const u = (i / (Wc - 1)) * 2 - 1;
          const x = sx0 + u * 0.34;
          const billow = C(u * Math.PI * 0.5) * -0.036 * v;
          row.push({ p: [x, y, fz0 + waveZ + billow], b: 'flag' });
        }
        rows.push(row);
      }
      k.sheet(rows, (v, u) => (u < 0.08 || u > 0.92 || v > 0.92 ? GOLD : '#ececec'), {
        team: 1, mat: MAT.CLOTH, rough: 0.84, thick: 0.014, rimCol: GOLD, subdiv: 1,
      });
      // Golden border piping & bottom hanging golden silk fringe tassels
      for (const u of [-1, 1]) {
        const edge = [];
        for (let j = 0; j < H; j++) {
          const v = j / (H - 1);
          edge.push({ p: [sx0 + u * 0.34, 2.25 - v * 0.64, fz0 + S(v * Math.PI * 1.4) * -0.068 * v], r: 0.011 });
        }
        k.tube(edge, { b: 'flag', c: GOLD, ...BR, seg: 5, subdiv: 1, max: 1 });
      }
      for (let i = 0; i < 9; i++) {
        const u = (i / 8) * 2 - 1;
        const tx = sx0 + u * 0.31;
        const tz = fz0 + S(Math.PI * 1.4) * -0.068 + C(u * Math.PI * 0.5) * -0.036;
        k.limb('flag', [tx, 1.61, tz], [tx, 1.52, tz - 0.01], 0.01, 0.006, BRIGHT_GOLD, { ...BR, seg: 4, max: 0 });
      }
      // Embossed golden Roman laurel & imperial emblem on BOTH front and back faces of vexillum
      const ez = fz0 + S(0.45 * Math.PI * 1.4) * -0.068 * 0.45 - 0.036 * 0.45;
      for (const sd of [-1, 1]) {
        k.torus('flag', [sx0, 1.95, ez + sd * 0.013], 0.13, 0.012, BRIGHT_GOLD, { rot: [Math.PI * 0.5, 0, 0], ...BR, seg: 12, tseg: 4, max: 1 });
        k.box('flag', [sx0, 1.95, ez + sd * 0.014], [0.105, 0.105, 0.01], GOLD, { rot: [0, 0, Math.PI * 0.25], ...BR, max: 1 });
        k.ball('flag', [sx0, 1.95, ez + sd * 0.018], [0.034, 0.034, 0.012], BRIGHT_GOLD, { ...BR, seg: 6, max: 0 });
      }
    }
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    if (humanCommon(P, clip, t)) {
      if (clip === CLIP.DIE || clip === CLIP.AIR || clip === CLIP.RISE) {
        P.r('flag', clip === CLIP.AIR ? 0.38 + S(a * 3) * 0.22 : 0.18 * seg(t, 0, 0.7), S(a * 2) * 0.1);
        return;
      }
      const run = clip === CLIP.RUN, walk = clip === CLIP.WALK;
      // Hold towering Aquila standard proudly upright in handL!
      arm(P, 'L', -0.78 + s * 0.04, 0.14, -0.78);
      P.r('handL', 1.48 - s * 0.04);
      // Gladius arm swings naturally at side
      arm(P, 'R', run ? s * 0.65 - 0.2 : walk ? s * 0.36 : s * 0.04, 0.14, run ? -1.1 : -0.45);
      // Dynamic banner wind wave
      P.r('flag', (run ? 0.42 : walk ? 0.24 : 0.12) + S(a * 2) * 0.14, S(a) * 0.12, C(a * 2) * 0.08);
      return;
    }
    if (clip === CLIP.TAUNT || clip === CLIP.SPECIAL) {
      // Heroic skyward Aquila rally thrust!
      const h = bump(t, 0.08, 0.45, 0.96);
      legs(P, 0, 0, 0);
      P.r('torso', -0.1 * h, -0.18 * h);
      P.r('head', -0.22 * h);
      // Total rx stays ~0 so the Aquila pole stays upright while thrust skyward!
      arm(P, 'L', -2.2 * h - 0.7, 0.12, -0.72 + 0.58 * h);
      P.r('handL', 1.48 + 1.56 * h);
      arm(P, 'R', -2.15 * h - 0.2, 0.24, -0.35 + S(a * 3) * 0.16);
      P.r('flag', 0.34 + 0.44 * h + S(a * 3) * 0.24, S(a * 2) * 0.22, C(a * 3) * 0.16);
      return;
    }
    if (clip === CLIP.GUARD || clip === CLIP.ROOF) {
      legs(P, t, 0.3, 0.48, { bend: 0.24 });
      P.m('hips', 0, -0.06, 0);
      P.r('torso', 0.1, 0.18);
      arm(P, 'L', -0.82, 0.16, -0.76); P.r('handL', 1.5);
      arm(P, 'R', 0.32, 0.22, -1.55); P.r('handR', 0.15);
      P.r('flag', 0.2 + S(a * 2) * 0.12, S(a) * 0.1);
      return;
    }
    // ATTACK — ferocious gladius slash with handR while bracing Aquila upright in handL!
    const w = bump(t, 0, 0.28, 0.45), h = bump(t, 0.3, 0.52, 0.95);
    P.r('hips', 0, -0.28 + h * 0.38);
    P.r('torso', 0.08 + h * 0.24, 0.2 - w * 0.5 + h * 0.65);
    arm(P, 'L', -0.8 - h * 0.12, 0.16, -0.78);
    P.r('handL', 1.52 + h * 0.1);
    arm(P, 'R', 0.45 + w * 0.55 - h * 2.0, 0.26, -1.65 + h * 1.5);
    P.r('handR', 0.15 + h * 0.95);
    P.r('thighR', 0.24 - h * 0.1); P.r('thighL', -0.38 - h * 0.35);
    P.r('shinL', 0.42 + h * 0.3); P.r('shinR', 0.2);
    P.m('hips', 0, -0.06 - h * 0.05, h * 0.16);
    P.r('flag', 0.22 + h * 0.35 + S(a * 2) * 0.14, -w * 0.2 + h * 0.25);
  },
};
