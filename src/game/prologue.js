// The opening scene: how the lights went out, and why somebody else is driving tonight.
// Played with the town itself. Every beat can be hurried along, and the whole scene can be skipped.
import * as THREE from '../../vendor/three.module.min.js';
import { Builder, LAYER as L, KIND as K } from '../world/builder.js';
import { townMaterial } from '../render/shaders.js';
import { ground } from '../world/terrain.js';
import { clamp, lerp, smooth } from '../util/math.js';

const RED = '#b3261f',
  CREAM = '#efe6d8',
  BLACK = '#1f1a1e',
  GOLD = '#d9b56a',
  // The set: where he stands on the square, and which way he faces.
  AT = { x: -26, z: 1, yaw: 3.14 },
  // The sleigh waits beside him, in the set's own frame.
  SLEIGH = [-3.3, 0, 1.6];

function part(build) {
  const B = new Builder(0);
  B.frame(0, 0, 0);
  B.slot = 0;
  build(B);
  return B.geometries()[0];
}
const both = (fn) => {
  fn(1);
  fn(-1);
};

const legs = () =>
  part((B) => {
    both((k) => {
      B.mat(L.plain, RED);
      B.tube(
        [
          [0.2 * k, 0.28, 0],
          [0.21 * k, 0.6, -0.02],
          [0.17 * k, 0.95, 0],
        ],
        (v) => 0.17 + v * 0.06,
        10,
        { glow: 0.35 },
      );
      B.mat(L.plain, CREAM);
      B.lathe(
        0.2 * k,
        0.32,
        0,
        [
          [0.17, 0],
          [0.225, 0.04],
          [0.225, 0.1],
          [0.17, 0.14],
        ],
        10,
        { glow: 0.4 },
      );
      B.mat(L.plain, BLACK);
      B.lathe(
        0.2 * k,
        0,
        0,
        [
          [0.16, 0],
          [0.175, 0.06],
          [0.155, 0.2],
          [0.17, 0.36],
        ],
        10,
        { glow: 0.25 },
      );
      B.tube(
        [
          [0.2 * k, 0.1, 0],
          [0.21 * k, 0.1, -0.2],
          [0.21 * k, 0.08, -0.32],
        ],
        (v) => 0.13 - v * 0.05,
        8,
        { glow: 0.25 },
      );
    });
  });
/** Everything above the hips; the origin is the joint that is about to give. */
const torso = () =>
  part((B) => {
    B.mat(L.plain, RED);
    B.lathe(
      0,
      -0.12,
      -0.03,
      [
        [0.4, 0],
        [0.5, 0.14],
        [0.52, 0.34],
        [0.44, 0.62],
        [0.3, 0.86],
        [0.14, 0.96],
        [0, 0.97],
      ],
      18,
      { glow: 0.35 },
    );
    B.mat(L.plain, CREAM);
    B.lathe(
      0,
      -0.18,
      -0.03,
      [
        [0.4, 0],
        [0.49, 0.05],
        [0.48, 0.14],
        [0.42, 0.17],
      ],
      18,
      { glow: 0.4 },
    );
    B.tube(
      [
        [0, 0.02, -0.55],
        [0, 0.24, -0.57],
        [0, 0.5, -0.49],
      ],
      0.05,
      6,
      { glow: 0.4 },
    );
    B.mat(L.plain, BLACK);
    B.lathe(
      0,
      0.1,
      -0.03,
      [
        [0.5, 0],
        [0.545, 0.02],
        [0.545, 0.11],
        [0.5, 0.13],
      ],
      18,
      { glow: 0.25 },
    );
    B.mat(L.plain, GOLD);
    B.box(0, 0.08, -0.58, 0.2, 0.17, 0.05, { glow: 0.8 });
  });
