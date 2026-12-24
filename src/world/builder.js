// Geometry builder: everything static in town is written into one vertex format and split into map tiles.
// Per vertex: position, normal, colour (+ ambient occlusion in alpha), uv in metres, and info = (layer + 16 * kind, light slot, height above ground, glow).
import * as THREE from '../../vendor/three.module.min.js';

export const LAYER = {
  plaster: 0,
  brick: 1,
  stone: 2,
  board: 3,
  beam: 4,
  slate: 5,
  snow: 6,
  cobble: 7,
  log: 8,
  plain: 9,
};
export const KIND = { solid: 0, window: 1, glow: 2, snow: 3, sign: 4, moving: 5 };

class Buf {
  constructor(T, n = 4096) {
    this.a = new T(n);
    this.n = 0;
  }
  push(...v) {
    if (this.n + v.length > this.a.length) {
      const b = new this.a.constructor(this.a.length * 2);
      b.set(this.a);
      this.a = b;
    }
    for (let i = 0; i < v.length; i++) this.a[this.n++] = v[i];
  }
  done() {
    return this.a.slice(0, this.n);
  }
}
const col = new THREE.Color();
const linear = new Map();
/** '#rrggbb' to linear RGB, cached. */
export function rgb(hex) {
  let c = linear.get(hex);
  if (!c) {
    col.set(hex);
    linear.set(hex, (c = [col.r, col.g, col.b]));
  }
  return c;
}

