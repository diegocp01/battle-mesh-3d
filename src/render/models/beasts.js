import { Skeleton } from '../modelkit.js';
import { CLIP } from '../../shared/units.js';
import { arm, bump, humanAir, humanBody, humanBones, humanCommon, legs, seg, skirt } from './human.js';
import { BR, GOLD, LEATHER, M, STEEL, WOOD } from './soldiers.js';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// four-legged gait. names: [front right, front left, hind right, hind left]; lower segments end in "2"
function gait(P, t, ph, amp, knee, o = {}) {
  ['FR', 'FL', 'HR', 'HL'].forEach((n, i) => { const a = (t + ph[i]) * TAU, s = S(a), c = C(a), hind = i > 1; P.r('leg' + n, -s * amp * (hind ? 1 : 0.9) + (o.lean || 0)); P.r('leg' + n + '2', Math.max(0, c) * knee * (hind ? -0.75 : 1) * (o.kneeSign ?? 1)); if (hind) P.r('leg' + n, Math.max(0, c) * knee * 0.35 * (o.kneeSign ?? 1)); });
}
const TROT = [0, 0.5, 0.5, 0], WALK4 = [0, 0.5, 0.75, 0.25], GALLOP = [0, 0.12, 0.55, 0.66];
function toppleBeast(P, t, h, lieY, o = {}) { const k = seg(t, 0.1, 0.8); P.r('body', 0.35 * bump(t, 0, 0.3, 0.8), 0, 1.45 * k * (o.side || 1)); P.m('body', 0.2 * k, (lieY - h) * k, 0); for (const n of ['FR', 'FL', 'HR', 'HL']) { P.r('leg' + n, (n[0] === 'F' ? -0.5 : 0.4) * k, 0, 0); P.r('leg' + n + '2', 0.6 * bump(t, 0, 0.4, 0.9) + 0.2 * k); } }
function flailBeast(P, t) { const a = t * TAU; ['FR', 'FL', 'HR', 'HL'].forEach((n, i) => { P.r('leg' + n, S(a * 2 + i * 1.6) * 0.9); P.r('leg' + n + '2', 0.5 + S(a * 2 + i) * 0.4); }); P.r('body', 0, 0, S(a) * 0.3); }

// ---------------------------------------------------------------- cavalry
export const cavalry = {
  skeleton() {
    const s = new Skeleton().bone('body', null, 0, 1.3, 0).bone('neck', 'body', 0, 1.5, 0.62).bone('neck2', 'neck', 0, 1.82, 0.92).bone('hhead', 'neck2', 0, 2.08, 1.08).bone('tail', 'body', 0, 1.45, -0.98).bone('tail2', 'tail', 0, 1.05, -1.18);
    for (const [n, x] of [['R', -1], ['L', 1]]) s.bone('legF' + n, 'body', x * 0.17, 1.12, 0.55).bone('legF' + n + '2', 'legF' + n, x * 0.17, 0.6, 0.57).bone('legH' + n, 'body', x * 0.18, 1.2, -0.68).bone('legH' + n + '2', 'legH' + n, x * 0.18, 0.62, -0.82);
    return humanBones(s, 'body', 0.76, -0.08);
  },
  build(k) {
    const H = '#6d4227', D = '#2a1b12', back = '#5c351f', belly = '#8a5c3b';
    k.tube([{ p: [0, 1.36, -1.02], r: [0.1, 0.12], b: 'body' }, { p: [0, 1.33, -0.84], r: [0.27, 0.27] }, { p: [0, 1.27, -0.5], r: [0.31, 0.32] }, { p: [0, 1.22, -0.05], r: [0.3, 0.32] }, { p: [0, 1.24, 0.4], r: [0.28, 0.33] }, { p: [0, 1.32, 0.7], r: [0.2, 0.26] }, { p: [0, 1.36, 0.82], r: [0.12, 0.16] }], { c: H, back, belly, seg: 12, rough: 0.55 });
    k.tube([{ p: [0, 1.34, 0.58], r: [0.18, 0.27], b: 'body' }, { p: [0, 1.6, 0.8], r: [0.13, 0.2], b: 'neck' }, { p: [0, 1.86, 0.98], r: [0.1, 0.15], b: 'neck2' }, { p: [0, 2.06, 1.08], r: [0.088, 0.115], b: 'hhead' }], { c: H, back: D, seg: 9, rough: 0.55, up: [0, 0, 1] });
    k.tube([{ p: [0, 2.1, 0.98], r: [0.07, 0.09] }, { p: [0, 2.07, 1.14], r: [0.094, 0.115] }, { p: [0, 1.93, 1.36], r: [0.066, 0.078] }, { p: [0, 1.8, 1.54], r: [0.062, 0.06], c: '#4c2d1a' }], { b: 'hhead', c: H, seg: 9, rough: 0.55 });
    k.box('hhead', [0, 2.03, 1.3], [0.035, 0.012, 0.3], '#efe6d8', { rot: [0.62, 0, 0], max: 0 });
    for (const x of [-1, 1]) { k.limb('hhead', [x * 0.055, 2.16, 1.04], [x * 0.068, 2.3, 1.05], 0.032, 0.006, H, { seg: 5, max: 1 }); k.ball('hhead', [x * 0.082, 2.06, 1.2], [0.014, 0.018, 0.022], '#120b07', { seg: 5, max: 0, rough: 0.2 }); }
    for (let i = 0; i < 9; i++) { const q = i / 8, b = q < 0.35 ? 'neck' : q < 0.75 ? 'neck2' : 'hhead'; k.box(b, mix([0, 1.72, 0.55], [0, 2.22, 0.98], q), [0.035, 0.22, 0.11], D, { rot: [-0.7, 0, 0.12 * (i % 2 ? 1 : -1)], taper: 0.4, max: 1, rough: 0.9 }); }
    k.tube([{ p: [0, 1.46, -0.96], r: 0.045, b: 'tail' }, { p: [0, 1.35, -1.14], r: 0.075, b: 'tail' }, { p: [0, 0.98, -1.2], r: 0.08, b: 'tail2' }, { p: [0, 0.6, -1.16], r: 0.015, b: 'tail2' }], { c: D, seg: 7, rough: 0.9 });
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.tube([{ p: [x * 0.16, 1.25, 0.54], r: [0.1, 0.15] }, { p: [x * 0.17, 0.95, 0.55], r: [0.08, 0.1] }, { p: [x * 0.17, 0.6, 0.57], r: 0.055 }], { b: 'legF' + n, c: H, seg: 8, rough: 0.55 });
      k.tube([{ p: [x * 0.17, 0.63, 0.57], r: 0.054 }, { p: [x * 0.17, 0.4, 0.565], r: 0.036, c: D }, { p: [x * 0.17, 0.14, 0.56], r: 0.04 }, { p: [x * 0.17, 0.08, 0.6], r: 0.058, c: '#17110d' }, { p: [x * 0.17, 0.0, 0.62], r: 0.068 }], { b: 'legF' + n + '2', c: H, seg: 7 });
      k.tube([{ p: [x * 0.17, 1.38, -0.68], r: [0.12, 0.2] }, { p: [x * 0.18, 1.0, -0.68], r: [0.1, 0.15] }, { p: [x * 0.18, 0.62, -0.83], r: 0.058 }], { b: 'legH' + n, c: H, seg: 8, rough: 0.55 });
      k.tube([{ p: [x * 0.18, 0.66, -0.84], r: 0.056 }, { p: [x * 0.18, 0.38, -0.79], r: 0.036, c: D }, { p: [x * 0.18, 0.12, -0.76], r: 0.04 }, { p: [x * 0.18, 0.0, -0.71], r: 0.068, c: '#17110d' }], { b: 'legH' + n + '2', c: H, seg: 7 });
      k.limb('neck2', [x * 0.1, 1.9, 1.35], [x * 0.14, 1.75, 0.3], 0.01, 0.01, LEATHER, { seg: 4, max: 0 });
      // caparison flank
      const rows = []; for (let j = 0; j < 4; j++) { const r = []; for (let i = 0; i < 6; i++) { const z = -0.95 + i * 0.29; r.push({ p: [x * (0.2 + j * 0.052 + (j === 3 ? S(i * 2.2) * 0.02 : 0)), 1.56 - j * 0.17 - (j === 3 ? (i % 2) * 0.05 : 0), z], b: 'body' }); } rows.push(r); }
      k.sheet(rows, (v) => (v > 0.9 ? GOLD : '#d6d6d6'), { team: 1, rough: 0.9 });
    }
    k.sheet([[-0.95, -0.66, -0.37, -0.08, 0.21, 0.5].map((z) => ({ p: [-0.2, 1.56, z], b: 'body' })), [-0.95, -0.66, -0.37, -0.08, 0.21, 0.5].map((z) => ({ p: [0, 1.61, z], b: 'body' })), [-0.95, -0.66, -0.37, -0.08, 0.21, 0.5].map((z) => ({ p: [0.2, 1.56, z], b: 'body' }))], '#d6d6d6', { team: 1, rough: 0.9 });
    k.tube([{ p: [0, 1.66, -0.36], r: [0.17, 0.09] }, { p: [0, 1.6, -0.1], r: [0.18, 0.05] }, { p: [0, 1.66, 0.14], r: [0.13, 0.09] }], { b: 'body', c: LEATHER, seg: 8, max: 1 });
    // rider
    const oy = 0.76, oz = -0.08; humanBody(k, { oy, oz, torso: '#9aa1ab', sleeve: '#cfcfcf', sleeveTeam: 0.9, legs: '#7c6a52', shoe: '#3b271a' });
    k.tube([{ p: [0, 0.86 + oy, oz], r: [0.19, 0.15], b: 'hips' }, { p: [0, 1.02 + oy, oz], r: [0.165, 0.125], b: 'hips' }, { p: [0, 1.3 + oy, oz + 0.01], r: [0.205, 0.142], b: 'torso' }, { p: [0, 1.45 + oy, oz], r: [0.17, 0.11], b: 'torso' }], { c: '#a2a9b3', seg: 11, capA: false, capB: false, ...M, rough: 0.45, max: 1 });
    k.ball('head', [0, 1.7 + oy, oz + 0.005], [0.108, 0.115, 0.122], STEEL, { seg: 11, to: 0.6, ...M }); k.box('head', [0, 1.68 + oy, oz + 0.125], [0.02, 0.09, 0.012], STEEL, { ...M, max: 0 });
    k.limb('head', [0, 1.8 + oy, oz], [0, 1.9 + oy, oz - 0.02], 0.02, 0.014, GOLD, { ...BR, seg: 5, max: 1 }); k.tube([{ p: [0, 1.88 + oy, oz], r: 0.03 }, { p: [0, 1.96 + oy, oz - 0.12], r: 0.055 }, { p: [0, 1.82 + oy, oz - 0.3], r: 0.035 }, { p: [0, 1.62 + oy, oz - 0.36], r: 0.008 }], { b: 'head', c: '#dddddd', team: 1, seg: 6, rough: 1 });
    { const rows = []; for (let j = 0; j < 5; j++) { const r = []; for (let i = 0; i < 5; i++) { const u = i / 4 * 2 - 1; r.push({ p: [u * (0.17 + j * 0.045), 1.44 + oy - j * 0.19, oz - 0.13 - C(u * 1.3) * 0.05 - j * 0.03 + (i % 2) * 0.03 * j / 4], b: 'cape' }); } rows.push(r); } k.sheet(rows, '#cfcfcf', { team: 1, rough: 0.95 }); }
    const hx = -0.257, hy = 0.87 + oy, hz = oz + 0.02; k.limb('handR', [hx, hy, hz - 1.1], [hx, hy, hz + 1.7], 0.022, 0.017, WOOD, { seg: 6 }); k.tube([{ p: [hx, hy, hz + 1.68], r: 0.03 }, { p: [hx, hy, hz + 1.8], r: [0.042, 0.016] }, { p: [hx, hy, hz + 2.05], r: 0.004 }], { b: 'handR', c: STEEL, seg: 6, ...M }); k.sheet([[{ p: [hx, hy + 0.02, hz + 1.6], b: 'handR' }, { p: [hx, hy + 0.02, hz + 1.15], b: 'handR' }], [{ p: [hx, hy + 0.2, hz + 1.55], b: 'handR' }, { p: [hx, hy + 0.12, hz + 1.1], b: 'handR' }]], '#dddddd', { team: 1 });
    k.ball('shield', [0.36, 1.02 + oy, oz + 0.05], [0.05, 0.3, 0.3], '#b5b5b5', { team: 1, seg: 12, rough: 0.6 }); k.ball('shield', [0.4, 1.02 + oy, oz + 0.05], [0.05, 0.08, 0.08], GOLD, { ...BR, seg: 8, max: 1 });
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    P.r('thighR', -0.95, 0.1, -0.52); P.r('thighL', -0.95, -0.1, 0.52); P.r('shinR', 1.05); P.r('shinL', 1.05);
    if (clip === CLIP.DIE) { toppleBeast(P, t, 1.3, 0.34); P.r('neck', 0.3 * seg(t, 0.2, 1)); const k = seg(t, 0.2, 1); P.m('hips', -0.3 * k, 0.25 * k, 0); P.r('hips', 0, 0, -0.5 * k); arm(P, 'R', -1.2 * k, 0.9 * k); arm(P, 'L', -0.8 * k, 1.1 * k); return; }
    if (clip === CLIP.AIR || clip === CLIP.RISE) { flailBeast(P, t); return; }
    arm(P, 'L', -0.55, 0.12, -0.9); P.r('cape', 0.12);
    if (clip === CLIP.IDLE) { P.r('neck', 0.12 + s * 0.05); P.r('hhead', s * 0.05); P.r('tail', 0.05, 0, s * 0.15); arm(P, 'R', -0.35, 0.12, -1.05); P.r('handR', -0.05); return; }
    if (clip === CLIP.ATTACK) { const w = bump(t, 0, 0.28, 0.46), h = bump(t, 0.32, 0.5, 0.95); gait(P, 0.1, TROT, 0.15, 0.2); P.r('body', -0.12 * h); P.r('hips', 0, 0.35 * h - 0.3 * w); P.r('torso', 0.25 * h, 0); arm(P, 'R', 0.55 * w - 1.05 * h, 0.2, -1.5 * w - 0.55 * h); P.r('handR', 0.6 * w + 1.35 * h); return; }
    if (clip === CLIP.WALK) { gait(P, t, WALK4, 0.42, 0.7); P.m('body', 0, Math.abs(S(a)) * 0.03, 0); P.r('neck', S(a * 2) * 0.05); arm(P, 'R', -0.35, 0.12, -1.0); P.r('handR', 0.0); P.r('tail', 0.15); P.r('cape', 0.15); return; }
    gait(P, t, GALLOP, 0.98, 1.35); P.m('body', 0, S(a) * 0.09 + 0.03, 0); P.r('body', S(a + 1.2) * 0.1); P.r('neck', 0.28 - S(a + 1.2) * 0.14); P.r('hhead', -0.12); P.r('tail', 0.95); P.r('tail2', -0.35 + s * 0.12);
    P.r('hips', 0.18); P.r('torso', 0.28); P.r('head', -0.3); P.r('cape', 0.95 + S(a * 2) * 0.12); arm(P, 'R', 0.05, 0.16, -1.12); P.r('handR', 0.85); // couched lance
  },
};

