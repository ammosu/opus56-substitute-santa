// Height field: a lake-head valley with a river gorge, graded streets and a railway embankment.
import * as THREE from '../../vendor/three.module.min.js';
import { clamp, lerp, smooth, fbm, ridged, noise2, nearest } from '../util/math.js';
import { HALF, LAKE_Y, streets, lanes, river, falls, rail, places } from './plan.js';

const STEP = 2,
  N = (HALF * 2) / STEP + 1;
const grid = new Float32Array(N * N);
const gauss = (x, z, cx, cz, r) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));

/** Distance inland from the shore, in metres (negative on the lake). */
export function inland(x, z) {
  const dx = (x - 30) / 640,
    dz = (z - 560) / 420;
  const e = Math.sqrt(dx * dx + dz * dz) - 1;
  return e * 420 + 7 * Math.sin(x * 0.021 + 1.3) + 3.5 * Math.sin(x * 0.063);
}
/** The land before anyone built on it. */
function wild(x, z) {
  const d = inland(x, z);
  const r = Math.hypot(x * 0.95, z + 30);
  let y = d > 0 ? 1.1 + 13.5 * smooth(0, 190, d) + 0.055 * Math.max(0, d - 60) : Math.max(-7, d * 0.22);
  const dry = smooth(0, 40, d);
  y +=
    dry *
    (13 * gauss(x, z, places.church.x, places.church.z, 72) +
      17 * gauss(x, z, places.mill.x + 4, places.mill.z, 66) +
      7 * gauss(x, z, -210, -120, 80));
  y += dry * (fbm(x * 0.012 + 5, z * 0.012 + 9, 3) - 0.5) * 7 + dry * (noise2(x * 0.06, z * 0.06) - 0.5) * 0.8;
  const hills = smooth(270, 760, r) * smooth(-10, 160, d);
  y += hills * (40 + 80 * fbm(x * 0.0032 + 11, z * 0.0032 + 4, 4));
  const peaks = smooth(620, 1750, Math.hypot(x, z * 0.92 + 80)) * smooth(0, 420, d);
  if (peaks > 0)
    y +=
      peaks *
      (90 +
        640 *
          ridged(x * 0.00105 + 2.3, z * 0.00105 + 8.1, 5) *
          (0.55 + 0.45 * smooth(-1.1, 0.7, Math.sin(Math.atan2(x, -z) * 3 + 0.4))));
  return y;
}

/** Grade a polyline: sample the wild height and smooth it along the route. */
function grade(line, passes, bias = 0) {
  let h = line.map((p) => Math.max(1.6, wild(p.x, p.z)) + bias);
  const closed = Math.hypot(line[0].x - line.at(-1).x, line[0].z - line.at(-1).z) < 3,
    n = h.length;
  for (let k = 0; k < passes; k++)
    h = h.map((v, i) => {
      const a = closed ? h[(i - 1 + n) % n] : h[Math.max(0, i - 1)],
        b = closed ? h[(i + 1) % n] : h[Math.min(n - 1, i + 1)];
      return (a + v * 2 + b) / 4;
    });
  line.forEach((p, i) => {
    p.y = h[i];
  });
}

