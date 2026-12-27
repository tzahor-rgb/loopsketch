// The splash, an app that does not start, the rescue page and the help, also without a connection.
const { chromium, devices } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const S = __dirname + '/out', APP = 'loopsketch', PORT = 8191, T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
let down = false;
const srv = http.createServer((q, r) => { let f = path.join(S, 'srv', q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; if (down || !fs.existsSync(f)) { r.writeHead(down ? 503 : 404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'text/plain', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); }).listen(PORT);
const url = `http://localhost:${PORT}/${APP}/`, ok = (n, v, x = '') => console.log(v ? 'ok ' : 'BAD', n, x);
(async () => {
  const b = await chromium.launch(), fresh = async more => { const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, ...more }), p = await c.newPage(); p.setDefaultTimeout(8000); await p.addInitScript(() => { navigator.canShare = () => true; navigator.share = async d => { window.active = navigator.userActivation.isActive; window.got = d.files[0]; }; }); return { c, p }; };
  const file = async p => { await p.waitForFunction(() => window.got); const f = await p.evaluate(async () => { const x = new Uint8Array(await window.got.arrayBuffer()); let s = ''; for (let i = 0; i < x.length; i += 8192) s += String.fromCharCode(...x.subarray(i, i + 8192)); const r = { name: window.got.name, b: btoa(s), active: window.active }; window.got = null; return r; }); return { name: f.name, active: f.active, buffer: Buffer.from(f.b, 'base64') }; };
  const { c, p } = await fresh();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(url); await p.waitForSelector('#splash:not(.failed)');
  ok('splash', /Sketcher 27\s+v\d+\.\d+\.\d+/.test(await p.innerText('#splash')), await p.innerText('#splash')); await p.screenshot({ path: S + '/start-1.png' });
  await p.waitForSelector('#splash', { state: 'detached' }); ok('goes away', !await p.evaluate(() => document.documentElement.classList.contains('starting')));
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await p.waitForFunction(() => document.body.innerText.includes('Demo chords'));
  const wav = Buffer.alloc(44 + 96000 * 2); wav.write('RIFF', 0); wav.writeUInt32LE(36 + 192000, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(48000, 24); wav.writeUInt32LE(96000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(192000, 40); for (let i = 0; i < 96000; i++) wav.writeInt16LE(Math.round(9000 * Math.sin(i / 20) * Math.exp(-(i % 24000) / 4000)), 44 + i * 2);
  await p.setInputFiles('#files', { name: 'Beat_120bpm.wav', mimeType: 'audio/wav', buffer: wav }); await p.waitForFunction(() => document.querySelector('#list').textContent.includes('Beat')); await p.waitForTimeout(500);
  // The app is broken, the owner's work is still there.
  const c2 = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, serviceWorkers: 'block' }), q = await c2.newPage();
  await q.route('**/assets/index-*.js', r => r.fulfill({ status: 404 })); await q.goto(url); await q.waitForSelector('#splash.failed');
  ok('says that it did not start', /did not start/.test(await q.innerText('#splash'))); await q.screenshot({ path: S + '/start-2.png' });
  await q.click('#splash a[href*=rescue]'); await q.waitForSelector('#copy:not(:disabled)'); ok('the reason is in the report', /not loaded: .*index-/.test(await q.innerText('#report')));
  ok('nothing there, nothing made', /no work/.test(await q.innerText('#work-say')) && await q.evaluate(async () => !(await indexedDB.databases()).some(d => d.name === 'loopsketch')), await q.innerText('#work-say')); await c2.close();
  const c3 = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, serviceWorkers: 'block' }), t = await c3.newPage();
  await t.route('**/assets/index-*.js', r => r.fulfill({ contentType: 'text/javascript', body: 'null.x' })); await t.goto(url); await t.waitForSelector('#splash.failed'); ok('also when the code throws', true); await c3.close();
  // Rescue
  await p.goto(url + 'rescue.html'); await p.waitForSelector('#copy:not(:disabled)'); const report = await p.innerText('#report'); await p.screenshot({ path: S + '/start-3.png', fullPage: true });
  ok('report', !/MISSING|FAILED|SILENT|Not there/.test(report) && /Last errors of the app: none/.test(report), '\n' + report.replace(/^/gm, '    '));
  const rows = p.locator('#work button'); ok('one project, and the loop in no project', await rows.count() === 2, (await rows.allInnerTexts()).join(' | '));
  const files = []; for (let i = 0; i < 2; i++) { await rows.nth(i).click(); await rows.nth(i).filter({ hasText: 'Share:' }).waitFor(); await rows.nth(i).click(); files.push(await file(p)); }
  const n = (await fresh()).p; await n.goto(url); await n.waitForFunction(() => document.body.innerText.includes('Demo chords'));
  for (const f of files) { await n.evaluate(() => { document.querySelector('#message').textContent = ''; }); await n.setInputFiles('dialog input[type=file][accept*=zip]', { name: f.name, mimeType: 'application/zip', buffer: f.buffer }); await n.waitForFunction(() => /Restored|Could not/.test(document.querySelector('#message').textContent)); const m = await n.textContent('#message'); ok('the app restores it', /^Restored/.test(m), f.name + ': ' + m); }
  ok('with its loop', await n.evaluate(() => document.querySelector('#list').textContent.includes('Beat')));
  await p.click('#again'); await p.waitForURL(/\/\?fresh=/); await p.waitForSelector('#splash', { state: 'detached' }); ok('new copy, work still there', await p.evaluate(() => new Promise(ok => { const r = indexedDB.open('loopsketch'); r.onsuccess = () => { const q = r.result.transaction('samples').objectStore('samples').count(); q.onsuccess = () => { r.result.close(); ok(q.result === 3); }; }; }))); await p.waitForFunction(() => navigator.serviceWorker.controller);
  await p.waitForFunction(async () => (await caches.keys()).length === 1 && !!(await caches.match('./help.html')));
  down = true;
  for (const page of ['help.html', 'rescue.html', '']) { await p.goto(url + page); const title = await p.title(); ok(`site is gone: ${page || 'app'}`, page === 'help.html' ? /עזרה/.test(title) : page ? /rescue/.test(title) : /^Sketcher 27$/.test(title), title); }
  await p.goto(url + 'help.html'); await p.screenshot({ path: S + '/start-4.png' }); ok('help is not wider than the phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.goto(url + 'rescue.html'); await p.click('#again'); await p.waitForFunction(() => /Not done/.test(document.querySelector('#again-say').textContent)); ok('keeps the copy when the site is gone', await p.evaluate(async () => (await caches.keys()).length === 1));
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL', e.message.slice(0, 500)); process.exit(1); });
