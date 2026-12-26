// 真對手：三個自己跑物理的角色，會搶道、擦撞、被撞飛，也能讓你跟在後面借尾流。純邏輯，模型由 main.js 負責
import { Game, Autopilot, buildLevel } from './game.js';
import { rng, clamp, lerp, damp, smooth } from './util.js'; import { Remote, LANES } from './netplay.js';
// want：想待在玩家前方幾公尺；last：最後兩成路程想待的位置；hi／lo：最多能比自己的本事快／慢多少；bold：多愛搶道
const SLOTS = {
  std: [{ want: 24, amp: 14, last: 3, hi: 5, lo: 20, bold: .9 }, { want: 4, amp: 18, last: -14, hi: 3, lo: 21, bold: .5 }, { want: -18, amp: 16, last: -28, hi: 1, lo: 22, bold: .25 }],
  easy: [{ want: 10, amp: 14, last: -30, hi: 0, lo: 26, bold: .35 }, { want: -8, amp: 16, last: -48, hi: -2, lo: 26, bold: .2 }, { want: -26, amp: 14, last: -58, hi: -4, lo: 27, bold: 0 }]
};
const GRID = [[4.3, 5], [-4.3, 2], [2.4, -5]]; // 起跑位置：[左右, 前後]
const HALF = 5.7, COUNT = 3.2; // COUNT：倒數幾秒（和 game.js 的 count 一樣）
export const FOE_SLOW = .75; // TOCK 讓時間變慢時，對手和骰子道具的速度倍率。機關與頭目是 .35；對手若也這麼慢，每場都會贏好幾百公尺
export class Race {
  constructor(main, start, finish) { this.main = main; this.start = start; this.finish = finish; this.list = []; this.cars = {}; this.ev = []; this.net = null; this.now = 0; }
  emit(type, o = {}) { this.ev.push({ type, ...o }); }
  // ids：三個角色；同一個角色的物理物件會重複使用，換關不必重建軌道
  setup(ids, easy, seed = 1) {
    const q = rng(seed); this.net = null; this.easy = easy; this.list = ids.map((id, i) => Object.assign(this.bot(id, i, q), { grid: GRID[i], no: i + 1, name: '', paint: null, human: false })); this.reset();
  }
  bot(id, i, q) { const c = this.cars[id] ??= (() => { const g = new Game(this.main, buildLevel(this.main), { hero: id, noBoss: true }); return { id, g, ap: new Autopilot(g) }; })(); c.g.configure({ hero: id, easy: this.easy, noBoss: true }); c.slot = SLOTS[this.easy ? 'easy' : 'std'][i]; c.i = i; c.ph = q() * 6.28; c.w = .11 + q() * .07; c.lane0 = [3, -3, .6][i] + (q() - .5); return c; }
  // 連線：cars 是房主排好的名單 [{ no, hero, name, paint, bot }]，順序就是起跑位置。my：自己的編號；host：電腦對手由房主的電腦跑；send：把事情告訴其他人
  setupNet(cars, my, host, easy, seed, level, send) {
    const q = rng(seed); let b = 0; this.easy = easy; this.net = { send }; this.my = my; this.now = 0; this.lane = LANES[Math.max(0, cars.findIndex(k => k.no === my))];
    this.list = cars.map((k, i) => ({ k, i })).filter(({ k }) => k.no !== my).map(({ k, i }) => Object.assign(k.bot && host ? this.bot(k.hero, b++, q) : { id: k.hero, g: new Remote(this.main, level, k.hero), remote: true, cd: 0, pass: 0 }, { grid: [LANES[i], 0], no: k.no, name: k.name, paint: k.paint, human: !k.bot, gone: false, hits: new Map(), push: new Map() })); this.reset();
  }
  car(no) { return this.list.find(c => c.no === no); }
  // 有人離線：他的車收掉，名次也不再算他
  // 離開的人：還在跑就收掉；已經跑完的保留成績，別人的名次才不會往前跳
  leave(no) { const c = this.car(no); if (!c || c.gone) return; c.gone = true; this.last = null; /* 名次重新起算，不要跳出假的「超越」 */ c.g.state = 'done'; c.g.v = 0; this.emit('left', { c }); }
  reset() { this.pt = 0; this.last = null; this.draftT = 0; for (const c of this.list) { const g = c.g, [d, ds] = c.grid; c.T = 0; c.gap = 0; c.pass = 0; c.gone = false; c.paid = c.near = -9; if (c.remote) { g.reset(this.start + ds, d); continue; } g.reset(); g.place(this.start + ds); g.d = d; g.pos = g.f.p.map((p, k) => p + g.f.r[k] * d); c.hand = 0; c.cut = 0; c.block = 0; c.bc = 2 + c.i; c.cd = 0; c.pass = 0; c.ap.t = 0; c.ap.aim = null; c.ap.lane = c.lane0; } }
  // 目前名次：1 = 第一
  place(me) { return 1 + this.list.filter(c => c.gone && !c.T ? false : c.g.state === 'done' ? me.state !== 'done' || c.T < me.time : c.g.mainS > me.mainS && me.state !== 'done').length; }
  step(h, me, ws = 1) {
    // lead：電腦對手看著誰調速度。連線時看跑最前面的真人；clk：比賽時間，自己跑完了也繼續走
    this.now += h; const net = this.net, clk = net ? Math.max(0, this.now - COUNT) : me.time, lead = net ? this.list.reduce((a, c) => c.human && !c.gone && c.g.mainS > a.mainS ? c.g : a, me) : me, p = clamp((lead.mainS - this.start) / (this.finish - this.start)), end = smooth(.72, .88, p);
    for (const c of this.list) {
      if (c.gone) continue; if (c.remote) { c.g.update(h, this.now); c.gap = c.g.mainS - me.mainS; if (Math.abs(c.gap) < 12) c.near = this.now; if (c.g.T > 0) c.T = c.g.T; for (const e of c.g.ev) this.emit('foe', { e, c }); c.g.ev.length = 0; continue; }
      const g = c.g, S = c.slot, gap = g.mainS - lead.mainS, ap = c.ap; c.gap = g.mainS - me.mainS;
      // 橡皮筋：看差距調極速。遠遠落後又不在畫面裡時追得快一點
      const want = lerp(S.want + S.amp * Math.sin(clk * c.w * 6.28 * .5 + c.ph), S.last, end); let to = clamp((want - gap) * .20, -S.lo, gap < -150 ? 24 : S.hi); if (gap > 170) to -= 8; c.hand = damp(c.hand, to, 1.3, h); g.handicap = c.hand;
      const i = ap.input(h), far = gap - want; if (far > 14) i.boost = false; if (far > 26) { i.acc = false; if (far > 48 && g.mode === 'ground' && g.v > 34 && !this.main.gaps.some(q => g.mainS > q[0] - 150 && g.mainS < q[1]) && !g.f.sticky) i.brake = true; } /* 領先太多就鬆油門等人 */
      // 搶道：在玩家正前方時往玩家的車道靠；並排時愛撞人的會貼過來；跟在後面時讓到旁邊，不擋鏡頭
      c.bc -= h; c.block = Math.max(0, c.block - h); if (c.bc <= 0) { c.bc = 2.6 + 2 * Math.abs(Math.sin(clk * 7 + c.ph)); if (Math.abs(gap) < 26 && Math.abs(Math.sin(clk * 13.7 + c.ph * 3)) < S.bold) c.block = 1.5; }
      ap.aim = c.block > 0 && gap > -3 && gap < 26 ? clamp(lead.d, -4.6, 4.6) : gap < 0 && gap > -16 && Math.abs(g.d - lead.d) < 2.6 ? clamp(lead.d + (g.d >= lead.d && lead.d < 2.2 || lead.d < -2.2 ? 3.6 : -3.6), -4.8, 4.8) : null;
      g.draft = 0; g.step(h * ws, i); c.cd = Math.max(0, c.cd - h); if (g.state === 'done' && !c.T) c.T = clk; /* 用玩家的時鐘：時間變慢時對手自己的時鐘走得比較慢 */ if (g.state === 'ready') c.T = 0;
      for (const e of g.ev) if (e.type === 'smash' || e.type === 'boost' || e.type === 'hit' || e.type === 'ability' || e.type === 'jump' || e.type === 'gate') this.emit('foe', { e, c }); g.ev.length = 0;
    }
    if (net) for (const c of this.list) if (c.remote && !c.gone) { this.touchNet(me, c, this.my); for (const b of this.list) if (!b.remote) this.touchNet(b.g, c, b.no, true); }
    if (me.state !== 'run' && !net) { me.draft = 0; return; }
    const own = this.list.filter(c => !c.remote); for (const c of own) this.touch(me, c.g, c, h); for (let i = 0; i < own.length; i++) for (let j = i + 1; j < own.length; j++) this.touch(own[i].g, own[j].g, null, h); if (me.state !== 'run') { me.draft = 0; return; }
    // 尾流：緊跟在對手正後方會變快，還會慢慢回能量
    const tow = me.mode === 'ground' && me.v > 38 && this.list.find(c => c.g.state === 'run' && c.gap > 2.5 && c.gap < 20 && c.g.path.id === me.path.id && Math.abs(c.g.d - me.d) < 1.5); this.draftT = clamp(this.draftT + (tow ? h : -h * 3), 0, .5); const on = this.draftT > .22; if (on && !me.draft) this.emit('draft'); me.draft = on ? 1 : 0; if (on) me.energy = Math.min(1, me.energy + .09 * h);
    // 名次變化
    if (me.time > 2) { const n = this.place(me); this.pt += h; if (this.last === null) this.last = n; if (n !== this.last && this.pt > .35) { const up = n < this.last, c = this.list.filter(q => !q.gone && (up ? q.gap < 0 : q.gap > 0)).sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap))[0]; this.emit(up ? 'pass' : 'passed', { n, c }); if (up && c && me.time - c.pass > 6) { c.pass = me.time; me.addStyle('pass', 120, .05); } this.last = n; this.pt = 0; } }
  }
  // 連線時和別人的車碰在一起。a：這台電腦負責的車（編號 no）。兩邊各算各的，所以只動自己這台；有沒有被撞飛也由被撞的人自己認定，再告訴對方
  touchNet(a, c, no, bot) {
    const b = c.g; if (a.mode !== 'ground' || b.mode !== 'ground' || a.path.id !== b.path.id || a.state !== 'run' || b.state !== 'run') return; const ds = a.s - b.s; if (Math.abs(ds) > 2.1) return;
    const front = ds > 0, dv = front ? b.v - a.v : a.v - b.v, ma = a.hero.mass, mb = b.hero.mass, T = ma + mb, me = no === this.my, now = this.now, cool = now - (c.hits.get(no) ?? -9) < .7, hot = g => g.boosting || g.armed, say = (type, o) => { if (me) this.emit(type, { c, ...o }); }, mark = () => c.hits.set(no, now);
    const open = (bot || !this.easy) && !a.armed && a.inv <= 0, struck = n => { mark(); let r = 'hit'; if (a.bubble > 0) { a.pop(); say('bump', { k: .8, n }); r = 'pop'; } else if (bot) { a.damage({}); if (n) a.vd = n * 16; } else { a.v *= b.ram > 0 ? .82 : .90; if (n) a.vd = n * 15; say('knocked', { n }); } this.net.send({ k: 'res', to: no, by: c.no, kind: 'ram', r, n: 0 }); };
    if (a.path.kind === 'rail') { if (dv <= 0) return; if (front && b.armed) { if (!cool && open) struck(0); return; } if (!front && a.armed) return; if (!front) a.v = Math.min(a.v, Math.max(0, b.v - 1)); else if (!cool) a.v = Math.min(98, Math.max(a.v, (a.v + b.v) * .5) + 2); if (!cool) { mark(); say('bump', { k: .5, n: 0 }); } return; }
    const dd = a.d - b.d, ov = 1.75 - Math.abs(dd); if (ov <= 0) return; const n = Math.sign(dd) || (no < c.no ? 1 : -1), rel = (a.vd - b.vd) * n, j = Math.min(30, Math.max(0, -rel) * 1.5 + 9);
    a.d = clamp(a.d + n * ov * mb / T, -HALF, HALF); if (now - (c.push.get(no) ?? -9) > .2) { c.push.set(no, now); a.vd += n * j * 2 * mb / T; } /* 對方的位置要等下一包才會更新，力道不能每一步都加 */ if (cool) return;
    if (open && (b.armed || front && hot(b) && dv > (bot ? 5 : 7))) struck(n); else if (b.inv <= 0 && !b.armed && (a.armed || !front && hot(a) && dv > 5)) return; /* 換成對方可能被撞飛：等他那邊的結果 */ else { mark(); say('bump', { k: clamp(j / 20), n }); }
  }
  // 對方認定自己被撞飛了（或被泡泡擋下）
  credit(m, me) { const c = this.car(m.to); if (!c?.remote || c.gone || m.by !== this.my || this.now - (c.near ?? -9) > 2.5 || this.now - (c.paid ?? -9) < .7) return; /* 這幾秒根本沒靠近過、太頻繁的不算。不能只看現在的距離：撞完馬上被發射台送走，結果才到 */ c.paid = this.now; c.hits.set(this.my, this.now); if (m.r === 'hit') { me.addStyle('bump', 200, .12); this.emit('knock', { c, n: 0 }); } else this.emit('bump', { c, k: 1, n: 0 }); }
  // 兩個角色碰在一起。c 有值代表 a 是玩家、b 是對手 c
  touch(a, b, c) {
    if (a.mode !== 'ground' || b.mode !== 'ground' || a.path.id !== b.path.id || a.state !== 'run' || b.state !== 'run') return; const ds = a.s - b.s; if (Math.abs(ds) > 2.1) return;
    const front = ds > 0 ? a : b, rear = ds > 0 ? b : a, dv = rear.v - front.v, ma = a.hero.mass, mb = b.hero.mass, T = ma + mb;
    if (a.path.kind === 'rail' && dv > 0 && rear.armed) { // 裝甲衝撞、超級噴射：滑軌上也不減速，直接撞穿過去
      if (front.armed || !c || c.cd > 0) return; c.cd = .7; if (front.bubble > 0) { front.pop(); this.emit('bump', { c, k: 1, n: 0 }); return; } if (front.inv > 0) return;
      if (rear === a) { b.damage({}); a.addStyle('bump', 200, .12); this.emit('knock', { c, n: 0 }); } else if (!this.easy) { a.v *= b.ram > 0 ? .82 : .90; this.emit('knocked', { c, n: 0 }); } return;
    }
    if (a.path.kind === 'rail') { if (dv > 0) { const v = rear.v; rear.v = Math.min(rear.v, front.v - 1); front.v = Math.min(98, Math.max(front.v, v * .5 + front.v * .5) + 2); if (c && c.cd <= 0) { c.cd = .6; this.emit('bump', { c, k: .5, n: 0 }); } } return; }
    const dd = a.d - b.d, ov = 1.75 - Math.abs(dd); if (ov <= 0) return; const n = Math.sign(dd) || 1, rel = (a.vd - b.vd) * n;
    a.d = clamp(a.d + n * ov * mb / T, -HALF, HALF); b.d = clamp(b.d - n * ov * ma / T, -HALF, HALF); const j = Math.max(0, -rel) * 1.5 + 9; a.vd += n * j * 2 * mb / T; b.vd -= n * j * 2 * ma / T; if (!c || c.cd > 0) return;
    // 撞飛：噴射追撞、或正在裝甲衝撞／超級噴射。泡泡擋得住一次，兩邊都是衝撞狀態就只是互碰
    const hot = g => g.boosting || g.armed; c.cd = .7;
    if (b.inv <= 0 && !b.armed && (a.armed || rear === a && hot(a) && dv > 5)) { const shield = b.bubble > 0; b.damage({}); if (shield) this.emit('bump', { c, k: 1, n }); else { b.vd = -n * 16; a.addStyle('bump', 200, .12); this.emit('knock', { c, n }); } }
    else if (!this.easy && !a.armed && a.inv <= 0 && (b.armed || rear === b && hot(b) && dv > 9)) { if (a.bubble > 0) { a.pop(); this.emit('bump', { c, k: .8, n }); return; } a.v *= b.ram > 0 ? .82 : .90; a.vd = n * 15; this.emit('knocked', { c, n }); }
    else this.emit('bump', { c, k: clamp(j / 20), n });
  }
}
