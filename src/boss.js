// 頭目「掠潮者」的規則（純邏輯，外觀在 bossview.js）
// 從牆面彎道結束一路追到第二座斷橋。牠有自己的極速：跑得夠快就能甩開；慢下來就會被追上、挨爪子。登場時從海裡躍到身旁，所以每個人至少會挨到第一輪攻擊。
// 爪子先在路面標出落點再砸下。噴射、翻滾、下砸或裝甲衝撞撞上爪子＝反擊；沒防護撞上＝受傷。
import { clamp } from './util.js';
export const EARLY = .45; // 有防護（噴射、翻滾…）時，砸下前幾秒內撞進紅圈就算反擊。看到紅圈馬上噴射的人會比砸下的時間早到，不放寬的話會直接穿過去、什麼都沒發生
export class Boss {
  constructor(main) { const M = main.marks; this.s0 = M.wall + 384; this.s1 = M.gap2 + 26; this.ts = M.sprint + 96; this.reset(false); }
  reset(easy = false) { this.easy = easy; this.hpMax = easy ? 2 : 3; this.hp = this.hpMax; this.on = false; this.over = false; this.dead = false; this.t = 0; this.s = this.s0 - 60; this.v = 0; this.side = -1; this.cd = 1.7; this.claws = []; this.n = 0; this.flinch = 0; this.outT = 0; }
  get active() { return this.on && !this.over; }
  // 頭目相對玩家的距離：正數＝在前方，負數＝落後
  rel(ms) { return this.s - ms; }
  step(dt, g) {
    if (this.over) { this.outT += dt; return; }
    const ms = g.mainS;
    if (!this.on) { if (g.state === 'run' && ms > this.s0 && ms < this.s0 + 160) { this.on = true; this.s = ms + 22; this.v = Math.max(g.v, 40); this.cd = .55; g.emit('bossIn'); } return; }
    this.t += dt; this.flinch = Math.max(0, this.flinch - dt);
    // 移動：想待在玩家前方 20 m（再近就跑出畫面外了），但有極速上限；落後太多會稍微加速，不會整段看不到
    const cap = (this.easy ? 74 : 79) + (this.rel(ms) < -60 ? 9 : 0) - (this.flinch > 0 ? 26 : 0);
    const want = clamp(g.v + (ms + 20 - this.s) * 1.1, 0, cap); this.v += (want - this.v) * (1 - Math.exp(-3.2 * dt)); this.s += this.v * dt;
    if (this.s > ms + 34) this.s = ms + 34;
    // 出招：追到身邊才砸得到；血量越低越快，最後一格血會左右連砸
    this.cd -= dt;
    const T = this.easy ? 1.05 : .80, lead = Math.max(g.v, 34) * (T + .09);
    // 斷橋前 75 公尺內不砸：在那裡挨一下，速度來不及回來就只能掉海
    if (this.cd <= 0 && this.rel(ms) > -34 && ms + lead + .28 * g.v < this.s1 - 101 && g.state === 'run' && g.path.kind !== 'rail') {
      const hurt = this.hpMax - this.hp;
      const at = (d, late = 0) => this.claws.push({ s: ms + lead + late * g.v, d: clamp(d, -4.7, 4.7), t: -late, T, hit: false, down: false, arm: this.n++ % 2, id: this.n });
      const aim = g.d + g.vd * .30; at(aim); if (!this.easy && this.hp === 1) at(aim > 0 ? aim - 4.6 : aim + 4.6, .28);
      this.cd = (this.easy ? 1.8 : 1.5) - hurt * .14;
    }
    for (const c of this.claws) {
      c.t += dt; if (!c.down && c.t >= c.T) { c.down = true; g.emit('slam', { s: c.s, d: c.d }); }
      const early = !c.down && c.t > c.T - EARLY && g.guarded();
      if ((c.down || early) && !c.hit && c.t < c.T + .5 && Math.abs(ms - c.s) < 2.8 && Math.abs(g.d - c.d) < 2.05 && g.h < 3 && g.path.kind !== 'rail' && g.state === 'run') {
        if (early) { c.down = true; c.t = c.T; g.emit('slam', { s: c.s, d: c.d }); }
        if (g.guarded()) { c.hit = true; this.hp--; this.flinch = 1.1; g.addStyle('claw', 300, .16); g.emit('bossHit', { hp: this.hp, s: c.s, d: c.d }); if (this.hp <= 0) return this.end(g, true); }
        else if (g.inv <= 0) { c.hit = true; g.damage(c); }
      }
    }
    this.claws = this.claws.filter(c => c.t < c.T + .95);
    if (ms > this.s1) this.end(g, false);
  }
  // 被追蹤蜂叮到：等於反擊一次
  sting(g) { if (!this.active) return; this.hp--; this.flinch = 1.4; g.addStyle('claw', 300, .16); g.emit('bossHit', { hp: this.hp, s: this.s, d: this.side * 8 }); if (this.hp <= 0) this.end(g, true); }
  end(g, dead) { this.over = true; this.dead = dead; this.outT = 0; this.claws = []; if (dead) { g.energy = 1; g.addStyle('boss', 1000); } g.emit('bossOut', { dead }); }
}
