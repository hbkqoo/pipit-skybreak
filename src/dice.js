// 骰子道具（只有對戰模式）：路上的骰子撞到就轉，六面是六種道具。純邏輯，外觀在 diceview.js
// 名次越後面，越容易轉到追趕用的；領先時多半轉到防守用的。對手也會撿、也會用
import { frameAt, newFrame } from './path.js'; import { rng, clamp, damp, lerp, smooth } from './util.js';
// 順序就是骰子的點數 1～6
export const ITEMS = [
  { id: 'bee', name: '追蹤蜂', use: '放出去追前面最近的對手；附近沒有對手時會去叮頭目', dodge: '快叮到時跳起來，或衝上滑軌，就能閃過' },
  { id: 'goo', name: '黏黏果凍', use: '丟在身後，踩到的人會打滑變慢', dodge: '跳過去，或換一邊走' },
  { id: 'bubble', name: '護盾泡泡', use: '擋下一次任何攻擊或碰撞', dodge: '' },
  { id: 'wave', name: '震波', use: '震開身邊所有對手，也清掉前面的障礙', dodge: '跳起來讓它從腳下過去' },
  { id: 'jet', name: '超級噴射', use: '不耗能量，撞什麼碎什麼', dodge: '' },
  { id: 'anchor', name: '磁力錨', use: '吸在前面每個對手身上，把他們拖慢', dodge: '護盾泡泡可以擋' }];
