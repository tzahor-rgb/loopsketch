// Copies the Ableton Live Set writer from Pattern Cloner, where it is developed, into vendor/live-set/.
// To update: change COMMIT, run "node scripts/vendor-live-set.mjs", then "npm test".
import { mkdirSync, writeFileSync } from 'node:fs';

const COMMIT = 'df7172b1979df00809364d1eeb5e537b03f98148';
const files = ['LICENSE.txt', 'src/index.ts', 'src/set-template.ts', 'src/midi-track-template.ts'];
const texts = await Promise.all(files.map(async f => {
  const r = await fetch(`https://raw.githubusercontent.com/tzahor-rgb/pattern-cloner/${COMMIT}/packages/live-set/${f}`);
  if (!r.ok) throw new Error(`${f}: ${r.status}`);
  return r.text();
}));
mkdirSync('vendor/live-set/src', { recursive: true });
files.forEach((f, i) => writeFileSync(`vendor/live-set/${f}`, texts[i]));
