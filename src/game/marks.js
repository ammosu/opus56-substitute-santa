// Guides drawn in the world: a frost glint on every dark chimney, the landing ring and the falling arc.
import * as THREE from '../../vendor/three.module.min.js';
import { G, common } from '../render/shaders.js';
import { view } from '../render/particles.js';
import { damp } from '../util/math.js';

const ADD = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
};
export class Marks {
  constructor(scene, homes, wagons) {
    this.wagons = wagons;
    const n = homes.length + wagons.length,
      p = new Float32Array(n * 3),
      s = new Float32Array(n * 2);
    this.homes = homes;
    const k = (this.kind = new Float32Array(n));
    homes.forEach((h, i) => {
      p.set([h.x, h.y + 0.9, h.z], i * 3);
      s.set([h.lot.slot, i * 0.37], i * 2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', (this.placeAttr = new THREE.BufferAttribute(p, 3)));
    g.setAttribute('aS', new THREE.BufferAttribute(s, 2));
    g.setAttribute('aK', (this.kindAttr = new THREE.BufferAttribute(k, 1)));
    this.uShow = { value: 1 };
    this.glints = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...G, ...view, uShow: this.uShow },
        defines: { SOFT: '1.' },
        ...ADD,
        vertexShader: `attribute vec2 aS; attribute float aK; varying float vK; uniform float uPx,uShow; varying float vA; varying float vS; ${common} void main(){ float l=texelFetch(uSlots,ivec2(int(aS.x+.5),0),0).r; vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; float d=max(1.,-v.z); float px=1.5*uPx/d; gl_PointSize=clamp(px,13.,64.); vK=step(1.5,aK); vA=min(1.,aK)*mix(1.-smoothstep(.0,.12,l),1.15,vK)*uShow*smoothstep(330.,150.,d)*(.62+.38*sin(uTime*3.+aS.y*9.)); vS=smoothstep(13.,40.,px); if(vA<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
        fragmentShader: `varying float vA,vS,vK; void main(){ vec2 q=abs(gl_PointCoord-.5)*2.; float r=length(q); float cross=exp(-min(q.x,q.y)*mix(9.,22.,vS))*pow(max(0.,1.-r),1.6); float core=smoothstep(.34,.0,r); gl_FragColor=vec4((mix(vec3(.45,.72,1.),vec3(1.4,.55,.12),vK)*cross*1.5+mix(vec3(.85,.95,1.),vec3(1.3,.95,.5),vK)*core)*vA*1.25,0.); }`,
      }),
    );
    this.glints.frustumCulled = false;
    this.glints.renderOrder = 15;
    scene.add(this.glints);
    const ring = new THREE.PlaneGeometry(2, 2);
    ring.rotateX(-Math.PI / 2);
    this.rm = new THREE.ShaderMaterial({
      uniforms: { uTime: G.uTime, uLock: { value: 0 }, uA: { value: 1 }, uPulse: { value: 0 }, uMiss: { value: 1 } },
      ...ADD,
      side: THREE.DoubleSide,
      depthTest: false,
      vertexShader:
        'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vU; uniform float uTime,uLock,uA,uPulse,uMiss; void main(){ float r=length(vU), a=atan(vU.y,vU.x); float w=fwidth(r)*1.3; float ring=smoothstep(.055+w,.03,abs(r-.72)); float seg=mix(step(.18,abs(fract(a/6.28318*4.+uTime*.12)-.5)),1.,uLock); float dot_=smoothstep(.10+w,.07,r); // The thin ring closes in on the thick one as the aim centres; when they meet, let go.
 float sweet=smoothstep(.02,-.02,uMiss)*uLock; float outer=smoothstep(.035+w,.012,abs(r-(.72+.26*clamp(uMiss,0.,1.))))*uLock; float star=sweet*smoothstep(.05+w,.0,min(abs(vU.x),abs(vU.y)))*smoothstep(1.,.5,r); float puls=smoothstep(.07+w,.0,abs(r-uPulse))*step(.01,uPulse)*(1.-uPulse); vec3 c=mix(vec3(.75,.88,1.),vec3(1.,.72,.24),uLock)*mix(1.0,2.1,uLock); float glow=pow(max(0.,1.-r),2.)*.28*uLock; gl_FragColor=vec4(c*(ring*seg*(1.+sweet*1.2)+dot_+outer+puls+glow+star*.9)*uA,0.); }`,
    });
    this.ring = new THREE.Mesh(ring, this.rm);
    this.ring.renderOrder = 20;
    this.ring.frustumCulled = false;
    scene.add(this.ring);
    const N = (this.N = 22),
      a = new THREE.BufferGeometry();
    a.setAttribute('position', (this.ap = new THREE.BufferAttribute(new Float32Array(N * 3), 3)));
    a.setAttribute(
      'aT',
      new THREE.BufferAttribute(
        new Float32Array(N).map((_, i) => i / N),
        1,
      ),
    );
    this.am = new THREE.ShaderMaterial({
      uniforms: { ...view, uLock: this.rm.uniforms.uLock, uA: this.rm.uniforms.uA },
      ...ADD,
      vertexShader:
        'attribute float aT; uniform float uPx; varying float vT; void main(){ vT=aT; vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(.26*uPx/max(1.,-v.z),2.5,9.); }',
      fragmentShader:
        'varying float vT; uniform float uLock,uA; void main(){ float d=length(gl_PointCoord-.5)*2.; vec3 c=mix(vec3(.7,.85,1.),vec3(1.,.72,.3),uLock); gl_FragColor=vec4(c*smoothstep(1.,.4,d)*smoothstep(0.,.25,vT)*(.35+.5*uLock)*uA,0.); }',
    });
    this.arc = new THREE.Points(a, this.am);
    this.arc.frustumCulled = false;
    this.arc.renderOrder = 20;
    scene.add(this.arc);
    this.at = new THREE.Vector3();
    this.size = 2;
    this.lock = 0;
    this.pulse = 0;
  }
  update(dt, aim, show, assist) {
    let changed = false;
    this.homes.forEach((h, i) => {
      const k = h.pending ? 0 : !h.lit ? 1 : h.encore ? 2 : 0;
      if (this.kind[i] !== k) {
        this.kind[i] = k;
        changed = true;
      }
    });
    this.wagons.forEach((w, j) => {
      const i = this.homes.length + j,
        k = w.full || w.target.pending ? 0 : 2;
      this.placeAttr.setXYZ(i, w.x, w.y + 3.2, w.z);
      if (this.kind[i] !== k) {
        this.kind[i] = k;
        changed = true;
      }
    });
    this.placeAttr.needsUpdate = true;
    if (changed) this.kindAttr.needsUpdate = true;
    const u = this.rm.uniforms,
      locked = !!aim?.home;
    u.uA.value = damp(u.uA.value, show ? 1 : 0, 0.12, dt);
    this.ring.visible = this.arc.visible = u.uA.value > 0.02;
    if (!aim) return false;
    const miss = locked ? (aim.miss / assist - 0.38) / 0.62 : 1;
    u.uMiss.value = locked && this.home === aim.home ? damp(u.uMiss.value, miss, 0.03, dt) : miss;
    const sweet = locked && miss <= 0;
    this.sweet = sweet && !this.wasSweet;
    this.wasSweet = sweet;
    const fresh = locked && this.home !== aim.home;
    this.home = aim.home;
    this.lock = damp(this.lock, locked ? 1 : 0, 0.045, dt);
    u.uLock.value = this.lock;
    if (fresh) this.pulse = 0.3;
    if (this.pulse > 0) {
      this.pulse += dt * 3.2;
      if (this.pulse > 1) this.pulse = 0;
    }
    u.uPulse.value = this.pulse;
    if (this.at.distanceToSquared(aim.point) > 900) this.at.copy(aim.point);
    else this.at.lerp(aim.point, 1 - Math.exp(-dt / (locked ? 0.035 : 0.05)));
    this.ring.position.copy(this.at);
    this.ring.position.y += 0.35;
    this.size = damp(this.size, locked ? 2.5 : 2.0, 0.08, dt);
    this.ring.scale.setScalar(this.size * 1.25);
    if (aim.arc) {
      for (let i = 0; i < this.N; i++) {
        const q = aim.arc((aim.time * (i + 0.5)) / this.N);
        this.ap.setXYZ(i, q.x, q.y, q.z);
      }
      this.ap.needsUpdate = true;
    }
    return fresh;
  }
}
