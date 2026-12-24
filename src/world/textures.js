// Procedural surface textures: one array texture, each layer = (tone, normal x, normal y, cavity).
import * as THREE from '../../vendor/three.module.min.js';
import { clamp, smooth, noise2, fbm, hash2 } from '../util/math.js';

/** Metres covered by one repeat of each layer, in LAYER order. */
export const TILE = [3.2, 2.4, 3, 2.4, 1.6, 2.4, 6, 4.4, 2.6, 1];

// Each recipe takes tile coordinates in [0,1) and returns [height, tone].
const recipes = [
  (u, v) => {
    const a = fbm(u * 8, v * 8, 4, 8),
      b = noise2(u * 64, v * 64, 64);
    return [a * 0.6 + b * 0.18, 0.86 + 0.2 * (a - 0.3) + 0.05 * b];
  },
  (u, v) => {
    const row = Math.floor(v * 14),
      x = u * 6 + (row % 2) * 0.5,
      i = Math.floor(x) % 6,
      fx = x - Math.floor(x),
      fy = v * 14 - row,
      e = Math.min(smooth(0, 0.07, fx) * smooth(1, 0.93, fx), smooth(0, 0.16, fy) * smooth(1, 0.84, fy)),
      r = hash2(i, row);
    return [e * (0.75 + 0.25 * r) + 0.1 * noise2(u * 48, v * 48, 48), 0.55 + e * (0.32 + 0.34 * r)];
  },
  (u, v) => {
    let d1 = 9,
      d2 = 9,
      id = 0;
    const n = 7,
      x = u * n,
      y = v * n;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cx = Math.floor(x) + i,
          cy = Math.floor(y) + j,
          mx = ((cx % n) + n) % n,
          my = ((cy % n) + n) % n,
          d = Math.hypot(
            (cx + 0.2 + 0.6 * hash2(mx, my) - x) * 0.82,
            (cy + 0.2 + 0.6 * hash2(mx + 31, my + 7) - y) * 1.15,
          );
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id = hash2(mx + 5, my + 77);
        } else if (d < d2) d2 = d;
      }
    const e = smooth(0.02, 0.2, d2 - d1);
    return [e * (0.7 + 0.3 * id) + 0.12 * fbm(u * 24, v * 24, 3, 24), 0.5 + e * (0.3 + 0.36 * id)];
  },
  (u, v) => {
    const n = 10,
      row = Math.floor(v * n),
      f = v * n - row,
      g = noise2(u * 10, v * 80 + row * 3, 80);
    return [
      smooth(0, 0.1, f) * (1 - 0.35 * f) + 0.1 * g,
      (0.62 + 0.36 * smooth(0, 0.12, f)) * (0.9 + 0.12 * hash2(row, 3) + 0.08 * g),
    ];
  },
  (u, v) => {
    const g = fbm(u * 4, v * 32, 3, 0 || 32),
      k = Math.abs(Math.sin(v * 40 + 3 * noise2(u * 4, v * 4, 4)));
    return [g * 0.6 + 0.2 * k, 0.66 + 0.4 * g + 0.08 * k];
  },
  (u, v) => {
    const n = 9,
      row = Math.floor(v * n),
      x = u * n + (row % 2) * 0.5,
      i = Math.floor(x) % n,
      fx = x - Math.floor(x) - 0.5,
      fy = v * n - row,
      edge = smooth(0.5, 0.42, Math.abs(fx)) * smooth(0, 0.22, fy - 0.25 * fx * fx * 2),
      r = hash2(i, row + 9);
    return [edge * (0.9 - 0.5 * fy) + 0.1 * r, 0.5 + 0.35 * edge + 0.28 * r];
  },
  (u, v) => {
    const a = fbm(u * 5, v * 5, 4, 5),
      b = fbm(u * 24 + 0.7 * a, v * 16, 3, 0 || 48);
    return [a * 1.3 + b * 0.22, 0.94 + 0.12 * (a - 0.5)];
  },
  // Street setts, laid in fans the way old town squares are paved: two strips of arcs to a tile.
  (u, v) => {
    const strips = 2,
      rows = 18,
      across = 9,
      s = u * strips,
      strip = Math.floor(s) % strips,
      x = (s - Math.floor(s) - 0.5) * 2,
      wobble = 0.16 * (noise2(u * 9, v * 9, 9) - 0.5),
      angle = Math.asin(x * 0.74),
      r = v * rows + (Math.cos(angle) - 0.67) * 7.6 + strip * 0.5 + wobble,
      row = ((Math.floor(r) % rows) + rows) % rows,
      a = (angle / 0.8332 + 1) * 0.5 * across + 0.5 * (row % 2) + 0.3 * (hash2(row, strip + 3) - 0.5) + wobble,
      i = Math.floor(a),
      jitter = 0.13 * (hash2(i, row + 50 * strip) - 0.5),
      fx = Math.abs(a - i - 0.5 - jitter) * 2,
      fy = Math.abs(r - Math.floor(r) - 0.5) * 2,
      d = fx ** 4 + fy ** 4,
      id = hash2(i + 40 + strip * 9, row);
    return [
      smooth(0.95, 0.25, d) * (0.7 + 0.3 * id) + 0.08 * noise2(u * 60, v * 60, 60),
      0.42 + 0.62 * id * id + 0.12 * smooth(0.9, 0.2, d) + 0.1 * noise2(u * 40, v * 40, 40),
    ];
  },
  (u, v) => {
    const n = 7,
      f = v * n - Math.floor(v * n),
      r = Math.sqrt(Math.max(0, 1 - (f * 2 - 1) ** 2)),
      g = noise2(u * 12, v * 90, 90);
    return [r + 0.1 * g, 0.42 + 0.55 * r * (0.85 + 0.25 * g)];
  },
  () => [0.5, 1],
];
const bump = [2.2, 3, 4, 3, 2, 3.4, 5, 5, 7, 0];

