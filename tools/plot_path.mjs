// 檢查一張地圖的路線：長度、高低、有沒有自己撞到自己。MAP=volcano node tools/plot_path.mjs → shots/path.json
import {buildMain} from '../src/path.js';import fs from 'fs';
const m=buildMain(process.env.MAP);console.log('L',m.L,JSON.stringify(m.marks,(k,v)=>typeof v==='number'?Math.round(v):v),'gaps',m.gaps.map(g=>g.map(Math.round)));
let ymin=1e9,ymax=-1e9,mi=0;for(let i=0;i<m.n;i++){const y=m.P[i*3+1];if(y<ymin){ymin=y;mi=i}ymax=Math.max(ymax,y)}console.log('y',ymin.toFixed(1),'@',mi,ymax.toFixed(1));
const bad=[];for(let i=0;i<m.n;i+=3)for(let j=i+60;j<m.n;j+=3){const dx=m.P[i*3]-m.P[j*3],dy=m.P[i*3+1]-m.P[j*3+1],dz=m.P[i*3+2]-m.P[j*3+2],d=Math.hypot(dx,dz);if(d<17&&Math.abs(dy)<14)bad.push([i,j,d.toFixed(0),dy.toFixed(0)])}
const loops=m.loops;console.log('close',bad.filter(b=>!loops.some(l=>b[0]>=l.s0-45&&b[1]<=l.s1+45)).slice(0,30).map(b=>b.join('/')).join(' '));
for(const k in m.marks){const i=Math.round(m.marks[k])*3;console.log(k.padEnd(8),Math.round(m.marks[k]),[0,1,2].map(q=>m.P[i+q].toFixed(0)).join(','))}
fs.mkdirSync('shots', { recursive: true }); fs.writeFileSync('shots/path.json',JSON.stringify({P:Array.from(m.P),marks:m.marks}));
