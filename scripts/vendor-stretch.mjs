// Extracts the Emscripten module factory from the official signalsmith-stretch
// npm release, so the WASM core can run in a Worker (the package only exposes an AudioWorklet).
// Usage: node scripts/vendor-stretch.mjs <path to SignalsmithStretch.mjs>
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(process.argv[2], 'utf8');
const start = src.indexOf('var SignalsmithStretch = (() => {');
const end = src.indexOf("if (typeof exports === 'object'", start);
if (start < 0 || end < 0) throw new Error('Unexpected package layout');
writeFileSync('vendor/signalsmith-stretch-core.js',
`/* Signalsmith Stretch 1.3.2 - Copyright (c) 2022 Geraint Luff / Signalsmith Audio Ltd. - MIT License
   Unmodified WASM module factory, extracted by scripts/vendor-stretch.mjs. */
${src.slice(start, end)}
export default SignalsmithStretch;
`);
