import { MAT } from '../modelkit.js';
import { CLIP } from '../../shared/units.js';
import { arm, bump, humanBody, humanBones, humanCommon, legs, seg, skirt, SKIN } from './human.js';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2;
const STEEL = '#bcc2ca', DARK_STEEL = '#8c94a0', GOLD = '#dca53f', LEATHER = '#643d22', DARK_LEATHER = '#3e2414', WOOD = '#7a5230', RED = '#b3261c';
const M = { metal: 0.88, rough: 0.3, mat: MAT.STEEL }, BR = { metal: 0.92, rough: 0.26, mat: MAT.GOLD };

// Sculpted Roman Scutum: exact cylindrical arc with real thickness, conforming curved brass rim,
// riveted domed umbo, surface-projected eagle-wing & lightning bolts, and wooden rear bracing + handle.
function scutum(k, b, c, halfAng = 0.56, rad = 0.72, halfH = 0.53) {
  const W = k.detail === 2 ? 3 : k.detail === 1 ? 6 : 11, H = k.detail === 0 ? 7 : 3;
  const pt = (u, v, dr = 0) => {
    const a = u * halfAng, r = rad + dr;
    return [c[0] + S(a) * r, c[1] + v * halfH, c[2] + (C(a) - 0.88) * r];
  };
  const rows = [];
  for (let j = 0; j < H; j++) {
    const v = j / (H - 1) * 2 - 1, r = [];
    for (let i = 0; i < W; i++) {
      const u = i / (W - 1) * 2 - 1;
      r.push({ p: pt(u, v, 0), b });
    }
    rows.push(r);
  }
  k.sheet(rows, '#b8b8b8', {
    team: 1, rough: 0.56, mat: MAT.LEATHER, thick: 0.022, subdiv: 1,
    backCol: '#5f3f24', backMat: MAT.WOOD, backTeam: 0, rimCol: GOLD,
  });

  // Curved brass rim beading hugging top, bottom & side arcs with ZERO protruding corners
  const rSeg = k.detail === 0 ? 11 : 5;
  for (const v of [-1, 1]) {
    const rings = [];
    for (let i = 0; i < rSeg; i++) rings.push({ p: pt(i / (rSeg - 1) * 2 - 1, v, 0.002), r: 0.016 });
    k.tube(rings, { b, c: GOLD, ...BR, seg: 6, subdiv: 1, max: 1 });
  }
  for (const u of [-1, 1]) {
    k.tube([{ p: pt(u, -1, 0.002), r: 0.015 }, { p: pt(u, 0, 0.002), r: 0.015 }, { p: pt(u, 1, 0.002), r: 0.015 }], { b, c: GOLD, ...BR, seg: 6, subdiv: 1, max: 1 });
  }

  // Domed brass umbo (boss) + flanged backing plate + 4 rivets flush on front surface
  const p0 = pt(0, 0, 0.014);
  k.box(b, p0, [0.165, 0.185, 0.014], GOLD, { ...BR, bevel: 0.25, max: 1 });
  k.ball(b, pt(0, 0, 0.02), [0.072, 0.072, 0.068], GOLD, { seg: 10, ...BR, max: 1 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    k.ball(b, pt(sx * 0.16, sy * 0.13, 0.022), 0.012, '#f0ce74', { seg: 5, ...BR, max: 0 });
  }

  // Central bronze spine rib + surface-projected Roman eagle-wing & thunderbolt reliefs (ZERO floating sticks!)
  k.tube([
    { p: pt(0, -0.88, 0.016), r: [0.014, 0.009] },
    { p: pt(0, -0.2, 0.017), r: [0.02, 0.01] },
    { p: pt(0, 0.2, 0.017), r: [0.02, 0.01] },
    { p: pt(0, 0.88, 0.016), r: [0.014, 0.009] },
  ], { b, c: GOLD, ...BR, seg: 6, subdiv: 1, max: 1 });

  for (const sx of [-1, 1]) {
    // Sculpted curved golden thunderbolts radiating along the cylindrical surface
    for (const sy of [-1, 1]) {
      k.tube([
        { p: pt(sx * 0.15, sy * 0.16, 0.017), r: [0.012, 0.007] },
        { p: pt(sx * 0.42, sy * 0.34, 0.017), r: [0.015, 0.008] },
        { p: pt(sx * 0.36, sy * 0.44, 0.017), r: [0.014, 0.008] },
        { p: pt(sx * 0.72, sy * 0.68, 0.017), r: [0.006, 0.005] },
      ], { b, c: '#ecc760', ...BR, seg: 5, subdiv: 1, max: 0 });
      // Wing arch feather bars hugging the arc
      k.tube([
        { p: pt(sx * 0.22, sy * 0.04, 0.016), r: [0.013, 0.007] },
        { p: pt(sx * 0.56, sy * 0.12, 0.016), r: [0.012, 0.007] },
        { p: pt(sx * 0.78, sy * 0.24, 0.016), r: [0.006, 0.005] },
      ], { b, c: GOLD, ...BR, seg: 5, subdiv: 1, max: 0 });
    }
  }

  // Rear wooden bracing slats & horizontal iron-reinforced grip handle
  for (const v of [-0.55, 0.55]) {
    k.tube([{ p: pt(-0.82, v, -0.018), r: 0.014 }, { p: pt(0, v, -0.018), r: 0.014 }, { p: pt(0.82, v, -0.018), r: 0.014 }], { b, c: '#4c311b', mat: MAT.WOOD, rough: 0.88, seg: 5, subdiv: 1, max: 0 });
  }
  k.tube([{ p: pt(-0.22, 0, -0.022), r: 0.016 }, { p: pt(0, 0, -0.052), r: 0.018 }, { p: pt(0.22, 0, -0.022), r: 0.016 }], { b, c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.7, seg: 6, max: 0 });
}

export const legion = {
  skeleton: () => humanBones().bone('pilum', 'handR', -0.257, 0.87, 0.02),
  build(k) {
    humanBody(k, {
      torso: '#b8b8b8', torsoTeam: 0.9, torsoMat: MAT.CLOTH,
      sleeve: '#c9c9c9', sleeveTeam: 0.95, sleeveMat: MAT.CLOTH,
      calf: SKIN, shoe: LEATHER, sandal: true,
    });

    // Roman caligae strapped sandals + sculpted bronze greaves protecting shins
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      for (const y of [0.095, 0.135, 0.175]) {
        k.torus('shin' + n, [x * 0.107, y, 0.002], [0.046, 0.048], 0.007, DARK_LEATHER, { mat: MAT.LEATHER, rough: 0.65, seg: 10, tseg: 4, max: 0 });
      }
      // Contoured front shin greave
      k.tube([
        { p: [x * 0.107, 0.19, 0.016], r: [0.044, 0.036] },
        { p: [x * 0.106, 0.34, 0.018], r: [0.056, 0.045] },
        { p: [x * 0.105, 0.48, 0.022], r: [0.054, 0.044] },
      ], { b: 'shin' + n, c: GOLD, ...BR, seg: 9, capA: false, capB: false, max: 0 });
    }

    // ---- Lorica Segmentata (Roman Segmented Plate Armor) ----
    // Upper chest yoke & collar breastplate (cleanly encloses upper chest — zero tunic clipping!)
    k.tube([
      { p: [0, 1.32, 0.014], r: [0.208, 0.146] },
      { p: [0, 1.415, 0.006], r: [0.198, 0.13] },
      { p: [0, 1.472, 0.002], r: [0.105, 0.095] },
    ], { b: 'torso', c: STEEL, ...M, seg: 14, capA: false, capB: false });
    // Brass neck trim & front breastplate hinge clasps
    k.torus('torso', [0, 1.472, 0.002], [0.1, 0.092], 0.01, GOLD, { ...BR, seg: 12, tseg: 5, max: 0 });
    for (const sx of [-1, 1]) {
      k.box('torso', [sx * 0.055, 1.385, 0.144], [0.024, 0.055, 0.014], GOLD, { ...BR, rot: [-0.22, sx * 0.18, 0], max: 0 });
    }
    // 6 overlapping articulated steel girth hoops with flared lower rims & brass front ties
    for (let i = 0; i < 6; i++) {
      const y = 1.035 + i * 0.058, w = 0.162 + i * 0.0095, dz = 0.128 + i * 0.004;
      k.tube([
        { p: [0, y - 0.027, 0.012], r: [w + 0.014, dz + 0.012] },
        { p: [0, y + 0.002, 0.012], r: [w + 0.008, dz + 0.006] },
        { p: [0, y + 0.03, 0.012], r: [w + 0.002, dz] },
      ], { b: 'torso', c: i % 2 ? '#c7cdd5' : '#9ea6b2', ...M, seg: 14, capA: false, capB: false, subdiv: 1, max: 1 });
      // Front brass tie-hook & leather lace
      k.box('torso', [0, y, 0.012 + dz + 0.01], [0.038, 0.014, 0.012], GOLD, { ...BR, max: 0 });
    }
    // 4 overlapping curved laminated steel shoulder guards (epaulette lames) + subarmalis fringes
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      for (let i = 0; i < 4; i++) {
        k.ball('arm' + n, [x * (0.192 + i * 0.015), 1.445 - i * 0.038, 0.004], [0.096 - i * 0.005, 0.052, 0.106 - i * 0.004], i % 2 ? '#c8ced6' : '#9ca4b0', {
          seg: 11, to: 0.56, rot: [0, 0, x * (-0.18 - i * 0.08)], ...M, max: 1,
        });
      }
      // Brass shoulder hinge rivet on top lame
      k.ball('arm' + n, [x * 0.185, 1.485, 0.04], 0.012, GOLD, { seg: 6, ...BR, max: 0 });
    // Leather forearm bracer strap wrapping cleanly around forearm
    k.tube([{ p: [x * 0.251, 1.035, 0.005], r: 0.055 }, { p: [x * 0.255, 0.93, 0.009], r: 0.044 }], { b: 'fore' + n, c: LEATHER, mat: MAT.LEATHER, rough: 0.62, seg: 10, capA: false, capB: false, max: 0 });
    }

    // Pleated red Roman tunic skirt + studded cingulum belt + clean non-clipping leather pteruges
    skirt(k, 1.0, 0.61, 0.168, 0.236, '#c9c9c9', { team: 0.95, pleats: 12, pleatAmp: 0.028 });
    k.tube([{ p: [0, 0.96, 0.005], r: [0.178, 0.14] }, { p: [0, 1.03, 0.005], r: [0.174, 0.136] }], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.58, seg: 12, capA: false, capB: false, max: 1 });
    // Embossed brass belt plates & buckle
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU;
      k.box('hips', [S(a) * 0.18, 0.995, 0.005 + C(a) * 0.142], [0.042, 0.044, 0.012], GOLD, { rot: [0, a, 0], ...BR, max: 0 });
    }
    // 12 sculpted leather pteruges cleanly outside skirt radius with brass lunula tips (ZERO z-fighting or thigh clip!)
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) / 12 * TAU, sa = S(a), ca = C(a);
      k.box('hips', [sa * 0.222, 0.825, 0.005 + ca * 0.198], [0.044, 0.25, 0.015], LEATHER, { rot: [-0.22, a, 0], mat: MAT.LEATHER, rough: 0.65, max: 0 });
      k.ball('hips', [sa * 0.246, 0.705, 0.005 + ca * 0.224], [0.018, 0.018, 0.01], GOLD, { ...BR, seg: 6, max: 0 });
    }
    // Gladius scabbard hanging at right hip
    k.tube([
      { p: [-0.195, 0.98, 0.04], r: [0.028, 0.014] },
      { p: [-0.205, 0.76, -0.05], r: [0.026, 0.013] },
      { p: [-0.212, 0.58, -0.12], r: [0.012, 0.009], c: GOLD, ...BR },
    ], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.62, seg: 7, max: 0 });

    // ---- Imperial Galea Helmet ----
    k.ball('head', [0, 1.705, 0.005], [0.106, 0.114, 0.122], STEEL, { seg: 14, to: 0.55, ...M });
    k.torus('head', [0, 1.692, 0.006], [0.109, 0.124], 0.011, GOLD, { ...BR, seg: 14, tseg: 5, max: 1 });
    // Curved brow reinforcing visor peak (follows helmet arc cleanly!)
    {
      const brow = [];
      for (let i = 0; i < 7; i++) { const a = -0.85 + i / 6 * 1.7; brow.push({ p: [S(a) * 0.128, 1.712, 0.01 + C(a) * 0.136], r: [0.01, 0.016] }); }
      k.tube(brow, { b: 'head', c: GOLD, ...BR, seg: 6, subdiv: 1, max: 1 });
    }
    // Sweeping flared ribbed rear neck guard
    {
      const rows = [];
      for (let j = 0; j < 3; j++) {
        const r = [], rr = 0.122 + j * 0.036, y = 1.645 - j * 0.036;
        for (let i = 0; i < 7; i++) { const a = Math.PI - 1.0 + i / 6 * 2.0; r.push({ p: [S(a) * rr * 0.95, y, 0.005 + C(a) * rr], b: 'head' }); }
        rows.push(r);
      }
      k.sheet(rows, STEEL, { ...M, thick: 0.012, rimCol: GOLD, subdiv: 1, max: 1 });
    }
    // Hinged sculpted cheek plates (bucculae) hugging the jawline
    for (const x of [-1, 1]) {
      k.box('head', [x * 0.088, 1.622, 0.056], [0.014, 0.115, 0.072], STEEL, { taper: 1.22, rot: [0.08, x * 0.18, x * -0.14], ...M, max: 1 });
      k.ball('head', [x * 0.095, 1.628, 0.068], [0.008, 0.016, 0.016], GOLD, { seg: 6, ...BR, max: 0 });
    }
    // Sculpted brass crest holder + lush layered horsehair crista plume
    k.box('head', [0, 1.815, 0.005], [0.022, 0.036, 0.085], GOLD, { ...BR, max: 0 });
    {
      const rows = [[], [], []], n = k.detail === 0 ? 13 : 5;
      for (let i = 0; i < n; i++) {
        const a = -0.62 + i / (n - 1) * 2.45, r0 = 0.118, r1 = 0.175, r2 = 0.228;
        rows[0].push({ p: [0, 1.71 + C(a) * r0, 0.005 - S(a) * r0], b: 'head' });
        rows[1].push({ p: [0, 1.71 + C(a) * r1, 0.005 - S(a) * r1], b: 'head' });
        rows[2].push({ p: [0, 1.71 + C(a) * r2, 0.005 - S(a) * r2], b: 'head' });
      }
      k.sheet(rows, (v) => (v > 0.65 ? '#ececec' : '#d0d0d0'), { team: 1, rough: 0.92, mat: MAT.FUR, thick: 0.036, subdiv: 1 });
    }

    // ---- Sculpted Double-Edged Gladius ----
    k.blade('handR', [-0.257, 0.87, 0.09], 0.5, 0.052, 0.044, 0.015, '#e2e7ee', { metal: 0.94, rough: 0.18, mat: MAT.STEEL, tip: 0.74, leaf: -0.06 });
    k.ball('handR', [-0.257, 0.87, 0.086], [0.056, 0.022, 0.02], GOLD, { ...BR, seg: 8, max: 1 });
    k.tube([{ p: [-0.257, 0.87, 0.07], r: 0.017 }, { p: [-0.257, 0.87, -0.035], r: 0.016 }], { b: 'handR', c: '#e5d9be', mat: MAT.CHITIN, rough: 0.45, seg: 8, wrinkle: 4, wrinkleAmp: 0.12, max: 0 });
    k.ball('handR', [-0.257, 0.87, -0.055], 0.03, GOLD, { ...BR, seg: 8, max: 0 });

    // ---- Detailed Pilum (scaled to zero except while throwing) ----
    k.limb('pilum', [-0.257, 0.87, -0.82], [-0.257, 0.87, 0.52], 0.015, 0.016, WOOD, { seg: 6, mat: MAT.WOOD, max: 1 });
    k.box('pilum', [-0.257, 0.87, 0.54], [0.034, 0.034, 0.08], STEEL, { taper: 0.7, ...M, max: 0 });
    k.limb('pilum', [-0.257, 0.87, 0.56], [-0.257, 0.87, 1.06], 0.008, 0.008, STEEL, { seg: 6, ...M, max: 1 });
    k.blade('pilum', [-0.257, 0.87, 1.04], 0.16, 0.028, 0.022, 0.014, '#dfe4ea', { ...M, tip: 0.3, max: 1 });

    scutum(k, 'shield', [0.375, 1.02, 0.05]);
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    P.k('pilum', 0.001);
    if (humanCommon(P, clip, t)) {
      if (clip === CLIP.DIE || clip === CLIP.AIR || clip === CLIP.RISE) { const q = seg(t, 0, 0.7); P.m('shield', 0.25 * q, -0.1, 0.1 - 0.02 * q); P.r('shield', 0.1, 1.2 - 1.2 * q, 0.5 * q); return; }
      const run = clip === CLIP.RUN; arm(P, 'R', run ? s * 0.7 - 0.2 : s * 0.35, 0.12, run ? -1.2 : -0.5); arm(P, 'L', -0.45 - s * 0.08, 0.22, -0.85); P.m('shield', 0.05, s * 0.02, 0.14); P.r('shield', 0.05, 1.05, 0); return;
    }
    const front = (y = 0, z = 0.42) => { P.m('shield', -0.3, y, z); P.r('shield', 0, 0.12, 0); arm(P, 'L', -0.75, 0.1, -1.0); };
    if (clip === CLIP.GUARD) { legs(P, t, 0.32, 0.5, { bend: 0.28 }); P.m('hips', 0, -0.07, 0); P.r('hips', 0, -0.35); P.r('torso', 0.12, 0.3); front(-0.02); arm(P, 'R', 0.35, 0.25, -1.65); P.r('handR', 0.15); P.r('head', -0.06, 0.1); }
    else if (clip === CLIP.ROOF) { legs(P, t, 0.34, 0.5, { bend: 0.22 }); P.m('hips', 0, -0.06, 0); P.r('torso', 0.1); P.m('shield', -0.34, 0.86, 0.12); P.r('shield', -1.42, 0, 0); arm(P, 'L', -2.75, -0.15, -0.35); arm(P, 'R', -0.2, 0.2, -1.3); P.r('head', 0.15); }
    else if (clip === CLIP.ATTACK) { const w = bump(t, 0, 0.28, 0.45), h = bump(t, 0.3, 0.5, 0.95); P.r('hips', 0, -0.35 + h * 0.4); P.r('torso', 0.1 + h * 0.22, 0.25 - w * 0.5 + h * 0.65); front(0.02 + w * 0.04, 0.44 - h * 0.05); arm(P, 'R', 0.5 + w * 0.5 - h * 1.95, 0.25, -1.7 + h * 1.55); P.r('handR', 0.15 + h * 0.95); P.r('thighR', 0.25 - h * 0.1); P.r('thighL', -0.4 - h * 0.35); P.r('shinL', 0.45 + h * 0.3); P.r('shinR', 0.2); P.m('hips', 0, -0.07 - h * 0.05, h * 0.16); }
    else if (clip === CLIP.SPECIAL) { const w = bump(t, 0, 0.36, 0.52), h = bump(t, 0.4, 0.55, 1); P.k('pilum', t < 0.5 ? 1 : 0.001); P.r('torso', -0.25 * w + 0.4 * h, -0.6 * w + 0.5 * h); arm(P, 'R', -2.4 * seg(t, 0, 0.25) * (1 - seg(t, 0.75, 1)) + 1.4 * h, 0.35, -1.2 * w); P.r('handR', 1.35); P.r('thighL', -0.5); P.r('shinL', 0.4); P.r('thighR', 0.35); P.m('shield', -0.05, 0, 0.2); P.r('shield', 0, 0.8, 0); arm(P, 'L', -0.8, 0.3, -0.7); }
    else if (clip === CLIP.TAUNT) { legs(P, 0, 0, 0); arm(P, 'R', -2.7, 0.1, -0.2 + s * 0.3); P.m('shield', 0, 0, 0.1); P.r('shield', 0, 0.9, 0); }
  },
};

