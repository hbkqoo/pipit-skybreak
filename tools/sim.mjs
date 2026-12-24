import {buildMain} from '../src/path.js';import {Game,Autopilot,buildLevel} from '../src/game.js';
const m=buildMain(process.env.MAP),lv=buildLevel(m),g=new Game(m,lv),ap=new Autopilot(g);let t=0,last=0,vmax=0;const dt=1/120,log=[];
while(t<200&&g.state!=='done'){g.step(dt,ap.input(dt));t+=dt;vmax=Math.max(vmax,g.v);for(const e of g.ev)if(!['cog','count','boost','smash'].includes(e.type))log.push(`${t.toFixed(1)}s ${e.type} s=${g.mainS|0} v=${g.v|0}${e.lost!==undefined?' lost':''}`);g.ev=[];}
console.log(log.join(' | '));console.log('state',g.state,'time',g.time.toFixed(1),'cogs',g.cogs,'/',lv.items.cogs.length,'deaths',g.deaths,'hits',g.hits,'rank',g.score,'vmax',vmax|0);
let y=1e9;for(let i=0;i<m.n;i++)y=Math.min(y,m.P[i*3+1]);console.log('min y',y.toFixed(1));
