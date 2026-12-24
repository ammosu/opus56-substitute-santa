// Shared GLSL and the uniforms every material reads. Light in the town comes from three places:
// the moon (one baked shadow map), the sky, and the "light field": a top-down picture of every lamp, window and firework.
import * as THREE from '../../vendor/three.module.min.js';
import { TILE } from '../world/textures.js';
import { HALF } from '../world/plan.js';

const v3 = (x, y, z) => ({ value: new THREE.Vector3(x, y, z) });
export const G = {
  uTime: { value: 0 },
  uSun: { value: new THREE.Vector3(-0.72, 0.56, -0.5).normalize() },
  uMoon: v3(0.3, 0.43, 0.76),
  uZenith: v3(0.026, 0.052, 0.135),
  uHorizon: v3(0.05, 0.085, 0.17),
  uGround: v3(0.018, 0.026, 0.06),
  uFogCol: v3(0.03, 0.056, 0.125),
  uFog: { value: new THREE.Vector4(0.00036, 0.0036, 0.036, 0) },
  uAurora: v3(0, 0, 0),
  uSnowing: { value: 1 },
  uField: { value: null },
  uShadow: { value: null },
  uShadowM: { value: new THREE.Matrix4() },
  uSlots: { value: null },
  uHeights: { value: null },
  uTex: { value: null },
  uSigns: { value: null },
  uSkyMap: { value: null },
  uSleigh: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector4(0, -999, 0, 1)) },
  uSpark: { value: 1 },
};

