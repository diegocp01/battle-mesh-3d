import { Skeleton } from '../modelkit.js';
import { CLIP } from '../../shared/units.js';

export const SKIN = '#c98f68';
const S = Math.sin, TAU = Math.PI * 2;
export const ease = (t) => t * t * (3 - 2 * t);
export const seg = (t, a, b) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
export const bump = (t, a, b, c) => seg(t, a, b) * (1 - seg(t, b, c));

// +z is forward, right hand is -x
export function humanBones(s = new Skeleton(), root = null, oy = 0, oz = 0) {
  const y = (v) => v + oy;
  s.bone('hips', root, 0, y(0.95), oz).bone('torso', 'hips', 0, y(1.02), oz).bone('head', 'torso', 0, y(1.5), oz);
  for (const [n, x] of [['R', -1], ['L', 1]]) {
    s.bone('arm' + n, 'torso', x * 0.215, y(1.4), oz).bone('fore' + n, 'arm' + n, x * 0.245, y(1.13), oz).bone('hand' + n, 'fore' + n, x * 0.255, y(0.88), oz + 0.01);
    s.bone('thigh' + n, 'hips', x * 0.1, y(0.93), oz).bone('shin' + n, 'thigh' + n, x * 0.105, y(0.5), oz + 0.01);
  }
  return s.bone('cape', 'torso', 0, y(1.42), oz - 0.13).bone('shield', 'torso', 0.34, y(1.02), oz + 0.05);
}

export function humanBody(k, o = {}) {
  const Y = (v) => v + (o.oy || 0), Z = o.oz || 0, skin = o.skin || SKIN, legs = o.legs || skin, shoe = o.shoe || '#4b3021';
  for (const [n, x] of [['R', -1], ['L', 1]]) {
    k.limb('thigh' + n, [x * 0.1, Y(0.94), Z], [x * 0.105, Y(0.5), Z + 0.01], 0.092, 0.06, legs, { bulge: 1.04 });
    k.tube([{ p: [x * 0.105, Y(0.53), Z + 0.01], r: 0.058 }, { p: [x * 0.106, Y(0.36), Z - 0.012], r: 0.062 }, { p: [x * 0.107, Y(0.1), Z], r: 0.038 }], { b: 'shin' + n, c: o.calf || legs, seg: 8 });
    k.tube([{ p: [x * 0.108, Y(0.05), Z - 0.06], r: [0.045, 0.05] }, { p: [x * 0.112, Y(0.045), Z + 0.05], r: [0.05, 0.042] }, { p: [x * 0.118, Y(0.032), Z + 0.17], r: [0.045, 0.024] }], { b: 'shin' + n, c: shoe, seg: 7, max: 1 });
    k.ball('arm' + n, [x * 0.215, Y(1.4), Z], [0.078, 0.082, 0.08], o.sleeve || skin, { seg: 8, team: o.sleeveTeam || 0, max: 1 });
    k.limb('arm' + n, [x * 0.217, Y(1.41), Z], [x * 0.245, Y(1.13), Z], 0.062, 0.046, o.sleeve || skin, { bulge: 1.1, team: o.sleeveTeam || 0 });
    k.limb('fore' + n, [x * 0.245, Y(1.15), Z], [x * 0.255, Y(0.9), Z + 0.008], 0.048, 0.033, o.fore || skin, { bulge: 1.08, team: o.foreTeam || 0 });
    k.ball('hand' + n, [x * 0.257, Y(0.86), Z + 0.012], [0.032, 0.05, 0.042], skin, { seg: 6, max: 1 });
  }
  if (!o.noTorso) k.tube([{ p: [0, Y(0.87), Z], r: [0.155, 0.115], b: 'hips' }, { p: [0, Y(1.0), Z], r: [0.145, 0.108], b: 'hips' }, { p: [0, Y(1.13), Z + 0.008], r: [0.15, 0.11], b: 'torso' }, { p: [0, Y(1.3), Z + 0.012], r: [0.19, 0.128] }, { p: [0, Y(1.42), Z], r: [0.18, 0.108] }, { p: [0, Y(1.49), Z], r: [0.075, 0.07] }], { c: o.torso || skin, team: o.torsoTeam || 0, seg: 10, capB: false });
  k.limb('head', [0, Y(1.46), Z], [0, Y(1.58), Z + 0.012], 0.055, 0.052, skin, { max: 1, seg: 7 });
  // head: skull, jaw, nose, ears, eyes
  k.ball('head', [0, Y(1.665), Z + 0.012], [0.083, 0.115, 0.1], skin, { seg: 10 });
  k.ball('head', [0, Y(1.61), Z + 0.045], [0.056, 0.055, 0.058], o.beard || skin, { seg: 7, max: 1 });
  k.box('head', [0, Y(1.655), Z + 0.115], [0.022, 0.045, 0.034], skin, { taper: 0.5, max: 0 });
  for (const x of [-1, 1]) { k.ball('head', [x * 0.034, Y(1.682), Z + 0.099], [0.012, 0.009, 0.01], o.eye || '#1c130d', { seg: 5, max: 0, glow: o.eyeGlow || 0 }); k.ball('head', [x * 0.084, Y(1.655), Z + 0.005], [0.012, 0.028, 0.018], skin, { seg: 5, max: 0 }); }
}

