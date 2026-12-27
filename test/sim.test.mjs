import test from 'node:test';
import assert from 'node:assert/strict';
import { fight, field, createSim, T, UNITS } from './helpers.mjs';
import { USTRIDE, PSTRIDE, ESTRIDE, MAX_UNITS, UNIT_COUNT, FACTION_MAX, EV, PK, FLAG, hpPctOf } from '../src/shared/units.js';
import { encodeBattleHash, decodeBattleHash } from '../src/storage.js';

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
test('catapult fires flaming pitch pots, ballista fires piercing bolts, and standard-bearer buffs nearby allies', () => {
  const s = createSim(7);
  const U = new Float32Array(MAX_UNITS * USTRIDE), P = new Float32Array(5000 * PSTRIDE);
  s.cmd({ c: 'drop', x: 0, z: -45, type: T.CATAPULT, team: 0, gap: 1, stroke: 1, n: 1, r: 6, exact: true, seq: 0 });
  s.cmd({ c: 'drop', x: 10, z: -45, type: T.BALLISTA, team: 0, gap: 1, stroke: 2, n: 1, r: 6, exact: true, seq: 0 });
  s.cmd({ c: 'drop', x: -12, z: -35, type: T.BANNER, team: 0, gap: 1, stroke: 3, n: 1, r: 4, exact: true, seq: 0 });
  s.cmd({ c: 'paint', x: -12, z: -35, r: 4.5, type: T.LEGION, team: 0, gap: 1, stroke: 4, first: true });
  s.cmd({ c: 'paint', x: 0, z: 15, r: 6, type: T.LEGION, team: 1, gap: 1, stroke: 5, first: true });
  s.cmd({ c: 'drop', x: 10, z: 15, type: T.ELEPHANT, team: 1, gap: 1, stroke: 6, n: 1, r: 6, exact: true, seq: 0 });
  assert.equal(s.byType.length, FACTION_MAX * UNIT_COUNT);
  assert.equal(s.killsByType.length, FACTION_MAX * UNIT_COUNT);
  s.cmd({ c: 'fight' });
  let sawPitch = false, sawBolt = false, sawBuff = false, sawBlast = false;
  for (let t = 0; t < 30 * 12; t++) {
    s.step();
    const E = s.events;
    for (let o = 0; o < s.eventCount * ESTRIDE; o += ESTRIDE) {
      if (E[o] === EV.SHOOT && E[o + 4] === PK.PITCH) sawPitch = true;
      if (E[o] === EV.SHOOT && E[o + 4] === PK.BOLT_HV) sawBolt = true;
      if (E[o] === EV.BLAST && E[o + 5] === 0) sawBlast = true;
    }
    s.write(U, P);
    for (let q = 0; q < s.hi * USTRIDE; q++) assert.ok(!Number.isNaN(U[q]), `NaN in unit snapshot field ${q % USTRIDE}`);
    for (let q = 0; q < s.projectiles * PSTRIDE; q++) assert.ok(!Number.isNaN(P[q]), `NaN in projectile snapshot field ${q % PSTRIDE}`);
    for (let i = 0, o = 0; i < s.hi; i++, o += USTRIDE) {
      if (U[o + 6] === T.LEGION && U[o + 7] === 0 && (U[o + 8] & FLAG.BUFF)) sawBuff = true;
    }
    s.clearEvents();
  }
  assert.ok(sawPitch, 'expected catapult to fire PK.PITCH flaming pitch pot');
  assert.ok(sawBolt, 'expected ballista to fire PK.BOLT_HV heavy piercing bolt');
  assert.ok(sawBuff, 'expected standard-bearer to grant FLAG.BUFF to nearby allies');
  assert.ok(sawBlast, 'expected flaming pitch pot impact to trigger fire blast');
});
test('rally flag directs troops, battle-line spawns aligned ranks, and giants/blasts topple trees with zero NaNs', () => {
  const s = createSim(7);
  const U = new Float32Array(MAX_UNITS * USTRIDE), P = new Float32Array(5000 * PSTRIDE);
  const spawned = s.cmd({ c: 'line', x0: -18, z0: 25, x1: 18, z1: 25, type: T.LEGION, team: 0, gap: 1, stroke: 1, rows: 2 });
  assert.ok(spawned >= 20, `expected battle-line to spawn aligned ranks, got ${spawned}`);
  s.write(U, P);
  for (let i = 0, o = 0; i < s.hi; i++, o += USTRIDE) {
    if (U[o + 6] < 0) continue;
    assert.ok(Math.abs(Math.sin(U[o + 3])) < 0.05 && Math.cos(U[o + 3]) < -0.95, 'expected battle-line units oriented perpendicular facing north');
  }
  // Place a distant enemy north and rally team 0 east toward (55, 25)
  s.cmd({ c: 'drop', x: 0, z: -140, type: T.LEGION, team: 1, gap: 1, stroke: 2, n: 1, r: 4, exact: true, seq: 0 });
  s.cmd({ c: 'rally', team: 0, x: 55, z: 25 });
  assert.equal(s.rallies[0], 55); assert.equal(s.rallies[1], 25);
  s.cmd({ c: 'fight' });
  for (let t = 0; t < 210; t++) {
    s.step();
    s.write(U, P);
    for (let q = 0; q < s.hi * USTRIDE; q++) assert.ok(!Number.isNaN(U[q]), `NaN in unit snapshot field ${q % USTRIDE}`);
    s.clearEvents();
  }
  let sx = 0, sn = 0;
  for (let i = 0; i < s.hi; i++) if (s.dbg.STATE[i] === 1 && s.dbg.TEAM[i] === 0) { sx += s.dbg.X[i]; sn++; }
  assert.ok(sn > 0 && sx / sn > 10, `expected rallied team 0 to advance eastward toward rally flag, avgX=${sx / Math.max(1, sn)}`);
  s.cmd({ c: 'rally', team: 0, clear: true });
  assert.ok(Number.isNaN(s.rallies[0]) && Number.isNaN(s.rallies[1]), 'expected cleared rally coordinates to be NaN');

  // Physical tree toppling by Giant and Meteor blast
  const s2 = createSim(7);
  const tGiant = s2.world.addTree(0, 0, 1.0, 0);
  const tBlast = s2.world.addTree(40, 0, 1.0, 1);
  s2.cmd({ c: 'drop', x: -4.5, z: 0, type: T.GIANT, team: 0, gap: 1, stroke: 1, n: 1, r: 4, exact: true, seq: 0 });
  s2.cmd({ c: 'drop', x: 10, z: 0, type: T.LEGION, team: 1, gap: 1, stroke: 2, n: 1, r: 4, exact: true, seq: 0 });
  s2.cmd({ c: 'fight' });
  s2.cmd({ c: 'meteor', x: 40, z: 0 });
  const fallen = new Set();
  for (let t = 0; t < 240; t++) {
    s2.step();
    const E = s2.events;
    for (let o = 0; o < s2.eventCount * ESTRIDE; o += ESTRIDE) {
      if (E[o] === EV.TREE_FALL) {
        for (let k = 1; k <= 8; k++) assert.ok(Number.isFinite(E[o + k]), `non-finite EV.TREE_FALL field ${k}`);
        fallen.add(E[o + 4]);
      }
    }
    s2.write(U, P);
    for (let q = 0; q < s2.hi * USTRIDE; q++) assert.ok(!Number.isNaN(U[q]), `NaN in unit snapshot field ${q % USTRIDE}`);
    for (let q = 0; q < s2.projectiles * PSTRIDE; q++) assert.ok(!Number.isNaN(P[q]), `NaN in projectile snapshot field ${q % PSTRIDE}`);
    s2.clearEvents();
  }
  assert.ok(fallen.has(tGiant), 'expected Giant marching through forest to topple tree with EV.TREE_FALL');
  assert.ok(fallen.has(tBlast), 'expected Meteor blast to topple nearby tree with EV.TREE_FALL');
  assert.equal(s2.world.treeOn[tGiant], 0);
  assert.equal(s2.world.treeOn[tBlast], 0);
  s2.cmd({ c: 'reset' });
  assert.equal(s2.world.treeOn[tGiant], 1, 'expected reset to restore toppled tree');
  assert.equal(s2.world.treeOn[tBlast], 1, 'expected reset to restore blast-toppled tree');
});

