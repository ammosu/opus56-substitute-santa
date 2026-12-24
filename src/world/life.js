// Things that move on their own: the night train, villagers and skaters, mill sails, clock hands, the lighthouse beam.
import * as THREE from '../../vendor/three.module.min.js';
import { Builder, LAYER as L, KIND as K } from './builder.js';
import { G, common, townMaterial } from '../render/shaders.js';
import { rail, places, streets, halt } from './plan.js';
import { ground, pondY } from './terrain.js';
import { gather } from './props.js';
import { giftInto } from '../game/sleigh.js';
import { rng, along, lerp, TAU, damp } from '../util/math.js';

const part = (slot, fn) => {
  const B = new Builder(0);
  B.frame(0, 0, 0);
  B.slot = slot;
  fn(B);
  return B.geometries()[0];
};
const wheels = (B, zs, r = 0.42) => {
  for (const z of zs)
    for (const x of [-0.78, 0.78]) {
      B.mat(L.plain, '#2a2b33');
      B.tube(
        [
          [x - 0.06, r, z],
          [x + 0.06, r, z],
        ],
        r,
        10,
      );
      for (const k of [-1, 1]) {
        const n = 10;
        B.mat(L.plain, k === Math.sign(x) ? '#7a2a24' : '#2a2b33');
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU,
            b = ((i + 1) / n) * TAU,
            f = [
              [x + 0.06 * k, r, z],
              [x + 0.06 * k, r + Math.sin(a) * r, z + Math.cos(a) * r],
              [x + 0.06 * k, r + Math.sin(b) * r, z + Math.cos(b) * r],
            ];
          B.face(k > 0 ? f.reverse() : f, { glow: 0.2 });
        }
      }
    }
};

const CRUISE = 12.5,
  STOP = (halt(22.5, 0).s + rail.length_m) % rail.length_m;
