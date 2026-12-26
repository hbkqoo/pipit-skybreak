// 連線對戰的車輛狀態：打包、檢查、還原，以及「別人的車」。純邏輯，不碰網路也不碰畫面
// 每個人只跑自己的車（房主多跑電腦對手），每秒把狀態傳 20 次；收到的人照速度往前推算到現在，再慢慢修正誤差
import { frameAt, newFrame } from './path.js'; import { heroById } from './heroes.js'; import { clamp, lerp } from './util.js';
export const HZ = 20, SLOTS = 4;
const MODES = ['ground', 'air', 'home', 'arc'], STATES = ['ready', 'run', 'dead', 'done'], TRICKS = ['', 'F', 'B', 'L', 'R'];
const FLAGS = ['boosting', 'drift', 'hurt', 'inv', 'ram', 'slow', 'gliding', 'jet', 'bubble', 'snail', 'spin', 'stomp', 'lock', 'airTricks', 'gone'];
const LEN = 30, AHEAD = .6; // 最多往前推算幾秒：再久就停在原地等，不然斷線的人會一直往前衝
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], r = (x, k) => Math.round((Number.isFinite(x) ? x : 0) * k);
// t：比賽時鐘（倒數開始那一刻是 0）；T：完賽時間，還沒跑完是 0
export function pack(g, t, T = 0) {
  let f = 0; FLAGS.forEach((k, i) => { if (k === 'gone' ? g.state === 'dead' && g.deadT < .75 : typeof g[k] === 'number' ? g[k] > 0 : g[k]) f |= 1 << i; });
  return [r(t, 1000), STATES.indexOf(g.state), MODES.indexOf(g.mode), g.paths.indexOf(g.path), ...g.pos.map(q => r(q, 100)), ...g.fwd.map(q => r(q, 100)), ...g.up.map(q => r(q, 100)), ...g.vel.map(q => r(q, 10)), r(g.s, 10), r(g.d, 100), r(g.h, 100), r(g.mainS, 10), r(g.v, 10), r(g.vd, 10), r(g.vy, 10), r(g.steer, 100), r(g.yaw, 100), f, g.trick ? TRICKS.indexOf(g.trick.k) : 0, r(g.trick?.t || 0, 100), r(g.charge, 100), r(T, 1000)];
}
// 別人傳來的資料一律當成可能是亂的：格式不對、數字離譜就整包丟掉
export function unpack(a, paths) {
  if (!Array.isArray(a) || a.length !== LEN || !a.every(q => Number.isInteger(q) && Math.abs(q) < 1e8)) return null; const path = paths[a[3]]; if (!STATES[a[1]] || !MODES[a[2]] || !path || !(a[26] >= 0 && a[26] < TRICKS.length) || a[0] < 0) return null;
  const v = (i, k) => [a[i] / k, a[i + 1] / k, a[i + 2] / k], o = { t: a[0] / 1000, state: STATES[a[1]], mode: MODES[a[2]], path, pos: v(4, 100), fwd: v(7, 100), up: v(10, 100), vel: v(13, 10), s: a[16] / 10, d: a[17] / 100, h: a[18] / 100, mainS: a[19] / 10, v: a[20] / 10, vd: a[21] / 10, vy: a[22] / 10, steer: clamp(a[23] / 100, -1, 1), yaw: clamp(a[24] / 100, -3, 3), trick: a[26] ? { k: TRICKS[a[26]], t: clamp(a[27] / 100, 0, .44), T: .44 } : null, charge: clamp(a[28] / 100, 0, 2), T: a[29] / 1000 };
  FLAGS.forEach((k, i) => { o[k] = !!(a[25] & 1 << i); }); const L = Math.hypot(...o.fwd), U = Math.hypot(...o.up), main = paths[0];
  if (L < .5 || L > 1.5 || U < .5 || U > 1.5 || Math.hypot(...o.vel) > 260 || Math.abs(o.v) > 130 || Math.abs(o.vd) > 90 || o.s < 0 || o.s > path.L + 1 || o.mainS < 0 || o.mainS > main.L + 1 || Math.abs(o.d) > 200 || o.T < 0) return null; return o;
}
// 別人的車。欄位名稱和 Game 一樣，所以擦撞、尾流、道具、名次、畫面都能直接拿來用；但它不會自己決定任何事
export class Remote {
  constructor(main, level, hero) { this.main = main; this.lv = { items: { mines: [], crates: [], drones: [] }, rails: level.rails, finish: level.finish }; this.paths = [main, ...level.rails]; this.f = newFrame(); this.ev = []; this.hero = heroById(hero); this.remote = true; this.reset(level.start, 0); }
  get armed() { return this.ram > 0 || this.jet > 0; }
  emit(type, o = {}) { this.ev.push({ type, ...o }); }
  damage() { } pop() { } addStyle() { } // 有沒有被打中，由那個人自己的電腦決定
  reset(s, d) { const f = frameAt(this.main, s, this.f); Object.assign(this, { path: this.main, state: 'ready', mode: 'ground', s, d, h: 0, mainS: s, v: 0, vd: 0, vy: 0, steer: 0, yaw: 0, time: 0, bal: 0, deadT: 9, trick: null, charge: 0, fever: 0, inv: 0, hurt: 0, cut: true, T: 0 }); for (const k of FLAGS) if (k !== 'gone') this[k] = 0; this.pos = [0, 1, 2].map(i => f.p[i] + f.r[i] * d + f.u[i] * .05); this.up = [...f.u]; this.fwd = [...f.t]; this.vel = [0, 0, 0]; this.a = null; this.last = -1; this.e = [0, 0, 0]; this.es = 0; this.ev.length = 0; }
  // 收到一包新的狀態。now：現在的比賽時鐘
  push(o, now) {
    if (!o || o.t <= this.last || o.t > now + 1.5) return false; /* 晚到的舊資料、時鐘離譜的都不用 */ const was = this.a, hit = o.hurt && !(was?.hurt), bst = o.boosting && !(was?.boosting), jmp = o.mode === 'air' && was?.mode === 'ground' && o.spin && o.vy > 5; this.last = o.t; this.a = o; const p0 = [...this.pos], m0 = this.mainS, dead = this.state === 'dead';
    this.state = o.state; this.mode = o.mode; this.path = o.path; for (const k of FLAGS) if (k !== 'gone') this[k] = o[k] ? 1 : 0; this.bubble = o.bubble ? 5 : 0; this.hurt = o.hurt ? .3 : 0; this.boosting = o.boosting; this.gliding = o.gliding; this.drift = o.drift; this.spin = o.spin; this.stomp = o.stomp; this.lock = o.lock; this.deadT = o.gone ? .5 : .8; this.trick = o.trick && { ...o.trick }; this.charge = o.charge; this.steer = o.steer; this.yaw = o.yaw; this.vy = o.vy; this.vd = o.vd; this.T = o.T;
    this.guess(now); const e = p0.map((q, i) => q - this.pos[i]), L = Math.hypot(...e); /* 閃現、重來、第一包：直接放到新位置，不要用滑的 */ if (!was || L > 16 || dead) { this.e = [0, 0, 0]; this.es = 0; this.up = [...o.up]; this.fwd = [...o.fwd]; this.cut = true; } else { this.e = e; this.es = m0 - this.mainS; }
    this.pos = this.pos.map((q, i) => q + this.e[i]); this.mainS += this.es; if (bst) this.emit('boost'); if (hit) this.emit('hit', { lost: 0, pos: [...this.pos] }); if (jmp) this.emit('jump'); return true;
  }
  // 從最後一包推算現在的位置：在路上就沿著路走，在空中就照拋物線
  guess(now) {
    const a = this.a, m = this.main, k = clamp(now - a.t, 0, AHEAD), run = a.state === 'run' || a.state === 'done', f = this.f, rail = a.path.kind === 'rail'; let s = a.s + (run ? a.v * k : 0); this.age = now - a.t; this.v = a.v;
    if (a.mode === 'ground' && !(a.path === m && !m.inGap(a.s) && m.inGap(s))) { s = clamp(s, 0, a.path.L - .5); const w = a.path.width / 2 - .95; this.s = s; this.d = rail ? 0 : Math.abs(a.d) > w ? a.d : clamp(a.d + a.vd * Math.min(k, .15), -w, w); this.h = 0; frameAt(a.path, s, f); this.tu = f.u; this.tf = f.t; this.pos = f.p.map((q, i) => q + f.r[i] * this.d + f.u[i] * (rail ? .13 : .05)); this.vel = f.t.map((q, i) => q * a.v + f.r[i] * a.vd); this.mainS = rail ? a.path.ms0 + s / a.path.L * (a.path.ms1 - a.path.ms0) : s; }
    else { const g = a.mode === 'air' && run ? -34 : 0; this.pos = a.pos.map((q, i) => q + a.vel[i] * k + (i === 1 ? .5 * g * k * k : 0)); this.vel = [a.vel[0], a.vel[1] + g * k, a.vel[2]]; this.mainS = clamp(a.mainS + (run ? a.v * k : 0), 0, m.L - 1); this.s = a.path === m ? this.mainS : a.s; frameAt(m, this.mainS, f); this.d = a.d; this.h = a.mode === 'air' ? Math.max(a.h > 0 ? 0 : -9, a.h + dot(a.vel, f.u) * k + .5 * g * k * k) : 0; this.tu = a.up; this.tf = a.fwd; }
  }
  update(h, now) {
    if (!this.a) return; this.guess(now); const k = Math.exp(-9 * h), q = 1 - Math.exp(-18 * h); this.e = this.e.map(x => x * k); this.es *= k; this.pos = this.pos.map((x, i) => x + this.e[i]); this.mainS += this.es; if (this.path === this.main) this.s += this.es; /* 擦撞要用看到的位置算 */ if (this.mode === 'ground') this.d += dot(this.e, this.f.r); this.up = this.up.map((x, i) => lerp(x, this.tu[i], q)); this.fwd = this.fwd.map((x, i) => lerp(x, this.tf[i], q));
    if (this.trick) this.trick.t = Math.min(this.trick.T, this.trick.t + h);
  }
}
// 起跑位置：最多四台排成一排，左右不同、前後相同，誰都不吃虧
export const LANES = [-4.2, -1.4, 1.4, 4.2];
