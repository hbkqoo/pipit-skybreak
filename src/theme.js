// 地圖外觀主題：天空、光線、海面、調色。在模組載入時就依目前的地圖決定，因為著色器字串都是載入時組好的；換地圖會重新載入頁面
// 只有顏色與開關，不依賴 three；景物在 worlds/，路面在 trackskin.js
import { mapById } from './maps.js';
const query = () => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(''); } };
const saved = () => { try { return JSON.parse(localStorage.getItem('pipit.cfg'))?.map; } catch { return null; } };
export const MAP_ID = typeof window === 'undefined' ? 'coast' : mapById(query().get('map') || saved()).id;

const COAST = {
  sun: [.40, .44, -.74], sunC: 0xffe2b4, sunI: 5.7, hemi: [0x9fd0ff, 0x4f8f78, .55], env: .84,
  zen: [.018, .125, .55], mid: [.050, .31, .95], hor: [.44, .77, 1.08], glow: [1, .76, .44], glowK: [.16, .42, 1.2],
  disk: 'smoothstep(.99985,.99993,m)*vec3(1.,.92,.75)*60.', extra: '',
  aer: { c0: [.34, .62, .92], c1: [1.10, .92, .68], k: 1, low: .30 },
  cloud: { s0: [1, .95, .86], s1: [1.05, .88, .68], a0: [.50, .62, .82], a1: [.74, .87, 1.05], sun: 7.4, amb: .56, cov: 0, cir: [.98, 1.02, 1.08], cirK: .42 },
  sea: { kind: 'water', amp: 1, shallow: [.075, .62, .56], mid: [.008, .300, .340], deep: [.002, .120, .215], sss: [.015, .26, .22], caus: [.20, .46, .36], foam: [.93, .99, 1.02], f0: .02, spec: 1, env: [.06, .25, .27], envAdd: [.17, .16, .12] },
  post: { bloom: .060, sat: 1.22, lo: [.965, 1, 1.045], hi: [1.065, 1.012, .905], vig: .42, ray: [1, .84, .58] },
  accent: '#1fd8c0'
};
// 星空：天頂方向的格點雜湊，只在天穹用
const STARS = `float sxH(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float sxN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(sxH(i),sxH(i+vec2(1,0)),f.x),mix(sxH(i+vec2(0,1)),sxH(i+vec2(1,1)),f.x),f.y);}
vec3 stars(vec3 d,float t){ if(d.y<.02) return vec3(0.); vec3 s=vec3(0.); for(int k=0;k<2;k++){ float R=k==0?70.:150.; vec2 p=d.xz/(1.+d.y)*R; vec2 i=floor(p),f=fract(p); float h=sxH(i+float(k)*17.); if(h>.86){ vec2 c=vec2(sxH(i+3.1),sxH(i+7.7))*.7+.15; float r=length(f-c); float tw=.65+.35*sin(t*(1.+h*3.)+h*90.); s+=mix(vec3(.75,.85,1.25),vec3(1.25,1.05,.8),sxH(i+5.))*smoothstep(.10,.0,r)*tw*(h-.80)*(k==0?9.:4.); } } return s*smoothstep(.02,.22,d.y); }
`;
const VOLCANO = {
  ...COAST, sun: [.52, .34, -.72], sunC: 0xffd0a0, sunI: 4.7, hemi: [0x9a7dff, 0xff6426, 1.05], env: .72,
  zen: [.040, .022, .150], mid: [.215, .060, .215], hor: [1.02, .315, .145], glow: [1.2, .55, .20], glowK: [.22, .45, 1.2], disk: 'smoothstep(.9990,.9994,m)*vec3(1.,.55,.20)*26.',
  aer: { c0: [.300, .105, .165], c1: [1.05, .46, .22], k: 1.15, low: .34 },
  cloud: { s0: [1, .52, .30], s1: [1.25, .55, .22], a0: [.34, .09, .11], a1: [.20, .11, .24], sun: 4.6, amb: .66, cov: .04, cir: [1.0, .40, .34], cirK: .5 },
  sea: { ...COAST.sea, kind: 'lava', amp: .20, env: [.55, .13, .03], envAdd: [.55, .16, .04] },
  post: { bloom: .075, sat: 1.20, lo: [.98, .97, 1.08], hi: [1.03, 1, .95], vig: .42, ray: [1, .55, .25] }, accent: '#ff7a2b'
};
const SNOW = {
  ...COAST, sun: [.38, .50, -.66], sunC: 0xc6dcff, sunI: 3.3, hemi: [0x7fb4ff, 0xa8dcff, 1.08], env: 1.2,
  zen: [.010, .020, .085], mid: [.022, .070, .215], hor: [.115, .290, .470], glow: [.55, .75, 1.1], glowK: [.10, .30, 1.0], disk: '(smoothstep(.99930,.99945,m)*vec3(1.,1.02,1.08)*5.5+pow(max(m,0.),900.)*vec3(.5,.7,1.)*1.2)',
  // 極光：沿視線往上取幾層帶狀雜訊，下緣亮、往上拉成淡紫。天穹取 16 層，海面倒影取 5 層就夠
  extra: STARS + `float auR(vec2 p,float t){ p.x+=1.7*sxN(p*.42+vec2(t*.03,-t*.02)); float n=1.-abs(2.*sxN(vec2(p.x*.75+t*.018,p.y*.22))-1.); float r=sxN(vec2(p.x*5.5+t*.12,p.y*.8)); return pow(n,7.)*(.55+.65*r)*smoothstep(.22,.62,sxN(p*.16+9.)); }
vec3 aurora(vec3 d,float t,int N){ if(d.y<.03) return vec3(0.); vec3 s=vec3(0.); float fn=float(N); for(int i=0;i<16;i++){ if(i>=N) break; float k=(float(i)+.5)/fn; float h=1.+k*1.05; vec2 p=d.xz/(d.y+.16)*h*1.5; float a=auR(p,t); vec3 c=mix(vec3(.10,1.55,.72),mix(vec3(.10,.95,1.35),vec3(1.15,.25,1.30),smoothstep(.45,1.,k)),smoothstep(.12,.55,k)); s+=c*a*exp(-k*2.4); } return s*(4.6/fn)*smoothstep(.03,.24,d.y); }
vec3 skyExtra(vec3 d,float t,int N){ return aurora(d,t,N)+(N>8?stars(d,t):vec3(0.)); }
`,
  aer: { c0: [.095, .235, .400], c1: [.30, .52, .80], k: 1.05, low: .34 },
  cloud: { s0: [.62, .76, 1], s1: [.8, .9, 1.1], a0: [.045, .085, .17], a1: [.075, .14, .25], sun: 1.6, amb: .7, cov: -.075, cir: [.2, .32, .5], cirK: .22 },
  sea: { ...COAST.sea, kind: 'ice', amp: .34, shallow: [.05, .36, .46], mid: [.010, .125, .215], deep: [.004, .045, .110], sss: [.01, .10, .14], caus: [.05, .16, .2], foam: [.62, .80, .98], f0: .05, env: [.10, .20, .30], envAdd: [.12, .16, .22] },
  post: { bloom: .115, sat: 1.26, lo: [.95, 1, 1.08], hi: [1.02, 1.01, .99], vig: .44, ray: [.55, .75, 1] }, accent: '#7fe3ff'
};
const NIGHT = {
  ...COAST, sun: [.30, .55, -.62], sunC: 0xd8dcff, sunI: 3.1, hemi: [0xa8b4ff, 0xd98ad0, 1.15], env: 1.05,
  zen: [.012, .010, .050], mid: [.060, .026, .165], hor: [.52, .130, .430], glow: [.55, .5, 1], glowK: [.05, .16, .7], disk: '(smoothstep(.99900,.99918,m)*vec3(1.,.94,.80)*4.2+pow(max(m,0.),700.)*vec3(.8,.6,1.)*.8)',
  extra: STARS + `vec3 skyExtra(vec3 d,float t,int N){ return N>8?stars(d,t)*.7:vec3(0.); }
`,
  aer: { c0: [.150, .058, .250], c1: [.30, .16, .42], k: 1.35, low: .36 },
  cloud: { s0: [.62, .52, 1], s1: [.7, .6, 1.1], a0: [.40, .10, .30], a1: [.10, .055, .20], sun: 1.1, amb: .62, cov: -.02, cir: [.28, .14, .42], cirK: .3 },
  sea: { ...COAST.sea, kind: 'water', amp: .30, shallow: [.020, .085, .150], mid: [.010, .030, .085], deep: [.006, .014, .055], sss: [.02, .03, .10], caus: [0, 0, 0], foam: [.22, .20, .38], f0: .16, spec: .5, env: [.05, .03, .11], envAdd: [.16, .06, .17] },
  post: { bloom: .135, sat: 1.28, lo: [1, .97, 1.08], hi: [1.03, 1, .98], vig: .46, ray: [.7, .5, 1] }, accent: '#ff5fc8'
};
export const TH = { coast: COAST, volcano: VOLCANO, snow: SNOW, night: NIGHT }[MAP_ID]; TH.id = MAP_ID; TH.spray = MAP_ID === 'volcano' ? [2.9, .74, .10] : [.92, 1, 1.03]; // 濺起來的東西：熔岩或水花
const n = x => { const s = String(+(+x).toFixed(5)); return s.includes('.') ? s : s + '.'; };
export const gv = a => `vec3(${a.map(n).join()})`, gf = n; // 轉成 GLSL 常數
