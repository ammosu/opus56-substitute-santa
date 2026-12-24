// The town plan of 燈芯鎮: streets, river, railway, landmarks and building lots.
// +x is east, +z is south (towards the lake). One unit is one metre.
import { curve, nearest, along, rng, clamp } from '../util/math.js';

export const HALF = 360; // the detailed area is [-HALF, HALF] squared
export const LAKE_Y = 0;

const S = (id, name, style, points, opt = {}) => ({
  id,
  name,
  style,
  half: opt.half ?? 3.6,
  line: curve(points),
  ...opt,
});
export const streets = [
  S(
    'main',
    '燈芯大街',
    'town',
    [
      [-2, 136],
      [-14, 108],
      [6, 72],
      [0, 34],
    ],
    { half: 5, gap: [0.4, 1.4], from: 10, to: 6 },
  ),
  S(
    'church',
    '鐘聲坡',
    'stone',
    [
      [0, -34],
      [-26, -68],
      [14, -104],
      [-14, -140],
      [-6, -162],
    ],
    { gap: [5, 9], from: 8, to: 12 },
  ),
  S(
    'station',
    '月台街',
    'brick',
    [
      [-34, 4],
      [-76, 20],
      [-122, 6],
      [-172, 22],
    ],
    { half: 4.2, gap: [3, 7], from: 8, to: 14 },
  ),
  S(
    'river',
    '河岸街',
    'timber',
    [
      [52, 118],
      [60, 66],
      [50, 14],
      [58, -42],
      [74, -92],
      [92, -132],
    ],
    { gap: [5, 9], from: 4, to: 4 },
  ),
  S(
    'mill',
    '磨坊坡',
    'red',
    [
      [122, 6],
      [158, -4],
      [186, -42],
      [176, -88],
      [206, -122],
    ],
    { gap: [8, 13], from: 4, to: 16 },
  ),
  S(
    'lake',
    '湖畔路',
    'pastel',
    [
      [-22, 124],
      [-76, 116],
      [-134, 128],
      [-186, 120],
      [-226, 142],
    ],
    { gap: [7, 12], from: 8, to: 4 },
  ),
  S(
    'forest',
    '松林巷',
    'log',
    [
      [-84, 6],
      [-96, -46],
      [-74, -92],
      [-112, -136],
      [-164, -150],
    ],
    { half: 3.2, gap: [9, 15], from: 14, to: 4 },
  ),
  S(
    'bay',
    '東灣',
    'bay',
    [
      [112, 112],
      [148, 96],
      [186, 108],
      [222, 84],
      [258, 96],
    ],
    { gap: [6, 10], from: 6, to: 4 },
  ),
];
export const streetById = Object.fromEntries(streets.map((s) => [s.id, s]));

// Connecting lanes without house numbers.
export const lanes = [
  {
    half: 3.6,
    line: curve([
      [34, -2],
      [52, -4],
      [78, -6],
      [104, 2],
      [122, 6],
    ]),
  }, // over the river bridge
  {
    half: 3,
    line: curve([
      [-2, 136],
      [24, 128],
      [52, 118],
    ]),
  },
  {
    half: 3,
    line: curve([
      [-2, 136],
      [-12, 128],
      [-22, 124],
    ]),
  },
  {
    half: 3,
    line: curve([
      [122, 6],
      [128, 50],
      [112, 112],
    ]),
  },
  {
    half: 3,
    line: curve([
      [-76, 20],
      [-70, 66],
      [-76, 116],
    ]),
  },
  {
    half: 2.6,
    line: curve([
      [-6, -162],
      [-40, -166],
      [-74, -150],
      [-112, -136],
    ]),
  },
];
export const river = curve([
  [300, -470],
  [240, -360],
  [168, -268],
  [134, -196],
  [122, -128],
  [92, -72],
  [84, -10],
  [92, 50],
  [84, 104],
  [74, 150],
  [70, 200],
]);
// Where the frozen waterfall stands: the last point of the river the gorge is cut for.
export const falls = { index: river.findIndex((p) => p.z > -272) };
export const rail = curve(
  [
    [-176, 48],
    [-206, -20],
    [-196, -110],
    [-138, -196],
    [-40, -226],
    [60, -214],
    [140, -196],
    [222, -178],
    [262, -100],
    [252, 0],
    [200, 58],
    [130, 72],
    [92, 70],
    [40, 92],
    [-40, 82],
    [-110, 72],
  ],
  2,
  true,
);

/** The platform bends with the rails behind the station: `o` metres along it, `a` metres out from the track. */
const HALT = nearest(rail, -148.4, 44.4).s;
export const halt = (o, a) => {
  const p = along(rail, (HALT + o + rail.length_m) % rail.length_m);
  return { ...p, x: p.x - p.tz * a, z: p.z + p.tx * a, y: p.y + 0.9 };
};