/** The head keeps its own joint, so he can look up in pain. */
const head = () =>
  part((B) => {
    B.frame(0, -0.82, 0.06);
    B.mat(L.plain, '#e8b08c');
    B.lathe(
      0,
      0.8,
      -0.06,
      [
        [0, 0],
        [0.17, 0.04],
        [0.235, 0.18],
        [0.21, 0.34],
        [0.1, 0.44],
        [0, 0.46],
      ],
      14,
      { glow: 0.45 },
    );
    B.mat(L.plain, '#fbf6ec');
    B.tube(
      [
        [0, 1.04, -0.2],
        [0, 0.92, -0.32],
        [0, 0.72, -0.41],
        [0, 0.52, -0.5],
      ],
      (v) => [0.2, 0.225, 0.17, 0.03][Math.round(v * 3)],
      12,
      { glow: 0.45 },
    );
    both((k) => {
      B.tube(
        [
          [0.17 * k, 1.12, -0.12],
          [0.2 * k, 0.96, -0.16],
          [0.1 * k, 0.82, -0.26],
        ],
        0.09,
        8,
        { glow: 0.45 },
      );
      B.tube(
        [
          [0, 1.02, -0.36],
          [0.1 * k, 0.99, -0.37],
          [0.2 * k, 1.03, -0.3],
        ],
        (v) => 0.055 - v * 0.035,
        7,
        { glow: 0.55 },
      );
      B.beam([0.05 * k, 1.17, -0.28], [0.15 * k, 1.18, -0.245], 0.035, 0.035, { glow: 0.5 });
    });
    B.mat(L.plain, '#db7a62');
    B.lathe(
      0,
      1.0,
      -0.32,
      [
        [0, 0],
        [0.05, 0.02],
        [0.055, 0.07],
        [0, 0.11],
      ],
      8,
      { glow: 0.5 },
    );
    B.mat(L.plain, '#120e10');
    both((k) => B.box(0.09 * k, 1.09, -0.285, 0.04, 0.05, 0.03));
    // Hat.
    B.mat(L.plain, CREAM);
    B.lathe(
      0,
      1.17,
      -0.05,
      [
        [0.2, 0],
        [0.27, 0.04],
        [0.27, 0.12],
        [0.2, 0.16],
      ],
      14,
      { glow: 0.4 },
    );
    B.mat(L.plain, '#bf2a22');
    B.tube(
      [
        [0, 1.27, -0.05],
        [0, 1.46, -0.02],
        [0.03, 1.62, 0.1],
        [0.08, 1.62, 0.3],
        [0.12, 1.46, 0.42],
      ],
      (v) => 0.235 * (1 - v * 0.82),
      12,
      { glow: 0.35 },
    );
    B.mat(L.plain, '#fffaf0');
    B.lathe(
      0.12,
      1.34,
      0.44,
      [
        [0, 0],
        [0.08, 0.03],
        [0.1, 0.1],
        [0.06, 0.17],
        [0, 0.19],
      ],
      10,
      { glow: 0.6 },
    );
  });
/** One arm hanging straight down from the shoulder. */
const arm = () =>
  part((B) => {
    B.mat(L.plain, RED);
    B.tube(
      [
        [0, 0.02, 0],
        [0, -0.26, 0],
        [0, -0.52, 0],
      ],
      (v) => 0.15 - v * 0.035,
      9,
      { glow: 0.4 },
    );
    B.mat(L.plain, CREAM);
    B.lathe(
      0,
      -0.62,
      0,
      [
        [0.1, 0],
        [0.15, 0.04],
        [0.15, 0.1],
        [0.1, 0.14],
      ],
      9,
      { glow: 0.4 },
    );
    B.mat(L.plain, BLACK);
    B.lathe(
      0,
      -0.8,
      0,
      [
        [0, 0],
        [0.09, 0.04],
        [0.1, 0.13],
        [0.07, 0.2],
      ],
      9,
      { glow: 0.3 },
    );
  });