export const itemById = id => ITEMS.find(q => q.id === id);
const ODDS = [{ goo: 40, bubble: 36, wave: 14, jet: 10 }, { bee: 26, goo: 22, bubble: 20, wave: 18, jet: 14 }, { bee: 30, jet: 24, wave: 16, anchor: 12, bubble: 10, goo: 8 }, { jet: 34, bee: 26, anchor: 24, wave: 16 }];
export const oddsAt = n => ODDS[clamp(n, 1, 4) - 1];
// ROLL 轉多久；BACK 骰子多久後重新出現；BUB 泡泡、JET 噴射、ANCHOR 磁力錨各持續幾秒；REACH 震波半徑；STING 追蹤蜂叮下去前的預告時間
export const DICE = { ROLL: 1.15, BACK: 1.3, BUB: 9, JET: 2.3, ANCHOR: 3, REACH: 16, STING: .62, GOO: 32, LANES: [-3.9, -1.3, 1.3, 3.9] };
// 每張地圖八排。位置是用模擬挑出來的：六種角色跑到那裡時多半踩在地上，附近沒有障礙，也不在斷橋、迴圈前（tools/dice.mjs 會檢查）
export const ROWS = { coast: [196, 916, 1692, 2028, 3204, 3944, 4552, 5356], volcano: [196, 856, 1636, 2344, 2964, 3736, 4508, 5276], snow: [196, 888, 1552, 2296, 3044, 3664, 4344, 5116], night: [276, 1024, 2120, 2532, 3004, 3584, 4340, 5112] };
export const layoutDice = main => ROWS[main.map].map((s, i) => { const f = newFrame(); frameAt(main, s, f); return { s, i, boxes: DICE.LANES.map((d, k) => ({ s, d, row: i, k, f, pos: [0, 1, 2].map(j => f.p[j] + f.r[j] * d + f.u[j] * 1.35), cd: 0, t: 9 })) }; });
export class Dice {
  constructor(main) { this.main = main; this.rows = layoutDice(main); this.boxes = this.rows.flatMap(r => r.boxes); this.f = newFrame(); this.ev = []; this.R = []; this.bees = []; this.goos = []; this.waves = []; this.on = false; }
  emit(type, o = {}) { this.ev.push({ type, ...o }); }
  // me：玩家的 Game；cars：race.list；net：連線時 { my 自己的編號, send 告訴其他人 }
  // 連線時每個人各跑一份：道具飛到誰身上，就由負責那台車的電腦決定有沒有打中，再把結果告訴大家
  setup(me, cars, easy, seed = 1, net = null) { this.easy = easy; this.net = net; this.q = rng(seed * 97 + 11); this.R = [{ g: me, me: true, c: null, no: net?.my ?? 0, human: true }, ...cars.map(c => ({ g: c.g, me: false, c, id: c.id, no: c.no, remote: !!c.remote, human: !!c.human }))]; this.on = cars.length > 0; this.reset(); }
  tell(r, by, kind, n, x) { this.net?.send({ k: 'res', to: r.no, by: by.no, kind, r: x, n }); }
  car(no) { return this.R.find(r => r.no === no && !r.c?.gone); }
  // 別人用了道具
  remoteUse(m) {
    const r = this.car(m.by), L = this.main.L; if (!this.on || !r?.remote || !itemById(m.id)) return; const s = clamp(m.s, 0, L - 1), d = clamp(m.d, -5, 5);
    if (m.id === 'goo') { this.goos.push({ by: r, s, d, t: 0, id: m.n }); if (this.goos.length > 14) this.goos.shift(); }
    else if (m.id === 'bee') { const to = m.to == null ? null : this.car(m.to); if ((m.to == null || to) && this.bees.length < 8) { const b = { by: r, to, boss: null, s: s + 3, s0: s, d, h: 1.6, v: clamp(m.v, 0, 130) + 26, t: 0, lock: 0, k: 0, out: 0, id: m.n, pos: [...r.g.pos], fwd: [...r.g.fwd] }; this.bees.push(b); } }
    else if (m.id === 'wave') this.waves.push({ by: r, s, t: 0, r: 0, hit: new Set([r]), id: m.n });
    else if (m.id === 'anchor') for (const no of m.L) { const q = this.car(no); if (!q || q === r) continue; if (!q.remote) { if (q.g.state !== 'run') continue; if (q.g.bubble > 0) { q.g.pop(); this.tell(q, r, 'anchor', m.n, 'pop'); continue; } q.drag = DICE.ANCHOR * (this.easy && q.me ? .7 : 1); } q.by = r; this.emit('zapped', { r: q, by: r }); }
    this.emit('use', { r, id: m.id });
  }
  // 別人撞到骰子：畫面上那顆也要不見
  remotePick(m) { const r = this.car(m.by), b = this.rows[m.row]?.boxes[m.b]; if (!this.on || !r?.remote || !b) return; b.cd = DICE.BACK; b.t = 0; this.emit('pick', { r, b, busy: false }); }
  // 別人的車被打中、擋下或閃過
  remoteRes(m) {
    const r = this.car(m.to), by = this.car(m.by); if (!this.on || !r?.remote) return; const b = this.bees.find(q => q.id === m.n && q.to === r && m.kind === 'bee'), o = this.goos.find(q => q.id === m.n && m.kind === 'goo'); if (b) { if (m.r === 'dodge') { b.out ||= .001; this.emit('dodge', { b, r }); } else b.dead = true; this.bees = this.bees.filter(q => !q.dead); } if (o) { this.goos = this.goos.filter(q => q !== o); this.emit('splat', { o, r, x: m.r }); }
    if (m.r === 'pop') this.emit('pop', { r }); else if (m.r === 'hit') { if (by?.me) { const u = this.mine.get(m.n); if (!u || u.kind !== m.kind || u.got.has(r)) return; u.got.add(r); } /* 我真的用過這件道具，而且同一個人只算一次 */ if (by?.me) by.g.addStyle('item', 200, .10); this.emit('struck', { r, by, kind: m.kind }); }
  }
  remoteGone(m) { const r = this.car(m.by); if (!r?.remote) return; for (const n of m.L) { const b = this.bees.find(q => q.id === n); if (b && b.to === r) { this.emit('beeDown', { b }); this.bees = this.bees.filter(q => q !== b); } this.goos = this.goos.filter(q => q.id !== n); } }
  reset() { this.bees = []; this.goos = []; this.waves = []; this.ev.length = 0; this.calm = 6; this.n = 0; this.mine = new Map(); /* 自己放出去的道具：編號 → 種類、打中過誰 */ for (const b of this.boxes) { b.cd = 0; b.t = 9; } for (const r of this.R) { r.item = r.next = null; r.roll = 0; r.wait = 0; r.drag = 0; r.rest = 0; r.by = null; r.g.bubble = r.g.jet = r.g.snail = 0; } }
  clear() { this.on = false; this.reset(); this.R = []; }
  place(r) { const T = q => q.c?.T || q.g.time; return 1 + this.R.filter(q => q !== r && (!q.c?.gone || q.c.T) && (q.g.state === 'done' ? r.g.state !== 'done' || T(q) < T(r) : q.g.mainS > r.g.mainS)).length; }
  // 斷橋與迴圈前後不攻擊：在那裡被打中等於直接落海，不好玩
  risky(g, a = 0) { const s = g.mainS + a; /* a：往前看幾公尺 */ return g.path !== this.main || g.f.sticky || this.main.loops.some(l => s > l.s0 - 70 && s < l.s1 + 8) || this.main.gaps.some(q => s > q[0] - 165 && s < q[1] + 12); }
  ahead(r, max = 1e9) { let b = null; for (const q of this.R) { const k = q.g.mainS - r.g.mainS; if (q !== r && q.g.state !== 'done' && k > .5 && k < max && (!b || k < b.g.mainS - r.g.mainS)) b = q; } return b; }
  roll(r) { const O = oddsAt(this.place(r)); let sum = 0; for (const k in O) sum += O[k]; let x = this.q() * sum; for (const k in O) if ((x -= O[k]) <= 0) return k; return 'bubble'; }
  // 被打中。回傳 hit、pop（被泡泡擋下）或 miss（無敵中）
  strike(r, by, kind) {
    const g = r.g; if (g.state !== 'run') return 'miss'; if (g.bubble > 0) { g.pop(); if (!r.me) this.emit('pop', { r }); return 'pop'; } if (g.inv > 0 || g.armed) return 'miss';
    if (kind === 'goo') { g.v = Math.max(18, g.v * .55); g.vd = (this.q() < .5 ? -1 : 1) * 10; g.hurt = Math.max(g.hurt, .5); g.teched = true; g.boosting = false; g.inv = .5; } else { g.damage({}); if (g.mode === 'ground') g.vd = (this.q() < .5 ? -1 : 1) * 9; }
    if (by?.me && !r.me) g !== by.g && by.g.addStyle('item', 200, .10); this.emit('struck', { r, by, kind }); return 'hit';
  }
  // 使用手上的道具。回傳 false 代表現在不能用（道具會留著）
  use(r) {
    const g = r.g, id = r.item; if (!id || g.state !== 'run') return false; const s = g.mainS, n = r.no * 1e5 + this.n++, out = { k: 'use', by: r.no, id, n, s, d: clamp(g.path === this.main ? g.d : 0, -5, 5), v: g.v, to: null, L: [] };
    if (id === 'goo') { if (this.main.inGap(s - 4) || s < 40) return false; this.goos.push({ by: r, s: s - 4, d: clamp(g.path === this.main ? g.d : 0, -4.8, 4.8), t: 0, id: n }); out.s = s - 4; if (this.goos.length > 14) this.goos.shift(); }
    else if (id === 'bee') { let t = this.ahead(r, 420), boss = null; if (r.me && g.boss.active && !(t && t.g.mainS - s < 45)) { boss = g.boss; t = null; } out.to = boss ? -1 : t ? t.no : null; /* -1：去叮自己的頭目，別人看不到 */ this.bees.push({ by: r, to: t, boss, s: s + 3, s0: s, d: clamp(g.path === this.main ? g.d : 0, -5, 5), h: 1.6, v: g.v + 26, t: 0, lock: 0, k: 0, out: 0, id: n, pos: [...g.pos], fwd: [...g.fwd] }); }
    else if (id === 'bubble') g.bubble = DICE.BUB; else if (id === 'jet') { g.jet = DICE.JET; g.over = false; } else if (id === 'wave') this.waves.push({ by: r, s, t: 0, r: 0, hit: new Set([r]), id: n });
    else if (id === 'anchor') { const L = this.R.filter(q => q !== r && q.g.state === 'run' && q.g.mainS > s); if (!L.length) return false; out.L = L.map(q => q.no); for (const q of L) { if (q.remote) { if (!q.g.bubble) { q.by = r; this.emit('zapped', { r: q, by: r }); } continue; } if (q.g.bubble > 0) { q.g.pop(); if (!q.me) this.emit('pop', { r: q }); continue; } q.drag = DICE.ANCHOR * (this.easy && q.me ? .7 : 1); q.by = r; this.emit('zapped', { r: q, by: r }); } }
    r.item = null; if (this.net && r.me) this.mine.set(n, { kind: id, got: new Set() }); this.net?.send(out); this.emit('use', { r, id }); return true;
  }
  // 電腦什麼時候用：先等一小段時間，再看時機。對玩家的攻擊有共用的間隔，最後兩百公尺不偷襲
  think(r, h) {
    const g = r.g, id = r.item; if (!id || g.state !== 'run') return; r.wait -= h; if (r.wait > 0) return; const s = g.mainS, H = this.R.filter(q => q.human && q !== r && !q.c?.gone), near = (q, a, b) => q.g.mainS - s > a && q.g.mainS - s < b, calmTo = L => r.me || this.calm <= 0 && L.every(q => !q.human || q.g.mainS < this.end - 220 && q.g.state === 'run' && !this.risky(q.g)); let ok = false, foe = false;
    if (id === 'bee') { const t = this.ahead(r, 170); foe = !!t?.human; ok = t ? !foe || calmTo([t]) : r.me && g.boss.active || r.wait < -9; } else if (id === 'goo') { const b = this.R.filter(q => q !== r && near(q, -48, -7)); ok = (b.length > 0 || r.wait < -10) && !this.risky(g) && !this.main.gaps.some(q => s > q[0] - 210 && s < q[1] + 20); foe = b.some(q => q.human); if (foe && !calmTo(b)) ok = false; } else if (id === 'bubble') ok = this.bees.some(b => b.to === r) || r.wait < -5; else if (id === 'jet') ok = g.mode === 'ground' && g.path === this.main && !g.f.sticky && (r.me || H.some(q => s - q.g.mainS < 30));
    else if (id === 'wave') { const b = this.R.filter(q => q !== r && near(q, -DICE.REACH + 3, DICE.REACH - 3)); foe = b.some(q => q.human); ok = b.length > 0 ? !foe || calmTo(b) : r.wait < -12; } else if (id === 'anchor') { const b = H.filter(q => near(q, 1, 1e9)); foe = b.length > 0 && !r.me; ok = foe ? calmTo(b) : !!this.ahead(r); }
    if (ok && this.use(r) && foe && !r.me) this.calm = this.easy ? 14 : 7;
  }
  // input.itemEdge：玩家按下使用。轉到一半按下可以提早停
  step(h, me, edge = false, ws = 1, bot = false) {
    if (!this.on) return; const R = this.R, main = this.main, w = h * ws; this.end = me.lv.finish; if (me.state !== 'ready') this.calm -= w;
    for (const b of this.boxes) { b.t += h; if (b.cd > 0) b.cd -= w; }
    for (const r of R) {
      const g = r.g, k = r.me ? h : w; if (r.remote) { r.drag = g.snail ? 1 : 0; continue; } if (r.c?.gone) continue; if (g.state === 'dead' || g.state === 'done') { r.drag = 0; g.snail = 0; }
      r.drag = Math.max(0, r.drag - (this.risky(g) ? 0 : k)); g.snail = r.drag > 0 && !this.risky(g) ? 1 : 0;
      r.rest = Math.max(0, (r.rest || 0) - k); /* 一排只算撞到一顆：剛好騎在兩顆中間也一樣 */ if (r.rest <= 0 && g.state === 'run' && g.mode !== 'home' && (g.path === main || g.mode === 'air')) for (const row of this.rows) { if (Math.abs(row.s - g.mainS) > 1.7) continue; for (const b of row.boxes) if (b.cd <= 0 && Math.abs(b.d - g.d) < 1.42 && g.h < 2.9) { b.cd = DICE.BACK; b.t = 0; r.rest = .6; if (r.item === 'anchor' && !this.ahead(r)) r.item = null; /* 領先時磁力錨沒有對象，撞到骰子就重轉，不會一直卡在手上 */ const busy = r.item || r.roll > 0; if (busy) g.energy = Math.min(1, g.energy + .12); else { r.roll = DICE.ROLL; r.next = null; } this.net?.send({ k: 'pick', by: r.no, row: b.row, b: b.k }); this.emit('pick', { r, b, busy: !!busy }); break; } }
      if (r.roll > 0) { r.roll -= k; if (r.me && edge && r.roll < DICE.ROLL - .25) { r.roll = 0; edge = false; } if (r.roll <= 0) { r.roll = 0; r.item = this.roll(r); r.wait = (this.easy && !r.me ? 2.6 : 1.1) + this.q() * 2.6; this.emit('got', { r, id: r.item }); } }
      else if (r.me && edge) { if (!this.use(r)) this.emit('no', { r, empty: !r.item }); }
      if (!r.me || bot) this.think(r, k);
    }
    this.stepBees(w); this.stepGoo(w); this.stepWaves(w);
  }
  stepBees(h) {
    for (const b of this.bees) {
      b.t += h; const g = b.to?.g, main = this.main; if (b.out > 0) { b.out += h; b.s += b.v * h; b.h += 16 * h; this.beePos(b); continue; }
      if (g) {
        const gap = g.mainS - b.s; b.d = damp(b.d, clamp(g.path === main ? g.d : 0, -6, 6), 5, h); b.h = damp(b.h, 1.5 + (g.mode === 'air' ? clamp(g.h, 0, 6) : 0), 5, h);
        if (g.state === 'done' || b.t > 14 || gap < -20) { b.out = .001; this.emit('beeOut', { b }); continue; }
        if (b.lock) { b.k -= h; b.s = g.mainS - b.g0 * clamp(b.k / b.T); b.v = g.v; if (b.k <= 0 && b.to.remote) { /* 有沒有叮到由對方決定，等他的結果；太久沒消息就飛走 */ b.k = 0; if ((b.hold = (b.hold || 0) + h) > 1) b.out = .001; } else if (b.k <= 0) { b.out = .001; if (g.mode === 'air' && g.h > 1.05 || g.path !== main || g.state !== 'run') { /* 跳起來或上了滑軌都算閃過 */ this.emit('dodge', { b, r: b.to }); this.tell(b.to, b.by, 'bee', b.id, 'dodge'); if (b.to.me && g.state === 'run') g.addStyle('dodge', 250, .12); } else { b.hit = this.strike(b.to, b.by, 'bee'); this.tell(b.to, b.by, 'bee', b.id, b.hit); b.dead = true; } } }
        else if (gap < 8) { /* 蜂停在身後 6 公尺；目標每步最多再前進一公尺多，門檻要比兩者相加還大，不然噴射中的人永遠鎖不到 */ const T = this.easy && b.to.me ? .85 : DICE.STING; if (!this.risky(g) && !this.risky(g, g.v * T + 12) && g.state === 'run' && g.inv <= .1) { b.lock = 1; b.g0 = gap; b.T = b.k = T; this.emit('lock', { b, r: b.to }); } else { b.v = g.v + (gap - 6) * 4; b.s += b.v * h; } }
        else { b.v = damp(b.v, g.v + clamp(gap * 1.1, 13, 44), 4, h); b.s += b.v * h; if (b.s > g.mainS - 6) b.s = g.mainS - 6; }
      } else if (b.boss) { const B = b.boss, gap = B.s - b.s; if (!B.active) { b.out = .001; continue; } b.v = damp(b.v, B.v + clamp(gap * 1.4, 22, 60), 5, h); b.s += b.v * h; b.d = damp(b.d, B.side * 9, 3, h); b.h = damp(b.h, 4, 3, h); if (gap < 2) { b.out = .001; b.dead = true; B.sting(b.by.g); this.emit('sting', { b }); } }
      else { b.v = damp(b.v, 118, 3, h); b.s += b.v * h; b.h = damp(b.h, 1.2, 4, h); let t = null; const it = b.by.g.lv.items; for (const L of [it.mines, it.crates]) for (const o of L) if (o.alive && o.s > b.s - 2 && o.s < b.s + 46 && (!t || o.s < t.s)) t = o; if (t) { b.d = damp(b.d, t.d, 9, h); if (t.s - b.s < 2.5) this.clearOb(b.by, t, it.mines.includes(t) ? 'mine' : 'crate'); } if (b.s > b.s0 + 280 || b.s > main.L - 30) b.out = .001; }
      this.beePos(b);
    }
    this.bees = this.bees.filter(b => !b.dead && b.out < .9);
  }
  // 遠的時候沿著路飛，靠近目標就對準目標本人（滑軌、迴圈、跳在空中都跟得上）
  beePos(b) { const m = this.main, f = this.f; frameAt(m, clamp(b.s, 1, m.L - 2), f); const p = [0, 1, 2].map(i => f.p[i] + f.r[i] * b.d + f.u[i] * b.h), g = b.to?.g; if (g && !b.out) { const gap = g.mainS - b.s, k = smooth(26, 7, gap); for (let i = 0; i < 3; i++) p[i] = lerp(p[i], g.pos[i] + g.up[i] * 1.3 - g.fwd[i] * gap, k); } b.fwd = [...f.t]; b.up = [...f.u]; b.pos = p; }
  clearOb(r, o, kind) { o.alive = false; r.g.emit('smash', { pos: [...o.pos], kind, combo: 0, far: true }); }
  stepGoo(h) { for (const o of this.goos) { o.t += h; for (const r of this.R) { const g = r.g; if (r.remote || o.dead || g.state !== 'run' || r === o.by && o.t < 1.4 || g.path !== this.main || g.h > .9 || g.mode === 'home' || Math.abs(g.mainS - o.s) > 1.9 || Math.abs(g.d - o.d) > 1.55) continue; const x = this.strike(r, o.by, 'goo'); if (x === 'miss' && !g.armed) continue; o.dead = true; this.tell(r, o.by, 'goo', o.id, x); this.emit('splat', { o, r, x }); } } this.goos = this.goos.filter(o => !o.dead && o.t < DICE.GOO); }
  stepWaves(h) {
    for (const w of this.waves) { const a = w.r; w.t += h; w.r = Math.min(DICE.REACH, w.t * 40); w.s = w.by.g.mainS; const it = w.by.g.lv.items; for (const [L, k] of [[it.mines, 'mine'], [it.crates, 'crate']]) for (const o of L) if (o.alive && o.s > w.s - 4 && o.s < w.s + w.r * 2.2) this.clearOb(w.by, o, k); for (const o of it.drones) if (o.alive && o.s > w.s - 4 && o.s < w.s + w.r * 2.2) w.by.g.kill(o); const L = []; if (!w.by.remote) this.goos = this.goos.filter(o => Math.abs(o.s - w.s) > w.r || !L.push(o.id));
      if (!w.by.remote) for (const b of this.bees) if (b.to === w.by && Math.abs(b.s - w.s) < w.r + 2 && !b.out) { b.dead = true; L.push(b.id); this.emit('beeDown', { b }); } if (L.length) this.net?.send({ k: 'gone', by: w.by.no, L }); this.bees = this.bees.filter(b => !b.dead);
      for (const r of this.R) { if (w.hit.has(r) || r.remote || r.c?.gone) continue; const g = r.g, k = Math.abs(g.mainS - w.s); if (k > w.r || k < a - 6) continue; w.hit.add(r); if (g.mode === 'air' && g.h > 1.05) { this.emit('dodge', { r, w }); this.tell(r, w.by, 'wave', w.id, 'dodge'); if (r.me) g.addStyle('dodge', 250, .12); } else if (!r.me || !this.risky(g)) { this.tell(r, w.by, 'wave', w.id, this.strike(r, w.by, 'wave')); if (g.mode === 'ground') g.vd = Math.sign(g.d - w.by.g.d || 1) * 15; } } }
    this.waves = this.waves.filter(w => w.t < .55);
  }
  // 離玩家最近、正追著玩家的蜂（給畫面警告用）
  threat() { let t = null; for (const b of this.bees) if (b.to?.me && !b.out && (!t || b.s > t.s)) t = b; return t; }
}
