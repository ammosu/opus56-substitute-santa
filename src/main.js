// 代班聖誕老人: boot, scenes and the main loop.
import * as THREE from '../vendor/three.module.min.js';
import { World } from './world/world.js';
import { streets, places } from './world/plan.js';
import { plazaY, pondY } from './world/terrain.js';
import { TREE_H } from './world/props.js';
import { Train, Villagers, Works } from './world/life.js';
import { G, townMaterial, waterDetail } from './render/shaders.js';
import { Sky } from './render/sky.js';
import { Post } from './render/post.js';
import { Weather } from './render/weather.js';
import { makeSnow, makeSkyLanterns, view, Sparks } from './render/particles.js';
import { Sleigh } from './game/sleigh.js';
import { Flight } from './game/flight.js';
import { Gifts, GRAVITY } from './game/gifts.js';
import { Chase } from './game/camera.js';
import { Marks } from './game/marks.js';
import { Lanterns, Beam, Ribbons, Fireworks, makeStar, Thanks } from './game/sky-things.js';
import { Prologue } from './game/prologue.js';
import { Night, STAMPS, GOLD, twistFor } from './game/night.js';
import { Input } from './input.js';
import { Audio } from './audio/audio.js';
import { Hud } from './ui/hud.js';
import { Screens } from './ui/screens.js';
import { save, store } from './storage.js';
import { Route } from './game/route.js';
import { clamp, damp, lerp, smooth, rng, nearest, TAU } from './util/math.js';

const $ = (id) => document.getElementById(id),
  canvas = $('view'),
  coarse = (() => {
    try {
      return matchMedia('(pointer:coarse)').matches;
    } catch {
      return false;
    }
  })();
const query = new URLSearchParams(location.search),
  ASSIST = [6.4, 4.7, 3.0],
  // Where each evening begins: x, height, z and heading. The first is over the lake, facing the town.
  START = {
    clear: [12, 27, 262, 0],
    lanterns: [-283, 46, 20, Math.PI / 2],
    fog: [-24, 60, -286, Math.PI],
    train: [283, 46, 4, -Math.PI / 2],
    moon: [-96, 27, 240, 0.36],
    light: [150, 34, 232, -0.55],
  },
  FIREWORK = [
    [1, 0.35, 0.12],
    [1, 0.75, 0.25],
    [0.3, 0.9, 0.5],
    [0.35, 0.6, 1],
    [1, 0.25, 0.3],
  ];

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
} catch (e) {
  $('loading').hidden = true;
  $('fault').hidden = false;
  throw e;
}
renderer.autoClear = false;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.info.autoReset = false;

class Game {
  constructor() {
    this.state = 'boot';
    this.time = 0;
    this.scale = 1;
    this.eased = 0;
    this.slow = 1;
    this.tier = coarse ? (navigator.hardwareConcurrency >= 6 ? 1 : 0) : 2;
    if (query.has('tier')) this.tier = Number(query.get('tier'));
    this.goal = null;
    this.waves = [];
    this.homeAnim = [];
    this.stats = { ms: 16 };
    this.newStamps = [];
  }

  async boot() {
    const wicks = document.querySelector('.wicks');
    wicks.append(...[...Array(18)].map(() => document.createElement('i')));
    const lit = [...wicks.children];
    const step = async (f, text) => {
      if (f !== null) {
        lit.forEach((w, i) => w.classList.toggle('on', i / 18 < f));
        if (text) $('l-text').textContent = text;
      }
      await new Promise((r) => setTimeout(r));
    };
    try {
      await Promise.race([
        document.fonts.load('40px "LXGW Lamplight"', '代班聖誕老人'),
        new Promise((r) => setTimeout(r, 1500)),
      ]);
    } catch {
      /* the fallback serif is fine */
    }
    const q = this.tier,
      w = (this.world = new World(renderer, q));
    w.streets = streets;
    await w.build(step);
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.5, 6000);
    this.sky = new Sky(renderer, q);
    this.post = new Post(renderer);
    this.snow = makeSnow([2200, 5200, 9500][q]);
    this.sparks = new Sparks(q > 0 ? 5200 : 3000);
    w.scene.add(this.sky.mesh, this.snow, this.sparks.mesh);
    this.floating = makeSkyLanterns(q > 0 ? 340 : 200);
    this.world.scene.add(this.floating);
    this.weather = new Weather(this.sky, this.snow, this.post);
    this.weather.moved = () => this.world.moonrise();
    this.homes = w.homes.map((lot) => ({
      lot,
      x: lot.chimney.x,
      y: lot.chimney.y,
      z: lot.chimney.z,
      lit: false,
      pending: 0,
    }));
    this.night = new Night(this.homes);
    this.input = new Input(canvas, save.settings);
    this.audio = new Audio(save.settings);
    const mover = (this.mover = townMaterial(q, true));
    this.sleigh = new Sleigh(q);
    w.scene.add(this.sleigh.root);
    this.flight = new Flight(w.heights, w.solids);
    this.gifts = new Gifts(w.scene, mover, w.heights, this.homes);
    this.chase = new Chase(this.cam, w.heights, w.solids);
    this.lanterns = new Lanterns(w.scene, mover);
    this.beam = new Beam(w.scene, [1, 0.62, 0.24]);
    this.ribbons = new Ribbons(w.scene);
    this.fireworks = new Fireworks(this.sparks);
    this.thanks = new Thanks(this.sparks);
    this.route = new Route(w.scene);
    this.train = new Train(w.scene, q);
    this.train.whistle = (c) => {
      if (this.state !== 'fly') return;
      const p = this.flight.pos,
        d = Math.hypot(c.x - p.x, c.z - p.z);
      this.audio.sfx('whistle', { near: clamp(1.15 - d / 420, 0.12, 1), x: this.panOf(c) });
    };
    this.train.update(0, w.field, this.sparks);
    this.marks = new Marks(w.scene, this.homes, this.train.wagons);
    this.people = new Villagers(w.scene, q);
    this.works = new Works(w.scene, w, q);
    this.prologue = new Prologue(w.scene, q);
    this.star = makeStar(mover, 1.7);
    this.star.visible = false;
    w.scene.add(this.star);
    this.treeTop = new THREE.Vector3(0, plazaY + TREE_H - 0.2, 0);
    this.hud = new Hud();
    this.screens = new Screens(this);
    this.wire();
    this.resize();
    addEventListener('resize', () => this.resize());
    await step(0.97, '點蠟燭');
    this.post.compile();
    renderer.compile(this.sky.scene, this.cam);
    await renderer.compileAsync(w.scene, this.cam);
    w.setAll(1);
    this.toTitle(true);
    this.warmUp();
    await step(1, '好了');
    if (!document.hidden) await this.hud.rehearse();
    document.body.classList.remove('booting');
    $('loading').classList.add('done');
    this.ready = true;
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  /** Draw one frame with every object showing, so shaders and buffers are ready before the first flight. */
  warmUp() {
    const { scene, heights } = this.world,
      hidden = [],
      culled = [];
    this.ribbons.spawn(this.world, this.homes, heights, 2);
    this.gifts.drop(this.flight, {});
    scene.traverse((o) => {
      if (!o.visible) hidden.push(o);
      if (o.frustumCulled) culled.push(o);
      o.visible = true;
      o.frustumCulled = false;
    });
    this.frame(performance.now(), true);
    renderer.getContext().finish();
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
    this.clearAir();
    this.frame(performance.now(), true);
  }

