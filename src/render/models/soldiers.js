import { MAT } from '../modelkit.js';
import { CLIP } from '../../shared/units.js';
import { arm, bump, humanBody, humanBones, humanCommon, legs, seg, skirt, SKIN } from './human.js';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2;
const STEEL = '#bcc2ca', DARK_STEEL = '#8c94a0', GOLD = '#dca53f', LEATHER = '#643d22', DARK_LEATHER = '#3e2414', WOOD = '#7a5230', RED = '#b3261c';
const M = { metal: 0.88, rough: 0.3, mat: MAT.STEEL }, BR = { metal: 0.92, rough: 0.26, mat: MAT.GOLD };

// Sculpted Roman Scutum: exact cylindrical arc with real thickness, conforming curved brass rim,
// riveted domed umbo, embossed golden laurel wreath, surface-projected eagle-wing & lightning bolts,
// corner brass reinforcement plates, and wooden rear bracing + handle.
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
  // Corner brass reinforcement plates hugging the 4 shield corners
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    k.box(b, pt(sx * 0.91, sy * 0.92, 0.015), [0.052, 0.056, 0.01], GOLD, { rot: [0, sx * halfAng * 0.9, 0], ...BR, max: 0 });
  }

  // Domed brass umbo (boss) + flanged backing plate + 4 rivets flush on front surface
  const p0 = pt(0, 0, 0.014);
  k.box(b, p0, [0.165, 0.185, 0.014], GOLD, { ...BR, bevel: 0.25, max: 1 });
  k.ball(b, pt(0, 0, 0.02), [0.074, 0.074, 0.07], GOLD, { seg: 10, ...BR, max: 1 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    k.ball(b, pt(sx * 0.16, sy * 0.13, 0.022), 0.012, '#f0ce74', { seg: 5, ...BR, max: 0 });
  }

  // Sculpted embossed golden laurel wreath encircling the domed umbo (hugs exact cylindrical surface!)
  for (const sx of [-1, 1]) {
    const wreath = [];
    for (let i = 0; i <= 6; i++) {
      const f = i / 6, u = sx * (0.24 + 0.19 * S(f * Math.PI)), v = -0.35 + f * 0.7;
      wreath.push({ p: pt(u, v, 0.018), r: [0.011, 0.007] });
    }
    k.tube(wreath, { b, c: '#f0cc68', ...BR, seg: 5, subdiv: 1, max: 1 });
    // Embossed laurel leaf nodes paired along the wreath arc
    for (let i = 1; i <= 5; i++) {
      const f = i / 6, u = sx * (0.25 + 0.19 * S(f * Math.PI)), v = -0.35 + f * 0.7;
      k.ball(b, pt(u + sx * 0.045, v + 0.02, 0.019), [0.02, 0.012, 0.007], '#f6d87e', { rot: [0, u * halfAng, sx * (0.5 - f * 0.9)], seg: 5, ...BR, max: 0 });
      k.ball(b, pt(u - sx * 0.032, v + 0.015, 0.019), [0.016, 0.01, 0.007], GOLD, { rot: [0, u * halfAng, sx * (-0.4 + f * 0.7)], seg: 5, ...BR, max: 0 });
    }
  }
  // Laurel wreath bottom ribbon clasp
  k.ball(b, pt(0, -0.35, 0.02), [0.028, 0.016, 0.009], '#f2ce6e', { seg: 6, ...BR, max: 0 });

  // Central bronze spine rib + surface-projected Roman eagle-wing & thunderbolt reliefs (ZERO floating sticks!)
  k.tube([
    { p: pt(0, -0.88, 0.016), r: [0.014, 0.009] },
    { p: pt(0, -0.36, 0.017), r: [0.019, 0.01] },
    { p: pt(0, 0.36, 0.017), r: [0.019, 0.01] },
    { p: pt(0, 0.88, 0.016), r: [0.014, 0.009] },
  ], { b, c: GOLD, ...BR, seg: 6, subdiv: 1, max: 1 });

  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      // Barbed curved golden thunderbolts radiating along the cylindrical surface
      k.tube([
        { p: pt(sx * 0.34, sy * 0.28, 0.018), r: [0.012, 0.007] },
        { p: pt(sx * 0.54, sy * 0.46, 0.018), r: [0.015, 0.008] },
        { p: pt(sx * 0.48, sy * 0.56, 0.018), r: [0.014, 0.008] },
        { p: pt(sx * 0.78, sy * 0.74, 0.018), r: [0.006, 0.005] },
      ], { b, c: '#ecc760', ...BR, seg: 5, subdiv: 1, max: 0 });
      // Dual-tiered sculpted eagle-wing feather bars hugging the arc
      k.tube([
        { p: pt(sx * 0.44, sy * 0.05, 0.017), r: [0.014, 0.007] },
        { p: pt(sx * 0.66, sy * 0.13, 0.017), r: [0.013, 0.007] },
        { p: pt(sx * 0.85, sy * 0.27, 0.017), r: [0.006, 0.005] },
      ], { b, c: GOLD, ...BR, seg: 5, subdiv: 1, max: 0 });
      k.tube([
        { p: pt(sx * 0.44, sy * 0.14, 0.017), r: [0.011, 0.006] },
        { p: pt(sx * 0.68, sy * 0.26, 0.017), r: [0.01, 0.006] },
        { p: pt(sx * 0.84, sy * 0.42, 0.017), r: [0.005, 0.005] },
      ], { b, c: '#f0cd6c', ...BR, seg: 5, subdiv: 1, max: 0 });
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

    // Roman caligae strapped sandals + sculpted bronze greaves + domed bronze knee cops (poleyns)
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      for (const y of [0.095, 0.135, 0.175]) {
        k.torus('shin' + n, [x * 0.107, y, 0.002], [0.046, 0.048], 0.007, DARK_LEATHER, { mat: MAT.LEATHER, rough: 0.65, seg: 10, tseg: 4, max: 0 });
      }
      // Contoured front shin greave
      k.tube([
        { p: [x * 0.107, 0.19, 0.016], r: [0.044, 0.036] },
        { p: [x * 0.106, 0.34, 0.018], r: [0.056, 0.045] },
        { p: [x * 0.105, 0.48, 0.022], r: [0.055, 0.045] },
      ], { b: 'shin' + n, c: GOLD, ...BR, seg: 9, capA: false, capB: false, max: 1 });
      // Sculpted bronze knee cop (poleyn) capping the shin greave cleanly
      k.ball('shin' + n, [x * 0.105, 0.506, 0.044], [0.058, 0.055, 0.04], GOLD, { seg: 9, rot: [0.14, 0, 0], ...BR, max: 1 });
      k.box('shin' + n, [x * 0.105, 0.506, 0.079], [0.014, 0.072, 0.014], '#f0ce74', { ...BR, max: 0 });
      k.ball('shin' + n, [x * 0.154, 0.504, 0.038], [0.02, 0.03, 0.022], GOLD, { seg: 6, ...BR, max: 0 });
      k.ball('shin' + n, [x * 0.105, 0.508, 0.086], 0.01, '#f6dc88', { seg: 5, ...BR, max: 0 });
    }

    // ---- Lorica Segmentata (Roman Segmented Plate Armor) ----
    // Upper chest yoke & collar breastplate (cleanly encloses upper chest — zero tunic clipping!)
    k.tube([
      { p: [0, 1.32, 0.014], r: [0.208, 0.146] },
      { p: [0, 1.415, 0.006], r: [0.198, 0.13] },
      { p: [0, 1.472, 0.002], r: [0.105, 0.095] },
    ], { b: 'torso', c: STEEL, ...M, seg: 14, capA: false, capB: false });
    // Brass neck trim, gilded collar rivets & front breastplate hinge clasps
    k.torus('torso', [0, 1.472, 0.002], [0.1, 0.092], 0.01, GOLD, { ...BR, seg: 12, tseg: 5, max: 0 });
    for (const sx of [-1, 1]) {
      k.box('torso', [sx * 0.055, 1.385, 0.144], [0.024, 0.055, 0.014], GOLD, { ...BR, rot: [-0.22, sx * 0.18, 0], max: 0 });
      for (const a of [0.28, 0.62, 0.96]) {
        k.ball('torso', [sx * S(a) * 0.198, 1.418, 0.008 + C(a) * 0.132], 0.008, '#f0ce74', { seg: 5, ...BR, max: 0 });
      }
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

    // Crossed leather chest harness + embossed golden Roman phalerae war medals (strictly proud of steel hull!)
    const chestPt = (ang, y, dr = 0.014) => {
      const f = Math.min(1, Math.max(0, (y - 1.035) / 0.29));
      const up = Math.max(0, (y - 1.325) / 0.09);
      const rx = (0.176 + f * 0.0475) * (1 - up * 0.08);
      const rz = (0.14 + f * 0.02) * (1 - up * 0.14);
      const zc = 0.012 - up * 0.005;
      return [S(ang) * (rx + dr), y, zc + C(ang) * (rz + dr)];
    };
    for (const sx of [-1, 1]) {
      k.tube([
        { p: chestPt(sx * -0.56, 1.4, 0.014), r: [0.016, 0.007] },
        { p: chestPt(sx * -0.28, 1.305, 0.014), r: [0.016, 0.007] },
        { p: chestPt(0, 1.21, 0.014), r: [0.017, 0.007] },
        { p: chestPt(sx * 0.28, 1.115, 0.014), r: [0.016, 0.007] },
        { p: chestPt(sx * 0.48, 1.035, 0.014), r: [0.015, 0.007] },
      ], { b: 'torso', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.56, seg: 6, subdiv: 1, max: 1 });
    }
    const phalerae = [
      [0, 1.21, 0.033, 1],
      [-0.35, 1.32, 0.028, 1],
      [0.35, 1.32, 0.028, 1],
      [-0.31, 1.105, 0.025, 0],
      [0.31, 1.105, 0.025, 0],
    ];
    for (const [ang, py, radP, mx] of phalerae) {
      k.ball('torso', chestPt(ang, py, 0.02), [radP, radP, 0.011], GOLD, { rot: [0, ang, 0], seg: 8, ...BR, max: mx });
      k.ball('torso', chestPt(ang, py, 0.027), [radP * 0.58, radP * 0.58, 0.008], '#f5d678', { rot: [0, ang, 0], seg: 6, ...BR, max: 0 });
      k.ball('torso', chestPt(ang, py, 0.032), [radP * 0.28, radP * 0.28, 0.006], RED, { rot: [0, ang, 0], seg: 5, rough: 0.22, mat: MAT.CHITIN, max: 0 });
    }

    // 4 overlapping curved laminated steel shoulder guards (epaulette lames) + gilded rivets + scalloped leather subarmalis strips
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      for (let i = 0; i < 4; i++) {
        k.ball('arm' + n, [x * (0.192 + i * 0.015), 1.445 - i * 0.038, 0.004], [0.096 - i * 0.005, 0.052, 0.106 - i * 0.004], i % 2 ? '#c8ced6' : '#9ca4b0', {
          seg: 11, to: 0.56, rot: [0, 0, x * (-0.18 - i * 0.08)], ...M, max: 1,
        });
        // Gilded shoulder lame rivets along front & outer crest
        k.ball('arm' + n, [x * (0.205 + i * 0.016), 1.472 - i * 0.039, 0.058 - i * 0.005], 0.0075, '#f0ce74', { seg: 5, ...BR, max: 0 });
        k.ball('arm' + n, [x * (0.205 + i * 0.016), 1.472 - i * 0.039, -0.05 + i * 0.005], 0.0075, '#f0ce74', { seg: 5, ...BR, max: 0 });
      }
      // Brass shoulder hinge rivet on top lame
      k.ball('arm' + n, [x * 0.185, 1.488, 0.04], 0.012, GOLD, { seg: 6, ...BR, max: 0 });
      // Layered scalloped leather subarmalis strips peeking neatly beneath bottom steel pauldron lame
      for (let si = 0; si < 6; si++) {
        const sa = -1.15 + si / 5 * 2.3;
        const sxP = x * (0.23 + C(sa) * 0.068), szP = 0.004 + S(sa) * 0.072;
        k.box('arm' + n, [sxP, 1.292, szP], [0.012, 0.068, 0.03], '#5c2416', { rot: [0, -x * sa, x * 0.22], mat: MAT.LEATHER, rough: 0.66, bevel: 0.28, max: 0 });
        k.ball('arm' + n, [sxP + x * C(sa) * 0.009, 1.26, szP + S(sa) * 0.009], 0.007, GOLD, { seg: 5, ...BR, max: 0 });
      }
      // Leather forearm bracer strap wrapping cleanly around forearm
      k.tube([{ p: [x * 0.251, 1.035, 0.005], r: 0.055 }, { p: [x * 0.255, 0.93, 0.009], r: 0.044 }], { b: 'fore' + n, c: LEATHER, mat: MAT.LEATHER, rough: 0.62, seg: 10, capA: false, capB: false, max: 0 });
    }

    // Pleated red Roman tunic skirt + studded cingulum belt + clean non-clipping leather pteruges
    skirt(k, 1.0, 0.61, 0.18, 0.244, '#c9c9c9', { team: 0.95, pleats: 12, pleatAmp: 0.025 });
    k.tube([{ p: [0, 0.96, 0.005], r: [0.186, 0.146] }, { p: [0, 1.03, 0.005], r: [0.182, 0.142] }], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.58, seg: 12, capA: false, capB: false, max: 1 });
    // Embossed brass belt plates & buckle
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU;
      k.box('hips', [S(a) * 0.188, 0.995, 0.005 + C(a) * 0.148], [0.042, 0.044, 0.012], GOLD, { rot: [0, a, 0], ...BR, max: 0 });
    }
    // 12 sculpted leather pteruges cleanly outside skirt radius with brass lunula tips (ZERO z-fighting or thigh clip!)
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) / 12 * TAU, sa = S(a), ca = C(a);
      k.box('hips', [sa * 0.23, 0.825, 0.005 + ca * 0.204], [0.044, 0.25, 0.015], LEATHER, { rot: [-0.22, a, 0], mat: MAT.LEATHER, rough: 0.65, max: 0 });
      k.ball('hips', [sa * 0.254, 0.705, 0.005 + ca * 0.23], [0.018, 0.018, 0.01], GOLD, { ...BR, seg: 6, max: 0 });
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
    // Curved brow reinforcing visor peak + embossed golden laurel wreath relief & brow filigree rivets
    {
      const brow = [];
      for (let i = 0; i < 7; i++) { const a = -0.85 + i / 6 * 1.7; brow.push({ p: [S(a) * 0.128, 1.712, 0.01 + C(a) * 0.136], r: [0.01, 0.016] }); }
      k.tube(brow, { b: 'head', c: GOLD, ...BR, seg: 6, subdiv: 1, max: 1 });
      // Embossed golden laurel relief leaves & brow filigree rivets hugging above the visor peak
      for (let i = 0; i < 7; i++) {
        const a = -0.78 + i / 6 * 1.56;
        k.ball('head', [S(a) * 0.112, 1.724 + C(a) * 0.014, 0.008 + C(a) * 0.126], [0.013, 0.009, 0.008], '#f4d272', { rot: [0, a, a * 0.35], seg: 5, ...BR, max: 0 });
      }
      k.ball('head', [0, 1.744, 0.128], [0.018, 0.016, 0.01], '#f7dc84', { seg: 6, ...BR, max: 0 });
      // Sweeping golden temple laurel branches hugging helmet sides
      for (const sx of [-1, 1]) {
        k.tube([
          { p: [sx * 0.055, 1.734, 0.11], r: 0.006 },
          { p: [sx * 0.098, 1.742, 0.055], r: 0.007 },
          { p: [sx * 0.106, 1.738, -0.02], r: 0.005 },
        ], { b: 'head', c: '#f2cf6c', ...BR, seg: 5, subdiv: 1, max: 0 });
      }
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
    // Sculpted bronze ear-protecting flanges + sharper hinged cheek plates (bucculae) with chin-tie rivets
    for (const x of [-1, 1]) {
      // Curved bronze ear-guard flange arching around ear cutout
      k.tube([
        { p: [x * 0.102, 1.658, -0.024], r: [0.008, 0.012] },
        { p: [x * 0.115, 1.692, 0.004], r: [0.009, 0.014] },
        { p: [x * 0.106, 1.662, 0.036], r: [0.008, 0.012] },
      ], { b: 'head', c: GOLD, ...BR, seg: 6, subdiv: 1, max: 0 });
      // Sharper contoured cheekplate (buccula) + top golden hinge bar + embossed boss + chin-tie stud
      k.box('head', [x * 0.088, 1.622, 0.056], [0.014, 0.116, 0.074], STEEL, { taper: 1.24, rot: [0.08, x * 0.2, x * -0.14], ...M, max: 1 });
      k.box('head', [x * 0.095, 1.678, 0.048], [0.01, 0.012, 0.046], GOLD, { rot: [0, x * 0.18, 0], ...BR, max: 0 });
      k.ball('head', [x * 0.095, 1.628, 0.068], [0.008, 0.016, 0.016], GOLD, { seg: 6, ...BR, max: 0 });
      k.ball('head', [x * 0.072, 1.576, 0.086], 0.0085, '#f2cf6c', { seg: 5, ...BR, max: 0 });
    }
    // Leather chin-tie cord connecting cheekplate rivets beneath chin
    k.tube([
      { p: [-0.07, 1.576, 0.085], r: 0.005 },
      { p: [0, 1.562, 0.092], r: 0.005 },
      { p: [0.07, 1.576, 0.085], r: 0.005 },
    ], { b: 'head', c: DARK_LEATHER, mat: MAT.LEATHER, seg: 5, subdiv: 1, max: 0 });

    // Ornate golden crest-box finial + richer thicker dual-tone horsehair crista plume
    k.box('head', [0, 1.815, 0.005], [0.026, 0.038, 0.094], GOLD, { ...BR, max: 1 });
    for (const sz of [-1, 1]) {
      k.ball('head', [0, 1.832, 0.005 + sz * 0.052], [0.015, 0.016, 0.015], '#f5d576', { seg: 6, ...BR, max: 0 });
    }
    {
      const rows = [[], [], []], n = k.detail === 0 ? 15 : 6;
      for (let i = 0; i < n; i++) {
        const a = -0.68 + i / (n - 1) * 2.58, r0 = 0.12, r1 = 0.184, r2 = 0.244;
        rows[0].push({ p: [0, 1.71 + C(a) * r0, 0.005 - S(a) * r0], b: 'head' });
        rows[1].push({ p: [0, 1.71 + C(a) * r1, 0.005 - S(a) * r1], b: 'head' });
        rows[2].push({ p: [0, 1.71 + C(a) * r2, 0.005 - S(a) * r2], b: 'head' });
      }
      k.sheet(rows, (v) => (v > 0.62 ? '#f4f4f4' : '#c6c6c6'), { team: 1, rough: 0.9, mat: MAT.FUR, thick: 0.048, subdiv: 1 });
      // Crisp dual-tone cream-ivory outer crest ridge stripe so the plume pops unmistakably from overhead!
      const tipRows = [[], []];
      for (let i = 0; i < n; i++) {
        const a = -0.62 + i / (n - 1) * 2.46, rA = 0.228, rB = 0.264;
        tipRows[0].push({ p: [0, 1.71 + C(a) * rA, 0.005 - S(a) * rA], b: 'head' });
        tipRows[1].push({ p: [0, 1.71 + C(a) * rB, 0.005 - S(a) * rB], b: 'head' });
      }
      k.sheet(tipRows, '#f4ecd6', { team: 0, rough: 0.92, mat: MAT.FUR, thick: 0.022, subdiv: 1, max: 1 });
    }

    // ---- Sculpted Double-Edged Gladius with Fuller & Chased Guard/Pommel ----
    k.blade('handR', [-0.257, 0.87, 0.09], 0.5, 0.052, 0.044, 0.015, '#e2e7ee', { metal: 0.94, rough: 0.18, mat: MAT.STEEL, tip: 0.74, leaf: -0.06 });
    k.box('handR', [-0.257, 0.87, 0.26], [0.01, 0.017, 0.3], '#c6cdd6', { metal: 0.92, rough: 0.24, mat: MAT.STEEL, max: 0 });
    k.ball('handR', [-0.257, 0.87, 0.086], [0.058, 0.023, 0.022], GOLD, { ...BR, seg: 8, max: 1 });
    k.torus('handR', [-0.257, 0.87, 0.072], 0.02, 0.006, '#f2ce6e', { rot: [Math.PI * 0.5, 0, 0], ...BR, seg: 8, tseg: 4, max: 0 });
    k.tube([{ p: [-0.257, 0.87, 0.07], r: 0.017 }, { p: [-0.257, 0.87, -0.035], r: 0.016 }], { b: 'handR', c: '#e5d9be', mat: MAT.CHITIN, rough: 0.45, seg: 8, wrinkle: 4, wrinkleAmp: 0.13, max: 0 });
    k.torus('handR', [-0.257, 0.87, -0.036], 0.019, 0.0055, '#f2ce6e', { rot: [Math.PI * 0.5, 0, 0], ...BR, seg: 8, tseg: 4, max: 0 });
    k.ball('handR', [-0.257, 0.87, -0.058], [0.031, 0.031, 0.028], GOLD, { ...BR, seg: 8, max: 0 });
    k.ball('handR', [-0.257, 0.87, -0.086], 0.011, '#f5d678', { ...BR, seg: 6, max: 0 });

    // ---- Detailed Pilum with Weighted Iron Pyramidal Socket (scaled to zero except while throwing) ----
    k.limb('pilum', [-0.257, 0.87, -0.82], [-0.257, 0.87, 0.48], 0.015, 0.017, WOOD, { seg: 6, mat: MAT.WOOD, max: 1 });
    k.ball('pilum', [-0.257, 0.87, 0.47], [0.03, 0.03, 0.034], DARK_STEEL, { seg: 7, ...M, max: 0 });
    k.box('pilum', [-0.257, 0.87, 0.535], [0.044, 0.095, 0.044], STEEL, { rot: [Math.PI * 0.5, 0, 0], taper: 0.5, ...M, max: 1 });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      k.ball('pilum', [-0.257 + sx * 0.02, 0.87 + sy * 0.02, 0.505], 0.0055, GOLD, { seg: 4, ...BR, max: 0 });
    }
    k.limb('pilum', [-0.257, 0.87, 0.56], [-0.257, 0.87, 1.06], 0.008, 0.008, STEEL, { seg: 6, ...M, max: 1 });
    k.blade('pilum', [-0.257, 0.87, 1.04], 0.16, 0.028, 0.022, 0.014, '#dfe4ea', { ...M, tip: 0.3, max: 1 });

    scutum(k, 'shield', [0.375, 1.02, 0.05]);
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    P.k('pilum', 0.001);
    if (humanCommon(P, clip, t)) {
      if (clip === CLIP.DIE || clip === CLIP.AIR || clip === CLIP.RISE) { const q = seg(t, 0, 0.7); P.m('shield', 0.25 * q, -0.1, 0.1 - 0.02 * q); P.r('shield', 0.1, 1.2 - 1.2 * q, 0.5 * q); return; }
      const run = clip === CLIP.RUN; arm(P, 'R', run ? s * 0.7 - 0.2 : s * 0.35, 0.12, run ? -1.2 : -0.5); arm(P, 'L', -0.4 - s * 0.08, 0.1, -0.96); P.m('shield', 0.095, s * 0.02, 0.17); P.r('shield', 0.05, 1.05, 0); return;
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
    // Quilted leather brigandine jerkin with rows of brass/iron studs, dark-leather chest guard & asymmetrical bow-shoulder spaulder
    k.tube([
      { p: [0, 1.05, 0.006], r: [0.162, 0.124] },
      { p: [0, 1.28, 0.014], r: [0.204, 0.144] },
      { p: [0, 1.43, 0.002], r: [0.175, 0.118] },
    ], { b: 'torso', c: '#6e4525', mat: MAT.LEATHER, rough: 0.68, seg: 12, capA: false, capB: false, max: 1 });
    // Dark-leather jerkin bottom trim hem
    k.torus('torso', [0, 1.055, 0.006], [0.165, 0.127], 0.008, DARK_LEATHER, { mat: MAT.LEATHER, rough: 0.58, seg: 12, tseg: 4, max: 1 });
    // Helper matching brigandine jerkin elliptical hull for flush studs & chest arrow-guard tab
    const jerkPt = (ang, y, dr = 0.005) => {
      const f = y <= 1.28 ? (y - 1.05) / 0.23 : 1 - (y - 1.28) / 0.15;
      const rx = y <= 1.28 ? 0.162 + f * 0.042 : 0.175 + f * 0.029;
      const rz = y <= 1.28 ? 0.124 + f * 0.02 : 0.118 + f * 0.026;
      const zc = y <= 1.28 ? 0.006 + f * 0.008 : 0.002 + f * 0.012;
      return [S(ang) * (rx + dr), y, zc + C(ang) * (rz + dr)];
    };
    // Rows of gleaming brass & dark-iron brigandine studs across front & back of jerkin
    for (let ri = 0; ri < 3; ri++) {
      const sy = 1.115 + ri * 0.088;
      for (let si = -3; si <= 3; si++) {
        const a = si * 0.34;
        const isBrass = (ri + Math.abs(si)) % 2 === 0;
        k.ball('torso', jerkPt(a, sy, 0.005), 0.0065, isBrass ? GOLD : DARK_STEEL, { seg: 4, ...(isBrass ? BR : M), max: 0 });
      }
      for (let si = -2; si <= 2; si++) {
        const a = Math.PI + si * 0.36;
        k.ball('torso', jerkPt(a, sy, 0.005), 0.006, DARK_STEEL, { seg: 4, ...M, max: 0 });
      }
    }
    // Layered dark-leather chest arrow-guard tab (plastron) protecting left chest during draw
    k.box('torso', jerkPt(0.42, 1.285, 0.012), [0.112, 0.145, 0.012], '#3a2112', { rot: [-0.08, 0.42, -0.14], mat: MAT.LEATHER, rough: 0.56, bevel: 0.25, max: 0 });
    k.box('torso', jerkPt(0.45, 1.288, 0.02), [0.076, 0.102, 0.01], '#4e2d18', { rot: [-0.08, 0.45, -0.14], mat: MAT.LEATHER, rough: 0.58, bevel: 0.25, max: 0 });
    for (const [da, dy] of [[-0.14, 0.038], [0.14, 0.032], [0, -0.04]]) {
      k.ball('torso', jerkPt(0.45 + da, 1.288 + dy, 0.024), 0.0065, GOLD, { seg: 4, ...BR, max: 0 });
    }
    // Asymmetrical boiled-leather bow-shoulder spaulder with brass buckles on the left shoulder (armL)
    k.ball('armL', [0.204, 1.434, 0.004], [0.095, 0.056, 0.104], '#4a2a16', { seg: 11, to: 0.56, rot: [0, 0, -0.22], mat: MAT.LEATHER, rough: 0.54, max: 1 });
    k.ball('armL', [0.224, 1.374, 0.005], [0.086, 0.048, 0.092], '#5e381e', { seg: 10, to: 0.56, rot: [0, 0, -0.34], mat: MAT.LEATHER, rough: 0.58, max: 1 });
    for (let i = 0; i < 4; i++) {
      const a = -0.85 + i / 3 * 1.7;
      k.ball('armL', [0.218 + C(a) * 0.082, 1.396, 0.005 + S(a) * 0.084], 0.0065, GOLD, { seg: 4, ...BR, max: 0 });
    }
    k.torus('armL', [0.228, 1.326, 0.004], [0.064, 0.068], 0.008, DARK_LEATHER, { mat: MAT.LEATHER, rough: 0.55, seg: 10, tseg: 4, max: 0 });
    k.box('armL', [0.294, 1.326, 0.018], [0.012, 0.024, 0.026], GOLD, { ...BR, max: 0 });
    // Chest quiver baldric strap + brass buckles
    k.tube([
      { p: [-0.14, 1.44, 0.04], r: [0.024, 0.012] },
      { p: [0, 1.24, 0.152], r: [0.026, 0.012] },
      { p: [0.16, 1.04, 0.07], r: [0.024, 0.012] },
    ], { b: 'torso', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.6, seg: 6, max: 0 });
    k.box('torso', [0.01, 1.24, 0.162], [0.036, 0.034, 0.012], GOLD, { ...BR, rot: [0, 0, -0.65], max: 0 });
    // Waist belt, brass buckle, leather pouch & steel-and-brass crossguard hunting dagger
    k.tube([{ p: [0, 0.975, 0.004], r: [0.168, 0.13] }, { p: [0, 1.035, 0.004], r: [0.165, 0.128] }], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.6, seg: 12, capA: false, capB: false, max: 1 });
    k.box('hips', [0, 1.005, 0.134], [0.044, 0.046, 0.014], GOLD, { ...BR, max: 0 });
    k.box('hips', [-0.175, 0.94, 0.045], [0.055, 0.088, 0.078], LEATHER, { mat: MAT.LEATHER, rough: 0.68, max: 0 });
    // Hunting dagger scabbard with brass locket/chape + steel-and-brass crossguard hilt
    k.tube([
      { p: [0.175, 0.98, 0.04], r: [0.02, 0.014] },
      { p: [0.184, 0.76, -0.042], r: [0.012, 0.01] },
      { p: [0.186, 0.725, -0.055], r: [0.008, 0.007], c: GOLD, ...BR },
    ], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, seg: 6, max: 0 });
    k.torus('hips', [0.175, 0.975, 0.039], [0.022, 0.016], 0.005, GOLD, { rot: [0.35, 0, -0.05], ...BR, seg: 8, tseg: 4, max: 0 });
    k.box('hips', [0.173, 0.992, 0.046], [0.016, 0.012, 0.074], GOLD, { rot: [0.35, 0, -0.05], ...BR, max: 0 });
    k.tube([{ p: [0.173, 0.995, 0.047], r: 0.012 }, { p: [0.168, 1.08, 0.078], r: 0.011 }], { b: 'hips', c: '#4c2c18', mat: MAT.LEATHER, seg: 6, max: 0 });
    k.ball('hips', [0.167, 1.09, 0.082], [0.016, 0.014, 0.016], STEEL, { seg: 6, ...M, max: 0 });
    // Stitched leather forearm bracer straps on bow arm
    for (const y of [0.95, 1.01, 1.07]) k.torus('foreL', [0.252, y, 0.006], 0.048, 0.006, DARK_LEATHER, { mat: MAT.LEATHER, seg: 9, tseg: 4, max: 0 });

    // Sculpted draped faction hood with brow trim piping, gilded mantle edge & layered back-drape folds
    k.ball('head', [0, 1.678, -0.015], [0.116, 0.14, 0.132], '#dfdfdf', { team: 1, mat: MAT.CLOTH, seg: 12, to: 0.64, rot: [-0.55, 0, 0], rough: 0.94 });
    k.torus('head', [0, 1.67, 0.068], [0.106, 0.126], 0.018, '#d2d2d2', { team: 1, mat: MAT.CLOTH, rot: [1.52, 0, 0], seg: 12, tseg: 5, rough: 0.94, max: 1 });
    // Crisp golden hood brow trim piping so faction hood pops cleanly from overhead!
    k.torus('head', [0, 1.672, 0.081], [0.109, 0.128], 0.0065, GOLD, { ...BR, rot: [1.52, 0, 0], seg: 12, tseg: 4, max: 1 });
    k.tube([
      { p: [0, 1.59, -0.012], r: [0.104, 0.114] },
      { p: [0, 1.5, -0.006], r: [0.18, 0.156] },
      { p: [0, 1.41, 0], r: [0.248, 0.176] },
      { p: [0, 1.352, -0.005], r: [0.262, 0.185] },
      { p: [0, 1.338, -0.005], r: [0.265, 0.188], c: GOLD, ...BR, team: 0 },
    ], { b: 'torso', c: '#d8d8d8', team: 1, mat: MAT.CLOTH, seg: 12, rough: 0.94, capA: false, capB: false, subdiv: 1, profile: (a, f) => 1 + Math.sin(a * 8) * 0.038 * f });
    // Layered back-drape hood folds cascading down the nape
    k.tube([
      { p: [0, 1.725, -0.088], r: [0.068, 0.06] },
      { p: [0, 1.675, -0.172], r: [0.05, 0.042] },
      { p: [0, 1.575, -0.258], r: 0.014 },
    ], { b: 'head', c: '#d4d4d4', team: 1, mat: MAT.CLOTH, seg: 8, rough: 0.94, max: 1 });
    for (const sx of [-1, 1]) {
      k.tube([
        { p: [sx * 0.05, 1.705, -0.088], r: [0.032, 0.028] },
        { p: [sx * 0.062, 1.63, -0.156], r: [0.026, 0.022] },
        { p: [sx * 0.044, 1.555, -0.212], r: 0.011 },
      ], { b: 'head', c: '#c4c4c4', team: 1, mat: MAT.CLOTH, seg: 6, rough: 0.94, max: 0 });
    }

    // Stitched leather back quiver with leather lashing bands, studded brass rim & 13 colorful tri-fletched arrows
    k.tube([
      { p: [0.105, 1.04, -0.165], r: 0.052 },
      { p: [-0.01, 1.28, -0.17], r: 0.062 },
      { p: [-0.12, 1.51, -0.172], r: 0.07 },
    ], { b: 'torso', c: '#593820', mat: MAT.LEATHER, rough: 0.68, seg: 10, max: 1 });
    // Leather lashing bands wrapping the quiver barrel + bottom leather cap
    for (const [f, radQ] of [[0.24, 0.056], [0.54, 0.063], [0.8, 0.068]]) {
      const qx = 0.105 - 0.225 * f, qy = 1.04 + 0.47 * f, qz = -0.165 - 0.007 * f;
      k.torus('torso', [qx, qy, qz], radQ, 0.0075, DARK_LEATHER, { mat: MAT.LEATHER, rough: 0.56, rot: [0, 0, 0.446], seg: 10, tseg: 4, max: 0 });
    }
    k.ball('torso', [0.108, 1.032, -0.165], 0.05, DARK_LEATHER, { mat: MAT.LEATHER, seg: 7, max: 0 });
    k.torus('torso', [-0.118, 1.505, -0.172], 0.071, 0.009, GOLD, { ...BR, rot: [0, 0, 0.446], seg: 10, tseg: 4, max: 0 });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU;
      k.ball('torso', [-0.118 + C(a) * 0.068 * C(0.446), 1.505 + C(a) * 0.068 * S(0.446), -0.172 + S(a) * 0.073], 0.006, '#f4d474', { seg: 4, ...BR, max: 0 });
    }
    const fletchCols = ['#f3ecd8', '#c63529', '#e2a83b'];
    for (let i = 0; i < 13; i++) {
      const ring = i === 0 ? 0 : i <= 5 ? 1 : 2;
      const a = ring === 0 ? 0 : ring === 1 ? (i - 1) / 5 * TAU : (i - 6) / 7 * TAU + 0.35;
      const rr = ring === 0 ? 0 : ring === 1 ? 0.024 : 0.046;
      const sx = -0.125 + S(a) * rr, sz = -0.172 + C(a) * rr;
      const lenOff = (i % 3) * 0.015;
      const mx = i < 6 ? 1 : 0;
      k.limb('torso', [sx + 0.018, 1.49, sz], [sx - 0.038 - lenOff * 0.4, 1.63 + lenOff, sz], 0.0045, 0.0045, '#cbb589', { mat: MAT.WOOD, seg: 4, max: mx });
      const fc = fletchCols[i % 3];
      k.box('torso', [sx - 0.028 - lenOff * 0.3, 1.602 + lenOff, sz], [0.005, 0.074, 0.028], fc, { rot: [0, a, 0.446], mat: MAT.FUR, rough: 0.95, sharp: true, max: mx });
      k.box('torso', [sx - 0.028 - lenOff * 0.3, 1.602 + lenOff, sz], [0.005, 0.074, 0.028], fc, { rot: [0, a + 1.05, 0.446], mat: MAT.FUR, rough: 0.95, sharp: true, max: 0 });
    }

    // Sculpted laminated horn-tipped recurve bow with gold/leather grip wrapping & bone arrow-rest shelf
    const B = (y, z, b, r, c2) => ({ p: [0.257, y, z], b, r, ...(c2 ? { c: c2 } : {}) });
    k.tube([
      B(0.26, -0.145, 'bowB', 0.0065, '#f0e6ce'),
      B(0.32, -0.115, 'bowB', 0.0095, '#e8dcc0'),
      B(0.41, -0.055, 'bowB', 0.0125, '#5e3819'),
      B(0.56, 0.022, 'bowB', 0.0165),
      B(0.73, 0.058, 'handL', 0.0195),
      B(0.875, 0.048, 'handL', 0.023, DARK_LEATHER),
      B(1.02, 0.058, 'handL', 0.0195),
      B(1.19, 0.022, 'bowT', 0.0165),
      B(1.34, -0.055, 'bowT', 0.0125, '#5e3819'),
      B(1.43, -0.115, 'bowT', 0.0095, '#e8dcc0'),
      B(1.49, -0.145, 'bowT', 0.0065, '#f0e6ce'),
    ], { c: '#8d5b2c', mat: MAT.WOOD, rough: 0.6, seg: 8, keep: true });
    // Twin golden riser ferrule rings & spiral gold grip trim + carved bone arrow-rest shelf
    for (const gy of [0.805, 0.945]) {
      k.torus('handL', [0.257, gy, 0.052], 0.022, 0.0055, GOLD, { ...BR, seg: 9, tseg: 4, max: 0 });
    }
    for (const gy of [0.84, 0.875, 0.91]) {
      k.torus('handL', [0.257, gy, 0.049], 0.024, 0.0038, '#cfa144', { rot: [0.18, 0, 0.25], ...BR, seg: 8, tseg: 3, max: 0 });
    }
    k.box('handL', [0.257, 0.925, 0.06], [0.026, 0.012, 0.028], '#f0e6ce', { mat: MAT.CHITIN, rough: 0.42, max: 0 });
    const str = [[[0.257, 1.48, -0.14], 'bowT'], [[0.257, 0.875, -0.14], 'nock'], [[0.257, 0.27, -0.14], 'bowB']];
    k.sheet([str.map(([p, b]) => ({ p, b })), str.map(([p, b]) => ({ p: [p[0] + 0.007, p[1], p[2]], b }))], '#efe9da', { mat: MAT.CLOTH, subdiv: 1, max: 0 });
    k.limb('arrow', [0.257, 0.875, -0.135], [0.257, 0.875, 0.59], 0.006, 0.006, '#cbb589', { mat: MAT.WOOD, seg: 6, max: 1 });
    k.blade('arrow', [0.257, 0.875, 0.58], 0.088, 0.03, 0.019, 0.0085, '#e0e5ec', { ...M, tip: 0.25, max: 0 });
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
    const IRON = '#4b4540', RUST = '#683f26', RM = { metal: 0.66, rough: 0.72, mat: MAT.STEEL };
    humanBody(k, {
      skin: Z, torso: '#585243', torsoMat: MAT.CLOTH, sleeve: '#585243', sleeveMat: MAT.CLOTH,
      legs: '#484237', legsMat: MAT.CLOTH, calf: Z, shoe: '#382e24', bareFoot: 'L',
      eye: '#c8ff3d', eyeGlow: 2.2, beard: ZD, noMouth: true, noBrows: true, noCuff: true,
    });
    // Shredded ragged tunic hem & frayed team-colored surcoat tatters
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * TAU, len = 0.14 + (i % 3) * 0.055;
      k.box('hips', [S(a) * 0.168, 0.87 - len * 0.25, C(a) * 0.13], [0.072, len, 0.011], i % 2 ? '#4f493b' : '#cfcfcf', {
        team: i % 2 ? 0 : 0.88, mat: MAT.CLOTH, rough: 0.96, rot: [-0.08, a, (i % 2 ? 1 : -1) * 0.18], taper: 0.72, max: 1,
      });
    }

    // Asymmetrical rusted/dented iron shoulder pauldron on right shoulder (armR) + broken leather straps
    k.ball('armR', [-0.205, 1.438, 0.004], [0.098, 0.056, 0.108], IRON, { seg: 10, to: 0.56, rot: [0.06, 0.08, 0.24], ...RM, max: 1 });
    k.ball('armR', [-0.226, 1.376, 0.006], [0.088, 0.048, 0.094], RUST, { seg: 9, to: 0.56, rot: [-0.04, -0.06, 0.36], ...RM, max: 1 });
    k.box('armR', [-0.225, 1.455, 0.008], [0.022, 0.018, 0.145], RUST, { rot: [0.08, 0.12, 0.28], ...RM, max: 0 });
    for (const sz of [-0.055, 0.055]) {
      k.ball('armR', [-0.242, 1.404, sz], 0.0085, '#7c4c2d', { seg: 4, ...RM, max: 0 });
    }
    // Broken snapped leather straps dangling off the rusted pauldron & upper chest
    k.tube([
      { p: [-0.268, 1.352, 0.045], r: [0.013, 0.006] },
      { p: [-0.288, 1.285, 0.052], r: [0.012, 0.005] },
      { p: [-0.296, 1.225, 0.042], r: [0.009, 0.004] },
    ], { b: 'armR', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.78, seg: 5, subdiv: 1, max: 0 });
    k.tube([
      { p: [-0.155, 1.432, 0.075], r: [0.015, 0.007] },
      { p: [-0.085, 1.362, 0.132], r: [0.014, 0.006] },
      { p: [-0.045, 1.318, 0.138], r: [0.008, 0.005] },
    ], { b: 'torso', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.78, seg: 5, subdiv: 1, max: 0 });

    // Exposed pale curved dorsal vertebrae / spine ridges along the hunched back (reads vividly from angled top view!)
    k.ball('torso', [0, 1.29, -0.106], [0.048, 0.168, 0.028], GORE, { seg: 8, rough: 0.22, mat: MAT.CHITIN, ao: 0.45, max: 1 });
    for (let i = 0; i < 6; i++) {
      const y = 1.425 - i * 0.054, zBase = -0.118 - (i === 1 || i === 2 ? 0.01 : 0);
      const twist = (i % 2 ? 1 : -1) * 0.006;
      k.tube([
        { p: [twist, y + 0.006, zBase + 0.015], r: [0.014, 0.012] },
        { p: [twist * 1.2, y - 0.006, zBase - 0.022], r: [0.011, 0.011] },
        { p: [twist * 1.4, y - 0.024, zBase - 0.042], r: [0.005, 0.006] },
      ], { b: 'torso', c: BONE, mat: MAT.CHITIN, rough: 0.48, seg: 5, subdiv: 1, max: 1 });
      for (const sx of [-1, 1]) {
        k.ball('torso', [sx * 0.024 + twist, y, zBase - 0.008], [0.012, 0.008, 0.009], '#cfc3a4', { seg: 4, mat: MAT.CHITIN, rough: 0.52, max: 0 });
      }
    }

    // Torn chest wound: dark wet visceral cavity + 5 jagged curved ribs + shredded dangling viscera flesh strands
    k.ball('torso', [0.068, 1.255, 0.105], [0.086, 0.11, 0.044], GORE, { seg: 9, rough: 0.16, mat: MAT.CHITIN, ao: 0.48, max: 0 });
    for (let i = 0; i < 5; i++) {
      const y = 1.345 - i * 0.04, jut = i === 2 ? 0.018 : 0;
      k.tube([
        { p: [0.01, y, 0.146 + jut], r: 0.01 },
        { p: [0.085, y - 0.008, 0.14 + jut * 0.5], r: 0.011 },
        { p: [0.145, y - 0.02, 0.088], r: 0.008 },
      ], { b: 'torso', c: BONE, mat: MAT.CHITIN, rough: 0.45, seg: 6, max: 0 });
    }
    // Shredded dangling viscera / flesh strands drooping from torn ribcage
    for (let i = 0; i < 4; i++) {
      const fx = 0.022 + i * 0.032, fy = 1.168 - (i % 2) * 0.012, len = 0.11 + (i % 3) * 0.042;
      k.tube([
        { p: [fx, fy, 0.132], r: 0.011 },
        { p: [fx + (i % 2 ? 0.008 : -0.008), fy - len * 0.55, 0.144], r: 0.008 },
        { p: [fx + (i % 2 ? -0.005 : 0.006), fy - len, 0.136], r: 0.004 },
      ], { b: 'torso', c: i % 2 ? '#5e140e' : '#731d15', mat: MAT.CHITIN, rough: 0.2, seg: 5, subdiv: 1, max: 0 });
    }
    // Exposed collarbone & forearm bone patch
    k.limb('torso', [-0.14, 1.44, 0.095], [-0.02, 1.425, 0.122], 0.012, 0.01, BONE, { mat: MAT.CHITIN, seg: 5, max: 0 });
    k.limb('foreR', [-0.252, 1.07, 0.022], [-0.256, 0.95, 0.028], 0.012, 0.01, BONE, { mat: MAT.CHITIN, seg: 5, max: 0 });

    // Broken rusted iron shackle cuff & dangling chain links around left wrist (foreL)
    k.torus('foreL', [0.255, 0.922, 0.009], 0.044, 0.012, IRON, { ...RM, seg: 10, tseg: 5, max: 1 });
    k.box('foreL', [0.296, 0.922, 0.012], [0.018, 0.026, 0.024], RUST, { ...RM, max: 0 });
    k.torus('foreL', [0.298, 0.898, 0.012], [0.011, 0.017], 0.0045, IRON, { rot: [Math.PI * 0.5, 0, 0], ...RM, seg: 8, tseg: 4, max: 0 });
    k.torus('foreL', [0.298, 0.872, 0.012], [0.011, 0.017], 0.0045, RUST, { rot: [Math.PI * 0.5, Math.PI * 0.5, 0], ...RM, seg: 8, tseg: 4, max: 0 });
    k.torus('foreL', [0.3, 0.846, 0.014], [0.011, 0.017], 0.0045, IRON, { rot: [Math.PI * 0.5, 0.25, 0.14], ...RM, seg: 8, tseg: 4, max: 0 });

    // Tattered faction-colored battle-rag shoulder banner / cape shred (arches cleanly over left shoulder so dorsal spine stays visible!)
    k.box('torso', [-0.11, 1.25, 0.132], [0.092, 0.26, 0.013], '#dcdcdc', { team: 0.94, mat: MAT.CLOTH, rough: 0.95, rot: [0, -0.35, 0.12], max: 1 });
    k.sheet([
      [{ p: [0.075, 1.435, 0.105], b: 'torso' }, { p: [0.155, 1.44, 0.098], b: 'torso' }, { p: [0.228, 1.415, 0.072], b: 'torso' }],
      [{ p: [0.075, 1.494, 0.01], b: 'torso' }, { p: [0.16, 1.498, 0.005], b: 'torso' }, { p: [0.245, 1.482, -0.005], b: 'torso' }],
      [{ p: [0.065, 1.425, -0.135], b: 'cape' }, { p: [0.158, 1.42, -0.14], b: 'cape' }, { p: [0.238, 1.39, -0.125], b: 'cape' }],
      [{ p: [0.06, 1.12, -0.19], b: 'cape' }, { p: [0.152, 1.09, -0.205], b: 'cape' }, { p: [0.236, 1.06, -0.185], b: 'cape' }],
      [{ p: [0.072, 0.86, -0.225], b: 'cape' }, { p: [0.148, 0.78, -0.242], b: 'cape' }, { p: [0.228, 0.84, -0.215], b: 'cape' }],
    ], '#e4e4e4', { team: 0.98, mat: MAT.CLOTH, rough: 0.96, thick: 0.01, subdiv: 1 });
    k.box('cape', [0.095, 0.95, -0.215], [0.044, 0.24, 0.008], '#d2d2d2', { team: 0.96, mat: MAT.CLOTH, rough: 0.96, rot: [0.12, 0.08, 0.16], taper: 0.55, max: 0 });
    k.box('cape', [0.205, 0.92, -0.208], [0.04, 0.22, 0.008], '#cccccc', { team: 0.96, mat: MAT.CLOTH, rough: 0.96, rot: [0.14, -0.1, -0.18], taper: 0.5, max: 0 });
    k.ball('torso', [0.148, 1.438, 0.108], [0.018, 0.018, 0.01], RUST, { seg: 6, ...RM, max: 0 });
    k.tube([{ p: [0, 0.98, 0.004], r: [0.162, 0.125] }, { p: [0, 1.02, 0.004], r: [0.158, 0.122] }], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, seg: 10, capA: false, capB: false, max: 0 });

    // Sunken dark eye sockets around glowing yellow-green eyes + broken crooked jaw & jagged asymmetrical teeth
    for (const x of [-1, 1]) {
      k.ball('head', [x * 0.033, 1.678, 0.088], [0.024, 0.018, 0.012], '#1a2013', { seg: 7, rough: 0.9, mat: MAT.SKIN, ao: 0.3, max: 1 });
      k.box('head', [x * 0.033, 1.696, 0.096], [0.036, 0.01, 0.016], '#2e3824', { rot: [0, x * -0.15, x * -0.12], mat: MAT.SKIN, max: 0 });
    }
    // Exposed skull cheekbone patch on left side
    k.ball('head', [0.056, 1.644, 0.075], [0.022, 0.02, 0.015], BONE, { seg: 6, mat: MAT.CHITIN, rough: 0.5, max: 0 });
    // Broken, crooked partially-unhinged lower jaw & gaping dark mouth cavity
    k.ball('head', [0.009, 1.572, 0.068], [0.044, 0.032, 0.048], ZD, { rot: [0.18, 0.08, -0.16], seg: 8, mat: MAT.SKIN, max: 1 });
    k.ball('head', [0.004, 1.594, 0.092], [0.038, 0.025, 0.022], '#290705', { seg: 8, rough: 0.2, mat: MAT.CHITIN, ao: 0.42, max: 0 });
    for (let i = -3; i <= 3; i++) {
      if (i === 1) continue; // missing tooth gap for gruesome realism!
      const hT = 0.012 + ((i + 3) % 3) * 0.0045;
      k.box('head', [i * 0.0098, 1.606, 0.111], [0.0055, hT, 0.0055], BONE, { mat: MAT.CHITIN, rot: [0.08, 0, (i % 2 ? 1 : -1) * 0.22], sharp: true, max: 0 });
      if (i !== -1) {
        k.box('head', [0.005 + i * 0.0092, 1.582 - i * 0.0018, 0.108], [0.0055, 0.01 + ((i + 4) % 2) * 0.005, 0.005], BONE, { mat: MAT.CHITIN, rot: [-0.1, 0, -0.15 + (i % 2 ? 0.16 : -0.12)], sharp: true, max: 0 });
      }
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
    const R = '#c6c6c6', W = '#efede6', GEM = '#60e4ff';
    humanBody(k, {
      torso: R, torsoTeam: 0.92, torsoMat: MAT.CLOTH,
      sleeve: R, sleeveTeam: 0.92, sleeveMat: MAT.CLOTH,
      fore: R, foreTeam: 0.92, foreMat: MAT.CLOTH,
      legs: '#4c4358', beard: W, noBrows: true,
    });
    // Flowing pleated archmage robe with wide embroidered gold border, starry arcane hem & runic golden stole plates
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
    // Embroidered starry arcane hem motifs spaced cleanly flush on the pleated lower robe surface
    for (let i = 0; i < 8; i++) {
      const u = (i + 0.5) / 8 * TAU, pf = 1 + S(u * 11) * 0.045 * 0.9;
      const sx = C(u) * 0.322 * pf, sz = -0.017 + S(u) * 0.316 * pf;
      const yaw = Math.atan2(sx, sz + 0.017);
      k.box('hips', [sx, 0.165, sz], [0.028, 0.028, 0.008], '#f3d170', { rot: [0, yaw, Math.PI * 0.25], ...BR, max: 0 });
      k.ball('hips', [C(u) * 0.327 * pf, 0.165, -0.017 + S(u) * 0.321 * pf], 0.007, GEM, { seg: 4, glow: 1.8, max: 0 });
    }

    // Layered shoulder mantle with flush gold border piping + ornate gold-trimmed archmage shoulder epaulets with sapphire rune gems
    k.tube([
      { p: [0, 1.485, 0], r: [0.105, 0.1] },
      { p: [0, 1.425, 0], r: [0.215, 0.148] },
      { p: [0, 1.355, -0.003], r: [0.236, 0.158] },
      { p: [0, 1.335, -0.003], r: [0.24, 0.16], c: GOLD, ...BR, team: 0 },
    ], { b: 'torso', c: '#d8d8d8', team: 0.95, mat: MAT.CLOTH, rough: 0.9, seg: 14, capA: false, capB: false, subdiv: 1, max: 1 });
    for (const x of [-1, 1]) {
      // Sculpted layered archmage shoulder epaulet over mantle
      k.ball('torso', [x * 0.205, 1.448, 0.002], [0.096, 0.048, 0.108], '#dedede', { team: 0.95, mat: MAT.CLOTH, rough: 0.88, seg: 10, to: 0.54, rot: [0, 0, x * -0.18], max: 1 });
      k.torus('torso', [x * 0.214, 1.438, 0.002], [0.092, 0.104], 0.01, GOLD, { ...BR, rot: [0, 0, x * -0.18], seg: 12, tseg: 4, max: 1 });
      // Golden bezel & glowing sapphire/cyan rune gem on each shoulder crest
      k.torus('torso', [x * 0.212, 1.488, 0.01], [0.022, 0.026], 0.006, '#f4d372', { ...BR, rot: [0, 0, x * -0.18], seg: 8, tseg: 4, max: 0 });
      k.ball('torso', [x * 0.212, 1.494, 0.01], [0.018, 0.014, 0.022], GEM, { seg: 5, exactSeg: true, flat: true, glow: 2.8, max: 1 });
      // Hanging golden epaulet fringe tassels along outer shoulder rim
      for (const tz of [-0.042, 0, 0.042]) {
        k.limb('torso', [x * 0.296, 1.418, tz], [x * 0.304, 1.362, tz], 0.006, 0.004, GOLD, { ...BR, seg: 4, max: 0 });
      }
    }
    // Starburst chest clasp medallion with glowing sapphire core
    k.box('torso', [0, 1.438, 0.132], [0.042, 0.042, 0.01], '#f3d170', { rot: [0, 0, Math.PI * 0.25], ...BR, max: 0 });
    k.ball('torso', [0, 1.438, 0.136], [0.026, 0.026, 0.012], GOLD, { ...BR, seg: 8, max: 0 });
    k.ball('torso', [0, 1.438, 0.146], 0.013, '#7ce4ff', { seg: 6, glow: 2.4, max: 0 });

    // Ornate gold central stole with stepped vertical runic gold plates & glowing arcane glyphs
    k.box('hips', [0, 0.59, 0.236], [0.076, 0.84, 0.012], GOLD, { rot: [-0.24, 0, 0], ...BR, max: 1 });
    for (let i = 0; i < 5; i++) {
      const f = i / 4, py = 0.89 - f * 0.62, pz = 0.172 + f * 0.152;
      k.box('hips', [0, py, pz], [0.06, 0.088, 0.012], '#f2cf6c', { rot: [-0.24, 0, 0], ...BR, bevel: 0.25, max: 0 });
      k.ball('hips', [0, py, pz + 0.008], [0.011, 0.016, 0.006], GEM, { seg: 5, glow: 2.2, max: 0 });
    }
    // Heavy leather belt + brass clasp + detailed leather-and-brass grimoire + glowing mana crystal vial lantern
    k.tube([{ p: [0, 0.985, 0.004], r: [0.172, 0.134] }, { p: [0, 1.05, 0.004], r: [0.168, 0.13] }], { b: 'hips', c: '#54351e', mat: MAT.LEATHER, rough: 0.62, seg: 12, capA: false, capB: false, max: 1 });
    k.box('hips', [0, 1.018, 0.138], [0.052, 0.054, 0.016], GOLD, { ...BR, max: 0 });
    // Detailed leather-and-brass grimoire with visible parchment pages, spine ribs & 4 metal corner clasps on left hip
    k.box('hips', [0.195, 0.88, 0.04], [0.05, 0.15, 0.118], '#5c2018', { rot: [0.08, 0.18, -0.15], mat: MAT.LEATHER, rough: 0.66, max: 0 });
    k.box('hips', [0.195, 0.88, 0.046], [0.032, 0.153, 0.116], '#efe4c8', { rot: [0.08, 0.18, -0.15], mat: MAT.CLOTH, rough: 0.9, max: 0 });
    k.box('hips', [0.221, 0.88, 0.04], [0.01, 0.04, 0.04], '#f3d170', { rot: [0.08, 0.18, -0.15 + Math.PI * 0.25], ...BR, max: 0 });
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      k.box('hips', [0.212 + sy * 0.009, 0.88 + sy * 0.064, 0.04 + sz * 0.048], [0.024, 0.024, 0.024], GOLD, { rot: [0.08, 0.18, -0.15], ...BR, max: 0 });
    }
    k.box('hips', [0.178, 0.962, 0.038], [0.018, 0.055, 0.022], DARK_LEATHER, { mat: MAT.LEATHER, max: 0 });
    // Glowing mana crystal vial lantern caged in brass frame on right hip
    k.ball('hips', [-0.188, 0.89, 0.055], [0.025, 0.038, 0.025], '#6ee2ff', { seg: 6, exactSeg: true, flat: true, glow: 2.5, max: 0 });
    k.torus('hips', [-0.188, 0.93, 0.055], 0.026, 0.006, GOLD, { ...BR, seg: 8, tseg: 4, max: 0 });
    k.torus('hips', [-0.188, 0.85, 0.055], 0.026, 0.006, GOLD, { ...BR, seg: 8, tseg: 4, max: 0 });
    k.ball('hips', [-0.188, 0.946, 0.055], [0.018, 0.012, 0.018], GOLD, { ...BR, seg: 6, max: 0 });
    k.limb('hips', [-0.188, 0.955, 0.055], [-0.175, 0.995, 0.048], 0.005, 0.005, GOLD, { ...BR, seg: 4, max: 0 });
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU;
      k.limb('hips', [-0.188 + S(a) * 0.026, 0.85, 0.055 + C(a) * 0.026], [-0.188 + S(a) * 0.026, 0.93, 0.055 + C(a) * 0.026], 0.0035, 0.0035, GOLD, { ...BR, seg: 4, max: 0 });
    }

    // Gracefully flared bell sleeves with flush embroidered gold cuffs (integrated into sleeve tube, zero floating ring!)
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.tube([
        { p: [x * 0.246, 1.12, 0], r: 0.056 },
        { p: [x * 0.252, 1.01, 0.004], r: 0.072 },
        { p: [x * 0.255, 0.92, 0.006], r: 0.086 },
        { p: [x * 0.256, 0.895, 0.008], r: 0.092, c: GOLD, ...BR, team: 0 },
      ], { b: 'fore' + n, c: R, team: 0.92, mat: MAT.CLOTH, seg: 12, capA: false, capB: false, subdiv: 1, rough: 0.92, max: 1 });
    }

    // Multi-layered sculpted flowing beard, braided white beard strands with golden clasps, sweeping mustache & bushy brows
    k.tube([
      { p: [0, 1.625, 0.07], r: [0.068, 0.046], b: 'head' },
      { p: [0, 1.5, 0.125], r: [0.072, 0.042], b: 'beard' },
      { p: [0, 1.32, 0.152], r: [0.052, 0.032], b: 'beard' },
      { p: [0, 1.13, 0.155], r: [0.012, 0.01], b: 'beard' },
    ], { c: W, mat: MAT.FUR, seg: 10, rough: 0.96, profile: (a) => 1 + Math.sin(a * 6) * 0.08 });
    // Golden beard clasps cinching central beard
    k.torus('beard', [0, 1.355, 0.148], [0.056, 0.036], 0.0075, GOLD, { ...BR, seg: 10, tseg: 4, max: 0 });
    k.torus('beard', [0, 1.24, 0.154], [0.036, 0.024], 0.0065, GOLD, { ...BR, seg: 9, tseg: 4, max: 0 });
    for (const x of [-1, 1]) {
      // Sculpted braided white beard strands with golden clasp rings
      k.tube([
        { p: [x * 0.054, 1.615, 0.074], r: [0.028, 0.024], b: 'head' },
        { p: [x * 0.06, 1.46, 0.124], r: [0.024, 0.02], b: 'beard' },
        { p: [x * 0.042, 1.32, 0.148], r: [0.017, 0.015], b: 'beard' },
        { p: [x * 0.028, 1.21, 0.154], r: 0.008, b: 'beard' },
      ], { c: '#e5e2da', mat: MAT.FUR, seg: 7, rough: 0.96, wrinkle: 6, wrinkleAmp: 0.16, max: 0 });
      k.torus('beard', [x * 0.049, 1.375, 0.141], 0.021, 0.0055, GOLD, { ...BR, seg: 8, tseg: 4, max: 0 });
      k.tube([
        { p: [x * 0.008, 1.638, 0.116], r: 0.018 },
        { p: [x * 0.055, 1.618, 0.118], r: 0.014 },
        { p: [x * 0.098, 1.575, 0.095], r: 0.006 },
      ], { b: 'head', c: W, mat: MAT.FUR, seg: 6, max: 0 });
      k.box('head', [x * 0.036, 1.712, 0.108], [0.046, 0.014, 0.018], W, { rot: [0, 0, x * 0.24], mat: MAT.FUR, max: 0 });
    }
    k.ball('head', [0, 1.655, -0.032], [0.102, 0.132, 0.096], W, { seg: 10, mat: MAT.FUR, max: 1, rough: 0.98 });

    // Richer tilted archmage hat with wider sweeping undulating brim, integrated gold edge piping & star/crescent buckle band
    k.tube([
      { p: [0, 1.72, 0.005], r: [0.312, 0.303], b: 'head', c: GOLD, ...BR, team: 0 },
      { p: [0, 1.724, 0.005], r: [0.3, 0.292], b: 'head', c: R, team: 0.95, mat: MAT.CLOTH, rough: 0.94 },
      { p: [0, 1.74, 0.005], r: [0.214, 0.216], b: 'head', c: R, team: 0.95, mat: MAT.CLOTH, rough: 0.94 },
      { p: [0, 1.754, 0.005], r: [0.122, 0.132], b: 'head', c: R, team: 0.95, mat: MAT.CLOTH, rough: 0.94 },
    ], {
      c: R, team: 0.95, mat: MAT.CLOTH, seg: 16, capA: false, capB: false, subdiv: 1, rough: 0.94,
      profile: (a) => 1 + Math.sin(a * 3 + 0.4) * 0.05 + Math.cos(a * 2) * 0.035,
    });
    k.tube([
      { p: [0, 1.75, 0.005], r: [0.124, 0.134], b: 'head' },
      { p: [0.005, 1.885, -0.005], r: [0.094, 0.098], b: 'head' },
      { p: [0.025, 2.025, -0.042], r: 0.058, b: 'hat' },
      { p: [0.05, 2.135, -0.098], r: 0.028, b: 'hat' },
      { p: [0.072, 2.215, -0.155], r: 0.009, b: 'hat' },
    ], { c: R, team: 0.95, mat: MAT.CLOTH, seg: 14, capA: false, rough: 0.94 });
    // Golden star tip finial on crooked hat peak
    k.ball('hat', [0.074, 2.22, -0.158], 0.014, '#f5d576', { seg: 6, flat: true, ...BR, max: 0 });
    // Golden hatband + sculpted golden crescent moon & 4-point star buckle emblem (pops crisply from overhead!)
    k.tube([{ p: [0, 1.752, 0.005], r: [0.128, 0.138] }, { p: [0, 1.798, 0.004], r: [0.116, 0.124] }], { b: 'head', c: GOLD, ...BR, seg: 14, capA: false, capB: false, max: 1 });
    k.box('head', [0, 1.778, 0.135], [0.046, 0.048, 0.012], '#f0cc6c', { ...BR, max: 1 });
    // Sculpted golden crescent arc + star motif crowning the hatband front
    k.tube([
      { p: [-0.022, 1.812, 0.134], r: 0.007 },
      { p: [-0.036, 1.78, 0.138], r: 0.0085 },
      { p: [-0.022, 1.748, 0.14], r: 0.007 },
    ], { b: 'head', c: '#f8df86', ...BR, seg: 5, subdiv: 1, max: 0 });
    k.box('head', [0.012, 1.78, 0.143], [0.034, 0.034, 0.008], '#f8df86', { rot: [0, 0, Math.PI * 0.25], ...BR, max: 0 });
    k.ball('head', [0.012, 1.78, 0.148], 0.009, GEM, { seg: 5, glow: 2.2, max: 0 });
    // Subtle embossed golden arcane stars scattered on the hat cone
    for (const [sx, sy, sz, ry] of [[-0.088, 1.875, 0.04, -1.1], [0.084, 1.895, 0.048, 1.05], [0.015, 1.94, -0.086, Math.PI]]) {
      k.box('head', [sx, sy, sz], [0.024, 0.024, 0.007], '#f3d170', { rot: [0, ry, Math.PI * 0.25], ...BR, max: 0 });
    }

    // Gnarled arcane staff with twisted twin-vine wood grain, levitating faceted crystal core, orbiting astrolabe rings & arcane mote crystals
    k.tube([
      { p: [-0.257, 0.02, 0.05], r: 0.017 },
      { p: [-0.264, 0.55, 0.042], r: 0.021 },
      { p: [-0.248, 1.15, 0.054], r: 0.02 },
      { p: [-0.26, 1.56, 0.048], r: 0.024 },
      { p: [-0.257, 1.72, 0.05], r: 0.032 },
    ], { b: 'handR', c: '#54361d', mat: MAT.WOOD, rough: 0.78, seg: 8 });
    // Brass pointed ferrule butt-cap at staff base
    k.tube([{ p: [-0.257, 0.06, 0.05], r: 0.02 }, { p: [-0.257, -0.015, 0.05], r: 0.006 }], { b: 'handR', c: GOLD, ...BR, seg: 6, max: 0 });
    // Spiraling twin-vine wood tendril helically twining up the gnarled staff
    {
      const vine = [];
      for (let i = 0; i <= 10; i++) {
        const f = i / 10, ang = f * TAU * 2.2, vy = 0.42 + f * 1.3;
        const cx = -0.257 + S(f * Math.PI * 2) * 0.006, cz = 0.05 - C(f * Math.PI * 2) * 0.004;
        vine.push({ p: [cx + S(ang) * 0.025, vy, cz + C(ang) * 0.025], r: 0.0075 + f * 0.003 });
      }
      k.tube(vine, { b: 'handR', c: '#6e4926', mat: MAT.WOOD, rough: 0.72, seg: 5, subdiv: 1, max: 0 });
    }
    for (const y of [0.92, 1.66]) k.torus('handR', [-0.257, y, 0.05], 0.029, 0.006, GOLD, { ...BR, seg: 9, tseg: 4, max: 0 });
    // 4 curving gnarled prongs cradling the orbiting golden astrolabe rings & levitating crystal
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU;
      k.tube([
        { p: [-0.257, 1.7, 0.05], r: 0.016 },
        { p: [-0.257 + S(a) * 0.09, 1.83, 0.05 + C(a) * 0.09], r: 0.013 },
        { p: [-0.257 + S(a) * 0.036, 1.97, 0.05 + C(a) * 0.036], r: 0.0055, c: GOLD, ...BR },
      ], { b: 'handR', c: '#654223', mat: MAT.WOOD, seg: 6, max: 1 });
    }
    // Levitating faceted glowing cyan-sapphire arcane crystal core
    k.ball('handR', [-0.257, 1.848, 0.05], [0.048, 0.086, 0.048], '#8ce8ff', { seg: 6, exactSeg: true, flat: true, glow: 3.6 });
    // Twin intersecting tilted golden orbiting astrolabe rings cradled cleanly by the staff prongs
    k.torus('handR', [-0.257, 1.845, 0.05], 0.092, 0.0065, GOLD, { ...BR, rot: [0.55, 0, 0.45], seg: 14, tseg: 5, max: 1 });
    k.torus('handR', [-0.257, 1.845, 0.05], 0.072, 0.005, '#f4d372', { ...BR, rot: [-0.62, 0.35, -0.52], seg: 12, tseg: 4, max: 0 });
    // 3 tiny glowing faceted arcane mote crystals seated directly on exact orbiting astrolabe ring nodes
    const astroPt = (radA, u, rx, ry, rz) => {
      const x0 = C(u) * radA, z0 = S(u) * radA;
      const x1 = x0 * C(rz), y1 = x0 * S(rz), z1 = z0;
      const y2 = y1 * C(rx) - z1 * S(rx), z2 = y1 * S(rx) + z1 * C(rx);
      const x3 = x1 * C(ry) + z2 * S(ry), z3 = -x1 * S(ry) + z2 * C(ry);
      return [-0.257 + x3, 1.845 + y2, 0.05 + z3];
    };
    for (const mp of [
      astroPt(0.092, 0.15, 0.55, 0, 0.45),
      astroPt(0.092, 2.35, 0.55, 0, 0.45),
      astroPt(0.072, 4.4, -0.62, 0.35, -0.52),
    ]) {
      k.ball('handR', mp, [0.013, 0.02, 0.013], '#a6f4ff', { seg: 5, exactSeg: true, flat: true, glow: 3.2, max: 0 });
    }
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