const sack = () =>
  part((B) => {
    B.mat(L.plain, '#8a6a44');
    B.lathe(
      0,
      0,
      0,
      [
        [0.3, 0],
        [0.44, 0.12],
        [0.46, 0.34],
        [0.34, 0.56],
        [0.16, 0.68],
        [0.25, 0.8],
        [0, 0.72],
      ],
      14,
      { glow: 0.3 },
    );
    B.mat(L.plain, '#c43a2c');
    B.lathe(
      0,
      0.65,
      0,
      [
        [0.17, 0],
        [0.2, 0.035],
        [0.17, 0.07],
      ],
      12,
      { glow: 0.4 },
    );
  });
/** The main switch for the whole town, unwisely placed. */
const switchBox = () =>
  part((B) => {
    B.mat(L.beam, '#5b4636');
    B.box(0, 0, 0, 0.16, 1.95, 0.16, { glow: 0.25 });
    B.mat(L.plain, '#5d6b76');
    B.box(0.1, 0.82, 0, 0.2, 0.86, 0.56, { glow: 0.3 });
    B.mat(L.plain, '#2b3238');
    B.box(0.205, 0.9, 0, 0.02, 0.7, 0.1, { glow: 0.3 });
    B.mat(L.plain, GOLD);
    for (const y of [0.86, 1.6]) both((k) => B.box(0.21, y, 0.23 * k, 0.03, 0.04, 0.04, { glow: 0.8 }));
    B.mat(L.plain, '#7b4a30');
    B.box(0.04, 1.9, 0, 0.5, 0.07, 0.8, { glow: 0.3 });
    B.drift(0.04, 1.97, 0, 0.5, 0.8, 0.12);
  });
const lever = () =>
  part((B) => {
    B.mat(L.plain, '#aeb6bd');
    B.tube(
      [
        [0, 0, 0],
        [0.12, 0.12, 0],
        [0.16, 0.36, 0],
      ],
      0.035,
      6,
      { glow: 0.5 },
    );
    B.mat(L.plain, '#d8352a');
    B.tube(
      [
        [0.16, 0.38, 0.2],
        [0.16, 0.38, 0],
        [0.16, 0.38, -0.2],
      ],
      0.055,
      8,
      { glow: 1 },
    );
  });

