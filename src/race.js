// 真對手：三個自己跑物理的角色，會搶道、擦撞、被撞飛，也能讓你跟在後面借尾流。純邏輯，模型由 main.js 負責
import { Game, Autopilot, buildLevel } from './game.js';
import { rng, clamp, lerp, damp, smooth } from './util.js';
// want：想待在玩家前方幾公尺；last：最後兩成路程想待的位置；hi／lo：最多能比自己的本事快／慢多少；bold：多愛搶道
const SLOTS = {
  std: [{ want: 24, amp: 14, last: 3, hi: 5, lo: 20, bold: .9 }, { want: 4, amp: 18, last: -14, hi: 3, lo: 21, bold: .5 }, { want: -18, amp: 16, last: -28, hi: 1, lo: 22, bold: .25 }],
  easy: [{ want: 10, amp: 14, last: -30, hi: 0, lo: 26, bold: .35 }, { want: -8, amp: 16, last: -48, hi: -2, lo: 26, bold: .2 }, { want: -26, amp: 14, last: -58, hi: -4, lo: 27, bold: 0 }]
};
const GRID = [[4.3, 5], [-4.3, 2], [2.4, -5]]; // 起跑位置：[左右, 前後]
const HALF = 5.7;
export const FOE_SLOW = .75; // TOCK 讓時間變慢時，對手和骰子道具的速度倍率。機關與頭目是 .35；對手若也這麼慢，每場都會贏好幾百公尺
export class Race {
  constructor(main, start, finish) { this.main = main; this.start = start; this.finish = finish; this.list = []; this.cars = {}; this.ev = []; }
  emit(type, o = {}) { this.ev.push({ type, ...o }); }
  // ids：三個角色；同一個角色的物理物件會重複使用，換關不必重建軌道
  setup(ids, easy, seed = 1) {
    const q = rng(seed); this.easy = easy; this.list = ids.map((id, i) => { const c = this.cars[id] ??= (() => { const g = new Game(this.main, buildLevel(this.main), { hero: id, noBoss: true }); return { id, g, ap: new Autopilot(g) }; })(); c.g.configure({ hero: id, easy, noBoss: true }); c.slot = SLOTS[easy ? 'easy' : 'std'][i]; c.i = i; c.ph = q() * 6.28; c.w = .11 + q() * .07; c.lane0 = [3, -3, .6][i] + (q() - .5); return c; }); this.reset();
  }
  reset() { this.pt = 0; this.last = null; this.draftT = 0; for (const c of this.list) { const g = c.g; g.reset(); const [d, ds] = GRID[c.i]; g.place(this.start + ds); g.d = d; g.pos = g.f.p.map((p, k) => p + g.f.r[k] * d); c.hand = 0; c.cut = 0; c.block = 0; c.bc = 2 + c.i; c.cd = 0; c.pass = 0; c.ap.t = 0; c.ap.aim = null; c.ap.lane = c.lane0; } }
  // 目前名次：1 = 第一
  place(me) { return 1 + this.list.filter(c => c.g.state === 'done' ? me.state !== 'done' || c.T < me.time : c.g.mainS > me.mainS && me.state !== 'done').length; }
  step(h, me, ws = 1) {
    const p = clamp((me.mainS - this.start) / (this.finish - this.start)), end = smooth(.72, .88, p);
    for (const c of this.list) {
      const g = c.g, S = c.slot, gap = g.mainS - me.mainS, ap = c.ap; c.gap = gap;
      // 橡皮筋：看差距調極速。遠遠落後又不在畫面裡時追得快一點
      const want = lerp(S.want + S.amp * Math.sin(me.time * c.w * 6.28 * .5 + c.ph), S.last, end); let to = clamp((want - gap) * .20, -S.lo, gap < -150 ? 24 : S.hi); if (gap > 170) to -= 8; c.hand = damp(c.hand, to, 1.3, h); g.handicap = c.hand;
      const i = ap.input(h), far = gap - want; if (far > 14) i.boost = false; if (far > 26) { i.acc = false; if (far > 48 && g.mode === 'ground' && g.v > 34 && !this.main.gaps.some(q => g.mainS > q[0] - 150 && g.mainS < q[1]) && !g.f.sticky) i.brake = true; } /* 領先太多就鬆油門等人 */
      // 搶道：在玩家正前方時往玩家的車道靠；並排時愛撞人的會貼過來；跟在後面時讓到旁邊，不擋鏡頭
      c.bc -= h; c.block = Math.max(0, c.block - h); if (c.bc <= 0) { c.bc = 2.6 + 2 * Math.abs(Math.sin(me.time * 7 + c.ph)); if (Math.abs(gap) < 26 && Math.abs(Math.sin(me.time * 13.7 + c.ph * 3)) < S.bold) c.block = 1.5; }
      ap.aim = c.block > 0 && gap > -3 && gap < 26 ? clamp(me.d, -4.6, 4.6) : gap < 0 && gap > -16 && Math.abs(g.d - me.d) < 2.6 ? clamp(me.d + (g.d >= me.d && me.d < 2.2 || me.d < -2.2 ? 3.6 : -3.6), -4.8, 4.8) : null;
      g.draft = 0; g.step(h * ws, i); c.cd = Math.max(0, c.cd - h); if (g.state === 'done' && !c.T) c.T = me.time; /* 用玩家的時鐘：時間變慢時對手自己的時鐘走得比較慢 */ if (g.state === 'ready') c.T = 0;
      for (const e of g.ev) if (e.type === 'smash' || e.type === 'boost' || e.type === 'hit' || e.type === 'ability' || e.type === 'jump' || e.type === 'gate') this.emit('foe', { e, c }); g.ev.length = 0;
    }
    if (me.state !== 'run') { me.draft = 0; return; }
    for (const c of this.list) this.touch(me, c.g, c, h); for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (this.list[i] && this.list[j]) this.touch(this.list[i].g, this.list[j].g, null, h);
    // 尾流：緊跟在對手正後方會變快，還會慢慢回能量
    const lead = me.mode === 'ground' && me.v > 38 && this.list.find(c => c.g.state === 'run' && c.gap > 2.5 && c.gap < 20 && c.g.path.id === me.path.id && Math.abs(c.g.d - me.d) < 1.5); this.draftT = clamp(this.draftT + (lead ? h : -h * 3), 0, .5); const on = this.draftT > .22; if (on && !me.draft) this.emit('draft'); me.draft = on ? 1 : 0; if (on) me.energy = Math.min(1, me.energy + .09 * h);
    // 名次變化
    if (me.time > 2) { const n = this.place(me); this.pt += h; if (this.last === null) this.last = n; if (n !== this.last && this.pt > .35) { const up = n < this.last, c = this.list.filter(q => up ? q.gap < 0 : q.gap > 0).sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap))[0]; this.emit(up ? 'pass' : 'passed', { n, c }); if (up && c && me.time - c.pass > 6) { c.pass = me.time; me.addStyle('pass', 120, .05); } this.last = n; this.pt = 0; } }
  }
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
