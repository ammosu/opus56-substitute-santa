// Storybook houses: swept roofs under thick snow, slightly crooked walls, rooms behind every window.
import { rng, clamp, lerp } from '../util/math.js';
import { LAYER as L, KIND as K } from './builder.js';
import { styles } from './plan.js';
import { ground } from './terrain.js';
import { SHOPS } from './textures.js';

const BULBS = [
  [1.0, 0.36, 0.1],
  [1.0, 0.72, 0.26],
  [0.95, 0.16, 0.1],
  [0.25, 0.85, 0.42],
  [0.3, 0.55, 1.0],
];
const WARM = [1.0, 0.55, 0.2];
const INTERIORS = ['#ffcf96', '#ffb27d', '#ffe0ae', '#f7a98a', '#ffd6a0', '#e9c58c'];

/** Emission helpers shared with the other builders. `lights` collects pools for the light field, `bulbs` the small sparkling points. */
export class Glow {
  constructor() {
    this.lights = [];
    this.bulbs = [];
    this.halos = [];
    this.smoke = [];
  }
  pool(x, z, r, color, power, slot) {
    this.lights.push({ x, z, r, c: color.map((v) => v * power), slot });
  }
  bulb(p, color, slot, phase = 0, size = 0.16) {
    this.bulbs.push({ p, color, slot, phase, size });
  }
  halo(p, color, size, slot) {
    this.halos.push({ p, color, size, slot });
  }
  string(B, points, slot, { gap = 0.62, mono = false, size = 0.16, sag = 0, seed = 1 } = {}) {
    let i = 0,
      total = 0;
    const segs = [];
    for (let k = 0; k < points.length - 1; k++) {
      const l = Math.hypot(...[0, 1, 2].map((j) => points[k + 1][j] - points[k][j]));
      segs.push(l);
      total += l;
    }
    const n = Math.max(1, Math.round(total / gap));
    for (; i <= n; i++) {
      let s = (total * i) / n,
        k = 0;
      while (k < segs.length - 1 && s > segs[k]) s -= segs[k++];
      const t = clamp(s / segs[k]),
        f = i / n,
        p = [0, 1, 2].map((j) => lerp(points[k][j], points[k + 1][j], t));
      p[1] -= sag * 4 * f * (1 - f) + (i % 2) * 0.05;
      this.bulb(B.at(p), mono ? WARM : BULBS[(i + seed) % BULBS.length], slot, f, size);
    }
  }
}

export function windowAt(
  B,
  x,
  y,
  z,
  w,
  h,
  face,
  { frame = '#e9e2d6', slot, R, sill = true, shutter = null, deep = 0.09, round = false },
) {
  // face: 0 = +z, 1 = +x, 2 = -z, 3 = -x
  const f = [
    [1, 0, 0, 1],
    [0, 1, -1, 0],
    [-1, 0, 0, -1],
    [0, -1, 1, 0],
  ][face];
  const P = (a, b, c) => [x + a * f[0] + c * f[1], y + b, z + a * f[2] + c * f[3]];
  const old = B.slot;
  B.slot = slot;
  B.mat(L.plain, R.pick(INTERIORS), K.window);
  const seed = R(),
    q = [P(-w / 2, 0, deep * 0.4), P(w / 2, 0, deep * 0.4), P(w / 2, h, deep * 0.4), P(-w / 2, h, deep * 0.4)];
  B.face(q, {
    uv: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    ao: seed,
    glow: w / h,
  });
  const fine = B.fine;
  B.fine = true;
  B.mat(L.plain, frame);
  const t = 0.11,
    put = (a, b, ww, hh, dd = deep) => {
      const c = [P(a - ww / 2, b, dd), P(a + ww / 2, b, dd), P(a + ww / 2, b + hh, dd), P(a - ww / 2, b + hh, dd)],
        e = c.map((p, i) => P(([-1, 1, 1, -1][i] * ww) / 2 + a, b + (i > 1 ? hh : 0), -0.02));
      B.face(c, { glow: 0.12 });
      B.face([c[3], c[2], e[2], e[3]], { glow: 0.05 });
      B.face([c[1], e[1], e[2], c[2]], { ao: 0.8 });
      B.face([e[0], c[0], c[3], e[3]], { ao: 0.8 });
    };
  put(-w / 2 - t / 2, 0, t, h);
  put(w / 2 + t / 2, 0, t, h);
  put(0, h, w + t * 2, t);
  if (sill) {
    put(0, -0.12, w + 0.36, 0.13, deep + 0.12);
    const c = P(0, 0.0, deep * 0.6 + 0.04);
    B.drift(c[0], c[1], c[2], f[0] ? w + 0.3 : 0.24, f[0] ? 0.24 : w + 0.3, 0.13 + R() * 0.07, 0, true);
  }
  if (shutter) {
    B.mat(L.board, shutter);
    for (const s of [-1, 1]) {
      const a = s * (w / 2 + t + w * 0.22),
        c = [
          P(a - w * 0.21, -0.03, deep),
          P(a + w * 0.21, -0.03, deep),
          P(a + w * 0.21, h + 0.04, deep),
          P(a - w * 0.21, h + 0.04, deep),
        ];
      B.face(c, { glow: 0.16 });
    }
  }
  B.fine = fine;
  B.slot = old;
}

