import { MAT, Skeleton } from '../modelkit.js';
import { CLIP } from '../../shared/units.js';
import { arm, bump, humanBody, humanBones, seg } from './human.js';
import { BR, DARK_LEATHER, DARK_STEEL, GOLD, LEATHER, M, STEEL, WOOD } from './soldiers.js';
import { S, C, TAU, mix, gait, TROT, WALK4, GALLOP, toppleBeast, flailBeast } from './beasts-common.js';

const BRONZE = '#c48a3b';
const DARK_BRONZE = '#865824';
const IRON = '#5b636e';
const DARK_WOOD = '#54351e';
const IVORY = '#f2e8d2';
const RUBY = '#d92820';
const BZ = { metal: 0.88, rough: 0.3, mat: MAT.GOLD };
const IR = { metal: 0.82, rough: 0.42, mat: MAT.STEEL };

// Embossed golden heraldic sun-medallion facing along +/-Z (dir='z') or +/-X (dir='x')
function sunMedallion(k, b, p, dir, sign, r, o = {}) {
  const maxMain = o.maxMain ?? 1, maxRay = o.maxRay ?? 0;
  const rays = o.rays ?? 8;
  const isX = dir === 'x';
  const off = (dn, du, dv) => (isX ? [p[0] + sign * dn, p[1] + dv, p[2] + du] : [p[0] + du, p[1] + dv, p[2] + sign * dn]);
  const domeR = isX ? [r * 0.44, r * 0.58, r * 0.58] : [r * 0.58, r * 0.58, r * 0.44];
  k.ball(b, off(r * 0.08, 0, 0), domeR, GOLD, { ...BR, seg: 9, max: maxMain });
  k.torus(b, off(r * 0.04, 0, 0), r * 0.62, r * 0.1, '#f0cc6c', { ...BR, rot: isX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0], seg: 10, tseg: 4, max: maxRay });
  if (o.gem !== false) {
    k.ball(b, off(r * 0.44, 0, 0), r * 0.24, o.gem || RUBY, { seg: 6, rough: 0.14, mat: MAT.CHITIN, max: maxRay });
  }
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * TAU;
    const ca = C(a), sa = S(a);
    k.limb(b, off(r * 0.08, ca * r * 0.52, sa * r * 0.52), off(r * 0.03, ca * r * 1.18, sa * r * 1.18), r * 0.13, r * 0.04, '#ecc65c', { ...BR, seg: 4, max: maxRay });
  }
}

// Fluttering forked swallowtail silk pennon streaming along -Z with gentle wind wave & gold border
function swallowtailPennon(k, b, p0, len, halfH, o = {}) {
  const maxD = o.max ?? 1, waveX = o.waveX ?? 0.06, tiltX = o.tiltX ?? 0, phase = o.phase ?? 0;
  const cols = k.detail === 0 ? 5 : 4;
  for (const sy of [1, -1]) {
    const rows = [[], [], []];
    for (let i = 0; i < cols; i++) {
      const f = i / (cols - 1);
      const z = p0[2] - f * len;
      const wx = S(f * 5.2 + phase) * waveX * f + tiltX * f;
      const wy = S(f * 4.4 + phase) * halfH * 0.14 * f;
      const inner = f <= 0.48 ? 0 : ((f - 0.48) / 0.52) * halfH * 0.62;
      const outer = halfH * (1 - 0.24 * f);
      const mid = (inner + outer) * 0.5;
      rows[0].push({ p: [p0[0] + wx, p0[1] + wy + sy * inner, z], b });
      rows[1].push({ p: [p0[0] + wx + tiltX * 0.12 * sy * f, p0[1] + wy + sy * mid, z], b });
      rows[2].push({ p: [p0[0] + wx + tiltX * 0.24 * sy * f, p0[1] + wy + sy * outer, z], b });
    }
    k.sheet(rows, (v) => (v > 0.85 ? GOLD : '#e8e8e8'), {
      team: 1, mat: MAT.CLOTH, rough: 0.86, thick: o.thick ?? 0.008, rimCol: GOLD, subdiv: 1, max: maxD,
    });
    // Crisp metallic gold trim beading along the outer flying edge
    if (o.goldTrim !== false) {
      const trim = [];
      for (let i = 0; i < cols; i++) {
        const f = i / (cols - 1);
        const z = p0[2] - f * len;
        const wx = S(f * 5.2 + phase) * waveX * f + tiltX * f * (1 + 0.24 * sy);
        const wy = S(f * 4.4 + phase) * halfH * 0.14 * f;
        const outer = halfH * (1 - 0.24 * f);
        trim.push({ p: [p0[0] + wx, p0[1] + wy + sy * outer, z], r: o.trimR ?? 0.006 });
      }
      k.tube(trim, { b, c: GOLD, ...BR, seg: 4, subdiv: 1, max: 0 });
    }
  }
}

