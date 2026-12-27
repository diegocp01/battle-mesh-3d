import * as THREE from 'three/webgpu';
import { clamp } from './shared/noise.js';

// Fixed-angle 3D top-view camera rig: zoom-only (no dragging, orbiting, or panning).
export class Rig {
  constructor(camera, world) {
    this.c = camera; this.w = world;
    this.goal = { x: 0, z: 0, yaw: 0.36, pitch: 0.74, dist: 112 };
    this.home = { x: 0, z: 0, dist: 112 };
    this.now = { ...this.goal, y: 3 };
    this.target = new THREE.Vector3();
    this.shake = 0;
  }
  set(o, snap) {
    Object.assign(this.goal, o);
    this.home = { x: this.goal.x, z: this.goal.z, dist: this.goal.dist };
    if (snap) {
      while (this.goal.yaw - this.now.yaw > Math.PI) this.goal.yaw -= 6.2832;
      Object.assign(this.now, this.goal);
      this.now.y = this.w.ground(this.now.x, this.now.z) + 1;
    }
  }
  // Smoothly focus the angled 3D top-view onto a world coordinate (e.g. from the tactical minimap)
  focus(x, z, dist) {
    this.goal.x = clamp(x, -175, 175);
    this.goal.z = clamp(z, -175, 175);
    if (dist !== undefined) this.goal.dist = clamp(dist, 18, 250);
    else if (this.goal.dist > 95) this.goal.dist = 82;
  }
  // Zoom in toward the hovered point, and smoothly re-center toward home as you zoom back out
  zoom(f, at) {
    const g = this.goal, prev = g.dist, d = clamp(prev * f, 18, 250);
    if (d < prev && at) {
      const q = (1 - d / prev) * 0.65;
      g.x = clamp(g.x + (at.x - g.x) * q, -175, 175);
      g.z = clamp(g.z + (at.z - g.z) * q, -175, 175);
    } else if (d > prev) {
      const span = Math.max(10, Math.max(this.home.dist, d) - prev);
      const pull = clamp((d - prev) / span, 0, 1);
      g.x += (this.home.x - g.x) * pull;
      g.z += (this.home.z - g.z) * pull;
    }
    g.dist = d;
  }
  update(dt) {
    const g = this.goal, n = this.now;
    const k = 1 - Math.exp(-dt * (this.soft || 9));
    for (const q of ['x', 'z', 'yaw', 'pitch']) n[q] += (g[q] - n[q]) * k;
    n.dist *= Math.pow(g.dist / n.dist, k);
    const gy = Math.max(0, this.w.ground(n.x, n.z)) + 1.2 + Math.min(2, n.dist * 0.01);
    n.y += (gy - n.y) * (1 - Math.exp(-dt * 6));
    this.target.set(n.x, n.y, n.z);
    const cp = Math.cos(n.pitch), p = this.c.position;
    p.set(n.x + Math.sin(n.yaw) * cp * n.dist, n.y + Math.sin(n.pitch) * n.dist, n.z + Math.cos(n.yaw) * cp * n.dist);
    const floor = Math.max(0.25, this.w.ground(clamp(p.x, -250, 250), clamp(p.z, -250, 250))) + 0.75;
    if (p.y < floor) p.y = floor;
    if (this.shake > 0.001) {
      const a = this.shake * Math.min(1, n.dist / 30);
      p.x += (Math.random() - 0.5) * a; p.y += (Math.random() - 0.5) * a;
      this.shake *= Math.exp(-dt * 6);
    }
    this.c.near = clamp(n.dist * 0.02, 0.25, 2.5); this.c.far = 5000;
    this.c.lookAt(this.target); this.c.updateProjectionMatrix(); this.c.updateMatrixWorld();
  }
}