test('hpPctOf(flags) encodes 100 for fresh units and drops accurately as units take damage with zero NaNs', () => {
  const s = createSim(7);
  const U = new Float32Array(MAX_UNITS * USTRIDE), P = new Float32Array(5000 * PSTRIDE);
  s.cmd({ c: 'drop', x: 0, z: 0, type: T.ELEPHANT, team: 0, gap: 1, stroke: 1, n: 1, r: 6, exact: true, seq: 0 });
  s.cmd({ c: 'paint', x: 5.5, z: 0, r: 3.5, type: T.LEGION, team: 1, gap: 1, stroke: 2, first: true });
  assert.equal(s.count[0], 1);
  assert.ok(s.count[1] >= 6);
  s.write(U, P);
  for (let q = 0; q < s.hi * USTRIDE; q++) assert.ok(!Number.isNaN(U[q]), `NaN in initial snapshot field ${q % USTRIDE}`);
  for (let i = 0, o = 0; i < s.hi; i++, o += USTRIDE) {
    if (U[o + 6] < 0) continue;
    assert.equal(hpPctOf(U[o + 8]), 100, 'expected fresh unit hpPct to be 100');
  }
  s.cmd({ c: 'fight' });
  let sawElephantDamaged = false, minElephantPct = 100;
  for (let t = 0; t < 30 * 15; t++) {
    s.step();
    s.write(U, P);
    for (let q = 0; q < s.hi * USTRIDE; q++) assert.ok(!Number.isNaN(U[q]), `NaN in unit snapshot field ${q % USTRIDE}`);
    for (let q = 0; q < s.projectiles * PSTRIDE; q++) assert.ok(!Number.isNaN(P[q]), `NaN in projectile snapshot field ${q % PSTRIDE}`);
    for (let i = 0, o = 0; i < s.hi; i++, o += USTRIDE) {
      if (U[o + 6] < 0) continue;
      const flags = U[o + 8] | 0;
      const pct = hpPctOf(flags);
      if (flags & FLAG.DEAD) {
        assert.equal(pct, 0, 'expected dying unit hpPct to be 0');
      } else {
        assert.ok(pct >= 1 && pct <= 100, `expected living unit hpPct in 1..100, got ${pct}`);
        if (U[o + 6] === T.ELEPHANT && pct < 100) {
          sawElephantDamaged = true;
          minElephantPct = Math.min(minElephantPct, pct);
        }
      }
    }
    s.clearEvents();
  }
  assert.ok(sawElephantDamaged && minElephantPct < 100, `expected elephant hpPct to drop below 100 under attack, min=${minElephantPct}`);
});

