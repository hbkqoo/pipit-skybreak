// 選單與載入畫面用的地圖照片：從遊戲實際畫面拍，存成 public/ui/map-*.webp。外觀改了就重跑：node tools/mappics.mjs [地圖]
import { writeFileSync } from 'node:fs'; import { launch, PORT } from './browser.mjs';
const SHOTS = { coast: ['crest', 60, 'pipit'], volcano: ['crater', 30, 'bront'], snow: ['start', 40, 'nixi'], night: ['start', 60, 'tregg'] }; const only = process.argv[2]; const b = await launch(); let bad = 0;
for (const [id, [mark, off, hero]] of Object.entries(SHOTS)) {
  if (only && only !== id) continue; const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => { bad++; console.log('錯誤', e.message); }); await p.goto(`http://127.0.0.1:${PORT}/?manual=1&res=1280x720&mode=time&map=${id}&hero=${hero}`); await p.waitForFunction('window.__g&&__g.ready', null, { timeout: 120000 });
  await p.addStyleTag({ content: '#hud,#title,#gate,#toast{display:none!important}' }); await p.evaluate(([m, o]) => { const g = __g; g.begin(); g.setAuto(false); g.goto((m === 'start' ? 0 : g.main.marks[m]) + o, 70); g.game.inv = 0; g.press('acc', 1); g.tick(1 / 60, 14); }, [mark, off]);
  const png = (await p.screenshot({ type: 'png' })).toString('base64'); const url = await p.evaluate(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = 1280; c.height = 720; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', .8); }, png); const d = Buffer.from(url.split(',')[1], 'base64'); if (!url.startsWith('data:image/webp')) { bad++; console.log('瀏覽器不能輸出 webp'); } writeFileSync(`public/ui/map-${id}.webp`, d); console.log(id, (d.length / 1024 | 0) + ' KB'); await p.close();
}
await b.close(); process.exit(bad ? 1 : 0);
