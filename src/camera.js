import * as THREE from 'three/webgpu';
import { clamp } from './shared/noise.js';

// Orbit rig: every value eases toward a goal, so mouse, keys, touch, follow and director share one path.
export class Rig {
  constructor(camera, world) { this.c = camera; this.w = world; this.goal = { x: 0, z: 0, yaw: 0.5, pitch: 0.4, dist: 120 }; this.now = { ...this.goal, y: 3 }; this.target = new THREE.Vector3(); this.keys = new Set(); this.shake = 0; this.idle = 0; }
  set(o, snap) { Object.assign(this.goal, o); if (snap) { while (this.goal.yaw - this.now.yaw > Math.PI) this.goal.yaw -= 6.2832; Object.assign(this.now, this.goal); this.now.y = this.w.ground(this.now.x, this.now.z) + 1; } }
  orbit(dx, dy) { this.goal.yaw -= dx * 0.0052; this.goal.pitch = clamp(this.goal.pitch + dy * 0.0042, 0.015, 1.53); }
  pan(dx, dy) { const g = this.goal, k = this.now.dist * 0.00135, s = Math.sin(this.now.yaw), c = Math.cos(this.now.yaw); g.x = clamp(g.x - (dx * c + dy * s) * k, -230, 230); g.z = clamp(g.z - (-dx * s + dy * c) * k, -230, 230); }
  zoom(f, at) { const g = this.goal, d = clamp(g.dist * f, 3.2, 430), q = 1 - d / g.dist; if (at && !this.lock) { g.x = clamp(g.x + (at.x - g.x) * q * 0.9, -230, 230); g.z = clamp(g.z + (at.z - g.z) * q * 0.9, -230, 230); } g.dist = d; }
  update(dt) {
    const g = this.goal, n = this.now, K = this.keys, m = dt * n.dist * 0.75 * (K.has('shift') ? 2 : 1), s = Math.sin(n.yaw), c = Math.cos(n.yaw), mv = (a, b) => { g.x = clamp(g.x + a * m, -230, 230); g.z = clamp(g.z + b * m, -230, 230); };
    if (K.has('w') || K.has('arrowup')) mv(-s, -c); if (K.has('s') || K.has('arrowdown')) mv(s, c); if (K.has('a') || K.has('arrowleft')) mv(-c, s); if (K.has('d') || K.has('arrowright')) mv(c, -s); if (K.has('q')) g.yaw -= dt * 1.5; if (K.has('e')) g.yaw += dt * 1.5; if (K.has('r')) this.zoom(1 - dt * 1.2); if (K.has('v')) this.zoom(1 + dt * 1.2);
    const k = 1 - Math.exp(-dt * (this.soft || 9)); for (const q of ['x', 'z', 'yaw', 'pitch']) n[q] += (g[q] - n[q]) * k; n.dist *= Math.pow(g.dist / n.dist, k);
    const gy = Math.max(0, this.w.ground(n.x, n.z)) + (this.lift ?? 1.2) + Math.min(2, n.dist * 0.01); n.y += (gy - n.y) * (1 - Math.exp(-dt * 6)); this.target.set(n.x, n.y, n.z);
    const cp = Math.cos(n.pitch), p = this.c.position; p.set(n.x + Math.sin(n.yaw) * cp * n.dist, n.y + Math.sin(n.pitch) * n.dist, n.z + Math.cos(n.yaw) * cp * n.dist);
    const floor = Math.max(0.25, this.w.ground(clamp(p.x, -250, 250), clamp(p.z, -250, 250))) + 0.75; if (p.y < floor) p.y = floor;
    if (this.shake > 0.001) { const a = this.shake * Math.min(1, n.dist / 30); p.x += (Math.random() - 0.5) * a; p.y += (Math.random() - 0.5) * a; this.shake *= Math.exp(-dt * 6); }
    this.c.near = clamp(n.dist * 0.02, 0.12, 2); this.c.far = 5000; this.c.lookAt(this.target); this.c.updateProjectionMatrix(); this.c.updateMatrixWorld();
  }
}