export function wreath(B, x, y, z, r, R) {
  B.mat(L.plain, '#1f4a30');
  const n = 10;
  B.sheet(
    n,
    5,
    (u, v) => {
      const a = u * 6.2832,
        b = v * 6.2832,
        rr = r + Math.cos(b) * r * 0.32 + (Math.round(u * n) % 2) * 0.03;
      return [x + Math.cos(a) * rr, y + Math.sin(a) * rr, z + Math.sin(b) * r * 0.28];
    },
    { closeU: true, flip: false, glow: 0.25 },
  );
  B.mat(L.plain, '#c8261e');
  B.box(x, y - r - 0.1, z + r * 0.2, r * 0.5, r * 0.36, 0.08, { glow: 0.4 });
}

const U = [0, 0.02, 0.07, 0.2, 0.36, 0.5, 0.64, 0.8, 0.93, 0.98, 1],
  V = [0, 0.012, 0.045, 0.12, 0.24, 0.36, 0.45, 0.5, 0.55, 0.64, 0.76, 0.88, 0.955, 0.988, 1];
const pillow = (t, m) => {
  const e = Math.min(t, 1 - t);
  return e >= m ? 1 : Math.sqrt(Math.max(0, 1 - (1 - e / m) ** 2));
};

/** Swept gable roof. Ridge runs along `a` (x when ridgeX, else z). Returns height as a function of the cross distance. */
export function gableRoof(
  B,
  glow,
  {
    len,
    span,
    eave,
    rise,
    ridgeX,
    over = 0.55,
    eaves = 0.6,
    slate,
    R,
    snow = 0.44,
    x = 0,
    z = 0,
    sag = 0.22,
    sweep = 0.12,
    trim = '#5a4334',
    icicles = true,
  },
) {
  const half = span / 2,
    y0 = eave + rise,
    prof = (b) => {
      const t = Math.abs(b) / half;
      return y0 - rise * (t + sweep * Math.sin(Math.PI * Math.min(t, 1.25)));
    };
  const dip = (a) => sag * (((2 * a) / len) ** 2 - 1),
    pt = (a, b, h = 0) => (ridgeX ? [x + a, prof(b) + dip(a) + h, z + b] : [x + b, prof(b) + dip(a) + h, z + a]);
  const A = len / 2 + over,
    W = half + eaves,
    flip = ridgeX;
  B.mat(L.slate, slate);
  B.sheet(4, 12, (u, v) => pt(lerp(-A, A, u), lerp(-W, W, v), 0.1), {
    flip,
    uv: (u, v) => [u * A * 2, v * W * 2.6],
    ao: 0.9,
  });
  B.mat(L.beam, trim);
  B.sheet(4, 8, (u, v) => pt(lerp(-A, A, u), lerp(-W, W, v), -0.12), {
    flip: !flip,
    uv: (u, v) => [u * A * 2, v * W * 2],
    ao: 0.42,
    glow: 0.22,
  });
  for (const s of [-1, 1]) {
    const m = 12,
      e = s * A;
    for (let i = 0; i < m; i++) {
      const b0 = lerp(-W, W, i / m),
        b1 = lerp(-W, W, (i + 1) / m),
        q = [pt(e, b0, -0.2), pt(e, b1, -0.2), pt(e, b1, 0.12), pt(e, b0, 0.12)];
      B.face(s > 0 === ridgeX ? q.reverse() : q, { glow: 0.25 });
    }
    const f = s * W,
      q = [pt(-A, f, -0.12), pt(A, f, -0.12), pt(A, f, 0.12), pt(-A, f, 0.12)];
    B.face(s > 0 === ridgeX ? q : q.reverse(), { glow: 0.3 });
  }
  // Snow blanket with rolled edges.
  const lump = R.range(0, 50);
  B.mat(L.snow, '#ffffff', K.snow);
  B.sheet(
    U.length - 1,
    V.length - 1,
    (u, v) => {
      const uu = U[Math.round(u * (U.length - 1))],
        vv = V[Math.round(v * (V.length - 1))],
        a = lerp(-A - 0.02, A + 0.02, uu),
        b = lerp(-W - 0.14, W + 0.14, vv),
        round = pillow(uu, 0.07) * pillow(vv, 0.045),
        soft = Math.sqrt(b * b + 0.12),
        ridge = 0.34 * Math.exp(-b * b * 1.6);
      const h =
        snow * (0.82 + 0.26 * Math.sin(a * 0.9 + lump) * Math.cos(b * 0.8 + lump * 2)) * round + 0.08 + ridge * round;
      const p = pt(a, Math.sign(b) * soft, h);
      if (ridgeX) p[2] = z + b;
      else p[0] = x + b;
      return p;
    },
    {
      flip,
      ao: (u, v) => {
        const uu = U[Math.round(u * (U.length - 1))],
          vv = V[Math.round(v * (V.length - 1))];
        return 0.62 + 0.38 * pillow(uu, 0.07) * pillow(vv, 0.045);
      },
      glow: (u, v) => Math.max(0, 0.34 - Math.min(v, 1 - v) * 5),
    },
  );
  const fine = B.fine;
  if (icicles) {
    B.fine = true;
    B.mat(L.plain, '#b9d2ea');
    for (const s of [-1, 1])
      for (let a = -A + 0.2; a < A; a += R.range(0.28, 0.95)) {
        const l = R.range(0.14, 0.62),
          r = 0.035 + l * 0.05,
          p = pt(a, s * W, -0.08),
          q = [p[0], p[1] - l, p[2]];
        for (let i = 0; i < 3; i++) {
          const e = i * 2.094,
            f = e + 2.094;
          B.face(
            [
              [p[0] + Math.cos(f) * r, p[1], p[2] + Math.sin(f) * r],
              [p[0] + Math.cos(e) * r, p[1], p[2] + Math.sin(e) * r],
              q,
            ],
            { glow: 0.5 },
          );
        }
      }
    B.fine = fine;
  }
  return { prof, pt, A, W, ridge: y0 };
}

