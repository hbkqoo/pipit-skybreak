import { buildMain } from './path.js'; import { RIVALS, simulate } from './rival.js';
onmessage = e => { const main = buildMain(e.data.map); for (const d of RIVALS) postMessage(simulate(main, d, e.data.easy)); postMessage(null); };
