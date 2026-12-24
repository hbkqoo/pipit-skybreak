// 本機存檔：全部放在瀏覽器的 localStorage，鍵名一律以 pipit. 開頭。無痕模式或容量滿了就安靜略過，不影響遊玩
export const ls = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('pipit.' + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('pipit.' + k, JSON.stringify(v)); return true; } catch { return false; } }
};
export const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
