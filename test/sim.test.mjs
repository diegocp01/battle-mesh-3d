import test from 'node:test';
import assert from 'node:assert/strict';
import { fight, field, createSim, T, UNITS } from './helpers.mjs';
import { USTRIDE, PSTRIDE, MAX_UNITS } from '../src/shared/units.js';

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
test('live drops onto a cleared live battlefield immediately engage and draw blood', () => {
  const s = createSim(7);
  s.cmd({ c: 'clear' });
  s.cmd({ c: 'fight' });
  assert.equal(s.fighting, true);
  // Drop opposing squads onto the freshly cleared live field
  s.cmd({ c: 'drop', x: -12, z: 0, type: T.LEGION, team: 0, gap: 1, stroke: 1, n: 12, r: 10, exact: true, seq: 0 });
  s.cmd({ c: 'drop', x: 12, z: 0, type: T.WOLF, team: 1, gap: 1, stroke: 2, n: 12, r: 10, exact: true, seq: 0 });
  s.cmd({ c: 'drop', x: 0, z: -20, type: T.DRAGON, team: 0, gap: 1, stroke: 3, n: 1, r: 10, exact: true, seq: 0 });
  assert.ok(s.count[0] > 10 && s.count[1] > 10);
  // Verify live-dropped dragon spawns airborne in climb-out mode
  let dragonAlt = 0;
  for (let i = 0; i < s.hi; i++) if (s.dbg.TYPE[i] === T.DRAGON) dragonAlt = Math.max(dragonAlt, s.dbg.ALT[i]);
  assert.ok(dragonAlt >= 12, `expected live-dropped dragon ALT >= 12, got ${dragonAlt}`);
  for (let t = 0; t < 30 * 18; t++) { s.step(); s.clearEvents(); }
  const totalKills = s.kills[0] + s.kills[1];
  assert.ok(totalKills > 0, `expected live-dropped armies to engage and draw blood, kills=${totalKills}`);
});
test('heavy blast launches units airborne with pitch/roll tumble and lands cleanly with zero NaNs', () => {
  const s = createSim(7);
  const U = new Float32Array(MAX_UNITS * USTRIDE), P = new Float32Array(5000 * PSTRIDE);
  s.cmd({ c: 'paint', x: 0, z: 0, r: 7, type: T.LEGION, team: 0, gap: 1, stroke: 1, first: true });
  s.cmd({ c: 'fight' });
  assert.ok(s.count[0] >= 10);
  // Strike center with lightning bolt blast to launch surrounding troops airborne
  s.cmd({ c: 'bolt', x: 0, z: 0 });
  let sawAir = false, sawSpin = false, sawTilt = false;
  for (let t = 0; t < 180; t++) {
    s.step();
    s.write(U, P);
    for (let q = 0; q < s.hi * USTRIDE; q++) assert.ok(!Number.isNaN(U[q]), `NaN in unit snapshot field ${q % USTRIDE}`);
    for (let q = 0; q < s.projectiles * PSTRIDE; q++) assert.ok(!Number.isNaN(P[q]), `NaN in projectile snapshot field ${q % PSTRIDE}`);
    for (let i = 0; i < s.hi; i++) {
      if (s.dbg.STATE[i] === 0) continue;
      if (s.dbg.AIR[i] === 1) {
        sawAir = true;
        if (Math.hypot(s.dbg.WP[i], s.dbg.WR[i]) > 1.0) sawSpin = true;
        if (Math.abs(s.dbg.PITCH[i]) > 0.1 || Math.abs(s.dbg.ROLL[i]) > 0.1) sawTilt = true;
      }
    }
    s.clearEvents();
  }
  let stillAir = 0;
  for (let i = 0; i < s.hi; i++) if (s.dbg.STATE[i] !== 0 && s.dbg.AIR[i]) stillAir++;
  assert.ok(sawAir, 'expected blast to launch units airborne');
  assert.ok(sawSpin, 'expected airborne units to gain pitch/roll tumble angular velocity');
  assert.ok(sawTilt, 'expected airborne units to visibly tumble in pitch/roll');
  assert.equal(stillAir, 0, 'expected all launched units to land cleanly after 6 seconds');
});
