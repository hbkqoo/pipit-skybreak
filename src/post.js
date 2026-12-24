// 後製：MSAA HDR → 半解析 AO → 速度模糊（相機重投影，主角保持清晰）→ bloom → 光束 → 色調/調色 → FXAA
import * as THREE from 'three';
import { FSQ, fsMat, SUN, GLSL_ATMO } from './util.js'; import { TH, gv, gf } from './theme.js'; const G = TH.post;
const HF = THREE.HalfFloatType;
// 粒子/光帶在動態模糊之後才畫，用深度貼圖自行做遮擋與柔邊
export const FXU = { tD: { value: null }, uRes: { value: new THREE.Vector2(1, 1) } }; export const FXD = `uniform sampler2D tD; uniform vec2 uRes; float occ(){ float d=texture2D(tD,gl_FragCoord.xy/uRes).r; float n=.25,f=9500.; float a=2.*n*f/(f+n-(2.*d-1.)*(f-n)),b=2.*n*f/(f+n-(2.*gl_FragCoord.z-1.)*(f-n)); return smoothstep(-.02,.10,a-b)*smoothstep(.7,2.4,b); }\n`;
export class Post {
  constructor(r, w, h, opt = {}) {
    this.r = r; this.opt = { ao: 1, mb: 1, bloom: 1, rays: 1, ...opt }; this.pv = new THREE.Matrix4(); this.cur = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.first = true;
    const U = this.U = { tC: { value: null }, tD: { value: null }, tAO: { value: null }, tB: { value: null }, tR: { value: null }, uRes: { value: new THREE.Vector2() }, uTx: { value: new THREE.Vector2() }, uInv: { value: this.inv }, uPrev: { value: this.pv }, uP: { value: new THREE.Matrix4() }, uPI: { value: new THREE.Matrix4() }, uMB: { value: 1 }, uPl: { value: new THREE.Vector3() }, uPU: { value: new THREE.Vector3(0, 1, 0) }, uTl: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uT: { value: 0 }, uBoost: { value: 0 }, uFlash: { value: 0 }, uSlow: { value: 0 }, uAO: { value: 1 }, uCam: { value: new THREE.Vector3() }, uFr: { value: 0 } };
    const P = 'varying vec2 vUv; uniform sampler2D tC,tD,tAO,tB,tR; uniform vec2 uRes,uTx; uniform mat4 uInv,uPrev,uP,uPI; uniform float uMB,uT,uBoost,uFlash,uAO,uFr,uSlow; uniform vec3 uPl,uPU,uSun,uCam,uTl;\nfloat keep(vec3 rp){ vec3 a=uPU*1.4,b=uTl-uPl-a; float s=length(rp-a-b*clamp(dot(rp-a,b)/max(dot(b,b),1e-4),0.,1.)); return max((1.-smoothstep(1.9,2.7,length(rp))),1.-smoothstep(.45,.85,s))*smoothstep(.02,.16,dot(rp,uPU)); }\nfloat ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}\nvec3 vpos(vec2 uv){float d=texture2D(tD,uv).r; vec4 p=uPI*vec4(uv*2.-1.,d*2.-1.,1.); return p.xyz/p.w;}\n';
    this.m = {
      ao: fsMat(P + `void main(){ float d0=texture2D(tD,vUv).r; if(d0>=1.){gl_FragColor=vec4(1.,1e5,0.,1.);return;} vec3 p=vpos(vUv);
        if(-p.z>420.){gl_FragColor=vec4(1.,-p.z,0.,1.);return;}
        vec3 a=vpos(vUv+vec2(uTx.x,0.))-p,b=p-vpos(vUv-vec2(uTx.x,0.)),c=vpos(vUv+vec2(0.,uTx.y))-p,d=p-vpos(vUv-vec2(0.,uTx.y)); vec3 dx=abs(a.z)<abs(b.z)?a:b,dy=abs(c.z)<abs(d.z)?c:d; vec3 n=normalize(cross(dx,dy));
        float R=mix(.9,5.,smoothstep(8.,140.,-p.z)); float pr=clamp(R*uP[1][1]*.5/-p.z,.004,.16); float ph=ign(gl_FragCoord.xy)*6.2831; float o=0.; const int N=14; float asp=uRes.y/uRes.x;
        for(int i=0;i<N;i++){ float t=(float(i)+.5)/float(N); float an=ph+float(i)*2.39996; vec2 q=vUv+vec2(cos(an)*asp,sin(an))*pr*t; vec3 v=vpos(q)-p; float l2=dot(v,v); o+=max(0.,dot(v,n)-.012*-p.z*.12-.015)/(l2+.02)*smoothstep(R*R*1.6,R*R*.3,l2)*R*.55; }
        gl_FragColor=vec4(clamp(1.-o/float(N)*1.9,0.,1.),-p.z,0.,1.); }`, U),
      aob: fsMat(P + `void main(){ vec2 c=texture2D(tC,vUv).rg; float s=0.,w=0.; for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){ vec2 q=texture2D(tC,vUv+vec2(i,j)*uTx).rg; float k=exp(-abs(q.g-c.g)/(c.g*.02+.05)); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }`, U),
      mb: fsMat(P + GLSL_ATMO + `void main(){ float d=texture2D(tD,vUv).r; vec4 w=uInv*vec4(vUv*2.-1.,d*2.-1.,1.); w/=w.w; vec4 q=uPrev*w; vec2 v=vUv-(q.xy/q.w*.5+.5); 
        float dist=length(w.xyz-uCam); vec3 rp=w.xyz-uPl; float h=dot(rp,uPU); float pm=keep(rp); 
        v*=uMB*(1.-pm); float l=length(v*vec2(uRes.x/uRes.y,1.)); float mx=.045; if(l>mx) v*=mx/l; 
        vec3 c=texture2D(tC,vUv).rgb; 
        if(l*uRes.y>1.){ float j=ign(gl_FragCoord.xy+uFr*5.588)-.5; vec3 s=c; float ws=1.; const int N=11; float dc=dist;
          for(int i=0;i<N;i++){ float t=(float(i)+j+.5)/float(N)-.5; vec2 uv=clamp(vUv+v*t,vec2(.001),vec2(.999)); float dd=texture2D(tD,uv).r; vec4 ww=uInv*vec4(uv*2.-1.,dd*2.-1.,1.); ww/=ww.w; vec3 r2=ww.xyz-uPl; float p2=keep(r2); float k=1.-p2; s+=texture2D(tC,uv).rgb*k; ws+=k; } c=s/ws; }
        float ao=1.; if(uAO>0.&&d<1.){ ao=texture2D(tAO,vUv).r; ao=mix(ao,1.,smoothstep(120.,420.,dist)); ao=mix(1.,ao,uAO);} c*=mix(vec3(ao),vec3(1.),vec3(0.,.02,.05)*(1.-ao));
        gl_FragColor=vec4(min(c,vec3(60.)),1.); }`, U),
      pre: fsMat(P + `void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-1;i<=1;i+=2)for(int j=-1;j<=1;j+=2){ vec3 c=texture2D(tC,vUv+vec2(i,j)*uTx).rgb; float l=max(c.r,max(c.g,c.b)); float k=1./(1.+l); c*=smoothstep(1.05,2.6,l); s+=c*k; w+=k;} gl_FragColor=vec4(s/w,1.); }`, U),
      down: fsMat(P + `void main(){ vec3 c=texture2D(tC,vUv).rgb*.25; for(int i=-1;i<=1;i+=2)for(int j=-1;j<=1;j+=2){ c+=texture2D(tC,vUv+vec2(i,j)*uTx*1.).rgb*.125; c+=texture2D(tC,vUv+vec2(i,j)*uTx*2.).rgb*.0625;} gl_FragColor=vec4(c,1.); }`, U),
      up: fsMat(P + `void main(){ vec3 c=vec3(0.); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) c+=texture2D(tC,vUv+vec2(i,j)*uTx).rgb*float((2-abs(i))*(2-abs(j)))/16.; gl_FragColor=vec4(c,1.); }`, U, { blending: THREE.AdditiveBlending, transparent: true }),
      rays: fsMat(P + `void main(){ vec2 dv=(uSun.xy-vUv); float s=0.; float j=ign(gl_FragCoord.xy); const int N=28; float w=1.; for(int i=0;i<N;i++){ vec2 q=vUv+dv*(float(i)+j)/float(N)*.85; float d=texture2D(tD,q).r; vec3 c=texture2D(tC,q).rgb; float near=smoothstep(.75,0.,length((q-uSun.xy)*vec2(uRes.x/uRes.y,1.))); s+=(d>=1.?1.:0.)*near*min(dot(c,vec3(.33)),3.)*w; w*=.965; } gl_FragColor=vec4(vec3(s/float(N)),1.); }`, U),
      fin: fsMat(P + GLSL_ATMO + `
        vec3 gt(vec3 x){ const float P=1.,a=1.05,m=.24,l=.38,c=1.22,b=0.; float l0=((P-m)*l)/a; float S0=m+l0,S1=m+a*l0,C2=(a*P)/(P-S1),CP=-C2/P; vec3 w0=1.-smoothstep(vec3(0.),vec3(m),x),w2=step(vec3(m+l0),x),w1=1.-w0-w2; vec3 T=m*pow(x/m,vec3(c))+b,S=P-(P-S1)*exp(CP*(x-S0)),L=m+a*(x-m); return T*w0+L*w1+S*w2; }
        void main(){ vec2 c0=vUv-.5; float r2=dot(c0,c0); vec2 ca=c0*r2*(.0018+.0035*uBoost); vec3 c; c.r=texture2D(tC,vUv+ca).r; c.g=texture2D(tC,vUv).g; c.b=texture2D(tC,vUv-ca).b;
          vec3 b4=texture2D(tC,vUv+vec2(uTx.x,0.)).rgb+texture2D(tC,vUv-vec2(uTx.x,0.)).rgb+texture2D(tC,vUv+vec2(0.,uTx.y)).rgb+texture2D(tC,vUv-vec2(0.,uTx.y)).rgb; vec3 hp=c-b4*.25; c+=clamp(hp,-.12*(c+.1),.12*(c+.1))*.75; c=max(c,0.);
          c+=texture2D(tB,vUv).rgb*${gf(G.bloom)}; c+=${gv(G.ray)}*texture2D(tR,vUv).r*uSun.z*.27;
          c*=1.02; c=gt(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,${gf(G.sat)}),0.); 
          c=mix(c,c*c*(3.-2.*c),.14); c*=mix(${gv(G.lo)},${gv(G.hi)},smoothstep(.10,.78,l)); 
          if(uSlow>.001){ float e=uSlow*smoothstep(.015,.30,r2); vec3 g=vec3(l)*vec3(1.10,.96,.70); vec2 q=c0*vec2(uRes.x/uRes.y,1.); float rr=length(q),an=atan(q.x,q.y); float tk=smoothstep(.030,.012,abs(fract(an/6.28318*60.+.5)-.5)*rr*.9)*smoothstep(.60,.61,rr)*smoothstep(.66,.65,rr); c=mix(c,g,e*.78); c+=vec3(1.,.72,.28)*tk*uSlow*.35; } // 時間變慢：邊緣褪成舊黃銅色，浮出錶盤刻度
          c*=1.-r2*${gf(G.vig)}; c=mix(c,vec3(1.),uFlash); c=pow(clamp(c,0.,1.),vec3(1./2.2)); c+=(ign(gl_FragCoord.xy+fract(uT)*61.)-.5)*.010; gl_FragColor=vec4(c,dot(c,vec3(.299,.587,.114))); }`, U),
      fxaa: fsMat(P + `void main(){ vec2 px=uTx; vec4 M=texture2D(tC,vUv); float a=texture2D(tC,vUv+vec2(-.5,-.5)*px).a,b=texture2D(tC,vUv+vec2(.5,-.5)*px).a,c=texture2D(tC,vUv+vec2(-.5,.5)*px).a,d=texture2D(tC,vUv+vec2(.5,.5)*px).a; float mn=min(M.a,min(min(a,b),min(c,d))),mx=max(M.a,max(max(a,b),max(c,d))); if(mx-mn<max(.05,mx*.12)){gl_FragColor=vec4(M.rgb,1.);return;}
        vec2 dir=vec2(-((a+b)-(c+d)),((a+c)-(b+d))); float rd=max((a+b+c+d)*.03125,.0078); float rc=1./(min(abs(dir.x),abs(dir.y))+rd); dir=clamp(dir*rc,-8.,8.)*px; vec3 A=.5*(texture2D(tC,vUv+dir*(1./3.-.5)).rgb+texture2D(tC,vUv+dir*(2./3.-.5)).rgb); vec3 B=A*.5+.25*(texture2D(tC,vUv-dir*.5).rgb+texture2D(tC,vUv+dir*.5).rgb); float lb=dot(B,vec3(.299,.587,.114)); gl_FragColor=vec4((lb<mn||lb>mx)?A:B,1.); }`, U),
    };
    this.q = new FSQ(this.m.fin); this.resize(w, h);
  }
  resize(w, h) {
    this.w = w; this.h = h; for (const k of ['scene', 'aoA', 'aoB', 'mbR', 'ldr', 'ray']) this[k] && this[k].dispose(); (this.mips || []).forEach(m => m.dispose());
    const mk = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: HF, depthBuffer: false, ...o });
    const dt = new THREE.DepthTexture(w, h, THREE.FloatType); this.scene = mk(w, h, { samples: this.opt.msaa ?? 4, depthBuffer: true, depthTexture: dt });
    this.aoA = mk(w / 2, h / 2); this.aoB = mk(w / 2, h / 2); this.mbR = mk(w, h); this.ldr = mk(w, h, { type: THREE.UnsignedByteType }); this.ray = mk(w / 4, h / 4); this.mips = []; for (let i = 1; i <= 7; i++) this.mips.push(mk(w >> i, h >> i)); this.first = true;
  }
  pass(m, src, dst, tw, th) { if (src) this.U.tC.value = src.texture; this.U.uTx.value.set(1 / tw, 1 / th); this.q.render(this.r, dst, this.m[m]); }
  render(cam, st) {
    const { r, U, w, h } = this; const ac = r.autoClear; r.autoClear = false;
    this.cur.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.inv.copy(this.cur).invert(); if (this.first || st.cut) { this.pv.copy(this.cur); this.first = false; }
    U.uP.value.copy(cam.projectionMatrix); U.uPI.value.copy(cam.projectionMatrixInverse); U.tD.value = this.scene.depthTexture; U.uRes.value.set(w, h); U.uMB.value = this.opt.mb * (st.mb ?? 1); U.uPl.value.copy(st.pos); U.uPU.value.copy(st.up); U.uTl.value.copy(st.tail || st.pos); U.uT.value = st.t; U.uBoost.value = st.boost || 0; U.uFlash.value = st.flash || 0; U.uSlow.value = st.slow || 0; U.uAO.value = this.opt.ao; U.uCam.value.copy(cam.position); U.uFr.value = (U.uFr.value + 1) % 64;
    const s = SUN.clone().multiplyScalar(1000).add(cam.position).project(cam); const vis = s.z < 1 ? THREE.MathUtils.clamp(1.35 - Math.hypot(s.x, s.y) * .55, 0, 1) : 0; U.uSun.value.set(s.x * .5 + .5, s.y * .5 + .5, vis);
    if (this.opt.ao) { this.pass('ao', null, this.aoA, w / 2, h / 2); this.pass('aob', this.aoA, this.aoB, w / 2, h / 2); U.tAO.value = this.aoB.texture; }
    if (vis > 0 && this.opt.rays) this.pass('rays', this.scene, this.ray, w, h); else U.uSun.value.z = 0; U.tR.value = this.ray.texture;
    this.pass('mb', this.scene, this.mbR, w, h); this.pv.copy(this.cur); if (st.fx) { FXU.tD.value = this.scene.depthTexture; FXU.uRes.value.set(w, h); r.setRenderTarget(this.mbR); r.render(st.fx, cam); }
    this.pass('pre', this.mbR, this.mips[0], w, h); for (let i = 1; i < 7; i++) this.pass('down', this.mips[i - 1], this.mips[i], this.mips[i - 1].width, this.mips[i - 1].height);
    for (let i = 6; i > 0; i--) this.pass('up', this.mips[i], this.mips[i - 1], this.mips[i].width, this.mips[i].height); U.tB.value = this.mips[0].texture;
    this.pass('fin', this.mbR, this.ldr, w, h); this.pass('fxaa', this.ldr, null, w, h); r.autoClear = ac;
  }
}
