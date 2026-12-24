// 角色資料：數值、能力、配色。純資料、不依賴 three，node 測試也能用；外觀在 heroview.js
// tune 只寫和 TUNE 不同的欄位；keep = 受擊後保留的速度比例；mass = 和對手碰撞時的份量
export const HEROES = [
  {
    id: 'pipit', name: 'PIPIT', zh: '皮皮', kind: '飛行員機器鳥', mass: 1, keep: .42, tune: {},
    bars: { 極速: 3, 加速: 3, 轉向: 3, 跳躍: 3 },
    ab: { id: 'flap', name: '振翅', cd: .6, desc: '拍翅再升高一次，消耗一格多能量，失足時最好用' },
    pal: { OR: [.86, .125, .035], CR: [.86, .80, .69], TL: [.01, .36, .36] }, glow: [.04, 1.05, 1.0]
  },
  {
    id: 'bront', name: 'BRONT', zh: '布朗特', kind: '獨角仙重機', mass: 1.7, keep: .60,
    tune: { vMax: 56.5, vBoost: 89, acc: .78, turn: .88, jump: 14.6 },
    bars: { 極速: 5, 加速: 1, 轉向: 2, 跳躍: 2 },
    ab: { id: 'ram', name: '裝甲衝撞', cd: 9, dur: 3, desc: '3 秒內撞碎水雷、貨箱和對手，完全不減速' },
    pal: { OR: [.70, .30, .02], CR: [.075, .085, .13], TL: [.42, .035, .03] }, glow: [2.2, .75, .10]
  },
  {
    id: 'manti', name: 'MANTI', zh: '曼蒂', kind: '魟魚滑翔機', mass: .7, keep: .32,
    tune: { vMax: 53, vBoost: 85, acc: 1.05, turn: 1.02, jump: 17, gDown: 39 },
    bars: { 極速: 3, 加速: 3, 轉向: 3, 跳躍: 5 },
    ab: { id: 'glide', name: '滑翔', cd: 6, desc: '空中按住跳躍鍵滑翔，間歇泉會把她抬高；按能力鍵可原地騰空' },
    pal: { OR: [.95, .30, .36], CR: [.80, .88, .93], TL: [.03, .13, .52] }, glow: [.25, .80, 2.4]
  },
  {
    id: 'tregg', name: 'TREGG', zh: '崔格', kind: '變色龍攀爬機', mass: 1, keep: .42,
    tune: { vMax: 53.5, vBoost: 85.5, acc: 1.05, turn: 1.08, jump: 15.5 },
    bars: { 極速: 3, 加速: 3, 轉向: 4, 跳躍: 3 },
    ab: { id: 'hook', name: '舌鉤', cd: 3.5, range: 78, desc: '伸舌頭鉤住遠處的巡邏機、彈簧、滑軌或風羽，把自己甩過去' },
    pal: { OR: [.98, .46, .03], CR: [.24, .56, .09], TL: [.40, .05, .38] }, glow: [1.0, 1.9, .15]
  },
  {
    id: 'tock', name: 'TOCK', zh: '塔克', kind: '時鐘貓頭鷹', mass: .9, keep: .45,
    tune: { vMax: 53.5, vBoost: 85, acc: 1.02, turn: 1.28, jump: 15 },
    bars: { 極速: 3, 加速: 3, 轉向: 5, 跳躍: 2 },
    ab: { id: 'slow', name: '時間變慢', cd: 10, dur: 3, desc: '3 秒內水雷、頭目和對手變慢，自己照常，還會回充能量' },
    pal: { OR: [.72, .47, .13], CR: [.19, .085, .045], TL: [.05, .20, .17] }, glow: [2.1, 1.35, .35]
  },
  {
    id: 'nixi', name: 'NIXI', zh: '尼克絲', kind: '霓虹狐狸', mass: .8, keep: .42,
    tune: { vMax: 52, vBoost: 84, acc: 1.5, turn: 1.14, jump: 15.8 },
    bars: { 極速: 2, 加速: 5, 轉向: 4, 跳躍: 3 },
    ab: { id: 'blink', name: '閃現', cd: 4.5, dist: 25, desc: '向前瞬移 25 公尺，直接穿過障礙，沿路的齒輪照收' },
    pal: { OR: [.95, .04, .42], CR: [.085, .075, .19], TL: [.02, .55, .75] }, glow: [2.3, .18, 1.5]
  }];
export const heroById = id => HEROES.find(h => h.id === id) || HEROES[0];

// 風羽獎勵：每找到一根解鎖一套塗裝，所有角色都能用
export const PAINTS = [
  { id: 'base', name: '原色', need: 0, pal: null },
  { id: 'night', name: '夜航', need: 1, pal: { OR: [.05, .34, .82], CR: [.045, .06, .12], TL: [.55, .75, .90] } },
  { id: 'sakura', name: '櫻花', need: 2, pal: { OR: [.92, .22, .40], CR: [.93, .80, .82], TL: [.40, .10, .24] } },
  { id: 'lava', name: '熔岩', need: 3, pal: { OR: [1.0, .22, .01], CR: [.05, .04, .04], TL: [.75, .06, .01] } },
  { id: 'jade', name: '翡翠', need: 4, pal: { OR: [.86, .62, .16], CR: [.05, .34, .20], TL: [.75, .72, .55] } },
  { id: 'gold', name: '黃金', need: 5, pal: { OR: [.28, .03, .03], CR: [.86, .56, .10], TL: [.10, .06, .03] } },
  { id: 'frost', name: '冰晶', need: 8, pal: { OR: [.12, .62, .88], CR: [.86, .95, 1], TL: [.22, .30, .75] } },
  { id: 'boba', name: '珍奶', need: 12, pal: { OR: [.36, .15, .06], CR: [.90, .72, .50], TL: [.10, .05, .03] } },
  { id: 'bone', name: '龍骨', need: 16, pal: { OR: [.55, .06, .05], CR: [.93, .86, .68], TL: [.12, .08, .10] } },
  { id: 'neon', name: '霓虹', need: 20, pal: { OR: [1, .05, .45], CR: [.05, .035, .14], TL: [.05, .85, 1] } }];
