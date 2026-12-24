// 玩法規則逐條驗證（node，數秒）：每一條都實際製造出那個情況，再看結果。改物理、關卡或角色後必跑。
// node tools/mechanics.mjs          全部檢查，有一條不過就以離開碼 1 結束
// node tools/mechanics.mjs balance  六個角色 × 兩種難度的完賽比較
import { buildMain, frameAt, newFrame } from '../src/path.js'; import { Game, Autopilot, buildLevel, MODS } from '../src/game.js'; import { HEROES } from '../src/heroes.js'; import { EARLY } from '../src/boss.js';
const m = buildMain(process.env.MAP), M = m.marks, dt = 1 / 120; let bad = 0, n = 0;
const ok = (name, pass, info = '') => { n++; if (!pass) bad++; console.log((pass ? '  過 ' : '✗ 失敗 ') + name + (info !== '' ? '　' + info : '')); };
const mk = (opt = {}, lopt = {}) => { const g = new Game(m, buildLevel(m, lopt), opt); g.state = 'run'; return g; };
// 從 s 起跑，fn 每步給輸入；回傳事件清單
const play = (g, sec, fn = () => ({ x: 0, acc: true }), stop) => { const ev = []; for (let t = 0; t < sec; t += dt) { g.step(dt, { x: 0, ...fn(g, t) }); ev.push(...g.ev); g.ev.length = 0; if (stop && stop(g, ev)) break; } return ev; };
const has = (ev, t) => ev.some(e => e.type === t);
const clear = g => { for (const k of ['cogs', 'pads', 'springs', 'mines', 'crates', 'drones', 'sparks', 'gates', 'vents', 'ramps']) g.lv.items[k] = []; return g; };
const run = (opt, lopt, tweak) => { const g = new Game(m, buildLevel(m, lopt), opt), ap = new Autopilot(g); let t = 0, boost = 0, st = 0; const c = {}; while (t < 260 && g.state !== 'done') { const i = ap.input(dt); g.step(dt, tweak ? tweak(i, g) : i); t += dt; if (g.state === 'run') { st++; if (g.boosting) boost++; } for (const e of g.ev) c[e.type] = (c[e.type] || 0) + 1; g.ev.length = 0; if (!g.pos.every(Number.isFinite)) throw new Error('NaN'); } return { g, c, boost: boost / st }; };

if (process.argv[2] === 'balance') {
  for (const easy of [false, true]) for (const h of HEROES) { const { g, c, boost } = run({ hero: h.id, easy }); console.log((easy ? '輕鬆 ' : '標準 ') + h.id.padEnd(6), g.state, '時間', g.time.toFixed(1), '齒輪', g.cogs, '死', g.deaths, '撞', g.hits, '風格', g.style, '連鎖', g.maxChain, '狂飆', c.fever || 0, '噴射佔比', (boost * 100).toFixed(0) + '%', '能力', g.abUse, '捷徑環', g.gates, '斜坡', c.ramp || 0, '噴發格柵', c.vent || 0, '頭目', c.bossOut ? (g.boss.dead ? '擊倒' : '逃脫') : '沒出現', '砸', c.slam || 0, '評', g.score, g.pts | 0); }
  process.exit(0);
}
console.log('手感');
{ const g = clear(mk()); g.place(40, 54); g.energy = 0; play(g, 1.6, (g, t) => ({ acc: true, x: Math.floor(t / .7) % 2 ? .8 : -.8, drift: t % .7 > .02 })); ok('直線亂甩不會加速', g.v < 56, `v=${g.v.toFixed(1)}`); }
{ const g = clear(mk()); g.place(M.dish + 150, 54); const ev = play(g, 1.6, (g, t) => ({ acc: true, x: .5, drift: t < 1.3 })); ok('順著彎道甩尾會蓄力加速', has(ev, 'driftBoost'), `v=${g.v.toFixed(1)}`); }
{ const g = mk(); for (const k of ['mines', 'crates', 'drones', 'pads', 'springs']) g.lv.items[k] = []; g.place(56, 80); g.energy = .5; const e0 = g.energy; play(g, .6, () => ({ acc: true, boost: true })); ok('沿齒輪路線噴射，能量會減少', g.energy < e0 - .1, `${e0} → ${g.energy.toFixed(2)}，撿了 ${g.cogs}`); }
{ const g = clear(mk()); g.place(M.skim + 5, 60); g.energy = .15; const ev = play(g, 2, () => ({ acc: true, boost: true })); ok('能量用光會過熱，要回到兩成五才能再噴', has(ev, 'empty') && g.over && !g.boosting); }
{ const g = clear(mk()); g.place(150, 60); let hit = false; const ev = play(g, 2.5, (g, t) => { const near = g.mode === 'air' && g.vy < 0 && g.h < 1.8 && !hit; if (near) hit = true; return { x: .3, acc: true, jump: t < .3, jumpEdge: Math.abs(t - .1) < dt / 2, trickEdge: near, drift: hit }; }); ok('落地前按 E 變成預約甩尾，不會摔車', hit && has(ev, 'preDrift') && !has(ev, 'bail') && g.v > 45, `v=${g.v.toFixed(1)}`); }
{ const g = clear(mk()); g.place(150, 60); const ev = play(g, 1.2, (g, t) => ({ acc: true, jump: t < .5, jumpEdge: Math.abs(t - .1) < dt / 2, trickEdge: Math.abs(t - .3) < dt / 2 })); ok('時間夠時 E 還是特技', has(ev, 'trickStart') && has(ev, 'trickLand')); }

