// The places people give directions by. Each belongs to a street and lights up when that street is finished.
import { LAYER as L, KIND as K, Builder } from './builder.js';
import { lerp, clamp, rng, along, nearest } from '../util/math.js';
import { places, rail, river, lanes, halt } from './plan.js';
import { ground, plazaY, churchY } from './terrain.js';
import { gableRoof, walls, windowAt, wreath } from './houses.js';

const STONE = '#a9a2a4',
  PALE = '#cfc6bd';

/** Masonry span with a round arch cut through it, between two points on the ground plan. */
function archSpan(B, a, b, half, top0, top1, foot, { rise, color = STONE, layer = L.stone, thick = 1.1, pier = 1.3 }) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    len = Math.hypot(dx, dz),
    ux = dx / len,
    uz = dz / len,
    nx = -uz,
    nz = ux,
    open = len - pier * 2,
    crown = Math.min(top0, top1) - thick,
    spring = crown - rise;
  const P = (s, y, side) => [a[0] + ux * s + nx * side * half, y, a[1] + uz * s + nz * side * half],
    n = 12,
    topAt = (s) => lerp(top0, top1, s / len);
  const under = (s) => {
    const t = (s - pier) / open;
    if (t <= 0 || t >= 1) return foot;
    const k = 1 - (2 * t - 1) ** 2;
    return spring + rise * Math.sqrt(k);
  };
  B.mat(layer, color);
  for (const side of [-1, 1]) {
    const quad = (s0, s1, y0, y1) => {
      const q = [P(s0, y0, side), P(s1, y1, side), P(s1, topAt(s1), side), P(s0, topAt(s0), side)],
        uv = [
          [s0, y0],
          [s1, y1],
          [s1, topAt(s1)],
          [s0, topAt(s0)],
        ];
      if (side < 0) {
        q.reverse();
        uv.reverse();
      }
      B.face(q.slice().reverse(), { uv: uv.reverse(), ao: 0.92 });
    };
    quad(0, pier, foot, foot);
    quad(len - pier, len, foot, foot);
    for (let i = 0; i < n; i++) {
      const t0 = (1 - Math.cos((Math.PI * i) / n)) / 2,
        t1 = (1 - Math.cos((Math.PI * (i + 1)) / n)) / 2,
        s0 = pier + open * t0,
        s1 = pier + open * t1,
        y0 = i === 0 ? spring : under(s0),
        y1 = i === n - 1 ? spring : under(s1);
      quad(s0, s1, y0, y1);
    }
  }
  // Inside of the arch.
  B.mat(layer, '#85808a');
  for (let i = 0; i < n; i++) {
    const t0 = (1 - Math.cos((Math.PI * i) / n)) / 2,
      t1 = (1 - Math.cos((Math.PI * (i + 1)) / n)) / 2,
      s0 = pier + open * t0,
      s1 = pier + open * t1,
      y0 = i === 0 ? spring : under(s0),
      y1 = i === n - 1 ? spring : under(s1);
    B.face([P(s0, y0, 1), P(s0, y0, -1), P(s1, y1, -1), P(s1, y1, 1)], { ao: 0.5 });
  }
  for (const [s, f] of [
    [pier, 1],
    [len - pier, -1],
  ]) {
    const q = [P(s, foot, 1), P(s, foot, -1), P(s, spring, -1), P(s, spring, 1)];
    if (f < 0) q.reverse();
    B.face(q, { ao: 0.6 });
  }
}
/** Parapet with snow along a run of points. */
function parapet(B, pts, h, w, color = STONE) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i],
      b = pts[i + 1],
      dx = b[0] - a[0],
      dz = b[2] - a[2],
      l = Math.hypot(dx, dz),
      t = Math.atan2(dx, dz);
    B.mat(L.stone, color);
    B.beam([a[0], a[1] + h / 2, a[2]], [b[0], b[1] + h / 2, b[2]], w, h, { open: true });
    B.drift((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + h, (a[2] + b[2]) / 2, w, l + 0.1, 0.24, t);
  }
}

