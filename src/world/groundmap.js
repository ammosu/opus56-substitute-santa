// Painted map of the ground: red = road, green = ruts and footprints, blue = pond ice.
import * as THREE from '../../vendor/three.module.min.js';
import { HALF, streets, lanes, places, halt } from './plan.js';
import { rng } from '../util/math.js';

export function paintGround(lots, size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: false }),
    k = size / (HALF * 2),
    R = rng(66);
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  g.setTransform(k, 0, 0, k, size / 2, size / 2);
  g.lineCap = g.lineJoin = 'round';
  g.globalCompositeOperation = 'lighter';
  const path = (pts) => {
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p.x ?? p[0], p.z ?? p[1]) : g.moveTo(p.x ?? p[0], p.z ?? p[1])));
  };
  const stroke = (pts, w, color) => {
    path(pts);
    g.lineWidth = w;
    g.strokeStyle = color;
    g.stroke();
  };
  for (const s of [...streets, ...lanes]) {
    g.filter = 'blur(1.2px)';
    stroke(s.line, s.half * 2, 'rgb(215,0,0)');
    for (const o of [-1.35, -0.75, 0.75, 1.35])
      stroke(
        s.line.map((p) => ({
          x: p.x - p.tz * (o + 0.18 * Math.sin(p.s * 0.13 + o)),
          z: p.z + p.tx * (o + 0.18 * Math.sin(p.s * 0.13 + o)),
        })),
        0.42,
        'rgb(0,130,0)',
      );
  }
  // Plaza paving with a swept ring around the tree.
  g.filter = 'blur(2px)';
  g.fillStyle = 'rgb(200,0,0)';
  g.beginPath();
  g.arc(0, 0, 30.5, 0, 7);
  g.fill();
  g.filter = 'blur(1px)';
  for (const r of [10.5, 15.2, 21.5]) {
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.lineWidth = r === 15.2 ? 2.6 : 1.1;
    g.strokeStyle = 'rgb(0,90,0)';
    g.stroke();
  }
  // Station forecourt and church square.
  g.fillStyle = 'rgb(170,0,0)';
  g.beginPath();
  g.ellipse(-158, 26, 26, 8, -0.18, 0, 7);
  g.fill();
  stroke([{ x: -149, z: 38 }, { x: -151.5, z: 45 }, halt(2, 7)], 4, 'rgb(150,0,0)');
  stroke([halt(-9, 8.4), halt(-2, 8), halt(6, 8), halt(16, 8.6)], 2.4, 'rgb(130,0,0)');
  g.beginPath();
  g.arc(places.church.x, places.church.z + 27, 9, 0, 7);
  g.fill();
  // Shovelled paths from door to road.
  for (const o of lots) {
    if (o.kind === 'shed') continue;
    const fx = Math.sin(o.yaw),
      fz = Math.cos(o.yaw),
      a = o.d / 2 + 0.4,
      b = o.d / 2 + 6.5;
    stroke(
      [
        [o.x + fx * a, o.z + fz * a],
        [o.x + fx * b, o.z + fz * b],
      ],
      1.5,
      'rgb(170,20,0)',
    );
  }
  // Footprints: wandering dotted lines between houses.
  g.filter = 'none';
  g.fillStyle = 'rgb(0,190,0)';
  const walk = (x, z, a, n) => {
    for (let i = 0; i < n; i++) {
      a += R.range(-0.16, 0.16);
      x += Math.cos(a) * 0.85;
      z += Math.sin(a) * 0.85;
      const s = i % 2 ? 0.22 : -0.22;
      g.beginPath();
      g.ellipse(x - Math.sin(a) * s, z + Math.cos(a) * s, 0.24, 0.14, a, 0, 7);
      g.fill();
    }
  };
  for (const o of lots)
    if (R.chance(0.75))
      walk(o.x + Math.sin(o.yaw + 1) * o.w * 0.75, o.z + Math.cos(o.yaw + 1) * o.w * 0.75, R() * 6.28, 24 + R.int(50));
  for (let i = 0; i < 40; i++) walk(R.range(-24, 24), R.range(-24, 24), R() * 6.28, 60);
  // Sledge runs down the hills.
  for (const [x, z, a] of [
    [-40, -180, 2.2],
    [-46, -176, 2.35],
    [20, -176, 0.9],
    [226, -120, 1.9],
    [232, -118, 1.7],
    [-206, -96, 0.6],
    [180, -110, 2.2],
  ]) {
    let px = x,
      pz = z,
      d = a;
    const L = [],
      M = [];
    for (let i = 0; i < 46; i++) {
      d += Math.sin(i * 0.23 + x) * 0.045;
      px += Math.cos(d) * 1.4;
      pz += Math.sin(d) * 1.4;
      L.push([px - Math.sin(d) * 0.35, pz + Math.cos(d) * 0.35]);
      M.push([px + Math.sin(d) * 0.35, pz - Math.cos(d) * 0.35]);
    }
    stroke(L, 0.2, 'rgb(0,150,0)');
    stroke(M, 0.2, 'rgb(0,150,0)');
  }
  g.filter = 'blur(1.5px)';
  g.fillStyle = 'rgb(0,0,255)';
  const p = places.pond;
  g.beginPath();
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * Math.PI * 2,
      r = p.r * (0.93 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7));
    g.lineTo(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r);
  }
  g.fill();
  g.filter = 'none';
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.anisotropy = 8;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
