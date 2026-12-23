// Deterministic PRNG and gradient noise shared by the simulation worker and the renderer.
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function makeNoise(seed) {
  const rnd = mulberry(seed);
  const p = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256);
  for (let i = 0; i < 256; i++) { p[i] = i; const a = rnd() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  // period > 0 makes the noise tile, used for baked textures.
  const noise = (x, y, period = 0) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    let x0 = xi, x1 = xi + 1, y0 = yi, y1 = yi + 1;
    if (period) { x0 = ((x0 % period) + period) % period; x1 = ((x1 % period) + period) % period; y0 = ((y0 % period) + period) % period; y1 = ((y1 % period) + period) % period; }
    const a = p[p[x0 & 255] + (y0 & 255)], b = p[p[x1 & 255] + (y0 & 255)], c = p[p[x0 & 255] + (y1 & 255)], d = p[p[x1 & 255] + (y1 & 255)];
    const n00 = gx[a] * xf + gy[a] * yf, n10 = gx[b] * (xf - 1) + gy[b] * yf;
    const n01 = gx[c] * xf + gy[c] * (yf - 1), n11 = gx[d] * (xf - 1) + gy[d] * (yf - 1);
    const i0 = n00 + u * (n10 - n00), i1 = n01 + u * (n11 - n01);
    return (i0 + v * (i1 - i0)) * 1.5;
  };
  const fbm = (x, y, oct = 5, period = 0) => {
    let s = 0, a = 0.5, f = 1;
    for (let i = 0; i < oct; i++) { s += a * noise(x * f, y * f, period * f); a *= 0.5; f *= 2; }
    return s;
  };
  const ridged = (x, y, oct = 5) => {
    let s = 0, a = 0.5, f = 1, w = 1;
    for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(noise(x * f, y * f)); n *= n * w; w = Math.min(1, n * 1.6); s += n * a; a *= 0.5; f *= 2.03; }
    return s;
  };
  return { noise, fbm, ridged };
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
