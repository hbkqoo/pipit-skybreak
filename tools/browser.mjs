// 共用的無頭瀏覽器啟動：Linux 用 EGL，Windows 用 D3D11 並指定獨立顯卡（預設會落到內顯，只剩個位數 fps）。可用環境變數 CHROME 指定執行檔。一律 headless，用完由呼叫端關閉。
import { chromium } from 'playwright-core'; import fs from 'fs'; import path from 'path'; import os from 'os';
const win = process.platform === 'win32';
function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const root = win ? path.join(process.env.LOCALAPPDATA, 'ms-playwright') : path.join(os.homedir(), '.cache', 'ms-playwright');
  const dirs = fs.existsSync(root) ? fs.readdirSync(root).filter(d => /^chromium-[0-9]+$/.test(d)).sort((a, b) => +b.split('-')[1] - +a.split('-')[1]) : [];
  for (const d of dirs) for (const sub of win ? ['chrome-win64', 'chrome-win'] : ['chrome-linux64', 'chrome-linux']) { const f = path.join(root, d, sub, win ? 'chrome.exe' : 'chrome'); if (fs.existsSync(f)) return f; }
  if (win) { const f = path.join(process.env.ProgramFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'); if (fs.existsSync(f)) return f; }
  throw new Error('找不到 Chromium，請用環境變數 CHROME 指定執行檔');
}
export const launch = (extra = []) => chromium.launch({ executablePath: findChrome(), headless: true, args: [...(win ? ['--use-angle=d3d11', '--force_high_performance_gpu'] : ['--use-angle=gl-egl']), '--ignore-gpu-blocklist', '--enable-gpu', '--autoplay-policy=no-user-gesture-required', ...extra] });
export const PY = win ? 'python' : 'python3'; // 拼對照圖用（tools/sheet.py，需要 Pillow）
export const PORT = process.env.PORT || 5188;