export function buildBridges(B, glow, slots, solids) {
  // Road bridge from the plaza to the mill side.
  B.frame(0, 0, 0);
  const lane = lanes[0].line,
    near = lane.filter((p) => nearest(river, p.x, p.z).d < 21),
    a = near[0],
    b = near.at(-1),
    y0 = a.y,
    y1 = b.y,
    foot = -1;
  const hump = (p) => Math.sin(clamp((p.s - a.s) / (b.s - a.s)) * Math.PI) * 1.1,
    m = 3;
  const cut = (i) => along(lane, lerp(a.s, b.s, i / m));
  B.slot = slots.street.river;
  for (let i = 0; i < m; i++) {
    const p = cut(i),
      q = cut(i + 1),
      h0 = lerp(y0, y1, i / m) + hump(p),
      h1 = lerp(y0, y1, (i + 1) / m) + hump(q);
    archSpan(B, [p.x, p.z], [q.x, q.z], 4.4, h0, h1, foot, { rise: 4.6, thick: 1, pier: 1.2 });
    solids.push({ kind: 'deck', a: p, b: q, half: 4.6, y0: Math.min(h0, h1) - 1.6, y1: Math.max(h0, h1) + 1 });
    if (i) solids.push({ kind: 'pier', x: p.x, z: p.z, r: 1.6, y0: -3, y1: h0 });
  }
  const N = 14,
    deck = [...Array(N + 1)].map((_, i) => {
      const p = along(lane, lerp(a.s - 4, b.s + 4, i / N));
      return {
        p,
        y: i === 0 || i === N ? p.y + 0.05 : lerp(y0, y1, clamp((p.s - a.s) / (b.s - a.s))) + hump(p) + 0.06,
      };
    }),
    side = (q, s, dy = 0) => [q.p.x - q.p.tz * s, q.y + dy, q.p.z + q.p.tx * s];
  for (let i = 0; i < N; i++) {
    B.mat(L.cobble, '#8b8890');
    B.face([side(deck[i], 4.2), side(deck[i + 1], 4.2), side(deck[i + 1], -4.2), side(deck[i], -4.2)]);
    B.mat(L.snow, '#fff', K.snow);
    for (const k of [-1, 1]) {
      const q = [
        side(deck[i], k * 4.2, 0.12),
        side(deck[i + 1], k * 4.2, 0.12),
        side(deck[i + 1], k * 2.7, 0.02),
        side(deck[i], k * 2.7, 0.02),
      ];
      B.face(k > 0 ? q : q.reverse());
    }
  }
  for (const k of [-1, 1]) {
    parapet(
      B,
      deck.filter((_, i) => i % 2 === 0).map((q) => side(q, k * 4.35)),
      0.95,
      0.4,
    );
    glow.string(
      B,
      deck.map((q) => side(q, k * 4.6, 0.75)),
      slots.street.river,
      { gap: 0.8, seed: 2 },
    );
  }

  // Railway: viaduct wherever the line runs well above the ground.
  B.slot = 0;
  const L0 = rail.length_m,
    bays = Math.round(L0 / 15),
    hi = [];
  for (let i = 0; i <= bays; i++) {
    const p = along(rail, (L0 * i) / bays);
    p.g = ground(p.x, p.z);
    p.up = p.y - p.g;
    hi.push(p);
  }
  for (let i = 0; i < bays; i++) {
    const p = hi[i],
      q = hi[i + 1],
      up = Math.max(p.up, q.up),
      low = Math.min(p.g, q.g, ground((p.x + q.x) / 2, (p.z + q.z) / 2)) - 2;
    if (up < 3.6) {
      if (up > 0.4) {
        B.mat(L.stone, STONE);
      }
      continue;
    }
    archSpan(B, [p.x, p.z], [q.x, q.z], 2.6, p.y, q.y, low, {
      rise: Math.min(4.6, Math.max(1.2, up * 0.42)),
      color: '#a06a5c',
      layer: L.brick,
      thick: 1.2,
      pier: 1.15,
    });
    solids.push(
      { kind: 'deck', a: p, b: q, half: 2.9, y0: Math.min(p.y, q.y) - 1.8, y1: Math.max(p.y, q.y) + 0.9 },
      { kind: 'pier', x: p.x, z: p.z, r: 1.7, y0: low, y1: p.y },
    );
    for (const k of [-1, 1]) {
      const f = (r, dy) => [r.x - r.tz * k * 2.6, r.y + dy, r.z + r.tx * k * 2.6];
      parapet(B, [f(p, 0), f(q, 0)], 0.6, 0.34, '#b9aea8');
    }
  }
  // Brick buttresses where two spans meet, so no light shows through the joint on a bend.
  const tall = (i) => i >= 0 && i < bays && Math.max(hi[i].up, hi[i + 1].up) >= 3.6;
  for (let i = 0; i <= bays; i++) {
    if (!tall(i) && !tall(i - 1)) continue;
    const p = hi[i],
      foot = ground(p.x, p.z) - 2.5;
    B.frame(p.x, foot, p.z, Math.atan2(-p.tz, p.tx));
    B.mat(L.brick, '#a06a5c');
    B.box(0, 0, 0, 1.1, p.y - 0.28 - foot, 5.6, { skip: 'b' });
    B.mat(L.stone, '#b9aea8');
    B.box(0, p.y - 0.28 - foot, 0, 1.4, 0.3, 5.9);
  }
  // Track: snow bed, sleepers, two rails.
  for (let i = 0; i < rail.length - 1; i++) {
    const p = rail[i],
      q = rail[i + 1],
      S = (r, s, dy) => [r.x - r.tz * s, r.y + dy, r.z + r.tx * s];
    B.frame(p.x, 0, p.z);
    const o = (v) => [v[0] - p.x, v[1], v[2] - p.z];
    B.base = p.y;
    B.mat(L.snow, '#fff', K.snow);
    B.face([S(p, 2.5, 0.02), S(q, 2.5, 0.02), S(q, -2.5, 0.02), S(p, -2.5, 0.02)].map(o));
    B.mat(L.beam, '#4a3a32');
    for (const t of [0.15, 0.48, 0.82]) {
      const r = { x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t), z: lerp(p.z, q.z, t), tx: p.tx, tz: p.tz };
      B.beam(o(S(r, -1.15, 0.05)), o(S(r, 1.15, 0.05)), 0.22, 0.12);
    }
    B.mat(L.plain, '#565a66');
    for (const k of [-0.72, 0.72]) B.beam(o(S(p, k, 0.16)), o(S(q, k, 0.16)), 0.09, 0.14, { open: true });
  }
}

