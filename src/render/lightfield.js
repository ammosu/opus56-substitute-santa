// The light field: every lamp pool drawn from above into one floating point map, redrawn as lights change.
import * as THREE from '../../vendor/three.module.min.js';
import { HALF } from '../world/plan.js';
import { G } from './shaders.js';

const MOVING = 40;
export class LightField {
  constructor(renderer, lights, size) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.Camera();
    this.target = new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    G.uField.value = this.target.texture;
    const quad = new THREE.PlaneGeometry(2, 2),
      make = (n, list) => {
        const g = new THREE.InstancedBufferGeometry();
        g.index = quad.index;
        g.setAttribute('position', quad.attributes.position);
        const a = new Float32Array(n * 4),
          c = new Float32Array(n * 3);
        list?.forEach((l, i) => {
          a.set([l.x, l.z, l.r, l.slot], i * 4);
          c.set(l.c, i * 3);
        });
        g.setAttribute('aPool', new THREE.InstancedBufferAttribute(a, 4));
        g.setAttribute('aCol', new THREE.InstancedBufferAttribute(c, 3));
        g.instanceCount = list ? list.length : 0;
        return g;
      };
    const mat = new THREE.ShaderMaterial({
      uniforms: { uSlots: G.uSlots },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendEquation: THREE.AddEquation,
      vertexShader: `attribute vec4 aPool; attribute vec3 aCol; uniform sampler2D uSlots; varying vec2 vP; varying vec3 vC; varying float vRing; void main(){ vP=position.xy; vRing=aPool.w<-1.5?1.:0.; vec4 s=aPool.w<0.?vec4(1.,0.,0.,0.):texelFetch(uSlots,ivec2(int(aPool.w+.5),0),0); vC=aCol*(s.r+s.g*2.2)*.62; gl_Position=vec4((aPool.xy+position.xy*aPool.z)/${HALF.toFixed(1)},0.,s.r+s.g>0.001?1.:0.); }`,
      fragmentShader: `varying vec2 vP; varying vec3 vC; varying float vRing; void main(){ float d=dot(vP,vP); if(d>1.) discard; float f=(1.-d); f=f*f*(.35+.65/(1.+d*9.)); if(vRing>.5){ float q=sqrt(d); f=smoothstep(.25,.72,q)*smoothstep(1.,.78,q); } gl_FragColor=vec4(vC*f,dot(vC,vec3(.4,.5,.1))*f); }`,
    });
    this.fixed = new THREE.Mesh(make(lights.length, lights), mat);
    this.moving = new THREE.Mesh(make(MOVING, null), mat);
    this.moving.geometry.instanceCount = 0;
    for (const m of [this.fixed, this.moving]) {
      m.frustumCulled = false;
      this.scene.add(m);
    }
    this.list = [];
  }
  /** Add a light for this frame only; `ring` makes it a wave front instead of a pool. */
  add(x, z, r, cr, cg, cb, ring) {
    if (this.list.length < MOVING) this.list.push([x, z, r, cr, cg, cb, ring ? -2 : -1]);
  }
  render() {
    const g = this.moving.geometry,
      a = g.attributes.aPool,
      c = g.attributes.aCol;
    this.list.forEach((l, i) => {
      a.setXYZW(i, l[0], l[1], l[2], l[6]);
      c.setXYZ(i, l[3], l[4], l[5]);
    });
    g.instanceCount = this.list.length;
    a.needsUpdate = c.needsUpdate = true;
    this.list.length = 0;
    const r = this.renderer,
      old = r.getRenderTarget();
    r.setRenderTarget(this.target);
    r.setClearColor(0, 0);
    r.clear();
    r.render(this.scene, this.camera);
    r.setRenderTarget(old);
  }
}