// ---------------------------------------------------------------- elephant
export const elephant = {
  skeleton() {
    const s = new Skeleton().bone('body', null, 0, 2.2, 0).bone('ehead', 'body', 0, 2.85, 1.45);
    [[2.45, 2.42], [1.95, 2.58], [1.45, 2.62], [0.98, 2.58], [0.55, 2.56]].forEach(([y, z], i) => s.bone('tr' + i, i ? 'tr' + (i - 1) : 'ehead', 0, y, z));
    for (const [n, x] of [['R', -1], ['L', 1]]) s.bone('ear' + n, 'ehead', x * 0.5, 3.05, 1.75).bone('legF' + n, 'body', x * 0.52, 1.95, 1.0).bone('legF' + n + '2', 'legF' + n, x * 0.52, 0.95, 1.02).bone('legH' + n, 'body', x * 0.5, 1.95, -1.15).bone('legH' + n + '2', 'legH' + n, x * 0.5, 0.95, -1.12);
    return s.bone('tail', 'body', 0, 2.55, -1.95).bone('rider', 'body', 0, 3.6, -0.1);
  },
  build(k) {
    const G = '#77716c', D = '#645e5a', B = '#8a827b', o = { rough: 0.95 };
    k.tube([{ p: [0, 2.35, -2.02], r: [0.28, 0.35] }, { p: [0, 2.3, -1.75], r: [0.72, 0.82] }, { p: [0, 2.2, -1.1], r: [0.98, 1.04] }, { p: [0, 2.12, -0.2], r: [1.06, 1.1] }, { p: [0, 2.2, 0.7], r: [0.96, 1.06] }, { p: [0, 2.4, 1.3], r: [0.7, 0.86] }, { p: [0, 2.62, 1.72], r: [0.5, 0.62], b: 'ehead' }], { b: 'body', c: G, back: D, belly: B, seg: 14, ...o });
    k.ball('ehead', [0, 2.95, 1.92], [0.5, 0.58, 0.56], G, { seg: 12, ...o }); for (const x of [-1, 1]) k.ball('ehead', [x * 0.2, 3.3, 1.85], [0.27, 0.26, 0.32], D, { seg: 9, max: 1, ...o });
    k.tube([{ p: [0, 2.72, 2.2], r: [0.34, 0.36], b: 'ehead' }, { p: [0, 2.4, 2.48], r: [0.25, 0.25], b: 'tr0' }, { p: [0, 1.95, 2.6], r: 0.19, b: 'tr1' }, { p: [0, 1.45, 2.63], r: 0.15, b: 'tr2' }, { p: [0, 0.98, 2.59], r: 0.12, b: 'tr3' }, { p: [0, 0.55, 2.57], r: 0.095, b: 'tr4' }, { p: [0, 0.28, 2.66], r: 0.085, b: 'tr4' }], { c: G, belly: B, seg: 10, keep: true, ...o });
    k.ball('ehead', [0, 2.42, 2.1], [0.2, 0.16, 0.3], B, { seg: 7, max: 1, ...o });
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.tube([{ p: [x * 0.26, 2.52, 2.2], r: 0.105 }, { p: [x * 0.36, 2.2, 2.6], r: 0.09 }, { p: [x * 0.4, 2.06, 3.05], r: 0.066 }, { p: [x * 0.34, 2.2, 3.48], r: 0.016 }], { b: 'ehead', c: '#efe6cf', seg: 8, rough: 0.35 }); k.tube([{ p: [x * 0.392, 2.1, 2.9], r: 0.086 }, { p: [x * 0.4, 2.07, 3.02], r: 0.082 }], { b: 'ehead', c: GOLD, seg: 8, ...BR, max: 1 });
      k.ball('ehead', [x * 0.44, 2.88, 2.24], [0.035, 0.05, 0.05], '#1a120c', { seg: 6, rough: 0.2, max: 0 });
      // ear fan
      const rows = []; for (let j = 0; j < 4; j++) { const r = []; for (let i = 0; i < 7; i++) { const a = -0.95 + i / 6 * 2.5, q = j / 3; r.push({ p: [x * (0.46 + q * C(a) * 0.35 + q * 0.42), 2.98 + S(a) * q * 0.72 - q * 0.25, 1.78 - q * 0.42 + S(i * 1.5) * 0.05 * q], b: 'ear' + n }); } rows.push(r); }
      k.sheet(rows, (v) => (v < 0.5 ? G : '#86766f'), o);
      for (const [f, z, zz] of [['F', 1.0, 1.02], ['H', -1.15, -1.12]]) { k.tube([{ p: [x * 0.5, 2.2, z], r: [0.4, 0.5] }, { p: [x * 0.52, 1.5, z], r: [0.33, 0.37] }, { p: [x * 0.52, 0.92, zz], r: 0.275 }], { b: 'leg' + f + n, c: G, seg: 10, ...o }); k.tube([{ p: [x * 0.52, 1.02, zz], r: 0.28 }, { p: [x * 0.52, 0.5, zz], r: 0.245 }, { p: [x * 0.52, 0.12, zz + 0.02], r: 0.28 }, { p: [x * 0.52, 0, zz + 0.03], r: 0.3 }], { b: 'leg' + f + n + '2', c: D, seg: 10, ...o }); for (let i = -1; i <= 1; i++) k.ball('leg' + f + n + '2', [x * 0.52 + i * 0.13, 0.08, zz + 0.29 - Math.abs(i) * 0.04], [0.065, 0.06, 0.04], '#cfc4ad', { seg: 5, max: 0 }); }
      // cloth drape
      const d = []; for (let j = 0; j < 4; j++) { const r = []; for (let i = 0; i < 6; i++) r.push({ p: [x * [0.62, 0.99, 1.115, 1.09][j], [3.05, 2.72, 2.2, 1.62 - (i % 2) * 0.1][j], -1.15 + i * 0.42], b: 'body' }); d.push(r); } k.sheet(d, (v, u) => (v > 0.95 || u < 0.01 || u > 0.99 ? GOLD : '#d2d2d2'), { team: 0.95, rough: 0.9 });
      // howdah walls and shields
      k.box('body', [x * 0.68, 3.55, -0.1], [0.07, 0.62, 1.6], WOOD, { max: 2 }); for (const z of [-0.55, 0, 0.55]) { k.ball('body', [x * 0.75, 3.58, -0.1 + z], [0.05, 0.25, 0.25], '#bdbdbd', { team: 1, seg: 10, max: 1 }); k.ball('body', [x * 0.79, 3.58, -0.1 + z], [0.04, 0.07, 0.07], GOLD, { ...BR, seg: 6, max: 0 }); }
      for (const z of [-0.86, 0.66]) { k.limb('body', [x * 0.66, 3.2, z], [x * 0.66, 5.0, z], 0.035, 0.03, '#5d3c22', { seg: 5, max: 1 }); }
    }
    k.sheet([-0.62, 0, 0.62].map((x) => [0, 1, 2, 3, 4, 5].map((i) => ({ p: [x, x ? 3.05 : 3.24, -1.15 + i * 0.42], b: 'body' }))), '#d2d2d2', { team: 0.95, rough: 0.9 });
    k.box('body', [0, 3.27, -0.1], [1.42, 0.1, 1.7], '#5d3c22'); for (const z of [-0.88, 0.68]) k.box('body', [0, 3.5, z], [1.36, 0.5, 0.07], WOOD); k.box('body', [0, 5.12, -0.1], [1.62, 0.34, 1.85], '#cfcfcf', { taper: 0.25, team: 1, rough: 0.95 });
    k.tube([{ p: [0, 3.36, 1.5], r: 0.62 }, { p: [0, 3.32, 1.58], r: 0.6 }], { b: 'ehead', c: GOLD, seg: 12, max: 0, capA: false, capB: false, ...BR }); k.sheet([[-0.2, 0, 0.2].map((x) => ({ p: [x, 3.5, 2.0], b: 'ehead' })), [-0.24, 0, 0.24].map((x) => ({ p: [x, 3.25, 2.46], b: 'ehead' })), [-0.06, 0, 0.06].map((x) => ({ p: [x, 2.86, 2.58], b: 'ehead' }))], (v) => (v > 0.9 ? GOLD : '#d2d2d2'), { team: 1, max: 1 });
    k.limb('tail', [0, 2.6, -1.98], [0, 1.45, -2.2], 0.06, 0.025, G, { seg: 6, max: 1 }); k.ball('tail', [0, 1.35, -2.22], [0.05, 0.16, 0.05], '#2c2622', { seg: 5, max: 0 });
    // archer in the howdah, rigid to one bone
    const b0 = k.b; k.b = function (n) { return b0.call(this, typeof n === 'string' && this.s.names[n] === undefined ? 'rider' : n); }; humanBody(k, { oy: 2.45, oz: 0.15, torso: '#d2d2d2', torsoTeam: 1, sleeve: '#b08d62', legs: '#70604a' }); k.ball('rider', [0, 4.17, 0.15], [0.115, 0.12, 0.125], STEEL, { seg: 9, to: 0.55, ...M }); k.limb('rider', [-0.3, 3.0, 0.32], [-0.3, 5.0, 0.42], 0.018, 0.014, WOOD, { seg: 5 }); k.b = b0;
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a); const trunk = (x, y = 0) => { for (let i = 0; i < 5; i++) P.r('tr' + i, x * (0.6 + i * 0.2), y); };
    if (clip === CLIP.DIE) { toppleBeast(P, t, 2.2, 0.95, { side: -1 }); trunk(-0.25 * bump(t, 0, 0.4, 1)); P.r('ehead', -0.4 * bump(t, 0, 0.3, 0.8) + 0.2 * seg(t, 0.7, 1)); return; }
    if (clip === CLIP.AIR || clip === CLIP.RISE) { flailBeast(P, t); trunk(-0.3); return; }
    P.r('earR', 0, 0.25 + S(a) * 0.22); P.r('earL', 0, -0.25 - S(a) * 0.22); P.r('tail', 0.1, 0, s * 0.25);
    if (clip === CLIP.IDLE) { trunk(-0.05 + s * 0.05, s * 0.05); P.m('body', 0, s * 0.015, 0); return; }
    if (clip === CLIP.ATTACK) { const w = bump(t, 0, 0.3, 0.5), h = bump(t, 0.36, 0.52, 1); P.r('ehead', 0.35 * w - 0.65 * h, 0, 0); P.r('body', 0.08 * w - 0.16 * h); P.m('body', 0, 0.12 * h, 0.25 * h); trunk(0.15 * w - 0.5 * h, 0); P.r('legFR', 0.1 * w - 0.5 * h); P.r('legFL', -0.3 * h); P.r('legFR2', 0.6 * h); P.r('earR', 0, -0.4 * h); P.r('earL', 0, 0.4 * h); return; }
    const r = clip === CLIP.RUN; gait(P, t, WALK4, r ? 0.5 : 0.32, r ? 0.75 : 0.45); P.m('body', 0, Math.abs(S(a * 2)) * (r ? 0.07 : 0.03), 0); P.r('body', 0, 0, s * 0.03); P.r('ehead', r ? -0.18 : 0, 0, -s * 0.04); trunk(r ? -0.34 : -0.05 + S(a * 2) * 0.04, s * 0.06); if (r) { P.r('earR', 0, -0.45); P.r('earL', 0, 0.45); }
  },
};