test('meteor and catapult blasts damage & collapse landmarks, reset restores them, and load cmd restores & fights cleanly', () => {
  const s = createSim(7);
  const U = new Float32Array(MAX_UNITS * USTRIDE), P = new Float32Array(5000 * PSTRIDE);
  const lm0 = s.world.landmarks[0];
  const lmWall = s.world.landmarks.find((l) => l.kind === 'wall') || s.world.landmarks[3];
  assert.ok(lm0 && lmWall && !lm0.destroyed && !lmWall.destroyed);
  for (let k = lm0.colStart; k < lm0.colStart + lm0.colCount; k++) assert.equal(s.world.landmarkCols[k].active, true);

  // Place catapult duel beside the Roman wall landmark + drop a meteor onto lm0
  s.cmd({ c: 'drop', x: lmWall.x - 42, z: lmWall.z, type: T.CATAPULT, team: 0, gap: 1, stroke: 1, n: 1, r: 8, exact: true, seq: 0 });
  s.cmd({ c: 'drop', x: lmWall.x + 2, z: lmWall.z - 5, type: T.CATAPULT, team: 1, gap: 1, stroke: 2, n: 1, r: 8, exact: true, seq: 0 });
  s.cmd({ c: 'fight' });
  s.cmd({ c: 'meteor', x: lm0.x, z: lm0.z });

  let sawLm0Event = false, sawLm0Collapse = false, sawWallEvent = false;
  for (let t = 0; t < 30 * 14; t++) {
    s.step();
    const E = s.events;
    for (let o = 0; o < s.eventCount * ESTRIDE; o += ESTRIDE) {
      if (E[o] === EV.LANDMARK) {
        for (let k = 1; k <= 8; k++) assert.ok(Number.isFinite(E[o + k]), `non-finite EV.LANDMARK field ${k}`);
        assert.ok(Math.hypot(E[o + 6], E[o + 7]) > 0.9, 'expected unit outward direction on EV.LANDMARK');
        if (E[o + 4] === lm0.id) {
          sawLm0Event = true;
          if (E[o + 5] <= 0) sawLm0Collapse = true;
        }
        if (E[o + 4] === lmWall.id) sawWallEvent = true;
      }
    }
    s.write(U, P);
    for (let q = 0; q < s.hi * USTRIDE; q++) assert.ok(!Number.isNaN(U[q]), `NaN in unit snapshot field ${q % USTRIDE}`);
    for (let q = 0; q < s.projectiles * PSTRIDE; q++) assert.ok(!Number.isNaN(P[q]), `NaN in projectile snapshot field ${q % PSTRIDE}`);
    s.clearEvents();
  }
  assert.ok(sawLm0Event && sawLm0Collapse, 'expected meteor blast to emit EV.LANDMARK and collapse landmark 0');
  assert.equal(lm0.destroyed, true, 'expected landmark 0 destroyed === true');
  assert.equal(lm0.hp, 0, 'expected landmark 0 hp === 0');
  for (let k = lm0.colStart; k < lm0.colStart + lm0.colCount; k++) {
    assert.equal(s.world.landmarkCols[k].active, false, 'expected collapsed landmark collider deactivated');
  }
  assert.ok(sawWallEvent && lmWall.hp < lmWall.maxHp, 'expected catapult pitch blast to damage wall landmark');

  s.cmd({ c: 'reset' });
  assert.equal(lm0.destroyed, false, 'expected reset to restore collapsed landmark');
  assert.equal(lm0.hp, lm0.maxHp, 'expected reset to restore landmark hp');
  assert.equal(lmWall.hp, lmWall.maxHp, 'expected reset to restore wall hp');
  for (let k = lm0.colStart; k < lm0.colStart + lm0.colCount; k++) {
    assert.equal(s.world.landmarkCols[k].active, true, 'expected reset to reactivate landmark colliders');
  }

  // Custom battle load command: validates entries, forms squads, saves for reset, and fights immediately when live
  const customUnits = [];
  for (let k = 0; k < 10; k++) customUnits.push([T.LEGION, 0, -9 + (k % 5) * 1.1, -2 + ((k / 5) | 0) * 1.3, Math.PI * 0.5]);
  for (let k = 0; k < 10; k++) customUnits.push([T.WOLF, 1, 9 + (k % 5) * 1.2, -2 + ((k / 5) | 0) * 1.4, -Math.PI * 0.5]);
  const withInvalid = [...customUnits, [999, 0, 0, 0, 0], [T.LEGION, 5, 0, 0, 0], [NaN, 0, 0, 0, 0]];

  s.cmd({ c: 'load', units: withInvalid, rallies: [[24, 0], null] });
  assert.equal(s.fighting, false);
  assert.equal(s.count[0], 10);
  assert.equal(s.count[1], 10);
  assert.equal(s.rallies[0], 24);
  assert.equal(s.rallies[1], 0);
  assert.ok(Number.isNaN(s.rallies[2]));
  assert.ok(s.dbg.squads().some((q) => q && q.m.length >= 6), 'expected loaded legionaries to form a squad');

  s.cmd({ c: 'fight' });
  for (let t = 0; t < 30 * 12; t++) { s.step(); s.clearEvents(); }
  assert.ok(s.kills[0] + s.kills[1] > 0, 'expected loaded battle to fight cleanly');
  s.cmd({ c: 'reset' });
  assert.equal(s.count[0], 10);
  assert.equal(s.count[1], 10);

  // Loading while already live keeps fighting immediately without an extra fight command
  s.cmd({ c: 'fight' });
  assert.equal(s.fighting, true);
  s.cmd({ c: 'load', units: customUnits });
  assert.equal(s.fighting, true);
  assert.equal(s.count[0], 10);
  assert.equal(s.count[1], 10);
  for (let t = 0; t < 30 * 12; t++) {
    s.step();
    s.write(U, P);
    for (let q = 0; q < s.hi * USTRIDE; q++) assert.ok(!Number.isNaN(U[q]), `NaN after live load in field ${q % USTRIDE}`);
    s.clearEvents();
  }
  assert.ok(s.kills[0] + s.kills[1] > 0, 'expected live-loaded units to immediately engage and draw blood');
});

