// Owns the simulation worker, interpolates its snapshots and feeds the crowd renderer.
import SimWorker from './sim/worker.js?worker&inline';
import { createHost } from './sim/worker.js';
import { CLIP, ESTRIDE, EV, FACTION_MAX, FLAG, MAX_UNITS, T, UNIT_COUNT, UNITS, USTRIDE, colorIdxOf, hpPctOf } from './shared/units.js';
import { FRAMES, looping, rowOf } from './render/crowd.js';

const CORPSES = 3500, BLEND = 0.16;
const emptyStats = (ffa = false) => ({
  ffa,
  count: new Int32Array(FACTION_MAX),
  kills: new Int32Array(FACTION_MAX),
  byType: new Int32Array(FACTION_MAX * UNIT_COUNT),
  undead: new Int32Array(FACTION_MAX),
  killsByType: new Int32Array(FACTION_MAX * UNIT_COUNT),
  fireKills: new Int32Array(FACTION_MAX),
  blastKills: new Int32Array(FACTION_MAX),
  rallies: new Float32Array(FACTION_MAX * 2).fill(NaN),
});
export class Battle {
  constructor(world, crowd, fx, terrain, props, seed) {
    Object.assign(this, { world, crowd, fx, terrain, props }); this.speed = 1; this.paused = false; this.time = 0; this.prev = this.cur = null; this.queue = []; this.flight = false; this.pool = []; this.seq = 0; this.onEvent = () => {}; this.simMs = 0; this.fighting = false; this.ffa = false; this.bloodDirty = false; this.stats = emptyStats(false); this.injuredBig = [];
    const n = MAX_UNITS; this.uid = new Int32Array(n).fill(-1); this.clip = new Int16Array(n); this.rowA = new Float32Array(n); this.rowB = new Float32Array(n); this.bt = new Float32Array(n); this.born = new Float32Array(n); this.char = new Float32Array(n); this.flashV = new Float32Array(n);
    this.cp = new Float32Array(CORPSES * 12); this.cn = 0; this.heat = new Float32Array(32 * 32); this.trampleT = 0;
    const recv = (m) => { this.flight = false; if (m.seq < this.minSeq) { return; } this.simMs += (m.ms - this.simMs) * 0.1; this.queue.push(m); };
    this.minSeq = 0;
    try { const w = new SimWorker(); w.onmessage = (e) => recv(e.data); w.onerror = (e) => { console.warn('worker failed, running inline', e.message); this.inline(recv, seed); }; this.post = (m, t) => w.postMessage(m, t || []); this.mode = 'worker'; } catch { this.inline(recv, seed); }
    this.post({ m: 'init', seed });
  }
  inline(recv, seed) { const h = createHost((m) => queueMicrotask(() => recv(m))); this.post = h; this.mode = 'inline'; this.flight = false; if (seed !== undefined) h({ m: 'init', seed }); }
  cmd(c) {
    this.post({ m: 'cmd', c });
    if (c.c === 'mode') {
      this.ffa = !!c.ffa;
      this.fx.ffa = this.ffa;
      if (this.stats) this.stats.ffa = this.ffa;
    } else if (c.c === 'reset' || c.c === 'clear' || c.c === 'world' || c.c === 'load') {
      if (c.c === 'load' && typeof c.ffa === 'boolean') { this.ffa = c.ffa; this.fx.ffa = this.ffa; }
      this.cn = 0; this.queue.length = 0; this.minSeq = this.seq + 1;
      if (c.c !== 'load') this.fighting = false;
      this.stats = emptyStats(this.ffa); this.world.blood.fill(0); this.bloodDirty = true;
      this.world.restoreLandmarks(); this.injuredBig.length = 0;
      if (c.c !== 'world') {
        this.props.restoreLandmarks?.();
        for (const lm of this.world.landmarks) this.props.setLandmarkState?.(lm.id, 1);
      }
      this.fx.clear(); this.heat.fill(0);
    } else if (c.c === 'fight') { this.fighting = true; }
    this.poke = 2;
  }