/** Four walls with shaded courses, plus gable ends that follow the roof curve. */
export function walls(B, w, d, e, base, layer, color, opt = {}) {
  const rows = [-base, 0, Math.min(0.7, e * 0.3), e * 0.55, e - 0.9, e],
    ao = [0.4, 0.52, 0.86, 1, 0.92, 0.55],
    gl = [0.1, 0.32, 0.26, 0.16, 0.22, 0.5];
  const sides = [
    [
      [-w / 2, d / 2],
      [w / 2, d / 2],
    ],
    [
      [w / 2, d / 2],
      [w / 2, -d / 2],
    ],
    [
      [w / 2, -d / 2],
      [-w / 2, -d / 2],
    ],
    [
      [-w / 2, -d / 2],
      [-w / 2, d / 2],
    ],
  ];
  for (const [p, q] of sides)
    for (let i = 0; i < rows.length - 1; i++) {
      B.mat(i === 0 ? L.stone : layer, i === 0 ? '#8d8a92' : color);
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]),
        a = rows[i],
        b = rows[i + 1];
      B.face(
        [
          [p[0], a, p[1]],
          [q[0], a, q[1]],
          [q[0], b, q[1]],
          [p[0], b, p[1]],
        ],
        {
          uv: [
            [0, a],
            [l, a],
            [l, b],
            [0, b],
          ],
          ao: [ao[i], ao[i], ao[i + 1], ao[i + 1]],
          glow: [gl[i], gl[i], gl[i + 1], gl[i + 1]],
        },
      );
    }
}
function gableEnds(B, roof, { span, len, eave, ridgeX, x = 0, z = 0 }, layer, color) {
  B.mat(layer, color);
  const n = 8;
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const b0 = lerp(-span / 2, span / 2, i / n),
        b1 = lerp(-span / 2, span / 2, (i + 1) / n),
        a = (s * len) / 2,
        P = (b, y) => (ridgeX ? [x + a, y, z + b] : [x + b, y, z + a]),
        y0 = roof.prof(b0) - 0.02,
        y1 = roof.prof(b1) - 0.02;
      const q = [P(b0, eave), P(b1, eave), P(b1, y1), P(b0, y0)];
      const rev = s > 0 === ridgeX;
      const uv = [
          [b0, eave],
          [b1, eave],
          [b1, y1],
          [b0, y0],
        ],
        o = { uv, ao: [0.85, 0.85, 0.6, 0.6], glow: [0.3, 0.3, 0.45, 0.45] };
      if (rev) {
        q.reverse();
        uv.reverse();
        o.ao.reverse();
        o.glow.reverse();
      }
      B.face(q, o);
    }
}

export function chimney(B, x, z, y0, y1, s, layer = L.brick, color = '#8f5148', slot = 0) {
  B.mat(layer, color);
  B.box(x, y0, z, s, y1 - y0 - 0.5, s, { skip: 'tb', ao: 0.95, glow: 0.1 });
  B.mat(L.stone, '#a7a3a8');
  B.box(x, y1 - 0.55, z, s + 0.34, 0.3, s + 0.34, { skip: '' });
  B.mat(layer, color);
  const t = 0.24;
  for (const [dx, dz, w, d] of [
    [0, s / 2 - t / 2, s, t],
    [0, -s / 2 + t / 2, s, t],
    [s / 2 - t / 2, 0, t, s - 2 * t],
    [-s / 2 + t / 2, 0, t, s - 2 * t],
  ]) {
    B.box(x + dx, y1 - 0.28, z + dz, w, 0.34, d, {});
    B.drift(x + dx, y1 + 0.05, z + dz, w, d, 0.17);
  }
  const old = B.slot;
  B.slot = slot;
  B.mat(L.plain, [1, 0.42, 0.12], K.glow);
  B.box(x, y1 - 0.3, z, s - 2 * t, 0.12, s - 2 * t, { skip: 'bnsew', glow: 1.5 });
  B.slot = old;
}

