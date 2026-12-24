// Instanced conifers in map tiles, each with a near and a far model.
import * as THREE from '../../vendor/three.module.min.js';
import { rng, lerp, clamp, fbm, nearest, smooth } from '../util/math.js';
import { streets, lanes, river, rail, places } from './plan.js';
import { gather } from './props.js';
import { ground, inland } from './terrain.js';

/** Unit conifer: 1 tall, about 0.22 in radius. leaf = (occlusion, snow). */
function conifer(tiers, seg, detailed) {
  const p = [],
    n = [],
    l = [],
    idx = [],
    R = rng(tiers * 100 + seg);
  const push = (x, y, z, nx, ny, nz, a, s) => {
    p.push(x, y, z);
    const k = Math.hypot(nx, ny, nz) || 1;
    n.push(nx / k, ny / k, nz / k);
    l.push(a, s);
    return p.length / 3 - 1;
  };
  if (detailed) {
    const m = 5;
    for (let i = 0; i < m; i++) {
      const a = (i / m) * 6.2832,
        b = ((i + 1) / m) * 6.2832,
        q = [
          [a, 0, 0.022],
          [b, 0, 0.022],
          [b, 0.16, 0.016],
          [a, 0.16, 0.016],
        ].map(([t, y, r]) => push(Math.cos(t) * r, y, Math.sin(t) * r, Math.cos(t), 0, Math.sin(t), 0.3, 0));
      idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers,
      y = 0.13 + f * 0.8,
      r = 0.225 * Math.pow(1 - f, 0.82) + 0.012,
      up = 0.17 * (1 - f * 0.35) * (7 / tiers) ** 0.6,
      drop = 0.055 * (1 - f * 0.5),
      turn = R() * 6,
      rings = detailed
        ? [
            [0.04, up, 0.25, 0.55],
            [0.5, up * 0.36, 0.55, 0.95],
            [1, -drop, 1, 0.62],
          ]
        : [
            [0.03, up, 0.4, 0.7],
            [1, -drop, 0.95, 0.72],
          ];
    const id = rings.map(([k, h, a, s], ri) =>
      [...Array(seg + 1)].map((_, i) => {
        const j = i % seg,
          last = ri === rings.length - 1,
          jag = last ? (j % 2 ? 0.7 : 1) * (0.88 + 0.24 * Math.abs(Math.sin(j * 12.9 + t * 3.1))) : 1,
          g = (j / seg) * 6.2832 + turn,
          rr = r * k * jag;
        return push(
          Math.cos(g) * rr,
          y + h + (last ? (j % 2 ? drop * 0.55 : -drop * 0.3) : 0),
          Math.sin(g) * rr,
          Math.cos(g) * 0.8,
          0.75,
          Math.sin(g) * 0.8,
          a,
          s * (last && !(j % 2) ? 0.8 : 1),
        );
      }),
    );
    for (let q = 0; q < rings.length - 1; q++)
      for (let i = 0; i < seg; i++)
        idx.push(id[q][i], id[q][i + 1], id[q + 1][i + 1], id[q][i], id[q + 1][i + 1], id[q + 1][i]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(l, 2));
  g.setIndex(idx);
  return g;
}

export function plantTrees(lots, extra, density = 1) {
  const R = rng(5150),
    atFire = (x, z, r) => gather.fire && Math.hypot(x - gather.fire.x, z - gather.fire.z) < r,
    list = extra.filter((t) => !atFire(t.x, t.z, 7)).map((t) => ({ ...t, garden: true })),
    cell = 9,
    taken = new Map();
  for (const t of list) taken.set(Math.round(t.x / 4) + ',' + Math.round(t.z / 4), 1);
  const lotGrid = new Map();
  for (const o of lots)
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const k = Math.floor(o.x / 10 + i) + ',' + Math.floor(o.z / 10 + j);
        (lotGrid.get(k) || lotGrid.set(k, []).get(k)).push(o);
      }
  for (let gz = -470; gz < 330; gz += cell)
    for (let gx = -480; gx < 480; gx += cell) {
      const x = gx + R() * cell,
        z = gz + R() * cell,
        d = inland(x, z),
        keep = R(),
        hR = R();
      if (d < 9) continue;
      const r = Math.hypot(x * 0.92, z + 25),
        wood = fbm(x * 0.013 + 3, z * 0.013 + 7, 3),
        wild = smooth(190, 290, r),
        p =
          clamp(wild * (0.35 + 1.5 * smooth(0.38, 0.6, wood)) + (1 - wild) * 0.55 * smooth(0.52, 0.66, wood)) * density;
      if (keep > p) continue;
      if (r > 440 && hR < 0.3) continue;
      if (
        (lotGrid.get(Math.floor(x / 10) + ',' + Math.floor(z / 10)) || []).some(
          (o) => Math.hypot(o.x - x, o.z - z) < Math.max(o.w, o.d) / 2 + 3.2,
        )
      )
        continue;
      if (Math.abs(x) < 330 && Math.abs(z) < 300) {
        if (
          Math.hypot(x, z) < 52 ||
          Math.hypot(x - places.pond.x, z - places.pond.z) < places.pond.r + 5 ||
          Math.hypot((x - places.church.x) * 1.3, z - places.church.z) < 33 ||
          Math.hypot(x - places.mill.x, z - places.mill.z) < 20 ||
          Math.hypot(x + 150, z - 36) < 26 ||
          atFire(x, z, 11)
        )
          continue;
        if (
          streets.some((s) => nearest(s.line, x, z).d < s.half + 4.5) ||
          lanes.some((s) => nearest(s.line, x, z).d < s.half + 3)
        )
          continue;
        if (nearest(rail, x, z).d < 7) continue;
      }
      if (nearest(river, x, z).d < 15) continue;
      const y = ground(x, z),
        slope = Math.abs(ground(x + 3, z) - y) + Math.abs(ground(x, z + 3) - y);
      if (slope > 5 || y > 190) continue;
      list.push({ x, z, h: lerp(8, 17, Math.pow(hR, 1.4)) * (0.8 + 0.4 * wood) });
    }
  // Coarser planting on the hills behind, seen only from afar.
  if (density >= 1)
    for (let gz = -1050; gz < 1050; gz += 12)
      for (let gx = -1050; gx < 1050; gx += 12) {
        const x = gx + R() * 12,
          z = gz + R() * 12,
          keep = R(),
          hR = R(),
          r = Math.hypot(x, z + 20);
        if (r < 440 || r > 1050 || (Math.abs(x) < 480 && z > -470 && z < 330) || inland(x, z) < 10) continue;
        const wood = fbm(x * 0.0065 + 4, z * 0.0065 + 4, 3);
        if (keep > smooth(z > 300 ? 0.28 : 0.36, z > 300 ? 0.46 : 0.55, wood) * 0.95 || nearest(river, x, z).d < 18)
          continue;
        const y = ground(x, z);
        if (y > 210) continue;
        list.push({ x, z, h: lerp(10, 20, hR) * (1 + Math.max(0, r - 600) * 0.0006), out: true });
      }
  return list;
}

export class Forest {
  constructor(list, material, quality) {
    this.group = new THREE.Group();
    this.group.name = 'forest';
    this.tiles = [];
    this.near = conifer(quality > 0 ? 8 : 6, quality > 0 ? 14 : 10, true);
    this.far = conifer(quality > 0 ? 5 : 4, 7, false);
    this.speck = conifer(4, 5, false);
    this.reach = quality > 1 ? 170 : quality > 0 ? 120 : 70;
    const R = rng(9),
      map = new Map();
    for (const t of list) {
      t.y = ground(t.x, t.z) - 0.25;
      const w = t.out ? 220 : 80,
        k = (t.out ? 'o' : '') + Math.floor(t.x / w) + ',' + Math.floor(t.z / w);
      (map.get(k) || map.set(k, []).get(k)).push(t);
    }
    this.count = list.length;
    for (const ts of map.values()) {
      const at = new Float32Array(ts.length * 3),
        tr = new Float32Array(ts.length * 4),
        box = new THREE.Box3();
      ts.forEach((t, i) => {
        at.set([t.x, t.y, t.z], i * 3);
        tr.set([t.h * R.range(0.85, 1.25), t.h, R(), R() * 6.28], i * 4);
        box.expandByPoint(new THREE.Vector3(t.x, t.y, t.z));
        box.expandByPoint(new THREE.Vector3(t.x, t.y + t.h, t.z));
      });
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      sphere.radius += 4;
      const A = new THREE.InstancedBufferAttribute(at, 3),
        T = new THREE.InstancedBufferAttribute(tr, 4),
        pair = (ts[0].out ? [this.near, this.speck] : [this.near, this.far]).map((b) => {
          const g = new THREE.InstancedBufferGeometry();
          g.index = b.index;
          for (const k in b.attributes) g.setAttribute(k, b.attributes[k]);
          g.setAttribute('aAt', A);
          g.setAttribute('aTree', T);
          g.instanceCount = ts.length;
          g.boundingSphere = sphere;
          const m = new THREE.Mesh(g, material);
          m.matrixAutoUpdate = false;
          this.group.add(m);
          return m;
        });
      this.tiles.push({ pair, c: sphere.center, r: sphere.radius, out: ts[0].out });
    }
  }
  update(cam) {
    for (const t of this.tiles) {
      const near =
        Math.max(0, Math.hypot(cam.x - t.c.x, cam.z - t.c.z) - t.r) + Math.max(0, cam.y - t.c.y) * 0.5 < this.reach &&
        !t.out;
      t.pair[0].visible = near;
      t.pair[1].visible = !near;
    }
  }
  all(which) {
    for (const t of this.tiles) {
      t.pair[0].visible = which === 0 && !t.out;
      t.pair[1].visible = which === 1 && !t.out;
    }
  }
}