// ---------------------------------------------------------------- insects
function bugLegs(s, k, n, defs) { defs.forEach((d, i) => { for (const [q, x] of [['R', -1], ['L', 1]]) { const m = (p) => [p[0] * x, p[1], p[2]], a = 'l' + i + q; if (s) s.bone(a, 'body', ...m(d[0])).bone(a + 'b', a, ...m(d[1])); else { k.limb(a, m(d[0]), m(d[1]), n.r, n.r * 0.7, n.c, { seg: n.seg || 6, rough: n.rough }); if (d[3]) k.tube([{ p: m(d[1]), r: n.r * 0.72 }, { p: m(d[3]), r: n.r * 0.55 }, { p: m(d[2]), r: n.r * 0.18 }], { b: a + 'b', c: n.c2 || n.c, seg: n.seg || 6, rough: n.rough }); else k.limb(a + 'b', m(d[1]), m(d[2]), n.r * 0.7, n.r * 0.2, n.c2 || n.c, { seg: n.seg || 6, rough: n.rough }); } } }); }
function bugGait(P, t, n, sw, lift) { for (let i = 0; i < n; i++) for (const q of ['R', 'L']) { const a = (t + ((i + (q === 'L' ? 1 : 0)) % 2) * 0.5) * TAU, x = q === 'R' ? -1 : 1; P.r('l' + i + q, 0, S(a) * sw * x * -1, Math.max(0, C(a)) * lift * x); P.r('l' + i + q + 'b', 0, 0, -Math.max(0, C(a)) * lift * 0.5 * x); } }
function bugCurl(P, k, n, h) { for (let i = 0; i < n; i++) for (const q of ['R', 'L']) { const x = q === 'R' ? -1 : 1; P.r('l' + i + q, 0, 0, 0.55 * k * x); P.r('l' + i + q + 'b', 0, 0, -1.5 * k * x); } P.r('body', 0, 0, Math.PI * k * 0.92); P.m('body', 0, h * k, 0); }

const ANT_L = [[[0.05, 0.2, 0.1], [0.24, 0.3, 0.24], [0.4, 0, 0.36]], [[0.055, 0.2, 0.03], [0.29, 0.31, 0.03], [0.47, 0, 0.02]], [[0.05, 0.2, -0.05], [0.24, 0.31, -0.17], [0.4, 0, -0.38]]];
export const ant = {
  skeleton() { const s = new Skeleton().bone('body', null, 0, 0.21, 0).bone('ahead', 'body', 0, 0.23, 0.17).bone('manR', 'ahead', -0.05, 0.2, 0.34).bone('manL', 'ahead', 0.05, 0.2, 0.34).bone('gas', 'body', 0, 0.23, -0.12); bugLegs(s, null, null, ANT_L); return s; },
  build(k) {
    const A = '#5a2414', o = { rough: 0.28 };
    k.tube([{ p: [0, 0.215, 0.15], r: 0.05 }, { p: [0, 0.23, 0.08], r: [0.075, 0.08] }, { p: [0, 0.215, -0.02], r: [0.06, 0.062] }, { p: [0, 0.2, -0.1], r: 0.03 }], { b: 'body', c: A, seg: 9, ...o }); k.ball('body', [0, 0.235, -0.125], [0.028, 0.045, 0.025], A, { seg: 6, max: 0, ...o });
    k.ball('gas', [0, 0.235, -0.3], [0.115, 0.108, 0.17], '#8d8d8d', { team: 0.85, seg: 11, ...o }); for (let i = 0; i < 3; i++) k.tube([{ p: [0, 0.235, -0.22 - i * 0.06], r: 0.111 - i * 0.006 }, { p: [0, 0.235, -0.232 - i * 0.06], r: 0.113 - i * 0.008 }], { b: 'gas', c: '#2a0f08', seg: 11, max: 0, capA: false, capB: false, ...o });
    k.ball('ahead', [0, 0.235, 0.255], [0.1, 0.078, 0.105], A, { seg: 10, ...o }); for (const [n, x] of [['R', -1], ['L', 1]]) { k.ball('ahead', [x * 0.078, 0.262, 0.28], [0.02, 0.026, 0.03], '#0c0705', { seg: 6, rough: 0.1, max: 1 }); k.tube([{ p: [x * 0.055, 0.2, 0.33], r: 0.024 }, { p: [x * 0.07, 0.195, 0.41], r: 0.017 }, { p: [x * 0.018, 0.19, 0.46], r: 0.004 }], { b: 'man' + n, c: '#2a0f08', seg: 6, ...o }); k.tube([{ p: [x * 0.035, 0.295, 0.32], r: 0.009 }, { p: [x * 0.12, 0.38, 0.38], r: 0.008 }, { p: [x * 0.16, 0.31, 0.54], r: 0.006 }], { b: 'ahead', c: '#2a0f08', seg: 4, max: 1 }); }
    bugLegs(null, k, { r: 0.018, c: '#421a0e', c2: '#2f1209', rough: 0.35, seg: 5 }, ANT_L);
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    if (clip === CLIP.DIE) return bugCurl(P, seg(t, 0.05, 0.8), 3, -0.03); if (clip === CLIP.AIR) { bugGait(P, t * 3, 3, 0.5, 0.6); return; } if (clip === CLIP.RISE) return bugCurl(P, 1 - seg(t, 0.1, 0.9), 3, -0.03);
    if (clip === CLIP.IDLE) { P.r('ahead', s * 0.08, S(a * 2) * 0.12); P.r('gas', s * 0.05); return; }
    if (clip === CLIP.ATTACK) { const h = bump(t, 0.1, 0.48, 0.9), o = bump(t, 0, 0.3, 0.5); P.r('body', -0.25 * o); P.m('body', 0, 0.02, 0.07 * h); P.r('ahead', -0.4 * o + 0.25 * h); P.r('manR', 0, -0.7 * o); P.r('manL', 0, 0.7 * o); P.r('gas', 0.6 * h); return; }
    bugGait(P, t, 3, 0.38, 0.35); P.r('ahead', 0, s * 0.08); P.r('gas', S(a * 2) * 0.05, -s * 0.06); P.m('body', 0, S(a * 2) * 0.008, 0);
  },
};

