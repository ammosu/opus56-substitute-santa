// The sleigh, its three reindeer and the stand-in driver. Modelled facing -z.
import * as THREE from '../../vendor/three.module.min.js';
import { Builder, LAYER as L, KIND as K } from '../world/builder.js';
import { townMaterial, G } from '../render/shaders.js';
import { lerp, clamp, damp, TAU } from '../util/math.js';

const RED = '#a81f1c',
  GOLD = '#d9b56a',
  CREAM = '#efe6d8',
  HIDE = '#7a5238',
  HIDE2 = '#96684a',
  PALE = '#d9c3a4',
  LEATHER = '#5a2f24';

function part(build) {
  const B = new Builder(0);
  B.frame(0, 0, 0);
  B.slot = 0;
  build(B);
  return B.geometries()[0];
}
const mirror = (fn) => {
  fn(1);
  fn(-1);
};

function sleighGeometry() {
  return part((B) => {
    // Hull: a tub whose rim sweeps up into a high back and a curled dash.
    const rows = 22,
      half = (s) => 0.98 * Math.pow(Math.sin(Math.PI * clamp(0.16 + s * 0.7)), 0.42),
      z = (s) => lerp(-1.65, 1.5, s),
      rim = (s) => 0.98 + 0.62 * Math.pow(1 - s, 5) + 0.95 * Math.pow(s, 3.2) - 0.2 * Math.sin(Math.PI * s),
      keel = (s) => 0.42 + 0.55 * Math.pow(1 - s, 3.4) + 0.16 * Math.pow(s, 4);
    const hull = (inset) => (u, s) => {
      const a = lerp(-1, 1, u),
        b = Math.pow(Math.abs(a), 0.72) * Math.sign(a),
        h = half(s) - inset,
        y = lerp(keel(s) + inset, rim(s), Math.pow(Math.abs(a), 2.6));
      return [b * h * (1 + 0.1 * Math.pow(Math.abs(a), 6)), y, z(s) + (inset ? 0 : 0)];
    };
    B.mat(L.plain, RED);
    B.sheet(18, rows, hull(0), { glow: 0.2, ao: (u) => 0.62 + 0.38 * Math.abs(u * 2 - 1) });
    B.mat(L.plain, '#5e1816');
    B.sheet(14, rows, hull(0.07), { flip: true, glow: 0.32, ao: 0.7 });
    for (const [s, dz] of [
      [0, -0.02],
      [1, 0.02],
    ]) {
      const n = 12;
      B.mat(L.plain, s ? RED : '#7c1a18');
      const ring = [...Array(n + 1)].map((_, i) => {
        const p = hull(0)(i / n, s);
        return [p[0], p[1], p[2] + dz];
      });
      const c = [0, rim(s) - 0.02, z(s) + dz];
      for (let i = 0; i < n; i++) {
        const f = [c, ring[i], ring[i + 1]];
        B.face(s ? f : f.reverse(), { glow: 0.2 });
      }
    }
    B.mat(L.plain, GOLD);
    mirror((k) => {
      const line = [...Array(rows + 1)].map((_, i) => {
        const p = hull(0)(k > 0 ? 1 : 0, i / rows);
        return [p[0] * 1.02, p[1] + 0.02, p[2]];
      });
      B.tube(line, 0.055, 7, { glow: 0.5 });
      const scroll = [...Array(12)].map((_, i) => {
        const a = (i / 11) * 5.2,
          r = 0.24 * (1 - i / 14);
        return [
          line[0][0] * 0.96,
          line[0][1] + 0.2 - Math.cos(a) * r * 1.0 + 0.02,
          line[0][2] - 0.02 - Math.sin(a) * r,
        ];
      });
      B.tube(scroll, (v) => 0.06 * (1 - v * 0.5), 6, { glow: 0.5 });
      // Painted scrollwork on the flank.
      B.tube(
        [...Array(26)].map((_, i) => {
          const t = i / 25,
            s = lerp(0.18, 0.86, t),
            a = 0.7 + 0.12 * Math.sin(t * 9.4),
            p = hull(-0.015)(0.5 + ((k * a) / 2) * 1.0, s);
          return p;
        }),
        0.022,
        5,
        { glow: 0.6 },
      );
    });
    {
      const line = [...Array(11)].map((_, i) => hull(0)(i / 10, 1)).map((p) => [p[0], p[1] + 0.03, p[2]]);
      B.tube(line, 0.05, 6, { glow: 0.4 });
    }
    // Runners with curled toes, on slim struts.
    B.mat(L.plain, '#c9a45a');
    mirror((k) => {
      const r = [
        [0.74, 0.1, 1.75],
        [0.74, 0.02, 1.4],
        [0.74, 0, 0.4],
        [0.74, 0, -1],
        [0.74, 0.05, -1.7],
        [0.74, 0.24, -2.15],
        [0.74, 0.58, -2.38],
        [0.74, 0.92, -2.3],
        [0.74, 1.05, -2.08],
        [0.74, 0.95, -1.92],
      ].map((p) => [p[0] * k, p[1], p[2]]);
      B.tube(r, 0.05, 6, { glow: 0.25 });
      for (const zz of [-1.05, 0, 1.05]) {
        B.tube(
          [
            [0.74 * k, 0, zz],
            [0.7 * k, 0.24, zz + 0.05],
            [0.56 * k, 0.5, zz + 0.1],
          ],
          0.036,
          5,
          { glow: 0.3 },
        );
      }
    });
    for (const zz of [-1.05, 0, 1.05]) B.beam([-0.72, 0.22, zz + 0.05], [0.72, 0.22, zz + 0.05], 0.05);
    // Bench, blanket, sack.
    B.mat(L.plain, '#6e1c1a');
    B.box(0, 0.62, -0.1, 1.5, 0.34, 0.62, { glow: 0.3 });
    B.box(0, 0.9, 0.2, 1.5, 0.62, 0.14, { glow: 0.3 });
    B.mat(L.plain, '#8a6a44');
    B.lathe(
      0,
      0.72,
      0.72,
      [
        [0.3, 0],
        [0.56, 0.2],
        [0.63, 0.6],
        [0.58, 1.0],
        [0.4, 1.3],
        [0.27, 1.42],
        [0.4, 1.6],
        [0.32, 1.58],
        [0, 1.42],
      ],
      16,
      { glow: 0.22 },
    );
    B.mat(L.plain, '#c43a2c');
    B.lathe(
      0,
      2.1,
      0.72,
      [
        [0.28, 0],
        [0.32, 0.05],
        [0.28, 0.1],
      ],
      14,
      { glow: 0.4 },
    );
    // Tailboard: planked panel in a gilt frame, a fir wreath with a bow, and a storm lantern on each side.
    const Z = 1.54;
    B.mat(L.plain, '#c39a50');
    B.tube(
      [...Array(25)].map((_, i) => {
        const a = (i / 24) * TAU;
        return [Math.cos(a) * 0.6, 1.2 + Math.sin(a) * 0.5, Z + 0.03];
      }),
      0.022,
      5,
      { glow: 0.4 },
    );
    {
      const R = [...Array(33)].map((_, i) => {
        const a = (i / 32) * TAU;
        return [Math.cos(a) * 0.33, 1.22 + Math.sin(a) * 0.33, Z + 0.1];
      });
      B.mat(L.plain, '#2c5a40');
      B.tube(R, (v) => 0.1 + 0.022 * Math.sin(v * TAU * 16), 7, { glow: 0.35 });
      B.mat(L.plain, '#4c8258');
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * TAU,
          o = i % 2 ? 0.12 : -0.1,
          r = 0.33;
        B.beam(
          [Math.cos(a) * r, 1.22 + Math.sin(a) * r, Z + 0.15],
          [Math.cos(a + 0.16) * (r + o), 1.22 + Math.sin(a + 0.16) * (r + o), Z + 0.19],
          0.03,
          0.03,
          { glow: 0.4 },
        );
      }
      B.mat(L.plain, [1, 0.62, 0.2], K.glow);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + 0.3;
        B.box(Math.cos(a) * 0.33, 1.2 + Math.sin(a) * 0.33, Z + 0.2, 0.05, 0.05, 0.05, { glow: 2.6 });
      }
      B.mat(L.plain, '#d23a2c');
      mirror((k) => {
        B.tube(
          [
            [0, 0.92, Z + 0.2],
            [0.17 * k, 1.02, Z + 0.22],
            [0.21 * k, 0.88, Z + 0.22],
            [0, 0.9, Z + 0.21],
          ],
          0.04,
          6,
          { glow: 0.5 },
        );
        B.tube(
          [
            [0, 0.9, Z + 0.2],
            [0.08 * k, 0.74, Z + 0.2],
            [0.13 * k, 0.6, Z + 0.17],
          ],
          0.034,
          5,
          { glow: 0.5 },
        );
      });
    }
    mirror((k) => {
      B.mat(L.plain, '#3a3038');
      B.beam([0.72 * k, 1.62, Z - 0.05], [0.94 * k, 1.7, Z + 0.1], 0.035);
      B.mat(L.plain, [1, 0.58, 0.22], K.glow);
      B.box(0.95 * k, 1.36, Z + 0.11, 0.13, 0.2, 0.13, { glow: 3.4 });
      B.mat(L.plain, GOLD);
      B.box(0.95 * k, 1.56, Z + 0.11, 0.18, 0.05, 0.18, { glow: 0.6 });
      B.box(0.95 * k, 1.32, Z + 0.11, 0.18, 0.05, 0.18, { glow: 0.6 });
    });
    const gifts = [
      ['#2f6b52', GOLD, -0.62, 1.25, 0.35, 0.36, 0.4],
      ['#e8dcc6', RED, 0.62, 1.28, 0.42, 0.38, -0.3],
      ['#2c5480', CREAM, 0.05, 2.16, 0.74, 0.34, 0.7],
      [RED, GOLD, -0.5, 1.62, 1.12, 0.34, 0.2],
      [GOLD, RED, 0.5, 1.6, 1.14, 0.32, 0.9],
    ];
    for (const [c, r, x, y, zz, s, t] of gifts) giftInto(B, x, y, zz, s, t, c, r, 0.4);
    // Driver: small, bundled up, hat too big.
    B.mat(L.plain, '#b3261f');
    B.lathe(
      0,
      0.88,
      -0.12,
      [
        [0.4, 0],
        [0.42, 0.12],
        [0.36, 0.42],
        [0.25, 0.72],
        [0.16, 0.82],
        [0, 0.84],
      ],
      14,
      { glow: 0.35 },
    );
    B.mat(L.plain, CREAM);
    B.lathe(
      0,
      0.86,
      -0.12,
      [
        [0.41, 0],
        [0.47, 0.06],
        [0.43, 0.15],
      ],
      14,
      { glow: 0.4 },
    );
    mirror((k) => {
      B.mat(L.plain, '#b3261f');
      B.tube(
        [
          [0.24 * k, 1.5, -0.12],
          [0.38 * k, 1.3, -0.28],
          [0.3 * k, 1.2, -0.58],
        ],
        (v) => 0.115 - v * 0.02,
        8,
        { glow: 0.4 },
      );
      B.mat(L.plain, CREAM);
      B.lathe(
        0.3 * k,
        1.13,
        -0.6,
        [
          [0.06, 0],
          [0.12, 0.05],
          [0.1, 0.14],
          [0, 0.16],
        ],
        8,
        { glow: 0.4 },
      );
      B.mat(L.plain, '#3a2a26');
      B.lathe(
        0.29 * k,
        1.12,
        -0.7,
        [
          [0, 0],
          [0.08, 0.04],
          [0.07, 0.13],
          [0, 0.17],
        ],
        8,
      );
    });
    B.mat(L.plain, '#e8b58e');
    B.lathe(
      0,
      1.66,
      -0.14,
      [
        [0, 0],
        [0.16, 0.04],
        [0.225, 0.18],
        [0.2, 0.34],
        [0.1, 0.44],
        [0, 0.46],
      ],
      14,
      { glow: 0.45 },
    );
    B.mat(L.plain, '#6a3a26');
    B.lathe(
      0,
      1.78,
      -0.1,
      [
        [0.2, -0.05],
        [0.245, 0.06],
        [0.24, 0.2],
        [0.1, 0.3],
      ],
      12,
      { glow: 0.3 },
    );
    B.mat(L.plain, CREAM);
    B.lathe(
      0,
      1.93,
      -0.13,
      [
        [0.22, 0],
        [0.285, 0.04],
        [0.285, 0.12],
        [0.22, 0.16],
      ],
      14,
      { glow: 0.4 },
    );
    B.mat(L.plain, '#bf2a22');
    B.tube(
      [
        [0, 2.02, -0.13],
        [0, 2.22, -0.1],
        [0.04, 2.42, 0.02],
        [0.12, 2.5, 0.24],
        [0.18, 2.38, 0.46],
      ],
      (v) => 0.25 * (1 - v * 0.84),
      12,
      { glow: 0.35 },
    );
    B.mat(L.plain, '#fffaf0');
    B.lathe(
      0.19,
      2.24,
      0.5,
      [
        [0, 0],
        [0.09, 0.03],
        [0.12, 0.11],
        [0.08, 0.2],
        [0, 0.22],
      ],
      9,
      { glow: 0.5 },
    );
    // Lanterns on the dash.
    mirror((k) => {
      B.mat(L.plain, '#3a3038');
      B.beam([0.62 * k, 1.25, -1.5], [0.86 * k, 1.42, -1.62], 0.04);
      B.mat(L.plain, [1, 0.62, 0.26], K.glow);
      B.box(0.88 * k, 1.06, -1.62, 0.15, 0.24, 0.15, { glow: 4 });
      B.mat(L.plain, GOLD);
      B.box(0.88 * k, 1.3, -1.62, 0.2, 0.06, 0.2, { glow: 0.8 });
      B.box(0.88 * k, 1.01, -1.62, 0.2, 0.05, 0.2, { glow: 0.8 });
    });
  });
}
export function giftInto(B, x, y, z, s, turn, color, ribbon, glow = 0.35) {
  B.mat(L.plain, color);
  B.box(x, y, z, s, s * 0.84, s, { turn, glow });
  B.mat(L.plain, ribbon);
  const h = s * 0.84;
  B.box(x, y - 0.004, z, s * 0.2, h + 0.014, s + 0.014, { turn, glow: glow * 1.4 });
  B.box(x, y - 0.004, z, s + 0.014, h + 0.014, s * 0.2, { turn, glow: glow * 1.4 });
  for (const k of [-1, 1]) {
    const c = Math.cos(turn),
      n = Math.sin(turn),
      P = (a, b, d) => [x + a * c + d * n, y + h + b, z - a * n + d * c];
    B.tube(
      [P(0, 0, 0), P(k * s * 0.18, s * 0.2, 0.02), P(k * s * 0.32, s * 0.12, 0), P(k * s * 0.16, 0.01, 0), P(0, 0, 0)],
      s * 0.045,
      4,
      { glow },
    );
  }
}

