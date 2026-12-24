# 素材來源與授權

全部素材皆為 **CC0 1.0（公眾領域）**。沒有下載任何 3D 模型，所有幾何都由程式產生；天空與雲是即時光線步進，不是照片。

## 貼圖（public/tex，約 31 MB）

由 `tools/prep_textures.py` 縮放並打包：`*_c` 顏色、`*_n` 法線（GL）、`*_m`（R=AO、G=Roughness、B=Metalness）。

| 遊戲內檔名 | 原素材 | 來源 | 用途 |
|---|---|---|---|
| paint | PaintedMetal012 | https://ambientcg.com/view?id=PaintedMetal012 | 賽道側樑、護欄、橋墩、迴圈桁架與支腿、斷橋殘端、倒塔白漆 |
| rustpaint | PaintedMetal013 | https://ambientcg.com/view?id=PaintedMetal013 | 剝落鏽漆、主角鏽斑 |
| scratch | PaintedMetal004 | https://ambientcg.com/view?id=PaintedMetal004 | 主角掉漆與刮痕、金屬細節 |
| cliff | Rock030 | https://ambientcg.com/view?id=Rock030 | 崖壁 |
| strata | Rock051 | https://ambientcg.com/view?id=Rock051 | 崖壁岩層 |
| mossrock | Rock063 | https://ambientcg.com/view?id=Rock063 | 崖壁苔蘚 |
| moss | Moss002 | https://ambientcg.com/view?id=Moss002 | 路緣與金屬上的苔 |
| grass | Grass005 | https://ambientcg.com/view?id=Grass005 | 島頂草地 |
| ground | Ground037 | https://ambientcg.com/view?id=Ground037 | 島頂土面 |
| rubber | Rubber004 | https://ambientcg.com/view?id=Rubber004 | 履帶 |
| fabric | Fabric045 | https://ambientcg.com/view?id=Fabric045 | 圍巾 |
| rust | Rust004 | https://ambientcg.com/view?id=Rust004 | 鏽蝕結構、斷口鋼筋、路面補強鋼板的鏽斑 |
| asphalt | asphalt_02 | https://polyhaven.com/a/asphalt_02 | 路面 |
| concrete | concrete_floor_worn_001 | https://polyhaven.com/a/concrete_floor_worn_001 | 路面磨損 |
| plate | metal_plate_02 | https://polyhaven.com/a/metal_plate_02 | 貨箱 |
| foliage.webp | LeafSet014、LeafSet017、LeafSet023、LeafSet024、LeafSet029、Foliage001、FlowerSet001 | https://ambientcg.com/view?id=LeafSet014 （其餘把 id 換成該名稱） | 預先合成的葉叢、垂藤、草叢 atlas；紫藤花穗由程式繪製 |

授權頁：https://docs.ambientcg.com/license/ 、https://polyhaven.com/license

## 音效（public/audio，約 4 MB）

All files live in `public/audio/`. Every source below is **CC0 1.0 (public domain dedication)**, checked on its source page on 2026-12-23. Every file in this table comes from a recording; several are layered or re-pitched. The sounds that are synthesised in code are listed after the table. Freesound sources are the public high-quality MP3 previews, not the original uploads.

Loops are Ogg Vorbis, 44.1 kHz stereo, about -20 LUFS (music about -16). One-shots are MP3 160 kbps, peak about -3 dBFS, trimmed to start within 1 ms.