console.log('迴圈');
const L3 = m.loops[3], L1 = m.loops[0];
{ const g = clear(mk()); g.place(L3.s0 - 4, 38); const ev = play(g, 9, () => ({ acc: true }), (g, ev) => has(ev, 'respawn')); ok('標準：太慢會從迴圈掉下來', has(ev, 'fall') && has(ev, 'die')); ok('　　掉落後在迴圈前重來且速度足夠', g.mainS < L3.s0 && g.v > 60, `s=${g.mainS | 0} v=${g.v | 0}`); const e2 = play(g, 7, () => ({ acc: true }), g => g.mainS > L3.s1 + 10); ok('　　重來後只按前進就過得去', !has(e2, 'die') && g.mainS > L3.s1); }
{ const g = clear(mk({ easy: true })); g.place(L3.s0 - 4, 38); const ev = play(g, 9, () => ({ acc: true }), g => g.mainS > L3.s1 + 5); ok('輕鬆：同樣速度不會掉', !has(ev, 'die') && g.mainS > L3.s1); }
for (const [i, l] of m.loops.filter(l => !l.cork).entries()) { const g = mk(); for (const k of ['mines', 'crates', 'pads']) g.lv.items[k] = []; const q = g.lv.items.gates[i]; g.place(q.s - 12, 86); g.d = q.d; const p0 = g.time; let low = 1e9; const ev = play(g, 6, () => ({ acc: true }), g => { if (g.mode === 'arc') { low = Math.min(low, g.pos[1]); } return g.mainS > l.s1 + 14; }); ok(`第 ${i + 1} 個迴圈：夠快穿環走捷徑`, has(ev, 'gate') && !has(ev, 'die') && g.mode === 'ground', `${(g.time - p0).toFixed(2)} 秒`);
  const s = mk(); for (const k of ['mines', 'crates', 'pads']) s.lv.items[k] = []; s.place(q.s - 12, 66); s.d = q.d; ok('　　　　　　不夠快環沒有作用', !has(play(s, .6, () => ({ acc: true })), 'gate')); }

console.log('滑軌');
const onRail = (g, i, s, v = 62) => { const p = g.lv.rails[i]; g.place(p.ms0, v); g.path = p; g.s = s; g.mode = 'ground'; g.f = newFrame(); frameAt(p, s, g.f); g.pos = [...g.f.p]; g.mainS = p.ms0 + s / p.L * (p.ms1 - p.ms0); return g; };
{ const g = onRail(mk(), 0, 80); const ev = play(g, .6); ok('電弧：不跳會被電到', has(ev, 'zap') && g.hits === 1); }
for (const [k, i, s] of [['A', 0, 74], ['F', 5, 90], ['G', 6, 106], ['H', 7, 128]]) { const g = onRail(mk(), i, s); const p = g.path; const ev = play(g, 1.7, (g, t) => ({ acc: true, jump: t < .3, jumpEdge: t < dt / 2 }), (g, ev) => ev.filter(e => e.type === 'rail').length); ok(`滑軌 ${k}：跳過電弧後會落回同一條軌`, has(ev, 'rail') && g.path === p && g.hits === 0); }
{ const g = onRail(mk(), 0, 150); const ev = play(g, 2, (g, t) => ({ acc: true, x: t < .4 ? 1 : 0, jump: t < .25, jumpEdge: t < dt / 2 }), (g, ev) => has(ev, 'rail')); ok('雙軌：壓右跳會換到另一條', g.path.id === 'railB', g.path.id); }
{ const a = clear(onRail(mk(), 6, 40)), b = clear(onRail(mk(), 6, 40)); play(a, 3, g => ({ acc: true, x: Math.max(-1, Math.min(1, -g.bal * 3 + g.f.kl * g.v * 1.3)) })); play(b, 3, g => ({ acc: true, x: g.bal > 0 ? 1 : -1 })); ok('壓住平衡比失去平衡快', a.v > b.v + 5, `${a.v.toFixed(1)} 對 ${b.v.toFixed(1)}`); }