export function buildClockTower(B, BO, glow, slots, solids) {
  const { x, z } = places.clock,
    y = plazaY,
    w = 11,
    W = 5.5,
    slot = slots.street.main;
  B.frame(x, y, z);
  B.slot = slot;
  const shaft = 22,
    bell0 = 23.4,
    bell1 = 31.4;
  walls(B, w, w, shaft, 2, L.stone, '#b4a89f');
  B.mat(L.stone, PALE);
  for (const h of [6.5, 14.2, shaft]) B.box(0, h, 0, w + 0.8, 0.5, w + 0.8, { glow: 0.2 });
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ])
    B.box(a * W, 0, b * W, 1.5, shaft, 1.5, { taper: 0.9 });
  const R = rng(5);
  for (const f of [0, 1, 2, 3]) {
    const s = [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ][f];
    for (const h of [2.2, 8.4])
      for (const o of [-2.2, 2.2])
        windowAt(B, s[0] ? s[0] * W : o, h, s[1] ? s[1] * W : o, 1.3, 2.9, f, { frame: PALE, slot, R });
  }
  // Dials, lit from behind.
  const dials = [];
  for (let f = 0; f < 4; f++) {
    const a = (f * Math.PI) / 2,
      s = Math.sin(a),
      c = Math.cos(a),
      T = (u, v, o) => [s * (W + o) + c * u, 18.2 + v, c * (W + o) - s * u];
    const ring = (r, o, n = 28) =>
      [...Array(n)].map((_, i) => T(Math.cos((i / n) * 6.2832) * r, Math.sin((i / n) * 6.2832) * r, o));
    B.mat(L.stone, PALE);
    const o1 = ring(3.25, 0.35),
      o0 = ring(3.25, 0),
      i1 = ring(2.75, 0.35);
    for (let i = 0; i < 28; i++) {
      const j = (i + 1) % 28;
      B.face([o1[i], o1[j], i1[j], i1[i]].reverse());
      B.face([o0[i], o0[j], o1[j], o1[i]]);
    }
    B.mat(L.plain, [1, 0.8, 0.5], K.glow);
    const m = ring(2.78, 0.2);
    for (let i = 0; i < 28; i++) B.face([T(0, 0, 0.2), m[i], m[(i + 1) % 28]], { glow: 0.95 });
    B.mat(L.plain, '#1d1a22');
    for (let i = 0; i < 12; i++) {
      const q = (i / 12) * 6.2832,
        l0 = i % 3 ? 2.25 : 2.0,
        sw = i % 3 ? 0.09 : 0.16,
        cx = Math.cos(q),
        sy = Math.sin(q),
        pt = (r, k) => T(cx * r - sy * k, sy * r + cx * k, 0.24);
      B.face([pt(l0, -sw), pt(2.62, -sw), pt(2.62, sw), pt(l0, sw)]);
    }
    dials.push({ x: x + s * (W + 0.34), y: y + 18.2, z: z + c * (W + 0.34), yaw: a });
    glow.halo([x + s * (W + 1.2), y + 18.2, z + c * (W + 1.2)], [1, 0.72, 0.4], 7, slot);
  }
  // Open belfry: wide enough to fly a sleigh through.
  BO.frame(x, y, z);
  BO.slot = slot;
  BO.mat(L.stone, PALE);
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    BO.box(a * (W - 0.4), shaft + 0.5, b * (W - 0.4), 1.7, bell1 - shaft - 0.5, 1.7, { glow: 0.25 });
    solids.push({ kind: 'pier', x: x + a * (W - 0.4), z: z + b * (W - 0.4), r: 1.1, y0: y + shaft, y1: y + bell1 });
  }
  BO.drift(0, shaft + 0.5, 0, w - 1.4, w - 1.4, 0.25);
  BO.mat(L.stone, PALE);
  for (let f = 0; f < 4; f++) {
    const s = f % 2,
      k = f < 2 ? 1 : -1,
      n = 10;
    for (let i = 0; i < n; i++) {
      const u0 = lerp(-4.3, 4.3, i / n),
        u1 = lerp(-4.3, 4.3, (i + 1) / n),
        h = (u) => bell1 - 3.4 + 3 * Math.sqrt(Math.max(0, 1 - (u / 4.3) ** 2)),
        T = (u, v, o) => (s ? [k * (W - o), v, -k * u] : [k * u, v, k * (W - o)]);
      BO.face([T(u0, h(u0), 0.1), T(u1, h(u1), 0.1), T(u1, bell1, 0.1), T(u0, bell1, 0.1)], { glow: 0.4 });
      BO.face([T(u1, h(u1), 1.1), T(u0, h(u0), 1.1), T(u0, bell1, 1.1), T(u1, bell1, 1.1)], { glow: 0.5 });
      BO.face([T(u0, h(u0), 1.1), T(u1, h(u1), 1.1), T(u1, h(u1), 0.1), T(u0, h(u0), 0.1)], { ao: 0.7, glow: 0.5 });
    }
  }
  BO.box(0, bell1, 0, w + 1.2, 0.7, w + 1.2, { glow: 0.2 });
  solids.push({ kind: 'box', x, z, hx: 6.2, hz: 6.2, y0: y + bell1 - 0.4, y1: y + 60 });
  const roof = [
    [7.2, 0],
    [6.4, 0.5],
    [4.9, 2.4],
    [3.5, 6],
    [1.9, 11],
    [0.7, 16.5],
    [0.14, 20.5],
  ];
  BO.mat(L.slate, '#41525c');
  BO.frame(x, y + bell1 + 0.7, z, Math.PI / 4);
  BO.slot = slot;
  BO.lathe(0, 0, 0, roof, 4, { glow: 0.05, uvScale: 1.6 });
  BO.mat(L.snow, '#fff', K.snow);
  BO.sheet(
    24,
    5,
    (u, v) => {
      const a = -u * 6.2832,
        k = Math.pow(Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), -1),
        j = v * 5,
        prof = [
          [7.5, 0.05],
          [7.1, 0.62],
          [5.4, 2.6],
          [3.9, 6.1],
          [2.2, 11],
          [0.9, 16],
        ][Math.round(j)],
        q = 0.72 + 0.28 * k * 0.72,
        wob = 1 + 0.03 * Math.sin(u * 40);
      return [Math.cos(a) * prof[0] * q * wob, prof[1] + 0.1, Math.sin(a) * prof[0] * q * wob];
    },
    { closeU: true, flip: true },
  );
  BO.mat(L.plain, '#d9a53c');
  BO.lathe(
    0,
    20.2,
    0,
    [
      [0.1, 0],
      [0.34, 0.35],
      [0.34, 0.7],
      [0.08, 1],
      [0.05, 2.6],
      [0, 2.7],
    ],
    8,
    { glow: 0.5 },
  );
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    glow.string(
      BO,
      roof.map(([r, h]) => [Math.cos(a) * (r + 0.4), h + 0.2, Math.sin(a) * (r + 0.4)]),
      slot,
      { gap: 0.7, mono: true, size: 0.2 },
    );
  }
  // The bell.
  BO.frame(x, y, z);
  BO.slot = slot;
  BO.mat(L.plain, '#b8862f');
  BO.lathe(
    0,
    bell1 - 2.5,
    0,
    [
      [1.15, 0],
      [1.02, 0.2],
      [0.78, 0.8],
      [0.66, 1.4],
      [0.4, 1.8],
      [0, 1.9],
    ],
    14,
    { glow: 0.5 },
  );
  glow.halo([x, y + bell0 + 4, z], [1, 0.6, 0.26], 9, slot);
  glow.pool(x, z, 24, [1, 0.6, 0.28], 0.5, slot);
  glow.pool(x - 4, z + 9, 12, [1, 0.6, 0.28], 0.8, slot);
  return dials;
}