export const archer = {
  skeleton: () => humanBones().bone('bowT', 'handL', 0.257, 1.45, -0.08).bone('bowB', 'handL', 0.257, 0.3, -0.08).bone('nock', 'handL', 0.257, 0.875, -0.12).bone('arrow', 'nock', 0.257, 0.875, -0.12),
  build(k) {
    humanBody(k, {
      torso: '#8b6844', torsoMat: MAT.LEATHER, sleeve: '#ccc3ad', sleeveMat: MAT.CLOTH,
      legs: '#655744', legsMat: MAT.CLOTH, fore: '#6c492a', foreMat: MAT.LEATHER,
      shoe: '#3a2518', glove: '#4b2f1c',
    });
    skirt(k, 1.02, 0.65, 0.156, 0.22, '#cfcfcf', { team: 0.92, pleats: 10 });
    // Quilted leather brigandine jerkin + diagonal quiver strap + brass buckle + belt pouch
    k.tube([
      { p: [0, 1.05, 0.006], r: [0.162, 0.124] },
      { p: [0, 1.28, 0.014], r: [0.204, 0.144] },
      { p: [0, 1.43, 0.002], r: [0.175, 0.118] },
    ], { b: 'torso', c: '#6e4525', mat: MAT.LEATHER, rough: 0.68, seg: 12, capA: false, capB: false, max: 1 });
    // Chest quiver baldric strap + brass buckles
    k.tube([
      { p: [-0.14, 1.44, 0.04], r: [0.024, 0.012] },
      { p: [0, 1.24, 0.148], r: [0.026, 0.012] },
      { p: [0.16, 1.04, 0.07], r: [0.024, 0.012] },
    ], { b: 'torso', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.6, seg: 6, max: 0 });
    k.box('torso', [0.01, 1.24, 0.158], [0.036, 0.034, 0.012], GOLD, { ...BR, rot: [0, 0, -0.65], max: 0 });
    // Waist belt, brass buckle, leather pouch & hunting dagger
    k.tube([{ p: [0, 0.975, 0.004], r: [0.168, 0.13] }, { p: [0, 1.035, 0.004], r: [0.165, 0.128] }], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.6, seg: 12, capA: false, capB: false, max: 1 });
    k.box('hips', [0, 1.005, 0.134], [0.044, 0.046, 0.014], GOLD, { ...BR, max: 0 });
    k.box('hips', [-0.175, 0.94, 0.045], [0.055, 0.088, 0.078], LEATHER, { mat: MAT.LEATHER, rough: 0.68, max: 0 });
    k.tube([{ p: [0.175, 0.98, 0.04], r: 0.018 }, { p: [0.185, 0.76, -0.04], r: 0.011 }], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, seg: 6, max: 0 });
    // Stitched leather forearm bracer straps on bow arm
    for (const y of [0.95, 1.01, 1.07]) k.torus('foreL', [0.252, y, 0.006], 0.048, 0.006, DARK_LEATHER, { mat: MAT.LEATHER, seg: 9, tseg: 4, max: 0 });

    // Sculpted draped hood & layered shoulder mantle
    k.ball('head', [0, 1.678, -0.015], [0.114, 0.138, 0.128], '#d8d8d8', { team: 1, mat: MAT.CLOTH, seg: 12, to: 0.64, rot: [-0.55, 0, 0], rough: 0.94 });
    k.torus('head', [0, 1.67, 0.068], [0.105, 0.125], 0.016, '#c8c8c8', { team: 1, mat: MAT.CLOTH, rot: [1.52, 0, 0], seg: 12, tseg: 5, rough: 0.94, max: 0 });
    k.tube([
      { p: [0, 1.59, -0.012], r: [0.104, 0.114] },
      { p: [0, 1.5, -0.006], r: [0.178, 0.155] },
      { p: [0, 1.41, 0], r: [0.245, 0.174] },
      { p: [0, 1.35, -0.005], r: [0.258, 0.182] },
    ], { b: 'torso', c: '#d0d0d0', team: 1, mat: MAT.CLOTH, seg: 12, rough: 0.94, capA: false, capB: false, profile: (a, f) => 1 + Math.sin(a * 8) * 0.035 * f });
    k.tube([
      { p: [0, 1.72, -0.09], r: [0.062, 0.056] },
      { p: [0, 1.67, -0.17], r: [0.044, 0.038] },
      { p: [0, 1.58, -0.25], r: 0.012 },
    ], { b: 'head', c: '#cfcfcf', team: 1, mat: MAT.CLOTH, seg: 8, rough: 0.94, max: 0 });

    // Stitched leather back quiver with brass rim & 9 fletched arrows
    k.tube([
      { p: [0.105, 1.04, -0.165], r: 0.052 },
      { p: [-0.01, 1.28, -0.17], r: 0.062 },
      { p: [-0.12, 1.51, -0.172], r: 0.07 },
    ], { b: 'torso', c: '#593820', mat: MAT.LEATHER, rough: 0.68, seg: 10, max: 1 });
    k.torus('torso', [-0.118, 1.505, -0.172], 0.071, 0.008, GOLD, { ...BR, rot: [0, 0, 0.44], seg: 10, tseg: 4, max: 0 });
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * TAU, rr = i === 0 ? 0 : 0.036;
      const sx = -0.125 + S(a) * rr, sz = -0.172 + C(a) * rr;
      k.limb('torso', [sx + 0.018, 1.49, sz], [sx - 0.032, 1.62, sz], 0.0045, 0.0045, '#cbb589', { mat: MAT.WOOD, seg: 4, max: 0 });
      k.box('torso', [sx - 0.024, 1.595, sz], [0.006, 0.072, 0.026], i % 2 ? '#efe9da' : '#c23b2e', { rot: [0, a, 0.44], mat: MAT.FUR, rough: 0.95, sharp: true, max: 0 });
    }

    // Sculpted recurve longbow with horn nocks, wrapped leather grip, taut string & broadhead arrow
    const B = (y, z, b, r, c2) => ({ p: [0.257, y, z], b, r, ...(c2 ? { c: c2 } : {}) });
    k.tube([
      B(0.28, -0.135, 'bowB', 0.007, '#ece3cc'),
      B(0.35, -0.09, 'bowB', 0.01),
      B(0.54, 0.01, 'bowB', 0.015),
      B(0.73, 0.056, 'handL', 0.019),
      B(0.875, 0.048, 'handL', 0.022, DARK_LEATHER),
      B(1.02, 0.056, 'handL', 0.019),
      B(1.22, 0.01, 'bowT', 0.015),
      B(1.4, -0.09, 'bowT', 0.01),
      B(1.47, -0.135, 'bowT', 0.007, '#ece3cc'),
    ], { c: '#8d5b2c', mat: MAT.WOOD, rough: 0.64, seg: 8, keep: true });
    const str = [[[0.257, 1.46, -0.13], 'bowT'], [[0.257, 0.875, -0.13], 'nock'], [[0.257, 0.29, -0.13], 'bowB']];
    k.sheet([str.map(([p, b]) => ({ p, b })), str.map(([p, b]) => ({ p: [p[0] + 0.007, p[1], p[2]], b }))], '#efe9da', { mat: MAT.CLOTH, subdiv: 1, max: 0 });
    k.limb('arrow', [0.257, 0.875, -0.12], [0.257, 0.875, 0.59], 0.006, 0.006, '#cbb589', { mat: MAT.WOOD, seg: 6, max: 1 });
    k.blade('arrow', [0.257, 0.875, 0.58], 0.085, 0.028, 0.018, 0.008, '#e0e5ec', { ...M, tip: 0.25, max: 0 });
    for (const ang of [0, 2.09, 4.18]) {
      k.box('arrow', [0.257 + S(ang) * 0.014, 0.875 + C(ang) * 0.014, -0.05], [0.004, 0.032, 0.1], '#efe9da', { rot: [0, 0, -ang], mat: MAT.FUR, sharp: true, max: 0 });
    }
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    P.k('arrow', clip === CLIP.SPECIAL && t > 0.12 && t < 0.7 ? 1 : 0.001);
    if (humanCommon(P, clip, t)) { if (clip === CLIP.IDLE || clip === CLIP.WALK || clip === CLIP.RUN) { arm(P, 'R', s * 0.4, 0.14, -0.4); arm(P, 'L', -0.35 - s * 0.25, 0.2, -0.75); P.r('handL', 0.6); } return; }
    if (clip === CLIP.SPECIAL) { // draw and loose
      const up = seg(t, 0, 0.25) * (1 - seg(t, 0.82, 1)), pull = seg(t, 0.25, 0.6) * (t < 0.7 ? 1 : 0), rec = bump(t, 0.7, 0.74, 0.95);
      P.r('hips', 0, -1.15 * up); P.r('thighR', 0, 0, -0.2 * up); P.r('thighL', 0, 0, 0.2 * up); P.r('torso', 0, -0.1 * up, 0.16 * up); P.r('head', 0, 1.15 * up, 0);
      arm(P, 'L', -0.1 * up, 1.72 * up, -0.05); P.r('handL', 1.5 * up, 1.57 * up + rec * 0.15, 0);
      arm(P, 'R', -1.5 * up, 0.15 - 0.95 * up + pull * 1.75, -1.0 * up - pull * 1.15); P.r('handR', 0.95 * up + pull * 0.4, pull * 0.2, 0);
      P.r('bowT', -0.28 * pull); P.r('bowB', 0.28 * pull); P.m('nock', 0, 0, -0.42 * pull);
    } else { const w = bump(t, 0, 0.3, 0.5), h = bump(t, 0.35, 0.52, 0.95); P.r('torso', 0.1 + h * 0.3, -w * 0.5 + h * 0.6); arm(P, 'R', -1.6 * w - 1.2 * h, 0.3, -1.4 * w - 0.3 * h); arm(P, 'L', -0.7, 0.3, -0.9); P.r('thighL', -0.35 * h); P.r('thighR', 0.3 * h); }
  },
};