const SPI_L = [[[0.2, 0.52, 0.34], [0.62, 1.02, 0.78], [0.95, 0, 1.28], [0.85, 0.55, 1.08]], [[0.24, 0.52, 0.18], [0.86, 1.08, 0.36], [1.3, 0, 0.56], [1.16, 0.55, 0.47]], [[0.24, 0.52, 0.02], [0.86, 1.05, -0.14], [1.3, 0, -0.36], [1.16, 0.52, -0.25]], [[0.2, 0.52, -0.12], [0.62, 1.05, -0.62], [0.95, 0, -1.22], [0.84, 0.55, -0.98]]];
export const spider = {
  skeleton() { const s = new Skeleton().bone('body', null, 0, 0.52, 0.1).bone('abd', 'body', 0, 0.58, -0.18).bone('fanR', 'body', -0.07, 0.45, 0.48).bone('fanL', 'body', 0.07, 0.45, 0.48); bugLegs(s, null, null, SPI_L); return s; },
  build(k) {
    const B = '#37302b', L = '#57483b', o = { rough: 0.8 };
    k.ball('body', [0, 0.53, 0.18], [0.25, 0.17, 0.32], B, { seg: 11, ...o }); k.ball('body', [0, 0.6, 0.32], [0.14, 0.11, 0.16], L, { seg: 8, max: 1, ...o });
    k.ball('abd', [0, 0.68, -0.58], [0.38, 0.34, 0.5], B, { seg: 13, ...o }); k.ball('abd', [0, 0.78, -0.6], [0.29, 0.26, 0.4], '#a5a5a5', { seg: 12, team: 0.95, rough: 0.6 });
    for (let i = 0; i < 3; i++) for (const x of [-1, 1]) k.ball('abd', [x * 0.1, 1.0 - i * 0.03, -0.38 - i * 0.18], [0.07 - i * 0.012, 0.035, 0.09 - i * 0.015], '#17120f', { seg: 6, rot: [0, x * 0.6, 0], max: 0 });
    for (const [x, y, z, r] of [[0.045, 0.645, 0.47, 0.036], [0.11, 0.625, 0.44, 0.026], [0.05, 0.7, 0.42, 0.02], [0.15, 0.65, 0.37, 0.02]]) for (const m of [-1, 1]) k.ball('body', [x * m, y, z], r, '#ff3a1c', { seg: 6, rough: 0.05, glow: 0.7, max: x < 0.05 ? 1 : 0 });
    for (const [n, x] of [['R', -1], ['L', 1]]) { k.ball('fan' + n, [x * 0.07, 0.46, 0.5], [0.06, 0.1, 0.075], L, { seg: 7, max: 1, ...o }); k.tube([{ p: [x * 0.07, 0.4, 0.54], r: 0.03 }, { p: [x * 0.065, 0.28, 0.55], r: 0.018 }, { p: [x * 0.045, 0.2, 0.5], r: 0.003 }], { b: 'fan' + n, c: '#0e0b09', seg: 6, rough: 0.15 }); k.tube([{ p: [x * 0.16, 0.5, 0.42], r: 0.034 }, { p: [x * 0.22, 0.56, 0.62], r: 0.03 }, { p: [x * 0.18, 0.32, 0.74], r: 0.012 }], { b: 'body', c: L, seg: 5, max: 1, ...o }); }
    bugLegs(null, k, { r: 0.056, c: B, c2: L, rough: 0.8, seg: 6 }, SPI_L); SPI_L.forEach((d, i) => { for (const [q, x] of [['R', -1], ['L', 1]]) { k.ball('l' + i + q, [d[1][0] * x, d[1][1], d[1][2]], 0.062, '#7a5c3c', { seg: 6, max: 0 }); k.ball('l' + i + q + 'b', [d[3][0] * x, d[3][1], d[3][2]], 0.045, '#7a5c3c', { seg: 5, max: 0 }); } });
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    if (clip === CLIP.DIE) return bugCurl(P, seg(t, 0.05, 0.85), 4, -0.1); if (clip === CLIP.RISE) return bugCurl(P, 1 - seg(t, 0.1, 0.9), 4, -0.1);
    if (clip === CLIP.AIR) { P.r('body', -0.35); for (const q of ['R', 'L']) { const x = q === 'R' ? -1 : 1; P.r('l0' + q, 0, 0, 0.6 * x); P.r('l1' + q, 0, 0, 0.4 * x); P.r('l3' + q, 0, 0.5 * x, -0.1 * x); } P.r('fanR', -0.6); P.r('fanL', -0.6); return; }
    if (clip === CLIP.IDLE) { P.m('body', 0, s * 0.02, 0); P.r('l0R', 0, 0, -Math.max(0, s) * 0.12); P.r('abd', s * 0.03); return; }
    if (clip === CLIP.ATTACK) { const w = bump(t, 0, 0.3, 0.5), h = bump(t, 0.34, 0.5, 0.95); P.r('body', -0.5 * w + 0.25 * h); P.m('body', 0, 0.12 * w, 0.28 * h); for (const q of ['R', 'L']) { const x = q === 'R' ? -1 : 1; P.r('l0' + q, 0, -0.3 * x * w, 0.7 * x * w); } P.r('fanR', -0.9 * w); P.r('fanL', -0.9 * w); return; }
    if (clip === CLIP.SPECIAL) { const w = bump(t, 0, 0.45, 0.9); P.r('body', 0.35 * w); P.r('abd', -1.2 * w); P.m('body', 0, 0.1 * w, 0); return; }
    bugGait(P, t, 4, 0.34, 0.24); P.m('body', 0, S(a * 2) * 0.02, 0); P.r('body', 0, s * 0.04); P.r('abd', S(a * 2) * 0.03);
  },
};

