// Every sound is synthesised: noise bursts, crackle impulses, resonators and oscillators. Nothing is loaded.
import { EV, T, PK } from './shared/units.js';

export class Audio {
  constructor() { this.on = true; this.ctx = null; this.last = {}; this.cam = { x: 0, y: 50, z: 0 }; this.right = { x: 1, z: 0 }; this.crowd = 0; }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)(), sr = C.sampleRate, n = Math.round(sr * 2.5);
    this.noise = C.createBuffer(1, n, sr);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;

    // Sparse high-energy snap/pop impulse buffer for authentic fire crackle & debris scatter
    const cn = Math.round(sr * 2);
    this.crackle = C.createBuffer(1, cn, sr);
    const cd = this.crackle.getChannelData(0);
    let pop = 0;
    for (let i = 0; i < cn; i++) {
      if (Math.random() < 0.0085) pop = (Math.random() * 2 - 1) * (0.55 + Math.random() * 0.45);
      cd[i] = pop + (Math.random() * 2 - 1) * 0.06;
      pop *= 0.84;
    }

    this.out = C.createGain(); this.out.gain.value = this.on ? 0.52 : 0;
    const cmp = C.createDynamicsCompressor();
    cmp.threshold.value = -14; cmp.knee.value = 12; cmp.ratio.value = 4; cmp.attack.value = 0.004; cmp.release.value = 0.14;
    this.out.connect(cmp).connect(C.destination);

    const loop = (type, f, q, buf = this.noise, rate = 0.5 + Math.random() * 0.3) => {
      const s = C.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
      const b = C.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q;
      const g = C.createGain(); g.gain.value = 0;
      s.connect(b).connect(g).connect(this.out); s.start();
      return { g, b };
    };
    this.wind = loop('lowpass', 420, 0.3);
    this.roar = loop('bandpass', 520, 0.8);
    this.clash = loop('bandpass', 2900, 3);
    // Continuous ambient crackling fire loops modulated by battlefield fireHeat
    this.fireLoop = loop('bandpass', 240, 0.65, this.noise, 0.62);
    this.fireCrackle = loop('bandpass', 2600, 1.1, this.crackle, 0.95);
  }

  toggle() { this.on = !this.on; if (this.on) this.start(); if (this.out) this.out.gain.setTargetAtTime(this.on ? 0.52 : 0, this.ctx.currentTime, 0.05); return this.on; }

  at(x, y, z, ref) {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z, d = Math.hypot(dx, dy, dz);
    return { g: ref / (ref + d), p: Math.max(-0.9, Math.min(0.9, (dx * this.right.x + dz * this.right.z) / (d + 5))) };
  }

  burst(P, { f = 800, f2 = f, q = 1, t = 0.12, v = 0.3, type = 'bandpass', delay = 0, buf = this.noise, atk = 0 }) {
    const C = this.ctx, now = C.currentTime + delay, s = C.createBufferSource(), b = C.createBiquadFilter(), g = C.createGain(), pan = C.createStereoPanner();
    s.buffer = buf || this.noise; b.type = type; b.Q.value = q;
    b.frequency.setValueAtTime(Math.max(20, f), now);
    b.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + t);
    const peak = Math.max(0.0001, v * P.g);
    if (atk > 0) {
      const aT = Math.min(atk, t * 0.5);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + aT);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t);
    } else {
      g.gain.setValueAtTime(peak, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t);
    }
    pan.pan.value = P.p;
    s.connect(b).connect(g).connect(pan).connect(this.out);
    const maxOff = Math.max(0, s.buffer.duration - t - 0.08);
    if (t + 0.05 > s.buffer.duration) s.loop = true;
    s.start(now, maxOff > 0 ? Math.random() * maxOff : 0, t + 0.05);
  }

  tone(P, { f = 200, f2 = 100, t = 0.4, v = 0.2, type = 'sawtooth', cut = 900, atk = 0.04, delay = 0 }) {
    const C = this.ctx, now = C.currentTime + delay, o = C.createOscillator(), b = C.createBiquadFilter(), g = C.createGain(), pan = C.createStereoPanner();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f), now);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + t);
    b.type = 'lowpass'; b.frequency.value = cut;
    const peak = Math.max(0.0001, v * P.g), aT = Math.min(atk, t * 0.45);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + aT);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t);
    pan.pan.value = P.p;
    o.connect(b).connect(g).connect(pan).connect(this.out);
    o.start(now); o.stop(now + t + 0.05);
  }

  gate(k, ms) { const n = performance.now(); if (n - (this.last[k] || 0) < ms) return false; this.last[k] = n; return true; }

  event(t, E, o) {
    if (!this.ctx || !this.on) return;
    const x = E[o + 1], y = E[o + 2], z = E[o + 3], a = E[o + 4], r = Math.random();

    if (t === EV.HIT) {
      const kind = E[o + 7], dmg = E[o + 6];
      if (kind === 1) {
        // Steel-on-steel / shield clang: crisp impact transient + high-Q forged-steel double-ring
        if (this.gate('hit', 40)) {
          const P = this.at(x, y, z, 18), f0 = 2350 + r * 1850;
          this.burst(P, { f: 5200 + r * 2000, f2: 2400, q: 2.2, t: 0.026, v: 0.48 });
          this.burst(P, { f: f0, f2: f0 * 0.99, q: 16, t: 0.16 + r * 0.14, v: 0.56 });
          this.burst(P, { f: f0 * 0.72, f2: f0 * 0.71, q: 13, t: 0.13 + r * 0.09, v: 0.3, delay: 0.007 });
          this.tone(P, { f: f0 * 1.47, f2: f0 * 1.44, t: 0.15 + r * 0.12, v: 0.16, type: 'triangle', cut: 8500, atk: 0.002 });
        }
      } else if (kind === 3) {
        // Arcane ward deflection shimmer
        if (this.gate('ward', 50)) {
          const P = this.at(x, y, z, 22);
          this.tone(P, { f: 1120 + r * 220, f2: 1840, t: 0.18, v: 0.22, type: 'sine', cut: 5500, atk: 0.003 });
          this.burst(P, { f: 3600, f2: 5200, q: 6, t: 0.12, v: 0.2 });
        }
      } else if (this.gate('thud', 55)) {
        // Flesh / gore / blunt hit: punchy sub-thud + visceral crunch noise + wet impact transient
        const P = this.at(x, y, z, 15), heavy = Math.min(1.5, 0.75 + dmg * 0.015);
        this.tone(P, { f: 140 + r * 45, f2: 40, t: 0.11, v: 0.44 * heavy, type: 'sine', cut: 420, atk: 0.003 });
        this.burst(P, { f: 420 + r * 360, f2: 120, q: 1.2, t: 0.09, v: 0.54 * heavy });
        this.burst(P, { f: 1850 + r * 900, f2: 520, q: 1.8, t: 0.042, v: 0.24 * heavy });
      }
    } else if (t === EV.SHOOT) {
      if (a <= PK.PILUM) {
        // Arrow / pilum volley: crisp bowstring twang + feathered air-slice whoosh
        if (this.gate('arrow', 32)) {
          const P = this.at(x, y, z, 20);
          this.tone(P, { f: 215 + r * 95, f2: 118, t: 0.075, v: 0.14, type: 'triangle', cut: 1600, atk: 0.002 });
          this.burst(P, { f: 1150 + r * 650, f2: 3600, q: 2.8, t: 0.13, v: 0.25 });
        }
      } else if (a === PK.FIREBALL) {
        const P = this.at(x, y, z, 32);
        this.burst(P, { f: 280, f2: 1350, q: 0.7, t: 0.42, v: 0.45 });
        this.burst(P, { f: 2800, f2: 1100, q: 0.9, t: 0.36, v: 0.36, buf: this.crackle });
      } else if (a === PK.METEOR) {
        const P = this.at(x, 10, z, 125);
        this.burst(P, { f: 190, f2: 1600, q: 0.6, t: 1.55, v: 0.75 });
        this.burst(P, { f: 2400, f2: 900, q: 0.8, t: 1.4, v: 0.48, buf: this.crackle });
      } else if (a === PK.PITCH) {
        // Heavy catapult wooden torsion thwack + whistling fiery arc
        if (this.gate('pitch', 90)) {
          const P = this.at(x, y, z, 52);
          this.tone(P, { f: 128 + r * 24, f2: 42, t: 0.24, v: 0.68, type: 'triangle', cut: 460, atk: 0.003 });
          this.burst(P, { f: 680 + r * 240, f2: 190, q: 1.8, t: 0.18, v: 0.62, buf: this.crackle });
          this.burst(P, { f: 340, f2: 1180, q: 0.9, t: 0.55, v: 0.52, delay: 0.04 });
          this.burst(P, { f: 2600, f2: 980, q: 0.85, t: 0.5, v: 0.38, delay: 0.06, buf: this.crackle });
        }
      } else if (a === PK.BOLT_HV) {
        // Violent crisp steel-cord twang + supersonic whistle
        if (this.gate('bolthv', 75)) {
          const P = this.at(x, y, z, 46);
          this.tone(P, { f: 340 + r * 70, f2: 92, t: 0.22, v: 0.58, type: 'sawtooth', cut: 2200, atk: 0.002 });
          this.tone(P, { f: 680 + r * 110, f2: 240, t: 0.14, v: 0.34, type: 'triangle', cut: 3600, atk: 0.002 });
          this.burst(P, { f: 2400 + r * 600, f2: 750, q: 2.6, t: 0.09, v: 0.56 });
          this.burst(P, { f: 4200, f2: 1450, q: 4.5, t: 0.26, v: 0.42, delay: 0.02 });
        }
      }
    } else if (t === EV.BLAST && E[o + 5] !== 4) {
      const kind = E[o + 5] | 0;
      if (this.gate('blast' + kind, 55)) {
        const P = this.at(x, y, z, 28 + a * 7), k = kind === 3 ? 2.6 : kind === 2 ? 0.88 : 1.1;
        // Initial shockwave pressure crack + deep sub-bass pressure boom + low-end concussion rumble
        this.burst(P, { f: 1950, f2: 180, q: 0.6, t: 0.12 * Math.sqrt(k), v: 0.95 });
        this.tone(P, { f: kind === 3 ? 88 : 112, f2: 24, t: 0.66 * k, v: 0.94, type: 'sine', cut: 320, atk: 0.004 });
        this.burst(P, { f: 780, f2: 42, q: 0.45, t: 0.74 * k, v: 1.05, type: 'lowpass' });
        if (kind === 0 || kind === 3) {
          // Layered roaring & crackling flames for fireballs and meteors
          this.burst(P, { f: 440, f2: 180, q: 0.6, t: 0.82 * k, v: 0.52, delay: 0.04 });
          this.burst(P, { f: 3200, f2: 950, q: 0.8, t: 0.95 * k, v: 0.56, delay: 0.05, buf: this.crackle });
        } else if (kind === 2) {
          // Crunching earth & stone debris scatter for boulders / gorilla slams
          this.burst(P, { f: 1450, f2: 380, q: 1.1, t: 0.4, v: 0.48, delay: 0.04, buf: this.crackle });
        }
      }
    } else if (t === EV.BOLT) {
      if (this.gate('bolt', 75)) {
        const P = this.at(E[o + 4], y, E[o + 6], E[o + 7] ? 135 : 26);
        this.burst(P, { f: 5600, f2: 700, q: 0.7, t: E[o + 7] ? 0.9 : 0.22, v: 0.65 });
        this.burst(P, { f: 3800, f2: 1400, q: 1.1, t: 0.25, v: 0.4, buf: this.crackle });
        if (E[o + 7]) {
          this.burst(P, { f: 520, f2: 42, q: 0.3, t: 2.3, v: 1.05, type: 'lowpass', delay: 0.06 });
          this.tone(P, { f: 90, f2: 26, t: 1.1, v: 0.75, type: 'sine', cut: 240, atk: 0.008, delay: 0.05 });
        }
      }
    } else if (t === EV.FIRE) {
      // Dragon breath inferno: deep furnace roar + sub-bass pressure throb + layered crackling flames
      if (this.gate('fire', 115)) {
        const P = this.at(x, y, z, 38);
        this.burst(P, { f: 520 + r * 200, f2: 165, q: 0.6, t: 0.48, v: 0.78, type: 'lowpass' });
        this.tone(P, { f: 84 + r * 18, f2: 44, t: 0.42, v: 0.34, type: 'sine', cut: 240, atk: 0.025 });
        this.burst(P, { f: 2700 + r * 1100, f2: 1050, q: 0.9, t: 0.46, v: 0.5, buf: this.crackle });
      }
    } else if (t === EV.ROAR || (t === EV.DEATH && (a === T.DRAGON || a === T.ELEPHANT || a === T.GIANT))) {
      const P = this.at(x, y, z, 55);
      if (a === T.ELEPHANT) { if (this.gate('trumpet', 500)) this.tone(P, { f: 420, f2: 720, t: 0.9, v: 0.4, cut: 2200 }); }
      else if (a === T.GORILLA) { if (this.gate('chest', 220)) for (let i = 0; i < 6; i++) this.burst(P, { f: 230, f2: 110, q: 3, t: 0.09, v: 0.5, delay: i * 0.11 }); }
      else if (this.gate('roar', 400)) { this.tone(P, { f: a === T.DRAGON ? 150 : 95, f2: 42, t: 1.5, v: 0.7, cut: 700 }); this.burst(P, { f: 700, f2: 160, q: 0.8, t: 1.4, v: 0.6 }); }
      if (t === EV.DEATH && this.gate('crash', 250)) {
        this.tone(P, { f: 76, f2: 25, t: 0.55, v: 0.65, type: 'sine', cut: 260, atk: 0.008, delay: 0.4 });
        this.burst(P, { f: 480, f2: 55, q: 0.5, t: 0.48, v: 0.62, type: 'lowpass', delay: 0.4 });
      }
    } else if (t === EV.SPLASH) {
      if (this.gate('splash', 90)) this.burst(this.at(x, 0, z, 10), { f: 1100, f2: 400, q: 0.8, t: 0.2, v: 0.25 });
    } else if (t === EV.BLINK) {
      this.tone(this.at(x, y, z, 24), { f: 500, f2: 1700, t: 0.25, v: 0.2, type: 'sine', cut: 4000, atk: 0.008 });
    } else if (t === EV.STEP) {
      const uType = a | 0, spd = Math.max(0.2, E[o + 5] || 1);
      if (uType === T.CAVALRY) {
        // Crisp gated percussive hoofbeat gallop thuds
        if (this.gate('hoof', 95)) {
          const P = this.at(x, y, z, 22), gain = Math.min(1.4, 0.7 + spd * 0.06);
          this.tone(P, { f: 165 + r * 55, f2: 58, t: 0.055, v: 0.24 * gain, type: 'triangle', cut: 580, atk: 0.002 });
          this.burst(P, { f: 950 + r * 550, f2: 320, q: 2.2, t: 0.042, v: 0.26 * gain });
          if (spd > 7) this.burst(P, { f: 1150 + r * 450, f2: 380, q: 2.4, t: 0.036, v: 0.18 * gain, delay: 0.048 });
        }
      } else if (uType === T.ELEPHANT || uType === T.GIANT) {
        // Deep seismic low-end footstep thump
        if (this.gate('stomp', 260)) {
          const giant = uType === T.GIANT, P = this.at(x, y, z, giant ? 55 : 38);
          this.tone(P, { f: giant ? 95 : 95 + r * 12, f2: 38, t: giant ? 0.34 : 0.26, v: giant ? 0.62 : 0.48, type: 'sine', cut: 220, atk: 0.005 });
          this.burst(P, { f: 280 + r * 90, f2: 52, q: 0.65, t: giant ? 0.3 : 0.22, v: giant ? 0.52 : 0.38, type: 'lowpass' });
        }
      } else if (uType === T.DRAGON) {
        // Rhythmic leathery wingbeat air-whoosh
        if (this.gate('wing', 360)) {
          const P = this.at(x, y, z, 62);
          this.burst(P, { f: 280 + r * 45, f2: 110, q: 1.35, t: 0.34, v: 0.64 });
          this.burst(P, { f: 145, f2: 55, q: 0.5, t: 0.28, v: 0.36, type: 'lowpass', delay: 0.04 });
        }
      }
    } else if (t === EV.TREE_FALL) {
      // Loud sharp woody snap/crack + resonant low wood crunch + delayed leafy crash thud
      if (this.gate('treefall', 130)) {
        const P = this.at(x, y, z, 42);
        this.burst(P, { f: 2200 + r * 900, f2: 650, q: 1.5, t: 0.24, v: 0.72, buf: this.crackle });
        this.burst(P, { f: 1450 + r * 400, f2: 260, q: 2.2, t: 0.14, v: 0.58 });
        this.tone(P, { f: 185 + r * 45, f2: 68, t: 0.32, v: 0.42, type: 'sawtooth', cut: 480, atk: 0.006, delay: 0.03 });
        this.burst(P, { f: 620, f2: 160, q: 1.8, t: 0.34, v: 0.48, delay: 0.06, buf: this.crackle });
        this.tone(P, { f: 88, f2: 28, t: 0.38, v: 0.52, type: 'sine', cut: 220, atk: 0.008, delay: 0.52 });
        this.burst(P, { f: 1800, f2: 340, q: 0.7, t: 0.48, v: 0.48, delay: 0.5 });
        this.burst(P, { f: 2600, f2: 700, q: 1.0, t: 0.36, v: 0.32, delay: 0.54, buf: this.crackle });
      }
    } else if (t === EV.LANDMARK) {
      const hpFrac = E[o + 5];
      if (hpFrac > 0) {
        // Sharp masonry stone-crack impact
        if (this.gate('lmHit', 140)) {
          const P = this.at(x, y, z, 44);
          this.burst(P, { f: 2600 + r * 900, f2: 720, q: 1.4, t: 0.16, v: 0.64, buf: this.crackle });
          this.burst(P, { f: 1650 + r * 450, f2: 340, q: 2.0, t: 0.11, v: 0.52 });
          this.tone(P, { f: 125 + r * 30, f2: 44, t: 0.2, v: 0.58, type: 'sine', cut: 360, atk: 0.004 });
          this.burst(P, { f: 420 + r * 140, f2: 95, q: 0.9, t: 0.22, v: 0.48, type: 'lowpass' });
        }
      } else if (this.gate('lmBreak', 250)) {
        // Epic rumbling stone-structure collapse: sub-bass rumble (85 -> 24 Hz) + cascading stony debris bursts over 0.8 s
        const P = this.at(x, y, z, 82);
        this.burst(P, { f: 2400 + r * 700, f2: 480, q: 1.2, t: 0.22, v: 0.82, buf: this.crackle });
        this.burst(P, { f: 1500, f2: 240, q: 1.6, t: 0.28, v: 0.72 });
        this.tone(P, { f: 85, f2: 24, t: 1.15, v: 0.96, type: 'sine', cut: 240, atk: 0.008 });
        this.burst(P, { f: 520, f2: 46, q: 0.45, t: 1.25, v: 0.94, type: 'lowpass', delay: 0.03 });
        for (let i = 0; i < 5; i++) {
          const del = 0.08 + i * 0.16 + Math.random() * 0.04;
          const decay = 1 - i * 0.12;
          this.burst(P, { f: 2100 - i * 160 + Math.random() * 500, f2: 420, q: 1.1, t: 0.28, v: 0.58 * decay, delay: del, buf: this.crackle });
          this.burst(P, { f: 980 - i * 90, f2: 180, q: 1.4, t: 0.24, v: 0.44 * decay, delay: del + 0.02 });
          if (i < 3) this.tone(P, { f: 96 - i * 14, f2: 32, t: 0.26, v: 0.46 * decay, type: 'triangle', cut: 280, atk: 0.005, delay: del + 0.03 });
        }
      }
    }
  }

  horn() { if (!this.ctx || !this.on) return; for (const [f, d] of [[146.8, 0], [220, 0.02], [293.7, 0.55]]) setTimeout(() => this.tone({ g: 1, p: 0 }, { f, f2: f * 0.997, t: 1.5, v: 0.17, cut: 1100 }), d * 1000); }

  victory() {
    if (!this.ctx || !this.on) return;
    // Resonant triumphal brass/horn chord fanfare (stereo-detuned orchestral D-major fifths & octave resolution)
    const fanfare = [
      [146.8, 0.0, 2.8, 0.16, 950, -0.22],
      [147.2, 0.01, 2.8, 0.14, 950, 0.22],
      [220.0, 0.06, 2.6, 0.14, 1250, -0.32],
      [293.7, 0.12, 0.48, 0.16, 1550, 0.0],
      [370.0, 0.54, 0.44, 0.16, 1750, -0.15],
      [440.0, 0.94, 0.52, 0.18, 1950, 0.15],
      [587.3, 1.38, 2.2, 0.17, 2200, -0.24],
      [588.9, 1.39, 2.2, 0.15, 2200, 0.24],
      [440.0, 1.38, 2.1, 0.13, 1700, 0.32],
      [370.0, 1.40, 2.1, 0.12, 1600, -0.32],
      [293.7, 1.40, 2.2, 0.14, 1300, 0.0],
    ];
    for (const [f, delay, t, v, cut, p] of fanfare) {
      this.tone({ g: 1, p }, { f, f2: f * 0.998, t, v, type: 'sawtooth', cut, atk: 0.06, delay });
    }
    // Distant rising battle-cheer wash across the valley stereo field
    this.burst({ g: 1, p: -0.45 }, { f: 520, f2: 860, q: 1.8, t: 3.1, v: 0.24, delay: 0.55, atk: 1.15 });
    this.burst({ g: 1, p: 0.45 }, { f: 610, f2: 980, q: 1.9, t: 3.2, v: 0.24, delay: 0.68, atk: 1.2 });
    this.burst({ g: 1, p: 0.0 }, { f: 1150, f2: 1750, q: 2.2, t: 2.9, v: 0.16, delay: 0.85, atk: 1.05 });
    this.burst({ g: 1, p: 0.0 }, { f: 340, f2: 460, q: 1.1, t: 3.3, v: 0.22, delay: 0.6, atk: 1.1 });
  }

  update(cam, rig, heat, paused, fireHeat = 0) {
    this.cam = cam.position; this.right.x = Math.cos(rig.now.yaw); this.right.z = -Math.sin(rig.now.yaw);
    if (!this.ctx) return;
    const n = this.ctx.currentTime, near = 40 / (40 + rig.now.dist), h = paused ? 0 : Math.min(1, heat / 90);
    this.wind.g.gain.setTargetAtTime(0.035 + 0.09 * (1 - near), n, 0.4);
    this.roar.g.gain.setTargetAtTime(h * 0.34 * (0.25 + near), n, 0.25);
    this.clash.g.gain.setTargetAtTime(h * h * 0.09 * near, n, 0.25);
    const fh = paused ? 0 : Math.min(1, Math.sqrt(Math.max(0, fireHeat) / 8));
    const fireNear = 0.25 + 0.75 * near;
    this.fireLoop.g.gain.setTargetAtTime(fh * 0.26 * fireNear, n, 0.28);
    this.fireLoop.b.frequency.setTargetAtTime(180 + fh * 190, n, 0.35);
    this.fireCrackle.g.gain.setTargetAtTime(fh * 0.22 * fireNear, n, 0.22);
    this.fireCrackle.b.frequency.setTargetAtTime(2100 + fh * 1200, n, 0.35);
  }
}