export const zombie = {
  skeleton: () => humanBones(),
  build(k) {
    const Z = '#7b9164', ZD = '#5d704a', BONE = '#dfd5b8', GORE = '#4d1410';
    humanBody(k, {
      skin: Z, torso: '#585243', torsoMat: MAT.CLOTH, sleeve: '#585243', sleeveMat: MAT.CLOTH,
      legs: '#484237', legsMat: MAT.CLOTH, calf: Z, shoe: '#382e24', bareFoot: 'L',
      eye: '#ffe05c', eyeGlow: 1.8, beard: ZD, noMouth: true, noBrows: true, noCuff: true,
    });
    // Shredded ragged tunic hem & frayed team-colored surcoat tatters
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * TAU, len = 0.14 + (i % 3) * 0.055;
      k.box('hips', [S(a) * 0.168, 0.87 - len * 0.25, C(a) * 0.13], [0.072, len, 0.011], i % 2 ? '#4f493b' : '#cfcfcf', {
        team: i % 2 ? 0 : 0.85, mat: MAT.CLOTH, rough: 0.96, rot: [-0.08, a, (i % 2 ? 1 : -1) * 0.18], taper: 0.72, max: 1,
      });
    }
    // Torn chest wound: dark wet visceral cavity + 5 curved sculpted ivory ribs
    k.ball('torso', [0.068, 1.255, 0.105], [0.084, 0.108, 0.044], GORE, { seg: 9, rough: 0.16, mat: MAT.CHITIN, ao: 0.5, max: 0 });
    for (let i = 0; i < 5; i++) {
      const y = 1.345 - i * 0.04;
      k.tube([
        { p: [0.01, y, 0.146], r: 0.01 },
        { p: [0.085, y - 0.008, 0.14], r: 0.011 },
        { p: [0.145, y - 0.02, 0.088], r: 0.008 },
      ], { b: 'torso', c: BONE, mat: MAT.CHITIN, rough: 0.45, seg: 6, max: 0 });
    }
    // Exposed collarbone & forearm bone patch
    k.limb('torso', [-0.14, 1.44, 0.095], [-0.02, 1.425, 0.122], 0.012, 0.01, BONE, { mat: MAT.CHITIN, seg: 5, max: 0 });
    k.limb('foreR', [-0.252, 1.07, 0.022], [-0.256, 0.95, 0.028], 0.012, 0.01, BONE, { mat: MAT.CHITIN, seg: 5, max: 0 });
    // Torn team-colored shoulder sash + frayed belt
    k.box('torso', [-0.11, 1.25, 0.132], [0.095, 0.27, 0.013], '#d0d0d0', { team: 0.92, mat: MAT.CLOTH, rough: 0.95, rot: [0, -0.35, 0.12], max: 1 });
    k.tube([{ p: [0, 0.98, 0.004], r: [0.162, 0.125] }, { p: [0, 1.02, 0.004], r: [0.158, 0.122] }], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, seg: 10, capA: false, capB: false, max: 0 });
    // Gaping dark rotting jaw with crooked ivory teeth + sunken eye socket shadows + matted hair tufts
    k.ball('head', [0, 1.594, 0.092], [0.036, 0.024, 0.022], '#2d0907', { seg: 8, rough: 0.2, mat: MAT.CHITIN, ao: 0.45, max: 0 });
    for (let i = -3; i <= 3; i++) {
      k.box('head', [i * 0.0095, 1.605, 0.11], [0.006, 0.013 + (i % 2 ? 0.004 : 0), 0.006], BONE, { mat: MAT.CHITIN, rot: [0, 0, (i % 2 ? 1 : -1) * 0.12], sharp: true, max: 0 });
      if (i % 2 === 0) k.box('head', [i * 0.009, 1.584, 0.107], [0.006, 0.01, 0.005], BONE, { mat: MAT.CHITIN, sharp: true, max: 0 });
    }
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * TAU;
      k.tube([
        { p: [S(a) * 0.045, 1.765, C(a) * 0.05 - 0.005], r: 0.022 },
        { p: [S(a) * 0.088, 1.72, C(a) * 0.088 - 0.018], r: 0.014 },
        { p: [S(a) * 0.108, 1.64 + (i % 2) * 0.035, C(a) * 0.105 - 0.032], r: 0.005 },
      ], { b: 'head', c: '#29251c', mat: MAT.FUR, rough: 0.98, seg: 5, max: 0 });
    }
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    if (clip === CLIP.IDLE || clip === CLIP.WALK || clip === CLIP.RUN) {
      const r = clip === CLIP.RUN; if (clip === CLIP.IDLE) P.m('hips', 0, -0.02, 0); else { legs(P, t, r ? 0.65 : 0.36, r ? 0.9 : 0.38, { bob: 0.05 }); P.r('thighL', 0.1); }
      P.r('hips', 0, s * 0.12, s * 0.07); P.r('torso', 0.26 + (r ? 0.12 : 0), s * 0.1, -s * 0.1 + 0.08); P.r('head', -0.15 + S(a * 2) * 0.05, 0.2, 0.28 + s * 0.08);
      arm(P, 'R', -1.42 + s * 0.12, -0.02, -0.22 + S(a + 1) * 0.12); arm(P, 'L', -1.12 - s * 0.16, 0.08, -0.5 + S(a + 2) * 0.12); P.r('handR', 0.5); P.r('handL', 0.6); return;
    }
    if (clip === CLIP.ATTACK) { const h = bump(t, 0.15, 0.5, 1); P.r('hips', 0, 0); P.m('hips', 0, -0.05 * h, 0.22 * h); P.r('torso', 0.25 + 0.45 * h); P.r('head', -0.1 - 0.35 * bump(t, 0.2, 0.45, 0.6) + 0.3 * bump(t, 0.45, 0.6, 1), 0, 0.2); arm(P, 'R', -1.5 - 0.3 * h, 0.35 * (1 - h) - 0.1, -0.3 - 0.5 * h); arm(P, 'L', -1.4 - 0.3 * h, 0.35 * (1 - h) - 0.1, -0.35 - 0.5 * h); P.r('thighL', -0.45 * h); P.r('shinL', 0.4 * h); P.r('thighR', 0.35 * h); return; }
    humanCommon(P, clip, t);
  },
};

