// Collectables and set pieces in the air: parcel lanterns, wish beams, aurora ribbons, the star, fireworks.
import * as THREE from '../../vendor/three.module.min.js';
import { Builder, LAYER as L, KIND as K } from '../world/builder.js';
import { G, common } from '../render/shaders.js';
import { giftInto } from './sleigh.js';
import { star } from '../world/props.js';
import { rng, smooth, curve, along, nearest, TAU } from '../util/math.js';

const part = (fn) => {
  const B = new Builder(0);
  B.frame(0, 0, 0);
  B.slot = 0;
  fn(B);
  return B.geometries()[0];
};
const ADD = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
};

/** Paper sky lanterns, each carrying a few parcels. Fly through one to restock. */
export class Lanterns {
  constructor(scene, mat, n = 30) {
    this.count = 15;
    const g = part((B) => {
      B.mat(L.plain, [1, 0.42, 0.12], K.glow);
      B.lathe(
        0,
        0,
        0,
        [
          [0.95, 0],
          [1.25, 1.1],
          [1.3, 1.9],
          [1.0, 2.5],
          [0.45, 2.85],
          [0, 2.95],
        ],
        14,
        { glow: (u, v) => 2.0 - v * 1.35 },
      );
      B.mat(L.plain, '#5a3a22');
      B.tube(
        [...Array(15)].map((_, i) => [Math.cos((i / 14) * TAU) * 0.95, 0, Math.sin((i / 14) * TAU) * 0.95]),
        0.05,
        5,
        { glow: 1 },
      );
      B.mat(L.plain, [1, 0.8, 0.4], K.glow);
      B.lathe(
        0,
        0.05,
        0,
        [
          [0, 0],
          [0.16, 0.1],
          [0.1, 0.4],
          [0, 0.6],
        ],
        8,
        { glow: 5 },
      );
      B.mat(L.plain, '#d9c9a8');
      for (const [x, z] of [
        [-0.6, 0],
        [0.6, 0],
        [0, 0.6],
      ])
        B.beam([x, 0, z], [x * 0.4, -1.3, z * 0.4], 0.03);
      giftInto(B, 0, -2.1, 0, 0.95, 0.3, '#a5281f', '#e6bf62', 1);
    });
    this.list = [...Array(n)].map((_, i) => {
      const m = new THREE.Mesh(g, mat);
      m.visible = false;
      scene.add(m);
      return { m, pos: new THREE.Vector3(), on: false, wait: 0, seed: i * 1.7 };
    });
    this.R = rng(1);
  }
  place(l, heights, cx, cz) {
    const R = this.R;
    for (let k = 0; k < 20; k++) {
      const a = R() * TAU,
        r = Math.sqrt(R()) * 215,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r * 0.85 - 18;
      if (Math.hypot(x - cx, z - cz) < 55) continue;
      if (this.list.some((o) => o !== l && o.on && Math.hypot(o.pos.x - x, o.pos.z - z) < (this.count > 15 ? 32 : 48)))
        continue;
      l.pos.set(x, Math.max(heights.solid(x, z), heights.trees(x, z)) + R.range(6, 15), z);
      l.on = true;
      l.m.visible = true;
      l.m.scale.setScalar(0.01);
      l.age = 0;
      return;
    }
  }
  reset(heights, seed, count, [x, , z]) {
    this.count = count;
    this.R = rng(seed);
    for (const l of this.list) {
      l.on = false;
      l.m.visible = false;
    }
    for (const l of this.list.slice(0, count)) this.place(l, heights, x, z);
  }
  update(dt, time, f, heights, field, take, camera) {
    for (const l of this.list.slice(0, this.count)) {
      if (!l.on) {
        l.wait -= dt;
        if (l.wait < 0) this.place(l, heights, f.pos.x, f.pos.z);
        continue;
      }
      l.age += dt;
      const p = l.pos;
      l.m.position.set(p.x + Math.sin(time * 0.5 + l.seed) * 0.7, p.y + Math.sin(time * 0.8 + l.seed) * 0.6, p.z);
      l.m.rotation.y = time * 0.3 + l.seed;
      const passed = camera ? smooth(7, 17, camera.position.distanceTo(p)) : 1;
      l.m.scale.setScalar(Math.max(0.001, Math.min(1, l.age * 1.5) * 1.15 * passed));
      field.add(p.x, p.z, 11, 0.42, 0.2, 0.07);
      if (Math.abs(p.y + 0.6 - f.pos.y) < 4.4 && Math.hypot(p.x - f.pos.x, p.z - f.pos.z) < 4.6) {
        l.on = false;
        l.m.visible = false;
        l.wait = 9;
        take(l.m.position);
      }
    }
  }
  hide() {
    for (const l of this.list) {
      l.on = false;
      l.m.visible = false;
      l.wait = 1e9;
    }
  }
}

