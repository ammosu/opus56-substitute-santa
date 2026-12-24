// Plaza, market, gardens, lamps, boats: the small things that make a street feel inhabited.
import { LAYER as L, KIND as K } from './builder.js';
import { lerp, rng, along, nearest } from '../util/math.js';
import { places, streets, lanes, river, rail } from './plan.js';
import { ground, plazaY, inland } from './terrain.js';
import { lamp } from './landmarks.js';

const FAIRY = [
  [1, 0.36, 0.1],
  [1, 0.74, 0.3],
  [0.95, 0.15, 0.1],
  [0.25, 0.85, 0.42],
  [0.35, 0.6, 1],
];
export const TREE_H = 27;

/** The great tree on the plaza. Its star is missing until the end of the night. */
export function buildGreatTree(B, glow, slot) {
  const y = plazaY,
    R = rng(77);
  B.frame(0, y, 0);
  B.slot = slot;
  B.mat(L.stone, '#a9a2a4');
  B.lathe(
    0,
    0,
    0,
    [
      [4.6, 0],
      [4.6, 0.9],
      [4.2, 1.0],
      [4.2, 0.7],
      [0, 0.7],
    ],
    20,
  );
  B.mat(L.beam, '#5a4030');
  B.lathe(
    0,
    0.5,
    0,
    [
      [0.9, 0],
      [0.7, 3],
      [0.5, 10],
      [0.1, 25],
    ],
    9,
  );
  const tiers = 13;
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers,
      h0 = 2.4 + f * 23.2,
      r = 8.4 * Math.pow(1 - f, 0.88) + 0.35,
      drop = 2.1 * (1 - f * 0.55),
      n = 26 - Math.floor(f * 12),
      up = 2.5 * (1 - f * 0.45),
      turn = R() * 6;
    const spoke = (i) => {
      const j = i % (n * 2),
        odd = j % 2;
      return (odd ? 0.76 : 1) * (0.93 + 0.12 * Math.sin(j * 7.13 + t));
    };
    B.mat(L.plain, t % 2 ? '#20493a' : '#1b4034');
    B.sheet(
      n * 2,
      3,
      (u, v) => {
        const i = Math.round(u * n * 2),
          a = u * 6.2832 + turn,
          k = Math.round(v * 3),
          rr = [0.1, 0.42, 0.78, 1][k] * r * (k > 1 ? spoke(i) : 1),
          yy = h0 + [up, up * 0.42, -drop * 0.32, -drop * (i % 2 ? 0.5 : 0.95)][k];
        return [Math.cos(a) * rr, yy, Math.sin(a) * rr];
      },
      { closeU: true, flip: false, ao: (u, v) => 0.4 + 0.6 * v, glow: (u, v) => 0.1 + 0.4 * v * v },
    );
    B.sheet(
      n * 2,
      1,
      (u, v) => {
        const i = Math.round(u * n * 2),
          a = u * 6.2832 + turn,
          rr = v ? r * spoke(i) : r * 0.2,
          yy = h0 + (v ? -drop * (i % 2 ? 0.5 : 0.95) : -drop * 0.1);
        return [Math.cos(a) * rr, yy, Math.sin(a) * rr];
      },
      { closeU: true, flip: true, ao: 0.3, glow: 0.3 },
    );
    // Snow lying on the boughs.
    B.mat(L.snow, '#fff', K.snow);
    for (let i = 0; i < n; i++) {
      if (R() < 0.3) continue;
      const a = (i / n) * 6.2832 + turn,
        q = spoke(i * 2),
        at = (rr, w, dy) => [Math.cos(a + w) * rr, h0 + dy, Math.sin(a + w) * rr],
        w = 2.2 / n,
        a0 = at(r * 0.42, 0, up * 0.42 + 0.02),
        a1 = at(r * 0.75 * q, w, -drop * 0.24),
        a2 = at(r * 0.98 * q, 0, -drop * 0.83),
        a3 = at(r * 0.75 * q, -w, -drop * 0.24),
        top = at(r * 0.74 * q, 0, -drop * 0.24 + 0.34);
      B.face([a0, top, a1], { ao: 0.9 });
      B.face([a1, top, a2], { ao: 0.9 });
      B.face([a2, top, a3], { ao: 0.9 });
      B.face([a3, top, a0], { ao: 0.9 });
    }
    // Baubles.
    for (let i = 0; i < n; i += 2) {
      const a = ((i + 0.5) / n) * 6.2832 + turn,
        rr = r * 0.8,
        c = [
          [0.75, 0.06, 0.05],
          [0.85, 0.55, 0.14],
          [0.72, 0.76, 0.85],
        ][R.int(3)],
        s = 0.24 + R() * 0.12;
      B.mat(L.plain, c);
      B.lathe(
        Math.cos(a) * rr,
        h0 - drop * 0.62,
        Math.sin(a) * rr,
        [
          [0, 0],
          [s * 0.8, s * 0.35],
          [s, s],
          [s * 0.8, s * 1.65],
          [0, s * 2],
        ],
        7,
        { glow: 0.8 },
      );
    }
  }
  for (let k = 0; k < 3; k++) {
    const pts = [];
    for (let i = 0; i <= 150; i++) {
      const f = i / 150,
        a = f * 6.2832 * 7 + k * 2.094,
        r = 8.6 * Math.pow(1 - f, 0.9) + 0.35;
      pts.push([Math.cos(a) * r, 1.9 + f * 23.6, Math.sin(a) * r]);
    }
    glow.string(B, pts, slot, { gap: 0.62, mono: k === 0, size: 0.21, seed: k });
  }
  glow.pool(0, 0, 34, [1, 0.62, 0.28], 0.95, slot);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.2832,
      c = FAIRY[i % 5];
    glow.pool(Math.cos(a) * 11, Math.sin(a) * 11, 9, c, 0.6, slot);
  }
  for (let i = 0; i < 16; i++) {
    const f = i / 16,
      a = i * 2.4,
      r = 8 * (1 - f);
    glow.halo([Math.cos(a) * r, y + 3 + f * 22, Math.sin(a) * r], [1, 0.62, 0.28], 4.5, slot);
  }
}

