import { MAT, Skeleton } from '../modelkit.js';
import { CLIP } from '../../shared/units.js';
import { arm, bump, humanAir, humanBody, humanBones, humanCommon, legs, seg, skirt } from './human.js';
import { BR, DARK_LEATHER, DARK_STEEL, GOLD, LEATHER, M, STEEL, WOOD } from './soldiers.js';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ss = (t) => t * t * (3 - 2 * t);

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
    const H = '#6d4126', D = '#27180f', back = '#58321b', belly = '#8c5d3c', coat = { mat: MAT.FUR, rough: 0.52 };
    // Sculpted muscular warhorse torso with broad chest, withers & rounded croup
    k.tube([
      { p: [0, 1.37, -1.04], r: [0.11, 0.13], b: 'body' },
      { p: [0, 1.35, -0.82], r: [0.29, 0.3], b: 'body' },
      { p: [0, 1.29, -0.46], r: [0.33, 0.34], b: 'body' },
      { p: [0, 1.24, -0.04], r: [0.31, 0.33], b: 'body' },
      { p: [0, 1.26, 0.42], r: [0.3, 0.35], b: 'body' },
      { p: [0, 1.33, 0.72], r: [0.22, 0.28], b: 'body' },
      { p: [0, 1.37, 0.85], r: [0.13, 0.17], b: 'body' },
    ], { c: H, back, belly, seg: 14, ...coat });
    // Muscular arched neck with smooth 2-bone transitions
    k.tube([
      { p: [0, 1.35, 0.58], r: [0.2, 0.29], b: 'body' },
      { p: [0, 1.62, 0.8], r: [0.14, 0.22], b: 'neck' },
      { p: [0, 1.88, 0.98], r: [0.105, 0.16], b: 'neck2' },
      { p: [0, 2.07, 1.09], r: [0.09, 0.12], b: 'hhead' },
    ], { c: H, back: D, seg: 11, up: [0, 0, 1], ...coat });
    // Sculpted horse head, muzzle, steel chanfron face armor, leather bridle & brass bit rings
    k.tube([
      { p: [0, 2.11, 0.98], r: [0.075, 0.095] },
      { p: [0, 2.08, 1.15], r: [0.098, 0.12] },
      { p: [0, 1.94, 1.37], r: [0.068, 0.08] },
      { p: [0, 1.8, 1.56], r: [0.062, 0.062], c: '#482a18', mat: MAT.LEATHER, rough: 0.45 },
    ], { b: 'hhead', c: H, seg: 11, ...coat });
    // Steel chanfron (face armor) with central brass keel ridge
    k.tube([
      { p: [0, 2.15, 1.17], r: [0.068, 0.025] },
      { p: [0, 2.03, 1.35], r: [0.056, 0.02] },
      { p: [0, 1.9, 1.49], r: [0.038, 0.015] },
    ], { b: 'hhead', c: STEEL, ...M, seg: 8, max: 1 });
    k.box('hhead', [0, 2.04, 1.35], [0.016, 0.014, 0.34], GOLD, { ...BR, rot: [0.64, 0, 0], max: 0 });
    // Leather bridle noseband, cheek straps & brass bit rings
    k.torus('hhead', [0, 1.855, 1.48], [0.066, 0.068], 0.008, DARK_LEATHER, { mat: MAT.LEATHER, rot: [0.92, 0, 0], seg: 10, tseg: 4, max: 0 });
    for (const x of [-1, 1]) {
      k.limb('hhead', [x * 0.055, 2.17, 1.04], [x * 0.072, 2.32, 1.05], 0.032, 0.005, H, { seg: 6, ...coat, max: 1 });
      k.ball('hhead', [x * 0.086, 2.065, 1.2], [0.015, 0.02, 0.024], '#100a06', { seg: 6, mat: MAT.CHITIN, rough: 0.12, max: 0 });
      k.ball('hhead', [x * 0.042, 1.83, 1.545], [0.012, 0.016, 0.014], '#180f0a', { seg: 5, max: 0 });
      k.torus('hhead', [x * 0.07, 1.835, 1.46], 0.018, 0.005, GOLD, { ...BR, rot: [0, 0, Math.PI / 2], seg: 8, tseg: 4, max: 0 });
    }
    // Layered flowing mane locks & full sweeping tail
    for (let i = 0; i < 11; i++) {
      const q = i / 10, b = q < 0.35 ? 'neck' : q < 0.75 ? 'neck2' : 'hhead';
      const p0 = mix([0, 1.66, 0.56], [0, 2.2, 0.99], q);
      k.tube([
        { p: p0, r: [0.028, 0.055] },
        { p: [p0[0] + (i % 2 ? 0.025 : -0.025), p0[1] + 0.07, p0[2] - 0.08], r: [0.022, 0.045] },
        { p: [p0[0] + (i % 2 ? 0.04 : -0.04), p0[1] + 0.01, p0[2] - 0.14], r: 0.006 },
      ], { b, c: D, mat: MAT.FUR, rough: 0.92, seg: 6, max: 1 });
    }
    k.tube([
      { p: [0, 1.46, -0.97], r: 0.048, b: 'tail' },
      { p: [0, 1.34, -1.16], r: 0.082, b: 'tail' },
      { p: [0, 0.96, -1.22], r: 0.088, b: 'tail2' },
      { p: [0, 0.56, -1.17], r: 0.015, b: 'tail2' },
    ], { c: D, mat: MAT.FUR, seg: 9, rough: 0.92, profile: (a) => 1 + Math.sin(a * 6) * 0.1 });

    // Muscular horse legs with knees, hocks, fetlocks, pasterns & dark hooves
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.tube([
        { p: [x * 0.165, 1.26, 0.54], r: [0.11, 0.16], b: 'legF' + n },
        { p: [x * 0.17, 0.94, 0.55], r: [0.082, 0.105], b: 'legF' + n },
        { p: [x * 0.17, 0.61, 0.57], r: 0.056, b: 'legF' + n },
        { p: [x * 0.17, 0.55, 0.57], r: 0.052, b: 'legF' + n + '2' },
        { p: [x * 0.17, 0.36, 0.565], r: 0.036, c: D, b: 'legF' + n + '2' },
        { p: [x * 0.17, 0.15, 0.56], r: 0.044, c: D, b: 'legF' + n + '2' },
        { p: [x * 0.17, 0.08, 0.605], r: 0.058, c: '#19130e', mat: MAT.CHITIN, rough: 0.35, b: 'legF' + n + '2' },
        { p: [x * 0.17, 0.0, 0.625], r: 0.07, c: '#16110d', mat: MAT.CHITIN, rough: 0.32, b: 'legF' + n + '2' },
      ], { c: H, seg: 9, ...coat });
      k.tube([
        { p: [x * 0.175, 1.38, -0.68], r: [0.13, 0.22], b: 'legH' + n },
        { p: [x * 0.18, 0.98, -0.68], r: [0.105, 0.16], b: 'legH' + n },
        { p: [x * 0.18, 0.63, -0.84], r: 0.06, b: 'legH' + n },
        { p: [x * 0.18, 0.56, -0.84], r: 0.052, b: 'legH' + n + '2' },
        { p: [x * 0.18, 0.36, -0.79], r: 0.036, c: D, b: 'legH' + n + '2' },
        { p: [x * 0.18, 0.14, -0.76], r: 0.044, c: D, b: 'legH' + n + '2' },
        { p: [x * 0.18, 0.0, -0.71], r: 0.07, c: '#16110d', mat: MAT.CHITIN, rough: 0.32, b: 'legH' + n + '2' },
      ], { c: H, seg: 9, ...coat });
      // Leather reins
      k.tube([
        { p: [x * 0.07, 1.84, 1.44], r: 0.008, b: 'hhead' },
        { p: [x * 0.13, 1.76, 0.85], r: 0.008, b: 'neck2' },
        { p: [x * 0.15, 1.73, 0.25], r: 0.008, b: 'body' },
      ], { c: DARK_LEATHER, mat: MAT.LEATHER, seg: 5, max: 0 });
      // Draped heraldic caparison flank with gold brocade hem & natural ripples
      const rows = [];
      for (let j = 0; j < 5; j++) {
        const r = [], v = j / 4;
        for (let i = 0; i < 7; i++) {
          const z = -0.96 + i * 0.25;
          r.push({ p: [x * (0.21 + v * 0.165 + (j === 4 ? S(i * 1.9) * 0.018 : 0)), 1.57 - v * 0.56 - (j === 4 ? (i % 2) * 0.035 : 0), z], b: 'body' });
        }
        rows.push(r);
      }
      k.sheet(rows, (v) => (v > 0.88 ? GOLD : '#d8d8d8'), { team: 1, mat: MAT.CLOTH, rough: 0.9, thick: 0.014, subdiv: 1 });
    }
    // Caparison spine cloth + sculpted leather war saddle (high cantle, pommel & stirrup straps)
    k.sheet([-0.96, -0.66, -0.36, -0.06, 0.24, 0.54].map((z) => [-0.22, 0, 0.22].map((x) => ({ p: [x, x ? 1.57 : 1.62, z], b: 'body' }))), '#d8d8d8', { team: 1, mat: MAT.CLOTH, rough: 0.9, subdiv: 1 });
    k.tube([
      { p: [0, 1.69, -0.37], r: [0.19, 0.11] },
      { p: [0, 1.6, -0.1], r: [0.19, 0.055] },
      { p: [0, 1.68, 0.16], r: [0.15, 0.1] },
    ], { b: 'body', c: LEATHER, mat: MAT.LEATHER, rough: 0.58, seg: 10, max: 1 });
    // Breastplate leather strap with brass medallion on horse chest
    k.torus('body', [0, 1.32, 0.52], [0.31, 0.26], 0.018, DARK_LEATHER, { mat: MAT.LEATHER, rot: [0.35, 0, 0], seg: 12, tseg: 5, max: 0 });
    k.ball('body', [0, 1.24, 0.84], [0.055, 0.055, 0.025], GOLD, { ...BR, seg: 8, max: 0 });

    // ---- Armored Knight / Cataphract Rider ----
    const oy = 0.76, oz = -0.08;
    humanBody(k, { oy, oz, torso: '#9fa6b0', torsoMat: MAT.STEEL, sleeve: '#cfcfcf', sleeveTeam: 0.92, fore: STEEL, foreMat: MAT.STEEL, legs: '#74634e', shoe: '#372317', glove: '#8e96a2' });
    // Sculpted steel cuirass with waist fauld, central keel & brass trim
    k.tube([
      { p: [0, 0.86 + oy, oz], r: [0.195, 0.152], b: 'hips' },
      { p: [0, 1.02 + oy, oz], r: [0.168, 0.128], b: 'hips' },
      { p: [0, 1.3 + oy, oz + 0.012], r: [0.21, 0.148], b: 'torso' },
      { p: [0, 1.46 + oy, oz], r: [0.175, 0.115], b: 'torso' },
    ], { c: '#aeb5bf', seg: 14, capA: false, capB: false, ...M, rough: 0.34, max: 1 });
    k.box('torso', [0, 1.26 + oy, oz + 0.155], [0.024, 0.34, 0.018], GOLD, { ...BR, max: 0 });
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.ball('arm' + n, [x * 0.215, 1.42 + oy, oz], [0.1, 0.085, 0.105], STEEL, { seg: 10, to: 0.6, ...M, max: 1 });
      k.torus('arm' + n, [x * 0.215, 1.38 + oy, oz], 0.095, 0.009, GOLD, { ...BR, seg: 10, tseg: 4, max: 0 });
    }
    // Sculpted knight helmet with nasal guard, cheek plates, brass crown ring & flowing horsehair plume
    k.ball('head', [0, 1.7 + oy, oz + 0.005], [0.11, 0.118, 0.125], STEEL, { seg: 14, to: 0.6, ...M });
    k.torus('head', [0, 1.69 + oy, oz + 0.005], [0.112, 0.127], 0.01, GOLD, { ...BR, seg: 12, tseg: 4, max: 0 });
    k.box('head', [0, 1.68 + oy, oz + 0.128], [0.022, 0.095, 0.014], STEEL, { ...M, max: 0 });
    k.limb('head', [0, 1.81 + oy, oz], [0, 1.92 + oy, oz - 0.02], 0.022, 0.014, GOLD, { ...BR, seg: 6, max: 1 });
    k.tube([
      { p: [0, 1.9 + oy, oz], r: 0.032 },
      { p: [0, 1.99 + oy, oz - 0.14], r: 0.06 },
      { p: [0, 1.82 + oy, oz - 0.32], r: 0.042 },
      { p: [0, 1.58 + oy, oz - 0.39], r: 0.008 },
    ], { b: 'head', c: '#e4e4e4', team: 1, mat: MAT.FUR, seg: 8, rough: 0.94 });
    // Billowing subdivided heraldic cloak with solid thickness & fold pleats
    {
      const rows = [];
      for (let j = 0; j < 6; j++) {
        const r = [], v = j / 5;
        for (let i = 0; i < 6; i++) {
          const u = i / 5 * 2 - 1;
          r.push({ p: [u * (0.175 + v * 0.22), 1.44 + oy - v * 0.82, oz - 0.13 - C(u * 1.3) * 0.055 - v * 0.14 + S(u * 6) * 0.028 * v], b: 'cape' });
        }
        rows.push(r);
      }
      k.sheet(rows, (v) => (v > 0.92 ? GOLD : '#d2d2d2'), { team: 1, mat: MAT.CLOTH, rough: 0.92, thick: 0.012, subdiv: 1 });
    }
    // Fluted war lance with conical steel vamplate handguard, diamond-section steel spearhead & forked silk pennon
    const hx = -0.257, hy = 0.87 + oy, hz = oz + 0.02;
    k.tube([{ p: [hx, hy, hz - 1.15], r: 0.022 }, { p: [hx, hy, hz + 0.25], r: 0.024 }, { p: [hx, hy, hz + 1.68], r: 0.017 }], { b: 'handR', c: WOOD, mat: MAT.WOOD, rough: 0.72, seg: 8 });
    k.tube([{ p: [hx, hy, hz + 0.14], r: 0.088 }, { p: [hx, hy, hz + 0.34], r: 0.026 }], { b: 'handR', c: STEEL, ...M, seg: 10, max: 0 });
    k.blade('handR', [hx, hy, hz + 1.66], 0.44, 0.068, 0.046, 0.022, '#e2e7ee', { ...M, rough: 0.18, tip: 0.28 });
    k.sheet([
      [{ p: [hx, hy + 0.02, hz + 1.64], b: 'handR' }, { p: [hx, hy + 0.02, hz + 1.35], b: 'handR' }, { p: [hx, hy + 0.02, hz + 1.05], b: 'handR' }],
      [{ p: [hx, hy + 0.23, hz + 1.6], b: 'handR' }, { p: [hx, hy + 0.16, hz + 1.3], b: 'handR' }, { p: [hx, hy + 0.1, hz + 1.0], b: 'handR' }],
    ], '#e0e0e0', { team: 1, mat: MAT.CLOTH, rough: 0.88, subdiv: 1 });
    // Sculpted cavalry round buckler shield with iron rim & gold umbo
    k.ball('shield', [0.36, 1.02 + oy, oz + 0.05], [0.045, 0.31, 0.31], '#b8b8b8', { team: 1, mat: MAT.LEATHER, seg: 14, rough: 0.56 });
    k.torus('shield', [0.36, 1.02 + oy, oz + 0.05], 0.308, 0.016, GOLD, { ...BR, rot: [0, 0, Math.PI / 2], seg: 14, tseg: 5, max: 1 });
    k.ball('shield', [0.405, 1.02 + oy, oz + 0.05], [0.05, 0.082, 0.082], GOLD, { ...BR, seg: 9, max: 1 });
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
    P.r('hips', 0.18); P.r('torso', 0.28); P.r('head', -0.3); P.r('cape', 0.95 + S(a * 2) * 0.12); arm(P, 'R', 0.05, 0.16, -1.12); P.r('handR', 0.85);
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
    const G = '#756f69', D = '#605a55', B = '#8a827a', hide = { mat: MAT.LEATHER, rough: 0.88 };
    // Massive wrinkled elephant torso with broad barrel belly & sloping shoulders
    k.tube([
      { p: [0, 2.34, -2.04], r: [0.3, 0.36], b: 'body' },
      { p: [0, 2.3, -1.72], r: [0.76, 0.86], b: 'body' },
      { p: [0, 2.2, -1.06], r: [1.02, 1.08], b: 'body' },
      { p: [0, 2.12, -0.18], r: [1.1, 1.14], b: 'body' },
      { p: [0, 2.22, 0.72], r: [1.0, 1.1], b: 'body' },
      { p: [0, 2.42, 1.32], r: [0.74, 0.9], b: 'body' },
      { p: [0, 2.66, 1.74], r: [0.52, 0.64], b: 'ehead' },
    ], { c: G, back: D, belly: B, seg: 16, wrinkle: 7, wrinkleAmp: 0.022, ...hide });

    // Sculpted double-domed cranium, brow ridges, cheekbones & deeply wrinkled articulated trunk
    k.ball('ehead', [0, 2.95, 1.92], [0.52, 0.6, 0.58], G, { seg: 14, ...hide });
    for (const x of [-1, 1]) {
      k.ball('ehead', [x * 0.21, 3.31, 1.86], [0.28, 0.27, 0.33], D, { seg: 10, max: 1, ...hide });
      k.ball('ehead', [x * 0.42, 2.94, 2.18], [0.12, 0.08, 0.14], D, { seg: 7, max: 0, ...hide }); // brow ridge
    }
    k.tube([
      { p: [0, 2.74, 2.2], r: [0.35, 0.37], b: 'ehead' },
      { p: [0, 2.42, 2.48], r: [0.255, 0.26], b: 'tr0' },
      { p: [0, 1.95, 2.6], r: 0.195, b: 'tr1' },
      { p: [0, 1.45, 2.63], r: 0.155, b: 'tr2' },
      { p: [0, 0.98, 2.59], r: 0.122, b: 'tr3' },
      { p: [0, 0.55, 2.57], r: 0.095, b: 'tr4' },
      { p: [0, 0.28, 2.66], r: 0.082, b: 'tr4' },
    ], { c: G, belly: B, seg: 12, keep: true, wrinkle: 14, wrinkleAmp: 0.055, ...hide });
    // Prehensile twin-lobe trunk tip & lower lip/jaw
    k.ball('ehead', [0, 2.4, 2.1], [0.2, 0.16, 0.3], B, { seg: 8, max: 1, ...hide });
    k.limb('tr4', [0, 0.28, 2.69], [0, 0.21, 2.77], 0.036, 0.012, D, { seg: 6, max: 0, ...hide });

    // Proper conforming ceremonial forehead shaffron armor & brass boss (fixes original sideways crown hoop!)
    k.sheet([
      [-0.22, 0, 0.22].map((x) => ({ p: [x, 3.48, 2.02 - Math.abs(x) * 0.3], b: 'ehead' })),
      [-0.28, 0, 0.28].map((x) => ({ p: [x, 3.22, 2.42 - Math.abs(x) * 0.38], b: 'ehead' })),
      [-0.18, 0, 0.18].map((x) => ({ p: [x, 2.94, 2.54 - Math.abs(x) * 0.35], b: 'ehead' })),
      [-0.06, 0, 0.06].map((x) => ({ p: [x, 2.68, 2.56 - Math.abs(x) * 0.2], b: 'ehead' })),
    ], (v, u) => (v > 0.85 || u < 0.08 || u > 0.92 ? GOLD : '#d6d6d6'), { team: 1, mat: MAT.CLOTH, rough: 0.72, thick: 0.025, rimCol: GOLD, max: 1 });
    k.ball('ehead', [0, 3.16, 2.48], [0.11, 0.11, 0.05], GOLD, { ...BR, seg: 9, max: 0 });
    k.ball('ehead', [0, 3.16, 2.52], 0.042, '#ff3528', { seg: 7, rough: 0.15, mat: MAT.CHITIN, max: 0 });
    // Belly girth strap tucked underneath the saddle cloth (does not cut across blue caparison!)
    k.torus('body', [0, 2.04, -0.18], [1.05, 1.07], 0.042, DARK_LEATHER, { mat: MAT.LEATHER, rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 5, max: 0 });
    k.torus('body', [0, 2.16, 0.85], [0.94, 1.02], 0.038, DARK_LEATHER, { mat: MAT.LEATHER, rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 5, max: 0 });

    for (const [n, x] of [['R', -1], ['L', 1]]) {
      // Long curved ivory war tusks with ornate forged brass bands & wicked steel tusk-blades
      k.tube([
        { p: [x * 0.26, 2.52, 2.2], r: 0.11 },
        { p: [x * 0.36, 2.2, 2.62], r: 0.094 },
        { p: [x * 0.4, 2.06, 3.06], r: 0.068 },
        { p: [x * 0.34, 2.2, 3.48], r: 0.018 },
      ], { b: 'ehead', c: '#f2e8d2', mat: MAT.CHITIN, seg: 10, rough: 0.32 });
      k.tube([{ p: [x * 0.39, 2.11, 2.86], r: 0.09 }, { p: [x * 0.4, 2.07, 3.04], r: 0.084 }], { b: 'ehead', c: GOLD, ...BR, seg: 10, max: 1 });
      k.blade('ehead', [x * 0.36, 2.16, 3.32], 0.38, 0.065, 0.042, 0.025, '#dfe5ec', { ...M, rot: [-0.36, x * -0.15, 0], tip: 0.25, max: 0 });

      // Expressive glossy dark eyes beneath wrinkled brow
      k.ball('ehead', [x * 0.45, 2.88, 2.24], [0.036, 0.048, 0.048], '#17100b', { seg: 7, mat: MAT.CHITIN, rough: 0.15, max: 0 });

      // Thick organically contoured ears (curved thick cartilaginous shell, NOT flat paper triangles!)
      const rows = [];
      for (let j = 0; j < 5; j++) {
        const r = [], q = j / 4;
        for (let i = 0; i < 8; i++) {
          const a = -0.95 + i / 7 * 2.45;
          const rimFold = Math.sin(q * Math.PI) * 0.12;
          r.push({ p: [x * (0.47 + q * C(a) * 0.38 + q * 0.44), 2.98 + S(a) * q * 0.76 - q * 0.26, 1.78 - q * 0.44 - rimFold + S(i * 1.4) * 0.045 * q], b: 'ear' + n });
        }
        rows.push(r);
      }
      k.sheet(rows, (v) => (v < 0.45 ? G : '#887871'), { ...hide, thick: 0.055, subdiv: 1 });

      // Massive pillar legs with smooth knee joints, wrinkled ankle folds & 4 sculpted toenails
      for (const [f, z, zz] of [['F', 1.0, 1.02], ['H', -1.15, -1.12]]) {
        k.tube([
          { p: [x * 0.5, 2.22, z], r: [0.42, 0.52], b: 'leg' + f + n },
          { p: [x * 0.52, 1.5, z], r: [0.34, 0.38], b: 'leg' + f + n },
          { p: [x * 0.52, 0.96, zz], r: 0.28, b: 'leg' + f + n },
          { p: [x * 0.52, 0.88, zz], r: 0.278, c: D, b: 'leg' + f + n + '2' },
          { p: [x * 0.52, 0.48, zz], r: 0.248, c: D, b: 'leg' + f + n + '2' },
          { p: [x * 0.52, 0.14, zz + 0.02], r: 0.285, c: D, b: 'leg' + f + n + '2' },
          { p: [x * 0.52, 0, zz + 0.03], r: 0.31, c: D, b: 'leg' + f + n + '2' },
        ], { c: G, seg: 12, wrinkle: 8, wrinkleAmp: 0.032, ...hide });
        for (let i = -1.5; i <= 1.5; i += 1) {
          k.ball('leg' + f + n + '2', [x * 0.52 + i * 0.1, 0.08, zz + 0.3 - Math.abs(i) * 0.035], [0.058, 0.062, 0.04], '#d7ccb4', { seg: 6, mat: MAT.CHITIN, rough: 0.45, max: 0 });
        }
      }

      // Rich gold-fringed battle blanket drape with natural solid thickness
      const d = [];
      for (let j = 0; j < 5; j++) {
        const r = [];
        for (let i = 0; i < 7; i++) {
          r.push({ p: [x * [0.64, 0.96, 1.12, 1.14, 1.11][j], [3.08, 2.82, 2.38, 1.92, 1.58 - (i % 2) * 0.08][j], -1.2 + i * 0.38], b: 'body' });
        }
        d.push(r);
      }
      k.sheet(d, (v, u) => (v > 0.88 || u < 0.03 || u > 0.97 ? GOLD : '#d5d5d5'), { team: 0.95, mat: MAT.CLOTH, rough: 0.9, thick: 0.03, rimCol: GOLD, subdiv: 1 });

      // Ornate carved timber war howdah: crenellated side walls, beveled corner posts, embossed flank shields
      k.box('body', [x * 0.69, 3.55, -0.1], [0.08, 0.62, 1.64], WOOD, { mat: MAT.WOOD, rough: 0.78, max: 2 });
      k.box('body', [x * 0.7, 3.88, -0.1], [0.11, 0.07, 1.72], '#593920', { mat: MAT.WOOD, max: 0 });
      for (const z of [-0.56, 0, 0.56]) {
        k.ball('body', [x * 0.76, 3.58, -0.1 + z], [0.05, 0.255, 0.255], '#c0c0c0', { team: 1, mat: MAT.LEATHER, seg: 11, max: 1 });
        k.torus('body', [x * 0.76, 3.58, -0.1 + z], 0.252, 0.014, GOLD, { ...BR, rot: [0, 0, Math.PI / 2], seg: 11, tseg: 4, max: 0 });
        k.ball('body', [x * 0.805, 3.58, -0.1 + z], [0.042, 0.072, 0.072], GOLD, { ...BR, seg: 7, max: 0 });
      }
      for (const z of [-0.88, 0.68]) {
        k.tube([{ p: [x * 0.67, 3.2, z], r: 0.042 }, { p: [x * 0.67, 4.15, z], r: 0.036 }, { p: [x * 0.67, 5.02, z], r: 0.032 }], { b: 'body', c: '#59381f', mat: MAT.WOOD, seg: 7, max: 1 });
        k.torus('body', [x * 0.67, 4.98, z], 0.045, 0.012, GOLD, { ...BR, seg: 8, tseg: 4, max: 0 });
      }
    }
    // Howdah saddle deck, front/rear walls, scalloped pavilion canopy & golden spire finial
    k.sheet([-0.64, 0, 0.64].map((x) => [0, 1, 2, 3, 4, 5].map((i) => ({ p: [x, x ? 3.08 : 3.26, -1.2 + i * 0.45], b: 'body' }))), '#d5d5d5', { team: 0.95, mat: MAT.CLOTH, rough: 0.9, subdiv: 1 });
    k.box('body', [0, 3.27, -0.1], [1.46, 0.12, 1.74], '#59381f', { mat: MAT.WOOD });
    for (const z of [-0.89, 0.69]) {
      k.box('body', [0, 3.52, z], [1.4, 0.54, 0.08], WOOD, { mat: MAT.WOOD });
      k.box('body', [0, 3.82, z], [1.46, 0.07, 0.11], '#59381f', { mat: MAT.WOOD, max: 0 });
    }
    // Draped arched canopy roof + gold trim + spire finial
    k.box('body', [0, 5.14, -0.1], [1.66, 0.36, 1.88], '#d2d2d2', { taper: 0.22, team: 1, mat: MAT.CLOTH, rough: 0.92 });
    k.box('body', [0, 4.95, -0.1], [1.7, 0.055, 1.92], GOLD, { ...BR, max: 0 });
    k.tube([{ p: [0, 5.3, -0.1], r: 0.09 }, { p: [0, 5.44, -0.1], r: 0.045 }, { p: [0, 5.64, -0.1], r: 0.008 }], { b: 'body', c: GOLD, ...BR, seg: 9, max: 0 });

    // Tail with tufted hair whisk
    k.tube([{ p: [0, 2.6, -1.98], r: 0.065 }, { p: [0, 1.95, -2.14], r: 0.04 }, { p: [0, 1.42, -2.2], r: 0.025 }], { b: 'tail', c: G, seg: 7, max: 1, ...hide });
    k.ball('tail', [0, 1.32, -2.22], [0.055, 0.17, 0.055], '#28221e', { seg: 7, mat: MAT.FUR, max: 0 });

    // Howdah warrior archer (rigid to rider bone)
    const b0 = k.b; k.b = function (n) { return b0.call(this, typeof n === 'string' && this.s.names[n] === undefined ? 'rider' : n); };
    humanBody(k, { oy: 2.45, oz: 0.12, torso: '#d4d4d4', torsoTeam: 1, torsoMat: MAT.CLOTH, sleeve: '#b08d62', legs: '#70604a' });
    k.ball('rider', [0, 4.17, 0.12], [0.114, 0.12, 0.126], STEEL, { seg: 11, to: 0.55, ...M });
    k.torus('rider', [0, 4.16, 0.12], [0.116, 0.128], 0.01, GOLD, { ...BR, seg: 10, tseg: 4, max: 0 });
    k.limb('rider', [-0.3, 3.0, 0.3], [-0.3, 5.0, 0.42], 0.018, 0.014, WOOD, { mat: MAT.WOOD, seg: 6 });
    k.blade('rider', [-0.3, 4.98, 0.42], 0.28, 0.042, 0.032, 0.016, '#e2e7ee', { ...M, rot: [-Math.PI / 2, 0, 0], max: 0 });
    k.b = b0;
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
function bugLegs(s, k, n, defs) {
  defs.forEach((d, i) => {
    for (const [q, x] of [['R', -1], ['L', 1]]) {
      const m = (p) => [p[0] * x, p[1], p[2]], a = 'l' + i + q;
      if (s) s.bone(a, 'body', ...m(d[0])).bone(a + 'b', a, ...m(d[1]));
      else {
        const mo = { seg: n.seg || 7, rough: n.rough, mat: n.mat ?? MAT.CHITIN };
        k.limb(a, m(d[0]), m(d[1]), n.r, n.r * 0.72, n.c, { bulge: 1.15, ...mo });
        if (d[3]) k.tube([{ p: m(d[1]), r: n.r * 0.74 }, { p: m(d[3]), r: n.r * 0.56 }, { p: m(d[2]), r: n.r * 0.16 }], { b: a + 'b', c: n.c2 || n.c, ...mo });
        else k.limb(a + 'b', m(d[1]), m(d[2]), n.r * 0.72, n.r * 0.18, n.c2 || n.c, mo);
        k.ball(a, m(d[1]), n.r * 0.85, n.joint || n.c2 || n.c, { seg: 6, mat: mo.mat, rough: n.rough, max: 0 });
      }
    }
  });
}
function bugGait(P, t, n, sw, lift) { for (let i = 0; i < n; i++) for (const q of ['R', 'L']) { const a = (t + ((i + (q === 'L' ? 1 : 0)) % 2) * 0.5) * TAU, x = q === 'R' ? -1 : 1; P.r('l' + i + q, 0, S(a) * sw * x * -1, Math.max(0, C(a)) * lift * x); P.r('l' + i + q + 'b', 0, 0, -Math.max(0, C(a)) * lift * 0.5 * x); } }
function bugCurl(P, k, n, h) { for (let i = 0; i < n; i++) for (const q of ['R', 'L']) { const x = q === 'R' ? -1 : 1; P.r('l' + i + q, 0, 0, 0.55 * k * x); P.r('l' + i + q + 'b', 0, 0, -1.5 * k * x); } P.r('body', 0, 0, Math.PI * k * 0.92); P.m('body', 0, h * k, 0); }

