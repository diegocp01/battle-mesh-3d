import { MAT, Skeleton } from '../modelkit.js';
import { CLIP } from '../../shared/units.js';
import { bump, seg } from './human.js';
import { BR, DARK_LEATHER, GOLD, LEATHER, M, STEEL } from './soldiers.js';
import { S, C, TAU, mix, gait, TROT, GALLOP, toppleBeast, flailBeast, bugLegs, bugGait, bugCurl } from './beasts-common.js';

// ---------------------------------------------------------------- giant ant
const ANT_L = [
  [[0.05, 0.2, 0.1], [0.24, 0.3, 0.24], [0.4, 0, 0.36]],
  [[0.055, 0.2, 0.03], [0.29, 0.31, 0.03], [0.47, 0, 0.02]],
  [[0.05, 0.2, -0.05], [0.24, 0.31, -0.17], [0.4, 0, -0.38]],
];

export const ant = {
  scale: 0.52,
  skeleton() {
    const s = new Skeleton()
      .bone('body', null, 0, 0.21, 0)
      .bone('ahead', 'body', 0, 0.23, 0.17)
      .bone('manR', 'ahead', -0.05, 0.2, 0.34)
      .bone('manL', 'ahead', 0.05, 0.2, 0.34)
      .bone('gas', 'body', 0, 0.23, -0.12);
    bugLegs(s, null, null, ANT_L);
    return s;
  },
  build(k) {
    const A = '#642311', AL = '#8a371a', AD = '#2f0e06', AB = '#140603', RIM = '#d8a23c';
    const o = { rough: 0.22, mat: MAT.CHITIN }, oDark = { rough: 0.16, mat: MAT.CHITIN };

    // Core armored mesosoma (thorax) — lean at LOD 2, richly plated at LOD 1 & 0
    k.tube([
      { p: [0, 0.216, 0.164], r: [0.038, 0.038] },
      { p: [0, 0.242, 0.098], r: [0.078, 0.082] },
      { p: [0, 0.23, 0.015], r: [0.056, 0.06] },
      { p: [0, 0.226, -0.048], r: [0.064, 0.068] },
      { p: [0, 0.205, -0.096], r: [0.028, 0.028] },
    ], { b: 'body', c: A, back: AL, belly: AD, seg: 11, ...o });

    // Overlapping stepped dorsal thoracic armor plates (pronotum, mesonotum, propodeum)
    k.ball('body', [0, 0.278, 0.096], [0.086, 0.058, 0.078], AL, { seg: 10, to: 0.62, rot: [-0.14, 0, 0], max: 1, ...o });
    k.ball('body', [0, 0.256, 0.016], [0.066, 0.048, 0.056], A, { seg: 9, to: 0.62, rot: [-0.08, 0, 0], max: 1, ...o });
    k.ball('body', [0, 0.25, -0.048], [0.072, 0.052, 0.058], AL, { seg: 9, to: 0.62, rot: [0.12, 0, 0], max: 1, ...o });
    // Dark chitin suture collar ridges between thoracic shields
    k.torus('body', [0, 0.235, 0.048], [0.065, 0.069], 0.007, AD, { rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 4, max: 0, ...oDark });
    k.torus('body', [0, 0.228, -0.018], [0.06, 0.064], 0.006, AD, { rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 4, max: 0, ...oDark });

    // Twin wicked swept-back dorsal pronotal spines + rear propodeal spines (iconic army-ant silhouette)
    for (const x of [-1, 1]) {
      k.tube([
        { p: [x * 0.046, 0.296, 0.094], r: 0.02, c: AL },
        { p: [x * 0.088, 0.348, 0.044], r: 0.013, c: A },
        { p: [x * 0.114, 0.378, -0.024], r: 0.0025, c: AB },
      ], { b: 'body', seg: 6, max: 1, ...oDark });
      k.tube([
        { p: [x * 0.036, 0.272, -0.062], r: 0.012, c: A },
        { p: [x * 0.062, 0.312, -0.106], r: 0.007, c: AD },
        { p: [x * 0.072, 0.326, -0.14], r: 0.002, c: AB },
      ], { b: 'body', seg: 5, max: 0, ...oDark });
    }

    // Smoothly bridged petiole & post-petiole waist nodes connecting thorax to gaster
    k.tube([
      { p: [0, 0.206, -0.092], r: 0.024, b: 'body' },
      { p: [0, 0.214, -0.122], r: 0.02, b: 'gas' },
      { p: [0, 0.226, -0.158], r: 0.032, b: 'gas' },
    ], { c: AD, seg: 7, max: 1, ...oDark });
    k.ball('body', [0, 0.236, -0.112], [0.029, 0.048, 0.024], AD, { seg: 8, rot: [-0.22, 0, 0], max: 1, ...oDark });
    k.ball('gas', [0, 0.236, -0.146], [0.037, 0.044, 0.026], AL, { seg: 8, rot: [-0.1, 0, 0], max: 0, ...o });
    k.torus('gas', [0, 0.218, -0.131], [0.024, 0.024], 0.004, RIM, { rot: [Math.PI / 2, 0, 0], seg: 9, tseg: 4, rough: 0.28, metal: 0.65, mat: MAT.GOLD, max: 0 });

    // Sharply tapered teardrop glossy gaster with overlapping iridescent chitin tergites & golden sensory rims
    const gY = 0.242, gZ = -0.315, gRx = 0.122, gRy = 0.114, gRz = 0.184;
    const gRad = (dz) => {
      const s = Math.sqrt(Math.max(0.02, 1 - (dz / gRz) ** 2));
      const back = Math.max(0, -dz / gRz);
      const t = 1 - back * back * 0.34;
      return [gRx * s * t, gRy * s * t];
    };
    k.ball('gas', [0, gY, gZ], [gRx, gRy, gRz], '#b8b8b8', {
      team: 0.9, seg: 14, ...o,
      deform(pt) {
        const back = Math.max(0, -pt.z / gRz);
        const t = 1 - back * back * 0.34;
        pt.x *= t; pt.y *= t;
      },
    });
    const tergDz = [0.095, 0.028, -0.038, -0.102];
    tergDz.forEach((dz, i) => {
      const [rxF, ryF] = gRad(dz + 0.017);
      const [rxR, ryR] = gRad(dz - 0.014);
      k.tube([
        { p: [0, gY, gZ + dz + 0.017], r: [rxF + 0.0025, ryF + 0.0025] },
        { p: [0, gY, gZ + dz - 0.014], r: [rxR + 0.0075, ryR + 0.0075] },
      ], { b: 'gas', c: i % 2 ? AD : '#240b05', seg: 13, capA: false, capB: false, subdiv: 1, max: i < 3 ? 1 : 0, ...oDark });
      k.torus('gas', [0, gY, gZ + dz - 0.015], [rxR + 0.006, ryR + 0.006], 0.0038, RIM, {
        rot: [Math.PI / 2, 0, 0], seg: 13, tseg: 4, rough: 0.28, metal: 0.72, mat: MAT.GOLD, max: 0,
      });
    });

    // Venomous curved tail stinger + subtle emerald venom bead at tip
    k.tube([
      { p: [0, 0.24, -0.468], r: 0.022, c: AD },
      { p: [0, 0.234, -0.508], r: 0.012, c: AB },
      { p: [0, 0.218, -0.562], r: 0.0022, c: '#180905' },
    ], { b: 'gas', seg: 7, max: 1, ...oDark });
    k.ball('gas', [0, 0.219, -0.558], [0.0055, 0.0055, 0.0085], '#6cff3a', { seg: 6, rough: 0.06, glow: 1.1, mat: MAT.CHITIN, max: 0 });

    // Sculpted heart-shaped warrior head capsule with occipital cleft, mandibulary ridges, eyes & ocelli
    k.ball('ahead', [0, 0.238, 0.262], [0.114, 0.086, 0.112], A, {
      seg: 14, ...o,
      deform(pt) {
        const zn = pt.z / 0.112, xn = Math.abs(pt.x) / 0.114;
        pt.x *= 1 + (zn < 0 ? -zn * 0.18 : -zn * 0.22);
        const cleft = Math.max(0, (-zn - 0.15) / 0.85) * Math.max(0, 1 - xn / 0.55);
        pt.z += cleft * 0.026;
        pt.y -= cleft * 0.012;
        if (pt.y < 0) pt.y *= 0.84;
      },
    });
    // Clypeus armored nose-plate between mandible sockets
    k.ball('ahead', [0, 0.228, 0.346], [0.044, 0.032, 0.032], AL, { seg: 8, max: 0, ...o });
    // 3 tiny jewel-like ocelli in triangular formation on the dorsal crown
    for (const [ox, oy, oz] of [[0, 0.316, 0.3], [-0.024, 0.32, 0.272], [0.024, 0.32, 0.272]]) {
      k.ball('ahead', [ox, oy, oz], 0.0085, '#ffa226', { seg: 6, rough: 0.06, glow: 0.8, mat: MAT.CHITIN, max: 0 });
    }

    for (const [n, x] of [['R', -1], ['L', 1]]) {
      // Mandibulary / frontal carinae armor ridges
      k.tube([
        { p: [x * 0.026, 0.296, 0.314], r: [0.012, 0.01] },
        { p: [x * 0.058, 0.276, 0.34], r: [0.014, 0.011] },
        { p: [x * 0.072, 0.224, 0.34], r: [0.018, 0.014] },
      ], { b: 'ahead', c: AL, seg: 6, max: 1, ...o });

      // Large glossy domed compound eyes set in dark ocular sockets
      k.ball('ahead', [x * 0.088, 0.264, 0.284], [0.025, 0.032, 0.04], AD, { seg: 8, max: 0, ...oDark });
      k.ball('ahead', [x * 0.092, 0.266, 0.288], [0.024, 0.03, 0.038], '#0e0706', { seg: 10, rough: 0.05, metal: 0.16, mat: MAT.CHITIN, max: 1 });

      // Multi-serrated jagged battle mandibles (3 distinct inner teeth per mandible!)
      k.tube([
        { p: [x * 0.056, 0.205, 0.328], r: [0.024, 0.028] },
        { p: [x * 0.086, 0.198, 0.398], r: [0.02, 0.024] },
        { p: [x * 0.062, 0.194, 0.456], r: [0.014, 0.018] },
        { p: [x * 0.014, 0.19, 0.484], r: [0.003, 0.004] },
      ], { b: 'man' + n, c: AD, seg: 7, ...oDark });
      // 3 jagged inner serration teeth rooted solidly into mandible blade
      k.limb('man' + n, [x * 0.068, 0.198, 0.376], [x * 0.034, 0.196, 0.386], 0.011, 0.002, AB, { seg: 5, max: 0, ...oDark });
      k.limb('man' + n, [x * 0.072, 0.196, 0.415], [x * 0.032, 0.194, 0.428], 0.011, 0.002, AB, { seg: 5, max: 1, ...oDark });
      k.limb('man' + n, [x * 0.054, 0.193, 0.448], [x * 0.02, 0.192, 0.458], 0.009, 0.002, AB, { seg: 5, max: 0, ...oDark });

      // Delicate articulated maxillary palps beneath mouthparts
      k.tube([
        { p: [x * 0.024, 0.184, 0.334], r: 0.007 },
        { p: [x * 0.034, 0.158, 0.374], r: 0.0055 },
        { p: [x * 0.018, 0.144, 0.404], r: 0.0035 },
      ], { b: 'ahead', c: AL, seg: 5, max: 0, ...o });

      // Elbowed geniculate antennae with sensory club tip
      k.tube([
        { p: [x * 0.032, 0.285, 0.322], r: 0.01 },
        { p: [x * 0.132, 0.378, 0.386], r: 0.008 },
        { p: [x * 0.162, 0.332, 0.505], r: 0.0075 },
        { p: [x * 0.174, 0.306, 0.556], r: 0.0055 },
      ], { b: 'ahead', c: AD, seg: 5, max: 1, ...oDark });
      k.ball('ahead', [x * 0.132, 0.378, 0.386], 0.011, AL, { seg: 6, max: 0, ...o });
    }

    // Core fast legs via bugLegs (LOD 2 stays ultra-fast!) + LOD 0 chitin sockets, knee spurs, tibial barbs & forked claws
    bugLegs(null, k, { r: 0.0195, c: '#481b0d', c2: AD, joint: AL, rough: 0.24, mat: MAT.CHITIN, seg: 6 }, ANT_L);
    ANT_L.forEach((d, i) => {
      for (const [q, x] of [['R', -1], ['L', 1]]) {
        const m = (p) => [p[0] * x, p[1], p[2]];
        const P0 = m(d[0]), P1 = m(d[1]), P2 = m(d[2]);
        const a = 'l' + i + q, ab = a + 'b';
        // Coxa armor socket grounding leg cleanly into thorax
        k.ball('body', P0, [0.022, 0.022, 0.022], AD, { seg: 6, max: 0, ...oDark });
        // Spiked femur knee spur + mid-femur dorsal spine
        k.limb(a, P1, [P1[0] + x * 0.022, P1[1] + 0.028, P1[2] + (i === 0 ? 0.012 : i === 2 ? -0.015 : 0)], 0.011, 0.002, AB, { seg: 5, max: 0, ...oDark });
        const pf = mix(P0, P1, 0.62);
        k.limb(a, pf, [pf[0] + x * 0.012, pf[1] + 0.024, pf[2]], 0.007, 0.0015, AB, { seg: 4, max: 0, ...oDark });
        // Tibial chitin spine barbs
        for (const t of [0.38, 0.68]) {
          const pt = mix(P1, P2, t);
          k.limb(ab, pt, [pt[0] + x * 0.016, pt[1] - 0.008, pt[2] - 0.012], 0.006, 0.0015, AB, { seg: 4, max: 0, ...oDark });
        }
        // Forked hooked tarsal claws gripping ground
        const dx = P2[0] - P1[0], dz = P2[2] - P1[2], len = Math.hypot(dx, dz) || 1;
        const ux = dx / len, uz = dz / len, px = -uz, pz = ux;
        for (const s of [-1, 1]) {
          k.tube([
            { p: [P2[0] - ux * 0.008, 0.022, P2[2] - uz * 0.008], r: 0.0055 },
            { p: [P2[0] + ux * 0.014 + px * s * 0.014, 0.018, P2[2] + uz * 0.014 + pz * s * 0.014], r: 0.004 },
            { p: [P2[0] + ux * 0.024 + px * s * 0.02, 0.004, P2[2] + uz * 0.024 + pz * s * 0.02], r: 0.0012 },
          ], { b: ab, c: AB, seg: 5, max: 0, ...oDark });
        }
      }
    });
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    if (clip === CLIP.DIE) return bugCurl(P, seg(t, 0.05, 0.8), 3, -0.03);
    if (clip === CLIP.AIR) { bugGait(P, t * 3, 3, 0.5, 0.6); return; }
    if (clip === CLIP.RISE) return bugCurl(P, 1 - seg(t, 0.1, 0.9), 3, -0.03);
    if (clip === CLIP.IDLE) { P.r('ahead', s * 0.08, S(a * 2) * 0.12); P.r('gas', s * 0.05); return; }
    if (clip === CLIP.ATTACK) {
      const h = bump(t, 0.1, 0.48, 0.9), o = bump(t, 0, 0.3, 0.5);
      P.r('body', -0.25 * o); P.m('body', 0, 0.02, 0.07 * h); P.r('ahead', -0.4 * o + 0.25 * h);
      P.r('manR', 0, -0.7 * o); P.r('manL', 0, 0.7 * o); P.r('gas', 0.6 * h); return;
    }
    bugGait(P, t, 3, 0.38, 0.35); P.r('ahead', 0, s * 0.08); P.r('gas', S(a * 2) * 0.05, -s * 0.06); P.m('body', 0, S(a * 2) * 0.008, 0);
  },
};

