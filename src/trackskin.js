// 三張新地圖的路面、路緣與結構材質：龍骨火山＝龜裂玄武岩、極光嘉年華＝壓雪與拐杖糖、霓虹夜市＝濕柏油與跑馬燈
// 介面和 track.js 的 makeTrackMaterials 相同（deck、shell、under、inst、rusty），幾何完全共用
import * as THREE from 'three';
import { GLSL_NOISE } from './util.js'; import { patch, N_FROM } from './track.js'; import { TH } from './theme.js';
export const SKIN_U = { uT: { value: 0 } };
const F1 = v => v.toFixed(1);
const CELL = `vec2 cel(vec2 p){ vec2 n=floor(p),f=fract(p),mg,mr; float md=8.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),o=h22(n+g)*.8+.1; vec2 r=g+o-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; } } md=8.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=mg+vec2(i,j),o=h22(n+g)*.8+.1; vec2 r=g+o-f; if(dot(mr-r,mr-r)>.00001) md=min(md,dot(.5*(mr+r),normalize(r-mr))); } return vec2(md,h21(n+mg+3.7)); }`;
// 路面：輸出 col（底色）、em（自發光）、gR（粗糙度）、bn（法線擾動）
const DECK = {
  volcano: `vec2 c=cel(p*vec2(.60,.46)); float hz1=smoothstep(.47,.64,fb2(p*vec2(.075,.028)+11.)); float lum=.8+.45*vn2(p*7.)-.2*vn2(p*1.7); col=mix(vec3(.105,.085,.115),vec3(.215,.165,.190),c.y)*lum; float ck=1.-smoothstep(.010,.042+fw*.8,c.x); float side=smoothstep(4.4,6.9,ad+fb2(p*.4)*1.6-.8);
    float pul=.72+.28*sin(uT*1.6+s*.11+c.y*7.); float mid=smoothstep(1.2,5.6,ad); em=vec3(2.5,.42,.045)*ck*clamp(hz1*.55*(.35+.65*mid)+side*.62+.03,0.,1.)*pul/(1.+fw*6.); em+=vec3(.42,.05,.01)*(hz1*.4+side*.6)*mid*(1.-smoothstep(.0,.30,c.x))*.5*pul; col*=1.-ck*.6;
    float sc=length(vec2(fract(s/1.05+.5*step(.5,fract((ad-5.15)/1.30)))-.5,fract((ad-5.15)/.65)-.15)); float band=smoothstep(5.10,5.16,ad); col=mix(col,mix(vec3(.30,.075,.045),vec3(.62,.20,.075),smoothstep(.52,.20,sc)),band*.85); em+=vec3(.9,.16,.03)*band*smoothstep(.05,.0,abs(sc-.52))*.35;
    line=vec3(1.,.72,.34); gR=mix(.86,.62,c.y); bn=vec2(dFdx(c.x),dFdy(c.x)); roughk=1.;`,
  snow: `float ice=0.; ICEZ vec2 c=cel(p*vec2(.34,.20)); float gro=.5+.5*sin(d*17.); float dr=smoothstep(4.2,7.0,ad+fb2(p*.33)*2.4-1.2); float comp=smoothstep(.40,.66,fb2(p*vec2(.5,.05)+2.)); vec3 sn=mix(vec3(.70,.80,.97),vec3(.90,.95,1.04),.35+.65*fb2(p*.7)); sn*=1.-.13*gro*(1.-dr)/(1.+fwd*9.); sn=mix(sn,sn*vec3(.80,.88,1.),comp*.5*(1.-dr)); float spk=step(.985,h21(floor(p*22.)))/(1.+fw*40.); sn+=spk*.5;
    float ck=1.-smoothstep(.0,.030+fw*.6,c.x); vec3 ic=mix(vec3(.045,.30,.50),vec3(.30,.70,.90),fb2(p*.30+c.y*2.)); ic+=vec3(.75,.95,1.1)*ck*.55/(1.+fw*5.); ic+=vec3(.35,.6,.8)*smoothstep(.62,.80,vn2(p*vec2(.9,3.)))*.25; float ib=smoothstep(.35,.65,ice+.35*(fb2(p*.5)-.5)*step(.01,ice)*step(ice,.99)); ib*=1.-dr*.85; col=mix(sn,ic,ib); em=vec3(.02,.20,.32)*ib*.55; float chv=fract(s/9.-ad*.12); em+=vec3(.10,.85,1.25)*ib*smoothstep(.0,.06,chv)*smoothstep(.14,.08,chv)*smoothstep(4.4,4.2,ad)*.42;
    line=mix(vec3(.88,.10,.13),vec3(.10,.34,.85),step(.5,fract(s/18.)))*1.; gR=mix(mix(.82,.62,comp),.055,ib); bn=vec2(cos(d*17.)*.16*(1.-dr)*(1.-ib)/(1.+fwd*14.),0.); roughk=1.-ib;`,
  night: `float gn=vn2(p*9.),pu=smoothstep(.44,.66,fb2(p*vec2(.16,.055)+31.)); col=vec3(.050,.048,.070)*(.65+.7*gn); col*=1.-.45*pu; float seam=1.-smoothstep(.02,.05+fw,abs(fract(s/8.)-.5)*8.-3.96>0.?0.:1.); col*=1.-.4*seam; float lft=step(d,0.); vec3 nc=mix(vec3(.05,1.55,2.4),vec3(2.6,.18,1.25),lft);
    float e1=smoothstep(.10+fwd,.05,abs(ad-5.85)); em=nc*e1*1.1; em+=nc*exp(-abs(ad-5.85)*2.2)*.055; float dq=fract(s/2.4); float dots=smoothstep(.17,.10,length(vec2((dq-.5)*2.4,ad-6.22))); float run=pow(.5+.5*sin(s*.22-uT*7.),6.); em+=mix(vec3(2.,1.2,.3),vec3(2.6,2.2,1.4),run)*dots*(.25+run*1.2);
    float cd=smoothstep(.10+fwd,.06,ad)*step(fract(s/9.),.42); em+=vec3(1.9,1.25,.18)*cd*.75; float sm=fb2(vec2(d*.45,s*.018)+vec2(0.,uT*.02)); em+=mix(vec3(.30,.02,.16),vec3(.02,.13,.26),smoothstep(.40,.60,sm))*pu*.34; gR=mix(.46,.055,pu); bn=(vec2(vn2(p*14.),vn2(p*14.+5.))-.5)*.10*(1.-pu*.8); line=vec3(0.); roughk=1.;`
};
const CURB = {
  volcano: `float hh=vT.z,u=vUvv.x; vec2 c=cel(vec2(s*.42,u*1.1+3.)); if(hh>.70){ col=mix(vec3(.80,.66,.47),vec3(.93,.83,.66),vn2(vec2(s*3.,u*4.)))*(.75+.25*smoothstep(.0,.25,abs(fract(s/4.)-.5))); gR=.55; } else { col=mix(vec3(.105,.070,.082),vec3(.215,.140,.140),c.y); col*=.75+.4*smoothstep(.0,.18,c.x); float g=1.-smoothstep(.0,.05,c.x); float zone=smoothstep(.46,.62,fb2(vec2(s*.05,3.))); em=vec3(2.6,.42,.05)*g*zone*.8/(1.+fw*5.); if(hh>.24){ float t=step(.5,fract(s/5.)); col=mix(vec3(.86,.72,.52),vec3(.62,.13,.05),t); col*=.8+.3*vn2(vec2(s*2.,u*5.)); } gR=.8; } em+=vec3(1.,.22,.05)*exp(-max(vWP.y,0.)/16.)*.35*(1.-.5*vWN.y);`,
  snow: `float hh=vT.z,u=vUvv.x; float a=(s+u*1.15)/2.5; float w=fwidth(a); float t=smoothstep(.25-w,.25+w,abs(fract(a)-.5)); t=mix(t,.5,clamp(w*1.6,0.,1.)); vec3 cane=mix(vec3(.93,.95,.98),vec3(.86,.045,.075),t); if(hh>-.10){ col=cane; gR=.20; } else { float k=vn2(vec2(s*1.6,2.)); float ici=smoothstep(.0,.08,-hh-.10-.75*k*k); col=mix(vec3(.90,.96,1.04),mix(vec3(.10,.24,.52),vec3(.16,.34,.66),step(.5,fract(s/6.))),ici); gR=mix(.6,.35,ici); } float sc=smoothstep(.55,.85,vWN.y+(fb2(vec2(s*.8,u*2.))-.5)*.9)*step(.2,hh)*step(hh,.70); col=mix(col,vec3(.90,.95,1.04),sc*.85); gR=mix(gR,.8,sc);`,
  night: `float hh=vT.z,u=vUvv.x; vec3 nc=vT.x<0.?vec3(2.7,.16,1.20):vec3(.04,1.50,2.5); col=vec3(.050,.048,.085); gR=.24; if(hh>.70){ col=vec3(.12,.12,.2); em=nc*(.50+.35*sin(s*.4-uT*5.)); } else if(hh>.24){ float r=pow(.5+.5*sin(s*.105-uT*3.2),10.); em=nc*(.55+1.5*r); } else if(hh<-.55){ float q=fract(s/3.2+abs(hh+1.05)*.9-uT*.75); float ar=smoothstep(.0,.05+fw*.3,q)*smoothstep(.42,.36,q); float seg=step(.45,vn2(vec2(floor(s/38.),7.))); em=mix(nc,vec3(2.3,1.3,.12),seg)*ar*.62; }`
};
const UNDER = {
  volcano: `vec2 c=cel(vec2(s*.20,vUvv.x*.55)); col=mix(vec3(.085,.055,.066),vec3(.165,.105,.105),c.y); em=vec3(2.4,.40,.05)*(1.-smoothstep(.0,.05,c.x))*.55/(1.+fw*4.)+vec3(1.,.22,.05)*exp(-max(vWP.y,0.)/18.)*.55; gR=.85;`,
  snow: `col=mix(vec3(.20,.36,.64),vec3(.34,.54,.82),vn2(vec2(s*.12,vUvv.x*.4)))*(.8+.2*step(.06,abs(fract(s/6.)-.5))); gR=.42; em=vec3(.02,.06,.12);`,
  night: `col=vec3(.045,.045,.085); float m=smoothstep(.16,.10,abs(vT.x)); float b=step(.5,fract(s/12.)); em=mix(vec3(.05,1.2,2.2),vec3(2.2,.2,1.2),b)*(m*.9+.03); gR=.35;`
};
const STRUCT = { // [inst, rusty]
  volcano: [`col=mix(vec3(.50,.36,.25),vec3(.90,.78,.60),smoothstep(.28,.66,fb3(vWP*vec3(.35,.12,.35))+.20*vn3(vWP*2.2)))*(.72+.4*vColor.r); gR=.70; em=vec3(1.,.24,.05)*exp(-max(vWP.y,0.)/15.)*.55;`, `col=mix(vec3(.10,.062,.060),vec3(.25,.135,.095),fb3(vWP*.6))*1.2; gR=.55; gM=.35; em=vec3(1.,.24,.05)*exp(-max(vWP.y,0.)/15.)*.40;`],
  snow: [`col=mix(vec3(.46,.62,.88),vec3(.80,.89,1.0),smoothstep(.3,.7,fb3(vWP*.30))); float sc=smoothstep(.45,.75,vWN.y+(fb3(vWP*.9)-.5)*.6); col=mix(col,vec3(.93,.97,1.05),sc); gR=mix(.35,.85,sc);`, `col=vec3(.72,.055,.085)*(.8+.3*fb3(vWP*.8)); float sc=smoothstep(.55,.80,vWN.y+(fb3(vWP*.9)-.5)*.5); col=mix(col,vec3(.93,.97,1.05),sc); gR=mix(.30,.85,sc);`],
  night: [`col=vec3(.105,.10,.185)*(.75+.45*fb3(vWP*.4)); gR=.34; gM=.55;`, `col=vec3(.21,.095,.26)*(.8+.3*fb3(vWP*.5)); gR=.36; gM=.45;`]
};
const RIM = { volcano: 'vec3(.55,.16,.05)', snow: 'vec3(.16,.34,.60)', night: 'vec3(.40,.14,.55)' };
// 共同外殼：頂點把里程座標、世界座標、法線傳下去；片段先跑主題程式再套進標準材質
function skin(kind, code, key, extra = '') {
  const sweep = kind !== 'inst';
  return patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: kind === 'inst' ? 1 : 0, vertexColors: true }), sh => {
    sh.uniforms.uT = SKIN_U.uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${sweep ? 'attribute vec3 trk; varying vec2 vUvv;' : ''} varying vec3 vT,vWP,vWN;`).replace('#include <begin_vertex>', `#include <begin_vertex>\n vec4 wp4=vec4(position,1.); vec3 wn=objectNormal;\n#ifdef USE_INSTANCING\n wp4=instanceMatrix*wp4; wn=mat3(instanceMatrix)*wn;\n#endif\n vWP=(modelMatrix*wp4).xyz; vWN=normalize(mat3(modelMatrix)*wn); ${sweep ? 'vT=trk; vUvv=uv;' : 'vT=vec3(0.);'}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vT,vWP,vWN; ${sweep ? 'varying vec2 vUvv;' : ''} uniform float uT; float gR=.6,gM=0.; vec3 gE=vec3(0.),gN=vec3(0.,0.,1.); ${GLSL_NOISE}${N_FROM}${CELL}`)
      .replace('#include <map_fragment>', `{ float d=vT.x,s=vT.y,ad=abs(d); vec2 p=vec2(d,s),bn=vec2(0.); float fw=fwidth(s)*.7+.001,fwd=fwidth(d)*.7+.001,roughk=1.; vec3 col=vec3(.5),em=vec3(0.),line=vec3(1.); ${code} ${extra} diffuseColor.rgb*=col*vColor.r; gE=em; gN=normalize(vec3(bn,1.)); }`)
      .replace('#include <color_fragment>', '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', kind === 'deck' ? 'normal=nmap(normal,vT.xy/5.5,gN,1.);' : '')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=gE; { float rf=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.); totalEmissiveRadiance+=${RIM[TH.id]}*rf*${kind === 'deck' ? '.0' : '.55'}; }`);
  }, key);
}
export function themeTrackMaterials(main, level) {
  const id = TH.id, HZ = main.gaps.map(([a, b]) => `hz=max(hz,max(step(${F1(a - 11)},s)*step(s,${F1(a)}),step(${F1(b)},s)*step(s,${F1(b + 7)})));`).join(''), CH = main.loops.map(l => `if(s>${F1(l.s0 - 78)}&&s<${F1(l.s0 - 6)}){ float q=fract((${F1(l.s0)}-s)/12.)*12.-ad*.95; ch=max(ch,smoothstep(0.,.10+fw,q)*smoothstep(1.7+fw,1.6,q)*smoothstep(4.0,3.9,ad)); }`).join('');
  const ICEZ = level.ice.map(([a, b]) => `ice=max(ice,smoothstep(${F1(a - 5)},${F1(a + 5)},s)*smoothstep(${F1(b + 5)},${F1(b - 5)},s));`).join('');
  const col = { volcano: ['vec3(1.,.80,.48)', 'vec3(1.8,.55,.08)', '.35'], snow: ['vec3(.90,.09,.13)', 'vec3(.9,.10,.14)', '.10'], night: ['vec3(.05)', 'vec3(2.6,1.5,.15)', '1.'] }[id];
  // 標線、迴圈前的箭頭、斷橋邊的斜紋：三張圖共用同一套位置
  const marks = `float ch=0.,hz=0.; ${CH} ${HZ} ${id === 'night' ? '' : `float ed=smoothstep(.10+fwd,.06,abs(ad-${id === 'volcano' ? '5.02' : '5.85'})); float cd=smoothstep(.10+fwd,.06,ad)*step(fract(s/9.),.5); float wk=smoothstep(.25,.6,fb2(p*1.6)); col=mix(col,line,(ed*.9+cd*.8)*(.55+.45*wk));`} col=mix(col,${col[0]},ch*.92); em+=${col[1]}*ch*${col[2]}*(.7+.3*sin(uT*6.-s*.5)); float zs=smoothstep(.47-fwd*.4,.5,abs(fract((ad+s)/2.6)-.5)*2.); vec3 zc=mix(vec3(.03),vec3(1.,.62,.05),zs); col=mix(col,zc,hz*.95); em=mix(em,zc*${id === 'night' ? '1.3' : '.25'},hz); gR=mix(gR,.6,max(hz,ch));`;
  return { deck: skin('deck', DECK[id].replace('ICEZ', ICEZ), 'deck-' + id, marks), shell: skin('shell', CURB[id], 'shell-' + id), under: skin('shell', UNDER[id], 'under-' + id), inst: skin('inst', STRUCT[id][0], 'inst-' + id), rusty: skin('inst', STRUCT[id][1], 'rusty-' + id) };
}
