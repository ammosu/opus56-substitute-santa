// Tonight's flight, remembered as a line and drawn as a golden thread over the town on the results screen.
import * as THREE from '../../vendor/three.module.min.js';
import { G, common } from '../render/shaders.js';
import { ADD, view, fogOnly } from '../render/particles.js';
import { clamp } from '../util/math.js';

const MAX = 2600, // samples kept
  EVERY = 0.17, // seconds between samples
  DRAW = 15; // seconds to draw the whole night

export class Route {
  constructor(scene) {
    this.at = new Float32Array(MAX * 3);
    this.n = 0;
    this.t = 0;
    this.stops = [];
    this.pulses = [];
    const g = new THREE.BufferGeometry(),
      index = new Uint32Array((MAX - 1) * 6);
    for (let i = 0; i < MAX - 1; i++) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3], i * 6);
    this.a = {
      position: new THREE.BufferAttribute(new Float32Array(MAX * 6), 3),
      aNext: new THREE.BufferAttribute(new Float32Array(MAX * 6), 3),
      aInfo: new THREE.BufferAttribute(new Float32Array(MAX * 4), 2),
    };
    for (const k in this.a) g.setAttribute(k, this.a[k]);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    this.u = { ...G, ...view, uHead: { value: 0 }, uDrawn: { value: 0 } };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        defines: { SOFT: '1.' },
        ...ADD,
        side: THREE.DoubleSide,
        // The thread keeps a steady width on screen; its colour is hottest just behind the point being drawn.
        vertexShader: `attribute vec3 aNext; attribute vec2 aInfo; uniform float uPx,uHead,uDrawn; varying float vSide,vK; ${common}${fogOnly}
void main(){
  vec4 a=viewMatrix*vec4(position,1.), b=viewMatrix*vec4(aNext,1.); a.z=min(a.z,-1.); b.z=min(b.z,-1.);
  vec2 d=normalize(a.xy/a.z-b.xy/b.z+vec2(1e-6,0.));
  float px=.55*uPx/-a.z, w=clamp(px,2.6,9.);
  a.xy+=vec2(-d.y,d.x)*aInfo.x*w*-a.z/uPx;
  gl_Position=projectionMatrix*a;
  float age=uHead-aInfo.y; vSide=aInfo.x;
  // A long night crosses itself many times, so only the stretch just flown is bright; the rest is a trace.
  vK=((aInfo.y<uDrawn?.11:0.)+(age<0.?0.:2.6*exp(-age*.05)+3.*exp(-age*.5)))*clearAir(position)*smoothstep(25.,120.,-a.z);
}`,
        fragmentShader: `varying float vSide,vK; void main(){ float e=1.-abs(vSide); gl_FragColor=vec4(vec3(1.9,1.02,.34)*vK*(e*e*.8+smoothstep(.55,.95,e)),0.); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  clear() {
    this.n = this.t = 0;
    this.stops.length = this.pulses.length = 0;
    this.mesh.visible = false;
  }
  record(dt, pos) {
    this.t += dt;
    if (this.n >= MAX || this.t < this.n * EVERY) return;
    pos.toArray(this.at, this.n++ * 3);
  }
  /** Remember that a house was served now. */
  stop(slot) {
    this.stops.push({ t: this.t, slot });
  }
  play() {
    const { position: p, aNext: q, aInfo: f } = this.a,
      at = this.at,
      n = this.n;
    if (n < 8) return;
    for (let i = 0; i < n; i++) {
      const j = Math.min(n - 1, i + 1) * 3,
        h = i === n - 1 ? 3 : 0; // the last sample repeats the direction before it
      for (let s = 0; s < 2; s++) {
        p.setXYZ(i * 2 + s, at[i * 3], at[i * 3 + 1], at[i * 3 + 2]);
        q.setXYZ(
          i * 2 + s,
          h ? 2 * at[j] - at[j - 3] : at[j],
          h ? 2 * at[j + 1] - at[j - 2] : at[j + 1],
          h ? 2 * at[j + 2] - at[j - 1] : at[j + 2],
        );
        f.setXY(i * 2 + s, s ? 1 : -1, i * EVERY);
      }
    }
    for (const k in this.a) this.a[k].needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, (n - 1) * 6);
    this.u.uHead.value = this.u.uDrawn.value = 0;
    this.next = this.laps = 0;
    this.mesh.visible = true;
  }
  /** `ring` is called for each house as the thread reaches it. */
  update(dt, world, ring) {
    if (!this.mesh.visible) return;
    const u = this.u,
      pace = clamp(this.t / DRAW, 6, 24);
    u.uHead.value += dt * pace;
    u.uDrawn.value = Math.max(u.uDrawn.value, u.uHead.value);
    // Once the last bright stretch has burnt out, fly it again.
    if (u.uHead.value > this.t + 80) {
      u.uHead.value = 0;
      this.next = 0;
      this.laps++;
    }
    while (this.next < this.stops.length && this.stops[this.next].t < this.u.uHead.value) {
      const s = this.stops[this.next++];
      this.pulses.push({ slot: s.slot, k: 1 });
      if (!this.laps) ring(this.next);
    }
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const q = this.pulses[i];
      q.k = Math.max(0, q.k - dt * 1.5);
      world.flash(q.slot, q.k * 0.8);
      if (!q.k) this.pulses.splice(i, 1);
    }
  }
}