export const common = /* glsl */ `
#define HALF ${HALF.toFixed(1)}
uniform float uTime, uSnowing, uSpark;
uniform vec3 uSun, uMoon, uZenith, uHorizon, uGround, uFogCol, uAurora;
uniform vec4 uFog;
uniform vec4 uSleigh[8];
uniform sampler2D uField, uHeights, uSkyMap;
uniform sampler2D uSlots;
uniform highp sampler2DShadow uShadow;
uniform mat4 uShadowM;
float hash1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 hash3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash1(i),hash1(i+vec2(1,0)),f.x),mix(hash1(i+vec2(0,1)),hash1(i+vec2(1,1)),f.x),f.y); }
vec2 mapUv(vec2 xz){ return xz/(2.*HALF)+.5; }
float inMap(vec2 uv){ vec2 e=smoothstep(vec2(0.),vec2(.02),uv)*smoothstep(vec2(1.),vec2(.98),uv); return e.x*e.y; }

// Colour of the air in a direction, shared by the fog and the sky's horizon.
vec3 airColor(vec3 rd){
  float toMoon=max(0.,dot(normalize(vec3(rd.x,0.,rd.z)+1e-4),normalize(vec3(uSun.x,0.,uSun.z))));
  return uFogCol*(1.+.75*pow(toMoon,5.))+uAurora*.22;
}
vec3 applyFog(vec3 c, vec3 wp){
  vec3 d=wp-cameraPosition; float dist=length(d), k=uFog.z, dy=d.y*k;
  float through=abs(dy)<1e-3?1.:(1.-exp(-dy))/dy;
  float depth=uFog.x*dist+uFog.y*exp(-max(cameraPosition.y,-5.)*k)*through*dist;
  float a=1.-exp(-depth);
  vec3 air=airColor(d/dist);
  // The town's own light hangs in the haze.
  vec2 uv=mapUv(mix(cameraPosition.xz,wp.xz,.8));
  float low=exp(-max(0.,wp.y-10.)*.022);
  air+=textureLod(uField,clamp(uv,0.,1.),5.).rgb*inMap(uv)*low*(.30+.5*uFog.w);
  return mix(c,air,a);
}
float moonShadow(vec3 wp, vec3 N){
  vec4 s=uShadowM*vec4(wp+N*.32,1.); vec3 p=s.xyz*.5+.5;
  float lit=1.;
  if(p.x>.002&&p.x<.998&&p.y>.002&&p.y<.998){
    vec2 r=vec2(1./4096.)*SOFT;
    lit=texture(uShadow,vec3(p.xy,p.z-.0004));
    lit+=texture(uShadow,vec3(p.xy+r*vec2(.9,.35),p.z-.0004))+texture(uShadow,vec3(p.xy+r*vec2(-.35,.9),p.z-.0004));
    lit+=texture(uShadow,vec3(p.xy+r*vec2(-.9,-.35),p.z-.0004))+texture(uShadow,vec3(p.xy+r*vec2(.35,-.9),p.z-.0004));
    lit*=.2;
    // Beyond the valley the map is too coarse: let the slopes shade themselves.
    lit=mix(lit,1.,smoothstep(1.,1.2,max(abs(wp.x),abs(wp.z+30.))/HALF));
  }
  // The sleigh and each reindeer throw the shadow of a capsule.
  if(dot(uSleigh[0].xyz-wp,uSun)>0.&&length(cross(uSleigh[0].xyz-wp,uSun))<11.){
    float dark=0.;
    for(int i=0;i<8;i+=2){
      vec3 a=uSleigh[i].xyz-wp, b=uSleigh[i+1].xyz-wp; a-=uSun*dot(a,uSun); b-=uSun*dot(b,uSun);
      vec3 ab=b-a; float r=uSleigh[i].w, d=length(a+ab*clamp(-dot(a,ab)/max(dot(ab,ab),1e-4),0.,1.));
      dark=max(dark,smoothstep(r*1.5,r*.45,d));
    }
    lit*=1.-.72*dark;
  }
  return lit;
}
// Lamp light arriving at a point with normal N, h metres above the ground.
vec3 lampLight(vec3 wp, vec3 N, float h, out vec2 dir){
  vec2 uv=mapUv(wp.xz+N.xz*1.7); float e=.0022;
  vec4 f=textureLod(uField,uv,0.);
  float gx=textureLod(uField,uv+vec2(e,0),1.).a-textureLod(uField,uv-vec2(e,0),1.).a, gz=textureLod(uField,uv+vec2(0,e),1.).a-textureLod(uField,uv-vec2(0,e),1.).a;
  dir=vec2(gx,gz)/(f.a*.35+.02);
  return f.rgb*exp(-max(h,0.)*.115)*inMap(uv);
}
vec3 lightAll(vec3 alb, vec3 N, vec3 Ng, vec3 wp, float h, float ao, float soft){
  float nl=dot(N,uSun);
  vec3 moon=uMoon*max(0.,(nl+soft)/(1.+soft))*moonShadow(wp,Ng);
  float up=N.y*.5+.5;
  vec3 sky=mix(uGround,uZenith+uAurora*(.5+.5*N.y),up)*ao;
  vec2 dir; vec3 lamp=lampLight(wp,Ng,h,dir);
  float rel=.8+clamp(dot(N.xz-Ng.xz*.5,dir)*1.6,-.5,.9);
  lamp*=rel*(.35+.65*ao);
  return alb*(moon+sky+lamp);
}
// Ice crystals that catch the light as you move past.
float glints(vec3 wp, vec3 V, float dist){
  float s=0.;
  for(int i=0;i<2;i++){
    float cell=i==0?.11:.27; vec3 c=floor(wp/cell); vec3 r=hash3(c+float(i)*17.);
    vec3 m=normalize(r*2.-1.); vec3 H=normalize(V+uSun);
    float fade=smoothstep(cell*340.,cell*90.,dist);
    vec3 q=fract(wp/cell)-.5-(r.yzx-.5)*.5;
    s+=pow(max(0.,dot(m,H)),220.)*fade*smoothstep(.32,.05,length(q))*(i==0?1.:1.6);
  }
  return s*uSpark;
}
`;

const layered = /* glsl */ `
uniform highp sampler2DArray uTex;
const float TILE[10]=float[10](${TILE.map((t) => t.toFixed(2)).join(',')});
vec3 perturb(vec3 N, vec3 wp, vec2 uv, vec2 n){
  vec3 dx=dFdx(wp), dy=dFdy(wp); vec2 ux=dFdx(uv), uy=dFdy(uv);
  vec3 a=cross(dy,N), b=cross(N,dx); vec3 T=a*ux.x+b*uy.x, B=a*ux.y+b*uy.y;
  float inv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12));
  return normalize(N+(T*n.x+B*n.y)*inv);
}
`;

