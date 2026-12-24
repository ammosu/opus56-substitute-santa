// Weather presets and the slow blend between them.
import * as THREE from '../../vendor/three.module.min.js';
import { G } from './shaders.js';
import { damp, lerp } from '../util/math.js';

const base = {
  fog: [0.00036, 0.0036],
  storm: 0,
  cloud: 0.35,
  aurora: 0,
  snow: 0.35,
  moon: 1,
  wind: 1.2,
  stars: 1,
  fall: 2.2,
};
export const SKIES = {
  title: { ...base, aurora: 0.42, snow: 0.45, cloud: 0.22 },
  dusk: { ...base, snow: 0.3 },
  wish: { ...base, snow: 0.55, cloud: 0.5, aurora: 0.1 },
  storm: { ...base, fog: [0.0022, 0.0105], storm: 1, cloud: 1, snow: 1, moon: 0.5, wind: 10, stars: 0.1, fall: 5.5 },
  aurora: { ...base, fog: [0.0003, 0.0026], cloud: 0.06, aurora: 1, snow: 0.16, moon: 0.9 },
  rush: { ...base, cloud: 0.12, aurora: 0.62, snow: 0.4 },
  star: { ...base, cloud: 0.1, aurora: 0.8, snow: 0.45 },
};
/** Each kind of evening has its own moon, air and colour, laid over whatever the weather is doing. */
const EVENING = {
  sun: [-0.72, 0.56, -0.5],
  moon: 1,
  disc: 1,
  haze: 1,
  snow: 1,
  cloud: 1,
  stars: 1,
  aurora: 0,
  zenith: [1, 1, 1],
  air: [1, 1, 1],
};
export const EVENINGS = {
  clear: EVENING,
  lanterns: { ...EVENING, sun: [0.6, 0.6, 0.45], moon: 0.92, zenith: [1.35, 0.95, 1.12], air: [1.5, 1, 1.08] },
  fog: { ...EVENING, haze: 5 },
  train: { ...EVENING, sun: [0.8, 0.5, -0.35], moon: 0.66, snow: 2.6, cloud: 2.4, stars: 0.3, haze: 1.7 },
  moon: {
    ...EVENING,
    sun: [-0.36, 0.4, -0.84],
    moon: 1.75,
    disc: 2.1,
    snow: 0.25,
    cloud: 0.35,
    stars: 0.75,
    haze: 0.8,
  },
  light: {
    ...EVENING,
    sun: [0.72, 0.42, -0.55],
    snow: 0.5,
    cloud: 0.4,
    stars: 1.5,
    aurora: 0.3,
    zenith: [0.72, 1.08, 1.02],
  },
};
const MOON = new THREE.Vector3(0.235, 0.35, 0.6),
  ZEN = new THREE.Vector3(0.0165, 0.034, 0.088),
  FOG = new THREE.Vector3(0.02, 0.04, 0.092),
  GRD = new THREE.Vector3(0.011, 0.017, 0.04),
  HOR = new THREE.Vector3(0.034, 0.062, 0.128);