function stall(B, glow, x, z, yaw, R, slot) {
  const y = ground(x, z);
  B.frame(x, y, z, yaw);
  B.slot = slot;
  const w = 3.6,
    d = 2.3,
    stripe = R.pick(['#a5312a', '#2f5f52', '#33507a', '#a5692a']);
  B.mat(L.board, '#7a5a42');
  B.box(0, 0, d / 2 - 0.2, w, 1.05, 0.5, { glow: 0.5 });
  B.box(0, 0, -d / 2, w, 2.5, 0.12, { glow: 1.1 });
  for (const s of [-1, 1]) {
    B.box((s * w) / 2, 0, -d / 4, 0.12, 2.4, d * 0.55, { glow: 0.8 });
    B.box((s * w) / 2, 0, d / 2, 0.14, 2.5, 0.14);
  }
  const C = ['#c8402e', '#d9a441', '#e9dcc4', '#7c9a5c', '#8a4a2e', '#c8764a'];
  for (let i = 0; i < 11; i++) {
    B.mat(L.plain, R.pick(C));
    const s = R.range(0.16, 0.3);
    B.box(lerp(-w / 2 + 0.3, w / 2 - 0.3, i / 10), 1.05, d / 2 - 0.2 + R.range(-0.1, 0.1), s, s, s, {
      glow: 1.1,
      turn: R(),
    });
  }
  for (let i = 0; i < 7; i++) {
    B.mat(L.plain, R.pick(C));
    B.box(lerp(-w / 2 + 0.4, w / 2 - 0.4, i / 6), 1.4 + (i % 2) * 0.35, -d / 2 + 0.16, 0.3, 0.3, 0.2, { glow: 1.2 });
  }
  const n = 7;
  for (let i = 0; i < n; i++) {
    const x0 = lerp(-w / 2 - 0.3, w / 2 + 0.3, i / n),
      x1 = lerp(-w / 2 - 0.3, w / 2 + 0.3, (i + 1) / n);
    B.mat(L.plain, i % 2 ? '#eee3d0' : stripe);
    B.face(
      [
        [x0, 2.3, d / 2 + 0.7],
        [x1, 2.3, d / 2 + 0.7],
        [x1, 3.3, 0],
        [x0, 3.3, 0],
      ],
      { glow: 0.2 },
    );
    B.face(
      [
        [x0, 2.0, d / 2 + 0.7],
        [x1, 2.0, d / 2 + 0.7],
        [x1, 2.3, d / 2 + 0.7],
        [x0, 2.3, d / 2 + 0.7],
      ],
      { glow: 0.7 },
    );
    B.face([
      [x1, 2.4, -d / 2 - 0.3],
      [x0, 2.4, -d / 2 - 0.3],
      [x0, 3.3, 0],
      [x1, 3.3, 0],
    ]);
  }
  B.mat(L.snow, '#fff', K.snow);
  const e = [0, 0.03, 0.12, 0.88, 0.97, 1],
    hh = [0, 0.65, 1, 1, 0.65, 0];
  B.sheet(
    5,
    6,
    (u, v) => {
      const i = Math.round(u * 5),
        zz = lerp(d / 2 + 0.72, -d / 2 - 0.3, v),
        r = zz > 0 ? 3.3 - zz * 0.54 : 3.3 + zz * 0.62;
      return [
        lerp(-w / 2 - 0.34, w / 2 + 0.34, e[i]),
        r + 0.04 + 0.26 * hh[i] * [0.1, 1, 1, 0.8, 1, 1, 0.1][Math.round(v * 6)],
        zz,
      ];
    },
    { flip: false },
  );
  glow.string(
    B,
    [
      [-w / 2 - 0.3, 2.05, d / 2 + 0.76],
      [w / 2 + 0.3, 2.05, d / 2 + 0.76],
    ],
    slot,
    { gap: 0.4, size: 0.13, seed: R.int(5) },
  );
  B.mat(L.plain, [1, 0.66, 0.3], K.glow);
  B.box(0, 2.1, 0.3, 0.2, 0.3, 0.2, { glow: 3 });
  const q = B.at([0, 0, d / 2 + 1.2]);
  glow.pool(q[0], q[2], 7.5, [1, 0.56, 0.22], 1.05, slot);
  glow.halo(B.at([0, 2.1, 0.8]), [1, 0.55, 0.2], 2.6, slot);
}

