// The river comes out of the hills over a frozen waterfall. It closes the gorge at its upper end.
import * as THREE from '../../vendor/three.module.min.js';
import { river, falls } from './plan.js';
import { ground } from './terrain.js';
import { clamp, lerp, smooth, noise2 } from '../util/math.js';

const ACROSS = 72,
  DOWN = 84,
  SPREAD = 1.15;

/** Ice draped over the round end wall of the gorge: thick columns with three overhanging lips. */
export function fallsGeometry() {
  const foot = river[falls.index],
    heading = Math.atan2(-foot.tz, -foot.tx);
  const position = [],
    ridge = [],
    index = [];
  const at = (radius, angle) => ({
    x: foot.x + Math.cos(heading + angle) * radius,
    z: foot.z + Math.sin(heading + angle) * radius,
  });
  for (let j = 0; j <= DOWN; j++) {
    const t = j / DOWN;
    for (let i = 0; i <= ACROSS; i++) {
      const s = (i / ACROSS) * 2 - 1,
        angle = s * SPREAD * (1 - 0.35 * t);
      const lip = t * 3.1 + (noise2(s * 3.5 + 9, 2.5) - 0.5) * 0.9,
        step = lip - Math.floor(lip);
      const column = Math.pow(1 - Math.abs(noise2(s * 15 + 40, t * 1.6 + Math.floor(lip) * 3) * 2 - 1), 1.6),
        fine = noise2(s * 46, t * 3 + 7);
      // Thickest just under each lip, tapering to nothing where ice meets snow.
      const edge = smooth(1, 0.55 + 0.25 * noise2(t * 6, 3), Math.abs(s)) * smooth(1.02, 0.86, t);
      const thick =
        edge * (0.7 + 2.8 * Math.pow(step, 2.2) * smooth(1, 0.93, step) + column * 1.5 + fine * 0.35) -
        (1 - edge) * 0.8;
      const radius = lerp(8.2, 25, t),
        p = at(radius - thick * 1.15, angle),
        under = at(radius, angle);
      position.push(p.x, Math.max(foot.y - 0.3, ground(under.x, under.z) + thick * 0.35), p.z);
      ridge.push(clamp(column * 0.8 + smooth(0.75, 0.95, step) * 0.6 - 0.1));
    }
  }
  const row = ACROSS + 1;
  for (let j = 0; j < DOWN; j++)
    for (let i = 0; i < ACROSS; i++) {
      const a = j * row + i;
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aRidge', new THREE.Float32BufferAttribute(ridge, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