/** Soft vertical beam over a chosen spot, with a ring that shrinks as time runs out. */
export class Beam {
  constructor(scene, color) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true);
    g.translate(0, 0.5, 0);
    this.u = { ...G, uCol: { value: new THREE.Color(...color) }, uA: { value: 0 }, uLeft: { value: 1 } };
    this.m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        ...ADD,
        vertexShader:
          'varying vec2 vU; varying float vD; varying vec3 vN,vV; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vD=smoothstep(14.,60.,distance(cameraPosition.xz,modelMatrix[3].xz)); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader:
          'varying vec2 vU; varying float vD; varying vec3 vN,vV; uniform vec3 uCol; uniform float uA,uTime; void main(){ float f=pow(abs(dot(normalize(vN.xz),normalize(vV.xz))),2.2); float s=.75+.25*sin(vU.y*40.-uTime*5.); gl_FragColor=vec4(uCol*f*s*pow(max(0.,1.-vU.y),1.6)*uA*(.12+.88*vD),0.); }',
      }),
    );
    this.m.visible = false;
    this.m.frustumCulled = false;
    this.m.renderOrder = 13;
    scene.add(this.m);
  }
  show(x, y, z, r, h, a) {
    this.m.visible = true;
    this.m.position.set(x, y, z);
    this.m.scale.set(r, h, r);
    this.u.uA.value = a;
  }
  hide() {
    this.m.visible = false;
  }
}

