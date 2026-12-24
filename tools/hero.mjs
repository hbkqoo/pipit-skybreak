// 主角六視角對照表：node tools/hero.mjs 名稱 → shots/hero_名稱.jpg（鏡頭固定，改版前後可直接比）
import { execFileSync } from 'child_process'; import { PY } from './browser.mjs'; const n = process.argv[2] || 'x';
const hide = "document.querySelector('#hud')&&(document.querySelector('#hud').style.opacity=0)";
const V = [
  { n: 'ref', s: 200, v: 60, t: 40, js2: hide, free: { rel: [-1.9, .95, -3.3], look: [-.1, 1.0, 0], fov: 38 } },
  { n: 'front', s: 200, v: 1, t: 1, auto: false, free: { rel: [.5, 1.0, -3.6], look: [0, 1.0, 0], fov: 36 } },
  { n: 'game', s: 230, v: 60, t: 40, free: null },
  { n: 'back', s: 200, v: 60, t: 40, free: { rel: [.9, 1.75, 3.0], look: [0, 1.05, 0], fov: 38 } },
  { n: 'side', s: 200, v: 60, t: 40, free: { rel: [3.5, 1.1, .3], look: [0, 1.05, .3], fov: 40 } },
  { n: 'air', s: 1500, v: 70, t: 42, free: { rel: [2.2, 1.6, -3.0], look: [0, 1.0, 0], fov: 42 } }];
// 表情與動作：node tools/hero.mjs 名稱 mood
const F = { rel: [-1.3, 1.05, -3.2], look: [0, 1.05, 0], fov: 38 }, st = o => `{const c=__g.ch,u=c.update.bind(c);c.__u=c.__u||u;c.update=(dt,s)=>c.__u(dt,{...s,...${JSON.stringify(o)}})}`;
if (process.argv[3] === 'mood') V.splice(0, 6, ...[['idle', { idle: true, happy: false }, 1], ['run', { steer: .8 }, 55], ['boost', { boost: true }, 55], ['happy', { happy: true }, 1], ['hurt', { hurt: true, happy: false }, 30], ['steerback', { steer: 1, drift: true }, 60]].map(([n, o, v], i) => ({ n, s: 200, v, t: 40, auto: v > 1, js2: hide + ';' + st(o), free: i === 5 ? { rel: [.2, 1.9, 3.9], look: [0, 1.1, 0], fov: 44 } : F })));
console.log(execFileSync('node', ['tools/shot.mjs', 'h' + n, JSON.stringify(V), '1600x900'], { encoding: 'utf8' }));
execFileSync(PY, ['tools/sheet.py', `shots/hero_${n}.jpg`, '3', '900', ...V.map(v => `shots/h${n}_${v.n}.jpg`)]);
