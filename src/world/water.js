// Lake and river surfaces with a shore factor (1 at the bank, 0 in open water).
import * as THREE from '../../vendor/three.module.min.js';
import { inland } from './terrain.js';
import { river } from './plan.js';
import { clamp } from '../util/math.js';

export function waterGeometry() {
  const pos = [],
    sh = [],
    idx = [],
    xs = [],
    zs = [];
  for (let x = -2600; x < -340; x += 90) xs.push(x);
  for (let x = -340; x <= 340; x += 5) xs.push(x);
  for (let x = 400; x <= 2600; x += 90) xs.push(x);
  for (let z = 90; z <= 300; z += 5) zs.push(z);
  for (let z = 340; z <= 2700; z += 70) zs.push(z);
  const id = new Map(),
    vert = (i, j) => {
      const k = j * 4096 + i;
      let v = id.get(k);
      if (v === undefined) {
        const x = xs[i],
          z = zs[j],
          d = -inland(x, z);
        v = pos.length / 3;
        pos.push(x, 0, z);
        sh.push(clamp(1 - d / 10));
        id.set(k, v);
      }
      return v;
    };
  for (let j = 0; j < zs.length - 1; j++)
    for (let i = 0; i < xs.length - 1; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2,
        cz = (zs[j] + zs[j + 1]) / 2;
      if (Math.min(inland(cx, cz), inland(xs[i], zs[j]), inland(xs[i + 1], zs[j + 1])) > 5) continue;
      idx.push(vert(i, j), vert(i, j + 1), vert(i + 1, j + 1), vert(i, j), vert(i + 1, j + 1), vert(i + 1, j));
    }
  const cols = 6;
  let prev = null;
  for (const p of river) {
    const lake = clamp((-inland(p.x, p.z) - 1) / 8),
      row = [];
    if (lake >= 1) break;
    for (let c = 0; c <= cols; c++) {
      const s = (c / cols) * 2 - 1,
        w = 14.5,
        x = p.x - p.tz * s * w,
        z = p.z + p.tx * s * w;
      row.push(pos.length / 3);
      pos.push(x, p.y + 0.03, z);
      sh.push(Math.max(Math.pow(Math.abs(s) * 1.12, 2.2) * (1 - lake), 0));
    }
    if (prev) for (let c = 0; c < cols; c++) idx.push(prev[c], prev[c + 1], row[c + 1], prev[c], row[c + 1], row[c]);
    prev = row;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aShore', new THREE.Float32BufferAttribute(sh, 1));
  g.setIndex(idx);
  return g;
}