export function buildPlaza(B, glow, slots) {
  const R = rng(31);
  buildGreatTree(B, glow, slots.tree);
  B.slot = slots.shops;
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * 6.2832 + 0.24;
    if (
      [0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI * 1.5].some(
        (g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.2,
      )
    )
      continue;
    const r = 18.2;
    stall(B, glow, Math.sin(a) * r, Math.cos(a) * r, a + Math.PI, R, slots.shops);
  }
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * 6.2832;
    lamp(B, glow, Math.sin(a) * 25.5, plazaY, Math.cos(a) * 25.5, 0, 4.4);
  }
  // Strings from the lamps to the great tree.
  B.frame(0, 0, 0);
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * 6.2832,
      p = [Math.sin(a) * 25.5, plazaY + 4.6, Math.cos(a) * 25.5],
      q = [Math.sin(a) * 1.4, plazaY + 19, Math.cos(a) * 1.4];
    const line = [...Array(9)].map((_, k) => {
      const t = k / 8;
      return [lerp(p[0], q[0], t), lerp(p[1], q[1], t) - 5 * 4 * t * (1 - t) * 0.4, lerp(p[2], q[2], t)];
    });
    glow.string(B, line, slots.shops, { gap: 0.9, mono: true, size: 0.15 });
  }
  B.slot = 0;
  for (let i = 0; i < 12; i++) {
    const a = R() * 6.28,
      r = R.range(8, 13);
    B.trim(() => bench(B, Math.sin(a) * r, Math.cos(a) * r, a));
  }
}
function bench(B, x, z, yaw) {
  B.frame(x, ground(x, z), z, yaw);
  B.mat(L.board, '#6a4a34');
  B.box(0, 0.42, 0, 1.7, 0.08, 0.5);
  B.box(0, 0.5, -0.26, 1.7, 0.5, 0.07);
  for (const s of [-1, 1]) B.box(s * 0.7, 0, 0, 0.1, 0.44, 0.45);
  B.drift(0, 0.5, 0.03, 1.6, 0.4, 0.14);
}
export function snowman(B, x, z, yaw, R) {
  B.frame(x, ground(x, z), z, yaw);
  B.mat(L.snow, '#fff', K.snow);
  const ball = (y, r) =>
    B.lathe(
      0,
      y,
      0,
      [
        [0, -r],
        [r * 0.6, -r * 0.8],
        [r * 0.95, -r * 0.3],
        [r, 0.1 * r],
        [r * 0.75, r * 0.66],
        [r * 0.35, r * 0.93],
        [0, r],
      ],
      10,
    );
  ball(0.42, 0.55);
  ball(1.15, 0.4);
  ball(1.72, 0.29);
  B.mat(L.plain, '#e07a28');
  B.beam([0, 1.74, 0.26], [0, 1.7, 0.6], 0.07);
  B.mat(L.plain, '#1c1a20');
  for (const s of [-1, 1]) B.box(s * 0.1, 1.8, 0.25, 0.05, 0.06, 0.06);
  for (let i = 0; i < 3; i++) B.box(0, 1 + i * 0.16, 0.38 - i * 0.02, 0.06, 0.06, 0.06);
  B.mat(L.plain, R.pick(['#b5302a', '#2f6a58', '#345a8a']));
  B.lathe(
    0,
    1.42,
    0,
    [
      [0.34, 0],
      [0.37, 0.08],
      [0.3, 0.16],
    ],
    10,
  );
  B.box(0.18, 1.05, 0.34, 0.14, 0.42, 0.06);
  if (R.chance(0.6)) {
    B.mat(L.plain, '#23222b');
    B.lathe(
      0,
      1.94,
      0,
      [
        [0.38, 0],
        [0.38, 0.05],
        [0.23, 0.06],
        [0.22, 0.4],
        [0, 0.41],
      ],
      10,
    );
  }
  B.mat(L.beam, '#4a3628');
  B.beam([0.34, 1.2, 0], [0.95, 1.55, 0.1], 0.04);
  B.beam([-0.34, 1.2, 0], [-0.9, 1.45, 0.1], 0.04);
}
function fence(B, pts, R) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i],
      [x1, z1] = pts[i + 1],
      l = Math.hypot(x1 - x0, z1 - z0),
      n = Math.max(1, Math.round(l / 0.42)),
      yaw = Math.atan2(-(z1 - z0), x1 - x0);
    for (const h of [0.3, 0.68]) {
      const y0 = ground(x0, z0),
        y1 = ground(x1, z1);
      B.frame(x0, y0, z0);
      B.mat(L.plain, '#b9b0a6');
      B.beam([0, h, 0], [x1 - x0, y1 - y0 + h, z1 - z0], 0.05, 0.08, { open: true });
    }
    for (let k = 0; k <= n; k++) {
      const t = k / n,
        x = lerp(x0, x1, t),
        z = lerp(z0, z1, t);
      B.frame(x, ground(x, z), z, yaw);
      B.mat(L.plain, '#c4bcb2');
      B.box(0, -0.2, 0, 0.12, 1.12, 0.05, { skip: 'b' });
      if (k % 2 === 0) B.drift(0, 0.92, 0, 0.16, 0.1, 0.11);
    }
  }
}