/** Ribbons of aurora low enough to ride. They run over rows of dark houses. */
export class Ribbons {
  constructor(scene) {
    this.u = { ...G, uA: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      ...ADD,
      vertexShader:
        'attribute vec3 aR; varying vec3 vR; varying vec3 vW; void main(){ vR=aR; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      defines: { SOFT: '1.' },
      fragmentShader: `varying vec3 vR,vW; uniform float uA; ${common} void main(){ float ends=smoothstep(0.,14.,vR.x)*smoothstep(0.,14.,vR.z-vR.x); float ray=.35+.95*vnoise(vec2(vR.x*.55-uTime*2.2,vR.y*1.2)); float h=vR.y; float a; vec3 c; if(h<0.){ float e=1.-abs(h+.5)*2.; a=.24*smoothstep(0.,.35,e)*(.6+.6*vnoise(vec2(vR.x*.25-uTime*6.,h*3.))); float chev=smoothstep(.55,.95,sin(vR.x*.55+abs(h+.5)*5.-uTime*9.)); a+=chev*.30*smoothstep(0.,.5,e); c=mix(vec3(.12,1.,.6),vec3(.5,1.,.8),chev); } else { a=.62*pow(max(0.,1.-h),1.9)*ray; c=mix(vec3(.10,1.,.55),vec3(.45,.35,1.),h); } float d=distance(cameraPosition,vW); a*=ends*uA*smoothstep(3.,22.,d)*smoothstep(420.,200.,d); gl_FragColor=vec4(c*a,0.); }`,
    });
    this.list = [];
    this.scene = scene;
  }
  clear() {
    for (const r of this.list) {
      this.scene.remove(r.mesh);
      r.mesh.geometry.dispose();
    }
    this.list.length = 0;
  }
  /** Build `count` rides from the streets with the most dark homes. */
  spawn(world, homes, heights, count = 4) {
    this.clear();
    const by = new Map();
    for (const h of homes) if (!h.lit) (by.get(h.lot.street) || by.set(h.lot.street, []).get(h.lot.street)).push(h);
    const ranked = [...by.entries()]
      .filter((e) => e[1].length > 2)
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, count);
    // With few dark houses left the light still has streets to follow.
    if (ranked.length < 3)
      for (const s of world.streets.slice(0, 5))
        if (ranked.length < 3 && !ranked.some((e) => e[0] === s.id))
          ranked.push([s.id, homes.filter((h) => h.lot.street === s.id)]);
    for (const [id, hs] of ranked) {
      const s = world.streets.find((q) => q.id === id);
      if (!s) continue;
      const sides = [-1, 1].map((k) => hs.filter((h) => Math.sign(nearest(s.line, h.x, h.z).side) === k)),
        row = sides[0].length > sides[1].length ? sides[0] : sides[1];
      const pts = row
        .map((h) => ({ h, s: nearest(s.line, h.x, h.z).s }))
        .sort((a, b) => a.s - b.s)
        .map((q) => [q.h.x, q.h.z, q.h.y + 11]);
      if (pts.length < 2) continue;
      const a = pts[0],
        b = pts[1],
        y = pts.at(-1),
        x = pts.at(-2),
        ex = (p, q, l) => {
          const d = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
          return [p[0] + ((p[0] - q[0]) / d) * l, p[1] + ((p[1] - q[1]) / d) * l, p[2] + 5];
        };
      pts.unshift(ex(a, b, 38));
      pts.push(ex(y, x, 38));
      this.add(pts, heights);
    }
  }
  add(pts, heights) {
    const line = curve(
        pts.map((p) => [p[0], p[1]]),
        3,
      ),
      ys = line.map((p) => {
        let w = 0,
          v = 0;
        for (const q of pts) {
          const d = Math.hypot(q[0] - p.x, q[1] - p.z),
            k = 1 / (d * d + 60);
          w += k;
          v += k * q[2];
        }
        return Math.max(v / w, heights.solid(p.x, p.z) + 6.5);
      });
    for (let k = 0; k < 8; k++) for (let i = 1; i < ys.length - 1; i++) ys[i] = (ys[i - 1] + ys[i] * 2 + ys[i + 1]) / 4;
    line.forEach((p, i) => {
      p.y = ys[i];
    });
    const n = line.length,
      pos = [],
      ar = [],
      idx = [],
      len = line.length_m;
    line.forEach((p, i) => {
      const s = p.s,
        W = 3.6,
        o = [
          [-W, -0.4, -1],
          [0, -0.8, -0.5],
          [W, -0.4, -0.001],
          [-W, -0.4, 0],
          [-W - 1.5, 4, 0.4],
          [-W - 2, 9, 1],
          [W, -0.4, 0],
          [W + 1.5, 4, 0.4],
          [W + 2, 9, 1],
        ];
      for (const [a, y, h] of o) {
        pos.push(p.x - p.tz * a, p.y + y, p.z + p.tx * a);
        ar.push(s, h, len);
      }
      if (i < n - 1) {
        const b = i * 9,
          c = b + 9;
        for (const [u, v] of [
          [0, 1],
          [1, 2],
          [3, 4],
          [4, 5],
          [6, 7],
          [7, 8],
        ])
          idx.push(b + u, b + v, c + v, b + u, c + v, c + u);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat);
    m.renderOrder = 14;
    this.scene.add(m);
    this.list.push({ mesh: m, line });
  }
  /** Ride whichever ribbon the sleigh is inside. */
  ride(f) {
    for (const r of this.list) {
      const q = nearest(r.line, f.pos.x, f.pos.z);
      if (q.d > 5.5) continue;
      const p = along(r.line, q.s);
      if (Math.abs(p.y - f.pos.y) > 6.5) continue;
      const dir = Math.sin(f.yaw) * p.tx - Math.cos(f.yaw) * p.tz;
      if (Math.abs(dir) < 0.55) continue;
      return { p, dir: Math.sign(dir), left: dir > 0 ? r.line.length_m - q.s : q.s };
    }
    return null;
  }
  field(field) {
    const a = this.u.uA.value;
    if (a > 0.05)
      for (const r of this.list)
        for (let s = 10; s < r.line.length_m; s += 26) {
          const p = along(r.line, s);
          field.add(p.x, p.z, 21, 0.03 * a, 0.36 * a, 0.2 * a);
        }
  }
}

export function makeStar(mat, r = 1.6) {
  const m = new THREE.Mesh(
    part((B) => {
      B.mat(L.plain, [1, 0.74, 0.3], K.glow);
      star(B, 0, 0, 0, r, 0, 2.6);
    }),
    mat,
  );
  return m;
}

/** Rockets for the finale and for a finished street. */
export class Fireworks {
  constructor(sparks) {
    this.sparks = sparks;
    this.shells = [];
    this.flash = [];
  }
  /** A rocket that arrives at `to` after `time` seconds, wherever it started. */
  aim(from, to, time, color, size = 1, kind) {
    this.shells.push({
      x: from.x,
      y: from.y,
      z: from.z,
      vx: (to.x - from.x) / time,
      vy: (to.y - from.y) / time + 10 * time,
      vz: (to.z - from.z) / time,
      t: time,
      color,
      size,
      kind,
    });
  }
  launch(x, y, z, h, color, size = 1) {
    this.shells.push({
      x,
      y,
      z,
      vy: h * 1.25,
      vx: (Math.random() - 0.5) * 6,
      vz: (Math.random() - 0.5) * 6,
      t: 1.35,
      color,
      size,
    });
  }
  /**
   * Stars leave the shell at one speed, so the burst reads as a sphere with a clean edge. Each star is a few motes
   * at falling speeds, which the eye joins into a streak.
   */
  open(s, c) {
    const kind =
        s.kind ?? (s.size < 0.9 ? 'peony' : ['peony', 'willow', 'ring', 'peony'][Math.floor(Math.random() * 4)]),
      willow = kind === 'willow',
      rays = Math.round((willow ? 46 : 54) * Math.min(1.7, s.size)),
      motes = willow ? 5 : 4,
      speed = (willow ? 27 : 31) * s.size,
      tilt = Math.random() * 6.2832,
      core = kind === 'ring' ? 0.5 : 0.36;
    for (let k = 0; k < rays; k++) {
      // Evenly spread directions (Fibonacci sphere), nudged a little.
      let y = 1 - (2 * (k + 0.5)) / rays,
        a = k * 2.39996 + tilt;
      const inner = !willow && k % 3 === 0;
      if (kind === 'ring' && !inner) {
        a = (k / rays) * 6.2832;
        y = Math.sin(a + tilt) * 0.35;
      }
      const r = Math.sqrt(Math.max(0, 1 - y * y)),
        q = speed * (inner ? core : 1) * (0.96 + Math.random() * 0.08),
        tone = inner ? [4.2, 3.2, 2] : willow ? [4.4, 2.7, 1] : c.map((v) => v * 4.2);
      for (let m = 0; m < motes; m++) {
        const f = 1 - m * (willow ? 0.13 : 0.075),
          b = 1 - m * 0.2;
        this.sparks.emit(
          s.x,
          s.y,
          s.z,
          Math.cos(a) * r * q * f,
          y * q * f + 2,
          Math.sin(a) * r * q * f,
          tone[0] * b,
          tone[1] * b,
          tone[2] * b,
          (inner ? 0.42 : 0.6) * (1 - m * 0.13) * Math.max(1, s.size * s.size * 0.85),
          (willow ? 3.1 : 1.75) * (s.size > 1.3 ? 1.2 : 1) * (0.85 + Math.random() * 0.25) * (1 - m * 0.07),
          willow ? -6.5 : -4.5,
          willow ? 1.75 : 1.55,
        );
      }
    }
  }
  update(dt, field, bang) {
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.t -= dt;
      s.vy -= 20 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      this.sparks.emit(s.x, s.y, s.z, 0, -2, 0, 1.6, 0.8, 0.3, 0.2, 0.5, -4, 1);
      if (s.t <= 0) {
        const c = s.color;
        this.open(s, c);
        this.flash.push({ x: s.x, z: s.z, c, k: 1, size: Math.max(1, s.size * 0.8) });
        this.shells.splice(i, 1);
        bang?.(s);
      }
    }
    for (let i = this.flash.length - 1; i >= 0; i--) {
      const f = this.flash[i];
      f.k -= dt * 0.85;
      if (f.k <= 0) {
        this.flash.splice(i, 1);
        continue;
      }
      const b = f.k * 0.55 * f.size;
      field.add(f.x, f.z, 95 * f.size, f.c[0] * b, f.c[1] * b, f.c[2] * b);
    }
  }
}