{ const go = after => { const g = onRail(mk({ noBoss: true }), 0, 30), p = g.path, o = g.lv.items.sparks.find(o => o.path === p); g.lv.items.sparks = [o]; o.s = -99; let set = 0; const ev = play(g, 4, (g, t) => ({ acc: true, jump: t < .1, jumpEdge: t < dt / 2 }), (g, ev) => { if (!set && has(ev, 'rail')) { set = 1; o.s = g.s + g.v * after; /* 剛落回軌道，電弧就在前面 after 秒的地方 */ } return set && g.s > o.s + 6; }); return [set, has(ev, 'zap')].join(); }; const A = go(.3), B = go(.75); ok('剛上軌半秒內碰到的電弧不會電人，之後的照樣會', A === '1,false' && B === '1,true', `${A}／${B}`); }

console.log('場面機關');
{ let bad = 0, n = 0, far = 0; for (let d = 0; d < 400; d++) for (const o of buildLevel(m, { seed: 9000 + d }).items.mines) if (o.mv) { n++; const e = Math.abs(o.d0) + o.mv; far = Math.max(far, e); if (e > m.width / 2 - .5) bad++; } ok('400 組種子：游走的水雷不會跑出護欄', n > 0 && !bad, `${n} 顆，最遠 ${far.toFixed(1)}，半寬 ${m.width / 2}`); }
{ const use = fever => { const g = clear(mk({ noBoss: true })); g.place(700, 60); g.energy = .5; g.fever = fever; for (let k = 0; k < 4; k++) { play(g, .1, () => ({ acc: true, boost: true })); play(g, .05); } return .5 - g.energy; }; const a = use(0), b = use(4); ok('狂飆中連點噴射不扣能量', a > .2 && b <= 0, `平常用掉 ${a.toFixed(2)}，狂飆 ${b.toFixed(2)}`); }
{ const g = mk(); const v = g.lv.items.vents[1]; g.lv.items.mines = []; g.place(v.s - 20, 54); g.d = v.d; g.wt = (2.6 - v.ph % 2.6 + .3 - .37 + 2.6) % 2.6; const ev = play(g, 3, () => ({ acc: true }), (g, ev) => has(ev, 'rail')); ok('踩到噴發中的噴發格柵會彈上高路', has(ev, 'vent') && has(ev, 'rail'), g.path.id); }
{ const g = mk(); const v = g.lv.items.vents[1]; g.lv.items.mines = []; g.place(v.s - 20, 54); g.d = v.d; g.wt = (2.6 - v.ph % 2.6 + 1.6 - .37 + 2.6) % 2.6; ok('沒噴發時只是普通路面', !has(play(g, .8), 'vent')); }
for (const [v, want] of [[84, true], [54, false]]) { const g = mk({ noBoss: true }); g.lv.items.mines = []; g.lv.items.crates = []; g.lv.items.pads = []; g.place(M.sprint - 100, v); const r = g.lv.items.ramps[0]; const ev = play(g, 7, g => { g.d = Math.abs(g.s - r.s) < 60 && g.mode === 'ground' && g.path === m ? r.d : g.d; if (g.mode === 'ground' && g.path === m && g.s < r.s) g.v = v; return { acc: true, x: 0 }; }, (g, ev) => has(ev, 'rail') || g.s > r.s + 90 && g.path === m); ok(`倒塔斜坡：時速 ${v} ${want ? '趕得上，直接上高軌' : '來不及'}`, has(ev, 'ramp') === want && (!want || g.path.id === 'railH'), g.path.id); }

