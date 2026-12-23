import { CLIP } from '../../shared/units.js';
import { arm, bump, humanBody, humanBones, humanCommon, legs, seg, skirt, SKIN } from './human.js';

const S = Math.sin, TAU = Math.PI * 2;
const STEEL = '#b9bec6', GOLD = '#d9a441', LEATHER = '#6b4226', WOOD = '#7a5230', RED = '#b3261c';
const M = { metal: 0.85, rough: 0.34 }, BR = { metal: 0.9, rough: 0.3 };

function scutum(k, b, c, R = 0.4) { // curved rectangular shield standing in the xy plane, bowed toward +z
  const W = k.detail === 2 ? 3 : k.detail === 1 ? 5 : 9, H = k.detail === 0 ? 5 : 3, rows = [], back = [];
  for (let j = 0; j < H; j++) { const r = [], q = []; for (let i = 0; i < W; i++) { const u = i / (W - 1) * 2 - 1, v = j / (H - 1) * 2 - 1, z = Math.cos(u * 0.9) * 0.22 - 0.14; r.push({ p: [c[0] - u * R, c[1] + v * 0.53, c[2] + z], b }); q.push(r[i]); } rows.push(r); }
  k.sheet(rows, '#a8a8a8', { team: 1, rough: 0.55 });
  const f = (u) => c[2] + Math.cos(u * 0.9) * 0.22 - 0.14;
  k.ball(b, [c[0], c[1], c[2] + 0.085], [0.085, 0.085, 0.06], GOLD, { seg: 8, ...BR, max: 1 });
  k.box(b, [c[0], c[1], c[2] + 0.088], [0.035, 0.92, 0.014], GOLD, { ...BR, max: 1 });
  for (const y of [-1, 1]) for (const x of [-1, 0, 1]) k.box(b, [c[0] + x * R * 0.62, c[1] + y * 0.53, f(x * 0.62) + 0.002], [R * 0.7, 0.035, 0.022], GOLD, { ...BR, rot: [0, x * 0.42, 0], max: 1 });
  for (const x of [-1, 1]) { k.box(b, [c[0] + x * R, c[1], f(1)], [0.024, 1.06, 0.03], GOLD, { ...BR, max: 1 }); for (const y of [-1, 1]) for (const q of [0, 1]) k.box(b, [c[0] + x * (0.13 + q * 0.09), c[1] + y * (0.16 + q * 0.12), f(0.4) + 0.012], [0.03, 0.17, 0.012], '#e8c766', { ...BR, rot: [0, -x * 0.3, -x * y * 0.8], max: 0 }); }
}