export const places = {
  plaza: { x: 0, z: 0, r: 34 },
  tree: { x: 0, z: 0 },
  clock: { x: 30, z: -33 },
  church: { x: -8, z: -190 },
  station: { x: -186, z: 14 },
  mill: { x: 226, z: -142 },
  light: { x: 26, z: 204 },
  pond: { x: -148, z: -62, r: 26 },
  bridge: { x: 84, z: -5 },
};

// How each street is built. Sizes are [min, max] in metres.
export const styles = {
  town: {
    w: [7.6, 10],
    d: [10, 12],
    eave: [8.6, 11.4],
    pitch: [1.35, 1.7],
    gable: 1,
    wall: 0,
    walls: ['#c9825a', '#d8a45c', '#8fa38e', '#b86a5a', '#d9c3a0', '#7e93a8', '#c79aa0'],
    roof: '#5a4650',
    timber: 0.35,
  },
  stone: {
    w: [9, 11.5],
    d: [7.6, 9],
    eave: [3.6, 4.6],
    pitch: [1.25, 1.5],
    gable: 0,
    wall: 2,
    walls: ['#a89f98', '#b5a794', '#98999f', '#ada08c'],
    roof: '#4d4a58',
    timber: 0,
  },
  brick: {
    w: [8.4, 11],
    d: [8.6, 10],
    eave: [6.2, 8],
    pitch: [0.95, 1.2],
    gable: 0.35,
    wall: 1,
    walls: ['#a8584a', '#9c4f48', '#b26a52', '#8d4c4a'],
    roof: '#464454',
    timber: 0,
  },
  timber: {
    w: [8, 10.4],
    d: [8.4, 10],
    eave: [6, 7.8],
    pitch: [1.2, 1.5],
    gable: 0.7,
    wall: 0,
    walls: ['#e0d2b6', '#d9c39c', '#e2d8c8', '#d4b896', '#cfd0c0'],
    roof: '#6a4a44',
    timber: 1,
  },
  red: {
    w: [9.4, 12.5],
    d: [7.6, 9],
    eave: [4, 5.4],
    pitch: [1, 1.25],
    gable: 0.15,
    wall: 3,
    walls: ['#9c3f38', '#8e3a36', '#a84a3c', '#c79a50'],
    roof: '#4c4a56',
    timber: 0,
    trim: '#e8e2d8',
  },
  pastel: {
    w: [7.4, 9.4],
    d: [8, 9.6],
    eave: [5.4, 7.2],
    pitch: [1.15, 1.45],
    gable: 0.8,
    wall: 3,
    walls: ['#8fb2b4', '#d6a98c', '#cdbf8e', '#a9b7cf', '#c78f8e', '#9fb596'],
    roof: '#54505e',
    timber: 0,
    trim: '#ece6dc',
  },
  log: {
    w: [8.6, 11],
    d: [7.4, 9],
    eave: [3.4, 4.2],
    pitch: [1.05, 1.3],
    gable: 0.3,
    wall: 8,
    walls: ['#7d5a42', '#6e4f3c', '#8a6648'],
    roof: '#4a3f3c',
    timber: 0,
  },
  bay: {
    w: [8, 10.6],
    d: [7.8, 9.4],
    eave: [4.4, 6.4],
    pitch: [1.25, 1.55],
    gable: 0.5,
    wall: 0,
    walls: ['#d8cbb8', '#c9a58e', '#a8b8b6', '#d6b978'],
    roof: '#5c4648',
    timber: 0.7,
  },
};

const overlap = (a, b, pad) => {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  for (const o of [a, b])
    for (const [ax, az] of [
      [Math.cos(o.yaw), -Math.sin(o.yaw)],
      [Math.sin(o.yaw), Math.cos(o.yaw)],
    ]) {
      const reach = (p) =>
        (Math.abs(Math.cos(p.yaw) * ax - Math.sin(p.yaw) * az) * p.w) / 2 +
        (Math.abs(Math.sin(p.yaw) * ax + Math.cos(p.yaw) * az) * p.d) / 2;
      if (Math.abs(dx * ax + dz * az) > reach(a) + reach(b) + pad) return false;
    }
  return true;
};