export class Prologue {
  constructor(scene, quality) {
    this.set = new THREE.Group();
    this.mat = townMaterial(quality, true);
    const mesh = (g) => new THREE.Mesh(g, this.mat);
    this.torso = new THREE.Group();
    this.torso.position.y = 0.93;
    const a = arm();
    this.arms = [1, -1].map((k) => {
      const g = new THREE.Group();
      g.position.set(0.4 * k, 0.6, -0.03);
      g.add(mesh(a));
      this.torso.add(g);
      return g;
    });
    this.head = new THREE.Group();
    this.head.position.set(0, 0.82, -0.06);
    this.head.add(mesh(head()));
    this.torso.add(mesh(torso()), this.head);
    this.sack = mesh(sack());
    this.sack.position.set(-0.05, 0, -0.8);
    this.box = new THREE.Group();
    this.box.position.set(0.12, 0, -1.56);
    this.lever = new THREE.Group();
    this.lever.position.set(0.2, 1.04, 0);
    this.lever.add(mesh(lever()));
    this.box.add(mesh(switchBox()), this.lever);
    this.set.add(mesh(legs()), this.torso, this.sack, this.box);
    this.set.position.set(AT.x, ground(AT.x, AT.z), AT.z);
    this.set.rotation.y = -AT.yaw;
    this.set.visible = false;
    this.set.updateMatrixWorld(true);
    scene.add(this.set);
    this.sleighAt = this.set.localToWorld(new THREE.Vector3(...SLEIGH));
    this.sleighAt.y = ground(this.sleighAt.x, this.sleighAt.z);
    this.p = new THREE.Vector3();
    this.q = new THREE.Vector3();
    this.box_ = document.getElementById('prologue');
    this.line = document.getElementById('q-line');
    /* from / to: camera position and target at the start and end of a beat. `town` means world coordinates. */
    const close = {
        from: [
          [5.6, 1.75, -1.9],
          [0, 1.05, -0.8],
        ],
        to: [
          [5.0, 1.6, -1.7],
          [0, 1.0, -0.85],
        ],
        fov: 38,
      },
      tight = {
        from: [
          [3.9, 1.5, -2.5],
          [0, 1.0, -1.0],
        ],
        to: [
          [3.6, 1.45, -2.4],
          [0, 1.0, -1.05],
        ],
        fov: 36,
      };
    this.beats = [
      {
        text: '平安夜，燈芯鎮。\n禮物裝好了，馴鹿也熱身了。',
        dur: 4.6,
        cam: {
          town: true,
          from: [
            [70, 44, 128],
            [2, 15, 4],
          ],
          to: [
            [52, 34, 100],
            [4, 13, 8],
          ],
          fov: 46,
        },
      },
      { text: '聖誕老人彎下腰，搬最後一袋——', dur: 2.9, cam: close, pose: 'bend' },
      { text: '喀。', big: true, dur: 2.1, cam: tight, pose: 'stuck', enter: (g) => g.audio.sfx('crack') },
      { text: '他伸手，想扶住點什麼。', dur: 2.3, cam: tight, pose: 'reach' },
      {
        text: '扶到了全鎮的總開關。',
        dur: 2.0,
        cam: tight,
        pose: 'pull',
        enter: (g) => {
          g.audio.sfx('switch');
          const v = this.lever.getWorldPosition(this.p);
          g.sparks.burst(v.x, v.y, v.z, 26, 4, [3.4, 2.2, 0.9], { size: 0.1, life: 0.6, gravity: -9, up: 2 });
        },
      },
      {
        text: '一百一十戶，一戶不剩。',
        dur: 4.4,
        dark: true,
        cam: {
          town: true,
          from: [
            [52, 60, 128],
            [0, 12, 0],
          ],
          to: [
            [56, 64, 136],
            [0, 12, 0],
          ],
          fov: 50,
        },
        pose: 'pull',
      },
      { text: '「別管我。禮物裡都有一截新燈芯，\n投進煙囪，燈就會亮。」', dur: 5, cam: close, pose: 'point' },
      {
        text: '馴鹿看著你。你看著馴鹿。',
        dur: 3.3,
        peek: true,
        cam: {
          from: [
            [-2.1, 3.3, -11.6],
            [-3.2, 1.75, -2],
          ],
          to: [
            [-2.2, 3.1, -10.8],
            [-3.2, 1.75, -2],
          ],
          fov: 32,
        },
        pose: 'point',
      },
      {
        text: '「很好，今晚你代班。」',
        dur: 2.8,
        cam: {
          ...close,
          from: close.to,
          to: [
            [4.6, 1.5, -1.5],
            [0, 1, -0.7],
          ],
        },
        pose: 'thumb',
      },
    ];
  }
  start(game, done) {
    this.g = game;
    this.done = done;
    this.i = -1;
    this.isDark = false;
    this.pose = { bend: 0, r: 0.15, l: 0.15, out: 0.12, lever: 0, head: 0 };
    this.peek = 0;
    this.set.visible = true;
    this.box_.hidden = false;
    const f = game.flight;
    f.reset(this.sleighAt.x, this.sleighAt.y + 0.03, this.sleighAt.z, AT.yaw);
    f.speed = 0;
    f.vel.set(0, 0, 0);
    f.clear = 0;
    f.parked = 0.001;
    this.next();
  }
  next() {
    if (this.i >= 0 && this.t < 0.25) return; // a double click is one click
    const b = this.beats[++this.i];
    if (!b) return this.finish();
    this.t = 0;
    this.line.textContent = b.text;
    this.line.classList.toggle('big', !!b.big);
    this.line.style.animation = 'none';
    void this.line.offsetWidth;
    this.line.style.animation = '';
    b.enter?.(this.g);
    if (b.dark && !this.isDark) this.goDark(2.4);
  }
  goDark(len) {
    this.isDark = true;
    this.g.audio.sfx('blackout', { len });
    this.g.darken(len, true);
  }
  finish() {
    if (!this.done) return;
    const done = this.done;
    this.done = null;
    this.set.visible = false;
    this.box_.hidden = true;
    this.g.flight.parked = 0;
    done(this.isDark);
  }
  update(dt) {
    const g = this.g,
      calm = g.chase.calm;
    this.t += dt;
    if (this.t > this.beats[this.i].dur) this.next();
    if (!this.done) return;
    const b = this.beats[this.i],
      k = clamp(this.t / b.dur),
      t = this.t,
      P = this.pose;
    // Angles for: how far he is bent, right and left arm swing, arms spread, and the lever.
    const goal = {
      bend: [
        1.2 * smooth(0.25, 0.95, k),
        0.15 + 1.05 * smooth(0.2, 0.9, k),
        0.15 + 1.05 * smooth(0.2, 0.9, k),
        0.1,
        0,
        0.15,
      ],
      stuck: [1.2, 1.2, 0.5, 0.5, 0, 0.95],
      reach: [1.2, lerp(1.2, 3.0, smooth(0.1, 0.6, k)), 0.3, 0.35, 0, 0.8],
      pull: [1.27, 2.42, 0.3, 0.35, 1, 0.7],
      point: [1.25, 2.4, 0.3, 0.35, 1, 0.95 + Math.sin(t * 7) * 0.05],
      thumb: [1.25, 3.3, 0.3, 0.3, 1, 1.0 + Math.sin(t * 7) * 0.06],
    }[b.pose || 'none'] || [0, 0.15, 0.15, 0.12, 0, 0];
    const jolt = b.pose === 'stuck' && !calm ? Math.exp(-t * 7) * Math.sin(t * 70) : 0,
      wince = b.pose && b.pose !== 'bend' && !calm ? Math.sin(g.time * 9) * 0.006 : 0;
    const e = 1 - Math.exp(-dt / (b.pose === 'pull' ? 0.05 : 0.09));
    P.bend += (goal[0] - P.bend) * e;
    P.r += (goal[1] - P.r) * e;
    P.l += (goal[2] - P.l) * e;
    P.out += (goal[3] - P.out) * e;
    P.lever += (goal[4] - P.lever) * e;
    P.head += (goal[5] - P.head) * e;
    this.head.rotation.x = P.head + jolt * 0.2;
    this.arms[0].scale.y = 1 + 0.16 * clamp((P.r - 1.4) / 0.9);
    this.torso.rotation.x = -P.bend + jolt * 0.05 + wince;
    this.arms[0].rotation.set(P.r, 0, P.out * 0.3);
    this.arms[1].rotation.set(P.l, 0, -P.out);
    this.lever.rotation.z = -P.lever * 2.1;
    // The team stands still, breathes, and in the end looks round.
    this.peek += ((b.peek ? 1 : 0) - this.peek) * (1 - Math.exp(-dt / 0.35));
    g.flight.parked = 0.001 + this.peek;
    // Camera.
    const c = b.cam,
      s = calm ? 0.5 : k,
      mix = (o, i) => o.set(...[0, 1, 2].map((j) => lerp(c.from[i][j], c.to[i][j], s))),
      cam = g.cam,
      tall = clamp((1.3 - cam.aspect) / 0.8);
    mix(this.p, 0);
    mix(this.q, 1);
    if (!c.town) {
      this.set.localToWorld(this.p);
      this.set.localToWorld(this.q);
    }
    cam.position.copy(this.p);
    cam.position.y += jolt * 0.06;
    cam.up.set(0, 1, 0);
    cam.lookAt(this.q);
    cam.fov = c.fov + tall * 24;
    cam.updateProjectionMatrix();
    // A lantern's worth of light on the scene, brighter once everything else is out.
    g.world.field.add(AT.x, AT.z, 15, ...[0.9, 0.52, 0.22].map((v) => v * (this.isDark ? 0.42 : 0.04)));
  }
}