function deerBody(lead) {
  return part((B) => {
    B.mat(L.plain, HIDE);
    const spine = [
        [0, 1.28, 0.86],
        [0, 1.36, 0.74],
        [0, 1.36, 0.4],
        [0, 1.3, 0],
        [0, 1.33, -0.4],
        [0, 1.45, -0.68],
        [0, 1.68, -0.92],
        [0, 1.98, -1.06],
        [0, 2.16, -1.1],
      ],
      rad = [0.05, 0.24, 0.31, 0.3, 0.33, 0.28, 0.19, 0.145, 0.12];
    B.tube(spine, (v) => rad[Math.round(v * 8)], 14, {
      glow: 0.12,
      ao: (u) => 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(u * TAU)),
      tint: (u) => 0.85 + 0.45 * (0.5 - 0.5 * Math.sin(u * TAU)),
    });
    B.mat(L.plain, PALE);
    B.tube(
      [
        [0, 1.36, -0.72],
        [0, 1.52, -0.98],
        [0, 1.78, -1.14],
      ],
      (v) => [0.17, 0.2, 0.09][Math.round(v * 2)],
      10,
      { glow: 0.12 },
    );
    B.lathe(
      0,
      1.36,
      0.92,
      [
        [0, 0],
        [0.09, 0.04],
        [0.08, 0.16],
        [0, 0.22],
      ],
      8,
    );
    // Head.
    B.mat(L.plain, HIDE2);
    B.tube(
      [
        [0, 2.2, -0.98],
        [0, 2.24, -1.14],
        [0, 2.16, -1.36],
        [0, 2.06, -1.56],
        [0, 2.03, -1.64],
      ],
      (v) => [0.08, 0.155, 0.125, 0.09, 0.05][Math.round(v * 4)],
      12,
      { glow: 0.14 },
    );
    B.mat(L.plain, PALE);
    B.tube(
      [
        [0, 2.02, -1.44],
        [0, 2.0, -1.62],
      ],
      (v) => 0.075 - v * 0.03,
      8,
    );
    if (lead) {
      B.mat(L.plain, [1, 0.1, 0.06], K.glow);
      B.lathe(
        0,
        2.0,
        -1.7,
        [
          [0, 0],
          [0.075, 0.03],
          [0.09, 0.09],
          [0.06, 0.155],
          [0, 0.17],
        ],
        10,
        { glow: 5 },
      );
    } else {
      B.mat(L.plain, '#241a1a');
      B.lathe(
        0,
        2.02,
        -1.675,
        [
          [0, 0],
          [0.05, 0.02],
          [0.055, 0.06],
          [0, 0.1],
        ],
        8,
      );
    }
    mirror((k) => {
      B.mat(L.plain, HIDE2);
      B.tube(
        [
          [0.1 * k, 2.27, -1.04],
          [0.24 * k, 2.36, -1.0],
          [0.36 * k, 2.34, -0.98],
        ],
        (v) => [0.03, 0.065, 0.015][Math.round(v * 2)],
        6,
        { glow: 0.12 },
      );
      B.mat(L.plain, '#120e10');
      B.box(0.125 * k, 2.2, -1.24, 0.045, 0.065, 0.06);
      B.mat(L.plain, '#cdb591');
      const main = [
        [0.06, 2.34, -1.05],
        [0.16, 2.62, -0.9],
        [0.36, 2.88, -0.84],
        [0.42, 3.14, -0.98],
        [0.34, 3.34, -1.14],
      ].map((p) => [p[0] * k, p[1], p[2]]);
      B.tube(main, (v) => 0.036 * (1 - v * 0.6), 6, { glow: 0.2 });
      for (const [a, b, c] of [
        [main[1], [0.2, 2.74, -1.2], [0.18, 2.84, -1.36]],
        [main[2], [0.5, 3.0, -0.68], [0.56, 3.18, -0.62]],
        [main[3], [0.54, 3.3, -1.0], [0.6, 3.44, -1.06]],
      ])
        B.tube([a, [b[0] * k, b[1], b[2]], [c[0] * k, c[1], c[2]]], (v) => 0.026 * (1 - v * 0.6), 5, { glow: 0.2 });
    });
    // Harness: red straps and brass bells.
    B.mat(L.plain, RED);
    const ring = (zz, y, r, w, tilt = 0) =>
      B.tube(
        [...Array(17)].map((_, i) => {
          const a = (i / 16) * TAU;
          return [Math.cos(a) * r, y + Math.sin(a) * r * 1.02, zz + Math.sin(a) * tilt];
        }),
        w,
        5,
        { glow: 0.45 },
      );
    ring(-0.42, 1.34, 0.345, 0.04);
    ring(0.18, 1.32, 0.315, 0.032);
    ring(-0.78, 1.56, 0.27, 0.045, -0.12);
    mirror((k) =>
      B.tube(
        [
          [0.33 * k, 1.36, -0.42],
          [0.33 * k, 1.32, 0.2],
          [0.3 * k, 1.3, 0.9],
        ],
        0.026,
        5,
        { glow: 0.4 },
      ),
    );
    B.mat(L.plain, GOLD);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (1.12 + (i / 6) * 0.76);
      B.lathe(
        Math.cos(a) * 0.33,
        1.52 + Math.sin(a) * 0.33,
        -0.8 - Math.sin(a) * 0.1,
        [
          [0, -0.05],
          [0.045, -0.02],
          [0.045, 0.025],
          [0, 0.05],
        ],
        6,
        { glow: 0.9 },
      );
    }
  });
}
const thigh = (front) =>
  part((B) => {
    B.mat(L.plain, HIDE);
    B.tube(
      [
        [0, 0.1, 0],
        [0, -0.12, front ? -0.02 : 0.03],
        [0, -0.36, front ? 0 : 0.07],
        [0, -0.52, front ? 0 : 0.05],
      ],
      (v) => [0.13, front ? 0.13 : 0.17, 0.075, 0.058][Math.round(v * 3)],
      8,
      { glow: 0.1 },
    );
  });