export const plazaY = 14.2;
export function buildTerrain() {
  for (const s of [...streets, ...lanes]) grade(s.line, 60);
  // Street ends meet the plaza and each other at a shared height.
  const pin = (line, i0, y, len) =>
    line.forEach((p, i) => {
      const d = Math.abs(i - i0) * 2;
      if (d < len) p.y = lerp(y, p.y, smooth(0, len, d));
    });
  pin(streets[0].line, streets[0].line.length - 1, plazaY, 60);
  pin(streets[1].line, 0, plazaY, 60);
  pin(streets[2].line, 0, plazaY, 70);
  pin(lanes[0].line, 0, plazaY, 30);
  const heightAt = (line, p) => {
    const q = nearest(line, p.x, p.z);
    return line[Math.round(q.i)].y;
  };
  for (const l of lanes)
    for (const end of [0, l.line.length - 1])
      for (const s of streets) {
        const q = nearest(s.line, l.line[end].x, l.line[end].z);
        if (q.d < 6) pin(l.line, end, s.line[Math.round(q.i)].y, 44);
      }
  for (const s of streets) if (s.id === 'forest') pin(s.line, 0, heightAt(streets[2].line, s.line[0]), 40);
  // The railway stays level across the south of town, so there it becomes a viaduct over streets and river.
  grade(rail, 700, 0);
  rail.forEach((p) => {
    p.y = lerp(p.y, 17, smooth(10, 60, p.z) * smooth(-150, -90, p.x));
  });
  for (let k = 0; k < 500; k++) {
    const n = rail.length - 1;
    for (let i = 0; i < n; i++) rail[i].y = (rail[(i - 1 + n) % n].y + rail[i].y * 2 + rail[(i + 1) % n].y) / 4;
    rail[n].y = rail[0].y;
  }
  river.forEach((p) => {
    p.y = clamp((130 - p.z) * 0.021, LAKE_Y, 30);
  });

  // Rasterise each corridor into the lattice so lookups stay cheap.
  const road = new Float32Array(N * N).fill(1e3),
    roadY = new Float32Array(N * N),
    wet = new Float32Array(N * N).fill(1e3),
    wetY = new Float32Array(N * N),
    track = new Float32Array(N * N).fill(1e3),
    trackY = new Float32Array(N * N);
  const stamp = (line, reach, dist, val, half) => {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i],
        b = line[i + 1],
        x0 = Math.min(a.x, b.x) - reach,
        x1 = Math.max(a.x, b.x) + reach,
        z0 = Math.min(a.z, b.z) - reach,
        z1 = Math.max(a.z, b.z) + reach;
      const dx = b.x - a.x,
        dz = b.z - a.z,
        l2 = dx * dx + dz * dz || 1;
      for (let gz = Math.max(0, Math.ceil((z0 + HALF) / STEP)); gz <= Math.min(N - 1, (z1 + HALF) / STEP); gz++)
        for (let gx = Math.max(0, Math.ceil((x0 + HALF) / STEP)); gx <= Math.min(N - 1, (x1 + HALF) / STEP); gx++) {
          const x = gx * STEP - HALF,
            z = gz * STEP - HALF,
            t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l2),
            d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t) - half,
            k = gz * N + gx;
          if (d < dist[k]) {
            dist[k] = d;
            val[k] = lerp(a.y, b.y, t);
          }
        }
    }
  };
  for (const s of [...streets, ...lanes]) stamp(s.line, 26, road, roadY, s.half);
  stamp(river.slice(falls.index), 46, wet, wetY, 9.5);
  stamp(rail, 22, track, trackY, 2.8);
  for (let gz = 0; gz < N; gz++)
    for (let gx = 0; gx < N; gx++) {
      const x = gx * STEP - HALF,
        z = gz * STEP - HALF,
        k = gz * N + gx;
      let y = wild(x, z);
      const nearRiver = smooth(26, 8, wet[k]);
      y = lerp(roadY[k], y, smooth(1.5, 17, road[k]));
      const pr = Math.hypot(x, z);
      y = lerp(plazaY, y, smooth(38, 58, pr));
      const ch = Math.hypot((x - places.church.x) * 1.4, z - places.church.z);
      y = lerp(churchY(), y, smooth(24, 44, ch));
      y = lerp(
        trackY[k] - 0.35,
        y,
        // Well above the ground it is a viaduct; below it, a cutting.
        Math.max(smooth(2, 15, track[k]), nearRiver, smooth(3, 5, trackY[k] - y)),
      );
      const po = Math.hypot(x - places.pond.x, z - places.pond.z);
      y = lerp(pondY(), y, smooth(places.pond.r - 1, places.pond.r + 12, po));
      if (wet[k] < 40) {
        const bed = wetY[k] - 2.4 + 0.1 * Math.max(0, wet[k]);
        y = lerp(bed, y, smooth(-1.5, 13 + 4 * noise2(x * 0.05, z * 0.05), wet[k]));
      }
      grid[k] = y;
    }
}
let _pond, _church;
export const pondY = () => (_pond ??= wild(places.pond.x, places.pond.z) - 0.6);
export const churchY = () => (_church ??= wild(places.church.x, places.church.z) - 1.5);