export const wizard = {
  skeleton: () => humanBones().bone('hat', 'head', 0, 1.98, -0.03).bone('beard', 'head', 0, 1.58, 0.08),
  build(k) {
    const R = '#c6c6c6', W = '#efede6';
    humanBody(k, {
      torso: R, torsoTeam: 0.92, torsoMat: MAT.CLOTH,
      sleeve: R, sleeveTeam: 0.92, sleeveMat: MAT.CLOTH,
      fore: R, foreTeam: 0.92, foreMat: MAT.CLOTH,
      legs: '#4c4358', beard: W, noBrows: true,
    });
    // Flowing pleated archmage robe with wide embroidered gold border & central arcane stole
    k.tube([
      { p: [0, 1.05, 0], r: [0.152, 0.118], b: 'hips' },
      { p: [0, 0.74, 0], r: [0.205, 0.184], b: 'hips' },
      { p: [0, 0.4, -0.01], r: [0.268, 0.258], b: 'hips' },
      { p: [0, 0.065, -0.02], r: [0.34, 0.335], b: 'hips' },
    ], { c: R, team: 0.92, mat: MAT.CLOTH, seg: 16, capA: false, capB: false, rough: 0.92, profile: (a, f) => 1 + Math.sin(a * 11) * 0.045 * f });
    k.tube([
      { p: [0, 0.115, -0.02], r: [0.344, 0.34] },
      { p: [0, 0.055, -0.02], r: [0.352, 0.348] },
    ], { b: 'hips', c: GOLD, ...BR, seg: 16, capA: false, capB: false, profile: (a) => 1 + Math.sin(a * 11) * 0.045, max: 1 });
    // Layered shoulder mantle with flush gold border piping + clasp medallion (zero protruding rings!)
    k.tube([
      { p: [0, 1.485, 0], r: [0.105, 0.1] },
      { p: [0, 1.425, 0], r: [0.215, 0.148] },
      { p: [0, 1.355, -0.003], r: [0.236, 0.158] },
      { p: [0, 1.335, -0.003], r: [0.24, 0.16], c: GOLD, ...BR },
    ], { b: 'torso', c: '#d8d8d8', team: 0.95, mat: MAT.CLOTH, rough: 0.9, seg: 14, capA: false, capB: false, subdiv: 1, max: 1 });
    k.ball('torso', [0, 1.438, 0.13], [0.026, 0.026, 0.012], GOLD, { ...BR, seg: 8, max: 0 });
    k.ball('torso', [0, 1.438, 0.141], 0.012, '#7ce4ff', { seg: 6, glow: 2.2, max: 0 });

    // Ornate gold central stole + heavy leather belt + brass clasp + hanging spellbook & mana vial
    k.box('hips', [0, 0.6, 0.236], [0.072, 0.84, 0.012], GOLD, { rot: [-0.24, 0, 0], ...BR, max: 1 });
    k.tube([{ p: [0, 0.985, 0.004], r: [0.172, 0.134] }, { p: [0, 1.05, 0.004], r: [0.168, 0.13] }], { b: 'hips', c: '#54351e', mat: MAT.LEATHER, rough: 0.62, seg: 12, capA: false, capB: false, max: 1 });
    k.box('hips', [0, 1.018, 0.138], [0.052, 0.054, 0.016], GOLD, { ...BR, max: 0 });
    // Leather-bound spellbook on left hip & glowing arcane potion vial on right hip
    k.box('hips', [0.195, 0.88, 0.04], [0.048, 0.145, 0.115], '#5c241c', { rot: [0.08, 0.18, -0.15], mat: MAT.LEATHER, rough: 0.68, max: 0 });
    k.box('hips', [0.218, 0.88, 0.04], [0.012, 0.13, 0.022], GOLD, { rot: [0.08, 0.18, -0.15], ...BR, max: 0 });
    k.ball('hips', [-0.188, 0.905, 0.055], [0.028, 0.038, 0.028], '#6ee2ff', { seg: 7, glow: 1.8, max: 0 });

    // Gracefully flared bell sleeves with flush embroidered gold cuffs (integrated into sleeve tube, zero floating ring!)
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.tube([
        { p: [x * 0.246, 1.12, 0], r: 0.056 },
        { p: [x * 0.252, 1.01, 0.004], r: 0.072 },
        { p: [x * 0.255, 0.92, 0.006], r: 0.086 },
        { p: [x * 0.256, 0.895, 0.008], r: 0.092, c: GOLD, ...BR, team: 0 },
      ], { b: 'fore' + n, c: R, team: 0.92, mat: MAT.CLOTH, seg: 12, capA: false, capB: false, subdiv: 1, rough: 0.92, max: 1 });
    }

    // Multi-layered sculpted flowing beard, sweeping mustache, bushy brows & shoulder hair
    k.tube([
      { p: [0, 1.625, 0.07], r: [0.068, 0.046], b: 'head' },
      { p: [0, 1.5, 0.125], r: [0.072, 0.042], b: 'beard' },
      { p: [0, 1.32, 0.152], r: [0.052, 0.032], b: 'beard' },
      { p: [0, 1.13, 0.155], r: [0.012, 0.01], b: 'beard' },
    ], { c: W, mat: MAT.FUR, seg: 10, rough: 0.96, profile: (a) => 1 + Math.sin(a * 6) * 0.08 });
    for (const x of [-1, 1]) {
      k.tube([
        { p: [x * 0.052, 1.615, 0.072], r: [0.032, 0.028], b: 'head' },
        { p: [x * 0.056, 1.46, 0.118], r: [0.028, 0.022], b: 'beard' },
        { p: [x * 0.034, 1.29, 0.145], r: 0.009, b: 'beard' },
      ], { c: '#e3e0d8', mat: MAT.FUR, seg: 7, rough: 0.96, max: 0 });
      k.tube([
        { p: [x * 0.008, 1.638, 0.116], r: 0.018 },
        { p: [x * 0.055, 1.618, 0.118], r: 0.014 },
        { p: [x * 0.098, 1.575, 0.095], r: 0.006 },
      ], { b: 'head', c: W, mat: MAT.FUR, seg: 6, max: 0 });
      k.box('head', [x * 0.036, 1.712, 0.108], [0.046, 0.014, 0.018], W, { rot: [0, 0, x * 0.24], mat: MAT.FUR, max: 0 });
    }
    k.ball('head', [0, 1.655, -0.032], [0.102, 0.132, 0.096], W, { seg: 10, mat: MAT.FUR, max: 1, rough: 0.98 });

    // Classic pointed crooked archmage hat with sleek sweeping brim (separate brim + cone avoids spline overshoot!)
    k.tube([
      { p: [0, 1.725, 0.005], r: [0.268, 0.262], b: 'head' },
      { p: [0, 1.74, 0.005], r: [0.195, 0.198], b: 'head' },
      { p: [0, 1.752, 0.005], r: [0.122, 0.132], b: 'head' },
    ], { c: R, team: 0.95, mat: MAT.CLOTH, seg: 16, capA: false, capB: false, subdiv: 1, rough: 0.94, profile: (a) => 1 + Math.sin(a * 3) * 0.035 });
    k.torus('head', [0, 1.726, 0.005], [0.266, 0.26], 0.007, GOLD, { ...BR, seg: 16, tseg: 4, max: 0 });
    k.tube([
      { p: [0, 1.748, 0.005], r: [0.124, 0.134], b: 'head' },
      { p: [0, 1.88, 0], r: [0.09, 0.094], b: 'head' },
      { p: [0.015, 2.02, -0.035], r: 0.054, b: 'hat' },
      { p: [0.045, 2.15, -0.115], r: 0.012, b: 'hat' },
    ], { c: R, team: 0.95, mat: MAT.CLOTH, seg: 14, capA: false, rough: 0.94 });
    k.tube([{ p: [0, 1.752, 0.005], r: [0.128, 0.138] }, { p: [0, 1.795, 0.004], r: [0.115, 0.123] }], { b: 'head', c: GOLD, ...BR, seg: 14, capA: false, capB: false, max: 1 });
    k.box('head', [0, 1.775, 0.134], [0.044, 0.046, 0.014], '#f0cc6c', { ...BR, max: 0 });

    // Gnarled arcane staff with gold wire binding, 4 curving prongs, faceted glowing crystal & golden astrolabe ring
    k.tube([
      { p: [-0.257, 0.02, 0.05], r: 0.017 },
      { p: [-0.264, 0.55, 0.042], r: 0.021 },
      { p: [-0.248, 1.15, 0.054], r: 0.02 },
      { p: [-0.26, 1.56, 0.048], r: 0.024 },
      { p: [-0.257, 1.72, 0.05], r: 0.032 },
    ], { b: 'handR', c: '#54361d', mat: MAT.WOOD, rough: 0.78, seg: 8 });
    for (const y of [0.92, 1.66]) k.torus('handR', [-0.257, y, 0.05], 0.028, 0.006, GOLD, { ...BR, seg: 9, tseg: 4, max: 0 });
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU;
      k.tube([
        { p: [-0.257, 1.7, 0.05], r: 0.016 },
        { p: [-0.257 + S(a) * 0.082, 1.81, 0.05 + C(a) * 0.082], r: 0.013 },
        { p: [-0.257 + S(a) * 0.032, 1.95, 0.05 + C(a) * 0.032], r: 0.005, c: GOLD, ...BR },
      ], { b: 'handR', c: '#654223', mat: MAT.WOOD, seg: 6, max: 0 });
    }
    k.ball('handR', [-0.257, 1.83, 0.05], [0.046, 0.078, 0.046], '#8ce8ff', { seg: 6, exactSeg: true, flat: true, glow: 3.4 });
    k.torus('handR', [-0.257, 1.83, 0.05], 0.095, 0.006, GOLD, { ...BR, rot: [0.55, 0, 0.45], seg: 14, tseg: 5, max: 0 });
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    if (humanCommon(P, clip, t)) {
      if (clip === CLIP.IDLE || clip === CLIP.WALK || clip === CLIP.RUN) { if (clip !== CLIP.IDLE) { for (const n of ['R', 'L']) { const i = P.s.names['thigh' + n]; P.rot[i * 3] *= 0.5; } } arm(P, 'R', -0.75 + s * 0.05, 0.22, -0.75); P.r('handR', 1.45 - s * 0.05, 0, 0); arm(P, 'L', -s * 0.35, 0.16, -0.45); P.r('hat', S(a * 2) * 0.06); P.r('beard', S(a * 2) * 0.05); } return;
    }
    const h = bump(t, 0.1, 0.48, 1), w = bump(t, 0, 0.25, 0.48);
    if (clip === CLIP.TAUNT) { arm(P, 'R', -2.3 * h - 0.6, 0.2, -0.4); P.r('handR', 1.35 + h * 0.95); arm(P, 'L', -2.4 * h, 0.5 * h, -0.3); P.r('head', -0.3 * h); return; }
    P.r('torso', -0.15 * w + 0.22 * h, -0.4 * w + 0.35 * h); arm(P, 'R', -0.8 - 1.0 * w - 0.75 * h, 0.2, -0.75 + 0.55 * h); P.r('handR', 1.45 + 0.9 * w - 0.35 * h); arm(P, 'L', -1.5 * h, 0.35, -0.5 + h * 0.3); P.r('thighL', -0.3 * h); P.r('thighR', 0.2 * h);
  },
};
export { STEEL, DARK_STEEL, GOLD, LEATHER, DARK_LEATHER, WOOD, RED, M, BR };