// ---------------------------------------------------------------- cavalry
export const cavalry = {
  scale: 1.05,
  skeleton() {
    const s = new Skeleton().bone('body', null, 0, 1.3, 0).bone('neck', 'body', 0, 1.5, 0.62).bone('neck2', 'neck', 0, 1.82, 0.92).bone('hhead', 'neck2', 0, 2.08, 1.08).bone('tail', 'body', 0, 1.45, -0.98).bone('tail2', 'tail', 0, 1.05, -1.18);
    for (const [n, x] of [['R', -1], ['L', 1]]) s.bone('legF' + n, 'body', x * 0.17, 1.12, 0.55).bone('legF' + n + '2', 'legF' + n, x * 0.17, 0.6, 0.57).bone('legH' + n, 'body', x * 0.18, 1.2, -0.68).bone('legH' + n + '2', 'legH' + n, x * 0.18, 0.62, -0.82);
    return humanBones(s, 'body', 0.76, -0.08);
  },
  build(k) {
    const H = '#6d4126', D = '#27180f', back = '#58321b', belly = '#8c5d3c', coat = { mat: MAT.FUR, rough: 0.52 };
    // Sculpted muscular destrier warhorse torso with broad chest, withers & rounded croup
    k.tube([
      { p: [0, 1.37, -1.04], r: [0.11, 0.13], b: 'body' },
      { p: [0, 1.35, -0.82], r: [0.295, 0.305], b: 'body' },
      { p: [0, 1.29, -0.46], r: [0.335, 0.345], b: 'body' },
      { p: [0, 1.24, -0.04], r: [0.31, 0.33], b: 'body' },
      { p: [0, 1.26, 0.42], r: [0.305, 0.355], b: 'body' },
      { p: [0, 1.33, 0.72], r: [0.225, 0.285], b: 'body' },
      { p: [0, 1.37, 0.85], r: [0.13, 0.17], b: 'body' },
    ], { c: H, back, belly, seg: 14, ...coat });

    // Richer muscular contours on shoulders, chest pectorals & haunches (tucked cleanly inside caparison)
    for (const x of [-1, 1]) {
      k.ball('body', [x * 0.2, 1.25, 0.52], [0.125, 0.185, 0.185], H, { seg: 8, ...coat, max: 1 });
      k.ball('body', [x * 0.175, 1.31, -0.64], [0.125, 0.2, 0.23], back, { seg: 9, ...coat, max: 1 });
    }

    // Muscular arched neck with smooth 2-bone transitions
    k.tube([
      { p: [0, 1.35, 0.58], r: [0.2, 0.29], b: 'body' },
      { p: [0, 1.62, 0.8], r: [0.14, 0.22], b: 'neck' },
      { p: [0, 1.88, 0.98], r: [0.105, 0.16], b: 'neck2' },
      { p: [0, 2.07, 1.09], r: [0.09, 0.12], b: 'hhead' },
    ], { c: H, back: D, seg: 11, up: [0, 0, 1], ...coat });

    // ---- Articulated Steel Crinet (overlapping neck-armor lames along the arched neck) ----
    {
      const neckPts = [[0, 1.35, 0.58], [0, 1.62, 0.8], [0, 1.88, 0.98], [0, 2.07, 1.09]];
      const neckRx = [0.2, 0.14, 0.105, 0.09], neckRy = [0.29, 0.22, 0.16, 0.12];
      const sampleNeck = (q) => {
        const s = q * 3, idx = Math.min(2, Math.floor(s)), f = s - idx;
        return {
          p: mix(neckPts[idx], neckPts[idx + 1], f),
          rx: neckRx[idx] + (neckRx[idx + 1] - neckRx[idx]) * f,
          ry: neckRy[idx] + (neckRy[idx + 1] - neckRy[idx]) * f,
        };
      };
      // Tangent T ≈ (0, 0.785, 0.619), dorsal crest normal N ≈ (0, 0.619, -0.785)
      const Ty = 0.785, Tz = 0.619, Ny = 0.619, Nz = -0.785;
      const lameCount = 6;
      for (let l = 0; l < lameCount; l++) {
        const q0 = 0.12 + l * 0.132, q1 = q0 + 0.145;
        const b = l === 0 ? 'body' : l <= 2 ? 'neck' : l <= 4 ? 'neck2' : 'hhead';
        const rows = [];
        for (let r = 0; r < 3; r++) {
          const qr = q0 + (q1 - q0) * (r / 2);
          const sp = sampleNeck(qr);
          // Slight shingle flare at rear/lower edge (r=0) so lames overlap cleanly
          const flare = r === 0 ? 0.028 : r === 1 ? 0.022 : 0.015;
          const row = [];
          const aSteps = k.detail === 0 ? 7 : 5;
          for (let i = 0; i < aSteps; i++) {
            const a = -2.05 + (i / (aSteps - 1)) * 4.1;
            const ca = C(a), sa = S(a);
            const rrX = sp.rx + flare, rrY = sp.ry + flare;
            row.push({
              p: [sa * rrX, sp.p[1] + ca * rrY * Ny, sp.p[2] + ca * rrY * Nz],
              b,
            });
          }
          rows.push(row);
        }
        k.sheet(rows, l % 2 ? '#c4cbd4' : '#9ca4b0', {
          ...M, thick: 0.014, rimCol: GOLD, subdiv: 1, max: 1,
        });
        // Golden dorsal spine trim rib & brass side rivets on each crinet lame
        const sMid = sampleNeck((q0 + q1) * 0.5);
        const crestY = sMid.p[1] + (sMid.ry + 0.032) * Ny, crestZ = sMid.p[2] + (sMid.ry + 0.032) * Nz;
        k.limb(b, [0, crestY - Ty * 0.045, crestZ - Tz * 0.045], [0, crestY + Ty * 0.045, crestZ + Tz * 0.045], 0.012, 0.012, GOLD, { ...BR, seg: 5, max: 0 });
        for (const sx of [-1, 1]) {
          k.ball(b, [sx * (sMid.rx + 0.028), sMid.p[1], sMid.p[2]], 0.009, '#f0cc6c', { ...BR, seg: 5, max: 0 });
        }
        // Leather throat-strap linking the underside of alternate crinet lames
        if (l % 2 === 1) {
          k.tube([
            { p: [-(sMid.rx + 0.015), sMid.p[1] - sMid.ry * 0.45 * Ny, sMid.p[2] - sMid.ry * 0.45 * Nz], r: 0.01 },
            { p: [0, sMid.p[1] - (sMid.ry + 0.02) * Ny, sMid.p[2] - (sMid.ry + 0.02) * Nz], r: 0.01 },
            { p: [sMid.rx + 0.015, sMid.p[1] - sMid.ry * 0.45 * Ny, sMid.p[2] - sMid.ry * 0.45 * Nz], r: 0.01 },
          ], { b, c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.62, seg: 5, subdiv: 1, max: 0 });
        }
      }
    }

    // ---- Contoured Steel Peytral (horse chest armor) with golden fluted trim & heraldic sun-medallion ----
    {
      const peyPt = (u, v, dr = 0) => {
        const a = u * 1.44;
        const rScale = (v < 0.5 ? 0.92 + v * 0.24 : 1.04 - (v - 0.5) * 0.14) + dr;
        const rx = 0.345 * rScale, rz = 0.525 * rScale;
        const yTop = 1.5 - C(a) * 0.04;
        const yBot = 1.16 - C(a) * 0.15;
        return [S(a) * rx, yTop + (yBot - yTop) * v, 0.44 + C(a) * rz];
      };
      const cols = k.detail === 0 ? 11 : 7, rows = [];
      for (let j = 0; j < 5; j++) {
        const v = j / 4, row = [];
        for (let i = 0; i < cols; i++) row.push({ p: peyPt((i / (cols - 1)) * 2 - 1, v), b: 'body' });
        rows.push(row);
      }
      k.sheet(rows, (v) => (v > 0.85 ? '#c8ced6' : '#adb5c0'), {
        ...M, thick: 0.02, rimCol: GOLD, subdiv: 1, max: 1,
      });
      // Rolled golden top & scalloped lower border beading along the peytral
      for (const v of [0.02, 0.98]) {
        const pts = [];
        for (let i = 0; i < 9; i++) pts.push({ p: peyPt((i / 8) * 2 - 1, v, 0.018), r: 0.014 });
        k.tube(pts, { b: 'body', c: GOLD, ...BR, seg: 6, subdiv: 1, max: 1 });
      }
      // Fluted golden radial trim ribs fanning across the steel chest plate
      for (const u of [-0.72, -0.38, 0.38, 0.72]) {
        k.tube([
          { p: peyPt(u * 0.88, 0.08, 0.022), r: [0.01, 0.008] },
          { p: peyPt(u, 0.52, 0.024), r: [0.012, 0.009] },
          { p: peyPt(u * 1.04, 0.94, 0.022), r: [0.009, 0.007] },
        ], { b: 'body', c: GOLD, ...BR, seg: 5, subdiv: 1, max: 0 });
      }
      // Embossed central heraldic sun-medallion on horse chest
      sunMedallion(k, 'body', peyPt(0, 0.5, 0.028), 'z', 1, 0.115, { maxMain: 1, maxRay: 0 });
      // Leather breast-strap ties anchoring the peytral back into the war saddle
      for (const sx of [-1, 1]) {
        k.tube([
          { p: peyPt(sx * 0.96, 0.16, 0.01), r: 0.015 },
          { p: [sx * 0.3, 1.52, 0.34], r: 0.015 },
          { p: [sx * 0.22, 1.62, 0.16], r: 0.014 },
        ], { b: 'body', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.6, seg: 5, max: 0 });
        k.ball('body', peyPt(sx * 0.94, 0.18, 0.024), 0.016, GOLD, { ...BR, seg: 6, max: 0 });
      }
    }

    // ---- Sculpted Horse Head, Steel Chanfron with Eye-Guard Flanges & Forehead Crest Plume ----
    k.tube([
      { p: [0, 2.11, 0.98], r: [0.075, 0.095] },
      { p: [0, 2.08, 1.15], r: [0.098, 0.12] },
      { p: [0, 1.94, 1.37], r: [0.068, 0.08] },
      { p: [0, 1.8, 1.56], r: [0.062, 0.062], c: '#482a18', mat: MAT.LEATHER, rough: 0.45 },
    ], { b: 'hhead', c: H, seg: 11, ...coat });

    // Contoured steel chanfron face armor wrapping forehead, nasal bridge & upper cheeks
    {
      const chRows = [
        [-0.085, -0.045, 0, 0.045, 0.085].map((x) => ({ p: [x, 2.19 - Math.abs(x) * 0.28, 1.14 - Math.abs(x) * 0.35], b: 'hhead' })),
        [-0.096, -0.052, 0, 0.052, 0.096].map((x) => ({ p: [x, 2.09 - Math.abs(x) * 0.22, 1.28 - Math.abs(x) * 0.38], b: 'hhead' })),
        [-0.074, -0.04, 0, 0.04, 0.074].map((x) => ({ p: [x, 1.98 - Math.abs(x) * 0.2, 1.42 - Math.abs(x) * 0.32], b: 'hhead' })),
        [-0.048, -0.025, 0, 0.025, 0.048].map((x) => ({ p: [x, 1.88 - Math.abs(x) * 0.18, 1.52 - Math.abs(x) * 0.2], b: 'hhead' })),
      ];
      k.sheet(chRows, STEEL, { ...M, thick: 0.015, rimCol: GOLD, subdiv: 1, max: 1 });
      // Central golden keel ridge + spiked forehead rondel boss
      k.tube([
        { p: [0, 2.2, 1.15], r: [0.012, 0.012] },
        { p: [0, 2.09, 1.3], r: [0.014, 0.014] },
        { p: [0, 1.88, 1.535], r: [0.01, 0.01] },
      ], { b: 'hhead', c: GOLD, ...BR, seg: 5, subdiv: 1, max: 0 });
      k.ball('hhead', [0, 2.14, 1.24], [0.032, 0.032, 0.022], GOLD, { ...BR, seg: 7, max: 0 });
      k.limb('hhead', [0, 2.14, 1.25], [0, 2.16, 1.31], 0.011, 0.003, '#f0cc6c', { ...BR, seg: 5, max: 0 });
      // Small forehead crest plume (golden socket + jaunty team-colored horsehair feather crest)
      k.tube([{ p: [0, 2.2, 1.12], r: 0.018 }, { p: [0, 2.27, 1.11], r: 0.014 }], { b: 'hhead', c: GOLD, ...BR, seg: 6, max: 1 });
      k.tube([
        { p: [0, 2.26, 1.11], r: 0.016 },
        { p: [0, 2.38, 1.14], r: 0.032 },
        { p: [0, 2.42, 1.02], r: 0.024 },
        { p: [0, 2.34, 0.92], r: 0.007 },
      ], { b: 'hhead', c: '#ececec', team: 1, mat: MAT.FUR, rough: 0.92, seg: 7, max: 1 });
    }

    // Brass-studded leather bridle (noseband, browband, cheek straps) & bit rings
    k.torus('hhead', [0, 1.855, 1.48], [0.068, 0.07], 0.009, DARK_LEATHER, { mat: MAT.LEATHER, rot: [0.92, 0, 0], seg: 10, tseg: 4, max: 0 });
    for (const x of [-1, 1]) {
      // Horse ears + half-cupped steel ear-guards at ear base
      k.limb('hhead', [x * 0.055, 2.17, 1.04], [x * 0.072, 2.33, 1.05], 0.032, 0.005, H, { seg: 6, ...coat, max: 1 });
      k.ball('hhead', [x * 0.058, 2.19, 1.06], [0.036, 0.044, 0.026], STEEL, { ...M, seg: 6, max: 0 });
      // Glossy dark eye framed by sculpted cupped steel eye-guard flange
      k.ball('hhead', [x * 0.088, 2.065, 1.2], [0.015, 0.02, 0.024], '#100a06', { seg: 6, mat: MAT.CHITIN, rough: 0.12, max: 0 });
      k.tube([
        { p: [x * 0.084, 2.105, 1.23], r: [0.014, 0.01] },
        { p: [x * 0.106, 2.095, 1.19], r: [0.018, 0.01] },
        { p: [x * 0.098, 2.045, 1.16], r: [0.014, 0.01] },
      ], { b: 'hhead', c: STEEL, ...M, seg: 6, subdiv: 1, max: 0 });
      k.ball('hhead', [x * 0.042, 1.83, 1.545], [0.012, 0.016, 0.014], '#180f0a', { seg: 5, max: 0 });
      // Bridle cheek strap + brass studs + bit ring
      k.tube([
        { p: [x * 0.074, 2.15, 1.09], r: 0.008 },
        { p: [x * 0.088, 1.99, 1.3], r: 0.008 },
        { p: [x * 0.072, 1.84, 1.46], r: 0.008 },
      ], { b: 'hhead', c: DARK_LEATHER, mat: MAT.LEATHER, seg: 5, max: 0 });
      k.ball('hhead', [x * 0.091, 1.99, 1.3], 0.01, GOLD, { ...BR, seg: 5, max: 0 });
      k.torus('hhead', [x * 0.074, 1.835, 1.46], 0.02, 0.0055, GOLD, { ...BR, rot: [0, 0, Math.PI / 2], seg: 8, tseg: 4, max: 0 });
    }

    // Layered flowing mane locks emerging cleanly along the dorsal crinet ridge + sweeping tail
    for (let i = 0; i < 10; i++) {
      const q = i / 9, b = q < 0.3 ? 'neck' : q < 0.72 ? 'neck2' : 'hhead';
      const p0 = mix([0, 1.62, 0.5], [0, 2.2, 0.95], q);
      k.tube([
        { p: p0, r: [0.024, 0.048] },
        { p: [p0[0] + (i % 2 ? 0.024 : -0.024), p0[1] + 0.06, p0[2] - 0.085], r: [0.02, 0.04] },
        { p: [p0[0] + (i % 2 ? 0.036 : -0.036), p0[1] - 0.01, p0[2] - 0.145], r: 0.006 },
      ], { b, c: D, mat: MAT.FUR, rough: 0.92, seg: 6, max: 1 });
    }
    k.tube([
      { p: [0, 1.46, -0.97], r: 0.048, b: 'tail' },
      { p: [0, 1.34, -1.16], r: 0.084, b: 'tail' },
      { p: [0, 0.96, -1.22], r: 0.09, b: 'tail2' },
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

      // Brass-studded leather reins running from bit ring cleanly outside crinet back to pommel
      k.tube([
        { p: [x * 0.074, 1.84, 1.44], r: 0.0085, b: 'hhead' },
        { p: [x * 0.175, 1.76, 0.88], r: 0.0085, b: 'neck2' },
        { p: [x * 0.165, 1.73, 0.2], r: 0.0085, b: 'body' },
      ], { c: DARK_LEATHER, mat: MAT.LEATHER, seg: 5, max: 0 });
      k.ball('neck2', [x * 0.175, 1.76, 0.88], 0.011, GOLD, { ...BR, seg: 5, max: 0 });

      // Flowing team-colored caparison flank bowing smoothly over the barrel & haunches with metallic gold trim
      const flankX = (v) => 0.235 + Math.pow(v, 0.65) * 0.165;
      const rows = [];
      for (let j = 0; j < 5; j++) {
        const r = [], v = j / 4;
        for (let i = 0; i < 7; i++) {
          const z = -0.98 + i * 0.255;
          const xFlank = x * (flankX(v) + (j === 4 ? S(i * 1.9) * 0.016 : 0));
          const yFlank = 1.57 - v * 0.56 - (j === 4 ? (i % 2) * 0.036 : 0);
          r.push({ p: [xFlank, yFlank, z], b: 'body' });
        }
        rows.push(r);
      }
      k.sheet(rows, (v, u) => {
        const chev = Math.abs(((u * 6) % 1) - 0.5) * 0.14;
        return Math.abs(v - (0.76 - chev)) < 0.07 ? '#f4f0e4' : '#d6d6d6';
      }, { team: 1, mat: MAT.CLOTH, rough: 0.9, thick: 0.015, rimCol: GOLD, subdiv: 1 });

      // Metallic gold embroidered chevron border & hem piping flush along the caparison surface
      const hemPts = [], chevPts = [];
      for (let i = 0; i < 7; i++) {
        const z = -0.98 + i * 0.255;
        hemPts.push({ p: [x * (flankX(1) + 0.005 + S(i * 1.9) * 0.016), 1.015 - (i % 2) * 0.036, z], r: 0.011 });
        const yc = 1.15 + (i % 2 ? 0.055 : -0.04);
        const vc = (1.57 - yc) / 0.56;
        chevPts.push({ p: [x * (flankX(vc) + 0.011), yc, z], r: 0.0085 });
      }
      k.tube(hemPts, { b: 'body', c: GOLD, ...BR, seg: 5, subdiv: 1, max: 1 });
      k.tube(chevPts, { b: 'body', c: '#ecc760', ...BR, seg: 5, subdiv: 1, max: 0 });
      // Gilded hem tassels hanging cleanly from every scallop peak
      for (let i = 0; i < 7; i++) {
        const z = -0.98 + i * 0.255;
        const tx = x * (flankX(1) + 0.007 + S(i * 1.9) * 0.016), ty = 1.005 - (i % 2) * 0.036;
        k.tube([
          { p: [tx, ty, z], r: 0.011 },
          { p: [tx, ty - 0.035, z], r: 0.015 },
          { p: [tx, ty - 0.075, z], r: 0.006 },
        ], { b: 'body', c: GOLD, ...BR, seg: 5, subdiv: 1, max: 0 });
      }

      // Leather stirrup straps hanging cleanly from saddle down to forged steel stirrup irons at rider's boots
      k.tube([
        { p: [x * 0.23, 1.58, 0.04], r: [0.015, 0.007] },
        { p: [x * 0.35, 1.34, 0.13], r: [0.015, 0.007] },
        { p: [x * 0.405, 1.12, 0.19], r: [0.014, 0.007] },
      ], { b: 'body', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.6, seg: 6, max: 1 });
      k.box('body', [x * 0.32, 1.4, 0.1], [0.014, 0.03, 0.026], GOLD, { ...BR, rot: [0, 0, x * 0.42], max: 0 });
      // Forged steel stirrup iron arch + ribbed foot tread
      k.tube([
        { p: [x * 0.405, 1.12, 0.19], r: 0.009 },
        { p: [x * 0.405, 1.06, 0.125], r: 0.008 },
        { p: [x * 0.405, 0.995, 0.135], r: 0.009 },
        { p: [x * 0.405, 0.995, 0.245], r: 0.009 },
        { p: [x * 0.405, 1.06, 0.255], r: 0.008 },
        { p: [x * 0.405, 1.12, 0.19], r: 0.009 },
      ], { b: 'body', c: STEEL, ...M, seg: 5, subdiv: 1, max: 1 });
      k.box('body', [x * 0.405, 0.992, 0.19], [0.042, 0.012, 0.11], DARK_STEEL, { ...M, max: 0 });
    }

    // Caparison spine cloth + rear crupper drape wrapping cleanly behind haunches
    k.sheet([-0.98, -0.68, -0.38, -0.08, 0.22, 0.54].map((z) => [-0.23, 0, 0.23].map((x) => ({ p: [x, x ? 1.57 : 1.62, z], b: 'body' }))), '#d6d6d6', { team: 1, mat: MAT.CLOTH, rough: 0.9, subdiv: 1 });
    {
      const cRows = [];
      for (let j = 0; j < 4; j++) {
        const v = j / 3, r = [];
        for (let i = 0; i < 7; i++) {
          const a = -1.2 + (i / 6) * 2.4;
          const rad = 0.34 + v * 0.04;
          r.push({ p: [S(a) * rad, 1.54 - v * 0.48, -0.78 - C(a) * (0.28 + v * 0.05)], b: 'body' });
        }
        cRows.push(r);
      }
      k.sheet(cRows, '#d4d4d4', { team: 1, mat: MAT.CLOTH, rough: 0.9, thick: 0.014, rimCol: GOLD, subdiv: 1, max: 1 });
    }

    // High-cantle & high-pommel plated knight's war saddle with brass trim
    k.tube([
      { p: [0, 1.66, -0.34], r: [0.2, 0.085] },
      { p: [0, 1.6, -0.08], r: [0.195, 0.058] },
      { p: [0, 1.66, 0.16], r: [0.16, 0.082] },
    ], { b: 'body', c: LEATHER, mat: MAT.LEATHER, rough: 0.56, seg: 10, max: 1 });
    // Armored high rear cantle arcon & high front pommel steel plates with golden rim beading
    {
      const cantle = [], pommel = [];
      for (let j = 0; j < 3; j++) {
        const v = j / 2, rC = [], rP = [];
        for (let i = 0; i < 7; i++) {
          const a = -1.15 + (i / 6) * 2.3;
          rC.push({ p: [S(a) * (0.22 - v * 0.02), 1.62 + v * 0.22, -0.26 - C(a) * (0.14 + v * 0.02)], b: 'body' });
          rP.push({ p: [S(a) * (0.175 - v * 0.025), 1.62 + v * 0.2, 0.1 + C(a) * (0.11 + v * 0.015)], b: 'body' });
        }
        cantle.push(rC); pommel.push(rP);
      }
      k.sheet(cantle, STEEL, { ...M, thick: 0.02, rimCol: GOLD, subdiv: 1, max: 1 });
      k.sheet(pommel, STEEL, { ...M, thick: 0.02, rimCol: GOLD, subdiv: 1, max: 1 });
      k.tube(cantle[2].map((q) => ({ p: [q.p[0], q.p[1] + 0.01, q.p[2]], r: 0.013 })), { b: 'body', c: GOLD, ...BR, seg: 6, subdiv: 1, max: 0 });
      k.tube(pommel[2].map((q) => ({ p: [q.p[0], q.p[1] + 0.01, q.p[2]], r: 0.012 })), { b: 'body', c: GOLD, ...BR, seg: 6, subdiv: 1, max: 0 });
    }

    // ---- Heroic Armored Knight / Cataphract Rider ----
    const oy = 0.76, oz = -0.08;
    humanBody(k, { oy, oz, torso: '#9fa6b0', torsoMat: MAT.STEEL, sleeve: '#cfcfcf', sleeveTeam: 0.92, fore: STEEL, foreMat: MAT.STEEL, legs: '#6c5c4a', calf: STEEL, calfMat: MAT.STEEL, shoe: '#372317', glove: '#8e96a2' });

    // Sculpted Gothic steel cuirass with pronounced chest keel, gorget collar & gold fluting
    k.tube([
      { p: [0, 1.04 + oy, oz], r: [0.166, 0.128], b: 'torso' },
      { p: [0, 1.2 + oy, oz + 0.01], r: [0.194, 0.146], b: 'torso' },
      { p: [0, 1.34 + oy, oz + 0.016], r: [0.214, 0.154], b: 'torso' },
      { p: [0, 1.46 + oy, oz + 0.002], r: [0.178, 0.118], b: 'torso' },
    ], { c: '#b8c0ca', seg: 14, capA: false, capB: false, ...M, rough: 0.28, max: 1 });
    k.torus('torso', [0, 1.47 + oy, oz + 0.002], [0.102, 0.094], 0.013, GOLD, { ...BR, seg: 12, tseg: 5, max: 0 });
    k.box('torso', [0, 1.28 + oy, oz + 0.164], [0.022, 0.33, 0.018], GOLD, { ...BR, max: 0 });
    for (const sx of [-1, 1]) {
      k.limb('torso', [0, 1.13 + oy, oz + 0.148], [sx * 0.135, 1.39 + oy, oz + 0.125], 0.01, 0.009, GOLD, { ...BR, seg: 5, max: 0 });
    }

    // 3 overlapping articulated steel waist fauld lames + leather sword belt + brass buckle
    for (let i = 0; i < 3; i++) {
      const y = 1.02 + oy - i * 0.056, rx = 0.175 + i * 0.014, rz = 0.136 + i * 0.012;
      k.tube([
        { p: [0, y + 0.028, oz], r: [rx, rz] },
        { p: [0, y - 0.028, oz], r: [rx + 0.014, rz + 0.012] },
      ], { b: 'hips', c: i % 2 ? '#c6ccd4' : '#9ba3af', ...M, seg: 14, capA: false, capB: false, subdiv: 1, max: 1 });
      k.torus('hips', [0, y - 0.026, oz], [rx + 0.014, rz + 0.012], 0.006, GOLD, { ...BR, seg: 12, tseg: 4, max: 0 });
    }
    k.tube([{ p: [0, 1.01 + oy, oz], r: [0.184, 0.144] }, { p: [0, 1.06 + oy, oz], r: [0.18, 0.14] }], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, seg: 12, capA: false, capB: false, max: 0 });
    k.box('hips', [0, 1.035 + oy, oz + 0.148], [0.048, 0.052, 0.016], GOLD, { ...BR, max: 0 });

    // Articulated fluted shoulder pauldrons, flared couter elbow guards, laminated thigh tassets & knee cops
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      // Multi-lame fluted pauldron with raised neck-guard rim & gold edge trim
      k.ball('arm' + n, [x * 0.215, 1.435 + oy, oz], [0.112, 0.092, 0.118], STEEL, { seg: 11, to: 0.58, ...M, max: 1 });
      k.torus('arm' + n, [x * 0.218, 1.405 + oy, oz], [0.11, 0.116], 0.011, GOLD, { ...BR, rot: [0, 0, x * -0.18], seg: 11, tseg: 5, max: 1 });
      // Haute-piece neck-guard flange on inner upper pauldron
      k.box('arm' + n, [x * 0.165, 1.505 + oy, oz], [0.016, 0.068, 0.095], STEEL, { ...M, rot: [0, 0, x * 0.22], max: 0 });
      // 2 overlapping lower articulated shoulder lames
      for (let i = 0; i < 2; i++) {
        k.ball('arm' + n, [x * (0.228 + i * 0.01), 1.365 + oy - i * 0.048, oz], [0.095 - i * 0.008, 0.046, 0.104 - i * 0.008], i % 2 ? '#c8ced6' : '#9ba3af', {
          seg: 10, to: 0.55, rot: [0, 0, x * (-0.22 - i * 0.08)], ...M, max: 1,
        });
        k.ball('arm' + n, [x * (0.265 + i * 0.008), 1.35 + oy - i * 0.048, oz + 0.052], 0.009, GOLD, { ...BR, seg: 5, max: 0 });
      }
      // Flared couter (elbow guard) with brass rim + steel vambrace cuff
      k.ball('fore' + n, [x * 0.256, 1.135 + oy, oz - 0.014], [0.062, 0.056, 0.064], STEEL, { ...M, seg: 9, max: 0 });
      k.box('fore' + n, [x * 0.292, 1.135 + oy, oz - 0.004], [0.014, 0.078, 0.086], STEEL, { ...M, rot: [0, x * 0.22, x * -0.18], max: 0 });
      k.torus('fore' + n, [x * 0.256, 1.135 + oy, oz - 0.012], 0.056, 0.007, GOLD, { ...BR, rot: [0, 0, x * 0.45], seg: 9, tseg: 4, max: 0 });
      k.torus('fore' + n, [x * 0.255, 0.92 + oy, oz + 0.008], 0.042, 0.008, GOLD, { ...BR, seg: 8, tseg: 4, max: 0 });

      // Laminated articulated steel thigh tassets bound cleanly to thighR/thighL (follow seated leg pose!)
      for (let i = 0; i < 3; i++) {
        const ty = 0.84 + oy - i * 0.066;
        const tRows = [];
        for (let r = 0; r < 2; r++) {
          const row = [], ry = ty + (r === 0 ? 0.036 : -0.036), rad = 0.104 + r * 0.007;
          for (let j = 0; j < 5; j++) {
            const a = -0.75 + (j / 4) * 2.15; // wraps front & outer thigh
            row.push({ p: [x * (0.1 + S(a) * rad), ry, oz + 0.006 + C(a) * rad], b: 'thigh' + n });
          }
          tRows.push(row);
        }
        k.sheet(tRows, i % 2 ? '#c4cbd4' : '#9ca4b0', { ...M, thick: 0.012, rimCol: GOLD, subdiv: 1, max: 1 });
      }
      // Sculpted steel poleyn knee cop + side fan wing
      k.ball('shin' + n, [x * 0.106, 0.51 + oy, oz + 0.056], [0.058, 0.064, 0.044], STEEL, { ...M, seg: 8, max: 0 });
      k.box('shin' + n, [x * 0.158, 0.51 + oy, oz + 0.036], [0.012, 0.072, 0.064], GOLD, { ...BR, rot: [0, x * 0.25, 0], max: 0 });
    }

    // ---- Heroic Closed Visored Knight Helmet with Brass Coronet & Dual-Streamer Plume ----
    k.ball('head', [0, 1.705 + oy, oz + 0.006], [0.114, 0.124, 0.132], STEEL, { seg: 14, to: 0.68, ...M });
    // Central dorsal steel comb keel
    k.tube([
      { p: [0, 1.815 + oy, oz + 0.055], r: [0.014, 0.022] },
      { p: [0, 1.842 + oy, oz - 0.015], r: [0.016, 0.026] },
      { p: [0, 1.775 + oy, oz - 0.125], r: [0.014, 0.02] },
    ], { b: 'head', c: STEEL, ...M, seg: 6, max: 1 });
    // Sculpted lower chin bevor enclosing the jawline
    k.ball('head', [0, 1.595 + oy, oz + 0.045], [0.098, 0.068, 0.098], DARK_STEEL, { seg: 10, ...M, max: 1 });
    // Pointed armored closed visor with slotted eye-slit brow & cheek breathing vents
    k.box('head', [0, 1.675 + oy, oz + 0.115], [0.175, 0.092, 0.092], STEEL, { taper: 0.82, rot: [0.08, 0, 0], ...M, max: 1 });
    k.box('head', [0, 1.655 + oy, oz + 0.148], [0.105, 0.072, 0.052], '#c5ccd6', { taper: 0.65, rot: [0.22, 0, 0], ...M, max: 1 });
    // Dark recessed horizontal visor eye-slit + reinforced gold brow visor lip
    k.box('head', [0, 1.694 + oy, oz + 0.162], [0.145, 0.014, 0.016], '#0d0b0c', { rough: 0.9, sharp: true, max: 1 });
    k.box('head', [0, 1.71 + oy, oz + 0.156], [0.168, 0.012, 0.028], GOLD, { ...BR, max: 1 });
    // Cheek breathing vents + side brass visor pivot bosses
    for (const sx of [-1, 1]) {
      k.ball('head', [sx * 0.115, 1.672 + oy, oz + 0.032], 0.016, GOLD, { ...BR, seg: 6, max: 0 });
      for (let v = 0; v < 3; v++) {
        k.box('head', [sx * (0.044 + v * 0.016), 1.635 + oy + v * 0.005, oz + 0.166 - v * 0.01], [0.006, 0.026, 0.008], '#161416', { sharp: true, max: 0 });
      }
    }
    // Regal brass crown coronet encircling the helmet brow (with 6 upright crown points!)
    k.torus('head', [0, 1.732 + oy, oz + 0.008], [0.116, 0.132], 0.012, GOLD, { ...BR, seg: 14, tseg: 5, max: 1 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      k.limb('head', [S(a) * 0.114, 1.74 + oy, oz + 0.008 + C(a) * 0.13], [S(a) * 0.122, 1.792 + oy, oz + 0.008 + C(a) * 0.138], 0.012, 0.004, '#f2cf6c', { ...BR, seg: 5, max: 0 });
    }
    // Golden crest socket + long flowing hero horsehair plume + dual side streamers
    k.limb('head', [0, 1.82 + oy, oz - 0.01], [0, 1.94 + oy, oz - 0.03], 0.024, 0.015, GOLD, { ...BR, seg: 7, max: 1 });
    k.tube([
      { p: [0, 1.92 + oy, oz - 0.02], r: 0.034 },
      { p: [0, 2.04 + oy, oz - 0.16], r: 0.068 },
      { p: [0, 1.88 + oy, oz - 0.38], r: 0.052 },
      { p: [0, 1.62 + oy, oz - 0.5], r: 0.012 },
    ], { b: 'head', c: '#ececec', team: 1, mat: MAT.FUR, seg: 9, rough: 0.92 });
    // Dual flowing side horsehair/silk streamers for dramatic top-down & side silhouette
    for (const sx of [-1, 1]) {
      k.tube([
        { p: [sx * 0.018, 1.91 + oy, oz - 0.03], r: 0.018 },
        { p: [sx * 0.095, 1.93 + oy, oz - 0.19], r: 0.034 },
        { p: [sx * 0.145, 1.74 + oy, oz - 0.42], r: 0.022 },
        { p: [sx * 0.165, 1.48 + oy, oz - 0.56], r: 0.006 },
      ], { b: 'head', c: '#f2f2f2', team: 1, mat: MAT.CLOTH, seg: 6, rough: 0.88, max: 1 });
    }

    // Billowing subdivided heraldic cloak with solid thickness, fold pleats & gold hem piping
    {
      const rows = [];
      for (let j = 0; j < 6; j++) {
        const r = [], v = j / 5;
        for (let i = 0; i < 6; i++) {
          const u = (i / 5) * 2 - 1;
          r.push({ p: [u * (0.18 + v * 0.23), 1.44 + oy - v * 0.82, oz - 0.13 - C(u * 1.3) * 0.055 - v * 0.14 + S(u * 6) * 0.028 * v], b: 'cape' });
        }
        rows.push(r);
      }
      k.sheet(rows, '#d4d4d4', { team: 1, mat: MAT.CLOTH, rough: 0.92, thick: 0.012, rimCol: GOLD, subdiv: 1 });
      k.tube(rows[5].map((q) => ({ p: q.p, r: 0.009 })), { b: 'cape', c: GOLD, ...BR, seg: 5, subdiv: 1, max: 0 });
    }

    // ---- Spiral-Fluted Tournament War Lance, Multi-Tier Conical Vamplate & Swallowtail Pennon ----
    const hx = -0.257, hy = 0.87 + oy, hz = oz + 0.02;
    // Counterweighted butt + leather-wrapped grip + spiral-fluted tournament shaft
    k.tube([
      { p: [hx, hy, hz - 1.18], r: 0.028 },
      { p: [hx, hy, hz - 0.82], r: 0.036 },
      { p: [hx, hy, hz - 0.16], r: 0.026 },
      { p: [hx, hy, hz - 0.12], r: 0.021, c: DARK_LEATHER, mat: MAT.LEATHER },
      { p: [hx, hy, hz + 0.14], r: 0.021, c: DARK_LEATHER, mat: MAT.LEATHER },
    ], { b: 'handR', c: DARK_WOOD, mat: MAT.WOOD, rough: 0.72, seg: 8 });
    k.ball('handR', [hx, hy, hz - 1.19], 0.03, GOLD, { ...BR, seg: 7, max: 0 });
    // Spiral-fluted wooden lance shaft
    k.tube([
      { p: [hx, hy, hz + 0.16], r: 0.034 },
      { p: [hx, hy, hz + 0.56], r: 0.03 },
      { p: [hx, hy, hz + 1.05], r: 0.024 },
      { p: [hx, hy, hz + 1.48], r: 0.02 },
      { p: [hx, hy, hz + 1.74], r: 0.018 },
    ], {
      b: 'handR', c: WOOD, mat: MAT.WOOD, rough: 0.66, seg: 10,
      profile: (a, f) => 1 + S(a * 6 + f * 18) * 0.11,
    });
    // Multi-tier conical steel vamplate handguard with gleaming brass trim rings & studs
    k.tube([
      { p: [hx, hy, hz + 0.1], r: 0.118 },
      { p: [hx, hy, hz + 0.22], r: 0.084 },
      { p: [hx, hy, hz + 0.26], r: 0.068 },
      { p: [hx, hy, hz + 0.42], r: 0.034 },
    ], { b: 'handR', c: STEEL, ...M, seg: 12, subdiv: 1, max: 1 });
    k.torus('handR', [hx, hy, hz + 0.105], 0.118, 0.012, GOLD, { ...BR, rot: [Math.PI / 2, 0, 0], seg: 12, tseg: 5, max: 1 });
    k.torus('handR', [hx, hy, hz + 0.24], 0.076, 0.009, GOLD, { ...BR, rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 4, max: 0 });
    k.torus('handR', [hx, hy, hz + 0.42], 0.036, 0.008, GOLD, { ...BR, rot: [Math.PI / 2, 0, 0], seg: 9, tseg: 4, max: 0 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.ball('handR', [hx + C(a) * 0.104, hy + S(a) * 0.104, hz + 0.135], 0.008, '#f0cc6c', { ...BR, seg: 5, max: 0 });
    }
    // Reinforced steel lance socket + gleaming diamond-section war spearhead
    k.torus('handR', [hx, hy, hz + 1.72], 0.024, 0.008, GOLD, { ...BR, rot: [Math.PI / 2, 0, 0], seg: 8, tseg: 4, max: 0 });
    k.blade('handR', [hx, hy, hz + 1.72], 0.48, 0.072, 0.048, 0.024, '#e6ebf2', { ...M, rough: 0.16, tip: 0.28 });
    // Brass pennon lashing rings + dramatic overhead-readable swallowtail silk pennon
    for (const pz of [1.66, 1.42]) {
      k.torus('handR', [hx, hy, hz + pz], 0.023, 0.006, GOLD, { ...BR, rot: [Math.PI / 2, 0, 0], seg: 8, tseg: 4, max: 0 });
    }
    swallowtailPennon(k, 'handR', [hx, hy + 0.18, hz + 1.66], 0.92, 0.17, { waveX: 0.09, tiltX: -0.14, thick: 0.009, max: 2 });

    // ---- Sculpted Curved Heraldic Heater Shield with Brass Border Rivets & Central Sun-Boss ----
    {
      const shPt = (u, v, dx = 0) => {
        // v=0 is flat top, v=1 is pointed lower heater tip; u in [-1, 1] spans Z
        const w = v < 0.42 ? 1.0 : 1.0 - Math.pow((v - 0.42) / 0.58, 1.65) * 0.94;
        const zz = oz + 0.05 + u * 0.285 * w;
        const yy = 1.34 + oy - v * 0.68;
        const curveX = 0.375 + C(u * 0.72) * 0.045 - 0.02 + dx;
        return [curveX, yy, zz];
      };
      const rows = [];
      for (let j = 0; j < 6; j++) {
        const v = j / 5, r = [];
        for (let i = 0; i < 5; i++) r.push({ p: shPt((i / 4) * 2 - 1, v), b: 'shield' });
        rows.push(r);
      }
      k.sheet(rows, (v, u) => (Math.abs(u - 0.5) < 0.12 || Math.abs(v - 0.42) < 0.09 ? '#e8e2d2' : '#c0c0c0'), {
        team: 1, mat: MAT.LEATHER, rough: 0.52, thick: 0.022, backCol: DARK_WOOD, backMat: MAT.WOOD, backTeam: 0, rimCol: GOLD, subdiv: 1,
      });
      // Continuous golden rim perimeter tracing the heater shield outline
      const rim = [];
      for (let i = 0; i <= 4; i++) rim.push({ p: shPt(-1 + (i / 4) * 2, 0, 0.008), r: 0.014 });
      for (let j = 1; j <= 5; j++) rim.push({ p: shPt(1, j / 5, 0.008), r: 0.014 });
      for (let j = 4; j >= 0; j--) rim.push({ p: shPt(-1, j / 5, 0.008), r: 0.014 });
      k.tube(rim, { b: 'shield', c: GOLD, ...BR, seg: 5, subdiv: 1, max: 1 });
      // Brass border rivets along perimeter + embossed central golden sun-boss
      for (const [ru, rv] of [[-0.82, 0.08], [0, 0.08], [0.82, 0.08], [-0.84, 0.36], [0.84, 0.36], [-0.74, 0.62], [0.74, 0.62], [0, 0.88]]) {
        k.ball('shield', shPt(ru, rv, 0.018), 0.01, '#f2cf6c', { ...BR, seg: 5, max: 0 });
      }
      sunMedallion(k, 'shield', shPt(0, 0.4, 0.016), 'x', 1, 0.105, { maxMain: 1, maxRay: 0 });
      // Rear leather arm grip strap
      k.tube([
        { p: shPt(-0.4, 0.38, -0.016), r: 0.014 },
        { p: shPt(0, 0.38, -0.055), r: 0.014 },
        { p: shPt(0.4, 0.38, -0.016), r: 0.014 },
      ], { b: 'shield', c: DARK_LEATHER, mat: MAT.LEATHER, seg: 5, max: 0 });
    }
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

// Armored Mahout Driver seated cleanly atop the elephant's neck behind the ears gripping a curved bronze ankus goad
function buildMahout(k) {
  const SKIN_M = '#a46c46';
  // Padded gold-trimmed neck cushion & braided leather guiding neck-rope tailored to elephant neck contour
  const padRows = [];
  for (let j = 0; j < 3; j++) {
    const z = 0.84 + j * 0.19, fz = (z - 0.72) / 0.6;
    const yc = 2.22 + fz * 0.2, rx = 1.045 - fz * 0.26, ry = 1.145 - fz * 0.2;
    const r = [];
    for (let i = 0; i < 5; i++) {
      const a = -0.78 + (i / 4) * 1.56;
      r.push({ p: [S(a) * rx, yc + C(a) * ry, z], b: 'body' });
    }
    padRows.push(r);
  }
  k.sheet(padRows, '#d6d6d6', { team: 1, mat: MAT.CLOTH, rough: 0.9, thick: 0.032, rimCol: GOLD, subdiv: 1, max: 1 });
  // Braided leather neck-girth guiding rope wrapping cleanly over neck
  {
    const rope = [];
    for (let i = 0; i < 9; i++) {
      const a = -1.25 + (i / 8) * 2.5;
      rope.push({ p: [S(a) * 0.825, 2.393 + C(a) * 0.975, 1.24], r: 0.022 });
    }
    k.tube(rope, { b: 'body', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.68, seg: 6, subdiv: 1, max: 1 });
  }

  // Seated hips & armored tunic skirt resting flush on neck cushion
  k.ball('body', [0, 3.43, 1.02], [0.165, 0.115, 0.135], '#c8c8c8', { team: 1, mat: MAT.CLOTH, seg: 9, max: 1 });
  // Seated muscular legs straddling the elephant's neck behind the ears
  for (const x of [-1, 1]) {
    k.tube([
      { p: [x * 0.14, 3.43, 1.02], r: [0.09, 0.09] },
      { p: [x * 0.42, 3.34, 1.16], r: [0.082, 0.086] },
      { p: [x * 0.62, 3.16, 1.25], r: [0.064, 0.068] },
      { p: [x * 0.76, 2.94, 1.18], r: [0.058, 0.062], c: LEATHER, mat: MAT.LEATHER },
      { p: [x * 0.81, 2.78, 1.14], r: [0.044, 0.048], c: DARK_LEATHER, mat: MAT.LEATHER },
    ], { b: 'body', c: '#6e5842', mat: MAT.CLOTH, rough: 0.85, seg: 8, max: 1 });
    // Boot tucked snugly along the neck-rope
    k.tube([
      { p: [x * 0.81, 2.77, 1.11], r: [0.044, 0.046] },
      { p: [x * 0.82, 2.74, 1.26], r: [0.046, 0.032] },
    ], { b: 'body', c: '#352014', mat: MAT.LEATHER, rough: 0.62, seg: 7, max: 1 });
  }

  // Mahout torso + bronze lamellar breastplate + gold waist sash + bronze pauldrons
  k.tube([
    { p: [0, 3.44, 1.02], r: [0.15, 0.118] },
    { p: [0, 3.68, 1.05], r: [0.19, 0.136] },
    { p: [0, 3.86, 1.07], r: [0.17, 0.11] },
    { p: [0, 3.94, 1.08], r: [0.068, 0.064] },
  ], { b: 'body', c: '#d0d0d0', team: 1, mat: MAT.CLOTH, rough: 0.88, seg: 10, max: 1 });
  // Overlapping bronze lamellar cuirass bands
  for (let i = 0; i < 3; i++) {
    const y = 3.58 + i * 0.088;
    k.tube([
      { p: [0, y - 0.036, 1.045 + i * 0.008], r: [0.185 + i * 0.008, 0.138 + i * 0.004] },
      { p: [0, y + 0.036, 1.045 + i * 0.008], r: [0.175 + i * 0.008, 0.13 + i * 0.004] },
    ], { b: 'body', c: i % 2 ? BRONZE : DARK_BRONZE, ...BZ, seg: 10, capA: false, capB: false, subdiv: 1, max: 1 });
  }
  k.torus('body', [0, 3.5, 1.03], [0.165, 0.13], 0.022, GOLD, { ...BR, seg: 10, tseg: 4, max: 0 });

  // Head, beard & ornate war-turban with spiked bronze dome helm
  k.ball('body', [0, 4.09, 1.1], [0.085, 0.108, 0.098], SKIN_M, { seg: 9, mat: MAT.SKIN, rough: 0.65, max: 1 });
  k.ball('body', [0, 4.01, 1.14], [0.056, 0.052, 0.056], '#231710', { seg: 7, mat: MAT.FUR, max: 0 });
  for (const x of [-1, 1]) {
    k.ball('body', [x * 0.032, 4.105, 1.186], 0.01, '#120b07', { seg: 5, mat: MAT.CHITIN, max: 0 });
  }
  k.ball('body', [0, 4.15, 1.095], [0.112, 0.105, 0.116], BRONZE, { ...BZ, seg: 10, to: 0.56, max: 1 });
  k.torus('body', [0, 4.14, 1.1], [0.122, 0.128], 0.028, '#e0e0e0', { team: 1, mat: MAT.CLOTH, rough: 0.9, seg: 11, tseg: 5, max: 1 });
  k.ball('body', [0, 4.15, 1.23], [0.024, 0.028, 0.016], GOLD, { ...BR, seg: 6, max: 0 });
  k.ball('body', [0, 4.15, 1.244], 0.011, RUBY, { seg: 5, rough: 0.15, mat: MAT.CHITIN, max: 0 });
  k.limb('body', [0, 4.24, 1.095], [0, 4.38, 1.095], 0.018, 0.004, GOLD, { ...BR, seg: 6, max: 0 });

  // Left arm gripping the neck-rope rein & right arm raised gripping curved bronze ankus goad
  k.ball('body', [0.205, 3.84, 1.07], [0.088, 0.072, 0.09], BRONZE, { ...BZ, seg: 8, to: 0.6, max: 1 });
  k.ball('body', [-0.205, 3.84, 1.07], [0.088, 0.072, 0.09], BRONZE, { ...BZ, seg: 8, to: 0.6, max: 1 });
  k.tube([
    { p: [0.21, 3.83, 1.07], r: 0.056 },
    { p: [0.26, 3.6, 1.19], r: 0.048 },
    { p: [0.18, 3.44, 1.33], r: 0.036, c: SKIN_M, mat: MAT.SKIN },
  ], { b: 'body', c: '#d0d0d0', team: 1, mat: MAT.CLOTH, seg: 8, max: 1 });
  k.ball('body', [0.17, 3.43, 1.35], 0.036, SKIN_M, { mat: MAT.SKIN, seg: 6, max: 0 });

  k.tube([
    { p: [-0.21, 3.83, 1.07], r: 0.056 },
    { p: [-0.35, 3.66, 1.2], r: 0.048 },
    { p: [-0.31, 3.82, 1.38], r: 0.036, c: SKIN_M, mat: MAT.SKIN },
  ], { b: 'body', c: '#d0d0d0', team: 1, mat: MAT.CLOTH, seg: 8, max: 1 });
  k.ball('body', [-0.31, 3.83, 1.39], 0.038, SKIN_M, { mat: MAT.SKIN, seg: 6, max: 0 });

  // Curved bronze ankus (elephant goad) gripped cleanly in mahout's right hand
  k.tube([
    { p: [-0.31, 3.52, 1.32], r: 0.017 },
    { p: [-0.31, 3.83, 1.39], r: 0.019 },
    { p: [-0.31, 4.24, 1.47], r: 0.022, c: BRONZE, ...BZ },
  ], { b: 'body', c: DARK_WOOD, mat: MAT.WOOD, rough: 0.7, seg: 7, max: 1 });
  k.ball('body', [-0.31, 3.51, 1.32], 0.024, GOLD, { ...BR, seg: 6, max: 0 });
  k.torus('body', [-0.31, 4.22, 1.466], 0.028, 0.008, GOLD, { ...BR, seg: 8, tseg: 4, max: 0 });
  // Top ankus spear spike
  k.limb('body', [-0.31, 4.24, 1.47], [-0.31, 4.48, 1.52], 0.018, 0.004, GOLD, { ...BR, seg: 6, max: 1 });
  // Iconic curved crescent bronze goad hook sweeping forward
  k.tube([
    { p: [-0.31, 4.23, 1.47], r: 0.018 },
    { p: [-0.31, 4.3, 1.61], r: 0.016 },
    { p: [-0.31, 4.19, 1.72], r: 0.013 },
    { p: [-0.31, 4.08, 1.66], r: 0.004 },
  ], { b: 'body', c: GOLD, ...BR, seg: 6, max: 1 });
}

// ---------------------------------------------------------------- elephant
export const elephant = {
  scale: 1.08,
  skeleton() {
    const s = new Skeleton().bone('body', null, 0, 2.2, 0).bone('ehead', 'body', 0, 2.85, 1.45);
    [[2.45, 2.42], [1.95, 2.58], [1.45, 2.62], [0.98, 2.58], [0.55, 2.56]].forEach(([y, z], i) => s.bone('tr' + i, i ? 'tr' + (i - 1) : 'ehead', 0, y, z));
    for (const [n, x] of [['R', -1], ['L', 1]]) s.bone('ear' + n, 'ehead', x * 0.5, 3.05, 1.75).bone('legF' + n, 'body', x * 0.52, 1.95, 1.0).bone('legF' + n + '2', 'legF' + n, x * 0.52, 0.95, 1.02).bone('legH' + n, 'body', x * 0.5, 1.95, -1.15).bone('legH' + n + '2', 'legH' + n, x * 0.5, 0.95, -1.12);
    return s.bone('tail', 'body', 0, 2.55, -1.95).bone('rider', 'body', 0, 3.6, -0.1);
  },
  build(k) {
    const G = '#756f69', D = '#5d5752', B = '#8b837b', hide = { mat: MAT.LEATHER, rough: 0.88 };
    // Massive wrinkled war-elephant torso with broad barrel belly & sloping shoulders
    k.tube([
      { p: [0, 2.34, -2.04], r: [0.3, 0.36], b: 'body' },
      { p: [0, 2.3, -1.72], r: [0.76, 0.86], b: 'body' },
      { p: [0, 2.2, -1.06], r: [1.02, 1.08], b: 'body' },
      { p: [0, 2.12, -0.18], r: [1.1, 1.14], b: 'body' },
      { p: [0, 2.22, 0.72], r: [1.0, 1.1], b: 'body' },
      { p: [0, 2.42, 1.32], r: [0.74, 0.9], b: 'body' },
      { p: [0, 2.66, 1.74], r: [0.52, 0.64], b: 'ehead' },
    ], { c: G, back: D, belly: B, seg: 16, wrinkle: 8, wrinkleAmp: 0.025, ...hide });

    // Sculpted double-domed cranium, deeper wrinkled brow folds & expressive ringed trunk
    k.ball('ehead', [0, 2.95, 1.92], [0.52, 0.6, 0.58], G, { seg: 14, ...hide });
    for (const x of [-1, 1]) {
      k.ball('ehead', [x * 0.21, 3.31, 1.86], [0.28, 0.27, 0.33], D, { seg: 10, max: 1, ...hide });
      // Deep sculpted supraorbital brow fold & temporal cheekbone ridge
      k.tube([
        { p: [x * 0.28, 3.04, 2.34], r: [0.052, 0.044] },
        { p: [x * 0.43, 2.98, 2.24], r: [0.058, 0.046] },
        { p: [x * 0.49, 2.86, 2.08], r: [0.046, 0.038] },
      ], { b: 'ehead', c: D, seg: 7, max: 0, ...hide });
      k.ball('ehead', [x * 0.44, 2.74, 2.16], [0.1, 0.08, 0.13], B, { seg: 7, max: 0, ...hide });
    }
    // Deep horizontal skin wrinkle folds across upper trunk root
    for (let i = 0; i < 3; i++) {
      const y = 2.66 - i * 0.11, z = 2.47 + i * 0.06, w = 0.24 - i * 0.02;
      k.tube([
        { p: [-w, y, z - 0.08], r: 0.024 },
        { p: [0, y + 0.015, z + 0.02], r: 0.028 },
        { p: [w, y, z - 0.08], r: 0.024 },
      ], { b: 'ehead', c: D, seg: 6, subdiv: 1, max: 0, ...hide });
    }
    k.tube([
      { p: [0, 2.74, 2.2], r: [0.35, 0.37], b: 'ehead' },
      { p: [0, 2.42, 2.48], r: [0.255, 0.26], b: 'tr0' },
      { p: [0, 1.95, 2.6], r: 0.195, b: 'tr1' },
      { p: [0, 1.45, 2.63], r: 0.155, b: 'tr2' },
      { p: [0, 0.98, 2.59], r: 0.122, b: 'tr3' },
      { p: [0, 0.55, 2.57], r: 0.095, b: 'tr4' },
      { p: [0, 0.28, 2.66], r: 0.082, b: 'tr4' },
    ], { c: G, belly: B, seg: 12, keep: true, wrinkle: 16, wrinkleAmp: 0.064, ...hide });
    k.ball('ehead', [0, 2.4, 2.1], [0.2, 0.16, 0.3], B, { seg: 8, max: 1, ...hide });
    k.limb('tr4', [0, 0.28, 2.69], [0, 0.21, 2.77], 0.036, 0.012, D, { seg: 6, max: 0, ...hide });

    // ---- Ornate Ceremonial Forehead Shaffron with Jeweled Bronze Bosses & Hanging Golden Cheek Tassels/Bells ----
    {
      const shRows = [
        [-0.26, -0.13, 0, 0.13, 0.26].map((x) => ({ p: [x, 3.5 - Math.abs(x) * 0.12, 2.02 - Math.abs(x) * 0.32], b: 'ehead' })),
        [-0.32, -0.16, 0, 0.16, 0.32].map((x) => ({ p: [x, 3.23 - Math.abs(x) * 0.1, 2.42 - Math.abs(x) * 0.38], b: 'ehead' })),
        [-0.22, -0.11, 0, 0.11, 0.22].map((x) => ({ p: [x, 2.94 - Math.abs(x) * 0.08, 2.55 - Math.abs(x) * 0.36], b: 'ehead' })),
        [-0.1, -0.05, 0, 0.05, 0.1].map((x) => ({ p: [x, 2.62, 2.61 - Math.abs(x) * 0.22], b: 'ehead' })),
      ];
      k.sheet(shRows, '#d6d6d6', { team: 1, mat: MAT.CLOTH, rough: 0.72, thick: 0.026, rimCol: GOLD, subdiv: 1, max: 1 });
      // Gilded bronze border moldings & central fluted bronze spine along shaffron
      for (const side of [0, 4]) {
        k.tube(shRows.map((r) => ({ p: [r[side].p[0], r[side].p[1], r[side].p[2] + 0.018], r: 0.018 })), { b: 'ehead', c: GOLD, ...BR, seg: 6, subdiv: 1, max: 1 });
      }
      k.tube(shRows.map((r) => ({ p: [0, r[2].p[1], r[2].p[2] + 0.024], r: 0.02 })), { b: 'ehead', c: BRONZE, ...BZ, seg: 6, subdiv: 1, max: 0 });
      // Large central jeweled bronze sun-boss + twin brow-dome jeweled bosses + lower trunk boss
      sunMedallion(k, 'ehead', [0, 3.18, 2.49], 'z', 1, 0.125, { maxMain: 1, maxRay: 0, gem: RUBY });
      k.ball('ehead', [0, 2.86, 2.59], [0.055, 0.055, 0.032], GOLD, { ...BR, seg: 7, max: 0 });
      k.ball('ehead', [0, 2.86, 2.618], 0.022, '#28b6ff', { seg: 6, rough: 0.15, mat: MAT.CHITIN, max: 0 });
      for (const sx of [-1, 1]) {
        k.ball('ehead', [sx * 0.16, 3.34, 2.28], [0.052, 0.052, 0.03], BRONZE, { ...BZ, seg: 7, max: 0 });
        k.ball('ehead', [sx * 0.16, 3.34, 2.306], 0.022, RUBY, { seg: 6, rough: 0.15, mat: MAT.CHITIN, max: 0 });
        // Hanging golden braided cheek tassels & bronze temple bells (hung cleanly outside cheek between eye & ear!)
        k.tube([
          { p: [sx * 0.34, 3.24, 2.18], r: 0.018 },
          { p: [sx * 0.54, 2.94, 2.04], r: 0.016 },
          { p: [sx * 0.53, 2.62, 2.04], r: 0.015 },
        ], { b: 'ehead', c: GOLD, ...BR, seg: 6, wrinkle: 6, wrinkleAmp: 0.14, max: 0 });
        // Miniature flared bronze bell + crimson silk tassel
        k.tube([
          { p: [sx * 0.53, 2.62, 2.04], r: 0.022 },
          { p: [sx * 0.53, 2.52, 2.04], r: 0.052 },
        ], { b: 'ehead', c: GOLD, ...BR, seg: 8, max: 0 });
        k.tube([
          { p: [sx * 0.53, 2.52, 2.04], r: 0.024 },
          { p: [sx * 0.53, 2.36, 2.04], r: 0.034 },
          { p: [sx * 0.53, 2.26, 2.04], r: 0.01 },
        ], { b: 'ehead', c: '#e0e0e0', team: 1, mat: MAT.FUR, rough: 0.92, seg: 6, max: 0 });
      }
    }

    // Belly girth straps tucked underneath saddle cloth + riveted bronze front chest collar plate
    k.torus('body', [0, 2.04, -0.18], [1.05, 1.07], 0.042, DARK_LEATHER, { mat: MAT.LEATHER, rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 5, max: 0 });
    k.torus('body', [0, 2.16, 0.85], [0.94, 1.02], 0.038, DARK_LEATHER, { mat: MAT.LEATHER, rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 5, max: 0 });
    // Riveted bronze pectoral chest armor across the lower throat/chest with hanging war-bells
    {
      const chRows = [];
      for (let j = 0; j < 3; j++) {
        const v = j / 2, r = [];
        for (let i = 0; i < 7; i++) {
          const a = -0.88 + (i / 6) * 1.76;
          r.push({ p: [S(a) * (0.72 + v * 0.06), 2.36 - v * 0.34, 1.18 + C(a) * (0.44 + v * 0.04)], b: 'body' });
        }
        chRows.push(r);
      }
      k.sheet(chRows, BRONZE, { ...BZ, thick: 0.028, rimCol: GOLD, subdiv: 1, max: 1 });
      for (const a of [-0.55, 0, 0.55]) {
        const bx = S(a) * 0.78, bz = 1.18 + C(a) * 0.49;
        k.tube([{ p: [bx, 2.02, bz], r: 0.022 }, { p: [bx, 1.88, bz], r: 0.056 }], { b: 'body', c: GOLD, ...BR, seg: 7, max: 0 });
      }
    }

    for (const [n, x] of [['R', -1], ['L', 1]]) {
      // ---- Long Curved Ivory War Tusks, Filigree Brass Rings & Wicked Lashed Curved Steel Tusk-Swords ----
      k.tube([
        { p: [x * 0.26, 2.52, 2.2], r: 0.11 },
        { p: [x * 0.36, 2.2, 2.62], r: 0.094 },
        { p: [x * 0.4, 2.06, 3.06], r: 0.068 },
        { p: [x * 0.34, 2.2, 3.48], r: 0.018 },
      ], { b: 'ehead', c: IVORY, mat: MAT.CHITIN, seg: 10, rough: 0.32 });
      // Fleshy wrinkled tusk-socket lip
      k.torus('ehead', [x * 0.275, 2.47, 2.26], 0.118, 0.026, D, { ...hide, rot: [0.95, x * 0.22, 0], seg: 10, tseg: 5, max: 0 });
      // Two ornate brass-capped tusk rings with embossed filigree ridges & studs
      k.tube([{ p: [x * 0.365, 2.18, 2.65], r: 0.102 }, { p: [x * 0.388, 2.12, 2.8], r: 0.095 }], { b: 'ehead', c: BRONZE, ...BZ, seg: 10, max: 1 });
      k.torus('ehead', [x * 0.365, 2.18, 2.65], 0.104, 0.013, GOLD, { ...BR, rot: [1.3, x * 0.12, 0], seg: 10, tseg: 4, max: 0 });
      k.torus('ehead', [x * 0.388, 2.12, 2.8], 0.097, 0.013, GOLD, { ...BR, rot: [1.35, x * 0.08, 0], seg: 10, tseg: 4, max: 0 });
      k.tube([{ p: [x * 0.398, 2.075, 2.98], r: 0.084 }, { p: [x * 0.382, 2.105, 3.22], r: 0.068 }], { b: 'ehead', c: GOLD, ...BR, seg: 10, max: 1 });
      // Leather cross-lashings & brass rivets strapping the curved steel tusk-sword onto the ivory tusk
      for (const [lz, ly, lr] of [[3.04, 2.08, 0.086], [3.16, 2.1, 0.076]]) {
        k.torus('ehead', [x * 0.39, ly, lz], lr, 0.013, DARK_LEATHER, { mat: MAT.LEATHER, rot: [1.55, x * -0.1, 0], seg: 9, tseg: 4, max: 0 });
      }
      // Wicked curved twin-stage steel tusk-sword lashed cleanly onto the outer/front tusk collar
      k.blade('ehead', [x * 0.392, 2.09, 3.16], 0.38, 0.082, 0.068, 0.028, '#dfe5ec', { ...M, rough: 0.2, rot: [-0.32, x * -0.14, 0], tip: 0.92, max: 1 });
      k.blade('ehead', [x * 0.34, 2.21, 3.49], 0.42, 0.068, 0.044, 0.024, '#eaf0f6', { ...M, rough: 0.16, rot: [-0.72, x * -0.18, 0], tip: 0.28, max: 1 });

      // ---- Expressive Dark Eyes with Thick Wrinkled Upper & Lower Eyelids ----
      k.ball('ehead', [x * 0.455, 2.88, 2.24], [0.036, 0.048, 0.048], '#140d08', { seg: 8, mat: MAT.CHITIN, rough: 0.12, max: 0 });
      k.ball('ehead', [x * 0.482, 2.892, 2.26], 0.011, '#d8c9b0', { seg: 5, rough: 0.1, mat: MAT.CHITIN, max: 0 }); // catchlight
      // Thick wrinkled upper & lower eyelid folds hugging the eyeball
      k.tube([
        { p: [x * 0.44, 2.91, 2.3], r: 0.022 },
        { p: [x * 0.465, 2.935, 2.24], r: 0.026 },
        { p: [x * 0.455, 2.905, 2.18], r: 0.022 },
      ], { b: 'ehead', c: D, seg: 6, subdiv: 1, max: 0, ...hide });
      k.tube([
        { p: [x * 0.44, 2.845, 2.29], r: 0.02 },
        { p: [x * 0.462, 2.828, 2.24], r: 0.022 },
        { p: [x * 0.45, 2.848, 2.18], r: 0.02 },
      ], { b: 'ehead', c: D, seg: 6, subdiv: 1, max: 0, ...hide });

      // ---- Thick Organically Contoured Ears with Branching Cartilage Veining ----
      const earPt = (q, a, iVal = 0) => {
        const rimFold = Math.sin(q * Math.PI) * 0.12;
        return [
          x * (0.47 + q * C(a) * 0.38 + q * 0.44),
          2.98 + S(a) * q * 0.76 - q * 0.26,
          1.78 - q * 0.44 - rimFold + S(iVal * 1.4) * 0.045 * q,
        ];
      };
      const rows = [];
      for (let j = 0; j < 5; j++) {
        const r = [], q = j / 4;
        for (let i = 0; i < 8; i++) {
          const a = -0.95 + (i / 7) * 2.45;
          r.push({ p: earPt(q, a, i), b: 'ear' + n });
        }
        rows.push(r);
      }
      k.sheet(rows, (v) => (v < 0.45 ? G : '#887871'), { ...hide, thick: 0.056, subdiv: 1 });
      // Raised organic cartilage veining radiating cleanly along the ear's front surface
      for (const aV of [-0.55, 0.15, 0.85, 1.35]) {
        const vein = [];
        for (let s = 0; s < 4; s++) {
          const q = 0.18 + s * 0.24;
          const pt = earPt(q, aV, (aV + 0.95) / 2.45 * 7);
          vein.push({ p: [pt[0], pt[1], pt[2] + 0.032], r: 0.022 - s * 0.0045 });
        }
        k.tube(vein, { b: 'ear' + n, c: D, seg: 5, subdiv: 1, max: 0, ...hide });
      }

      // ---- Massive Pillar Legs with Riveted Bronze Knee & Ankle Greaves + Sculpted Toenails ----
      for (const [f, z, zz] of [['F', 1.0, 1.02], ['H', -1.15, -1.12]]) {
        const bUp = 'leg' + f + n, bLo = 'leg' + f + n + '2';
        k.tube([
          { p: [x * 0.5, 2.22, z], r: [0.42, 0.52], b: bUp },
          { p: [x * 0.52, 1.5, z], r: [0.34, 0.38], b: bUp },
          { p: [x * 0.52, 0.96, zz], r: 0.28, b: bUp },
          { p: [x * 0.52, 0.88, zz], r: 0.278, c: D, b: bLo },
          { p: [x * 0.52, 0.48, zz], r: 0.248, c: D, b: bLo },
          { p: [x * 0.52, 0.14, zz + 0.02], r: 0.285, c: D, b: bLo },
          { p: [x * 0.52, 0, zz + 0.03], r: 0.31, c: D, b: bLo },
        ], { c: G, seg: 12, wrinkle: 8, wrinkleAmp: 0.032, ...hide });
        for (let i = -1.5; i <= 1.5; i += 1) {
          k.ball(bLo, [x * 0.52 + i * 0.1, 0.08, zz + 0.3 - Math.abs(i) * 0.035], [0.058, 0.062, 0.04], '#d7ccb4', { seg: 6, mat: MAT.CHITIN, rough: 0.45, max: 0 });
        }
        // Riveted curved bronze knee greave (poleyn) wrapping front & outer knee cleanly outside hide
        const knRows = [];
        for (let j = 0; j < 3; j++) {
          const v = j / 2, r = [], rad = 0.35 + (j === 1 ? 0.028 : 0);
          for (let i = 0; i < 5; i++) {
            const a = -0.95 + (i / 4) * 2.15; // front & outer arc
            r.push({ p: [x * (0.52 + S(a) * rad), 1.38 - v * 0.36, zz + C(a) * rad], b: bUp });
          }
          knRows.push(r);
        }
        k.sheet(knRows, BRONZE, { ...BZ, thick: 0.024, rimCol: GOLD, subdiv: 1, max: 1 });
        k.torus(bUp, [x * 0.52, 1.2, zz], 0.34, 0.02, DARK_LEATHER, { mat: MAT.LEATHER, seg: 12, tseg: 4, max: 0 });
        for (const aR of [-0.55, 0.1, 0.75]) {
          k.ball(bUp, [x * (0.52 + S(aR) * 0.375), 1.34, zz + C(aR) * 0.375], 0.018, GOLD, { ...BR, seg: 5, max: 0 });
        }
        // Heavy riveted bronze ankle greave cuff encircling lower leg cleanly outside hide
        k.tube([
          { p: [x * 0.52, 0.56, zz], r: 0.295 },
          { p: [x * 0.52, 0.41, zz + 0.006], r: 0.305 },
          { p: [x * 0.52, 0.25, zz + 0.012], r: 0.315 },
        ], { b: bLo, c: BRONZE, ...BZ, seg: 12, capA: false, capB: false, subdiv: 1, max: 1 });
        for (const [ry, rr] of [[0.55, 0.302], [0.26, 0.32]]) {
          k.torus(bLo, [x * 0.52, ry, zz + 0.008], rr, 0.016, GOLD, { ...BR, seg: 12, tseg: 4, max: 0 });
        }
        for (let r = 0; r < 6; r++) {
          const a = (r / 6) * TAU;
          k.ball(bLo, [x * 0.52 + S(a) * 0.312, 0.41, zz + 0.008 + C(a) * 0.312], 0.016, '#f2cf6c', { ...BR, seg: 5, max: 0 });
        }
      }

      // ---- Rich Gold-Trimmed Team War-Blanket & Heavy Riveted Bronze/Iron Flank Armor Lames ----
      const d = [];
      for (let j = 0; j < 5; j++) {
        const r = [];
        for (let i = 0; i < 7; i++) {
          r.push({ p: [x * [0.64, 0.96, 1.12, 1.14, 1.11][j], [3.08, 2.82, 2.38, 1.92, 1.56 - (i % 2) * 0.08][j], -1.2 + i * 0.38], b: 'body' });
        }
        d.push(r);
      }
      k.sheet(d, '#d5d5d5', { team: 0.95, mat: MAT.CLOTH, rough: 0.9, thick: 0.03, rimCol: GOLD, subdiv: 1 });
      // Pure metallic gold hem border + hanging golden tassels along bottom of war-blanket
      k.tube(d[4].map((q) => ({ p: [q.p[0] + x * 0.018, q.p[1], q.p[2]], r: 0.022 })), { b: 'body', c: GOLD, ...BR, seg: 6, subdiv: 1, max: 1 });
      for (let i = 0; i < 7; i++) {
        const q = d[4][i].p;
        k.tube([
          { p: [q[0] + x * 0.02, q[1], q[2]], r: 0.022 },
          { p: [q[0] + x * 0.02, q[1] - 0.07, q[2]], r: 0.03 },
          { p: [q[0] + x * 0.02, q[1] - 0.14, q[2]], r: 0.01 },
        ], { b: 'body', c: GOLD, ...BR, seg: 5, subdiv: 1, max: 0 });
      }
      // 3 overlapping tiers of heavy riveted bronze & dark-iron flank armor plates hung cleanly OUTSIDE the cloth!
      const tiers = [
        { y0: 2.74, y1: 2.46, x0: 1.05, x1: 1.175, c: BRONZE, mo: BZ },
        { y0: 2.47, y1: 2.17, x0: 1.175, x1: 1.21, c: IRON, mo: IR },
        { y0: 2.18, y1: 1.88, x0: 1.2, x1: 1.215, c: BRONZE, mo: BZ },
      ];
      for (let t = 0; t < tiers.length; t++) {
        const tr = tiers[t];
        const aRows = [[], []];
        for (let i = 0; i < 6; i++) {
          const z = -0.98 + i * 0.376;
          aRows[0].push({ p: [x * tr.x0, tr.y0, z], b: 'body' });
          aRows[1].push({ p: [x * tr.x1, tr.y1, z], b: 'body' });
        }
        k.sheet(aRows, tr.c, { ...tr.mo, thick: 0.028, rimCol: GOLD, subdiv: 1, max: 1 });
        // Golden lower bevel rim & bronze studs across each overlapping flank armor tier
        k.tube(aRows[1].map((q) => ({ p: [q.p[0] + x * 0.016, q.p[1], q.p[2]], r: 0.014 })), { b: 'body', c: GOLD, ...BR, seg: 5, subdiv: 1, max: 0 });
        for (let i = 0; i < 5; i++) {
          const zm = -0.792 + i * 0.376;
          k.ball('body', [x * (tr.x0 + (tr.x1 - tr.x0) * 0.4 + 0.022), (tr.y0 + tr.y1) * 0.5, zm], 0.02, GOLD, { ...BR, seg: 5, max: 0 });
          // Vertical lame seam divider bar
          k.limb('body', [x * (tr.x0 + 0.016), tr.y0, zm - 0.188], [x * (tr.x1 + 0.016), tr.y1, zm - 0.188], 0.012, 0.012, DARK_BRONZE, { ...BZ, seg: 4, max: 0 });
        }
      }
      // Heavy leather suspension straps anchoring the flank armor up to the howdah timber deck
      for (const sz of [-0.72, -0.1, 0.52]) {
        k.limb('body', [x * 0.72, 3.24, sz], [x * 1.05, 2.74, sz], 0.024, 0.022, DARK_LEATHER, { mat: MAT.LEATHER, seg: 5, max: 0 });
      }

      // ---- Fortress War Tower Howdah: Crenellated Battlements, Iron Corner Brackets, Sun-Shields & War Pennons ----
      k.box('body', [x * 0.69, 3.55, -0.1], [0.085, 0.62, 1.66], WOOD, { mat: MAT.WOOD, rough: 0.78, max: 2 });
      k.box('body', [x * 0.7, 3.88, -0.1], [0.12, 0.075, 1.74], DARK_WOOD, { mat: MAT.WOOD, max: 1 });
      // Carved crenellated wooden merlons along the side battlements (with arrow-slit embrasures!)
      for (const mz of [-0.74, -0.32, 0.1, 0.52]) {
        k.box('body', [x * 0.7, 4.02, mz], [0.105, 0.22, 0.24], WOOD, { mat: MAT.WOOD, rough: 0.78, max: 1 });
        k.box('body', [x * 0.7, 4.14, mz], [0.125, 0.04, 0.27], DARK_WOOD, { mat: MAT.WOOD, max: 0 });
      }
      // 3 embossed flank war shields with golden rim, rivets & raised golden lion/sun medallions
      for (const z of [-0.56, 0, 0.56]) {
        k.ball('body', [x * 0.765, 3.58, -0.1 + z], [0.052, 0.255, 0.255], '#c2c2c2', { team: 1, mat: MAT.LEATHER, seg: 11, max: 1 });
        k.torus('body', [x * 0.765, 3.58, -0.1 + z], 0.254, 0.016, GOLD, { ...BR, rot: [0, 0, Math.PI / 2], seg: 11, tseg: 4, max: 1 });
        sunMedallion(k, 'body', [x * 0.808, 3.58, -0.1 + z], 'x', x, 0.095, { maxMain: 1, maxRay: 0, rays: 8 });
        for (let r = 0; r < 6; r++) {
          const a = (r / 6) * TAU;
          k.ball('body', [x * 0.79, 3.58 + S(a) * 0.21, -0.1 + z + C(a) * 0.21], 0.012, '#f2cf6c', { ...BR, seg: 5, max: 0 });
        }
      }
      // Iron corner brackets, carved corner timber posts, golden finials & fluttering corner war pennons!
      for (const z of [-0.89, 0.69]) {
        // Forged iron L-brackets strapping each fortress corner
        for (const by of [3.34, 3.76]) {
          k.box('body', [x * 0.72, by, z], [0.14, 0.085, 0.14], IRON, { ...IR, max: 0 });
          k.ball('body', [x * 0.79, by, z], 0.018, GOLD, { ...BR, seg: 5, max: 0 });
        }
        // Tall carved corner posts supporting arched pavilion roof & topped by golden finials + faction war pennons
        k.tube([
          { p: [x * 0.68, 3.22, z], r: 0.048 },
          { p: [x * 0.68, 4.25, z], r: 0.04 },
          { p: [x * 0.68, 5.26, z], r: 0.036 },
        ], { b: 'body', c: DARK_WOOD, mat: MAT.WOOD, seg: 7, max: 1 });
        // Golden finial spire protruding cleanly from roof corners
        k.tube([
          { p: [x * 0.76, 5.2, z + (z > 0 ? 0.06 : -0.06)], r: 0.038 },
          { p: [x * 0.76, 5.44, z + (z > 0 ? 0.06 : -0.06)], r: 0.024 },
          { p: [x * 0.76, 5.74, z + (z > 0 ? 0.06 : -0.06)], r: 0.008 },
        ], { b: 'body', c: GOLD, ...BR, seg: 7, max: 1 });
        k.ball('body', [x * 0.76, 5.44, z + (z > 0 ? 0.06 : -0.06)], 0.044, GOLD, { ...BR, seg: 7, max: 0 });
        // Fluttering faction war pennons at all 4 tower corners (super readable from angled 3D top view!)
        swallowtailPennon(k, 'body', [x * 0.76, 5.54, z + (z > 0 ? 0.06 : -0.06)], 0.68, 0.135, {
          waveX: 0.075, tiltX: x * 0.09, phase: z > 0 ? 0.4 : 1.7, thick: 0.01, max: 1,
        });
      }
    }

    // Howdah saddle deck, front/rear crenellated walls, front shield, arrow-quiver barrel & arched pavilion roof
    k.sheet([-0.64, 0, 0.64].map((x) => [0, 1, 2, 3, 4, 5].map((i) => ({ p: [x, x ? 3.08 : 3.26, -1.2 + i * 0.45], b: 'body' }))), '#d5d5d5', { team: 0.95, mat: MAT.CLOTH, rough: 0.9, subdiv: 1 });
    k.box('body', [0, 3.27, -0.1], [1.48, 0.12, 1.76], DARK_WOOD, { mat: MAT.WOOD });
    for (const z of [-0.89, 0.69]) {
      k.box('body', [0, 3.53, z], [1.42, 0.56, 0.085], WOOD, { mat: MAT.WOOD });
      k.box('body', [0, 3.84, z], [1.48, 0.075, 0.12], DARK_WOOD, { mat: MAT.WOOD, max: 1 });
      // Crenellated merlons on front & rear parapet walls
      for (const mx of [-0.44, 0, 0.44]) {
        k.box('body', [mx, 3.98, z], [0.24, 0.22, 0.105], WOOD, { mat: MAT.WOOD, max: 1 });
        k.box('body', [mx, 4.1, z], [0.27, 0.04, 0.125], DARK_WOOD, { mat: MAT.WOOD, max: 0 });
      }
    }
    // Front fortress heraldic shield with embossed golden sun-medallion
    k.ball('body', [0, 3.58, 0.76], [0.24, 0.24, 0.05], '#c2c2c2', { team: 1, mat: MAT.LEATHER, seg: 10, max: 1 });
    k.torus('body', [0, 3.58, 0.76], 0.24, 0.015, GOLD, { ...BR, rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 4, max: 0 });
    sunMedallion(k, 'body', [0, 3.58, 0.805], 'z', 1, 0.09, { maxMain: 1, maxRay: 0 });

    // Arrow-quiver barrel mounted cleanly inside front-right corner of howdah deck, bristling with fletched arrows
    k.tube([
      { p: [-0.46, 3.33, 0.34], r: 0.125 },
      { p: [-0.46, 3.64, 0.34], r: 0.142 },
      { p: [-0.46, 3.94, 0.34], r: 0.132 },
    ], { b: 'body', c: WOOD, mat: MAT.WOOD, rough: 0.78, seg: 10, max: 1 });
    for (const by of [3.46, 3.82]) {
      k.torus('body', [-0.46, by, 0.34], 0.138, 0.013, IRON, { ...IR, seg: 10, tseg: 4, max: 0 });
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU, rr = i === 0 ? 0 : 0.072;
      const ax = -0.46 + S(a) * rr, az = 0.34 + C(a) * rr;
      k.limb('body', [ax, 3.88, az], [ax + S(a) * 0.035, 4.24 + (i % 3) * 0.03, az + C(a) * 0.035], 0.008, 0.007, '#cbb589', { mat: MAT.WOOD, seg: 4, max: 0 });
      k.box('body', [ax + S(a) * 0.032, 4.19 + (i % 3) * 0.03, az + C(a) * 0.032], [0.01, 0.095, 0.038], i % 2 ? '#f2ece0' : '#c82e24', { rot: [0, a, 0.08], mat: MAT.FUR, sharp: true, max: 0 });
    }

    // Arched Pavilion Canopy Roof + Golden Corner Ridge Ribs + Draped Fringed Awning Valances + Lotus Spire Finial
    k.box('body', [0, 5.42, -0.1], [1.74, 0.38, 1.96], '#d4d4d4', { taper: 0.24, team: 1, mat: MAT.CLOTH, rough: 0.9 });
    k.box('body', [0, 5.22, -0.1], [1.78, 0.06, 2.0], GOLD, { ...BR, max: 1 });
    // Golden arched corner ridge ribs climbing to the lotus roof finial
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      k.limb('body', [sx * 0.86, 5.23, -0.1 + sz * 0.96], [0, 5.61, -0.1], 0.022, 0.018, GOLD, { ...BR, seg: 6, max: 0 });
    }
    k.tube([
      { p: [0, 5.58, -0.1], r: 0.11 },
      { p: [0, 5.74, -0.1], r: 0.055 },
      { p: [0, 5.98, -0.1], r: 0.01 },
    ], { b: 'body', c: GOLD, ...BR, seg: 9, max: 1 });
    k.ball('body', [0, 5.74, -0.1], 0.072, GOLD, { ...BR, seg: 8, max: 0 });

    // Draped scalloped fringed awning valances hanging beneath all 4 eaves of the pavilion roof
    for (const sx of [-1, 1]) {
      const vRows = [[], []];
      for (let i = 0; i < 7; i++) {
        const z = -1.04 + (i / 6) * 1.88;
        vRows[0].push({ p: [sx * 0.84, 5.2, z], b: 'body' });
        vRows[1].push({ p: [sx * 0.86, 4.95 - (i % 2) * 0.085, z], b: 'body' });
      }
      k.sheet(vRows, '#d6d6d6', { team: 1, mat: MAT.CLOTH, rough: 0.9, thick: 0.014, rimCol: GOLD, subdiv: 1, max: 1 });
      k.tube(vRows[1].map((q) => ({ p: q.p, r: 0.014 })), { b: 'body', c: GOLD, ...BR, seg: 5, subdiv: 1, max: 0 });
    }
    for (const [sz, z] of [[-1, -1.04], [1, 0.84]]) {
      const vRows = [[], []];
      for (let i = 0; i < 7; i++) {
        const vx = -0.84 + (i / 6) * 1.68;
        vRows[0].push({ p: [vx, 5.2, z], b: 'body' });
        vRows[1].push({ p: [vx, 4.95 - (i % 2) * 0.085, z + sz * 0.02], b: 'body' });
      }
      k.sheet(vRows, '#d6d6d6', { team: 1, mat: MAT.CLOTH, rough: 0.9, thick: 0.014, rimCol: GOLD, subdiv: 1, max: 1 });
      k.tube(vRows[1].map((q) => ({ p: q.p, r: 0.014 })), { b: 'body', c: GOLD, ...BR, seg: 5, subdiv: 1, max: 0 });
    }

    // Tail with tufted hair whisk
    k.tube([{ p: [0, 2.6, -1.98], r: 0.065 }, { p: [0, 1.95, -2.14], r: 0.04 }, { p: [0, 1.42, -2.2], r: 0.025 }], { b: 'tail', c: G, seg: 7, max: 1, ...hide });
    k.ball('tail', [0, 1.32, -2.22], [0.055, 0.17, 0.055], '#28221e', { seg: 7, mat: MAT.FUR, max: 0 });

    // ---- Second Rider: Armored Mahout Driver on Elephant's Neck ----
    buildMahout(k);

    // ---- Upgraded Armored Archer in the War Howdah Tower (posed drawing war recurve bow, bound to rider bone) ----
    {
      const roy = 3.24, roz = -0.14, SKIN_A = '#bd845e';
      // Standing legs planted cleanly on howdah deck + sculpted torso + head
      for (const x of [-1, 1]) {
        k.tube([
          { p: [x * 0.12, 0.95 + roy, roz], r: [0.092, 0.095] },
          { p: [x * 0.14, 0.5 + roy, roz + 0.02], r: [0.064, 0.068] },
          { p: [x * 0.15, 0.12 + roy, roz], r: [0.048, 0.052], c: '#372317', mat: MAT.LEATHER },
        ], { b: 'rider', c: '#6c5a44', mat: MAT.CLOTH, seg: 8, max: 1 });
      }
      k.tube([
        { p: [0, 0.88 + roy, roz], r: [0.158, 0.118] },
        { p: [0, 1.14 + roy, roz + 0.008], r: [0.16, 0.118] },
        { p: [0, 1.32 + roy, roz + 0.014], r: [0.196, 0.134] },
        { p: [0, 1.46 + roy, roz], r: [0.17, 0.108] },
        { p: [0, 1.56 + roy, roz + 0.008], r: [0.056, 0.054], c: SKIN_A, mat: MAT.SKIN },
      ], { b: 'rider', c: '#c8c8c8', team: 1, mat: MAT.CLOTH, seg: 10 });
      k.ball('rider', [0, 1.66 + roy, roz + 0.012], [0.085, 0.11, 0.098], SKIN_A, { seg: 10, mat: MAT.SKIN, rough: 0.6 });
      for (const sx of [-1, 1]) {
        k.ball('rider', [sx * 0.032, 1.67 + roy, roz + 0.104], 0.01, '#18100a', { seg: 5, mat: MAT.CHITIN, max: 0 });
      }
      // Bronze-and-steel lamellar cuirass + golden shoulder pauldrons
      for (let i = 0; i < 4; i++) {
        const y = 1.12 + roy + i * 0.08;
        k.tube([
          { p: [0, y - 0.036, roz + 0.01], r: [0.18 + i * 0.008, 0.136 + i * 0.004] },
          { p: [0, y + 0.036, roz + 0.01], r: [0.172 + i * 0.008, 0.128 + i * 0.004] },
        ], { b: 'rider', c: i % 2 ? BRONZE : STEEL, ...(i % 2 ? BZ : M), seg: 11, capA: false, capB: false, subdiv: 1, max: 1 });
      }
      for (const sx of [-1, 1]) {
        k.ball('rider', [sx * 0.215, 1.42 + roy, roz], [0.095, 0.08, 0.1], GOLD, { ...BR, seg: 9, to: 0.58, max: 1 });
      }
      // Left bow-arm extended forward gripping recurve bow + right draw-arm pulling arrow nock back
      const bx = 0.22, by = 1.24 + roy, bz = roz + 0.42;
      k.tube([
        { p: [0.215, 1.41 + roy, roz], r: 0.06 },
        { p: [0.24, 1.31 + roy, roz + 0.19], r: 0.052, c: DARK_LEATHER, mat: MAT.LEATHER },
        { p: [bx, by, bz + 0.03], r: 0.036, c: '#4a2e1a', mat: MAT.LEATHER },
      ], { b: 'rider', c: '#b89464', mat: MAT.CLOTH, seg: 8, max: 1 });
      k.ball('rider', [bx, by, bz + 0.04], 0.04, '#4a2e1a', { mat: MAT.LEATHER, seg: 6, max: 0 });
      k.tube([
        { p: [-0.215, 1.41 + roy, roz], r: 0.06 },
        { p: [-0.24, 1.32 + roy, roz + 0.12], r: 0.052, c: DARK_LEATHER, mat: MAT.LEATHER },
        { p: [bx - 0.04, by, bz - 0.3], r: 0.036, c: '#4a2e1a', mat: MAT.LEATHER },
      ], { b: 'rider', c: '#b89464', mat: MAT.CLOTH, seg: 8, max: 1 });
      k.ball('rider', [bx - 0.02, by, bz - 0.31], 0.038, '#4a2e1a', { mat: MAT.LEATHER, seg: 6, max: 0 });
      // Conical imperial war helmet with golden brow rim, cheek guards & flowing crest plume
      k.ball('rider', [0, 1.7 + roy, roz + 0.006], [0.114, 0.126, 0.128], STEEL, { seg: 12, to: 0.56, ...M });
      k.torus('rider', [0, 1.69 + roy, roz + 0.006], [0.116, 0.13], 0.012, GOLD, { ...BR, seg: 11, tseg: 4, max: 1 });
      k.box('rider', [0, 1.675 + roy, roz + 0.13], [0.02, 0.085, 0.014], GOLD, { ...BR, max: 0 });
      for (const sx of [-1, 1]) {
        k.box('rider', [sx * 0.09, 1.62 + roy, roz + 0.04], [0.014, 0.105, 0.068], STEEL, { ...M, rot: [0.05, sx * 0.15, sx * -0.14], max: 0 });
      }
      k.limb('rider', [0, 1.81 + roy, roz + 0.006], [0, 1.94 + roy, roz + 0.006], 0.022, 0.006, GOLD, { ...BR, seg: 6, max: 1 });
      k.tube([
        { p: [0, 1.92 + roy, roz + 0.006], r: 0.024 },
        { p: [0, 1.96 + roy, roz - 0.1], r: 0.044 },
        { p: [0, 1.84 + roy, roz - 0.22], r: 0.01 },
      ], { b: 'rider', c: '#ececec', team: 1, mat: MAT.FUR, seg: 7, max: 1 });
      // Back quiver with fletched arrows
      k.tube([
        { p: [0.1, 1.08 + roy, roz - 0.16], r: 0.05 },
        { p: [-0.08, 1.48 + roy, roz - 0.17], r: 0.068 },
      ], { b: 'rider', c: DARK_LEATHER, mat: MAT.LEATHER, seg: 8, max: 0 });
      // Sculpted war recurve bow gripped solidly in left hand + drawn string to right hand + nocked broadhead arrow!
      k.tube([
        { p: [bx, by - 0.54, bz - 0.16], r: 0.009, c: IVORY },
        { p: [bx, by - 0.34, bz - 0.02], r: 0.017 },
        { p: [bx, by, bz + 0.05], r: 0.024, c: DARK_LEATHER, mat: MAT.LEATHER },
        { p: [bx, by + 0.34, bz - 0.02], r: 0.017 },
        { p: [bx, by + 0.54, bz - 0.16], r: 0.009, c: IVORY },
      ], { b: 'rider', c: '#8d5b2c', mat: MAT.WOOD, rough: 0.64, seg: 7, max: 1 });
      k.limb('rider', [bx, by - 0.53, bz - 0.15], [bx, by, bz - 0.31], 0.005, 0.005, '#efe9da', { mat: MAT.CLOTH, seg: 4, max: 0 });
      k.limb('rider', [bx, by + 0.53, bz - 0.15], [bx, by, bz - 0.31], 0.005, 0.005, '#efe9da', { mat: MAT.CLOTH, seg: 4, max: 0 });
      k.limb('rider', [bx, by, bz - 0.31], [bx, by, bz + 0.36], 0.007, 0.007, '#cbb589', { mat: MAT.WOOD, seg: 5, max: 1 });
      k.blade('rider', [bx, by, bz + 0.34], 0.11, 0.032, 0.02, 0.01, '#e6ebf2', { ...M, tip: 0.25, max: 0 });
      // Tall gleaming guardian spear racked cleanly against the rear-right timber rail inside the howdah
      k.limb('body', [-0.46, 3.33, -0.8], [-0.46, 5.18, -0.8], 0.02, 0.016, WOOD, { mat: MAT.WOOD, seg: 6, max: 1 });
      k.torus('body', [-0.46, 3.84, -0.8], 0.028, 0.008, IRON, { ...IR, seg: 8, tseg: 4, max: 0 });
      k.blade('body', [-0.46, 5.16, -0.8], 0.34, 0.048, 0.034, 0.018, '#e6ebf2', { ...M, rot: [-Math.PI / 2, 0, 0], max: 0 });
    }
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
