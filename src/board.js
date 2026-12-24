// 每日挑戰、本機排行與分享碼。沒有伺服器：分享碼本身就帶著整趟路線，朋友貼上就能和你的幽靈比
import { frameAt, newFrame } from './path.js'; import { HEROES } from './heroes.js'; import { MODS } from './game.js'; import { rng, clamp } from './util.js'; import { RD } from './rival.js'; import { MAPS, mapIndex } from './maps.js';
export const dayKey = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
// 日期決定今天的地圖、關卡種子與規則，所有人都一樣。地圖四天輪一圈，每圈順序不同，不會連兩天同一張
function dayMap(key) {
  const n = Math.round(Date.UTC(Math.floor(key / 10000), Math.floor(key / 100) % 100 - 1, key % 100) / 864e5), w = Math.floor(n / 4), order = w => { const q = rng(w * 31 + 5), L = MAPS.map(m => m.id); q(); for (let i = 3; i > 0; i--) { const j = Math.floor(q() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; };
  const L = order(w), P = order(w - 1); if (L[0] === P[3]) [L[0], L[1]] = [L[1], L[0]]; return L[n - w * 4];
}
export const daily = (key = dayKey()) => { const q = rng(key * 7 + 13); q(); return { key, seed: key, mod: MODS[Math.floor(q() * MODS.length)], map: dayMap(key) }; };
export const dayName = key => `${Math.floor(key / 100) % 100} 月 ${key % 100} 日`;
// 挑戰分：快、齒輪多、風格高都算，落海扣分；沒有上限，方便比高低
export const points = g => Math.max(0, Math.round(Math.max(0, 150 - g.time) * 100 + g.cogs * 10 + g.style / 8 - g.deaths * 500));
export function insert(list, e, n = 5) { const L = [...(list || []), e].sort((a, b) => b.pts - a.pts || a.t - b.t).slice(0, n); return { list: L, at: L.indexOf(e) }; }
// ---------- 分享碼：位元組流 → base64url。每 0.25 秒一個世界座標，存二次差分（大多一個位元組）
const MODES = ['time', 'daily'], DT = .25, Q = 5, VER = 3;
const crc = b => { let c = 0xffff; for (const x of b) { c ^= x << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? (c << 1 ^ 0x1021) & 0xffff : c << 1 & 0xffff; } return c; };
const put = (o, v) => { while (v > 127) { o.push(v % 128 + 128); v = Math.floor(v / 128); } o.push(v); }, zz = v => v < 0 ? -v * 2 - 1 : v * 2, uz = v => v % 2 ? -(v + 1) / 2 : v / 2;
// rec：rival.js 的紀錄格式（每 1/12 秒 10 個整數）；meta：mode, map, day, easy, hero, t, pts, name
export function encode(rec, meta) {
  const o = [VER, MODES.indexOf(meta.mode) | (meta.easy ? 2 : 0), HEROES.findIndex(h => h.id === meta.hero), mapIndex(meta.map)]; put(o, meta.mode === 'daily' ? meta.day : 0); put(o, Math.round(meta.t * 1000)); put(o, meta.pts || 0); const nm = new TextEncoder().encode((meta.name || '').slice(0, 10)); o.push(nm.length, ...nm);
  const k = Math.round(DT / RD), n = Math.floor((rec.n - 1) / k) + 1; put(o, n); const p = [0, 0, 0], v = [0, 0, 0]; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const x = Math.round(rec.a[i * k * 10 + j] / 10 * Q), d = x - p[j]; put(o, zz(d - v[j])); p[j] = x; v[j] = i ? d : 0; }
  const c = crc(o); o.push(c >> 8, c & 255); let s = ''; for (const b of o) s += String.fromCharCode(b); return 'PB' + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const realDay = k => { const y = Math.floor(k / 1e4), m = Math.floor(k / 100) % 100, d = k % 100, q = new Date(Date.UTC(y, m - 1, d)); return y > 2023 && y < 2100 && q.getUTCMonth() === m - 1 && q.getUTCDate() === d; };
export const LONGEST = 600; // 超過十分鐘的紀錄不做分享碼
// 解不開就丟出帶白話原因的錯誤。mainOf(地圖) 給出那張地圖的主線
export function decode(code, mainOf) {
  const bad = m => { throw new Error(m); }; const t = String(code).replace(/\s+/g, ''); if (!t.startsWith('PB') || t.length < 40 || t.length > 40000) bad('這不是分享碼'); let s; try { s = atob(t.slice(2).replace(/-/g, '+').replace(/_/g, '/')); } catch { bad('分享碼不完整，請重新複製'); }
  const b = Array.from(s, c => c.charCodeAt(0)); if (b.length < 20 || crc(b.slice(0, -2)) !== b[b.length - 2] * 256 + b[b.length - 1]) bad('分享碼不完整，請重新複製'); let i = 0; const end = b.length - 2, u8 = () => i < end ? b[i++] : bad('分享碼不完整，請重新複製'), get = () => { let v = 0, m = 1, x; do { x = u8(); v += (x & 127) * m; m *= 128; } while (x > 127 && m < 2 ** 42); return v; };
  if (u8() !== VER) bad('這個分享碼來自不同版本的遊戲'); const fl = u8(), hero = HEROES[u8()]?.id || HEROES[0].id, map = MAPS[u8()]?.id || bad('分享碼的內容不合理'), day = get(), T = get() / 1000, pts = get(), nl = u8(), name = new TextDecoder().decode(new Uint8Array(Array.from({ length: Math.min(nl, 60) }, u8))), n = get(); if (n < 8 || n > 2400 || !(T > 5 && T < LONGEST)) bad('分享碼的內容不合理');
  const p = [0, 0, 0], v = [0, 0, 0], P = []; for (let k = 0; k < n; k++) { for (let j = 0; j < 3; j++) { const d = v[j] + uz(get()); p[j] += d; v[j] = k ? d : 0; } P.push(p.map(x => x / Q)); } if (fl & 1 && (!realDay(day) || daily(day).map !== map)) bad('分享碼的內容不合理'); return { mode: MODES[fl & 1], map, easy: !!(fl & 2), day, hero, t: T, pts, name: name.replace(/[<>&"'{}]/g, '').slice(0, 10), ...rebuild(P, T, mainOf(map)) };
}
// 0.25 秒一點 → 補回每 1/12 秒的位置、朝向與里程（位置用 Catmull-Rom 內插，上方向取自賽道）
function rebuild(P, T, main) {
  const k = Math.round(DT / RD), N = (P.length - 1) * k + 1, a = [], f = newFrame(); let s = 20; const at = i => P[clamp(i, 0, P.length - 1)], pos = x => { const i = Math.min(P.length - 2, Math.floor(x)), t = x - i, A = at(i - 1), B = at(i), C = at(i + 1), D = at(i + 2); return [0, 1, 2].map(j => .5 * (2 * B[j] + (C[j] - A[j]) * t + (2 * A[j] - 5 * B[j] + 4 * C[j] - D[j]) * t * t + (3 * B[j] - A[j] - 3 * C[j] + D[j]) * t * t * t)); };
  for (let i = 0; i < N; i++) { const p = pos(i / k), q = pos(Math.min(P.length - 1, i / k + .2)), r = pos(Math.max(0, i / k - .2)), w = q.map((x, j) => x - r[j]), l = Math.hypot(...w); let b = 1e9, bs = s; const scan = (lo, hi) => { for (let x = Math.max(0, Math.floor(s + lo)); x < Math.min(main.L - 1, s + hi); x++) { const m = x * 3, e = (main.P[m] - p[0]) ** 2 + (main.P[m + 1] - p[1]) ** 2 + (main.P[m + 2] - p[2]) ** 2; if (e < b) { b = e; bs = x; } } }; scan(-4, 60); if (b > 196) scan(-320, 560); /* 飛捷徑環或落海重來：離原本的位置太遠，放大範圍重找 */ s = bs; frameAt(main, s, f); const F = l > .05 ? w.map(x => x / l) : [...f.t]; a.push(...p.map(x => Math.round(x * 10)), ...F.map(x => Math.round(x * 100)), ...f.u.map(x => Math.round(x * 100)), Math.round(s)); }
  return { n: N, a, T };
}