/** Build one lot. Writes geometry, lights and bulbs, and stores the chimney position on the lot. */
export function buildHouse(B, glow, lot, slot, signIndex) {
  const R = rng(lot.seed),
    st = styles[lot.style],
    { w, d, yaw } = lot,
    home = lot.kind === 'home',
    shop = lot.kind === 'shop',
    shed = lot.kind === 'shed';
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    corner = (x, z) => ground(lot.x + x * c + z * s, lot.z - x * s + z * c),
    hs = [corner(-w / 2, -d / 2), corner(w / 2, -d / 2), corner(w / 2, d / 2), corner(-w / 2, d / 2)];
  const front = Math.max(hs[2], hs[3], corner(0, d / 2 + 1)),
    hi = Math.max(...hs),
    lo = Math.min(...hs);
  const y = Math.min(Math.max(front + 0.1, hi - 1.2), front + 1.4),
    base = y - lo + 1;
  const lean = [R.range(-0.022, 0.022), R.range(-0.014, 0.014)],
    flare = lot.style === 'town' ? 0.004 : 0.0075,
    e = lot.eave;
  const warp = (px, py, pz) => {
    const h = Math.max(0, py);
    return [
      px * (1 + h * flare) + h * lean[0] + Math.sin(h * 0.5) * 0.04,
      py + px * lean[0] * -0.35,
      pz * (1 + h * flare * 0.6) + h * lean[1],
    ];
  };
  B.frame(lot.x, y, lot.z, yaw, warp);
  B.slot = slot;
  B.base = y;
  lot.y = y;
  const color = lot.color,
    trim = st.trim || (st.timber ? '#4a342a' : '#d8cfc4'),
    dark = '#46322a';
  if (shed && lot.barn) return barn(B, glow, lot, R, base);

  // Body, with a jettied upper floor on half-timbered houses.
  const wallLayer = st.wall;
  walls(B, w, d, e, base, wallLayer, color);
  const ridgeX = !lot.gable,
    span = ridgeX ? d : w,
    len = ridgeX ? w : d,
    rise = (span / 2) * lot.pitch;
  const stepped = lot.gable && lot.style === 'town' && R.chance(0.42);
  const roof = gableRoof(B, glow, {
    len,
    span,
    eave: e,
    rise,
    ridgeX,
    slate: st.roof,
    R,
    over: stepped ? 0.1 : 0.55,
    trim: st.trim && !st.timber ? st.trim : '#5a4334',
    snow: R.range(0.38, 0.55),
  });
  gableEnds(B, roof, { span, len, eave: e, ridgeX }, wallLayer, color);

  // Timber frame.
  const timber = R.chance(st.timber),
    floors = Math.max(1, Math.floor((e - 0.4) / 2.65)),
    fh = (e - 0.35) / floors;
  if (timber) {
    B.mat(L.beam, dark);
    const t = 0.24,
      o = { grain: true, glow: 0.18 };
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      B.box((sx * w) / 2, 0, (sz * d) / 2, t + 0.06, e, t + 0.06, o);
    for (let f = 1; f <= floors; f++) {
      const yy = Math.min(e - 0.24, f * fh);
      for (const k of [-1, 1]) {
        B.box(0, yy, k * (d / 2 + 0.03), w, 0.24, 0.16, o);
        B.box(k * (w / 2 + 0.03), yy, 0, 0.16, 0.24, d, o);
      }
    }
    for (const k of [-1, 1]) {
      const z = k * (d / 2 + 0.05);
      for (let f = 1; f < floors + (floors === 1 ? 1 : 0); f++) {
        const y0 = f * fh + 0.24,
          y1 = Math.min(e - 0.2, y0 + fh - 0.24);
        if (y1 - y0 < 1) continue;
        for (const j of [-1, 1])
          B.beam([((j * w) / 2) * 0.96, y0, z], [j * (w / 2 - fh * 0.42), y1, z], 0.18, 0.12, {
            open: true,
            glow: 0.18,
          });
      }
      if (lot.gable) {
        B.beam([0, e, z], [0, e + rise * 0.9, z], 0.22, 0.12, { open: true, glow: 0.3 });
        B.beam([-w * 0.25, e + rise * 0.44, z], [w * 0.25, e + rise * 0.44, z], 0.2, 0.12, { open: true, glow: 0.3 });
        for (const j of [-1, 1])
          B.beam([j * w * 0.33, e, z], [j * 0.1, e + rise * 0.44, z], 0.17, 0.12, { open: true, glow: 0.3 });
      }
    }
  } else if (st.wall === 1 || lot.style === 'town' || st.wall === 3) {
    B.mat(L.plain, trim);
    const t = st.wall === 3 ? 0.2 : 0.34;
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      B.box((sx * w) / 2, 0, (sz * d) / 2, t, e, t, { ao: 0.9, glow: 0.2 });
    if (floors > 1) for (const k of [-1, 1]) B.box(0, fh - 0.02, k * (d / 2 + 0.03), w, 0.16, 0.14, { glow: 0.2 });
  } else if (st.wall === 8) {
    B.mat(L.log, color);
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      for (let h = 0.2; h < e - 0.3; h += 0.74) {
        B.box((sx * w) / 2, h, sz * (d / 2 + 0.2), 0.3, 0.3, 0.7, { ao: 0.8 });
        B.box(sx * (w / 2 + 0.2), h + 0.37, (sz * d) / 2, 0.7, 0.3, 0.3, { ao: 0.8 });
      }
  }

  // Stepped parapet: the tall street front of a merchant's house.
  if (stepped)
    for (const k of [1, -1]) {
      const z = k * (d / 2 + 0.02),
        n = 5;
      for (let i = -n; i <= n; i++) {
        const bw = w / (2 * n + 1),
          b = i * bw,
          top = roof.prof(Math.max(0, Math.abs(b) - bw * 0.5)) + 0.65 + (i === 0 ? 0.7 : 0),
          y0 = i ? Math.max(e - 0.4, roof.prof(Math.abs(b) + bw) - 0.4) : e;
        B.mat(wallLayer, color);
        B.box(b, y0, z, bw + 0.02, top - y0, 0.42, { ao: 0.95, glow: 0.22, skip: 'b' });
        B.mat(L.plain, trim);
        B.box(b, top - 0.1, z, bw + 0.14, 0.14, 0.56, { glow: 0.2 });
        B.drift(b, top + 0.03, z, bw + 0.1, 0.5, 0.26);
      }
    }

  // Windows on every side, so the house looks lived in from any approach.
  const frame = timber ? '#e2d6c0' : trim,
    shutter = !timber && R.chance(0.45) ? R.pick(['#3f5f5a', '#7a3a34', '#4a5a78', '#66583a']) : null,
    wo = { frame, slot, R, shutter };
  const ww = R.range(0.98, 1.2),
    wh = Math.min(1.5, fh - 1.05),
    doorX = R.pick([-1, 0, 1]) * w * 0.26;
  for (let f = 0; f < floors; f++) {
    const y0 = 0.35 + f * fh + Math.max(0.55, (fh - wh) * 0.5);
    for (const face of [0, 2]) {
      const n = Math.max(2, Math.round(w / (shutter ? 2.9 : 2.5)));
      for (let i = 0; i < n; i++) {
        const x = lerp(-w / 2, w / 2, (i + 0.5) / n);
        if (face === 0 && f === 0 && (shop || Math.abs(x - doorX) < 1.25)) continue;
        if (timber && Math.abs(Math.abs(x) - (w / 2 - fh * 0.2)) < 0.3 && f > 0) continue;
        windowAt(B, x, y0, face ? -d / 2 : d / 2, ww, wh, face, wo);
      }
    }
    for (const face of [1, 3]) {
      const n = Math.max(1, Math.round(d / 3.6));
      for (let i = 0; i < n; i++)
        windowAt(B, ((face === 1 ? 1 : -1) * w) / 2, y0, lerp(-d / 2, d / 2, (i + 0.5) / n), ww * 0.95, wh, face, {
          ...wo,
          shutter: null,
        });
    }
  }
  if (rise > 3) {
    const up = lot.gable ? [0, 2] : [1, 3],
      half = (lot.gable ? d : w) / 2 + (stepped ? 0.23 : 0);
    for (const face of up) {
      const sgn = face < 2 ? 1 : -1,
        y0 = e + rise * 0.16;
      const xs = rise > 5 && !timber ? [-0.95, 0.95] : [timber ? -0.75 : 0].concat(timber ? [0.75] : []);
      for (const x of xs)
        windowAt(B, lot.gable ? x : sgn * half, y0, lot.gable ? sgn * half : x, 0.8, 1.15, face, {
          ...wo,
          shutter: null,
        });
      if (rise > 6)
        windowAt(B, lot.gable ? 0 : sgn * half, e + rise * 0.52, lot.gable ? sgn * half : 0, 0.62, 0.8, face, {
          ...wo,
          shutter: null,
        });
    }
  }

  // Dormers on the long roof slopes.
  if (rise > 3 && R.chance(shed ? 0.2 : 0.7)) {
    const n = len > 10 ? 2 : 1;
    for (const side of [-1, 1])
      for (let i = 0; i < n; i++) {
        const a = n === 1 ? R.range(-0.15, 0.15) * len : (i - 0.5) * len * 0.46,
          b = side * span * 0.3,
          yb = roof.prof(b);
        dormer(B, ridgeX, a, b, side, yb, wallLayer, color, st.roof, R, wo);
      }
  }

  // Chimney: this is the target, so it stands clear of the ridge.
  const cs = home ? 1.75 : 1.05,
    ca = R.pick([-1, 1]) * len * 0.27,
    cb = home ? 0 : span * 0.16,
    cx = ridgeX ? ca : cb,
    cz = ridgeX ? cb : ca,
    top = roof.ridge + (home ? 1.75 : 1.1);
  chimney(
    B,
    cx,
    cz,
    roof.prof(cb) - 0.8,
    top,
    cs,
    st.wall === 2 || st.wall === 8 ? L.stone : L.brick,
    st.wall === 2 || st.wall === 8 ? '#9a959c' : R.pick(['#935248', '#84504a', '#9c6350']),
    slot,
  );
  const cw = B.at([cx, top, cz]);
  lot.chimney = { x: cw[0], y: cw[1], z: cw[2] };
  glow.smoke.push({ p: cw, slot, seed: R(), size: home ? 1 : 0.7 });
  if (home) glow.halo([cw[0], cw[1] + 0.3, cw[2]], [1, 0.45, 0.14], 2.6, slot);

  // Front door, or a shop window with sign and awning.
  if (shop) shopFront(B, glow, lot, R, slot, signIndex, w, d, Math.min(fh, 3));
  else
    door(
      B,
      glow,
      doorX,
      d / 2,
      R,
      slot,
      timber ? '#5d3a2a' : R.pick(['#8f2f28', '#2f5a52', '#35506e', '#7a5a2a']),
      frame,
      st,
    );

  // Fairy lights along eaves and gables.
  const n = 6,
    S = shed ? 0.9 : 0.55;
  if (!shed) {
    if (ridgeX) {
      for (const k of [1, -1])
        glow.string(
          B,
          [
            [-roof.A, roof.prof(roof.W) - 0.12, k * (roof.W + 0.06)],
            [roof.A, roof.prof(roof.W) - 0.12, k * (roof.W + 0.06)],
          ],
          slot,
          { gap: S, seed: R.int(5), mono: lot.seed % 3 === 0 },
        );
      for (const k of [-1, 1]) {
        const line = [];
        for (let i = -n; i <= n; i++) {
          const b = (i / n) * roof.W;
          line.push([k * (roof.A + 0.06), roof.prof(b) - 0.1, b]);
        }
        glow.string(B, line, slot, { gap: S, mono: lot.seed % 3 !== 1, seed: 1 });
      }
    } else {
      for (const k of [1, -1]) {
        const line = [];
        for (let i = -n; i <= n; i++) {
          const b = (i / n) * roof.W;
          line.push([b, stepped ? e - 0.2 : roof.prof(b) - 0.1, k * (roof.A + (stepped ? 0.3 : 0.06))]);
        }
        glow.string(B, line, slot, { gap: S, seed: R.int(5), mono: lot.seed % 3 === 0 });
      }
      for (const k of [-1, 1])
        glow.string(
          B,
          [
            [k * (roof.W + 0.06), roof.prof(roof.W) - 0.12, -roof.A],
            [k * (roof.W + 0.06), roof.prof(roof.W) - 0.12, roof.A],
          ],
          slot,
          { gap: S, mono: lot.seed % 3 !== 1 },
        );
    }
  }
  // Pools of window light on the snow around the house.
  const lampAt = (x, z, r, p) => {
      const q = B.at([x, 0, z]);
      glow.pool(q[0], q[2], r, WARM, p, slot);
    },
    k = shed ? 0.4 : 1;
  lampAt(0, d / 2 + 2.6, 9.5, 0.95 * k);
  lampAt(0, -d / 2 - 2.2, 8, 0.6 * k);
  lampAt(w / 2 + 2, 0, 7, 0.45 * k);
  lampAt(-w / 2 - 2, 0, 7, 0.45 * k);
  lampAt(0, 0, 17, 0.2 * k);
  lot.roofTop = y + roof.ridge;
}

