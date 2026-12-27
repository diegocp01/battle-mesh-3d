// Pure LocalStorage battle persistence & compact URL-safe shareable battle hash codec.
import { FACTION_MAX, UNIT_COUNT } from './shared/units.js';
import { LIMIT } from './shared/world.js';

const STORAGE_KEY = 'battle-mesh-saves-v1';
const HASH_PREFIX = '#battle=';
const MAX_SAVES = 12;
const MAX_SAVE_UNITS = 4000;
const MAX_HASH_UNITS = 600;
const HASH_VERSION_V1 = 1;
const HASH_VERSION = 2;
const TEAM_COUNT = FACTION_MAX;
const TIME_PRESETS = ['Noon', 'Dawn', 'Dusk', 'Night'];
const TAU = Math.PI * 2;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64_INV = (() => {
  const lut = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64.length; i++) lut[B64.charCodeAt(i)] = i;
  return lut;
})();

const q1 = (v) => (Math.round(v * 10) / 10) || 0;
const clampCoord = (v) => Math.max(-LIMIT, Math.min(LIMIT, v));

function normalizeSeed(seed) {
  const n = Number(seed);
  return Number.isFinite(n) ? (Math.trunc(n) | 0) : 7;
}

function normalizeTime(time) {
  if (typeof time === 'string') {
    const t = time.trim();
    if (t.length > 0 && t.length <= 32) return t;
  }
  return 'Noon';
}

function normalizeUnit(u) {
  if (!u) return null;
  let type, team, x, z, yaw;
  if (Array.isArray(u)) {
    [type, team, x, z, yaw = 0] = u;
  } else if (typeof u === 'object') {
    type = u.type ?? u.t;
    team = u.team;
    x = u.x;
    z = u.z;
    yaw = u.yaw ?? 0;
  } else {
    return null;
  }
  const ti = Number(type);
  const tm = Number(team);
  const nx = Number(x);
  const nz = Number(z);
  const ny = Number(yaw);
  if (!Number.isInteger(ti) || ti < 0 || ti >= UNIT_COUNT) return null;
  if (!Number.isInteger(tm) || tm < 0 || tm >= TEAM_COUNT) return null;
  if (!Number.isFinite(nx) || !Number.isFinite(nz)) return null;
  const cyaw = Number.isFinite(ny) ? q1(ny) : 0;
  return [ti, tm, q1(clampCoord(nx)), q1(clampCoord(nz)), cyaw];
}