export class Builder {
  constructor(tile = 90) {
    this.tile = tile;
    this.tiles = new Map();
    this.layer = 0;
    this.kind = 0;
    this.slot = 0;
    this.glow = 0;
    // Set while adding trim too small to see from far off; it is kept apart so distant blocks can leave it out.
    this.fine = false;
    this.color = [1, 1, 1];
    this.frame(0, 0, 0, 0);
  }
  /** Local frame: +x along the width, +y up, +z towards the front. `warp` bends the whole object a little. */
  frame(x, y, z, yaw = 0, warp = null, scale = 1) {
    this.ox = x;
    this.oy = y;
    this.oz = z;
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
    this.warp = warp;
    this.k = scale;
    this.base = y;
    const key = this.tile ? Math.floor(x / this.tile) + ',' + Math.floor(z / this.tile) : 'all';
    this.t = this.tiles.get(key);
    if (!this.t)
      this.tiles.set(
        key,
        (this.t = {
          p: new Buf(Float32Array),
          n: new Buf(Int8Array),
          c: new Buf(Uint8Array),
          u: new Buf(Float32Array),
          f: new Buf(Float32Array),
          i: new Buf(Uint32Array),
          d: new Buf(Uint32Array),
          v: 0,
        }),
      );
    return this;
  }
  get index() {
    return this.fine ? this.t.d : this.t.i;
  }
  /** Run `fn` with everything it adds counted as fine trim. */
  trim(fn) {
    const was = this.fine;
    this.fine = true;
    fn();
    this.fine = was;
  }
  mat(layer, color, kind = 0) {
    this.layer = layer;
    this.kind = kind;
    this.color = typeof color === 'string' ? rgb(color) : color;
    return this;
  }
  at(p) {
    let [x, y, z] = p;
    if (this.warp) [x, y, z] = this.warp(x, y, z);
    x *= this.k;
    y *= this.k;
    z *= this.k;
    return [this.ox + x * this.c + z * this.s, this.oy + y, this.oz - x * this.s + z * this.c];
  }
  vert(w, n, uv, ao = 1, glow = this.glow, tint = 1) {
    const t = this.t,
      c = this.color,
      q = (v) => Math.min(255, Math.round(Math.sqrt(Math.max(0, v * tint)) * 255));
    t.p.push(w[0], w[1], w[2]);
    t.n.push(n[0] * 127, n[1] * 127, n[2] * 127, 0);
    t.c.push(q(c[0]), q(c[1]), q(c[2]), Math.round(Math.min(1, Math.max(0, ao)) * 255));
    t.u.push(uv[0], uv[1]);
    t.f.push(this.layer + 16 * this.kind, this.slot, w[1] - this.base, glow);
    return t.v++;
  }
  /** Flat polygon, counter-clockwise seen from outside. ao may be one value or one per corner. */
  face(pts, { uv, ao = 1, glow, tint = 1 } = {}) {
    const w = pts.map((p) => this.at(p)),
      [a, b, c] = w;
    let n = cross(sub(b, a), sub(c, a));
    if (len(n) < 1e-7 && w[3]) n = cross(sub(c, a), sub(w[3], a));
    n = norm(n);
    const l = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
    const flat =
      uv ||
      pts.map((p) =>
        Math.abs(l[1]) > 0.75 ? [p[0], p[2]] : Math.abs(l[0]) > Math.abs(l[2]) ? [p[2], p[1]] : [p[0], p[1]],
      );
    const k = w.map((q, i) =>
      this.vert(
        q,
        n,
        flat[i],
        ao.length ? ao[i] : ao,
        glow === undefined ? this.glow : glow.length ? glow[i] : glow,
        tint,
      ),
    );
    for (let i = 1; i < k.length - 1; i++) this.index.push(k[0], k[i], k[i + 1]);
  }
  /** Axis-aligned box centred on x,z with its base at y. `skip` lists faces to leave out: any of 'tbnsew'. */
  box(x, y, z, w, h, d, { skip = '', ao = 1, taper = 1, turn = 0, glow, tint, grain } = {}) {
    const a = w / 2,
      b = d / 2,
      a2 = a * taper,
      b2 = b * taper,
      cs = Math.cos(turn),
      sn = Math.sin(turn),
      R = (px, py, pz) => [x + px * cs + pz * sn, y + py, z - px * sn + pz * cs];
    const v = [
      R(-a, 0, b),
      R(a, 0, b),
      R(a, 0, -b),
      R(-a, 0, -b),
      R(-a2, h, b2),
      R(a2, h, b2),
      R(a2, h, -b2),
      R(-a2, h, -b2),
    ];
    const o = { ao, glow, tint },
      long = grain && (h > w && h > d ? 'y' : w > d ? 'x' : 'z');
    const put = (f, q, uw, uh) => {
      if (skip.includes(f)) return;
      const uv = grain
        ? uw > uh
          ? [
              [0, 0],
              [uw, 0],
              [uw, uh],
              [0, uh],
            ]
          : [
              [0, uw],
              [0, 0],
              [uh, 0],
              [uh, uw],
            ]
        : undefined;
      this.face(
        q.map((i) => v[i]),
        { ...o, uv },
      );
    };
    put('s', [0, 1, 5, 4], w, h);
    put('n', [2, 3, 7, 6], w, h);
    put('e', [1, 2, 6, 5], d, h);
    put('w', [3, 0, 4, 7], d, h);
    put('t', [4, 5, 6, 7], w, d);
    put('b', [3, 2, 1, 0], w, d);
    return long;
  }
  /** A beam between two points. */
  beam(p, q, w, d = w, opt = {}) {
    const dir = norm(sub(q, p)),
      up = Math.abs(dir[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0],
      sx = norm(cross(dir, up)),
      sy = cross(sx, dir),
      L = len(sub(q, p));
    const corner = (o, i, j) => [0, 1, 2].map((k) => o[k] + (sx[k] * i * w) / 2 + (sy[k] * j * d) / 2);
    const ring = (o) => [corner(o, -1, -1), corner(o, 1, -1), corner(o, 1, 1), corner(o, -1, 1)],
      a = ring(p),
      b = ring(q);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4,
        s = i % 2 ? d : w;
      this.face([a[j], a[i], b[i], b[j]], {
        uv: [
          [0, s],
          [0, 0],
          [L, 0],
          [L, s],
        ],
        ...opt,
      });
    }
    if (!opt.open) {
      this.face([a[3], a[2], a[1], a[0]].reverse().reverse(), opt);
      this.face([b[0], b[1], b[2], b[3]], opt);
    }
  }
  /** Smooth grid surface. fn(u, v) returns a local point; normals come from neighbouring points. */
  sheet(nu, nv, fn, { closeU = false, ao, glow, tint, flip = false, uv } = {}) {
    const pts = [],
      id = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(this.at(fn(i / nu, j / nv)));
    const P = (i, j) =>
      pts[Math.min(nv, Math.max(0, j)) * (nu + 1) + (closeU ? (i + nu) % nu : Math.min(nu, Math.max(0, i)))];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        let n = cross(sub(P(i + 1, j), P(i - 1, j)), sub(P(i, j + 1), P(i, j - 1)));
        if (len(n) < 1e-9) n = [0, 1, 0];
        n = norm(n);
        if (flip) n = n.map((v) => -v);
        const w = pts[j * (nu + 1) + i],
          u = i / nu,
          v = j / nv;
        id.push(
          this.vert(
            w,
            n,
            uv ? uv(u, v) : [w[0], w[2]],
            typeof ao === 'function' ? ao(u, v) : (ao ?? 1),
            typeof glow === 'function' ? glow(u, v) : glow,
            typeof tint === 'function' ? tint(u, v) : tint,
          ),
        );
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = id[j * (nu + 1) + i],
          b = id[j * (nu + 1) + i + 1],
          c = id[(j + 1) * (nu + 1) + i],
          d = id[(j + 1) * (nu + 1) + i + 1];
        if (flip) this.index.push(a, c, b, b, c, d);
        else this.index.push(a, b, d, a, d, c);
      }
  }
  /** Surface of revolution about a vertical axis. profile = [[radius, y], ...] from bottom to top. */
  lathe(x, y, z, profile, seg = 12, { uvScale = 1, ...o } = {}) {
    const m = profile.length - 1;
    this.sheet(
      seg,
      m,
      (u, v) => {
        const q = profile[Math.round(v * m)],
          a = -u * Math.PI * 2;
        return [x + Math.cos(a) * q[0], y + q[1], z + Math.sin(a) * q[0]];
      },
      {
        closeU: true,
        flip: true,
        uv: (u, v) => [u * Math.PI * 2 * profile[Math.round(v * m)][0] * uvScale, profile[Math.round(v * m)][1]],
        ...o,
      },
    );
  }
  /** Round tube through local points. */
  tube(points, radius, seg = 6, o = {}) {
    const m = points.length - 1,
      rad = typeof radius === 'function' ? radius : () => radius;
    const fr = points.map((p, i) => {
      const d = norm(sub(points[Math.min(m, i + 1)], points[Math.max(0, i - 1)])),
        up = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0],
        a = norm(cross(up, d)),
        b = cross(d, a);
      return [a, b];
    });
    let acc = [0];
    for (let i = 1; i <= m; i++) acc.push(acc[i - 1] + len(sub(points[i], points[i - 1])));
    this.sheet(
      seg,
      m,
      (u, v) => {
        const i = Math.round(v * m),
          a = u * Math.PI * 2,
          r = rad(v),
          [e, f] = fr[i];
        return [0, 1, 2].map((k) => points[i][k] + (e[k] * Math.cos(a) + f[k] * Math.sin(a)) * r);
      },
      { closeU: true, uv: (u, v) => [acc[Math.round(v * m)], u], ...o },
    );
  }
  /** A soft pillow of snow resting on a rectangle whose top is at y. `plain` is enough for a window sill. */
  drift(x, y, z, w, d, h, turn = 0, plain = false) {
    const old = [this.layer, this.kind, this.color];
    this.mat(LAYER.snow, '#ffffff', KIND.snow);
    const cs = Math.cos(turn),
      sn = Math.sin(turn),
      over = Math.min(0.12, h * 0.4),
      f = plain ? [-1, -0.8, 0.8, 1] : [-1, -0.92, -0.55, 0.55, 0.92, 1],
      hh = plain ? [0, 1, 1, 0] : [0, 0.62, 1, 1, 0.62, 0],
      m = f.length - 1;
    this.sheet(
      m,
      m,
      (u, v) => {
        const i = Math.round(u * m),
          j = Math.round(v * m),
          e = Math.min(hh[i], hh[j]),
          px = f[i] * (w / 2 + over),
          pz = f[j] * (d / 2 + over);
        return [x + px * cs + pz * sn, y + e * h - 0.03, z - px * sn + pz * cs];
      },
      { flip: true, ao: (u, v) => 0.72 + 0.28 * Math.min(hh[Math.round(u * m)], hh[Math.round(v * m)]) },
    );
    [this.layer, this.kind, this.color] = old;
  }
  geometries() {
    const out = [];
    for (const t of this.tiles.values()) {
      if (!t.v) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(t.p.done(), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(t.n.done(), 4, true));
      g.setAttribute('aColor', new THREE.BufferAttribute(t.c.done(), 4, true));
      g.setAttribute('aUv', new THREE.BufferAttribute(t.u.done(), 2));
      g.setAttribute('aInfo', new THREE.BufferAttribute(t.f.done(), 4));
      const all = new Uint32Array(t.i.n + t.d.n);
      all.set(t.i.done());
      all.set(t.d.done(), t.i.n);
      g.setIndex(new THREE.BufferAttribute(all, 1));
      g.userData.coarse = t.i.n;
      g.computeBoundingSphere();
      g.computeBoundingBox();
      out.push(g);
    }
    return out;
  }
  get triangles() {
    let n = 0;
    for (const t of this.tiles.values()) n += (t.i.n + t.d.n) / 3;
    return n;
  }
}
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
