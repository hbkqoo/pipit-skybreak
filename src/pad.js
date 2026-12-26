// 手把：PS4、PS5、Xbox One／Series、Switch Pro、Joy-Con。負責讀取、辨識機型、按鍵圖示、震動
// 按鍵編號一律用瀏覽器的標準排列（照位置，不照字母）：0 下、1 右、2 左、3 上、4／5 肩鍵、6／7 板機、8／9 小鍵、12～15 十字鍵上下左右
// 型號代號與排列對過 Chromium（gamepad_id_list、gamepad_standard_mappings_win、nintendo_controller）、Firefox（GamepadRemapping）與 SDL_GameControllerDB
const NAMES = { '054c:05c4': 'PS4 手把', '054c:09cc': 'PS4 手把', '054c:0ba0': 'PS4 手把', '054c:0ce6': 'PS5 手把', '054c:0df2': 'PS5 Edge 手把', '057e:2009': 'Switch Pro 手把', '057e:200e': 'Joy-Con 左右一組', '057e:2006': '單支 Joy-Con（左）', '057e:2007': '單支 Joy-Con（右）', '057e:2069': 'Switch 2 Pro 手把' };
export const KINDS = { ps: 'PlayStation', xb: 'Xbox', sw: 'Switch' };
// Chrome 的名稱帶「Vendor: 054c Product: 0ce6」，Firefox 是「054c-0ce6-名稱」；Xbox 在 Windows 只給 XInput，Safari 只給產品名
export function identify(id = '') {
  const m = id.match(/vendor:\s*([0-9a-f]{4})\s+product:\s*([0-9a-f]{4})/i) || id.match(/^([0-9a-f]{1,4})-([0-9a-f]{1,4})-/i), v = m ? m[1].toLowerCase().padStart(4, '0') : '', d = m ? m[2].toLowerCase().padStart(4, '0') : '', key = v + ':' + d;
  const kind = v === '054c' || !v && /dualsense|dualshock|playstation|\bps[345]\b/i.test(id) ? 'ps' : v === '057e' || !v && /joy-?con|nintendo|switch|^pro controller/i.test(id) ? 'sw' : 'xb';
  const half = /joy-con l\+r/i.test(id) ? '' : d === '2006' && v === '057e' || /joy-con \(l\)/i.test(id) ? 'L' : d === '2007' && v === '057e' || /joy-con \(r\)/i.test(id) ? 'R' : '';
  const name = NAMES[key] || (kind === 'ps' ? /dualsense/i.test(id) ? 'PS5 手把' : /dualshock 4/i.test(id) ? 'PS4 手把' : 'PlayStation 手把' : kind === 'sw' ? half ? NAMES[half === 'L' ? '057e:2006' : '057e:2007'] : 'Switch 手把' : /xinput|xbox/i.test(id) || v === '045e' ? 'Xbox 手把' : '手把'); return { kind, name, half, key };
}
// 瀏覽器沒有轉成標準排列時的原始順序；十字鍵多半是第 9 軸的八方向值
const PS = { b: [1, 2, 0, 3, 4, 5, -1, -1, 8, 9, 10, 11], tr: [3, 4], hat: 9 }, RAW = { ps: PS, sw: { b: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], hat: 9 }, '057e:2069': { b: [0, 1, 2, 3, 12, 4, 13, 5, 14, 6, 15, 7, 11, 8, 10, 9], flip: true } };
const hat = v => !v || Math.abs(v) > 1.01 ? [0, 0, 0, 0] : [v < -.7 || v >= .95, v >= -.2 && v < .45, v >= .4, v >= -.75 && v < -.1].map(Number);
export function norm(gp, info = identify(gp.id)) {
  const val = i => { const q = gp.buttons[i]; return q ? typeof q === 'number' ? q : Math.max(q.value || 0, q.pressed ? 1 : 0) : 0; }, ax = i => { const v = gp.axes[i]; return Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0; }; const raw = gp.mapping === '' && (RAW[info.key] || (info.kind !== 'xb' && RAW[info.kind])); const v = [];
  if (!raw) { for (let i = 0; i < 16; i++) v.push(val(i)); if (gp.mapping === '' && gp.axes.length > 9) hat(gp.axes[9]).forEach((q, i) => { v[12 + i] = Math.max(v[12 + i], q); }); } else { for (let i = 0; i < 16; i++) v.push(raw.b[i] >= 0 ? val(raw.b[i]) : 0); if (raw.tr) raw.tr.forEach((a, i) => { v[6 + i] = gp.axes[a] ? (ax(a) + 1) / 2 : 0; }); if (raw.hat) hat(gp.axes[raw.hat]).forEach((q, i) => { v[12 + i] = q; }); }
  return { v, x: ax(0), y: ax(1) * (raw && raw.flip ? -1 : 1) };
}
const DEAD = .14, DIRS = ['up', 'down', 'left', 'right'];
export class Pads {
  // on：{ device(種類或 'kb'), lost(名稱), found(名稱) }；cfg：{ vib, glyph }
  constructor(cfg, on = {}) { this.cfg = cfg; this.on = on; this.i = -1; this.was = {}; this.v = new Array(16).fill(0); this.h = new Array(16).fill(false); this.d = {}; this.dt = {}; this.x = this.y = 0; this.info = null; this.live = false; this.dev = 'kb'; this.bz = { t: 0, k: 0 }; }
  get kind() { return this.dev === 'kb' ? 'kb' : this.cfg.glyph && this.cfg.glyph !== 'auto' ? this.cfg.glyph : this.info?.kind || 'xb'; }
  get half() { return this.info?.half || ''; }
  // 任天堂的確定鍵在右邊、返回在下面；其他手把相反。單支 Joy-Con 橫拿時一律用下面那顆確定
  get ok() { return this.kind === 'sw' && !this.half ? 1 : 0; } get back() { return 1 - this.ok; }
  down(i) { return this.live && this.v[i] > (i === 6 || i === 7 ? .3 : .5); } hit(i) { return this.live && this.h[i]; } dir(k) { return this.live && !!this.d[k]; }
  // 轉向：死區之後重新拉回 0..1，並稍微壓低小角度，微調比較穩
  get steer() { if (!this.live) return 0; const a = Math.abs(this.x); if (a > DEAD) return Math.sign(this.x) * Math.min(1, (a - DEAD) / (.94 - DEAD)) ** 1.25; return (this.down(15) ? 1 : 0) - (this.down(14) ? 1 : 0); }
  device(k) { if (this.dev === k) return; this.dev = k; this.on.device?.(this.kind); }
  // 每個畫面讀一次。誰有動作就聽誰的：同時插兩支、或轉接程式多出一支虛擬手把時都不會搶
  poll(dt = 1 / 60) {
    let L; try { L = navigator.getGamepads?.() || []; } catch { L = []; } let best = null, cur = null; this.h.fill(false); this.d = {};
    for (let k = 0; k < L.length; k++) { const gp = L[k]; if (!gp || gp.connected === false || !gp.buttons || gp.buttons.length < 4) continue; const id = gp.index ?? k, w = this.was[id] ??= { id: null, v: [], x: 0, y: 0 }; if (w.id !== gp.id) { w.id = gp.id; w.info = identify(gp.id); } const n = norm(gp, w.info), s = { gp, id, w, n, act: n.v.some((q, i) => q > (i === 6 || i === 7 ? .3 : .5)) || Math.hypot(n.x, n.y) > .5 }; if (id === this.i) cur = s; if (s.act && !(best && best.id === this.i)) best = s; s.edge = n.v.map((q, i) => { const t = i === 6 || i === 7 ? .3 : .5; return q > t && !(w.v[i] > t); }); w.v = n.v; }
    if (this.i >= 0 && !cur) { const nm = this.info?.name || '手把'; delete this.was[this.i]; this.i = -1; this.live = false; this.v.fill(0); this.x = this.y = 0; const was = this.dev; this.device('kb'); if (was !== 'kb') this.on.lost?.(nm); }
    const s = cur && (cur.act || !best) ? cur : best; if (!s) return null; if (s.id !== this.i || this.info !== s.w.info) { this.i = s.id; this.info = s.w.info; this.dt = {}; if (this.dev !== 'kb') this.on.device?.(this.kind); } this.live = true; this.gp = s.gp; this.v = s.n.v; this.x = s.n.x; this.y = s.n.y; this.h = s.edge; if (s.act) this.device('pad');
    // 方向：十字鍵或左搖桿，按住會連續移動
    const on = { up: this.down(12) || this.y < -.6, down: this.down(13) || this.y > .6, left: this.down(14) || this.x < -.6, right: this.down(15) || this.x > .6 }; for (const k of DIRS) { if (!on[k]) { this.dt[k] = 0; continue; } const a = this.dt[k] || 0, b = a + dt; this.d[k] = !a || a < .42 && b >= .42 || a >= .42 && Math.floor((a - .42) / .13) !== Math.floor((b - .42) / .13); this.dt[k] = b; } return this;
  }
  // 震動：強的可以蓋過弱的，弱的不會打斷正在進行的強震動。瀏覽器或手把不支援時安靜略過
  buzz(strong, weak, ms) {
    if (!this.live || this.dev === 'kb' || this.cfg.vib === false) return; const t = performance.now(), k = Math.max(strong, weak * .7); if (t < this.bz.t && k < this.bz.k) return; const a = this.gp?.vibrationActuator, q = this.gp?.hapticActuators?.[0]; if (!a?.playEffect && !q?.pulse) return; this.bz = { t: t + ms * .8, k }; const c = x => Math.max(0, Math.min(1, x));
    try { const r = a?.playEffect ? a.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: c(strong), weakMagnitude: c(weak) }) : q.pulse(c(k), ms); r?.catch?.(() => { }); } catch { /* 有些手把回報支援但實際不行 */ }
  }
  still() { try { this.gp?.vibrationActuator?.reset?.()?.catch?.(() => { }); } catch { /* 同上 */ } this.bz = { t: 0, k: 0 }; }
}
// ---------- 按鍵圖示：同一段提示文字寫 {jump}，依目前用的裝置換成鍵盤鍵名或手把圖示
const KB = { jump: 'Space', trick: 'E', drift: 'E', boost: 'Shift', ability: 'Q', item: 'F', brake: 'S', acc: 'W', pause: 'P', ok: 'Enter', back: 'Esc', easy: 'E', paint: 'Q', help: 'H', board: 'B', online: 'N', again: 'R', home: 'T', mute: 'M', copy: 'C', mapL: '1', mapR: '4', steer: 'A D', hero: '← →', mode: '↑ ↓', select: '← →' };
const AT = { jump: 0, trick: 1, drift: 1, boost: 2, ability: 3, item: 4, brake: 6, acc: 7, pause: 9, easy: 2, paint: 3, help: 8, board: 7, online: 6, copy: 3, mapL: 4, mapR: 5 }, SOLO = { boost: 5, item: 2, brake: 4, board: null, online: null, acc: null, mapL: 4, mapR: 5 };
const TX = { ps: ['', '', '', '', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options'], xb: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu'], sw: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '＋'] }, HALF = { L: ['◀', '▼', '▲', '▶', 'SL', 'SR', '', '', 'L', '−'], R: ['A', 'X', 'B', 'Y', 'SL', 'SR', '', '', 'R', '＋'] };
const svg = d => `<svg viewBox="-10 -10 20 20" aria-hidden="true">${d}</svg>`, SHAPE = [['叉', '<path d="M-5-5L5 5M5-5L-5 5"/>'], ['圈', '<circle r="5.6"/>'], ['方塊', '<path d="M-5-5H5V5H-5Z"/>'], ['三角', '<path d="M0-6L6 4.6H-6Z"/>']];
const CROSS = (a, b) => svg(`<path class="c" d="M-3-9H3V-3H9V3H3V9H-3V3H-9V-3H-3Z"/><path class="a" d="${[a, b].map(k => ({ l: 'M-8 0L-4-2.6V2.6Z', r: 'M8 0L4-2.6V2.6Z', u: 'M0-8L-2.6-4H2.6Z', d: 'M0 8L-2.6 4H2.6Z' }[k])).join('')}"/>`);
export function keyOf(k, pad) {
  const kd = pad?.kind || 'kb'; if (kd === 'kb') return { c: '', h: KB[k] }; const hf = pad.half; if (k === 'steer') return { c: 'pg st', h: 'L', t: '左搖桿' }; if (k === 'hero' || k === 'select') return { c: 'pg dp', h: CROSS('l', 'r'), t: '十字鍵左右' }; if (k === 'mode') return { c: 'pg dp', h: CROSS('u', 'd'), t: '十字鍵上下' };
  const i = k === 'ok' ? pad.ok : k === 'back' ? pad.back : hf && k in SOLO ? SOLO[k] : AT[k]; if (i == null) return { c: 'pg no', h: '' }; if (i > 3) return { c: `pg ${i > 7 ? 'sm' : 'sh'}`, h: hf ? HALF[hf][i] : i === 8 && pad.info?.name.startsWith('PS5') ? 'Create' : TX[kd][i] }; if (hf) return { c: `pg f sw f${i}`, h: HALF[hf][i] };
  return kd === 'ps' ? { c: `pg f ps f${i}`, h: svg(SHAPE[i][1]), t: SHAPE[i][0] } : { c: `pg f ${kd} f${i}`, h: TX[kd][i] };
}
export const keyHtml = (k, pad) => { const q = keyOf(k, pad); return `<kbd class="${q.c}" data-k="${k}"${q.t ? ` aria-label="${q.t}"` : ''}>${q.h}</kbd>`; };
export const fillKeys = (s, pad) => String(s).replace(/\{([a-z]+)\}/gi, (t, k) => Object.hasOwn(KB, k) ? keyHtml(k, pad) : t);
// 換裝置時把畫面上所有按鍵提示一起換掉
export function refreshKeys(pad, root = document) { for (const e of root.querySelectorAll('[data-k]')) { const q = keyOf(e.dataset.k, pad); e.className = q.c; e.innerHTML = q.h; if (q.t) e.setAttribute('aria-label', q.t); else e.removeAttribute('aria-label'); } }
