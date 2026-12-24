// 產生選角畫面的頭像：用遊戲裡的真模型在起跑點拍半身，去背合成一張橫排 webp（六格，順序同 heroes.js）
// 改過角色外觀後重跑一次：node tools/portraits.mjs → public/ui/heroes.webp
import { launch, PORT } from './browser.mjs'; import fs from 'fs';
const S = 256, b = await launch(), p = await b.newPage({ viewport: { width: S * 2, height: S * 2 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`http://127.0.0.1:${PORT}/?manual=1&res=${S * 2}x${S * 2}`); await p.waitForFunction('window.__g&&__g.ready', null, { timeout: 90000 });
// 每個角色的鏡頭：[右, 上, 前(負), 看的高度, 看的前後, 視角]
const VIEW = { pipit: [1.5, 1.45, -3.4, 1.12, -.1, 34], bront: [1.75, 1.8, -3.9, 1.62, -.75, 46], manti: [1.35, 1.75, -3.5, 1.12, -.55, 34], tregg: [1.6, 1.55, -3.6, 1.12, -.75, 36], tock: [1.2, 1.7, -3.3, 1.35, -.1, 36], nixi: [1.35, 1.75, -3.1, 1.52, -.75, 36] };
const url = await p.evaluate(async ({ VIEW, S }) => {
  const g = __g, T = g.THREE, ids = Object.keys(VIEW), out = document.createElement('canvas'); out.width = S * 6; out.height = S; const x = out.getContext('2d'); document.querySelector('#title').style.display = 'none';
  for (let i = 0; i < 6; i++) { const id = ids[i], [r, u, f, ly, lz, fov] = VIEW[id]; const ch = g.setModel(id); g.free({ rel: [r, u, f], look: [0, ly, lz], fov }); g.tick(1 / 60, 50); const shot = () => { const c = document.createElement('canvas'); c.width = c.height = S; const q = c.getContext('2d'); g.render(); q.drawImage(g.R.domElement, 0, 0, S, S); return c; };
    // 去背：同一個鏡頭各畫一次「有角色」與只有深度遮罩的版本，用角色輪廓當透明度
    const full = shot(); const mats = new Map(), M = new T.MeshBasicMaterial({ color: 0xffffff }), rt = new T.WebGLRenderTarget(S * 2, S * 2, { samples: 4 }); const sc = new T.Scene(); ch.root.updateMatrixWorld(true); const back = ch.root.parent; const kids = [ch.root, ...ch.scarfs.map(s => s.mesh)]; const vis = []; for (const k of kids) { sc.add(k); k.traverse(o => { if (o.isMesh) { vis.push([o, o.visible]); if (o.material.transparent) o.visible = false; mats.set(o, o.material); o.material = M; } }); }
    const R = g.R; R.setRenderTarget(rt); R.setClearColor(0, 1); R.clear(); R.render(sc, g.cam); const px = new Uint8Array(S * S * 16); R.readRenderTargetPixels(rt, 0, 0, S * 2, S * 2, px); R.setRenderTarget(null); for (const [o, m] of mats) o.material = m; for (const [o, v] of vis) o.visible = v; for (const k of kids) back.add(k); rt.dispose();
    const q = full.getContext('2d'), d = q.getImageData(0, 0, S, S); for (let y = 0; y < S; y++) for (let a = 0; a < S; a++) { let s = 0; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s += px[((S * 2 - 1 - y * 2 - dy) * S * 2 + a * 2 + dx) * 4]; d.data[(y * S + a) * 4 + 3] = s / 4; } q.putImageData(d, 0, 0); x.drawImage(full, i * S, 0); }
  return out.toDataURL('image/webp', .9);
}, { VIEW, S });
fs.mkdirSync('public/ui', { recursive: true }); fs.writeFileSync('public/ui/heroes.webp', Buffer.from(url.split(',')[1], 'base64')); console.log('public/ui/heroes.webp', (fs.statSync('public/ui/heroes.webp').size / 1024).toFixed(0) + ' KB', errs.length ? errs : '無錯誤'); await b.close();