// ---- Buildings and every other fixed thing -------------------------------------------------
const townVertex = /* glsl */ `
attribute vec4 aColor, aInfo; attribute vec2 aUv;
varying vec3 vW, vN; varying vec4 vC; varying vec2 vUv; varying vec3 vI; flat varying vec4 vS; flat varying float vLayer;
uniform sampler2D uSlots;
#ifdef MOVING
uniform float uLift;
#endif
void main(){
  vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal);
  vC=vec4(aColor.rgb*aColor.rgb,aColor.a); vUv=aUv; vLayer=aInfo.x;
  vS=texelFetch(uSlots,ivec2(int(aInfo.y+.5),0),0);
  vI=vec3(aInfo.y,aInfo.z,aInfo.w);
#ifdef MOVING
  vI.y=uLift;
#endif
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const townFragment = /* glsl */ `
varying vec3 vW, vN; varying vec4 vC; varying vec2 vUv; varying vec3 vI; flat varying vec4 vS; flat varying float vLayer;
uniform sampler2D uSigns;
${common}${layered}
float bar(float x,float at,float w,float aa){ return smoothstep(w+aa,w-aa,abs(x-at)); }
vec3 room(vec3 N, vec3 V, float level){
  float aspect=vI.z, seed=vC.a, far=max(fwidth(vUv.x),fwidth(vUv.y));
  vec3 T=normalize(cross(vec3(0.,1.,0.),N));
  vec3 rd=vec3(dot(-V,T),-V.y,max(.05,dot(V,N))); rd=normalize(rd);
  vec2 p=(vUv-.5)*vec2(aspect,1.);
  vec3 lo=vec3(-aspect*.5-.55,-.85,0.), hi=vec3(aspect*.5+.55,.72,1.5+seed);
  vec3 side=mix(lo,hi,step(0.,rd)); vec3 t3=(side-vec3(p,0.))/(rd+vec3(1e-4));
  float t=min(abs(t3.x),min(abs(t3.y),t3.z)); vec3 h=vec3(p,0.)+rd*t;
  vec3 lamp=vec3((seed-.5)*aspect,.42,.75); float fall=1./(.28+1.5*dot(h-lamp,h-lamp));
  vec3 wall=mix(vC.rgb,vec3(1.,.8,.55),.45), c=wall;
  if(t==t3.z){ c*=.9; float pic=step(abs(h.x-(seed-.5)*.7),.17)*step(abs(h.y-.08),.13); c=mix(c,vec3(.35,.2,.16),pic*.8); }
  else if(t==abs(t3.y)) c=rd.y>0.?vec3(.95,.8,.6):vec3(.34,.17,.09);
  else c*=.72;
  c*=fall;
  // Something to notice when you fly past: a small tree, or someone at the table.
  float tz=(.62)/rd.z; vec2 q=p+rd.xy*tz; float kind=fract(seed*7.3);
  if(kind<.42){ vec2 o=q-vec2((seed-.5)*aspect*.7,-.62); float tier=.3*(1.-fract(o.y*3.6)*.45)*(1.-o.y*1.12); float m=smoothstep(.02,-.02,abs(o.x)-tier*.62)*step(0.,o.y)*step(o.y,.86);
    vec2 g=floor(o*17.); float b=step(.8,hash1(g+seed*91.))*(.6+.4*sin(uTime*2.+hash1(g)*40.)); c=mix(c,vec3(.03,.075,.045)+b*mix(vec3(1.4,.45,.15),vec3(1.3,1.,.4),hash1(g+3.)),m); }
  else if(kind<.62){ vec2 o=q-vec2(sin(uTime*.35+seed*50.)*.16*aspect,-.34); float m=smoothstep(.02,-.02,min(length(o-vec2(0.,.34))-.12,length(o*vec2(1.,.55))-.2)); c=mix(c,vec3(.10,.05,.045),m*.92); }
  // Curtains gathered at the sides.
  float cu=smoothstep(.24+.06*sin(vUv.y*9.),.12,min(vUv.x,1.-vUv.x)); float fold=.7+.3*sin(vUv.x*70.);
  c=mix(c,mix(vec3(.9,.35,.18),vec3(.95,.72,.42),step(.5,fract(seed*3.7)))*fold*.75,cu*.8);
  c=mix(c,vec3(1.,.58,.25)*.85,smoothstep(.02,.12,far));
  float flick=.94+.06*sin(uTime*(5.+seed*4.)+seed*60.)*sin(uTime*2.3+seed*20.);
  vec3 lit=c*vec3(1.55,.95,.5)*flick*2.1;
  vec3 R=reflect(-V,N); float fr=.06+.94*pow(1.-max(0.,dot(N,V)),5.);
  vec3 dark=vec3(.012,.018,.034)+fr*(uHorizon*1.2+uAurora*.8)+uMoon*pow(max(0.,dot(R,uSun)),60.)*.6;
  vec3 col=mix(dark,lit+dark*.3,level)+vec3(1.,.6,.25)*vS.g*2.4;
  float aa=far*.75; float m=max(bar(vUv.x,.5,.022/aspect*1.2,aa),max(bar(vUv.y,.62,.018,aa),bar(vUv.y,.3,.014,aa)*.9));
  m*=1.-smoothstep(.05,.2,far)*.7;
  return mix(col,vec3(.16,.12,.1)*(uZenith*1.5+level*vec3(.5,.28,.12)),m);
}
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 Ng=N, V=normalize(cameraPosition-vW); float dist=length(cameraPosition-vW);
  float kind=floor(vLayer/16.), layer=vLayer-kind*16.; float level=vS.r;
  vec3 c;
  if(kind==1.){ c=room(N,V,level); }
  else if(kind==2.){ c=vC.rgb*vI.z*mix(.03,1.,level)+vC.rgb*.02; }
  else if(kind==4.){ vec3 s=texture2D(uSigns,vUv).rgb; vec2 d; c=lightAll(s,N,N,vW,vI.y*.45,1.,0.)+s*level*vec3(1.,.72,.42)*.62; }
  else {
    float snow=kind==3.?1.:0.; float ao=vC.a; vec3 alb=vC.rgb;
    vec2 uv=vUv/TILE[int(layer)]; vec4 tx=texture(uTex,vec3(uv,layer));
    if(snow>.5){ vec2 su=vW.xz/TILE[6]+vW.y*.05; vec4 s=texture(uTex,vec3(su,6.)); alb=vec3(.80,.86,.95)*s.r*1.28; N=normalize(N+vec3(s.g-.5,0.,s.b-.5)*.55); }
    else {
      alb*=tx.r*1.25; N=perturb(N,vW,uv,(tx.gb-.5)*1.7);
      float dust=smoothstep(.45,.8,Ng.y+(tx.a-.5)*.5)+smoothstep(.62,1.,N.y)*.6*step(.05,Ng.y);
#ifndef MOVING
      dust=max(dust,smoothstep(.55,.0,vI.y+(vnoise(vW.xz*2.5)-.5)*.8)*.75*step(abs(Ng.y),.5)*float(layer!=9.));
      snow=clamp(dust,0.,1.); alb=mix(alb,vec3(.78,.84,.93),snow);
#endif
    }
    c=lightAll(alb,N,Ng,vW,vI.y,ao,snow*.22);
    c+=alb*level*vI.z*vec3(.90,.47,.20);
#ifdef MOVING
    // The team is always in frame: a cool rim from the moon keeps its outline against dark roofs.
    float rim=pow(1.-max(0.,dot(N,V)),3.); c+=rim*(uMoon*.55+uAurora*.5)*(.35+.65*max(0.,dot(N,uSun)*.5+.5));
#endif
    if(snow>.5) c+=uMoon*glints(vW,V,dist)*2.2*moonShadow(vW,Ng);
    c+=alb*vec3(1.,.55,.2)*vS.g*.35*exp(-vI.y*.1);
  }
  gl_FragColor=vec4(applyFog(c,vW),1.);
}`;

export function townMaterial(quality, moving = false) {
  return new THREE.ShaderMaterial({
    uniforms: moving ? { ...G, uLift: { value: 8 } } : G,
    side: THREE.DoubleSide,
    vertexShader: townVertex,
    fragmentShader: townFragment,
    defines: { SOFT: quality > 0 ? '1.6' : '1.2', ...(moving ? { MOVING: 1 } : {}) },
  });
}

// ---- Ground --------------------------------------------------------------------------------
export function groundMaterial(quality, mapTexture) {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uMap: { value: mapTexture } },
    defines: { SOFT: quality > 0 ? '1.6' : '1.2' },
    vertexShader: /* glsl */ `varying vec3 vW, vN; void main(){ vW=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
varying vec3 vW, vN; uniform sampler2D uMap;
${common}${layered}
float crag(vec2 q){ return .46*vnoise(q*vec2(.085,.016))+.27*vnoise(q*vec2(.23,.05)+3.)+.17*vnoise(q*vec2(.61,.17)+7.)+.10*vnoise(q*vec2(1.5,.5)+1.); }
void main(){
  vec3 Ng=normalize(vN), V=normalize(cameraPosition-vW); float dist=length(cameraPosition-vW);
  vec2 m=mapUv(vW.xz); float town=inMap(m); vec4 map=texture2D(uMap,vec2(m.x,m.y))*town; 
  float ao=mix(1.,textureLod(uHeights,m,0.).g,town);
  vec4 s1=texture(uTex,vec3(vW.xz/6.,6.)), s2=texture(uTex,vec3(vW.zx/31.+.3,6.));
  // Six-metre tiles would show as rows on far slopes, so they fade to their mean.
  s1=mix(s1,textureLod(uTex,vec3(.5,.5,6.),10.),smoothstep(140.,420.,dist));
  float n=vnoise(vW.xz*.7);
  float road=smoothstep(.3,.62,map.r+(s1.a-.5)*.35), rut=map.g, ice=smoothstep(.4,.6,map.b);
  vec3 N=normalize(Ng+vec3(s1.g-.5+(s2.g-.5)*.8,0.,s1.b-.5+(s2.b-.5)*.8)*(.75-.45*ice)*smoothstep(400.,60.,dist));
  vec3 alb=vec3(.80,.86,.95)*(.86+.2*s1.r)*(.95+.1*s2.r);
  // Roads: packed snow worn down to the cobbles where wheels run.
  vec4 cob=texture(uTex,vec3(vW.xz/4.4,7.)); float worn=clamp(road*(.42+rut*1.1)-.12+(cob.a-.5)*.5*road+(vnoise(vW.xz*.55)-.5)*.5*road,0.,1.);
  alb=mix(alb,vec3(.60,.62,.68),road*.45);
  // Snow stays in the joints.
  alb=mix(alb,mix(vec3(.47,.49,.55),vec3(.23,.215,.24)*(.35+cob.r*1.5),smoothstep(.12,.42,cob.a)),worn*.92); N=normalize(mix(N,normalize(Ng+vec3(cob.g-.5,0.,cob.b-.5)*1.3),worn));
  alb*=1.-.35*rut*(1.-road);
  // Pond ice with skate scratches.
  float scratch=0.; if(ice>.01){ vec2 q=vW.xz; for(int i=0;i<3;i++){ q=mat2(.6,.8,-.8,.6)*q*1.7+3.; scratch+=smoothstep(.035,.0,abs(vnoise(q*.35)-.5)); } }
  vec3 iceCol=mix(vec3(.10,.17,.24),vec3(.5,.6,.7),clamp(scratch*.45+smoothstep(.62,.8,n)*.5,0.,1.));
  alb=mix(alb,iceCol,ice*.9); N=normalize(mix(N,Ng,ice));
  // Rock where it is too steep to hold snow, fluted down the fall line; dark forest on far slopes.
  float az=atan(vW.x,-vW.z), wall=smoothstep(330.,470.,length(vW.xz)), flute=.5, relief=0.;
  if(wall>0.){
    // On the valley walls everything runs down the fall line: ribs, gullies, and crumbs of rock between them.
    vec2 q=vec2(az*430.,vW.y); q.x+=26.*vnoise(q*vec2(.009,.007));
    float a=crag(q), b=crag(q+vec2(1.6,.0)), detail=smoothstep(900.,300.,dist);
    flute=mix(.5,a,wall); relief=(b-a)*wall;
    vec3 side=normalize(vec3(cos(az),0.,sin(az))); N=normalize(N-side*relief*(1.6+1.6*detail));
    // The hollows hold blue shade.
    alb*=1.-wall*.42*smoothstep(.54,.34,a);
  }
  float steep=smoothstep(.80,.60,Ng.y+(s1.a-.5)*.22+(vnoise(vW.xz*.05)-.5)*.16+(flute-.5)*.95); steep=mix(steep,smoothstep(.34,.62,steep),wall); vec3 rock=mix(vec3(.13,.13,.17),vec3(.22,.21,.25),mix(vnoise(vW.xz*.05),vnoise(vW.xz*.3+vW.y*.2),smoothstep(500.,120.,dist))); rock*=1.+wall*(relief*7.+(flute-.5)*1.2);
  // Beds of stone run level round the gorge, and snow lies on every ledge.
  float near=smoothstep(420.,90.,dist), bed=vW.y*.62+vnoise(vW.xz*.06)*3.2+vnoise(vW.xz*.7)*.35, layer=fract(bed), along=dot(vW.xz,vec2(.55,.38)), ledge=smoothstep(.42,.0,layer)*smoothstep(.48,.72,vnoise(vec2(along,floor(bed)*7.))+.25*(vnoise(vec2(along*4.,vW.y))-.5));
  rock*=mix(1.,.62+.75*hash1(vec2(floor(bed),3.))+.35*(vnoise(vec2(dot(vW.xz,vec2(1.1,.8)),vW.y*.5))-.5),near); rock=mix(rock,vec3(.62,.70,.82),ledge*near*.62);
  N=normalize(mix(N,normalize(Ng+vec3(0.,(layer-.5)*.9,0.)),steep*near));
  alb=mix(alb,rock,steep*.9);
  float far=smoothstep(330.,520.,length(vW.xz*vec2(.95,1.)));
  if(far>.0){
    // Beyond the planted firs the forest is drawn on the slope: rows of trees, each lower row in front of the last.
    vec2 q=vec2(az*430.,vW.y); q.y+=16.*vnoise(q*vec2(.016,.012)); float patchy=smoothstep(.44,.52,vnoise(vW.xz*.0065+4.)+.3*(vnoise(vW.xz*.03)-.3)+.12*(vnoise(vW.xz*.11)-.5));
    float wood=patchy*smoothstep(262.,236.,vW.y+60.*(vnoise(vW.xz*.012+9.)-.5))*smoothstep(1.5,8.,vW.y)*far;
    if(wood>.01){
      float soft=.12+dist*.0009, tree=0., tone=.2;
      for(int k=0;k<3;k++){
        float row=floor(q.y/3.7)-float(k), u=q.x/3.5+hash1(vec2(row,3.))*9., r=hash1(vec2(floor(u),row+11.)), y=(q.y-row*3.7-4.5*fract(r*7.))/(6.+5.*r), x=(fract(u)-.5-(r-.5)*.25)*3.5;
        float c=smoothstep(soft,-soft,abs(x)-1.75*(1.-y)*(.72+.28*fract(y*3.5+r)))*smoothstep(1.,.96,y)*step(.0,y)*step(.3,r);
        tone=mix(tone,(.27+.2*fract(r*13.))*(.6+.6*y)*(1.-.45*smoothstep(-.5,.9,x*sign(uSun.x*cos(az)+uSun.z*sin(az)))),c); tree=max(tree,c);
      }
      tone=mix(tone,.27,smoothstep(500.,1300.,dist));
      alb=mix(alb,vec3(.74,.88,1.)*tone,wood*mix(.55,1.,tree)); steep*=1.-wood;
    }
  }
  vec3 c=lightAll(alb,N,Ng,vW,0.,ao,.18*(1.-worn));
  c+=uMoon*glints(vW,V,dist)*2.6*(1.-worn)*(1.-steep)*moonShadow(vW,Ng);
  vec2 dd; vec3 lf=lampLight(vW,vec3(0.),0.,dd); c+=lf*glints(vW+3.,V,dist)*4.*(1.-worn);
  if(ice>.01){ vec3 R=reflect(-V,Ng); float fr=.08+.6*pow(1.-max(0.,dot(V,Ng)),4.); c+=ice*fr*(airColor(R)+uAurora+lf*.8); }
  gl_FragColor=vec4(applyFog(c,vW),1.);
}`,
  });
}

// ---- Water: marches the reflected ray through the town's height map ------------------------
/** How far and how finely reflections are traced over the height map. */
const REFLECTION = [
  { STEPS: 10, STRIDE: '1.68' },
  { STEPS: 17, STRIDE: '1.36' },
  { STEPS: 26, STRIDE: '1.22' },
];
export function waterDetail(material, quality) {
  if (material.defines.STEPS === REFLECTION[quality].STEPS) return;
  Object.assign(material.defines, REFLECTION[quality]);
  material.needsUpdate = true;
}
export function waterMaterial(quality) {
  return new THREE.ShaderMaterial({
    uniforms: G,
    defines: { SOFT: '1.6', ...REFLECTION[quality] },
    vertexShader: /* glsl */ `attribute float aShore; varying vec3 vW; varying float vShore; void main(){ vW=position; vShore=aShore; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
varying vec3 vW; varying float vShore;
${common}
vec3 skyAt(vec3 r){ r.y=abs(r.y); vec3 c=mix(airColor(r),uZenith*1.1,smoothstep(0.,.55,r.y)); vec2 uv=vec2(atan(r.x,-r.z)/6.28318+.5,asin(clamp(r.y,0.,1.))/1.5708); return c+textureLod(uSkyMap,uv,0.).rgb; }
void main(){
  vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
  vec2 p=vW.xz; float t=uTime;
  vec2 g=vec2(vnoise(p*.9+vec2(t*.6,t*.2))-vnoise(p*.9+vec2(4.7+t*.6,t*.2)),vnoise(p*.55+vec2(-t*.3,t*.5)+9.)-vnoise(p*.55+vec2(-t*.3,t*.5+3.1)+9.))*.075;
  g+=vec2(vnoise(p*2.6+vec2(-t*.9,t*.7))-.5,vnoise(p*2.3+vec2(t*.8,-t*.6)+5.)-.5)*.05*smoothstep(120.,20.,dist);
  g+=vec2(vnoise(p*.12+t*.12)-.5,vnoise(p*.11-t*.1+20.)-.5)*.04; g*=mix(1.,.4,smoothstep(80.,600.,dist));
  vec3 N=normalize(vec3(g.x,1.,g.y)); vec3 R=reflect(-V,N); R.y=max(R.y,.015); R=normalize(R);
  vec3 refl=skyAt(R), glow=vec3(0.); float jitter=hash1(gl_FragCoord.xy+fract(t)*61.);
  float len=1.6+jitter*.9; vec3 q; float hit=0.;
  for(int i=0;i<STEPS;i++){
    q=vW+R*len; vec2 uv=mapUv(q.xz); if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.||q.y>75.) break;
    float h=textureLod(uHeights,uv,0.).r;
    if(q.y<h){ vec3 lit=textureLod(uField,uv,3.).rgb*.34+uZenith*.5+uMoon*.05; float s=1.-smoothstep(200.,420.,len); refl=mix(refl,lit,.92*s); hit=1.; break; }
    // Lamps hang a few metres up: a ray skimming past at that height picks up their glow, which draws long soft streaks.
    glow+=textureLod(uField,uv,1.+.5*log2(len)).rgb*exp(-abs(q.y-4.5)*.34)*.34*smoothstep(240.,60.,len);
    len*=STRIDE;
  }
  refl+=glow*smoothstep(7.,2.,vW.y); // the gorge lies below the street lamps
  float fr=.03+.97*pow(1.-max(0.,dot(N,V)),5.); fr=mix(fr,1.,.12);
  vec3 deep=vec3(.012,.026,.048);
  vec3 c=mix(deep,refl,fr);
  vec3 H=normalize(V+uSun); float nh=max(0.,dot(N,H)); vec3 glade=uMoon*(pow(nh,620.)*3.4+pow(nh,90.)*.13)*(1.-hit); c+=glade/(1.+glade*.55);
  // Lamp light sinks a little into the shallows; ice grows from the banks.
  vec2 dd; vec3 lf=lampLight(vW,vec3(0.),0.,dd); c+=lf*vec3(.05,.045,.035);
  float edge=vShore+(vnoise(p*.35)-.5)*.55+(vnoise(p*1.7)-.5)*.2; float ice=smoothstep(.60,.68,edge);
  // Plates that broke off the bank and drift in fields across open water.
  vec3 tone=vec3(.70,.78,.88), tilt=vec3(0.,1.,0.); float field=max(vShore*1.25,smoothstep(.50,.72,vnoise(p*.021+vec2(t*.004,0.)))*.85*smoothstep(700.,250.,dist));
  if(field>.02&&ice<1.){
    vec2 f=p*.19+vec2(t*.010,t*.004)+(vnoise(p*.3)-.5)*.35, ci=floor(f), cf=fract(f), id=ci; float d1=9., d2=9.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y), k=ci+o; vec2 r=o+vec2(hash1(k),hash1(k+19.7))*.86+.07-cf; float d=length(r); if(d<d1){ d2=d1; d1=d; id=k; } else if(d<d2) d2=d; }
    float own=hash1(id+3.3), gap=d2-d1, soft=.015+dist*.0006, plate=smoothstep(.10,.10+soft,gap)*step(own,field)*(1.-ice), rim=smoothstep(.24,.10,gap)*plate;
    vec3 pt=normalize(vec3((hash1(id+7.)-.5)*.10,1.,(hash1(id+11.)-.5)*.10)); float snowy=smoothstep(.35,.65,vnoise(p*.9+own*40.)+own*.3-.1);
    tone=mix(tone,mix(vec3(.24,.36,.46),vec3(.74,.81,.90),snowy)+rim*.18,plate); tilt=normalize(mix(tilt,pt,plate)); ice=max(ice,plate*.94);
  }
  if(ice>0.) c=mix(c,lightAll(tone,tilt,vec3(0.,1.,0.),vW,0.,1.,.2)+lf*glints(vW,V,dist)*2.,ice);
  gl_FragColor=vec4(applyFog(c,vW),1.);
}`,
  });
}

// ---- Trees (instanced) ---------------------------------------------------------------------
// ---- The frozen waterfall --------------------------------------------------------------------
export function iceMaterial(quality) {
  return new THREE.ShaderMaterial({
    uniforms: G,
    side: THREE.DoubleSide,
    defines: { SOFT: '1.6' },
    vertexShader: /* glsl */ `attribute float aRidge; varying vec3 vW, vN; varying float vRidge; void main(){ vW=position; vN=normal; vRidge=aRidge; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
varying vec3 vW, vN; varying float vRidge;
${common}
void main(){
  vec3 V=cameraPosition-vW; float dist=length(V); V/=dist; vec3 Ng=normalize(vN); if(dot(Ng,V)<0.) Ng=-Ng;
  // Water froze as it ran, so the surface is streaked from top to bottom.
  vec2 q=vec2(dot(vW.xz,vec2(.86,.51)),vW.y); float run=vnoise(vec2(q.x*2.6,q.y*.22)), fine=vnoise(vec2(q.x*9.,q.y*.7+run*3.)), fade=smoothstep(260.,40.,dist);
  vec3 N=normalize(Ng+vec3(run-.5,(fine-.5)*.5,.5-fine)*.75*fade);
  float flat_=smoothstep(.55,.9,Ng.y+(run-.5)*.3), thick=clamp(vRidge*.8+fine*.3,0.,1.);
  vec3 alb=mix(mix(vec3(.10,.26,.36),vec3(.62,.80,.92),thick),vec3(.90,.94,1.),flat_);
  float shade=moonShadow(vW,Ng), rim=pow(1.-max(dot(N,V),0.),3.);
  vec3 c=lightAll(alb,N,Ng,vW,6.,.55+.45*vRidge,.55);
  // Moonlight soaks into the ice and comes back blue-green where it is thin.
  c+=(uMoon*vec3(.10,.42,.52)*(.28+.5*shade)+uAurora*.5)*(1.-thick*.65)*(1.-flat_*.8);
  c+=uMoon*(pow(max(dot(N,normalize(V+uSun)),0.),70.)*1.6*shade+rim*.35)*(1.-flat_*.7);
  if(dist<60.) c+=uMoon*glints(vW,V,dist)*2.;
  gl_FragColor=vec4(applyFog(c,vW),1.);
}`,
  });
}

export function treeMaterial(quality) {
  return new THREE.ShaderMaterial({
    uniforms: G,
    side: THREE.DoubleSide,
    defines: { SOFT: '1.4' },
    vertexShader: /* glsl */ `
attribute vec4 aTree; attribute vec2 aLeaf; attribute vec3 aAt; varying vec3 vW, vN; varying vec3 vL; uniform float uTime;
void main(){
  float c=cos(aTree.w), s=sin(aTree.w); vec3 p=position*aTree.xyx; p.xz=mat2(c,-s,s,c)*p.xz;
  p.xz+=vec2(sin(uTime*.9+aAt.x*.3),cos(uTime*.7+aAt.z*.3))*.0009*p.y*p.y;
  vec3 n=normal/vec3(aTree.x,aTree.y,aTree.x); n.xz=mat2(c,-s,s,c)*n.xz; vN=normalize(n);
  vW=p+aAt; vL=vec3(aLeaf,aTree.z); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); 
  vL.x=aLeaf.x; }`,
    fragmentShader: /* glsl */ `
varying vec3 vW, vN, vL;
${common}
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; float dist=length(cameraPosition-vW);
  float n=vnoise(vW.xz*3.1+vW.y*2.3);
  float snow=smoothstep(.36,.62,vL.y*.85+(n-.5)*.55+N.y*.25-.08);
  vec3 alb=mix(mix(vec3(.028,.062,.06),vec3(.05,.085,.062),vL.z),vec3(.76,.83,.93),snow);
  float ao=mix(.35,1.,vL.x);
  vec3 c=lightAll(alb,N,N,vW,2.2,ao,.35);
  gl_FragColor=vec4(applyFog(c,vW),1.);
}`,
  });
}

/** Depth-only material used while baking the moon shadow and the height map. */
export const heightMaterial = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: `varying float vY; void main(){ vec4 w=modelMatrix*vec4(position,1.); vY=w.y; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `varying float vY; void main(){ float v=clamp((vY+12.)/160.,0.,.99999)*256.; float a=floor(v); gl_FragColor=vec4(a/255.,(v-a),0.,1.); }`,
});
