// Presents: they keep the sleigh's momentum, the reticle shows where they will land, chimneys catch what comes close enough.
import * as THREE from '../../vendor/three.module.min.js';
import { Builder } from '../world/builder.js';
import { giftInto } from './sleigh.js';
import { lerp, clamp } from '../util/math.js';

// Thrown ahead of the team, so the window that lights up is still in view when the present lands.
export const GRAVITY = 30,
  DROP = 9,
  THROW = 23;
const PAPER = [
  ['#b3261f', '#e6bf62'],
  ['#2f6b52', '#efe2c6'],
  ['#e9dfcd', '#b3261f'],
  ['#2c5480', '#efe2c6'],
  ['#d8a23e', '#8e1f1c'],
  ['#6b3f6e', '#e6bf62'],
];
const v = new THREE.Vector3(),
  p = new THREE.Vector3();

export class Gifts {
  constructor(scene, mat, heights, homes) {
    this.heights = heights;
    this.homes = homes;
    this.live = [];
    this.pool = PAPER.map(([a, b]) => {
      const B = new Builder(0);
      B.frame(0, 0, 0);
      giftInto(B, 0, -0.35, 0, 0.8, 0, a, b, 0.55);
      return B.geometries()[0];
    });
    this.meshes = [...Array(26)].map((_, i) => {
      const m = new THREE.Mesh(this.pool[i % this.pool.length], mat);
      m.visible = false;
      scene.add(m);
      return m;
    });
    this.next = 0;
    this.assist = 4.6;
    this.wind = new THREE.Vector3();
    this.aim = { point: new THREE.Vector3(), home: null, miss: 0, time: 0 };
    this.targets = [];
  }
  start(f, out) {
    out.copy(f.vel);
    out.x += Math.sin(f.yaw) * THROW;
    out.z -= Math.cos(f.yaw) * THROW;
    out.y = out.y * 0.5 - DROP;
    return out;
  }
  /** Where a present released now would come down, and which chimney would catch it. */
  predict(f) {
    const a = this.aim;
    this.start(f, v);
    const x0 = f.pos.x,
      y0 = f.pos.y - 0.4,
      z0 = f.pos.z;
    a.home = null;
    a.miss = 1e9;
    const wx = this.wind.x,
      wz = this.wind.z;
    const at = (t) =>
        p.set(x0 + v.x * t + wx * t * t * 0.5, y0 + v.y * t - GRAVITY * t * t * 0.5, z0 + v.z * t + wz * t * t * 0.5),
      fall = (top) => {
        const d = y0 - top;
        if (d <= 0) return -1;
        return (v.y + Math.sqrt(v.y * v.y + 2 * GRAVITY * d)) / GRAVITY;
      };
    let best = 1e9;
    a.nearD = 1e9;
    for (const t of this.targets) {
      const s = fall(t.y);
      if (s < 0 || s > 5) continue;
      at(s);
      const d = Math.hypot(p.x - t.x - (t.vx || 0) * s, p.z - t.z - (t.vz || 0) * s);
      if (d < best) {
        best = d;
        a.near = t;
        a.nearD = d;
      }
      if (d < this.assist && d < a.miss) {
        a.miss = d;
        a.home = t;
        a.time = s;
      }
    }
    if (a.home) a.point.set(a.home.x + (a.home.vx || 0) * a.time, a.home.y, a.home.z + (a.home.vz || 0) * a.time);
    else {
      let t = 0;
      for (; t < 5; t += 0.035) {
        at(t);
        if (p.y < this.heights.solid(p.x, p.z)) break;
      }
      a.time = t;
      a.point.copy(p);
      a.point.y = Math.max(0.05, this.heights.solid(p.x, p.z));
    }
    a.arc = at;
    return a;
  }
  /** Let one go. A locked present is nudged so it lands exactly; the size of the nudge decides the grade. */
  drop(f, extra = {}) {
    const a = this.predict(f);
    if (!a.home && extra.home) {
      const h = extra.home,
        d = f.pos.y - 0.4 - h.y;
      if (d > 1) {
        a.home = h;
        a.miss = this.assist;
        a.time = (v.y + Math.sqrt(v.y * v.y + 2 * GRAVITY * d)) / GRAVITY;
      }
    }
    delete extra.home;
    const m = this.meshes[this.next++ % this.meshes.length],
      g = {
        m,
        pos: f.pos.clone(),
        vel: this.start(f, new THREE.Vector3()),
        t: 0,
        home: a.home,
        miss: a.miss,
        from: f.pos.y,
        speed: f.speed,
        boost: f.boosting,
        spin: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 4 - 2, Math.random() * 6 - 3),
        wx: this.wind.x,
        wz: this.wind.z,
        ...extra,
      };
    g.pos.y -= 0.4;
    if (a.home) {
      const T = a.time;
      g.fix = new THREE.Vector3(
        (a.home.x + (a.home.vx || 0) * T - g.pos.x) / T - g.wx * T * 0.5,
        0,
        (a.home.z + (a.home.vz || 0) * T - g.pos.z) / T - g.wz * T * 0.5,
      );
      a.home.pending = (a.home.pending || 0) + 1;
    }
    const same = this.live.find((q) => q.m === m);
    if (same) this.live.splice(this.live.indexOf(same), 1);
    m.visible = true;
    m.scale.setScalar(1);
    this.live.push(g);
    return g;
  }
  update(dt, on) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const g = this.live[i];
      g.t += dt;
      if (g.rest) {
        g.rest -= dt;
        const s = Math.min(1, g.rest);
        g.m.scale.setScalar(s);
        if (g.slide) {
          g.pos.addScaledVector(g.slide, dt);
          const h = this.heights.solid(g.pos.x, g.pos.z) + 0.3;
          if (g.pos.y > h + 0.1) {
            g.vy = (g.vy || 0) - 20 * dt;
            g.pos.y = Math.max(h, g.pos.y + g.vy * dt);
          } else {
            g.vy = 0;
            g.pos.y = h;
            g.slide.multiplyScalar(Math.exp(-dt * 2.4));
          }
          g.m.position.copy(g.pos);
        }
        if (g.rest <= 0) {
          g.m.visible = false;
          this.live.splice(i, 1);
        }
        continue;
      }
      if (g.fix) {
        const k = Math.min(1, dt / 0.1);
        g.vel.x += (g.fix.x + g.wx * g.t - g.vel.x) * k;
        g.vel.z += (g.fix.z + g.wz * g.t - g.vel.z) * k;
      } else {
        g.vel.x += g.wx * dt;
        g.vel.z += g.wz * dt;
      }
      g.vel.y -= GRAVITY * dt;
      g.pos.addScaledVector(g.vel, dt);
      g.m.position.copy(g.pos);
      g.m.rotation.x += g.spin.x * dt;
      g.m.rotation.y += g.spin.y * dt;
      g.m.rotation.z += g.spin.z * dt;
      if (g.home) {
        if (g.pos.y < g.home.y + 0.3) {
          g.m.visible = false;
          g.home.pending--;
          this.live.splice(i, 1);
          on.deliver(g);
        } else {
          const d = g.pos.y - g.home.y;
          if (d < 3) {
            const k = clamp(1 - d / 3) * 0.6;
            g.pos.x = lerp(g.pos.x, g.home.x, k);
            g.pos.z = lerp(g.pos.z, g.home.z, k);
          }
        }
        continue;
      }
      if (g.moving && on.catch(g)) {
        g.m.visible = false;
        this.live.splice(i, 1);
        continue;
      }
      const h = Math.max(this.heights.solid(g.pos.x, g.pos.z), 0);
      if (g.pos.y < h + 0.3) {
        const wet = h <= 0.05;
        on.miss(g, wet);
        if (wet) {
          g.m.visible = false;
          this.live.splice(i, 1);
        } else {
          g.pos.y = h + 0.3;
          const e = 1.2,
            sx = this.heights.solid(g.pos.x - e, g.pos.z) - this.heights.solid(g.pos.x + e, g.pos.z),
            sz = this.heights.solid(g.pos.x, g.pos.z - e) - this.heights.solid(g.pos.x, g.pos.z + e);
          g.slide = new THREE.Vector3(
            g.vel.x * 0.12 + clamp(sx, -3, 3) * 1.4,
            0,
            g.vel.z * 0.12 + clamp(sz, -3, 3) * 1.4,
          );
          g.rest = 5;
          g.m.position.copy(g.pos);
        }
      }
    }
  }
  clear() {
    for (const g of this.live) {
      g.m.visible = false;
      if (g.home) g.home.pending = 0;
    }
    this.live.length = 0;
  }
}