/** Ground height anywhere. Inside the town it reads the graded lattice. */
export function ground(x, z) {
  if (Math.abs(x) >= HALF || Math.abs(z) >= HALF) return wild(x, z);
  const fx = (x + HALF) / STEP,
    fz = (z + HALF) / STEP,
    i = Math.min(N - 2, fx | 0),
    j = Math.min(N - 2, fz | 0),
    u = fx - i,
    v = fz - j,
    k = j * N + i;
  const inner = (grid[k] * (1 - u) + grid[k + 1] * u) * (1 - v) + (grid[k + N] * (1 - u) + grid[k + N + 1] * u) * v;
  const edge = smooth(HALF - 30, HALF, Math.max(Math.abs(x), Math.abs(z)));
  return edge > 0 ? lerp(inner, wild(x, z), edge) : inner;
}

/** One tensor grid, fine in town and coarse in the mountains, cut into tiles for culling. */
export function terrainGeometry(fine = STEP) {
  const axis = [];
  const far = [];
  let p = HALF,
    s = fine * 1.6;
  while (p < 2700) {
    p += s;
    s = Math.min(s * 1.09, 46);
    far.push(p);
  }
  for (let i = far.length - 1; i >= 0; i--) axis.push(-far[i]);
  for (let v = -HALF; v <= HALF + 0.01; v += fine) axis.push(v);
  for (const v of far) axis.push(v);
  const n = axis.length,
    H = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = ground(axis[i], axis[j]);
  const tiles = [],
    T = 48;
  for (let tj = 0; tj < n - 1; tj += T)
    for (let ti = 0; ti < n - 1; ti += T) {
      const w = Math.min(T, n - 1 - ti) + 1,
        h = Math.min(T, n - 1 - tj) + 1,
        pos = new Float32Array(w * h * 3),
        nor = new Float32Array(w * h * 3),
        idx = [];
      let top = -1e9;
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const gi = ti + i,
            gj = tj + j,
            k = j * w + i,
            a = Math.max(0, gi - 1),
            b = Math.min(n - 1, gi + 1),
            c = Math.max(0, gj - 1),
            d = Math.min(n - 1, gj + 1);
          const y = H[gj * n + gi];
          top = Math.max(top, y);
          const nx = -(H[gj * n + b] - H[gj * n + a]) / (axis[b] - axis[a]),
            nz = -(H[d * n + gi] - H[c * n + gi]) / (axis[d] - axis[c]),
            l = Math.hypot(nx, 1, nz);
          pos.set([axis[gi], y, axis[gj]], k * 3);
          nor.set([nx / l, 1 / l, nz / l], k * 3);
          if (i < w - 1 && j < h - 1) {
            const q =
              Math.abs(H[gj * n + gi] - H[(gj + 1) * n + gi + 1]) > Math.abs(H[gj * n + gi + 1] - H[(gj + 1) * n + gi]);
            if (q) idx.push(k, k + w, k + 1, k + 1, k + w, k + w + 1);
            else idx.push(k, k + w, k + w + 1, k, k + w + 1, k + 1);
          }
        }
      if (top < -5) continue; // tiles entirely under deep water are never seen
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setIndex(idx);
      g.computeBoundingSphere();
      tiles.push(g);
    }
  return tiles;
}