export async function buildTextures(size, breathe) {
  const layers = recipes.length,
    data = new Uint8Array(size * size * 4 * layers),
    h = new Float32Array(size * size),
    t = new Float32Array(size * size);
  for (let l = 0; l < layers; l++) {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const r = recipes[l](x / size, y / size);
        h[y * size + x] = r[0];
        t[y * size + x] = r[1];
      }
    const scale = (bump[l] * size) / 256;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const k = y * size + x,
          a = h[y * size + ((x + 1) % size)],
          b = h[y * size + ((x - 1 + size) % size)],
          c = h[((y + 1) % size) * size + x],
          d = h[((y - 1 + size) % size) * size + x],
          o = (l * size * size + k) * 4;
        data[o] = clamp(t[k] * 0.8) * 255;
        data[o + 1] = clamp(0.5 - (a - b) * scale * 0.5) * 255;
        data[o + 2] = clamp(0.5 - (c - d) * scale * 0.5) * 255;
        data[o + 3] = clamp(h[k]) * 255;
      }
    await breathe?.();
  }
  const tex = new THREE.DataArrayTexture(data, size, size, layers);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export const SHOPS = [
  '薑餅鋪',
  '郵局',
  '鐘錶行',
  '舊書店',
  '熱湯圓',
  '毛線行',
  '玩具店',
  '麵包坊',
  '花房',
  '理髮廳',
  '茶館',
  '修鞋鋪',
  '藥房',
  '照相館',
  '糖果屋',
  '燈籠店',
  '魚丸湯',
  '蠟燭坊',
  '旅店',
  '唱片行',
  '豆漿店',
  '裁縫鋪',
  '雜貨店',
  '小酒館',
  '帽子鋪',
  '滑雪具',
  '提琴行',
  '果醬鋪',
];
/** Shop signs share one 4 x 8 atlas; the last row holds the wide board of the railway station. */
export function buildSigns(font) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d');
  const grounds = ['#7c2f2a', '#23475a', '#3c5140', '#6b4a24', '#4b3458', '#2f3b4c'];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i <= SHOPS.length; i++) {
    const x = (i % 4) * 256,
      y = Math.floor(i / 4) * 128,
      text = SHOPS[i] || '燈芯鎮車站',
      w = SHOPS[i] ? 256 : 512;
    g.fillStyle = grounds[i % grounds.length];
    g.fillRect(x, y, w, 128);
    g.strokeStyle = '#e8c784';
    g.lineWidth = 6;
    g.strokeRect(x + 10, y + 10, w - 20, 108);
    g.lineWidth = 2;
    g.strokeRect(x + 18, y + 18, w - 36, 92);
    g.fillStyle = '#ffe9bd';
    g.font = `${text.length > 2 ? 66 : 80}px ${font}`;
    g.fillText(text, x + w / 2, y + 67);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