/** Lamps, garlands and gardens along every street. `trees` collects extra planting. */
export function buildStreets(B, glow, slots, lots, trees) {
  const R = rng(404);
  const freeAt = (x, z, pad) => !lots.some((o) => Math.hypot(o.x - x, o.z - z) < Math.max(o.w, o.d) / 2 + pad);
  for (const s of streets) {
    let side = 1;
    for (let at = 7; at < s.line.length_m - 3; at += s.id === 'main' ? 15 : 21) {
      const p = along(s.line, at);
      side = -side;
      const o = s.half + 0.9,
        x = p.x - p.tz * o * side,
        z = p.z + p.tx * o * side;
      if (nearest(river, x, z).d < 13 || nearest(rail, x, z).d < 4) continue;
      lamp(B, glow, x, ground(x, z), z, 0);
      if (s.id === 'main') {
        const x2 = p.x + p.tz * o * side,
          z2 = p.z - p.tx * o * side;
        lamp(B, glow, x2, ground(x2, z2), z2, 0);
      }
    }
    // Garlands over the street, lit when the whole street is served.
    const slot = slots.street[s.id],
      step = s.id === 'main' ? 11 : 19;
    for (let at = 12; at < s.line.length_m - 6; at += step) {
      const p = along(s.line, at),
        y = p.y + 6.6,
        h = s.half + 2.2,
        a = [p.x - p.tz * h, y, p.z + p.tx * h],
        b = [p.x + p.tz * h, y, p.z - p.tx * h];
      B.slot = slot;
      for (const q of [a, b]) {
        B.frame(q[0], ground(q[0], q[2]), q[2]);
        B.mat(L.beam, '#4a3a34');
        const hh = y - ground(q[0], q[2]);
        B.box(0, 0, 0, 0.16, hh + 0.2, 0.16);
        B.drift(0, hh + 0.2, 0, 0.2, 0.2, 0.14);
      }
      B.frame(p.x, 0, p.z);
      const pts = [...Array(13)].map((_, i) => {
        const t = i / 12;
        return [lerp(a[0], b[0], t) - p.x, y - 1.6 * 4 * t * (1 - t) * 0.5, lerp(a[2], b[2], t) - p.z];
      });
      B.mat(L.plain, '#1f3a2c');
      B.tube(pts, 0.07, 4, { glow: 0.5 });
      glow.string(
        B,
        pts.map((v) => [v[0], v[1] - 0.12, v[2]]),
        slot,
        { gap: 0.42, size: 0.2, seed: R.int(5), mono: at % 2 > 1 },
      );
      B.mat(L.plain, [1, 0.62, 0.22], K.glow);
      const m = pts[6];
      star(B, m[0], m[1] - 0.75, m[2], 0.55, Math.atan2(p.tx, p.tz));
      glow.halo([p.x, y - 1.6, p.z], [1, 0.6, 0.25], 3.4, slot);
      glow.pool(p.x, p.z, 12, [1, 0.6, 0.27], 0.85, slot);
    }
  }
  for (const l of lanes)
    for (let at = 9; at < l.line.length_m - 5; at += 24) {
      const p = along(l.line, at),
        x = p.x - p.tz * (l.half + 0.8),
        z = p.z + p.tx * (l.half + 0.8);
      if (nearest(river, x, z).d < 15 || nearest(rail, x, z).d < 4) continue;
      lamp(B, glow, x, ground(x, z), z, 0);
    }
  // Front gardens.
  for (const lot of lots) {
    if (lot.style === 'town' || lot.kind === 'shed') continue;
    B.slot = lot.slot;
    const c = Math.cos(lot.yaw),
      s = Math.sin(lot.yaw),
      W = (x, z) => [lot.x + x * c + z * s, lot.z - x * s + z * c],
      w = lot.w / 2 + 1.4,
      f = lot.d / 2 + 2.6;
    if (lot.kind === 'home' && lot.street !== 'station' && R.chance(0.75)) {
      B.trim(() => {
        fence(B, [W(-w, lot.d / 2 - 1), W(-w, f), W(-1.9, f)], R);
        fence(B, [W(1.9, f), W(w, f), W(w, lot.d / 2 - 1)], R);
      });
    }
    if (R.chance(0.3)) {
      const q = W(R.pick([-1, 1]) * R.range(2.4, 3.6), lot.d / 2 + 1.7);
      B.trim(() => snowman(B, q[0], q[1], lot.yaw + R.range(-0.5, 0.5), R));
    }
    if (R.chance(0.55)) {
      const q = W(R.pick([-1, 1]) * (lot.w / 2 + 0.6), lot.d / 2 + 1.4);
      if (freeAt(q[0], q[1], -1)) trees.push({ x: q[0], z: q[1], h: R.range(2.4, 4.2), fairy: lot.slot });
    }
    for (let i = 0; i < 3; i++) {
      const q = W(R.range(-lot.w, lot.w), -lot.d / 2 - R.range(3, 9));
      if (
        R.chance(0.6) &&
        freeAt(q[0], q[1], 1.5) &&
        streets.every((t) => nearest(t.line, q[0], q[1]).d > t.half + 2) &&
        nearest(rail, q[0], q[1]).d > 6 &&
        nearest(river, q[0], q[1]).d > 13
      )
        trees.push({ x: q[0], z: q[1], h: R.range(5, 10) });
    }
  }
}
export function star(B, x, y, z, r, yaw = 0, glowAmt = 2.4) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    P = (a, q, o) => [x + Math.cos(a) * q * c + o * s, y + Math.sin(a) * q, z - Math.cos(a) * q * s + o * c];
  for (let i = 0; i < 10; i++) {
    const a0 = (i / 10) * 6.2832 + Math.PI / 2,
      a1 = ((i + 1) / 10) * 6.2832 + Math.PI / 2,
      r0 = i % 2 ? r * 0.44 : r,
      r1 = i % 2 ? r : r * 0.44;
    for (const o of [1, -1]) {
      const f = [P(0, 0, o * r * 0.3), P(a0, r0, 0), P(a1, r1, 0)];
      B.face(o > 0 ? f : f.reverse(), { glow: glowAmt * (i % 2 ? 1 : 0.8) });
    }
  }
}