export function buildChurch(B, glow, slots) {
  const { x, z } = places.church,
    y = churchY(),
    slot = slots.street.church,
    R = rng(9);
  B.frame(x, y, z, 0);
  B.slot = slot;
  const w = 13,
    d = 27,
    e = 9;
  walls(B, w, d, e, 5, L.stone, '#b3aaa6');
  const roof = gableRoof(B, glow, {
    len: d,
    span: w,
    eave: e,
    rise: 9.5,
    ridgeX: false,
    slate: '#3f4a55',
    R,
    snow: 0.6,
    sweep: 0.06,
    sag: 0.1,
    icicles: true,
  });
  const n = 8;
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const b0 = lerp(-w / 2, w / 2, i / n),
        b1 = lerp(-w / 2, w / 2, (i + 1) / n),
        q = [
          [b0, e, (s * d) / 2],
          [b1, e, (s * d) / 2],
          [b1, roof.prof(b1), (s * d) / 2],
          [b0, roof.prof(b0), (s * d) / 2],
        ];
      B.mat(L.stone, '#b3aaa6');
      B.face(s > 0 ? q : q.reverse(), { glow: 0.2 });
    }
  // Buttresses and tall coloured windows.
  const glass = [
    [1, 0.35, 0.12],
    [1, 0.75, 0.25],
    [0.35, 0.6, 1],
    [0.95, 0.2, 0.22],
    [0.4, 0.9, 0.55],
  ];
  const lancet = (px, pz, f, ww, hh, y0) => {
    const s = [
        [1, 0, 0, 1],
        [0, 1, -1, 0],
        [-1, 0, 0, -1],
        [0, -1, 1, 0],
      ][f],
      P = (a, b) => [px + a * s[0] + 0.06 * s[1], y0 + b, pz + a * s[2] + 0.06 * s[3]];
    B.mat(L.plain, PALE);
    B.box(px, y0 - 0.25, pz, s[0] ? ww + 0.5 : 0.3, 0.22, s[0] ? 0.3 : ww + 0.5);
    const rows = Math.round(hh / 0.55);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < 3; c++) {
        const a0 = -ww / 2 + (ww * c) / 3 + 0.03,
          a1 = a0 + ww / 3 - 0.06,
          b0 = (hh * r) / rows + 0.03,
          b1 = b0 + hh / rows - 0.06,
          cap = (b) => (Math.max(0, (b - hh * 0.72) / (hh * 0.28)) * ww) / 2,
          cl = (a, b) => Math.sign(a) * Math.min(Math.abs(a), ww / 2 - cap(b) + 0.001);
        B.mat(L.plain, glass[(r * 2 + c * 3 + f) % 5], K.glow);
        B.face([P(cl(a0, b0), b0), P(cl(a1, b0), b0), P(cl(a1, b1), b1), P(cl(a0, b1), b1)], { glow: 1.1 });
      }
  };
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const zz = lerp(-d / 2 + 2, d / 2 - 2.4, i / 5);
      lancet((s * w) / 2, zz, s > 0 ? 1 : 3, 1.5, 5.4, 2);
      if (i < 5) {
        const zb = zz + (d - 4.4) / 10;
        B.mat(L.stone, '#a59d9b');
        B.box(s * (w / 2 + 0.5), -1, zb, 1.3, 7.6, 0.8, { taper: 0.6 });
        B.drift(s * (w / 2 + 0.45), 6.55, zb, 0.8, 0.6, 0.3);
      }
      const q = B.at([s * (w / 2 + 3), 0, zz]);
      glow.pool(q[0], q[2], 6, glass[i % 5], 0.55, slot);
    }
  // Tower and spire on the south front.
  const tz = d / 2 + 2.4,
    tw = 7.4,
    th = 19;
  B.frame(x, y, z + tz);
  B.slot = slot;
  walls(B, tw, tw, th, 5, L.stone, '#bbb1ab');
  B.mat(L.stone, PALE);
  for (const h of [8.6, 14, th]) B.box(0, h, 0, tw + 0.7, 0.4, tw + 0.7);
  for (const f of [0, 1, 3]) {
    const s = [[0, 1], [1, 0], 0, [-1, 0]][f];
    lancet((s[0] * tw) / 2, (s[1] * tw) / 2, f, 1.7, 3.6, 14.8);
  }
  lancet(0, -tw / 2, 2, 1.7, 3.6, 14.8);
  // Rose window and porch.
  const rose = 1.9;
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * 6.2832 + 0.03,
        a1 = ((i + 1) / 12) * 6.2832 - 0.03,
        r0 = r * 0.6 + 0.06,
        r1 = r0 + 0.52,
        P = (a, q) => [Math.cos(a) * q, 11.2 + Math.sin(a) * q, tw / 2 + 0.07];
      B.mat(L.plain, glass[(i + r * 2) % 5], K.glow);
      B.face([P(a0, r0), P(a0, r1), P(a1, r1), P(a1, r0)].reverse().reverse(), { glow: 1.3 });
    }
  B.mat(L.stone, PALE);
  B.tube(
    [...Array(21)].map((_, i) => [
      Math.cos((i / 20) * 6.2832) * (rose + 0.1),
      11.2 + Math.sin((i / 20) * 6.2832) * (rose + 0.1),
      tw / 2 + 0.08,
    ]),
    0.18,
    5,
  );
  B.mat(L.board, '#6a3a2a');
  B.box(0, 0, tw / 2 + 0.05, 2.2, 3.4, 0.14, { glow: 0.6 });
  wreath(B, 0, 2.4, tw / 2 + 0.2, 0.5, R);
  B.mat(L.stone, PALE);
  for (const k of [-1, 1]) B.box(k * 1.6, 0, tw / 2 + 0.5, 0.5, 3.8, 1);
  B.face([
    [-2.2, 3.8, tw / 2 + 1.1],
    [2.2, 3.8, tw / 2 + 1.1],
    [0, 5.6, tw / 2 + 1.1],
  ]);
  B.drift(0, 4.4, tw / 2 + 0.5, 3.4, 1.2, 0.5);
  for (let i = 0; i < 4; i++) {
    B.mat(L.stone, STONE);
    B.box(0, -0.3 - i * 0.28, tw / 2 + 1.4 + i * 0.5, 5 + i, 0.28, 1);
  }
  const sp = [
    [5.6, 0],
    [4.9, 0.35],
    [3.9, 1.8],
    [2.9, 5.5],
    [1.6, 11.5],
    [0.6, 17],
    [0.1, 20],
  ];
  B.frame(x, y + th + 0.4, z + tz, Math.PI / 8);
  B.slot = slot;
  B.mat(L.slate, '#3d4c58');
  B.lathe(0, 0, 0, sp, 8, { uvScale: 1.4 });
  B.mat(L.snow, '#fff', K.snow);
  B.lathe(
    0,
    0.12,
    0,
    [
      [5.7, 0],
      [5.4, 0.45],
      [4.2, 1.9],
      [3.15, 5.4],
      [2.0, 10],
      [1.2, 13.4],
    ],
    16,
    {},
  );
  B.mat(L.plain, '#e0b04a');
  B.box(0, 19.6, 0, 0.14, 2.6, 0.14, { glow: 0.6 });
  B.box(0, 21.2, 0, 1.1, 0.14, 0.14, { glow: 0.6 });
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    glow.string(
      B,
      sp.map(([r, h]) => [Math.cos(a) * (r + 0.35), h + 0.2, Math.sin(a) * (r + 0.35)]),
      slot,
      { gap: 0.9, mono: true, size: 0.17 },
    );
  }
  glow.halo([x, y + 11.2, z + tz + tw / 2 + 1.5], [1, 0.6, 0.35], 6, slot);
  glow.pool(x, z + tz + 9, 15, [1, 0.6, 0.3], 0.9, slot);
  // Graveyard wall with snow.
  B.frame(x, 0, z);
  B.slot = 0;
  const wall = [...Array(25)].map((_, i) => {
    const a = lerp(0.35, 5.93, i / 24),
      px = Math.sin(a) * 20,
      pz = Math.cos(a) * 27;
    return [px, ground(x + px, z + pz) - 0.1, pz];
  });
  parapet(B, wall, 1.1, 0.45);
}

