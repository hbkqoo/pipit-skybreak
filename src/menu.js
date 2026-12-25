// 標題選單（模式、角色、地圖、難度、塗裝）、操作說明與手把測試、排行與分享碼。只管畫面與輸入，真正換角色／換關由 main.js 的回呼處理
import { HEROES, PAINTS, heroById } from './heroes.js'; import { MAPS, mapById, mapIndex } from './maps.js'; import { ls, fmt, getRun, getDay } from './store.js'; import { daily, dayKey, dayName } from './board.js'; import { keyHtml, fillKeys, refreshKeys, KINDS } from './pad.js';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
import { ITEMS } from './dice.js'; import { ICONS, TINT } from './icons.js';
export const MODES = [{ id: 'race', name: '對戰', desc: '和三名對手搶第一：撞骰子拿道具，也可以把對手撞飛' }, { id: 'time', name: '計時', desc: '和幽靈比快：先贏過三位目標，再追自己的最佳紀錄' }, { id: 'daily', name: '每日挑戰', desc: '' }];
const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const rgb = c => `rgb(${c.map(x => Math.round(255 * Math.pow(Math.min(1, x), .4545))).join()})`;
export const ttKey = (easy, hero, map = 'coast') => `tt.${easy ? 'e' : 's'}.${hero}${map === 'coast' ? '' : '.' + map}`, dayStore = (key, easy) => `day.${key}.${easy ? 'e' : 's'}`;
export const mapPic = id => `${import.meta.env.BASE_URL}ui/map-${id}.webp`;
export const ALL_FEATHERS = MAPS.length * 5, featherId = (map, i) => mapIndex(map) * 10 + i; // 風羽編號：第幾張地圖 ×10 ＋ 第幾根
// 手把在一排按鈕之間移動、按下確定
export class Nav {
  constructor() { this.el = null; }
  pick(e) { this.el?.classList.remove('sel'); this.el = e; e?.classList.add('sel'); }
  run(root, q, first = true) { const L = [...root.querySelectorAll('button')].filter(b => !b.disabled && b.offsetParent); if (!L.includes(this.el)) this.pick(first ? L[0] : null); const n = (q.dir('right') || q.dir('down') ? 1 : 0) - (q.dir('left') || q.dir('up') ? 1 : 0); if (n && L.length) this.pick(L[this.el ? (L.indexOf(this.el) + n + L.length) % L.length : n > 0 ? 0 : L.length - 1]); if (q.hit(q.ok) && this.el) { this.el.click(); return true; } return !!n; }
}
export class Menu {
  // on：{ change(cfg), start(), sound(name), load(code)→錯誤訊息或空字串, clearFriend(), friend()→載入的朋友紀錄, friendOn()→那份紀錄在目前的地圖／模式／難度用得上嗎, target()→按開始會去的地圖 }
  constructor(cfg, on, pad) {
    this.cfg = cfg; this.on = on; this.pd = pad; this.open = null; this.nav = new Nav();
    $('#hit').innerHTML = '<p>對戰模式的路上有一排排骰子，撞到就會轉出一個道具；名次越後面，越容易拿到追趕用的。對手也會撿。</p>' + ITEMS.map(t => `<div style="--c:${TINT[t.id]}"><i><svg viewBox="-24 -24 48 48" aria-hidden="true">${ICONS[t.id]}</svg></i><b>${t.name}</b><span>${t.use}${t.dodge ? `<small>怎麼躲：${t.dodge}</small>` : ''}</span></div>`).join('');
    $('#modes').innerHTML = MODES.map(m => `<button data-mode="${m.id}">${m.name}</button>`).join('');
    $('#heroes').innerHTML = HEROES.map((h, i) => `<button data-hero="${h.id}" aria-label="${h.name} ${h.zh}" style="--i:${i};--c:${rgb(h.pal.OR)};--e:${rgb(h.pal.CR)}"><i></i><b>${h.zh}</b></button>`).join('');
    $('#maps').innerHTML = MAPS.map((m, i) => `<button data-map="${m.id}" aria-label="地圖 ${m.name}"><i style="background-image:url(${mapPic(m.id)})"></i><kbd>${i + 1}</kbd><em></em><b>${m.name}</b><span>${m.line}<small>${m.trap}</small></span></button>`).join('') + '<p id="mapnote"></p>';
    $('#paints').innerHTML = PAINTS.map(p => `<button data-paint="${p.id}" aria-label="塗裝 ${p.name}"><i></i></button>`).join('');
    $('#title').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (e.detail) b.blur(); const d = b.dataset; if (d.mode) this.set({ mode: d.mode }); else if (d.hero) this.set({ hero: d.hero }); else if (d.map) this.map(d.map); else if (d.paint) this.paint(d.paint); else if (d.easy) this.set({ easy: d.easy === '1' }); else if (d.show) this.show(d.show); });
    for (const o of $$('.panel')) o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-close]')) this.hide(); });
    $('#help').addEventListener('click', e => { const d = e.target.closest('button')?.dataset; if (!d) return; if (d.tab) this.tab(d.tab); else if (d.vib) { this.set({ vib: d.vib === '1' }); if (d.vib === '1') this.pd.buzz(.7, .5, 300); this.tab(); } else if (d.gly) { this.set({ glyph: d.gly }); refreshKeys(this.pd); this.tab(); } });
    $('#bform').addEventListener('submit', e => { e.preventDefault(); const m = this.on.load($('#code').value), q = $('#bmsg'); q.textContent = m || '載入成功，按開始就能和這位朋友比賽'; q.className = m ? 'bad' : 'good'; if (!m) { $('#code').value = ''; this.render(); this.board(); } });
    $('#nick').value = ls.get('nick', ''); $('#nick').addEventListener('input', e => ls.set('nick', e.target.value.trim().slice(0, 10))); $('#nofriend').onclick = () => { this.on.clearFriend(); this.render(); this.board(); };
    this.render();
  }
  get feathers() { return ls.get('feathers', []).length; }
  set(o, quiet) { const k = Object.keys(o)[0]; if (this.cfg[k] === o[k]) return; Object.assign(this.cfg, o); if (!quiet) this.on.sound('ui'); this.on.change(k); this.render(); }
  paint(id) { const p = PAINTS.find(q => q.id === id); if (p.need > this.feathers) { this.on.sound('no'); $('#pnote').textContent = `「${p.name}」要先找到 ${p.need} 根風羽，目前 ${this.feathers} 根`; return; } this.set({ paint: id }); }
  map(id) { if (this.cfg.mode === 'daily') { this.on.sound('no'); const n = $('#mapnote'); n.classList.remove('no'); void n.offsetWidth; n.classList.add('no'); return; } this.set({ map: id }); }
  step(list, cur, n) { const i = list.indexOf(cur); return list[(i + n + list.length) % list.length]; }
  show(id) { this.hide(true); this.open = id; this.bk = false; this.nav.pick(null); if (id === 'board') this.board(); if (id === 'help') this.tab(this.pd.dev === 'kb' ? 'kb' : 'pad'); $('#' + id).classList.add('on'); this.on.sound('ui'); }
  hide(quiet) { if (!this.open) return false; $('#' + this.open).classList.remove('on'); this.open = null; this.nav.pick(null); document.activeElement?.blur?.(); if (!quiet) this.on.sound('ui'); return true; }
  // 標題畫面的鍵盤操作；回傳 true 代表已處理
  key(e) {
    const c = e.code, act = document.activeElement; if (this.open) { if (c === 'Escape' || (c === 'KeyH' || c === 'KeyB' || c === 'Enter') && act?.tagName !== 'INPUT' && act?.tagName !== 'BUTTON') { e.preventDefault(); this.hide(); return true; } return true; }
    if ((c === 'Enter' || c === 'Space') && act?.tagName === 'BUTTON' && act.id !== 'go') return true; const H = HEROES.map(h => h.id), M = MODES.map(m => m.id), nav = { ArrowLeft: () => this.set({ hero: this.step(H, this.cfg.hero, -1) }), ArrowRight: () => this.set({ hero: this.step(H, this.cfg.hero, 1) }), ArrowUp: () => this.set({ mode: this.step(M, this.cfg.mode, -1) }), ArrowDown: () => this.set({ mode: this.step(M, this.cfg.mode, 1) }), KeyE: () => this.set({ easy: !this.cfg.easy }), KeyQ: () => { const L = PAINTS.filter(p => p.need <= this.feathers).map(p => p.id); if (L.length < 2) this.paint('night'); else this.set({ paint: this.step(L, this.cfg.paint, 1) }); }, KeyH: () => this.show('help'), KeyB: () => this.show('board') }; nav.KeyA = nav.ArrowLeft; nav.KeyD = nav.ArrowRight; nav.KeyW = nav.ArrowUp; nav.KeyS = nav.ArrowDown; MAPS.forEach((m, i) => { nav['Digit' + (i + 1)] = nav['Numpad' + (i + 1)] = () => this.map(m.id); });
    if (nav[c]) { e.preventDefault(); nav[c](); return true; } if (c === 'Enter' || c === 'Space') { e.preventDefault(); this.on.start(); return true; } return false;
  }
  // 手把：十字鍵或左搖桿左右換角色、上下換模式，肩鍵換地圖，左邊鍵換難度，上面鍵換塗裝
  pad(q) {
    if (this.open) { if (this.open === 'help') this.test(q); this.nav.run($('#' + this.open), q, false); if (q.down(q.back)) this.bk = true; else if (this.bk) this.hide(); return; }
    const K = c => this.key({ code: c, preventDefault() { } }); for (const [d, c] of [['left', 'ArrowLeft'], ['right', 'ArrowRight'], ['up', 'ArrowUp'], ['down', 'ArrowDown']]) if (q.dir(d)) K(c);
    const M = MAPS.map(m => m.id); if (q.hit(4)) this.map(this.step(M, this.cfg.map, -1)); if (q.hit(5)) this.map(this.step(M, this.cfg.map, 1)); if (q.hit(2)) K('KeyE'); if (q.hit(3)) K('KeyQ'); if (q.hit(8)) this.show('help'); else if (q.hit(7) && !q.half) this.show('board'); else if (q.hit(q.ok) || q.hit(9)) this.on.start();
  }
  // 操作說明：鍵盤與手把兩頁；手把頁會把按到的鍵點亮，順便當測試工具
  tab(t = this.tb) {
    this.tb = t; const p = this.pd, on = (s, f) => $$(s).forEach(b => b.classList.toggle('on', f(b.dataset))); on('#htabs button', d => d.tab === t); $('#hkb').style.display = t === 'kb' ? '' : 'none'; $('#hpad').style.display = t === 'pad' ? '' : 'none'; $('#hit').style.display = t === 'item' ? '' : 'none'; on('#vib button', d => (d.vib === '1') === (this.cfg.vib !== false)); on('#gly button', d => d.gly === (this.cfg.glyph || 'auto'));
    const R = p.half ? [['steer', '轉向（油門自動踩住）', 's'], ['jump', '跳躍，空中再按是衝刺', 0], ['drift', '甩尾，空中是特技', 1], ['ability', '角色能力', 3], ['item', '使用骰子道具', 2], ['boost', '噴射', 5], ['brake', '煞車，空中下砸', 4], ['pause', '暫停', 9]] : [['acc', '加速', 7], ['brake', '煞車，空中下砸', 6], ['steer', '轉向（十字鍵也可以）', 's'], ['jump', '跳躍，空中再按是衝刺', 0], ['boost', '噴射', 2], ['mapR', '噴射（另一顆）', 5], ['drift', '甩尾，空中是特技', 1], ['ability', '角色能力', 3], ['item', '使用骰子道具', 4], ['pause', '暫停', 9]];
    const pk = p.kind === 'kb' ? { kind: this.cfg.glyph && this.cfg.glyph !== 'auto' ? this.cfg.glyph : 'ps', half: '', ok: 0, back: 1 } : p; $('#prow').innerHTML = R.map(([k, n, i]) => `<div data-i="${i}">${keyHtml(k, pk).replace(' data-k=', ' data-x=')}<span>${n}</span></div>`).join(''); $('#pname').innerHTML = p.info && p.live ? `已連接：<b>${esc(p.info.name)}</b>　按按看，按到的那一格會亮` : '還沒偵測到手把：用 USB 接上或藍牙配對後，按一下手把上的任意鍵';
  }
  test(q) { if (this.tb !== 'pad') return; if (this.seen !== q.info) { this.seen = q.info; this.tab(); } for (const e of $$('#prow>div')) { const i = e.dataset.i, on = i === 's' ? Math.abs(q.steer) > .02 : q.down(+i); e.classList.toggle('on', on); if (i === 's') e.style.setProperty('--x', q.steer.toFixed(2)); } }
  render() {
    const c = this.cfg, h = heroById(c.hero), n = this.feathers, F = ls.get('feathers', []), D = daily(c.day || dayKey()), fr = this.on.friend(), T = this.on.target(), dy = c.mode === 'daily', past = dy && D.key !== dayKey(); /* past：跑的是朋友那一天，不是今天 */ $$('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === c.mode)); $$('#heroes button').forEach(b => b.classList.toggle('on', b.dataset.hero === c.hero)); $$('#diff button').forEach(b => b.classList.toggle('on', (b.dataset.easy === '1') === c.easy));
    $('#mdesc').innerHTML = this.on.friendOn() ? `對手：<b>${esc(fr.name || heroById(fr.hero).zh)}</b>　${heroById(fr.hero).name}　${fmt(fr.t)}${dy ? `　${dayName(D.key)}・<b>${D.mod.name}</b>` : ''}` : dy ? `${dayName(D.key)}　<b>${D.mod.name}</b>：${D.mod.desc}，障礙重新排列` : fr && fr.mode === 'time' && c.mode === 'time' ? `<b>${esc(fr.name || heroById(fr.hero).zh)}</b> 的紀錄在「${mapById(fr.map).name}・${fr.easy ? '輕鬆' : '標準'}」，切過去就能比` : MODES.find(m => m.id === c.mode).desc;
    $('#tsub').textContent = mapById(T).en.toLowerCase(); $('#maps').classList.toggle('lock', dy); $$('#maps button').forEach(b => { const id = b.dataset.map, on = id === T, best = c.mode === 'time' ? getRun(ttKey(c.easy, c.hero, id))?.T : 0; b.classList.toggle('on', on); b.querySelector('em').innerHTML = dy && on ? past ? dayName(D.key) + '的地圖' : '今天的地圖' : (best ? `<u>${fmt(best)}</u>` : '') + [0, 1, 2, 3, 4].map(i => `<s class="${F.includes(featherId(id, i)) ? 'on' : ''}"></s>`).join(''); }); $('#mapnote').innerHTML = past ? `這是朋友 ${dayName(D.key)}那天的挑戰，規則：${D.mod.desc}` : dy ? '每日挑戰的地圖由日期決定，每天輪換' : this.pd.kind === 'kb' ? fillKeys('{mapL}～{mapR} 換地圖', this.pd) : fillKeys('{mapL}{mapR} 換地圖', this.pd); $('#mapnote').innerHTML += `<span class="ml">　${mapById(T).line}，${mapById(T).trap}</span>`;
    $('#hname').innerHTML = `${h.name}<small>${h.zh}　${h.kind}</small>`; $('#hbars').innerHTML = Object.entries(h.bars).map(([k, v]) => `<span>${k}</span><i>${[1, 2, 3, 4, 5].map(i => `<u class="${i <= v ? 'on' : ''}"></u>`).join('')}</i>`).join(''); $('#hab').innerHTML = `${keyHtml('ability', this.pd)}<b>${h.ab.name}</b>${h.ab.desc}`;
    $$('#paints button').forEach(b => { const p = PAINTS.find(q => q.id === b.dataset.paint), q = p.pal || h.pal; b.classList.toggle('on', p.id === c.paint); b.classList.toggle('lock', p.need > n); b.style.setProperty('--a', rgb(q.OR)); b.style.setProperty('--b', rgb(q.CR)); b.title = p.need > n ? `找到 ${p.need} 根風羽解鎖` : p.name; });
    const next = PAINTS.find(p => p.need > n); $('#pnote').textContent = next ? `風羽 ${n} / ${ALL_FEATHERS}，再找 ${next.need - n} 根解鎖「${next.name}」` : '四張地圖的風羽全部找到了'; $('#dnote').textContent = c.easy ? '迴圈不會掉、頭目較慢、受傷較輕' : '太慢會從迴圈掉下來，但很快就能重來';
  }
  board() {
    const c = this.cfg, mp = c.mode === 'daily' ? c.map : this.on.target(), D = daily(c.day || dayKey()), d = getDay(dayStore(D.key, c.easy)), best = HEROES.map(h => [h, getRun(ttKey(c.easy, h.id, mp))]).filter(q => q[1]).sort((a, b) => a[1].T - b[1].T), fr = this.on.friend(), row = (i, a, b, x) => `<tr><td>${i}</td><td>${a}</td><td>${b}</td><td>${x}</td></tr>`;
    $('#bday').innerHTML = `${dayName(D.key)}　${mapById(D.map).name}・${D.mod.name}<small>${c.easy ? '輕鬆' : '標準'}</small>`; $('#btab1').innerHTML = d.list.length ? d.list.map((q, i) => row(i + 1, heroById(q.hero).zh, fmt(q.t), q.pts.toLocaleString())).join('') : `<tr><td colspan="4">還沒有紀錄，${D.key === dayKey() ? '今天的' : ''}第一名等你來拿</td></tr>`; $('#bmap').innerHTML = `${mapById(mp).name}<small>${c.easy ? '輕鬆' : '標準'}</small>`; $('#btab2').innerHTML = best.length ? best.map(([h, q], i) => row(i + 1, h.zh, h.name, fmt(q.T))).join('') : '<tr><td colspan="4">這張地圖還沒有紀錄，先跑一趟計時模式</td></tr>';
    $('#fnow').innerHTML = fr ? `目前的對手：<b>${esc(fr.name || heroById(fr.hero).zh)}</b>（${mapById(fr.map).name}・${fr.mode === 'daily' ? dayName(fr.day) + '每日挑戰' : '計時'}・${fr.easy ? '輕鬆' : '標準'}・${fmt(fr.t)}）` : ''; $('#nofriend').style.display = fr ? '' : 'none';
  }
}
export { KINDS };
