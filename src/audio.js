// WebAudio：循環音依速度調音量/音高，單發音效帶隨機微調；使用者第一次操作後啟動
// 新動作的音效與連鎖鼓組是開場時用算式合成的，不需要多下載檔案；鼓組對準音樂的 165 BPM（第一拍在 0 秒）
const LOOPS = { music: ['ogg', .42], ocean: ['ogg', .30], wind: ['ogg', 0], engine: ['ogg', 0], boost_loop: ['ogg', 0], grind: ['ogg', 0], waterfall: ['ogg', 0] };
const SFX = { gulls: .35, cog: .34, jump: .5, dash: .85, boost: .7, land: .75, hit: .9, smash: .7, spring: .6, pad: .42, splash: .9, checkpoint: .5, finish: .75, lock: .3, count: .35, go: .4, chirp: .32, chirp_hurt: .32 };
const TAU = Math.PI * 2, BEAT = 60 / 165, BEATS = 320;
let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 1073741823.5 - 1; const env = (t, a, d) => Math.min(1, t / a) * Math.exp(-Math.max(0, t - a) / d);
// 掃頻：相位是頻率的積分
const sweep = (f0, f1, T, sh = 2) => { let ph = 0; return (t, dt) => { const k = Math.min(1, t / T); ph += (f0 + (f1 - f0) * (1 - (1 - k) ** sh)) * dt; return ph * TAU; }; };
const lp = k => { let y = 0; return x => y += (x - y) * k; }, hp = k => { const l = lp(k); return x => x - l(x); };
// 名稱：[長度秒, 音量, 產生器工廠]；產生器輸入時間，輸出 -1..1
export const SYN = {
  bump: [.32, .75, () => { const s = sweep(170, 52, .16), n = lp(.35); return (t, d) => Math.sin(s(t, d)) * env(t, .002, .09) * .9 + n(rnd()) * env(t, .001, .035) * .8 + Math.sin(t * TAU * 940) * Math.sin(t * TAU * 1430) * env(t, .001, .05) * .25; }],
  zap: [.5, .55, () => { const h = hp(.25); return t => { const g = Math.sin(t * TAU * 58) > -.2 ? 1 : .15; return (Math.sign(Math.sin(t * TAU * 118)) * .35 + h(rnd()) * .8) * g * env(t, .003, .14); }; }],
  vent: [.95, .6, () => { const l = lp(.10), h = hp(.02); return t => h(l(rnd())) * 3.2 * Math.min(1, t / .06) * (1 - t / .95) ** 1.4; }],
  blink: [.42, .5, () => { const s = sweep(320, 2400, .13), q = hp(.4); return (t, d) => Math.sin(s(t, d)) * env(t, .004, .07) * .6 + Math.sin(t * TAU * 1976) * env(Math.max(0, t - .05), .004, .10) * .22 + q(rnd()) * env(t, .002, .05) * .4; }],
  slow: [.9, .55, () => { const s = sweep(620, 90, .75, 1.4); return (t, d) => Math.sin(s(t, d)) * .5 * env(t, .01, .35) + (t % .22 < .012 ? rnd() * .5 : 0) * (1 - t / .9); }],
  slowEnd: [.5, .45, () => { const s = sweep(110, 660, .32, 1); return (t, d) => Math.sin(s(t, d)) * .5 * Math.min(1, t / .05) * (1 - t / .5); }],
  hook: [.30, .6, () => { const s = sweep(1500, 300, .10), n = hp(.3); return (t, d) => n(rnd()) * env(t, .002, .035) * .6 + Math.sin(s(t, d)) * env(t, .002, .06) * .5 + Math.sin(t * TAU * 210) * env(Math.max(0, t - .07), .003, .05) * .6; }],
  ram: [.8, .65, () => { const s = sweep(60, 150, .5, 1), n = lp(.12); return (t, d) => { const p = s(t, d); return (Math.sin(p) + .5 * Math.sin(p * 2) + .3 * Math.sin(p * 3)) * .42 * Math.min(1, t / .12) * (1 - t / .8) + n(rnd()) * 1.4 * (1 - t / .8) * Math.min(1, t / .2); }; }],
  gate: [1.1, .5, () => t => { let o = 0; [523.25, 783.99, 1046.5, 1567.98].forEach((f, i) => { const q = t - i * .055; if (q > 0) o += Math.sin(q * TAU * f) * env(q, .003, .22) * .30 + Math.sin(q * TAU * f * 2.01) * env(q, .003, .09) * .10; }); return o; }],
  roar: [1.7, .62, () => { const s = sweep(92, 44, 1.4, 1), n = lp(.08); return (t, d) => { const p = s(t, d), m = Math.sin(t * TAU * 23 + Math.sin(t * 9) * 2); return Math.tanh((Math.sin(p + m * 2.6) + .5 * Math.sin(p * 1.51 + m * 1.7) + n(rnd()) * 2.2) * 1.5) * .7 * Math.min(1, t / .09) * Math.min(1, (1.7 - t) / .7); }; }],
  slam: [.8, .78, () => { const s = sweep(120, 32, .30), n = lp(.22); return (t, d) => Math.sin(s(t, d)) * env(t, .002, .22) + n(rnd()) * env(t, .001, .08) * 1.3 + Math.sin(t * TAU * 411) * Math.sin(t * TAU * 667) * env(t, .001, .16) * .22; }],
  empty: [.35, .4, () => { const s = sweep(420, 130, .25); return (t, d) => Math.sign(Math.sin(s(t, d))) * .3 * env(t, .004, .10); }],
  no: [.14, .35, () => t => Math.sign(Math.sin(t * TAU * 150)) * .4 * env(t, .002, .04)],
  ui: [.07, .30, () => t => Math.sin(t * TAU * 1250) * env(t, .001, .014)],
  ok: [.24, .35, () => t => Math.sin(t * TAU * (t < .07 ? 880 : 1318.5)) * env(t % .07 + (t < .07 ? 0 : (t - .07) * .8), .002, .07) * (1 - t / .24)],
  // 骰子道具：滾動、拿到、追蹤蜂起飛與接近的警示、果凍、泡泡、震波、磁力錨
  roll: [1.05, .42, () => { const n = lp(.4); return t => { let o = 0; for (let i = 0; i < 11; i++) { const q = t - (i * .058 + i * i * .0036); if (q > 0 && q < .06) o += (Math.sin(q * TAU * (1180 + (i * 377) % 640)) * .6 + n(rnd()) * .7) * env(q, .0006, .011) * (1 - i * .045); } return o; }; }],
  item: [.5, .42, () => t => { let o = 0; [659.25, 987.77, 1318.5].forEach((f, i) => { const q = t - i * .062; if (q > 0) o += (Math.sin(q * TAU * f) + .35 * Math.sin(q * TAU * f * 2)) * env(q, .002, .11) * .42; }); return o; }],
  bee: [.8, .50, () => { const s = sweep(150, 236, .5, 1), l = lp(.25); return (t, d) => { const a = s(t, d); return l(Math.sign(Math.sin(a)) * .7 + Math.sin(a * 2.01) * .4) * (.72 + .28 * Math.sin(t * TAU * 31)) * Math.min(1, t / .04) * (1 - t / .8) ** .8; }; }],
  beep: [.10, .30, () => t => (Math.sin(t * TAU * 1568) + .4 * Math.sin(t * TAU * 3136)) * .6 * env(t, .002, .034)],
  goo: [.42, .62, () => { const s = sweep(330, 95, .16), l = lp(.16); return (t, d) => Math.sin(s(t, d) + Math.sin(t * TAU * 24) * 1.6) * env(t, .004, .10) * .8 + l(rnd()) * env(t, .002, .05) * 1.5 + Math.sin(t * TAU * (150 + 420 * t)) * env(Math.max(0, t - .16), .01, .05) * .45; }],
  bubble: [.5, .46, () => { const s = sweep(260, 920, .30, 1); return (t, d) => Math.sin(s(t, d)) * Math.min(1, t / .03) * (1 - t / .5) ** 1.3 * (.75 + .25 * Math.sin(t * TAU * 17)) + Math.sin(t * TAU * 1865) * env(Math.max(0, t - .24), .004, .08) * .28; }],
  pop: [.18, .62, () => { const s = sweep(520, 1500, .035), h = hp(.3); return (t, d) => Math.sin(s(t, d)) * env(t, .0008, .026) + h(rnd()) * env(t, .0006, .014) * .9; }],
  wave: [.85, .74, () => { const s = sweep(210, 38, .42), l = lp(.09); return (t, d) => Math.sin(s(t, d)) * env(t, .003, .24) + l(rnd()) * 2.4 * Math.min(1, t / .05) * (1 - t / .85) ** 2 + Math.sin(t * TAU * 730 + Math.sin(t * 60) * 3) * env(t, .002, .10) * .22; }],
  anchor: [.7, .58, () => t => { let o = 0; for (const [q, v] of [[t, 1], [t - .11, .55]]) if (q > 0) o += (Math.sin(q * TAU * 247) + .7 * Math.sin(q * TAU * 671) + .5 * Math.sin(q * TAU * 1123)) * env(q, .001, .10) * .42 * v; return o + Math.sin(t * TAU * 62) * (.6 + .4 * Math.sin(t * TAU * 11)) * Math.min(1, t / .08) * (1 - t / .7) * .42; }],
  fall: [1.1, .42, () => { const s = sweep(1750, 340, 1.0, 1), n = lp(.3); return (t, d) => (Math.sin(s(t, d) + Math.sin(t * 44) * .5) * .55 + n(rnd()) * .5) * Math.min(1, t / .35) * Math.min(1, (1.1 - t) / .09); }],
  // 各地圖的打擊樂：火山大鼓與鼓邊、雪祭搖鈴、夜市木魚與小鈸。都沒有明確音高，不會和配樂打架
  taiko: [.55, .50, () => { const s = sweep(104, 58, .10), n = lp(.28); return (t, d) => Math.sin(s(t, d)) * env(t, .002, .17) + n(rnd()) * env(t, .0008, .018) * .9; }],
  rim: [.10, .30, () => { const h = hp(.45); return t => (Math.sin(t * TAU * 1720) * .5 + h(rnd()) * .8) * env(t, .0005, .016); }],
  bell: [.22, .20, () => { const h = hp(.82); return t => (h(rnd()) * .8 + (Math.sin(t * TAU * 6730) + Math.sin(t * TAU * 8110) + Math.sin(t * TAU * 9370)) * .22) * env(t, .003, .045); }],
  wood: [.12, .36, () => t => (Math.sin(t * TAU * 1040) * env(t, .0006, .022) + Math.sin(t * TAU * 2570) * env(t, .0005, .010) * .5)],
  cym: [.42, .17, () => { const h = hp(.78); return t => (h(rnd()) + Math.sin(t * TAU * 5230) * Math.sin(t * TAU * 7411) * .6) * env(t, .001, .12); }],
  // 鼓組
  kick: [.24, .62, () => { const s = sweep(150, 46, .07); return (t, d) => Math.sin(s(t, d)) * env(t, .001, .085) + rnd() * env(t, .0005, .004) * .4; }],
  clap: [.26, .42, () => { const h = hp(.18), l = lp(.62); return t => l(h(rnd())) * ((t < .011 || t > .013 && t < .023 || t > .026) ? 1 : .1) * env(t > .026 ? t - .026 : 0, .0005, .055) * 1.3; }],
  hat: [.06, .24, () => { const h = hp(.75); return t => h(rnd()) * env(t, .0004, .013) * 1.6; }],
  open: [.22, .22, () => { const h = hp(.7); return t => h(rnd()) * env(t, .001, .07) * 1.5; }],
  tom: [.34, .6, () => { const s = sweep(118, 70, .16); return (t, d) => Math.sin(s(t, d)) * env(t, .002, .13); }]
};
// 每小節八格（八分音符）：[格, 音色, 力道]；第四小節換另一句
const KITS = { volcano: [[[0, 'taiko', 1], [3, 'taiko', .6], [6, 'taiko', .8], [2, 'rim', .7], [5, 'rim', .5]], [[0, 'taiko', 1], [2, 'taiko', .7], [3, 'taiko', .6], [5, 'taiko', .7], [6, 'taiko', .8], [7, 'taiko', .95]]], snow: [[0, 1, 2, 3, 4, 5, 6, 7].map(e => [e, 'bell', e % 2 ? .55 : e % 4 ? .8 : 1]), [0, 1, 2, 3, 4, 5, 6, 7].map(e => [e, 'bell', e > 3 ? 1 : .7])], night: [[[0, 'wood', .9], [3, 'wood', .9], [6, 'wood', .7], [4, 'cym', .8]], [[0, 'wood', .9], [2, 'wood', .6], [3, 'wood', .9], [5, 'wood', .7], [6, 'wood', .9], [4, 'cym', .8], [7, 'cym', .6]]] };
export class Sound {
  constructor() { this.b = {}; this.l = {}; this.on = false; this.mute = false; this.next = 0; this.log = []; }
  async start() { if (this.ctx) { this.ctx.resume(); return; } const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.master = C.createGain(); this.master.gain.value = this.mute ? 0 : .85; const cp = C.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 4; this.master.connect(cp); cp.connect(C.destination); const B = import.meta.env.BASE_URL + 'audio/';
    this.mf = C.createBiquadFilter(); this.mf.type = 'lowpass'; this.mf.frequency.value = 19000; this.mf.connect(this.master); this.dg = C.createGain(); this.dg.gain.value = 0; this.dg.connect(this.mf); // 音樂與鼓組共用的低通：慢下來會變悶
    for (const [k, [T, v, mk]] of Object.entries(SYN)) { const n = Math.floor(T * C.sampleRate), q = C.createBuffer(1, n, C.sampleRate), d = q.getChannelData(0), g = mk(), dt = 1 / C.sampleRate; for (let i = 0; i < n; i++) d[i] = g(i * dt, dt) * Math.min(1, (n - i) / 200); this.b[k] = q; SFX[k] = v; }
    const get = async n => { try { const r = await fetch(B + n); return await C.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('audio', n, e.message); return null; } };
    await Promise.all([...Object.keys(SFX).filter(k => !SYN[k]).map(async k => { this.b[k] = await get(k + '.mp3'); }), ...Object.entries(LOOPS).map(async ([k, [x, v]]) => { const b = await get(k + '.' + x); if (!b) return; const s = C.createBufferSource(); s.buffer = b; s.loop = true; const g = C.createGain(); g.gain.value = k === 'music' ? 0 : v; s.connect(g); g.connect(k === 'music' ? this.mf : this.master); const t = C.currentTime + .03; s.start(t); if (k === 'music') { this.t0 = t; this.dur = b.duration; } this.l[k] = { s, g }; })]); this.on = true; if (this.wantMusic) this.music(this.wantMusic); }
  music(v) { this.wantMusic = v; const m = this.l.music; if (m) m.g.gain.setTargetAtTime(v * LOOPS.music[1], this.ctx.currentTime, .25); }
  // 每個畫面呼叫一次：預先排好 0.15 秒內的鼓點。kit 是地圖名稱，比賽中一直加著那張地圖的打擊樂；lv 0 沒有、1 腳踏鈸、2 加拍手、3 狂飆全開；boss 時加低音鼓；dull 0..1 讓音樂變悶
  beat(lv, boss, kit, dull) {
    if (!this.on || !this.dur) return; const K = KITS[kit], C = this.ctx, now = C.currentTime; this.mf.frequency.setTargetAtTime(19000 * Math.pow(.035, dull), now, .12); this.dg.gain.setTargetAtTime(this.wantMusic >= 1 ? (lv || boss || K ? 1 : 0) : 0, now, .08); const H = BEAT / 2; let k = this.next; const at = k => { const L = BEATS * 2, n = Math.floor(k / L); return this.t0 + n * this.dur + (k - n * L) * H; };
    if (at(k) < now - .05) { k = Math.max(0, Math.floor((now - this.t0) / this.dur) * BEATS * 2 + Math.ceil(((now - this.t0) % this.dur) / H)); }
    for (; at(k) < now + .15; k++) { if (!lv && !boss && !K) continue; const t = at(k), e = k % 8, on = e % 2 === 0; const hit = (n, v) => { const s = C.createBufferSource(); s.buffer = this.b[n]; const g = C.createGain(); g.gain.value = SFX[n] * v; s.connect(g); g.connect(this.dg); s.start(Math.max(t, now)); if (this.log.length < 400) this.log.push([n, +(t - this.t0).toFixed(3)]); };
      if (K) for (const [i, n, v] of K[Math.floor(k / 8) % 4 === 3 ? 1 : 0]) if (i === e) hit(n, v);
      if (lv >= 1) hit('hat', on ? .7 : 1); if (lv >= 2 && (e === 2 || e === 6)) hit('clap', .8); if (lv >= 3) { if (on) hit('kick', 1); else hit('open', .9); } if (boss) { if (e === 0 || e === 3 || e === 6) hit('tom', e ? .75 : 1); } }
    this.next = k;
  }
  loop(k, vol, rate = 1) { const l = this.l[k]; if (!l) return; const t = this.ctx.currentTime; l.g.gain.setTargetAtTime(vol, t, .06); l.s.playbackRate.setTargetAtTime(rate, t, .06); }
  play(k, vol = 1, rate = 1) { const b = this.b[k]; if (!this.ctx || !b || !this.on && !SYN[k]) return; const s = this.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const g = this.ctx.createGain(); g.gain.value = (SFX[k] || .5) * vol; s.connect(g); g.connect(this.master); s.start(); }
  // 暫停時把引擎、風聲這類循環音收掉
  quiet() { if (!this.on) return; for (const k of ['wind', 'engine', 'boost_loop', 'grind', 'waterfall']) this.loop(k, 0); this.dg.gain.setTargetAtTime(0, this.ctx.currentTime, .05); }
  setMute(m) { this.mute = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : .85, this.ctx.currentTime, .03); }
}