export function buildStation(B, glow, slots) {
  const slot = slots.street.station,
    R = rng(12),
    p = { x: -150, z: 36, yaw: 0.18 + Math.PI },
    y = Math.max(ground(p.x, p.z), ground(p.x - 18, p.z + 4), ground(p.x + 18, p.z - 3)) + 0.4;
  B.frame(p.x, y, p.z, p.yaw);
  B.slot = slot;
  const w = 34,
    d = 9,
    e = 5.2;
  walls(B, w, d, e, 4, L.brick, '#a55a4c');
  const roof = gableRoof(B, glow, { len: w, span: d, eave: e, rise: 4, ridgeX: true, slate: '#454a56', R, snow: 0.5 });
  B.mat(L.brick, '#a55a4c');
  for (const s of [-1, 1])
    for (let i = 0; i < 8; i++) {
      const b0 = lerp(-d / 2, d / 2, i / 8),
        b1 = lerp(-d / 2, d / 2, (i + 1) / 8),
        q = [
          [(s * w) / 2, e, b0],
          [(s * w) / 2, e, b1],
          [(s * w) / 2, roof.prof(b1), b1],
          [(s * w) / 2, roof.prof(b0), b0],
        ];
      B.face(s > 0 ? q.reverse() : q);
    }
  for (const f of [0, 2])
    for (let i = 0; i < 11; i++) {
      if (f === 0 && i === 5) continue;
      windowAt(B, lerp(-w / 2 + 2, w / 2 - 2, i / 10), 1, f ? -d / 2 : d / 2, 1.5, 2.7, f, {
        frame: '#e6ddcc',
        slot,
        R,
      });
    }
  // Central gable with a clock and the station name.
  B.mat(L.brick, '#b0614f');
  B.box(0, 0, d / 2 + 0.6, 8, 8.4, 1.4, { glow: 0.2 });
  B.face(
    [
      [-4, 8.4, d / 2 + 1.3],
      [4, 8.4, d / 2 + 1.3],
      [0, 12, d / 2 + 1.3],
    ],
    { glow: 0.3 },
  );
  B.face([
    [4, 8.4, d / 2 - 0.1],
    [-4, 8.4, d / 2 - 0.1],
    [0, 12, d / 2 - 0.1],
  ]);
  B.mat(L.snow, '#fff', K.snow);
  B.sheet(
    8,
    2,
    (u, v) => {
      const x = lerp(-4.5, 4.5, u);
      return [x, 12.1 - Math.abs(x) * 0.9 + 0.32, lerp(d / 2 + 1.6, d / 2 - 0.4, v)];
    },
    {},
  );
  B.mat(L.plain, [1, 0.8, 0.52], K.glow);
  const zz = d / 2 + 1.34;
  const dial = [...Array(20)].map((_, i) => [
    Math.cos((i / 20) * 6.2832) * 1.15,
    8.9 + Math.sin((i / 20) * 6.2832) * 1.15,
    zz,
  ]);
  for (let i = 0; i < 20; i++) B.face([[0, 8.9, zz], dial[i], dial[(i + 1) % 20]], { glow: 1 });
  B.mat(L.plain, '#1d1a22');
  B.box(0, 8.85, zz + 0.04, 0.1, 0.85, 0.04);
  B.box(0.25, 8.86, zz + 0.04, 0.6, 0.1, 0.04);
  windowAt(B, -2.4, 1, d / 2 + 1.3, 1.6, 3, 0, { frame: '#e6ddcc', slot, R });
  windowAt(B, 2.4, 1, d / 2 + 1.3, 1.6, 3, 0, { frame: '#e6ddcc', slot, R });
  B.mat(L.board, '#3f5a52');
  B.box(0, 0, d / 2 + 1.32, 2, 3.2, 0.12, { glow: 0.6 });
  B.mat(L.plain, '#fff', K.sign);
  B.face(
    [
      [-2.9, 5, zz],
      [2.9, 5, zz],
      [2.9, 6.5, zz],
      [-2.9, 6.5, zz],
    ],
    {
      uv: [
        [0, 0.0],
        [0.5, 0.0],
        [0.5, 0.125],
        [0, 0.125],
      ],
    },
  );
  for (const f of [1, -1])
    for (let i = -2; i <= 2; i++) {
      const q = B.at([i * 7, 0, f * (d / 2 + 3)]);
      glow.pool(q[0], q[2], 9, [1, 0.6, 0.28], 0.7, slot);
    }
  glow.string(
    B,
    [
      [-w / 2, 5.1, d / 2 + 0.7],
      [w / 2, 5.1, d / 2 + 0.7],
    ],
    slot,
    { mono: true },
  );
  glow.string(
    B,
    [
      [-w / 2, 5.1, -d / 2 - 0.7],
      [w / 2, 5.1, -d / 2 - 0.7],
    ],
    slot,
    { mono: true },
  );
}