/** Pond-side lights, moored boats, reeds and jetties. */
export function buildWaterside(B, glow, slots) {
  const R = rng(88),
    p = places.pond,
    slot = slots.street.forest;
  const poles = 14,
    at = (i) => {
      const a = (i / poles) * 6.2832;
      return [p.x + Math.sin(a) * (p.r + 2.6), p.z + Math.cos(a) * (p.r + 2.6)];
    };
  for (let i = 0; i < poles; i++) {
    const [x, z] = at(i),
      [x2, z2] = at(i + 1),
      g = ground(x, z);
    B.frame(x, g, z);
    B.slot = slot;
    B.mat(L.beam, '#4a3a34');
    B.box(0, -0.3, 0, 0.14, 3.7, 0.14);
    B.drift(0, 3.4, 0, 0.2, 0.2, 0.12);
    B.frame(x, 0, z);
    const g2 = ground(x2, z2);
    glow.string(
      B,
      [...Array(7)].map((_, k) => {
        const t = k / 6;
        return [(x2 - x) * t, lerp(g, g2, t) + 3.4 - 0.9 * 4 * t * (1 - t) * 0.8, (z2 - z) * t];
      }),
      slot,
      { gap: 0.55, size: 0.17, seed: i },
    );
    glow.pool(x * 0.9 + p.x * 0.1, z * 0.9 + p.z * 0.1, 9, [1, 0.6, 0.28], 0.7, slot);
  }
  glow.pool(p.x, p.z, 30, [1, 0.66, 0.36], 0.5, slot);
  for (let i = 0; i < 5; i++) {
    const a = R() * 6.28;
    B.trim(() => bench(B, p.x + Math.sin(a) * (p.r + 4.4), p.z + Math.cos(a) * (p.r + 4.4), a + Math.PI));
  }
  // Boats asleep in the bay, with lanterns that belong to 東灣.
  let n = 0;
  for (let t = 0; t < 400 && n < 15; t++) {
    const x = R.range(-190, 270),
      z = R.range(140, 215),
      d = -inland(x, z);
    if (
      d < 6 ||
      d > 34 ||
      Math.hypot(x - places.light.x, z - places.light.z) < 20 ||
      Math.abs(x - 12) < 14 ||
      nearest(river, x, z).d < 14
    )
      continue;
    n++;
    const slotB = x > 90 ? slots.street.bay : slots.street.lake;
    B.frame(x, 0, z, R() * 6.28);
    B.slot = slotB;
    const c = R.pick(['#8f3a32', '#3a5f74', '#d9cfbf', '#466a58']),
      l = R.range(5, 7.5),
      w = l * 0.32;
    const hull = (s, side) => {
      const k = 1 - Math.pow(Math.abs(s), 2.6);
      return [side * w * k, 0, (s * l) / 2];
    };
    for (const side of [-1, 1])
      for (let i = 0; i < 8; i++) {
        const s0 = -1 + i / 4,
          s1 = s0 + 0.25,
          a = hull(s0, side),
          b = hull(s1, side),
          rise = (q) => 0.75 + 0.45 * q * q;
        B.mat(L.board, c);
        B.face(
          [
            [a[0] * 0.7, -0.2, a[2] * 0.92],
            [b[0] * 0.7, -0.2, b[2] * 0.92],
            [b[0], rise(s1), b[2]],
            [a[0], rise(s0), a[2]],
          ],
          { glow: 0.3 },
        );
        B.mat(L.snow, '#fff', K.snow);
        B.face([
          [0, 0.72, a[2]],
          [a[0] * 0.96, rise(s0) - 0.08, a[2]],
          [b[0] * 0.96, rise(s1) - 0.08, b[2]],
          [0, 0.72, b[2]],
        ]);
      }
    B.mat(L.board, '#e2d8c8');
    B.box(0, 0.6, -l * 0.12, w * 0.95, 1.4, l * 0.28, { glow: 0.5 });
    B.drift(0, 2, -l * 0.12, w * 1.05, l * 0.32, 0.26);
    B.mat(L.beam, '#5a4634');
    B.box(0, 0.6, l * 0.12, 0.12, 5, 0.12);
    glow.string(
      B,
      [
        [0, 1.2, l / 2],
        [0, 5.5, l * 0.12],
        [0, 1.2, -l / 2],
      ],
      slotB,
      { gap: 0.5, size: 0.15, seed: n },
    );
    B.mat(L.plain, [1, 0.62, 0.26], K.glow);
    B.box(0, 2.6, l * 0.12 + 0.2, 0.22, 0.34, 0.22, { glow: 3 });
    glow.halo(B.at([0, 2.8, l * 0.12 + 0.2]), [1, 0.56, 0.22], 3, slotB);
    glow.pool(x, z, 11, [1, 0.56, 0.22], 0.8, slotB);
  }
}

