// 三張主題地圖的組裝：陸地 → 賽道 → 佈景。回傳的介面和 world.js 的 buildWorld 相同，主程式不用分辨是哪一張
import { Kit, V3, THREE, TH, landMat } from './kit.js';
import { TrackGrid, makeIsland } from '../islands.js'; import { buildTrack } from '../track.js'; import { themeTrackMaterials, SKIN_U } from '../trackskin.js';
import { volcano } from './volcano.js'; import { snow } from './snow.js'; import { night } from './night.js';
const WORLDS = { volcano, snow, night };
// 岸線距離圖要涵蓋的範圍：整條賽道外加一圈
export const boundsOf = main => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < main.n; i++) { const x = main.P[i * 3], z = main.P[i * 3 + 2]; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } return { x: (a + b) / 2, z: (c + d) / 2, h: Math.max(b - a, d - c) / 2 + 320 }; };
export function buildThemed(scene, main, level, ocean, q = 1) {
  const t0 = performance.now(), kit = new Kit(scene, main, level), grid = new TrackGrid(main), M = themeTrackMaterials(main, level), mat = landMat(), isles = [], W = WORLDS[TH.id];
  const island = (o, near = true) => { const i = makeIsland({ seed: isles.length + 1, near, ...o }, grid, mat); kit.G.add(i.mesh); ocean.addShore(i.contour); isles.push(i); return i; };
  // 地面高度：每座島第一次查詢時，把三角形由上往下投影成 1.6 m 的高度格，之後只要查表（用射線打十幾萬面太慢）
  const CELL = 1.6, field = i => { if (i.hf) return i.hf; const g = i.mesh.geometry, P = g.attributes.position.array, I = g.index.array; g.computeBoundingBox(); const bb = g.boundingBox, nx = Math.ceil((bb.max.x - bb.min.x) / CELL) + 2, nz = Math.ceil((bb.max.z - bb.min.z) / CELL) + 2, H = new Float32Array(nx * nz).fill(-99), x0 = bb.min.x, z0 = bb.min.z; for (let k = 0; k < I.length; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, ax = (P[a] - x0) / CELL, az = (P[a + 2] - z0) / CELL, bx = (P[b] - x0) / CELL, bz = (P[b + 2] - z0) / CELL, cx = (P[c] - x0) / CELL, cz = (P[c + 2] - z0) / CELL, D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(D) < 1e-9) continue; for (let z = Math.ceil(Math.min(az, bz, cz) - 1e-4), ze = Math.max(az, bz, cz) + 1e-4; z <= ze; z++) for (let x = Math.ceil(Math.min(ax, bx, cx) - 1e-4), xe = Math.max(ax, bx, cx) + 1e-4; x <= xe; x++) { const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / D, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / D; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; const y = u * P[a + 1] + v * P[b + 1] + (1 - u - v) * P[c + 1], q = z * nx + x; if (y > H[q]) H[q] = y; } } return i.hf = { H, nx, nz, x0, z0 }; };
  const extra = [], groundY = (x, z) => { let y = -9; for (const h of extra) y = Math.max(y, h(x, z)); for (const i of isles) { if (i.o.near === false) continue; const F = field(i), u = (x - F.x0) / CELL, v = (z - F.z0) / CELL, a = Math.floor(u), b = Math.floor(v); if (a < 0 || b < 0 || a >= F.nx - 1 || b >= F.nz - 1) continue; const q = b * F.nx + a, fu = u - a, fv = v - b, h00 = F.H[q], h10 = F.H[q + 1], h01 = F.H[q + F.nx], h11 = F.H[q + F.nx + 1]; if (Math.min(h00, h10, h01, h11) < -50) continue; y = Math.max(y, (h00 * (1 - fu) + h10 * fu) * (1 - fv) + (h01 * (1 - fu) + h11 * fu) * fv); } return y; };
  // 圓形岸線：讓柱狀物體的腳邊也有水花／熔岩亮邊
  const ring = (x, z, R) => { const c = []; for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832; c.push([x + Math.cos(a) * R, z + Math.sin(a) * R, Math.cos(a), Math.sin(a)]); } ocean.addShore(c); };
  const ctx = { kit, main, level, ocean, island, isles, grid, extra, groundY, ring, mat, M, mk: main.marks, en: main.ends, q };
  W.land(ctx); const tI = performance.now(); const T = ctx.T = buildTrack(main, scene, M, { open: level.open, ground: groundY }); const tT = performance.now();
  W.dress(ctx); const n = kit.flush(); kit.finish(); let parts = 0; kit.G.traverse(o => { if (o.isMesh) parts++; });
  console.info(`[world] ${TH.id} land ${(tI - t0) | 0}ms track ${(tT - tI) | 0}ms dress ${(performance.now() - tT) | 0}ms static ${n} meshes ${parts}`);
  return { G: kit.G, M, T, grid, isles, kit, update(t, dt, cam, game, fx) { SKIN_U.uT.value = t; kit.update(t, dt, cam, game, fx); }, groundY };
}