console.log('頭目');
const bossAt = (opt = {}) => { const g = clear(mk(opt)); g.place(g.boss.s0 - 30, 62); return g; };
{ const g = bossAt(); const ev = play(g, 9, () => ({ acc: true })); ok('一路直衝不躲會被爪子打到', has(ev, 'bossIn') && has(ev, 'slam') && g.hits > 0, `被打 ${g.hits} 次`); }
{ const g = bossAt(); let side = 1; const ev = play(g, 9, g => { const c = g.boss.claws.find(c => c.s > g.mainS); const x = c ? (Math.abs(c.d - g.d) < 2.7 ? (c.d > 0 ? -1 : 1) : 0) : 0; return { acc: true, x: x * side }; }); ok('看標記往旁邊閃就躲得掉', has(ev, 'slam') && g.hits <= 1, `砸 ${ev.filter(e => e.type === 'slam').length} 次，被打 ${g.hits}`); }
{ const g = bossAt(); const ev = play(g, 9, g => { g.energy = 1; return { acc: true, boost: true }; }); ok('噴射撞爪子是反擊，不會受傷', has(ev, 'bossHit') && g.hits === 0, `反擊 ${ev.filter(e => e.type === 'bossHit').length} 次，頭目${g.boss.dead ? '倒下' : '剩 ' + g.boss.hp}`); }
{ const go = (lead, boost) => { const g = bossAt(); g.energy = 1; const r = { hit: false, hurt: false }; let c = null; play(g, 6, g => { c ??= g.boss.claws[0]; if (!c) return { acc: true }; const T = c.T - lead; /* 直接把人擺在「砸下前 lead 秒剛好到紅圈」的位置 */ if (!c.seen && c.t > .3) { c.seen = true; g.place(c.s - 66 * (T - c.t), 66); g.d = c.d; } g.d = c.seen ? c.d : g.d; if (c.seen && boost) g.energy = 1; return { acc: true, boost: boost && c.seen }; }, (g, ev) => { r.hit ||= has(ev, 'bossHit'); r.hurt ||= g.hits > 0; return r.hit || r.hurt || c?.seen && g.mainS > c.s + 8; }); return r; };
  const A = [.05, .2, .35].map(t => go(t, true)); ok(`噴射早到也算反擊（砸下前 ${EARLY} 秒內）`, A.every(r => r.hit && !r.hurt), A.map(r => r.hit ? '打中' : r.hurt ? '受傷' : '落空').join()); const b = go(.3, false); ok('　　沒有防護時早到就早走，不會憑空打中', !b.hit && !b.hurt); }
{ const g = bossAt({ noBoss: true }); ok('對手的賽道不會出現頭目', !has(play(g, 6), 'bossIn')); }

