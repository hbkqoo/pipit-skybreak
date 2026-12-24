// 海：頻譜波（每幀把 2×48 個符合重力波色散的可循環波加總成位移/斜率貼圖），岸線距離決定水色與拍岸浪花，平面反射 + 天空反射
import * as THREE from 'three';
import { GLSL_NOISE, FSQ, FSV, rng, SUN } from './util.js';
import { GLSL_SKY, SKY_U } from './sky.js'; import { TH, gv, gf } from './theme.js'; const A = TH.sea;
const NW = 48;
function waves(size, kmin, kmax, amp, seed, wind = [-0.8, 0.6]) {
  const r = rng(seed), arr = []; const wl = Math.hypot(...wind); let tot = 0;
  while (arr.length < NW) { const t = arr.length / NW, k = kmin * Math.pow(kmax / kmin, Math.min(1, t + r() * .02)); let a = Math.atan2(wind[1], wind[0]) + r.gauss() * 1.25; const n = Math.round(Math.cos(a) * k), m = Math.round(Math.sin(a) * k); if (!n && !m) continue;
    const kk = Math.hypot(n, m) * 2 * Math.PI / size; const dir = (n * wind[0] + m * wind[1]) / Math.hypot(n, m) / wl; const A = Math.pow(kk, -1.55) * (0.35 + 0.65 * Math.max(0, dir)) * (0.7 + .6 * r()); arr.push([n, m, A, r() * 6.283, Math.sqrt(9.81 * kk)]); tot += A * A; }
  const s = amp / Math.sqrt(tot); return arr.map(w => [w[0], w[1], w[2] * s, w[3], w[4]]);
}
const N = 512;
// 細胞圖案：回傳到格界的距離與格子亂數，熔岩的硬殼和海冰的浮塊共用
const CELL = A.kind === 'water' ? '' : `vec2 cellE(vec2 p){ vec2 n=floor(p),f=fract(p),mg,mr; float md=8.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),o=h22(n+g); vec2 r=g+o-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; } } md=8.; for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(i,j),o=h22(n+g); vec2 r=g+o-f; if(dot(mr-r,mr-r)>.00001) md=min(md,dot(.5*(mr+r),normalize(r-mr))); } return vec2(md,h21(n+mg+3.7)); }`;
// 熔岩海：冷卻的黑色硬殼浮在上面，裂縫與漩渦發亮；不需要反射，直接輸出
const LAVA = `{ vec2 fl=vec2(fb2(p*.012+uT*.010),fb2(p*.012+7.3-uT*.008))-.5; vec2 q=p+fl*62.+vec2(uT*.9,uT*.5); vec2 c1=cellE(q*.038); float far=smoothstep(120.,900.,L); vec2 c2=far<1.?cellE(q*.155+fl*2.):vec2(.4,.5);
          vec2 suv=(vW.xz-uB.xy)/(2.*uB.z)+.5; float sh=1.; if(all(lessThan(abs(suv-.5),vec2(.499)))) sh=texture2D(uShore,suv).r; float sd=sh*170.;
          float pulse=.75+.25*sin(uT*.7+c1.y*20.+p.x*.01); float open=smoothstep(.50,.70,fb2(p*.0085+fl+uT*.006)); float rim=smoothstep(20.,1.,sd+fb2(p*.09)*9.);
          float w1=.045+.16*open+.10*rim; float k1=1.-smoothstep(w1*.25,w1,c1.x),k2=(1.-smoothstep(.0,.10,c2.x))*.55*(1.-far); float heat=clamp(max(k1,k2*(.35+.65*open))+open*.55*fb2(q*.05-uT*.03)+rim*.55,0.,1.4)*pulse;
          vec3 crust=mix(vec3(.030,.014,.020),vec3(.085,.040,.042),c1.y*.6+.4*vn2(q*1.1))*(.6+.8*smoothstep(.0,.30,c1.x)); float shd=1.;
          #if NUM_SUN_LIGHT_SHADOWS > 0
          shd=getSunShadow(sunShadowMap[0],sunLightShadows[0],0);
          #endif
          crust*=mix(.6,1.5,shd); vec3 hot=mix(vec3(1.05,.075,.012),vec3(3.6,.85,.07),smoothstep(.25,.80,heat)); hot=mix(hot,vec3(6.2,3.1,.60),smoothstep(.85,1.25,heat)); vec3 lc=mix(crust,hot,smoothstep(.06,.42,heat)); lc+=vec3(.42,.055,.012)*(.25+.75*open)*pulse;
          vec4 lf=aerial(vW,cameraPosition); gl_FragColor=vec4(mix(lc,lf.rgb,lf.a),1.); return; }`;