  resize() {
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight),
      set = save.settings.quality,
      lvl = (this.level = set === 'auto' ? Math.max(0, this.tier - this.eased) : { low: 0, mid: 1, high: 2 }[set]);
    const cap = [1, 1.35, 1.75][lvl],
      dpr = Math.min(devicePixelRatio || 1, cap) * this.scale;
    this.pw = Math.round(w * dpr);
    this.ph = Math.round(h * dpr);
    renderer.setPixelRatio(1);
    renderer.setSize(this.pw, this.ph, false);
    this.post.resize(this.pw, this.ph, lvl > 1 ? 4 : lvl > 0 ? 2 : 0, lvl > 0 ? 6 : 5);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.weather.quality = [0.45, 0.8, 1][lvl];
    G.uSpark.value = lvl > 0 ? 1 : 0;
    waterDetail(this.world.water.material, lvl);
    this.world.trimRange = [45, 100, 190][lvl];
  }
  setQuality(v) {
    save.settings.quality = v;
    store();
    this.scale = 1;
    this.eased = 0;
    this.resize();
  }

  wire() {
    const I = this.input;
    I.on.pause = () => this.togglePause();
    I.on.blur = () => {
      if (this.state === 'fly' && !query.has('bot')) this.togglePause(true);
    };
    I.on.mute = () => this.toggleMute();
    I.on.confirm = () => this.screens.confirm();
    I.on.stick = (s) => {
      const n = $('t-stick');
      n.classList.toggle('on', !!s);
      if (s) {
        n.style.left = s.x + 'px';
        n.style.top = s.y + 'px';
        n.firstElementChild.style.transform = `translate(${s.dx * 40}px,${s.dy * 40}px)`;
      }
    };
    I.bindButton($('t-drop'), () => {
      I.mode = 'touch';
      I.drops++;
    });
    I.bindButton(
      $('t-boost'),
      () => {
        I.touchBoost = true;
      },
      () => {
        I.touchBoost = false;
      },
    );
    // Give up focus afterwards, or the space bar would press the button again instead of throwing.
    const tap = (id, fn) =>
      ($(id).onclick = () => {
        $(id).blur();
        fn();
      });
    tap('b-pause', () => this.togglePause());
    tap('b-mute', () => this.toggleMute());
    document.body.classList.toggle('muted', save.settings.muted);
    // Phones may take the graphics context away. The library uploads everything again; the baked shadows are ours to redo.
    canvas.addEventListener('webglcontextlost', () => {
      if (this.state === 'fly') this.togglePause(true);
    });
    canvas.addEventListener('webglcontextrestored', () => this.world.moonrise());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'fly') this.togglePause(true);
      this.audio.pause(document.hidden);
    });
    if (coarse) {
      document.body.classList.add('by-touch');
      I.mode = 'touch';
    }
    addEventListener(
      'pointerdown',
      (e) => {
        document.body.classList.toggle('by-touch', e.pointerType === 'touch');
        this.audio.unlock();
      },
      true,
    );
    addEventListener('keydown', () => this.audio.unlock(), true);
  }
  toggleMute() {
    save.settings.muted = !save.settings.muted;
    store();
    document.body.classList.toggle('muted', save.settings.muted);
    this.audio.apply();
  }

  // ---- Scenes ------------------------------------------------------------------------------
  toTitle(first) {
    this.state = 'title';
    this.titleT = first ? 0 : 3;
    this.night.start(false);
    this.weather.tonight(twistFor(save.nights)?.id, first && save.nights > 0);
    this.freeSky = null;
    this.clearAir();
    this.world.setAll(1);
    this.homeAnim.length = 0;
    this.waves.length = 0;
    this.star.visible = true;
    this.star.position.copy(this.treeTop);
    this.star.scale.setScalar(1);
    this.weather.go('title', first);
    this.hud.show(false);
    this.marks.uShow.value = 0;
    this.marks.ring.visible = this.marks.arc.visible = false;
    this.input.enabled = false;
    this.goal = null;
    this.works.minutes = 21 * 60 - 1;
    this.flight.reset(-60, 62, 120, 0.5);
    this.screens.show('title');
    this.audio.scene('title');
    this.fade = first ? 1 : 0.6;
  }
  clearAir() {
    this.route.clear();
    this.gifts.clear();
    this.thanks.clear();
    this.ribbons.clear();
    this.ribbons.u.uA.value = 0;
    this.beam.hide();
    this.lanterns.hide();
    this.train.reset();
    this.slow = 1;
    this.slowT = 0;
    this.shot = null;
    this.waiting = 0;
    this.lockAge = 9;
  }
  /** The first night opens with the story; after that only when asked for. */
  play1st() {
    if (save.story) return this.begin(false);
    this.tellStory(() => this.begin(false, false, this.prologue.isDark));
  }
  tellStory(then) {
    this.state = 'prologue';
    this.weather.go('dusk');
    this.star.visible = false;
    this.works.minutes = 21 * 60 - 1;
    this.chase.calm = save.settings.calm;
    this.screens.show(null);
    document.activeElement?.blur?.();
    this.prologue.start(this, () => {
      save.story = true;
      store();
      then();
    });
  }
  begin(free = false, keepLit = false, dark = false) {
    this.clearAir();
    this.night.start(free, save.nights);
    this.weather.tonight(free ? this.freeSky : this.night.twist?.id);
    this.newStamps = [];
    this.state = 'intro';
    this.introT = 0;
    this.freshRun = !save.learned && !free;
    this.introLen = keepLit || free ? 1.2 : save.nights || this.replay || dark ? 2.2 : 4.6;
    this.replay = true;
    this.lessons = { steer: 0, done: {} };
    this.night.hold = true;
    this.keepLit = keepLit;
    this.star.visible = keepLit;
    this.homeAnim.length = 0;
    const f = this.flight;
    this.start = START[this.night.twist?.id] || START.clear;
    f.reset(...this.start);
    this.from = { p: this.cam.position.clone(), q: this.cam.quaternion.clone(), fov: this.cam.fov };
    this.chase.snap(f);
    this.lanterns.reset(this.world.heights, 11 + save.nights * 7, this.night.is('lanterns') ? 30 : 15, this.start);
    this.weather.go(free ? 'aurora' : 'dusk');
    this.screens.show(null);
    this.audio.scene(free ? 'free' : 'dusk');
    this.gifts.assist = ASSIST[save.settings.assist];
    if (keepLit) {
      this.world.setAll(1);
      for (const h of this.homes) {
        h.lit = true;
        h.encore = true;
      }
    } else {
      this.darken(this.introLen);
      if (!free && !dark) this.audio.sfx('blackout', { len: this.introLen });
    }
    if (!free && !keepLit) this.hud.announceLater = true;
  }
  /** Lights out over `len` seconds: from the edge of town inwards, or outwards from the square. */
  darken(len, outwards = false) {
    this.waves.length = 0;
    const S = this.world.slots,
      R = rng(5);
    for (const h of this.homes) {
      const far = Math.min(1, Math.hypot(h.x, h.z) / 260);
      this.fadeSlot(h.lot.slot, 0, 0.25 + (outwards ? far * 1.5 : 1 - far) * len * 0.42 + R() * 0.25, 0.16);
    }
    for (const id in S.street) this.fadeSlot(S.street[id], 0, len * 0.4 + R() * 0.5, 0.2);
    this.fadeSlot(S.tree, 0, outwards ? 0.1 : len * 0.55, 0.3);
    this.fadeSlot(S.shops, outwards ? 0.1 : 0.72, len * 0.5, 0.3);
    this.fadeSlot(S.sheds, 0.35, len * 0.4, 0.3);
  }
  fadeSlot(slot, to, wait, dur) {
    this.waves.push({ slot, to, wait, dur, from: null, t: 0 });
  }
  takeOff() {
    this.state = 'fly';
    this.input.enabled = true;
    this.input.takeDrops();
    this.hud.show(true);
    if (this.night.free) {
      this.night.hold = false;
      this.night.act = 0;
      this.hud.announce('自由飛行', '不趕時間。按 Esc 可以換天氣', true, 3000);
      if (this.keepLit) {
        this.night.lit = this.homes.length;
        for (const s of Object.values(this.night.streets)) {
          s.lit = s.homes.length;
          s.done = true;
        }
      }
    } else if (!this.freshRun) this.night.hold = false;
  }
  togglePause(force) {
    if (this.state === 'prologue') return void (force === undefined && this.prologue.finish());
    if (this.state === 'fly' && force !== false) {
      this.state = 'pause';
      this.input.enabled = false;
      this.screens.show('pause');
      this.audio.pause(true);
    } else if (this.state === 'pause' && !force) {
      if (this.screens.sub()) return;
      this.state = 'fly';
      this.input.enabled = true;
      this.input.takeDrops();
      this.screens.show(null);
      this.audio.pause(false);
      this.last = performance.now();
    } else if (this.state !== 'fly') this.screens.sub();
  }

  // ---- Rules -------------------------------------------------------------------------------
  hooks() {
    return (this._hooks ??= {
      act: (a) => {
        this.weather.go(a.id);
        this.audio.scene(a.id);
        const tw = a.id === 'dusk' && this.night.twist;
        this.hud.announce(
          tw ? tw.name : a.name,
          tw ? tw.line : a.line,
          a.id === 'star' || a.id === 'rush',
          tw ? 5200 : undefined,
        );
        this.audio.sfx('act', { id: a.id });
        if (a.id === 'aurora')
          this.ribbons.spawn(
            this.world,
            this.homes.map((h) => h),
            this.world.heights,
            5,
          );
        if (a.id === 'star') {
          this.lessons.done.drop = true;
          this.tipT = 0;
          this.hud.tip(null, null);
          this.star.visible = true;
          this.star.scale.setScalar(0.48);
          this.shot = null;
          this.gifts.clear();
        }
        for (const h of this.homes) h.encore = a.id === 'rush' && h.lit;
      },
      comboEnd: (n) => {
        if (n >= 6) this.audio.sfx('comboEnd');
      },
      powerEnd: () => {
        this.gifts.assist = ASSIST[save.settings.assist];
      },
      wishNeeded: () => {
        const f = this.flight,
          fx = Math.sin(f.yaw),
          fz = -Math.cos(f.yaw);
        let best = null,
          bs = -1e9;
        for (const h of this.homes) {
          if (h.lit || h.pending) continue;
          const dx = h.x - f.pos.x,
            dz = h.z - f.pos.z,
            d = Math.hypot(dx, dz);
          if (d < 90 || d > 300) continue;
          const s = -Math.abs(d - 170) * 0.01 + ((dx * fx + dz * fz) / d) * 0.9 + Math.random() * 0.8;
          if (s > bs) {
            bs = s;
            best = h;
          }
        }
        if (best) {
          this.night.setWish(best);
          this.audio.sfx('wish');
          this.lesson('wish');
        } else this.night.wishWait = 3;
      },
      wishLost: () => {
        this.beam.hide();
        this.audio.sfx('wishLost');
      },
      over: () => this.starTimeout(),
    });
  }
  deliver(g) {
    const n = this.night,
      f = this.flight,
      h = g.home;
    if (h.wagon) return void this.caught(g, h.wagon);
    const perfect = g.miss < this.gifts.assist * 0.38;
    if (h.lit) return void (h.encore && this.encore(g, h, perfect));
    g.ribbon = f.ribbon > 0;
    const r = n.deliver(g, { perfect: this.gifts.assist * 0.38 });
    this.lightHome(h, r);
    this.route.stop(h.lot.slot);
    const p = (this._p ??= new THREE.Vector3());
    p.set(h.x, h.y + 2, h.z);
    if (!n.free)
      this.hud.pop(
        p,
        '+' + r.pts,
        r.notes.slice(0, 2).join('　'),
        (r.wish || r.pts > 900 ? 'big ' : '') + (g.ribbon ? 'aur' : ''),
      );
    else this.hud.pop(p, ['亮了', '收到了', '謝謝你'][n.lit % 3], r.notes[0] || '');
    this.audio.sfx('deliver', {
      combo: n.combo,
      perfect: g.miss < this.gifts.assist * 0.38,
      x: this.panOf(h),
      wish: r.wish,
    });
    this.input.rumble(0.5, 90);
    f.dust = clamp(f.dust + (g.miss < this.gifts.assist * 0.38 ? 0.1 : 0.05));
    this.stamp('first');
    if (r.high > 32) this.stamp('high');
    if (n.combo >= 15) this.stamp('combo');
    if (n.stormHits >= 12) this.stamp('storm');
    if (n.ribbonHits >= 6) this.stamp('aurora');
    if (n.lit >= 80 && !n.free) this.stamp('town');
    if (r.wish) {
      this.beam.hide();
      f.dust = 1;
      n.power = n.powerNext++ % 2 ? 'magnet' : 'triple';
      n.powerT = 12;
      this.gifts.assist = ASSIST[save.settings.assist] * (n.power === 'magnet' ? 2 : 1);
      this.hud.announce(
        n.power === 'triple' ? '三連發' : '大磁鐵',
        n.power === 'triple' ? '一次投出三份，自己找煙囪' : '禮物會自己往煙囪飄',
        true,
        2200,
      );
    }
    if (r.done) this.finishStreet(r.done);
    if (n.rushing) h.encore = true;
    if (n.lit === this.homes.length) {
      this.stamp('all');
      if (!n.free && n.act < 5) {
        n.score += 5000;
        n.skip = n.act < 4;
        this.hud.pop(p, '+5000', '全鎮每一戶都送到了', 'big');
      }
    }
    if (n.hold && !n.free) {
      n.hold = false;
    }
    if (this.freshRun) {
      this.lessons.done.drop = true;
    }
  }
  encore(g, h, perfect) {
    const n = this.night,
      r = n.encore(g, { perfect: this.gifts.assist * 0.38 });
    this.hud.pop(new THREE.Vector3(h.x, h.y + 2, h.z), n.free ? '煙火' : '+' + r.pts, n.free ? '' : r.notes[0]);
    this.chase.nod = 1;
    this.world.flash(h.lot.slot, 0.9);
    this.homeAnim.push({ slot: h.lot.slot, t: 0.3 });
    this.fireworks.aim(
      { x: h.x, y: h.y + 1, z: h.z },
      this.ahead(0.8, 58, (Math.random() - 0.5) * 56, 8 + Math.random() * 12),
      0.8,
      FIREWORK[Math.floor(Math.random() * 5)],
      0.85,
    );
    this.audio.sfx('deliver', { combo: n.combo, perfect, x: this.panOf(h) });
    this.flight.dust = clamp(this.flight.dust + 0.05);
    if (n.free) h.again = 14;
  }
  /** A point in front of the sleigh `time` seconds from now, where the player will be looking. */
  ahead(time, far, side, up) {
    const f = this.flight,
      s = Math.sin(f.yaw),
      c = Math.cos(f.yaw),
      d = f.speed * time + far;
    return { x: f.pos.x + s * d + c * side, y: f.pos.y + up, z: f.pos.z - c * d + s * side };
  }
  lightHome(h, r) {
    this.chase.nod = 1;
    this.homeAnim.push({ slot: h.lot.slot, t: 0 });
    this.thanks.give(h, clamp((this.night.combo - 1) / 16), !!r?.wish);
  }
  finishStreet(s) {
    const slot = this.world.slots.street[s.id];
    this.fadeSlot(slot, 1, 0.25, 1.4);
    this.night.gifts = Math.min(this.night.cap, this.night.gifts + 8);
    this.stamp('street');
    this.slowT = save.settings.calm ? 0 : 0.8;
    const L = streets.find((q) => q.id === s.id).line;
    for (let i = 0; i < 5; i++) {
      const p = L[Math.floor(((i + 0.5) / 5) * L.length)];
      setTimeout(
        () =>
          this.fireworks.aim(
            { x: p.x, y: p.y + 4, z: p.z },
            this.ahead(1.3, 85, (i - 2) * 26, 14 + (i % 2) * 9),
            1.3,
            FIREWORK[i % 5],
            0.8,
          ),
        120 + i * 240,
      );
    }
    this.hud.announce(s.name + '全亮了', this.night.free ? '' : '+1500　補了 8 份禮物', true, 3200);
    this.audio.sfx('street');
  }
  drop(late) {
    const n = this.night,
      f = this.flight;
    if (n.act >= 0 && n.current.id === 'star' && !n.free) return this.throwStar();
    const freely = n.free || n.rushing;
    if (!freely && n.gifts <= 0) {
      this.audio.sfx('empty');
      this.hud.tip('禮物發完了。飛過橘色天燈，接住掛在下面的包裹', 'empty');
      this.tipT = 2.5;
      return;
    }
    if (!freely) n.gifts--;
    n.thrown++;
    const g = this.gifts.drop(f, { moving: true, home: late });
    f.kick = 0.35;
    this.audio.sfx('throw');
    if (n.power === 'triple') {
      const near = this.homes
        .filter((h) => n.wants(h) && h !== g.home)
        .map((h) => ({ h, d: Math.hypot(h.x - this.gifts.aim.point.x, h.z - this.gifts.aim.point.z) }))
        .filter((q) => q.d < 34)
        .sort((a, b) => a.d - b.d)
        .slice(0, 2);
      for (const { h } of near) {
        const e = this.gifts.drop(f, { extra: true });
        if (e.home) e.home.pending--;
        const y0 = e.pos.y - h.y,
          T = (e.vel.y + Math.sqrt(Math.max(1, e.vel.y ** 2 + 2 * GRAVITY * Math.max(1, y0)))) / GRAVITY;
        e.home = h;
        h.pending = (h.pending || 0) + 1;
        e.miss = 9;
        e.fix = new THREE.Vector3((h.x - e.pos.x) / T, 0, (h.z - e.pos.z) / T);
        e.wx = e.wz = 0;
        n.thrown++;
      }
    }
  }
  missed(g, wet) {
    this.night.miss();
    this.sparks.burst(g.pos.x, g.pos.y, g.pos.z, 12, 4, wet ? [0.3, 0.5, 0.8] : [0.8, 0.95, 1.2], {
      size: 0.22,
      life: 0.6,
      gravity: -9,
      up: 3,
    });
    this.audio.sfx(wet ? 'splash' : 'miss', { x: this.panOf(g.pos) });
    if (!this.night.free) {
      const p = g.pos.clone();
      p.y += 2;
      this.hud.pop(p, '落空', '', 'bad');
    }
  }
  caught(g, wagon = this.train.catch(g.pos)) {
    const w = wagon;
    if (!w || w.full) return false;
    w.full = true;
    w.load.visible = true;
    const n = this.night;
    n.hits++;
    n.combo++;
    n.comboT = n.patience;
    n.trainHits++;
    n.best = Math.max(n.best, n.combo);
    const pts = 600 * n.multiplier;
    n.score += n.free ? 0 : pts;
    this.hud.pop(
      g.pos.clone(),
      n.free ? '上車了' : '+' + pts,
      n.is('train') ? `貨車廂，今晚第 ${n.trainHits} 節` : `貨車廂 ${n.trainHits} / 3`,
      'big',
    );
    this.sparks.burst(g.pos.x, g.pos.y + 1, g.pos.z, 40, 9, [3.4, 1.9, 0.6], { size: 0.3, up: 6 });
    this.audio.sfx('train');
    this.flight.dust = clamp(this.flight.dust + 0.35);
    if (n.trainHits >= 3) this.stamp('train');
    if (n.is('train') && this.train.wagons.every((q) => q.full)) setTimeout(() => this.train.reset(), 1600);
    return true;
  }
  throwStar() {
    if (this.shot) return;
    const f = this.flight,
      d = Math.hypot(this.treeTop.x - f.pos.x, this.treeTop.z - f.pos.z);
    if (d > 95) {
      this.hud.tip('再靠近大聖誕樹一點', 'far');
      this.tipT = 1.6;
      return;
    }
    this.shot = { t: 0, from: this.star.position.clone(), dur: clamp(d / 46, 0.55, 1.7) };
    this.audio.sfx('starThrow');
  }
  starTimeout() {
    if (this.night.starPlaced || this.shot) return;
    this.shot = { t: 0, from: this.star.position.clone(), dur: 2.6, late: true };
  }
  placeStar() {
    const n = this.night;
    n.starPlaced = true;
    n.over = true;
    const early = !this.shot.late;
    if (early) {
      const left = Math.max(0, n.current.dur - n.actT);
      this.starBonus = 2000 + Math.round(left) * 50;
      n.score += this.starBonus;
    } else this.starBonus = 0;
    this.shot = null;
    this.star.position.copy(this.treeTop);
    this.star.scale.setScalar(1);
    this.state = 'finale';
    this.finaleT = 0;
    this.weather.lift();
    this.input.enabled = false;
    this.goal = null;
    this.marksOff = true;
    this.delivered = n.lit;
    const S = this.world.slots,
      at = (x, z) => Math.hypot(x, z) / 62 + 0.35;
    this.fadeSlot(S.tree, 1, 0, 0.7);
    for (const h of this.homes) if (!h.lit) this.fadeSlot(h.lot.slot, 1, at(h.x, h.z), 0.5);
    this.fadeSlot(S.shops, 1, 0.6, 0.6);
    this.fadeSlot(S.sheds, 0.75, 1.6, 1);
    for (const s of streets) {
      const m = s.line[s.line.length >> 1];
      this.fadeSlot(S.street[s.id], 1, at(m.x, m.z), 1);
    }
    this.sparks.burst(0, this.treeTop.y, 0, 160, 26, [4.5, 2.8, 1], { size: 0.5, life: 2.2, gravity: -6 });
    this.audio.scene('finale');
    this.audio.sfx('midnight');
    this.hud.announce('全鎮復電', '平安夜，午夜十二點', true, 5200);
    this.from = { p: this.cam.position.clone(), q: this.cam.quaternion.clone(), fov: this.cam.fov };
    this.show = this.program();
    this.wrap();
  }
  wrap() {
    const n = this.night;
    save.nights++;
    if (n.thrown >= 30 && n.hits / n.thrown >= 0.9) this.stamp('steady');
    this.wasBest = save.best;
    if (n.score > save.best) save.best = n.score;
    if (n.score >= GOLD) this.stamp('gold');
    save.bestHomes = Math.max(save.bestHomes, n.lit);
    save.learned = true;
    store();
  }
  stamp(id) {
    if (save.stamps[id]) return;
    save.stamps[id] = 1;
    store();
    this.newStamps.push(id);
    const s = STAMPS.find((q) => q.id === id);
    this.screens.toast(s);
    this.audio.sfx('stamp');
  }
  panOf(p) {
    const v = (this._v ??= new THREE.Vector3()).set(p.x, p.y, p.z).applyMatrix4(this.cam.matrixWorldInverse);
    return clamp(v.x / 40, -0.8, 0.8);
  }

  // ---- Teaching ----------------------------------------------------------------------------
  lesson(id) {
    const m = this.input.mode,
      key = {
        drop:
          m === 'touch'
            ? '「投禮物」'
            : m === 'pad'
              ? '<kbd>A</kbd>'
              : m === 'keys'
                ? '<kbd>空白鍵</kbd>'
                : '<kbd>左鍵</kbd>或<kbd>空白鍵</kbd>',
        boost: m === 'touch' ? '「衝刺」' : m === 'pad' ? '<kbd>RB</kbd>' : '<kbd>Shift</kbd>',
        steer:
          m === 'touch'
            ? '拇指按住左邊畫面，拖曳轉向'
            : m === 'pad'
              ? '左搖桿轉向與升降'
              : '移動滑鼠轉向，或用 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>',
      };
    const text = {
      steer: key.steer,
      drop: `準星罩住煙囪、變成金色時，按${key.drop}`,
      boost: `按住${key.boost}衝刺。貼著屋頂飛，星塵會補回來`,
      lantern: '飛過橘色天燈，接住下面的包裹',
      wish: '光柱下那戶在等禮物，時間內送到有獎勵',
      train: '橘色閃光的貨車廂也收禮物，三節投滿有郵票。靠站時最好投',
    }[id];
    if (this.lessons.done['say' + id]) return;
    this.lessons.done['say' + id] = true;
    this.hud.tip(text, id);
    this.tipT = id === 'drop' ? 1e9 : id === 'steer' ? 4.2 : 5.5;
  }
  teach(dt) {
    const L = this.lessons,
      n = this.night,
      f = this.flight;
    if (this.tipT > 0) {
      this.tipT -= dt;
      if (this.hud.tipKey === 'drop' && L.done.drop) this.tipT = 0;
      if (this.hud.tipKey === 'boost' && f.boosting) this.tipT = Math.min(this.tipT, 0.8);
      if (this.tipT <= 0) this.hud.tip(null, null);
      return;
    }
    if (this.freshRun || (n.free && !save.learned)) {
      if (!L.done.saysteer) return this.lesson('steer');
      if (!L.done.saydrop && !L.done.drop) return this.lesson('drop');
      if (n.hits >= 3 && !L.done.sayboost) return this.lesson('boost');
    }
    if (!n.free && n.gifts < 9 && !L.done.saylantern) this.lesson('lantern');
  }

  // ---- Frame -------------------------------------------------------------------------------
  frame(now, once) {
    const raw = clamp((now - this.last) / 1000 || 0.016, 0.001, 0.25);
    this.last = now;
    if (!once) requestAnimationFrame((t) => this.frame(t));
    let dt = Math.min(raw, 0.05);
    this.pace(raw);
    const t0 = performance.now();
    this.input.update(dt);
    if (this.state === 'pause') {
      this.render(0);
      return;
    }
    this.slowT = Math.max(0, (this.slowT || 0) - dt);
    this.slow = damp(this.slow, this.slowT > 0 ? 0.36 : 1, 0.07, dt);
    dt *= this.slow;
    this.time += dt;
    G.uTime.value = this.time;
    const { flight: f, world: w } = this;
    if (this.state === 'fly') this.play(dt);
    else if (this.state === 'title' || this.state === 'results') this.idle(dt);
    else if (this.state === 'prologue') this.prologue.update(dt);
    else if (this.state === 'intro') this.intro(dt);
    else if (this.state === 'finale') this.finale(dt);
    // Lights easing on and off.
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const q = this.waves[i];
      if ((q.wait -= dt) > 0) continue;
      if (q.from === null) q.from = w.levels[q.slot * 4];
      q.t += dt / q.dur;
      const k = clamp(q.t);
      let v = lerp(q.from, q.to, k);
      if (q.to < q.from && k < 1) v *= 0.55 + 0.45 * Math.sin(this.time * 70 + q.slot);
      w.level(q.slot, v);
      if (k >= 1) this.waves.splice(i, 1);
    }
    for (let i = this.homeAnim.length - 1; i >= 0; i--) {
      const q = this.homeAnim[i];
      q.t += dt / 1.15;
      const k = clamp(q.t),
        on = clamp(k * 1.5);
      w.level(q.slot, on * (k < 0.25 ? 0.7 + 0.3 * Math.sin(q.t * 90) : 1));
      w.flash(q.slot, Math.exp(-q.t * 3.4) * (1 - k) * 1.35);
      if (k >= 1) {
        w.level(q.slot, 1);
        w.flash(q.slot, 0);
        this.homeAnim.splice(i, 1);
      }
    }
    this.weather.update(dt, this.time, f.vel);
    const adrift = this.floating.material.uniforms.uA;
    adrift.value = damp(adrift.value, this.weather.evening === 'lanterns' ? 1 - this.weather.now.storm : 0, 0.7, dt);
    this.floating.visible = adrift.value > 0.01;
    this.train.update(dt, w.field, this.sparks);
    this.works.update(dt, this.time, w.field);
    // The sleigh warms a little with every mote that comes home.
    this.thanks.calm = save.settings.calm;
    this.warm = damp(this.warm || 0, 0, 0.35, dt) + this.thanks.update(dt, f.pos, w.field) * 0.09;
    this.fireworks.update(dt, w.field, (s) => this.audio.sfx('burst', { x: this.panOf(s) }));
    this.sparks.update(dt);
    this.sleigh.update(dt, f, f.clear ?? 20, this.time);
    this.people.u.uSleighAt.value.copy(f.pos);
    w.field.add(
      f.pos.x + Math.sin(f.yaw) * 2,
      f.pos.z - Math.cos(f.yaw) * 2,
      13 + (f.clear || 0) * 0.35,
      ...[0.62, 0.34, 0.13].map((v) => v * (clamp(1.5 - (f.clear || 0) / 38, 0.1, 1.2) + Math.min(1, this.warm))),
    );
    this.ribbons.field(w.field);
    this.audio.update(dt, this);
    this.stats.cpu = lerp(this.stats.cpu || 4, performance.now() - t0, 0.05);
    this.render(dt);
  }
  play(dt) {
    const { night: n, flight: f, input: I, world: w } = this;
    this.teach(dt);
    if (!n.free) this.route.record(dt, f.pos);
    f.wind.copy(this.weather.wind).multiplyScalar(this.weather.now.storm * 0.42);
    this.gifts.wind.copy(this.weather.wind).multiplyScalar(this.weather.now.storm * 2.6);
    // Aurora ribbons pull the sleigh along.
    const ribbonA = n.free
      ? 0
      : n.act >= 0 && (n.current.id === 'aurora' || (n.current.id === 'rush' && n.actT < 4))
        ? 1
        : 0;
    this.ribbons.u.uA.value = damp(this.ribbons.u.uA.value, ribbonA, 0.8, dt);
    if (!ribbonA && this.ribbons.list.length && this.ribbons.u.uA.value < 0.02) this.ribbons.clear();
    let ctl = I;
    if (ribbonA) {
      const r = this.ribbons.ride(f);
      if (r && r.left > 6) {
        if (f.ribbon <= 0) this.audio.sfx('ribbon');
        f.ribbon = 0.25;
        f.dust = clamp(f.dust + dt * 0.5);
        const want = Math.atan2(r.p.tx * r.dir, -r.p.tz * r.dir),
          turn = Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)),
          side = (r.p.x - f.pos.x) * Math.cos(f.yaw) + (r.p.z - f.pos.z) * Math.sin(f.yaw);
        const push = 1 - Math.min(1, Math.abs(I.x) * 1.3),
          lift = 1 - Math.min(1, Math.abs(I.y) * 1.3);
        ctl = {
          x: clamp(I.x + (turn * 1.6 + side * 0.05) * push, -1, 1),
          y: clamp(I.y + (r.p.y + 1 - f.pos.y) * 0.09 * lift, -1, 1),
          boost: I.boost,
          slow: I.slow,
        };
      }
    }
    f.step(dt, ctl, (kind, d) => this.bumped(kind, d));
    this.skim(dt);
    this.stunts(dt);
    const starry = !n.free && n.act >= 0 && n.current.id === 'star';
    const targets = this.gifts.targets;
    targets.length = 0;
    if (!starry)
      for (const h of this.homes)
        if (n.wants(h)) {
          const dx = h.x - f.pos.x,
            dz = h.z - f.pos.z;
          if (dx * dx + dz * dz < 32400) targets.push(h);
        }
    if (!starry)
      for (const c of this.train.wagons)
        if (!c.full && !c.target.pending && Math.hypot(c.x - f.pos.x, c.z - f.pos.z) < 150) {
          targets.push(c.target);
          if (n.hits > 4 && !n.hold && this.tipT <= 0) this.lesson('train');
        }
    const aim = this.gifts.predict(f); // A press just before or just after the lock still counts.
    if (aim.home) {
      this.lastLock = aim.home;
      this.lockAge = 0;
    } else this.lockAge = (this.lockAge ?? 9) + dt;
    if (this.waiting > 0 && !starry) {
      this.waiting -= dt;
      if (aim.home || this.waiting <= 0) {
        this.waiting = 0;
        this.drop();
      }
    }
    for (let k = I.takeDrops(); k > 0; k--) {
      if (starry || aim.home || (n.gifts <= 0 && !n.rushing)) this.drop();
      else if (this.lockAge < 0.16 && !this.lastLock.lit && !this.lastLock.pending) this.drop(this.lastLock);
      else if (aim.nearD < this.gifts.assist + f.speed * 0.17 && !(this.waiting > 0)) this.waiting = 0.2;
      else this.drop();
    }
    const fresh = this.marks.update(dt, aim, !starry && f.safe < 1, this.gifts.assist);
    if (fresh) this.audio.sfx('lock');
    if (this.marks.sweet) this.audio.sfx('sweet');
    this.marks.uShow.value = damp(this.marks.uShow.value, starry ? 0 : 1, 0.4, dt);
    this.gifts.update(dt, {
      deliver: (g) => this.deliver(g),
      miss: (g, wet) => this.missed(g, wet),
      catch: (g) => this.caught(g),
    });
    this.lanterns.update(
      dt,
      this.time,
      f,
      w.heights,
      w.field,
      (p) => {
        const plus = n.is('lanterns') ? 10 : 6;
        n.gifts = Math.min(n.cap, n.gifts + plus);
        f.dust = clamp(f.dust + 0.2);
        this.sparks.burst(p.x, p.y, p.z, 30, 8, [3.6, 1.5, 0.4], { size: 0.3 });
        this.audio.sfx('lantern');
        if (!n.free) this.hud.pop(p.clone(), '+' + plus, '份禮物');
      },
      this.cam,
    );
    n.update(dt, this.hooks());
    this.works.minutes = n.minutes;
    this.goal = null;
    if (n.wish) {
      const h = n.wish.home;
      (this._g ??= { pos: new THREE.Vector3(), text: '' }).pos.set(h.x, h.y + 3, h.z);
      this._g.text = '願望 ' + Math.ceil(n.wish.left) + ' 秒';
      this.goal = this._g;
      this.beam.show(h.x, h.y - 2, h.z, 2.6, 90, 0.75 * (n.wish.left < 6 ? 0.6 + 0.4 * Math.sin(this.time * 12) : 1));
      w.field.add(h.x, h.z, 20, 0.8, 0.45, 0.16);
      if (h.lit) {
        n.wish = null;
        this.beam.hide();
      }
    } else if (!starry) {
      this.beam.hide();
      this.guide();
    }
    if (n.free) for (const h of this.homes) if (h.again > 0 && (h.again -= dt) <= 0) h.encore = true;
    if (starry) this.carryStar(dt);
    if (n.over && this.state === 'fly' && !this.shot) this.starTimeout();
    this.trail(dt);
    this.chase.calm = save.settings.calm;
    this.chase.update(dt, f, this.cam.aspect, this.time);
    this.hud.update(dt, {
      night: n,
      flight: f,
      camera: this.cam,
      input: I,
      goal: this.goal,
      lanterns: this.lanterns.list,
      train: this.train.cars,
      time: this.time,
    });
  }
  /** Out in the woods, or with only a few dark chimneys left, point to the nearest one. */
  guide() {
    const f = this.flight,
      n = this.night;
    let best = null,
      bd = 1e9;
    for (const h of this.homes)
      if (n.wants(h)) {
        const d = Math.hypot(h.x - f.pos.x, h.z - f.pos.z);
        if (d < bd) {
          bd = d;
          best = h;
        }
      }
    if (!best || bd < (this.guiding ? 60 : 125) || n.hold) {
      this.guiding = false;
      return;
    }
    this.guiding = true;
    (this._g ??= { pos: new THREE.Vector3(), text: '' }).pos.set(best.x, best.y + 3, best.z);
    this._g.text = `最近的煙囪 ${Math.round(bd / 10) * 10} 公尺`;
    this.goal = this._g;
  }
  carryStar(dt) {
    const f = this.flight,
      s = this.star,
      T = this.treeTop;
    (this._g ??= { pos: new THREE.Vector3(), text: '' }).pos.copy(T);
    this.beam.show(0, T.y - 1, 0, 3.4, 110, 0.6);
    if (!this.shot) {
      const d = Math.hypot(T.x - f.pos.x, T.z - f.pos.z);
      this._g.text = d < 95 ? '現在投出星星' : '大聖誕樹 ' + Math.round(d / 10) * 10 + ' 公尺';
      this.goal = this._g;
      const v = (this._sv ??= new THREE.Vector3());
      v.set(0, 3.15, 0.9).applyMatrix4(this.sleigh.root.matrixWorld);
      s.position.lerp(v, 1 - Math.exp(-dt / 0.05));
      s.rotation.y = -f.yaw + Math.sin(this.time * 2) * 0.4;
      this.world.field.add(f.pos.x, f.pos.z, 34, 1, 0.68, 0.3);
      if (d < 95 && !this.lessons.done.star) {
        this.lessons.done.star = true;
      }
    } else {
      const q = this.shot;
      q.t += dt / q.dur;
      const k = clamp(q.t),
        e = k * k * (3 - 2 * k);
      s.position.lerpVectors(q.from, T, e);
      s.position.y += Math.sin(k * Math.PI) * 9;
      s.rotation.y += dt * 9;
      s.scale.setScalar(lerp(0.48, 1, k));
      this.sparks.emit(s.position.x, s.position.y, s.position.z, 0, 0, 0, 3, 1.8, 0.6, 0.4, 0.8, -3, 1);
      this.world.field.add(s.position.x, s.position.z, 34, 1, 0.68, 0.3);
      if (k >= 1) this.placeStar();
    }
  }
  bumped(kind, d) {
    const n = this.night,
      f = this.flight;
    if (kind === 'crash') {
      this.chase.shake = 1.5;
      n.combo = 0;
      const lost = n.free ? 0 : Math.min(n.gifts, 2);
      n.gifts -= lost;
      this.audio.sfx('crash');
      this.input.rumble(1, 220);
      this.sparks.burst(f.pos.x, f.pos.y, f.pos.z, 46, 9, [0.9, 1.05, 1.3], {
        size: 0.35,
        life: 0.9,
        gravity: -8,
        up: 4,
      });
      this.hud.pop(f.pos.clone(), '撞上了', lost ? `掉了 ${lost} 份禮物` : '', 'bad');
    } else {
      this.chase.shake = 0.5;
      this.audio.sfx(kind);
      this.input.rumble(0.4, 80);
      this.sparks.burst(f.pos.x, f.pos.y - 1, f.pos.z, 20, 6, [0.8, 0.95, 1.2], {
        size: 0.28,
        life: 0.7,
        gravity: -8,
        up: 3,
      });
    }
  }
  skim(dt) {
    const f = this.flight,
      w = this.world.heights,
      h = w.solid(f.pos.x, f.pos.z),
      g = w.read(w.land, f.pos.x, f.pos.z),
      over = f.pos.y - h;
    const near = f.safe <= 0 && ((h - g > 3 && over < 4.6) || (w.trees(f.pos.x, f.pos.z) > f.pos.y - 4 && over < 20));
    this.skimming = damp(this.skimming || 0, near ? 1 : 0, near ? 0.05 : 0.25, dt);
    if (near) {
      f.dust = clamp(f.dust + dt * 0.42);
      if (this.night.combo) this.night.comboT = Math.min(this.night.patience, this.night.comboT + dt * 0.7);
      if (Math.random() < dt * 40)
        this.sparks.emit(
          f.pos.x + Math.random() * 3 - 1.5,
          f.pos.y - 1,
          f.pos.z + Math.random() * 3 - 1.5,
          f.vel.x * 0.4,
          1.5,
          f.vel.z * 0.4,
          0.9,
          1.3,
          2.0,
          0.16,
          0.6,
          -2,
          1,
        );
    }
  }
  stunts(dt) {
    const f = this.flight,
      c = places.clock,
      w = places.pond;
    this.iceT =
      Math.hypot(f.pos.x - w.x, f.pos.z - w.z) < w.r - 3 && f.pos.y < pondY() + 4.5 ? (this.iceT || 0) + dt : 0;
    if (this.iceT > 0.55 && !this.iced) {
      this.iced = true;
      this.trick('冰上留痕', 400);
      this.stamp('ice');
    }
    if (!this.iceT) this.iced = false;
    // Low along a street, under the eaves. It pays more the longer it lasts; a short hop over a lamp is forgiven.
    const h = this.world.heights,
      low =
        f.pos.y - h.read(h.land, f.pos.x, f.pos.z) < 9 &&
        streets.some((s) => nearest(s.line, f.pos.x, f.pos.z).d < 7.5);
    if (low) {
      this.lowT = (this.lowT || 0) + dt;
      this.lowGap = 0;
      if (this.lowT > 2.5) {
        this.lowT = 0;
        this.lowRun = Math.min(4, (this.lowRun || 0) + 1);
        this.trick('沿街低飛', this.lowRun * 50);
        if (this.lowRun > 1) this.stamp('low');
      }
    } else if ((this.lowGap = (this.lowGap || 0) + dt) > 0.6) this.lowT = this.lowRun = 0;
    const inside =
      Math.abs(f.pos.x - c.x) < 4.2 &&
      Math.abs(f.pos.z - c.z) < 4.2 &&
      f.pos.y > plazaY + 22 &&
      f.pos.y < plazaY + 31.5;
    if (inside && !this.inBell) {
      this.trick('鐘聲底下', 800);
      this.stamp('belfry');
      this.audio.sfx('bell');
    }
    this.inBell = inside;
    let under = false;
    for (const s of this.world.solids) {
      if (s.kind !== 'deck') continue;
      const dx = s.b.x - s.a.x,
        dz = s.b.z - s.a.z,
        l = dx * dx + dz * dz,
        t = ((f.pos.x - s.a.x) * dx + (f.pos.z - s.a.z) * dz) / l;
      if (t < 0 || t > 1) continue;
      if (Math.hypot(f.pos.x - s.a.x - dx * t, f.pos.z - s.a.z - dz * t) < 2.4 && f.pos.y < s.y0) {
        under = true;
        break;
      }
    }
    if (under && !this.under) {
      this.trick('橋下過', 250);
      this.stamp('arch');
    }
    this.under = under;
  }
  trick(name, pts) {
    const n = this.night;
    if (n.free) return void this.hud.pop(this.flight.pos.clone(), name, '');
    const v = pts * n.multiplier;
    n.score += v;
    n.comboT = n.combo ? n.patience : 0;
    this.flight.dust = clamp(this.flight.dust + 0.35);
    this.hud.pop(this.flight.pos.clone(), '+' + v, name);
    this.audio.sfx('trick');
  }
  /** Stardust off both runners, laid along the path flown since the last frame so the line never breaks. */
  trail(dt) {
    const f = this.flight,
      q = this.sleigh.root.matrixWorld,
      v = (this._tv ??= new THREE.Vector3()),
      was = (this._tw ??= [new THREE.Vector3(), new THREE.Vector3()]),
      hot = f.boosting,
      aur = f.ribbon > 0,
      c = aur ? [0.5, 2.8, 1.5] : hot ? [3, 1.6, 0.55] : [0.8, 1, 1.5],
      push = hot || aur ? 0.3 : 0.12;
    this.trailT = Math.min(12, (this.trailT || 0) + dt * (aur ? 200 : hot ? 190 : 34));
    const n = Math.floor(this.trailT);
    this.trailT -= n;
    for (let side = 0; side < 2; side++) {
      const w = was[side];
      v.set(side ? 0.74 : -0.74, 0.02, 1.8).applyMatrix4(q);
      if (w.distanceToSquared(v) > 100) w.copy(v);
      for (let i = side; i < n; i += 2) {
        const k = (i + Math.random()) / n,
          big = Math.random() < 0.22;
        this.sparks.emit(
          w.x + (v.x - w.x) * k,
          w.y + (v.y - w.y) * k,
          w.z + (v.z - w.z) * k,
          f.vel.x * push + Math.random() - 0.5,
          Math.random() * 1.4 - 0.5,
          f.vel.z * push + Math.random() - 0.5,
          c[0],
          c[1],
          c[2],
          big ? 0.24 : 0.13,
          (hot || aur ? 0.9 : 0.75) * (0.6 + Math.random() * 0.8),
          -1.4,
          2.4,
        );
      }
      w.copy(v);
    }
  }
  /** Title and results: the sleigh circles on its own while the camera drifts. */
  idle(dt) {
    const f = this.flight,
      t = this.time * 0.085 + 2.1;
    f.pos.set(Math.sin(t) * 105, 50 + Math.sin(t * 2.3) * 5, Math.cos(t) * 92 + 6);
    f.yaw = Math.atan2(Math.cos(t) * 105, Math.sin(t) * 92);
    f.vel.set(Math.cos(t) * 9, 0, -Math.sin(t) * 9);
    f.speed = 20;
    f.yawRate = -0.2;
    f.roll = 0.16;
    f.pitch = 0;
    f.pitchRate = 0;
    f.travel = f.yaw;
    f.clear = 25;
    if (this.state === 'title') {
      this.lift = 0;
      this.titleT += dt;
      this.screens.light(this.titleT);
      this.orbit(dt, this.time * 0.022 + 0.32, 0);
    } else {
      this.finaleT += dt;
      this.route.update(dt, this.world, (i) => this.audio.sfx('stitch', { i }));
      // On a tall screen the words fill the lower half, so the town moves up above them.
      this.lift = damp(this.lift || 0, this.cam.aspect < 0.9 ? -44 : 16, 0.7, dt);
      if (Math.random() < dt * 0.4) this.rocket();
      this.orbit(dt, this.time * 0.03, 1);
    }
  }
  orbit(dt, a, mode) {
    const tall = this.cam.aspect < 0.9,
      R = mode ? 150 : 128,
      sway = Math.sin(a) * 0.55,
      x = Math.sin(sway + 0.18) * R,
      z = Math.cos(sway + 0.18) * R + 14,
      y = (mode ? 66 : 47) + Math.sin(a * 1.7) * 5;
    const p = (this._op ??= new THREE.Vector3()),
      l = (this._ol ??= new THREE.Vector3());
    p.set(x, y, z);
    const side = tall ? 0 : mode ? -34 : -30;
    l.set(Math.cos(sway) * side, (tall ? (mode ? 2 : 22) : 25) + (this.lift || 0), -30 - Math.sin(sway) * side * -1);
    this.cam.position.copy(p);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(l);
    const fov = tall ? 66 : 50;
    if (this.cam.fov !== fov) {
      this.cam.fov = fov;
      this.cam.updateProjectionMatrix();
    }
  }
  intro(dt) {
    this.introT += dt;
    const f = this.flight,
      k = clamp(this.introT / this.introLen);
    f.step(dt, { x: 0, y: 0, boost: false, slow: true }, () => {});
    const [x, y, z, yaw] = this.start,
      gone = this.introT * 9;
    f.pos.set(x + Math.sin(yaw) * gone, y, z - Math.cos(yaw) * gone);
    f.yaw = f.travel = yaw;
    this.chase.update(dt, f, this.cam.aspect, this.time);
    const e = smooth(0.12, 1, k),
      to = (this._to ??= { p: new THREE.Vector3(), q: new THREE.Quaternion() });
    to.p.copy(this.cam.position);
    to.q.copy(this.cam.quaternion);
    this.cam.position.lerpVectors(this.from.p, to.p, e);
    this.cam.quaternion.slerpQuaternions(this.from.q, to.q, e);
    this.cam.fov = lerp(this.from.fov, this.cam.fov, e);
    this.cam.updateProjectionMatrix();
    this.works.minutes = 21 * 60;
    if (k >= 1) this.takeOff();
  }
  finale(dt) {
    this.finaleT += dt;
    const f = this.flight;
    this.salute();
    // Look up for the display, then back down to the town for the results.
    this.lift = 40 * smooth(0.6, 3, this.finaleT);
    f.step(dt, { x: 0.35, y: 0.15, boost: false, slow: false }, () => {});
    this.works.minutes = 24 * 60;
    const e = smooth(0, 3.4, this.finaleT);
    this.orbit(dt, this.time * 0.03, 1);
    const p = (this._fp ??= new THREE.Vector3()),
      q = (this._fq ??= new THREE.Quaternion());
    p.copy(this.cam.position);
    q.copy(this.cam.quaternion);
    this.cam.position.lerpVectors(this.from.p, p, e);
    this.cam.quaternion.slerpQuaternions(this.from.q, q, e);
    this.cam.fov = lerp(this.from.fov, this.cam.fov, e);
    this.cam.updateProjectionMatrix();
    this.marks.uShow.value = 0;
    this.marks.update(dt, null, false, 1);
    this.marks.ring.visible = this.marks.arc.visible = false;
    if (this.finaleT > 2) this.hud.root.classList.add('quiet');
    if (this.finaleT > 8.2) {
      this.state = 'results';
      this.hud.show(false);
      this.hud.root.classList.remove('quiet');
      this.weather.go('title');
      this.lanterns.hide();
      this.beam.hide();
      this.screens.results();
      this.route.play();
    }
  }
  /**
   * The closing display. Rockets leave real chimneys in the order the light reaches them, then three gold willows
   * open together above the tree once the camera has pulled back.
   */
  program() {
    const list = [],
      ring = this.homes
        .map((h) => ({ h, d: Math.hypot(h.x, h.z) }))
        .sort((a, b) => a.d - b.d)
        .filter((_, i) => i % 7 === 3);
    ring.forEach(({ h, d }, i) =>
      list.push({
        at: 0.5 + d / 62,
        from: h,
        to: { x: h.x * 1.05, y: h.y + 44 + (i % 4) * 13, z: h.z * 1.05 - 20 },
        color: FIREWORK[i % 5],
        size: 1.25 + (i % 4) * 0.16,
      }),
    );
    for (const [x, y, z, at, size] of [
      [-74, 98, -70, 4.3, 1.9],
      [66, 104, -80, 4.5, 1.9],
      [-6, 126, -90, 5.0, 2.6],
    ])
      list.push({
        at,
        from: { x: x * 0.4, y: 12, z: z * 0.4 },
        to: { x, y, z },
        color: FIREWORK[1],
        size,
        kind: 'willow',
      });
    return list.sort((a, b) => a.at - b.at);
  }
  salute() {
    while (this.show?.length && this.show[0].at < this.finaleT) {
      const s = this.show.shift();
      this.fireworks.aim(s.from, s.to, 1.25, s.color, s.size, s.kind);
    }
  }
  rocket() {
    const a = Math.random() * TAU,
      r = 60 + Math.random() * 130;
    this.fireworks.launch(
      Math.sin(a) * r,
      22,
      Math.cos(a) * r - 60,
      58 + Math.random() * 26,
      FIREWORK[Math.floor(Math.random() * 5)],
      1.3 + Math.random() * 0.5,
    );
  }
  render(dt) {
    const w = this.world,
      u = this.post.final.uniforms;
    renderer.info.reset();
    this.fade = damp(this.fade || 0, 0, 0.5, dt || 0.016);
    u.uFade.value = this.fade < 0.004 ? 0 : this.fade;
    u.uTime.value = this.time;
    u.uRush.value = damp(
      u.uRush.value,
      this.state === 'fly' && !save.settings.calm && this.flight.boosting ? 1 : 0,
      0.2,
      dt,
    );
    u.uFrost.value = damp(u.uFrost.value, this.weather.now.storm * (this.state === 'fly' ? 0.8 : 0), 1, dt);
    u.uWarm.value = damp(
      u.uWarm.value,
      this.state === 'results' || this.state === 'finale' || this.state === 'title' ? 0.6 : 0,
      1.5,
      dt,
    );
    view.uPx.value = this.ph / 2 / Math.tan((this.cam.fov * Math.PI) / 360);
    if (this.cine) {
      const c = this.cine,
        P = c.rel ? (v) => this.sleigh.root.localToWorld(new THREE.Vector3(...v)) : (v) => new THREE.Vector3(...v);
      this.cam.position.copy(P(c.at));
      this.cam.up.set(0, 1, 0);
      this.cam.lookAt(P(c.to));
      this.cam.fov = this.cine.fov || 50;
      this.cam.updateProjectionMatrix();
      view.uPx.value = this.ph / 2 / Math.tan((this.cam.fov * Math.PI) / 360);
    }
    this.cam.updateMatrixWorld();
    w.update(this.cam);
    this.tick = (this.tick || 0) + 1;
    if (this.level > 0 || this.tick % 2) w.field.render();
    else w.field.list.length = 0;
    this.sky.update(this.cam);
    renderer.setRenderTarget(this.post.target);
    renderer.setClearColor(0x0a1330, 1);
    renderer.clear();
    renderer.render(w.scene, this.cam);
    this.post.finish();
    this.stats.calls = renderer.info.render.calls;
    this.stats.tris = renderer.info.render.triangles;
  }
  /** Adaptive resolution. Slow for a second and a half: step down. Steady for a while: try one step up, and wait longer each time that fails. */
  pace(raw) {
    if (!this.ready || document.hidden) return;
    const s = this.stats,
      STEPS = [1, 0.87, 0.76, 0.66, 0.57, 0.5];
    s.ms = lerp(s.ms, Math.min(raw * 1000, 60), Math.min(0.15, 1 - Math.exp(-raw / 0.4)));
    s.hold = (s.hold || 0) + raw;
    s.late = s.ms > 19.6 ? (s.late || 0) + raw : 0;
    if (save.settings.quality !== 'auto') return;
    s.wait ??= 12;
    const i = Math.max(0, STEPS.indexOf(this.scale));
    if (s.late > 1.1) {
      if (s.tried && s.hold < 8) s.wait = Math.min(240, s.wait * 2.5);
      if (i < STEPS.length - 1) this.scale = STEPS[Math.min(STEPS.length - 1, i + (s.ms > 30 ? 3 : s.ms > 24 ? 2 : 1))];
      else if (this.level > 0) {
        // Fewer pixels were not enough, so cut anti-aliasing, snowfall and reflections too.
        this.eased++;
        this.scale = 0.66;
      } else return;
      s.tried = false;
      s.hold = s.late = 0;
      s.ms = 17;
      this.resize();
    } else if (s.ms < 18.4 && i > 0 && s.hold > s.wait) {
      this.scale = STEPS[i - 1];
      s.tried = true;
      s.hold = 0;
      this.resize();
    }
  }
}
const game = new Game();
window.lamplight = game;
game.boot().catch((e) => {
  console.error(e);
  $('loading').hidden = true;
  $('fault').hidden = false;
});
