import test from 'node:test';
import assert from 'node:assert/strict';
import { fight, field, createSim, T, UNITS } from './helpers.mjs';

for (const u of UNITS.keys()) if (u % 2 === 0) test(UNITS[u].name + ' fights legionaries and someone bleeds', () => {
  const r = fight(u, UNITS[u].r > 1 ? 4 : 40, T.LEGION, 60, 45);
  assert.ok(r.end[0] < r.start[0] || r.end[1] < r.start[1], JSON.stringify([r.start, r.end]));
});