// 海冰：成片的浮冰蓋在暗色海水上，裂縫裡看得到水
const ICE = `{ vec2 q=p+vec2(uT*.10,uT*.05); float cov=smoothstep(.43,.56,fb2(p*.0052+3.)+.10*(fb2(p*.03)-.5)+.10*smoothstep(80.,10.,sd)); vec2 c1=cellE(q*.040+fb2(q*.03)*.8),c2=cellE(q*.013+2.); float w=mix(.32,.035,cov); float ic=smoothstep(w,w+.03,c1.x)*step(.16,c1.y+cov)*smoothstep(.02,.05,c2.x); float rimw=smoothstep(w+.09,w+.02,c1.x)*ic; vec3 ice=mix(vec3(.40,.62,.86),vec3(.80,.92,1.06),.35+.65*fb2(q*.32))*(.80+.30*c1.y); ice=mix(ice,vec3(.10,.46,.66),rimw*.75); ice*=mix(.45,.98,shd)*.80; ice+=refl*.10; float gl=pow(max(dot(normalize(vec3(-S.x*.2,1.,-S.y*.2)),normalize(V+SUN_DIR)),0.),180.)*shd; ice+=vec3(.7,.9,1.2)*gl; col=mix(col,ice,ic*.96); }`;
export class Ocean {
  // bounds：岸線距離圖涵蓋的範圍（中心與半寬），每張地圖不同
  constructor(renderer, scene, bounds = { x: -1000, z: -560, h: 1500 }) {
    this.r = renderer; this.casc = [{ size: 190, w: waves(190, 1.6, 26, .72, 5) }, { size: 27.3, w: waves(27.3, 1.8, 30, .125, 11, [-0.5, .85]) }];
    for (const c of this.casc) {
      c.rt = new THREE.WebGLRenderTarget(N, N, { count: 2, type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 8 });
      for (const t of c.rt.textures) { t.generateMipmaps = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; }
      c.q = new FSQ(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { uW: { value: c.w.map(w => new THREE.Vector4(w[0], w[1], w[2], w[3])) }, uO: { value: c.w.map(w => w[4]) }, uT: { value: 0 }, uS: { value: c.size } },
        vertexShader: `out vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader: `layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; in vec2 vUv; uniform vec4 uW[${NW}]; uniform float uO[${NW}]; uniform float uT,uS;
        void main(){ vec3 D=vec3(0.); vec2 S=vec2(0.); float jx=0.,jz=0.,jxz=0.; const float Q=1.0;
          for(int i=0;i<${NW};i++){ vec4 w=uW[i]; vec2 k=w.xy*6.2831853/uS; float kl=length(k); vec2 kd=k/kl; float ph=dot(w.xy,vUv)*6.2831853-uO[i]*uT+w.w; float c=cos(ph),s=sin(ph);
            D.y+=w.z*c; D.xz-=Q*kd*w.z*s; S-=k*w.z*s; jx-=Q*kd.x*k.x*w.z*c; jz-=Q*kd.y*k.y*w.z*c; jxz-=Q*kd.x*k.y*w.z*c; }
          float J=(1.+jx)*(1.+jz)-jxz*jxz; o0=vec4(D,J); o1=vec4(S/(vec2(1.)+vec2(jx,jz)*.6),dot(S,S),1.); }` }));
    }
    // 岸線距離圖（MIN 混合）
    this.shoreRT = new THREE.WebGLRenderTarget(1536, 1536, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter }); this.shoreScene = new THREE.Scene();
    this.bounds = bounds;
    const h = Math.max(2, 2);
    this.reflRT = new THREE.WebGLRenderTarget(1280, 720, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.reflCam = new THREE.PerspectiveCamera(); this.reflCam.layers.set(0);
    const rings = 420, seg = 420, pos = [], idx = []; for (let i = 0; i <= rings; i++) { const t = i / rings, rad = 1.2 * Math.pow(9000 / 1.2, Math.pow(t, .82)); for (let j = 0; j < seg; j++) { const a = (j + (i & 1) * .5) / seg * Math.PI * 2; pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad); } }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg, c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
    const U = this.u = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, {}]); Object.assign(U, SKY_U, { uD0: { value: null }, uN0: { value: null }, uD1: { value: null }, uN1: { value: null }, uC: { value: new THREE.Vector2() }, uT: { value: 0 }, uShore: { value: this.shoreRT.texture }, uB: { value: new THREE.Vector3(this.bounds.x, this.bounds.z, this.bounds.h) }, uRefl: { value: this.reflRT.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uWake: { value: new THREE.Vector4(0, -999, 0, 0) } });
    this.mat = new THREE.ShaderMaterial({ lights: true, uniforms: U, vertexShader: `
        #include <common>
        #include <shadowmap_pars_vertex>
        uniform sampler2D uD0,uD1; uniform vec2 uC; varying vec3 vW; varying float vH; varying vec2 vP;
        void main(){ vec2 p=position.xz+uC; float r=length(position.xz); vec3 d=textureLod(uD0,p/190.,max(0.,log2(r/160.))).xyz*(1.-smoothstep(1500.,5000.,r)); vec3 d1=textureLod(uD1,p/27.3,max(0.,log2(r/14.))).xyz*(1.-smoothstep(60.,220.,r));
          ${A.amp === 1 ? '' : `d*=${gf(A.amp)}; d1*=${gf(Math.min(1, A.amp * 1.6))}; `}vec3 w=vec3(p.x,0.,p.y)+d+d1; vH=d.y; vP=p; vW=w; vec4 worldPosition=vec4(w,1.); vec4 mvPosition=viewMatrix*worldPosition; vec3 transformedNormal=mat3(viewMatrix)*vec3(0.,1.,0.);
          #define HAS_NORMAL
          #include <shadowmap_vertex>
          gl_Position=projectionMatrix*mvPosition; }`,
      fragmentShader: `
        #include <common>
        #include <packing>
        #include <lights_pars_begin>
        #include <shadowmap_pars_fragment>
        ${GLSL_SKY}${GLSL_NOISE}
        uniform sampler2D uN0,uN1,uD0,uD1,uShore,uRefl; uniform vec3 uB; uniform float uT; uniform vec2 uRes; varying vec3 vW; varying float vH; varying vec2 vP;
        ${CELL}
        void main(){ vec3 V=cameraPosition-vW; float L=length(V); V/=L; vec2 p=vP;
          ${A.kind === 'lava' ? LAVA : ''}
          vec3 s0=texture2D(uN0,p/190.).xyz; vec3 s1=texture2D(uN1,p/27.3).xyz; vec2 rp=mat2(.8,-.6,.6,.8)*p; vec3 s2=texture2D(uN1,rp/7.1+vec2(uT*.013,0.)).xyz; vec3 s3=texture2D(uN0,rp/83.).xyz;
          float fd=1./(1.+L*.0016); vec2 S=s0.xy*1.0+s1.xy*1.05*fd+(mat2(.8,.6,-.6,.8)*s2.xy)*.80*fd/(1.+L*.012)+(mat2(.8,.6,-.6,.8)*s3.xy)*.35+texture2D(uN1,mat2(.35,.94,-.94,.35)*p/2.9-vec2(uT*.03,uT*.021)).xy*.42/(1.+L*.035);
          vec3 Ng=normalize(vec3(-S.x*${gf(Math.min(1, A.amp * 1.7))},1.,-S.y*${gf(Math.min(1, A.amp * 1.7))})); float var=max(0.,(s0.z-dot(s0.xy,s0.xy))+(s1.z-dot(s1.xy,s1.xy)))*.5; 
          vec2 suv=(vW.xz-uB.xy)/(2.*uB.z)+.5; float sh=1.; if(all(lessThan(abs(suv-.5),vec2(.499)))) sh=texture2D(uShore,suv).r; 
          float nv=clamp(dot(Ng,V),.02,1.); float F=${gf(A.f0)}+${gf(1 - A.f0)}*pow(1.-nv,5.); F*=mix(1.,.62,smoothstep(200.,3000.,L));
          vec3 R=reflect(-V,Ng); R.y=abs(R.y)+.01; R=normalize(R); vec3 refl=skyFull(R,2.5+2.*smoothstep(300.,3000.,L));
          vec2 ruv=gl_FragCoord.xy/uRes; vec4 pr=textureLod(uRefl,vec2(ruv.x,1.-ruv.y)+Ng.xz*vec2(.055,-.10)*(1./(1.+L*.0008)),1.2+L*.0004); refl=mix(refl,pr.rgb/max(pr.a,.001),clamp(pr.a,0.,1.));
          // 水體色：岸邊淺綠松 -> 外海藍綠
          float dp=smoothstep(0.,1.,sh); float pat=fb2(p*.006+uT*.004); vec3 shallow=${gv(A.shallow)},mid=${gv(A.mid)},deep=${gv(A.deep)};
          vec3 body=mix(shallow,mid,smoothstep(.02,.34,dp+pat*.12-.06)); body=mix(body,deep,smoothstep(.30,1.05,dp+pat*.35-.17)); 
          float sss=pow(max(dot(V,-normalize(vec3(SUN_DIR.x,-.1,SUN_DIR.z))),0.),3.)*max(vH*.7+.35,0.)*.6+max(vH,0.)*.28; body+=${gv(A.sss)}*sss*(1.-.45*dp);
          vec2 cq=p*.21+Ng.xz*1.6; float c1=1.-abs(2.*vn2(cq+vec2(uT*.16,uT*.05))-1.),c2=1.-abs(2.*vn2(cq*1.37+vec2(-uT*.11,uT*.13)+4.)-1.); float caus=pow(c1*c2,3.2)*(1.-smoothstep(.03,.40,dp))/(1.+L*.008);
          float shd=1.;
          #if NUM_SUN_LIGHT_SHADOWS > 0
          shd=getSunShadow(sunShadowMap[0],sunLightShadows[0],0);
          #endif
          body+=${gv(A.caus)}*caus*shd; body*=mix(.55,1.,shd);
          // 太陽閃光 GGX
          vec3 Hh=normalize(V+SUN_DIR); float a=clamp(.10+sqrt(var)*.5+L*.00006,.08,.34); a*=a; float nh=max(dot(Ng,Hh),0.); float dd=nh*nh*(a*a-1.)+1.; float spec=a*a/(3.14159*dd*dd); spec*=(.02+.98*pow(1.-max(dot(V,Hh),0.),5.))*.25/max(nv,.12); 
          vec3 col=body*(1.-F)+refl*F+vec3(1.,.90,.72)*min(spec*5.,14.)*shd${A.spec === 1 ? '' : '*' + gf(A.spec)};
          // 浪花：白帽 + 岸邊碎浪帶
          float J=texture2D(uD0,p/190.).a,J1=texture2D(uD1,p/27.3).a; float n1=fb2(p*.55+vec2(uT*.12,-uT*.07)),n2=vn2(p*2.3-uT*.25); float cap=smoothstep(.62,.18,J+n1*.55-.22)*(.55+.45*n2);
          float sd=sh*170.; float wob=fb2(p*.07)*10.; float band=0.; for(int i=0;i<3;i++){ float ph=fract(uT*.07+float(i)/3.); float c=mix(26.,-1.,ph); band+=smoothstep(3.2,0.,abs(sd-c+wob-5.))*ph*smoothstep(1.,.85,ph);} 
          float edge=smoothstep(8.5,1.,sd+wob*.55-2.); float foam=clamp(max(cap*.85,(band*.8+edge)*smoothstep(.30,.62,n1*.75+n2*.35+edge*.22)),0.,1.); { vec2 lq=p*.105+vec2(fb2(p*.05+uT*.02),fb2(p*.05+9.))*2.4; float rl=1.-abs(2.*fb2(lq+uT*.015)-1.); float lace=smoothstep(.90,.99,rl)*smoothstep(.40,.66,fb2(p*.021+uT*.01+5.))*(.45+.55*n2); foam=max(foam,lace*.34*(1.-smoothstep(50.,380.,L))*(1.-.65*dp)); } foam*=1./(1.+L*.00035);
          col=mix(col,${gv(A.foam)}*mix(.55,1.12,shd),foam*.93);
          ${A.kind === 'ice' ? ICE : ''}
          vec4 af=aerial(vW,cameraPosition); col=mix(col,af.rgb,af.a); gl_FragColor=vec4(col,1.); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.layers.set(2); this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  addShore(contour) { // contour: [[x,z,nx,nz],...] 由島嶼實際的 y=0 交線產生
    const pos = [], v = [], idx = [], n = contour.length; let cx = 0, cz = 0; for (const c of contour) { cx += c[0] / n; cz += c[1] / n; } pos.push(cx, 0, cz); v.push(0);
    for (const c of contour) { pos.push(c[0], 0, c[1]); v.push(0); } for (const c of contour) { pos.push(c[0] + c[2] * 170, 0, c[1] + c[3] * 170); v.push(1); }
    for (let i = 0; i < n; i++) { const a = 1 + i, b = 1 + (i + 1) % n; idx.push(0, a, b, a, a + n, b, b, a + n, b + n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('v', new THREE.Float32BufferAttribute(v, 1)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uB: { value: new THREE.Vector3(this.bounds.x, this.bounds.z, this.bounds.h) } },
      vertexShader: `attribute float v; varying float vv; uniform vec3 uB; void main(){vv=v; vec2 p=(position.xz-uB.xy)/uB.z; gl_Position=vec4(p,0.,1.);}`, fragmentShader: `varying float vv; void main(){gl_FragColor=vec4(vv,0.,0.,1.);}` })); m.frustumCulled = false; this.shoreScene.add(m);
  }
  bakeShore() { const r = this.r; const c = new THREE.Color(); r.getClearColor(c); const a = r.getClearAlpha(); r.setRenderTarget(this.shoreRT); r.setClearColor(0xffffff, 1); r.clear(); const ac = r.autoClear; r.autoClear = false; r.render(this.shoreScene, new THREE.Camera()); r.autoClear = ac; r.setRenderTarget(null); r.setClearColor(c, a); }
  update(t, cam, w, h) {
    for (const c of this.casc) { c.q.m.material.uniforms.uT.value = t; c.q.render(this.r, c.rt); }
    const U = this.u; U.uD0.value = this.casc[0].rt.textures[0]; U.uN0.value = this.casc[0].rt.textures[1]; U.uD1.value = this.casc[1].rt.textures[0]; U.uN1.value = this.casc[1].rt.textures[1]; U.uC.value.set(cam.position.x, cam.position.z); U.uT.value = t; U.uRes.value.set(w, h); this.r.setRenderTarget(null);
  }
  reflect(scene, cam) {
    const c = this.reflCam, r = this.r; const M = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    cam.updateMatrixWorld(); c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false;
    // 鏡射相機：世界鏡射後再翻轉影像 x，維持三角形繞向
    const F = new THREE.Matrix4().makeScale(1, -1, 1); c.matrixWorld.multiplyMatrices(M, cam.matrixWorld).multiply(F); c.matrixWorldInverse.copy(c.matrixWorld).invert(); 
    // 影像上下相反：把投影的 y 翻回來會改變繞向，故改在取樣端不翻、在投影矩陣翻並切換 frontFace
    c.projectionMatrix.copy(cam.projectionMatrix); 
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.3).applyMatrix4(c.matrixWorldInverse); const cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const e = c.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const sa = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.reflRT); r.setClearColor(0, 0); r.clear(); r.render(scene, c); r.shadowMap.autoUpdate = sa; r.setRenderTarget(null);
  }
}
