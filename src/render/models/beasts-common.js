import { MAT } from '../modelkit.js';
import { bump, seg } from './human.js';

export const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const ss = (t) => t * t * (3 - 2 * t);

// four-legged gait. names: [front right, front left, hind right, hind left]; lower segments end in "2"
export function gait(P, t, ph, amp, knee, o = {}) {
  ['FR', 'FL', 'HR', 'HL'].forEach((n, i) => { const a = (t + ph[i]) * TAU, s = S(a), c = C(a), hind = i > 1; P.r('leg' + n, -s * amp * (hind ? 1 : 0.9) + (o.lean || 0)); P.r('leg' + n + '2', Math.max(0, c) * knee * (hind ? -0.75 : 1) * (o.kneeSign ?? 1)); if (hind) P.r('leg' + n, Math.max(0, c) * knee * 0.35 * (o.kneeSign ?? 1)); });
}
export const TROT = [0, 0.5, 0.5, 0], WALK4 = [0, 0.5, 0.75, 0.25], GALLOP = [0, 0.12, 0.55, 0.66];
export function toppleBeast(P, t, h, lieY, o = {}) { const k = seg(t, 0.1, 0.8); P.r('body', 0.35 * bump(t, 0, 0.3, 0.8), 0, 1.45 * k * (o.side || 1)); P.m('body', 0.2 * k, (lieY - h) * k, 0); for (const n of ['FR', 'FL', 'HR', 'HL']) { P.r('leg' + n, (n[0] === 'F' ? -0.5 : 0.4) * k, 0, 0); P.r('leg' + n + '2', 0.6 * bump(t, 0, 0.4, 0.9) + 0.2 * k); } }
export function flailBeast(P, t) { const a = t * TAU; ['FR', 'FL', 'HR', 'HL'].forEach((n, i) => { P.r('leg' + n, S(a * 2 + i * 1.6) * 0.9); P.r('leg' + n + '2', 0.5 + S(a * 2 + i) * 0.4); }); P.r('body', 0, 0, S(a) * 0.3); }


// ---------------------------------------------------------------- insects
export function bugLegs(s, k, n, defs) {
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
export function bugGait(P, t, n, sw, lift) { for (let i = 0; i < n; i++) for (const q of ['R', 'L']) { const a = (t + ((i + (q === 'L' ? 1 : 0)) % 2) * 0.5) * TAU, x = q === 'R' ? -1 : 1; P.r('l' + i + q, 0, S(a) * sw * x * -1, Math.max(0, C(a)) * lift * x); P.r('l' + i + q + 'b', 0, 0, -Math.max(0, C(a)) * lift * 0.5 * x); } }
export function bugCurl(P, k, n, h) { for (let i = 0; i < n; i++) for (const q of ['R', 'L']) { const x = q === 'R' ? -1 : 1; P.r('l' + i + q, 0, 0, 0.55 * k * x); P.r('l' + i + q + 'b', 0, 0, -1.5 * k * x); } P.r('body', 0, 0, Math.PI * k * 0.92); P.m('body', 0, h * k, 0); }