// ---------------------------------------------------------------- wolf
export const wolf = {
  skeleton() { const s = new Skeleton().bone('body', null, 0, 0.62, 0).bone('neck', 'body', 0, 0.72, 0.36).bone('whead', 'neck', 0, 0.9, 0.58).bone('jaw', 'whead', 0, 0.85, 0.66).bone('tail', 'body', 0, 0.68, -0.5).bone('tail2', 'tail', 0, 0.55, -0.72); for (const [n, x] of [['R', -1], ['L', 1]]) s.bone('legF' + n, 'body', x * 0.1, 0.56, 0.3).bone('legF' + n + '2', 'legF' + n, x * 0.1, 0.3, 0.27).bone('legH' + n, 'body', x * 0.1, 0.6, -0.36).bone('legH' + n + '2', 'legH' + n, x * 0.1, 0.32, -0.46); return s; },
  build(k) {
    const G = '#77746f', D = '#45413d', L = '#c4bcae', o = { rough: 0.95 };
    k.tube([{ p: [0, 0.66, -0.56], r: [0.06, 0.07] }, { p: [0, 0.64, -0.42], r: [0.125, 0.135] }, { p: [0, 0.62, -0.12], r: [0.115, 0.135] }, { p: [0, 0.6, 0.15], r: [0.145, 0.185] }, { p: [0, 0.63, 0.34], r: [0.14, 0.18] }, { p: [0, 0.74, 0.46], r: [0.12, 0.14], b: 'neck' }, { p: [0, 0.88, 0.58], r: [0.09, 0.1], b: 'whead' }], { b: 'body', c: G, back: D, belly: L, seg: 11, ...o });
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; k.limb('neck', [S(a) * 0.1, 0.74 + C(a) * 0.1, 0.42], [S(a) * 0.17, 0.7 + C(a) * 0.17, 0.27], 0.05, 0.008, i % 2 ? G : D, { seg: 4, max: 0, ...o }); }
    k.ball('whead', [0, 0.92, 0.63], [0.095, 0.09, 0.11], G, { seg: 9, ...o }); k.tube([{ p: [0, 0.91, 0.68], r: [0.06, 0.052] }, { p: [0, 0.885, 0.83], r: [0.036, 0.034] }, { p: [0, 0.882, 0.89], r: [0.024, 0.024] }], { b: 'whead', c: G, belly: L, seg: 8, ...o }); k.ball('whead', [0, 0.9, 0.9], 0.021, '#15100d', { seg: 5, rough: 0.3, max: 1 });
    k.tube([{ p: [0, 0.86, 0.67], r: [0.042, 0.02] }, { p: [0, 0.845, 0.84], r: [0.024, 0.014] }], { b: 'jaw', c: L, seg: 6, max: 1, ...o }); for (const x of [-1, 1]) { k.limb('whead', [x * 0.055, 0.98, 0.6], [x * 0.075, 1.09, 0.585], 0.034, 0.005, D, { seg: 5, ...o }); k.ball('whead', [x * 0.052, 0.945, 0.71], [0.013, 0.012, 0.012], '#ffc531', { seg: 5, glow: 0.6, max: 0 }); k.limb('whead', [x * 0.022, 0.872, 0.85], [x * 0.021, 0.84, 0.853], 0.007, 0.001, '#f3eedd', { seg: 4, max: 0 }); }
    k.tube([{ p: [0, 0.72, 0.43], r: [0.148, 0.165] }, { p: [0, 0.79, 0.475], r: [0.13, 0.145] }], { b: 'neck', c: '#d8d8d8', team: 1, seg: 11, capA: false, capB: false }); k.sheet([[-1, 0, 1].map((x) => ({ p: [x * 0.1, 0.66, 0.535 - Math.abs(x) * 0.05], b: 'neck' })), [-1, 0, 1].map((x) => ({ p: [x * 0.03, 0.5, 0.52], b: 'neck' }))], '#d8d8d8', { team: 1 }); k.box('body', [0, 0.755, -0.08], [0.09, 0.05, 0.42], '#cccccc', { team: 0.85, taper: 0.7, ...o });
    k.tube([{ p: [0, 0.68, -0.52], r: 0.04, b: 'tail' }, { p: [0, 0.6, -0.68], r: 0.075, b: 'tail' }, { p: [0, 0.46, -0.84], r: 0.07, b: 'tail2' }, { p: [0, 0.35, -0.94], r: 0.012, c: D, b: 'tail2' }], { c: G, seg: 7, ...o });
    for (const [n, x] of [['R', -1], ['L', 1]]) { k.tube([{ p: [x * 0.1, 0.66, 0.3], r: [0.06, 0.09] }, { p: [x * 0.1, 0.45, 0.29], r: 0.048 }, { p: [x * 0.1, 0.29, 0.27], r: 0.034 }], { b: 'legF' + n, c: G, seg: 7, ...o }); k.tube([{ p: [x * 0.1, 0.31, 0.27], r: 0.034 }, { p: [x * 0.1, 0.06, 0.29], r: 0.026 }, { p: [x * 0.1, 0.02, 0.34], r: [0.036, 0.022] }], { b: 'legF' + n + '2', c: L, seg: 6, ...o }); k.tube([{ p: [x * 0.1, 0.68, -0.36], r: [0.07, 0.11] }, { p: [x * 0.105, 0.48, -0.35], r: 0.062 }, { p: [x * 0.105, 0.31, -0.46], r: 0.034 }], { b: 'legH' + n, c: G, seg: 7, ...o }); k.tube([{ p: [x * 0.105, 0.33, -0.47], r: 0.034 }, { p: [x * 0.105, 0.07, -0.41], r: 0.026 }, { p: [x * 0.105, 0.02, -0.35], r: [0.036, 0.022] }], { b: 'legH' + n + '2', c: L, seg: 6, ...o }); }
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    if (clip === CLIP.DIE) return toppleBeast(P, t, 0.62, 0.15); if (clip === CLIP.AIR || clip === CLIP.RISE) return flailBeast(P, t);
    if (clip === CLIP.IDLE) { P.r('neck', s * 0.05, S(a) * 0.2); P.r('tail', 0, s * 0.2); P.r('jaw', 0.15 + S(a * 3) * 0.06); return; }
    if (clip === CLIP.ATTACK) { const w = bump(t, 0, 0.28, 0.46), h = bump(t, 0.3, 0.48, 0.95); P.r('body', 0.15 * w - 0.4 * h); P.m('body', 0, -0.08 * w + 0.14 * h, -0.1 * w + 0.35 * h); P.r('jaw', 0.75 * bump(t, 0.1, 0.4, 0.52)); P.r('neck', -0.2 * h); P.r('legFR', -0.9 * h); P.r('legFL', -0.7 * h); P.r('legHR', 0.45 * h); P.r('legHL', 0.35 * h); return; }
    if (clip === CLIP.WALK) { gait(P, t, TROT, 0.5, 0.75); P.r('neck', 0.18); P.r('tail', 0.2, s * 0.15); P.m('body', 0, S(a * 2) * 0.012, 0); return; }
    gait(P, t, GALLOP, 1.02, 1.3); P.r('body', S(a + 0.6) * 0.17); P.m('body', 0, S(a) * 0.07, 0); P.r('neck', 0.3 - S(a + 0.6) * 0.18); P.r('tail', 0.8); P.r('jaw', 0.3);
  },
};

// ---------------------------------------------------------------- gorilla
export const gorilla = {
  skeleton() { const s = new Skeleton().bone('hips', null, 0, 0.72, -0.42).bone('torso', 'hips', 0, 0.85, -0.25).bone('ghead', 'torso', 0, 1.36, 0.5).bone('jaw', 'ghead', 0, 1.33, 0.62); for (const [n, x] of [['R', -1], ['L', 1]]) s.bone('arm' + n, 'torso', x * 0.42, 1.2, 0.32).bone('fore' + n, 'arm' + n, x * 0.5, 0.66, 0.32).bone('hand' + n, 'fore' + n, x * 0.46, 0.14, 0.42).bone('leg' + n, 'hips', x * 0.2, 0.66, -0.42).bone('leg' + n + '2', 'leg' + n, x * 0.27, 0.38, -0.22); return s.bone('rock', 'handR', -0.46, 0.14, 0.42); },
  build(k) {
    const B = '#26221f', S2 = '#8d8a86', F = '#3d3531', o = { rough: 0.95 };
    k.tube([{ p: [0, 0.6, -0.62], r: [0.2, 0.2], b: 'hips' }, { p: [0, 0.76, -0.45], r: [0.33, 0.33], b: 'hips' }, { p: [0, 0.98, -0.1], r: [0.42, 0.4], b: 'torso' }, { p: [0, 1.16, 0.22], r: [0.5, 0.42], b: 'torso' }, { p: [0, 1.28, 0.44], r: [0.36, 0.3], b: 'torso' }, { p: [0, 1.36, 0.55], r: [0.2, 0.2], b: 'ghead' }], { c: B, back: S2, belly: F, seg: 13, ...o });
    k.ball('torso', [0, 1.0, 0.45], [0.34, 0.24, 0.14], F, { seg: 9, rot: [0.6, 0, 0], max: 1, rough: 0.7 }); k.box('torso', [0, 1.36, -0.02], [0.42, 0.05, 0.4], '#c9c9c9', { team: 0.9, rot: [-0.55, 0, 0], taper: 0.8, ...o });
    k.ball('ghead', [0, 1.5, 0.58], [0.17, 0.2, 0.19], B, { seg: 10, ...o }); k.ball('ghead', [0, 1.68, 0.5], [0.075, 0.1, 0.15], B, { seg: 8, max: 1, ...o }); k.ball('ghead', [0, 1.47, 0.7], [0.125, 0.12, 0.09], F, { seg: 9, max: 1, rough: 0.6 }); k.box('ghead', [0, 1.555, 0.755], [0.24, 0.05, 0.07], B, { max: 1, ...o }); k.ball('jaw', [0, 1.375, 0.73], [0.105, 0.07, 0.085], F, { seg: 8, rough: 0.6 });
    for (const x of [-1, 1]) { k.ball('ghead', [x * 0.055, 1.515, 0.785], [0.018, 0.014, 0.012], '#c9762b', { seg: 5, glow: 0.4, max: 0 }); k.ball('ghead', [x * 0.03, 1.455, 0.79], [0.018, 0.014, 0.012], '#0d0a09', { seg: 5, max: 0 }); k.limb('ghead', [x * 0.045, 1.415, 0.785], [x * 0.043, 1.36, 0.792], 0.012, 0.002, '#efe7d0', { seg: 4, max: 0 }); }
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.ball('arm' + n, [x * 0.42, 1.2, 0.3], [0.2, 0.2, 0.2], B, { seg: 9, ...o }); k.tube([{ p: [x * 0.43, 1.22, 0.31], r: 0.17 }, { p: [x * 0.48, 0.95, 0.31], r: 0.16 }, { p: [x * 0.5, 0.64, 0.32], r: 0.115 }], { b: 'arm' + n, c: B, seg: 9, ...o }); k.tube([{ p: [x * 0.47, 1.06, 0.31], r: 0.175 }, { p: [x * 0.485, 0.94, 0.31], r: 0.172 }], { b: 'arm' + n, c: '#d8d8d8', team: 1, seg: 9, capA: false, capB: false });
      k.tube([{ p: [x * 0.5, 0.68, 0.32], r: 0.115 }, { p: [x * 0.5, 0.45, 0.35], r: 0.13 }, { p: [x * 0.46, 0.16, 0.42], r: 0.075 }], { b: 'fore' + n, c: B, seg: 9, ...o }); k.ball('hand' + n, [x * 0.46, 0.09, 0.45], [0.09, 0.085, 0.11], F, { seg: 8, rough: 0.6 });
      k.tube([{ p: [x * 0.18, 0.72, -0.45], r: 0.17 }, { p: [x * 0.26, 0.4, -0.22], r: 0.12 }], { b: 'leg' + n, c: B, seg: 8, ...o }); k.tube([{ p: [x * 0.27, 0.42, -0.23], r: 0.115 }, { p: [x * 0.27, 0.1, -0.38], r: 0.07 }], { b: 'leg' + n + '2', c: B, seg: 8, ...o }); k.tube([{ p: [x * 0.27, 0.05, -0.44], r: [0.07, 0.05] }, { p: [x * 0.29, 0.04, -0.14], r: [0.08, 0.035] }], { b: 'leg' + n + '2', c: F, seg: 7, max: 1 });
    }
    k.ball('rock', [-0.46, -0.05, 0.55], [0.26, 0.22, 0.25], '#7d7a74', { seg: 6 });
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a); P.k('rock', 0.001);
    const rear = (k) => { P.r('hips', -0.85 * k); P.m('hips', 0, 0.12 * k, 0.1 * k); P.r('ghead', 0.7 * k); for (const n of ['R', 'L']) { P.r('leg' + n, 0.85 * k); } };
    if (clip === CLIP.DIE) { const k = seg(t, 0.1, 0.8); P.r('hips', 0.3 * bump(t, 0, 0.3, 0.7), 0, 1.35 * k); P.m('hips', 0.1 * k, -0.35 * k, 0); arm(P, 'R', -0.6 * k, 0.2); arm(P, 'L', 0.4 * k, 0.3 * k); P.r('ghead', 0.4 * k); return; }
    if (clip === CLIP.AIR) { rear(0.6); arm(P, 'R', S(a * 2), 0.9, -0.5); arm(P, 'L', -S(a * 2), 0.9, -0.5); return; }
    if (clip === CLIP.IDLE) { P.r('torso', s * 0.02); P.r('ghead', 0, S(a) * 0.25); return; }
    if (clip === CLIP.WALK || clip === CLIP.RUN) { const r = clip === CLIP.RUN, m = r ? 0.85 : 0.42; const pr = r ? [0, 0.12, 0.5, 0.62] : [0, 0.5, 0.5, 0]; ['armR', 'armL', 'legR', 'legL'].forEach((n, i) => { const q = (t + pr[i]) * TAU; P.r(n, -S(q) * m); if (i < 2) P.r(n.replace('arm', 'fore'), -Math.max(0, C(q)) * m * 0.9); else P.r(n + '2', Math.max(0, C(q)) * m * 1.1); }); P.m('hips', 0, r ? S(a) * 0.1 + 0.04 : Math.abs(s) * 0.03, 0); P.r('hips', r ? S(a + 1) * 0.16 : 0, 0, r ? 0 : s * 0.05); P.r('ghead', r ? -0.1 : 0); return; }
    if (clip === CLIP.TAUNT) { const k = bump(t, 0, 0.18, 1) * (t > 0.85 ? (1 - t) / 0.15 : 1), b = S(t * TAU * 4); rear(k * 1.15); arm(P, 'R', -0.55 * k, (0.55 - Math.max(0, b) * 0.5) * k, -1.75 * k, 0.5 * k); arm(P, 'L', -0.55 * k, (0.55 - Math.max(0, -b) * 0.5) * k, -1.75 * k, -0.5 * k); P.r('jaw', 0.5 * k); P.r('ghead', -0.4 * k); return; }
    if (clip === CLIP.SPECIAL) { const w = bump(t, 0, 0.32, 0.47), h = bump(t, 0.4, 0.5, 0.9); rear(w * 1.1 - h * 0.1); arm(P, 'R', -2.6 * w - 0.4 * h, 0.12, -0.3); arm(P, 'L', -2.6 * w - 0.4 * h, 0.12, -0.3); P.r('jaw', 0.5 * w); P.m('hips', 0, 0.2 * w - 0.08 * h, 0); return; }
    if (clip === CLIP.RISE) { const w = bump(t, 0, 0.34, 0.5), h = bump(t, 0.4, 0.55, 1); rear(w + h * 0.4); P.k('rock', t < 0.47 ? 1 : 0.001); arm(P, 'R', -2.8 * w - 1.0 * h, 0.2, -0.5 * w); arm(P, 'L', -0.8 * w, 0.4 * w); return; }
    const w = bump(t, 0, 0.28, 0.46), h = bump(t, 0.32, 0.5, 0.95); rear(0.5 * w + 0.35 * h); P.r('torso', 0, -0.6 * w + 0.7 * h); arm(P, 'R', 0.4 * w - 1.5 * h, 0.7 * w, -1.3 * w); arm(P, 'L', -0.3 * h, 0.2); P.r('jaw', 0.4);
  },
};

