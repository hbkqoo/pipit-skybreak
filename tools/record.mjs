// 逐格錄影（無聲）：node tools/record.mjs 起始格 結束格 [寬x高]，30 fps，自動駕駛；分段同時跑再用 ffmpeg 接起來
import { launch } from './browser.mjs';
const [a, z] = process.argv.slice(2, 4).map(Number), [w, h] = (process.argv[4] || '1280x720').split('x').map(Number);
const b = await launch();
const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log('ERR', m.text()));
await p.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '*{transition:none!important}'; document.head.append(s); }));
await p.goto(`http://127.0.0.1:${process.env.PORT || 5189}/?manual=1&autoplay=1`); await p.waitForFunction('window.__g&&__g.ready', null, { timeout: 90000 });
const warm = Math.min(a, 140); // 前面只跑物理，最後 140 格照常畫，讓雲的分攤運算跟上
await p.evaluate(([n, m]) => { for (let i = 0; i < n * 2; i++) __g.step(1 / 60); for (let i = 0; i < m; i++) __g.tick(1 / 60, 2); }, [a - warm, warm]);
if (a) await p.waitForTimeout(2500); // GO! 字樣用真實時間隱藏，快轉後要等它消失
for (let i = a; i < z; i++) { await p.evaluate(() => { __g.tick(1 / 60, 2); __g.R.getContext().finish(); }); await p.screenshot({ path: `shots/rec/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 }); }
console.log(a, z, 's', await p.evaluate('__g.game.mainS|0')); await b.close();