/** Curved platform behind the station: iron posts, a snowed-in canopy and the name board pilots steer by. */
export function buildHalt(B, glow, slots) {
  const slot = slots.street.station,
    c = halt(8, 4),
    P = (o, a, dy = 0) => {
      const p = halt(o, a);
      return [p.x - c.x, p.y - c.y + dy, p.z - c.z];
    },
    turn = (o) => {
      const p = halt(o, 0);
      return Math.atan2(-p.tz, p.tx);
    },
    IN = 1.8,
    OUT = 6.4,
    FROM = -10,
    TO = 26,
    STAIR = 2,
    IRON = '#2c4a40';
  B.frame(c.x, c.y, c.z);
  B.slot = slot;
  const n = 18;
  for (let i = 0; i < n; i++) {
    const o = lerp(FROM, TO, i / n),
      q = lerp(FROM, TO, (i + 1) / n),
      m = P((o + q) / 2, OUT - 0.5);
    B.mat(L.cobble, '#8d8a92');
    B.face([P(o, OUT), P(q, OUT), P(q, IN), P(o, IN)]);
    B.mat(L.plain, '#cfc7b8');
    B.face([P(o, IN + 0.4, 0.03), P(q, IN + 0.4, 0.03), P(q, IN, 0.03), P(o, IN, 0.03)]);
    B.mat(L.stone, STONE);
    B.face([P(o, IN, -1.5), P(o, IN, 0.03), P(q, IN, 0.03), P(q, IN, -1.5)]);
    B.face([P(o, OUT, -2), P(q, OUT, -2), P(q, OUT), P(o, OUT)]);
    if (Math.abs((o + q) / 2 - STAIR) > 1.6) {
      B.drift(m[0], m[1], m[2], 1, 2.1, 0.3, Math.PI / 2 + turn((o + q) / 2));
      B.mat(L.beam, '#2f2c33');
      B.beam(P(o, OUT - 0.12, 0), P(o, OUT - 0.12, 1.05), 0.08);
      B.beam(P(o, OUT - 0.12, 1.02), P(q, OUT - 0.12, 1.02), 0.07);
      B.beam(P(o, OUT - 0.12, 0.6), P(q, OUT - 0.12, 0.6), 0.05);
    }
  }
  B.mat(L.stone, STONE);
  B.face([P(FROM, IN, -1.5), P(FROM, OUT, -1.5), P(FROM, OUT), P(FROM, IN)]);
  B.face([P(TO, OUT, -1.5), P(TO, IN, -1.5), P(TO, IN), P(TO, OUT)]);
  for (let i = 0; i < 4; i++) {
    const p = P(STAIR, OUT + 0.22 + i * 0.44, -2.2);
    B.box(p[0], p[1], p[2], 3, 1.9 - i * 0.32, 0.46, { turn: turn(STAIR) });
  }
  // Canopy: two shallow wings that drain to the middle, so the snow lies in a long soft trough.
  const A = -8,
    Z = 24,
    MID = 4.05,
    HALF = 2.1,
    top = (a) => 3.3 + Math.abs(a - MID) * 0.17;
  for (let i = 0; i < 16; i++) {
    const o = lerp(A, Z, i / 16),
      q = lerp(A, Z, (i + 1) / 16);
    B.mat(L.board, '#8a6a4c');
    for (const [a, b] of [
      [MID - HALF, MID],
      [MID, MID + HALF],
    ])
      B.face([P(o, a, top(a)), P(q, a, top(a)), P(q, b, top(b)), P(o, b, top(b))], { glow: 0.5 });
    B.mat(L.plain, IRON);
    for (const k of [-1, 1]) {
      const a = MID + HALF * k,
        h = top(a),
        f = [P(o, a, h - 0.12), P(q, a, h - 0.12), P(q, a, h + 0.16), P(o, a, h + 0.16)];
      B.face(k > 0 ? f : f.reverse(), { glow: 0.35 });
      B.trim(() => {
        for (let j = 0; j < 5; j++) {
          const u = lerp(o, q, j / 5),
            v = lerp(o, q, (j + 1) / 5),
            w = [P(u, a, h - 0.12), P((u + v) / 2, a, h - 0.36), P(v, a, h - 0.12)];
          B.face(k > 0 ? w : w.reverse(), { glow: 0.35 });
        }
      });
    }
  }
  B.mat(L.snow, '#fff', K.snow);
  B.sheet(
    8,
    24,
    (u, v) => {
      const a = MID + lerp(-HALF, HALF, u) * 1.03,
        round = Math.min(1, Math.sin(Math.PI * u) * 2.6) ** 0.5 * Math.min(1, Math.sin(Math.PI * v) * 9) ** 0.5;
      return P(lerp(A - 0.15, Z + 0.15, v), a, top(a) + 0.12 + 0.34 * round * (1 + 0.12 * Math.sin(v * 31 + u * 3)));
    },
    {},
  );
  for (let o = -6; o <= 22; o += 7) {
    B.mat(L.plain, IRON);
    B.beam(P(o, MID), P(o, MID, 3.3), 0.17);
    B.beam(P(o, MID), P(o, MID, 0.5), 0.3);
    for (const k of [-1, 1]) B.beam(P(o, MID, 2.35), P(o, MID + k * 1.35, 3.45), 0.09);
    const l = B.at(P(o, MID, 2.75)),
      g = B.at(P(o, MID));
    glow.halo(l, [1, 0.66, 0.3], 1.5, 0);
    glow.pool(g[0], g[2], 8, [1, 0.6, 0.28], 0.85, 0);
    if (o > 20) continue;
    // Benches back to back against nothing but the wind.
    const s = P(o + 3.5, MID + 0.2),
      t = turn(o + 3.5);
    B.mat(L.board, '#6a4a34');
    B.box(s[0], s[1] + 0.42, s[2], 2, 0.08, 0.5, { turn: t });
    B.box(...P(o + 3.5, MID + 0.48, 0.5), 2, 0.5, 0.07, { turn: t });
    for (const k of [-0.8, 0.8]) B.box(...P(o + 3.5 + k, MID + 0.2), 0.1, 0.44, 0.45, { turn: t });
  }
  // Trunks waiting for the night train.
  for (const [o, a, w, h, d, col, y] of [
    [18.2, 5.2, 1.3, 0.62, 0.7, '#6b3f26', 0],
    [18.3, 5.2, 0.9, 0.42, 0.55, '#31485a', 0.62],
    [19.6, 5.1, 0.8, 0.8, 0.6, '#7a6430', 0],
  ]) {
    B.mat(L.board, col);
    B.box(...P(o, a, y), w, h, d, { turn: turn(o) + (y ? 0.25 : 0) });
  }
  // The name of the town, readable from the air on both sides. Like the lamps, it is lit all night.
  B.slot = 0;
  const y0 = 4.05,
    y1 = 5.5;
  B.mat(L.beam, '#3a2a24');
  for (const k of [-2.2, 2.2]) B.beam(P(8 + k, MID, 3.3), P(8 + k, MID, y1), 0.14);
  B.beam(P(5, MID, (y0 + y1) / 2), P(11, MID, (y0 + y1) / 2), 0.16, y1 - y0 + 0.14);
  B.mat(L.plain, '#fff', K.sign);
  for (const k of [-1, 1]) {
    const a = MID + 0.12 * k;
    B.face([P(8 - 2.9 * k, a, y0), P(8 + 2.9 * k, a, y0), P(8 + 2.9 * k, a, y1), P(8 - 2.9 * k, a, y1)], {
      uv: [
        [0, 0],
        [0.5, 0],
        [0.5, 0.125],
        [0, 0.125],
      ],
    });
  }
  for (const a of [MID - HALF - 0.05, MID + HALF + 0.05])
    glow.string(
      B,
      [...Array(13)].map((_, i) => P(lerp(A, Z, i / 12), a, top(a) + 0.02)),
      slot,
      { mono: true },
    );
}
export function buildMill(B, BO, glow, slots) {
  const { x, z } = places.mill,
    y = ground(x, z),
    slot = slots.street.mill,
    R = rng(3);
  B.frame(x, y, z);
  B.slot = slot;
  B.mat(L.stone, '#aaa3a0');
  B.lathe(
    0,
    -3,
    0,
    [
      [5.2, 0],
      [5, 3],
      [4.9, 6],
    ],
    12,
    {},
  );
  B.mat(L.board, '#8c3c34');
  B.lathe(
    0,
    3,
    0,
    [
      [4.9, 0],
      [4.4, 4],
      [3.8, 8.5],
      [3.4, 11.5],
    ],
    12,
    { glow: 0.2 },
  );
  B.mat(L.plain, '#e8e0d2');
  B.lathe(
    0,
    2.9,
    0,
    [
      [5.1, 0],
      [5.15, 0.3],
      [5, 0.4],
    ],
    12,
  );
  B.lathe(
    0,
    14.3,
    0,
    [
      [3.7, 0],
      [3.75, 0.3],
      [3.5, 0.4],
    ],
    12,
  );
  B.drift(0, 3.2, 0, 8.8, 8.8, 0.1);
  B.mat(L.slate, '#4a4450');
  B.lathe(
    0,
    14.6,
    0,
    [
      [3.9, 0],
      [3.6, 0.5],
      [2.9, 2],
      [1.6, 3.4],
      [0.2, 4.2],
    ],
    14,
  );
  B.mat(L.snow, '#fff', K.snow);
  B.lathe(
    0,
    14.75,
    0,
    [
      [4.05, 0],
      [3.95, 0.45],
      [3.2, 2.1],
      [1.8, 3.6],
      [0, 4.5],
    ],
    14,
  );
  for (const [h, f] of [
    [4.4, 0],
    [8.4, 0],
    [6.4, 1],
    [6.4, 3],
    [8.4, 2],
    [11.4, 0],
  ]) {
    const r = lerp(4.9, 3.4, (h - 3) / 11.5) - 0.1,
      s = [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ][f];
    windowAt(B, s[0] * r, h, s[1] * r, 1, 1.4, f, { frame: '#e8e0d2', slot, R, deep: 0.3 });
  }
  B.mat(L.board, '#5a4030');
  B.box(0, 0, 5, 1.6, 2.5, 0.3, { glow: 0.6 });
  glow.pool(x, z + 8, 13, [1, 0.58, 0.24], 1, slot);
  glow.pool(x, z - 7, 11, [1, 0.58, 0.24], 0.5, slot);
  glow.string(
    B,
    [...Array(25)].map((_, i) => [Math.cos((i / 24) * 6.2832) * 4, 14.4, Math.sin((i / 24) * 6.2832) * 4]),
    slot,
    { mono: true, size: 0.2 },
  );
  const S = new Builder(0);
  S.frame(0, 0, 0);
  S.slot = slot;
  S.mat(L.beam, '#6a5040');
  const sails = new Glow2();
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2,
      P = (r, o, dz = 0) => [Math.cos(a) * r - Math.sin(a) * o, Math.sin(a) * r + Math.cos(a) * o, dz];
    S.mat(L.beam, '#6a5040');
    S.beam(P(0, 0), P(11, 0), 0.32, 0.32);
    for (let i = 0; i < 9; i++) S.beam(P(2.4 + i, 0, 0.05), P(2.4 + i, 1.9, 0.05), 0.09, 0.09, { open: true });
    S.beam(P(2.4, 1.9, 0.05), P(10.6, 1.9, 0.05), 0.12, 0.12);
    S.mat(L.plain, '#d9cdb8');
    for (const q of [1, -1]) {
      const f = [P(2.5, 0.2), P(10.4, 0.2), P(10.4, 1.8), P(2.5, 1.8)];
      S.face(q > 0 ? f : f.reverse(), { glow: 0.15 });
    }
    sails.list.push([P(1, 0.2, 0.3), P(11, 0.2, 0.3)]);
  }
  S.mat(L.plain, '#3a3038');
  S.box(0, -0.5, 0, 1, 1, 1.4);
  return { S, sails: sails.list, at: [x, y + 15.2, z + 4.6], slot };
}
class Glow2 {
  list = [];
}