// ---------------------------------------------------------------- giant spider
const SPI_L = [
  [[0.2, 0.52, 0.34], [0.62, 1.02, 0.78], [0.95, 0, 1.28], [0.85, 0.55, 1.08]],
  [[0.24, 0.52, 0.18], [0.86, 1.08, 0.36], [1.3, 0, 0.56], [1.16, 0.55, 0.47]],
  [[0.24, 0.52, 0.02], [0.86, 1.05, -0.14], [1.3, 0, -0.36], [1.16, 0.52, -0.25]],
  [[0.2, 0.52, -0.12], [0.62, 1.05, -0.62], [0.95, 0, -1.22], [0.84, 0.55, -0.98]],
];

export const spider = {
  scale: 0.46,
  skeleton() {
    const s = new Skeleton()
      .bone('body', null, 0, 0.52, 0.1)
      .bone('abd', 'body', 0, 0.58, -0.18)
      .bone('fanR', 'body', -0.07, 0.45, 0.48)
      .bone('fanL', 'body', 0.07, 0.45, 0.48);
    bugLegs(s, null, null, SPI_L);
    return s;
  },
  build(k) {
    const B = '#27211d', BD = '#14100e', L = '#5b4636', LA = '#866442', TEAM_BASE = '#d4d4d4';
    const fur = { rough: 0.88, mat: MAT.FUR }, chit = { rough: 0.25, mat: MAT.CHITIN };

    // Sculpted cephalothorax (prosoma) with fovea furrow & radiating carapace muscle lobes
    k.ball('body', [0, 0.535, 0.18], [0.27, 0.18, 0.34], B, {
      seg: 14, ...fur,
      deform(pt) {
        const zn = pt.z / 0.34;
        if (zn > 0.25) pt.x *= 1 - (zn - 0.25) * 0.18;
        if (pt.y > 0.04) {
          const dFov = Math.hypot(pt.x / 0.08, (pt.z + 0.04) / 0.11);
          if (dFov < 1) pt.y -= (1 - dFov * dFov) * 0.028;
          const ang = Math.atan2(pt.x, pt.z + 0.04);
          pt.y += Math.cos(ang * 8) * 0.008 * Math.min(1, dFov);
        }
      },
    });
    // Raised glossy cephalic carapace shield + sunken fovea pit + radiating thoracic ridges
    k.ball('body', [0, 0.615, 0.31], [0.162, 0.118, 0.182], L, { seg: 11, to: 0.66, max: 1, ...chit });
    k.ball('body', [0, 0.695, 0.14], [0.036, 0.018, 0.056], BD, { seg: 7, max: 0, ...chit });
    const legZ = [0.33, 0.18, 0.02, -0.11];
    for (const x of [-1, 1]) {
      legZ.forEach((lz, idx) => {
        const rx = idx === 1 || idx === 2 ? 0.235 : 0.195;
        k.tube([
          { p: [x * 0.042, 0.688, 0.14], r: 0.012 },
          { p: [x * rx * 0.62, 0.665, 0.14 + (lz - 0.14) * 0.55], r: 0.016 },
          { p: [x * rx, 0.578, lz], r: 0.014 },
        ], { b: 'body', c: BD, seg: 5, max: 0, ...chit });
      });
    }
    // Smooth 2-bone pedicel waist bridging cephalothorax and abdomen
    k.tube([
      { p: [0, 0.54, -0.11], r: 0.095, b: 'body' },
      { p: [0, 0.565, -0.185], r: 0.076, b: 'abd' },
      { p: [0, 0.605, -0.26], r: 0.125, b: 'abd' },
    ], { c: BD, seg: 8, max: 1, ...chit });

    // Iconic high-contrast armored predator abdomen with vivid team-colored tribal hourglass carapace
    const aY = 0.69, aZ = -0.6, aRx = 0.41, aRy = 0.36, aRz = 0.54;
    const abdPt = (dz, phi, off = 0.014) => {
      const s = Math.sqrt(Math.max(0.02, 1 - (dz / aRz) ** 2));
      const back = Math.max(0, -dz / aRz);
      const t = 1 - back * back * 0.22;
      const rx = aRx * s * t + off, ry = aRy * s * t + off;
      return [S(phi) * rx, aY + C(phi) * ry, aZ + dz];
    };
    k.ball('abd', [0, aY, aZ], [aRx, aRy, aRz], B, {
      seg: 16, ...fur,
      deform(pt) {
        const back = Math.max(0, -pt.z / aRz);
        const t = 1 - back * back * 0.22;
        pt.x *= t; pt.y *= t;
      },
    });
    // Glossy obsidian dorsal carapace saddle shield
    k.ball('abd', [0, 0.77, -0.59], [0.345, 0.295, 0.46], BD, { seg: 14, to: 0.56, max: 1, ...chit });
    // Vivid team-colored hourglass emblem proud of the dark carapace (pops from overhead at every LOD!)
    k.ball('abd', [0, 0.855, -0.44], [0.22, 0.215, 0.185], TEAM_BASE, { seg: 12, to: 0.52, team: 0.98, ...chit });
    k.ball('abd', [0, 0.86, -0.6], [0.088, 0.218, 0.115], TEAM_BASE, { seg: 9, to: 0.5, team: 0.98, max: 1, ...chit });
    k.ball('abd', [0, 0.845, -0.76], [0.195, 0.218, 0.205], TEAM_BASE, { seg: 12, to: 0.52, team: 0.98, ...chit });
    // Sculpted lateral team-colored tribal slash bands + 4 pairs of raised dark chitin chevron ribs
    for (const x of [-1, 1]) {
      k.tube([
        { p: abdPt(0.18, x * 0.62, 0.012), r: [0.036, 0.014] },
        { p: abdPt(-0.04, x * 0.76, 0.015), r: [0.044, 0.016] },
        { p: abdPt(-0.26, x * 0.66, 0.012), r: [0.028, 0.012] },
      ], { b: 'abd', c: TEAM_BASE, team: 0.98, seg: 7, max: 1, ...chit });
      for (let i = 0; i < 4; i++) {
        const zH = 0.26 - i * 0.165;
        k.tube([
          { p: abdPt(zH, x * 0.24, 0.022), r: 0.022 },
          { p: abdPt(zH - 0.085, x * 0.68, 0.02), r: 0.026 },
          { p: abdPt(zH - 0.155, x * 1.12, 0.01), r: 0.01 },
        ], { b: 'abd', c: BD, seg: 6, max: i < 2 ? 1 : 0, ...chit });
      }
      // Subtle glossy chitin dorsal flank tubercles
      for (const [dz, phi] of [[0.1, 0.44], [-0.14, 0.48], [-0.32, 0.36]]) {
        k.ball('abd', abdPt(dz, x * phi, 0.016), [0.024, 0.02, 0.032], LA, { seg: 6, max: 0, ...chit });
      }
      // 4 articulated rear silk spinnerets (outer 2-segment pair + inner converging pair)
      k.tube([
        { p: [x * 0.085, 0.61, -1.03], r: 0.036 },
        { p: [x * 0.125, 0.58, -1.14], r: 0.026 },
        { p: [x * 0.145, 0.555, -1.23], r: 0.01 },
      ], { b: 'abd', c: L, seg: 6, max: 1, ...fur });
      k.tube([
        { p: [x * 0.038, 0.565, -1.04], r: 0.026 },
        { p: [x * 0.052, 0.54, -1.135], r: 0.015 },
        { p: [x * 0.042, 0.525, -1.19], r: 0.007 },
      ], { b: 'abd', c: BD, seg: 6, max: 0, ...chit });
    }
    k.ball('abd', [0, 0.555, -1.06], [0.024, 0.02, 0.024], '#e4ebe6', { seg: 6, rough: 0.35, max: 0 });

    // Fuzzy overhanging brow ridges + 8 gleaming ruby-crimson predator eyes in dark chitin sockets
    for (const [ex, ey, ez, er, sx, sz] of [
      [0.052, 0.648, 0.482, 0.042, 0.05, 0.47],
      [0.122, 0.628, 0.442, 0.029, 0.116, 0.432],
      [0.056, 0.706, 0.408, 0.024, 0.054, 0.398],
      [0.148, 0.656, 0.378, 0.023, 0.14, 0.372],
    ]) {
      for (const m of [-1, 1]) {
        k.ball('body', [sx * m, ey, sz], er * 1.24, BD, { seg: 7, max: 0, ...chit });
        k.ball('body', [ex * m, ey, ez], er, '#ff2212', { seg: 8, rough: 0.04, mat: MAT.CHITIN, glow: 1.05, max: ex < 0.13 && ey < 0.66 ? 1 : 0 });
      }
    }
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      // Overhanging fuzzy scowling brow ridge
      k.tube([
        { p: [x * 0.012, 0.718, 0.468], r: 0.02 },
        { p: [x * 0.105, 0.698, 0.448], r: 0.026 },
        { p: [x * 0.162, 0.672, 0.365], r: 0.018 },
      ], { b: 'body', c: B, seg: 6, max: 1, ...fur });

      // Massive muscular chelicerae, glistening curved black venom fangs & emerald venom-glint tips
      k.ball('fan' + n, [x * 0.082, 0.465, 0.51], [0.072, 0.118, 0.088], L, { seg: 9, max: 1, ...fur });
      k.ball('fan' + n, [x * 0.082, 0.47, 0.54], [0.052, 0.088, 0.06], BD, { seg: 7, max: 0, ...chit });
      k.tube([
        { p: [x * 0.082, 0.385, 0.548], r: 0.036 },
        { p: [x * 0.076, 0.275, 0.575], r: 0.022 },
        { p: [x * 0.042, 0.178, 0.515], r: 0.004 },
      ], { b: 'fan' + n, c: '#090707', seg: 7, rough: 0.08, mat: MAT.CHITIN });
      k.ball('fan' + n, [x * 0.044, 0.186, 0.518], [0.0095, 0.016, 0.0095], '#38ff5a', { seg: 6, rough: 0.06, glow: 1.35, mat: MAT.CHITIN, max: 0 });

      // Thick bristled sensory pedipalps with chitinous knee band, bristles & dark claw tip
      k.tube([
        { p: [x * 0.165, 0.5, 0.4], r: 0.042 },
        { p: [x * 0.245, 0.59, 0.59], r: 0.038 },
        { p: [x * 0.22, 0.46, 0.75], r: 0.03 },
        { p: [x * 0.18, 0.29, 0.8], r: 0.018 },
      ], { b: 'body', c: L, seg: 7, max: 1, ...fur });
      k.ball('body', [x * 0.245, 0.59, 0.59], 0.044, LA, { seg: 6, max: 0, ...chit });
      k.limb('body', [x * 0.18, 0.295, 0.798], [x * 0.155, 0.238, 0.828], 0.014, 0.003, BD, { seg: 5, max: 0, ...chit });
      k.limb('body', [x * 0.23, 0.51, 0.68], [x * 0.285, 0.48, 0.72], 0.007, 0.0015, BD, { seg: 4, max: 0, ...chit });
      k.limb('body', [x * 0.205, 0.39, 0.77], [x * 0.25, 0.35, 0.81], 0.006, 0.0015, BD, { seg: 4, max: 0, ...chit });
    }

    // 8 articulated legs: core via bugLegs + banded chitin armor, prickly femur/tibia bristles & hooked tarsal claws
    bugLegs(null, k, { r: 0.06, c: B, c2: L, joint: LA, rough: 0.82, mat: MAT.FUR, seg: 7 }, SPI_L);
    SPI_L.forEach((d, i) => {
      for (const [q, x] of [['R', -1], ['L', 1]]) {
        const m = (p) => [p[0] * x, p[1], p[2]];
        const P0 = m(d[0]), P1 = m(d[1]), P2 = m(d[2]), P3 = m(d[3]);
        const a = 'l' + i + q, ab = a + 'b';
        // Coxa socket + banded patella/tibia chitin armor segments
        k.ball('body', P0, 0.068, BD, { seg: 6, max: 0, ...chit });
        k.ball(a, P1, 0.064, LA, { seg: 8, max: 1, ...chit });
        k.ball(ab, P3, 0.052, LA, { seg: 7, max: 1, ...chit });
        // High-contrast banded chitinous cuffs along femur & tibia
        const fMid = mix(P0, P1, 0.55), tMid = mix(P1, P3, 0.5);
        k.ball(a, fMid, 0.06, BD, { seg: 7, max: 0, ...chit });
        k.ball(ab, tMid, 0.048, BD, { seg: 7, max: 0, ...chit });
        // Prickly leg bristles / spines along femurs & tibiae
        for (const t of [0.34, 0.64, 0.84]) {
          const pf = mix(P0, P1, t);
          k.limb(a, pf, [pf[0] + x * 0.036, pf[1] + 0.072, pf[2] - 0.024], 0.0095, 0.0018, BD, { seg: 4, max: 0, ...chit });
        }
        for (const t of [0.36, 0.72]) {
          const pt = mix(P1, P3, t);
          k.limb(ab, pt, [pt[0] + x * 0.048, pt[1] + 0.025, pt[2] - 0.02], 0.0085, 0.0018, BD, { seg: 4, max: 0, ...chit });
        }
        // Twin hooked curved tarsal claws at each foot
        const dx = P2[0] - P3[0], dz = P2[2] - P3[2], len = Math.hypot(dx, dz) || 1;
        const ux = dx / len, uz = dz / len, px = -uz, pz = ux;
        for (const s of [-1, 1]) {
          k.tube([
            { p: [P2[0] - ux * 0.012, 0.042, P2[2] - uz * 0.012], r: 0.013 },
            { p: [P2[0] + ux * 0.032 + px * s * 0.022, 0.032, P2[2] + uz * 0.032 + pz * s * 0.022], r: 0.009 },
            { p: [P2[0] + ux * 0.052 + px * s * 0.03, 0.008, P2[2] + uz * 0.052 + pz * s * 0.03], r: 0.0025 },
          ], { b: ab, c: BD, seg: 5, max: 0, ...chit });
        }
      }
    });
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    if (clip === CLIP.DIE) return bugCurl(P, seg(t, 0.05, 0.85), 4, -0.1);
    if (clip === CLIP.RISE) return bugCurl(P, 1 - seg(t, 0.1, 0.9), 4, -0.1);
    if (clip === CLIP.AIR) {
      P.r('body', -0.35);
      for (const q of ['R', 'L']) {
        const x = q === 'R' ? -1 : 1;
        P.r('l0' + q, 0, 0, 0.6 * x); P.r('l1' + q, 0, 0, 0.4 * x); P.r('l3' + q, 0, 0.5 * x, -0.1 * x);
      }
      P.r('fanR', -0.6); P.r('fanL', -0.6); return;
    }
    if (clip === CLIP.IDLE) { P.m('body', 0, s * 0.02, 0); P.r('l0R', 0, 0, -Math.max(0, s) * 0.12); P.r('abd', s * 0.03); return; }
    if (clip === CLIP.ATTACK) {
      const w = bump(t, 0, 0.3, 0.5), h = bump(t, 0.34, 0.5, 0.95);
      P.r('body', -0.5 * w + 0.25 * h); P.m('body', 0, 0.12 * w, 0.28 * h);
      for (const q of ['R', 'L']) { const x = q === 'R' ? -1 : 1; P.r('l0' + q, 0, -0.3 * x * w, 0.7 * x * w); }
      P.r('fanR', -0.9 * w); P.r('fanL', -0.9 * w); return;
    }
    if (clip === CLIP.SPECIAL) { const w = bump(t, 0, 0.45, 0.9); P.r('body', 0.35 * w); P.r('abd', -1.2 * w); P.m('body', 0, 0.1 * w, 0); return; }
    bugGait(P, t, 4, 0.34, 0.24); P.m('body', 0, S(a * 2) * 0.02, 0); P.r('body', 0, s * 0.04); P.r('abd', S(a * 2) * 0.03);
  },
};