function dormer(B, ridgeX, a, b, side, y, layer, color, slate, R, wo) {
  const w = 1.7,
    h = 1.35,
    depth = 1.9,
    T = (x, yy, z) => (ridgeX ? [a + x * side, y + yy, b + z * side] : [b + z * side, y + yy, a - x * side]);
  const F = (pts, o) =>
    B.face(
      pts.map((p) => T(...p)),
      o,
    );
  B.mat(layer, color);
  const zf = 0.55,
    yb = -0.8;
  F(
    [
      [-w / 2, yb, zf],
      [w / 2, yb, zf],
      [w / 2, h, zf],
      [-w / 2, h, zf],
    ],
    { glow: 0.2 },
  );
  F(
    [
      [-w / 2, h, zf],
      [w / 2, h, zf],
      [0, h + 0.95, zf],
    ],
    { glow: 0.2 },
  );
  F(
    [
      [w / 2, yb, zf],
      [w / 2, yb, zf - depth],
      [w / 2, h, zf - depth],
      [w / 2, h, zf],
    ],
    { ao: 0.75 },
  );
  F(
    [
      [-w / 2, yb, zf - depth],
      [-w / 2, yb, zf],
      [-w / 2, h, zf],
      [-w / 2, h, zf - depth],
    ],
    { ao: 0.75 },
  );
  const q = T(0, 0.1, zf),
    face = ridgeX ? (side > 0 ? 0 : 2) : side > 0 ? 1 : 3;
  windowAt(B, q[0], q[1], q[2], 0.86, 1.1, face, { ...wo, shutter: null });
  B.mat(L.snow, '#ffffff', K.snow);
  const X = [-1.24, -1.18, -0.8, -0.2, 0, 0.2, 0.8, 1.18, 1.24],
    Z = [0, 0.05, 0.2, 0.6, 1];
  B.sheet(
    8,
    4,
    (u, v) => {
      const x = X[Math.round(u * 8)],
        zz = Z[Math.round(v * 4)],
        r = pillow((x + 1.24) / 2.48, 0.05) * (zz < 0.2 ? Math.sqrt(zz / 0.2) : 1);
      return T(
        x,
        h + 1.0 - Math.abs(x) * 0.98 + 0.05 + 0.34 * r - (Math.abs(x) < 0.1 ? 0.08 : 0),
        zf + 0.28 - zz * (depth + 0.7),
      );
    },
    { ao: (u, v) => 0.7 + 0.3 * v, glow: 0.05 },
  );
}