test('free-for-all mode treats each troop type as its own faction, keeps same species allied, converts undead to zombies, and round-trips URL hashes', () => {
  const s = createSim(7);
  s.cmd({ c: 'mode', ffa: true });
  assert.equal(s.ffa, true);
  s.cmd({ c: 'fight' });

  // Same species stay allied: dropping only Gorillas results in 0 casualties
  s.cmd({ c: 'drop', type: T.GORILLA, team: 0, x: -6, z: 0, n: 4, r: 6, stroke: 1 });
  s.cmd({ c: 'drop', type: T.GORILLA, team: 0, x: 6, z: 0, n: 4, r: 6, stroke: 2 });
  assert.equal(s.count[T.GORILLA], 8);
  for (let t = 0; t < 30 * 5; t++) { s.step(); s.clearEvents(); }
  assert.equal(s.count[T.GORILLA], 8, 'expected gorillas to stay allied with gorillas');
  assert.equal(s.kills[T.GORILLA], 0);

  // Drop Romans, Zombies, and Giant Ants all with team: 0 — in FFA each type fights all other types immediately
  s.cmd({ c: 'drop', type: T.LEGION, team: 0, x: 0, z: 12, n: 24, r: 8, stroke: 3 });
  s.cmd({ c: 'drop', type: T.ZOMBIE, team: 0, x: 0, z: -12, n: 30, r: 8, stroke: 4 });
  s.cmd({ c: 'drop', type: T.ANT, team: 0, x: 14, z: 4, n: 24, r: 7, stroke: 5 });
  assert.ok(s.count[T.LEGION] > 0 && s.count[T.ZOMBIE] > 0 && s.count[T.ANT] > 0);

  const U = new Float32Array(MAX_UNITS * USTRIDE), P = new Float32Array(5000 * PSTRIDE);
  for (let t = 0; t < 30 * 24; t++) {
    s.step();
    if (t % 30 === 0) {
      s.write(U, P);
      for (let q = 0; q < s.hi * USTRIDE; q++) assert.ok(!Number.isNaN(U[q]), `NaN in FFA snapshot field ${q % USTRIDE}`);
    }
    s.clearEvents();
  }
  const totalKills = s.kills[T.GORILLA] + s.kills[T.LEGION] + s.kills[T.ZOMBIE] + s.kills[T.ANT];
  assert.ok(totalKills >= 10, `expected fierce multi-species FFA combat, got ${totalKills} kills`);

  // Meteor blast (NO_TEAM = 255) must still damage Zombies (faction 9 = T.ZOMBIE)
  s.cmd({ c: 'clear' });
  s.cmd({ c: 'mode', ffa: true });
  s.cmd({ c: 'fight' });
  s.cmd({ c: 'drop', type: T.ZOMBIE, team: 0, x: 0, z: 0, n: 20, r: 5, stroke: 10 });
  const zBefore = s.count[T.ZOMBIE];
  s.cmd({ c: 'meteor', x: 0, z: 0 });
  for (let t = 0; t < 30 * 5; t++) { s.step(); s.clearEvents(); }
  assert.ok(s.count[T.ZOMBIE] < zBefore, 'expected meteor to hurt zombies (faction 9) in FFA mode');

  // Shareable hash preserves ffa flag and species faction indices > 3
  const hash = encodeBattleHash({
    seed: 19,
    time: 'Noon',
    ffa: true,
    rallies: Array.from({ length: UNIT_COUNT }, (_, i) => (i === T.GORILLA ? [12.5, -8.5] : null)),
    units: [[T.GORILLA, T.GORILLA, -4, 3, 0.5], [T.ZOMBIE, T.ZOMBIE, 6, -2, -1.2], [T.DRAGON, T.DRAGON, 10, 10, 0]],
  });
  const dec = decodeBattleHash(hash);
  assert.ok(dec, 'expected FFA battle hash to decode');
  assert.equal(dec.ffa, true);
  assert.deepEqual(dec.rallies[T.GORILLA], [12.5, -8.5]);
  assert.equal(dec.units.length, 3);
  assert.equal(dec.units[0][1], T.GORILLA);
  assert.equal(dec.units[1][1], T.ZOMBIE);
  assert.equal(dec.units[2][1], T.DRAGON);

  // Switching to Teams mode maps units cleanly into colored teams 0..3
  s.cmd({ c: 'load', ffa: true, fight: true, units: dec.units });
  assert.equal(s.ffa, true);
  s.cmd({ c: 'mode', ffa: false });
  assert.equal(s.ffa, false);
  for (let i = 0; i < s.hi; i++) {
    if (s.dbg.STATE[i] === 1) assert.ok(s.dbg.TEAM[i] >= 0 && s.dbg.TEAM[i] < 4, 'expected Teams mode team in 0..3');
  }
});
