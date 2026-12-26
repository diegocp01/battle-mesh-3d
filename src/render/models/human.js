import { MAT, Skeleton } from '../modelkit.js';
import { CLIP } from '../../shared/units.js';

export const SKIN = '#bd845e';
const S = Math.sin, C = Math.cos, TAU = Math.PI * 2;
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
  const Y = (v) => v + (o.oy || 0), Z = o.oz || 0;
  const skin = o.skin || SKIN, legsCol = o.legs || skin, calfCol = o.calf || legsCol, shoe = o.shoe || '#462c1d';
  const skinMat = o.skinMat ?? MAT.SKIN;
  const legMat = o.legs ? (o.legsMat ?? MAT.CLOTH) : skinMat;
  const calfMat = o.calf ? (o.calfMat ?? (o.calf === skin ? skinMat : MAT.CLOTH)) : legMat;
  const sleeveMat = o.sleeve ? (o.sleeveMat ?? MAT.CLOTH) : skinMat;
  const foreMat = o.fore ? (o.foreMat ?? (o.fore === skin ? skinMat : MAT.LEATHER)) : skinMat;
  const torsoMat = o.torso ? (o.torsoMat ?? (o.torsoTeam ? MAT.CLOTH : MAT.STEEL)) : skinMat;

  for (const [n, x] of [['R', -1], ['L', 1]]) {
    // Continuous anatomical leg (hip -> quad -> knee -> calf -> ankle) with smooth 2-bone knee blend
    k.tube([
      { p: [x * 0.1, Y(0.95), Z], r: [0.094, 0.096], b: 'thigh' + n, c: legsCol, mat: legMat },
      { p: [x * 0.102, Y(0.75), Z + 0.01], r: [0.088, 0.095], b: 'thigh' + n, c: legsCol, mat: legMat },
      { p: [x * 0.104, Y(0.565), Z + 0.013], r: [0.064, 0.068], b: 'thigh' + n, b2: 'shin' + n, w2: 0.08, c: legsCol, mat: legMat },
      { p: [x * 0.105, Y(0.505), Z + 0.014], r: [0.059, 0.063], b: 'thigh' + n, b2: 'shin' + n, w2: 0.5, c: calfCol, mat: calfMat },
      { p: [x * 0.105, Y(0.435), Z + 0.004], r: [0.059, 0.063], b: 'shin' + n, c: calfCol, mat: calfMat },
      { p: [x * 0.106, Y(0.33), Z - 0.014], r: [0.064, 0.07], b: 'shin' + n, c: calfCol, mat: calfMat },
      { p: [x * 0.107, Y(0.175), Z - 0.006], r: [0.043, 0.047], b: 'shin' + n, c: calfCol, mat: calfMat },
      { p: [x * 0.108, Y(0.078), Z], r: [0.038, 0.042], b: 'shin' + n, c: calfCol, mat: calfMat },
    ], { seg: 10, rough: legMat === MAT.CLOTH ? 0.88 : 0.58, capA: true, capB: true });

    // Sculpted knee patella contour
    k.ball('shin' + n, [x * 0.105, Y(0.508), Z + 0.044], [0.037, 0.041, 0.026], calfCol, { seg: 7, mat: calfMat, max: 0 });

    // Sculpted boot / foot with heel, arch, rounded toe box, sole & crisp straps
    const bare = o.bareFoot === true || (o.bareFoot === 'L' && n === 'L');
    const fCol = bare ? skin : shoe, fMat = bare ? skinMat : MAT.LEATHER;
    k.tube([
      { p: [x * 0.108, Y(0.052), Z - 0.066], r: [0.044, 0.05] },
      { p: [x * 0.11, Y(0.052), Z + 0.018], r: [0.048, 0.047] },
      { p: [x * 0.114, Y(0.042), Z + 0.1], r: [0.052, 0.036] },
      { p: [x * 0.118, Y(0.026), Z + 0.176], r: [0.046, 0.022] },
    ], { b: 'shin' + n, c: fCol, mat: fMat, rough: bare ? 0.78 : 0.62, seg: 9, max: 1 });
    if (!bare) {
      // Boot / sandal sole rim with heel step
      k.box('shin' + n, [x * 0.113, Y(0.011), Z + 0.056], [0.098, 0.022, 0.246], '#23160f', { mat: MAT.LEATHER, rough: 0.82, max: 0 });
      if (!o.sandal) {
        k.tube([
          { p: [x * 0.108, Y(0.07), Z], r: [0.048, 0.052] },
          { p: [x * 0.107, Y(0.18), Z - 0.004], r: [0.054, 0.058] },
          { p: [x * 0.106, Y(0.242), Z - 0.006], r: [0.062, 0.066] },
        ], { b: 'shin' + n, c: shoe, mat: MAT.LEATHER, rough: 0.62, seg: 9, capA: false, capB: false, max: 1 });
        k.torus('shin' + n, [x * 0.106, Y(0.246), Z - 0.006], [0.061, 0.065], 0.011, '#2f1c11', { mat: MAT.LEATHER, rough: 0.55, seg: 10, tseg: 5, max: 0 });
        // Crisp leather boot ankle & instep straps with small side buckles
        k.torus('shin' + n, [x * 0.107, Y(0.115), Z - 0.002], [0.052, 0.056], 0.007, '#2a180e', { mat: MAT.LEATHER, rough: 0.54, seg: 10, tseg: 4, max: 0 });
        k.torus('shin' + n, [x * 0.107, Y(0.178), Z - 0.004], [0.056, 0.06], 0.007, '#2a180e', { mat: MAT.LEATHER, rough: 0.54, seg: 10, tseg: 4, max: 0 });
        k.box('shin' + n, [x * 0.163, Y(0.178), Z + 0.004], [0.008, 0.018, 0.02], '#c89b42', { mat: MAT.GOLD, metal: 0.88, rough: 0.3, max: 0 });
      } else {
        // Crisp sandal heel counter + crisscrossed leather instep & toe-bridge straps
        k.torus('shin' + n, [x * 0.112, Y(0.048), Z + 0.052], [0.051, 0.044], 0.0065, '#331d10', { rot: [1.32, 0, 0], mat: MAT.LEATHER, rough: 0.6, seg: 10, tseg: 4, max: 0 });
        k.torus('shin' + n, [x * 0.115, Y(0.039), Z + 0.112], [0.052, 0.035], 0.006, '#331d10', { rot: [1.55, 0, 0], mat: MAT.LEATHER, rough: 0.6, seg: 10, tseg: 4, max: 0 });
      }
    }

    // Continuous anatomical arm (deltoid -> bicep/tricep -> smooth 2-bone elbow -> brachioradialis forearm -> wrist)
    k.ball('arm' + n, [x * 0.214, Y(1.396), Z - 0.002], [0.075, 0.084, 0.081], o.sleeve || skin, {
      seg: 10, team: o.sleeveTeam || 0, mat: sleeveMat, rough: sleeveMat === MAT.CLOTH ? 0.9 : 0.72, max: 1,
      deform(q) {
        // Taper deltoid smoothly down into outer upper arm
        if (q.y < 0) { q.x *= 1 + q.y * 1.4; q.z *= 1 + q.y * 1.2; }
      },
    });
    k.tube([
      { p: [x * 0.216, Y(1.405), Z], r: [0.063, 0.066], b: 'arm' + n, c: o.sleeve || skin, team: o.sleeveTeam || 0, mat: sleeveMat, rough: sleeveMat === MAT.CLOTH ? 0.9 : 0.58 },
      { p: [x * 0.231, Y(1.275), Z + 0.003], r: [0.059, 0.067], b: 'arm' + n, c: o.sleeve || skin, team: o.sleeveTeam || 0, mat: sleeveMat, rough: sleeveMat === MAT.CLOTH ? 0.9 : 0.58 },
      { p: [x * 0.243, Y(1.168), Z - 0.002], r: [0.048, 0.051], b: 'arm' + n, b2: 'fore' + n, w2: 0.12, c: o.sleeve || skin, team: o.sleeveTeam || 0, mat: sleeveMat, rough: sleeveMat === MAT.CLOTH ? 0.9 : 0.58 },
      { p: [x * 0.245, Y(1.126), Z - 0.003], r: [0.047, 0.05], b: 'arm' + n, b2: 'fore' + n, w2: 0.5, c: o.fore || skin, team: o.foreTeam || 0, mat: foreMat, rough: foreMat === MAT.CLOTH ? 0.9 : 0.58 },
      { p: [x * 0.25, Y(1.045), Z + 0.006], r: [0.051, 0.054], b: 'fore' + n, c: o.fore || skin, team: o.foreTeam || 0, mat: foreMat, rough: foreMat === MAT.CLOTH ? 0.9 : 0.58 },
      { p: [x * 0.253, Y(0.965), Z + 0.008], r: [0.042, 0.045], b: 'fore' + n, c: o.fore || skin, team: o.foreTeam || 0, mat: foreMat, rough: foreMat === MAT.CLOTH ? 0.9 : 0.58 },
      { p: [x * 0.256, Y(0.896), Z + 0.01], r: [0.032, 0.035], b: 'fore' + n, c: o.fore || skin, team: o.foreTeam || 0, mat: foreMat, rough: foreMat === MAT.CLOTH ? 0.9 : 0.58 },
    ], {
      seg: 10, capA: true, capB: true,
      profile: (a, f) => {
        // Subtle bicep/tricep definition in upper arm (+Z is sin(a)>0 since tube runs -Y) & brachioradialis fullness
        const bi = Math.exp(-Math.pow((f - 0.26) / 0.14, 2)) * (Math.max(0, Math.sin(a)) * 0.06 + Math.max(0, -Math.sin(a)) * 0.045);
        const br = Math.exp(-Math.pow((f - 0.68) / 0.14, 2)) * (Math.max(0, Math.sin(a)) * 0.05);
        return 1 + bi + br;
      },
    });
    // Clean sleeve cuff trim at elbow when wearing short sleeves (eliminates sleeve-to-arm seam artifacts)
    if (o.sleeve && o.sleeve !== (o.fore || skin) && !o.noCuff) {
      k.torus('arm' + n, [x * 0.242, Y(1.168), Z - 0.001], 0.053, 0.009, o.sleeve, { team: o.sleeveTeam || 0, mat: sleeveMat, rough: 0.9, seg: 10, tseg: 5, max: 0 });
    }

    // Sculpted gripping hand: palm + dorsal knuckle ridge + curled fingers + 2-segment opposable thumb
    const hCol = o.glove || skin, hMat = o.glove ? MAT.LEATHER : skinMat;
    const hRough = o.glove ? 0.64 : 0.74;
    k.ball('hand' + n, [x * 0.257, Y(0.864), Z + 0.012], [0.029, 0.045, 0.042], hCol, { seg: 8, mat: hMat, rough: hRough, max: 1 });
    // Sculpted knuckle bar & 4 articulated curled finger ridges
    k.box('hand' + n, [x * 0.264, Y(0.838), Z + 0.016], [0.024, 0.016, 0.056], hCol, { rot: [0.12, 0, x * -0.08], mat: hMat, rough: hRough, bevel: 0.3, max: 0 });
    for (let fi = 0; fi < 4; fi++) {
      const fz = Z + 0.036 - fi * 0.0145, fy = Y(0.822) + (fi === 3 ? 0.005 : 0);
      k.tube([
        { p: [x * 0.267, fy + 0.014, fz], r: 0.0085 },
        { p: [x * 0.26, fy - 0.008, fz + 0.008], r: 0.0078 },
        { p: [x * 0.242, fy - 0.014, fz + 0.004], r: 0.0068 },
      ], { b: 'hand' + n, c: hCol, mat: hMat, rough: hRough, seg: 5, subdiv: 1, max: 0 });
    }
    // Opposable thumb wrapping forward toward index finger
    k.tube([
      { p: [x * 0.244, Y(0.868), Z + 0.034], r: 0.013 },
      { p: [x * 0.234, Y(0.846), Z + 0.053], r: 0.011 },
      { p: [x * 0.226, Y(0.828), Z + 0.06], r: 0.0085 },
    ], { b: 'hand' + n, c: hCol, mat: hMat, rough: hRough, seg: 6, subdiv: 1, max: 0 });
  }

  // Sculpted anatomical torso (hips -> athletic tapered waist -> ribcage -> broad heroic chest -> trapezius neck slope)
  if (!o.noTorso) {
    k.tube([
      { p: [0, Y(0.87), Z], r: [0.154, 0.114], b: 'hips' },
      { p: [0, Y(1.005), Z], r: [0.136, 0.102], b: 'hips' },
      { p: [0, Y(1.145), Z + 0.008], r: [0.154, 0.114], b: 'torso' },
      { p: [0, Y(1.315), Z + 0.014], r: [0.194, 0.131], b: 'torso' },
      { p: [0, Y(1.425), Z + 0.002], r: [0.184, 0.11], b: 'torso' },
      { p: [0, Y(1.495), Z], r: [0.072, 0.068], b: 'torso' },
    ], {
      c: o.torso || skin, team: o.torsoTeam || 0, mat: torsoMat, rough: torsoMat === MAT.CLOTH ? 0.9 : 0.72,
      seg: 12, capB: false,
      profile: (a, f) => {
        const chest = Math.exp(-Math.pow((f - 0.68) / 0.18, 2));
        const pec = Math.max(0, -Math.sin(a)) * 0.048 * chest * (0.7 + 0.3 * Math.cos(a * 2));
        const spineHollow = Math.max(0, Math.sin(a)) * 0.052 * Math.sin(f * Math.PI);
        return 1 + Math.cos(a * 2) * 0.042 * (1 - f * 0.6) + pec - spineHollow;
      },
    });
  }

  // Neck with sternocleidomastoid taper
  k.tube([
    { p: [0, Y(1.45), Z], r: [0.066, 0.062], b: 'torso' },
    { p: [0, Y(1.52), Z + 0.006], r: [0.053, 0.052], b: 'head' },
    { p: [0, Y(1.59), Z + 0.014], r: [0.052, 0.052], b: 'head' },
  ], { c: skin, mat: skinMat, rough: 0.72, seg: 9, max: 1 });

  // ---- Sculpted Human Head & Face ----
  // Anatomically contoured cranium with cheekbones, temple narrowing, brow and occipital curve
  k.ball('head', [0, Y(1.67), Z + 0.012], [0.084, 0.114, 0.1], skin, {
    seg: 12, mat: skinMat, rough: 0.56,
    deform(q, u, v) {
      const fz = Math.max(0, q.z / 0.1);
      // Cheekbone contour & gentle taper at lower jaw
      if (q.y < 0) { q.x *= 1 + q.y * 1.45; q.z *= 1 + q.y * 0.65; }
      // Slight brow ridge prominence & subtle eye socket hollow
      const brow = Math.exp(-Math.pow((q.y - 0.036) / 0.018, 2)) * fz;
      const sock = Math.exp(-Math.pow((q.y - 0.012) / 0.016, 2)) * Math.exp(-Math.pow((Math.abs(q.x) - 0.034) / 0.02, 2)) * fz;
      q.z += brow * 0.01 - sock * 0.014;
      void u; void v;
    },
  });
  // Sculpted jawline & chin
  k.ball('head', [0, Y(1.602), Z + 0.046], [0.054, 0.054, 0.06], o.beard || skin, { seg: 9, mat: o.beard ? MAT.FUR : skinMat, rough: o.beard ? 0.95 : 0.7, max: 1 });
  k.ball('head', [0, Y(1.576), Z + 0.078], [0.028, 0.024, 0.028], o.beard || skin, { seg: 7, mat: o.beard ? MAT.FUR : skinMat, max: 0 });
  // Sculpted nose bridge + nostrils
  k.tube([
    { p: [0, Y(1.688), Z + 0.1], r: [0.01, 0.01] },
    { p: [0, Y(1.662), Z + 0.118], r: [0.012, 0.014] },
    { p: [0, Y(1.646), Z + 0.123], r: [0.015, 0.012] },
  ], { b: 'head', c: skin, mat: skinMat, rough: 0.66, seg: 6, max: 0, subdiv: 1 });
  // Brow ridge + subtle lips (unless covered by beard or custom mouth)
  k.box('head', [0, Y(1.703), Z + 0.098], [0.092, 0.013, 0.024], skin, { mat: skinMat, bevel: 0.3, max: 0 });
  if (!o.beard && !o.noMouth) {
    k.box('head', [0, Y(1.616), Z + 0.104], [0.038, 0.008, 0.012], o.lip || '#9d5f4a', { mat: skinMat, rough: 0.55, bevel: 0.3, ao: 0.72, max: 0 });
  }
  // Recessed eyes (sclera + dark iris/glowing pupil) & sculpted ears
  for (const x of [-1, 1]) {
    if (!o.eyeGlow) {
      k.ball('head', [x * 0.033, Y(1.678), Z + 0.093], [0.015, 0.011, 0.01], '#e8e2d8', { seg: 6, rough: 0.18, mat: MAT.CHITIN, ao: 0.62, max: 0 });
      k.ball('head', [x * 0.033, Y(1.678), Z + 0.101], [0.008, 0.008, 0.005], o.eye || '#1a120c', { seg: 6, rough: 0.1, mat: MAT.CHITIN, max: 0 });
    } else {
      k.ball('head', [x * 0.033, Y(1.678), Z + 0.097], [0.013, 0.01, 0.01], o.eye || '#ffdf6b', { seg: 6, glow: o.eyeGlow, max: 0 });
    }
    // Eyebrow
    if (!o.noBrows) k.box('head', [x * 0.034, Y(1.696), Z + 0.104], [0.028, 0.007, 0.01], o.hair || '#3a271a', { rot: [0, x * -0.18, x * 0.08], mat: MAT.FUR, rough: 0.92, max: 0 });
    // Sculpted ear
    k.ball('head', [x * 0.084, Y(1.658), Z + 0.004], [0.014, 0.029, 0.02], skin, { seg: 6, mat: skinMat, max: 0 });
  }
}