  update(dt) {
    this.dt = this.paused ? 0 : Math.min(dt, 0.1) * this.speed; this.time += this.dt;
    if (this.poke && this.queue.length) { this.poke--; this.take(); if (this.time < this.prev.time) this.time = this.prev.time; } // show edits at once, even while paused
    while (this.queue.length && (!this.cur || this.time >= this.cur.time || this.cur.time - this.time > 1)) this.take();
    if (this.cur && this.time > this.cur.time) this.time = this.cur.time;
    const want = this.speed > 3 ? 4 : this.speed > 1.5 ? 2 : 1;
    if (!this.flight && (this.queue.length < 2) && (!this.paused || this.poke)) { this.flight = true; const p = this.pool.pop(); this.post({ m: 'step', n: this.paused ? 1 : want, seq: ++this.seq, U: p?.U, P: p?.P }, p ? [p.U.buffer, p.P.buffer] : []); }
  }
  take() {
    const s = this.queue.shift(); if (this.prev && this.prev !== this.cur) this.pool.push(this.prev); this.prev = this.cur || s; this.cur = s; if (this.prev === s) this.time = s.time; if (this.pool.length > 3) this.pool.length = 3;
    if (this.time > s.time + 0.5 || this.time < s.time - 1) this.time = Math.max(0, s.time - 0.033); this.stats = s; this.fighting = s.fighting; if (typeof s.ffa === 'boolean') { this.ffa = s.ffa; this.fx.ffa = s.ffa; }
    for (let q = 0; q < 1024; q++) this.heat[q] *= 0.93;
    const E = s.E; for (let o = 0; o < E.length; o += ESTRIDE) {
      const t = E[o];
      if (t === EV.CORPSE) {
        const x = E[o + 1], z = E[o + 3], yaw = E[o + 4], g = this.world.ground(x, z), e = 0.85;
        const hx = (this.world.ground(x + e, z) - this.world.ground(x - e, z)) / (2 * e);
        const hz = (this.world.ground(x, z + e) - this.world.ground(x, z - e)) / (2 * e);
        const sy = Math.sin(yaw), cy = Math.cos(yaw);
        const slopePitch = Math.max(-0.65, Math.min(0.65, Math.atan(hx * sy + hz * cy)));
        const slopeRoll = Math.max(-0.65, Math.min(0.65, Math.atan(hx * cy - hz * sy)));
        const look = Math.min(this.cn, 140);
        let near = 0;
        for (let q = 1; q <= look; q++) {
          const pk = ((this.cn - q) % CORPSES) * 12;
          const dx = this.cp[pk] - x, dz = this.cp[pk + 2] - z;
          if (dx * dx + dz * dz < 0.81) near++;
        }
        const stack = near > 0 ? Math.min(0.18, 0.05 + (near - 1) * 0.045) : 0;
        const k = (this.cn++ % CORPSES) * 12;
        for (let i = 0; i < 10; i++) this.cp[k + i] = E[o + 1 + i];
        this.cp[k + 5] = colorIdxOf(E[o + 6], this.ffa);
        this.cp[k + 1] = (g >= 0 ? g : E[o + 2]) + stack;
        this.cp[k + 7] = slopePitch + (near > 0 ? ((near & 1) ? 0.04 : -0.04) : 0);
        this.cp[k + 8] = slopeRoll + (near > 0 ? ((near & 2) ? 0.05 : -0.05) : 0);
        this.cp[k + 10] = Math.random();
        this.cp[k + 11] = this.time;
      } else if (t === EV.TREE) {
        this.world.treeOn[E[o + 1]] = 0; this.props.ignite(E[o + 1]);
      } else if (t === EV.TREE_FALL) {
        const id = E[o + 4];
        this.world.toppleTree(id);
        this.props.topple?.(id, E[o + 5], E[o + 6]);
        this.props.dirty = true;
        this.fx.event(t, E, o);
      } else if (t === EV.LANDMARK) {
        const id = E[o + 4] | 0, hpFrac = E[o + 5];
        const lm = this.world.landmarks[id];
        if (lm) {
          if (hpFrac <= 0) {
            this.world.damageLandmark(id, lm.hp + 1);
            lm.hp = 0;
            lm.destroyed = true;
            for (let k = lm.colStart; k < lm.colStart + lm.colCount; k++) {
              if (this.world.landmarkCols[k]) this.world.landmarkCols[k].active = false;
            }
          } else {
            const targetHp = Math.max(0, hpFrac * lm.maxHp);
            const dmg = Math.max(0, lm.hp - targetHp);
            if (dmg > 0) this.world.damageLandmark(id, dmg);
          }
        }
        this.props.setLandmarkState?.(E[o + 4], E[o + 5]);
        this.fx.event(t, E, o);
      } else {
        this.fx.event(t, E, o);
        if (t === EV.HIT && E[o + 7] === 0 && E[o + 6] > 8) {
          this.world.stampBlood(E[o + 1], E[o + 3], Math.min(2.2, 0.75 + E[o + 6] * 0.014), Math.min(110, 32 + E[o + 6] * 1.1));
          this.bloodDirty = true;
        } else if (t === EV.DEATH && E[o + 6] < 0.5 && E[o + 4] !== T.CATAPULT && E[o + 4] !== T.BALLISTA) {
          const u = UNITS[E[o + 4] | 0] || UNITS[0];
          this.world.stampBlood(E[o + 1], E[o + 3], Math.min(4.2, 1.1 + u.r * 1.15), Math.min(180, 65 + u.r * 45));
          this.bloodDirty = true;
        } else if (t === EV.BLAST && E[o + 5] === 3) {
          this.world.edit({ k: 'crater', x: E[o + 1], z: E[o + 3], r: 11, s: 1 });
          this.terrain.refreshAt(E[o + 1], E[o + 3], 13);
          this.props.dirty = true;
        }
      }
      if (t === EV.HIT || t === EV.DEATH || t === EV.BLAST || t === EV.FIRE || t === EV.LANDMARK) { const a = Math.min(31, Math.max(0, (E[o + 1] + 200) / 12.5 | 0)), b = Math.min(31, Math.max(0, (E[o + 3] + 200) / 12.5 | 0)); this.heat[b * 32 + a] += t === EV.BLAST ? 4 : t === EV.LANDMARK ? 3 : t === EV.FIRE ? 1.5 : 1; }
      this.onEvent(t, E, o);
    }
  }