/** Lay out every building lot. Homes receive presents; the rest are shops and sheds. */
export function planLots() {
  const R = rng(20261224),
    lots = [];
  // Landmarks reserve their ground first.
  const reserved = [
    { x: places.clock.x, z: places.clock.z, w: 15, d: 15, yaw: 0 },
    { x: places.church.x, z: places.church.z, w: 26, d: 46, yaw: 0 },
    { x: -150, z: 36, w: 46, d: 11, yaw: 0.18 },
    { x: -154, z: 49, w: 44, d: 15, yaw: -0.25 }, // between station and platform
    { x: places.mill.x, z: places.mill.z, w: 16, d: 16, yaw: 0 },
  ];
  const clearOf = (lot, streetId) => {
    const r = (Math.max(lot.w, lot.d) / 2) * (lot.street === 'plaza' || lot.street === 'main' ? 0.72 : 1);
    for (const o of reserved) if (overlap(lot, o, 1)) return false;
    for (const o of lots)
      if (Math.hypot(o.x - lot.x, o.z - lot.z) < 24 && overlap(lot, o, lot.gap ?? 0.3)) return false;
    for (const s of streets)
      if (nearest(s.line, lot.x, lot.z).d < (s.id === streetId ? s.half + 0.4 + lot.d / 2 : s.half + 1 + r))
        return false;
    for (const l of lanes) if (nearest(l.line, lot.x, lot.z).d < l.half + 0.6 + r) return false;
    if (nearest(river, lot.x, lot.z).d < 17 + r) return false;
    if (nearest(rail, lot.x, lot.z).d < 5 + r) return false;
    if (Math.hypot(lot.x, lot.z) < 27 + r) return false;
    if (Math.hypot(lot.x - places.pond.x, lot.z - places.pond.z) < places.pond.r + 4 + r) return false;
    return true;
  };
  const make = (style, kind) => {
    const st = styles[style];
    return {
      style,
      kind,
      w: R.range(...st.w),
      d: R.range(...st.d),
      eave: R.range(...st.eave),
      pitch: R.range(...st.pitch),
      color: R.pick(st.walls),
      gable: R.chance(st.gable),
      seed: R.int(1e9),
    };
  };
  // The ring of tall houses around the plaza.
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + 0.06,
      lot = make('town', i % 3 === 1 ? 'home' : 'shop');
    lot.d = 9.5;
    lot.gable = true;
    lot.w = Math.min(lot.w, 8.6);
    const r = 31.5 + lot.d / 2;
    lot.x = Math.sin(a) * r;
    lot.z = Math.cos(a) * r;
    lot.yaw = a + Math.PI;
    lot.gap = -0.6;
    lot.street = 'plaza';
    if (Math.hypot(lot.x - places.clock.x, lot.z - places.clock.z) < 14.5) continue;
    if (clearOf(lot, '')) lots.push(lot);
  }
  for (const s of streets) {
    const st = styles[s.style];
    for (const side of [-1, 1]) {
      let at = s.from + (side > 0 ? R.range(0, 3) : 0),
        n = 0;
      while (at < s.line.length_m - s.to) {
        const lot = make(s.style, s.id === 'main' && n % 3 === 1 ? 'shop' : 'home');
        const p = along(s.line, at + lot.w / 2),
          nx = -p.tz * side,
          nz = p.tx * side;
        const set = s.half + (s.id === 'main' ? 2.4 : R.range(3.2, 5.4)) + lot.d / 2;
        lot.x = p.x + nx * set;
        lot.z = p.z + nz * set;
        lot.yaw = Math.atan2(-nx, -nz);
        lot.gap = st.gap?.[0] ?? s.gap[0] * 0.6;
        lot.street = s.id;
        lot.s = at;
        if (clearOf(lot, s.id)) {
          lots.push(lot);
          at += lot.w + R.range(...s.gap);
          n++;
        } else at += 2.5;
      }
    }
  }
  // Keep every street finishable: the surplus become little shops that already have light.
  const cap = { lake: 15, river: 14, forest: 13, bay: 13 };
  for (const [id, max] of Object.entries(cap)) {
    const homes = lots.filter((l) => l.street === id && l.kind === 'home'),
      over = homes.length - max;
    for (let i = 0; i < over; i++) homes[Math.floor(((i + 0.5) * homes.length) / over)].kind = 'shop';
  }
  // Outbuildings and back-row houses that make the blocks feel full. They have no hearth to serve.
  let tries = 0,
    extra = 0;
  while (tries++ < 5200 && extra < 92) {
    const s = R.pick(streets),
      p = along(s.line, R.range(4, s.line.length_m - 4)),
      side = R.chance(0.5) ? 1 : -1,
      dist = R.range(s.half + 15, s.half + 34);
    const barn = s.style === 'red' || s.style === 'log' || R.chance(0.45),
      lot = make(s.style, 'shed');
    if (barn) {
      lot.w = R.range(4, 6.5);
      lot.d = R.range(3.6, 5);
      lot.eave = R.range(2.3, 3.2);
      lot.gable = R.chance(0.5);
    } else {
      lot.w *= 0.92;
      lot.d *= 0.88;
    }
    lot.barn = barn;
    lot.x = p.x - p.tz * side * dist;
    lot.z = p.z + p.tx * side * dist;
    lot.yaw = Math.atan2(p.tz * side, -p.tx * side) + R.range(-0.25, 0.25) + (R.chance(0.3) ? Math.PI / 2 : 0);
    lot.gap = 1.6;
    lot.street = s.id;
    if (clearOf(lot, '')) {
      lots.push(lot);
      extra++;
    }
  }
  return lots;
}

export const inTown = (x, z) => clamp(1 - (Math.hypot(x * 0.92, z + 10) - 200) / 70);
