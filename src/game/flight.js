// Arcade flight: heading and climb follow the stick, speed trades with height, and roofs are bounced off rather than fatal.
import * as THREE from '../../vendor/three.module.min.js';
import { clamp, damp, lerp, smooth, wrapAngle } from '../util/math.js';
import { HALF } from '../world/plan.js';

export const CRUISE = 25,
  BOOST = 44,
  SLOW = 14.5;
const RADIUS = 1.15;

export class Flight {
  constructor(heights, solids) {
    this.heights = heights;
    this.solids = solids;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.reset(0, 30, 330, 0);
  }
  reset(x, y, z, yaw) {
    this.pos.set(x, y, z);
    this.yaw = yaw;
    this.pitch = 0;
    this.roll = 0;
    this.yawRate = 0;
    this.pitchRate = 0;
    this.speed = CRUISE;
    this.lift = 0;
    this.kick = 0;
    this.safe = 0;
    this.stuck = 0;
    this.parked = 0; // on the ground: above 0, and up to 1 as the team looks round
    this.wind = this.wind || new THREE.Vector3();
    this.wind.set(0, 0, 0);
    this.dust = 1;
    this.boosting = false;
    this.ribbon = 0;
    this.travel = yaw;
    this.setVel();
    this.skimT = 0;
  }
  setVel() {
    const c = Math.cos(this.pitch);
    this.vel.set(
      Math.sin(this.travel) * c * this.speed + this.wind.x,
      Math.sin(this.pitch) * this.speed + this.lift,
      -Math.cos(this.travel) * c * this.speed + this.wind.z,
    );
  }
  /** Height of whatever is below, trees counting as slightly lower than their tips. */
  floor(x, z) {
    return Math.max(this.heights.solid(x, z), this.heights.trees(x, z) - 2.6, 0);
  }
  /** One step. `on` receives events: bump, crash, brush, skim. Returns nothing. */
  step(dt, input, on) {
    const boost = input.boost && this.dust > 0.02 && this.safe < 0.6;
    this.boosting = boost || this.ribbon > 0;
    // Steering. Braking tightens the turn, boosting widens it.
    const grip = boost ? 0.82 : input.slow ? 1.42 : 1.12,
      want = input.x * grip;
    this.yawRate = damp(this.yawRate, want, Math.abs(want) > Math.abs(this.yawRate) ? 0.17 : 0.13, dt);
    this.yaw += this.yawRate * dt;
    const wantPitch = input.y * (input.y > 0 ? 0.62 : 0.72),
      old = this.pitch;
    this.pitch = damp(this.pitch, wantPitch, 0.24, dt);
    this.pitchRate = (this.pitch - old) / Math.max(dt, 1e-4);
    this.roll = damp(this.roll, -this.yawRate * 0.62 - input.x * 0.1, 0.12, dt);
    // The runners slide: travel direction trails the nose a little.
    this.travel = this.yaw - wrapAngle(this.yaw - this.travel) * Math.exp(-dt / 0.1);
    const base = this.ribbon > 0 ? 52 : boost ? BOOST : input.slow ? SLOW : CRUISE;
    this.speed = damp(this.speed, base, base > this.speed ? 0.55 : 0.8, dt);
    this.speed = clamp(this.speed - Math.sin(this.pitch) * 11 * dt, 9, 60);
    this.dust = clamp(this.dust + (boost ? -0.21 : 0.018) * dt);
    this.lift = damp(this.lift, 0, 0.45, dt);
    this.kick = damp(this.kick, 0, 0.18, dt);
    this.safe = Math.max(0, this.safe - dt);
    this.ribbon = Math.max(0, this.ribbon - dt);
    // Gentle help: rise a little when the ground ahead is coming up and nobody is asking to dive.
    const ax = this.pos.x + this.vel.x * 0.7,
      az = this.pos.z + this.vel.z * 0.7,
      ahead = this.floor(ax, az),
      need = ahead + 3.2 - (this.pos.y + this.vel.y * 0.5);
    if (need > 0 && input.y > -0.35) this.lift = Math.max(this.lift, Math.min(13, need * 1.6));
    this.setVel();
    const px = this.pos.x,
      pz = this.pos.z;
    this.pos.addScaledVector(this.vel, dt);
    // Soft walls of wind at the edge of the valley.
    const edge = Math.hypot(this.pos.x * 0.95, this.pos.z + 15);
    if (edge > 300) {
      const home = Math.atan2(-this.pos.x, this.pos.z + 15),
        d = wrapAngle(home - this.yaw),
        k = smooth(300, 350, edge);
      this.yaw += clamp(d, -1, 1) * k * 2.3 * dt;
      this.turning = k;
    } else this.turning = 0;
    if (this.pos.y > 92) {
      this.pos.y = damp(this.pos.y, 92, 0.5, dt);
      this.pitch = Math.min(this.pitch, 0.1);
    }
    this.pos.x = clamp(this.pos.x, -HALF + 4, HALF - 4);
    this.pos.z = clamp(this.pos.z, -HALF + 4, HALF - 4);
    this.collide(dt, px, pz, on);
    this.clear = this.pos.y - this.heights.solid(this.pos.x, this.pos.z);
  }
  collide(dt, px, pz, on) {
    const p = this.pos,
      h = this.heights;
    const probe = (x, z) => Math.max(h.solid(x, z), 0.2);
    const nx = Math.sin(this.yaw),
      nz = -Math.cos(this.yaw);
    // Check under the sleigh and under the lead reindeer.
    let top = Math.max(probe(p.x, p.z), probe(p.x + nx * 5.5, p.z + nz * 5.5) - 1.2) + RADIUS,
      deep = top - p.y;
    if (deep > 0) {
      if (deep > 2.4 && this.safe <= 0) {
        on('crash', deep);
        this.speed = 9;
        this.lift = 0;
        this.kick = -1;
        this.safe = 1.7;
      } else if (this.safe <= 0 && this.vel.y < -1) {
        on('bump', deep);
        this.speed *= 0.86;
        this.kick = 0.6;
        this.safe = 0.55;
      }
      if (deep > 2.4) {
        p.x = lerp(p.x, px, 0.75);
        p.z = lerp(p.z, pz, 0.75);
        p.y += Math.min(deep, 26 * dt);
        this.speed = Math.min(this.speed, 12);
      } else {
        p.y = top;
        this.lift = Math.max(this.lift, 5.5);
        this.pitch = Math.max(this.pitch, 0);
      }
    }
    const tree = h.trees(p.x, p.z);
    if (tree > p.y - 0.6 && tree > h.solid(p.x, p.z) + 2) {
      if (this.safe <= 0) {
        on('brush');
        this.speed *= 0.8;
        this.safe = 0.5;
      }
      this.lift = Math.max(this.lift, 9);
    }
    for (const s of this.solids) {
      if (p.y < s.y0 - 1.1 || p.y > s.y1 + 1.1) continue;
      let nxh = 0,
        nzh = 0,
        pen = 0,
        vertical = 0;
      if (s.kind === 'pier') {
        const dx = p.x - s.x,
          dz = p.z - s.z,
          d = Math.hypot(dx, dz) || 0.01;
        pen = s.r + 1.1 - d;
        if (pen <= 0) continue;
        nxh = dx / d;
        nzh = dz / d;
      } else if (s.kind === 'box') {
        const dx = p.x - s.x,
          dz = p.z - s.z,
          ox = s.hx + 1 - Math.abs(dx),
          oz = s.hz + 1 - Math.abs(dz);
        if (ox <= 0 || oz <= 0) continue;
        if (ox < oz) {
          pen = ox;
          nxh = Math.sign(dx);
        } else {
          pen = oz;
          nzh = Math.sign(dz);
        }
      } else {
        const dx = s.b.x - s.a.x,
          dz = s.b.z - s.a.z,
          l2 = dx * dx + dz * dz,
          t = ((p.x - s.a.x) * dx + (p.z - s.a.z) * dz) / l2;
        if (t < 0 || t > 1) continue;
        const d = Math.hypot(p.x - s.a.x - dx * t, p.z - s.a.z - dz * t);
        if (d > s.half + 0.7) continue;
        vertical = p.y > (s.y0 + s.y1) / 2 ? 1 : -1;
        pen = vertical > 0 ? s.y1 + 1.1 - p.y : p.y - s.y0 + 1.1;
        if (pen <= 0) continue;
      }
      const into = this.vel.x * nxh + this.vel.y * vertical + this.vel.z * nzh,
        hard = into < -11 && this.safe <= 0;
      if (hard) {
        on('crash', 3);
        this.speed = 10;
        this.safe = 1.7;
        this.kick = -1;
      } else if (this.safe <= 0 && into < -2) {
        on('bump', 1);
        this.speed *= 0.85;
        this.safe = 0.5;
      }
      p.x += nxh * pen;
      p.z += nzh * pen;
      p.y += vertical * pen;
      if (vertical) {
        this.lift = vertical * 5;
        this.pitch = vertical > 0 ? Math.max(0, this.pitch) : Math.min(0, this.pitch);
      } else {
        const side = Math.sign(nxh * Math.cos(this.yaw) + nzh * Math.sin(this.yaw)) || 1;
        this.yaw += side * 1.8 * dt;
        this.travel = this.yaw;
      }
    }
  }
}
