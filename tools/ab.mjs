// 新舊版交錯量（預設 1440p，環境變數 RES 可改）：node tools/ab.mjs 舊埠,新埠 取樣點,逗號分隔 輪數（同一瀏覽器輪流量，別人占用 GPU 時比 perf.mjs 可靠）
import { launch } from './browser.mjs';
const b = await launch();
const V = process.argv[2].split(','), pts = process.argv[3].split(',').map(Number), N = +(process.argv[4] || 8);
const P = await Promise.all(V.map(async v => { const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.goto(`http://127.0.0.1:${v}/?manual=1&res=${process.env.RES || "2560x1440"}&mode=time`); await p.waitForFunction('window.__g&&__g.ready', null, { timeout: 90000 }); return { v, p }; }));
const med = a => a.sort((x, y) => x - y)[a.length >> 1];
for (const s of pts) { const R = P.map(() => []); for (let k = 0; k < N; k++) for (const i of k % 2 ? [...P.keys()].reverse() : P.keys()) R[i].push(...await P[i].p.evaluate(({ s }) => { const g = __g, gl = g.R.getContext(), px = new Uint8Array(4), sync = () => { g.R.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; g.setAuto(true); g.goto(s, 70); g.tick(1 / 60, 4); sync(); const L = []; for (let i = 0; i < 10; i++) { const a = performance.now(); g.tick(1 / 60); sync(); L.push(performance.now() - a); } return L; }, { s })); console.log(s, P.map((x, i) => x.v + '=' + med(R[i]).toFixed(1)).join('  ')); }
await b.close();