function door(B, glow, x, z, R, slot, color, frame, st) {
  B.mat(L.stone, '#a4a1a8');
  B.box(x, -0.7, z + 0.75, 2, 0.75, 1.5, {});
  B.trim(() => {
    B.drift(x - 0.78, 0.05, z + 0.8, 0.45, 1.3, 0.2);
    B.drift(x + 0.78, 0.05, z + 0.8, 0.45, 1.3, 0.2);
  });
  B.mat(L.plain, frame);
  B.box(x, 0.02, z + 0.02, 1.5, 2.35, 0.2, { glow: 0.4 });
  B.mat(L.board, color);
  B.box(x, 0.05, z + 0.07, 1.14, 2.12, 0.18, { glow: 0.6 });
  if (R.chance(0.8)) B.trim(() => wreath(B, x, 1.5, z + 0.22, 0.27, R));
  // A small hood on two brackets, with a lantern under it.
  B.mat(L.beam, '#4a342a');
  for (const k of [-1, 1])
    B.beam([x + k * 0.85, 1.95, z + 0.05], [x + k * 0.85, 2.6, z + 0.8], 0.1, 0.1, { open: true });
  B.face([
    [x - 1.1, 2.5, z + 1.1],
    [x + 1.1, 2.5, z + 1.1],
    [x + 1.1, 2.95, z],
    [x - 1.1, 2.95, z],
  ]);
  B.face(
    [
      [x - 1.1, 2.9, z],
      [x + 1.1, 2.9, z],
      [x + 1.1, 2.45, z + 1.1],
      [x - 1.1, 2.45, z + 1.1],
    ],
    { ao: 0.6, glow: 0.7 },
  );
  B.mat(L.snow, '#ffffff', K.snow);
  const F = [-1.16, -1.1, -0.8, 0.8, 1.1, 1.16],
    H = [0, 0.7, 1, 1, 0.7, 0],
    Z = [1.18, 1.12, 0.9, 0.3, 0];
  B.sheet(
    5,
    4,
    (u, v) => {
      const i = Math.round(u * 5),
        j = Math.round(v * 4);
      return [
        x + F[i],
        2.5 + (1.1 - Math.min(1.1, Z[j])) * 0.41 + 0.3 * Math.min(H[i], [0, 0.7, 1, 1, 1][j]),
        z + Z[j],
      ];
    },
    { glow: 0.12 },
  );
  const old = B.slot;
  B.slot = slot;
  B.mat(L.plain, [1, 0.62, 0.26], K.glow);
  B.box(x + 0.98, 1.9, z + 0.2, 0.2, 0.3, 0.2, { glow: 3 });
  B.mat(L.plain, '#2c2a30');
  B.box(x + 0.98, 2.2, z + 0.2, 0.28, 0.08, 0.28);
  B.slot = old;
  glow.halo(B.at([x + 0.98, 2.05, z + 0.4]), [1, 0.55, 0.2], 1.5, slot);
}

