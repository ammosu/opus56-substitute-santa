// One-off passes at load: the town seen from above (for collisions, occlusion and reflections) and the moon's shadow map.
import * as THREE from '../../vendor/three.module.min.js';
import { HALF } from '../world/plan.js';
import { ground } from '../world/terrain.js';
import { clamp } from '../util/math.js';
import { G, heightMaterial } from './shaders.js';

const treeDepth = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: `attribute vec4 aTree; attribute vec3 aAt; varying float vY; void main(){ float c=cos(aTree.w), s=sin(aTree.w); vec3 p=position*aTree.xyx; p.xz=mat2(c,-s,s,c)*p.xz; p+=aAt; vY=p.y; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
  fragmentShader: heightMaterial.fragmentShader,
});
export const bakeMaterials = [heightMaterial, treeDepth];
const swap = (group, mat, run) => {
  const old = [];
  group.traverse((m) => {
    if (m.isMesh) {
      old.push([m, m.material]);
      m.material = m.geometry.attributes.aTree ? treeDepth : mat;
    }
  });
  run();
  for (const [m, x] of old) m.material = x;
};

export class HeightMap {
  constructor(size) {
    this.size = size;
  }
  bake(renderer, solid, forest) {
    const n = this.size,
      cam = new THREE.Camera();
    cam.matrixAutoUpdate = false;
    cam.projectionMatrix.set(1 / HALF, 0, 0, 0, 0, 0, 1 / HALF, 0, 0, -1 / 200, 0, 0, 0, 0, 0, 1);
    const t = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
      old = renderer.getClearColor(new THREE.Color()).clone(),
      px = new Uint8Array(n * n * 4);
    const pass = (group) => {
      const s = new THREE.Scene(),
        parent = group.parent;
      s.add(group);
      renderer.setRenderTarget(t);
      renderer.setClearColor(0, 1);
      renderer.clear();
      swap(group, heightMaterial, () => renderer.render(s, cam));
      renderer.readRenderTargetPixels(t, 0, 0, n, n, px);
      parent ? parent.add(group) : s.remove(group);
      const out = new Float32Array(n * n);
      for (let i = 0; i < n * n; i++) out[i] = ((px[i * 4] + px[i * 4 + 1] / 255) / 256) * 160 - 12;
      return out;
    };
    const built = pass(solid);
    forest.all(1);
    this.tree = pass(forest.group);
    forest.all(0);
    this.land = new Float32Array(n * n);
    this.top = built;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const g = ground((((i + 0.5) / n) * 2 - 1) * HALF, (((j + 0.5) / n) * 2 - 1) * HALF);
        this.land[j * n + i] = g;
        if (built[j * n + i] < g) built[j * n + i] = g;
      }
    renderer.setRenderTarget(null);
    renderer.setClearColor(old, 1);
    t.dispose();
    // Soft occlusion on the ground beside anything tall.
    let occ = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) occ[i] = clamp((Math.max(built[i], this.tree[i] - 2) - this.land[i]) / 4.5);
    const blur = (r) => {
      for (const [a, b] of [
        [1, n],
        [n, 1],
      ]) {
        const out = new Float32Array(n * n);
        for (let j = 0; j < n; j++) {
          let s = 0;
          for (let i = -r; i <= r; i++) s += occ[clamp(i, 0, n - 1) * a + j * b];
          for (let i = 0; i < n; i++) {
            out[i * a + j * b] = s / (2 * r + 1);
            s += occ[Math.min(n - 1, i + r + 1) * a + j * b] - occ[Math.max(0, i - r) * a + j * b];
          }
        }
        occ = out;
      }
    };
    blur(Math.round((3 * n) / 720));
    blur(Math.round((2 * n) / 720));
    const tex = new Uint16Array(n * n * 2),
      h = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < n * n; i++) {
      tex[i * 2] = h(Math.max(built[i], this.tree[i]));
      tex[i * 2 + 1] = h(1 - 0.72 * occ[i]);
    }
    const T = new THREE.DataTexture(tex, n, n, THREE.RGFormat, THREE.HalfFloatType);
    T.magFilter = T.minFilter = THREE.LinearFilter;
    T.needsUpdate = true;
    G.uHeights.value = T;
    return this;
  }
  read(map, x, z) {
    const n = this.size,
      i = Math.floor(((x / HALF + 1) / 2) * n),
      j = Math.floor(((z / HALF + 1) / 2) * n);
    return i < 0 || j < 0 || i >= n || j >= n ? ground(x, z) : map[j * n + i];
  }
  /** Highest solid surface: roofs, walls and ground, but not trees or bridges. */
  solid(x, z) {
    return this.read(this.top, x, z);
  }
  trees(x, z) {
    const n = this.size,
      i = Math.floor(((x / HALF + 1) / 2) * n),
      j = Math.floor(((z / HALF + 1) / 2) * n);
    return i < 0 || j < 0 || i >= n || j >= n ? -99 : this.tree[j * n + i];
  }
}

/** The moon's shadow map. It only needs drawing when the moon has moved, once an evening at most. */
export class MoonShadow {
  constructor(renderer, groups, size) {
    this.renderer = renderer;
    this.groups = groups;
    const span = HALF + 40;
    this.cam = new THREE.OrthographicCamera(-span, span, span, -span, 1, 1400);
    const t = (this.target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true })),
      depth = (t.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType));
    depth.compareFunction = THREE.LessEqualCompare;
    depth.minFilter = depth.magFilter = THREE.LinearFilter;
    this.material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      colorWrite: false,
      vertexShader: 'void main(){ gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }',
      fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }',
    });
    this.scene = new THREE.Scene();
  }
  bake() {
    const { renderer, groups, cam, scene } = this;
    cam.position.copy(G.uSun.value).multiplyScalar(700);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const homes = groups.map((g) => g.parent);
    for (const g of groups) scene.add(g);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    const run = (i) =>
      i < groups.length ? swap(groups[i], this.material, () => run(i + 1)) : renderer.render(scene, cam);
    run(0);
    renderer.setRenderTarget(null);
    groups.forEach((g, i) => (homes[i] ? homes[i].add(g) : scene.remove(g)));
    G.uShadow.value = this.target.depthTexture;
    G.uShadowM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  }
}
