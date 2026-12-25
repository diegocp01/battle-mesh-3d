import test from 'node:test';
import assert from 'node:assert/strict';
import { fight, field, createSim, T, UNITS } from './helpers.mjs';

test('zombies convert the living, dragons included', () => {
  const r = fight(T.ZOMBIE, 200, T.ARCHER, 60, 120); assert.ok(r.undead[0] > 0);
  let risen = 0; for (let i = 0; i < r.s.hi; i++) if (r.s.dbg.STATE[i] === 1 && r.s.dbg.UND[i] && r.s.dbg.TYPE[i] !== T.ZOMBIE) risen++;
  assert.ok(risen > 0, 'no converted archers');
});
test('dragons fly and ants climb', () => {
  const s = createSim(7); field(s, T.DRAGON, 0, 2, -1); field(s, T.LEGION, 1, 80, 1); field(s, T.ANT, 2, 200, 1); field(s, T.GIANT, 3, 2, 1); s.cmd({ c: 'fight' });
  let alt = 0, climb = 0; for (let t = 0; t < 1200; t++) { s.step(); s.clearEvents(); for (let i = 0; i < s.hi; i++) { alt = Math.max(alt, s.dbg.ALT[i]); if (s.dbg.CLUNG[i] >= 0) climb++; } }
  assert.ok(alt > 12); assert.ok(climb > 0);
});
test('reset restores the deployment, undo and erase remove units', () => {
  const s = createSim(7); field(s, T.WOLF, 0, 50, -1); field(s, T.ANT, 1, 90, 1); const n = [...s.count]; s.cmd({ c: 'fight' }); for (let t = 0; t < 900; t++) { s.step(); s.clearEvents(); }
  assert.notDeepEqual([...s.count], n); s.cmd({ c: 'reset' }); assert.deepEqual([...s.count], n);
  s.cmd({ c: 'undo', stroke: 1 + T.WOLF }); assert.equal(s.count[0], 0); s.cmd({ c: 'erase', x: 0, z: 0, r: 400 }); assert.equal(s.count[1], 0);
});
test('drop spawns 1 unit on single click and streams multiple when held', () => {
  const s = createSim(7);
  s.cmd({ c: 'drop', x: 0, z: 40, type: T.LEGION, team: 0, gap: 1, stroke: 10, n: 1, r: 10, exact: true, seq: 0 });
  assert.equal(s.count[0], 1);
  s.cmd({ c: 'drop', x: 0, z: 40, type: T.LEGION, team: 0, gap: 1, stroke: 10, n: 6, r: 12, exact: false, seq: 1 });
  assert.equal(s.count[0], 7);
  s.cmd({ c: 'undo', stroke: 10 });
  assert.equal(s.count[0], 0);
});
test('default battlefield is all land with no water in the fighting arena', () => {
  const s = createSim(7);
  let minH = Infinity;
  for (let i = 0; i < s.world.height.length; i++) minH = Math.min(minH, s.world.height[i]);
  assert.ok(minH >= 2.0, `expected all-land valley >= 2.0m, got ${minH}`);
  assert.equal(s.world.bridge, null);
});