export class Train {
  constructor(scene, quality) {
    this.mat = townMaterial(quality, true);
    this.mat.uniforms.uLift.value = 2;
    const add = (g) => {
      const m = new THREE.Mesh(g, this.mat);
      m.rotation.order = 'YXZ';
      scene.add(m);
      return m;
    };
    const loco = part(0, (B) => {
      B.mat(L.plain, '#234a3e');
      B.box(0, 0.75, 0, 1.9, 0.35, 6.4, { glow: 0.2 });
      B.mat(L.plain, '#1d4035');
      B.tube(
        [
          [0, 1.95, -3],
          [0, 1.95, 0.9],
        ],
        0.82,
        16,
        { glow: 0.22 },
      );
      B.mat(L.plain, '#c99a42');
      for (const z of [-2.6, -1.2, 0.2])
        B.tube(
          [
            [0, 1.95, z],
            [0, 1.95, z + 0.1],
          ],
          0.86,
          16,
          { glow: 0.4 },
        );
      B.mat(L.plain, '#22242c');
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU,
          b = ((i + 1) / n) * TAU;
        B.face(
          [
            [0, 1.95, -3.02],
            [Math.cos(b) * 0.82, 1.95 + Math.sin(b) * 0.82, -3.02],
            [Math.cos(a) * 0.82, 1.95 + Math.sin(a) * 0.82, -3.02],
          ],
          { glow: 0.3 },
        );
      }
      B.lathe(
        0,
        2.6,
        -2.3,
        [
          [0.26, 0],
          [0.22, 0.5],
          [0.24, 0.8],
          [0.42, 1.1],
          [0.4, 1.2],
          [0.2, 1.15],
        ],
        12,
        { glow: 0.2 },
      );
      B.mat(L.plain, '#c99a42');
      B.lathe(
        0,
        2.65,
        -0.9,
        [
          [0.34, 0],
          [0.34, 0.3],
          [0.2, 0.5],
          [0, 0.55],
        ],
        12,
        { glow: 0.5 },
      );
      B.mat(L.plain, [1, 0.8, 0.5], K.glow);
      B.lathe(
        0,
        2.55,
        -3.1,
        [
          [0, 0],
          [0.24, 0.05],
          [0.26, 0.3],
          [0, 0.4],
        ],
        10,
        { glow: 5 },
      );
      B.mat(L.plain, '#234a3e');
      B.box(0, 1.1, 2.1, 2.1, 1.5, 2.2, { glow: 0.3 });
      for (const x of [-0.95, 0.95]) for (const z of [1.1, 3.1]) B.box(x, 2.6, z, 0.12, 0.95, 0.12);
      B.mat(L.plain, '#8f2822');
      B.box(0, 3.5, 2.1, 2.5, 0.14, 2.7, { glow: 0.3 });
      B.drift(0, 3.62, 2.1, 2.4, 2.6, 0.22);
      B.mat(L.plain, [1, 0.55, 0.2], K.glow);
      B.box(0, 2.65, 1.1, 1.4, 0.6, 0.05, { glow: 1.6 });
      B.mat(L.plain, '#8f2822');
      B.beam([-1.05, 0.72, -3.4], [1.05, 0.72, -3.4], 0.3, 0.3, { glow: 0.3 });
      for (let i = -3; i <= 3; i++) B.beam([i * 0.3, 0.65, -3.4], [i * 0.16, 0.15, -4], 0.08, 0.08);
      wheels(B, [-2.2, -1, 0.2], 0.55);
      wheels(B, [2.2], 0.4);
      B.mat(L.plain, '#1f4a30');
      B.tube(
        [...Array(13)].map((_, i) => [Math.cos((i / 12) * TAU) * 0.42, 1.95 + Math.sin((i / 12) * TAU) * 0.42, -3.08]),
        0.1,
        6,
        { glow: 0.5 },
      );
      B.mat(L.plain, '#c8261e');
      B.box(0, 1.4, -3.2, 0.26, 0.2, 0.08, { glow: 0.6 });
    });
    const wagon = part(0, (B) => {
      B.mat(L.board, '#8a5a3c');
      B.box(0, 0.8, 0, 2.3, 0.2, 5.2, { glow: 0.2 });
      for (const x of [-1.1, 1.1]) B.box(x, 0.95, 0, 0.12, 1.1, 5.2, { glow: 0.35 });
      for (const z of [-2.55, 2.55]) B.box(0, 0.95, z, 2.3, 1.1, 0.12, { glow: 0.35 });
      B.drift(0, 0.98, 0, 2, 4.9, 0.26);
      wheels(B, [-1.7, 1.7]);
      B.mat(L.plain, [1, 0.55, 0.18], K.glow);
      for (const x of [-1.17, 1.17]) for (const z of [-2.2, 0, 2.2]) B.box(x, 2.0, z, 0.12, 0.16, 0.12, { glow: 4 });
      for (const x of [-1.17, 1.17]) {
        B.mat(L.plain, '#c99a42');
        B.beam([x, 2.07, -2.55], [x, 2.07, 2.55], 0.06, 0.06, { glow: 0.6 });
      }
    });
    const fullGift = part(0, (B) => {
      const R = rng(4),
        c = [
          ['#b3261f', '#e6bf62'],
          ['#2f6b52', '#efe2c6'],
          ['#2c5480', '#efe2c6'],
          ['#d8a23e', '#8e1f1c'],
        ];
      for (let i = 0; i < 9; i++) {
        const k = R.pick(c);
        giftInto(
          B,
          lerp(-0.7, 0.7, (i % 3) / 2) + R.range(-0.1, 0.1),
          1.05 + (i > 5 ? 0.2 : 0),
          lerp(-1.8, 1.8, Math.floor(i / 3) / 2) + R.range(-0.2, 0.2),
          R.range(0.55, 0.85),
          R() * 3,
          k[0],
          k[1],
          0.7,
        );
      }
    });
    const coach = part(0, (B) => {
      B.mat(L.board, '#8f2f28');
      B.box(0, 0.8, 0, 2.3, 2.2, 6.4, { glow: 0.25 });
      B.mat(L.plain, '#e8d8b8');
      for (const x of [-1.17, 1.17]) B.box(x, 1.75, 0, 0.04, 0.08, 6.3, { glow: 0.4 });
      for (const x of [-1, 1])
        for (let i = 0; i < 5; i++) {
          B.mat(L.plain, '#ffcf96', K.window);
          const z = lerp(-2.5, 2.5, i / 4),
            f = [
              [x * 1.17, 1.9, z + 0.42 * x],
              [x * 1.17, 1.9, z - 0.42 * x],
              [x * 1.17, 2.75, z - 0.42 * x],
              [x * 1.17, 2.75, z + 0.42 * x],
            ];
          B.face(f, {
            uv: [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
            ao: (i * 0.37 + (x > 0 ? 0.2 : 0)) % 1,
            glow: 1,
          });
        }
      B.mat(L.plain, '#3c3a46');
      B.box(0, 3, 0, 2.5, 0.2, 6.7);
      B.drift(0, 3.18, 0, 2.4, 6.6, 0.3);
      wheels(B, [-2.2, 2.2]);
    });
    this.cars = [
      [loco, 0],
      [wagon, 7.0],
      [wagon, 13.2],
      [wagon, 19.4],
      [coach, 26.2],
    ].map(([g, off]) => ({ m: add(g), off }));
    this.wagons = this.cars.slice(1, 4);
    for (const w of this.wagons) {
      w.load = add(fullGift);
      w.load.visible = false;
      w.full = false;
    }
    this.s = 120;
    this.speed = CRUISE;
    this.wait = 0;
    this.off = false;
    this.puff = 0;
    this.vel = new THREE.Vector3();
  }
  reset() {
    for (const w of this.wagons) {
      w.full = false;
      w.load.visible = false;
    }
  }
  update(dt, field, sparks) {
    const len = rail.length_m,
      ahead = (STOP - this.s + len) % len;
    // Brake into the station, stand for a few seconds, whistle and pull out again.
    if (this.wait > 0) {
      this.speed = 0;
      if ((this.wait -= dt) <= 0) {
        this.off = true;
        this.whistle?.(this.cars[0]);
      }
    } else if (!this.off && ahead < 0.4) this.wait = 7;
    else {
      if (this.off && ahead > 20 && ahead < len - 20) this.off = false;
      const v = this.off ? CRUISE : Math.min(CRUISE, Math.sqrt(2 * 1.15 * ahead) + 0.35);
      this.speed = Math.min(v, this.speed + 1.5 * dt);
    }
    this.s = (this.s + this.speed * dt) % len;
    for (const c of this.cars) {
      const s = (((this.s - c.off) % len) + len) % len,
        p = along(rail, (s + 1.8) % len),
        q = along(rail, (((s - 1.8) % len) + len) % len);
      c.m.position.set((p.x + q.x) / 2, (p.y + q.y) / 2 + 0.2, (p.z + q.z) / 2);
      c.m.rotation.set(Math.atan2(p.y - q.y, 3.6), Math.atan2(-(p.x - q.x), -(p.z - q.z)), 0);
      c.x = c.m.position.x;
      c.y = c.m.position.y;
      c.z = c.m.position.z;
      if (c.load) {
        c.load.position.copy(c.m.position);
        c.load.rotation.copy(c.m.rotation);
        // An open wagon can be aimed at like a chimney, only it keeps moving.
        const t = (c.target ??= { wagon: c, lit: false, pending: 0 }),
          run = this.speed / 3.6;
        t.x = c.x;
        t.y = c.y + 1.5;
        t.z = c.z;
        t.vx = (p.x - q.x) * run;
        t.vz = (p.z - q.z) * run;
      }
    }
    const h = this.cars[0],
      fx = -Math.sin(h.m.rotation.y),
      fz = -Math.cos(h.m.rotation.y);
    this.vel.set(fx * this.speed, 0, fz * this.speed);
    field.add(h.x + fx * 10, h.z + fz * 10, 13, 0.75, 0.55, 0.3);
    field.add(this.cars[4].x, this.cars[4].z, 9, 0.55, 0.32, 0.13);
    field.add(this.wagons[1].x, this.wagons[1].z, 11, 0.4, 0.22, 0.09);
    this.puff -= dt;
    if (this.puff < 0) {
      this.puff = 0.05;
      sparks.emit(
        h.x + fx * 2.3,
        h.y + 3.9,
        h.z + fz * 2.3,
        fx * 4 + Math.random() - 0.5,
        4 + Math.random() * 2,
        fz * 4 + Math.random() - 0.5,
        0.32,
        0.12,
        0.04,
        0.12,
        0.8,
        -1,
        1,
      );
      this.steam?.(h.x + fx * 2.3, h.y + 3.8, h.z + fz * 2.3, fx * this.speed, fz * this.speed);
    }
  }
  /** Wagon that a present at p has fallen into, if any. */
  catch(p) {
    for (const w of this.wagons) {
      if (w.full) continue;
      const dx = p.x - w.x,
        dz = p.z - w.z,
        c = Math.cos(w.m.rotation.y),
        s = Math.sin(w.m.rotation.y),
        lx = dx * c - dz * s,
        lz = dx * s + dz * c;
      if (Math.abs(lx) < 2.6 && Math.abs(lz) < 3.6 && p.y < w.y + 2.4 && p.y > w.y - 1.5) return w;
    }
    return null;
  }
}