const ANT_L = [[[0.05, 0.2, 0.1], [0.24, 0.3, 0.24], [0.4, 0, 0.36]], [[0.055, 0.2, 0.03], [0.29, 0.31, 0.03], [0.47, 0, 0.02]], [[0.05, 0.2, -0.05], [0.24, 0.31, -0.17], [0.4, 0, -0.38]]];
export const ant = {
  skeleton() { const s = new Skeleton().bone('body', null, 0, 0.21, 0).bone('ahead', 'body', 0, 0.23, 0.17).bone('manR', 'ahead', -0.05, 0.2, 0.34).bone('manL', 'ahead', 0.05, 0.2, 0.34).bone('gas', 'body', 0, 0.23, -0.12); bugLegs(s, null, null, ANT_L); return s; },
  build(k) {
    const A = '#592212', AD = '#351209', o = { rough: 0.24, mat: MAT.CHITIN };
    // Armored segmented pronotum/mesonotum thorax + narrow petiole node
    k.tube([
      { p: [0, 0.215, 0.16], r: 0.046 },
      { p: [0, 0.238, 0.09], r: [0.078, 0.084] },
      { p: [0, 0.224, 0.01], r: [0.056, 0.058] },
      { p: [0, 0.222, -0.045], r: [0.064, 0.068] },
      { p: [0, 0.2, -0.1], r: 0.028 },
    ], { b: 'body', c: A, seg: 11, ...o });
    k.ball('body', [0, 0.235, -0.125], [0.028, 0.048, 0.026], AD, { seg: 7, max: 0, ...o });
    // Segmented armored gaster (abdomen) with 5 overlapping glossy tergites & rear stinger
    k.ball('gas', [0, 0.238, -0.305], [0.118, 0.112, 0.178], '#9a9a9a', { team: 0.88, seg: 13, ...o });
    for (let i = 0; i < 4; i++) {
      const z = -0.205 - i * 0.055, r = 0.114 - Math.abs(i - 1.3) * 0.014;
      k.torus('gas', [0, 0.238, z], [r, r * 0.96], 0.011, AD, { rot: [Math.PI / 2, 0, 0], seg: 12, tseg: 4, max: 0, ...o });
    }
    k.limb('gas', [0, 0.228, -0.47], [0, 0.215, -0.53], 0.014, 0.002, AD, { seg: 5, max: 0, ...o });
    // Sculpted ant head capsule, glossy faceted compound eyes, serrated curved mandibles & elbowed antennae
    k.ball('ahead', [0, 0.236, 0.258], [0.104, 0.082, 0.108], A, { seg: 12, ...o });
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.ball('ahead', [x * 0.082, 0.264, 0.282], [0.022, 0.028, 0.034], '#0a0605', { seg: 8, rough: 0.08, mat: MAT.CHITIN, max: 1 });
      // Serrated curved battle mandibles
      k.tube([
        { p: [x * 0.056, 0.202, 0.332], r: 0.025 },
        { p: [x * 0.076, 0.196, 0.405], r: 0.018 },
        { p: [x * 0.05, 0.192, 0.448], r: 0.012 },
        { p: [x * 0.012, 0.19, 0.47], r: 0.003 },
      ], { b: 'man' + n, c: AD, seg: 7, ...o });
      k.limb('man' + n, [x * 0.058, 0.195, 0.405], [x * 0.028, 0.194, 0.415], 0.008, 0.002, '#1a0804', { seg: 4, max: 0, ...o });
      k.tube([
        { p: [x * 0.036, 0.295, 0.32], r: 0.009 },
        { p: [x * 0.125, 0.382, 0.382], r: 0.008 },
        { p: [x * 0.165, 0.312, 0.545], r: 0.006 },
      ], { b: 'ahead', c: AD, seg: 5, max: 1, ...o });
    }
    bugLegs(null, k, { r: 0.019, c: '#441a0d', c2: '#2d1008', joint: A, rough: 0.28, mat: MAT.CHITIN, seg: 6 }, ANT_L);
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
    const B = '#352e29', L = '#58483a', fur = { rough: 0.85, mat: MAT.FUR }, chit = { rough: 0.34, mat: MAT.CHITIN };
    // Sculpted cephalothorax with dorsal carapace crest & pedicel waist
    k.ball('body', [0, 0.53, 0.18], [0.26, 0.175, 0.33], B, { seg: 13, ...fur });
    k.ball('body', [0, 0.605, 0.32], [0.15, 0.115, 0.17], L, { seg: 10, max: 1, ...chit });
    // Sculpted plump abdomen with armored heraldic carapace marking, dark chevrons & twin spinnerets
    k.ball('abd', [0, 0.68, -0.58], [0.39, 0.35, 0.52], B, { seg: 15, ...fur });
    k.ball('abd', [0, 0.785, -0.6], [0.3, 0.27, 0.41], '#b2b2b2', { seg: 14, team: 0.95, ...chit });
    for (let i = 0; i < 4; i++) {
      for (const x of [-1, 1]) {
        k.ball('abd', [x * (0.105 - i * 0.01), 1.01 - i * 0.035, -0.35 - i * 0.16], [0.072 - i * 0.01, 0.034, 0.088 - i * 0.012], '#15100d', { seg: 7, rot: [0, x * 0.58, 0], max: 0, ...chit });
      }
    }
    for (const x of [-1, 1]) k.limb('abd', [x * 0.06, 0.56, -1.04], [x * 0.1, 0.52, -1.16], 0.032, 0.01, L, { seg: 6, max: 0, ...fur });
    // 8 gleaming jewel-like ruby predator eyes
    for (const [x, y, z, r] of [[0.048, 0.648, 0.475, 0.038], [0.115, 0.625, 0.445, 0.027], [0.052, 0.705, 0.425, 0.021], [0.152, 0.652, 0.375, 0.02]]) {
      for (const m of [-1, 1]) k.ball('body', [x * m, y, z], r, '#ff3518', { seg: 8, rough: 0.05, mat: MAT.CHITIN, glow: 0.85, max: x < 0.05 ? 1 : 0 });
    }
    // Massive fuzzy chelicerae, wicked curved black venom fangs & segmented pedipalps
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.ball('fan' + n, [x * 0.072, 0.46, 0.505], [0.065, 0.105, 0.08], L, { seg: 8, max: 1, ...fur });
      k.tube([
        { p: [x * 0.072, 0.4, 0.545], r: 0.032 },
        { p: [x * 0.068, 0.28, 0.56], r: 0.019 },
        { p: [x * 0.042, 0.19, 0.5], r: 0.003 },
      ], { b: 'fan' + n, c: '#0c0908', seg: 7, rough: 0.12, mat: MAT.CHITIN });
      k.tube([
        { p: [x * 0.165, 0.5, 0.42], r: 0.036 },
        { p: [x * 0.225, 0.57, 0.63], r: 0.032 },
        { p: [x * 0.185, 0.31, 0.76], r: 0.013 },
      ], { b: 'body', c: L, seg: 7, max: 1, ...fur });
    }
    bugLegs(null, k, { r: 0.058, c: B, c2: L, joint: '#7a5c3c', rough: 0.82, mat: MAT.FUR, seg: 7 }, SPI_L);
    SPI_L.forEach((d, i) => {
      for (const [q, x] of [['R', -1], ['L', 1]]) {
        k.ball('l' + i + q + 'b', [d[3][0] * x, d[3][1], d[3][2]], 0.048, '#7a5c3c', { seg: 6, mat: MAT.CHITIN, max: 0 });
      }
    });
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
    const G = '#76726c', D = '#423e3a', L = '#c8c0b1', o = { rough: 0.94, mat: MAT.FUR };
    // Sleek deep-chested muscular lupine torso & arched neck
    k.tube([
      { p: [0, 0.66, -0.57], r: [0.062, 0.072], b: 'body' },
      { p: [0, 0.64, -0.42], r: [0.13, 0.14], b: 'body' },
      { p: [0, 0.62, -0.12], r: [0.118, 0.138], b: 'body' },
      { p: [0, 0.6, 0.16], r: [0.15, 0.19], b: 'body' },
      { p: [0, 0.64, 0.35], r: [0.145, 0.185], b: 'body' },
      { p: [0, 0.75, 0.47], r: [0.124, 0.145], b: 'neck' },
      { p: [0, 0.885, 0.59], r: [0.092, 0.104], b: 'whead' },
    ], { c: G, back: D, belly: L, seg: 13, ...o });
    // Layered dense ruff mane fur locks around neck & shoulders
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      k.tube([
        { p: [S(a) * 0.1, 0.75 + C(a) * 0.11, 0.43], r: 0.048 },
        { p: [S(a) * 0.15, 0.72 + C(a) * 0.15, 0.33], r: 0.032 },
        { p: [S(a) * 0.18, 0.69 + C(a) * 0.18, 0.25], r: 0.007 },
      ], { b: 'neck', c: i % 2 ? G : D, seg: 5, max: 0, ...o });
    }
    // Sculpted wolf skull, long muzzle, wet black nose, articulated snarling jaw, upper/lower fangs & tongue
    k.ball('whead', [0, 0.925, 0.63], [0.098, 0.094, 0.112], G, { seg: 11, ...o });
    k.tube([
      { p: [0, 0.912, 0.68], r: [0.062, 0.054] },
      { p: [0, 0.888, 0.83], r: [0.038, 0.036] },
      { p: [0, 0.884, 0.9], r: [0.025, 0.025] },
    ], { b: 'whead', c: G, belly: L, seg: 10, ...o });
    k.ball('whead', [0, 0.902, 0.908], 0.022, '#130e0b', { seg: 7, mat: MAT.CHITIN, rough: 0.2, max: 1 });
    k.tube([{ p: [0, 0.86, 0.67], r: [0.044, 0.02] }, { p: [0, 0.844, 0.845], r: [0.025, 0.015] }], { b: 'jaw', c: L, seg: 8, max: 1, ...o });
    k.ball('jaw', [0, 0.862, 0.77], [0.02, 0.009, 0.05], '#b84242', { seg: 6, rough: 0.3, max: 0 });
    for (const x of [-1, 1]) {
      k.tube([
        { p: [x * 0.054, 0.98, 0.6], r: [0.036, 0.02] },
        { p: [x * 0.068, 1.05, 0.59], r: [0.024, 0.014] },
        { p: [x * 0.078, 1.11, 0.585], r: 0.004 },
      ], { b: 'whead', c: D, seg: 6, ...o });
      k.ball('whead', [x * 0.054, 0.948, 0.715], [0.014, 0.012, 0.012], '#ffc82e', { seg: 6, glow: 0.75, max: 0 });
      k.box('whead', [x * 0.052, 0.966, 0.71], [0.036, 0.012, 0.045], D, { rot: [0.15, x * 0.2, x * -0.2], max: 0, ...o });
      k.limb('whead', [x * 0.023, 0.874, 0.855], [x * 0.022, 0.838, 0.86], 0.007, 0.001, '#f4efdd', { mat: MAT.CHITIN, seg: 5, max: 0 });
      k.limb('jaw', [x * 0.018, 0.852, 0.82], [x * 0.018, 0.878, 0.826], 0.006, 0.001, '#f4efdd', { mat: MAT.CHITIN, seg: 5, max: 0 });
    }
    // Spiked leather war collar with brass studs & tattered team-colored war-scarf
    k.tube([{ p: [0, 0.72, 0.43], r: [0.15, 0.168] }, { p: [0, 0.79, 0.478], r: [0.134, 0.148] }], { b: 'neck', c: '#d8d8d8', team: 1, mat: MAT.CLOTH, seg: 12, capA: false, capB: false });
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU;
      k.ball('neck', [S(a) * 0.145, 0.755 + C(a) * 0.02, 0.455 + C(a) * 0.155], 0.012, GOLD, { ...BR, seg: 5, max: 0 });
    }
    k.sheet([[-1, 0, 1].map((x) => ({ p: [x * 0.1, 0.66, 0.54 - Math.abs(x) * 0.05], b: 'neck' })), [-1, 0, 1].map((x) => ({ p: [x * 0.035, 0.49, 0.525], b: 'neck' }))], '#d8d8d8', { team: 1, mat: MAT.CLOTH, thick: 0.012 });
    k.box('body', [0, 0.76, -0.08], [0.095, 0.048, 0.44], '#cccccc', { team: 0.88, mat: MAT.CLOTH, taper: 0.72 });
    // Bushy wolf tail & muscular sinewy legs with padded paws & dark claws
    k.tube([
      { p: [0, 0.68, -0.52], r: 0.042, b: 'tail' },
      { p: [0, 0.6, -0.68], r: 0.078, b: 'tail' },
      { p: [0, 0.46, -0.84], r: 0.074, b: 'tail2' },
      { p: [0, 0.34, -0.96], r: 0.012, c: D, b: 'tail2' },
    ], { c: G, seg: 9, profile: (a) => 1 + Math.sin(a * 5) * 0.08, ...o });
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.tube([
        { p: [x * 0.1, 0.66, 0.3], r: [0.064, 0.094], b: 'legF' + n },
        { p: [x * 0.1, 0.45, 0.29], r: 0.05, b: 'legF' + n },
        { p: [x * 0.1, 0.3, 0.27], r: 0.035, b: 'legF' + n },
        { p: [x * 0.1, 0.26, 0.275], r: 0.034, c: L, b: 'legF' + n + '2' },
        { p: [x * 0.1, 0.06, 0.29], r: 0.027, c: L, b: 'legF' + n + '2' },
        { p: [x * 0.1, 0.022, 0.345], r: [0.038, 0.024], c: L, b: 'legF' + n + '2' },
      ], { c: G, seg: 9, ...o });
      k.tube([
        { p: [x * 0.1, 0.68, -0.36], r: [0.074, 0.115], b: 'legH' + n },
        { p: [x * 0.105, 0.48, -0.35], r: 0.064, b: 'legH' + n },
        { p: [x * 0.105, 0.32, -0.46], r: 0.036, b: 'legH' + n },
        { p: [x * 0.105, 0.28, -0.465], r: 0.034, c: L, b: 'legH' + n + '2' },
        { p: [x * 0.105, 0.07, -0.41], r: 0.027, c: L, b: 'legH' + n + '2' },
        { p: [x * 0.105, 0.022, -0.345], r: [0.038, 0.024], c: L, b: 'legH' + n + '2' },
      ], { c: G, seg: 9, ...o });
      for (const [bName, pz] of [['legF' + n + '2', 0.38], ['legH' + n + '2', -0.31]]) {
        for (const cx of [-0.018, 0, 0.018]) k.limb(bName, [x * 0.1 + cx, 0.02, pz], [x * 0.1 + cx, 0.006, pz + 0.022], 0.006, 0.001, '#1a1512', { mat: MAT.CHITIN, seg: 4, max: 0 });
      }
    }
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
    const B = '#231f1c', S2 = '#96938f', F = '#3d342f', fur = { rough: 0.94, mat: MAT.FUR }, skin = { rough: 0.62, mat: MAT.LEATHER };
    // Massive silverback barrel torso with sculpted trapezius slope & pectoral muscle plates
    k.tube([
      { p: [0, 0.6, -0.63], r: [0.21, 0.21], b: 'hips' },
      { p: [0, 0.76, -0.45], r: [0.34, 0.34], b: 'hips' },
      { p: [0, 0.98, -0.1], r: [0.44, 0.41], b: 'torso' },
      { p: [0, 1.18, 0.23], r: [0.52, 0.44], b: 'torso' },
      { p: [0, 1.3, 0.44], r: [0.38, 0.32], b: 'torso' },
      { p: [0, 1.38, 0.55], r: [0.21, 0.21], b: 'ghead' },
    ], { c: B, back: S2, belly: F, seg: 15, ...fur });
    // Sculpted dark leathery dual pectoral chest muscles + abdominal contour
    for (const x of [-1, 1]) k.ball('torso', [x * 0.18, 1.03, 0.44], [0.21, 0.18, 0.13], F, { seg: 10, rot: [0.55, x * 0.2, 0], max: 1, ...skin });
    k.box('torso', [0, 1.375, -0.02], [0.44, 0.052, 0.42], '#cfcfcf', { team: 0.92, mat: MAT.CLOTH, rot: [-0.55, 0, 0], taper: 0.8 });
    // Sculpted silverback cranium, prominent sagittal crest, heavy brow ridge, wide leathery snout & snarling canines
    k.ball('ghead', [0, 1.5, 0.58], [0.175, 0.205, 0.195], B, { seg: 12, ...fur });
    k.ball('ghead', [0, 1.69, 0.5], [0.08, 0.11, 0.16], B, { seg: 10, max: 1, ...fur });
    k.ball('ghead', [0, 1.47, 0.705], [0.13, 0.125, 0.095], F, { seg: 10, max: 1, ...skin });
    k.tube([
      { p: [-0.11, 1.555, 0.74], r: [0.03, 0.036] },
      { p: [0, 1.568, 0.775], r: [0.034, 0.04] },
      { p: [0.11, 1.555, 0.74], r: [0.03, 0.036] },
    ], { b: 'ghead', c: B, seg: 8, max: 1, ...fur });
    k.ball('jaw', [0, 1.375, 0.735], [0.11, 0.072, 0.088], F, { seg: 10, ...skin });
    for (const x of [-1, 1]) {
      k.ball('ghead', [x * 0.056, 1.515, 0.788], [0.018, 0.015, 0.012], '#d47c28', { seg: 6, glow: 0.5, max: 0 });
      k.ball('ghead', [x * 0.032, 1.455, 0.794], [0.02, 0.015, 0.013], '#0d0a09', { seg: 6, max: 0 });
      k.ball('ghead', [x * 0.168, 1.5, 0.56], [0.022, 0.038, 0.028], F, { seg: 6, max: 0, ...skin });
      k.limb('ghead', [x * 0.046, 1.418, 0.788], [x * 0.044, 1.358, 0.796], 0.013, 0.002, '#f2ead4', { mat: MAT.CHITIN, seg: 5, max: 0 });
      k.limb('jaw', [x * 0.038, 1.395, 0.782], [x * 0.038, 1.438, 0.788], 0.01, 0.002, '#f2ead4', { mat: MAT.CHITIN, seg: 5, max: 0 });
    }
    // Huge long muscular knuckle-walking arms, war armbands with brass rings, sculpted hands & compact hind legs
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.ball('arm' + n, [x * 0.42, 1.21, 0.3], [0.21, 0.21, 0.21], B, { seg: 11, ...fur });
      k.tube([
        { p: [x * 0.43, 1.22, 0.31], r: 0.175, b: 'arm' + n },
        { p: [x * 0.48, 0.95, 0.31], r: 0.165, b: 'arm' + n },
        { p: [x * 0.5, 0.66, 0.32], r: 0.118, b: 'arm' + n },
        { p: [x * 0.5, 0.59, 0.325], r: 0.122, b: 'fore' + n },
        { p: [x * 0.5, 0.44, 0.355], r: 0.136, b: 'fore' + n },
        { p: [x * 0.46, 0.16, 0.42], r: 0.078, b: 'fore' + n },
      ], { c: B, seg: 11, ...fur });
      // Team war-band + hammered bronze arm ring
      k.tube([{ p: [x * 0.47, 1.07, 0.31], r: 0.18 }, { p: [x * 0.486, 0.94, 0.31], r: 0.176 }], { b: 'arm' + n, c: '#dadada', team: 1, mat: MAT.CLOTH, seg: 11, capA: false, capB: false });
      k.torus('arm' + n, [x * 0.47, 1.07, 0.31], 0.181, 0.012, GOLD, { ...BR, seg: 11, tseg: 4, max: 0 });
      k.torus('arm' + n, [x * 0.486, 0.94, 0.31], 0.177, 0.012, GOLD, { ...BR, seg: 11, tseg: 4, max: 0 });
      // Sculpted knuckle-walking primate hands
      k.ball('hand' + n, [x * 0.46, 0.095, 0.45], [0.095, 0.088, 0.115], F, { seg: 9, ...skin });
      for (let i = -1; i <= 1; i++) k.ball('hand' + n, [x * 0.46 + i * 0.042, 0.05, 0.525], [0.028, 0.042, 0.042], F, { seg: 6, max: 0, ...skin });
      // Compact muscular hind legs & grasping feet
      k.tube([
        { p: [x * 0.18, 0.72, -0.45], r: 0.175, b: 'leg' + n },
        { p: [x * 0.26, 0.4, -0.22], r: 0.122, b: 'leg' + n },
        { p: [x * 0.27, 0.34, -0.25], r: 0.115, b: 'leg' + n + '2' },
        { p: [x * 0.27, 0.1, -0.38], r: 0.072, b: 'leg' + n + '2' },
      ], { c: B, seg: 10, ...fur });
      k.tube([{ p: [x * 0.27, 0.052, -0.44], r: [0.072, 0.05] }, { p: [x * 0.29, 0.04, -0.14], r: [0.084, 0.036] }], { b: 'leg' + n + '2', c: F, seg: 8, max: 1, ...skin });
    }
    k.ball('rock', [-0.46, -0.05, 0.55], [0.27, 0.23, 0.26], '#7b7871', { seg: 6, flat: true, mat: MAT.WOOD, deform: (q) => { const f = 0.86 + 0.24 * S(q.x * 16 + q.y * 12) * C(q.z * 14); q.multiplyScalar(f); } });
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
// Uses extra-high segment density so triangles stay tiny even at 9m height!
export const giant = {
  scale: 5,
  skeleton: () => humanBones().bone('jaw', 'head', 0, 1.6, 0.04).bone('rock', 'handL', 0.257, 0.86, 0.02),
  build(k) {
    const Sk = '#b5886a', Sd = '#9a6e53', H = '#69371b', FUR = '#584432';
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      // Continuous ultra-smooth muscular titan legs with sculpted knee, fur shin wraps & 5 toes
      k.tube([
        { p: [x * 0.12, 0.96, 0], r: [0.132, 0.142], b: 'thigh' + n },
        { p: [x * 0.125, 0.72, 0.01], r: 0.122, b: 'thigh' + n },
        { p: [x * 0.13, 0.53, 0.012], r: 0.088, b: 'thigh' + n },
        { p: [x * 0.13, 0.47, 0.01], r: 0.085, b: 'shin' + n },
        { p: [x * 0.13, 0.33, -0.015], r: 0.095, b: 'shin' + n },
        { p: [x * 0.13, 0.09, 0], r: 0.06, b: 'shin' + n },
      ], { c: Sk, mat: MAT.SKIN, rough: 0.74, seg: 14 });
      k.ball('shin' + n, [x * 0.13, 0.5, 0.05], [0.068, 0.072, 0.055], Sd, { seg: 10, mat: MAT.SKIN, max: 1 });
      // Layered fur & leather shin wraps with crossed rawhide bindings
      k.tube([
        { p: [x * 0.13, 0.28, -0.01], r: 0.104 },
        { p: [x * 0.13, 0.18, -0.005], r: 0.096 },
        { p: [x * 0.13, 0.095, 0], r: 0.084 },
      ], { b: 'shin' + n, c: FUR, mat: MAT.FUR, seg: 13, rough: 0.96, capA: false, capB: false });
      for (const y of [0.25, 0.19, 0.13]) {
        k.torus('shin' + n, [x * 0.13, y, -0.005], 0.102 - (0.25 - y) * 0.08, 0.01, '#d8c59d', { mat: MAT.LEATHER, rough: 0.75, seg: 13, tseg: 5, max: 0 });
      }
      // Sculpted bare giant foot with 5 articulated toes & toenails
      k.tube([
        { p: [x * 0.13, 0.048, -0.09], r: [0.064, 0.052] },
        { p: [x * 0.137, 0.046, 0.06], r: [0.078, 0.048] },
        { p: [x * 0.145, 0.032, 0.17], r: [0.082, 0.032] },
      ], { b: 'shin' + n, c: Sd, mat: MAT.SKIN, seg: 11 });
      for (let i = 0; i < 5; i++) {
        k.ball('shin' + n, [x * (0.096 + i * 0.025), 0.026, 0.205 - i * 0.01], [0.016, 0.018, 0.024], Sk, { seg: 7, mat: MAT.SKIN, max: 0 });
      }
      // Continuous sculpted muscular arms with team war-bands, studded leather bracers & gripping fists
      k.ball('arm' + n, [x * 0.236, 1.4, 0], [0.118, 0.114, 0.114], Sk, { seg: 13, mat: MAT.SKIN });
      k.tube([
        { p: [x * 0.236, 1.42, 0], r: 0.102, b: 'arm' + n },
        { p: [x * 0.25, 1.28, 0], r: 0.098, b: 'arm' + n },
        { p: [x * 0.255, 1.15, 0], r: 0.074, b: 'arm' + n },
        { p: [x * 0.255, 1.1, 0.002], r: 0.075, b: 'fore' + n },
        { p: [x * 0.258, 1.03, 0.006], r: 0.08, b: 'fore' + n },
        { p: [x * 0.257, 0.9, 0.01], r: 0.052, b: 'fore' + n },
      ], { c: Sk, mat: MAT.SKIN, rough: 0.74, seg: 14 });
      k.tube([{ p: [x * 0.242, 1.33, 0], r: 0.105 }, { p: [x * 0.248, 1.27, 0], r: 0.102 }], { b: 'arm' + n, c: '#dcdcdc', team: 1, mat: MAT.CLOTH, seg: 13, capA: false, capB: false });
      k.tube([{ p: [x * 0.258, 1.03, 0.006], r: 0.085 }, { p: [x * 0.257, 0.92, 0.01], r: 0.066 }], { b: 'fore' + n, c: LEATHER, mat: MAT.LEATHER, rough: 0.64, seg: 12, capA: false, capB: false, max: 1 });
      for (const y of [1.01, 0.94]) k.torus('fore' + n, [x * 0.257, y, 0.008], y > 0.97 ? 0.084 : 0.07, 0.007, GOLD, { ...BR, seg: 11, tseg: 4, max: 0 });
      k.ball('hand' + n, [x * 0.257, 0.855, 0.015], [0.052, 0.066, 0.062], Sd, { seg: 10, mat: MAT.SKIN });
      k.limb('hand' + n, [x * 0.236, 0.86, 0.048], [x * 0.215, 0.82, 0.072], 0.02, 0.015, Sd, { seg: 6, mat: MAT.SKIN, max: 0 });
    }
    // Colossal sculpted torso: barrel belly, pecs, shoulder pelt mantle, bone-trophy baldric & heavy war-belt
    k.tube([
      { p: [0, 0.86, 0], r: [0.185, 0.145], b: 'hips' },
      { p: [0, 1.0, 0.032], r: [0.225, 0.195], b: 'hips' },
      { p: [0, 1.13, 0.046], r: [0.23, 0.205], b: 'torso' },
      { p: [0, 1.29, 0.022], r: [0.24, 0.17], b: 'torso' },
      { p: [0, 1.425, 0], r: [0.215, 0.13], b: 'torso' },
      { p: [0, 1.515, 0.005], r: [0.105, 0.095], b: 'torso' },
    ], { c: Sk, mat: MAT.SKIN, rough: 0.74, seg: 16 });
    for (const x of [-1, 1]) k.ball('torso', [x * 0.098, 1.335, 0.128], [0.104, 0.078, 0.054], Sk, { seg: 11, mat: MAT.SKIN, max: 1 });
    k.ball('torso', [0, 1.09, 0.246], [0.015, 0.019, 0.012], Sd, { seg: 6, mat: MAT.SKIN, ao: 0.65, max: 0 });
    // Diagonal team baldric + bone trophy necklace
    k.tube([
      { p: [-0.15, 1.44, 0.06], r: [0.032, 0.014] },
      { p: [0.02, 1.28, 0.184], r: [0.034, 0.014] },
      { p: [0.2, 1.06, 0.12], r: [0.032, 0.014] },
    ], { b: 'torso', c: '#d4d4d4', team: 0.95, mat: MAT.CLOTH, seg: 7, max: 1 });
    // Thick ragged fur shoulder mantle
    {
      const rows = [0, 1, 2, 3].map((j) => Array.from({ length: 11 }, (_, i) => {
        const a = -2.0 + i * 0.4;
        return { p: [S(a) * (0.258 - j * 0.014) - 0.01, 1.51 - j * 0.07 - (j === 3 ? (i % 2) * 0.055 : 0), -C(a) * (0.175 + j * 0.018)], b: 'torso' };
      }));
      k.sheet(rows, FUR, { mat: MAT.FUR, rough: 0.98, thick: 0.025, subdiv: 1 });
    }
    skirt(k, 1.0, 0.56, 0.236, 0.275, FUR, { n: 15, mat: MAT.FUR, rough: 0.98, pleats: 9, pleatAmp: 0.05 });
    // Heavy front & back team-colored war tabards with gold border hem
    k.sheet([
      [-1, 0, 1].map((x) => ({ p: [x * 0.1, 0.99, 0.22 - Math.abs(x) * 0.02], b: 'hips' })),
      [-1, 0, 1].map((x) => ({ p: [x * 0.108, 0.72, 0.28], b: 'hips' })),
      [-1, 0, 1].map((x) => ({ p: [x * 0.088, 0.44 - (x ? 0 : 0.05), 0.29], b: 'hips' })),
    ], (v) => (v > 0.9 ? GOLD : '#d4d4d4'), { team: 1, mat: MAT.CLOTH, rough: 0.94, thick: 0.016 });
    k.sheet([
      [-1, 0, 1].map((x) => ({ p: [x * 0.12, 0.99, -0.205], b: 'hips' })),
      [-1, 0, 1].map((x) => ({ p: [x * 0.122, 0.5, -0.29], b: 'hips' })),
    ], '#d4d4d4', { team: 1, mat: MAT.CLOTH, rough: 0.94, thick: 0.016 });
    // Massive leather war belt + hammered bronze buckle + bone tooth necklace
    k.tube([{ p: [0, 0.945, 0.02], r: [0.232, 0.206] }, { p: [0, 1.015, 0.028], r: [0.236, 0.212] }], { b: 'hips', c: LEATHER, mat: MAT.LEATHER, rough: 0.62, seg: 15, capA: false, capB: false });
    k.ball('hips', [0, 0.98, 0.242], [0.052, 0.05, 0.022], GOLD, { ...BR, seg: 10, max: 1 });
    for (let i = 0; i < 7; i++) {
      k.limb('torso', [(i - 3) * 0.036, 1.445 - (3 - Math.abs(i - 3)) * 0.016, 0.132], [(i - 3) * 0.036, 1.405 - (3 - Math.abs(i - 3)) * 0.016, 0.144], 0.01, 0.002, '#eee3c6', { mat: MAT.CHITIN, seg: 5, max: 0 });
    }
    // Sculpted Giant Head: heavy Neanderthal brow, deep eyes, bulbous nose, wild hair & braided multi-lock beard
    k.limb('head', [0, 1.48, 0.01], [0, 1.6, 0.03], 0.088, 0.082, Sk, { seg: 11, mat: MAT.SKIN });
    k.ball('head', [0, 1.678, 0.03], [0.098, 0.124, 0.114], Sk, { seg: 14, mat: MAT.SKIN });
    k.tube([{ p: [-0.075, 1.718, 0.122], r: 0.018 }, { p: [0, 1.724, 0.142], r: 0.022 }, { p: [0.075, 1.718, 0.122], r: 0.018 }], { b: 'head', c: Sd, mat: MAT.SKIN, seg: 8, max: 1 });
    k.ball('head', [0, 1.665, 0.148], [0.028, 0.036, 0.034], Sd, { seg: 9, mat: MAT.SKIN, max: 1 });
    // Multi-lock braided giant beard + wild tangled hair dome
    k.tube([
      { p: [0, 1.63, 0.1], r: [0.088, 0.052], b: 'head' },
      { p: [0, 1.55, 0.138], r: [0.092, 0.062], b: 'jaw' },
      { p: [0, 1.42, 0.165], r: [0.062, 0.048], b: 'jaw' },
      { p: [0, 1.3, 0.175], r: [0.016, 0.013], b: 'jaw' },
    ], { c: H, mat: MAT.FUR, seg: 11, rough: 0.96, profile: (a) => 1 + Math.sin(a * 6) * 0.09 });
    for (const x of [-1, 1]) {
      k.tube([
        { p: [x * 0.062, 1.6, 0.11], r: 0.032, b: 'head' },
        { p: [x * 0.068, 1.46, 0.148], r: 0.028, b: 'jaw' },
        { p: [x * 0.045, 1.35, 0.162], r: 0.01, b: 'jaw' },
      ], { c: '#592d15', mat: MAT.FUR, seg: 7, max: 0 });
      k.ball('head', [x * 0.038, 1.694, 0.134], [0.015, 0.011, 0.01], '#f6ecd0', { seg: 7, mat: MAT.CHITIN, rough: 0.18, max: 0 });
      k.ball('head', [x * 0.038, 1.694, 0.143], [0.008, 0.009, 0.005], '#1c120b', { seg: 6, mat: MAT.CHITIN, max: 0 });
      k.ball('head', [x * 0.1, 1.665, 0.02], [0.018, 0.038, 0.026], Sd, { seg: 7, mat: MAT.SKIN, max: 1 });
    }
    k.ball('head', [0, 1.725, -0.01], [0.112, 0.118, 0.112], H, { seg: 12, to: 0.64, rot: [-0.35, 0, 0], mat: MAT.FUR, rough: 0.98 });

    // Colossal gnarled uprooted tree-trunk war club with iron reinforcement bands & 10 rusted spikes
    k.tube([
      { p: [-0.257, 0.855, -0.11], r: 0.03 },
      { p: [-0.257, 0.86, 0.28], r: 0.046 },
      { p: [-0.248, 0.872, 0.58], r: 0.082 },
      { p: [-0.257, 0.87, 0.83], r: 0.088 },
    ], { b: 'handR', c: '#563c24', mat: MAT.WOOD, seg: 12, rough: 0.95, profile: (a, f) => 1 + Math.sin(a * 5 + f * 6) * 0.09 * f });
    for (const [z, r] of [[0.36, 0.06], [0.64, 0.088]]) {
      k.torus('handR', [-0.254, 0.866, z], r, 0.012, DARK_STEEL, { ...M, rot: [Math.PI / 2, 0, 0], seg: 12, tseg: 5, max: 1 });
    }
    for (let i = 0; i < 10; i++) {
      const a = i * 2.15, z = 0.45 + i * 0.04;
      k.limb('handR', [-0.255 + S(a) * 0.062, 0.87 + C(a) * 0.062, z], [-0.255 + S(a) * 0.138, 0.87 + C(a) * 0.138, z + 0.02], 0.018, 0.002, '#a7adb6', { ...M, seg: 6, max: 1 });
    }
    k.ball('rock', [0.25, 0.72, 0.1], [0.135, 0.12, 0.13], '#75726a', { seg: 7, flat: true, mat: MAT.WOOD, deform: (q) => { const f = 0.84 + 0.26 * S(q.x * 24 + q.y * 19) * C(q.z * 21); q.multiplyScalar(f); } });
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a); P.k('rock', 0.001);
    if (clip === CLIP.DIE) { const k = seg(t, 0.25, 0.85); P.r('hips', 1.5 * k); P.m('hips', 0, -0.8 * seg(t, 0.3, 0.9), 0.3 * k); P.r('torso', -0.3 * bump(t, 0, 0.2, 0.5)); P.r('shinR', 0.9 * bump(t, 0.05, 0.35, 0.8)); P.r('shinL', 0.8 * bump(t, 0.1, 0.4, 0.8)); arm(P, 'R', -1.2 * k, 0.5 * k); arm(P, 'L', -1.5 * k, 0.6 * k); P.r('head', -0.3 * k); return; }
    if (humanCommon(P, clip, t)) { if (clip === CLIP.AIR || clip === CLIP.RISE) return; const m = clip === CLIP.IDLE ? 0 : clip === CLIP.WALK ? 1 : 1.35; P.r('torso', m * 0.08, 0, s * 0.05 * m); arm(P, 'R', -0.25 + s * 0.28 * m, 0.22, -0.75); P.r('handR', -0.35); arm(P, 'L', -s * 0.4 * m, 0.24, -0.35); return; }
    if (clip === CLIP.SPECIAL) { const w = seg(t, 0, 0.3) * (1 - seg(t, 0.42, 0.5)), h = bump(t, 0.4, 0.52, 1); P.k('rock', t < 0.47 ? 1 : 0.001); P.r('torso', 0.4 * bump(t, 0, 0.1, 0.25) - 0.3 * w + 0.35 * h, 0.5 * w - 0.6 * h); arm(P, 'L', -2.8 * w - 1.2 * h, 0.2, -0.45 * w); arm(P, 'R', 0.3 * w, 0.35, -0.5); P.r('thighR', -0.4 * h); P.r('thighL', 0.3 * h); return; }
    const w = bump(t, 0, 0.32, 0.47), h = bump(t, 0.36, 0.5, 0.95);
    P.r('hips', 0, -0.45 * w + 0.5 * h); P.r('torso', 0.1 * w + 0.45 * h, -0.8 * w + 0.95 * h); arm(P, 'R', -1.3 * w - 1.0 * h, 1.0 * w + 0.15 * h, -0.9 * w - 0.1); P.r('handR', 0.2 * w + 0.75 * h); arm(P, 'L', -0.5 * w + 0.5 * h, 0.5); P.r('thighL', -0.35 * h); P.r('shinL', 0.35 * h); P.r('thighR', 0.3 * h);
  },
};

