// 整體畫面八視角對照：node tools/scene.mjs 名稱 → shots/scene_名稱.jpg（鏡頭固定，改版前後可直接比）
import { execFileSync } from 'child_process'; import { PY } from './browser.mjs'; const n = process.argv[2] || 'x', only = process.argv[3]?.split(',');
const V = [
  { n: 'meadow', s: 330, v: 60, t: 30 }, { n: 'loop', s: 590, v: 60, t: 6 }, { n: 'falls', s: 940, v: 60, t: 20 }, { n: 'gap', s: 1500, v: 75, t: 30 },
  { n: 'skim', s: 1960, v: 70, t: 50 }, { n: 'dish', s: 3250, v: 65, t: 30 },
  { n: 'vista', s: 1200, v: 60, t: 2, free: { track: 1200, d: 30, h: 26, ahead: 200, ld: 30, lh: 0, fov: 55 } },
  { n: 'coast', s: 5000, v: 60, t: 2, free: { track: 5040, d: -14, h: 10, ahead: 220, ld: -60, lh: -10, fov: 50, level: 1 } }].filter(v => !only || only.includes(v.n));
console.log(execFileSync('node', ['tools/shot.mjs', 's' + n, JSON.stringify(V), '1600x900'], { encoding: 'utf8' }).split('\n').filter(l => /errs|PAGE|error/.test(l)).join('\n'));
execFileSync(PY, ['tools/sheet.py', `shots/scene_${n}.jpg`, '2', '1200', ...V.map(v => `shots/s${n}_${v.n}.jpg`)]);