function shopFront(B, glow, lot, R, slot, sign, w, d, h) {
  const z = d / 2,
    panel = R.pick(['#3d5a50', '#7a2f2a', '#2f4a66', '#6a4a2a', '#4a3a58']),
    dx = R.pick([-1, 1]) * w * 0.28;
  B.mat(L.board, panel);
  B.box(0, 0, z + 0.06, w * 0.94, h - 0.1, 0.16, { glow: 0.4 });
  for (const x of [-dx * 0.1 - Math.sign(dx) * w * 0.02 - Math.sign(dx) * w * 0.2, -Math.sign(dx) * w * 0.02 + 0])
    if (Math.abs(x - dx) > 1.5)
      windowAt(B, x, 0.55, z + 0.16, w * 0.24, h - 1.35, 0, { frame: '#e8cf9a', slot, R, sill: false });
  B.mat(L.plain, '#e8cf9a');
  B.box(dx, 0, z + 0.1, 1.3, h - 0.65, 0.18, { glow: 0.5 });
  B.slot = slot;
  windowAt(B, dx, 0.5, z + 0.2, 0.86, h - 1.45, 0, { frame: panel, slot, R, sill: false });
  // Striped awning under snow.
  const n = 8,
    aw = w * 0.92;
  for (let i = 0; i < n; i++) {
    const x0 = lerp(-aw / 2, aw / 2, i / n),
      x1 = lerp(-aw / 2, aw / 2, (i + 1) / n);
    B.mat(L.plain, i % 2 ? '#efe4d0' : panel);
    const y0 = h - 0.35,
      y1 = h - 0.95,
      zz = z + 1.35;
    B.face(
      [
        [x0, y1, zz],
        [x1, y1, zz],
        [x1, y0, z + 0.1],
        [x0, y0, z + 0.1],
      ],
      { glow: 0.2 },
    );
    B.face(
      [
        [x0, y1 - 0.25, zz],
        [x1, y1 - 0.25, zz],
        [x1, y1, zz],
        [x0, y1, zz],
      ],
      { glow: 0.7 },
    );
    B.face(
      [
        [x0, y0 - 0.02, z + 0.1],
        [x1, y0 - 0.02, z + 0.1],
        [x1, y1 - 0.02, zz],
        [x0, y1 - 0.02, zz],
      ],
      { glow: 0.9, ao: 0.7 },
    );
  }
  B.mat(L.snow, '#ffffff', K.snow);
  B.sheet(
    8,
    3,
    (u, v) => {
      const e = pillow(u, 0.12);
      return [
        lerp(-aw / 2, aw / 2, u),
        lerp(h - 0.35, h - 0.92, v) + 0.2 * e * (v > 0.9 ? 0.2 : 1),
        z + lerp(0.1, 1.32, v),
      ];
    },
    { flip: true, glow: 0.05 },
  );
  // Hanging and fascia signs.
  B.mat(L.plain, '#ffffff', K.sign);
  const i = sign % SHOPS.length,
    u0 = (i % 4) / 4,
    v0 = 1 - (Math.floor(i / 4) + 1) / 8,
    uv = [
      [u0, v0],
      [u0 + 0.25, v0],
      [u0 + 0.25, v0 + 0.125],
      [u0, v0 + 0.125],
    ],
    sw = Math.min(3.2, w * 0.42),
    sh = sw / 2,
    sy = h + 0.02;
  B.face(
    [
      [-sw / 2, sy, z + 0.3],
      [sw / 2, sy, z + 0.3],
      [sw / 2, sy + sh, z + 0.36],
      [-sw / 2, sy + sh, z + 0.36],
    ],
    { uv },
  );
  B.mat(L.beam, '#3a2a24');
  B.box(0, sy - 0.04, z + 0.2, sw + 0.16, sh + 0.12, 0.14, {});
  B.drift(0, sy + sh + 0.06, z + 0.22, sw + 0.2, 0.3, 0.22);
  const ex = Math.sign(-dx) * (w / 2 - 0.25);
  B.mat(L.beam, '#2f2c33');
  B.beam([ex, h + 1.7, z], [ex, h + 1.7, z + 1.7], 0.08, 0.08);
  B.mat(L.plain, '#ffffff', K.sign);
  for (const k of [-1, 1]) {
    const X = ex + k * 0.05,
      q = [
        [X, h + 0.75, z + (k > 0 ? 1.65 : 0.25)],
        [X, h + 0.75, z + (k > 0 ? 0.25 : 1.65)],
        [X, h + 1.45, z + (k > 0 ? 0.25 : 1.65)],
        [X, h + 1.45, z + (k > 0 ? 1.65 : 0.25)],
      ];
    B.face(q, { uv });
  }
  const q = B.at([0, 0, z + 3]);
  glow.pool(q[0], q[2], 11, [1, 0.58, 0.24], 0.9, slot);
  for (const x of [-w * 0.3, w * 0.3]) glow.halo(B.at([x, h - 0.9, z + 1.2]), [1, 0.58, 0.22], 1.7, slot);
}