export class Weather {
  constructor(sky, snow, post) {
    this.sky = sky;
    this.snow = snow;
    this.post = post;
    this.now = structuredClone(SKIES.title);
    this.to = SKIES.title;
    this.name = 'title';
    this.v = new THREE.Vector3();
    this.wind = new THREE.Vector3();
    this.drift = new THREE.Vector3();
    this.angle = 0.6;
    this.quality = 1;
    this.eve = structuredClone(EVENING);
    this.eveTo = EVENING;
    this.evening = 'clear';
    this.veil = 1; // 0 while the moon is behind a cloud, which is when it may move
    this.moved = null; // called after the moon has moved
  }
  /** Lasting character of the evening. */
  tonight(id, instant = false) {
    this.evening = EVENINGS[id] ? id : 'clear';
    this.eveTo = EVENINGS[this.evening];
    if (!instant) return;
    this.eve = structuredClone(this.eveTo);
    this.moonTo(this.eve.sun);
  }
  /** The fog draws back, for the closing display. */
  lift() {
    this.eveTo = { ...this.eveTo, haze: Math.min(1, this.eveTo.haze), cloud: 1 };
  }
  moonTo(dir) {
    G.uSun.value.set(...dir).normalize();
    this.moved?.();
  }
  go(name, instant = false) {
    this.name = name;
    this.to = SKIES[name];
    if (instant) this.now = structuredClone(this.to);
  }
  update(dt, time, vel) {
    const n = this.now,
      t = this.to,
      k = 2.6;
    for (const key in t)
      if (key === 'fog') {
        n.fog[0] = damp(n.fog[0], t.fog[0], k, dt);
        n.fog[1] = damp(n.fog[1], t.fog[1], k, dt);
      } else n[key] = damp(n[key], t[key], k, dt);
    const e = this.eve,
      goal = this.eveTo,
      away = goal.sun.some((v, i) => v !== e.sun[i]);
    for (const key in e)
      if (key === 'zenith' || key === 'air')
        for (let i = 0; i < 3; i++) e[key][i] = damp(e[key][i], goal[key][i], 1.5, dt);
      else if (key !== 'sun') e[key] = damp(e[key], goal[key], 1.5, dt);
    this.veil = damp(this.veil, away ? 0 : 1, away ? 0.13 : 0.9, dt);
    if (away && this.veil < 0.03) {
      e.sun = [...goal.sun];
      this.moonTo(e.sun);
    }
    const calm = 1 - n.storm, // a blizzard looks the same on any evening
      cloud = Math.min(0.9, n.cloud * lerp(1, e.cloud, calm)),
      aurora = Math.max(n.aurora, e.aurora * calm);
    this.sky.u.uMoonSize.value = 0.03 * e.disc;
    this.sky.u.uVeil.value = this.veil;
    G.uFog.value.set(
      n.fog[0] * e.haze,
      Math.min(n.fog[1] * e.haze, Math.max(n.fog[1], 0.0165)),
      0.036 - Math.max(0, e.haze - 1) * 0.0035,
      n.storm,
    );
    G.uMoon.value.copy(MOON).multiplyScalar(this.veil * e.moon * n.moon * (1 - 0.12 * cloud));
    G.uZenith.value
      .copy(ZEN)
      .multiply(this.v.set(...e.zenith))
      .multiplyScalar(1 + n.storm * 0.25);
    G.uFogCol.value
      .copy(FOG)
      .multiply(this.v.set(...e.air))
      .multiplyScalar(1 + n.storm * 0.5);
    G.uGround.value.copy(GRD).multiply(this.v.set(...e.zenith));
    G.uHorizon.value.copy(HOR).multiply(this.v.set(...e.air));
    const breathe = 0.86 + 0.14 * Math.sin(time * 0.5) * Math.sin(time * 0.31 + 1);
    G.uAurora.value.set(0.004, 0.058, 0.034).multiplyScalar(aurora * breathe);
    this.sky.u.uAur.value = aurora * breathe;
    this.sky.u.uCloud.value = cloud;
    this.sky.u.uStars.value = n.stars * e.stars;
    this.post.final.uniforms.uStorm.value = n.storm;
    const gust = 0.72 + 0.28 * Math.sin(time * 0.7) + 0.18 * Math.sin(time * 1.9 + 2);
    this.angle += dt * 0.025 * n.storm;
    this.wind.set(Math.cos(this.angle), 0, Math.sin(this.angle)).multiplyScalar(n.wind * gust);
    const u = this.snow.material.uniforms;
    u.uAmount.value = Math.min(1, n.snow * lerp(e.snow, 1, n.storm)) * this.quality;
    this.drift.x += this.wind.x * dt * 1.25;
    this.drift.z += this.wind.z * dt * 1.25;
    this.drift.y -= n.fall * dt;
    u.uDrift.value.copy(this.drift);
    u.uVel.value.copy(vel).sub(this.wind);
    u.uVel.value.y += n.fall;
  }
}
