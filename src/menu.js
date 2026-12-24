// 標題選單、操作說明、排行與分享碼、暫停、結算按鈕。只管畫面與輸入，真正換角色／換關由 main.js 的回呼處理
import { HEROES, PAINTS, heroById } from './heroes.js'; import { ls, fmt } from './store.js'; import { daily, dayKey, dayName } from './board.js';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
export const MODES = [{ id: 'race', name: '對戰', desc: '和三名對手搶第一：可以擦撞、撞飛、跟在後面借尾流' }, { id: 'time', name: '計時', desc: '和幽靈比快，破紀錄就換你當下一個幽靈' }, { id: 'daily', name: '每日挑戰', desc: '' }];
const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const rgb = c => `rgb(${c.map(x => Math.round(255 * Math.pow(Math.min(1, x), .4545))).join()})`;
export const ttKey = (easy, hero) => `tt.${easy ? 'e' : 's'}.${hero}`, dayStore = (key, easy) => `day.${key}.${easy ? 'e' : 's'}`;
export class Menu {
  // on：{ change(cfg), start(), sound(name), load(code)→錯誤訊息或空字串, clearFriend(), friend()→載入的朋友紀錄 }
  constructor(cfg, on) {
    this.cfg = cfg; this.on = on; this.open = null; this.pg = {};
    $('#modes').innerHTML = MODES.map(m => `<button data-mode="${m.id}">${m.name}</button>`).join('');
    $('#heroes').innerHTML = HEROES.map((h, i) => `<button data-hero="${h.id}" aria-label="${h.name} ${h.zh}" style="--i:${i};--c:${rgb(h.pal.OR)};--e:${rgb(h.pal.CR)}"><i></i><b>${h.zh}</b></button>`).join('');
    $('#paints').innerHTML = PAINTS.map(p => `<button data-paint="${p.id}" aria-label="塗裝 ${p.name}"><i></i></button>`).join('');
    $('#title').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (e.detail) b.blur(); const d = b.dataset; if (d.mode) this.set({ mode: d.mode }); else if (d.hero) this.set({ hero: d.hero }); else if (d.paint) this.paint(d.paint); else if (d.easy) this.set({ easy: d.easy === '1' }); else if (d.show) this.show(d.show); });
    for (const o of $$('.panel')) o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-close]')) this.hide(); });
    $('#bform').addEventListener('submit', e => { e.preventDefault(); const m = this.on.load($('#code').value), q = $('#bmsg'); q.textContent = m || '載入成功，按開始就能和這位朋友比賽'; q.className = m ? 'bad' : 'good'; if (!m) { $('#code').value = ''; this.render(); this.board(); } });
    $('#nick').value = ls.get('nick', ''); $('#nick').addEventListener('input', e => ls.set('nick', e.target.value.trim().slice(0, 10))); $('#nofriend').onclick = () => { this.on.clearFriend(); this.render(); this.board(); };
    this.render();
  }
  get feathers() { return ls.get('feathers', []).length; }
  set(o, quiet) { const k = Object.keys(o)[0]; if (this.cfg[k] === o[k]) return; Object.assign(this.cfg, o); if (!quiet) this.on.sound('ui'); this.on.change(k); this.render(); }
  paint(id) { const p = PAINTS.find(q => q.id === id); if (p.need > this.feathers) { this.on.sound('no'); $('#pnote').textContent = `「${p.name}」要先找到 ${p.need} 根風羽，目前 ${this.feathers} 根`; return; } this.set({ paint: id }); }
  step(list, cur, n) { const i = list.indexOf(cur); return list[(i + n + list.length) % list.length]; }
  show(id) { this.hide(true); this.open = id; if (id === 'board') this.board(); $('#' + id).classList.add('on'); this.on.sound('ui'); }
  hide(quiet) { if (!this.open) return false; $('#' + this.open).classList.remove('on'); this.open = null; document.activeElement?.blur?.(); if (!quiet) this.on.sound('ui'); return true; }
  // 標題畫面的鍵盤操作；回傳 true 代表已處理
  key(e) {
    const c = e.code, act = document.activeElement; if (this.open) { if (c === 'Escape' || (c === 'KeyH' || c === 'KeyB' || c === 'Enter') && act?.tagName !== 'INPUT' && act?.tagName !== 'BUTTON') { e.preventDefault(); this.hide(); return true; } return true; }
    if ((c === 'Enter' || c === 'Space') && act?.tagName === 'BUTTON' && act.id !== 'go') return true; const H = HEROES.map(h => h.id), M = MODES.map(m => m.id), nav = { ArrowLeft: () => this.set({ hero: this.step(H, this.cfg.hero, -1) }), ArrowRight: () => this.set({ hero: this.step(H, this.cfg.hero, 1) }), ArrowUp: () => this.set({ mode: this.step(M, this.cfg.mode, -1) }), ArrowDown: () => this.set({ mode: this.step(M, this.cfg.mode, 1) }), KeyE: () => this.set({ easy: !this.cfg.easy }), KeyQ: () => { const L = PAINTS.filter(p => p.need <= this.feathers).map(p => p.id); if (L.length < 2) this.paint('night'); else this.set({ paint: this.step(L, this.cfg.paint, 1) }); }, KeyH: () => this.show('help'), KeyB: () => this.show('board') }; nav.KeyA = nav.ArrowLeft; nav.KeyD = nav.ArrowRight; nav.KeyW = nav.ArrowUp; nav.KeyS = nav.ArrowDown;
    if (nav[c]) { e.preventDefault(); nav[c](); return true; } if (c === 'Enter' || c === 'Space') { e.preventDefault(); this.on.start(); return true; } return false;
  }
  // 手把：左右換角色、上下換模式、X 難度、Y 塗裝、A 開始、B 關閉視窗
  pad(gp) { const ax = gp.axes, b = i => !!gp.buttons[i]?.pressed, now = { ArrowLeft: b(14) || ax[0] < -.6, ArrowRight: b(15) || ax[0] > .6, ArrowUp: b(12) || ax[1] < -.6, ArrowDown: b(13) || ax[1] > .6, KeyE: b(2), KeyQ: b(3), Enter: b(0) || b(9), Escape: b(1) }; for (const k in now) { if (now[k] && !this.pg[k]) this.key({ code: k, preventDefault() { } }); this.pg[k] = now[k]; } }
  render() {
    const c = this.cfg, h = heroById(c.hero), n = this.feathers, D = daily(c.day || dayKey()), fr = this.on.friend(); $$('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === c.mode)); $$('#heroes button').forEach(b => b.classList.toggle('on', b.dataset.hero === c.hero)); $$('#diff button').forEach(b => b.classList.toggle('on', (b.dataset.easy === '1') === c.easy));
    $('#mdesc').innerHTML = fr && c.mode === fr.mode ? `對手：<b>${esc(fr.name || heroById(fr.hero).zh)}</b>　${heroById(fr.hero).name}　${fmt(fr.t)}` : c.mode === 'daily' ? `${dayName(D.key)}　<b>${D.mod.name}</b>：${D.mod.desc}，障礙重新排列` : MODES.find(m => m.id === c.mode).desc;
    $('#hname').innerHTML = `${h.name}<small>${h.zh}　${h.kind}</small>`; $('#hbars').innerHTML = Object.entries(h.bars).map(([k, v]) => `<span>${k}</span><i>${[1, 2, 3, 4, 5].map(i => `<u class="${i <= v ? 'on' : ''}"></u>`).join('')}</i>`).join(''); $('#hab').innerHTML = `<kbd>Q</kbd><b>${h.ab.name}</b>${h.ab.desc}`;
    $$('#paints button').forEach(b => { const p = PAINTS.find(q => q.id === b.dataset.paint), q = p.pal || h.pal; b.classList.toggle('on', p.id === c.paint); b.classList.toggle('lock', p.need > n); b.style.setProperty('--a', rgb(q.OR)); b.style.setProperty('--b', rgb(q.CR)); b.title = p.need > n ? `找到 ${p.need} 根風羽解鎖` : p.name; });
    const next = PAINTS.find(p => p.need > n); $('#pnote').textContent = next ? `風羽 ${n} / 5，再找 ${next.need - n} 根解鎖「${next.name}」` : '五根風羽全部找到了'; $('#dnote').textContent = c.easy ? '迴圈不會掉、頭目較慢、受傷較輕' : '太慢會從迴圈掉下來，但很快就能重來';
  }
  board() {
    const c = this.cfg, D = daily(c.day || dayKey()), d = ls.get(dayStore(D.key, c.easy), null), best = HEROES.map(h => [h, ls.get(ttKey(c.easy, h.id), null)]).filter(q => q[1]).sort((a, b) => a[1].T - b[1].T), fr = this.on.friend(), row = (i, a, b, x) => `<tr><td>${i}</td><td>${a}</td><td>${b}</td><td>${x}</td></tr>`;
    $('#bday').innerHTML = `${dayName(D.key)}　${D.mod.name}<small>${c.easy ? '輕鬆' : '標準'}</small>`; $('#btab1').innerHTML = d?.list?.length ? d.list.map((q, i) => row(i + 1, heroById(q.hero).zh, fmt(q.t), q.pts.toLocaleString())).join('') : '<tr><td colspan="4">還沒有紀錄，今天的第一名等你來拿</td></tr>'; $('#btab2').innerHTML = best.length ? best.map(([h, q], i) => row(i + 1, h.zh, h.name, fmt(q.T))).join('') : '<tr><td colspan="4">還沒有紀錄，先跑一趟計時模式</td></tr>';
    $('#fnow').innerHTML = fr ? `目前的對手：<b>${esc(fr.name || heroById(fr.hero).zh)}</b>（${fr.mode === 'daily' ? dayName(fr.day) + '每日挑戰' : '計時'}・${fr.easy ? '輕鬆' : '標準'}・${fmt(fr.t)}）` : ''; $('#nofriend').style.display = fr ? '' : 'none';
  }
}
