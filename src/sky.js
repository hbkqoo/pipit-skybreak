// 天空：解析大氣 + 體積積雲。雲用光線步進即時算進半球全景（分片更新＋交叉淡化），海面反射與環境光共用
import * as THREE from 'three';
import { SUN, GLSL_ATMO, GLSL_NOISE, FSQ, fsMat, rng } from './util.js'; import { TH, gv, gf } from './theme.js'; const C = TH.cloud;
const W = 6144, H = 1024, SL = 128;
export const SKY_U = { uSkyA: { value: null }, uSkyB: { value: null }, uSkyMix: { value: 0 }, uSkyT: { value: 0 } };
export const GLSL_SKY = GLSL_ATMO + /* glsl */`
uniform sampler2D uSkyA,uSkyB; uniform float uSkyMix,uSkyT;
${TH.extra}vec2 skyUV(vec3 d){ float e=asin(clamp(d.y,0.,1.))/1.5707963; return vec2(atan(d.x,-d.z)/6.2831853+.5,sqrt(e)); }
vec4 skyClouds(vec3 d,float lod){ vec2 uv=skyUV(d); uv.y=clamp(uv.y,.002,.998); 
  return mix(textureLod(uSkyA,uv,lod),textureLod(uSkyB,uv,lod),uSkyMix); }
vec3 skyFull(vec3 d,float lod){ vec3 c=skyBase(d);${TH.id === 'snow' ? ' c+=skyExtra(d,uSkyT,5);' : ''} vec4 k=skyClouds(d,lod); return c*(1.-k.a)+k.rgb; }
`;
function noiseTex() {
  const N = 64, data = new Uint8Array(N * N * N * 4), r = rng(99);
  const wor = (cells) => { const p = new Float32Array(cells ** 3 * 3); for (let i = 0; i < p.length; i++) p[i] = r(); return (x, y, z) => { x *= cells; y *= cells; z *= cells; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const a = ((X + i + cells) % cells + ((Y + j + cells) % cells) * cells + ((Z + k + cells) % cells) * cells * cells) * 3; const dx = X + i + p[a] - x, dy = Y + j + p[a + 1] - y, dz = Z + k + p[a + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; } return 1 - Math.min(1, Math.sqrt(m)); }; };
  const w1 = wor(4), w2 = wor(8), w3 = wor(14); let o = 0;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = w1(x / N, y / N, z / N), b = w2(x / N, y / N, z / N), c = w3(x / N, y / N, z / N); data[o++] = 255 * (a * .625 + b * .25 + c * .125); data[o++] = 255 * (b * .65 + c * .35); data[o++] = 255 * c; data[o++] = 255; }
  const t = new THREE.Data3DTexture(data, N, N, N); t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; const mk = () => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, depthBuffer: false });
    this.rt = [mk(), mk(), mk()]; this.u = { tN: { value: noiseTex() }, uT: { value: 0 }, uCam: { value: new THREE.Vector3() } };
    this.q = new FSQ(fsMat(GLSL_ATMO + GLSL_NOISE + /* glsl */`
      precision highp sampler3D; varying vec2 vUv; uniform sampler3D tN; uniform float uT; uniform vec3 uCam;
      const float B0=1050.,B1=4300.;
      float cover(vec2 p){ float a=vn2(p/3900.+vec2(3.7,8.1)),b=vn2(p/1350.+vec2(1.3,5.)),r=length(p-uCam.xz); return a*.60+b*.40-.26*(1.-smoothstep(3200.,9500.,r))+.045*smoothstep(9500.,17000.,r)+${gf(C.cov)}; }
      float dens(vec3 p,bool hi){
        vec3 q=p+vec3(uT*9.,0.,uT*5.); float hr=clamp((p.y-B0)/(B1-B0),0.,1.); vec2 wq=(texture(tN,q/2600.+.5).rg-.5)*vec2(2100.)*hr+(texture(tN,q/900.+.2).gr-.5)*520.; float c=cover(q.xz+wq); float hmax=mix(.16,.92,pow(smoothstep(.49,.78,c),.75)); float h=(p.y-B0-300.*texture(tN,vec3(q.xz/2100.,.37)).g)/(B1-B0);
        if(h<0.||h>1.) return 0.; float k=smoothstep(.47,.66,c); float prof=smoothstep(0.,.045,h)*(1.-smoothstep(hmax*.38,hmax,h)); 
        float n=texture(tN,q/2900.).r*.72+texture(tN,q/1150.+.3).r*.28; float d=k*prof-(1.-n)*.92+.15; if(d<=0.) return 0.;
        if(hi){ vec3 w=texture(tN,q/680.).rgb; float e=w.r*.6+w.g*.4; d-=(1.-e)*.40*(1.-d); vec3 w2=texture(tN,q/190.).rgb; d-=(1.-w2.g)*.10*(1.-d);} 
        return clamp(d*3.4,0.,1.);
      }
      void main(){
        float e=vUv.y*vUv.y*1.5707963,az=(vUv.x-.5)*6.2831853; vec3 d=vec3(sin(az)*cos(e),sin(e),-cos(az)*cos(e));
        vec3 o=uCam; float sy=max(d.y,.012); float t0=(B0-o.y)/sy,t1=min((B1-o.y)/sy,t0+14000.); 
        if(t0>38000.){gl_FragColor=vec4(0.);return;}
        const int N=210; float ds=(t1-t0)/72.,df=ds*.27; float t=t0+ds*h21(gl_FragCoord.xy)*.5; vec3 L=vec3(0.); float T=1.; float mu=dot(d,SUN_DIR); bool fine=false; int miss=0;
        float g=.72,ph=mix((1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.0796*2.2,.24,.62); float wd=0.,ws=0.; vec3 sc=mix(${gv(C.s0)},${gv(C.s1)},smoothstep(-.2,.9,mu));
        for(int i=0;i<N;i++){ if(t>t1||T<.012) break; vec3 p=o+d*t; // 粗步找雲，碰到才退回去用細步走
          if(!fine){ if(dens(p,false)>0.){ fine=true; miss=0; t-=ds*.75; } else t+=ds; continue; }
          float de=dens(p,true); if(de>.003){ miss=0;
            float s=0.,st=80.; vec3 lp=p; for(int j=0;j<6;j++){ lp+=SUN_DIR*st; s+=dens(lp,j<3)*st; st*=1.55; }
            float od=s*.0060; float sun=exp(-od*1.25)*.78+exp(-od*.26)*.22; float pw=1.-.55*exp(-de*4.);
            float h=clamp((p.y-B0)/(B1-B0),0.,1.);
            vec3 c=sc*sun*pw*ph*${gf(C.sun)}+mix(${gv(C.a0)},${gv(C.a1)},smoothstep(0.,.42,h))*${gf(C.amb)};
            float a=1.-exp(-de*df*.0095); L+=T*a*c; wd+=T*a*t; ws+=T*a; T*=1.-a; }
          else if(++miss>6) fine=false;
          t+=df; }
        { vec2 cp=d.xz/max(d.y,.08); cp=mat2(.82,.57,-.57,.82)*cp; cp.x*=.34; cp+=uT*.0012; float w=fb2(cp*1.6+3.1); float ci=smoothstep(.46,.86,fb2(cp*vec2(1.5,3.6)+w*1.9))*smoothstep(.10,.34,d.y)*(.35+.65*smoothstep(.35,.62,fb2(cp*.6+9.)))*${gf(C.cirK)}; L+=T*ci*${gv(C.cir)}; wd+=T*ci*9000.; ws+=T*ci; T*=1.-ci; }
        float al=1.-T; float dist=ws>0.?wd/ws:t0; float hz=1.-exp(-dist*.000058); vec3 hc=skyBase(normalize(vec3(d.x,max(d.y,.03),d.z)));
        L=mix(L,hc*al,hz); float fd=smoothstep(.004,.03,d.y); gl_FragColor=vec4(L*fd,al*fd);
      }`, this.u));
    this.slice = 0; this.cur = 0; this.phase = 0; this.fade = 0;
    this.time = 0; this.renderAll(0, this.rt[0]); this.renderAll(0, this.rt[1]); SKY_U.uSkyA.value = this.rt[0].texture; SKY_U.uSkyB.value = this.rt[1].texture; this.a = 0; this.b = 1; this.c = 2;
    { const rt = this.rt[2]; rt.scissorTest = true; rt.viewport.set(0, 0, W, H); rt.scissor.set(0, 0, W, 8); rt.texture.generateMipmaps = true; this.q.render(this.r, rt); this.r.setRenderTarget(null); } // 先配置第三張的 mipmap，否則第一輪算完（起跑約 2 秒後）會停頓約 110 ms
    const g = new THREE.SphereGeometry(8000, 48, 24);
    this.dome = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: SKY_U, vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`,
      fragmentShader: GLSL_SKY + `varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 b=skyBase(d); vec4 k=skyClouds(d,.75); float m=dot(d,SUN_DIR); b+=${TH.disk};${TH.extra ? ' b+=skyExtra(d,uSkyT,16);' : ''} vec3 c=b*(1.-k.a)+k.rgb; 
        c=mix(${gv(TH.aer.c0)},c,smoothstep(-.012,.02,d.y)); gl_FragColor=vec4(c,1.);} ` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.dome.layers.set(2); scene.add(this.dome);
  }
  renderAll(t, rt) { this.u.uT.value = t; const r = this.r, N = 6; const h = Math.ceil(H / N); rt.scissorTest = true; const gm = rt.texture.generateMipmaps; for (let i = 0; i < N; i++) { rt.texture.generateMipmaps = i === N - 1; rt.scissor.set(0, i * h, W, h); rt.viewport.set(0, 0, W, H); this.q.render(r, rt); } rt.texture.generateMipmaps = gm; r.setRenderTarget(null); }
  update(t, cam) {
    SKY_U.uSkyT.value = t;
    // 三緩衝：A→B 淡化中顯示，C 在背景分片算下一張
    const rt = this.rt[this.c], h = Math.ceil(H / SL), i = this.slice; if (i === 0) { this.u.uT.value = t + 4; }
    rt.scissorTest = true; rt.viewport.set(0, 0, W, H); rt.scissor.set(0, i * h, W, h); rt.texture.generateMipmaps = i === SL - 1; this.q.render(this.r, rt); this.r.setRenderTarget(null);
    SKY_U.uSkyMix.value = Math.min(1, (i + 1) / SL); this.slice++;
    if (this.slice >= SL) { this.slice = 0; const a = this.a; this.a = this.b; this.b = this.c; this.c = a; SKY_U.uSkyA.value = this.rt[this.a].texture; SKY_U.uSkyB.value = this.rt[this.b].texture; SKY_U.uSkyMix.value = 0; }
  }
  envMap() { // 由自己的天空 + 簡化海面產生 IBL
    const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: SKY_U, vertexShader: `varying vec3 vD; void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: GLSL_SKY + `varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=skyFull(d,2.); vec3 r=skyFull(normalize(vec3(d.x,max(-d.y,.02),d.z)),4.); float f=pow(1.-max(-d.y,0.),4.); vec3 w=mix(${gv(TH.sea.env)},r,.05+.6*f)+${gv(TH.sea.envAdd)}; c=mix(c,w,smoothstep(.01,-.03,d.y)); gl_FragColor=vec4(min(c,vec3(12.)),1.);} ` })));
    const p = new THREE.PMREMGenerator(this.r); const rt = p.fromScene(s, 0, 0.1, 100); p.dispose(); return rt.texture;
  }
}
