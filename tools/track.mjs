// 賽道固定視角對照：node tools/track.mjs 名稱 [只拍哪些] → shots/track_名稱.jpg（近看路面、護欄、橋墩、迴圈；遠看輪廓）
import { execFile } from 'child_process'; import { promisify } from 'util'; import { PY } from './browser.mjs'; const run = promisify(execFile); const n = process.argv[2] || 'x', only = process.argv[3]?.split(',');
const F = (nm, s, o) => ({ n: nm, s: Math.max(40, o.track - 140), v: 50, t: 2, free: { fov: 55, ...o } });
const V = [F('road', 0, { track: 300, d: 2, h: 1.1, ahead: 14, ld: 0, lh: .2, fov: 60 }), F('rail', 0, { track: 1700, d: 4.2, h: 1.6, ahead: 7, ld: 7.2, lh: .4, fov: 50 }), F('pier', 0, { track: 1480, d: 30, h: -9, ahead: 26, ld: 2, lh: -9, fov: 55, level: 1 }), F('under', 0, { track: 1180, d: 13, h: -7, ahead: 22, ld: 0, lh: -1, fov: 60, level: 1 }),
  F('loopin', 0, { track: 640, d: -3, h: 2, ahead: 40, ld: 6, lh: 16, fov: 70 }), F('loopout', 0, { track: 612, d: -24, h: 8, ahead: 44, ld: 6, lh: 20, fov: 62, level: 1 }), F('gap', 0, { track: 1470, d: 16, h: 6, ahead: 60, ld: 0, lh: 4, fov: 55, level: 1 }), F('far', 0, { track: 2360, d: -60, h: 22, ahead: 260, ld: 60, lh: 10, fov: 50, level: 1 })].filter(v => !only || only.includes(v.n));
const parts = V.length > 3 ? [V.filter((_, i) => i % 2 === 0), V.filter((_, i) => i % 2)] : [V];
await Promise.all(parts.map(async p => { const { stdout } = await run('node', ['tools/shot.mjs', 't' + n, JSON.stringify(p), '1600x900']); console.log(stdout.split('\n').filter(l => /errs|PAGE|error/.test(l)).join('\n')); }));
await run(PY, ['tools/sheet.py', `shots/track_${n}.jpg`, '2', '1200', ...V.map(v => `shots/t${n}_${v.n}.jpg`)]);
