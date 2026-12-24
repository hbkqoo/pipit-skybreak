// 階段總表：固定四個賽道位置。node tools/history.mjs NN_簡述
import { execFileSync } from 'child_process'; import { PY } from './browser.mjs'; const n = process.argv[2];
execFileSync('node', ['tools/shot.mjs', 'h', '[{"n":"1","s":205,"v":62,"t":26},{"n":"2","s":575,"v":62,"t":22},{"n":"3","s":1800,"v":62,"t":40},{"n":"4","s":3960,"v":62,"t":30}]', '1600x900'], { stdio: 'inherit' });
execFileSync(PY, ['tools/sheet.py', `shots/history/${n}.jpg`, '2', '960', 'shots/h_1.jpg', 'shots/h_2.jpg', 'shots/h_3.jpg', 'shots/h_4.jpg']);