/**
 * What a house gives back when its lights come on: a fountain from the chimney, a wave of lamplight over the
 * neighbours, and motes that fly home to the sleigh, where the player is already looking.
 */
export class Thanks {
  constructor(sparks) {
    this.sparks = sparks;
    this.homes = [];
    this.motes = [];
  }
  clear() {
    this.homes.length = this.motes.length = 0;
  }
  /** `power` runs from 0 for a first delivery to 1 at a long combo. */
  give(at, power, special) {
    this.homes.push({ x: at.x, y: at.y + 0.5, z: at.z, t: 0, power, special });
    const n = 7 + Math.round(power * 9) + (special ? 6 : 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832 + Math.random();
      this.motes.push({
        x: at.x,
        y: at.y + 0.5,
        z: at.z,
        // The way out: up and to one side, so the motes fan open before they turn for the sleigh.
        ox: Math.cos(a) * (3 + Math.random() * 5),
        oy: 5 + Math.random() * 6,
        oz: Math.sin(a) * (3 + Math.random() * 5),
        px: at.x,
        py: at.y,
        pz: at.z,
        t: -0.05 - i * 0.022,
        dur: 0.62 + Math.random() * 0.22,
        white: special || i % 4 === 0,
      });
    }
  }
  /** Returns how many motes reached the sleigh this frame. */
  update(dt, sleigh, field) {
    if (!dt) return 0;
    for (let i = this.homes.length - 1; i >= 0; i--) {
      const h = this.homes[i];
      h.t += dt;
      const k = h.t / 0.8;
      if (k >= 1) {
        this.homes.splice(i, 1);
        continue;
      }
      const glow = (this.calm ? 0.35 : 1) * (1 - k) ** 2 * (1.5 + h.power + (h.special ? 0.8 : 0));
      field.add(h.x, h.z, 24, 1.25 * glow, 0.58 * glow, 0.2 * glow);
      field.add(h.x, h.z, 10 + 46 * Math.sqrt(k), 1.7 * glow, 0.8 * glow, 0.32 * glow, true);
      if (h.t < 0.42) {
        h.owed = (h.owed || 0) + dt * (90 + 90 * h.power);
        for (; h.owed > 1; h.owed--) {
          const a = Math.random() * 6.2832,
            r = Math.random() * 3.4,
            hot = Math.random();
          this.sparks.emit(
            h.x,
            h.y,
            h.z,
            Math.cos(a) * r,
            11 + Math.random() * (7 + 5 * h.power),
            Math.sin(a) * r,
            3.6 + hot,
            1.7 + hot * 1.3,
            0.45 + hot * 0.9,
            0.2 + Math.random() * 0.16,
            0.9 + Math.random() * 0.5,
            -21,
            0.5,
          );
        }
      }
    }
    let home = 0;
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      m.t += dt / m.dur;
      if (m.t < 0) continue;
      const k = Math.min(1, m.t),
        e = k * k * (3 - 2 * k),
        out = Math.sin(Math.min(1, k * 1.25) * Math.PI) * (1 - k * 0.35),
        x = m.x + (sleigh.x - m.x) * e + m.ox * out,
        y = m.y + (sleigh.y - m.y) * e + m.oy * out,
        z = m.z + (sleigh.z - m.z) * e + m.oz * out,
        c = m.white ? [4, 3.6, 2.6] : [4, 2.1, 0.6];
      this.sparks.emit(x, y, z, (x - m.px) / dt, (y - m.py) / dt, (z - m.pz) / dt, ...c, 0.3, 0.16, 0, 14);
      m.px = x;
      m.py = y;
      m.pz = z;
      if (k >= 1) {
        this.motes.splice(i, 1);
        home++;
      }
    }
    return home;
  }
}
