// 連線房間：誰在裡面、準備好了沒、共用時鐘、把每個人的訊息轉給其他人。不碰畫面，也不管底下用什麼連線（link.js 給的連線物件）
// 房主是中心：每個人只連到房主，由房主轉送。房主轉送前會檢查「這件事真的是這個人的車」，不能替別人說話
import { HEROES, PAINTS } from './heroes.js'; import { MAPS } from './maps.js'; import { ITEMS } from './dice.js'; import { SLOTS } from './netplay.js';
export const PROTO = 1, LEAD = 1.6; // PROTO：訊息格式改了就加一，新舊版本不能混著玩；LEAD：按下開始到倒數之間留幾秒，讓每台電腦都準備好
const QUIET = 12, HELLO = 8, MOST = 8; // QUIET：幾秒沒消息就當作斷線；HELLO：連上之後幾秒內要報到；MOST：房主最多同時接幾條連線
const mapOf = id => MAPS.some(m => m.id === id) ? id : '', hero = id => HEROES.some(h => h.id === id) ? id : HEROES[0].id, paint = id => PAINTS.some(p => p.id === id) ? id : PAINTS[0].id, num = x => Number.isFinite(x), int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
export const cleanName = s => [...(typeof s === 'string' ? s : '').replace(/[\p{C}<>&"'{}]/gu, '').replace(/\s+/gu, ' ').trim()].slice(0, 10).join('');
// 比賽中的事件：格式不對就回傳 null。by／to 是車的編號
export function cleanEvent(e) {
  if (!e || typeof e !== 'object' || !int(e.by, 0, 9)) return null; const L = Array.isArray(e.L) ? e.L.slice(0, 40) : [];
  if (e.k === 'use') return ITEMS.some(t => t.id === e.id) && int(e.n, e.by * 1e5, e.by * 1e5 + 99999) && num(e.s) && num(e.d) && num(e.v) && (e.to === null || int(e.to, -1, 9)) && L.every(x => int(x, 0, 9)) ? { k: 'use', by: e.by, id: e.id, n: e.n, s: e.s, d: e.d, v: e.v, to: e.to, L } : null;
  if (e.k === 'pick') return int(e.row, 0, 40) && int(e.b, 0, 9) ? { k: 'pick', by: e.by, row: e.row, b: e.b } : null; if (e.k === 'gone') return L.every(num) ? { k: 'gone', by: e.by, L } : null;
  if (e.k === 'res') return int(e.to, 0, 9) && ['ram', 'bee', 'goo', 'wave', 'anchor'].includes(e.kind) && ['hit', 'pop', 'dodge', 'miss'].includes(e.r) && num(e.n) ? { k: 'res', by: e.by, to: e.to, kind: e.kind, r: e.r, n: e.n } : null; return null;
}
const owner = e => e.k === 'res' ? e.to : e.by; // 這件事該由誰的電腦說：有沒有被打中由被打的人說，其他由做的人說
export class Room {
  // on：change() 名單或設定變了、go(開始的資料)、car(編號, 狀態, 場次)、event(事件)、left(編號)、map(地圖)、lost(原因, 可不可以重連)
  constructor(on, clock = () => performance.now() / 1000) { this.on = on; this.clock = clock; this.reset(); }
  reset() { this.role = ''; this.my = 0; this.list = []; this.map = 'coast'; this.at = 'coast'; this.easy = false; this.bots = true; this.race = 0; this.off = 0; this.rtt = 0; this.pings = []; this.conns = new Map(); this.up = null; this.seen = 0; this.pt = 0; this.full = null; this.goAt = []; }
  now() { return this.clock() + this.off; } // 房主的時鐘
  get me() { return this.list.find(p => p.no === this.my); }
  get waiting() { return this.list.filter(p => p.no && !p.ready); } // 還沒按準備的人
  get able() { return this.list.filter(p => p.at === this.map && p.sync); } // 已經載入這張地圖、時鐘也對好的人：這些人才上得了場
  card() { return { t: 'room', map: this.map, easy: this.easy, bots: this.bots, race: this.race, list: this.list.map(({ no, name, hero, paint, ready, busy, at, sync }) => ({ no, name, hero, paint, ready, busy, at, sync })) }; }
  // ---------- 房主
  open(o) { this.reset(); this.role = 'host'; Object.assign(this, { map: o.map, at: o.at || o.map, easy: !!o.easy, bots: o.bots !== false }); this.list = [{ no: 0, name: cleanName(o.name), hero: hero(o.hero), paint: paint(o.paint), ready: true, busy: false, at: this.at, sync: true }]; }
  accept(c) {
    if (this.conns.size >= MOST) { c.close(); return; } const st = { c, no: 0, since: this.clock(), seen: this.clock(), n: 0, win: 0, out: false }; this.conns.set(c, st); const drop = why => { st.out = true; c.send({ t: 'no', why }); this.conns.delete(c); setTimeout(() => c.close(), 400); };
    // 處理到一半出錯的連線直接斷開：不可以留下只做了一半的狀態
    const safe = f => m => { if (st.out) return; try { f(m); } catch (e) { console.warn('連線訊息處理失敗，已中斷', e); st.out = true; c.close(); } };
    c.listen({
      onclose: () => { st.out = true; this.conns.delete(c); if (st.no) this.gone(st.no); },
      onfast: safe(a => { st.seen = this.clock(); if (this.flood(st) || !st.no || !Array.isArray(a) || a[0] !== this.race || a[1] !== st.no) return; for (const q of this.conns.values()) if (q !== st && q.no) q.c.fast(a); this.on.car?.(st.no, a.slice(2), a[0]); }),
      onmsg: safe(m => {
        st.seen = this.clock(); if (this.flood(st)) return; if (m.f) { c.onfast(m.f); return; } if (m.t === 'p' && num(m.c)) { c.send({ t: 'q', c: m.c, h: this.clock() }); return; }
        if (!st.no) { if (m.t !== 'hi') return; if (m.v !== PROTO) { drop('ver'); return; } const no = [1, 2, 3].find(i => !this.list.some(p => p.no === i) && ![...this.conns.values()].some(q => q.no === i)); if (!no) { drop('full'); return; } const p = { no, name: cleanName(m.name), hero: hero(m.hero), paint: paint(m.paint), ready: false, busy: false, at: mapOf(m.at), sync: false }; /* 先把資料整理好，編號和名單才一起加上去：兩條連線絕不能同號 */ st.no = no; this.list.push(p); this.list.sort((a, b) => a.no - b.no); c.send({ t: 'in', no }); this.share(); return; }
        const p = this.list.find(q => q.no === st.no); if (!p) return;
        if (m.t === 'me') { p.name = cleanName(m.name); p.hero = hero(m.hero); p.paint = paint(m.paint); p.ready = !!m.ready; p.sync = !!m.sync; this.share(); } else if ((m.t === 'back' || m.t === 'quit') && m.r !== this.race) return; /* 晚到的：說的是上一場 */ else if (m.t === 'back') { p.busy = false; this.share(); } else if (m.t === 'quit') { p.busy = false; this.tell({ t: 'left', no: p.no }); this.on.left?.(p.no); this.share(); }
        else if (m.t === 'e' && m.r === this.race) { const e = cleanEvent(m.e); if (!e || owner(e) !== st.no) return; for (const q of this.conns.values()) if (q !== st && q.no) q.c.send({ t: 'e', r: this.race, e }); this.on.event?.(e); }
      })
    });
  }
  // 一秒超過 400 則：不正常，直接斷線
  flood(st) { const t = Math.floor(this.clock()); if (t !== st.win) { st.win = t; st.n = 0; } if (++st.n > 400) { st.c.close(); return true; } return false; }
  tell(m) { for (const q of this.conns.values()) if (q.no) q.c.send(m); }
  share() { this.tell(this.card()); this.on.change?.(); }
  gone(no) { if (!this.list.some(p => p.no === no)) return; this.list = this.list.filter(p => p.no !== no); this.tell({ t: 'left', no }); this.on.left?.(no); this.share(); }
  set(o) { if (this.role !== 'host') return; for (const k of ['easy', 'bots']) if (k in o) this[k] = !!o[k]; if (mapOf(o.map)) this.map = o.map; this.share(); }
  // 換地圖要重新載入頁面：按開始時才一起換。先告訴大家，大家載入完會用同一個房號接回來
  move() { if (this.role !== 'host') return; this.tell({ t: 'map', map: this.map }); this.on.map?.(this.map); }
  // rnd：0～1 的亂數，決定起跑位置與電腦對手是誰
  start(rnd = Math.random) {
    const L = this.able; if (this.role !== 'host' || L.length < 2 || L[0].no) return false; this.race++; const cars = L.map(p => ({ no: p.no, hero: p.hero, paint: p.paint, name: p.name, bot: false })); if (this.bots) { const pool = HEROES.map(h => h.id).filter(id => !cars.some(c => c.hero === id)); for (let no = SLOTS; cars.length < SLOTS && pool.length; no++) cars.push({ no, hero: pool.splice(Math.floor(rnd() * pool.length), 1)[0], paint: 'base', name: '', bot: true }); }
    for (let i = cars.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cars[i], cars[j]] = [cars[j], cars[i]]; } for (const p of L) { p.busy = true; p.ready = !p.no; } const go = { t: 'go', id: this.race, at: this.clock() + LEAD, easy: this.easy, seed: Math.floor(rnd() * 1e6), cars }; this.tell(go); this.share(); this.on.go?.(go); return true;
  }
  // ---------- 客人
  enter(c, o) {
    this.reset(); this.at = o.at; this.role = 'guest'; this.up = c; this.my = -1; this.seen = this.clock(); this.want = o; c.listen({
      onclose: () => { if (this.up !== c) return; const f = this.full; this.up = null; this.on.lost?.(f || 'cut', !f); },
      onfast: a => { this.seen = this.clock(); if (Array.isArray(a) && a[0] === this.race && int(a[1], 0, 9)) this.on.car?.(a[1], a.slice(2), a[0]); },
      onmsg: m => {
        this.seen = this.clock(); if (m.f) c.onfast(m.f); else if (m.t === 'q' && num(m.c) && num(m.h)) this.pong(m); else if (m.t === 'no' || m.t === 'bye') { this.full = m.t === 'bye' ? 'bye' : m.why === 'full' ? 'full' : 'ver'; c.close(); } else if (m.t === 'in' && int(m.no, 1, 3)) this.my = m.no; else if (m.t === 'map' && mapOf(m.map)) { this.map = m.map; this.on.map?.(m.map); }
        else if (m.t === 'room' && Array.isArray(m.list) && mapOf(m.map)) { this.easy = !!m.easy; this.bots = !!m.bots; this.list = m.list.slice(0, SLOTS).filter(p => p && int(p.no, 0, 3)).map(p => ({ no: p.no, name: cleanName(p.name), hero: hero(p.hero), paint: paint(p.paint), ready: !!p.ready, busy: !!p.busy, at: mapOf(p.at), sync: !!p.sync })); if (int(m.race, 0, 1e6)) this.race = Math.max(this.race, m.race); /* 場次只會往上加 */ this.map = m.map; this.on.change?.(); }
        else if (m.t === 'go') { const g = this.cleanGo(m); if (g) { this.race = g.id; this.goAt = [...this.goAt.slice(-2), this.clock()]; this.on.go?.(g); } } else if (m.t === 'left' && int(m.no, 0, 9)) this.on.left?.(m.no); else if (m.t === 'e' && m.r === this.race) { const e = cleanEvent(m.e); if (e && owner(e) !== this.my) this.on.event?.(e); }
      }
    }); c.send({ t: 'hi', v: PROTO, name: cleanName(o.name), hero: o.hero, paint: o.paint, at: this.at }); this.pt = 0;
  }
  cleanGo(m) { if (!int(m.id, this.race + 1, 1e6) || this.goAt.length > 2 && this.clock() - this.goAt[0] < 5 || /* 場次只能往前；五秒內最多三次，不能一直重開 */ !num(m.at) || !num(m.seed) || !Array.isArray(m.cars) || m.cars.length < 2 || m.cars.length > SLOTS) return null; const cars = m.cars.filter(c => c && int(c.no, 0, 9)).map(c => ({ no: c.no, hero: hero(c.hero), paint: paint(c.paint), name: cleanName(c.name), bot: !!c.bot })); if (cars.length !== m.cars.length || new Set(cars.map(c => c.no)).size !== cars.length || !cars.some(c => c.no === this.my) || Math.abs(m.at - this.now()) > 30) return null; return { id: m.id, at: m.at, easy: !!m.easy, seed: m.seed, cars }; }
  // 對時：來回最快的那幾次最準
  pong(m) { const t = this.clock(), rtt = t - m.c; if (rtt < 0 || rtt > 10) return; this.pings.push([rtt, m.h - (m.c + t) / 2]); if (this.pings.length > 12) this.pings.shift(); const best = this.pings.reduce((a, b) => b[0] < a[0] ? b : a); this.off = best[1]; this.rtt = [...this.pings].sort((a, b) => a[0] - b[0])[this.pings.length >> 1][0]; const p = this.me; if (this.pings.length >= 6 && p && !p.sync) { p.sync = true; this.say(p); } }
  say(p) { this.up?.send({ t: 'me', name: p.name, hero: p.hero, paint: p.paint, ready: p.ready, sync: this.pings.length >= 6 }); this.on.change?.(); }
  // 自己換角色、改名、按準備
  mine(o) { const p = this.me; if (!p) return; Object.assign(p, { name: 'name' in o ? cleanName(o.name) : p.name, hero: hero(o.hero || p.hero), paint: paint(o.paint || p.paint), ready: this.role === 'host' || ('ready' in o ? !!o.ready : p.ready) }); if (this.role === 'host') this.share(); else this.say(p); }
  back(quit) { const p = this.me; if (!p || !p.busy) return; p.busy = false; if (this.role === 'host') { if (quit) for (const n of quit) this.tell({ t: 'left', no: n }); this.share(); } else { this.up?.send({ t: quit ? 'quit' : 'back', r: this.race }); this.on.change?.(); } }
  // 自己的車（房主還有電腦對手的車）
  car(no, a) { const m = [this.race, no, ...a]; if (this.role === 'host') { for (const q of this.conns.values()) if (q.no) q.c.fast(m); } else this.up?.fast(m); }
  event(e) { const m = { t: 'e', r: this.race, e }; if (this.role === 'host') this.tell(m); else this.up?.send(m); }
  // 每隔一小段時間呼叫一次：對時、找出斷線的人
  tick() {
    const t = this.clock(); if (this.role === 'guest' && this.up) { if (t >= this.pt) { this.pt = t + (this.pings.length < 8 ? .15 : 1); this.up.send({ t: 'p', c: t }); } if (t - this.seen > QUIET) this.up.close(); } else if (this.role === 'host') for (const q of [...this.conns.values()]) if (t - q.seen > QUIET || !q.no && t - q.since > HELLO) q.c.close();
  }
  leave() { const r = this.role; this.role = ''; if (r === 'host') { for (const q of [...this.conns.values()]) { q.no = 0; q.out = true; q.c.send({ t: 'bye' }); setTimeout(() => q.c.close(), 300); } } else if (r === 'guest') { const c = this.up; this.up = null; c?.close(); } this.reset(); }
}
