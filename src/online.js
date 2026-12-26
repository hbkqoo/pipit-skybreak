// 連線對戰的房間畫面：開房間、用房號或連結加入、選角色、準備、開始；換地圖重新載入後自動接回原來的房間
// 規則在 room.js，底層連線在 link.js，比賽本身由 main.js 負責（透過 o 裡的回呼）
import { HEROES, PAINTS, heroById } from './heroes.js'; import { MAPS, mapById } from './maps.js'; import { Room, cleanName } from './room.js'; import { SLOTS } from './netplay.js'; import { ls } from './store.js'; import { cleanCode, goodCode, newCode, newToken, host, join, why } from './link.js';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], rgb = c => `rgb(${c.map(x => Math.round(255 * Math.pow(Math.min(1, x), .4545))).join()})`, text = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const LOST = { full: '房間已經滿了，最多四個人', ver: '兩邊的遊戲版本不同，請都重新整理頁面再試', bye: '房主關閉了房間', cut: '和房主的連線中斷了' }, WAIT = 50; // WAIT：換地圖後最多等幾秒
export async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch { const e = document.createElement('textarea'); let ok = false; e.value = t; e.style.position = 'fixed'; document.body.append(e); e.select(); try { ok = document.execCommand('copy'); } catch { /* 不給複製 */ } e.remove(); return ok; } }
const store = { get() { try { const v = JSON.parse(sessionStorage.getItem('pipit.room')); return v && goodCode(v.code || '') ? v : null; } catch { return null; } }, set(v) { try { v ? sessionStorage.setItem('pipit.room', JSON.stringify(v)) : sessionStorage.removeItem('pipit.room'); return true; } catch { return false; } } };
export class Online {
  // o：{ cfg, at 目前載入的地圖, sound(name), show(), hide(), look() 換角色或塗裝, travel(map), go(資料), car(編號,狀態), event(e), left(編號), lost(), end() 離開房間, beat() 每 1/20 秒 }
  constructor(o) {
    this.o = o; this.st = 'out'; this.job = 0; this.code = ''; this.auto = null; this.msg = ''; this.bad = false; const P = new URLSearchParams(location.search); this.sig = +P.get('sig') || 0; const lag = (P.get('lag') || '').split(',').map(Number); this.net = { sig: this.sig, lag: lag[0] > 0 ? [lag[0], lag[1] || 0, lag[2] || 0] : null };
    this.room = new Room({ change: () => this.changed(), go: g => { this.auto = null; o.go(g); }, car: (n, a) => o.car(n, a), event: e => o.event(e), left: n => o.left(n), map: m => this.moved(m), lost: (w, again) => this.lost(w, again) });
    $('#rheroes').innerHTML = HEROES.map((h, i) => `<button data-rh="${h.id}" aria-label="${h.name} ${h.zh}" style="--i:${i};--c:${rgb(h.pal.OR)};--e:${rgb(h.pal.CR)}"><i></i><b>${h.zh}</b></button>`).join(''); $('#rpaints').innerHTML = PAINTS.map(p => `<button data-rp="${p.id}" aria-label="塗裝 ${p.name}" title="${p.name}"><i></i></button>`).join(''); $('#rmaps').innerHTML = MAPS.map(m => `<button data-rm="${m.id}">${m.name}</button>`).join(''); $('#rlist').innerHTML = '<li><i></i><b></b><span></span></li>'.repeat(SLOTS);
    $('#rnick').addEventListener('input', e => ls.set('nick', cleanName(e.target.value))); $('#rcode').addEventListener('input', e => { const v = cleanCode(e.target.value); if (v !== e.target.value) e.target.value = v; }); $('#rform').addEventListener('submit', e => { e.preventDefault(); this.enter($('#rcode').value); });
    $('#room').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (e.detail) b.blur(); if (d.r) this.act(d.r, b); else if (d.rh) this.pick({ hero: d.rh }); else if (d.rp) this.pick({ paint: d.rp }); else if (d.rm) this.set({ map: d.rm }); else if (d.re) this.set({ easy: d.re === '1' }); else if (d.rb) this.set({ bots: d.rb === '1' }); });
    // 重新整理或關掉頁面：馬上斷開，其他人才不必等十幾秒才發現
    addEventListener('pagehide', () => { const r = this.room, c = r.up; r.up = null; c?.close(); for (const q of [...r.conns.keys()]) q.close(); }); const q = cleanCode(P.get('room')); if (P.has('room')) { this.invite = q; const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u); }
  }
  get inside() { return this.st === 'in'; } // 在房間裡：面板不能隨便關掉
  get locked() { return this.st !== 'out'; }
  get me() { return { name: ls.get('nick', ''), hero: this.o.cfg.hero, paint: this.o.cfg.paint, at: this.o.at }; }
  // 載入完成後呼叫。回傳 true 代表要直接進房間（換地圖回來，或點了邀請連結）
  boot() {
    const s = store.get(); if (s) { this.o.show(); if (s.role === 'host') { this.auto = s.auto ? { n: s.auto, t: performance.now() + WAIT * 1000 } : null; this.create(s); } else this.enter(s.code, true); return true; }
    if (this.invite == null) return false; $('#rcode').value = this.invite; this.o.show(); this.say(goodCode(this.invite) ? '朋友邀請你一起玩：填好暱稱，按「加入房間」' : '這個邀請連結的房號不完整，請朋友再傳一次', !goodCode(this.invite)); return true;
  }
  say(t, bad = false) { this.msg = t; this.bad = bad; this.render(); }
  beat() { if (this.w) return; this.w = new Worker(new URL('./beat.worker.js', import.meta.url), { type: 'module' }); this.w.onmessage = () => { this.tick(); this.o.beat(); }; }
  keep(auto = 0) { return store.set({ role: this.room.role || this.role, code: this.code, token: this.token, easy: this.room.easy, bots: this.room.bots, map: this.room.map, auto }); }
  // ---------- 開房間、加入、離開
  async create(s) {
    const job = ++this.job; this.role = 'host'; this.st = 'wait'; this.beat(); this.say(s ? '正在接回房間…' : '正在開房間…'); const end = performance.now() + (s ? 40000 : 20000); let e = null, h = null; this.token = s?.token || newToken();
    for (let i = 0; !h && performance.now() < end; i++) { this.code = s?.code || newCode(); try { h = await host(this.code, this.token, { conn: c => { if (this.room.role === 'host' && job === this.job) this.room.accept(c); else c.close(); } }, this.net); } catch (x) { e = x; if (job !== this.job) return; if (x?.type !== 'unavailable-id' && !(s && i < 6)) break; await new Promise(r => setTimeout(r, s ? 1500 : 200)); } }
    if (job !== this.job) { h?.close(); return; } if (!h) { this.out(s ? '房間接不回來了，請重新開一間：' + why(e) : why(e)); return; }
    this.h = h; this.room.open({ ...this.me, map: s?.map || this.o.at, easy: s ? s.easy : this.o.cfg.easy, bots: s ? s.bots : true }); this.st = 'in'; this.keep(); this.o.sound('ok'); this.say(this.auto ? '' : '把房號或邀請連結傳給朋友，至少兩個人就能開始');
  }
  async enter(raw, again) {
    const code = cleanCode(raw); if (!goodCode(code)) { this.say('房號是五個字，請再確認一次', true); this.o.sound('no'); $('#rcode').focus?.(); return; }
    const job = ++this.job; this.role = 'guest'; this.st = 'wait'; this.code = code; this.beat(); this.say(again ? '正在回到房間…' : '正在連到房間…'); const end = performance.now() + (again ? 70000 : 0); let c = null, e = null;
    do { try { c = await join(code, this.net); } catch (x) { e = x; } if (job !== this.job) { c?.close(); return; } if (!c && performance.now() < end) await new Promise(r => setTimeout(r, 1200)); if (job !== this.job) { c?.close(); return; } } while (!c && performance.now() < end);
    if (!c) { this.out(again ? '回不去原來的房間，房主可能已經離開' : why(e)); return; } this.room.enter(c, this.me); setTimeout(() => { if (job === this.job && this.st === 'wait') this.out('房主沒有回應，請再試一次'); }, 12000);
  }
  changed() { if (this.st === 'wait' && this.room.role === 'guest' && this.room.me) { this.st = 'in'; this.keep(); this.msg = ''; this.o.sound('ok'); } if (this.room.role === 'host' && this.inside) { this.keep(this.auto?.n || 0); if (this.room.list.length > 1 && !this.moving) this.msg = ''; } this.render(); }
  out(m, bad = true) { this.job++; this.room.leave(); const h = this.h; this.h = null; if (h) setTimeout(() => h.close(), 500); this.st = 'out'; this.auto = null; store.set(null); this.say(m || '', bad); }
  leave() { this.out('', false); this.o.end(); }
  lost(w, again) { if (this.moving) return; this.o.lost(); if (again && this.st === 'in') { this.auto = null; this.enter(this.code, true); } else this.out(LOST[w] || LOST.cut); }
  // ---------- 房間裡
  pick(o) { Object.assign(this.o.cfg, o); this.o.sound('ui'); this.o.look(); if (this.inside) this.room.mine(o); this.render(); }
  set(o) { if (this.room.role !== 'host' || this.auto) { this.o.sound('no'); return; } this.o.sound('ui'); this.room.set(o); }
  start() {
    const r = this.room; if (this.auto) return; if (r.list.length < 2) { this.say('至少要兩個人才能開始：把房號或邀請連結傳給朋友', true); this.o.sound('no'); return; }
    this.msg = ''; if (r.able.length === r.list.length) { r.start(); return; } this.auto = { n: r.list.length, t: performance.now() + WAIT * 1000 }; this.keep(this.auto.n); if (r.list.some(p => p.at !== r.map)) r.move(); this.render();
  }
  // 換地圖：每個人都重新載入，回來後用同一個房號接上，房主等人到齊就自動開始
  moved(map) { if (map === this.o.at) return; this.moving = true; this.keep(this.auto?.n || 0); this.say(`正在前往「${mapById(map).name}」…`); setTimeout(() => this.o.travel(map), this.room.role === 'host' ? 500 : 50); }
  tick() { const r = this.room; if (this.st === 'out') return; r.tick(); if (this.moving || !this.auto || r.role !== 'host') return; const n = r.able.length, all = n === r.list.length && n >= this.auto.n; if (all || performance.now() > this.auto.t) { this.auto = null; this.keep(); if (!r.start()) this.say('朋友還沒有回來，等他們回到房間再按開始', true); else this.msg = ''; } }
  act(a, b) {
    if (a === 'new') this.create(); else if (a === 'join') this.enter($('#rcode').value); else if (a === 'stop' || a === 'leave') { this.o.sound('ui'); this.leave(); } else if (a === 'close') this.o.hide(); else if (a === 'go') { if (this.room.role === 'host') this.start(); else { this.o.sound('ui'); this.room.mine({ ready: !this.room.me?.ready }); } }
    else if (a === 'code' || a === 'link') { const u = new URL(location.pathname, location.href); u.searchParams.set('room', this.code); u.searchParams.set('map', this.room.map); if (this.sig) u.searchParams.set('sig', this.sig); copyText(a === 'code' ? this.code : u.href).then(ok => { this.o.sound(ok ? 'ok' : 'no'); const t = b.textContent; if (b.dataset.t) return; b.dataset.t = t; b.textContent = ok ? '已複製' : '複製失敗'; setTimeout(() => { b.textContent = b.dataset.t; delete b.dataset.t; }, 1500); }); }
  }
  // 鍵盤：左右換角色、Q 換塗裝、Enter 準備或開始；房主多了 1～4 選地圖、E 換難度。在房間裡 Esc 不會離開，免得不小心
  key(e) {
    const c = e.code, act = document.activeElement, typing = act?.tagName === 'INPUT'; if (!this.locked) { if (c === 'Escape') { e.preventDefault(); this.o.hide(); } return; } if (typing || (c === 'Enter' || c === 'Space') && act?.tagName === 'BUTTON') return; if (!this.inside) { if (c === 'Escape') this.leave(); return; }
    const step = (L, v, n) => L[(L.findIndex(q => q.id === v) + n + L.length) % L.length].id, cf = this.o.cfg, i = +(/^(?:Digit|Numpad)([1-4])$/.exec(c)?.[1] || 0); if (c === 'ArrowLeft' || c === 'KeyA') this.pick({ hero: step(HEROES, cf.hero, -1) }); else if (c === 'ArrowRight' || c === 'KeyD') this.pick({ hero: step(HEROES, cf.hero, 1) }); else if (c === 'KeyQ') this.pick({ paint: step(PAINTS, cf.paint, 1) }); else if (c === 'Enter' || c === 'Space') { e.preventDefault(); this.act('go'); } else if (i) this.set({ map: MAPS[i - 1].id }); else if (c === 'KeyE') this.set({ easy: !this.room.easy });
  }
  pad(q, nav) { if (this.inside && q.hit(9)) { this.act('go'); return; } if (q.hit(q.back) && !this.locked) { this.bk = true; return; } if (this.bk && !q.down(q.back)) { this.bk = false; this.o.hide(); return; } nav.run($('#room'), q, false); }
  render() {
    const el = $('#room'), r = this.room, c = this.o.cfg, host = r.role === 'host', me = r.me; el.dataset.st = this.st; const m = $('#rmsg'), solo = this.inside && host && r.list.length < 2; let t = this.msg; if (this.inside && this.auto && !this.moving) t = `正在等大家載入地圖（${r.able.length} / ${this.auto.n}）…`; text(m, t); m.className = this.bad && t === this.msg ? 'bad' : ''; const nick = $('#rnick'); if (document.activeElement !== nick) nick.value = ls.get('nick', ''); if (!this.inside) return;
    el.classList.toggle('host', host); text($('#rno'), this.code); [...$('#rlist').children].forEach((li, i) => { const p = r.list[i], h = p && heroById(p.hero), pt = p && PAINTS.find(q => q.id === p.paint)?.pal || h?.pal; li.className = p ? p.no === r.my ? 'me' : '' : 'none'; li.style.setProperty('--c', p ? rgb(pt.OR) : ''); text(li.querySelector('b'), p ? (p.name || `玩家 ${p.no + 1}`) + (p.no ? '' : '（房主）') : r.bots ? '電腦對手' : '空位'); text(li.querySelector('span'), !p ? '' : h.name + '　' + (p.busy ? '比賽中' : !p.sync ? '連線中…' : !p.no ? '' : p.ready ? '準備好了' : '選角色中')); });
    const on = (s, f) => $$(s).forEach(b => b.classList.toggle('on', f(b.dataset))); on('#rheroes button', d => d.rh === c.hero); on('#rpaints button', d => d.rp === c.paint); on('#rmaps button', d => d.rm === r.map); on('#rdiff button', d => (d.re === '1') === r.easy); on('#rbots button', d => (d.rb === '1') === r.bots); for (const b of $$('#rmaps button,#rdiff button,#rbots button')) b.disabled = !host || !!this.auto; const H = heroById(c.hero); $$('#rpaints button').forEach(b => { const q = PAINTS.find(x => x.id === b.dataset.rp).pal || H.pal; b.style.setProperty('--a', rgb(q.OR)); b.style.setProperty('--b', rgb(q.CR)); });
    text($('#rhero'), `${H.name}　${H.ab.name}：${H.ab.desc}` + (H.id === 'tock' ? '。連線時別人的速度不受影響，變慢的只有障礙、頭目和道具' : '')); const go = $('#rgo'), wait = r.waiting.length, busy = r.list.some(p => p.no !== r.my && p.busy); text(go.firstElementChild, host ? this.auto ? '等大家回來…' : solo ? '等朋友加入' : busy ? '有人還在比賽，直接開始' : wait ? `${wait} 個人還沒準備，直接開始` : '開始比賽' : me?.ready ? '準備好了，等房主開始' : '準備'); go.classList.toggle('dim', host ? solo || !!this.auto : !!me?.ready); text($('#rping'), host ? '' : r.rtt ? `延遲約 ${Math.max(1, Math.round(r.rtt * 1000))} 毫秒` : '');
  }
}
