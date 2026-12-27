// Clicks through the built app in a phone-sized Chromium. Run "npm run build" first, then "node checks/run.mjs [name ...]".
// Needs Playwright, which is not a dependency of the app: "npm i --no-save playwright && npx playwright install chromium".
// Every line of a check starts with "ok" or "BAD". Pictures and results land in checks/out. This is Chromium, so it proves nothing about Safari.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, symlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)), served = `${here}out/srv/loopsketch`;
mkdirSync(`${here}out/srv`, { recursive: true });
if (!existsSync(served)) symlinkSync(fileURLToPath(new URL('../dist', import.meta.url)), served);
const names = process.argv.slice(2), all = (names.length ? names.map(n => `${n}.cjs`) : readdirSync(here).filter(f => f.endsWith('.cjs'))).sort();
let failed = 0;
const one = file => new Promise(done => {
  let out = '';
  const p = spawn(process.execPath, [here + file], { timeout: 120000 });
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('close', code => {
    const bad = out.split('\n').filter(l => /^(BAD|ERR|FAIL)/.test(l)), fine = (out.match(/^ok/gm) ?? []).length;
    if (code || bad.length) failed++;
    console.log(`${code || bad.length ? 'BAD' : 'ok '} ${file.replace('.cjs', '')}: ${fine} ok${bad.length ? `\n  ${bad.join('\n  ')}` : ''}${code ? `\n  ended with ${code}\n${out.slice(-600)}` : ''}`);
    done();
  });
});
await Promise.all(Array.from({ length: 5 }, async () => { for (let f; (f = all.shift());) await one(f); }));
process.exit(failed ? 1 : 0);