  draw(camera, realDt) {
    this.injuredBig.length = 0;
    const { crowd, fx, prev, cur } = this; crowd.begin(camera); fx.begin(this.time, camera);
    if (!cur) { crowd.end(); fx.end(realDt); return; }
    const span = cur.time - prev.time, al = span > 1e-5 ? Math.min(1, Math.max(0, (this.time - prev.time) / span)) : 1, U = cur.U, V = prev.U, now = this.time, domes = [], M = this.world.mask; let tr = 0; const doTr = (this.trampleT += this.dt) > 0.22; if (doTr) this.trampleT = 0;
    this.focusUnit = null;
    for (let i = 0, o = 0; i < cur.hi; i++, o += USTRIDE) {
      const t = U[o + 6]; if (t < 0) { this.uid[i] = -1; continue; }
      const id = U[o + 11], f = U[o + 8], same = i < prev.hi && V[o + 11] === id && V[o + 6] >= 0, k = same ? al : 1, clip = U[o + 9]; let x = U[o], y = U[o + 1], z = U[o + 2], yaw = U[o + 3], pitch = U[o + 4], roll = U[o + 5], ct = U[o + 10];
      if (same && k < 1) { const q = 1 - k; x = V[o] * q + x * k; y = V[o + 1] * q + y * k; z = V[o + 2] * q + z * k; let d = yaw - V[o + 3]; if (d > Math.PI) d -= 6.283185; else if (d < -Math.PI) d += 6.283185; yaw = V[o + 3] + d * k; let dp = pitch - V[o + 4]; if (dp > Math.PI) dp -= 6.283185; else if (dp < -Math.PI) dp += 6.283185; pitch = V[o + 4] + dp * k; let dr = roll - V[o + 5]; if (dr > Math.PI) dr -= 6.283185; else if (dr < -Math.PI) dr += 6.283185; roll = V[o + 5] + dr * k; if (V[o + 9] === clip && ct >= V[o + 10]) ct = V[o + 10] * q + ct * k; }
      if (this.uid[i] !== id) { this.uid[i] = id; this.born[i] = now; this.clip[i] = clip; this.bt[i] = -9; this.char[i] = 0; this.flashV[i] = 0; }
      if (this.clip[i] !== clip) { this.rowB[i] = Math.floor(this.rowA[i]); this.clip[i] = clip; this.bt[i] = now; }
      const loop = looping(t, clip), row = rowOf(t, clip) + (loop ? (ct % 1) * FRAMES : Math.min(0.999, ct) * FRAMES); this.rowA[i] = row; const bl = Math.min(1, (now - this.bt[i]) / BLEND);
      if (f & FLAG.BURN) {
        const u = UNITS[t], s = Math.min(2.4, u.r * 1.45 + 0.24);
        this.char[i] = Math.min(1, this.char[i] + this.dt * 0.65);
        if (this.dt > 0) {
          if (Math.random() < 0.24) fx.flame(x, y + u.h * 0.38, z, s, 1.25, 0.56);
          if (Math.random() < 0.22 && fx.n(x, y, z, 1.4) > 0) fx.emit(x + (Math.random() - 0.5) * s * 0.5, y + u.h * 0.65, z + (Math.random() - 0.5) * s * 0.5, (Math.random() - 0.5) * 0.9, 1.4 + Math.random() * 1.6, (Math.random() - 0.5) * 0.9, 1.3 + Math.random() * 1.2, 0.075, 0.07, 0.065, 0, 0.28 * s, 1.15 * s, 0.35);
          if (Math.random() < 0.16 && fx.n(x, y, z, 1.6) > 0) fx.emit(x + (Math.random() - 0.5) * s * 0.6, y + u.h * 0.5, z + (Math.random() - 0.5) * s * 0.6, (Math.random() - 0.5) * 2.2, 2.0 + Math.random() * 2.8, (Math.random() - 0.5) * 2.2, 0.65 + Math.random() * 0.75, 3.8, 1.45, 0.26, 1, 0.05, 0.014, -1.2, 1);
          if (Math.random() < 0.1 && y - 0.6 < this.world.h(x, z)) { const mi = ((z + 256) | 0) * 512 + ((x + 256) | 0), q = mi * 4; if (q >= 0 && q < M.length) { M[q] = Math.min(220, M[q] + 18); tr++; } }
        }
      }
      this.flashV[i] = f & FLAG.HIT ? (UNITS[t].r > 1 ? 0.3 : 0.7) : this.flashV[i] * 0.8; if (f & 256) domes.push(x, y, z);
      if (f & FLAG.WEB && this.dt > 0 && Math.random() < 0.05) fx.emit(x, y + UNITS[t].h * 0.5, z, 0, 0.1, 0, 0.8, 0.8, 0.8, 0.8, 0, UNITS[t].r, UNITS[t].r * 2.4, 0);
      if (!(f & FLAG.DEAD)) {
        const hpPct = hpPctOf(f);
        if (hpPct > 0 && hpPct < 99 && UNITS[t].r >= 1.1) {
          this.injuredBig.push({ x, y, z, t, team: U[o + 7] | 0, hpPct, uid: id });
        }
        if ((t === T.CATAPULT || t === T.BALLISTA) && hpPct > 0 && hpPct < 55 && this.dt > 0) {
          const u = UNITS[t], rnd = Math.random();
          if (rnd < 0.22 && fx.n(x, y, z, 1.4) > 0) {
            const sh = 0.09 + Math.random() * 0.05;
            fx.emit(
              x + (Math.random() - 0.5) * u.r * 0.7, y + u.h * 0.58, z + (Math.random() - 0.5) * u.r * 0.7,
              (Math.random() - 0.5) * 0.85, 1.35 + Math.random() * 1.4, (Math.random() - 0.5) * 0.85,
              1.25 + Math.random() * 1.1, sh, sh * 0.95, sh * 0.9, 0, 0.32, 1.35, 0.4,
            );
          }
          if (rnd < 0.08 && fx.n(x, y, z, 1.6) > 0) {
            fx.emit(
              x + (Math.random() - 0.5) * u.r * 0.6, y + u.h * 0.45, z + (Math.random() - 0.5) * u.r * 0.6,
              (Math.random() - 0.5) * 2.8, 1.8 + Math.random() * 2.6, (Math.random() - 0.5) * 2.8,
              0.45 + Math.random() * 0.5, 4.6, 1.85, 0.35, 1, 0.055, 0.014, -4.5, 1,
            );
          }
        } else if ((t === T.ELEPHANT || t === T.GIANT) && hpPct > 0 && hpPct < 45 && this.dt > 0 && Math.random() < 0.08) {
          fx.dust(x, y, z, 1.1, 2);
        }
      }
      const age = now - this.born[i], sc = age < 0.3 && age >= 0 ? 0.35 + 0.65 * Math.sin(Math.min(1, age / 0.3) * 1.9) / 0.9463 : 1; const seed = (id * 0.61803) % 1;
      crowd.add(t, x, y, z, yaw, row, this.rowB[i], bl < 0 ? 1 : bl, sc * (t === T.LEGION || t === T.ARCHER ? 0.96 + seed * 0.08 : 0.92 + seed * 0.16), pitch, roll, colorIdxOf(U[o + 7], this.ffa), seed, f & 1, this.char[i], this.flashV[i], f & 64 ? 0.8 : f & 1 ? 0.7 : 0, 14, f & FLAG.BUFF ? 1 : 0);
      if (this.follow === id) this.focusUnit = { x, y, z, yaw, t };
      if (doTr && (i + (now * 4 | 0)) % 4 === 0 && t !== T.ANT && y - 0.6 < this.world.h(x, z) && same && Math.abs(U[o] - V[o]) + Math.abs(U[o + 2] - V[o + 2]) > 0.02) { const mi = ((z + 256) | 0) * 512 + ((x + 256) | 0), r = UNITS[t].r > 1 ? 2 : UNITS[t].r > 0.6 ? 1 : 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const q = (mi + b * 512 + a) * 4 + 1; if (q > 0 && q < M.length) M[q] = Math.min(215, M[q] + (r ? 12 : 9)); } tr++; }
    }
    const nC = Math.min(this.cn, CORPSES), C = this.cp; for (let i = 0; i < nC; i++) {
      const o = i * 12, t = C[o + 4], left = this.cn > CORPSES ? ((i - this.cn % CORPSES + CORPSES) % CORPSES) : 999, sink = left < 120 ? (1 - left / 120) * UNITS[t].h : 0;
      crowd.add(t, C[o], C[o + 1] - sink, C[o + 2], C[o + 3], rowOf(t, CLIP.DIE) + FRAMES * 0.999, 0, 1, 1, C[o + 7], C[o + 8], C[o + 5], C[o + 10], C[o + 6], C[o + 9], 0, 1, 4, 0);
      if (C[o + 9] > 0 && this.dt > 0) {
        const smolderAge = now - C[o + 11];
        if (smolderAge >= 0 && smolderAge < 9) {
          const fade = 1 - smolderAge / 9;
          if (Math.random() < 0.09 * fade) fx.flame(C[o], C[o + 1] + 0.2, C[o + 2], Math.min(1.4, UNITS[t].r * 1.1 + 0.15), 1.0, 0.45);
          if (Math.random() < 0.14 * fade && fx.n(C[o], C[o + 1], C[o + 2], 1.1) > 0) fx.emit(C[o] + (Math.random() - 0.5) * 0.35, C[o + 1] + 0.25, C[o + 2] + (Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.45, 0.9 + Math.random() * 1.1, (Math.random() - 0.5) * 0.45, 1.4 + Math.random() * 1.1, 0.08, 0.075, 0.07, 0, 0.22, 0.9, 0.25);
        }
      }
    }
    crowd.end(); fx.missiles(cur.P, cur.pn, Math.max(0, cur.time - this.time), this.dt); fx.setDomes(domes); fx.end(realDt); if (tr) fx.maskDirty = true;
  }
  // nearest living unit to a ground point, for the follow camera
  pick(x, z, R = 30) { let b = -1, bd = R * R; const c = this.cur; if (!c) return -1; for (let i = 0, o = 0; i < c.hi; i++, o += USTRIDE) if (c.U[o + 6] >= 0 && !(c.U[o + 8] & 64)) { const d = (c.U[o] - x) ** 2 + (c.U[o + 2] - z) ** 2 - UNITS[c.U[o + 6]].r * 3; if (d < bd) { bd = d; b = c.U[o + 11]; } } return b; }
  // nearest living unit within maxR + unit radius for hover inspection
  inspectAt(x, z, maxR = 4.5) {
    const c = this.cur;
    if (!c) return null;
    const U = c.U;
    let best = null, bestScore = Infinity;
    for (let i = 0, o = 0; i < c.hi; i++, o += USTRIDE) {
      const t = U[o + 6] | 0;
      if (t < 0 || t >= UNIT_COUNT) continue;
      const flags = U[o + 8] | 0;
      if (flags & FLAG.DEAD) continue;
      const ux = U[o], uy = U[o + 1], uz = U[o + 2];
      const ur = UNITS[t].r;
      const d = Math.hypot(ux - x, uz - z);
      if (d > maxR + ur) continue;
      const score = Math.max(0, d - ur * 0.65);
      if (score < bestScore) {
        bestScore = score;
        best = { uid: U[o + 11], type: t, team: U[o + 7] | 0, x: ux, y: uy, z: uz, hpPct: hpPctOf(flags), flags };
      }
    }
    return best;
  }
  hotspot() { let b = -1, bv = 1.5; for (let i = 0; i < 1024; i++) if (this.heat[i] > bv) { bv = this.heat[i]; b = i; } return b < 0 ? null : { x: (b % 32 + 0.5) * 12.5 - 200, z: ((b / 32 | 0) + 0.5) * 12.5 - 200 }; }
  // Dramatic staging / establishing focal points across deployed armies & bridge for Director mode before combat
  showcase(step = 0) {
    const c = this.cur;
    if (!c) return null;
    // Collect centroids per faction + interesting large hero units (elephants, dragons, giants, cavalry, legions)
    const sx = [0, 0, 0, 0], sz = [0, 0, 0, 0], sn = [0, 0, 0, 0], heroes = [];
    for (let i = 0, o = 0; i < c.hi; i++, o += USTRIDE) {
      const t = c.U[o + 6];
      if (t < 0 || (c.U[o + 8] & 64)) continue;
      const tm = c.U[o + 7] | 0;
      sx[tm] += c.U[o]; sz[tm] += c.U[o + 2]; sn[tm]++;
      if ((t === T.ELEPHANT || t === T.DRAGON || t === T.GIANT || t === T.CAVALRY || t === T.WIZARD || t === T.CATAPULT || t === T.BALLISTA || t === T.BANNER) && heroes.length < 24 && (i % 3 === 0 || t === T.DRAGON || t === T.GIANT || t === T.CATAPULT || t === T.BALLISTA)) {
        heroes.push({ x: c.U[o], z: c.U[o + 2], t });
      }
    }
    const shots = [];
    const b = this.world.bridge;
    if (b) shots.push({ x: b.x, z: b.z + 6, dist: 34, pitch: 0.16, yaw: 0.52 });
    for (let tm = 0; tm < 4; tm++) {
      if (sn[tm] > 0) {
        const cx = sx[tm] / sn[tm], cz = sz[tm] / sn[tm];
        shots.push({ x: cx, z: cz, dist: 24 + (tm % 2) * 8, pitch: 0.14 + (tm % 2) * 0.05, yaw: 0.45 + tm * 1.4 });
      }
    }
    if (heroes.length) {
      const h = heroes[step % heroes.length];
      shots.push({ x: h.x, z: h.z, dist: h.t === T.DRAGON ? 26 : h.t === T.GIANT || h.t === T.ELEPHANT ? 20 : 15, pitch: 0.13, yaw: 0.65 + (step * 0.9) });
    }
    // Grand valley vista framing both armies
    const tot = sn[0] + sn[1] + sn[2] + sn[3];
    if (tot > 0) shots.push({ x: (sx[0] + sx[1] + sx[2] + sx[3]) / tot, z: (sz[0] + sz[1] + sz[2] + sz[3]) / tot, dist: 76, pitch: 0.26, yaw: 0.72 + (step % 3) * 0.4 });
    return shots.length ? shots[step % shots.length] : null;
  }
}
