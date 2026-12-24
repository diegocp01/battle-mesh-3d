import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../src/sim/sim.js';
import { World } from '../src/shared/world.js';
import { SCENARIOS } from '../src/scenarios.js';

for (const s of SCENARIOS) test('scenario deploys and draws blood: ' + s.name, () => {
  const w = new World(7), sim = createSim(7); let stroke = 1;
  for (const [type, team, x, d, r, gap] of s.army) { const before = sim.alive; sim.cmd({ c: 'paint', type, team, x, z: w.riverZ(x) + d, r, gap, stroke: stroke++, first: true }); assert.ok(sim.alive > before, 'empty stroke'); }
  const n = sim.alive; assert.ok(n < 14000); sim.cmd({ c: 'fight' });
  for (let i = 0; i < 30 * (n > 5000 ? 12 : 20); i++) { sim.step(1 / 30); sim.clearEvents(); }
  assert.ok(sim.kills.reduce((a, b) => a + b, 0) > 0);
});