// Villagers: one small figure drawn many times; the shader walks, waves and skates it.
export class Villagers {
  constructor(scene, quality) {
    const R = rng(818),
      g0 = part(0, (B) => {
        const body = (c, fn) => {
          B.mat(L.plain, c);
          fn();
        };
        body([1, 1, 1], () =>
          B.lathe(
            0,
            0.32,
            0,
            [
              [0.34, 0],
              [0.33, 0.25],
              [0.24, 0.62],
              [0.13, 0.82],
              [0, 0.84],
            ],
            9,
          ),
        );
        body('#e2b08c', () =>
          B.lathe(
            0,
            1.13,
            0,
            [
              [0, 0],
              [0.13, 0.05],
              [0.165, 0.17],
              [0.1, 0.3],
              [0, 0.33],
            ],
            8,
          ),
        );
        body([0.02, 0.9, 0.02], () => {
          B.lathe(
            0,
            1.32,
            0,
            [
              [0.175, 0],
              [0.18, 0.08],
              [0.12, 0.2],
              [0, 0.26],
            ],
            8,
          );
          B.lathe(
            0,
            1.55,
            0,
            [
              [0, 0],
              [0.055, 0.03],
              [0.055, 0.08],
              [0, 0.11],
            ],
            6,
          );
          B.lathe(
            0,
            1.07,
            0,
            [
              [0.17, 0],
              [0.19, 0.05],
              [0.15, 0.11],
            ],
            8,
          );
        });
        body('#2b2730', () => {
          for (const x of [-0.1, 0.1]) B.box(x, 0, 0, 0.12, 0.36, 0.16);
        });
      });
    const arm = part(0, (B) => {
      B.mat(L.plain, [1, 1, 1]);
      B.tube(
        [
          [0.2, 1.02, 0],
          [0.33, 0.85, 0.04],
          [0.34, 0.62, 0.1],
        ],
        (v) => 0.075,
        6,
      );
    });
    const n0 = g0.attributes.position.count,
      merge = (name, size) => {
        const a = g0.attributes[name].array,
          b = arm.attributes[name].array,
          out = new a.constructor(a.length + b.length * 2);
        out.set(a);
        out.set(b, a.length);
        const c = b.slice();
        if (name === 'position' || name === 'normal') for (let i = 0; i < c.length; i += size) c[i] = -c[i];
        out.set(c, a.length + b.length);
        return out;
      };
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(merge('position', 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(merge('normal', 4), 4, true));
    g.setAttribute('aColor', new THREE.BufferAttribute(merge('aColor', 4), 4, true));
    const m = arm.attributes.position.count,
      limb = new Float32Array(n0 + m * 2);
    limb.fill(1, n0, n0 + m);
    limb.fill(-1, n0 + m);
    g.setAttribute('aLimb', new THREE.BufferAttribute(limb, 1));
    const i0 = [...g0.index.array],
      i1 = [...arm.index.array];
    g.setIndex([...i0, ...i1.map((v) => v + n0), ...i1.map((v) => v + n0 + m)]);
    const list = [],
      put = (x, z, yaw, mode, a = 0, b = 0, slot = 0) =>
        list.push({
          x,
          y: ground(x, z),
          z,
          yaw,
          mode,
          a,
          b,
          slot,
          size: R.chance(0.3) ? R.range(0.62, 0.8) : R.range(0.95, 1.1),
        });
    for (let i = 0; i < 34; i++) {
      const a = R() * TAU,
        r = R.chance(0.5) ? R.range(14.6, 16.4) : R.range(8, 24);
      put(Math.sin(a) * r, Math.cos(a) * r, R() * TAU, R.chance(0.5) ? 1 : 0, R.range(0.4, 0.9), R() * TAU);
    }
    for (let i = 0; i < 16; i++)
      list.push({
        x: places.pond.x,
        y: pondY() + 0.03,
        z: places.pond.z,
        yaw: 0,
        mode: 2,
        a: R.range(5, 21),
        b: R() * TAU,
        slot: 0,
        size: R.range(0.7, 1.1),
      });
    for (const s of streets)
      for (let at = 8; at < s.line.length_m - 4; at += R.range(9, 17)) {
        const p = along(s.line, at),
          k = R.chance(0.5) ? 1 : -1,
          o = s.half * 0.72;
        put(
          p.x - p.tz * o * k,
          p.z + p.tx * o * k,
          Math.atan2(p.tx, p.tz) + (R.chance(0.5) ? Math.PI : 0),
          1,
          R.range(0.5, 1),
          R() * TAU,
        );
        if (R.chance(0.4)) put(p.x - p.tz * (o * k + 1), p.z + p.tx * (o * k + 1), R() * TAU, 0, 0, R() * TAU);
      }
    // Around the fire by the rink, and at the counters next to it.
    if (gather.fire)
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785 + 0.2 * Math.sin(i * 9),
          r = 2.1 + 0.3 * Math.sin(i * 4);
        put(gather.fire.x + Math.sin(a) * r, gather.fire.z + Math.cos(a) * r, a + Math.PI, 0, 0, R() * TAU);
      }
    for (const c of gather.counters)
      for (const k of [-0.9, 0.3, 1.1])
        put(
          c.x + Math.sin(c.yaw) * 2.6 + Math.cos(c.yaw) * k,
          c.z + Math.cos(c.yaw) * 2.6 - Math.sin(c.yaw) * k,
          c.yaw + Math.PI + k * 0.4,
          0,
          0,
          R() * TAU,
        );
    // Passengers on the platform, most of them looking out for the train.
    for (let i = 0; i < 11; i++) {
      const p = halt(-7.6 + i * 2.9 + Math.sin(i * 7) * 0.8, i % 4 ? 2.9 + 0.35 * Math.sin(i * 5) : 5.3);
      put(p.x, p.z, Math.atan2(p.tz, -p.tx) + Math.sin(i * 3) * 0.7, 0, 0, R() * TAU);
      list.at(-1).y = p.y;
    }
    this.count = list.length;
    const A = new Float32Array(list.length * 4),
      Bq = new Float32Array(list.length * 4),
      C = new Float32Array(list.length * 3),
      coats = [
        [0.5, 0.07, 0.05],
        [0.06, 0.18, 0.22],
        [0.42, 0.24, 0.06],
        [0.08, 0.2, 0.11],
        [0.32, 0.12, 0.2],
        [0.5, 0.4, 0.28],
        [0.1, 0.12, 0.3],
      ];
    list.forEach((v, i) => {
      A.set([v.x, v.y, v.z, v.yaw], i * 4);
      Bq.set([v.mode, v.a, v.b, v.size], i * 4);
      C.set(R.pick(coats), i * 3);
    });
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4));
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(Bq, 4));
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 3));
    g.instanceCount = list.length;
    this.u = { ...G, uCheer: { value: new THREE.Vector4(0, 0, 0, 0) }, uSleighAt: { value: new THREE.Vector3() } };
    const m2 = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        side: THREE.DoubleSide,
        defines: { SOFT: '1.4' },
        vertexShader: `attribute vec4 aColor,aA,aB; attribute vec3 aC; attribute float aLimb; varying vec3 vW,vN,vC; uniform vec3 uSleighAt; ${common}
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
void main(){ vec3 p=position,n=normal; vec4 at=aA; float ph=aB.z, t=uTime; float yaw=at.w; vec3 base=at.xyz; float near=smoothstep(46.,24.,distance(base,uSleighAt));
  if(aB.x>1.5){ float a=ph+t*(3.2/aB.y)*(fract(ph*3.)>.5?1.:-1.); float dir=fract(ph*3.)>.5?1.:-1.; base.xz+=vec2(sin(a),cos(a))*aB.y; base.x+=sin(t*.3+ph)*1.5; yaw=a+dir*1.5708; p.y+=0.; p.xy=rot(sin(t*2.4+ph)*.13)*p.xy; p.yz=rot(-.16)*p.yz; }
  else if(aB.x>.5){ float w=sin(t*.23*aB.y+ph); base.xz+=vec2(sin(at.w),cos(at.w))*w*5.; yaw+=cos(t*.23*aB.y+ph)>0.?0.:3.1416; p.y+=abs(sin(t*4.2+ph))*.05; p.xy=rot(sin(t*4.2+ph)*.06)*p.xy; }
  else p.xy=rot(sin(t*.9+ph)*.03)*p.xy;
  // Look up and wave as the sleigh goes over.
  if(near>.01){ vec2 d=uSleighAt.xz-base.xz; float want=atan(d.x,d.y); yaw=mix(yaw,yaw+atan(sin(want-yaw),cos(want-yaw)),near); p.y+=near*abs(sin(t*7.+ph))*.13; if(abs(aLimb)>.5){ vec3 q=p-vec3(.2*aLimb,1.02,0.); q.xy=rot(-aLimb*(2.3+.45*sin(t*11.+ph))*near)*q.xy; p=q+vec3(.2*aLimb,1.02,0.); } }
  p*=aB.w; p.xz=rot(-yaw)*p.xz; n.xz=rot(-yaw)*n.xz; p.x=-p.x; n.x=-n.x; p.x=-p.x; n.x=-n.x;
  vC=aColor.rgb*aColor.rgb; if(min(vC.r,min(vC.g,vC.b))>.9) vC=aC; else if(vC.g>.7&&vC.r<.1) vC=mix(aC.gbr*1.8,vec3(.6,.08,.06),step(.5,fract(ph*5.)));
  vW=base+p; vN=normalize(n); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
        fragmentShader: `varying vec3 vW,vN,vC; ${common} void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 c=lightAll(vC,N,N,vW,.6,1.,.1); vec3 V=normalize(cameraPosition-vW); c+=pow(1.-max(0.,dot(N,V)),3.)*uMoon*.18; gl_FragColor=vec4(applyFog(c,vW),1.); }`,
      }),
    );
    m2.frustumCulled = false;
    scene.add(m2);
    this.mesh = m2;
  }
}

/** Clock hands, mill sails and the lighthouse beam. */
export class Works {
  constructor(scene, world, quality) {
    this.world = world;
    const mat = world.townMaterial,
      dark = '#17141c';
    const hand = (l, w) =>
      part(world.slots.street.main, (B) => {
        B.mat(L.plain, dark);
        B.box(0, -0.4, 0, w, l + 0.4, 0.06);
        B.box(0, l * 0.55, 0, w * 1.9, l * 0.16, 0.05);
      });
    const hg = hand(1.35, 0.2),
      mg = hand(2.15, 0.13);
    this.hands = world.dials.map((d) => {
      const g = new THREE.Group(),
        h = new THREE.Mesh(hg, mat),
        m = new THREE.Mesh(mg, mat);
      m.position.z = 0.05;
      g.add(h, m);
      g.position.set(d.x, d.y, d.z);
      g.rotation.y = d.yaw;
      scene.add(g);
      return { h, m };
    });
    const M = world.mill;
    this.sails = new THREE.Mesh(M.S.geometries()[0], mat);
    this.sails.position.set(...M.at);
    this.sails.rotation.order = 'YXZ';
    scene.add(this.sails);
    this.sailSpeed = 0;
    this.minutes = 0;
    const cone = new THREE.CylinderGeometry(0.5, 13, 150, 20, 1, true);
    cone.translate(0, -75, 0);
    cone.rotateX(-Math.PI / 2);
    this.beam = new THREE.Mesh(
      cone,
      new THREE.ShaderMaterial({
        uniforms: { ...G, uOn: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        vertexShader:
          'varying float vZ; varying vec3 vN,vV; void main(){ vZ=abs(position.z)/150.; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader:
          'varying float vZ; varying vec3 vN,vV; uniform float uOn; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),1.6); gl_FragColor=vec4(vec3(1.,.8,.5)*f*pow(max(0.,1.-vZ),2.2)*.34*uOn,0.); }',
      }),
    );
    this.beam.position.set(places.light.x, 25.8, places.light.z);
    this.beam.renderOrder = 13;
    scene.add(this.beam);
  }
  update(dt, time, field) {
    const L = this.world.levels,
      m = this.minutes;
    for (const { h, m: mm } of this.hands) {
      h.rotation.z = (-m / 720) * TAU;
      mm.rotation.z = (-m / 60) * TAU;
    }
    this.sailSpeed = damp(this.sailSpeed, L[this.world.slots.street.mill * 4] > 0.5 ? 0.62 : 0.05, 2, dt);
    this.sails.rotation.z -= this.sailSpeed * dt;
    const on = L[this.world.slots.street.lake * 4];
    this.beam.visible = on > 0.02;
    this.beam.material.uniforms.uOn.value = on;
    this.beam.rotation.set(-0.045, time * 0.42, 0, 'YXZ');
    if (on > 0.02) {
      const a = this.beam.rotation.y,
        dx = -Math.sin(a),
        dz = -Math.cos(a);
      for (let i = 1; i < 6; i++)
        field.add(
          places.light.x + dx * i * 24,
          places.light.z + dz * i * 24,
          9 + i * 3.5,
          0.3 * on,
          0.23 * on,
          0.14 * on,
        );
    }
  }
}