function barn(B, glow, lot, R, base) {
  const { w, d } = lot,
    e = lot.eave,
    color = R.pick(['#7a4a3a', '#6a5a4c', '#8a4238', '#5e5650', '#74604a']);
  walls(B, w, d, e, base, L.board, color);
  const ridgeX = !lot.gable,
    span = ridgeX ? d : w,
    len = ridgeX ? w : d;
  const roof = gableRoof(B, glow, {
    len,
    span,
    eave: e,
    rise: (span / 2) * 0.95,
    ridgeX,
    slate: '#4a4450',
    R,
    over: 0.35,
    eaves: 0.4,
    snow: 0.42,
  });
  gableEnds(B, roof, { span, len, eave: e, ridgeX }, L.board, color);
  B.mat(L.board, '#4a3428');
  B.box(0, 0, d / 2 + 0.03, Math.min(2, w * 0.4), Math.min(2.1, e - 0.3), 0.1, { glow: 0.3 });
  B.mat(L.plain, '#d9d2c6');
  B.beam([-0.8, 0.1, d / 2 + 0.12], [0.8, Math.min(2, e - 0.4), d / 2 + 0.12], 0.1, 0.05, { open: true });
  // Firewood under the eaves.
  if (R.chance(0.6)) {
    B.mat(L.beam, '#8a6a4c');
    for (let r = 0; r < 4; r++)
      for (let i = 0; i < 7; i++) {
        const z = -d / 2 + 0.3 + i * 0.3 + (r % 2) * 0.12;
        B.box(w / 2 + 0.36, r * 0.25, z, 0.66, 0.23, 0.25, { ao: 0.75 });
      }
    B.drift(w / 2 + 0.36, 1, -d / 2 + 1.25, 0.7, 2.2, 0.26);
  }
  lot.roofTop = lot.y + roof.ridge;
}
