import { MAT, Skeleton } from '../modelkit.js';
import { CLIP } from '../../shared/units.js';
import { arm, bump, humanBones, humanCommon, seg, skirt } from './human.js';
import { BR, DARK_LEATHER, DARK_STEEL, GOLD, LEATHER, M } from './soldiers.js';
import { S, C, TAU, mix, ss, gait, WALK4 } from './beasts-common.js';

// ---------------------------------------------------------------- gorilla (Silverback War-Ape)
export const gorilla = {
  scale: 0.84,
  skeleton() {
    const s = new Skeleton()
      .bone('hips', null, 0, 0.72, -0.42)
      .bone('torso', 'hips', 0, 0.85, -0.25)
      .bone('ghead', 'torso', 0, 1.36, 0.5)
      .bone('jaw', 'ghead', 0, 1.33, 0.62);
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      s.bone('arm' + n, 'torso', x * 0.42, 1.2, 0.32)
        .bone('fore' + n, 'arm' + n, x * 0.5, 0.66, 0.32)
        .bone('hand' + n, 'fore' + n, x * 0.46, 0.14, 0.42)
        .bone('leg' + n, 'hips', x * 0.2, 0.66, -0.42)
        .bone('leg' + n + '2', 'leg' + n, x * 0.27, 0.38, -0.22);
    }
    return s.bone('rock', 'handR', -0.46, 0.14, 0.42);
  },
  build(k) {
    const B = '#211d1a', BD = '#181513', S2 = '#a9a7a3', S3 = '#c2c0bc', F = '#3b322d', SCAR = '#6b5349';
    const BRONZE = '#bf8935', BRONZE_D = '#8e6224';
    const fur = { rough: 0.95, mat: MAT.FUR }, skin = { rough: 0.6, mat: MAT.LEATHER };

    // Massive silverback barrel torso with sculpted dorsal spine groove & broad ribcage
    k.tube([
      { p: [0, 0.6, -0.63], r: [0.22, 0.22], b: 'hips' },
      { p: [0, 0.76, -0.45], r: [0.35, 0.34], b: 'hips' },
      { p: [0, 0.98, -0.1], r: [0.46, 0.41], b: 'torso' },
      { p: [0, 1.18, 0.23], r: [0.54, 0.45], b: 'torso' },
      { p: [0, 1.32, 0.44], r: [0.4, 0.34], b: 'torso' },
      { p: [0, 1.4, 0.54], r: [0.22, 0.21], b: 'ghead' },
    ], {
      c: B, back: S2, belly: F, seg: 16, ...fur,
      profile: (a, f) => 1 + Math.cos(a * 2) * 0.04 * Math.sin(f * Math.PI) - Math.max(0, S(a) - 0.85) * 0.12,
    });

    // Pronounced silverback trapezius neck hump & shaggy dark-to-silver shoulder ruff
    k.ball('torso', [0, 1.425, 0.31], [0.32, 0.2, 0.28], B, { seg: 12, rot: [-0.36, 0, 0], max: 1, ...fur });
    k.ball('torso', [0, 1.47, 0.22], [0.26, 0.13, 0.24], S2, { seg: 10, rot: [-0.46, 0, 0], max: 1, ...fur });

    // Thick layered silvery-grey fur saddle sweeping across the back (iconic overhead silhouette!)
    {
      const backPt = (t, ang, lift = 0) => {
        const y = 0.76 + t * 0.5, z = -0.45 + t * 0.79;
        const rx = 0.35 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.65) * 0.19;
        const ry = 0.34 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.65) * 0.12;
        return [
          S(ang) * (rx + lift),
          y + C(ang) * (ry + lift) * 0.85,
          z - C(ang) * (ry + lift) * 0.53,
        ];
      };
      const rows = [0.02, 0.34, 0.66, 0.96].map((t, j) => Array.from({ length: 9 }, (_, i) => {
        const u = i / 8 * 2 - 1, ang = u * 1.15;
        const jag = (j === 0 || j === 3) ? (i % 2) * 0.025 : 0;
        const p = backPt(t, ang, 0.022);
        p[1] += jag * 0.35;
        p[2] -= jag * 0.7;
        return { p, b: j === 0 ? 'hips' : 'torso', c: Math.abs(u) > 0.72 ? '#7c7974' : (j === 1 || j === 2 ? S3 : S2) };
      }));
      k.sheet(rows, S2, { ...fur, thick: 0.028, subdiv: 1, max: 1 });

      // Shaggy swept silvery-grey shoulder & flank fur mantle tufts (LOD 0)
      for (const x of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const t = i / 4;
          const cy = 0.86 + t * 0.44, cz = -0.3 + t * 0.62;
          const rx = 0.36 + Math.sin(t * Math.PI) * 0.16;
          k.tube([
            { p: [x * (rx * 0.84), cy + 0.14, cz + 0.02], r: [0.055, 0.035] },
            { p: [x * (rx * 1.06), cy + 0.05, cz - 0.07], r: [0.044, 0.026] },
            { p: [x * (rx * 1.08), cy - 0.05, cz - 0.17], r: 0.008 },
          ], { b: i === 0 ? 'hips' : 'torso', c: i >= 3 ? B : S2, seg: 6, max: 0, ...fur });
        }
      }

      // Sculpted dark-leather chest pectorals, ridged abdominal muscles & battle scars
      for (const x of [-1, 1]) {
        k.ball('torso', [x * 0.185, 1.045, 0.445], [0.215, 0.185, 0.135], F, { seg: 11, rot: [0.55, x * 0.22, 0], max: 1, ...skin });
        k.ball('torso', [x * 0.22, 1.15, 0.42], [0.14, 0.11, 0.09], '#322a26', { seg: 8, rot: [0.45, x * 0.28, 0], max: 0, ...skin });
        for (let r = 0; r < 3; r++) {
          k.ball(r === 2 ? 'hips' : 'torso', [x * (0.11 - r * 0.015), 0.84 - r * 0.105, 0.28 - r * 0.19], [0.115 - r * 0.012, 0.072, 0.085], F, {
            seg: 8, rot: [0.62, x * 0.12, 0], max: r === 0 ? 1 : 0, ...skin,
          });
        }
      }
      // Diagonal claw battle scars across right pectoral
      for (const [dy, dz] of [[0.035, 0.015], [0, 0], [-0.035, -0.015]]) {
        k.tube([
          { p: [-0.29, 1.11 + dy, 0.515 + dz], r: [0.009, 0.005] },
          { p: [-0.18, 1.055 + dy, 0.57 + dz], r: [0.011, 0.005] },
          { p: [-0.08, 0.995 + dy, 0.555 + dz], r: [0.007, 0.004] },
        ], { b: 'torso', c: SCAR, seg: 5, max: 0, ...skin });
      }

      // ---- Battle Harness: Diagonal Leather Chest Strap (front + back halves, zero twist!), Tattered Faction Back Sash & Bronze Clasp ----
      k.tube([
        { p: [0.32, 1.43, 0.26], r: [0.044, 0.019] },
        { p: [0.25, 1.24, 0.56], r: [0.048, 0.02] },
        { p: [0.02, 1.045, 0.595], r: [0.05, 0.022] },
        { p: [-0.27, 0.86, 0.455], r: [0.046, 0.02] },
        { p: [-0.48, 0.89, 0.1], r: [0.042, 0.019] },
      ], { b: 'torso', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.62, seg: 8, up: [0, 0, 1], max: 1 });
      k.tube([
        { p: [-0.48, 0.89, 0.1], r: [0.042, 0.019] },
        { p: backPt(0.38, -0.82, 0.048), r: [0.044, 0.019] },
        { p: backPt(0.66, -0.1, 0.052), r: [0.046, 0.02] },
        { p: backPt(0.88, 0.52, 0.048), r: [0.044, 0.019] },
        { p: [0.32, 1.43, 0.26], r: [0.044, 0.019] },
      ], { b: 'torso', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.62, seg: 8, up: [0, 0.85, -0.53], max: 1 });
      // Heavy hammered bronze chest-strap buckle + brass strap studs
      k.box('torso', [0.02, 1.045, 0.614], [0.115, 0.11, 0.028], GOLD, { ...BR, rot: [0.55, 0.08, -0.62], max: 1 });
      k.box('torso', [0.02, 1.045, 0.626], [0.052, 0.052, 0.018], DARK_LEATHER, { mat: MAT.LEATHER, rot: [0.55, 0.08, -0.62], max: 0 });
      for (const sp of [[0.21, 1.21, 0.582], [0.12, 1.13, 0.602], [-0.12, 0.96, 0.548], [-0.24, 0.88, 0.488]]) {
        k.ball('torso', sp, 0.016, GOLD, { ...BR, seg: 6, max: 0 });
      }
      // Tattered faction battle cloth saddle seated cleanly above the silverback fur saddle (zero z-fighting!)
      const cRows = [0.76, 0.54, 0.3].map((t, j) => Array.from({ length: 5 }, (_, i) => {
        const u = i / 4 * 2 - 1, a = u * 0.72, notch = j === 2 ? (i % 2) * 0.055 : 0;
        const p = backPt(t, a, 0.056);
        p[1] -= notch * 0.45;
        p[2] -= notch * 0.85;
        return { p, b: 'torso' };
      }));
      k.sheet(cRows, (v) => (v > 0.85 ? GOLD : '#dcdcdc'), { team: 0.96, mat: MAT.CLOTH, rough: 0.9, thick: 0.022, subdiv: 1 });
      // Hanging tattered war-sash tails fluttering off the back harness
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.28, len = 0.2 + (Math.abs(i) % 2) * 0.06;
        const p = backPt(0.24, a, 0.054);
        k.box('torso', [p[0], p[1] - len * 0.25, p[2] - len * 0.45], [0.088, 0.02, len], i === 0 ? '#e4e4e4' : '#d0d0d0', {
          team: 0.96, mat: MAT.CLOTH, rough: 0.92, rot: [-0.56, a * 0.35, 0], taperZ: 0.6, max: 0,
        });
      }
      // Bronze harness clasp rings pinning the back battle cloth
      for (const x of [-1, 1]) k.ball('torso', backPt(0.7, x * 0.58, 0.064), [0.036, 0.022, 0.036], GOLD, { ...BR, seg: 7, max: 0 });
    }

    // ---- Sculpted Silverback Head: Cranium, Sagittal Crest, Furrowed Brow, Recessed Amber Eyes, Flared Nostrils & Roaring Jaw ----
    k.ball('ghead', [0, 1.5, 0.58], [0.18, 0.21, 0.198], B, { seg: 13, ...fur });
    k.ball('ghead', [0, 1.705, 0.495], [0.088, 0.12, 0.168], B, { seg: 11, max: 1, ...fur });
    // Shaggy cheek-ruff fur framing the face
    for (const x of [-1, 1]) {
      k.ball('ghead', [x * 0.145, 1.45, 0.62], [0.068, 0.11, 0.09], BD, { seg: 8, max: 0, ...fur });
      k.ball('ghead', [x * 0.115, 1.475, 0.68], [0.056, 0.062, 0.06], F, { seg: 8, max: 1, ...skin });
    }
    // Wide leathery gorilla muzzle & heavy furrowed double-arched supraorbital brow ridge
    k.ball('ghead', [0, 1.47, 0.71], [0.132, 0.125, 0.1], F, { seg: 11, max: 1, ...skin });
    k.tube([
      { p: [-0.135, 1.545, 0.725], r: [0.032, 0.036] },
      { p: [-0.062, 1.572, 0.778], r: [0.036, 0.044] },
      { p: [0, 1.556, 0.768], r: [0.028, 0.034] },
      { p: [0.062, 1.572, 0.778], r: [0.036, 0.044] },
      { p: [0.135, 1.545, 0.725], r: [0.032, 0.036] },
    ], { b: 'ghead', c: '#29221e', seg: 9, max: 1, ...skin });
    // Deep recessed eye sockets, fierce amber-brown eyes, flared nostrils & ears
    for (const x of [-1, 1]) {
      k.ball('ghead', [x * 0.058, 1.518, 0.77], [0.034, 0.028, 0.024], '#1a1412', { seg: 7, max: 0, ao: 0.45, ...skin });
      k.ball('ghead', [x * 0.058, 1.516, 0.788], [0.02, 0.016, 0.013], '#d87d24', { seg: 7, glow: 0.55, max: 1 });
      k.ball('ghead', [x * 0.058, 1.516, 0.799], [0.009, 0.011, 0.005], '#120a06', { seg: 5, mat: MAT.CHITIN, max: 0 });
      // Flared leathery nostril wing + dark nostril pit
      k.ball('ghead', [x * 0.038, 1.464, 0.794], [0.028, 0.024, 0.022], F, { seg: 7, max: 0, ...skin });
      k.ball('ghead', [x * 0.034, 1.454, 0.808], [0.018, 0.014, 0.012], '#0d0908', { seg: 6, max: 0 });
      k.ball('ghead', [x * 0.172, 1.505, 0.56], [0.022, 0.04, 0.03], F, { seg: 7, max: 0, ...skin });
    }
    // Roaring articulated lower jaw, inner mouth, tongue, thick ivory canines & incisors
    k.ball('jaw', [0, 1.372, 0.735], [0.114, 0.075, 0.095], F, { seg: 10, ...skin });
    k.ball('jaw', [0, 1.345, 0.695], [0.112, 0.068, 0.088], BD, { seg: 8, max: 0, ...fur });
    k.ball('jaw', [0, 1.402, 0.728], [0.072, 0.028, 0.066], '#4d1818', { seg: 7, max: 0, rough: 0.32, mat: MAT.CHITIN });
    k.ball('jaw', [0, 1.408, 0.748], [0.048, 0.02, 0.055], '#8a3232', { seg: 7, max: 0, rough: 0.38, mat: MAT.SKIN });
    for (const x of [-1, 1]) {
      k.limb('ghead', [x * 0.048, 1.422, 0.792], [x * 0.046, 1.348, 0.804], 0.015, 0.0025, '#f2ead4', { mat: MAT.CHITIN, rough: 0.28, seg: 6, max: 1 });
      k.limb('jaw', [x * 0.039, 1.394, 0.785], [x * 0.039, 1.448, 0.794], 0.012, 0.002, '#f2ead4', { mat: MAT.CHITIN, rough: 0.28, seg: 6, max: 1 });
    }
    for (const ix of [-0.024, -0.008, 0.008, 0.024]) {
      k.box('ghead', [ix, 1.41, 0.802], [0.012, 0.02, 0.01], '#ede3c8', { mat: MAT.CHITIN, sharp: true, max: 0 });
      k.box('jaw', [ix * 0.85, 1.404, 0.794], [0.011, 0.018, 0.009], '#ede3c8', { mat: MAT.CHITIN, sharp: true, max: 0 });
    }

    // ---- Huge Muscular Knuckle-Walking Arms, Asymmetrical Spiked Left Pauldron, War Bracers & Articulated Hands/Feet ----
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      k.ball('arm' + n, [x * 0.42, 1.21, 0.3], [0.215, 0.215, 0.215], B, { seg: 12, ...fur });
      k.tube([
        { p: [x * 0.43, 1.22, 0.31], r: 0.18, b: 'arm' + n },
        { p: [x * 0.48, 0.95, 0.31], r: 0.168, b: 'arm' + n },
        { p: [x * 0.5, 0.66, 0.32], r: 0.12, b: 'arm' + n },
        { p: [x * 0.5, 0.59, 0.325], r: 0.125, b: 'fore' + n },
        { p: [x * 0.5, 0.44, 0.355], r: 0.14, b: 'fore' + n },
        { p: [x * 0.46, 0.16, 0.42], r: 0.08, b: 'fore' + n },
      ], { c: B, seg: 12, ...fur });
      // Shaggy outer-bicep fur tufts on right (unarmored) shoulder
      if (x < 0) {
        for (let i = 0; i < 3; i++) {
          k.tube([
            { p: [-0.55, 1.26 - i * 0.08, 0.3 - i * 0.04], r: 0.052 },
            { p: [-0.64, 1.15 - i * 0.09, 0.24 - i * 0.04], r: 0.032 },
            { p: [-0.66, 1.04 - i * 0.09, 0.18 - i * 0.04], r: 0.008 },
          ], { b: 'armR', c: i === 0 ? S2 : B, seg: 5, max: 0, ...fur });
        }
      }

      // Team cloth war-armband + hammered bronze arm rings
      k.tube([{ p: [x * 0.47, 1.07, 0.31], r: 0.184 }, { p: [x * 0.486, 0.94, 0.31], r: 0.18 }], { b: 'arm' + n, c: '#dadada', team: 1, mat: MAT.CLOTH, seg: 12, capA: false, capB: false });
      k.torus('arm' + n, [x * 0.47, 1.07, 0.31], 0.185, 0.013, GOLD, { ...BR, seg: 12, tseg: 5, max: 0 });
      k.torus('arm' + n, [x * 0.486, 0.94, 0.31], 0.181, 0.013, GOLD, { ...BR, seg: 12, tseg: 5, max: 0 });

      // Riveted bronze-and-leather forearm war bracers
      k.tube([
        { p: [x * 0.498, 0.47, 0.35], r: 0.148 },
        { p: [x * 0.484, 0.35, 0.376], r: 0.132 },
        { p: [x * 0.468, 0.23, 0.402], r: 0.106 },
      ], { b: 'fore' + n, c: LEATHER, mat: MAT.LEATHER, rough: 0.6, seg: 12, capA: false, capB: false, subdiv: 1, max: 1 });
      for (const [py, pz, px, rr] of [[0.455, 0.353, 0.496, 0.151], [0.245, 0.398, 0.47, 0.111]]) {
        k.torus('fore' + n, [x * px, py, pz], rr, 0.014, BRONZE, { ...BR, rot: [-0.21, 0, x * -0.11], seg: 12, tseg: 5, max: 1 });
      }
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * TAU;
        k.ball('fore' + n, [x * 0.484 + S(a) * 0.135, 0.35, 0.376 + C(a) * 0.135], 0.013, GOLD, { ...BR, seg: 5, max: 0 });
      }

      // Sculpted knuckle-walking primate hands with 4 articulated curled fingers & opposable thumb
      k.ball('hand' + n, [x * 0.46, 0.098, 0.45], [0.096, 0.088, 0.115], F, { seg: 10, ...skin });
      for (let i = 0; i < 4; i++) {
        const fx = x * 0.46 + (i - 1.5) * 0.044;
        // Proximal knuckle + curled lower finger phalanx touching the ground
        k.tube([
          { p: [fx, 0.115, 0.515], r: 0.025 },
          { p: [fx, 0.072, 0.558], r: 0.024 },
          { p: [fx, 0.024, 0.535], r: 0.02 },
        ], { b: 'hand' + n, c: F, seg: 6, max: 0, ...skin });
        k.ball('hand' + n, [fx, 0.076, 0.562], [0.022, 0.02, 0.018], '#2b2420', { seg: 5, max: 0, ...skin });
      }
      // Opposable primate thumb tucked medially
      k.tube([
        { p: [x * 0.39, 0.11, 0.44], r: 0.028 },
        { p: [x * 0.34, 0.068, 0.495], r: 0.023 },
        { p: [x * 0.345, 0.036, 0.535], r: 0.017 },
      ], { b: 'hand' + n, c: F, seg: 6, max: 0, ...skin });

      // Compact muscular hind legs & gripping primate feet with 4 forward toes + opposable big toe
      k.tube([
        { p: [x * 0.18, 0.72, -0.45], r: 0.18, b: 'leg' + n },
        { p: [x * 0.26, 0.4, -0.22], r: 0.125, b: 'leg' + n },
        { p: [x * 0.27, 0.34, -0.25], r: 0.118, b: 'leg' + n + '2' },
        { p: [x * 0.27, 0.1, -0.38], r: 0.074, b: 'leg' + n + '2' },
      ], { c: B, seg: 11, ...fur });
      k.tube([
        { p: [x * 0.27, 0.052, -0.44], r: [0.074, 0.05] },
        { p: [x * 0.29, 0.04, -0.16], r: [0.086, 0.038] },
      ], { b: 'leg' + n + '2', c: F, seg: 9, max: 1, ...skin });
      for (let i = 0; i < 4; i++) {
        const tx = x * 0.295 + (i - 1.5) * 0.034;
        k.limb('leg' + n + '2', [tx, 0.036, -0.15], [tx, 0.025, -0.075], 0.018, 0.014, F, { seg: 5, max: 0, ...skin });
      }
      // Splayed opposable primate hallux (big toe)
      k.limb('leg' + n + '2', [x * 0.23, 0.038, -0.24], [x * 0.155, 0.024, -0.165], 0.022, 0.016, F, { seg: 5, max: 0, ...skin });
    }

    // ---- Asymmetrical Spiked Bronze-and-Leather Shoulder Pauldron on Left Shoulder (armL) ----
    k.ball('armL', [0.435, 1.225, 0.3], [0.236, 0.236, 0.24], DARK_LEATHER, { seg: 12, to: 0.54, rot: [0.06, 0, -0.42], mat: MAT.LEATHER, rough: 0.62, max: 1 });
    k.ball('armL', [0.445, 1.245, 0.3], [0.246, 0.214, 0.244], BRONZE, { seg: 13, to: 0.46, rot: [0.08, 0, -0.48], ...BR, max: 1 });
    k.ball('armL', [0.485, 1.12, 0.3], [0.218, 0.145, 0.216], BRONZE_D, { seg: 11, to: 0.44, rot: [0.08, 0, -0.68], ...BR, max: 1 });
    k.torus('armL', [0.465, 1.195, 0.3], [0.24, 0.238], 0.016, GOLD, { ...BR, rot: [0.08, 0, -0.48], seg: 13, tseg: 5, max: 0 });
    // Forged bronze/iron spikes jutting from the pauldron dome + border rivets
    k.limb('armL', [0.51, 1.35, 0.3], [0.65, 1.56, 0.28], 0.042, 0.005, DARK_STEEL, { ...M, seg: 7, max: 1 });
    k.limb('armL', [0.54, 1.28, 0.44], [0.72, 1.38, 0.56], 0.034, 0.004, DARK_STEEL, { ...M, seg: 6, max: 0 });
    k.limb('armL', [0.54, 1.28, 0.16], [0.72, 1.38, 0.04], 0.034, 0.004, DARK_STEEL, { ...M, seg: 6, max: 0 });
    for (let i = 0; i < 7; i++) {
      const a = -1.2 + i * 0.4;
      k.ball('armL', [0.55 + C(a) * 0.08, 1.19 + Math.abs(S(a)) * 0.03, 0.3 + S(a) * 0.22], 0.015, GOLD, { ...BR, seg: 5, max: 0 });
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

// ---------------------------------------------------------------- giant (9m Colossal Mythic Titan, modelled at 1/5 scale)
// Uses extra-high segment density so triangles stay tiny even at 9m height!
export const giant = {
  scale: 5,
  skeleton: () => humanBones().bone('jaw', 'head', 0, 1.6, 0.04).bone('rock', 'handL', 0.257, 0.86, 0.02),
  build(k) {
    const Sk = '#b5886a', Sd = '#966b50', SCAR = '#c9a087', H = '#69371b', HD = '#4f2712';
    const FUR = '#584432', WOLF = '#736556', BONE = '#e8dec2', IRON = '#525760', RUST = '#5c4130';
    const BRONZE = '#c48f3a', OAK = '#523720', OAK_D = '#3b2514';

    for (const [n, x] of [['R', -1], ['L', 1]]) {
      // Continuous ultra-smooth muscular titan legs with quad/calf definition, scarred knees & 5 toes
      k.tube([
        { p: [x * 0.12, 0.96, 0], r: [0.134, 0.144], b: 'thigh' + n },
        { p: [x * 0.125, 0.72, 0.012], r: [0.126, 0.128], b: 'thigh' + n },
        { p: [x * 0.13, 0.53, 0.012], r: 0.088, b: 'thigh' + n },
        { p: [x * 0.13, 0.47, 0.01], r: 0.086, b: 'shin' + n },
        { p: [x * 0.13, 0.33, -0.015], r: [0.098, 0.1], b: 'shin' + n },
        { p: [x * 0.13, 0.09, 0], r: 0.06, b: 'shin' + n },
      ], { c: Sk, mat: MAT.SKIN, rough: 0.74, seg: 14 });
      k.ball('shin' + n, [x * 0.13, 0.5, 0.052], [0.068, 0.072, 0.055], Sd, { seg: 10, mat: MAT.SKIN, max: 1 });
      // Battle scars across right bare knee
      if (x < 0) {
        for (const dy of [-0.018, 0.012]) {
          k.tube([
            { p: [-0.165, 0.51 + dy, 0.094], r: 0.005 },
            { p: [-0.125, 0.495 + dy, 0.106], r: 0.006 },
            { p: [-0.088, 0.485 + dy, 0.09], r: 0.004 },
          ], { b: 'shinR', c: SCAR, mat: MAT.SKIN, seg: 5, max: 0 });
        }
      }
      // Layered fur & leather shin wraps with crossed rawhide bindings
      k.tube([
        { p: [x * 0.13, 0.28, -0.01], r: 0.105 },
        { p: [x * 0.13, 0.18, -0.005], r: 0.097 },
        { p: [x * 0.13, 0.095, 0], r: 0.084 },
      ], { b: 'shin' + n, c: FUR, mat: MAT.FUR, seg: 13, rough: 0.96, capA: false, capB: false });
      for (const y of [0.25, 0.19, 0.13]) {
        k.torus('shin' + n, [x * 0.13, y, -0.005], 0.103 - (0.25 - y) * 0.08, 0.01, '#d8c59d', { mat: MAT.LEATHER, rough: 0.75, seg: 13, tseg: 5, max: 0 });
      }
      // Sculpted bare giant foot with 5 articulated toes & toenails
      k.tube([
        { p: [x * 0.13, 0.048, -0.09], r: [0.064, 0.052] },
        { p: [x * 0.137, 0.046, 0.06], r: [0.078, 0.048] },
        { p: [x * 0.145, 0.032, 0.17], r: [0.082, 0.032] },
      ], { b: 'shin' + n, c: Sd, mat: MAT.SKIN, seg: 11 });
      for (let i = 0; i < 5; i++) {
        k.ball('shin' + n, [x * (0.096 + i * 0.025), 0.026, 0.205 - i * 0.01], [0.016, 0.018, 0.025], Sk, { seg: 7, mat: MAT.SKIN, max: 0 });
      }

      // Continuous sculpted muscular arms with bicep peak, forearm tendon ridges, war-bands, studded bracers & gripping fists
      k.ball('arm' + n, [x * 0.236, 1.4, 0], [0.122, 0.118, 0.116], Sk, { seg: 13, mat: MAT.SKIN });
      k.tube([
        { p: [x * 0.236, 1.42, 0], r: 0.104, b: 'arm' + n },
        { p: [x * 0.25, 1.28, 0.005], r: [0.102, 0.106], b: 'arm' + n },
        { p: [x * 0.255, 1.15, 0], r: 0.076, b: 'arm' + n },
        { p: [x * 0.255, 1.1, 0.002], r: 0.078, b: 'fore' + n },
        { p: [x * 0.258, 1.03, 0.008], r: [0.084, 0.086], b: 'fore' + n },
        { p: [x * 0.257, 0.9, 0.01], r: 0.054, b: 'fore' + n },
      ], { c: Sk, mat: MAT.SKIN, rough: 0.74, seg: 14 });
      // Sculpted bicep bulge & forearm brachioradialis tendon ridge (LOD 0)
      k.ball('arm' + n, [x * 0.246, 1.265, 0.052], [0.058, 0.076, 0.048], Sk, { seg: 9, mat: MAT.SKIN, max: 0 });
      k.tube([
        { p: [x * 0.278, 1.11, 0.036], r: 0.024 },
        { p: [x * 0.285, 1.03, 0.046], r: 0.028 },
        { p: [x * 0.272, 0.94, 0.038], r: 0.015 },
      ], { b: 'fore' + n, c: Sd, mat: MAT.SKIN, seg: 6, max: 0 });

      k.tube([{ p: [x * 0.242, 1.33, 0], r: 0.109 }, { p: [x * 0.248, 1.27, 0], r: 0.107 }], { b: 'arm' + n, c: '#dcdcdc', team: 1, mat: MAT.CLOTH, seg: 13, capA: false, capB: false });
      k.tube([{ p: [x * 0.258, 1.03, 0.006], r: 0.088 }, { p: [x * 0.257, 0.92, 0.01], r: 0.068 }], { b: 'fore' + n, c: LEATHER, mat: MAT.LEATHER, rough: 0.64, seg: 12, capA: false, capB: false, max: 1 });
      for (const y of [1.01, 0.94]) k.torus('fore' + n, [x * 0.257, y, 0.008], y > 0.97 ? 0.088 : 0.072, 0.008, GOLD, { ...BR, seg: 12, tseg: 5, max: 0 });
      k.ball('hand' + n, [x * 0.257, 0.855, 0.015], [0.054, 0.068, 0.064], Sd, { seg: 10, mat: MAT.SKIN });
      for (let i = 0; i < 4; i++) {
        k.ball('hand' + n, [x * (0.278 - i * 0.005), 0.822 + (i - 1.5) * 0.012, 0.048], [0.02, 0.016, 0.022], Sk, { seg: 5, mat: MAT.SKIN, max: 0 });
      }
      k.limb('hand' + n, [x * 0.236, 0.86, 0.048], [x * 0.215, 0.82, 0.072], 0.021, 0.015, Sd, { seg: 6, mat: MAT.SKIN, max: 0 });
    }

    // ---- Lashed Asymmetrical Iron-Banded Timber & Mammoth-Bone Knee/Shin Guard on Left Leg (shinL) ----
    for (const ang of [-0.62, 0, 0.62]) {
      const gx = 0.13 + S(ang) * 0.104, gz = -0.004 + C(ang) * 0.104;
      k.box('shinL', [gx, 0.315, gz], [0.056, 0.34, 0.022], ang === 0 ? BONE : OAK, {
        rot: [0.03, ang, 0], mat: ang === 0 ? MAT.CHITIN : MAT.WOOD, rough: ang === 0 ? 0.45 : 0.9, max: 1,
      });
    }
    // Carved mammoth-bone knee boss guarding the left patella + forged iron clamping straps & rivets
    k.ball('shinL', [0.13, 0.505, 0.088], [0.078, 0.072, 0.046], BONE, { seg: 10, mat: MAT.CHITIN, rough: 0.42, max: 1 });
    k.box('shinL', [0.13, 0.505, 0.125], [0.024, 0.095, 0.016], IRON, { ...M, max: 0 });
    for (const [y, rr] of [[0.43, 0.11], [0.31, 0.114], [0.19, 0.107]]) {
      k.torus('shinL', [0.13, y, -0.004], rr, 0.011, IRON, { ...M, seg: 13, tseg: 5, max: 1 });
      for (const ang of [-0.55, 0, 0.55]) {
        k.ball('shinL', [0.13 + S(ang) * (rr + 0.008), y, -0.004 + C(ang) * (rr + 0.008)], 0.01, DARK_STEEL, { ...M, seg: 5, max: 0 });
      }
    }

    // ---- Colossal Sculpted Torso, Pectorals, Clavicles, Wolf-Pelt Shoulder Cape & Mammoth-Tusk Brooch ----
    k.tube([
      { p: [0, 0.86, 0], r: [0.188, 0.148], b: 'hips' },
      { p: [0, 1.0, 0.032], r: [0.228, 0.198], b: 'hips' },
      { p: [0, 1.13, 0.046], r: [0.234, 0.208], b: 'torso' },
      { p: [0, 1.29, 0.022], r: [0.244, 0.174], b: 'torso' },
      { p: [0, 1.425, 0], r: [0.218, 0.132], b: 'torso' },
      { p: [0, 1.515, 0.005], r: [0.106, 0.096], b: 'torso' },
    ], { c: Sk, mat: MAT.SKIN, rough: 0.74, seg: 16 });
    for (const x of [-1, 1]) {
      k.ball('torso', [x * 0.098, 1.335, 0.13], [0.108, 0.08, 0.056], Sk, { seg: 11, mat: MAT.SKIN, max: 1 });
      k.limb('torso', [x * 0.03, 1.44, 0.125], [x * 0.175, 1.455, 0.06], 0.018, 0.014, Sd, { seg: 6, mat: MAT.SKIN, max: 0 });
    }
    k.ball('torso', [0, 1.09, 0.248], [0.015, 0.019, 0.012], Sd, { seg: 6, mat: MAT.SKIN, ao: 0.65, max: 0 });
    // Diagonal team war-baldric across chest
    k.tube([
      { p: [-0.155, 1.445, 0.062], r: [0.034, 0.015] },
      { p: [0.02, 1.28, 0.188], r: [0.036, 0.015] },
      { p: [0.205, 1.06, 0.124], r: [0.034, 0.015] },
    ], { b: 'torso', c: '#d8d8d8', team: 0.96, mat: MAT.CLOTH, seg: 7, max: 1 });

    // Layered rugged wolf-pelt shoulder mantle + billowing back wolf-pelt cape (blended onto 'cape' bone!)
    {
      const rows = [0, 1, 2, 3].map((j) => Array.from({ length: 11 }, (_, i) => {
        const a = -2.1 + i * 0.42;
        return {
          p: [S(a) * (0.264 - j * 0.012), 1.515 - j * 0.068 - (j === 3 ? (i % 2) * 0.05 : 0), -C(a) * (0.178 + j * 0.02)],
          b: 'torso', c: j === 0 ? WOLF : FUR,
        };
      }));
      k.sheet(rows, FUR, { mat: MAT.FUR, rough: 0.98, thick: 0.026, subdiv: 1 });
      // Trailing layered wolf-pelt cape down the back (flows with 'cape' bone during locomotion!)
      const cRows = [
        { y: 1.45, z: -0.17, w: 0.25, b: 'torso', b2: 'cape', w2: 0.0, c: WOLF },
        { y: 1.22, z: -0.215, w: 0.275, b: 'torso', b2: 'cape', w2: 0.45, c: FUR },
        { y: 0.94, z: -0.255, w: 0.295, b: 'cape', c: FUR },
        { y: 0.65, z: -0.29, w: 0.305, b: 'cape', c: '#473628' },
      ].map((st, j) => Array.from({ length: 9 }, (_, i) => {
        const u = i / 8 * 2 - 1, jag = j === 3 ? (i % 2) * 0.065 : 0;
        return {
          p: [u * st.w, st.y - jag, st.z + (1 - u * u) * -0.022],
          b: st.b, ...(st.b2 ? { b2: st.b2, w2: st.w2 } : {}), c: st.c,
        };
      }));
      k.sheet(cRows, FUR, { mat: MAT.FUR, rough: 0.98, thick: 0.024, subdiv: 1, max: 1 });
      // Shaggy silver-tipped wolf-fur shoulder tufts (LOD 0)
      for (const x of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          k.tube([
            { p: [x * (0.2 + i * 0.03), 1.5 - i * 0.03, -0.02 - i * 0.04], r: 0.032 },
            { p: [x * (0.27 + i * 0.025), 1.43 - i * 0.04, -0.06 - i * 0.04], r: 0.022 },
            { p: [x * (0.31 + i * 0.02), 1.35 - i * 0.04, -0.1 - i * 0.04], r: 0.006 },
          ], { b: 'torso', c: i === 0 ? WOLF : FUR, mat: MAT.FUR, seg: 5, max: 0 });
        }
      }
    }
    // Massive hammered bronze brooch + curved mammoth-tusk cloak clasp across upper chest
    k.ball('torso', [0, 1.42, 0.145], [0.042, 0.042, 0.018], GOLD, { ...BR, seg: 10, max: 1 });
    k.torus('torso', [0, 1.42, 0.152], 0.036, 0.008, BRONZE, { ...BR, rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 4, max: 0 });
    for (const x of [-1, 1]) {
      k.tube([
        { p: [x * 0.022, 1.42, 0.152], r: 0.016 },
        { p: [x * 0.088, 1.438, 0.156], r: 0.013 },
        { p: [x * 0.148, 1.482, 0.132], r: 0.004 },
      ], { b: 'torso', c: BONE, mat: MAT.CHITIN, rough: 0.36, seg: 6, max: 1 });
    }

    // Fur war-kilt + bold front & back team-colored war tabards with gold border hem
    skirt(k, 1.0, 0.56, 0.238, 0.278, FUR, { n: 15, mat: MAT.FUR, rough: 0.98, pleats: 9, pleatAmp: 0.05 });
    k.sheet([
      [-1, 0, 1].map((x) => ({ p: [x * 0.105, 0.99, 0.224 - Math.abs(x) * 0.02], b: 'hips' })),
      [-1, 0, 1].map((x) => ({ p: [x * 0.112, 0.72, 0.284], b: 'hips' })),
      [-1, 0, 1].map((x) => ({ p: [x * 0.092, 0.44 - (x ? 0 : 0.055), 0.294], b: 'hips' })),
    ], (v) => (v > 0.88 ? GOLD : '#d6d6d6'), { team: 1, mat: MAT.CLOTH, rough: 0.92, thick: 0.018 });
    k.sheet([
      [-1, 0, 1].map((x) => ({ p: [x * 0.122, 0.99, -0.208], b: 'hips' })),
      [-1, 0, 1].map((x) => ({ p: [x * 0.124, 0.5, -0.292], b: 'hips' })),
    ], (v) => (v > 0.9 ? GOLD : '#d6d6d6'), { team: 1, mat: MAT.CLOTH, rough: 0.92, thick: 0.018 });

    // ---- Massive Spiked Iron-Studded Leather War-Belt + Hanging Battered Bronze War-Shield & Skull Trophy ----
    k.tube([
      { p: [0, 0.938, 0.02], r: [0.236, 0.21] },
      { p: [0, 1.022, 0.028], r: [0.24, 0.216] },
    ], { b: 'hips', c: DARK_LEATHER, mat: MAT.LEATHER, rough: 0.6, seg: 15, capA: false, capB: false });
    // Massive horned bronze central belt buckle + iron studs & spikes around the war-belt
    k.ball('hips', [0, 0.98, 0.248], [0.058, 0.056, 0.025], GOLD, { ...BR, seg: 10, max: 1 });
    k.torus('hips', [0, 0.98, 0.256], 0.048, 0.01, BRONZE, { ...BR, rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 4, max: 0 });
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) / 12 * TAU;
      if (Math.abs(S(a)) < 0.24 && C(a) > 0) continue; // skip center buckle
      const bx = S(a) * 0.242, bz = 0.024 + C(a) * 0.216;
      k.box('hips', [bx, 0.98, bz], [0.036, 0.062, 0.014], IRON, { rot: [0, a, 0], ...M, max: 0 });
      if (i % 2 === 0) {
        k.limb('hips', [bx, 0.98, bz], [S(a) * 0.278, 0.98, 0.024 + C(a) * 0.252], 0.014, 0.002, DARK_STEEL, { ...M, seg: 5, max: 0 });
      }
    }
    // Battered circular bronze war-shield hanging cleanly at left hip (hips, away from club arm!)
    k.limb('hips', [0.242, 0.96, 0.02], [0.272, 0.85, 0.03], 0.012, 0.012, DARK_LEATHER, { mat: MAT.LEATHER, seg: 5, max: 1 });
    k.limb('hips', [0.242, 0.96, 0.07], [0.272, 0.85, 0.06], 0.012, 0.012, DARK_LEATHER, { mat: MAT.LEATHER, seg: 5, max: 1 });
    k.ball('hips', [0.285, 0.78, 0.045], [0.118, 0.118, 0.024], BRONZE, { ...BR, rot: [0.06, 1.38, -0.14], seg: 12, max: 1 });
    k.torus('hips', [0.285, 0.78, 0.045], 0.116, 0.012, GOLD, { ...BR, rot: [0, -0.19, -Math.PI * 0.5 - 0.06], seg: 12, tseg: 5, max: 0 });
    k.ball('hips', [0.307, 0.779, 0.049], [0.034, 0.034, 0.034], DARK_STEEL, { ...M, seg: 8, max: 0 });
    // Battle-dent gouge slash across the bronze shield face
    k.box('hips', [0.298, 0.805, 0.075], [0.012, 0.095, 0.014], '#2c2218', { rot: [0.45, 0.2, -0.25], sharp: true, max: 0 });
    // Hanging horned skull trophy at front-left hip belt
    k.ball('hips', [0.238, 0.865, 0.155], [0.038, 0.042, 0.04], BONE, { seg: 8, mat: MAT.CHITIN, rough: 0.42, max: 0 });
    k.box('hips', [0.244, 0.835, 0.168], [0.034, 0.024, 0.026], BONE, { rot: [0, 0.55, 0], mat: MAT.CHITIN, max: 0 });
    for (const sx of [-1, 1]) {
      k.ball('hips', [0.248 + sx * 0.014, 0.868, 0.188 - sx * 0.008], 0.009, '#191410', { seg: 5, max: 0 });
      k.tube([
        { p: [0.238 + sx * 0.024, 0.892, 0.152], r: 0.011 },
        { p: [0.245 + sx * 0.055, 0.916, 0.158], r: 0.008 },
        { p: [0.242 + sx * 0.064, 0.946, 0.145], r: 0.002 },
      ], { b: 'hips', c: '#cfc2a0', mat: MAT.CHITIN, seg: 5, max: 0 });
    }

    // Bone tooth trophy necklace
    for (let i = 0; i < 7; i++) {
      k.limb('torso', [(i - 3) * 0.036, 1.445 - (3 - Math.abs(i - 3)) * 0.016, 0.134], [(i - 3) * 0.036, 1.402 - (3 - Math.abs(i - 3)) * 0.016, 0.148], 0.011, 0.002, BONE, { mat: MAT.CHITIN, seg: 5, max: 0 });
    }

    // ---- Fierce Sculpted Giant Head: Cheekbones, Snarling Brow, Wild Braided Hair & Brass-Ringed Beard Locks ----
    k.limb('head', [0, 1.48, 0.01], [0, 1.6, 0.03], 0.09, 0.084, Sk, { seg: 11, mat: MAT.SKIN });
    k.ball('head', [0, 1.678, 0.03], [0.1, 0.126, 0.116], Sk, {
      seg: 14, mat: MAT.SKIN,
      deform(q) {
        const fz = Math.max(0, q.z / 0.116);
        // Sculpted prominent cheekbones + sunken eye hollows + angular jaw taper
        const cheek = Math.exp(-Math.pow((q.y + 0.012) / 0.028, 2)) * Math.exp(-Math.pow((Math.abs(q.x) - 0.062) / 0.03, 2)) * fz;
        const sock = Math.exp(-Math.pow((q.y - 0.016) / 0.02, 2)) * Math.exp(-Math.pow((Math.abs(q.x) - 0.04) / 0.024, 2)) * fz;
        q.x += Math.sign(q.x) * cheek * 0.016;
        q.z += cheek * 0.014 - sock * 0.016;
      },
    });
    // Heavy knotted snarling furrowed brow ridge & bulbous scarred nose
    k.tube([
      { p: [-0.082, 1.724, 0.118], r: 0.02 },
      { p: [-0.038, 1.716, 0.145], r: 0.023 },
      { p: [0, 1.706, 0.142], r: 0.018 },
      { p: [0.038, 1.716, 0.145], r: 0.023 },
      { p: [0.082, 1.724, 0.118], r: 0.02 },
    ], { b: 'head', c: Sd, mat: MAT.SKIN, seg: 9, max: 1 });
    k.ball('head', [0, 1.662, 0.15], [0.03, 0.038, 0.036], Sd, { seg: 9, mat: MAT.SKIN, max: 1 });
    // Snarling mouth cavity & clenched ivory teeth beneath mustache (LOD 0)
    k.ball('jaw', [0, 1.615, 0.128], [0.044, 0.02, 0.022], '#3b110d', { seg: 7, max: 0, rough: 0.3 });
    for (const tx of [-0.024, -0.008, 0.008, 0.024]) {
      k.box('jaw', [tx, 1.616, 0.144], [0.011, 0.014, 0.008], BONE, { mat: MAT.CHITIN, sharp: true, max: 0 });
    }

    // Multi-lock braided giant beard with hammered brass beard-rings + sweeping wild mustache
    k.tube([
      { p: [0, 1.63, 0.1], r: [0.09, 0.054], b: 'head' },
      { p: [0, 1.545, 0.142], r: [0.092, 0.062], b: 'jaw' },
      { p: [0, 1.41, 0.168], r: [0.058, 0.046], b: 'jaw' },
      { p: [0, 1.28, 0.178], r: [0.016, 0.013], b: 'jaw' },
    ], { c: H, mat: MAT.FUR, seg: 11, rough: 0.96, wrinkle: 5, wrinkleAmp: 0.1, profile: (a) => 1 + Math.sin(a * 6) * 0.09 });
    // Central hammered brass beard-ring
    k.torus('jaw', [0, 1.375, 0.172], [0.046, 0.038], 0.009, GOLD, { ...BR, rot: [0.12, 0, 0], seg: 10, tseg: 4, max: 0 });
    for (const x of [-1, 1]) {
      // Sweeping wild mustache curls
      k.tube([
        { p: [x * 0.012, 1.632, 0.146], r: 0.022 },
        { p: [x * 0.058, 1.622, 0.144], r: 0.019 },
        { p: [x * 0.105, 1.585, 0.118], r: 0.01 },
      ], { b: 'head', c: H, mat: MAT.FUR, seg: 6, max: 1 });
      // Braided side beard locks + hammered brass beard-rings
      k.tube([
        { p: [x * 0.065, 1.595, 0.112], r: 0.033, b: 'head' },
        { p: [x * 0.072, 1.455, 0.15], r: 0.028, b: 'jaw' },
        { p: [x * 0.05, 1.325, 0.165], r: 0.011, b: 'jaw' },
      ], { c: HD, mat: MAT.FUR, seg: 7, wrinkle: 6, wrinkleAmp: 0.12, max: 1 });
      k.torus('jaw', [x * 0.064, 1.405, 0.157], 0.025, 0.007, GOLD, { ...BR, rot: [0.15, 0, x * -0.2], seg: 9, tseg: 4, max: 0 });
      // Fierce sunken eyes & bushy furrowed brows
      k.ball('head', [x * 0.04, 1.692, 0.134], [0.016, 0.011, 0.01], '#f6ecd0', { seg: 7, mat: MAT.CHITIN, rough: 0.18, max: 0 });
      k.ball('head', [x * 0.04, 1.692, 0.143], [0.009, 0.009, 0.005], '#3d1c0a', { seg: 6, mat: MAT.CHITIN, max: 0 });
      k.box('head', [x * 0.044, 1.714, 0.148], [0.048, 0.015, 0.018], HD, { rot: [0, x * -0.15, x * 0.28], mat: MAT.FUR, max: 0 });
      k.ball('head', [x * 0.102, 1.665, 0.02], [0.019, 0.04, 0.027], Sd, { seg: 7, mat: MAT.SKIN, max: 1 });
      // Braided warrior temple & back hair locks with brass hair-rings
      k.tube([
        { p: [x * 0.098, 1.715, 0.02], r: 0.026 },
        { p: [x * 0.118, 1.59, -0.02], r: 0.022 },
        { p: [x * 0.112, 1.46, -0.055], r: 0.01 },
      ], { b: 'head', c: HD, mat: MAT.FUR, seg: 6, wrinkle: 5, wrinkleAmp: 0.12, max: 0 });
      k.torus('head', [x * 0.116, 1.535, -0.036], 0.019, 0.006, GOLD, { ...BR, seg: 8, tseg: 4, max: 0 });
    }
    // Wild tangled hair dome + thick rear mane
    k.ball('head', [0, 1.73, -0.01], [0.116, 0.12, 0.116], H, { seg: 12, to: 0.65, rot: [-0.35, 0, 0], mat: MAT.FUR, rough: 0.98 });
    k.tube([
      { p: [0, 1.73, -0.08], r: [0.095, 0.055] },
      { p: [0, 1.58, -0.12], r: [0.09, 0.048] },
      { p: [0, 1.44, -0.145], r: [0.068, 0.032] },
    ], { b: 'head', c: H, mat: MAT.FUR, rough: 0.98, seg: 9, max: 1, profile: (a) => 1 + Math.sin(a * 7) * 0.1 });

    // ---- Monstrous Uprooted Ancient Oak Club: Gnarled Roots, Cross-Wrapped Iron Chains, Rivets & Jagged Spikes ----
    k.tube([
      { p: [-0.257, 0.852, -0.16], r: 0.036, c: OAK_D },
      { p: [-0.257, 0.855, -0.08], r: 0.029, c: DARK_LEATHER, mat: MAT.LEATHER },
      { p: [-0.257, 0.858, 0.19], r: 0.038, c: DARK_LEATHER, mat: MAT.LEATHER },
      { p: [-0.254, 0.864, 0.36], r: 0.054, c: OAK },
      { p: [-0.244, 0.876, 0.58], r: 0.09, c: OAK },
      { p: [-0.252, 0.874, 0.78], r: 0.112, c: OAK_D },
      { p: [-0.258, 0.87, 0.92], r: 0.072, c: OAK_D },
    ], {
      b: 'handR', c: OAK, mat: MAT.WOOD, seg: 13, rough: 0.95,
      profile: (a, f) => 1 + (Math.sin(a * 5 + f * 7) * 0.1 + Math.cos(a * 3 - f * 5) * 0.06) * Math.max(0, f - 0.25),
    });
    // Gnarled twisted root buttresses sprouting around the uprooted smash head
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU + 0.35, sa = S(a), ca = C(a);
      const a2 = a + (i % 2 ? 0.32 : -0.28);
      k.tube([
        { p: [-0.252 + sa * 0.065, 0.874 + ca * 0.065, 0.64 + (i % 2) * 0.05], r: 0.034 },
        { p: [-0.254 + S(a + 0.15) * 0.125, 0.872 + C(a + 0.15) * 0.125, 0.81 + (i % 2) * 0.04], r: 0.026 },
        { p: [-0.258 + S(a2) * 0.148, 0.87 + C(a2) * 0.148, 0.95 + (i % 3) * 0.035], r: 0.015 },
        { p: [-0.258 + S(a2 + 0.12) * 0.115, 0.87 + C(a2 + 0.12) * 0.115, 1.03 + (i % 2) * 0.03], r: 0.005 },
      ], { b: 'handR', c: i % 2 ? OAK_D : OAK, mat: MAT.WOOD, rough: 0.96, seg: 7, max: i < 3 ? 1 : 0 });
    }
    // Heavy rusted iron reinforcement bands + cross-wrapped iron straps & square rivets
    for (const [z, r] of [[0.34, 0.058], [0.56, 0.095], [0.76, 0.116]]) {
      k.torus('handR', [-0.252, 0.87, z], r, 0.013, IRON, { ...M, rot: [Math.PI / 2, 0, 0], seg: 13, tseg: 5, max: 1 });
      for (let j = 0; j < 6; j++) {
        const a = j / 6 * TAU;
        k.ball('handR', [-0.252 + S(a) * (r + 0.01), 0.87 + C(a) * (r + 0.01), z], 0.009, DARK_STEEL, { ...M, seg: 5, max: 0 });
      }
    }
    // Cross-wrapped rusted iron chain-straps spiraling around the knotted club head (LOD 0)
    for (const dir of [-1, 1]) {
      const rings = [];
      for (let i = 0; i <= 8; i++) {
        const f = i / 8, a = dir * f * Math.PI * 1.65 + (dir > 0 ? 0.2 : 1.8);
        const z = 0.36 + f * 0.44, rr = 0.062 + f * 0.056;
        rings.push({ p: [-0.252 + S(a) * rr, 0.872 + C(a) * rr, z], r: 0.011 });
      }
      k.tube(rings, { b: 'handR', c: RUST, ...M, rough: 0.52, seg: 6, wrinkle: 14, wrinkleAmp: 0.24, max: 0 });
    }
    // 12 jagged forged iron spikes protruding cleanly from the knotted oak head (seated inside wood!)
    for (let i = 0; i < 12; i++) {
      const a = i * 2.18 + 0.15, z = 0.43 + i * 0.039;
      const baseR = 0.058 + (i / 11) * 0.032, tipR = baseR + 0.072 + (i % 3) * 0.015;
      k.limb('handR',
        [-0.252 + S(a) * baseR, 0.872 + C(a) * baseR, z],
        [-0.252 + S(a) * tipR, 0.872 + C(a) * tipR, z + 0.022],
        0.019, 0.002, '#a7adb6', { ...M, seg: 6, max: i % 2 === 0 ? 1 : 0 },
      );
      k.ball('handR', [-0.252 + S(a) * (baseR + 0.015), 0.872 + C(a) * (baseR + 0.015), z + 0.004], 0.02, IRON, { ...M, seg: 5, max: 0 });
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

// ---------------------------------------------------------------- dragon (22m Wingspan Apex Legend)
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
    const A = '#383b43', D = '#202229', D2 = '#2a2d36', BL = '#c09052', BL2 = '#a4743c', H = '#e2d6bc', HTIP = '#2c221c';
    const MAGMA = '#ff6a1a', EMBER = '#ff9624';
    const scale = { rough: 0.36, metal: 0.22, mat: MAT.CHITIN }, horn = { rough: 0.36, mat: MAT.CHITIN };
    const ring = (y, z, r, b) => ({ p: [0, y, z], r: [r, r * 1.06], b });

    // High-subdivision armored serpentine body, neck & tail with ribbed belly scutes & dorsal keel
    const spine = [
      [1.08, -9.0, 0.04, 't4'], [1.15, -8.0, 0.13, 't4'], [1.25, -7.0, 0.21, 't3'],
      [1.45, -5.9, 0.3, 't3'], [1.65, -4.9, 0.39, 't2'], [1.85, -4.0, 0.49, 't1'],
      [2.05, -3.1, 0.62, 't1'], [2.2, -2.2, 0.82, 't0'], [2.25, -1.3, 1.05, 'body'],
      [2.32, -0.3, 1.14, 'body'], [2.42, 0.72, 1.12, 'body'], [2.6, 1.42, 0.88, 'body'],
      [2.86, 1.96, 0.64, 'n0'], [3.36, 2.56, 0.48, 'n1'], [3.9, 3.16, 0.41, 'n2'],
      [4.32, 3.76, 0.37, 'n3'], [4.48, 4.2, 0.37, 'dhead'],
    ];
    k.tube(spine.map(([y, z, r, b]) => ring(y, z, r, b)), {
      c: A, back: D, belly: BL, seg: 16, keep: true, ...scale,
      profile: (a, f) => 1 + (S(a) < -0.45 ? 0.045 * Math.sin(f * 130) : 0) + (S(a) > 0.75 ? 0.055 : 0),
    });

    // ---- Overlapping Armored Ventral Chest, Throat & Belly Scale Plates (flush shingled arcs, zero overhang!) ----
    for (let i = 4; i < spine.length - 1; i++) {
      const [y, z, r, b] = spine[i], [y0, z0] = spine[i - 1], [y1, z1] = spine[i + 1];
      const ty = y1 - y0, tz = z1 - z0, tl = Math.hypot(ty, tz) || 1;
      const ny = -tz / tl, nz = ty / tl;
      const pitch = -Math.atan2(ty, tz) - 0.08;
      const ry = r * 1.04;
      k.ball(b, [0, y + ny * ry * 0.84, z + nz * ry * 0.84], [r * 0.58, Math.max(0.05, r * 0.19), Math.max(0.22, r * 0.44)], i % 2 ? BL : BL2, {
        seg: 9, rot: [pitch, 0, 0], ...scale, rough: 0.34, max: i >= 8 ? 1 : 0,
      });
    }

    // Subtle recessed glowing volcanic heat-slit vents nestled flush inside dark ribcage scale plates
    for (const x of [-1, 1]) {
      for (const [y, z, rx, b] of [
        [2.48, 1.22, 0.9, 'body'], [2.36, 0.62, 1.05, 'body'], [2.26, -0.05, 1.08, 'body'], [2.2, -0.68, 1.03, 'body'],
        [2.92, 2.02, 0.56, 'n0'], [3.4, 2.58, 0.43, 'n1'],
      ]) {
        k.box(b, [x * rx, y - 0.08, z], [0.07, 0.22, 0.13], D, { rot: [0.35, x * 0.2, x * -0.16], ...scale, max: 0 });
        k.box(b, [x * (rx + 0.028), y - 0.085, z + 0.008], [0.018, 0.14, 0.036], MAGMA, { rot: [0.35, x * 0.2, x * -0.16], glow: 2.1, sharp: true, max: 0 });
      }
      // Flanking armored dorsal-neck ridge scutes
      for (const [y, z, b, rr] of [[3.04, 1.84, 'n0', 0.42], [3.54, 2.42, 'n1', 0.34], [4.05, 3.04, 'n2', 0.29], [4.46, 3.64, 'n3', 0.26]]) {
        k.ball(b, [x * rr, y, z], [0.11, 0.13, 0.22], D2, { seg: 7, rot: [0.45, x * 0.2, 0], ...scale, max: 0 });
      }
    }

    // ---- Fearsome Sculpted Dragon Skull, Cheek-Horn Clusters, Deeper Ribbed Horns, Fiery Maw & Embers ----
    k.tube([
      { p: [0, 4.55, 3.98], r: [0.37, 0.36] },
      { p: [0, 4.63, 4.42], r: [0.48, 0.39] },
      { p: [0, 4.52, 4.92], r: [0.33, 0.26] },
      { p: [0, 4.43, 5.48], r: [0.24, 0.185] },
      { p: [0, 4.4, 5.76], r: [0.155, 0.115] },
    ], { b: 'dhead', c: A, back: D, seg: 13, ...scale });
    // Sharper bladed nasal horn + secondary snout ridge crest
    k.tube([
      { p: [0, 4.54, 5.48], r: [0.056, 0.085] },
      { p: [0, 4.74, 5.42], r: [0.036, 0.055], c: H },
      { p: [0, 4.9, 5.28], r: 0.008, c: HTIP },
    ], { b: 'dhead', c: H, seg: 7, max: 1, ...horn });
    k.limb('dhead', [0, 4.62, 5.14], [0, 4.76, 5.02], 0.04, 0.006, H, { seg: 5, max: 0, ...horn });

    // Articulated armored lower jaw + chin spike cluster + molten glowing throat/maw
    k.tube([
      { p: [0, 4.3, 4.44], r: [0.33, 0.135] },
      { p: [0, 4.22, 5.02], r: [0.225, 0.098] },
      { p: [0, 4.24, 5.6], r: [0.14, 0.065] },
    ], { b: 'jaw', c: D, seg: 11, ...scale });
    // Glowing molten magma throat, fiery palate & ember tongue
    k.ball('jaw', [0, 4.31, 4.95], [0.17, 0.06, 0.46], MAGMA, { seg: 8, max: 1, glow: 1.8 });
    k.ball('dhead', [0, 4.4, 4.74], [0.18, 0.08, 0.36], EMBER, { seg: 7, max: 0, glow: 2.2 });
    k.limb('jaw', [0, 4.18, 5.26], [0, 4.02, 5.12], 0.045, 0.006, H, { seg: 5, max: 0, ...horn });

    for (const x of [-1, 1]) {
      // Deeper ribbed primary sweeping curved dragon horns transitioning from ivory base to charred obsidian tips
      k.tube([
        { p: [x * 0.24, 4.82, 4.25], r: 0.135, c: H },
        { p: [x * 0.45, 5.18, 3.68], r: 0.102, c: '#c7b89c' },
        { p: [x * 0.56, 5.28, 3.04], r: 0.062, c: '#6e5c4d' },
        { p: [x * 0.44, 5.56, 2.48], r: 0.01, c: HTIP },
      ], { b: 'dhead', c: H, seg: 10, wrinkle: 14, wrinkleAmp: 0.11, ...horn });
      // Swept armored cheek-horn clusters (3 tiered backward-sweeping horns per cheek + jaw spikes)
      k.tube([
        { p: [x * 0.4, 4.56, 4.24], r: 0.082, c: H },
        { p: [x * 0.62, 4.54, 3.84], r: 0.052, c: '#9e8e76' },
        { p: [x * 0.82, 4.48, 3.45], r: 0.008, c: HTIP },
      ], { b: 'dhead', c: H, seg: 7, max: 1, ...horn });
      k.limb('dhead', [x * 0.4, 4.44, 4.34], [x * 0.7, 4.35, 3.74], 0.06, 0.006, H, { seg: 6, max: 0, ...horn });
      k.limb('dhead', [x * 0.36, 4.34, 4.46], [x * 0.58, 4.22, 4.02], 0.044, 0.005, H, { seg: 5, max: 0, ...horn });
      k.limb('jaw', [x * 0.28, 4.2, 4.58], [x * 0.42, 4.08, 4.24], 0.036, 0.005, H, { seg: 5, max: 0, ...horn });

      // Sculpted armored brow crest + molten amber glowing eyes with dark vertical slit pupil + ember nostrils
      k.tube([
        { p: [x * 0.21, 4.78, 4.5], r: 0.062 },
        { p: [x * 0.38, 4.84, 4.72], r: 0.068 },
        { p: [x * 0.29, 4.73, 5.0], r: 0.044 },
      ], { b: 'dhead', c: D, seg: 8, max: 1, ...scale });
      k.ball('dhead', [x * 0.34, 4.68, 4.73], [0.056, 0.074, 0.096], '#ffb526', { seg: 9, glow: 3.0, max: 1 });
      k.box('dhead', [x * 0.395, 4.68, 4.74], [0.012, 0.095, 0.022], '#140804', { rot: [0, x * -0.2, 0], sharp: true, max: 0 });
      // Flared nostril ridge + molten glowing inner ember nostril
      k.ball('dhead', [x * 0.105, 4.53, 5.66], [0.052, 0.044, 0.065], D, { seg: 6, max: 0, ...scale });
      k.ball('dhead', [x * 0.098, 4.52, 5.72], [0.038, 0.032, 0.044], MAGMA, { seg: 6, glow: 1.5, max: 0 });
      // Interlocking curved fangs (6 upper + 6 lower)
      for (let i = 0; i < 6; i++) {
        const lenU = i === 0 || i === 4 ? 0.22 : 0.165;
        k.limb('dhead', [x * (0.255 - i * 0.022), 4.33, 4.86 + i * 0.145], [x * (0.242 - i * 0.022), 4.33 - lenU, 4.87 + i * 0.145], 0.032, 0.003, H, { seg: 5, max: 0, ...horn });
        k.limb('jaw', [x * (0.195 - i * 0.016), 4.28, 4.92 + i * 0.125], [x * (0.195 - i * 0.016), 4.42, 4.93 + i * 0.125], 0.024, 0.002, H, { seg: 5, max: 0, ...horn });
      }
    }

    // ---- Continuous Alternating Curved Bone Spines & 2-Bone Skinned Faction Dorsal Spine Sails (Skull to Tail!) ----
    const sp = [
      [4.76, 4.02, 'dhead', 0.36], [4.68, 3.55, 'n3', 0.42], [4.25, 2.95, 'n2', 0.44], [3.72, 2.35, 'n1', 0.44],
      [3.44, 1.65, 'n0', 0.48], [3.52, 0.8, 'body', 0.58], [3.48, 0.05, 'body', 0.62],
      [3.4, -0.75, 'body', 0.56], [3.16, -1.55, 'body', 0.5], [2.84, -2.4, 't0', 0.46],
      [2.54, -3.2, 't1', 0.42], [2.28, -4.0, 't1', 0.36], [2.0, -4.9, 't2', 0.32],
      [1.74, -5.8, 't3', 0.28], [1.46, -6.8, 't3', 0.24], [1.28, -7.7, 't4', 0.2],
    ];
    for (let i = 0; i < sp.length; i++) {
      const [y, z, b, h] = sp[i];
      // Sharp curved bone dorsal spine (ivory base -> dark charred tip)
      k.tube([
        { p: [0, y - 0.18, z], r: [0.058, 0.19], c: H },
        { p: [0, y + h * 0.56, z - 0.15], r: [0.036, 0.105], c: i % 2 === 0 ? H : '#d6d6d6', team: i % 2 === 0 ? 0 : 0.85 },
        { p: [0, y + h * 1.08, z - 0.38], r: 0.008, c: HTIP },
      ], { b, c: H, mat: MAT.CHITIN, rough: 0.36, seg: 6, max: h > 0.4 ? 2 : 1, up: [0, 0, 1] });

      // Smooth 2-bone skinned scalloped faction-colored dorsal spine sail bay bridging spine[i] -> spine[i+1]
      if (i < sp.length - 1) {
        const [y2, z2, b2, h2] = sp[i + 1];
        const bA = [0, y - 0.16, z - 0.04], tA = [0, y + h * 0.84, z - 0.28];
        const bB = [0, y2 - 0.16, z2 + 0.04], tB = [0, y2 + h2 * 0.84, z2 - 0.28];
        const bM = mix(bA, bB, 0.5), tM = mix(tA, tB, 0.5);
        tM[1] -= (h + h2) * 0.16; // scalloped dip between spines!
        k.sheet([
          [{ p: bA, b, b2, w2: 0 }, { p: bM, b, b2, w2: 0.5 }, { p: bB, b, b2, w2: 1 }],
          [{ p: tA, b, b2, w2: 0 }, { p: tM, b, b2, w2: 0.5 }, { p: tB, b, b2, w2: 1 }],
        ], (v) => (v > 0.7 ? '#b0b0b0' : '#dadada'), {
          team: 0.92, mat: MAT.LEATHER, rough: 0.54, thick: 0.028, subdiv: 1, max: i < 10 ? 1 : 0,
        });
      }
    }

    // ---- Wicked Double-Fluked Beveled Razor Tail-Spade with Flanking Tail Spikes ----
    k.blade('t4', [0, 1.08, -8.52], 1.65, 0.24, 1.12, 0.14, '#d8d8d8', { team: 0.88, mat: MAT.CHITIN, rough: 0.34, rot: [0, Math.PI, 0], tip: 0.34 });
    k.blade('t4', [0, 1.11, -8.1], 0.96, 0.18, 0.74, 0.11, D, { ...scale, rot: [0, Math.PI, 0], tip: 0.32, max: 1 });
    // Central raised bone keel along the tail spade + 2 pairs of swept curved flanking tail spikes
    k.limb('t4', [0, 1.15, -8.25], [0, 1.12, -10.05], 0.042, 0.008, H, { ...horn, seg: 6, max: 0 });
    for (const x of [-1, 1]) {
      k.tube([
        { p: [x * 0.16, 1.24, -7.15], r: 0.068, c: H },
        { p: [x * 0.44, 1.24, -7.52], r: 0.044, c: '#b8a88c' },
        { p: [x * 0.62, 1.22, -8.02], r: 0.008, c: HTIP },
      ], { b: 't3', c: H, seg: 6, max: 1, ...horn });
      k.tube([
        { p: [x * 0.14, 1.16, -7.85], r: 0.056, c: H },
        { p: [x * 0.42, 1.14, -8.22], r: 0.036, c: '#b8a88c' },
        { p: [x * 0.64, 1.12, -8.68], r: 0.007, c: HTIP },
      ], { b: 't4', c: H, seg: 6, max: 0, ...horn });
    }

    // ---- Muscular Dragon Legs, Armored Shoulder Plates, Wrist Spurs, Talons & Curved Dewclaws ----
    for (const [n, x] of [['R', -1], ['L', 1]]) {
      for (const [f, z0, z1, ky] of [['F', 1.0, 0.75, 1.05], ['H', -1.2, -0.85, 1.1]]) {
        const r = f === 'H' ? 1.15 : 0.95;
        const bUpper = 'leg' + f + n, bLower = 'leg' + f + n + '2';
        // Sculpted armored shoulder / haunch scale plate + shoulder spur
        k.ball(bUpper, [x * 0.94, 2.34, z0 + (f === 'F' ? 0.1 : -0.1)], [0.46 * r, 0.42 * r, 0.58 * r], D2, { seg: 10, rot: [0.15, 0, x * -0.25], max: 1, ...scale });
        k.limb(bUpper, [x * 1.18, 2.42, z0], [x * 1.48, 2.66, z0 - 0.34], 0.095, 0.01, H, { seg: 6, max: 0, ...horn });

        k.tube([
          { p: [x * 0.72, 2.38, z0], r: [0.42 * r, 0.52 * r], b: bUpper },
          { p: [x * 1.02, 1.68, (z0 + z1) / 2], r: 0.35 * r, b: bUpper },
          { p: [x * 1.18, ky + 0.04, z1], r: 0.23 * r, b: bUpper },
          { p: [x * 1.19, ky - 0.04, z1], r: 0.22 * r, c: D, b: bLower },
          { p: [x * 1.2, 0.5, z1 + (f === 'H' ? -0.35 : 0.1)], r: 0.155 * r, c: D, b: bLower },
          { p: [x * 1.2, 0.15, z1 + (f === 'H' ? -0.05 : 0.25)], r: 0.19 * r, c: D, b: bLower },
        ], { c: A, seg: 11, ...scale });

        // Curved backward elbow/wrist spur on forearm/hock
        k.tube([
          { p: [x * 1.22, ky - 0.06, z1 - 0.12], r: 0.085, c: H },
          { p: [x * 1.32, ky + 0.02, z1 - 0.42], r: 0.045, c: '#a6967a' },
          { p: [x * 1.38, ky + 0.18, z1 - 0.65], r: 0.008, c: HTIP },
        ], { b: bLower, c: H, seg: 6, max: 0, ...horn });

        // 3 muscular clawed forward toes + curved ivory talons
        const zz = z1 + (f === 'H' ? 0 : 0.3);
        for (let i = -1; i <= 1; i++) {
          k.limb(bLower, [x * 1.2 + i * 0.11, 0.14, zz], [x * 1.2 + i * 0.25, 0.11, zz + 0.4], 0.11, 0.075, D, { seg: 6, max: 1, ...scale });
          k.tube([
            { p: [x * 1.2 + i * 0.25, 0.12, zz + 0.39], r: 0.066, c: H },
            { p: [x * 1.2 + i * 0.27, 0.09, zz + 0.54], r: 0.038, c: '#bdb094' },
            { p: [x * 1.2 + i * 0.29, -0.01, zz + 0.7], r: 0.006, c: HTIP },
          ], { b: bLower, c: H, seg: 6, max: 1, ...horn });
        }
        // Wicked curved inner dewclaw
        k.tube([
          { p: [x * 1.04, 0.22, zz - 0.12], r: 0.052, c: H },
          { p: [x * 0.88, 0.18, zz - 0.26], r: 0.03, c: '#b8a88c' },
          { p: [x * 0.82, 0.06, zz - 0.38], r: 0.006, c: HTIP },
        ], { b: bLower, c: H, seg: 5, max: 0, ...horn });
      }

      // ---- Sculpted Wing Bones + Smooth 2-Bone Skinned Scalloped Wing Membranes (ZERO fold tearing!) ----
      const P0 = [x * 0.75, 3.0, 0.9], P1 = [x * 3.6, 3.45, 1.35], P2 = [x * 6.6, 3.3, 1.9];
      const F1 = [x * 11.2, 3.0, -0.2], F2 = [x * 9.4, 3.0, -3.4], F3 = [x * 6.6, 2.95, -4.2];
      const EL = [x * 3.55, 2.85, -2.5], BT = [x * 0.9, 2.6, -2.35];

      // Sculpted dorsal wing-shoulder deltoid muscle + armored shoulder scute blending seamlessly into torso
      k.ball('body', [x * 0.82, 2.94, 0.88], [0.48, 0.46, 0.58], A, { seg: 11, ...scale });
      k.ball('body', [x * 0.96, 3.24, 0.96], [0.34, 0.22, 0.44], D, { seg: 8, rot: [0.15, 0, x * -0.35], max: 1, ...scale });

      // Muscular wing arm & tapered wing fingers
      k.tube([
        { p: [x * 0.55, 2.9, 0.85], r: 0.35, b: 'body' },
        { p: P0, r: 0.31, b: 'w1' + n },
        { p: mix(P0, P1, 0.45), r: 0.26, b: 'w1' + n },
        { p: P1, r: 0.2, b: 'w1' + n },
        { p: mix(P1, P2, 0.5), r: 0.16, b: 'w2' + n },
        { p: P2, r: 0.135, b: 'w2' + n },
      ], { c: A, seg: 10, ...scale });
      k.limb('w3' + n, P2, F1, 0.115, 0.022, D, { seg: 8, ...scale });
      k.limb('f2' + n, P2, F2, 0.092, 0.02, D, { seg: 7, ...scale });
      k.limb('f3' + n, P2, F3, 0.086, 0.018, D, { seg: 7, ...scale });

      // Armored forearm leading-edge ridge plates along P0->P1 ('w1') & P1->P2 ('w2') (LOD 0)
      for (const [A0, A1, bw, sz] of [[P0, P1, 'w1' + n, 0.22], [P1, P2, 'w2' + n, 0.16]]) {
        for (let i = 1; i <= 4; i++) {
          const p = mix(A0, A1, i / 5);
          k.box(bw, [p[0], p[1] + sz * 0.65, p[2] + sz * 0.82], [sz * 2.2, sz * 0.75, sz * 0.9], D, {
            rot: [-0.32, x * -0.15, x * 0.08], taper: 0.65, ...scale, max: 0,
          });
        }
      }

      // Sculpted wing-finger knuckle joints along w3, f2, f3 (attached cleanly to each finger bone!)
      for (const [tip, bf, r0] of [[F1, 'w3' + n, 0.12], [F2, 'f2' + n, 0.1], [F3, 'f3' + n, 0.092]]) {
        k.ball(bf, mix(P2, tip, 0.35), [r0, r0 * 0.92, r0 * 1.15], D2, { seg: 7, max: 0, ...scale });
        k.ball(bf, mix(P2, tip, 0.68), [r0 * 0.68, r0 * 0.62, r0 * 0.82], D2, { seg: 6, max: 0, ...scale });
      }

      // Enlarged sculpted wrist carpal boss + thicker curved thumb-hook wing claw + secondary spur ('w2')
      k.ball('w2' + n, P2, [0.22, 0.2, 0.24], D, { seg: 9, max: 1, ...scale });
      k.tube([
        { p: P2, r: 0.125, c: H },
        { p: [x * 6.76, 3.68, 2.3], r: 0.084, c: H },
        { p: [x * 6.92, 3.92, 2.68], r: 0.044, c: '#b8a88c' },
        { p: [x * 6.96, 3.72, 2.94], r: 0.008, c: HTIP },
      ], { b: 'w2' + n, c: H, seg: 7, max: 1, ...horn });
      k.tube([
        { p: [x * 6.56, 3.36, 1.96], r: 0.068, c: H },
        { p: [x * 6.46, 3.58, 2.32], r: 0.034, c: '#a6967a' },
        { p: [x * 6.42, 3.68, 2.58], r: 0.006, c: HTIP },
      ], { b: 'w2' + n, c: H, seg: 5, max: 0, ...horn });

      // Sculpted wing-elbow boss & rear curved elbow spur ('w1')
      k.ball('w1' + n, P1, 0.22, D, { seg: 8, max: 1, ...scale });
      k.tube([
        { p: P1, r: 0.085, c: H },
        { p: [x * 3.52, 3.58, 1.02], r: 0.048, c: '#a6967a' },
        { p: [x * 3.44, 3.74, 0.72], r: 0.008, c: HTIP },
      ], { b: 'w1' + n, c: H, seg: 5, max: 0, ...horn });

      // Smooth 2-bone skinned scalloped leathery wing membrane panels + matching 2-bone skinned tapered cross-ribs/veins
      const nr = k.detail === 0 ? 8 : 4, nu = k.detail === 0 ? 7 : 4;
      const panel = (A0, A1, bA, B0, B1, bB, sag, arch) => {
        const pt = (u, v) => {
          const scallop = 1 - Math.sin(v * Math.PI) * arch * u * u;
          const pA = mix(A0, A1, u * scallop), pB = mix(B0, B1, u * scallop);
          const p = mix(pA, pB, v);
          const q = S(v * Math.PI) * u;
          p[1] -= q * sag * 0.28;
          p[2] += q * sag * 0.45;
          return p;
        };
        const rows = [];
        for (let j = 0; j <= nr; j++) {
          const v = j / nr, w2 = ss(v), r = [];
          for (let i = 0; i <= nu; i++) {
            const u = i / nu;
            r.push({ p: pt(u, v), b: bA, b2: bB, w2 });
          }
          rows.push(r);
        }
        k.sheet(rows, (v, u) => (u > 0.88 ? '#727272' : u < 0.3 ? '#9a9a9a' : '#d8d8d8'), {
          team: 0.92, mat: MAT.LEATHER, rough: 0.6, subdiv: 1,
        });
        // Tapered leather cross-ribs/veins skinned identically (bA, bB, w2=ss(v), subdiv:1) -> ZERO fold detachment!
        if (k.detail === 0) {
          for (const [uRib, rEnd, rMid] of [[0.38, 0.036, 0.02], [0.7, 0.028, 0.015]]) {
            const rib = [];
            for (let j = 0; j <= nr; j++) {
              const v = j / nr, mid = S(v * Math.PI);
              rib.push({ p: pt(uRib, v), r: rEnd * (1 - mid * 0.45) + rMid * mid * 0.45, b: bA, b2: bB, w2: ss(v) });
            }
            k.tube(rib, { c: '#868686', team: 0.72, mat: MAT.LEATHER, rough: 0.56, seg: 5, subdiv: 1, keep: true, max: 0 });
          }
        }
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