// ---------------------------------------------------------------- dragon
export const dragon = {
  skeleton() {
    const s = new Skeleton().bone('body', null, 0, 2.3, 0);
    [[2.75, 1.7], [3.35, 2.5], [3.95, 3.15], [4.4, 3.85]].forEach(([y, z], i) => s.bone('n' + i, i ? 'n' + (i - 1) : 'body', 0, y, z));
    s.bone('dhead', 'n3', 0, 4.5, 4.35).bone('jaw', 'dhead', 0, 4.38, 4.55);
    [[2.3, -1.9], [2.05, -3.2], [1.75, -4.6], [1.45, -6.0], [1.2, -7.4]].forEach(([y, z], i) => s.bone('t' + i, i ? 't' + (i - 1) : 'body', 0, y, z));
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      s.bone('w1' + n, 'body', x * 0.75, 3.0, 0.9)
        .bone('w2' + n, 'w1' + n, x * 3.6, 3.45, 1.35)
        .bone('w3' + n, 'w2' + n, x * 6.6, 3.3, 1.9)
        .bone('f2' + n, 'w3' + n, x * 6.6, 3.3, 1.9)
        .bone('f3' + n, 'w3' + n, x * 6.6, 3.3, 1.9)
        .bone('legF' + n, 'body', x * 0.85, 2.15, 1.0)
        .bone('legF' + n + '2', 'legF' + n, x * 1.15, 1.05, 0.75)
        .bone('legH' + n, 'body', x * 0.85, 2.1, -1.2)
        .bone('legH' + n + '2', 'legH' + n, x * 1.2, 1.1, -0.85);
    }
    return s;
  },
  build(k) {
    const A = '#383b43', D = '#202229', BL = '#c09052', H = '#dfd3b8', scale = { rough: 0.36, metal: 0.22, mat: MAT.CHITIN }, horn = { rough: 0.38, mat: MAT.CHITIN };
    const ring = (y, z, r, b) => ({ p: [0, y, z], r: [r, r * 1.06], b });
    // High-subdivision armored serpentine body, neck & tail with ribbed belly scutes
    k.tube([
      ring(1.08, -9.0, 0.04, 't4'), ring(1.15, -8.0, 0.13, 't4'), ring(1.25, -7.0, 0.21, 't3'),
      ring(1.45, -5.9, 0.3, 't3'), ring(1.65, -4.9, 0.39, 't2'), ring(1.85, -4.0, 0.49, 't1'),
      ring(2.05, -3.1, 0.62, 't1'), ring(2.2, -2.2, 0.82, 't0'), ring(2.25, -1.3, 1.05, 'body'),
      ring(2.32, -0.3, 1.14, 'body'), ring(2.42, 0.72, 1.12, 'body'), ring(2.6, 1.42, 0.88, 'body'),
      ring(2.86, 1.96, 0.64, 'n0'), ring(3.36, 2.56, 0.48, 'n1'), ring(3.9, 3.16, 0.41, 'n2'),
      ring(4.32, 3.76, 0.37, 'n3'), ring(4.48, 4.2, 0.37, 'dhead'),
    ], {
      c: A, back: D, belly: BL, seg: 16, keep: true, ...scale,
      // Subtle ventral armor ridge plates & dorsal spine keel
      profile: (a, f) => 1 + (S(a) < -0.45 ? 0.04 * Math.sin(f * 120) : 0) + (S(a) > 0.75 ? 0.05 : 0),
    });

    // Fearsome sculpted dragon skull, ridged snout, flaring nostrils, articulated fiery jaw, ribbed curved horns & fangs
    k.tube([
      { p: [0, 4.55, 3.98], r: [0.36, 0.35] },
      { p: [0, 4.62, 4.42], r: [0.46, 0.38] },
      { p: [0, 4.52, 4.92], r: [0.32, 0.25] },
      { p: [0, 4.43, 5.48], r: [0.24, 0.18] },
      { p: [0, 4.4, 5.74], r: [0.15, 0.11] },
    ], { b: 'dhead', c: A, back: D, seg: 12, ...scale });
    // Sculpted nasal horn crest on snout tip
    k.limb('dhead', [0, 4.55, 5.48], [0, 4.78, 5.36], 0.052, 0.008, H, { seg: 6, max: 0, ...horn });
    k.tube([
      { p: [0, 4.3, 4.44], r: [0.32, 0.13] },
      { p: [0, 4.22, 5.02], r: [0.22, 0.095] },
      { p: [0, 4.24, 5.58], r: [0.135, 0.062] },
    ], { b: 'jaw', c: D, seg: 10, ...scale });
    // Fiery inner maw & ember glow
    k.ball('jaw', [0, 4.31, 4.95], [0.16, 0.055, 0.44], '#e85822', { seg: 8, max: 0, glow: 0.75 });
    for (const x of [-1, 1]) {
      // Ribbed sweeping curved dragon main horns + secondary cheek horns + jawline spikes
      k.tube([
        { p: [x * 0.24, 4.82, 4.25], r: 0.12 },
        { p: [x * 0.44, 5.15, 3.72], r: 0.092 },
        { p: [x * 0.54, 5.24, 3.12], r: 0.055 },
        { p: [x * 0.44, 5.48, 2.62], r: 0.008 },
      ], { b: 'dhead', c: H, seg: 9, wrinkle: 10, wrinkleAmp: 0.07, ...horn });
      k.limb('dhead', [x * 0.4, 4.52, 4.2], [x * 0.72, 4.46, 3.6], 0.075, 0.007, H, { seg: 6, max: 1, ...horn });
      k.limb('dhead', [x * 0.36, 4.36, 4.35], [x * 0.58, 4.25, 3.9], 0.048, 0.006, H, { seg: 5, max: 0, ...horn });
      // Sculpted armored brow crest + fiercely glowing molten amber eyes + ember nostrils
      k.tube([
        { p: [x * 0.22, 4.78, 4.52], r: 0.055 },
        { p: [x * 0.36, 4.82, 4.72], r: 0.06 },
        { p: [x * 0.28, 4.72, 4.98], r: 0.04 },
      ], { b: 'dhead', c: D, seg: 7, max: 1, ...scale });
      k.ball('dhead', [x * 0.34, 4.68, 4.73], [0.054, 0.072, 0.092], '#ffae26', { seg: 8, glow: 2.8, max: 1 });
      k.ball('dhead', [x * 0.095, 4.52, 5.7], [0.042, 0.036, 0.052], '#3a0e06', { seg: 6, glow: 0.4, max: 0 });
      // Interlocking curved fangs
      for (let i = 0; i < 6; i++) {
        k.limb('dhead', [x * (0.25 - i * 0.022), 4.33, 4.86 + i * 0.145], [x * (0.24 - i * 0.022), 4.16, 4.87 + i * 0.145], 0.03, 0.003, H, { seg: 5, max: 0, ...horn });
        k.limb('jaw', [x * (0.19 - i * 0.016), 4.28, 4.92 + i * 0.125], [x * (0.19 - i * 0.016), 4.41, 4.93 + i * 0.125], 0.022, 0.002, H, { seg: 5, max: 0, ...horn });
      }
    }

    // Swept curved armored dorsal ridge spines running from neck to tail + lethal beveled tail spade blade
    const sp = [
      [3.72, 2.35, 'n1', 0.34], [4.25, 2.95, 'n2', 0.34], [4.68, 3.55, 'n3', 0.32],
      [3.46, 1.65, 'n0', 0.38], [3.52, 0.8, 'body', 0.48], [3.48, 0.05, 'body', 0.52],
      [3.4, -0.75, 'body', 0.48], [3.16, -1.55, 'body', 0.44], [2.84, -2.4, 't0', 0.4],
      [2.54, -3.2, 't1', 0.36], [2.28, -4.0, 't1', 0.32], [2.0, -4.9, 't2', 0.28],
      [1.74, -5.8, 't3', 0.24], [1.46, -6.8, 't3', 0.2], [1.28, -7.7, 't4', 0.16],
    ];
    for (const [y, z, b, h] of sp) {
      k.tube([
        { p: [0, y - 0.16, z], r: [0.055, 0.2] },
        { p: [0, y + h * 0.52, z - 0.12], r: [0.035, 0.11] },
        { p: [0, y + h, z - 0.34], r: 0.008 },
      ], { b, c: '#d0d0d0', team: 0.82, mat: MAT.CHITIN, rough: 0.38, seg: 6, max: h > 0.38 ? 2 : 1, up: [0, 0, 1] });
    }
    // Beveled diamond tail spade fluke
    k.blade('t4', [0, 1.08, -8.55], 1.45, 0.22, 0.95, 0.12, '#d0d0d0', { team: 0.82, mat: MAT.CHITIN, rough: 0.35, rot: [0, Math.PI, 0], tip: 0.35 });

    // Muscular dragon legs with smooth ankle joints & 4 curved ivory talons per foot
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      for (const [f, z0, z1, ky] of [['F', 1.0, 0.75, 1.05], ['H', -1.2, -0.85, 1.1]]) {
        const r = f === 'H' ? 1.15 : 0.92;
        k.tube([
          { p: [x * 0.72, 2.38, z0], r: [0.42 * r, 0.52 * r], b: 'leg' + f + n },
          { p: [x * 1.02, 1.68, (z0 + z1) / 2], r: 0.34 * r, b: 'leg' + f + n },
          { p: [x * 1.18, ky + 0.04, z1], r: 0.22 * r, b: 'leg' + f + n },
          { p: [x * 1.19, ky - 0.04, z1], r: 0.21 * r, c: D, b: 'leg' + f + n + '2' },
          { p: [x * 1.2, 0.5, z1 + (f === 'H' ? -0.35 : 0.1)], r: 0.145 * r, c: D, b: 'leg' + f + n + '2' },
          { p: [x * 1.2, 0.15, z1 + (f === 'H' ? -0.05 : 0.25)], r: 0.18 * r, c: D, b: 'leg' + f + n + '2' },
        ], { c: A, seg: 11, ...scale });
        for (let i = -1; i <= 1; i++) {
          const zz = z1 + (f === 'H' ? 0 : 0.3);
          k.limb('leg' + f + n + '2', [x * 1.2 + i * 0.11, 0.14, zz], [x * 1.2 + i * 0.25, 0.11, zz + 0.39], 0.105, 0.072, D, { seg: 6, max: 1, ...scale });
          k.tube([
            { p: [x * 1.2 + i * 0.25, 0.12, zz + 0.38], r: 0.062 },
            { p: [x * 1.2 + i * 0.27, 0.09, zz + 0.52], r: 0.036 },
            { p: [x * 1.2 + i * 0.29, 0.0, zz + 0.65], r: 0.005 },
          ], { b: 'leg' + f + n + '2', c: H, seg: 5, max: 1, ...horn });
        }
      }

      // ---- Sculpted Wing Bones + Smooth 2-Bone Skinned Scalloped Wing Membranes (ZERO fold tearing!) ----
      const P0 = [x * 0.75, 3.0, 0.9], P1 = [x * 3.6, 3.45, 1.35], P2 = [x * 6.6, 3.3, 1.9];
      const F1 = [x * 11.2, 3.0, -0.2], F2 = [x * 9.4, 3.0, -3.4], F3 = [x * 6.6, 2.95, -4.2];
      const EL = [x * 3.55, 2.85, -2.5], BT = [x * 0.9, 2.6, -2.35];

      // Sculpted dorsal wing-shoulder deltoid muscle blending seamlessly into torso
      k.ball('body', [x * 0.82, 2.94, 0.88], [0.46, 0.44, 0.56], A, { seg: 11, ...scale });
      // Muscular wing arm & tapered wing fingers with elbow/wrist thumb-hook claws
      k.tube([
        { p: [x * 0.55, 2.9, 0.85], r: 0.34, b: 'body' },
        { p: P0, r: 0.3, b: 'w1' + n },
        { p: mix(P0, P1, 0.45), r: 0.25, b: 'w1' + n },
        { p: P1, r: 0.19, b: 'w1' + n },
        { p: mix(P1, P2, 0.5), r: 0.155, b: 'w2' + n },
        { p: P2, r: 0.13, b: 'w2' + n },
      ], { c: A, seg: 10, ...scale });
      k.limb('w3' + n, P2, F1, 0.11, 0.022, D, { seg: 8, ...scale });
      k.limb('f2' + n, P2, F2, 0.088, 0.02, D, { seg: 7, ...scale });
      k.limb('f3' + n, P2, F3, 0.084, 0.018, D, { seg: 7, ...scale });
      // Wing wrist thumb-claw spur & elbow spur
      k.tube([
        { p: P2, r: 0.095 },
        { p: [x * 6.72, 3.62, 2.22], r: 0.06 },
        { p: [x * 6.84, 3.85, 2.52], r: 0.008 },
      ], { b: 'w2' + n, c: H, seg: 6, max: 1, ...horn });
      k.ball('w1' + n, P1, 0.21, D, { seg: 8, max: 1, ...scale });

      // Smooth 2-bone skinned scalloped leathery wing membrane panels
      const nr = k.detail === 0 ? 8 : 4, nu = k.detail === 0 ? 7 : 4;
      const panel = (A0, A1, bA, B0, B1, bB, sag, arch) => {
        const rows = [];
        for (let j = 0; j <= nr; j++) {
          const v = j / nr, w2 = ss(v), r = [];
          for (let i = 0; i <= nu; i++) {
            const u = i / nu;
            // Scalloped bat-wing trailing edge arch (curves gracefully inward along u -> 1)
            const scallop = 1 - Math.sin(v * Math.PI) * arch * u * u;
            const pA = mix(A0, A1, u * scallop), pB = mix(B0, B1, u * scallop);
            const p = mix(pA, pB, v);
            const q = S(v * Math.PI) * u;
            p[1] -= q * sag * 0.28;
            p[2] += q * sag * 0.45;
            r.push({ p, b: bA, b2: bB, w2 });
          }
          rows.push(r);
        }
        k.sheet(rows, (v, u) => (u > 0.88 ? '#7a7a7a' : u < 0.32 ? '#a2a2a2' : '#d6d6d6'), {
          team: 0.92, mat: MAT.LEATHER, rough: 0.62, subdiv: 1,
        });
      };
      panel(P2, F1, 'w3' + n, P2, F2, 'f2' + n, 0.55, 0.22);
      panel(P2, F2, 'f2' + n, P2, F3, 'f3' + n, 0.5, 0.22);
      panel(P2, F3, 'f3' + n, P1, EL, 'w1' + n, 0.42, 0.2);
      panel(P1, EL, 'w1' + n, P0, BT, 'body', 0.28, 0.16);
    }
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a), both = (f) => { f('R', -1); f('L', 1); };
    // Clean anatomically folded wings tucked gracefully over the dragon's back (ZERO intersecting planks!)
    const fold = (k) => both((n, x) => {
      P.r('w1' + n, -0.18 * k, x * 0.62 * k, x * 0.58 * k);
      P.r('w2' + n, 0.14 * k, x * -1.28 * k, x * -0.22 * k);
      P.r('w3' + n, 0, x * 1.42 * k, x * -0.16 * k);
      P.r('f2' + n, 0, x * -0.22 * k, x * -0.05 * k);
      P.r('f3' + n, 0, x * -0.44 * k, x * -0.1 * k);
    });
    const flap = (amp, ph = 0) => both((n, x) => {
      P.r('w1' + n, 0, 0, x * (S(a + ph) * amp + 0.12));
      P.r('w2' + n, 0, x * 0.12 * C(a + ph), x * S(a + ph - 0.9) * amp * 0.55);
      P.r('w3' + n, 0, x * 0.1, x * S(a + ph - 1.6) * amp * 0.6);
    });
    const tuck = () => { both((n) => { P.r('legF' + n, 1.0); P.r('legF' + n + '2', 0.7); P.r('legH' + n, 1.1); P.r('legH' + n + '2', 0.5); }); };
    const tail = (k, w = 1) => { for (let i = 0; i < 5; i++) P.r('t' + i, 0, S(a * w - i * 0.7) * k); };
    if (clip === CLIP.FLY) { P.m('body', 0, -S(a + 0.3) * 0.32, 0); flap(0.62); tuck(); tail(0.07); for (let i = 0; i < 4; i++) P.r('n' + i, 0.13 + S(a - i * 0.5) * 0.03); P.r('dhead', -0.35); return; }
    if (clip === CLIP.TAUNT) { flap(0.22); tuck(); tail(0.05); for (let i = 0; i < 4; i++) P.r('n' + i, 0.2); P.r('dhead', -0.15); P.r('jaw', 0.62); return; }
    if (clip === CLIP.DIE) { const k = seg(t, 0.05, 0.8); P.m('body', 0, -1.25 * k, 0); P.r('body', 0, 0, 0.42 * k); for (let i = 0; i < 4; i++) P.r('n' + i, 0.34 * k, 0.12 * k); P.r('jaw', 0.5 * k); both((n, x) => { P.r('w1' + n, 0, x * 0.35 * k, x * (0.55 * (1 - k) - 0.12 * k)); P.r('w2' + n, 0, x * -0.6 * k); P.r('legF' + n, -0.9 * k); P.r('legF' + n + '2', 0.4 * k); P.r('legH' + n, 0.9 * k); }); tail(0.05); return; }
    if (clip === CLIP.AIR) { flap(0.9, 1); P.r('body', 0.3); tuck(); P.r('jaw', 0.5); return; }
    if (clip === CLIP.ATTACK) { const w = bump(t, 0, 0.3, 0.47), h = bump(t, 0.34, 0.5, 0.95); fold(1 - 0.45 * (w + h)); for (let i = 0; i < 4; i++) P.r('n' + i, -0.24 * w + 0.34 * h); P.r('dhead', 0.25 * w - 0.45 * h); P.r('jaw', 0.8 * w); P.r('body', -0.1 * w + 0.1 * h); P.r('legFR', -0.7 * h); tail(0.1); return; }
    if (clip === CLIP.SPECIAL) { const k = bump(t, 0, 0.25, 0.75); const m = seg(t, 0, 0.25) * (1 - seg(t, 0.88, 1)); fold(1 - 0.6 * m); for (let i = 0; i < 4; i++) P.r('n' + i, 0.2 * m, S(t * TAU * 1.5) * 0.1 * m); P.r('dhead', -0.35 * m); P.r('jaw', 0.7 * m); P.r('body', -0.08 * k); tail(0.08); return; }
    fold(1); tail(0.11);
    if (clip === CLIP.IDLE || clip === CLIP.RISE) { P.m('body', 0, s * 0.04, 0); for (let i = 0; i < 4; i++) P.r('n' + i, s * 0.02, S(a - i * 0.4) * 0.06); return; }
    gait(P, t, WALK4, 0.42, 0.6); P.m('body', 0, Math.abs(S(a * 2)) * 0.06, 0); P.r('body', 0, s * 0.05, s * 0.03); for (let i = 0; i < 4; i++) P.r('n' + i, 0.02, -s * 0.05);
  },
};
void humanAir; void legs;