// Normalizes units and caps cleanly at maxCount, striding evenly within each faction so every faction stays represented.
function sampleUnits(rawUnits, maxCount) {
  if (!Array.isArray(rawUnits) || rawUnits.length === 0) return [];
  const valid = [];
  for (let i = 0; i < rawUnits.length; i++) {
    const u = normalizeUnit(rawUnits[i]);
    if (u) valid.push(u);
  }
  if (valid.length <= maxCount) return valid;

  const byTeam = Array.from({ length: TEAM_COUNT }, () => []);
  for (let i = 0; i < valid.length; i++) byTeam[valid[i][1]].push(valid[i]);

  const active = [];
  for (let t = 0; t < TEAM_COUNT; t++) {
    if (byTeam[t].length > 0) active.push(t);
  }

  // Proportional quota with at least 1 unit per active faction, summing exactly to maxCount
  const quotas = new Int32Array(TEAM_COUNT);
  const remainders = [];
  const pool = Math.max(0, maxCount - active.length);
  let assigned = 0;
  for (const t of active) {
    const exact = 1 + (pool * byTeam[t].length) / valid.length;
    const base = Math.min(byTeam[t].length, Math.floor(exact));
    quotas[t] = base;
    assigned += base;
    remainders.push({ t, frac: exact - base });
  }
  remainders.sort((a, b) => b.frac - a.frac);
  while (assigned < maxCount) {
    let progressed = false;
    for (const r of remainders) {
      if (assigned >= maxCount) break;
      if (quotas[r.t] < byTeam[r.t].length) {
        quotas[r.t]++;
        assigned++;
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  const out = [];
  for (const t of active) {
    const arr = byTeam[t];
    const q = quotas[t];
    for (let k = 0; k < q; k++) {
      const idx = Math.min(arr.length - 1, Math.floor(((k + 0.5) * arr.length) / q));
      out.push(arr[idx]);
    }
  }
  return out;
}

function normalizeRallies(rawRallies) {
  const out = Array(TEAM_COUNT).fill(null);
  if (!rawRallies) return out;

  // Accept flat Float32Array / number[8 or 30] layout
  if (
    ArrayBuffer.isView(rawRallies) ||
    (Array.isArray(rawRallies) && (rawRallies.length === TEAM_COUNT * 2 || rawRallies.length === 8) && rawRallies.every((v) => v === null || typeof v === 'number'))
  ) {
    const n = Math.min(TEAM_COUNT, rawRallies.length >> 1);
    for (let t = 0; t < n; t++) {
      const rx = rawRallies[t * 2];
      const rz = rawRallies[t * 2 + 1];
      if (rx === null || rz === null || rx === undefined || rz === undefined) continue;
      const x = Number(rx);
      const z = Number(rz);
      if (Number.isFinite(x) && Number.isFinite(z)) {
        out[t] = [q1(clampCoord(x)), q1(clampCoord(z))];
      }
    }
    return out;
  }

  // Accept 4-slot array of [x, z] or { x, z } or null
  if (Array.isArray(rawRallies)) {
    for (let t = 0; t < TEAM_COUNT && t < rawRallies.length; t++) {
      const r = rawRallies[t];
      if (!r) continue;
      let x, z;
      if (Array.isArray(r)) {
        [x, z] = r;
      } else if (typeof r === 'object') {
        x = r.x;
        z = r.z;
      }
      const nx = Number(x);
      const nz = Number(z);
      if (Number.isFinite(nx) && Number.isFinite(nz)) {
        out[t] = [q1(clampCoord(nx)), q1(clampCoord(nz))];
      }
    }
  }
  return out;
}

function getStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Storage access blocked (private mode / sandbox)
  }
  return null;
}

function writeSaves(saves) {
  const store = getStorage();
  if (!store) return false;
  const copy = saves.slice(0, MAX_SAVES);
  while (copy.length >= 0) {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(copy));
      return true;
    } catch {
      if (copy.length <= 1) return false;
      copy.pop(); // Drop oldest save if quota exceeded and retry
    }
  }
  return false;
}

function sanitizeRecord(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null;
  const units = sampleUnits(raw.units, MAX_SAVE_UNITS);
  const rallies = normalizeRallies(raw.rallies);
  const savedAt = Number.isFinite(Number(raw.savedAt)) ? Number(raw.savedAt) : 0;
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : 'Custom Battle';
  return {
    id: raw.id,
    name,
    savedAt,
    seed: normalizeSeed(raw.seed),
    time: normalizeTime(raw.time),
    ffa: !!raw.ffa,
    unitCount: units.length,
    units,
    rallies,
  };
}

export function listSaves() {
  const store = getStorage();
  if (!store) return [];
  try {
    const text = store.getItem(STORAGE_KEY);
    if (!text) return [];
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    const valid = [];
    for (let i = 0; i < parsed.length; i++) {
      const rec = sanitizeRecord(parsed[i]);
      if (rec) valid.push(rec);
    }
    valid.sort((a, b) => b.savedAt - a.savedAt);
    return valid.slice(0, MAX_SAVES);
  } catch {
    return [];
  }
}