// ---------------------------------------------------------------- dire war-wolf
export const wolf = {
  scale: 0.76,
  skeleton() {
    const s = new Skeleton()
      .bone('body', null, 0, 0.62, 0)
      .bone('neck', 'body', 0, 0.72, 0.36)
      .bone('whead', 'neck', 0, 0.9, 0.58)
      .bone('jaw', 'whead', 0, 0.85, 0.66)
      .bone('tail', 'body', 0, 0.68, -0.5)
      .bone('tail2', 'tail', 0, 0.55, -0.72);
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      s.bone('legF' + n, 'body', x * 0.1, 0.56, 0.3)
        .bone('legF' + n + '2', 'legF' + n, x * 0.1, 0.3, 0.27)
        .bone('legH' + n, 'body', x * 0.1, 0.6, -0.36)
        .bone('legH' + n + '2', 'legH' + n, x * 0.1, 0.32, -0.46);
    }
    return s;
  },
  build(k) {
    const G = '#76716a', GM = '#56514b', D = '#36322e', L = '#cfc6b6';
    const IRON = '#6c747f', IR = { metal: 0.86, rough: 0.34, mat: MAT.STEEL };
    const o = { rough: 0.94, mat: MAT.FUR };

    // Muscular deep-chested dire-wolf torso & arched neck
    k.tube([
      { p: [0, 0.66, -0.57], r: [0.064, 0.074], b: 'body' },
      { p: [0, 0.64, -0.42], r: [0.132, 0.144], b: 'body' },
      { p: [0, 0.62, -0.14], r: [0.116, 0.136], b: 'body' },
      { p: [0, 0.605, 0.16], r: [0.156, 0.198], b: 'body' },
      { p: [0, 0.645, 0.35], r: [0.154, 0.19], b: 'body' },
      { p: [0, 0.75, 0.47], r: [0.126, 0.148], b: 'neck' },
      { p: [0, 0.885, 0.59], r: [0.094, 0.106], b: 'whead' },
    ], { c: G, back: D, belly: L, seg: 14, profile: (a) => 1 + Math.sin(a * 4) * 0.025, ...o });

    // Exact torso cross-section helper for clean non-clipping war harness & saddle-cloth
    const wolfTorso = (z) => {
      if (z < -0.14) {
        const f = Math.max(0, Math.min(1, (z + 0.42) / 0.28));
        return [0.64 - 0.02 * f, 0.132 - 0.016 * f, 0.144 - 0.008 * f];
      }
      if (z < 0.16) {
        const f = (z + 0.14) / 0.3;
        return [0.62 - 0.015 * f, 0.116 + 0.04 * f, 0.136 + 0.062 * f];
      }
      const f = Math.max(0, Math.min(1, (z - 0.16) / 0.19));
      return [0.605 + 0.04 * f, 0.156 - 0.002 * f, 0.198 - 0.008 * f];
    };

    // Pronounced muscular shoulder blades (scapulae) & coiled rear haunches
    for (const x of [-1, 1]) {
      k.ball('body', [x * 0.118, 0.68, 0.29], [0.068, 0.105, 0.125], GM, { seg: 9, rot: [-0.25, x * 0.14, x * -0.12], max: 1, ...o });
      k.ball('body', [x * 0.108, 0.66, -0.37], [0.072, 0.11, 0.135], GM, { seg: 9, rot: [0.22, x * -0.1, x * -0.08], max: 1, ...o });
    }

    // Dramatic layered dorsal hackle / mane fur crest from skull crown down neck, withers & rump (fierce overhead silhouette!)
    const hackles = [
      ['whead', [0, 0.99, 0.59], [0, 1.045, 0.515], [0, 1.008, 0.44], 0.034, D],
      ['neck', [0, 0.905, 0.52], [0, 0.988, 0.445], [0, 0.945, 0.35], 0.044, D],
      ['neck', [0, 0.855, 0.435], [0, 0.95, 0.355], [0, 0.905, 0.255], 0.05, GM],
      ['neck', [0, 0.818, 0.355], [0, 0.916, 0.275], [0, 0.872, 0.18], 0.054, D],
      ['body', [0, 0.812, 0.28], [0, 0.896, 0.21], [0, 0.858, 0.125], 0.046, D],
      ['body', [0, 0.768, -0.3], [0, 0.822, -0.39], [0, 0.78, -0.48], 0.032, D],
    ];
    hackles.forEach(([b, p0, p1, p2, r0, col], idx) => {
      k.tube([
        { p: p0, r: [r0 * 0.72, r0] },
        { p: p1, r: [r0 * 0.52, r0 * 0.76] },
        { p: p2, r: 0.006 },
      ], { b, c: col, seg: 6, max: idx < 5 ? 1 : 0, ...o });
    });
    // Twin flared shoulder hackle ridge locks flanking the withers for wide fierce dire-wolf silhouette
    for (const x of [-1, 1]) {
      k.tube([
        { p: [x * 0.065, 0.81, 0.34], r: 0.038 },
        { p: [x * 0.11, 0.855, 0.24], r: 0.026 },
        { p: [x * 0.12, 0.825, 0.14], r: 0.006 },
      ], { b: 'body', c: D, seg: 5, max: 1, ...o });
    }
    // Dense layered neck & shoulder mane ruff locks framed cleanly around collar
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      k.tube([
        { p: [S(a) * 0.1, 0.75 + C(a) * 0.11, 0.415], r: 0.045 },
        { p: [S(a) * 0.155, 0.72 + C(a) * 0.152, 0.315], r: 0.03 },
        { p: [S(a) * 0.182, 0.69 + C(a) * 0.175, 0.235], r: 0.007 },
      ], { b: 'neck', c: i % 2 ? G : D, seg: 5, max: 0, ...o });
    }

    // Sculpted dire-wolf skull, snarling wrinkled snout bridge, wet black nose, interlocking fangs & curling pink tongue
    k.ball('whead', [0, 0.928, 0.625], [0.104, 0.096, 0.118], G, {
      seg: 12, ...o,
      deform(pt) {
        if (pt.z < 0.02 && Math.abs(pt.x) > 0.05) pt.x *= 1.08;
        if (pt.y > 0.05 && Math.abs(pt.x) < 0.035) pt.y += 0.01;
      },
    });
    k.tube([
      { p: [0, 0.916, 0.67], r: [0.064, 0.056] },
      { p: [0, 0.892, 0.835], r: [0.04, 0.038] },
      { p: [0, 0.888, 0.91], r: [0.026, 0.026] },
    ], { b: 'whead', c: G, back: GM, belly: L, seg: 10, wrinkle: 3.5, wrinkleAmp: 0.055, ...o });
    // Wrinkled snarling snout bridge folds
    for (const [wz, wy, wr] of [[0.745, 0.936, 0.036], [0.788, 0.928, 0.032], [0.83, 0.922, 0.028]]) {
      k.ball('whead', [0, wy, wz], [wr, 0.012, 0.013], D, { seg: 7, max: 0, ...o });
    }
    // Wet glossy black canine nose + twin nostrils
    k.ball('whead', [0, 0.904, 0.916], [0.026, 0.022, 0.024], '#0c0908', { seg: 8, mat: MAT.CHITIN, rough: 0.1, max: 1 });
    // Articulated lower jaw, dark palate & curling pink tongue
    k.tube([
      { p: [0, 0.862, 0.67], r: [0.046, 0.022] },
      { p: [0, 0.844, 0.852], r: [0.026, 0.016] },
    ], { b: 'jaw', c: L, seg: 8, max: 1, ...o });
    k.tube([
      { p: [0, 0.862, 0.74], r: [0.022, 0.009] },
      { p: [0, 0.865, 0.805], r: [0.019, 0.008] },
      { p: [0, 0.848, 0.858], r: [0.013, 0.006] },
    ], { b: 'jaw', c: '#c94c54', seg: 6, rough: 0.22, mat: MAT.SKIN, max: 0 });

    for (const x of [-1, 1]) {
      // Sculpted upright ears with hollowed dark inner ear conch & pale ear-fur tufts
      k.tube([
        { p: [x * 0.056, 0.985, 0.595], r: [0.04, 0.024] },
        { p: [x * 0.072, 1.06, 0.588], r: [0.028, 0.016] },
        { p: [x * 0.084, 1.132, 0.584], r: 0.005 },
      ], { b: 'whead', c: D, seg: 7, ...o });
      k.box('whead', [x * 0.068, 1.045, 0.606], [0.022, 0.058, 0.012], '#2d201d', { rot: [0.06, x * 0.22, x * -0.18], sharp: true, max: 0 });
      k.limb('whead', [x * 0.054, 1.01, 0.614], [x * 0.074, 1.052, 0.612], 0.009, 0.002, L, { seg: 4, max: 0, ...o });
      k.limb('whead', [x * 0.06, 1.028, 0.614], [x * 0.08, 1.068, 0.61], 0.007, 0.002, L, { seg: 4, max: 0, ...o });

      // Sculpted flared cheek-ruff fur tufts framing the dire-wolf face
      k.tube([
        { p: [x * 0.084, 0.902, 0.652], r: 0.036 },
        { p: [x * 0.132, 0.888, 0.605], r: 0.024 },
        { p: [x * 0.16, 0.868, 0.545], r: 0.005 },
      ], { b: 'whead', c: L, seg: 6, max: 1, ...o });
      k.tube([
        { p: [x * 0.078, 0.875, 0.642], r: 0.028 },
        { p: [x * 0.125, 0.855, 0.592], r: 0.018 },
        { p: [x * 0.148, 0.832, 0.54], r: 0.004 },
      ], { b: 'whead', c: G, seg: 5, max: 0, ...o });

      // Fierce glowing amber eyes set in dark sockets under furrowed dark brows
      k.ball('whead', [x * 0.054, 0.952, 0.712], [0.02, 0.018, 0.014], '#181412', { seg: 6, max: 0, ...o });
      k.ball('whead', [x * 0.056, 0.952, 0.718], [0.016, 0.014, 0.014], '#ffbe1f', { seg: 7, rough: 0.08, mat: MAT.CHITIN, glow: 1.05, max: 1 });
      k.ball('whead', [x * 0.059, 0.952, 0.73], [0.004, 0.01, 0.004], '#120a04', { seg: 5, max: 0 });
      k.tube([
        { p: [x * 0.024, 0.964, 0.738], r: 0.013 },
        { p: [x * 0.068, 0.982, 0.706], r: 0.016 },
        { p: [x * 0.084, 0.966, 0.672], r: 0.011 },
      ], { b: 'whead', c: D, seg: 5, max: 1, ...o });

      // Dark upturned snarling lip flews + nostrils + fuller interlocking upper/lower canines & premolars
      k.ball('whead', [x * 0.012, 0.903, 0.935], 0.0055, '#040302', { seg: 5, max: 0 });
      k.tube([
        { p: [x * 0.032, 0.878, 0.885], r: 0.008 },
        { p: [x * 0.042, 0.884, 0.825], r: 0.009 },
        { p: [x * 0.048, 0.876, 0.755], r: 0.007 },
      ], { b: 'whead', c: '#1a1412', seg: 5, rough: 0.35, max: 0 });
      k.limb('whead', [x * 0.026, 0.875, 0.865], [x * 0.024, 0.828, 0.872], 0.0085, 0.0015, '#f6f1de', { mat: MAT.CHITIN, rough: 0.25, seg: 5, max: 0 });
      k.limb('jaw', [x * 0.019, 0.852, 0.835], [x * 0.02, 0.886, 0.844], 0.0075, 0.0015, '#f6f1de', { mat: MAT.CHITIN, rough: 0.25, seg: 5, max: 0 });
      k.limb('whead', [x * 0.032, 0.874, 0.818], [x * 0.031, 0.852, 0.822], 0.006, 0.0015, '#f0ead4', { mat: MAT.CHITIN, rough: 0.28, seg: 4, max: 0 });
      k.limb('whead', [x * 0.01, 0.872, 0.892], [x * 0.01, 0.856, 0.895], 0.0045, 0.0015, '#f0ead4', { mat: MAT.CHITIN, rough: 0.28, seg: 4, max: 0 });
    }

    // Spiked iron-and-leather war collar with forged spikes & embossed hanging faction crest medallion
    k.tube([
      { p: [0, 0.715, 0.425], r: [0.15, 0.172] },
      { p: [0, 0.785, 0.482], r: [0.132, 0.152] },
    ], { b: 'neck', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.56, seg: 14, capA: false, capB: false, subdiv: 1, max: 1 });
    // Forged iron reinforcing trim bands hugging collar edges
    k.tube([
      { p: [0, 0.713, 0.423], r: [0.153, 0.175] },
      { p: [0, 0.725, 0.433], r: [0.15, 0.171] },
    ], { b: 'neck', c: IRON, ...IR, seg: 14, capA: false, capB: false, subdiv: 1, max: 0 });
    k.tube([
      { p: [0, 0.775, 0.474], r: [0.136, 0.156] },
      { p: [0, 0.787, 0.484], r: [0.133, 0.153] },
    ], { b: 'neck', c: IRON, ...IR, seg: 14, capA: false, capB: false, subdiv: 1, max: 0 });
    // 7 outward-radiating forged iron & bronze collar spikes (exact orthonormal collar frame — zero floating!)
    const cP = [0, 0.75, 0.454], cRx = 0.141, cRy = 0.162;
    for (let i = 1; i < 8; i++) {
      const a = i / 8 * TAU, sa = S(a), ca = C(a);
      const bx = sa * cRx, by = -0.632 * ca * cRy, bz = 0.775 * ca * cRy;
      const dl = Math.hypot(bx, by, bz) || 1, nx = bx / dl, ny = by / dl, nz = bz / dl;
      const p0 = [cP[0] + bx - nx * 0.008, cP[1] + by - ny * 0.008, cP[2] + bz - nz * 0.008];
      const p1 = [cP[0] + bx + nx * 0.056, cP[1] + by + ny * 0.056, cP[2] + bz + nz * 0.056];
      k.limb('neck', p0, p1, 0.016, 0.002, i % 2 ? STEEL : GOLD, { ...(i % 2 ? M : BR), seg: 6, max: i === 2 || i === 4 || i === 6 ? 1 : 0 });
    }
    // Hanging embossed bronze-rimmed faction crest medallion at throat (a = 0 -> [0, 0.648, 0.580])
    k.torus('neck', [0, 0.645, 0.578], 0.018, 0.005, GOLD, { ...BR, rot: [0, Math.PI / 2, 0], seg: 8, tseg: 4, max: 0 });
    k.ball('neck', [0, 0.594, 0.594], [0.044, 0.048, 0.018], GOLD, { ...BR, seg: 9, max: 1 });
    k.ball('neck', [0, 0.594, 0.606], [0.032, 0.036, 0.012], '#e2e2e2', { team: 1, metal: 0.35, rough: 0.32, mat: MAT.STEEL, seg: 8, max: 1 });
    k.ball('neck', [0, 0.594, 0.616], 0.009, GOLD, { ...BR, seg: 6, max: 0 });

    // Strapped leather & vivid team-colored heraldic war saddle-cloth hugging the ribcage cleanly
    {
      // Front-to-back z order ensures outward normal (+Y/+flank) faces vFront at LOD 0 and stays team-colored at all LODs!
      const rows = [], zVals = [0.2, 0.08, -0.05, -0.18, -0.3], nAng = 7;
      for (let j = 0; j < zVals.length; j++) {
        const r = [];
        for (let i = 0; i < nAng; i++) {
          const u = i / (nAng - 1) * 2 - 1, ang = u * 1.28;
          // Taper front & back flank corners inward so moving legs stay 100% clear during full gallop
          const z = zVals[j] + (j === 0 ? -Math.abs(u) * 0.045 : j === zVals.length - 1 ? Math.abs(u) * 0.065 : 0);
          const [cy, rx, ry] = wolfTorso(z);
          const isHem = i === 0 || i === nAng - 1;
          r.push({
            p: [S(ang) * (rx + 0.016), cy + C(ang) * (ry + 0.016), z], b: 'body',
            ...(isHem ? { c: GOLD, team: 0, ...BR } : {}),
          });
        }
        rows.push(r);
      }
      k.sheet(rows, '#dcdcdc', { team: 1, mat: MAT.CLOTH, rough: 0.86, thick: 0.013, rimCol: GOLD, subdiv: 1 });
      // Gold brocade trim piping along both flank hems
      for (const s of [-1, 1]) {
        const hem = zVals.map((zv, j) => {
          const z = zv + (j === 0 ? -0.045 : j === zVals.length - 1 ? 0.065 : 0);
          const [cy, rx, ry] = wolfTorso(z);
          return { p: [S(s * 1.28) * (rx + 0.02), cy + C(s * 1.28) * (ry + 0.02), z], r: 0.009 };
        });
        k.tube(hem, { b: 'body', c: GOLD, ...BR, seg: 6, subdiv: 1, max: 1 });
      }
    }
    // Quilted leather spine saddle pad + fitted leather girth straps + brass flank buckles + chest harness strap
    k.tube([
      { p: [0, 0.788, -0.24], r: [0.052, 0.015] },
      { p: [0, 0.793, -0.05], r: [0.058, 0.016] },
      { p: [0, 0.822, 0.13], r: [0.064, 0.016] },
    ], { b: 'body', c: LEATHER, mat: MAT.LEATHER, rough: 0.6, seg: 8, max: 1 });
    for (const [gz, mLod] of [[0.12, 1], [-0.15, 0]]) {
      const [cy, rx, ry] = wolfTorso(gz);
      k.torus('body', [0, cy + 0.006, gz], [rx + 0.019, ry + 0.015], [0.009, 0.015], DARK_LEATHER, {
        mat: MAT.LEATHER, rough: 0.56, rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 5, max: mLod,
      });
      for (const x of [-1, 1]) {
        k.box('body', [x * (rx + 0.025), cy - 0.008, gz], [0.014, 0.042, 0.036], GOLD, { ...BR, max: 0 });
      }
    }
    // Front leather breast-harness strap hugging brisket cleanly below the throat medallion
    for (const x of [-1, 1]) {
      k.tube([
        { p: [x * 0.166, 0.615, 0.12], r: [0.012, 0.015] },
        { p: [x * 0.162, 0.585, 0.35], r: [0.012, 0.015] },
        { p: [x * 0.105, 0.562, 0.485], r: [0.012, 0.015] },
        { p: [0, 0.555, 0.528], r: [0.014, 0.015] },
      ], { b: 'body', c: LEATHER, mat: MAT.LEATHER, rough: 0.6, seg: 6, max: 0 });
    }
    k.torus('body', [0, 0.555, 0.535], 0.021, 0.006, GOLD, { ...BR, rot: [Math.PI / 2, 0, 0], seg: 8, tseg: 4, max: 0 });

    // Lush multi-tuft feathered dire-wolf tail
    k.tube([
      { p: [0, 0.68, -0.52], r: 0.044, b: 'tail' },
      { p: [0, 0.605, -0.68], r: 0.084, b: 'tail' },
      { p: [0, 0.465, -0.845], r: 0.082, b: 'tail2' },
      { p: [0, 0.335, -0.975], r: 0.014, c: D, b: 'tail2' },
    ], { c: G, back: D, belly: L, seg: 10, profile: (a) => 1 + Math.sin(a * 6) * 0.1, ...o });
    // Layered feathered tail fur plumes
    for (const [tb, p0, p1, p2, r0, col, mLod] of [
      ['tail', [0, 0.57, -0.64], [0, 0.49, -0.76], [0, 0.42, -0.85], 0.042, L, 1],
      ['tail2', [0, 0.46, -0.82], [0, 0.37, -0.93], [0, 0.3, -1.03], 0.04, D, 1],
      ['tail', [-0.045, 0.6, -0.67], [-0.068, 0.52, -0.79], [-0.045, 0.45, -0.89], 0.032, G, 0],
      ['tail', [0.045, 0.6, -0.67], [0.068, 0.52, -0.79], [0.045, 0.45, -0.89], 0.032, G, 0],
    ]) {
      k.tube([{ p: p0, r: r0 }, { p: p1, r: r0 * 0.68 }, { p: p2, r: 0.006 }], { b: tb, c: col, seg: 6, max: mLod, ...o });
    }

    // Muscular sinewy legs with feathered hock tufts, sculpted 4-toe paws & curved dark claws
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.tube([
        { p: [x * 0.1, 0.66, 0.3], r: [0.066, 0.096], b: 'legF' + n },
        { p: [x * 0.1, 0.45, 0.29], r: 0.052, b: 'legF' + n },
        { p: [x * 0.1, 0.3, 0.27], r: 0.036, b: 'legF' + n },
        { p: [x * 0.1, 0.26, 0.275], r: 0.034, c: L, b: 'legF' + n + '2' },
        { p: [x * 0.1, 0.06, 0.29], r: 0.028, c: L, b: 'legF' + n + '2' },
        { p: [x * 0.1, 0.024, 0.345], r: [0.038, 0.022], c: L, b: 'legF' + n + '2' },
      ], { c: G, seg: 9, ...o });
      k.tube([
        { p: [x * 0.1, 0.68, -0.36], r: [0.078, 0.118], b: 'legH' + n },
        { p: [x * 0.105, 0.48, -0.35], r: 0.066, b: 'legH' + n },
        { p: [x * 0.105, 0.32, -0.46], r: 0.038, b: 'legH' + n },
        { p: [x * 0.105, 0.28, -0.465], r: 0.035, c: L, b: 'legH' + n + '2' },
        { p: [x * 0.105, 0.07, -0.41], r: 0.028, c: L, b: 'legH' + n + '2' },
        { p: [x * 0.105, 0.024, -0.345], r: [0.038, 0.022], c: L, b: 'legH' + n + '2' },
      ], { c: G, seg: 9, ...o });
      // Feathered elbow & hock fur tufts
      k.limb('legF' + n, [x * 0.1, 0.33, 0.245], [x * 0.1, 0.25, 0.215], 0.022, 0.004, G, { seg: 5, max: 0, ...o });
      k.limb('legH' + n, [x * 0.105, 0.35, -0.475], [x * 0.105, 0.26, -0.51], 0.024, 0.004, G, { seg: 5, max: 0, ...o });
      // Sculpted 4-toe pads + curved dark claws on all 4 paws
      for (const [bName, px0, pz0] of [['legF' + n + '2', x * 0.1, 0.368], ['legH' + n + '2', x * 0.105, -0.322]]) {
        for (const dx of [-0.024, -0.008, 0.008, 0.024]) {
          const inner = Math.abs(dx) < 0.015 ? 0.012 : 0;
          const tx = px0 + dx, tz = pz0 + inner;
          k.ball(bName, [tx, 0.018, tz], [0.011, 0.013, 0.018], L, { seg: 6, max: 0, ...o });
          k.tube([
            { p: [tx, 0.02, tz + 0.01], r: 0.0055 },
            { p: [tx, 0.014, tz + 0.026], r: 0.004 },
            { p: [tx, 0.003, tz + 0.034], r: 0.0012 },
          ], { b: bName, c: '#15110e', mat: MAT.CHITIN, rough: 0.2, seg: 5, max: 0 });
        }
      }
      // Subtle front dewclaw
      k.limb('legF' + n + '2', [x * 0.075, 0.082, 0.296], [x * 0.062, 0.064, 0.305], 0.005, 0.0012, '#15110e', { mat: MAT.CHITIN, seg: 4, max: 0 });
    }
  },
  pose(P, clip, t) {
    const a = t * TAU, s = S(a);
    if (clip === CLIP.DIE) return toppleBeast(P, t, 0.62, 0.15);
    if (clip === CLIP.AIR || clip === CLIP.RISE) return flailBeast(P, t);
    if (clip === CLIP.IDLE) { P.r('neck', s * 0.05, S(a) * 0.2); P.r('tail', 0, s * 0.2); P.r('jaw', 0.15 + S(a * 3) * 0.06); return; }
    if (clip === CLIP.ATTACK) {
      const w = bump(t, 0, 0.28, 0.46), h = bump(t, 0.3, 0.48, 0.95);
      P.r('body', 0.15 * w - 0.4 * h); P.m('body', 0, -0.08 * w + 0.14 * h, -0.1 * w + 0.35 * h);
      P.r('jaw', 0.75 * bump(t, 0.1, 0.4, 0.52)); P.r('neck', -0.2 * h);
      P.r('legFR', -0.9 * h); P.r('legFL', -0.7 * h); P.r('legHR', 0.45 * h); P.r('legHL', 0.35 * h); return;
    }
    if (clip === CLIP.WALK) { gait(P, t, TROT, 0.5, 0.75); P.r('neck', 0.18); P.r('tail', 0.2, s * 0.15); P.m('body', 0, S(a * 2) * 0.012, 0); return; }
    gait(P, t, GALLOP, 1.02, 1.3); P.r('body', S(a + 0.6) * 0.17); P.m('body', 0, S(a) * 0.07, 0); P.r('neck', 0.3 - S(a + 0.6) * 0.18); P.r('tail', 0.8); P.r('jaw', 0.3);
  },
};
