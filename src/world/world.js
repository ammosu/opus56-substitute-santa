// Builds the whole town and owns the light slots.
import * as THREE from '../../vendor/three.module.min.js';
import { streets, planLots } from './plan.js';
import { buildTerrain, terrainGeometry, ground } from './terrain.js';
import { Builder } from './builder.js';
import { Glow, buildHouse } from './houses.js';
import {
  buildBridges,
  buildClockTower,
  buildChurch,
  buildStation,
  buildHalt,
  buildMill,
  buildLighthouse,
} from './landmarks.js';
import { buildPlaza, buildStreets, buildWaterside, buildYards } from './props.js';
import { plantTrees, Forest } from './trees.js';
import { paintGround } from './groundmap.js';
import { waterGeometry } from './water.js';
import { fallsGeometry } from './falls.js';
import { buildTextures, buildSigns } from './textures.js';
import { G, townMaterial, groundMaterial, waterMaterial, treeMaterial, iceMaterial } from '../render/shaders.js';
import { LightField } from '../render/lightfield.js';
import { HeightMap, MoonShadow, bakeMaterials } from '../render/bake.js';
import { makeBulbs, makeHalos, makeSmoke } from '../render/particles.js';
import { fullscreen } from '../render/sky.js';

const SLOTS = 256;
export class World {
  constructor(renderer, quality) {
    this.renderer = renderer;
    this.quality = quality;
    this.scene = new THREE.Scene();
    this.levels = new Float32Array(SLOTS * 4);
    this.solids = [];
  }
  async build(step) {
    const q = this.quality,
      scene = this.scene;
    await step(0.05, '鋪雪');
    // Materials first: the browser compiles their shaders in the background while the town is being built.
    const M = {
      town: townMaterial(q),
      trees: treeMaterial(q),
      ground: groundMaterial(q, null),
      water: waterMaterial(q),
      ice: iceMaterial(q),
      mover: townMaterial(q, true), // shares its program with the sleigh, the train and the lanterns
    };
    M.water.side = THREE.DoubleSide;
    for (const m of [...bakeMaterials, ...Object.values(M)])
      this.renderer.compile(new THREE.Mesh(fullscreen, m), new THREE.Camera());
    buildTerrain();
    this.lots = planLots();
    for (const l of this.lots) if (l.street === 'plaza') l.street = 'main';
    this.homes = this.lots.filter((l) => l.kind === 'home');
    // Light slots: 0 always on, then homes, streets, the great tree and the shops.
    let n = 1;
    for (const h of this.homes) h.slot = n++;
    this.slots = { street: {}, tree: 0, shops: 0 };
    for (const s of streets) this.slots.street[s.id] = n++;
    this.slots.tree = n++;
    this.slots.shops = n++;
    this.slots.sheds = n++;
    this.used = n;
    this.levels[0] = 1;
    this.slotTex = new THREE.DataTexture(this.levels, SLOTS, 1, THREE.RGBAFormat, THREE.FloatType);
    this.slotTex.needsUpdate = true;
    G.uSlots.value = this.slotTex;
    await step(0.12, '砌煙囪');
    G.uTex.value = await buildTextures(q > 0 ? 512 : 256, () => step(null));
    G.uSigns.value = buildSigns('"LXGW Lamplight","Noto Serif TC",serif');
    await step(0.4, '蓋房子');
    const glow = new Glow(),
      B = new Builder(120),
      O = new Builder(160),
      trees = [];
    let sign = 0;
    for (const [i, l] of this.lots.entries()) {
      if (l.kind !== 'home') l.slot = l.kind === 'shop' ? this.slots.shops : this.slots.sheds;
      buildHouse(B, glow, l, l.slot, (sign += l.kind === 'shop' ? 1 : 0));
      if (i % 60 === 59) await step(0.4 + (0.2 * i) / this.lots.length);
    }
    await step(0.62, '立鐘樓');
    this.dials = buildClockTower(B, O, glow, this.slots, this.solids);
    buildChurch(B, glow, this.slots);
    buildStation(B, glow, this.slots);
    buildHalt(B, glow, this.slots);
    this.mill = buildMill(B, O, glow, this.slots);
    buildLighthouse(B, glow, this.slots);
    buildBridges(O, glow, this.slots, this.solids);
    await step(0.68, '掛燈飾');
    buildPlaza(B, glow, this.slots);
    buildStreets(B, glow, this.slots, this.lots, trees);
    buildWaterside(B, glow, this.slots);
    buildYards(B, glow, this.lots);
    const tm = (this.townMaterial = M.town);
    const mesh = (g) => {
      const m = new THREE.Mesh(g, tm);
      m.matrixAutoUpdate = false;
      return m;
    };
    this.town = new THREE.Group();
    this.over = new THREE.Group();
    for (const g of B.geometries()) this.town.add(mesh(g));
    for (const g of O.geometries()) this.over.add(mesh(g));
    scene.add(this.town, this.over);
    await step(0.74, '種樹');
    this.trees = plantTrees(this.lots, trees, q > 0 ? 1 : 0.55);
    this.forest = new Forest(this.trees, M.trees, q);
    scene.add(this.forest.group);
    // Garden trees belonging to a house carry its lights.
    for (const t of this.trees)
      if (t.fairy) {
        const y = ground(t.x, t.z);
        for (let i = 0; i < 26; i++) {
          const f = i / 26,
            a = f * 22,
            r = t.h * 0.2 * (1 - f) + 0.12;
          glow.bulb(
            [t.x + Math.cos(a) * r, y + t.h * (0.16 + 0.8 * f), t.z + Math.sin(a) * r],
            [
              [1, 0.36, 0.1],
              [1, 0.74, 0.3],
              [0.3, 0.6, 1],
              [0.95, 0.15, 0.1],
            ][i % 4],
            t.fairy,
            f,
            0.15,
          );
        }
      }
    await step(0.82, '踩腳印');
    this.groundMat = M.ground;
    M.ground.uniforms.uMap.value = paintGround(this.lots, q > 0 ? 2048 : 1024);
    this.land = new THREE.Group();
    for (const g of terrainGeometry(q > 0 ? 2 : 3)) {
      const m = new THREE.Mesh(g, this.groundMat);
      m.matrixAutoUpdate = false;
      this.land.add(m);
    }
    scene.add(this.land);
    this.water = new THREE.Mesh(waterGeometry(), M.water);
    this.water.matrixAutoUpdate = false;
    this.falls = new THREE.Mesh(fallsGeometry(), M.ice);
    this.falls.matrixAutoUpdate = false;
    scene.add(this.water, this.falls);
    this.bulbs = makeBulbs(glow.bulbs);
    this.halos = makeHalos(glow.halos);
    this.smoke = makeSmoke(glow.smoke, q > 0 ? 9 : 6);
    scene.add(this.bulbs, this.halos, this.smoke);
    await step(0.9, '等月亮');
    this.field = new LightField(this.renderer, glow.lights, q > 0 ? 1024 : 512);
    this.heights = new HeightMap(1024).bake(this.renderer, this.town, this.forest);
    this.shadow = new MoonShadow(
      this.renderer,
      [this.town, this.over, this.forest.group, this.land],
      q > 1 ? 4096 : 2048,
    );
    this.shadow.bake();
    this.stats = {
      triangles: Math.round(B.triangles + O.triangles),
      trees: this.trees.length,
      bulbs: glow.bulbs.length,
      lights: glow.lights.length,
      homes: this.homes.length,
    };
  }
  /** The moon has moved: throw every shadow again, from the full models. */
  moonrise() {
    for (const group of [this.town, this.over])
      for (const { geometry: g } of group.children) g.setDrawRange(0, Infinity);
    this.forest.all(0);
    this.shadow.bake();
  }
  level(slot, v) {
    this.levels[slot * 4] = v;
  }
  flash(slot, v) {
    this.levels[slot * 4 + 1] = v;
  }
  setAll(v, keepShops = v) {
    for (let i = 1; i < this.used; i++) this.level(i, v);
    this.level(this.slots.shops, keepShops);
    this.level(this.slots.sheds, keepShops * 0.7);
  }
  update(camera) {
    this.slotTex.needsUpdate = true;
    this.forest.update(camera.position);
    // Window frames, sills and fences are left out of blocks too far away to show them.
    for (const group of [this.town, this.over])
      for (const { geometry: g } of group.children) {
        const far = g.boundingSphere.distanceToPoint(camera.position) > this.trimRange;
        g.setDrawRange(0, far ? g.userData.coarse : Infinity);
      }
  }
}
