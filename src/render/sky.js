// Night sky: stars, moon, drifting cloud and the aurora. The aurora is drawn small and reused for reflections.
import * as THREE from '../../vendor/three.module.min.js';
import { G, common } from './shaders.js';

const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
export const fullscreen = tri;

export class Sky {
  constructor(renderer, quality) {
    this.renderer = renderer;
    this.u = {
      ...G,
      uInv: { value: new THREE.Matrix4() },
      uAur: { value: 0 },
      uCloud: { value: 0.35 },
      uStars: { value: 1 },
      uMoonSize: { value: 0.03 },
      uVeil: { value: 1 },
    };
    const w = quality > 0 ? 640 : 320;
    this.target = new THREE.WebGLRenderTarget(w, (w / 2.5) | 0, { type: THREE.HalfFloatType, depthBuffer: false });
    this.target.texture.wrapS = THREE.RepeatWrapping;
    G.uSkyMap.value = this.target.texture;
    const defs = { SOFT: '1.', LAYERS: quality > 1 ? 26 : quality > 0 ? 18 : 12 };
    this.mesh = new THREE.Mesh(
      tri,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        defines: defs,
        depthWrite: false,
        vertexShader: `varying vec3 vR; uniform mat4 uInv; void main(){ vec4 a=uInv*vec4(position.xy,1.,1.); vR=a.xyz/a.w-cameraPosition; gl_Position=vec4(position.xy,1.,1.); }`,
        fragmentShader: `varying vec3 vR; uniform float uAur,uCloud,uStars,uMoonSize,uVeil; ${common}
float fb(vec2 p){ return .5*vnoise(p)+.27*vnoise(p*2.1+3.1)+.15*vnoise(p*4.3+7.7)+.08*vnoise(p*8.9+1.3); }
void main(){
  vec3 r=normalize(vR); float y=r.y; vec3 air=airColor(r);
  vec3 c=mix(air,uZenith*.8,smoothstep(-.02,.62,y)); c=mix(c,uZenith*.42,smoothstep(.45,1.,y));
  float md=dot(r,uSun);
  c+=uMoon*(.10*pow(max(0.,md),14.)+.17*pow(max(0.,md),220.));
  // Stars, denser along a faint river of light.
  if(y>-.02){ float band=exp(-pow(dot(r,normalize(vec3(.5,.35,-.8))),2.)*9.); c+=uZenith*band*.35*fb(r.xz*4.+r.y*3.)*uStars;
    for(int i=0;i<2;i++){ float s=i==0?130.:260.; vec3 p=r*s, id=floor(p); vec3 h=hash3(id+float(i)*31.); vec3 q=normalize(id+.2+.6*h); float d=length(r-q)*s; float keep=step(i==0?.93:.93-.09*band,h.x); float tw=.7+.3*sin(uTime*(1.5+h.y*3.)+h.z*40.); float m=smoothstep(.16,.0,d)*keep*(i==0?.5+1.8*pow(h.y,6.):.35); c+=m*tw*uStars*mix(vec3(.75,.86,1.),vec3(1.,.86,.68),h.z)*smoothstep(-.02,.22,y)*1.1; } }
  // Moon.
  float ang=acos(clamp(md,-1.,1.)); float RM=uMoonSize; if(ang<RM*1.1){ vec3 t=normalize(cross(vec3(0.,1.,0.),uSun)), b=cross(uSun,t); vec2 q=vec2(dot(r,t),dot(r,b))/RM; float e=smoothstep(1.02,.97,length(q)); float mare=smoothstep(.42,.66,fb(q*1.7+4.))*.36+.10*fb(q*7.); float limb=sqrt(max(0.,1.-dot(q,q)*.75)); c=mix(c,vec3(1.5,1.46,1.32)*(1.-mare)*(.55+.45*limb),e*uVeil*(1.-.8*smoothstep(.55,1.,uCloud))); }
  vec2 uv=vec2(atan(r.x,-r.z)/6.28318+.5,asin(clamp(y,0.,1.))/1.5708); c+=textureLod(uSkyMap,uv,0.).rgb*smoothstep(0.,.05,y);
  // Cloud: silver at the edges near the moon, black-blue in the storm.
  if(y>.0){ vec2 p=r.xz/(y+.16); float n=fb(p*1.15+uTime*.006+vec2(uTime*.004*(1.+uFog.w*12.),0.)); float cov=smoothstep(1.-uCloud*.86,1.32-uCloud*.7,n+.24*fb(p*3.7-uTime*.01)); float back=pow(max(0.,md),6.); vec3 cc=mix(uFogCol*1.15+uZenith*.12,uMoon*.42,back*(1.-cov*.6)); cc=mix(cc,uFogCol*.9,uFog.w*.7); c=mix(c,cc,cov*smoothstep(.0,.16,y)*.82); }
  gl_FragColor=vec4(c,1.);
}`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.aurora = new THREE.Mesh(
      tri,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        defines: defs,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: `varying vec2 vU; uniform float uAur; ${common}
// Curtains: thin folds in plan, pulled upward through a stack of heights.
float fold(vec2 p){ float t=uTime*.035; vec2 w=vec2(vnoise(p*.55+t),vnoise(p*.55+vec2(9.2,3.1)-t*.8))-.5; p+=w*2.6; float v=p.y+.75*sin(p.x*.62+t*3.)+.35*sin(p.x*1.7-t*4.); float a=exp(-abs(v)*3.4), b=exp(-abs(v-2.5-.5*sin(p.x*.4+t*2.))*4.2)*.75, d=exp(-abs(v+2.7+.6*sin(p.x*.35-t))*3.8)*.6; float ray=.42+.9*pow(vnoise(vec2(p.x*7.+t*6.,v*.4)),2.)*(.5+vnoise(vec2(p.x*22.-t*9.,2.))); return (a+b+d)*ray; }
void main(){
  float az=(vU.x-.5)*6.28318, el=vU.y*1.5708; vec3 r=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)); vec3 c=vec3(0.);
  if(uAur>.002&&r.y>.02){ float j=hash1(gl_FragCoord.xy); for(int i=0;i<LAYERS;i++){ float f=(float(i)+j)/float(LAYERS), h=1.5+2.6*f; vec2 p=r.xz/max(r.y,.05)*h*.62; float reach=exp(-dot(p,p)*.012); float d=fold(p+vec2(1.5,2.2)); float prof=smoothstep(0.,.07,f)*exp(-f*3.3); vec3 col=mix(vec3(.10,1.,.52),mix(vec3(.10,.62,.95),vec3(.72,.22,.95),smoothstep(.35,.9,f)),smoothstep(.06,.55,f)); c+=col*d*prof*reach; } c*=uAur*5.4/float(LAYERS); c*=smoothstep(.02,.2,r.y); }
  gl_FragColor=vec4(c,1.);
}`,
      }),
    );
    this.aurora.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.aurora);
    this.cam = new THREE.Camera();
  }
  update(camera) {
    this.u.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    if (this.u.uAur.value > 0.002 || this.dirty !== false) {
      const r = this.renderer;
      r.setRenderTarget(this.target);
      r.render(this.scene, this.cam);
      r.setRenderTarget(null);
      this.dirty = this.u.uAur.value > 0.002;
    }
  }
}