export function skirt(k, y0, y1, r0, r1, c, o = {}) {
  const Z = o.oz || 0, n = o.n || 10;
  k.tube([{ p: [0, y0, Z], r: [r0, r0 * 0.78], b: 'hips' }, { p: [0, (y0 + y1) / 2, Z], r: [(r0 + r1) / 2, (r0 + r1) / 2 * 0.86], b: 'hips' }, { p: [0, y1, Z], r: [r1, r1 * 0.95], b: 'hips' }], { c, seg: n, capA: false, capB: false, ...o });
}

export function legs(P, t, amp, knee, o = {}) { // t in loops
  const a = t * TAU;
  for (const [n, ph] of [['R', 0], ['L', Math.PI]]) {
    const s = S(a + ph), c = Math.cos(a + ph);
    P.r('thigh' + n, -s * amp - (o.lift || 0) * Math.max(0, c));
    P.r('shin' + n, (Math.max(0, c) * knee) + (o.bend || 0.06));
  }
  P.m('hips', 0, (Math.abs(S(a)) - 0.5) * -(o.bob ?? 0.035), 0);
}
export const arm = (P, n, x, z = 0, e = 0, y = 0) => { P.r('arm' + n, x, y, z * (n === 'R' ? -1 : 1)); P.r('fore' + n, e); };

export function humanDie(P, t, fwd = 1) {
  const k = seg(t, 0.05, 0.75), b = seg(t, 0.6, 1);
  P.m('hips', 0, -0.83 * seg(t, 0.1, 0.8), -0.25 * fwd * k); P.r('hips', -1.5 * k * fwd, 0.25 * k, 0);
  P.r('torso', 0.25 * bump(t, 0, 0.25, 0.7), 0, 0.1 * k); P.r('head', 0.35 * bump(t, 0, 0.2, 0.6) - 0.1 * b, 0.6 * b);
  arm(P, 'R', -0.7 * k, 0.9 * k, -0.5 * k); arm(P, 'L', 0.3 * k, 1.2 * k, -0.7 * k);
  P.r('thighR', 0.1 - 0.35 * k); P.r('shinR', 0.8 * bump(t, 0, 0.4, 1) + 0.35 * b); P.r('thighL', -0.1 * k, 0, 0.18 * k); P.r('shinL', 0.9 * bump(t, 0, 0.35, 0.9));
}
export function humanAir(P, t) {
  const a = t * TAU; P.m('hips', 0, 0.05, 0);
  arm(P, 'R', -1.8 + S(a * 3) * 0.6, 1.1, -0.5); arm(P, 'L', -1.6 + S(a * 3 + 2) * 0.7, 1.2, -0.4); P.r('torso', -0.25);
  P.r('thighR', -0.6 + S(a * 2) * 0.6); P.r('thighL', -0.2 - S(a * 2) * 0.6); P.r('shinR', 0.9); P.r('shinL', 0.6);
}
export function humanRise(P, t) { // claw back up from lying down
  const k = 1 - seg(t, 0.15, 0.95); P.m('hips', 0, -0.83 * k, -0.2 * k); P.r('hips', -1.5 * k); P.r('torso', 0.7 * bump(t, 0.1, 0.5, 1)); arm(P, 'R', -1.6 * bump(t, 0, 0.4, 1), 0.4 * k, -0.6 * k); arm(P, 'L', -1.4 * bump(t, 0.1, 0.55, 1), 0.7 * k, -0.4 * k); P.r('thighR', -1.1 * bump(t, 0.2, 0.6, 1)); P.r('shinR', 1.5 * bump(t, 0.2, 0.6, 1)); P.r('shinL', 0.8 * bump(t, 0.2, 0.6, 1));
}
export function humanCommon(P, clip, t) { // locomotion shared by all bipeds of human build; returns true when handled
  const a = t * TAU, s = S(a);
  if (clip === CLIP.IDLE) { P.m('hips', 0, S(a) * 0.006 - 0.006, 0); P.r('torso', S(a) * 0.02, 0, S(a) * 0.012); P.r('head', 0, S(a) * 0.12); P.r('thighR', 0, 0, -0.06); P.r('thighL', 0, 0, 0.06); P.r('shinR', 0.04); P.r('shinL', 0.04); P.r('cape', 0.08 + S(a) * 0.03); }
  else if (clip === CLIP.WALK) { legs(P, t, 0.52, 0.72); P.r('hips', 0, s * 0.08); P.r('torso', 0.05, -s * 0.14); P.r('cape', 0.22 + S(a * 2) * 0.06); }
  else if (clip === CLIP.RUN) { legs(P, t, 0.86, 1.35, { bob: 0.09, lift: 0.25 }); P.r('torso', 0.24, -s * 0.2); P.r('head', -0.12); P.r('cape', 0.75 + S(a * 2) * 0.14); }
  else if (clip === CLIP.DIE) { humanDie(P, t); P.r('cape', 0.1); }
  else if (clip === CLIP.AIR) { humanAir(P, t); P.r('cape', 0.9 + S(a * 3) * 0.3); }
  else if (clip === CLIP.RISE) humanRise(P, t);
  else return false;
  return true;
}
export const isLoco = (c) => c === CLIP.IDLE || c === CLIP.WALK || c === CLIP.RUN;