const shin = part.bind(null, (B) => {
  B.mat(L.plain, HIDE2);
  B.tube(
    [
      [0, 0, 0],
      [0, -0.3, 0.01],
      [0, -0.52, 0],
    ],
    (v) => [0.058, 0.04, 0.045][Math.round(v * 2)],
    7,
    { glow: 0.1 },
  );
  B.mat(L.plain, '#2a201e');
  B.lathe(
    0,
    -0.64,
    0,
    [
      [0.065, 0],
      [0.055, 0.12],
      [0, 0.13],
    ],
    7,
  );
});

export class Sleigh {
  constructor(quality) {
    this.root = new THREE.Group();
    this.mat = townMaterial(quality, true);
    this.body = new THREE.Group();
    this.root.add(this.body);
    const mesh = (g) => new THREE.Mesh(g, this.mat);
    this.hull = mesh(sleighGeometry());
    this.body.add(this.hull);
    const pair = deerBody(false),
      lead = deerBody(true),
      t1 = thigh(true),
      t2 = thigh(false),
      sh = shin();
    this.deer = [
      [-0.72, -4.0, pair, 0],
      [0.72, -4.0, pair, 1.7],
      [0, -7.0, lead, 3.1],
    ].map(([x, z, g, ph]) => {
      const d = new THREE.Group();
      d.position.set(x, 0, z);
      d.add(mesh(g));
      d.userData = { x, z, ph, legs: [] };
      for (const [lx, lz, fr, off] of [
        [-0.17, -0.5, 1, 0],
        [0.17, -0.5, 1, 0.45],
        [-0.19, 0.52, 0, 2.9],
        [0.19, 0.52, 0, 3.4],
      ]) {
        const hip = new THREE.Group();
        hip.position.set(lx, 1.14, lz);
        const knee = new THREE.Group();
        knee.position.y = -0.5;
        hip.add(mesh(fr ? t1 : t2), knee);
        knee.add(mesh(sh));
        d.add(hip);
        d.userData.legs.push({ hip, knee, fr, off });
      }
      this.root.add(d);
      return d;
    });
    // Traces and reins between driver and team.
    this.rope = mesh(
      part((B) => {
        B.mat(L.plain, LEATHER);
        mirror((k) => {
          B.tube(
            [
              [0.3 * k, 1.18, -0.7],
              [0.45 * k, 1.12, -1.7],
              [0.72 * k, 1.32, -3.0],
              [0.98 * k, 1.36, -4.2],
            ],
            0.018,
            4,
            { glow: 0.3 },
          );
          B.tube(
            [
              [0.5 * k, 0.72, -1.6],
              [0.62 * k, 1.05, -2.6],
              [0.72 * k, 1.28, -3.2],
            ],
            0.03,
            4,
            { glow: 0.3 },
          );
          B.tube(
            [
              [0.52 * k, 1.42, -4.6],
              [0.4 * k, 1.35, -5.4],
              [0.31 * k, 1.34, -6.4],
            ],
            0.022,
            4,
            { glow: 0.3 },
          );
        });
      }),
    );
    this.root.add(this.rope);
    this.phase = 0;
    this.bend = 0;
    this.tmp = new THREE.Vector3();
    this.nose = new THREE.Vector3();
  }
  /** f: flight state; lift: metres above the ground. */
  update(dt, f, lift, time) {
    const r = this.root;
    r.position.copy(f.pos);
    r.rotation.set(f.pitch * 0.92, -f.yaw, f.roll, 'YXZ');
    this.mat.uniforms.uLift.value = Math.max(0, lift * 0.55);
    const gait = 5.6 + f.speed * 0.155;
    this.phase += dt * gait;
    this.bend = damp(this.bend, f.yawRate, 0.14, dt);
    this.body.position.y = Math.sin(this.phase * 0.5) * 0.045;
    this.body.rotation.x = Math.sin(this.phase * 0.5 + 0.6) * 0.012 + (f.kick || 0) * 0.12;
    this.body.rotation.z = Math.sin(time * 1.3) * 0.012;
    for (const d of this.deer) {
      const u = d.userData,
        ph = this.phase + u.ph,
        k = -u.z / 7;
      d.position.set(u.x + this.bend * k * k * 1.5, Math.sin(ph) * 0.13 - f.pitchRate * k * 0.55, u.z);
      d.rotation.set(Math.sin(ph + 0.7) * 0.07 + f.pitchRate * 0.22 * k, -this.bend * 0.32 * k, 0);
      for (const l of u.legs) {
        const a = ph + l.off,
          sw = Math.sin(a),
          up = Math.max(0, Math.cos(a));
        l.hip.rotation.x = sw * 0.72 + (l.fr ? -0.22 : 0.18);
        l.knee.rotation.x = l.fr ? -(0.25 + up * 1.25) : 0.15 + up * 1.05;
        if (f.parked) l.hip.rotation.x = l.knee.rotation.x = 0;
      }
      if (f.parked) {
        d.position.y = 0;
        d.rotation.set(Math.sin(time * 1.1 + u.ph) * 0.012, -0.14 * f.parked, 0);
      }
    }
    if (f.parked) this.body.position.y = this.body.rotation.x = this.body.rotation.z = 0;
    this.rope.rotation.y = -this.bend * 0.1;
    r.updateMatrixWorld(true);
    const S = G.uSleigh.value,
      put = (i, x, y, z, rad) => {
        this.tmp.set(x, y, z).applyMatrix4(r.matrixWorld);
        S[i].set(this.tmp.x, this.tmp.y, this.tmp.z, rad);
      };
    // Pairs of points: the body, the two deer abreast, the leader.
    put(0, 0, 0.8, 1.3, 1.0);
    put(1, 0, 0.9, -1.4, 1.0);
    put(2, -0.72, 1.3, -3.2, 0.46);
    put(3, -0.72, 1.4, -5, 0.46);
    put(4, 0.72, 1.3, -3.2, 0.46);
    put(5, 0.72, 1.4, -5, 0.46);
    put(6, 0, 1.3, -6.2, 0.46);
    put(7, 0, 1.5, -8.2, 0.46);
    this.nose.set(0, 2.05, -8.7).applyMatrix4(r.matrixWorld);
  }
}
