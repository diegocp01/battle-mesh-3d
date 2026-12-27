// Battle simulation. No rendering code: it runs in a worker, or inline, or under node for tests.
// Everything is structure-of-arrays; neighbour queries go through counting-sort grids and long-range
// navigation through one Dijkstra flow field per faction.
import { World, LIMIT } from '../shared/world.js';
import { UNITS, UNIT_COUNT, FACTION_MAX, T, CLIP, FLAG, EV, PK, ESTRIDE, USTRIDE, PSTRIDE, MAX_UNITS as CAP } from '../shared/units.js';
import { mulberry, clamp, hash2 } from '../shared/noise.js';

const F = () => new Float32Array(CAP), I = () => new Int32Array(CAP), B = () => new Uint8Array(CAP);
const G = 9.81, PI2 = Math.PI * 2, TAU_WRAP = (a) => { while (a > Math.PI) a -= PI2; while (a < -Math.PI) a += PI2; return a; };
// metres travelled per animation loop
const STRIDE_W = [1.5, 1.5, 2.75, 3.9, 0.24, 0.72, 1.0, 1.6, 6.4, 1.1, 4.4, 1.4, 2.9, 2.25, 1.5];
const STRIDE_R = [2.5, 2.5, 5.45, 6.9, 0.32, 0.96, 2.0, 2.85, 8.2, 1.6, 6, 2.4, 3.75, 3.0, 2.5];
const EMPTY = 0, ALIVE = 1, DYING = 2, NO_TEAM = 255, FACTION_MASK = (1 << FACTION_MAX) - 1;
const HUMAN = new Uint8Array(UNIT_COUNT); HUMAN[T.LEGION] = HUMAN[T.ARCHER] = HUMAN[T.ZOMBIE] = HUMAN[T.WIZARD] = HUMAN[T.BANNER] = 1;
const QUAD = new Uint8Array(UNIT_COUNT); QUAD[T.CAVALRY] = QUAD[T.ELEPHANT] = QUAD[T.ANT] = QUAD[T.SPIDER] = QUAD[T.WOLF] = QUAD[T.GORILLA] = QUAD[T.DRAGON] = QUAD[T.CATAPULT] = QUAD[T.BALLISTA] = 1;

