// 玩家之間的連線：用 PeerJS 的公用服務牽線，接上以後資料直接在兩台電腦之間傳。只有打開連線對戰才會載入
// 每條連線有兩個通道：send 一定送到而且照順序（房間、道具、結果）；fast 掉了就算了（車的位置，下一包馬上就來）
const PREFIX = 'pipit-skybreak-', AB = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // 房號不用 0 O 1 I L，唸給朋友聽才不會弄錯
export const CODE_LEN = 5, cleanCode = s => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, CODE_LEN), goodCode = s => s.length === CODE_LEN && [...s].every(c => AB.includes(c));
const pick = n => { const b = new Uint32Array(n); crypto.getRandomValues(b); return [...b].map(x => AB[x % AB.length]).join(''); };
export const newCode = () => pick(CODE_LEN), newToken = () => pick(16);
export const MAX = 6000; // 一則訊息最多幾個字；正常的都在一千以內
// 測試用：sig 是本機牽線服務的埠號（只會連 127.0.0.1）；lag 是「延遲毫秒,抖動毫秒,掉包百分比」
const options = sig => sig ? { host: '127.0.0.1', port: sig, path: '/', secure: false, config: { iceServers: [] } } : {};
function wrap(c, lag) {
  const L = { onmsg: null, onfast: null, onclose: null, open: true, q: [] }, pc = c.peerConnection; let f = null, prev = 0; const line = []; const end = () => { if (!L.open) return; L.open = false; try { c.close(); } catch { /* 已經關了 */ } L.done?.(); L.onclose?.(); };
  const late = lag ? (fn, sure) => { if (!sure && Math.random() * 100 < lag[2]) return; let t = performance.now() + lag[0] + Math.random() * lag[1]; if (sure) { t = prev = Math.max(prev, t); line.push(fn); fn = () => line.shift()(); /* 計時器可能差一毫秒而前後顛倒，但這個通道保證照順序：到時間就送排在最前面的 */ } setTimeout(fn, t - performance.now()); } : fn => fn();
  const take = (d, k) => { if (typeof d !== 'string' || d.length > MAX) return; let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return; late(() => { if (!L.open) return; if (L[k]) L[k](m); else if (k === 'onmsg') L.q.push(m); }, k === 'onmsg'); };
  try { f = pc.createDataChannel('fast', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 }); f.onmessage = e => take(e.data, 'onfast'); } catch { /* 開不了就都走 send */ }
  c.on('data', d => take(d, 'onmsg')); c.on('close', end); c.on('error', end); pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') end(); });
  L.listen = on => { Object.assign(L, on); for (const m of L.q.splice(0)) L.onmsg?.(m); }; /* 監聽之前就到的先留著 */
  L.send = m => { if (L.open) try { c.send(JSON.stringify(m)); } catch { end(); } }; L.fast = m => { if (!L.open) return; const s = JSON.stringify(m); try { if (f?.readyState === 'open') { if (f.bufferedAmount < 60000) f.send(s); } else c.send(s.startsWith('[') ? `{"f":${s}}` : s); } catch { /* 下一包再說 */ } }; L.close = end; return L;
}
const WHY = { 'browser-incompatible': '這個瀏覽器不支援連線，請換 Chrome、Edge、Firefox 或 Safari 的新版本', network: '連不上牽線服務，請檢查網路後再試', 'server-error': '牽線服務暫時沒有回應，請稍後再試', 'socket-error': '連不上牽線服務，請檢查網路後再試', 'socket-closed': '連不上牽線服務，請檢查網路後再試', 'peer-unavailable': '找不到這個房間：確認房號，並請房主不要關掉遊戲', webrtc: '和對方的電腦接不起來，可能是其中一邊的網路擋住了' };
export const why = e => WHY[e?.type] || '連線失敗，請再試一次'; const lib = async () => { try { return (await import('peerjs')).Peer; } catch { throw { type: 'network' }; } };
const fail = type => Object.assign(new Error(type), { type });
// 開房間。on.conn(連線)：有人連進來。回傳 { close() }
export async function host(code, token, on, { sig, lag } = {}) {
  const Peer = await lib(), p = new Peer(PREFIX + code, { debug: 0, token, ...options(sig) }); let up = false, dead = false, n = 0;
  p.on('connection', c => { if (dead) return; const t = setTimeout(() => { try { c.close(); } catch { /* 沒接上 */ } }, 20000); c.on('error', () => { }); c.on('open', () => { clearTimeout(t); on.conn(wrap(c, lag)); }); });
  p.on('disconnected', () => { if (!dead && up) setTimeout(() => { if (!dead && !p.destroyed && p.disconnected) try { p.reconnect(); } catch { /* 下次再試 */ } }, Math.min(15000, 1000 * 2 ** n++)); }); /* 牽線服務斷了不影響已經接上的人，只是新的人進不來：慢慢重試 */ p.on('open', () => { n = 0; });
  await new Promise((ok, no) => { const t = setTimeout(() => no(fail('network')), 15000); p.on('open', () => { up = true; clearTimeout(t); ok(); }); p.on('error', e => { if (!up) { clearTimeout(t); no(e); } }); }).catch(e => { dead = true; p.destroy(); throw e; });
  return { close() { dead = true; p.destroy(); } };
}
// 加入房間。回傳接上的連線
export async function join(code, { sig, lag } = {}) {
  const Peer = await lib(), p = new Peer({ debug: 0, ...options(sig) }); try {
    const c = await new Promise((ok, no) => { const t = setTimeout(() => no(fail('webrtc')), 20000), bad = e => { clearTimeout(t); no(e); }; p.on('error', bad); p.on('open', () => { const c = p.connect(PREFIX + code, { reliable: true, serialization: 'raw' }); c.on('error', bad); c.on('open', () => { clearTimeout(t); ok(c); }); }); }); const L = wrap(c, lag); L.done = () => setTimeout(() => p.destroy(), 300); /* 不管哪一邊斷的，都要把牽線服務的連線一起關掉 */ return L;
  } catch (e) { p.destroy(); throw e; }
}