console.log('角色能力');
const Q = { acc: true, abEdge: true }, press = (g, at = .05) => (g_, t) => ({ acc: true, abEdge: Math.abs(t - at) < dt / 2 });
{ const g = clear(mk({ hero: 'pipit' })); g.place(150, 60); const ev = play(g, .3, press()); ok('PIPIT 振翅：地面也能起飛', has(ev, 'flap') && g.h > 2); }
{ const g = mk({ hero: 'bront' }); const q = g.lv.items.mines.find(o => !o.mv); g.lv.items.mines = [q]; g.lv.items.crates = []; g.place(q.s - 20, 60); g.d = q.d; const ev = play(g, .5, (g, t) => { g.d = q.d; return press()(g, t); }); ok('BRONT 衝撞：撞碎水雷不減速', has(ev, 'smash') && g.hits === 0 && g.v >= 60, `v=${g.v.toFixed(1)}`); const g2 = mk({ hero: 'bront' }); const q2 = g2.lv.items.mines.find(o => !o.mv); g2.place(q2.s - 12, 60); g2.lv.items.crates = []; play(g2, .4, g => { g.d = q2.d; return { acc: true }; }); ok('　　沒開能力照樣會受傷', g2.hits === 1); }
{ const far = hero => { const g = clear(mk({ hero })); g.place(150, 54); play(g, 4, (g, t) => ({ acc: true, jump: true, jumpEdge: t < dt / 2 }), (g, ev) => has(ev, 'land')); return g.s; }; const a = far('manti'), b = far('pipit'); ok('MANTI 滑翔：按住跳躍飛得遠很多', a > b + 50, `${(a - 150) | 0} m 對 ${(b - 150) | 0} m`); }
{ const g = clear(mk({ hero: 'manti' })); const q = g.lv.geysers.find(q => q.d < 0 && q.s > M.skim + 130); g.place(q.s - 40, 54); g.d = -5; const ev = play(g, 2.2, (g, t) => ({ acc: true, x: t < 1 ? -.8 : 0, jump: true, jumpEdge: t < dt / 2 }), (g, ev) => has(ev, 'updraft')); ok('MANTI 碰到路外間歇泉會被抬高', has(ev, 'updraft')); }
{ const g = mk({ hero: 'tregg' }); const o = g.lv.items.drones[0]; g.lv.items.mines = []; g.lv.items.springs = []; g.place(o.s - 50, 54); const ev = play(g, 1.2, press()); ok('TREGG 舌鉤：從地面鉤到 50 m 外的巡邏機', has(ev, 'hook') && !o.alive); }
{ const g = clear(mk({ hero: 'tregg' })); g.place(M.rails - 20, 54); const ev = play(g, 1.6, press(), (g, ev) => has(ev, 'rail')); ok('TREGG 舌鉤：鉤住滑軌直接上軌', has(ev, 'hook') && g.path.kind === 'rail', g.path.id); }
{ const g = clear(mk({ hero: 'tregg' })); g.lv.rails.length = 0; g.place(150, 54); const ev = play(g, .3, press()); ok('TREGG 沒有目標時不會白白進入冷卻', has(ev, 'hookMiss') && g.abCd === 0); }
{ const g = mk({ hero: 'tock' }); g.place(40, 54); g.lv.items.cogs = []; g.energy = .2; const w0 = g.wt, t0 = g.time; play(g, 2, press()); ok('TOCK 時間變慢：世界變慢、計時照常、能量回充', (g.wt - w0) < (g.time - t0) * .5 && g.energy > .5, `世界 ${(g.wt - w0).toFixed(2)} 秒／自己 ${(g.time - t0).toFixed(2)} 秒`); }
{ const g = mk({ hero: 'nixi' }); const q = g.lv.items.mines.find(o => !o.mv); g.lv.items.crates = []; g.place(q.s - 14, 54); g.d = q.d; const s0 = g.s; const ev = play(g, .12, (g, t) => { return press(g, .02)(g, t); }); ok('NIXI 閃現：穿過水雷不受傷', has(ev, 'blink') && g.hits === 0 && g.s > s0 + 25 && q.alive); }
{ const g = clear(mk({ hero: 'nixi' })); g.place(M.gap1 - 12, 60); play(g, .05, press(g, .02)); ok('NIXI 在斷橋前閃現不會直接掉進缺口', g.s < M.gap1 + 5, `s-斷橋=${(g.s - M.gap1).toFixed(1)}`); }
{ const g = clear(mk({ hero: 'nixi' })); g.place(L1.s0 + 50, 70); const ev = play(g, 4, press(), g => g.mainS > L1.s1 + 5); ok('NIXI 在迴圈裡閃現仍留在路面上', !has(ev, 'die') && g.mainS > L1.s1); }

console.log('完賽');
for (const h of HEROES) { const { g } = run({ hero: h.id }); ok(`${h.id} 自動駕駛完賽`, g.state === 'done' && g.deaths === 0, `${g.time.toFixed(1)} 秒`); }
{ let worst = 0, fail = []; for (let d = 1; d <= 24; d++) { const seed = 20270100 + d, mod = MODS[d % MODS.length].id, h = HEROES[d % HEROES.length].id; const { g } = run({ hero: h, mod }, { seed, mod }); worst = Math.max(worst, g.time); if (g.state !== 'done') fail.push(d); } ok('每日挑戰：24 組種子都跑得完', !fail.length, `最慢 ${worst.toFixed(1)} 秒 ${fail.join()}`); }
{ const key = l => JSON.stringify([l.items.mines.map(o => [o.s | 0, o.d.toFixed(2)]), l.items.crates.map(o => o.d.toFixed(2))]); const a = key(buildLevel(m, { seed: 20270101 })), b = key(buildLevel(m, { seed: 20270101 })), c = key(buildLevel(m, { seed: 20270102 })); ok('同一天的賽道相同、不同天不同', a === b && a !== c); }
{ let blocked = 0; for (let d = 0; d < 200; d++) { const it = buildLevel(m, { seed: 1000 + d }).items, rows = {}; for (const o of it.mines) if (!o.mv) (rows[Math.round(o.s / 5)] ??= []).push(o.d); for (const r of Object.values(rows)) { let free = false; for (let x = -5.6; x <= 5.6; x += .2) if (r.every(q => Math.abs(q - x) > 1.6)) free = true; if (!free) blocked++; } } ok('200 組種子：每一排水雷都留有空路', !blocked, `${blocked}`); }
console.log(`\n${n} 項，失敗 ${bad}`); process.exit(bad ? 1 : 0);
