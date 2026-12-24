// 本機存檔：全部放在瀏覽器的 localStorage，鍵名一律以 pipit. 開頭。無痕模式或容量滿了就安靜略過，不影響遊玩
import { heroById } from './heroes.js';
// 讀出來的東西要和預設值同一類（數字、文字、清單、物件），不然就當成沒存過：存檔壞掉或被改過時遊戲照樣開得了
const like = (v, d) => v != null && (d == null || (Array.isArray(d) ? Array.isArray(v) : typeof d === 'number' ? Number.isFinite(v) : typeof v === typeof d && !Array.isArray(v)));
export const ls = {
  get: (k, d) => { try { const v = JSON.parse(localStorage.getItem('pipit.' + k)); return like(v, d) ? v : d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('pipit.' + k, JSON.stringify(v)); return true; } catch { return false; } }
};
// 一趟紀錄 { T, hero, n, a }：路線資料不完整就只留時間（沒有幽靈，但最佳時間還在）
const tidy = v => !v || typeof v !== 'object' || !(Number.isFinite(v.T) && v.T > 0) ? null : { T: v.T, hero: heroById(v.hero).id, ...(Number.isInteger(v.n) && v.n > 1 && Array.isArray(v.a) && v.a.length >= v.n * 10 && v.a.every(Number.isFinite) ? { n: v.n, a: v.a } : {}) };
export const getRun = k => tidy(ls.get(k, null));
// 某一天的每日挑戰：前五名清單，加上第一名的路線
export const getDay = k => { const v = ls.get(k, {}); return { ...tidy(v), list: (Array.isArray(v.list) ? v.list : []).filter(q => q && Number.isFinite(q.pts) && Number.isFinite(q.t)) }; };
// 第一版只有一張地圖、一個角色，紀錄放在 best 與 ghost。賽道沒變，所以搬過來當成計時・標準・PIPIT 的紀錄；搬好才刪掉舊的
export function migrate() { const T = ls.get('best', 0), key = 'tt.s.pipit'; if (!(T > 5)) return; const g = tidy(ls.get('ghost', null)), cur = getRun(key); if (cur && cur.T <= T || ls.set(key, { ...(g?.n && Math.abs(g.T - T) < .1 ? { n: g.n, a: g.a } : {}), T, hero: 'pipit' })) try { for (const k of ['best', 'ghost', 'style']) localStorage.removeItem('pipit.' + k); } catch { /* 下次再試 */ } }
export const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