export const legion = {
  skeleton: () => humanBones().bone('pilum', 'handR', -0.257, 0.87, 0.02),
  build(k) {
    humanBody(k, { torso: '#a7adb6', sleeve: '#c9c9c9', sleeveTeam: 0.9, calf: SKIN });
    // segmented armour
    for (let i = 0; i < 5; i++) { const y = 1.07 + i * 0.068, w = 0.158 + i * 0.011; k.tube([{ p: [0, y - 0.03, 0.01], r: [w + 0.012, 0.128 + i * 0.004] }, { p: [0, y + 0.035, 0.01], r: [w + 0.002, 0.118 + i * 0.004] }], { b: 'torso', c: i % 2 ? '#c4c9d1' : '#a4abb6', seg: 12, capA: false, capB: false, ...M, max: 1 }); }
    for (const [n, x] of [['R', -1], ['L', 1]]) for (let i = 0; i < 3; i++) k.ball('arm' + n, [x * (0.205 + i * 0.016), 1.435 - i * 0.045, 0], [0.098 - i * 0.004, 0.055, 0.108 - i * 0.004], i % 2 ? '#c4c9d1' : '#a4abb6', { seg: 9, to: 0.62, ...M, max: 1 });
    skirt(k, 1.0, 0.62, 0.158, 0.225, '#c9c9c9', { team: 0.95 });
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; k.box('hips', [S(a) * 0.185, 0.79, Math.cos(a) * 0.16], [0.045, 0.24, 0.014], LEATHER, { rot: [-0.16, a, 0], max: 0 }); k.box('hips', [S(a) * 0.2, 0.68, Math.cos(a) * 0.175], [0.038, 0.03, 0.02], GOLD, { rot: [0, a, 0], ...BR, max: 0 }); }
    k.tube([{ p: [0, 0.96, 0], r: [0.163, 0.125] }, { p: [0, 1.02, 0], r: [0.16, 0.122] }], { b: 'hips', c: LEATHER, seg: 10, max: 1, capA: false, capB: false });
    // galea with cheek plates, neck guard and crest
    k.ball('head', [0, 1.7, 0.005], [0.108, 0.115, 0.122], STEEL, { seg: 12, to: 0.56, ...M });
    k.tube([{ p: [0, 1.69, 0.005], r: [0.112, 0.127] }, { p: [0, 1.675, 0.005], r: [0.118, 0.133] }], { b: 'head', c: GOLD, seg: 12, ...BR, max: 0 });
    k.box('head', [0, 1.71, 0.128], [0.15, 0.02, 0.05], GOLD, { rot: [0.35, 0, 0], ...BR, max: 1 });
    k.box('head', [0, 1.6, -0.12], [0.2, 0.02, 0.11], STEEL, { rot: [0.55, 0, 0], ...M, max: 1 });
    for (const x of [-1, 1]) k.box('head', [x * 0.088, 1.615, 0.055], [0.016, 0.12, 0.075], STEEL, { taper: 1.25, ...M, max: 1 });
    { const rows = [[], []], n = k.detail === 0 ? 9 : 5; for (let i = 0; i < n; i++) { const a = -0.55 + i / (n - 1) * 2.35, r0 = 0.115, r1 = 0.215; rows[0].push({ p: [0, 1.705 + Math.cos(a) * r0, 0.005 - S(a) * r0], b: 'head' }); rows[1].push({ p: [0, 1.705 + Math.cos(a) * r1, 0.005 - S(a) * r1], b: 'head' }); }
      for (const dx of [-0.018, 0.018]) k.sheet(rows.map((r) => r.map((q) => ({ ...q, p: [dx, q.p[1], q.p[2]] }))), '#d8d8d8', { team: 1, rough: 0.95, max: dx < 0 ? 2 : 0 }); k.sheet([rows[1].map((q) => ({ ...q, p: [-0.018, q.p[1], q.p[2]] })), rows[1].map((q) => ({ ...q, p: [0.018, q.p[1], q.p[2]] }))], '#ededed', { team: 1, rough: 0.95, max: 0 }); }
    // gladius
    k.box('handR', [-0.257, 0.87, 0.3], [0.05, 0.014, 0.44], '#dfe4ea', { metal: 0.9, rough: 0.22 }); k.box('handR', [-0.257, 0.87, 0.53], [0.03, 0.012, 0.06], '#dfe4ea', { metal: 0.9, rough: 0.22, max: 0 }); k.box('handR', [-0.257, 0.87, 0.075], [0.1, 0.03, 0.025], GOLD, { ...BR, max: 1 }); k.ball('handR', [-0.257, 0.87, -0.05], 0.03, GOLD, { ...BR, seg: 6, max: 0 });
    // pilum, scaled to zero except while throwing
    k.limb('pilum', [-0.257, 0.87, -0.8], [-0.257, 0.87, 0.55], 0.016, 0.016, WOOD, { seg: 5, max: 1 }); k.limb('pilum', [-0.257, 0.87, 0.55], [-0.257, 0.87, 1.15], 0.008, 0.012, STEEL, { seg: 5, ...M, max: 1 });
    scutum(k, 'shield', [0.34, 1.02, 0.05]);
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    P.k('pilum', 0.001);
    if (humanCommon(P, clip, t)) {
      if (clip === CLIP.DIE || clip === CLIP.AIR || clip === CLIP.RISE) { const q = seg(t, 0, 0.7); P.m('shield', 0.25 * q, -0.1, 0.1 - 0.02 * q); P.r('shield', 0.1, 1.2 - 1.2 * q, 0.5 * q); return; }
      const run = clip === CLIP.RUN; arm(P, 'R', run ? s * 0.7 - 0.2 : s * 0.35, 0.12, run ? -1.2 : -0.5); arm(P, 'L', -0.45 - s * 0.08, 0.28, -0.85); P.m('shield', 0.02, s * 0.02, 0.14); P.r('shield', 0.05, 1.05, 0); return;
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
    humanBody(k, { torso: '#8a6a45', sleeve: '#c8c0aa', legs: '#70604a', fore: '#7b5533', shoe: '#3d2a1d' });
    skirt(k, 1.02, 0.66, 0.155, 0.215, '#cfcfcf', { team: 0.9 });
    k.tube([{ p: [0, 1.08, 0.005], r: [0.158, 0.12] }, { p: [0, 1.3, 0.012], r: [0.2, 0.138] }, { p: [0, 1.43, 0], r: [0.17, 0.115] }], { b: 'torso', c: '#7a4f2c', seg: 10, capA: false, capB: false, max: 1 });
    k.tube([{ p: [0, 0.98, 0], r: [0.162, 0.124] }, { p: [0, 1.03, 0], r: [0.16, 0.122] }], { b: 'hips', c: '#3f2a1a', seg: 10, capA: false, capB: false, max: 1 });
    // hood, open at the face
    k.ball('head', [0, 1.675, -0.012], [0.112, 0.135, 0.122], '#d6d6d6', { team: 1, seg: 10, to: 0.62, rot: [-0.55, 0, 0], rough: 0.95 });
    k.tube([{ p: [0, 1.6, -0.01], r: [0.1, 0.11] }, { p: [0, 1.5, -0.005], r: [0.17, 0.15] }, { p: [0, 1.42, 0], r: [0.235, 0.165] }], { b: 'torso', c: '#d0d0d0', team: 1, seg: 10, rough: 0.95, capA: false, capB: false });
    k.limb('head', [0, 1.72, -0.1], [0, 1.6, -0.24], 0.06, 0.012, '#cfcfcf', { team: 1, seg: 6, max: 0 });
    // quiver
    k.limb('torso', [0.1, 1.05, -0.17], [-0.12, 1.5, -0.17], 0.055, 0.068, '#5a3a22', { seg: 8, max: 1 });
    for (let i = 0; i < 6; i++) { const a = i * 1.05; k.box('torso', [-0.14 + S(a) * 0.035, 1.585, -0.17 + Math.cos(a) * 0.035], [0.012, 0.09, 0.028], i % 2 ? '#e9e4d5' : '#c23b2e', { rot: [0, a, 0.45], max: 0 }); }
    // bow: stave and limbs on their own bones so it flexes; the string follows the nock
    const B = (y, z, b, r) => ({ p: [0.257, y, z], b, r });
    k.tube([B(0.3, -0.12, 'bowB', 0.009), B(0.5, 0.0, 'bowB', 0.014), B(0.72, 0.055, 'handL', 0.019), B(0.87, 0.045, 'handL', 0.021), B(1.02, 0.055, 'handL', 0.019), B(1.25, 0.0, 'bowT', 0.014), B(1.45, -0.12, 'bowT', 0.009)], { c: '#8c5a2b', seg: 6, keep: true });
    const str = [[[0.257, 1.45, -0.12], 'bowT'], [[0.257, 0.875, -0.12], 'nock'], [[0.257, 0.3, -0.12], 'bowB']];
    k.sheet([str.map(([p, b]) => ({ p, b })), str.map(([p, b]) => ({ p: [p[0] + 0.007, p[1], p[2]], b }))], '#efe9da', { max: 0 });
    k.limb('arrow', [0.257, 0.875, -0.11], [0.257, 0.875, 0.6], 0.007, 0.007, '#c9b48a', { seg: 4, max: 1 }); k.box('arrow', [0.257, 0.875, 0.62], [0.026, 0.01, 0.07], STEEL, { ...M, max: 0 }); k.box('arrow', [0.257, 0.875, -0.05], [0.004, 0.05, 0.1], '#e9e4d5', { max: 0 });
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
    const Z = '#7f9468';
    humanBody(k, { skin: Z, torso: '#5b5546', sleeve: '#5b5546', legs: '#4a4438', calf: Z, shoe: Z, eye: '#ffdf6b', eyeGlow: 1.6, beard: '#6e8259' });
    // torn shirt hem, ribs through a hole, exposed bone, jaw
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; k.box('hips', [S(a) * 0.165, 0.86 - (i % 3) * 0.02, Math.cos(a) * 0.125], [0.09, 0.14 + (i % 3) * 0.05, 0.012], i % 2 ? '#514b3d' : '#cfcfcf', { team: i % 2 ? 0 : 0.8, rot: [0, a, (i % 2 ? 1 : -1) * 0.15], max: 1 }); }
    for (let i = 0; i < 4; i++) k.limb('torso', [0.02, 1.33 - i * 0.045, 0.142], [0.13, 1.31 - i * 0.045, 0.085], 0.011, 0.009, '#d9cfb2', { seg: 4, max: 0 });
    k.ball('torso', [0.075, 1.26, 0.1], [0.08, 0.1, 0.045], '#4b1d18', { seg: 7, max: 0 });
    k.box('torso', [-0.11, 1.25, 0.128], [0.1, 0.26, 0.012], '#d0d0d0', { team: 0.9, rot: [0, -0.35, 0.1], max: 1 });
    k.ball('head', [0, 1.592, 0.09], [0.034, 0.022, 0.02], '#3a0f0c', { seg: 6, max: 0 }); for (let i = -2; i <= 2; i++) k.box('head', [i * 0.012, 1.602, 0.106], [0.007, 0.014, 0.006], '#d8d0ae', { max: 0 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.limb('head', [S(a) * 0.05, 1.75, Math.cos(a) * 0.05 - 0.01], [S(a) * 0.1, 1.68 + (i % 2) * 0.03, Math.cos(a) * 0.1 - 0.03], 0.02, 0.006, '#2e2a20', { seg: 4, max: 0 }); }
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
    const R = '#c4c4c4', W = '#eceae4';
    humanBody(k, { torso: R, torsoTeam: 0.92, sleeve: R, sleeveTeam: 0.92, fore: R, foreTeam: 0.92, legs: '#4c4358', beard: W });
    k.tube([{ p: [0, 1.05, 0], r: [0.15, 0.115], b: 'hips' }, { p: [0, 0.75, 0], r: [0.2, 0.18] }, { p: [0, 0.4, -0.01], r: [0.26, 0.25] }, { p: [0, 0.07, -0.02], r: [0.33, 0.33] }], { c: R, team: 0.92, seg: 14, capA: false, capB: false, rough: 0.9 });
    k.tube([{ p: [0, 0.1, -0.02], r: [0.336, 0.336] }, { p: [0, 0.05, -0.02], r: [0.344, 0.344] }], { b: 'hips', c: GOLD, seg: 14, capA: false, capB: false, ...BR, max: 1 });
    k.box('hips', [0, 0.6, 0.232], [0.07, 0.82, 0.012], GOLD, { rot: [-0.24, 0, 0], ...BR, max: 1 });
    k.tube([{ p: [0, 0.99, 0], r: [0.17, 0.13] }, { p: [0, 1.05, 0], r: [0.165, 0.126] }], { b: 'hips', c: '#5a3a22', seg: 10, capA: false, capB: false, max: 1 });
    for (const [n, x] of [['R', -1], ['L', 1]]) k.tube([{ p: [x * 0.246, 1.1, 0], r: 0.06 }, { p: [x * 0.255, 0.9, 0], r: 0.105 }], { b: 'fore' + n, c: R, team: 0.92, seg: 9, capA: false, capB: false, rough: 0.9, max: 1 });
    k.tube([{ p: [0, 1.62, 0.07], r: [0.066, 0.045], b: 'head' }, { p: [0, 1.5, 0.125], r: [0.07, 0.04], b: 'beard' }, { p: [0, 1.32, 0.15], r: [0.05, 0.03], b: 'beard' }, { p: [0, 1.14, 0.15], r: [0.012, 0.01], b: 'beard' }], { c: W, seg: 8, rough: 1 });
    for (const x of [-1, 1]) { k.limb('head', [x * 0.01, 1.635, 0.118], [x * 0.09, 1.58, 0.1], 0.018, 0.006, W, { seg: 5, max: 0 }); k.box('head', [x * 0.036, 1.712, 0.108], [0.045, 0.014, 0.018], W, { rot: [0, 0, x * 0.25], max: 0 }); }
    k.ball('head', [0, 1.66, -0.03], [0.1, 0.13, 0.095], W, { seg: 8, max: 1, rough: 1 });
    k.tube([{ p: [0, 1.735, 0.005], r: [0.25, 0.25] }, { p: [0, 1.75, 0.005], r: [0.12, 0.13] }, { p: [0, 1.88, 0], r: [0.088, 0.092] }, { p: [0.01, 2.02, -0.03], r: 0.052, b: 'hat' }, { p: [0.03, 2.14, -0.1], r: 0.012, b: 'hat' }], { b: 'head', c: R, team: 0.95, seg: 12, capA: false, rough: 0.95 });
    k.tube([{ p: [0, 1.752, 0.005], r: [0.124, 0.134] }, { p: [0, 1.79, 0.004], r: [0.112, 0.12] }], { b: 'head', c: GOLD, seg: 12, capA: false, capB: false, ...BR, max: 1 });
    // staff with a glowing crystal
    k.tube([{ p: [-0.257, 0.02, 0.05], r: 0.018 }, { p: [-0.262, 0.7, 0.045], r: 0.021 }, { p: [-0.25, 1.3, 0.05], r: 0.02 }, { p: [-0.257, 1.72, 0.05], r: 0.027 }], { b: 'handR', c: '#5b3c22', seg: 6 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; k.tube([{ p: [-0.257, 1.7, 0.05], r: 0.016 }, { p: [-0.257 + S(a) * 0.075, 1.8, 0.05 + Math.cos(a) * 0.075], r: 0.013 }, { p: [-0.257 + S(a) * 0.03, 1.93, 0.05 + Math.cos(a) * 0.03], r: 0.005 }], { b: 'handR', c: '#6b4728', seg: 5, max: 0 }); }
    k.ball('handR', [-0.257, 1.82, 0.05], [0.045, 0.072, 0.045], '#8fe6ff', { seg: 6, glow: 3.2 });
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
export { STEEL, GOLD, LEATHER, WOOD, RED, M, BR };
