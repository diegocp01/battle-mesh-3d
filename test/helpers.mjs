import { createSim } from '../src/sim/sim.js';
import { T, UNITS, USTRIDE, PSTRIDE, MAX_UNITS } from '../src/shared/units.js';

const U = new Float32Array(MAX_UNITS * USTRIDE), P = new Float32Array(5000 * PSTRIDE);
const field = (s, type, team, n, side) => { let left = n, stroke = 1 + type + team * 50; for (let k = 0; k < 60 && left > 0; k++) { const x = -70 + (k % 8) * 20, z = s.world.riverZ(x) + side * (45 + (k >> 3) * 16); left -= s.cmd({ c: 'paint', x, z, r: 6, type, team, stroke, first: true, gap: 1 }); } };
function fight(a, na, b, nb, secs = 150) {
  const s = createSim(7); field(s, a, 0, na, -1); field(s, b, 1, nb, 1); s.cmd({ c: 'fight' });
  const start = [...s.count]; let t = 0;
  for (; t < secs * 30 && s.count[0] && s.count[1]; t++) { s.step(); s.write(U, P); for (let q = 0; q < s.hi * USTRIDE; q++) if (Number.isNaN(U[q])) throw new Error('NaN in snapshot field ' + q % USTRIDE); s.clearEvents(); }
  return { start, end: [...s.count], undead: [...s.undead], secs: t / 30, s };
}

export { fight, field, createSim, T, UNITS };