/** Where people gather outside the streets. Filled while building; the villagers read it later. */
export const gather = { fire: null, counters: [] };
/** The miller's yard, and a place to warm up beside the rink. */
export function buildYards(B, glow, lots) {
  const R = rng(515),
    { x, z } = places.mill,
    on = (dx, dz, yaw = 0) => B.frame(x + dx, ground(x + dx, z + dz), z + dz, yaw);
  B.slot = 0;
  B.trim(() =>
    fence(
      B,
      [...Array(15)].map((_, i) => {
        const a = 0.42 + (i / 14) * 5.44;
        return [x + Math.sin(a) * 11.5, z + Math.cos(a) * 11.5];
      }),
      R,
    ),
  );
  // Flour sacks by the door, one of them for tonight's gingerbread.
  for (const [dx, dz, h] of [
    [2.3, 5.9, 0],
    [3.2, 5.5, 0],
    [2.7, 6.5, 0],
    [2.75, 5.95, 0.62],
  ]) {
    on(dx, dz, R() * 3);
    B.mat(L.plain, R.pick(['#bda884', '#c9b795', '#a99571']));
    B.lathe(
      0,
      h,
      0,
      [
        [0.3, 0],
        [0.44, 0.14],
        [0.4, 0.46],
        [0.16, 0.66],
        [0.22, 0.78],
        [0, 0.8],
      ],
      9,
      { glow: 0.3 },
    );
  }
  // A handcart, snowed in since the afternoon.
  on(-4.6, 7.4, 0.7);
  B.mat(L.board, '#6d4a34');
  B.box(0, 0.62, 0, 1.3, 0.08, 2.3);
  for (const s of [-1, 1]) {
    B.box(s * 0.66, 0.66, 0, 0.07, 0.4, 2.3);
    B.beam([s * 0.5, 0.66, 1.1], [s * 0.42, 0.2, 2.5], 0.07);
    B.tube(
      [
        [s * 0.8, 0.5, -0.2],
        [s * 0.88, 0.5, -0.2],
      ],
      0.52,
      14,
    );
  }
  B.drift(0, 0.7, 0, 1.2, 2.2, 0.42);
  // Firewood along the back wall.
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < 9 - r; i++) {
      on(-6.4, -1.6 + (i + r / 2) * 0.36);
      B.mat(L.board, R.pick(['#6a4a34', '#7a573c', '#5c4030']));
      B.tube(
        [
          [-0.55, 0.17 + r * 0.31, 0],
          [0.55, 0.17 + r * 0.31, 0],
        ],
        0.17,
        6,
        { glow: 0.2 },
      );
    }
  on(-6.4, -0.1);
  B.drift(0, 1.28, 0, 1.2, 2.2, 0.3);
  lamp(B, glow, x + 4.6, ground(x + 4.6, z + 8.6), z + 8.6, 0);

  // Beside the rink: a fire with log seats and two counters selling something hot.
  const p = places.pond,
    spot = (a, r) => ({ x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r }),
    free = (q, pad) =>
      !lots.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < Math.max(o.w, o.d) / 2 + pad) &&
      nearest(rail, q.x, q.z).d > 9 &&
      streets.every((s) => nearest(s.line, q.x, q.z).d > s.half + pad);
  let best = null;
  for (let a = 0; a < 6.28; a += 0.1) {
    const f = spot(a, p.r + 7.4);
    if (![f, spot(a - 0.24, p.r + 6.6), spot(a + 0.24, p.r + 6.6)].every((q) => free(q, 3.4))) continue;
    // Closest to the middle of town, where people come from.
    if (!best || Math.hypot(f.x, f.z) < Math.hypot(best.f.x, best.f.z)) best = { a, f };
  }
  if (!best) return;
  const { f, a } = best;
  gather.fire = f;
  B.frame(f.x, ground(f.x, f.z), f.z);
  B.mat(L.stone, '#8f888c');
  for (let i = 0; i < 9; i++) {
    const k = (i / 9) * 6.2832;
    B.box(Math.sin(k) * 0.95, -0.1, Math.cos(k) * 0.95, 0.44, 0.38, 0.34, { turn: k, glow: 1.4 });
  }
  B.mat(L.beam, '#3a2820');
  for (let i = 0; i < 5; i++) {
    const k = i * 1.2566 + 0.3;
    B.beam(
      [Math.sin(k) * 0.72, 0.05, Math.cos(k) * 0.72],
      [Math.sin(k + 2.6) * 0.12, 0.85, Math.cos(k + 2.6) * 0.12],
      0.17,
    );
  }
  for (const [r, h, c] of [
    [0.52, 1.25, [1, 0.3, 0.05]],
    [0.34, 1.6, [1, 0.52, 0.12]],
    [0.18, 1.15, [1, 0.82, 0.42]],
  ]) {
    B.mat(L.plain, c, K.glow);
    B.lathe(
      R.range(-0.08, 0.08),
      0.14,
      R.range(-0.08, 0.08),
      [
        [r * 0.7, 0],
        [r, h * 0.22],
        [r * 0.62, h * 0.55],
        [r * 0.2, h * 0.85],
        [0, h],
      ],
      7,
      { glow: 2.6 },
    );
  }
  glow.halo([f.x, ground(f.x, f.z) + 0.9, f.z], [1, 0.45, 0.14], 4.2, 0);
  glow.pool(f.x, f.z, 13, [1, 0.5, 0.18], 1.5, 0);
  glow.smoke.push({ p: [f.x, ground(f.x, f.z) + 1.6, f.z], slot: 0, seed: 0.37, size: 0.8 });
  for (const k of [0.5, 2.4, 4.3]) {
    const sx = f.x + Math.sin(a + k) * 2.9,
      sz = f.z + Math.cos(a + k) * 2.9;
    B.frame(sx, ground(sx, sz), sz, a + k);
    B.mat(L.board, '#6a4a34');
    B.tube(
      [
        [-1, 0.24, 0],
        [1, 0.24, 0],
      ],
      0.26,
      8,
      { glow: 0.4 },
    );
    B.drift(0, 0.42, -0.08, 1.9, 0.3, 0.1);
  }
  for (const k of [-0.24, 0.24]) {
    const q = spot(a + k, p.r + 6.6),
      yaw = Math.atan2(p.x - q.x, p.z - q.z);
    stall(B, glow, q.x, q.z, yaw, R, 0);
    gather.counters.push({ ...q, yaw });
  }
}