| File | Original title | Author | Source page | Licence | Processing |
|---|---|---|---|---|---|
| `music.ogg` | Sky Blue Street (165 BPM version) | MintoDog | https://opengameart.org/content/sky-blue-street | CC0 | Gain to -16 LUFS, light soft limit; original loop length kept (116.36 s) |
| `ocean.ogg` | Ocean Waves | derjuli | https://freesound.org/s/693388/ | CC0 | 33.5 s section, high-pass, levelled, 3 s loop crossfade |
| `wind.ogg` | WIND_loop | kevinklang | https://freesound.org/s/841982/ | CC0 | 9.5 s section, high-pass, levelled, 1.5 s loop crossfade |
| `engine.ogg` | Electric Train Motor Idle - Loop (Queensland Rail InterCity Express) | JotrainG | https://freesound.org/s/700034/ | CC0 | Layered with the next row, phase-matched loop crossfade |
| | Rotating tank turret planetary electric motor | lorefold | https://freesound.org/s/607311/ | CC0 | Lower-level layer of `engine.ogg` |
| `boost_loop.ogg` | Rocket Boost Engine Loop | qubodup | https://freesound.org/s/146770/ | CC0 | Layered with Kenney `thrusterFire_000`, loop crossfade |
| | Sci-Fi Sounds (`thrusterFire_000`) | Kenney | https://opengameart.org/content/sci-fi-sounds | CC0 | Bright layer of `boost_loop.ogg` |
| `grind.ogg` | Angle grinder - Fein 230mm - Grind 4 times | ldezem | https://freesound.org/s/386096/ | CC0 | Four grinding passages joined, band-limited, levelled, loop crossfade |
| `waterfall.ogg` | Waterfall 01 (loop) | VKProduktion | https://freesound.org/s/215712/ | CC0 | 14 s section, 1.5 s loop crossfade |
| `gulls.mp3` | seagull 2 fx | Snapper4298 | https://freesound.org/s/166710/ | CC0 | Trimmed to 7 s, high-pass, fade out |
| `cog.mp3` | Interface Sounds (`confirmation_002`) | Kenney | https://opengameart.org/content/interface-sounds | CC0 | Trim, fade, normalise |
| `jump.mp3` | 512 Sound Effects (`sfx_movement_jump8`) | SubspaceAudio (Juhani Junkala) | https://opengameart.org/content/512-sound-effects-8-bit-style | CC0 | Low-pass, layered with the next row |
| | Whoosh / Dash | Kastenfrosch | https://freesound.org/s/521999/ | CC0 | Quiet layer of `jump.mp3` |
| `dash.mp3` | quick woosh | florianreichelt | https://freesound.org/s/683101/ | CC0 | Pitched to 0.8x, layered with the next row |
| | 100 CC0 SFX #2 (`sfx100v2_air_03`) | rubberduck | https://opengameart.org/content/100-cc0-sfx-2 | CC0 | Air layer of `dash.mp3` |
| `boost.mp3` | Sci-Fi Sounds (`thrusterFire_003`, `explosionCrunch_001`, `forceField_001`) | Kenney | https://opengameart.org/content/sci-fi-sounds | CC0 | Three layers with decay envelopes |
| `land.mp3` | Sci-Fi Sounds (`impactMetal_000`) | Kenney | https://opengameart.org/content/sci-fi-sounds | CC0 | Layered with low-passed `metal_hit_04` from the next row |
| | 100 CC0 metal and wood SFX (`metal_hit_04`) | rubberduck | https://opengameart.org/content/100-cc0-metal-and-wood-sfx | CC0 | Quiet layer of `land.mp3` |
| `hit.mp3` | 100 CC0 metal and wood SFX (`metal_slam_01`, `metal_falling_02`) | rubberduck | https://opengameart.org/content/100-cc0-metal-and-wood-sfx | CC0 | Layered with Kenney `impactMetal_003` (Sci-Fi Sounds, page above) |
| `smash.mp3` | 100 CC0 metal and wood SFX (`wood_breaking_01`, `metal_falling_01`) | rubberduck | https://opengameart.org/content/100-cc0-metal-and-wood-sfx | CC0 | Layered with Kenney `explosionCrunch_000` (Sci-Fi Sounds, page above) |
| `spring.mp3` | boing-oing-oing-oing | juicyarmstrong | https://freesound.org/s/505692/ | CC0 | Trimmed, pitched to 1.35x, fade out |
| `pad.mp3` | Sci-Fi Sounds (`forceField_002`, `laserLarge_000`) | Kenney | https://opengameart.org/content/sci-fi-sounds | CC0 | Pitched up 1.7x and 1.2x, layered |
| `splash.mp3` | Big Water Splash | qubodup | https://freesound.org/s/442773/ | CC0 | Trim, fade, normalise |
| `checkpoint.mp3` | 85 Short music jingles (`jingles_STEEL10`) | Kenney | https://opengameart.org/content/85-short-music-jingles | CC0 | Trim, fade, normalise |
| `finish.mp3` | Win Jingle | Qvantor | https://freesound.org/s/878610/ | CC0 | Trim, fade, normalise |
| `lock.mp3` | Interface Sounds (`maximize_007`) | Kenney | https://opengameart.org/content/interface-sounds | CC0 | Trim, normalise |
| `count.mp3` | Race Countdown | ElevatorFan2020 | https://freesound.org/s/881249/ | CC0 | "Go" tone cut to 0.2 s, pitched to 1.263x (D5) |
| `go.mp3` | Race Countdown | ElevatorFan2020 | https://freesound.org/s/881249/ | CC0 | "Go" tone pitched to 2.526x (D6, an octave above `count.mp3`) |
| `chirp.mp3` | Happy Robot Chirps | Qvantor | https://freesound.org/s/883514/ | CC0 | First two chirps, pitched to 1.15x |
| `chirp_hurt.mp3` | Sad Robot Beeps | Qvantor | https://freesound.org/s/883515/ | CC0 | Trimmed, pitched to 1.8x |

沒有專屬音檔、借用上表檔案變調播放的場合：特技與連鎖（`cog`、`dash`）、狂飆（`boost`、`chirp`）、海上的間歇泉（`splash`）、鐵塔倒下（`smash`，加上合成的 `slam`）、振翅與滑翔騰空（`spring` 變調）、超級噴射（`boost`，加上合成的 `ram`）。

**用算式合成的音效**（`src/audio.js` 的 `SYN`，開場時在瀏覽器裡算出來，沒有音檔、沒有外部來源）：擦撞、滑軌電弧、噴發格柵、四種角色能力（裝甲衝撞、時間變慢、舌鉤、閃現）、捷徑環、頭目咆哮與砸地、能量不足、選單、六種骰子道具與追蹤警示、熔岩彈墜落，以及連鎖鼓組和各地圖的打擊樂。

## 圖片（public/ui、public/og.jpg）

- `heroes.webp`（選角頭像）、`map-*.webp`（地圖照片）：遊戲自己的畫面，由 `tools/portraits.mjs`、`tools/mappics.mjs` 拍出來。改了外觀就重跑。
- 手把按鍵、骰子道具等圖示是手寫的 SVG，在 `src/pad.js` 與 `src/icons.js`，沒有使用任何廠商或其他遊戲的圖檔。

## 改寫自第三方的程式碼

three.js 的 MIT 授權全文見 [docs/THREE-LICENSE.txt](docs/THREE-LICENSE.txt)。

| 檔案 | 來源 | 授權 | 改動 |
|---|---|---|---|
| `src/SunLight3.js`、`src/SunLightShadow3.js` | three.js r188 `examples/jsm/lights/SunLight.js` 等，https://github.com/mrdoob/three.js | MIT | 改為三層 cascade |

第 5 輪以後新增的外觀（箭頭板、花朵、五個角色、三張新地圖的景物、頭目、骰子道具）全部由程式產生，沒有新增貼圖或模型檔。素材總量約 35 MB（上限 150 MB）。
