// Sparkling bulbs, lamp halos, chimney smoke and falling snow. All motion runs on the GPU.
import * as THREE from '../../vendor/three.module.min.js';
import { G, common } from './shaders.js';
import { rng } from '../util/math.js';

export const ADD = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
};
const OVER = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
};
export const view = { uPx: { value: 900 } }; // pixels per radian, for size clamps
export const fogOnly = `float clearAir(vec3 wp){ vec3 d=wp-cameraPosition; float dist=length(d), k=uFog.z, dy=d.y*k; float th=abs(dy)<1e-3?1.:(1.-exp(-dy))/dy; return exp(-(uFog.x*dist+uFog.y*exp(-max(cameraPosition.y,-5.)*k)*th*dist)); }`;
const quadGeo = () => {
  const q = new THREE.PlaneGeometry(2, 2),
    g = new THREE.InstancedBufferGeometry();
  g.index = q.index;
  g.setAttribute('position', q.attributes.position);
  return g;
};

export function makeBulbs(list) {
  const n = list.length,
    p = new Float32Array(n * 3),
    c = new Float32Array(n * 3),
    e = new Float32Array(n * 3);
  list.forEach((b, i) => {
    p.set(b.p, i * 3);
    c.set(b.color, i * 3);
    e.set([b.slot, b.phase, b.size], i * 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aBulb', new THREE.BufferAttribute(e, 3));
  g.computeBoundingSphere();
  const m = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...G, ...view },
      defines: { SOFT: '1.' },
      ...ADD,
      vertexShader: `attribute vec3 aCol,aBulb; uniform float uPx; varying vec3 vC; ${common}${fogOnly}
void main(){ vec4 s=texelFetch(uSlots,ivec2(int(aBulb.x+.5),0),0); float on=smoothstep(aBulb.y*.72,aBulb.y*.72+.16,s.r); vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; float px=2.*aBulb.z*uPx/max(.5,-v.z); float size=max(px,2.2); float keep=min(1.,px/size); float tw=.82+.18*sin(uTime*2.2+position.x*3.+position.z*5.+aBulb.y*20.); vC=aCol*(on*tw+s.g*1.5*on)*keep*keep*mix(7.,3.2,smoothstep(3.,16.,px))*clearAir(position); gl_PointSize=min(size*1.5,70.); if(on<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.0,d); a*=a; gl_FragColor=vec4(vC*(a+.8*smoothstep(.45,.2,d)),0.); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 8;
  return m;
}
export function makeHalos(list) {
  const g = quadGeo(),
    n = list.length,
    p = new Float32Array(n * 4),
    c = new Float32Array(n * 4);
  list.forEach((h, i) => {
    p.set([...h.p, h.size], i * 4);
    c.set([...h.color, h.slot], i * 4);
  });
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4));
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 4));
  g.instanceCount = n;
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: G,
      defines: { SOFT: '1.' },
      ...ADD,
      vertexShader: `attribute vec4 aP,aC; varying vec2 vP; varying vec3 vC; ${common}${fogOnly} void main(){ vP=position.xy; vec4 s=texelFetch(uSlots,ivec2(int(aC.w+.5),0),0); float l=s.r+s.g*1.6; vec4 v=viewMatrix*vec4(aP.xyz,1.); float dist=-v.z; float grow=1.+uFog.w*.9+min(1.2,dist*.0028); v.xy+=position.xy*aP.w*grow; v.z+=min(1.2,dist*.3); gl_Position=projectionMatrix*v; vC=aC.rgb*l*.30*mix(1.,.6,clearAir(aP.xyz))*sqrt(clearAir(aP.xyz))*smoothstep(1.5,7.,dist); if(l<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec2 vP; varying vec3 vC; void main(){ float d=length(vP); if(d>1.) discard; float a=pow(1.-d,2.6)+.35*pow(1.-d,9.); gl_FragColor=vec4(vC*a,0.); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 9;
  return m;
}
export function makeSmoke(list, per = 9) {
  const g = quadGeo(),
    n = list.length * per,
    p = new Float32Array(n * 4),
    s = new Float32Array(n * 3);
  list.forEach((h, i) => {
    for (let k = 0; k < per; k++) {
      p.set([...h.p, h.size], (i * per + k) * 4);
      s.set([h.slot, (k + h.seed) / per, h.seed], (i * per + k) * 3);
    }
  });
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4));
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 3));
  g.instanceCount = n;
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: G,
      defines: { SOFT: '1.' },
      ...OVER,
      vertexShader: `attribute vec4 aP; attribute vec3 aS; varying vec2 vP; varying vec4 vC; ${common}${fogOnly} void main(){ vec4 s=texelFetch(uSlots,ivec2(int(aS.x+.5),0),0); float t=fract(uTime*(.055+.018*aS.z)+aS.y); float a=smoothstep(0.,.06,t)*pow(1.-t,1.5)*smoothstep(.25,1.,s.r); vec3 q=aP.xyz; q.y+=t*13.*aP.w; float bend=t*t; q.xz+=vec2(1.,.35)*bend*(9.+30.*uFog.w)+vec2(sin(t*9.+aS.z*30.+uTime*.3),cos(t*8.+aS.z*17.))*(.25+t*1.1); float size=(.5+3.*t)*aP.w; vec4 v=viewMatrix*vec4(q,1.); float ang=aS.z*20.+t*2.; v.xy+=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*position.xy*size; gl_Position=projectionMatrix*v; vP=position.xy; float f=clearAir(q); vec3 c=mix(uZenith*1.3+uMoon*.26,vec3(1.5,.62,.2),exp(-t*13.)*.8); vC=vec4(mix(uFogCol,c,f),a*.42*smoothstep(1.,5.,-v.z)); if(a<.004) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec2 vP; varying vec4 vC; void main(){ float d=dot(vP,vP); if(d>1.) discard; float a=(1.-d); a=a*a*vC.a; gl_FragColor=vec4(vC.rgb*a,a); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 10;
  return m;
}
/** Hundreds of paper lanterns let go from the town on the lantern festival, high above where anyone flies. */
export function makeSkyLanterns(count) {
  const R = rng(21),
    g = quadGeo(),
    p = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const a = R() * 6.2832,
      r = 40 + 380 * Math.sqrt(R());
    p.set([Math.cos(a) * r, R(), Math.sin(a) * r - 40, R()], i * 4);
  }
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4));
  g.instanceCount = count;
  const u = { ...G, ...view, uA: { value: 0 } },
    m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: u,
        defines: { SOFT: '1.' },
        ...ADD,
        vertexShader: `attribute vec4 aP; uniform float uPx,uA; varying vec2 vP; varying vec4 vC; ${common}${fogOnly} void main(){ float t=fract(aP.y+uTime*(.0035+.002*aP.w)); vec3 q=vec3(aP.x,mix(52.,215.,t),aP.z); q.xz+=vec2(sin(uTime*.13+aP.w*40.),cos(uTime*.11+aP.w*70.))*(4.+14.*t); vec4 v=viewMatrix*vec4(q,1.); float d=-v.z, s=1.15+.5*fract(aP.w*9.), px=s*uPx/max(d,1.), big=max(1.,1.6/px); v.xy+=position.xy*s*2.2*big; gl_Position=projectionMatrix*v; vP=position.xy*2.2; float flick=.86+.14*sin(uTime*(2.+3.*aP.w)+aP.w*90.); float a=uA*smoothstep(0.,.05,t)*smoothstep(1.,.8,t)*smoothstep(12.,34.,d)/(big*big)*(.35+.65*clearAir(q))*flick; vC=vec4(1.,.42+.14*aP.w,.12,a); if(a<.004) gl_Position=vec4(2.,2.,2.,1.); }`,
        fragmentShader: `varying vec2 vP; varying vec4 vC; void main(){ float w=mix(.52,.78,smoothstep(-.9,.45,vP.y)); w*=1.-smoothstep(.45,1.05,vP.y)*.55; float body=smoothstep(w,w-.14,abs(vP.x))*smoothstep(1.,.86,abs(vP.y)); float lamp=exp(-2.6*length(vP-vec2(0.,-.62))); float halo=pow(max(0.,1.-length(vP)/2.2),3.)*.10; gl_FragColor=vec4(vC.rgb*(body*(.42+2.3*lamp)+halo)*vC.a*1.5,0.); }`,
      }),
    );
  m.frustumCulled = false;
  m.renderOrder = 8;
  m.visible = false;
  m.userData.u = u;
  return m;
}
/** Snow wraps around the camera, streaks with speed and glows near lamps. */
export function makeSnow(count) {
  const R = rng(3),
    g = quadGeo(),
    p = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) p.set([R(), R(), R(), R()], i * 4);
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(p, 4));
  g.instanceCount = count;
  const u = {
    ...G,
    ...view,
    uVel: { value: new THREE.Vector3() },
    uFall: { value: new THREE.Vector3(1.2, -2.2, 0.5) },
    uDrift: { value: new THREE.Vector3() },
    uAmount: { value: 1 },
  };
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: u,
      defines: { SOFT: '1.' },
      ...OVER,
      vertexShader: `attribute vec4 aP; uniform vec3 uVel,uDrift; uniform float uPx,uAmount; varying vec2 vP; varying vec4 vC; ${common} void main(){ float far=step(.42,aP.w); vec3 box=far>.5?vec3(92.,56.,92.):vec3(30.,20.,30.); vec3 q=aP.xyz*box+uDrift*(.75+.5*fract(aP.w*17.))+vec3(sin(uTime*1.1+aP.w*60.),0.,cos(uTime*.9+aP.w*80.))*.5; q=mod(q-cameraPosition+box*.5,box)-box*.5; vec3 wp=q+cameraPosition; vec4 v=viewMatrix*vec4(wp,1.); float dist=max(.3,-v.z); float size=(.013+.020*fract(aP.w*7.))*(far>.5?1.9:1.)*(1.+.25*uFog.w); float px=size*uPx/dist; float grow=max(1.,.85/px); size*=grow; vec3 vv=(viewMatrix*vec4(uVel,0.)).xyz*(.0085+.006*uFog.w); vec2 dir=vv.xy-v.xy/dist*vv.z*-1.; float l=length(dir); vec2 ax=l>1e-4?dir/l:vec2(0.,1.); float st=min(l,.8)*step(1.,dist); vec2 o=ax*position.y*(size+st)+vec2(ax.y,-ax.x)*position.x*size; v.xy+=o; gl_Position=projectionMatrix*v; vP=position.xy; vec2 mu=mapUv(wp.xz); vec3 lamp=textureLod(uField,mu,2.).rgb*inMap(mu)*exp(-max(0.,wp.y-textureLod(uHeights,mu,0.).r)*.10); vec3 c=uMoon*1.5+uZenith*3.+uAurora*2.+lamp*2.6; float a=smoothstep(.5,2.2,dist)*(1.-smoothstep(.36,.5,length(q)/box.x))/(1.+st/size*.06)/max(1.,grow*.9)*step(fract(aP.w*31.7+aP.y*5.3)*.999,uAmount); vC=vec4(c,a*.9); if(a<.004||v.z>-.3) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec2 vP; varying vec4 vC; void main(){ float d=dot(vP,vP); if(d>1.) discard; float a=pow(1.-d,1.3)*vC.a; gl_FragColor=vec4(vC.rgb*a,a); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 12;
  m.userData.u = u;
  return m;
}
/** A CPU-fed pool of glowing motes for bursts, trails and fireworks. */
export class Sparks {
  constructor(n = 1400) {
    this.n = n;
    this.i = 0;
    this.p = new Float32Array(n * 3).fill(-999);
    this.v = new Float32Array(n * 3);
    this.c = new Float32Array(n * 4);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n).fill(1);
    this.size = new Float32Array(n);
    this.g = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.base = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', (this.ap = new THREE.BufferAttribute(this.p, 3)));
    g.setAttribute('aC', (this.ac = new THREE.BufferAttribute(this.c, 4)));
    g.setAttribute('aV', (this.av = new THREE.BufferAttribute(this.v, 3)));
    this.av.setUsage(THREE.DynamicDrawUsage);
    this.ap.setUsage(THREE.DynamicDrawUsage);
    this.ac.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...G, ...view },
        defines: { SOFT: '1.' },
        ...ADD,
        // Each mote is a short streak along its own motion on screen, bright at the head.
        vertexShader: `attribute vec4 aC; attribute vec3 aV; uniform float uPx; varying vec3 vC; varying vec4 vS; ${common}${fogOnly}
void main(){
  if(aC.w<=0.){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.; return; }
  vec4 a=viewMatrix*vec4(position,1.), b=viewMatrix*vec4(position-aV*.075,1.);
  a.z=min(a.z,-.5); b.z=min(b.z,-.5);
  vec2 d=(a.xy/a.z-b.xy/b.z)*-uPx;
  float px=aC.w*uPx/-a.z, w=max(px,1.8), k=min(1.,px/w), l=length(d), far=min(l,120.);
  d*=l>.01?far/l:0.;
  gl_Position=projectionMatrix*a; gl_Position.xy=mix(gl_Position.xy,(projectionMatrix*b).xy/(-b.z)*(-a.z),l>.01?.5*far/l:0.);
  w=min(w,90.); gl_PointSize=w+far; vS=vec4(d,w,w+far);
  vC=aC.rgb*k*k*clearAir(position);
}`,
        fragmentShader: `varying vec3 vC; varying vec4 vS;
void main(){
  vec2 p=(gl_PointCoord-.5)*vec2(1.,-1.)*vS.w; float l=dot(vS.xy,vS.xy);
  float t=l>.01?clamp(dot(p,vS.xy)/l+.5,0.,1.):1.;
  float d=length(p-vS.xy*(t-.5))/(vS.z*.5)/mix(.45,1.,t), a=smoothstep(1.,0.,d);
  gl_FragColor=vec4(vC*(a*a+.9*smoothstep(.4,.1,d))*t*t,0.);
}`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
    this.live = 0;
  }
  emit(x, y, z, vx, vy, vz, r, g, b, size, life, gravity = 0, drag = 0) {
    const i = this.i;
    this.i = (i + 1) % this.n;
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.base.set([r, g, b], i * 3);
    this.size[i] = size;
    this.life[i] = this.max[i] = life;
    this.g[i] = gravity;
    this.drag[i] = drag;
  }
  burst(x, y, z, n, speed, color, { size = 0.3, life = 1, gravity = -6, drag = 1.2, up = 0, spread = 1 } = {}) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.2832,
        u = Math.random() * 2 - 1,
        s = Math.sqrt(1 - u * u),
        q = speed * (0.45 + 0.75 * Math.random());
      this.emit(
        x,
        y,
        z,
        Math.cos(a) * s * q * spread,
        u * q + up,
        Math.sin(a) * s * q * spread,
        color[0],
        color[1],
        color[2],
        size * (0.6 + 0.8 * Math.random()),
        life * (0.6 + 0.7 * Math.random()),
        gravity,
        drag,
      );
    }
  }
  update(dt) {
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = i * 3,
        q = i * 4;
      if (this.life[i] <= 0) {
        this.c[q + 3] = 0;
        this.p[k + 1] = -999;
        live++;
        continue;
      }
      live++;
      const d = Math.exp(-this.drag[i] * dt);
      this.v[k] *= d;
      this.v[k + 1] = this.v[k + 1] * d + this.g[i] * dt;
      this.v[k + 2] *= d;
      this.p[k] += this.v[k] * dt;
      this.p[k + 1] += this.v[k + 1] * dt;
      this.p[k + 2] += this.v[k + 2] * dt;
      const f = this.life[i] / this.max[i],
        w = Math.min(1, f * 2.2) * (0.7 + 0.3 * Math.sin(f * 40 + i));
      this.c[q] = this.base[k] * w;
      this.c[q + 1] = this.base[k + 1] * w;
      this.c[q + 2] = this.base[k + 2] * w;
      this.c[q + 3] = this.size[i] * (0.45 + 0.55 * f);
    }
    this.ap.needsUpdate = this.ac.needsUpdate = this.av.needsUpdate = live > 0;
    this.live = live;
  }
}