// ---------------------------------------------------------------- giant, modelled at human scale and enlarged five times
export const giant = {
  scale: 5,
  skeleton: () => humanBones().bone('jaw', 'head', 0, 1.6, 0.04).bone('rock', 'handL', 0.257, 0.86, 0.02),
  build(k) {
    const Sk = '#b58a6d', Sd = '#9c7156', H = '#6d3a1e', FUR = '#5a4634';
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.tube([{ p: [x * 0.12, 0.95, 0], r: [0.13, 0.14] }, { p: [x * 0.125, 0.72, 0.01], r: 0.12 }, { p: [x * 0.13, 0.5, 0.01], r: 0.085 }], { b: 'thigh' + n, c: Sk, seg: 10 }); k.ball('shin' + n, [x * 0.13, 0.5, 0.045], [0.07, 0.075, 0.06], Sd, { seg: 8, max: 1 }); k.tube([{ p: [x * 0.13, 0.52, 0.01], r: 0.084 }, { p: [x * 0.13, 0.34, -0.015], r: 0.092 }, { p: [x * 0.13, 0.09, 0], r: 0.058 }], { b: 'shin' + n, c: Sk, seg: 10 });
      k.tube([{ p: [x * 0.13, 0.27, -0.01], r: 0.1 }, { p: [x * 0.13, 0.1, 0], r: 0.082 }], { b: 'shin' + n, c: FUR, seg: 9, rough: 1, capA: false, capB: false }); for (const y of [0.24, 0.18, 0.12]) k.tube([{ p: [x * 0.13, y, 0], r: 0.099 }, { p: [x * 0.13, y - 0.012, 0], r: 0.099 }], { b: 'shin' + n, c: '#d6c39a', seg: 9, capA: false, capB: false, max: 0 });
      k.tube([{ p: [x * 0.13, 0.045, -0.09], r: [0.06, 0.05] }, { p: [x * 0.137, 0.045, 0.06], r: [0.075, 0.045] }, { p: [x * 0.145, 0.03, 0.17], r: [0.08, 0.03] }], { b: 'shin' + n, c: Sd, seg: 8 }); for (let i = 0; i < 4; i++) k.ball('shin' + n, [x * (0.105 + i * 0.032), 0.027, 0.2 - i * 0.012], [0.018, 0.02, 0.025], Sk, { seg: 6, max: 0 });
      k.ball('arm' + n, [x * 0.235, 1.4, 0], [0.115, 0.11, 0.11], Sk, { seg: 10 }); k.tube([{ p: [x * 0.235, 1.42, 0], r: 0.1 }, { p: [x * 0.25, 1.28, 0], r: 0.095 }, { p: [x * 0.255, 1.12, 0], r: 0.07 }], { b: 'arm' + n, c: Sk, seg: 10 }); k.tube([{ p: [x * 0.24, 1.32, 0], r: 0.102 }, { p: [x * 0.246, 1.27, 0], r: 0.1 }], { b: 'arm' + n, c: '#d8d8d8', team: 1, seg: 10, capA: false, capB: false });
      k.tube([{ p: [x * 0.255, 1.14, 0], r: 0.072 }, { p: [x * 0.258, 1.04, 0.005], r: 0.078 }, { p: [x * 0.257, 0.9, 0.01], r: 0.05 }], { b: 'fore' + n, c: Sk, seg: 10 }); k.tube([{ p: [x * 0.258, 1.02, 0.006], r: 0.082 }, { p: [x * 0.257, 0.92, 0.01], r: 0.064 }], { b: 'fore' + n, c: LEATHER, seg: 9, capA: false, capB: false, max: 1 }); k.ball('hand' + n, [x * 0.257, 0.855, 0.015], [0.05, 0.065, 0.06], Sd, { seg: 8 });
    }
    k.tube([{ p: [0, 0.86, 0], r: [0.18, 0.14], b: 'hips' }, { p: [0, 1.0, 0.03], r: [0.22, 0.19], b: 'hips' }, { p: [0, 1.12, 0.045], r: [0.225, 0.2], b: 'torso' }, { p: [0, 1.28, 0.02], r: [0.235, 0.165], b: 'torso' }, { p: [0, 1.42, 0], r: [0.21, 0.125], b: 'torso' }, { p: [0, 1.51, 0.005], r: [0.1, 0.09], b: 'torso' }], { c: Sk, belly: Sk, seg: 13 });
    for (const x of [-1, 1]) k.ball('torso', [x * 0.095, 1.33, 0.125], [0.1, 0.075, 0.05], Sk, { seg: 9, max: 1 }); k.box('torso', [0.02, 1.3, 0.178], [0.05, 0.3, 0.02], '#d0d0d0', { team: 0.95, rot: [-0.12, 0, 0.65], max: 1 }); k.ball('torso', [0, 1.09, 0.243], [0.014, 0.018, 0.012], Sd, { seg: 5, max: 0 });
    { const rows = [0, 1, 2].map((j) => Array.from({ length: 9 }, (_, i) => { const a = -1.9 + i * 0.475; return { p: [S(a) * (0.25 - j * 0.02) - 0.02, 1.5 - j * 0.09 - (j === 2 ? (i % 2) * 0.05 : 0), -C(a) * (0.17 + j * 0.02) - 0.0], b: 'torso' }; })); k.sheet(rows, FUR, { rough: 1 }); }
    skirt(k, 1.0, 0.56, 0.232, 0.27, FUR, { n: 12, rough: 1 }); k.sheet([[-1, 0, 1].map((x) => ({ p: [x * 0.1, 0.99, 0.215 - Math.abs(x) * 0.02], b: 'hips' })), [-1, 0, 1].map((x) => ({ p: [x * 0.105, 0.72, 0.275], b: 'hips' })), [-1, 0, 1].map((x) => ({ p: [x * 0.085, 0.45 - (x ? 0 : 0.05), 0.285], b: 'hips' }))], '#d0d0d0', { team: 1, rough: 0.95 }); k.sheet([[-1, 0, 1].map((x) => ({ p: [x * 0.12, 0.99, -0.2], b: 'hips' })), [-1, 0, 1].map((x) => ({ p: [x * 0.12, 0.5, -0.285], b: 'hips' }))], '#d0d0d0', { team: 1, rough: 0.95 });
    k.tube([{ p: [0, 0.95, 0.02], r: [0.226, 0.2] }, { p: [0, 1.01, 0.028], r: [0.23, 0.205] }], { b: 'hips', c: LEATHER, seg: 12, capA: false, capB: false }); k.ball('hips', [0, 0.98, 0.235], [0.045, 0.045, 0.02], GOLD, { ...BR, seg: 8, max: 1 }); for (let i = 0; i < 5; i++) k.ball('torso', [(i - 2) * 0.045, 1.43 - (2 - Math.abs(i - 2)) * 0.022, 0.132], [0.012, 0.022, 0.012], '#eadfc2', { seg: 5, max: 0 });
    k.limb('head', [0, 1.48, 0.01], [0, 1.6, 0.03], 0.085, 0.08, Sk, { seg: 8 }); k.ball('head', [0, 1.675, 0.03], [0.095, 0.12, 0.11], Sk, { seg: 11 }); k.box('head', [0, 1.715, 0.128], [0.15, 0.026, 0.035], Sd, { max: 1 }); k.ball('head', [0, 1.665, 0.145], [0.026, 0.035, 0.032], Sd, { seg: 7, max: 1 });
    k.tube([{ p: [0, 1.63, 0.1], r: [0.085, 0.05], b: 'head' }, { p: [0, 1.55, 0.135], r: [0.09, 0.06], b: 'jaw' }, { p: [0, 1.42, 0.16], r: [0.06, 0.045], b: 'jaw' }, { p: [0, 1.31, 0.17], r: [0.015, 0.012], b: 'jaw' }], { c: H, seg: 9, rough: 1 }); k.ball('head', [0, 1.72, -0.01], [0.108, 0.115, 0.108], H, { seg: 9, to: 0.62, rot: [-0.35, 0, 0], rough: 1 });
    for (const x of [-1, 1]) { k.ball('head', [x * 0.036, 1.692, 0.132], [0.014, 0.01, 0.01], '#f6ecd0', { seg: 6, max: 0 }); k.ball('head', [x * 0.036, 1.692, 0.14], [0.007, 0.008, 0.005], '#1c120b', { seg: 5, max: 0 }); k.ball('head', [x * 0.098, 1.665, 0.02], [0.016, 0.035, 0.024], Sd, { seg: 6, max: 1 }); }
    // club: a whole tree trunk
    k.tube([{ p: [-0.257, 0.855, -0.1], r: 0.028 }, { p: [-0.257, 0.86, 0.3], r: 0.045 }, { p: [-0.25, 0.87, 0.62], r: 0.078 }, { p: [-0.257, 0.87, 0.82], r: 0.082 }], { b: 'handR', c: '#5a4028', seg: 9, rough: 1 }); for (let i = 0; i < 7; i++) { const a = i * 2.4, z = 0.5 + i * 0.045; k.limb('handR', [-0.257 + S(a) * 0.06, 0.87 + C(a) * 0.06, z], [-0.257 + S(a) * 0.13, 0.87 + C(a) * 0.13, z + 0.02], 0.018, 0.003, '#c9c2b2', { seg: 5, max: 1 }); } k.tube([{ p: [-0.255, 0.862, 0.36], r: 0.056 }, { p: [-0.255, 0.865, 0.42], r: 0.062 }], { b: 'handR', c: '#8e939b', seg: 9, capA: false, capB: false, ...M, max: 1 });
    k.ball('rock', [0.25, 0.72, 0.1], [0.13, 0.115, 0.125], '#77746d', { seg: 6 });
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a); P.k('rock', 0.001);
    if (clip === CLIP.DIE) { const k = seg(t, 0.25, 0.85); P.r('hips', 1.5 * k); P.m('hips', 0, -0.8 * seg(t, 0.3, 0.9), 0.3 * k); P.r('torso', -0.3 * bump(t, 0, 0.2, 0.5)); P.r('shinR', 0.9 * bump(t, 0.05, 0.35, 0.8)); P.r('shinL', 0.8 * bump(t, 0.1, 0.4, 0.8)); arm(P, 'R', -1.2 * k, 0.5 * k); arm(P, 'L', -1.5 * k, 0.6 * k); P.r('head', -0.3 * k); return; }
    if (humanCommon(P, clip, t)) { if (clip === CLIP.AIR || clip === CLIP.RISE) return; const m = clip === CLIP.IDLE ? 0 : clip === CLIP.WALK ? 1 : 1.35; P.r('torso', m * 0.08, 0, s * 0.05 * m); arm(P, 'R', -0.25 + s * 0.28 * m, 0.22, -0.75); P.r('handR', -0.35); arm(P, 'L', -s * 0.4 * m, 0.24, -0.35); return; }
    if (clip === CLIP.SPECIAL) { const w = seg(t, 0, 0.3) * (1 - seg(t, 0.42, 0.5)), h = bump(t, 0.4, 0.52, 1); P.k('rock', t < 0.47 ? 1 : 0.001); P.r('torso', 0.4 * bump(t, 0, 0.1, 0.25) - 0.3 * w + 0.35 * h, 0.5 * w - 0.6 * h); arm(P, 'L', -2.8 * w - 1.2 * h, 0.2, -0.45 * w); arm(P, 'R', 0.3 * w, 0.35, -0.5); P.r('thighR', -0.4 * h); P.r('thighL', 0.3 * h); return; }
    const w = bump(t, 0, 0.32, 0.47), h = bump(t, 0.36, 0.5, 0.95); // wide low sweep
    P.r('hips', 0, -0.45 * w + 0.5 * h); P.r('torso', 0.1 * w + 0.45 * h, -0.8 * w + 0.95 * h); arm(P, 'R', -1.3 * w - 1.0 * h, 1.0 * w + 0.15 * h, -0.9 * w - 0.1); P.r('handR', 0.2 * w + 0.75 * h); arm(P, 'L', -0.5 * w + 0.5 * h, 0.5); P.r('thighL', -0.35 * h); P.r('shinL', 0.35 * h); P.r('thighR', 0.3 * h);
  },
};

