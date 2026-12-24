import { buildMain } from './path.js'; import { RIVALS, simulate } from './rival.js';
const main = buildMain(); onmessage = e => { for (const d of RIVALS) postMessage(simulate(main, d, e.data.easy)); postMessage(null); };