export function createSim(seed = 7) {
  const w = new World(seed);
  let rnd = mulberry(99);
  let time = 0, tick = 0, hi = 0, uid = 1, fighting = false, alive = 0, ffa = false, flowCursor = 0;

  const X = F(), Y = F(), Z = F(), VX = F(), VY = F(), VZ = F(), DX = F(), DZ = F(), YAW = F(), PITCH = F(), ROLL = F(), WP = F(), WR = F();
  const TYPE = B(), TEAM = B(), ORIG_TEAM = B(), STATE = B(), UND = B(), AIR = B(), BNC = B(), ACT = B(), DONE = B(), GUARD = B(), BROKE = B(), CLIPN = B(), AMMO = B(), LASTK = B();
  const HP = F(), MHP = F(), CD = F(), CD2 = F(), ACTT = F(), ACTD = F(), PHASE = F(), MOR = F(), FLEET = F(), BURN = F(), VENOM = F(), WEBT = F(), STUN = F(), HITF = F(), ALT = F(), MT = F(), INF = F(), WARD = F(), BUFF = F();
  const TGT = I(), SQ = I(), CLUNG = I(), CLN = I(), UID = I(), STROKE = I(), MODE = B(), INFT = B(), IT = B();
  const HX = F(), HZ = F(), OX = F(), OY = F(), OZ = F(), SX = F(), SZ = F(), BORN = F();
  const free = [];
  let inBlast = false, stepEv = 0;

  // ---- outputs ----
  let ev = new Float32Array(ESTRIDE * 6000), evN = 0;
  const emit = (t, a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0, j = 0) => {
    if (evN >= 5990) return;
    const o = evN++ * ESTRIDE;
    ev[o] = t; ev[o + 1] = a; ev[o + 2] = b; ev[o + 3] = c; ev[o + 4] = d; ev[o + 5] = e; ev[o + 6] = f; ev[o + 7] = g; ev[o + 8] = h; ev[o + 9] = i; ev[o + 10] = j;
  };
  const count = new Int32Array(FACTION_MAX), kills = new Int32Array(FACTION_MAX), byType = new Int32Array(FACTION_MAX * UNIT_COUNT), undead = new Int32Array(FACTION_MAX);
  const killsByType = new Int32Array(FACTION_MAX * UNIT_COUNT), fireKills = new Int32Array(FACTION_MAX), blastKills = new Int32Array(FACTION_MAX);
  const rallies = new Float32Array(FACTION_MAX * 2).fill(NaN);

  // ---- grids ----
  const mkGrid = (cell) => { const n = Math.ceil(400 / cell); return { cell, n, start: new Int32Array(n * n + 1), items: I(), fill: new Int32Array(n * n + 1), key: I() }; };
  const gi = (g, v) => { const k = ((v + 200) / g.cell) | 0; return k < 0 ? 0 : k >= g.n ? g.n - 1 : k; };
  const small = mkGrid(2), big = mkGrid(8), coarse = mkGrid(12.5);
  const mask = new Uint16Array(coarse.n * coarse.n);          // ground-presence bit per faction (up to 15)
  const dens = Array.from({ length: FACTION_MAX }, () => new Float32Array(coarse.n * coarse.n));
  let flyers = [], bigs = [], wards = [];

  function buildGrid(g, pred) {
    const { start, items, fill, key, n } = g;
    start.fill(0);
    for (let i = 0; i < hi; i++) {
      if (STATE[i] !== ALIVE || !pred(i)) { key[i] = -1; continue; }
      const k = gi(g, Z[i]) * n + gi(g, X[i]); key[i] = k; start[k + 1]++;
    }
    for (let k = 0; k < n * n; k++) start[k + 1] += start[k];
    fill.set(start);
    for (let i = 0; i < hi; i++) if (key[i] >= 0) items[fill[key[i]]++] = i;
  }
  const isSmall = (i) => UNITS[TYPE[i]].r < 1 && CLUNG[i] < 0;
  const isBig = (i) => UNITS[TYPE[i]].r >= 1;
  const isGround = (i) => ALT[i] < 3 && CLUNG[i] < 0;

  function grids() {
    buildGrid(small, isSmall); buildGrid(big, isBig); buildGrid(coarse, isGround);
    mask.fill(0); for (const d of dens) d.fill(0);
    flyers = []; bigs = [];
    for (let i = 0; i < hi; i++) if (STATE[i] === ALIVE) {
      const u = UNITS[TYPE[i]];
      if (u.r >= 1) bigs.push(i);
      if (ALT[i] >= 3) { flyers.push(i); continue; }
      const k = gi(coarse, Z[i]) * coarse.n + gi(coarse, X[i]);
      mask[k] |= 1 << TEAM[i]; dens[TEAM[i]][k] += Math.sqrt(u.hp) * 0.1;
    }
  }

  // ---- flow fields ----
  const FG = 128, FC = 400 / FG, cost = new Uint8Array(FG * FG), fields = Array.from({ length: FACTION_MAX }, () => new Int32Array(FG * FG).fill(1e6)), fieldOk = new Uint8Array(FACTION_MAX);
  let costDirty = true;
  function buildCost() {
    costDirty = false;
    const trees = new Uint8Array(FG * FG);
    for (let t = 0; t < w.treeX.length; t++) if (w.treeOn[t]) { const i = ((w.treeX[t] + 200) / FC) | 0, j = ((w.treeZ[t] + 200) / FC) | 0; if (i >= 0 && j >= 0 && i < FG && j < FG) trees[j * FG + i]++; }
    for (let j = 0; j < FG; j++) for (let i = 0; i < FG; i++) {
      const x = (i + 0.5) * FC - 200, z = (j + 0.5) * FC - 200, h = w.h(x, z), s = w.slope(x, z);
      let c = 1;
      if (s > 0.55) c = 2; if (s > 0.85) c = 5; if (s > 1.25) c = 11;
      if (h < -0.7) c = Math.max(c, 4); if (h < -1.5) c = Math.max(c, 7);
      if (trees[j * FG + i] >= 1) c += 1;
      if (w.maskAt(x, z, 2) > 90) c = 13;
      if (w.deck(x, z) > -1e8) c = 1;
      cost[j * FG + i] = c;
    }
    for (let q = 0; q < w.landmarkCols.length; q++) {
      const lc = w.landmarkCols[q];
      if (lc.active === false) continue;
      const rr = lc.r + FC * 0.6;
      const i0 = clamp(((lc.x - rr + 200) / FC) | 0, 0, FG - 1), i1 = clamp(((lc.x + rr + 200) / FC) | 0, 0, FG - 1);
      const j0 = clamp(((lc.z - rr + 200) / FC) | 0, 0, FG - 1), j1 = clamp(((lc.z + rr + 200) / FC) | 0, 0, FG - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const cx = (i + 0.5) * FC - 200, cz = (j + 0.5) * FC - 200;
        if ((cx - lc.x) ** 2 + (cz - lc.z) ** 2 <= rr * rr) cost[j * FG + i] = Math.max(cost[j * FG + i], 12);
      }
    }
  }
  const buckets = Array.from({ length: 128 }, () => new Int32Array(FG * FG)), bn = new Int32Array(128);
  function flow(team) {
    const D = fields[team]; D.fill(1e6); bn.fill(0);
    let pending = 0;
    for (let i = 0; i < hi; i++) if (STATE[i] === ALIVE && TEAM[i] !== team && CLUNG[i] < 0) {
      const a = clamp(((X[i] + 200) / FC) | 0, 0, FG - 1), b = clamp(((Z[i] + 200) / FC) | 0, 0, FG - 1), k = b * FG + a;
      if (D[k] !== 0) { D[k] = 0; buckets[0][bn[0]++] = k; pending++; }
    }
    fieldOk[team] = pending > 0;
    for (let d = 0; pending > 0; d++) {
      const q = d & 127, L = buckets[q];
      for (let s = 0; s < bn[q]; s++) {
        const k = L[s]; pending--;
        if (D[k] !== d) continue;
        const a = k & 127, b = k >> 7;
        for (let n = 0; n < 8; n++) {
          const na = a + (n < 3 ? 1 : n < 6 ? -1 : 0), nb = b + (n === 0 || n === 3 || n === 6 ? 1 : n === 1 || n === 4 || n === 7 ? -1 : 0);
          if (na < 0 || nb < 0 || na >= FG || nb >= FG) continue;
          const m = nb * FG + na, nd = d + cost[m] * (na !== a && nb !== b ? 7 : 5);
          if (nd < D[m]) { D[m] = nd; const nq = nd & 127; if (bn[nq] < FG * FG) { buckets[nq][bn[nq]++] = m; pending++; } }
        }
      }
      bn[q] = 0;
    }
  }
  const fd = { x: 0, z: 0 };
  function flowDir(team, x, z) {
    const D = fields[team], fx = clamp((x + 200) / FC - 0.5, 0, FG - 1.01), fz = clamp((z + 200) / FC - 0.5, 0, FG - 1.01), a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, k = b * FG + a;
    const d0 = D[k], d1 = D[k + 1], d2 = D[k + FG], d3 = D[k + FG + 1];
    let gx = (d0 - d1) * (1 - v) + (d2 - d3) * v, gz = (d0 - d2) * (1 - u) + (d1 - d3) * u;
    const l = Math.hypot(gx, gz);
    if (l < 1e-3) { fd.x = fd.z = 0; return fd; }
    fd.x = gx / l; fd.z = gz / l; return fd;
  }

  // ---- queries ----
  function enemyNear(x, z, team, R, air = false) {
    let best = -1, bd = R * R;
    const { n, start, items, cell } = small, ci = gi(small, x), cj = gi(small, z), kmax = Math.min(5, Math.ceil(R / cell));
    const cc = gi(coarse, z) * coarse.n + gi(coarse, x), foe = ~(1 << team) & FACTION_MASK;
    // cheap reject: any enemy bit in the surrounding coarse cells?
    let any = 0;
    { const a = cc % coarse.n, b = (cc / coarse.n) | 0; for (let q = Math.max(0, b - 1); q <= Math.min(coarse.n - 1, b + 1); q++) for (let p = Math.max(0, a - 1); p <= Math.min(coarse.n - 1, a + 1); p++) any |= mask[q * coarse.n + p]; }
    if (any & foe) {
      for (let k = 0; k <= kmax; k++) {
        if (best >= 0 && bd < ((k - 1) * cell) ** 2) break;
        for (let j = cj - k; j <= cj + k; j++) {
          if (j < 0 || j >= n) continue;
          const edge = j === cj - k || j === cj + k;
          for (let i = ci - k; i <= ci + k; i += edge || k === 0 ? 1 : 2 * k) {
            if (i < 0 || i >= n) continue;
            const c = j * n + i;
            for (let s = start[c]; s < start[c + 1]; s++) {
              const o = items[s]; if (TEAM[o] === team || STATE[o] !== ALIVE) continue;
              const d = (X[o] - x) ** 2 + (Z[o] - z) ** 2; if (d < bd) { bd = d; best = o; }
            }
          }
        }
      }
      const bi = gi(big, x), bj = gi(big, z), bk = Math.min(2, Math.ceil(R / 8));
      for (let j = Math.max(0, bj - bk); j <= Math.min(big.n - 1, bj + bk); j++) for (let i = Math.max(0, bi - bk); i <= Math.min(big.n - 1, bi + bk); i++) {
        const c = j * big.n + i;
        for (let s = big.start[c]; s < big.start[c + 1]; s++) {
          const o = big.items[s]; if (TEAM[o] === team || STATE[o] !== ALIVE || (ALT[o] >= 3 && !air)) continue;
          const d = Math.max(0, Math.hypot(X[o] - x, Z[o] - z) - UNITS[TYPE[o]].r) ** 2; if (d < bd) { bd = d; best = o; }
        }
      }
    }
    if (best < 0 && R > 10) {
      const a = gi(coarse, x), b = gi(coarse, z), ck = Math.ceil(R / 12.5);
      for (let j = Math.max(0, b - ck); j <= Math.min(coarse.n - 1, b + ck); j++) for (let i = Math.max(0, a - ck); i <= Math.min(coarse.n - 1, a + ck); i++) {
        const c = j * coarse.n + i; if (!(mask[c] & foe)) continue;
        const s0 = coarse.start[c], m = coarse.start[c + 1] - s0;
        for (let t = 0; t < 4; t++) {
          const o = coarse.items[s0 + ((rnd() * m) | 0)]; if (TEAM[o] === team || STATE[o] !== ALIVE) continue;
          const d = (X[o] - x) ** 2 + (Z[o] - z) ** 2; if (d < bd) { bd = d; best = o; } break;
        }
      }
    }
    if (air) for (const o of flyers) if (TEAM[o] !== team && STATE[o] === ALIVE) { const d = (X[o] - x) ** 2 + (Z[o] - z) ** 2; if (d < bd * 1.4) { bd = d; best = o; } }
    return best;
  }

  const hits = I();
  function gather(x, z, R, team, foes) { // foes true: other factions, false: same faction, null: all
    let n = 0;
    for (const g of [small, big]) {
      const pad = g === big ? 3 : 0, a0 = gi(g, x - R - pad), a1 = gi(g, x + R + pad), b0 = gi(g, z - R - pad), b1 = gi(g, z + R + pad);
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const c = b * g.n + a; for (let s = g.start[c]; s < g.start[c + 1]; s++) {
        const o = g.items[s]; if (STATE[o] !== ALIVE || (foes !== null && (TEAM[o] !== team) !== foes)) continue;
        const rr = R + UNITS[TYPE[o]].r; if ((X[o] - x) ** 2 + (Z[o] - z) ** 2 < rr * rr) hits[n++] = o;
      } }
    }
    return n;
  }

  // ---- lifecycle ----
  function spawn(type, team, x, z, yaw, stroke, undeadF = 0, origTeam = team) {
    if (alive >= CAP - 200) return -1;
    let i = free.length ? free.pop() : hi < CAP ? hi++ : -1;
    if (i < 0) return -1;
    const u = UNITS[type];
    const effTeam = ffa ? (undeadF ? T.ZOMBIE : type) : clamp(team | 0, 0, 3);
    const baseTeam = origTeam >= 0 && origTeam < 4 ? (origTeam | 0) : (type & 3);
    for (const A of [VX, VY, VZ, DX, DZ, PITCH, ROLL, WP, WR, ACTT, FLEET, BURN, VENOM, WEBT, STUN, HITF, ALT, MT, INF, WARD, BUFF, HX, HZ, CLN, AIR, BNC, ACT, DONE, GUARD, BROKE, MODE, INFT, LASTK]) A[i] = 0;
    X[i] = clamp(x, -LIMIT, LIMIT); Z[i] = clamp(z, -LIMIT, LIMIT); Y[i] = w.ground(X[i], Z[i]); YAW[i] = yaw;
    TYPE[i] = type; TEAM[i] = effTeam; ORIG_TEAM[i] = baseTeam; STATE[i] = ALIVE; UND[i] = undeadF || (type === T.ZOMBIE ? 1 : 0); HP[i] = MHP[i] = u.hp * (0.92 + rnd() * 0.16);
    CD[i] = rnd() * u.cd; CD2[i] = type === T.BANNER ? 0.1 : rnd() * 3; PHASE[i] = rnd() * 10; MOR[i] = u.morale; TGT[i] = -1; SQ[i] = -1; CLUNG[i] = -1; UID[i] = uid++; STROKE[i] = stroke; CLIPN[i] = CLIP.IDLE; AMMO[i] = 1; BORN[i] = time;
    alive++;
    return i;
  }
  function release(i) { STATE[i] = EMPTY; free.push(i); }

  function launchTumble(i, dx, dz, kv, liftV) {
    const u = UNITS[TYPE[i]], fx = Math.sin(YAW[i]), fz = Math.cos(YAW[i]);
    const fwd = dx * fx + dz * fz, lat = dx * fz - dz * fx;
    const sp = clamp((kv * 0.45 + liftV * 0.35) / Math.max(0.75, Math.cbrt(u.mass)), 1.6, 11);
    WP[i] = clamp(fwd * sp + (rnd() - 0.5) * 3.0, -11, 11);
    WR[i] = clamp(-lat * sp + (rnd() - 0.5) * 3.5, -11, 11);
    if (Math.hypot(WP[i], WR[i]) < 2.2) WP[i] += (WP[i] >= 0 ? 1 : -1) * 2.5;
    BNC[i] = 0;
  }

  function kill(i, src) {
    if (STATE[i] !== ALIVE) return;
    const t = TYPE[i], u = UNITS[t];
    STATE[i] = DYING; alive--; ACTT[i] = 0; ACT[i] = 0; HP[i] = 0; GUARD[i] = 0;
    if (CLUNG[i] >= 0) { CLN[CLUNG[i]]--; CLUNG[i] = -1; AIR[i] = 1; VY[i] = 1; launchTumble(i, Math.sin(YAW[i]), Math.cos(YAW[i]), 2, 1.5); }
    if (src >= 0 && TEAM[src] !== TEAM[i]) { kills[TEAM[src]]++; killsByType[TEAM[src] * UNIT_COUNT + TYPE[src]]++; }
    const lk = LASTK[i];
    if (lk === 2 || (BURN[i] > 0 && src < 0)) fireKills[TEAM[i]]++;
    if (lk === 3 || inBlast) blastKills[TEAM[i]]++;
    // infection: bitten victims, or anything finished off by the undead
    if (!UND[i] && (INF[i] > 0 || (src >= 0 && UND[src]))) INFT[i] = 1 + (src >= 0 && UND[src] ? TEAM[src] : IT[i]);
    if (ALT[i] > 1) { AIR[i] = 1; VY[i] = -1; launchTumble(i, Math.sin(YAW[i]), Math.cos(YAW[i]), 4, 2); }
    emit(EV.DEATH, X[i], Y[i], Z[i], t, TEAM[i], UND[i]);
    if (t === T.LEGION || t === T.CAVALRY || t === T.BANNER) {
      const a = YAW[i] + (rnd() - 0.5) * 1.8, sp = 1.6 + rnd() * 2.4;
      emit(EV.DEBRIS, X[i], Y[i] + 0.9, Z[i], VX[i] * 0.5 + Math.sin(a) * sp, 2.2 + rnd() * 2.2, VZ[i] * 0.5 + Math.cos(a) * sp, 0, TEAM[i]);
    } else if (t === T.CATAPULT || t === T.BALLISTA) {
      for (let d = 0; d < 3; d++) {
        const a = rnd() * PI2, sp = 2.5 + rnd() * 3.8;
        emit(EV.DEBRIS, X[i] + Math.sin(a) * 0.6, Y[i] + 1.0, Z[i] + Math.cos(a) * 0.6, Math.sin(a) * sp, 3.2 + rnd() * 3.5, Math.cos(a) * sp, 1, TEAM[i]);
      }
    }
    if (u.r < 1) {
      const n = gather(X[i], Z[i], 5, TEAM[i], false);
      for (let k = 0; k < n; k++) { const o = hits[k]; if (!UND[o]) MOR[o] -= (GUARD[o] ? 1.6 : 3.6); }
    } else { const n = gather(X[i], Z[i], 16, TEAM[i], false); for (let k = 0; k < n; k++) MOR[hits[k]] -= 14; }
  }

  // kind: 0 melee, 1 missile, 2 fire, 3 blunt/area
  function damage(j, amt, src, kind, dx, dz, knock = 0, lift = 0) {
    if (STATE[j] !== ALIVE) return;
    const u = UNITS[TYPE[j]];
    let a = amt * (kind === 2 ? 1 : 1 - u.armor);
    if (kind === 1 && SQ[j] >= 0 && TYPE[j] === T.LEGION && squads[SQ[j]]) squads[SQ[j]].fire = 4;
    let blocked = false;
    if (GUARD[j]) {
      const front = -(dx * Math.sin(YAW[j]) + dz * Math.cos(YAW[j]));
      if (GUARD[j] === 2) { a *= kind === 1 ? 0.1 : kind === 2 ? 0.4 : 0.8; blocked = kind !== 2; }
      else if (front > 0.25) { a *= kind === 1 ? 0.14 : kind === 2 ? 0.7 : 0.6; blocked = kind !== 2; }
      knock *= 0.5; lift *= 0.7;
      if (blocked) emit(EV.HIT, X[j], Y[j] + Math.min(u.h * 0.65, 1.35), Z[j], dx, dz, Math.max(6, a), 1);
    }
    if (UND[j]) { if (kind === 1) a *= 0.4; if (kind === 2) a *= 1.4; }
    LASTK[j] = kind;
    HP[j] -= a; if (a > 3) HITF[j] = 0.14;
    if (kind === 2) { BURN[j] = Math.max(BURN[j], 2.2); }
    else if (!blocked && a > 5) emit(EV.HIT, X[j], Y[j] + Math.min(u.h * 0.6, 3), Z[j], dx, dz, a, HUMAN[TYPE[j]] && !UND[j] && rnd() < 0.3 ? 1 : UND[j] ? 2 : 0);
    MOR[j] -= Math.min(12, a * 60 / u.hp);
    if (src >= 0 && TGT[j] < 0) TGT[j] = src;
    // Directional impact recoil pitch/roll jolt and impulse scaled by 1/sqrt(mass)
    if ((dx || dz) && ALT[j] < 1.5 && !AIR[j]) {
      const invM = 1 / Math.max(0.6, Math.sqrt(u.mass));
      const fx = Math.sin(YAW[j]), fz = Math.cos(YAW[j]);
      const fwd = dx * fx + dz * fz, lat = dx * fz - dz * fx;
      const jolt = clamp((Math.min(a, 80) * 0.0055 + (blocked ? 0.16 : 0.08) + knock * 0.03) * invM, 0.04, 0.55);
      PITCH[j] = clamp(PITCH[j] + fwd * jolt, -0.75, 0.75);
      ROLL[j] = clamp(ROLL[j] - lat * jolt, -0.75, 0.75);
      if (u.mass < 20 && knock <= 0) {
        const pushV = Math.min(2.6, (blocked ? 1.15 : 0.75 + Math.min(a, 50) * 0.018) * invM);
        VX[j] += dx * pushV; VZ[j] += dz * pushV;
      }
    }
    if ((knock > 0 || lift > 0) && u.mass < 20 && ALT[j] < 1) {
      const m = 1 / Math.max(0.6, Math.sqrt(u.mass));
      if (lift * m > 1.4) {
        AIR[j] = 1;
        const kv = Math.min(15, knock * m), lv = Math.min(12, lift * m);
        VX[j] = dx * kv; VZ[j] = dz * kv; VY[j] = lv;
        ACT[j] = 0;
        if (CLUNG[j] >= 0) { CLN[CLUNG[j]]--; CLUNG[j] = -1; }
        launchTumble(j, dx, dz, kv, lv);
      } else {
        VX[j] += dx * knock * m; VZ[j] += dz * knock * m;
        STUN[j] = Math.max(STUN[j], 0.18);
      }
    }
    if (HP[j] <= 0) kill(j, src);
  }

  function blast(x, y, z, R, dmg, src, team, kind, knock, lift, friendly = 0) {
    const n = gather(x, z, R, team, null), list = hits.slice(0, n), crowd = n > 9 && R < 10 ? Math.pow(9 / n, 0.6) : 1; // a packed rank shields itself a little
    const prevBlast = inBlast; inBlast = true;
    for (let k = 0; k < n; k++) {
      const o = list[k]; if (o === src || (ALT[o] > 3 && Math.abs(Y[o] - y) > R + 3)) continue;
      const mul = TEAM[o] === team ? friendly : 1; if (!mul) continue;
      let dx = X[o] - x, dz = Z[o] - z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      const f = 1 - 0.65 * clamp((d - UNITS[TYPE[o]].r) / R, 0, 1);
      damage(o, dmg * f * mul * crowd, src, kind, dx, dz, knock * f, lift * f * (0.7 + rnd() * 0.6));
    }
    inBlast = prevBlast;
    if (kind === 2) burnTrees(x, z, R * 0.8);
  }
  function burnTrees(x, z, r) {
    for (let k = 0; k < 6; k++) { const t = w.treeNear(x, z, r); if (t < 0) return; w.treeOn[t] = 0; burned.push(t); costDirty = true; emit(EV.TREE, t, w.treeX[t], w.treeZ[t]); }
  }
  function toppleTrees(x, z, r, srcX, srcZ, fdx = 0, fdz = 0) {
    for (let k = 0; k < 12; k++) {
      const t = w.treeNear(x, z, r);
      if (t < 0) return;
      w.toppleTree(t);
      burned.push(t);
      costDirty = true;
      const tx = w.treeX[t], tz = w.treeZ[t], ty = w.h(tx, tz);
      let dx = tx - srcX, dz = tz - srcZ;
      const d = Math.hypot(dx, dz);
      if (d > 0.05) { dx /= d; dz /= d; }
      else {
        const fl = Math.hypot(fdx, fdz);
        if (fl > 0.05) { dx = fdx / fl; dz = fdz / fl; }
        else { const a = rnd() * PI2; dx = Math.sin(a); dz = Math.cos(a); }
      }
      emit(EV.TREE_FALL, tx, ty, tz, t, dx, dz, w.treeK[t], w.treeS[t]);
    }
  }
  const LM_KIND = { arch: 0, tower: 1, stones: 2, wall: 3, camp: 4 };
  function damageLandmarks(x, z, r, dmg, srcX = x, srcZ = z) {
    for (let q = 0; q < w.landmarks.length; q++) {
      const lm = w.landmarks[q];
      if (!lm || lm.destroyed) continue;
      if (Math.hypot(lm.x - x, lm.z - z) >= r + lm.radius) continue;
      const frac = w.damageLandmark(lm.id, dmg);
      let dirX = lm.x - srcX, dirZ = lm.z - srcZ;
      const dl = Math.hypot(dirX, dirZ);
      if (dl > 1e-4) { dirX /= dl; dirZ /= dl; }
      else { dirX = Math.sin(lm.yaw); dirZ = Math.cos(lm.yaw); }
      const kindCode = LM_KIND[lm.kind] ?? 0;
      emit(EV.LANDMARK, lm.x, w.h(lm.x, lm.z), lm.z, lm.id, frac, dirX, dirZ, kindCode);
      if (frac <= 0) {
        costDirty = true;
        const n = gather(lm.x, lm.z, lm.radius + 3.5, 0, null), list = hits.slice(0, n);
        for (let k = 0; k < n; k++) {
          const o = list[k];
          if (STATE[o] !== ALIVE || ALT[o] > 2 || UNITS[TYPE[o]].r >= 1) continue;
          let rx = X[o] - lm.x, rz = Z[o] - lm.z;
          const rd = Math.hypot(rx, rz);
          if (rd > 1e-3) { rx /= rd; rz /= rd; }
          else { const a = rnd() * PI2; rx = Math.sin(a); rz = Math.cos(a); }
          const f = 1 - clamp(rd / (lm.radius + 3.5), 0, 0.85);
          damage(o, 18 * f, -1, 3, rx, rz, 5.5 * f, 2.8 * f);
        }
      }
    }
  }
  let burned = [];

  // ---- projectiles ----
  const PCAP = 5000, PX = new Float32Array(PCAP), PY = PX.slice(), PZ = PX.slice(), PVX = PX.slice(), PVY = PX.slice(), PVZ = PX.slice(), PD = PX.slice(), PL = PX.slice(), PKD = new Uint8Array(PCAP), PT = new Uint8Array(PCAP), PP = new Uint8Array(PCAP), PS = new Int32Array(PCAP), PU = new Int32Array(PCAP), PHIT = new Int32Array(PCAP);
  let pn = 0;
  function shoot(kind, i, x, y, z, vx, vy, vz, dmg) {
    if (pn >= PCAP) return;
    const p = pn++; PX[p] = x; PY[p] = y; PZ[p] = z; PVX[p] = vx; PVY[p] = vy; PVZ[p] = vz; PKD[p] = kind; PT[p] = i >= 0 ? TEAM[i] : NO_TEAM; PP[p] = 0; PS[p] = i; PU[p] = i >= 0 ? UID[i] : 0; PHIT[p] = -1; PD[p] = dmg; PL[p] = 0;
    emit(EV.SHOOT, x, y, z, kind, vx, vy, vz);
  }
  const PG = [G, G, G, G, 2.2, 5, 0, 11.5, 3.2];
  function lob(kind, i, j, h0, speed, spread, dmg, side = 0) {
    const s = Math.sin(YAW[i]), c = Math.cos(YAW[i]), x = X[i] + s * 0.4 + c * side, y = Y[i] + h0, z = Z[i] + c * 0.4 - s * side, uj = UNITS[TYPE[j]];
    const d = Math.hypot(X[j] - x, Z[j] - z), t = clamp(d / speed, 0.18, kind === PK.PITCH ? 4.2 : 3.2);
    const lead = AIR[j] ? 0 : 0.85, sp = spread * d;
    const tx = X[j] + VX[j] * t * lead + (rnd() - 0.5) * sp, tz = Z[j] + VZ[j] * t * lead + (rnd() - 0.5) * sp, ty = Y[j] + uj.h * 0.55;
    shoot(kind, i, x, y, z, (tx - x) / t, (ty - y) / t + 0.5 * PG[kind] * t, (tz - z) / t, dmg);
  }
  function lobPos(kind, i, gx, gz, h0, speed, spread, dmg) {
    const s = Math.sin(YAW[i]), c = Math.cos(YAW[i]), x = X[i] + s * 0.4, y = Y[i] + h0, z = Z[i] + c * 0.4;
    const d = Math.hypot(gx - x, gz - z), t = clamp(d / speed, 0.18, kind === PK.PITCH ? 4.2 : 3.2), sp = spread * d;
    const tx = gx + (rnd() - 0.5) * sp, tz = gz + (rnd() - 0.5) * sp, ty = w.ground(tx, tz) + 0.8;
    shoot(kind, i, x, y, z, (tx - x) / t, (ty - y) / t + 0.5 * PG[kind] * t, (tz - z) / t, dmg);
  }
  function stepProjectiles(dt) {
    for (let p = 0; p < pn; p++) {
      const k = PKD[p]; PL[p] += dt; PVY[p] -= PG[k] * dt;
      const ox = PX[p], oz = PZ[p];
      PX[p] += PVX[p] * dt; PY[p] += PVY[p] * dt; PZ[p] += PVZ[p] * dt;
      const x = PX[p], y = PY[p], z = PZ[p], mx = (x + ox) / 2, mz = (z + oz) / 2;
      const sx = x - ox, sz = z - oz, sl2 = sx * sx + sz * sz;
      const src = PS[p] >= 0 && UID[PS[p]] === PU[p] && STATE[PS[p]] === ALIVE ? PS[p] : -1;
      let dead = PL[p] > 9 || Math.abs(x) > 230 || Math.abs(z) > 230;
      const gr = w.ground(x, z);
      if (!dead && k !== PK.METEOR) for (const d of wards) if (TEAM[d] !== PT[p] && (x - X[d]) ** 2 + (y - Y[d]) ** 2 + (z - Z[d]) ** 2 < 49 && PL[p] > 0.15) { dead = true; emit(EV.HIT, x, y, z, 0, 0, 5, 3); break; }
      if (!dead) {
        let hit = -1;
        const pr = k === PK.BOLT_HV ? 0.45 : k >= PK.ROCK ? 0.6 : 0.28;
        if (y < gr + 9.5 && k !== PK.METEOR) {
          const ci = gi(small, mx), cj = gi(small, mz);
          scan: for (let b = Math.max(0, cj - 1); b <= Math.min(small.n - 1, cj + 1); b++) for (let a = Math.max(0, ci - 1); a <= Math.min(small.n - 1, ci + 1); a++) { const c = b * small.n + a; for (let s = small.start[c]; s < small.start[c + 1]; s++) {
            const o = small.items[s]; if (o === PHIT[p] || TEAM[o] === PT[p] || STATE[o] !== ALIVE) continue;
            const u = UNITS[TYPE[o]]; if (y > Y[o] + u.h + 0.25 || y < Y[o] - 0.3) continue;
            const rr = u.r + pr;
            let d2;
            if (k === PK.BOLT_HV && sl2 > 1e-4) {
              const tSeg = clamp(((X[o] - ox) * sx + (Z[o] - oz) * sz) / sl2, 0, 1);
              d2 = (X[o] - (ox + sx * tSeg)) ** 2 + (Z[o] - (oz + sz * tSeg)) ** 2;
            } else d2 = (X[o] - mx) ** 2 + (Z[o] - mz) ** 2;
            if (d2 < rr * rr) { hit = o; break scan; }
          } }
        }
        if (hit < 0 && k !== PK.METEOR) {
          const bi = gi(big, mx), bj = gi(big, mz);
          for (let b = Math.max(0, bj - 1); b <= Math.min(big.n - 1, bj + 1) && hit < 0; b++) for (let a = Math.max(0, bi - 1); a <= Math.min(big.n - 1, bi + 1) && hit < 0; a++) { const c = b * big.n + a; for (let s = big.start[c]; s < big.start[c + 1]; s++) {
            const o = big.items[s]; if (o === PHIT[p] || TEAM[o] === PT[p] || STATE[o] !== ALIVE) continue;
            const u = UNITS[TYPE[o]], rr = u.r + pr + (TYPE[o] === T.DRAGON ? 1.6 : 0);
            if (y < Y[o] + u.h + 0.4 && y > Y[o] - 0.8) {
              let d2;
              if (k === PK.BOLT_HV && sl2 > 1e-4) {
                const tSeg = clamp(((X[o] - ox) * sx + (Z[o] - oz) * sz) / sl2, 0, 1);
                d2 = (X[o] - (ox + sx * tSeg)) ** 2 + (Z[o] - (oz + sz * tSeg)) ** 2;
              } else d2 = (X[o] - mx) ** 2 + (Z[o] - mz) ** 2;
              if (d2 < rr * rr) { hit = o; break; }
            }
          } }
        }
        let hitLm = false;
        if (hit < 0 && y > gr && y < gr + 6.5 && (k === PK.BOLT_HV || k === PK.BOULDER || k === PK.PITCH || k === PK.FIREBALL)) {
          for (let q = 0; q < w.landmarkCols.length; q++) {
            const lc = w.landmarkCols[q];
            if (lc.active === false) continue;
            const rr = lc.r + pr;
            if ((x - lc.x) ** 2 + (z - lc.z) ** 2 < rr * rr) { hitLm = true; break; }
          }
        }
        if (hit >= 0 || y <= gr || hitLm) {
          dead = true;
          const v = Math.hypot(PVX[p], PVZ[p]) || 1, dx = PVX[p] / v, dz = PVZ[p] / v, yy = Math.max(y, gr);
          if (k <= PK.PILUM) {
            if (hit >= 0) damage(hit, PD[p], src, 1, dx, dz, k === PK.PILUM ? 1.5 : 0.5, 0);
            else if (w.h(x, z) > 0) emit(EV.STICK, x, gr, z, PVX[p], PVY[p], PVZ[p], k); else emit(EV.SPLASH, x, 0, z, 0.3);
          } else if (k === PK.ROCK) { if (hit >= 0) damage(hit, PD[p], src, 3, dx, dz, 6, 3); emit(EV.BLAST, x, yy, z, 1, 2); }
          else if (k === PK.BOULDER) { blast(x, yy, z, 3.2, PD[p], src, PT[p], 3, 8, 6); emit(EV.BLAST, x, yy, z, 3.2, 2); toppleTrees(x, z, 3.2, x, z); damageLandmarks(x, z, 4.5, 150, x - dx, z - dz); }
          else if (k === PK.FIREBALL) { blast(x, yy, z, 4.0, PD[p], src, PT[p], 2, 6, 5, 0.15); emit(EV.BLAST, x, yy, z, 4, 0); damageLandmarks(x, z, 4.5, 95, x, z); }
          else if (k === PK.WEB) { if (hit >= 0) { const u = UNITS[TYPE[hit]]; WEBT[hit] = Math.max(WEBT[hit], u.mass > 20 ? 3.5 : 4.5); VX[hit] *= 0.2; VZ[hit] *= 0.2; damage(hit, 3, src, 1, dx, dz); } emit(EV.BLAST, x, yy, z, 1, 4); }
          else if (k === PK.METEOR) { emit(EV.BLAST, x, yy, z, 13, 3); toppleTrees(x, z, 12, x, z); damageLandmarks(x, z, 15, 950, x, z); blast(x, yy, z, 13, 520, -1, NO_TEAM, 2, 15, 13, 1); w.edit({ k: 'crater', x, z, r: 11, s: 1 }); costDirty = true; }
          else if (k === PK.PITCH) { toppleTrees(x, z, 4.5, x, z); damageLandmarks(x, z, 7.5, 220, x, z); blast(x, yy, z, 5.8, PD[p], src, PT[p], 2, 10, 8, 0.18); emit(EV.BLAST, x, yy, z, 5.8, 0); burnTrees(x, z, 5.5); }
          else if (k === PK.BOLT_HV) {
            if (hit >= 0) {
              const uh = UNITS[TYPE[hit]], apMul = (1 - uh.armor * 0.5) / Math.max(0.1, 1 - uh.armor);
              if (uh.r < 1) {
                damage(hit, PD[p] * apMul, src, 1, dx, dz, 9, 3.5);
                PP[p]++; PHIT[p] = hit;
                if (PP[p] < 3 && y > gr) dead = false;
              } else {
                damage(hit, PD[p] * 1.25 * apMul, src, 1, dx, dz, 6, 0);
                STUN[hit] = Math.max(STUN[hit], 0.55);
                if (TYPE[hit] === T.DRAGON && ALT[hit] > 1) { VX[hit] += dx * 3.5; VZ[hit] += dz * 3.5; ALT[hit] = Math.max(1, ALT[hit] - 1.5); }
              }
            } else if (!hitLm && w.h(x, z) > 0) emit(EV.STICK, x, gr, z, PVX[p], PVY[p], PVZ[p], PK.BOLT_HV);
            else if (!hitLm) emit(EV.SPLASH, x, 0, z, 0.5);
            if (dead) damageLandmarks(x, z, 3, 65, x - dx, z - dz);
          }
        }
      }
      if (dead) { pn--; if (p < pn) { PX[p] = PX[pn]; PY[p] = PY[pn]; PZ[p] = PZ[pn]; PVX[p] = PVX[pn]; PVY[p] = PVY[pn]; PVZ[p] = PVZ[pn]; PD[p] = PD[pn]; PL[p] = PL[pn]; PKD[p] = PKD[pn]; PT[p] = PT[pn]; PP[p] = PP[pn]; PS[p] = PS[pn]; PU[p] = PU[pn]; PHIT[p] = PHIT[pn]; p--; } }
    }
  }

  // ---- squads: legionaries dress into ranks and hold a shared line ----
  let squads = [];
  function formSquads(ids) {
    for (const i of ids) {
      if (TYPE[i] !== T.LEGION || UND[i]) continue;
      let s = -1;
      for (let k = squads.length - 1; k >= 0 && k > squads.length - 60; k--) { const q = squads[k]; if (q && q.team === TEAM[i] && q.stroke === STROKE[i] && q.m.length < 72 && Math.hypot(q.x - X[i], q.z - Z[i]) < 9) { s = k; break; } }
      if (s < 0) { squads.push({ team: TEAM[i], stroke: STROKE[i], m: [], x: X[i], z: Z[i], yaw: YAW[i], mode: 0, t: rnd() * 1.4, foe: -1, fire: 0, cols: 8, spd: 0, contact: 0 }); s = squads.length - 1; }
      const q = squads[s]; q.m.push(i); SQ[i] = s; const n = q.m.length; q.x += (X[i] - q.x) / n; q.z += (Z[i] - q.z) / n;
    }
  }
  function dress(q) { // hand out slots so nobody crosses the formation: sort by depth, then by file
    const s = Math.sin(q.yaw), c = Math.cos(q.yaw), m = q.m, n = m.length;
    q.cols = clamp(Math.ceil(Math.sqrt(n * 2.6)), 3, 16);
    const dep = (i) => (X[i] - q.x) * s + (Z[i] - q.z) * c, lat = (i) => (X[i] - q.x) * c - (Z[i] - q.z) * s;
    m.sort((a, b) => dep(b) - dep(a));
    const rows = Math.ceil(n / q.cols);
    for (let r = 0; r < rows; r++) {
      const row = m.slice(r * q.cols, (r + 1) * q.cols).sort((a, b) => lat(a) - lat(b));
      for (let k = 0; k < row.length; k++) { SX[row[k]] = (k - (row.length - 1) / 2) * 0.92; SZ[row[k]] = ((rows - 1) / 2 - r) * 1.15; HX[row[k]] = r; }
    }
  }
  function stepSquads(dt) {
    for (let k = 0; k < squads.length; k++) {
      const q = squads[k]; if (!q) continue;
      q.t -= dt; q.fire = Math.max(0, q.fire - dt);
      if (q.t <= 0) {
        q.t = 1.1 + rnd() * 0.4;
        q.m = q.m.filter((i) => STATE[i] === ALIVE && SQ[i] === k && TEAM[i] === q.team && !UND[i]);
        if (!q.m.length || (fighting && q.m.length < 6)) { for (const i of q.m) { SQ[i] = -1; GUARD[i] = 0; } squads[k] = null; continue; }
        let sx = 0, sz = 0, near = 0; for (const i of q.m) { sx += X[i]; sz += Z[i]; } sx /= q.m.length; sz /= q.m.length;
        const lag = Math.hypot(sx - q.x, sz - q.z); if (lag > 5) { q.x = sx; q.z = sz; }
        for (const i of q.m) if (Math.hypot(X[i] - q.x, Z[i] - q.z) < 9) near++;
        q.coh = near / q.m.length;
        if (fighting) {
          const f = enemyNear(q.x, q.z, q.team, 30); q.foe = f; q.contact = 0;
          for (const i of q.m) if (HX[i] < 1 && CD[i] > 0 && TGT[i] >= 0) q.contact++;
          let air = 1e9; for (const o of flyers) if (TEAM[o] !== q.team) air = Math.min(air, Math.hypot(X[o] - q.x, Z[o] - q.z)); q.air = air;
        }
        dress(q);
      }
      if (!fighting) { q.spd = 0; continue; }
      const f = q.foe >= 0 && STATE[q.foe] === ALIVE ? q.foe : -1, d = f >= 0 ? Math.hypot(X[f] - q.x, Z[f] - q.z) : 1e9;
      const roof = q.fire > 0 || q.air < 34;
      const rx = rallies[q.team * 2], rz = rallies[q.team * 2 + 1], hasRally = !Number.isNaN(rx);
      q.mode = d < 24 ? 2 : roof ? 3 : 1;
      let wx, wz, sp;
      if (d < 18 || (!hasRally && d < 24)) { wx = (X[f] - q.x) / (d || 1); wz = (Z[f] - q.z) / (d || 1); sp = q.contact > 1 ? 0.35 : d < 13 ? 1.2 : 2.0; }
      else if (hasRally) {
        const rdx = rx - q.x, rdz = rz - q.z, rd = Math.hypot(rdx, rdz);
        if (rd > 10) { wx = rdx / rd; wz = rdz / rd; sp = roof ? 1.7 : 2.7; }
        else { q.spd = 0; continue; }
      }
      else { const v = flowDir(q.team, q.x, q.z); wx = v.x; wz = v.z; sp = roof ? 1.7 : 2.7; }
      if (!wx && !wz) continue;
      const dy = TAU_WRAP(Math.atan2(wx, wz) - q.yaw); q.yaw += clamp(dy, -dt * 0.9, dt * 0.9);
      sp *= clamp((q.coh ?? 1) * 1.3 - 0.2, 0.15, 1) * (Math.abs(dy) > 0.8 ? 0.35 : 1);
      const gy = w.ground(q.x, q.z); if (gy < -0.7) sp *= 0.5;
      q.spd = sp; q.x = clamp(q.x + Math.sin(q.yaw) * sp * dt, -LIMIT, LIMIT); q.z = clamp(q.z + Math.cos(q.yaw) * sp * dt, -LIMIT, LIMIT);
    }
    if (tick % 600 === 0 && squads.length > 400) { const map = []; const keep = []; squads.forEach((q, k) => { if (q) { map[k] = keep.length; keep.push(q); } }); for (let i = 0; i < hi; i++) if (SQ[i] >= 0) SQ[i] = map[SQ[i]] ?? -1; squads = keep; }
  }

  // ---- steering helpers ----
  const go = (i, dx, dz, sp) => { const l = Math.hypot(dx, dz); if (l > 1e-4) { DX[i] = dx / l * sp; DZ[i] = dz / l * sp; } else DX[i] = DZ[i] = 0; };
  const stop = (i) => { DX[i] = DZ[i] = 0; };
  const face = (i, dx, dz, rate) => { if (dx || dz) YAW[i] = TAU_WRAP(YAW[i] + clamp(TAU_WRAP(Math.atan2(dx, dz) - YAW[i]), -rate, rate)); };
  function advance(i, sp) { const v = flowDir(TEAM[i], X[i], Z[i]); const j = hash2(UID[i], 3) - 0.5, wob = Math.sin(time * 0.35 + UID[i]) * 0.22 + j * 0.35; go(i, v.x + v.z * wob, v.z - v.x * wob, sp); }
  function chase(i, j, sp) {
    const dx = X[j] - X[i], dz = Z[j] - Z[i], d = Math.hypot(dx, dz);
    if (d < 11 || (d < 26 && w.ground(X[i] + dx * 0.5, Z[i] + dz * 0.5) > -0.9 && w.ground(X[i] + dx * 0.25, Z[i] + dz * 0.25) > -0.9)) go(i, dx, dz, sp);
    else advance(i, sp);
  }
  const begin = (i, act, dur) => { ACT[i] = act; ACTT[i] = 0; ACTD[i] = dur; DONE[i] = 0; };
  const gapTo = (i, j) => Math.hypot(X[j] - X[i], Z[j] - Z[i]) - UNITS[TYPE[i]].r - UNITS[TYPE[j]].r;
  const valid = (i) => { const j = TGT[i]; return j >= 0 && STATE[j] === ALIVE && TEAM[j] !== TEAM[i]; };
  const canAir = (t) => t === T.ARCHER || t === T.WIZARD || t === T.GIANT || t === T.SPIDER || t === T.GORILLA || t === T.DRAGON || t === T.BALLISTA;

  function acquire(i, R) {
    const t = TYPE[i], air = canAir(t) && !UND[i];
    let j = enemyNear(X[i], Z[i], TEAM[i], R, air);
    if (t === T.CAVALRY && !UND[i] && j >= 0) { // look past the front line for soft targets
      const n = Math.min(gather(X[i], Z[i], 26, TEAM[i], true), 160); let bs = 1e9;
      for (let k = 0; k < n; k++) { const o = hits[k], ot = TYPE[o]; const s = Math.hypot(X[o] - X[i], Z[o] - Z[i]) - (ot === T.ARCHER || ot === T.WIZARD ? 14 : 0) + (GUARD[o] ? 10 : 0) + (UNITS[ot].r > 1 ? 9 : 0); if (s < bs) { bs = s; j = o; } }
    }
    TGT[i] = j; return j;
  }

  function pulseBanner(i) {
    if (CD2[i] > 0) return 0;
    CD2[i] = 0.5;
    const n = gather(X[i], Z[i], 14, TEAM[i], false);
    let allies = 0;
    for (let k = 0; k < n; k++) {
      const o = hits[k];
      if (UND[o]) continue;
      BUFF[o] = 1.6;
      MOR[o] = Math.min(UNITS[TYPE[o]].morale, MOR[o] + 18);
      FLEET[o] = 0;
      if (o !== i) allies++;
    }
    return allies;
  }

  // ---- per-unit behaviour ----
  function think(i, dt) {
    const t = TYPE[i], u = UNITS[t], slow = (tick + i) % 12 === 0;
    let j = TGT[i]; if (!valid(i)) j = TGT[i] = -1;
    const rx = rallies[TEAM[i] * 2], rz = rallies[TEAM[i] * 2 + 1], hasRally = !Number.isNaN(rx);
    if (UND[i]) {
      if (hasRally) {
        if (slow || j < 0 && (tick + i) % 7 === 0) j = acquire(i, 30);
        const nearR = Math.min(u.aggro * 0.7, 18);
        if (j < 0 || Math.hypot(X[j] - X[i], Z[j] - Z[i]) >= nearR) {
          const rdx = rx - X[i], rdz = rz - Z[i], rd = Math.hypot(rdx, rdz);
          if (rd > 10) go(i, rdx, rdz, Math.max(1.3, u.speed * 1.1));
          else stop(i);
          return;
        }
      }
      return brainZombie(i, j, u, slow);
    }
    // fear and morale
    if (!u.fearless && slow) {
      const n = bigs.length ? gather(X[i], Z[i], 13, TEAM[i], true) : 0; let f = 0;
      for (let k = Math.max(0, n - 6); k < n; k++) f += UNITS[TYPE[hits[k]]].fear;
      if (f) MOR[i] -= f * 3.2 * (GUARD[i] ? 0.35 : 1) * (t === T.CAVALRY ? 1.4 : 1); else if (j < 0 || gapTo(i, j) > 9) MOR[i] = Math.min(u.morale, MOR[i] + 3);
      if (MOR[i] <= 0 && FLEET[i] <= 0 && BROKE[i] < 2) { BROKE[i]++; FLEET[i] = 4.5 + rnd() * 4; MOR[i] = u.morale * 0.55; if (t === T.ELEPHANT) MODE[i] = 9; }
    }
    if (FLEET[i] > 0) {
      FLEET[i] -= dt; GUARD[i] = 0;
      if (slow || !HX[i] && !HZ[i]) { const e = enemyNear(X[i], Z[i], TEAM[i], 20); const v = flowDir(TEAM[i], X[i], Z[i]); let ax = -v.x, az = -v.z; if (e >= 0) { ax += (X[i] - X[e]) * 0.2; az += (Z[i] - Z[e]) * 0.2; } ax -= X[i] / 150 * (Math.abs(X[i]) > 165 ? 3 : 0.1); az -= Z[i] / 150 * (Math.abs(Z[i]) > 165 ? 3 : 0.1); const l = Math.hypot(ax, az) || 1; HX[i] = ax / l; HZ[i] = az / l; }
      if (MODE[i] === 9) { HX[i] += (rnd() - 0.5) * 0.3; HZ[i] += (rnd() - 0.5) * 0.3; } // amok
      go(i, HX[i], HZ[i], u.run); if (FLEET[i] <= 0) { HX[i] = HZ[i] = 0; if (MODE[i] === 9) MODE[i] = 0; }
      return;
    }
    if (slow || j < 0 && (tick + i) % 5 === 0) j = acquire(i, u.aggro);
    if (hasRally && t !== T.DRAGON && !(t === T.LEGION && SQ[i] >= 0 && squads[SQ[i]])) {
      const nearR = Math.min(u.aggro * 0.7, 18);
      const enemyImmediate = j >= 0 && Math.hypot(X[j] - X[i], Z[j] - Z[i]) < nearR;
      if (!enemyImmediate) {
        if (t === T.BANNER) pulseBanner(i);
        const rdx = rx - X[i], rdz = rz - Z[i], rd = Math.hypot(rdx, rdz);
        if (rd > 10) {
          const jx = (hash2(UID[i], 3) - 0.5) * 0.35;
          go(i, rdx - rdz * jx, rdz + rdx * jx, u.speed * 1.15);
          return;
        }
        // Hold formation within 10 m of the rally flag (ranged units may still fire at foes in range)
        if (j >= 0 && (t === T.ARCHER || t === T.WIZARD || t === T.CATAPULT || t === T.BALLISTA) && Math.hypot(X[j] - X[i], Z[j] - Z[i]) <= u.aggro) {
          BRAINS[t](i, j, u, slow, dt);
          return;
        }
        stop(i);
        if (j >= 0) face(i, X[j] - X[i], Z[j] - Z[i], 0.16);
        else { const v = flowDir(TEAM[i], X[i], Z[i]); if (v.x || v.z) face(i, v.x, v.z, 0.12); }
        return;
      }
    }
    BRAINS[t](i, j, u, slow, dt);
  }

  function melee(i, j, u, sp) {
    if (j < 0) return advance(i, sp ?? u.speed * 1.15);
    const g = gapTo(i, j);
    if (g < u.reach) { stop(i); face(i, X[j] - X[i], Z[j] - Z[i], 0.3); if (CD[i] <= 0) { begin(i, 1, u.cd * 0.72); CD[i] = u.cd * (0.85 + rnd() * 0.3); } }
    else chase(i, j, g < 14 ? u.run : sp ?? u.speed * 1.15);
  }

  function brainZombie(i, j, u, slow) {
    if (slow || j < 0 && (tick + i) % 7 === 0) j = acquire(i, 30);
    const k = TYPE[i] === T.ZOMBIE ? 1 : 0.42;
    const uu = { reach: u.reach, cd: u.cd * (k < 1 ? 1.35 : 1), run: Math.max(2.3, u.run * k), speed: Math.max(1.3, u.speed * k * 1.1) };
    melee(i, j, uu, uu.speed);
  }

  const BRAINS = [];
  BRAINS[T.LEGION] = (i, j, u, slow) => {
    const q = SQ[i] >= 0 ? squads[SQ[i]] : null;
    if (!q) { GUARD[i] = j >= 0 && gapTo(i, j) < 6 ? 1 : 0; return melee(i, j, u); }
    const g = j >= 0 ? gapTo(i, j) : 1e9, row = HX[i];
    const s = Math.sin(q.yaw), c = Math.cos(q.yaw), tx = q.x + SZ[i] * s + SX[i] * c, tz = q.z + SZ[i] * c - SX[i] * s;
    const ex = tx - X[i], ez = tz - Z[i], off = Math.hypot(ex, ez);
    GUARD[i] = q.mode === 3 ? 2 : q.mode === 2 ? (row > 0 && q.fire > 0 ? 2 : 1) : off < 1.5 && q.fire > 0 ? 2 : 0;
    if (g < u.reach + 0.35) { // fight from the line, only stepping a little out of it
      face(i, X[j] - X[i], Z[j] - Z[i], 0.3);
      if (CD[i] <= 0) { begin(i, 1, 0.62); CD[i] = u.cd * (0.85 + rnd() * 0.3); }
      if (off > 1.6) go(i, ex, ez, 1.6); else if (g > u.reach * 0.7) go(i, X[j] - X[i], Z[j] - Z[i], 1.2); else stop(i);
      return;
    }
    if (AMMO[i] && g > 6 && g < 19 && row < 3 && ACT[i] === 0 && rnd() < 0.05) { face(i, X[j] - X[i], Z[j] - Z[i], 1); begin(i, 2, 0.8); AMMO[i] = 0; stop(i); return; }
    if (row === 0 && g < 3.4 && off < 2.6 && q.mode === 2) { go(i, X[j] - X[i], Z[j] - Z[i], 2.4); face(i, X[j] - X[i], Z[j] - Z[i], 0.2); return; }
    const adv = q.spd; go(i, ex, ez, Math.min(u.run, off * 2.2)); if (off < 0.12) stop(i);
    DX[i] += s * adv; DZ[i] += c * adv;
    if (off < 2.2) face(i, s, c, 0.12); else face(i, DX[i], DZ[i], 0.2);
    ROLL[i] = 0; HZ[i] = 1; // facing handled here
  };
  BRAINS[T.ARCHER] = (i, j, u, slow) => {
    if (j < 0) return advance(i, u.speed);
    const dx = X[j] - X[i], dz = Z[j] - Z[i], d = Math.hypot(dx, dz), hb = clamp((Y[i] - Y[j]) * 0.9, -6, 14), range = 58 + hb;
    if (d < 2.1 + UNITS[TYPE[j]].r && ALT[j] < 2) return melee(i, j, u);
    if (d < 11 && ALT[j] < 2 && MT[i] <= 0 && UNITS[TYPE[j]].speed < 5 && MODE[i] < 6) { MT[i] = 1.6; MODE[i]++; }
    if (MT[i] > 0) { MT[i] -= 1 / 30; go(i, -dx, -dz, u.run); return; }
    if (d > range) return ALT[j] > 2 ? (stop(i), 0) : advance(i, u.speed);
    stop(i); face(i, dx, dz, 0.2);
    // loose together: cooldown is aligned to a per-faction drum beat
    const beat = (time + TEAM[i] * 0.7 + ((X[i] + 200) / 30 | 0) * 0.23) % 2.9;
    if (beat < 0.45 && CD2[i] <= 0) { begin(i, 2, 1.0); CD2[i] = 1.6; }
  };
  BRAINS[T.CAVALRY] = (i, j, u) => {
    // 0 seek, 1 charge, 2 ride through, 3 melee
    MT[i] -= 1 / 30;
    if (MODE[i] === 2) { go(i, HX[i], HZ[i], u.run * 0.95); if (MT[i] <= 0) MODE[i] = 0; return; }
    if (j < 0) { MODE[i] = 0; return advance(i, u.speed * 1.25); }
    const g = gapTo(i, j), dx = X[j] - X[i], dz = Z[j] - Z[i];
    if (MODE[i] === 1) {
      const l = Math.hypot(dx, dz) || 1, fx = Math.sin(YAW[i]), fz = Math.cos(YAW[i]);
      if (MT[i] <= 0) MODE[i] = 3;
      go(i, dx, dz, u.run);
      if (g < 1.1 || (fx * dx + fz * dz) / l < 0.1) { HX[i] = fx; HZ[i] = fz; if (Math.hypot(VX[i], VZ[i]) > 5) { MODE[i] = 2; MT[i] = 1.6 + rnd() * 1.4; } else { MODE[i] = 3; MT[i] = 3 + rnd() * 2; } }
      return;
    }
    if (MODE[i] === 3) { if (MT[i] <= 0) { MODE[i] = 2; MT[i] = 1.8; const a = YAW[i] + Math.PI + (rnd() - 0.5); HX[i] = Math.sin(a); HZ[i] = Math.cos(a); return; } return melee(i, j, u, u.run); }
    if (g > 9 && g < 42) { MODE[i] = 1; MT[i] = 5; } else if (g <= 9) { MODE[i] = 3; MT[i] = 2.5; }
    melee(i, j, u, u.speed * 1.3);
  };
  BRAINS[T.ELEPHANT] = (i, j, u) => {
    if (HP[i] < MHP[i] * 0.2 && BROKE[i] < 2) { BROKE[i] = 2; FLEET[i] = 9; MODE[i] = 9; const a = rnd() * 6.28; HX[i] = Math.sin(a); HZ[i] = Math.cos(a); emit(EV.ROAR, X[i], Y[i], Z[i], T.ELEPHANT); return; }
    if (CD2[i] <= 0 && j >= 0) { const d = Math.hypot(X[j] - X[i], Z[j] - Z[i]); if (d > 5 && d < 46) { CD2[i] = 1.4 + rnd(); lob(PK.ARROW, i, j, 4.6, 30, 0.05, 20); } }
    if (j >= 0 && gapTo(i, j) > u.reach && gapTo(i, j) < 34) { chase(i, j, u.run); return; }
    melee(i, j, u, u.speed);
  };
  BRAINS[T.ANT] = (i, j, u) => {
    if (j >= 0) {
      const v = UNITS[TYPE[j]]; const g = gapTo(i, j);
      if (v.cling && g < 0.5 && ALT[j] < 1.5 && !AIR[j] && CLN[j] < Math.min(80, v.cling[2] * v.cling[3] * 14 + 6)) {
        CLUNG[i] = j; CLN[j]++; const side = rnd(), [hw, y0, , hl] = v.cling;
        OX[i] = (side < 0.42 ? -1 : side < 0.84 ? 1 : (rnd() - 0.5) * 1.4) * hw; OY[i] = y0 * rnd(); OZ[i] = side < 0.84 ? (rnd() * 2 - 1) * hl : (rnd() < 0.5 ? -hl : hl); return;
      }
      if (g < u.reach) return melee(i, j, u);
      const s = Math.sin(time * 5 + UID[i] * 1.7) * 0.5; chase(i, j, u.run); const a = DX[i], b = DZ[i]; DX[i] = a - b * s; DZ[i] = b + a * s; return;
    }
    const v = flowDir(TEAM[i], X[i], Z[i]), s = Math.sin(time * 3 + UID[i] * 1.7) * 0.6; go(i, v.x - v.z * s, v.z + v.x * s, u.run * 0.95);
  };
  BRAINS[T.SPIDER] = (i, j, u) => {
    if (j < 0) return advance(i, u.speed * 1.2);
    const g = gapTo(i, j), dx = X[j] - X[i], dz = Z[j] - Z[i];
    if (CD2[i] <= 0 && g > 7 && g < 26 && WEBT[j] <= 0) { face(i, dx, dz, 3); begin(i, 2, 0.7); CD2[i] = 7 + rnd() * 5; stop(i); return; }
    if (ALT[j] > 2) return go(i, dx, dz, u.run);
    if (CD[i] <= 0 && g > 2.6 && g < 9) { // leap
      const d = Math.hypot(dx, dz), t = 0.35 + d * 0.045; face(i, dx, dz, 3); AIR[i] = 2; VX[i] = dx / t + VX[j] * 0.6; VZ[i] = dz / t + VZ[j] * 0.6; VY[i] = (w.ground(X[j], Z[j]) - Y[i]) / t + 0.5 * G * t; CD[i] = 0.15; return;
    }
    melee(i, j, u, u.speed * 1.2);
  };
  BRAINS[T.WOLF] = (i, j, u, slow) => {
    if (j < 0) return advance(i, u.speed * 1.2);
    const g = gapTo(i, j), dx = X[j] - X[i], dz = Z[j] - Z[i];
    MT[i] -= 1 / 30;
    if (g > 11) { MODE[i] = 0; return chase(i, j, u.run); }
    if (slow && MODE[i] === 0) { const n = gather(X[j], Z[j], 9, TEAM[i], false); let p = 0; for (let k = 0; k < n; k++) if (TYPE[hits[k]] === T.WOLF) p++; if (p >= 4 || MT[i] < -3) { MODE[i] = 1; MT[i] = 2.6 + rnd() * 1.5; } }
    if (MODE[i] === 1) { if (MT[i] <= 0) { MODE[i] = 0; MT[i] = 0.4 + rnd(); } return melee(i, j, u, u.run); }
    // circle, each wolf keeping its own bearing so the pack surrounds the prey
    const dir = UID[i] & 1 ? 1 : -1, a = Math.atan2(-dx, -dz) + dir * 0.55, R = 6 + (UID[i] % 5) * 0.5;
    go(i, X[j] + Math.sin(a) * R - X[i], Z[j] + Math.cos(a) * R - Z[i], u.speed * 1.25);
  };
  BRAINS[T.GORILLA] = (i, j, u) => {
    if (j < 0) return advance(i, u.speed * 1.2);
    const g = gapTo(i, j), dx = X[j] - X[i], dz = Z[j] - Z[i];
    if (MODE[i] === 0 && g < 24) { MODE[i] = 1; if (hash2(UID[i], 9) < 0.6) { face(i, dx, dz, 3); begin(i, 3, 1.5); stop(i); return; } }
    if (CD2[i] <= 0 && (ALT[j] > 2 || g > 9) && g < 30) { face(i, dx, dz, 3); begin(i, 4, 0.9); CD2[i] = 5 + rnd() * 5; stop(i); return; }
    if (ALT[j] > 2) { stop(i); return; }
    if (g < 1.6 && CD[i] <= 0) { const n = gather(X[i], Z[i], 3.2, TEAM[i], true); if (n >= 4) { begin(i, 2, 1.05); CD[i] = 1.7; stop(i); return; } }
    melee(i, j, u, u.speed * 1.2);
  };
  BRAINS[T.GIANT] = (i, j, u) => {
    if (j < 0) return advance(i, u.speed);
    const g = gapTo(i, j), dx = X[j] - X[i], dz = Z[j] - Z[i];
    if (CD2[i] <= 0 && g > 14 && g < 62) { face(i, dx, dz, 3); begin(i, 2, 1.7); CD2[i] = 6 + rnd() * 5; stop(i); return; }
    if (ALT[j] > 2 && g > u.reach) return go(i, dx, dz, u.speed);
    melee(i, j, u, u.speed * 1.1);
  };
  BRAINS[T.WIZARD] = (i, j, u, slow) => {
    if (j < 0) return advance(i, u.speed);
    const dx = X[j] - X[i], dz = Z[j] - Z[i], d = Math.hypot(dx, dz) || 1;
    if (MT[i] > 0) MT[i] -= 1 / 30;
    if (d < 6 && ALT[j] < 2 && MT[i] <= 0) { // blink
      MT[i] = 9; emit(EV.BLINK, X[i], Y[i] + 1, Z[i]);
      let best = -1, bx = 0, bz = 0; for (let k = 0; k < 7; k++) { const a = Math.atan2(-dx, -dz) + (rnd() - 0.5) * 2.4, px = clamp(X[i] + Math.sin(a) * 17, -LIMIT, LIMIT), pz = clamp(Z[i] + Math.cos(a) * 17, -LIMIT, LIMIT), e = enemyNear(px, pz, TEAM[i], 14), s = (e < 0 ? 200 : (X[e] - px) ** 2 + (Z[e] - pz) ** 2) - (w.ground(px, pz) < 0 ? 100 : 0); if (s > best) { best = s; bx = px; bz = pz; } }
      if (best > 0) { X[i] = bx; Z[i] = bz; Y[i] = w.ground(bx, bz); UID[i] = uid++; } emit(EV.BLINK, X[i], Y[i] + 1, Z[i]); return;
    }
    if (d > 44) return ALT[j] > 2 ? stop(i) : advance(i, u.speed);
    stop(i); face(i, dx, dz, 0.2);
    if (CD2[i] <= 0) {
      const danger = slow && incoming(X[i], Z[i], TEAM[i]);
      if (danger && WARD[i] <= 0) { WARD[i] = 6; CD2[i] = 1.5; begin(i, 3, 0.8); emit(EV.CAST, X[i], Y[i] + 2, Z[i], 1); return; }
      if (d < 20 && rnd() < 0.5) { begin(i, 4, 0.8); CD2[i] = 4 + rnd() * 1.6; } else { begin(i, 2, 0.95); CD2[i] = 4.6 + rnd() * 2; }
    }
  };
  function incoming(x, z, team) { for (let p = 0; p < pn; p += 3) if (PT[p] !== team && (PX[p] - x) ** 2 + (PZ[p] - z) ** 2 < 500) return true; return false; }

  // Dragons fly their own state machine: 0 cruise, 1 strafe, 2 climb out, 3 landed
  BRAINS[T.DRAGON] = (i, j, u, slow, dt) => {
    MT[i] -= dt;
    if (MODE[i] === 3) {
      if (WEBT[i] <= 0 && MT[i] <= 0 && (j < 0 || HP[i] > MHP[i] * 0.12)) { MODE[i] = 2; MT[i] = 3; AMMO[i] = 3; emit(EV.ROAR, X[i], Y[i], Z[i], T.DRAGON); return; }
      if (j >= 0 && ALT[i] < 0.5) {
        const g = gapTo(i, j);
        if (CD2[i] <= 0 && g < 15 && g > 1) { face(i, X[j] - X[i], Z[j] - Z[i], 0.12); begin(i, 2, 1.8); CD2[i] = 6; stop(i); return; }
      }
      return melee(i, j, u, u.speed);
    }
    if (WEBT[i] > 0) { MODE[i] = 3; MT[i] = 6; return; }
    if (slow || (!HX[i] && !HZ[i])) { // pick the densest enemy cluster, biased to near ones
      if (MODE[i] === 0 || MODE[i] === 2) {
        let bs = 0; const n = coarse.n;
        for (let c = 0; c < n * n; c++) { let e = 0; for (let q = 0; q < FACTION_MAX; q++) if (q !== TEAM[i]) e += dens[q][c]; if (!e) continue; const cx = (c % n + 0.5) * 12.5 - 200, cz = ((c / n | 0) + 0.5) * 12.5 - 200, s = Math.min(e, 14) / (40 + Math.hypot(cx - X[i], cz - Z[i])) * (0.7 + 0.6 * hash2(c, UID[i], tick >> 8)); if (s > bs) { bs = s; HX[i] = cx; HZ[i] = cz; } }
        let fo = -1; for (const o of flyers) if (TEAM[o] !== TEAM[i] && (bs === 0 || Math.hypot(X[o] - X[i], Z[o] - Z[i]) < 45)) fo = o;
        SQ[i] = fo; if (fo >= 0) { HX[i] = X[fo]; HZ[i] = Z[fo]; }
        else if (bs === 0 && !Number.isNaN(rallies[TEAM[i] * 2])) { HX[i] = rallies[TEAM[i] * 2]; HZ[i] = rallies[TEAM[i] * 2 + 1]; }
      }
    }
    const f = SQ[i]; if (f >= 0 && STATE[f] === ALIVE && ALT[f] > 3) { HX[i] = X[f] + VX[f] * 0.5; HZ[i] = Z[f] + VZ[f] * 0.5; const d = Math.hypot(X[f] - X[i], Z[f] - Z[i]); if (d < 24) breathe(i, dt, f); }
    const dx = HX[i] - X[i], dz = HZ[i] - Z[i], d = Math.hypot(dx, dz), want = Math.atan2(dx, dz), da = TAU_WRAP(want - YAW[i]);
    let ta = 19, turn = 0;
    if (MODE[i] === 0) { turn = da; if (d < 34 && Math.abs(da) > 0.7) { MODE[i] = 2; MT[i] = 2.4; } else if (d < 58 && Math.abs(da) < 0.35 && f < 0) { MODE[i] = 1; MT[i] = 5.5; } }
    else if (MODE[i] === 1) { ta = 8.5; turn = d > 14 ? da : 0; if (d < 40) breathe(i, dt, -1); if ((d < 9 || MT[i] <= 0 || Math.abs(da) > 1.6)) { MODE[i] = 2; MT[i] = 1.6 + rnd() * 1.6; AMMO[i]--; if (AMMO[i] <= 0 || AMMO[i] > 5) { MODE[i] = 3; MT[i] = 7 + rnd() * 5; AMMO[i] = 3; } } }
    else { ta = 21; turn = 0.12 * (UID[i] & 1 ? 1 : -1); if (MT[i] <= 0) MODE[i] = 0; }
    if (Math.abs(X[i]) > 178 || Math.abs(Z[i]) > 178) turn = TAU_WRAP(Math.atan2(-X[i], -Z[i]) - YAW[i]);
    const tr = clamp(turn * 1.6, -1.05, 1.05); YAW[i] = TAU_WRAP(YAW[i] + tr * dt); ROLL[i] += (-tr * 0.62 - ROLL[i]) * dt * 2.5;
    const sp = MODE[i] === 1 ? 17 : 15; DX[i] = Math.sin(YAW[i]) * sp; DZ[i] = Math.cos(YAW[i]) * sp;
    const da2 = ta - ALT[i]; ALT[i] += clamp(da2, -9, 7) * dt * 0.9; PITCH[i] += (clamp(da2 * 0.05, -0.35, 0.4) - PITCH[i]) * dt * 2;
  };
  function breathe(i, dt, air) {
    const s = Math.sin(YAW[i]), c = Math.cos(YAW[i]), mx = X[i] + s * 5.2, mz = Z[i] + c * 5.2, my = Y[i] + (ALT[i] > 2 ? 1.6 : 3.2);
    const L = ALT[i] > 2 ? 15 : 12; let tx = X[i] + s * (5 + L), tz = Z[i] + c * (5 + L), ty = w.ground(tx, tz) + 0.4;
    if (air >= 0) { tx = X[air]; ty = Y[air] + 1; tz = Z[air]; }
    MOR[i] = 1; WARD[i] = 0.12; // breathing flag for the animation
    if (tick % 2 === 0) emit(EV.FIRE, mx, my, mz, tx - mx, ty - my, tz - mz);
    if (air >= 0) { damage(air, 150 * dt, i, 2, s, c); return; }
    if (tick % 3) return;
    for (const q of [0.55, 1]) {
      const px = mx + (tx - mx) * q, pz = mz + (tz - mz) * q; if (q < 1 && ALT[i] > 4) continue;
      const n = gather(px, pz, q < 1 ? 2.4 : 4.2, TEAM[i], true), list = hits.slice(0, n);
      for (const o of list) if (ALT[o] < 3) { damage(o, 15 * (UNITS[TYPE[o]].r > 1 ? 2.6 : 1), i, 2, s, c); }
      burnTrees(px, pz, 4); damageLandmarks(px, pz, q < 1 ? 2.4 : 4.2, 22, X[i], Z[i]); if (w.h(px, pz) > 0.1) { w.stampMask(px, pz, 4, 0, 34); }
    }
  }

  BRAINS[T.CATAPULT] = (i, j, u, slow) => {
    if (slow || j < 0) {
      let bs = 0, bestCell = -1;
      const n = coarse.n;
      for (let c = 0; c < n * n; c++) {
        let e = 0; for (let q = 0; q < FACTION_MAX; q++) if (q !== TEAM[i]) e += dens[q][c];
        if (!e) continue;
        const cx = (c % n + 0.5) * 12.5 - 200, cz = ((c / n | 0) + 0.5) * 12.5 - 200;
        const dist = Math.hypot(cx - X[i], cz - Z[i]);
        if (dist > 130) continue;
        const rangeW = dist < 18 ? 0.15 : dist <= 112 ? 1.0 : 0.45;
        const s = (Math.min(e, 18) * rangeW) / (20 + dist * 0.4);
        if (s > bs) { bs = s; bestCell = c; }
      }
      if (bestCell >= 0) {
        const s0 = coarse.start[bestCell], s1 = coarse.start[bestCell + 1];
        for (let k = s0; k < s1; k++) {
          const o = coarse.items[k];
          if (TEAM[o] !== TEAM[i] && STATE[o] === ALIVE) { j = TGT[i] = o; break; }
        }
      }
      if (j < 0) j = TGT[i] = enemyNear(X[i], Z[i], TEAM[i], 130);
    }
    if (j < 0) return advance(i, u.speed);
    const dx = X[j] - X[i], dz = Z[j] - Z[i], d = Math.hypot(dx, dz);
    HX[i] = X[j]; HZ[i] = Z[j];
    if (d < 5 && gapTo(i, j) < u.reach + 0.6) {
      stop(i); face(i, dx, dz, 0.14);
      if (CD[i] <= 0) { begin(i, 1, 1.05); CD[i] = 2.1; }
      return;
    }
    if (d > 112) return advance(i, u.speed);
    if (d < 24) {
      if (d > 18 && CD[i] <= 0) {
        stop(i); face(i, dx, dz, 0.18);
        if (Math.abs(TAU_WRAP(Math.atan2(dx, dz) - YAW[i])) < 0.4) { begin(i, 2, 1.35); CD[i] = u.cd * (0.9 + rnd() * 0.2); }
        return;
      }
      go(i, -dx, -dz, u.speed * 0.85); return;
    }
    stop(i); face(i, dx, dz, 0.18);
    if (CD[i] <= 0 && Math.abs(TAU_WRAP(Math.atan2(dx, dz) - YAW[i])) < 0.4) { begin(i, 2, 1.35); CD[i] = u.cd * (0.9 + rnd() * 0.2); }
  };

  BRAINS[T.BALLISTA] = (i, j, u, slow) => {
    if (slow || j < 0) {
      let best = -1, bs = 1e9;
      for (let k = 0; k < flyers.length; k++) {
        const o = flyers[k]; if (TEAM[o] === TEAM[i] || STATE[o] !== ALIVE) continue;
        const d = Math.hypot(X[o] - X[i], Z[o] - Z[i]); if (d > 115) continue;
        const sc = d - 48; if (sc < bs) { bs = sc; best = o; }
      }
      for (let k = 0; k < bigs.length; k++) {
        const o = bigs[k]; if (TEAM[o] === TEAM[i] || STATE[o] !== ALIVE) continue;
        const d = Math.hypot(X[o] - X[i], Z[o] - Z[i]); if (d > 115) continue;
        const ot = TYPE[o];
        const bonus = ot === T.DRAGON ? 45 : ot === T.ELEPHANT || ot === T.GIANT ? 42 : ot === T.CATAPULT ? 32 : 20;
        const sc = d - bonus; if (sc < bs) { bs = sc; best = o; }
      }
      if (best < 0) {
        best = enemyNear(X[i], Z[i], TEAM[i], 115, true);
        if (best >= 0 && TYPE[best] !== T.CAVALRY) {
          const n = Math.min(gather(X[best], Z[best], 14, TEAM[i], true), 40);
          for (let k = 0; k < n; k++) {
            const o = hits[k];
            if (TYPE[o] === T.CAVALRY && Math.hypot(X[o] - X[i], Z[o] - Z[i]) <= 115) { best = o; break; }
          }
        }
      }
      j = TGT[i] = best;
    }
    if (j < 0) return advance(i, u.speed);
    const dx = X[j] - X[i], dz = Z[j] - Z[i], d = Math.hypot(dx, dz);
    if (d > 105) return ALT[j] > 2 ? (stop(i), face(i, dx, dz, 0.2), 0) : advance(i, u.speed);
    if (d < 14 && ALT[j] < 2) {
      if (d > 4 && CD[i] <= 0) {
        stop(i); face(i, dx, dz, 0.22);
        if (Math.abs(TAU_WRAP(Math.atan2(dx, dz) - YAW[i])) < 0.35) { begin(i, 2, 0.95); CD[i] = u.cd * (0.9 + rnd() * 0.2); }
        return;
      }
      if (d <= 4 && gapTo(i, j) < u.reach + 0.5) {
        stop(i); face(i, dx, dz, 0.2);
        if (CD[i] <= 0) { begin(i, 1, 0.9); CD[i] = 1.6; }
        return;
      }
      go(i, -dx, -dz, u.speed * 0.75); return;
    }
    stop(i); face(i, dx, dz, 0.22);
    if (CD[i] <= 0 && Math.abs(TAU_WRAP(Math.atan2(dx, dz) - YAW[i])) < 0.35) { begin(i, 2, 0.95); CD[i] = u.cd * (0.9 + rnd() * 0.2); }
  };

  BRAINS[T.BANNER] = (i, j, u, slow, dt) => {
    MT[i] -= dt;
    const allies = pulseBanner(i);
    if (MT[i] <= 0 && allies > 0 && (j < 0 || gapTo(i, j) > u.reach + 1.5)) {
      MT[i] = 4.0 + rnd() * 0.8;
      begin(i, 3, 1.15);
      stop(i);
      return;
    }
    melee(i, j, u, u.speed * 1.15);
  };

  // ---- strike frames ----
  function strike(i) {
    const t = TYPE[i], u = UNITS[t], a = ACT[i], s = Math.sin(YAW[i]), c = Math.cos(YAW[i]), j = valid(i) ? TGT[i] : -1, zf = UND[i] && t !== T.ZOMBIE ? 0.7 : 1;
    if (a === 1) {
      if (t === T.ELEPHANT || t === T.GIANT || t === T.DRAGON) {
        const R = t === T.GIANT ? 4.6 : t === T.DRAGON ? 3.6 : 2.6, ax = X[i] + s * (u.r + R * 0.55), az = Z[i] + c * (u.r + R * 0.55), n = gather(ax, az, R, TEAM[i], true), list = hits.slice(0, n);
        for (const o of list) { let dx = X[o] - X[i], dz = Z[o] - Z[i]; const d = Math.hypot(dx, dz) || 1; if (ALT[o] > 11) continue; const bigT = UNITS[TYPE[o]].r > 1;
          if (t === T.GIANT) { const side = UID[i] + tick & 1 ? 1 : -1; dx = dx / d * 0.7 + c * 0.6 * side; dz = dz / d * 0.7 - s * 0.6 * side; } else { dx /= d; dz /= d; }
          damage(o, u.dmg * zf * (bigT ? 2.1 : o === j ? 1.2 : 0.75), i, 3, dx, dz, t === T.GIANT ? 14 : 9.5, bigT ? 0 : (t === T.GIANT ? 8.2 : 6.0) * (0.65 + rnd() * 0.55)); infect(i, o); }
        shake(i, 0.22); emit(EV.SWING, X[i], Y[i], Z[i], t);
        if (t === T.GIANT) { const gA = w.ground(ax, az); emit(EV.BLAST, ax, gA, az, 3.6, 2); toppleTrees(ax, az, 4.2, X[i], Z[i]); damageLandmarks(ax, az, 4.6, 130, X[i], Z[i]); }
        else if (t === T.ELEPHANT) emit(EV.DUST, ax, w.ground(ax, az), az, 2.0);
        return;
      }
      if (j < 0 || gapTo(i, j) > u.reach + 0.9 || Math.abs(Y[j] - Y[i]) > 4 + u.h) { emit(EV.SWING, X[i], Y[i], Z[i], t); return; }
      const dx = X[j] - X[i], dz = Z[j] - Z[i], d = Math.hypot(dx, dz) || 1, flank = t === T.WOLF && dx * Math.sin(YAW[j]) + dz * Math.cos(YAW[j]) > 0 ? 1.6 : 1;
      damage(j, u.dmg * zf * flank * (0.8 + rnd() * 0.4) * (t === T.LEGION && UNITS[TYPE[j]].mass >= 6 ? 1.35 : 1), i, 0, dx / d, dz / d, t === T.GORILLA ? 9 : t === T.CAVALRY ? 3 : 0.8, t === T.GORILLA ? 4.5 : 0);
      if (t === T.SPIDER) VENOM[j] = Math.min(8, VENOM[j] + 3);
      infect(i, j); emit(EV.SWING, X[i], Y[i], Z[i], t); return;
    }
    if (t === T.LEGION && j >= 0) return lob(PK.PILUM, i, j, 1.8, 19, 0.05, 46, 0.3);
    if (t === T.ARCHER && j >= 0) return lob(PK.ARROW, i, j, 1.5, 27, 0.075, 27);
    if (t === T.SPIDER && j >= 0) return lob(PK.WEB, i, j, 0.7, 22, 0.02, 3);
    if (t === T.GIANT && j >= 0) { shake(i, 0.1); return lob(PK.BOULDER, i, j, 9.5, 26, 0.05, 150, 1.5); }
    if (t === T.CATAPULT) {
      if (j >= 0) return lob(PK.PITCH, i, j, 2.4, 30, 0.06, u.dmg);
      if (Math.hypot(HX[i] - X[i], HZ[i] - Z[i]) > 10) return lobPos(PK.PITCH, i, HX[i], HZ[i], 2.4, 30, 0.06, u.dmg);
      return;
    }
    if (t === T.BALLISTA && j >= 0) return lob(PK.BOLT_HV, i, j, 1.45, 58, 0.015, u.dmg);
    if (t === T.BANNER) return;
    if (t === T.DRAGON) return;
    if (t === T.GORILLA) {
      if (a === 4) { if (j >= 0) lob(PK.ROCK, i, j, 2, 24, 0.05, 60, 0.4); return; }
      if (a === 3) { emit(EV.ROAR, X[i], Y[i], Z[i], t); const n = gather(X[i], Z[i], 15, TEAM[i], null); for (let k = 0; k < n; k++) { const o = hits[k]; MOR[o] += TEAM[o] === TEAM[i] ? 12 : -16; } return; }
      const px = X[i] + s * 0.9, pz = Z[i] + c * 0.9; blast(px, Y[i], pz, 3.8, 62, i, TEAM[i], 3, 9.5, 6.8); shake(i, 0.7); emit(EV.BLAST, px, Y[i], pz, 3.4, 2); return;
    }
    if (t === T.WIZARD) {
      if (a === 3) return;
      if (a === 2 && j >= 0) return lob(PK.FIREBALL, i, j, 2.3, 25, 0.04, 54);
      if (a === 4 && j >= 0) { // chain lightning
        let px = X[i] + s * 0.5, py = Y[i] + 2.3, pz = Z[i] + c * 0.5, cur = j; const seen = [];
        for (let k = 0; k < 6 && cur >= 0; k++) {
          const ty = Y[cur] + UNITS[TYPE[cur]].h * 0.6; emit(EV.BOLT, px, py, pz, X[cur], ty, Z[cur]); px = X[cur]; py = ty; pz = Z[cur]; seen.push(cur);
          const n = gather(px, pz, 7, TEAM[i], true); let nx = -1; for (let q = 0; q < n; q++) if (!seen.includes(hits[q]) && hits[q] !== cur) { nx = hits[q]; if (rnd() < 0.4) break; }
          damage(cur, 50 - k * 5, i, 3, s, c, 1.5, 0); STUN[cur] = Math.max(STUN[cur], 0.6); cur = nx;
        }
      }
    }
  }
  function infect(i, o) { if (UND[i] && !UND[o] && STATE[o] === ALIVE) { if (INF[o] <= 0) INF[o] = 26; IT[o] = TEAM[i]; } else if (UND[i] && STATE[o] === DYING) INFT[o] = 1 + TEAM[i]; }
  function shake(i, p) { if (!CLN[i]) return; for (let k = 0; k < hi; k++) if (CLUNG[k] === i && STATE[k] === ALIVE && rnd() < p) { CLUNG[k] = -1; CLN[i]--; AIR[k] = 1; const a = rnd() * 6.28, sx = Math.sin(a), cz = Math.cos(a); VX[k] = sx * 6; VZ[k] = cz * 6; VY[k] = 3 + rnd() * 3; launchTumble(k, sx, cz, 6, VY[k]); HP[k] -= 7; } }

  function clingStep(i, dt) {
    const h = CLUNG[i], v = STATE[h] === ALIVE ? UNITS[TYPE[h]] : null;
    if (!v || !v.cling || TEAM[h] === TEAM[i] || ALT[h] > 6) { CLUNG[i] = -1; if (CLN[h] > 0) CLN[h]--; AIR[i] = 1; VY[i] = 1; VX[i] = (rnd() - 0.5) * 3; VZ[i] = (rnd() - 0.5) * 3; launchTumble(i, VX[i], VZ[i], 2, 1.5); return; }
    const top = v.cling[2]; const up = OY[i] < top;
    if (up) OY[i] = Math.min(top, OY[i] + dt * (0.6 + (UID[i] % 7) * 0.12)); else if (Math.abs(OX[i]) > 0.2) OX[i] *= 1 - dt * 0.5;
    const s = Math.sin(YAW[h]), c = Math.cos(YAW[h]);
    X[i] = X[h] + OX[i] * c + OZ[i] * s; Z[i] = Z[h] - OX[i] * s + OZ[i] * c; Y[i] = Y[h] + OY[i]; ALT[i] = 0;
    YAW[i] = TAU_WRAP(YAW[h] + (OX[i] > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.sin(time * 2 + i) * 0.4); PITCH[i] = up ? 1.35 : 0; PHASE[i] += dt * 3;
    if (CD[i] <= 0) { CD[i] = 0.6 + rnd() * 0.3; damage(h, UNITS[T.ANT].dmg, i, 0, 0, 0); if (UND[i]) infect(i, h); }
    CLIPN[i] = CLIP.WALK;
  }

  // ---- movement ----
  function dominoKnock(i, spd, u) {
    const ci = gi(small, X[i]), cj = gi(small, Z[i]), n = small.n;
    const dirX = VX[i] / spd, dirZ = VZ[i] / spd;
    let hitsDone = 0;
    for (let b = Math.max(0, cj - 1); b <= Math.min(n - 1, cj + 1) && hitsDone < 3; b++) {
      for (let a = Math.max(0, ci - 1); a <= Math.min(n - 1, ci + 1) && hitsDone < 3; a++) {
        const c = b * n + a;
        for (let s = small.start[c]; s < small.start[c + 1] && hitsDone < 3; s++) {
          const o = small.items[s];
          if (o === i || STATE[o] !== ALIVE || AIR[o] || ALT[o] > 2) continue;
          const uo = UNITS[TYPE[o]];
          if (uo.mass > u.mass * 2.5 + 1.5) continue;
          const rr = u.r + uo.r + 0.35, dx = X[o] - X[i], dz = Z[o] - Z[i];
          if (dx * dx + dz * dz >= rr * rr) continue;
          const massRatio = clamp(u.mass / (u.mass + uo.mass), 0.18, 0.72);
          const impV = Math.min(8.5, spd * massRatio * 0.65);
          VX[o] += dirX * impV; VZ[o] += dirZ * impV;
          STUN[o] = Math.max(STUN[o], 0.28);
          const fx = Math.sin(YAW[o]), fz = Math.cos(YAW[o]);
          PITCH[o] = clamp(PITCH[o] + (dirX * fx + dirZ * fz) * 0.38, -0.7, 0.7);
          ROLL[o] = clamp(ROLL[o] - (dirX * fz - dirZ * fx) * 0.38, -0.7, 0.7);
          if (spd > 9.5 && uo.mass < 2 && rnd() < 0.45) {
            AIR[o] = 1; VY[o] = Math.min(5.5, spd * 0.32 * massRatio);
            launchTumble(o, dirX, dirZ, impV, VY[o]);
          }
          if (TEAM[o] !== TEAM[i] && spd > 7.5) damage(o, Math.min(18, spd * massRatio * 1.4), -1, 3, dirX, dirZ, 0, 0);
          VX[i] *= 0.84; VZ[i] *= 0.84;
          hitsDone++;
        }
      }
    }
  }

  function move(i, dt) {
    const t = TYPE[i], u = UNITS[t];
    if (AIR[i]) {
      VY[i] -= G * dt; X[i] = clamp(X[i] + VX[i] * dt, -LIMIT, LIMIT); Z[i] = clamp(Z[i] + VZ[i] * dt, -LIMIT, LIMIT); Y[i] += VY[i] * dt;
      if (AIR[i] === 1) {
        PITCH[i] += WP[i] * dt; ROLL[i] += WR[i] * dt;
        WP[i] *= 0.99; WR[i] *= 0.99;
        const spd = Math.hypot(VX[i], VZ[i]);
        if (spd > 6 && (tick + i) % 2 === 0 && t !== T.ANT && Y[i] < w.ground(X[i], Z[i]) + 2.6) dominoKnock(i, spd, u);
      }
      const g = w.ground(X[i], Z[i]);
      if (Y[i] <= g || (g < 0 && Y[i] < -u.h * 0.5)) {
        const imp = -VY[i]; Y[i] = Math.max(g, -u.h * 0.6); const leap = AIR[i] === 2;
        if (!leap && g >= 0 && imp > 5.8 && BNC[i] < 1 && t !== T.ANT) {
          BNC[i] = 1; VY[i] = imp * 0.28; VX[i] *= 0.62; VZ[i] *= 0.62; WP[i] *= 0.55; WR[i] *= 0.55;
          if (STATE[i] === ALIVE) { damage(i, (imp - 4) * 4, -1, 3, 0, 0); STUN[i] = Math.max(STUN[i], 0.45); }
          emit(EV.DUST, X[i], g, Z[i], Math.max(0.55, u.r * 1.25));
          emit(EV.HIT, X[i], g + 0.35, Z[i], 0, 0, Math.min(35, imp * 3), 0);
          if (u.mass > 40 && imp > 5) { emit(EV.BLAST, X[i], g, Z[i], 5.5, 2); blast(X[i], g, Z[i], 5.5, 65, -1, 9, 3, 9, 5.5, 1); }
          return;
        }
        PITCH[i] = leap ? 0 : TAU_WRAP(PITCH[i]) * 0.35; ROLL[i] = leap ? 0 : TAU_WRAP(ROLL[i]) * 0.35;
        WP[i] = 0; WR[i] = 0; BNC[i] = 0; AIR[i] = 0; ALT[i] = 0;
        VX[i] *= leap ? 0.3 : 0.68; VZ[i] *= leap ? 0.3 : 0.68; VY[i] = 0;
        if (leap) { CD[i] = 0; } else if (STATE[i] === ALIVE) { STUN[i] = Math.max(STUN[i], 0.55); if (imp > 5 && t !== T.ANT) damage(i, (imp - 4) * 5, -1, 3, 0, 0); }
        if (g < 0) emit(EV.SPLASH, X[i], 0, Z[i], Math.min(3, u.r * 2)); else if (imp > 3.8) emit(EV.DUST, X[i], g, Z[i], Math.max(0.5, u.r * 1.1));
        if (u.mass > 40 && imp > 5) { emit(EV.BLAST, X[i], g, Z[i], 5.5, 2); blast(X[i], g, Z[i], 5.5, 65, -1, 9, 3, 9, 5.5, 1); }
      }
      return;
    }
    if (STATE[i] === DYING) {
      VX[i] *= 0.86; VZ[i] *= 0.86;
      X[i] = clamp(X[i] + VX[i] * dt, -LIMIT, LIMIT); Z[i] = clamp(Z[i] + VZ[i] * dt, -LIMIT, LIMIT);
      const g = w.ground(X[i], Z[i]); Y[i] += (Math.max(g, -u.h * 0.7) - Y[i]) * 0.3;
      PITCH[i] *= 0.82; ROLL[i] *= 0.82;
      const v = Math.hypot(VX[i], VZ[i]);
      if (v > 2.2 && g > 0 && t !== T.ANT) {
        if ((tick + i) % 3 === 0) emit(EV.DUST, X[i], g, Z[i], Math.max(0.45, u.r * 0.95));
        if (v > 5.0 && u.mass >= 1 && (tick + i) % 2 === 0) dominoKnock(i, v, u);
      }
      return;
    }
    const flying = t === T.DRAGON && ALT[i] > 0.5 || t === T.DRAGON && !UND[i] && fighting && MODE[i] !== 3;
    let dx = DX[i], dz = DZ[i];
    if (BUFF[i] > 0) { dx *= 1.12; dz *= 1.12; }
    if (STUN[i] > 0 || WEBT[i] > 0 && !(flying)) { const k = STUN[i] > 0 ? 0 : 0.18; dx *= k; dz *= k; }
    const g0 = Y[i] - ALT[i];
    if (!flying && (dx || dz)) {
      const l = Math.hypot(dx, dz), gx = X[i] + dx / l * 1.2, gz = Z[i] + dz / l * 1.2, gr = w.ground(gx, gz);
      let k = 1;
      if (t !== T.SPIDER && t !== T.ANT) { const up = (gr - w.ground(X[i], Z[i])) / 1.2; k /= 1 + Math.max(0, up) * 2 + Math.max(0, up - 0.9) * 4; }
      const deep = -w.ground(X[i], Z[i]) / u.h; if (deep > 0.15) k *= Math.max(0.3, 1 - deep * 1.1);
      if (w.maskAt(X[i], Z[i], 3) > 120) k *= 0.82;
      dx *= k; dz *= k;
    }
    if (!flying && STUN[i] > 0) {
      VX[i] *= 0.86; VZ[i] *= 0.86;
    } else {
      const acc = flying ? 3 : u.mass > 20 ? 2.2 : u.mass > 3 ? 3.2 : 8, f = Math.min(1, acc * dt);
      VX[i] += (dx - VX[i]) * f; VZ[i] += (dz - VZ[i]) * f;
    }
    X[i] += VX[i] * dt; Z[i] += VZ[i] * dt;
    if (t === T.DRAGON && !flying || (t === T.DRAGON && MODE[i] === 3)) {
      const prevAlt = ALT[i];
      ALT[i] = Math.max(0, ALT[i] - dt * (WEBT[i] > 0 ? 11 : 6.5)); ROLL[i] *= 0.93; PITCH[i] *= 0.94;
      if (fighting && prevAlt > 0.15 && ALT[i] <= 0.15) {
        const gL = w.ground(X[i], Z[i]);
        emit(EV.BLAST, X[i], gL, Z[i], 6, 2);
        blast(X[i], gL, Z[i], 6.5, 48, i, TEAM[i], 3, 11, 7.5, 0);
        toppleTrees(X[i], Z[i], 5.5, X[i], Z[i]);
        damageLandmarks(X[i], Z[i], 6.0, 120, X[i], Z[i]);
      }
    }
    const vPre = Math.hypot(VX[i], VZ[i]);
    if (!flying || ALT[i] <= 0.5) { // trunks, boulders, landmarks and physical tree toppling
      const canTopple = fighting && (t === T.GIANT || t === T.ELEPHANT || (t === T.DRAGON && ALT[i] <= 0.5) || (t === T.CAVALRY && !UND[i] && (MODE[i] === 1 || MODE[i] === 2) && vPre > 6.5));
      if (canTopple && vPre > 0.4) toppleTrees(X[i], Z[i], u.r + 0.9, X[i] - VX[i] * 0.25, Z[i] - VZ[i] * 0.25, VX[i], VZ[i]);
      const c = w.cell(X[i], Z[i]), L = w.treeCells[c], R = w.rockCells[c];
      if (u.r < 1.2 && L) for (const q of L) if (w.treeOn[q] && w.treeK[q] !== 3) push(i, w.treeX[q], w.treeZ[q], 0.35 * w.treeS[q] + u.r);
      if (R) for (const q of R) if (w.rockOn[q] && w.rockS[q] > 0.8) push(i, w.rockX[q], w.rockZ[q], w.rockS[q] * 0.75 + u.r * 0.7);
      const isTitan = fighting && (t === T.GIANT || t === T.ELEPHANT || (t === T.DRAGON && ALT[i] <= 0.5));
      let rammed = false;
      for (let q = 0; q < w.landmarkCols.length; q++) {
        const lc = w.landmarkCols[q];
        if (lc.active === false) continue;
        const rr = lc.r + u.r, ldx = X[i] - lc.x, ldz = Z[i] - lc.z;
        if (ldx * ldx + ldz * ldz < rr * rr) {
          push(i, lc.x, lc.z, rr);
          if (isTitan && !rammed && vPre > 2.0 && (tick + i) % 8 === 0) {
            rammed = true;
            damageLandmarks(lc.x, lc.z, lc.r + 1.0, 85, X[i], Z[i]);
          }
        }
      }
      const b = w.bridge; if (b && Math.abs(Z[i] - b.z) < b.half - 2 && w.deck(X[i], Z[i]) > -1e8) X[i] = clamp(X[i], b.x - b.w + u.r * 0.6 + 0.3, b.x + b.w - u.r * 0.6 - 0.3);
    }
    X[i] = clamp(X[i], -LIMIT, LIMIT); Z[i] = clamp(Z[i], -LIMIT, LIMIT);
    const g = w.ground(X[i], Z[i]), base = Math.max(g, -u.h * (t === T.GIANT ? 0.45 : 0.62));
    const smoothY = ALT[i] > 2 ? 0.06 : 0.5; Y[i] = ALT[i] + g0 + (base - g0) * smoothY; if (ALT[i] < 0.1 && Y[i] < base - 0.15) Y[i] = base - 0.15;
    const v = Math.hypot(VX[i], VZ[i]);
    if (!flying && v > 0.35 && ACT[i] === 0 && !(t === T.LEGION && SQ[i] >= 0 && FLEET[i] <= 0)) face(i, VX[i], VZ[i], dt * (u.mass > 20 ? 2.2 : 7));
    if (!flying && ALT[i] < 0.5) {
      if (QUAD[t]) {
        if (tick + i & 1) { const s = Math.sin(YAW[i]), c = Math.cos(YAW[i]), L = u.r * 1.1 + 0.2, a = Math.atan((w.ground(X[i] + s * L, Z[i] + c * L) - w.ground(X[i] - s * L, Z[i] - c * L)) / (2 * L)); PITCH[i] += (clamp(a, -0.8, 0.8) - PITCH[i]) * 0.25; }
        ROLL[i] *= 0.82;
      } else {
        PITCH[i] *= 0.82; ROLL[i] *= 0.82;
      }
      if (STUN[i] > 0 && v > 2.2 && g > 0 && t !== T.ANT) {
        if ((tick + i) % 3 === 0) emit(EV.DUST, X[i], g, Z[i], Math.max(0.45, u.r * 0.95));
        if (v > 5.2 && u.mass >= 1 && (tick + i) % 2 === 0) dominoKnock(i, v, u);
      }
    }
    if (g < -0.25 && v > 1.5 && rnd() < 0.05 * Math.min(1, u.r)) emit(EV.SPLASH, X[i], 0, Z[i], u.r);
    if (u.mass > 20 && v > 2.5 && ALT[i] < 0.5 && (tick + i) % 9 === 0 && g > 0) emit(EV.DUST, X[i], g, Z[i], u.r);
    if (t === T.CAVALRY && v > 8 && rnd() < 0.05 && g > 0) emit(EV.DUST, X[i], g, Z[i], 0.7);
    if (stepEv < 28) {
      if (t === T.CAVALRY && v > 7 && ALT[i] < 0.5 && (tick + i * 7) % 14 === 0) { stepEv++; emit(EV.STEP, X[i], g, Z[i], t, v); }
      else if ((t === T.ELEPHANT || t === T.GIANT) && v > 2.2 && ALT[i] < 0.5 && (tick + i * 7) % 18 === 0) { stepEv++; emit(EV.STEP, X[i], g, Z[i], t, v); }
      else if (t === T.DRAGON && ALT[i] > 2 && (tick + i * 7) % 24 === 0) { stepEv++; emit(EV.STEP, X[i], Y[i], Z[i], t, ALT[i]); }
    }
    if (w.maskAt(X[i], Z[i], 2) > 110 && ALT[i] < 1 && w.deck(X[i], Z[i]) < -1e8) { BURN[i] = 1.5; HP[i] -= (18 + u.hp * 0.06) * dt; if (HP[i] <= 0) { LASTK[i] = 2; kill(i, -1); } }
  }
  function push(i, x, z, r) { const dx = X[i] - x, dz = Z[i] - z, d2 = dx * dx + dz * dz; if (d2 < r * r) { const d = Math.sqrt(d2) || 0.01, k = (r - d) / d; X[i] += dx * k; Z[i] += dz * k; const s = UID[i] & 1 ? 0.03 : -0.03; X[i] += dz * s; Z[i] -= dx * s; } }

  function separate(i) {
    const u = UNITS[TYPE[i]], n = small.n, ci = gi(small, X[i]), cj = gi(small, Z[i]), ri = u.r, x = X[i], z = Z[i];
    const charging = TYPE[i] === T.CAVALRY && !UND[i] && (MODE[i] === 1 || MODE[i] === 2) && fighting; let v = charging ? Math.hypot(VX[i], VZ[i]) : 0;
    let px = 0, pz = 0;
    for (let b = cj > 0 ? cj - 1 : 0; b <= cj + 1 && b < n; b++) for (let a = ci > 0 ? ci - 1 : 0; a <= ci + 1 && a < n; a++) {
      const c = b * n + a, e = small.start[c + 1];
      for (let s = small.start[c]; s < e; s++) {
        const o = small.items[s]; if (o === i) continue;
        const ro = UNITS[TYPE[o]].r, rr = (ri + ro) * 1.12, dx = x - X[o], dz = z - Z[o], d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr || STATE[o] !== ALIVE || AIR[o]) continue;
        const d = Math.sqrt(d2) || 0.01, mo = UNITS[TYPE[o]].mass, k = (rr - d) / d * 0.5 * Math.min(1, 1.6 * mo / (u.mass + mo));
        px += (d2 < 1e-6 ? (i & 1 ? 0.1 : -0.1) : dx) * k; pz += (d2 < 1e-6 ? (i & 2 ? 0.1 : -0.1) : dz) * k;
        if (charging && v > 6.5 && TEAM[o] !== TEAM[i] && STUN[o] <= 0.05) {
          const l = Math.hypot(VX[i], VZ[i]) || 1, brace = GUARD[o] === 1 && -(VX[i] * Math.sin(YAW[o]) + VZ[i] * Math.cos(YAW[o])) / l > 0.3;
          const ke = clamp(u.mass * v / 55, 0.7, 1.55);
          damage(o, 82 * v / 12, i, 3, VX[i] / l, VZ[i] / l, v * 0.62 * Math.sqrt(ke), brace ? 0 : 2.8 + v * 0.22); STUN[o] = Math.max(STUN[o], 0.5);
          if (v > 8 && rnd() < 0.45) { emit(EV.HIT, X[o], Y[o] + 1.1, Z[o], VX[i] / l, VZ[i] / l, 24, 1); emit(EV.DUST, X[o], w.ground(X[o], Z[o]), Z[o], 0.85); }
          const slow = brace ? 0.45 : 0.955; VX[i] *= slow; VZ[i] *= slow; v *= slow; if (brace) damage(i, 40, o, 0, -VX[i] / l, -VZ[i] / l);
          if (STATE[i] !== ALIVE) return;
        }
      }
    }
    const l = Math.hypot(px, pz); if (l > 0.35) { px *= 0.35 / l; pz *= 0.35 / l; }
    X[i] += px; Z[i] += pz;
  }
  function bigPush() {
    for (const i of bigs) {
      if (STATE[i] !== ALIVE || ALT[i] > 2.5) continue;
      const u = UNITS[TYPE[i]], v = Math.hypot(VX[i], VZ[i]), n = gather(X[i], Z[i], u.r * 0.92, 0, null), list = hits.slice(0, n), amok = MODE[i] === 9 && FLEET[i] > 0;
      for (const o of list) {
        if (o === i || ALT[o] > 2.5 || AIR[o]) continue;
        let dx = X[o] - X[i], dz = Z[o] - Z[i]; const d = Math.hypot(dx, dz) || 0.01; dx /= d; dz /= d; const v2 = UNITS[TYPE[o]], ov = u.r + v2.r - d; if (ov <= 0) continue;
        const k = v2.r >= 1 ? 0.25 : 0.6; X[o] += dx * ov * k; Z[o] += dz * ov * k;
        if (fighting && v > 1.6 && v2.r < 1 && TYPE[i] !== T.CATAPULT && TYPE[i] !== T.BALLISTA && (TEAM[o] !== TEAM[i] || amok) && STUN[o] <= 0.05 && dx * VX[i] + dz * VZ[i] > 0) { // kinetic trample
          const el = TYPE[i] === T.ELEPHANT ? 1 : 0.8, ke = clamp(Math.sqrt(u.mass / 60) * (0.65 + v * 0.12), 0.7, 1.9);
          damage(o, (24 + v * 11) * el, i, 3, dx, dz, (3.5 + v * 0.75) * ke, (1.6 + v * 0.78) * ke * (0.6 + rnd() * 0.6));
          STUN[o] = Math.max(STUN[o], 0.6); VX[i] *= 0.975; VZ[i] *= 0.975;
          if (rnd() < 0.35) { emit(EV.DUST, X[o], w.ground(X[o], Z[o]), Z[o], Math.max(0.7, u.r * 0.65)); emit(EV.HIT, X[o], Y[o] + 0.8, Z[o], dx, dz, 22, 1); }
        }
      }
    }
  }

  // ---- animation choice ----
  function animate(i, dt) {
    const t = TYPE[i], v = Math.hypot(VX[i], VZ[i]), u = UNITS[t];
    let c;
    if (ACT[i]) { CLIPN[i] = ACT[i] === 1 ? CLIP.ATTACK : ACT[i] === 3 ? CLIP.TAUNT : ACT[i] === 4 && t === T.GORILLA ? CLIP.RISE : CLIP.SPECIAL; return; }
    if (AIR[i]) { c = CLIP.AIR; PHASE[i] += dt * 1.2; }
    else if (ALT[i] > 0.6) { c = CLIP.FLY; PHASE[i] += dt * (PITCH[i] > 0.05 ? 1.1 : MODE[i] === 1 ? 0.5 : 0.72); }
    else if (t === T.LEGION && GUARD[i]) { c = GUARD[i] === 2 ? CLIP.ROOF : CLIP.GUARD; PHASE[i] += v * dt / 1.2; }
    else if (v < 0.3) { c = CLIP.IDLE; PHASE[i] += dt * 0.33; }
    else if (v < Math.max(u.speed * 1.22, UND[i] ? 2 : 0)) { c = CLIP.WALK; PHASE[i] += v * dt / STRIDE_W[t]; }
    else { c = CLIP.RUN; PHASE[i] += v * dt / STRIDE_R[t]; }
    if (PHASE[i] > 4000) PHASE[i] -= 4000;
    CLIPN[i] = c;
  }

  // ---- main step ----
  function step(dt = 1 / 30) {
    time += dt; tick++; stepEv = 0;
    if (costDirty && tick % 6 === 0) buildCost();
    grids();
    if (fighting && tick % 4 === 0) {
      for (let k = 0; k < FACTION_MAX; k++) {
        const tm = (flowCursor++) % FACTION_MAX;
        if (count[tm] > 0) { flow(tm); break; }
      }
    }
    wards = []; for (let i = 0; i < hi; i++) if (STATE[i] === ALIVE && TYPE[i] === T.WIZARD && WARD[i] > 0) wards.push(i);
    stepSquads(dt);
    for (let i = 0; i < hi; i++) {
      const st = STATE[i]; if (st === EMPTY) continue;
      const t = TYPE[i], u = UNITS[t];
      if (st === DYING) { move(i, dt); if (!AIR[i] || ACTT[i] < 0.3) ACTT[i] += dt / u.dieT; if (HITF[i] > 0) HITF[i] -= dt; if (ACTT[i] >= 1 && !AIR[i]) settle(i, dt); continue; }
      const buffed = BUFF[i] > 0;
      if (buffed) BUFF[i] = Math.max(0, BUFF[i] - dt);
      if (CD[i] > 0) CD[i] -= dt * (buffed ? 1.22 : 1);
      if (CD2[i] > 0) CD2[i] -= dt * (buffed && t !== T.BANNER ? 1.22 : 1);
      if (STUN[i] > 0) STUN[i] -= dt; if (HITF[i] > 0) HITF[i] -= dt; if (WARD[i] > 0) WARD[i] -= dt; if (WEBT[i] > 0) WEBT[i] -= dt;
      if (BURN[i] > 0) {
        BURN[i] -= dt;
        if (w.h(X[i], Z[i]) < -0.5 && ALT[i] < 1) BURN[i] = 0;
        else {
          if (!u.fearless && !UND[i]) MOR[i] -= dt * 11;
          if (rnd() < dt * 0.85) {
            const n = gather(X[i], Z[i], u.r + 0.9, TEAM[i], null);
            for (let k = 0; k < n && k < 6; k++) {
              const o = hits[k];
              if (o !== i && TYPE[o] !== T.DRAGON && BURN[o] < 1.6 && ALT[o] < 2) BURN[o] = Math.max(BURN[o], 1.8 + rnd() * 1.2);
            }
          }
          if (ALT[i] < 1.5 && rnd() < dt * 0.45) {
            burnTrees(X[i], Z[i], 2.2);
            if (w.h(X[i], Z[i]) > 0.1) w.stampMask(X[i], Z[i], Math.max(1.1, u.r * 1.5), 0, 18);
          }
          if (t !== T.DRAGON) HP[i] -= dt * (9 + u.hp * 0.012);
          if (HP[i] <= 0) { LASTK[i] = 2; kill(i, -1); continue; }
        }
      }
      if (VENOM[i] > 0) { VENOM[i] -= dt; HP[i] -= dt * 9; if (HP[i] <= 0) { LASTK[i] = 0; kill(i, -1); continue; } }
      if (INF[i] > 0) { INF[i] -= dt; if (INF[i] <= 0) { INF[i] = 0.01; LASTK[i] = 0; kill(i, -1); continue; } }
      if (CLUNG[i] >= 0) { clingStep(i, dt); continue; }
      if (AIR[i]) { move(i, dt); animate(i, dt); continue; }
      if (ACT[i]) {
        ACTT[i] += dt / ACTD[i]; stop(i); const hitAt = TYPE[i] === T.ARCHER && ACT[i] === 2 ? 0.7 : 0.48;
        if (t === T.DRAGON && ACT[i] === 2 && ACTT[i] > 0.25 && ACTT[i] < 0.9) { if (valid(i)) face(i, X[TGT[i]] - X[i], Z[TGT[i]] - Z[i], 0.03); breathe(i, dt, -1); }
        if (!DONE[i] && ACTT[i] >= hitAt) { DONE[i] = 1; strike(i); if (STATE[i] !== ALIVE) continue; }
        if (ACTT[i] >= 1) ACT[i] = 0;
      } else if (fighting && STUN[i] <= 0) think(i, dt);
      else if (!fighting && t === T.LEGION && SQ[i] >= 0 && squads[SQ[i]]) { const q = squads[SQ[i]], s = Math.sin(q.yaw), c = Math.cos(q.yaw), ex = q.x + SZ[i] * s + SX[i] * c - X[i], ez = q.z + SZ[i] * c - SX[i] * s - Z[i], off = Math.hypot(ex, ez); if (off > 0.15) { go(i, ex, ez, Math.min(3, off * 2)); face(i, off > 1 ? ex : s, off > 1 ? ez : c, 0.15); } else { stop(i); face(i, s, c, 0.1); } }
      else stop(i);
      if (STATE[i] !== ALIVE) continue;
      if (u.r < 1 && ((tick + i) & 1 || hi < 4000)) separate(i);
      if (STATE[i] !== ALIVE) continue;
      move(i, dt);
      if (STATE[i] === ALIVE) animate(i, dt);
    }
    bigPush();
    stepProjectiles(dt);
    if (tick % 3 === 0) tally();
  }

  function settle(i, dt) {
    if (INFT[i]) { // rise as undead, same body, new allegiance
      if (ACTT[i] < 1.4 + (UID[i] % 9) * 0.12) { ACTT[i] += dt * 0.6; return; }
      const team = INFT[i] - 1, t = TYPE[i], u = UNITS[t]; STATE[i] = ALIVE; alive++; UND[i] = 1; TEAM[i] = team; SQ[i] = -1; TGT[i] = -1; CLUNG[i] = -1; CLN[i] = 0; INFT[i] = 0; INF[i] = 0; BURN[i] = VENOM[i] = WEBT[i] = STUN[i] = FLEET[i] = ALT[i] = GUARD[i] = MODE[i] = HX[i] = HZ[i] = PITCH[i] = ROLL[i] = WP[i] = WR[i] = BNC[i] = WARD[i] = BUFF[i] = LASTK[i] = 0;
      HP[i] = MHP[i] = u.hp * (u.hp > 1000 ? 0.4 : 0.75); begin(i, 5, 1.4); DONE[i] = 1; UID[i] = uid++; emit(EV.RISE, X[i], Y[i], Z[i], t, team); return;
    }
    emit(EV.CORPSE, X[i], Y[i], Z[i], YAW[i], TYPE[i], TEAM[i], UND[i], PITCH[i], ROLL[i], BURN[i] > 0 ? 1 : 0); release(i);
  }

  function tally() {
    count.fill(0); byType.fill(0); undead.fill(0);
    for (let i = 0; i < hi; i++) if (STATE[i] === ALIVE) { const t = TEAM[i]; count[t]++; byType[t * UNIT_COUNT + TYPE[i]]++; if (UND[i]) undead[t]++; }
  }

  // ---- commands ----
  let saved = null;
  const clearUnits = () => { STATE.fill(0); free.length = 0; hi = 0; alive = 0; pn = 0; squads = []; kills.fill(0); killsByType.fill(0); fireKills.fill(0); blastKills.fill(0); fighting = false; for (const f of fields) f.fill(1e6); tally(); grids(); };
  function inLandmark(x, z, r) {
    for (let q = 0; q < w.landmarkCols.length; q++) {
      const lc = w.landmarkCols[q];
      if (lc.active === false) continue;
      const rr = lc.r + r;
      if ((x - lc.x) ** 2 + (z - lc.z) ** 2 < rr * rr) return true;
    }
    return false;
  }
  const flowActive = () => { for (let tm = 0; tm < FACTION_MAX; tm++) if (count[tm] > 0) flow(tm); };
  function paint(c) {
    const u = UNITS[c.type], g = u.gap * (c.type === T.LEGION ? 1 : 1) * (c.gap || 1), out = []; grids();
    const free1 = (x, z, r) => { const n = gather(x, z, r, 0, null); return n === 0; };
    const put = (x, z) => { if (Math.abs(x) > LIMIT || Math.abs(z) > LIMIT) return; if (c.type !== T.DRAGON && (w.ground(x, z) < -1.0 || inLandmark(x, z, u.r))) return; if (w.treeNear(x, z, u.r + 0.3) >= 0 && u.r < 1.2) return; const i = spawn(c.type, c.team, x, z, c.yaw ?? (z > w.riverZ(x) ? Math.PI : 0), c.stroke); if (i >= 0) { out.push(i); if (fighting) { STUN[i] = 0.3; if (c.type === T.DRAGON && !UND[i]) { ALT[i] = 14; MODE[i] = 2; MT[i] = 1.0 + rnd() * 1.5; AMMO[i] = 2 + (UID[i] % 3); } emit(EV.RISE, X[i], Y[i], Z[i], c.type, TEAM[i], 1); } } };
    const rows = Math.ceil(c.r / (g * 0.87));
    const j0 = Math.floor((c.z - c.r) / (g * 0.87)), i0 = Math.floor((c.x - c.r) / g);
    for (let j = j0; j <= j0 + rows * 2 + 2; j++) for (let i = i0; i <= i0 + Math.ceil(c.r / g) * 2 + 2; i++) {
      const jit = c.type === T.LEGION ? 0.06 : 0.32, x = (i + (j & 1) * 0.5 + (hash2(i, j, 5) - 0.5) * jit) * g, z = (j + (hash2(i, j, 6) - 0.5) * jit) * g * 0.87;
      if ((x - c.x) ** 2 + (z - c.z) ** 2 > c.r * c.r) continue;
      if (free1(x, z, Math.max(0.05, g * 0.62 - u.r))) put(x, z);
    }
    if (!out.length && c.first && free1(c.x, c.z, u.gap * 0.45)) put(c.x, c.z);
    formSquads(out); for (const q of squads) if (q && q.stroke === c.stroke) q.t = 0;
    tally();
    if (fighting && out.length) { if (costDirty) buildCost(); grids(); flowActive(); }
    return out.length;
  }

  function drop(c) {
    const u = UNITS[c.type], g = Math.max(u.r * 1.4, u.gap * (c.gap || 1)), out = [];
    const want = Math.max(1, c.n || 1), maxR = Math.max(c.r || 12, g * 4);
    grids();
    const free1 = (x, z, r) => gather(x, z, r, 0, null) === 0;
    const minSep = Math.max(0.05, g * 0.62 - u.r);
    const put = (x, z) => {
      if (Math.abs(x) > LIMIT || Math.abs(z) > LIMIT) return false;
      if (c.type !== T.DRAGON && (w.ground(x, z) < -1.0 || inLandmark(x, z, u.r))) return false;
      if (w.treeNear(x, z, u.r + 0.3) >= 0 && u.r < 1.2) return false;
      const i = spawn(c.type, c.team, x, z, c.yaw ?? (z > w.riverZ(x) ? Math.PI : 0), c.stroke);
      if (i >= 0) {
        out.push(i);
        if (fighting) { STUN[i] = 0.25; if (c.type === T.DRAGON && !UND[i]) { ALT[i] = 14; MODE[i] = 2; MT[i] = 1.0 + rnd() * 1.5; AMMO[i] = 2 + (UID[i] % 3); } emit(EV.RISE, X[i], Y[i], Z[i], c.type, TEAM[i], 1); }
        return true;
      }
      return false;
    };
    const baseAng = (c.seq || 0) * 2.3999632;
    for (let k = 0; k < want; k++) {
      let placed = false;
      if (k === 0 && c.exact && free1(c.x, c.z, minSep * 0.7)) placed = put(c.x, c.z);
      for (let step = 0; !placed && step < 96; step++) {
        const idx = step + k;
        const rad = idx === 0 ? 0 : Math.sqrt(idx) * g * 0.62;
        if (rad > maxR) break;
        const a = baseAng + idx * 2.3999632;
        const px = c.x + Math.cos(a) * rad, pz = c.z + Math.sin(a) * rad;
        if (free1(px, pz, minSep)) placed = put(px, pz);
      }
      if (placed) grids();
    }
    if (out.length) {
      formSquads(out); for (const q of squads) if (q && q.stroke === c.stroke) q.t = 0; tally();
      if (fighting) { if (costDirty) buildCost(); grids(); flowActive(); }
    }
    return out.length;
  }

  function line(c) {
    const u = UNITS[c.type], g = Math.max(u.r * 1.4, u.gap * (c.gap || 1)), out = [];
    const lx = c.x1 - c.x0, lz = c.z1 - c.z0, len = Math.hypot(lx, lz);
    const tx = len > 0.2 ? lx / len : 1, tz = len > 0.2 ? lz / len : 0;
    let nx = -tz, nz = tx;
    const mx = (c.x0 + c.x1) * 0.5, mz = (c.z0 + c.z1) * 0.5;
    if (c.yaw !== undefined) { nx = Math.sin(c.yaw); nz = Math.cos(c.yaw); }
    else if (Math.hypot(mx, mz) > 1 && nx * (-mx) + nz * (-mz) < 0) { nx = -nx; nz = -nz; }
    const yaw = Math.atan2(nx, nz);
    const rows = clamp(Math.round(c.rows || 2), 1, 12);
    const cols = Math.max(1, Math.floor(len / g) + 1);
    const rowGap = g * 1.05, minSep = Math.max(0.05, g * 0.45 - u.r);
    grids();
    const free1 = (x, z, r) => gather(x, z, r, 0, null) === 0;
    for (let r = 0; r < rows; r++) {
      const depthOff = ((rows - 1) * 0.5 - r) * rowGap;
      for (let col = 0; col < cols; col++) {
        const frac = cols === 1 ? 0.5 : col / (cols - 1);
        const px = c.x0 + lx * frac + nx * depthOff, pz = c.z0 + lz * frac + nz * depthOff;
        if (Math.abs(px) > LIMIT || Math.abs(pz) > LIMIT) continue;
        if (c.type !== T.DRAGON && (w.ground(px, pz) < -1.0 || inLandmark(px, pz, u.r))) continue;
        if (w.treeNear(px, pz, u.r + 0.3) >= 0 && u.r < 1.2) continue;
        if (!free1(px, pz, minSep)) continue;
        const i = spawn(c.type, c.team, px, pz, yaw, c.stroke);
        if (i >= 0) {
          out.push(i);
          if (fighting) {
            STUN[i] = 0.25;
            if (c.type === T.DRAGON && !UND[i]) { ALT[i] = 14; MODE[i] = 2; MT[i] = 1.0 + rnd() * 1.5; AMMO[i] = 2 + (UID[i] % 3); }
            emit(EV.RISE, X[i], Y[i], Z[i], c.type, TEAM[i], 1);
          }
        }
      }
    }
    if (out.length) {
      formSquads(out);
      for (const q of squads) if (q && q.stroke === c.stroke) { q.yaw = yaw; q.t = 0; }
      tally();
      if (fighting) { if (costDirty) buildCost(); grids(); flowActive(); }
    }
    return out.length;
  }

  function cmd(c) {
    switch (c.c) {
      case 'paint': return paint(c);
      case 'drop': return drop(c);
      case 'line': return line(c);
      case 'mode': {
        const nextFfa = !!c.ffa;
        if (ffa === nextFfa) break;
        ffa = nextFfa;
        rallies.fill(NaN);
        for (let i = 0; i < hi; i++) {
          if (STATE[i] !== ALIVE) continue;
          TEAM[i] = ffa ? (UND[i] ? T.ZOMBIE : TYPE[i]) : ORIG_TEAM[i];
          TGT[i] = -1;
        }
        for (const q of squads) if (q && q.m.length) { q.team = TEAM[q.m[0]]; q.foe = -1; q.t = 0; }
        tally(); grids();
        if (fighting) { if (costDirty) buildCost(); flowActive(); }
        break;
      }
      case 'rally': {
        const tm = c.team | 0;
        if (tm < 0 || tm >= FACTION_MAX) break;
        if (c.clear || !Number.isFinite(c.x) || !Number.isFinite(c.z)) { rallies[tm * 2] = NaN; rallies[tm * 2 + 1] = NaN; }
        else { rallies[tm * 2] = clamp(c.x, -LIMIT, LIMIT); rallies[tm * 2 + 1] = clamp(c.z, -LIMIT, LIMIT); }
        break;
      }
      case 'erase': { grids(); const n = gather(c.x, c.z, c.r, 0, null), L = hits.slice(0, n); for (const i of L) { STATE[i] = EMPTY; free.push(i); alive--; } for (const o of flyers) if (STATE[o] === ALIVE && Math.hypot(X[o] - c.x, Z[o] - c.z) < c.r) { STATE[o] = EMPTY; free.push(o); alive--; } tally(); break; }
      case 'undo': for (let i = 0; i < hi; i++) if (STATE[i] === ALIVE && STROKE[i] === c.stroke) { release(i); alive--; } tally(); break;
      case 'edit': w.edit(c.e); costDirty = true; break;
      case 'fight':
        if (!fighting) { saved = []; for (let i = 0; i < hi; i++) if (STATE[i] === ALIVE) saved.push([TYPE[i], TEAM[i], X[i], Z[i], YAW[i], STROKE[i]]); fighting = true; buildCost(); grids(); flowActive(); for (let i = 0; i < hi; i++) if (STATE[i] === ALIVE && TYPE[i] === T.DRAGON && !UND[i]) { MODE[i] = 2; MT[i] = 1.5 + rnd() * 2; AMMO[i] = 2 + (UID[i] % 3); } }
        break;
      case 'reset': { const s = saved || []; clearUnits(); for (const t of burned) w.treeOn[t] = 1; burned = []; w.restoreLandmarks(); costDirty = true; const ids = s.map((a) => spawn(a[0], a[1], a[2], a[3], a[4], a[5])).filter((i) => i >= 0); formSquads(ids); for (const q of squads) if (q) q.t = 0; tally(); grids(); break; }
      case 'clear': clearUnits(); saved = null; rallies.fill(NaN); for (const t of burned) w.treeOn[t] = 1; burned = []; w.restoreLandmarks(); costDirty = true; break;
      case 'world': clearUnits(); saved = null; rallies.fill(NaN); burned = []; w.generate(c.seed); w.restoreLandmarks(); costDirty = true; break;
      case 'load': {
        const wasFighting = fighting || !!c.fight;
        if (typeof c.ffa === 'boolean') ffa = c.ffa;
        clearUnits();
        for (const t of burned) w.treeOn[t] = 1;
        burned = [];
        w.restoreLandmarks();
        rallies.fill(NaN);
        const list = Array.isArray(c.units) ? c.units : [];
        const ids = [];
        saved = [];
        for (let k = 0; k < list.length; k++) {
          const row = list[k];
          if (!Array.isArray(row) || row.length < 4) continue;
          const rt = +row[0], rtm = +row[1], x = +row[2], z = +row[3];
          if (!Number.isFinite(rt) || !Number.isFinite(rtm) || !Number.isFinite(x) || !Number.isFinite(z)) continue;
          const type = rt | 0, team = rtm | 0;
          const maxTm = ffa ? FACTION_MAX : 4;
          if (type < 0 || type >= UNIT_COUNT || team < 0 || team >= maxTm) continue;
          const yaw = Number.isFinite(+row[4]) ? +row[4] : (z > w.riverZ(x) ? Math.PI : 0);
          const stroke = 1 + (ffa ? type : team);
          const i = spawn(type, team, x, z, yaw, stroke);
          if (i >= 0) {
            ids.push(i);
            saved.push([type, TEAM[i], X[i], Z[i], YAW[i], stroke]);
          }
        }
        formSquads(ids);
        for (const q of squads) if (q) q.t = 0;
        if (Array.isArray(c.rallies)) {
          const flat = c.rallies.length === FACTION_MAX * 2 || (c.rallies.length === 8 && (c.rallies[0] === null || c.rallies[0] === undefined || typeof c.rallies[0] === 'number'));
          if (flat) {
            const nR = Math.min(FACTION_MAX, c.rallies.length >> 1);
            for (let tm = 0; tm < nR; tm++) {
              const rx = c.rallies[tm * 2], rz = c.rallies[tm * 2 + 1];
              if (rx !== null && rx !== undefined && rz !== null && rz !== undefined && Number.isFinite(+rx) && Number.isFinite(+rz)) {
                rallies[tm * 2] = clamp(+rx, -LIMIT, LIMIT);
                rallies[tm * 2 + 1] = clamp(+rz, -LIMIT, LIMIT);
              }
            }
          } else {
            for (let tm = 0; tm < FACTION_MAX && tm < c.rallies.length; tm++) {
              const r = c.rallies[tm];
              if (Array.isArray(r) && r.length >= 2 && Number.isFinite(+r[0]) && Number.isFinite(+r[1])) {
                rallies[tm * 2] = clamp(+r[0], -LIMIT, LIMIT);
                rallies[tm * 2 + 1] = clamp(+r[1], -LIMIT, LIMIT);
              }
            }
          }
        }
        costDirty = true;
        tally();
        grids();
        if (wasFighting) {
          fighting = true;
          buildCost();
          flowActive();
          for (const i of ids) if (TYPE[i] === T.DRAGON && !UND[i]) { MODE[i] = 2; MT[i] = 1.5 + rnd() * 2; AMMO[i] = 2 + (UID[i] % 3); }
        }
        return ids.length;
      }
      case 'meteor': { const a = rnd() * 6.28; shoot(PK.METEOR, -1, c.x - Math.sin(a) * 60, w.ground(c.x, c.z) + 130, c.z - Math.cos(a) * 60, Math.sin(a) * 40, -86.7, Math.cos(a) * 40, 0); break; }
      case 'bolt': { const y = w.ground(c.x, c.z); emit(EV.BOLT, c.x + 6, y + 75, c.z + 4, c.x, y, c.z, 1); grids(); emit(EV.BLAST, c.x, y, c.z, 3, 1); blast(c.x, y, c.z, 4.5, 190, -1, NO_TEAM, 2, 7, 6, 1); break; }
    }
  }

  buildCost(); grids();

  function write(U, P) {
    for (let i = 0, o = 0; i < hi; i++, o += USTRIDE) {
      const s = STATE[i]; if (s === EMPTY) { U[o + 6] = -1; continue; }
      const lie = s === DYING; let clip = lie ? CLIP.DIE : CLIPN[i], ct = lie ? Math.min(ACTT[i], 1) : ACT[i] ? Math.min(ACTT[i], 1) : PHASE[i]; if (!lie && ACT[i] === 5) clip = CLIP.RISE;
      if (lie && AIR[i]) { clip = CLIP.AIR; ct = PHASE[i] += 0.04; }
      if (TYPE[i] === T.DRAGON && WARD[i] > 0 && clip === CLIP.FLY) clip = CLIP.TAUNT, ct = PHASE[i];
      const hpPct = s === ALIVE ? clamp(Math.round((HP[i] / Math.max(1, MHP[i])) * 100), 1, 100) : 0;
      U[o] = X[i]; U[o + 1] = Y[i]; U[o + 2] = Z[i]; U[o + 3] = YAW[i]; U[o + 4] = PITCH[i]; U[o + 5] = ROLL[i]; U[o + 6] = TYPE[i]; U[o + 7] = TEAM[i];
      U[o + 8] = (UND[i] ? 1 : 0) | (BURN[i] > 0 ? 2 : 0) | (HITF[i] > 0 ? 4 : 0) | (WEBT[i] > 0 ? 8 : 0) | (VENOM[i] > 0 || INF[i] > 0 ? 16 : 0) | (FLEET[i] > 0 ? 32 : 0) | (lie ? 64 : 0) | (AIR[i] ? 128 : 0) | (TYPE[i] === T.WIZARD && WARD[i] > 0 ? 256 : 0) | (AMMO[i] && TYPE[i] === T.LEGION ? 512 : 0) | (BUFF[i] > 0 ? FLAG.BUFF : 0) | (hpPct << 12);
      U[o + 9] = clip; U[o + 10] = ct; U[o + 11] = UID[i];
    }
    for (let p = 0, o = 0; p < pn; p++, o += PSTRIDE) { P[o] = PX[p]; P[o + 1] = PY[p]; P[o + 2] = PZ[p]; P[o + 3] = PVX[p]; P[o + 4] = PVY[p]; P[o + 5] = PVZ[p]; P[o + 6] = PKD[p]; }
  }

  return {
    step, cmd, write, world: w, count, kills, byType, undead, killsByType, fireKills, blastKills, rallies,
    get events() { return ev; }, get eventCount() { return evN; }, clearEvents() { evN = 0; },
    get hi() { return hi; }, get projectiles() { return pn; }, get time() { return time; }, get fighting() { return fighting; }, get alive() { return alive; }, get ffa() { return ffa; },
    dbg: { X, Y, Z, VX, VY, VZ, PITCH, ROLL, WP, WR, AIR, TYPE, TEAM, STATE, HP, ALT, MODE, UND, GUARD, FLEET, CLUNG, CLN, SQ, BURN, BUFF, squads: () => squads },
  };
}