export function saveBattle(name, state = {}) {
  const savedAt = Date.now();
  const cleanName = typeof name === 'string' && name.trim()
    ? name.trim().slice(0, 60)
    : 'Custom Battle';
  const units = sampleUnits(state?.units, MAX_SAVE_UNITS);
  const rallies = normalizeRallies(state?.rallies);
  const record = {
    id: `bm_${savedAt.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    savedAt,
    seed: normalizeSeed(state?.seed),
    time: normalizeTime(state?.time),
    ffa: !!state?.ffa,
    unitCount: units.length,
    units,
    rallies,
  };

  const saves = [record, ...listSaves()].slice(0, MAX_SAVES);
  writeSaves(saves);
  return record;
}

export function loadSave(id) {
  if (typeof id !== 'string' || !id) return null;
  const saves = listSaves();
  return saves.find((s) => s.id === id) || null;
}

export function deleteSave(id) {
  const saves = listSaves().filter((s) => s.id !== id);
  writeSaves(saves);
  return saves;
}

// ---- Compact URL-safe base64 binary codec for shareable battle hashes ----

function toBase64Url(bytes) {
  let out = '';
  const n = bytes.length;
  for (let i = 0; i < n; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < n;
    const has2 = i + 2 < n;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += B64[(triple >> 18) & 63];
    out += B64[(triple >> 12) & 63];
    if (has1) out += B64[(triple >> 6) & 63];
    if (has2) out += B64[triple & 63];
  }
  return out;
}

function fromBase64Url(str) {
  if (typeof str !== 'string' || str.length === 0) return null;
  const rem = str.length & 3;
  if (rem === 1) return null;
  const outLen = ((str.length * 3) >> 2);
  const bytes = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < str.length; i += 4) {
    const c0 = str.charCodeAt(i);
    const c1 = str.charCodeAt(i + 1);
    const c2 = i + 2 < str.length ? str.charCodeAt(i + 2) : -1;
    const c3 = i + 3 < str.length ? str.charCodeAt(i + 3) : -1;
    if (c0 >= 128 || c1 >= 128 || (c2 >= 0 && c2 >= 128) || (c3 >= 0 && c3 >= 128)) return null;
    const v0 = B64_INV[c0];
    const v1 = B64_INV[c1];
    const v2 = c2 >= 0 ? B64_INV[c2] : 0;
    const v3 = c3 >= 0 ? B64_INV[c3] : 0;
    if (v0 < 0 || v1 < 0 || (c2 >= 0 && v2 < 0) || (c3 >= 0 && v3 < 0)) return null;
    const triple = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    bytes[p++] = (triple >> 16) & 255;
    if (c2 >= 0) bytes[p++] = (triple >> 8) & 255;
    if (c3 >= 0) bytes[p++] = triple & 255;
  }
  return bytes;
}

function encodeYawByte(yaw) {
  const norm = ((yaw % TAU) + TAU) % TAU;
  return Math.round((norm / TAU) * 256) & 255;
}

function decodeYawByte(b) {
  let a = (b / 256) * TAU;
  if (a > Math.PI) a -= TAU;
  return q1(a);
}

export function encodeBattleHash(state = {}) {
  const seed = normalizeSeed(state?.seed);
  const time = normalizeTime(state?.time);
  const ffa = !!state?.ffa;
  const rallies = normalizeRallies(state?.rallies);
  const units = sampleUnits(state?.units, MAX_HASH_UNITS);

  const timeIdx = TIME_PRESETS.indexOf(time);
  const customTimeBytes = timeIdx < 0 ? new TextEncoder().encode(time) : null;

  let rallyMask = 0;
  let rallyCount = 0;
  for (let t = 0; t < TEAM_COUNT; t++) {
    if (rallies[t]) {
      rallyMask |= 1 << t;
      rallyCount++;
    }
  }

  const headerSize = 1 + 1 + 4 + 1 + (customTimeBytes ? 1 + customTimeBytes.length : 0) + 2 + rallyCount * 4 + 2;
  const totalBytes = headerSize + units.length * 6;
  const buf = new ArrayBuffer(totalBytes);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  let o = 0;
  view.setUint8(o++, HASH_VERSION);
  view.setUint8(o++, ffa ? 1 : 0);
  view.setInt32(o, seed, true); o += 4;
  if (timeIdx >= 0) {
    view.setUint8(o++, timeIdx);
  } else {
    view.setUint8(o++, 255);
    view.setUint8(o++, customTimeBytes.length);
    bytes.set(customTimeBytes, o);
    o += customTimeBytes.length;
  }

  view.setUint16(o, rallyMask, true); o += 2;
  for (let t = 0; t < TEAM_COUNT; t++) {
    const r = rallies[t];
    if (!r) continue;
    view.setInt16(o, Math.round(r[0] * 10), true); o += 2;
    view.setInt16(o, Math.round(r[1] * 10), true); o += 2;
  }

  view.setUint16(o, units.length, true); o += 2;
  for (let i = 0; i < units.length; i++) {
    const [type, team, x, z, yaw] = units[i];
    view.setUint8(o++, ((type & 0x0f) << 4) | (team & 0x0f));
    view.setInt16(o, Math.round(x * 10), true); o += 2;
    view.setInt16(o, Math.round(z * 10), true); o += 2;
    view.setUint8(o++, encodeYawByte(yaw));
  }

  return HASH_PREFIX + toBase64Url(bytes);
}

export function decodeBattleHash(hash) {
  if (typeof hash !== 'string' || !hash) return null;
  let payload = null;
  const idx = hash.indexOf(HASH_PREFIX);
  if (idx >= 0) {
    payload = hash.slice(idx + HASH_PREFIX.length);
  } else if (hash.startsWith('battle=')) {
    payload = hash.slice('battle='.length);
  } else {
    return null;
  }

  // Strip any trailing query/fragment noise
  const amp = payload.indexOf('&');
  if (amp >= 0) payload = payload.slice(0, amp);
  if (!payload) return null;

  try {
    const bytes = fromBase64Url(payload);
    if (!bytes || bytes.length < 9) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let o = 0;

    const version = view.getUint8(o++);
    if (version !== HASH_VERSION && version !== HASH_VERSION_V1) return null;

    const isV2 = version === HASH_VERSION;
    let ffa = false;
    if (isV2) {
      if (o >= bytes.length) return null;
      ffa = !!(view.getUint8(o++) & 1);
    }

    if (o + 5 > bytes.length) return null;
    const seed = view.getInt32(o, true); o += 4;
    const timeTag = view.getUint8(o++);
    let time;
    if (timeTag < TIME_PRESETS.length) {
      time = TIME_PRESETS[timeTag];
    } else if (timeTag === 255) {
      if (o >= bytes.length) return null;
      const len = view.getUint8(o++);
      if (len === 0 || o + len > bytes.length) return null;
      time = normalizeTime(new TextDecoder().decode(bytes.subarray(o, o + len)));
      o += len;
    } else {
      return null;
    }

    let rallyMask = 0;
    const maxR = isV2 ? TEAM_COUNT : 4;
    if (isV2) {
      if (o + 2 > bytes.length) return null;
      rallyMask = view.getUint16(o, true); o += 2;
      if (rallyMask & ~((1 << TEAM_COUNT) - 1)) return null;
    } else {
      if (o >= bytes.length) return null;
      rallyMask = view.getUint8(o++);
      if (rallyMask & ~0x0f) return null;
    }

    const rallies = Array(TEAM_COUNT).fill(null);
    for (let t = 0; t < maxR; t++) {
      if (!(rallyMask & (1 << t))) continue;
      if (o + 4 > bytes.length) return null;
      const rx = q1(clampCoord(view.getInt16(o, true) / 10)); o += 2;
      const rz = q1(clampCoord(view.getInt16(o, true) / 10)); o += 2;
      rallies[t] = [rx, rz];
    }

    if (o + 2 > bytes.length) return null;
    const unitCount = view.getUint16(o, true); o += 2;
    if (unitCount > MAX_HASH_UNITS || o + unitCount * 6 !== bytes.length) return null;

    const units = new Array(unitCount);
    for (let i = 0; i < unitCount; i++) {
      const meta = view.getUint8(o++);
      const type = isV2 ? ((meta >> 4) & 0x0f) : ((meta >> 2) & 0x3f);
      const team = isV2 ? (meta & 0x0f) : (meta & 3);
      if (type >= UNIT_COUNT || team >= TEAM_COUNT) return null;
      const x = q1(clampCoord(view.getInt16(o, true) / 10)); o += 2;
      const z = q1(clampCoord(view.getInt16(o, true) / 10)); o += 2;
      const yaw = decodeYawByte(view.getUint8(o++));
      units[i] = [type, team, x, z, yaw];
    }

    return { seed, time, ffa, rallies, units };
  } catch {
    return null;
  }
}
