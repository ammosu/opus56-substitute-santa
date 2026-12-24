// HDR scene target, a six-step bloom, and one final grade.
import * as THREE from '../../vendor/three.module.min.js';
import { fullscreen } from './sky.js';

const vs = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const mat = (uniforms, fragmentShader, extra = {}) =>
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader: vs,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    ...extra,
  });
export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.scene = new THREE.Scene();
    this.cam = new THREE.Camera();
    this.tri = new THREE.Mesh(fullscreen);
    this.tri.frustumCulled = false;
    this.scene.add(this.tri);
    this.levels = [];
    this.down = mat(
      { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } },
      `varying vec2 vU; uniform sampler2D t; uniform vec2 px; uniform float first;
vec3 s(vec2 o){ vec3 c=texture2D(t,vU+o*px).rgb; if(first>.5){ c=min(c,vec3(14.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.32,1.25,l)*.92+.08; c/=1.+.12*l; } return c; }
void main(){ vec3 c=s(vec2(0.))*.25+(s(vec2(1.,1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.))+s(vec2(-1.,-1.)))*.125+(s(vec2(2.,0.))+s(vec2(-2.,0.))+s(vec2(0.,2.))+s(vec2(0.,-2.)))*.0625; gl_FragColor=vec4(c,1.); }`,
    );
    this.up = mat(
      { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } },
      `varying vec2 vU; uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=vec3(0.); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) c+=texture2D(t,vU+vec2(float(i),float(j))*px).rgb*(i==0?2.:1.)*(j==0?2.:1.); gl_FragColor=vec4(c/16.*k,1.); }`,
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor },
    );
    this.final = mat(
      {
        t: { value: null },
        b: { value: null },
        uExposure: { value: 1.35 },
        uBloom: { value: 0.42 },
        uAspect: { value: 1 },
        uTime: { value: 0 },
        uRush: { value: 0 },
        uStorm: { value: 0 },
        uFade: { value: 0 },
        uWarm: { value: 0 },
        uFrost: { value: 0 },
      },
      `varying vec2 vU; uniform sampler2D t,b; uniform float uExposure,uBloom,uAspect,uTime,uRush,uStorm,uFade,uWarm,uFrost;
float h(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x),f.y); }
void main(){
  vec2 q=vU*2.-1.; float r2=dot(q,q)*.5; vec3 c;
  if(uRush>.01){ vec2 dir=q*uRush*.024*smoothstep(.16,1.1,r2); float j=h(gl_FragCoord.xy); c=vec3(0.); for(int i=0;i<7;i++) c+=texture2D(t,vU-dir*((float(i)+j)/7.)).rgb; c/=7.; } else c=texture2D(t,vU).rgb;
  c+=texture2D(b,vU).rgb*uBloom;
  c*=uExposure; float l=dot(c,vec3(.25,.6,.15));
  vec3 film=1.-exp(-c*1.18); float fl=1.-exp(-l*1.18); film=mix(film,min(vec3(1.),c/max(l,1e-4)*fl),.22);
  c=film*film*(.25)+film*(.78); 
  // Shadows lean violet-blue, highlights lean honey.
  float g=dot(c,vec3(.3,.59,.11)); c=mix(vec3(g),c,1.10-.18*uStorm); c+=vec3(.010,.004,.026)*(1.-smoothstep(0.,.35,g)); c*=mix(vec3(1.),vec3(1.045,1.,.93),smoothstep(.45,1.,g)); c=mix(c,c*vec3(1.06,1.,.92),uWarm);
  c=c*c*(3.-2.*c)*.28+c*.72;
  c*=1.-.34*smoothstep(.25,1.35,r2);
  if(uFrost>.01){ vec2 s=q*vec2(uAspect,1.); float f=vn(s*7.)*.45+vn(s*19.+3.)*.3+vn(s*vec2(61.,47.))*.25; float e=smoothstep(1.62-.35*uFrost,2.15-.35*uFrost,length(q*vec2(1.,.94))+f*.62); c=mix(c,vec3(.36,.47,.66)*(.7+.6*f),e*.72*uFrost); }
  c*=1.-uFade; c=pow(max(c,0.),vec3(1./2.2)); c+=(h(gl_FragCoord.xy+fract(uTime)*37.)-.5)/200.; gl_FragColor=vec4(c,1.);
}`,
    );
  }
  resize(w, h, samples, steps = 6) {
    this.target?.dispose();
    for (const l of this.levels) l.dispose();
    this.w = w;
    this.h = h;
    this.target = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.levels = [];
    let a = w,
      b = h;
    for (let i = 0; i < steps; i++) {
      a = Math.max(2, a >> 1);
      b = Math.max(2, b >> 1);
      this.levels.push(
        new THREE.WebGLRenderTarget(a, b, {
          type: THREE.HalfFloatType,
          depthBuffer: false,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        }),
      );
    }
    this.final.uniforms.uAspect.value = w / h;
  }
  compile() {
    for (const m of [this.down, this.up, this.final]) {
      this.tri.material = m;
      this.r.compile(this.scene, this.cam);
    }
  }
  pass(material, target) {
    this.tri.material = material;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }
  finish() {
    const r = this.r,
      auto = r.autoClear;
    r.autoClear = false;
    let src = this.target;
    const d = this.down.uniforms,
      u = this.up.uniforms;
    this.levels.forEach((l, i) => {
      d.t.value = src.texture;
      d.px.value.set(1 / src.width, 1 / src.height);
      d.first.value = i ? 0 : 1;
      this.pass(this.down, l);
      src = l;
    });
    for (let i = this.levels.length - 1; i > 0; i--) {
      const s = this.levels[i];
      u.t.value = s.texture;
      u.px.value.set(1 / s.width, 1 / s.height);
      u.k.value = 0.86;
      this.pass(this.up, this.levels[i - 1]);
    }
    const f = this.final.uniforms;
    f.t.value = this.target.texture;
    f.b.value = this.levels[0].texture;
    this.pass(this.final, null);
    r.autoClear = auto;
  }
}