// ---------------------------------------------------------------- dragon
export const dragon = {
  skeleton() {
    const s = new Skeleton().bone('body', null, 0, 2.3, 0); [[2.75, 1.7], [3.35, 2.5], [3.95, 3.15], [4.4, 3.85]].forEach(([y, z], i) => s.bone('n' + i, i ? 'n' + (i - 1) : 'body', 0, y, z)); s.bone('dhead', 'n3', 0, 4.5, 4.35).bone('jaw', 'dhead', 0, 4.38, 4.55);
    [[2.3, -1.9], [2.05, -3.2], [1.75, -4.6], [1.45, -6.0], [1.2, -7.4]].forEach(([y, z], i) => s.bone('t' + i, i ? 't' + (i - 1) : 'body', 0, y, z));
    for (const [n, x] of [['R', -1], ['L', 1]]) s.bone('w1' + n, 'body', x * 0.75, 3.0, 0.9).bone('w2' + n, 'w1' + n, x * 3.6, 3.45, 1.35).bone('w3' + n, 'w2' + n, x * 6.6, 3.3, 1.9).bone('f2' + n, 'w3' + n, x * 6.6, 3.3, 1.9).bone('f3' + n, 'w3' + n, x * 6.6, 3.3, 1.9).bone('legF' + n, 'body', x * 0.85, 2.15, 1.0).bone('legF' + n + '2', 'legF' + n, x * 1.15, 1.05, 0.75).bone('legH' + n, 'body', x * 0.85, 2.1, -1.2).bone('legH' + n + '2', 'legH' + n, x * 1.2, 1.1, -0.85);
    return s;
  },
  build(k) {
    const A = '#3b3d44', D = '#24262c', BL = '#b98b4f', H = '#d9ceb4', o = { rough: 0.5, metal: 0.15 };
    const ring = (y, z, r, b) => ({ p: [0, y, z], r: [r, r * 1.06], b });
    k.tube([ring(1.08, -9.0, 0.03, 't4'), ring(1.15, -8.0, 0.12, 't4'), ring(1.25, -7.0, 0.2, 't3'), ring(1.45, -5.9, 0.29, 't3'), ring(1.65, -4.9, 0.38, 't2'), ring(1.85, -4.0, 0.48, 't1'), ring(2.05, -3.1, 0.6, 't1'), ring(2.2, -2.2, 0.8, 't0'), ring(2.25, -1.3, 1.02, 'body'), ring(2.3, -0.3, 1.1, 'body'), ring(2.4, 0.7, 1.1, 'body'), ring(2.58, 1.4, 0.86, 'body'), ring(2.85, 1.95, 0.62, 'n0'), ring(3.35, 2.55, 0.47, 'n1'), ring(3.9, 3.15, 0.4, 'n2'), ring(4.3, 3.75, 0.36, 'n3'), ring(4.48, 4.2, 0.36, 'dhead')], { c: A, back: D, belly: BL, seg: 13, keep: true, ...o });
    // skull, snout, jaw, horns
    k.tube([{ p: [0, 4.55, 4.0], r: [0.34, 0.33] }, { p: [0, 4.6, 4.4], r: [0.44, 0.36] }, { p: [0, 4.5, 4.9], r: [0.31, 0.24] }, { p: [0, 4.42, 5.45], r: [0.23, 0.17] }, { p: [0, 4.4, 5.7], r: [0.15, 0.11] }], { b: 'dhead', c: A, back: D, seg: 10, ...o }); k.tube([{ p: [0, 4.3, 4.45], r: [0.3, 0.12] }, { p: [0, 4.22, 5.0], r: [0.21, 0.09] }, { p: [0, 4.24, 5.55], r: [0.13, 0.06] }], { b: 'jaw', c: D, seg: 8, ...o }); k.ball('jaw', [0, 4.3, 4.95], [0.15, 0.05, 0.42], '#d1502b', { seg: 6, max: 0, glow: 0.4 });
    for (const x of [-1, 1]) {
      k.tube([{ p: [x * 0.24, 4.82, 4.25], r: 0.11 }, { p: [x * 0.42, 5.12, 3.75], r: 0.085 }, { p: [x * 0.5, 5.2, 3.15], r: 0.05 }, { p: [x * 0.42, 5.4, 2.7], r: 0.006 }], { b: 'dhead', c: H, seg: 7, rough: 0.4 }); k.limb('dhead', [x * 0.4, 4.5, 4.2], [x * 0.68, 4.45, 3.65], 0.07, 0.006, H, { seg: 5, max: 1 }); k.ball('dhead', [x * 0.33, 4.68, 4.72], [0.05, 0.07, 0.09], '#ffb02e', { seg: 7, glow: 2.4, max: 1 }); k.box('dhead', [x * 0.3, 4.78, 4.72], [0.12, 0.06, 0.34], D, { rot: [0.15, x * 0.25, 0], max: 1 }); k.ball('dhead', [x * 0.09, 4.52, 5.68], [0.04, 0.035, 0.05], '#0c0c0e', { seg: 5, max: 0 });
      for (let i = 0; i < 5; i++) { k.limb('dhead', [x * (0.24 - i * 0.025), 4.33, 4.9 + i * 0.17], [x * (0.235 - i * 0.025), 4.18, 4.91 + i * 0.17], 0.03, 0.003, H, { seg: 4, max: 0 }); k.limb('jaw', [x * (0.18 - i * 0.018), 4.28, 4.95 + i * 0.13], [x * (0.18 - i * 0.018), 4.4, 4.96 + i * 0.13], 0.022, 0.002, H, { seg: 4, max: 0 }); }
    }
    // dorsal spikes and tail blade
    const sp = [[3.72, 2.35, 'n1', 0.32], [4.25, 2.95, 'n2', 0.32], [4.66, 3.55, 'n3', 0.3], [3.45, 1.65, 'n0', 0.36], [3.5, 0.8, 'body', 0.45], [3.45, 0.05, 'body', 0.48], [3.38, -0.75, 'body', 0.46], [3.15, -1.55, 'body', 0.42], [2.82, -2.4, 't0', 0.38], [2.52, -3.2, 't1', 0.34], [2.26, -4.0, 't1', 0.3], [1.98, -4.9, 't2', 0.26], [1.72, -5.8, 't3', 0.22], [1.45, -6.8, 't3', 0.18]];
    for (const [y, z, b, h] of sp) k.tube([{ p: [0, y - 0.16, z], r: [0.05, 0.19] }, { p: [0, y + h, z - 0.3], r: 0.006 }], { b, c: '#c9c9c9', team: 0.8, seg: 5, max: h > 0.4 ? 2 : 1, up: [0, 0, 1] }); k.sheet([[-0.45, 0, 0.45].map((x) => ({ p: [x, 1.1, -8.7 + Math.abs(x) * 0.4], b: 't4' })), [-0.1, 0, 0.1].map((x) => ({ p: [x, 1.05, -9.7], b: 't4' }))], '#c9c9c9', { team: 0.8 });
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      for (const [f, z0, z1, ky] of [['F', 1.0, 0.75, 1.05], ['H', -1.2, -0.85, 1.1]]) { const r = f === 'H' ? 1.15 : 0.9; k.tube([{ p: [x * 0.7, 2.35, z0], r: [0.4 * r, 0.5 * r] }, { p: [x * 1.0, 1.65, (z0 + z1) / 2], r: 0.33 * r }, { p: [x * 1.18, ky, z1], r: 0.21 * r }], { b: 'leg' + f + n, c: A, seg: 9, ...o }); k.tube([{ p: [x * 1.18, ky + 0.05, z1], r: 0.21 * r }, { p: [x * 1.2, 0.5, z1 + (f === 'H' ? -0.35 : 0.1)], r: 0.14 * r }, { p: [x * 1.2, 0.15, z1 + (f === 'H' ? -0.05 : 0.25)], r: 0.17 * r }], { b: 'leg' + f + n + '2', c: D, seg: 8, ...o }); for (let i = -1; i <= 1; i++) { const zz = z1 + (f === 'H' ? 0 : 0.3); k.limb('leg' + f + n + '2', [x * 1.2 + i * 0.1, 0.14, zz], [x * 1.2 + i * 0.24, 0.1, zz + 0.38], 0.1, 0.07, D, { seg: 5, max: 1 }); k.limb('leg' + f + n + '2', [x * 1.2 + i * 0.24, 0.11, zz + 0.38], [x * 1.2 + i * 0.28, 0.01, zz + 0.6], 0.06, 0.004, H, { seg: 4, max: 1 }); } }
      // wing: arm bones, three fingers, membrane panels between them
      const P0 = [x * 0.75, 3.0, 0.9], P1 = [x * 3.6, 3.45, 1.35], P2 = [x * 6.6, 3.3, 1.9], F1 = [x * 11.2, 3.0, -0.2], F2 = [x * 9.4, 3.0, -3.4], F3 = [x * 6.6, 2.95, -4.2], BT = [x * 0.85, 2.75, -2.4], EL = [x * 3.7, 2.9, -3.7];
      k.limb('w1' + n, P0, P1, 0.27, 0.17, A, { seg: 8, bulge: 1.05, ...o }); k.limb('w2' + n, P1, P2, 0.17, 0.12, A, { seg: 8, ...o }); k.limb('w3' + n, P2, F1, 0.1, 0.02, D, { seg: 6 }); k.limb('f2' + n, P2, F2, 0.08, 0.02, D, { seg: 5 }); k.limb('f3' + n, P2, F3, 0.08, 0.02, D, { seg: 5 }); k.limb('w2' + n, P2, [x * 6.8, 3.75, 2.4], 0.09, 0.005, H, { seg: 5, max: 1 }); k.ball('w1' + n, P1, 0.19, D, { seg: 7, max: 1, ...o });
      const nr = k.detail === 0 ? 6 : 3, panel = (A0, A1, bA, B0, B1, bB, sag) => { const rows = []; for (let j = 0; j <= nr; j++) { const v = j / nr, r = []; for (let i = 0; i <= 5; i++) { const u = i / 5, p = mix(mix(A0, A1, u), mix(B0, B1, u), v), q = S(v * Math.PI) * u; p[1] -= q * sag * 0.35; p[2] += q * sag; r.push({ p, b: v < 0.5 ? bA : bB }); } rows.push(r); } k.sheet(rows, (v, u) => (u > 0.92 ? '#8f8f8f' : u < 0.35 ? '#a8a8a8' : '#d2d2d2'), { team: 0.92, rough: 0.7 }); };
      panel(P2, F1, 'w3' + n, P2, F2, 'f2' + n, 0.75); panel(P2, F2, 'f2' + n, P2, F3, 'f3' + n, 0.7); panel(P2, F3, 'f3' + n, P1, EL, 'w2' + n, 0.6); panel(P1, EL, 'w1' + n, P0, BT, 'body', 0.35);
    }
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a), both = (f) => { f('R', -1); f('L', 1); };
    const fold = (k) => both((n, x) => { P.r('w1' + n, 0, x * 0.85 * k, x * 0.95 * k); P.r('w2' + n, 0, x * -2.1 * k, 0); P.r('w3' + n, 0, x * 2.2 * k, 0); P.r('f2' + n, 0, x * -0.5 * k, 0); P.r('f3' + n, 0, x * -0.95 * k, 0); });
    const flap = (amp, ph = 0) => both((n, x) => { P.r('w1' + n, 0, 0, x * (S(a + ph) * amp + 0.12)); P.r('w2' + n, 0, x * 0.12 * C(a + ph), x * S(a + ph - 0.9) * amp * 0.55); P.r('w3' + n, 0, x * 0.1, x * S(a + ph - 1.6) * amp * 0.6); });
    const tuck = () => { both((n) => { P.r('legF' + n, 1.0); P.r('legF' + n + '2', 0.7); P.r('legH' + n, 1.1); P.r('legH' + n + '2', 0.5); }); };
    const tail = (k, w = 1) => { for (let i = 0; i < 5; i++) P.r('t' + i, 0, S(a * w - i * 0.7) * k); };
    if (clip === CLIP.FLY) { P.m('body', 0, -S(a + 0.3) * 0.32, 0); flap(0.62); tuck(); tail(0.07); for (let i = 0; i < 4; i++) P.r('n' + i, 0.13 + S(a - i * 0.5) * 0.03); P.r('dhead', -0.35); return; }
    if (clip === CLIP.TAUNT) { flap(0.22); tuck(); tail(0.05); for (let i = 0; i < 4; i++) P.r('n' + i, 0.2); P.r('dhead', -0.15); P.r('jaw', 0.62); return; } // fire run glide
    if (clip === CLIP.DIE) { const k = seg(t, 0.05, 0.8); P.m('body', 0, -1.25 * k, 0); P.r('body', 0, 0, 0.42 * k); for (let i = 0; i < 4; i++) P.r('n' + i, 0.34 * k, 0.12 * k); P.r('jaw', 0.5 * k); both((n, x) => { P.r('w1' + n, 0, x * 0.35 * k, x * (0.55 * (1 - k) - 0.12 * k)); P.r('w2' + n, 0, x * -0.6 * k); P.r('legF' + n, -0.9 * k); P.r('legF' + n + '2', 0.4 * k); P.r('legH' + n, 0.9 * k); }); tail(0.05); return; }
    if (clip === CLIP.AIR) { flap(0.9, 1); P.r('body', 0.3); tuck(); P.r('jaw', 0.5); return; }
    if (clip === CLIP.ATTACK) { const w = bump(t, 0, 0.3, 0.47), h = bump(t, 0.34, 0.5, 0.95); fold(1 - 0.45 * (w + h)); for (let i = 0; i < 4; i++) P.r('n' + i, -0.24 * w + 0.34 * h); P.r('dhead', 0.25 * w - 0.45 * h); P.r('jaw', 0.8 * w); P.r('body', -0.1 * w + 0.1 * h); P.r('legFR', -0.7 * h); tail(0.1); return; }
    if (clip === CLIP.SPECIAL) { const k = bump(t, 0, 0.25, 0.75) + 0; const m = seg(t, 0, 0.25) * (1 - seg(t, 0.88, 1)); fold(1 - 0.6 * m); for (let i = 0; i < 4; i++) P.r('n' + i, 0.2 * m, S(t * TAU * 1.5) * 0.1 * m); P.r('dhead', -0.35 * m); P.r('jaw', 0.7 * m); P.r('body', -0.08 * k); tail(0.08); return; }
    fold(1); tail(0.11);
    if (clip === CLIP.IDLE || clip === CLIP.RISE) { P.m('body', 0, s * 0.04, 0); for (let i = 0; i < 4; i++) P.r('n' + i, s * 0.02, S(a - i * 0.4) * 0.06); return; }
    gait(P, t, WALK4, 0.42, 0.6); P.m('body', 0, Math.abs(S(a * 2)) * 0.06, 0); P.r('body', 0, s * 0.05, s * 0.03); for (let i = 0; i < 4; i++) P.r('n' + i, 0.02, -s * 0.05);
  },
};
void humanAir; void legs;
