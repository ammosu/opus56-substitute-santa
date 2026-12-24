// Chase camera: low behind the runners, so the town and the landing mark stay in view beneath the team.
import * as THREE from '../../vendor/three.module.min.js';
import { damp, lerp, clamp, wrapAngle } from '../util/math.js';

export class Chase {
  constructor(camera, heights, solids = []) {
    this.c = camera;
    this.heights = heights;
    this.solids = solids;
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.shake = 0;
    this.fov = 60;
    this.roll = 0;
    this.calm = false;
    this.back = 11.5;
  }
  snap(f) {
    this.yaw = f.yaw;
    this.pitch = f.pitch;
    this.y = f.pos.y;
    this.roll = 0;
    this.shake = 0;
    this.spring = 0;
  }
  update(dt, f, aspect, time) {
    const tall = clamp((1.15 - aspect) / 0.6);
    this.yaw = f.yaw - wrapAngle(f.yaw - this.yaw) * Math.exp(-dt / 0.16);
    this.pitch = damp(this.pitch, f.pitch, 0.2, dt);
    this.roll = damp(this.roll, f.roll * (this.calm ? 0.12 : 0.34), 0.16, dt);
    this.spring = damp(this.spring || 0, clamp((f.speed - 25) / 20, -0.6, 1.2), 0.35, dt);
    this.nod = damp(this.nod || 0, 0, 0.55, dt);
    this.dip = damp(this.dip || 0, this.calm ? 0 : this.nod, 0.12, dt);
    const back = 12 + this.spring * 1.6 + tall * 3.5 + this.dip * 1.4,
      up = 3.8 + tall * 1.4 + this.dip * 0.9,
      p = this.pitch * 0.72,
      cp = Math.cos(p);
    this.pos.set(
      f.pos.x - Math.sin(this.yaw) * back * cp,
      f.pos.y + up - Math.sin(p) * back,
      f.pos.z + Math.cos(this.yaw) * back * cp,
    );
    // Never inside a house: look for roofs between the runners and the lens and climb over them.
    let floor = this.heights.solid(this.pos.x, this.pos.z) + 1.6;
    for (const k of [0.35, 0.7]) {
      const x = lerp(f.pos.x, this.pos.x, k),
        z = lerp(f.pos.z, this.pos.z, k),
        top = this.heights.solid(x, z) + 0.7;
      floor = Math.max(floor, f.pos.y + (top - f.pos.y) / k);
    }
    floor = Math.min(floor, Math.max(f.pos.y + 14, this.heights.solid(this.pos.x, this.pos.z) + 1.6));
    if (this.pos.y < floor) this.pos.y = floor;
    // Viaducts and the belfry are not in the height map: stay on the sleigh's side of them.
    let roof = 1e9;
    for (const s of this.solids) {
      if (s.kind !== 'deck' || Math.abs(s.a.x - this.pos.x) > 40 || Math.abs(s.a.z - this.pos.z) > 40) continue;
      const dx = s.b.x - s.a.x,
        dz = s.b.z - s.a.z,
        t = ((this.pos.x - s.a.x) * dx + (this.pos.z - s.a.z) * dz) / (dx * dx + dz * dz);
      if (t < -0.1 || t > 1.1 || Math.hypot(this.pos.x - s.a.x - dx * t, this.pos.z - s.a.z - dz * t) > s.half + 1.6)
        continue;
      if (f.pos.y > (s.y0 + s.y1) / 2) floor = Math.max(floor, s.y1 + 1.6);
      else roof = Math.min(roof, s.y0 - 0.7);
    }
    if (this.pos.y < floor) this.pos.y = floor;
    if (this.pos.y > roof) this.pos.y = roof;
    this.lift = damp(this.lift ?? this.pos.y, this.pos.y, this.pos.y > (this.lift ?? 0) ? 0.05 : 0.16, dt);
    if (Math.abs(this.lift - this.pos.y) > 8) this.lift = this.pos.y;
    const y = Math.min(Math.max(floor, this.lift), roof);
    const down = -0.262 - tall * 0.03 - this.dip * 0.05,
      a = this.pitch * 0.8 + down;
    this.look.set(
      this.pos.x + Math.sin(this.yaw + f.yawRate * 0.11) * 30 * Math.cos(a),
      y + Math.sin(a) * 30,
      this.pos.z - Math.cos(this.yaw + f.yawRate * 0.11) * 30 * Math.cos(a),
    );
    this.shake = damp(this.shake, 0, 0.22, dt);
    const s = this.calm ? 0 : this.shake;
    this.c.position.set(
      this.pos.x + Math.sin(time * 61) * s * 0.35,
      y + Math.sin(time * 73 + 1) * s * 0.35,
      this.pos.z + Math.sin(time * 67 + 2) * s * 0.35,
    );
    this.c.up.set(0, 1, 0);
    this.c.lookAt(this.look);
    this.c.rotateZ(this.roll);
    const fov = lerp(62, 76, tall) + (this.calm ? 0 : this.spring * 11);
    if (Math.abs(fov - this.c.fov) > 0.01) {
      this.c.fov = fov;
      this.c.updateProjectionMatrix();
    }
  }
}