export function skirt(k, y0, y1, r0, r1, c, o = {}) {
  const Z = o.oz || 0, n = o.n || 12, pleats = o.pleats ?? 10, pAmp = o.pleatAmp ?? 0.042;
  k.tube([
    { p: [0, y0, Z], r: [r0, r0 * 0.78], b: 'hips' },
    { p: [0, y0 + (y1 - y0) * 0.35, Z], r: [r0 + (r1 - r0) * 0.35, (r0 + (r1 - r0) * 0.35) * 0.84], b: 'hips' },
    { p: [0, y0 + (y1 - y0) * 0.7, Z], r: [r0 + (r1 - r0) * 0.72, (r0 + (r1 - r0) * 0.72) * 0.9], b: 'hips' },
    { p: [0, y1, Z], r: [r1, r1 * 0.94], b: 'hips' },
  ], {
    c, seg: n, capA: false, capB: false, mat: MAT.CLOTH, rough: 0.92,
    profile: pleats ? (a, f) => 1 + Math.sin(a * pleats) * pAmp * f : undefined,
    ...o,
  });
}

export function legs(P, t, amp, knee, o = {}) { // t in loops
  const a = t * TAU;
  for (const [n, ph] of [['R', 0], ['L', Math.PI]]) {
    const s = S(a + ph), c = C(a + ph);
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