export function buildLighthouse(B, glow, slots) {
  const { x, z } = places.light,
    slot = slots.street.lake;
  B.frame(x, 0, z);
  B.slot = slot;
  B.mat(L.stone, '#6f6c78');
  B.lathe(
    0,
    -7,
    0,
    [
      [9.5, 0],
      [8.4, 5],
      [7, 8],
      [6, 8.4],
      [0, 8.5],
    ],
    11,
  );
  B.drift(0, 1.4, 0, 8.4, 8.4, 0.35);
  const h = 21,
    n = 6;
  for (let i = 0; i < n; i++) {
    B.mat(L.plaster, i % 2 ? '#b23a30' : '#e6e2dc');
    const r0 = lerp(2.9, 1.95, i / n),
      r1 = lerp(2.9, 1.95, (i + 1) / n);
    B.lathe(
      0,
      1.4 + (h / n) * i,
      0,
      [
        [r0, 0],
        [r1, h / n],
      ],
      18,
      { glow: 0.1 },
    );
  }
  B.mat(L.plain, '#2f3440');
  B.lathe(
    0,
    h + 1.4,
    0,
    [
      [2, 0],
      [2.9, 0.3],
      [2.9, 0.5],
      [1.7, 0.55],
    ],
    16,
  );
  B.tube(
    [...Array(17)].map((_, i) => [Math.cos((i / 16) * 6.2832) * 2.8, h + 2.9, Math.sin((i / 16) * 6.2832) * 2.8]),
    0.06,
    4,
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.2832;
    B.beam([Math.cos(a) * 2.8, h + 1.8, Math.sin(a) * 2.8], [Math.cos(a) * 2.8, h + 2.9, Math.sin(a) * 2.8], 0.07);
    B.beam([Math.cos(a) * 1.5, h + 1.9, Math.sin(a) * 1.5], [Math.cos(a) * 1.5, h + 4.2, Math.sin(a) * 1.5], 0.09);
  }
  B.mat(L.plain, [1, 0.82, 0.52], K.glow);
  B.lathe(
    0,
    h + 2,
    0,
    [
      [1.0, 0],
      [1.25, 0.9],
      [1.0, 2],
    ],
    12,
    { glow: 2.6 },
  );
  B.mat(L.plain, '#b23a30');
  B.lathe(
    0,
    h + 4.2,
    0,
    [
      [2.05, 0],
      [1.9, 0.3],
      [1.1, 1.3],
      [0.2, 1.9],
      [0.08, 3],
    ],
    14,
  );
  B.mat(L.snow, '#fff', K.snow);
  B.lathe(
    0,
    h + 4.34,
    0,
    [
      [2.1, 0],
      [2.0, 0.34],
      [1.2, 1.4],
      [0.3, 2],
    ],
    14,
  );
  const R = rng(2);
  for (const [f, yy] of [
    [2, 6],
    [2, 14],
    [1, 10],
  ]) {
    const s = [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ][f],
      r = lerp(2.9, 1.95, yy / h) - 0.05;
    windowAt(B, s[0] * r, yy, s[1] * r, 0.8, 1.2, f, { frame: '#d9d4cc', slot, R, deep: 0.2 });
  }
  glow.pool(x, z, 26, [1, 0.72, 0.4], 0.8, slot);
  glow.halo([x, h + 4.4, z], [1, 0.8, 0.5], 8, slot);
  // Pier back to the shore.
  B.frame(0, 0, 0);
  B.slot = 0;
  const a = [2, 132],
    b = [22, 199],
    steps = 22;
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps,
      t1 = (i + 1) / steps,
      p = [lerp(a[0], b[0], t0), lerp(a[1], b[1], t0)],
      q = [lerp(a[0], b[0], t1), lerp(a[1], b[1], t1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      nx = (-(b[1] - a[1]) / l) * 2.2,
      nz = ((b[0] - a[0]) / l) * 2.2;
    B.mat(L.board, '#7a6552');
    const y = 1.7;
    const top = [
      [p[0] - nx, y, p[1] - nz],
      [p[0] + nx, y, p[1] + nz],
      [q[0] + nx, y, q[1] + nz],
      [q[0] - nx, y, q[1] - nz],
    ];
    B.face(top.slice().reverse().reverse());
    B.face(top.map((v) => [v[0], y - 0.3, v[2]]).reverse(), { ao: 0.4 });
    for (const k of [-1, 1]) {
      B.mat(L.board, '#5c4a3e');
      B.beam([p[0] + nx * k, y - 0.15, p[1] + nz * k], [q[0] + nx * k, y - 0.15, q[1] + nz * k], 0.2, 0.34);
      B.mat(L.beam, '#54453c');
      B.box(p[0] + nx * k, -6, p[1] + nz * k, 0.34, 8.8, 0.34);
      B.drift(p[0] + nx * k, 2.78, p[1] + nz * k, 0.36, 0.36, 0.2);
      B.beam([p[0] + nx * k, 2.6, p[1] + nz * k], [q[0] + nx * k, 2.6, q[1] + nz * k], 0.1, 0.08, { open: true });
    }
    B.drift((p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2, 3.6, 3.4, 0.13, Math.atan2(b[0] - a[0], b[1] - a[1]));
    if (i % 5 === 2) lamp(B, glow, p[0] + nx * 0.9, 1.7, p[1] + nz * 0.9, 0, 3);
  }
}

/** Gas street lamp. These never go out, so there is always a road to follow. */
export function lamp(B, glow, x, y, z, slot = 0, h = 4.1) {
  const o = [B.ox, B.oy, B.oz],
    keep = [B.c, B.s, B.warp, B.t, B.base, B.slot];
  B.frame(x + (o[0] && 0), y, z);
  B.slot = slot;
  B.mat(L.plain, '#23252f');
  B.lathe(
    0,
    0,
    0,
    [
      [0.24, 0],
      [0.2, 0.3],
      [0.09, 0.5],
      [0.075, h - 0.3],
      [0.15, h - 0.2],
      [0.1, h - 0.1],
    ],
    7,
  );
  B.beam([-0.38, h - 0.5, 0], [0.38, h - 0.5, 0], 0.05);
  B.lathe(
    0,
    h + 0.52,
    0,
    [
      [0.36, 0],
      [0.3, 0.12],
      [0.1, 0.32],
      [0.03, 0.5],
    ],
    6,
  );
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.785;
    B.beam(
      [Math.cos(a) * 0.15, h - 0.08, Math.sin(a) * 0.15],
      [Math.cos(a) * 0.27, h + 0.54, Math.sin(a) * 0.27],
      0.035,
    );
  }
  B.mat(L.plain, [1, 0.6, 0.24], K.glow);
  B.lathe(
    0,
    h - 0.05,
    0,
    [
      [0.12, 0],
      [0.21, 0.56],
    ],
    6,
    { glow: 3.4 },
  );
  B.mat(L.snow, '#fff', K.snow);
  B.lathe(
    0,
    h + 0.56,
    0,
    [
      [0.4, 0],
      [0.38, 0.12],
      [0.2, 0.34],
      [0, 0.46],
    ],
    8,
  );
  glow.pool(x, z, 11.5, [1, 0.56, 0.21], 1.25, slot);
  glow.halo([x, y + h + 0.25, z], [1, 0.58, 0.22], 2.5, slot);
  [B.c, B.s, B.warp, B.t, B.base, B.slot] = keep;
  [B.ox, B.oy, B.oz] = o;
}
