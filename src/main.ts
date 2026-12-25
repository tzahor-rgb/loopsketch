import './style.css';
import { analyzer, decode, SAMPLE_RATE } from './engine/audio';
import { SessionPlayer } from './engine/session';
import { bpmOf, clampBpm, MAX_BPM, MIN_BPM, TapTempo } from './lib/bars';
import { demoChords, demoDrums } from './lib/demo';
import { keyName, sameKey, type Key } from './lib/keys';
import { clampShift, freshPitch, MAX_SHIFT, pitchState, toggleLock, type Pitch } from './lib/keysync';
import { fitLoop } from './lib/loop';
import { protect, store, type Sample } from './store';
import { $, escape, fmt } from './ui/dom';
import { Editor } from './ui/editor';
import { KeySheet } from './ui/keysheet';

declare const __APP_VERSION__: string;

const TRACKS = 2;
const MAX_SECONDS = 90;

interface Track { sample: Sample; source: Float32Array[]; volume: number; muted: boolean; pitch: Pitch }

const player = new SessionPlayer(TRACKS);
const tap = new TapTempo();
const tracks: (Track | null)[] = Array(TRACKS).fill(null);
let library: Sample[] = [];
let projectKey: Key | null = null;
/** Loop the project key was taken from; its key edits carry over. */
let keyFrom: string | null = null;
let isProtected = false;
let view: 'tracks' | 'library' = 'tracks';
/** Track waiting for a loop to be picked in the library. */
let picking: number | null = null;
let importing = '';

/* ---------- Layout ---------- */

$('#app').innerHTML = `
  <header>
    <div class="tempo">
      <button id="down" aria-label="Slower">−</button>
      <label><input id="bpm" inputmode="decimal" autocomplete="off" aria-label="Project BPM"><span>BPM</span></label>
      <button id="up" aria-label="Faster">+</button>
      <button id="tap">Tap</button>
    </div>
    <input id="slider" type="range" min="${MIN_BPM}" max="${MAX_BPM}" step="1" aria-label="Project tempo">
    <div class="seg wide tabs"><button id="key"></button><button data-view="tracks">Tracks</button><button data-view="library">Loops</button></div>
  </header>
  <main>
    <p id="message" role="status"></p>
    <div id="tracks">${Array.from({ length: TRACKS }, (_, i) => `
      <section class="track" data-t="${i}">
        <strong class="name"></strong>
        <p class="info"></p>
        <div class="pitch">
          <div class="row"><button class="lock"></button><p class="key-line"></p></div>
          <div class="shift"><button data-s="-12">−12</button><button data-s="-1" aria-label="Down one semitone">−</button><output></output><button data-s="1" aria-label="Up one semitone">+</button><button data-s="12">+12</button><button class="reset">Reset</button></div>
          <button class="last"></button>
        </div>
        <div class="row vol-row"><button class="mute">Mute</button><input class="vol" type="range" min="0" max="1" step="0.01" aria-label="Volume"></div>
        <div class="seg wide"><button class="edit">Edit loop</button><button class="pick"></button></div>
      </section>`).join('')}
    </div>
    <div id="library">
      <button id="import">Import loops</button>
      <p id="picking"></p>
      <div id="list"></div>
      <p id="storage"></p>
    </div>
    <footer>Stage 3 test · v${__APP_VERSION__}</footer>
    <input id="files" type="file" multiple accept="audio/*,.wav,.wave,.aif,.aiff,.aifc,.mp3" hidden>
  </main>
  <nav>
    <button id="click">Click</button>
    <button id="play">Play</button>
    <div id="pos"><b>1</b><span class="beats"><i></i><i></i><i></i><i></i></span></div>
  </nav>`;

const el = {
  bpm: $<HTMLInputElement>('#bpm'), slider: $<HTMLInputElement>('#slider'), files: $<HTMLInputElement>('#files'),
  play: $('#play'), click: $('#click'), message: $('#message'), list: $('#list'),
  bar: $('#pos b'), beats: [...document.querySelectorAll<HTMLElement>('.beats i')],
};
const cards = [...document.querySelectorAll<HTMLElement>('.track')];
const say = (text: string) => { el.message.textContent = text; };

const fitOf = (s: Sample) => fitLoop(s.auto, s.manual, s.frames, SAMPLE_RATE);
const typeOf = (s: Sample) => s.manual.type ?? s.auto.type;
const keyOf = (s: Sample) => (s.manual.key !== undefined ? s.manual.key : s.auto.key);
const loopKey = (s: Sample) => ({ key: keyOf(s), level: s.manual.key !== undefined ? 'high' as const : s.auto.keyLevel, type: typeOf(s) });
const pitchOf = (t: Track) => pitchState(t.pitch, loopKey(t.sample), projectKey);
const bpmDoubt = (s: Sample) => !s.manual.bpm && !s.manual.bars && s.auto.bpmLevel !== 'high';
const keyDoubt = (s: Sample) => typeOf(s) === 'tonal' && s.manual.key === undefined && s.auto.keyLevel !== 'high';

/** "128 BPM? · 4 bars · A minor?" - question marks show what is worth checking. */
function summary(s: Sample) {
  const f = fitOf(s), key = keyOf(s);
  const keyText = key ? keyName(key) + (keyDoubt(s) ? '?' : '') : typeOf(s) === 'drums' ? 'Drums' : 'Key unknown';
  return `${fmt(f.bpm)} BPM${bpmDoubt(s) ? '?' : ''} · ${f.bars} ${f.bars === 1 ? 'bar' : 'bars'} · ${keyText}`;
}

const LOCK = (closed: boolean) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="${closed ? 'M8 11V8a4 4 0 0 1 8 0v3' : 'M8 11V7a4 4 0 0 1 7.6-1.7'}"/></svg>`;
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

function drawPitch(card: HTMLElement, t: Track) {
  const p = pitchOf(t), key = keyOf(t.sample);
  const lock = $('.lock', card);
  lock.innerHTML = LOCK(p.locked);
  lock.classList.toggle('on', p.locked);
  lock.setAttribute('aria-label', p.locked ? 'Unlock from project key' : 'Lock to project key');
  const line = $('.key-line', card);
  const flag = p.locked && (p.reason === 'unknown-key' || p.reason === 'unsure-key');
  line.classList.toggle('warn', flag);
  const moved = key ? (p.shift ? `${keyName(key)} → ${keyName(p.result)}` : keyName(key)) : typeOf(t.sample) === 'drums' ? 'No key' : 'Key unknown';
  line.innerHTML = p.reason === 'unknown-key' ? 'Key unknown, not transposed. Set it in Edit loop.'
    : p.reason === 'unsure-key' ? `${escape(keyName(key))}? Not sure, so not transposed. Confirm it in Edit loop.`
      : p.reason === 'no-project-key' ? `${escape(moved)}<br>Choose a project key to transpose`
        : `${escape(moved)}<br>${p.shift ? `${signed(p.shift)} ${Math.abs(p.shift) === 1 ? 'semitone' : 'semitones'}` : 'Original pitch'}${p.locked ? ', follows project' : ', manual'}`;
  $('.shift', card).hidden = p.locked;
  $('.shift output', card).textContent = signed(p.shift);
  card.querySelectorAll<HTMLButtonElement>('[data-s]').forEach(b => { b.disabled = Math.abs(p.shift + Number(b.dataset.s)) > MAX_SHIFT; });
  ($('.reset', card) as HTMLButtonElement).disabled = p.shift === 0;
  const last = $('.last', card);
  last.hidden = p.locked || t.pitch.last === null || t.pitch.last === p.shift;
  last.textContent = `Use last manual shift (${signed(t.pitch.last ?? 0)})`;
}

function draw() {
  $('#key').textContent = projectKey ? keyName(projectKey) : 'Set key';
  if (document.activeElement !== el.bpm) el.bpm.value = fmt(player.bpm);
  el.slider.value = String(player.bpm);
  el.click.classList.toggle('on', player.click);
  document.querySelectorAll<HTMLElement>('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  $('#tracks').hidden = view !== 'tracks';
  $('#library').hidden = view !== 'library';
  cards.forEach((card, i) => {
    const t = tracks[i];
    card.classList.toggle('empty', !t);
    $('.name', card).textContent = t?.sample.name ?? `Track ${i + 1}`;
    $('.pick', card).textContent = t ? 'Replace' : 'Choose loop';
    const info = $('.info', card);
    if (!t) { info.textContent = 'Empty'; return; }
    const f = fitOf(t.sample);
    const change = Math.round((player.bpm / bpmOf(f.frames, f.bars, SAMPLE_RATE) - 1) * 100);
    info.textContent = player.rendering[i] ? 'Rendering…'
      : `${summary(t.sample)} · ${change === 0 ? 'original speed' : change > 0 ? `${change}% faster` : `${-change}% slower`}`;
    drawPitch(card, t);
    $('.mute', card).classList.toggle('on', t.muted);
    $<HTMLInputElement>('.vol', card).value = String(t.volume);
  });
}

function drawLibrary() {
  $('#import').textContent = importing || 'Import loops';
  ($('#import') as HTMLButtonElement).disabled = !!importing;
  $('#picking').textContent = picking === null ? '' : `Choose a loop for track ${picking + 1}`;
  el.list.innerHTML = library.map(s => {
    const on = tracks.flatMap((t, i) => (t?.sample.id === s.id ? [`Track ${i + 1}`] : []));
    return `<button class="loop" data-id="${s.id}"><b>${escape(s.name)}</b>
      <span class="${bpmDoubt(s) || keyDoubt(s) ? 'warn' : ''}">${escape(summary(s))}</span>${on.length ? `<small>${on.join(', ')}</small>` : ''}</button>`;
  }).join('') || '<p class="blank">No loops yet. Import WAV, AIFF or MP3 files from the Files app.</p>';
  const mb = library.reduce((n, s) => n + s.bytes, 0) / 1e6;
  $('#storage').textContent = `${library.length} ${library.length === 1 ? 'loop' : 'loops'}, ${mb.toFixed(1)} MB on this device. `
    + (isProtected ? 'Storage is protected from automatic clearing.' : 'The browser may clear this storage if space runs low, so keep your original files.');
}

function drawPlayer() {
  const { playing, bar, beat } = player.state;
  el.play.textContent = player.interrupted ? 'Continue' : playing ? 'Stop' : 'Play';
  el.play.classList.toggle('on', playing);
  el.bar.textContent = String(bar + 1);
  el.beats.forEach((b, i) => b.classList.toggle('on', playing && i === beat));
}

/* ---------- State changes ---------- */

const failed = (what: string) => (err: unknown) =>
  say((err as DOMException)?.name === 'QuotaExceededError' ? 'This device is out of storage space for the app.' : `${what}: ${err instanceof Error ? err.message : err}`);

let saveTimer = 0;
function saveSession() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(writeSession, 300);
}
function writeSession() {
  clearTimeout(saveTimer);
  store.saveSession({
    bpm: player.bpm, key: projectKey, keyFrom,
    tracks: tracks.map(t => t && { sample: t.sample.id, volume: t.volume, muted: t.muted, pitch: t.pitch }),
  })
    .catch(failed('Could not save'));
}

function setBpm(value: number) {
  if (Number.isFinite(value)) { player.setBpm(clampBpm(value)); saveSession(); }
  draw();
}

function pushVoice(i: number, delay = 0) {
  const t = tracks[i];
  player.setVoice(i, t && { sample: t.sample.id, source: t.source, fit: fitOf(t.sample), type: typeOf(t.sample), shift: pitchOf(t).shift, volume: t.volume, muted: t.muted }, delay);
}

function setPitch(i: number, change: (t: Track) => Pitch) {
  const t = tracks[i];
  if (!t) return;
  t.pitch = change(t);
  pushVoice(i, 200);
  saveSession();
  draw();
}

function setProjectKey(key: Key | null, from: string | null) {
  projectKey = key;
  keyFrom = from;
  tracks.forEach((_, i) => pushVoice(i, 200));
  saveSession();
  draw();
}

async function load(s: Sample): Promise<Float32Array[]> {
  if (s.demo) return s.demo === 'drums' ? demoDrums(SAMPLE_RATE) : demoChords(SAMPLE_RATE);
  const file = await store.file(s.id);
  if (!file) throw new Error('the audio file is missing from storage');
  return decode(file);
}

const assigning = Array(TRACKS).fill(0);
async function assign(s: Sample, i: number, volume = tracks[i]?.volume ?? 0.9, muted = false, pitch = freshPitch()) {
  const turn = ++assigning[i];
  try {
    const source = tracks.find(t => t?.sample.id === s.id)?.source ?? await load(s);
    if (turn !== assigning[i] || !library.includes(s)) return;
    tracks[i] = { sample: s, source, volume, muted, pitch };
    pushVoice(i);
    saveSession();
  } catch (err) {
    failed(`Could not open "${s.name}"`)(err);
  }
  draw();
  drawLibrary();
  if (editor.openId === s.id) editor.draw();
}

const editor = new Editor(TRACKS, {
  changed(s) {
    store.save(s).catch(failed('Could not save'));
    if (s.id === keyFrom && keyOf(s)) setProjectKey(keyOf(s), s.id);
    tracks.forEach((t, i) => { if (t?.sample.id === s.id) pushVoice(i, 250); });
    draw();
    drawLibrary();
  },
  assign: (s, i) => void assign(s, i),
  remove(s) {
    library = library.filter(x => x !== s);
    if (keyFrom === s.id) keyFrom = null;
    tracks.forEach((t, i) => { if (t?.sample.id === s.id) { tracks[i] = null; pushVoice(i); } });
    store.remove(s.id).catch(failed('Could not delete'));
    writeSession();
    draw();
    drawLibrary();
  },
  matchProject: setBpm,
  trackOf: s => tracks.flatMap((t, i) => (t?.sample.id === s.id ? [i] : [])),
});

const keySheet = new KeySheet({
  project: () => ({ key: projectKey, from: library.find(s => s.id === keyFrom)?.name ?? null }),
  // Loops in use come first.
  loops: () => library.filter(s => typeOf(s) === 'tonal')
    .sort((a, b) => Number(tracks.some(t => t?.sample === b)) - Number(tracks.some(t => t?.sample === a))),
  keyOf, summary,
  set: key => setProjectKey(key, null),
  useLoop(s, key) {
    // Confirming or correcting the key also settles it for the loop itself.
    if (keyDoubt(s) || !sameKey(key, keyOf(s))) s.manual.key = key;
    store.save(s).catch(failed('Could not save'));
    setProjectKey(key, s.id);
    drawLibrary();
  },
});

async function importFiles(files: File[]) {
  const problems: string[] = [];
  let added = 0;
  say('');
  for (const [n, file] of files.entries()) {
    importing = `Importing ${n + 1} of ${files.length}…`;
    drawLibrary();
    if (library.some(s => s.name === file.name && s.bytes === file.size)) { problems.push(`${file.name}: already imported.`); continue; }
    try {
      const data = await file.arrayBuffer();
      let audio: Float32Array[];
      try { audio = await decode(data); } catch { problems.push(`${file.name}: Safari cannot read this format. Convert it to WAV and try again.`); continue; }
      const seconds = audio[0].length / SAMPLE_RATE;
      if (seconds > MAX_SECONDS) { problems.push(`${file.name}: ${Math.round(seconds)} seconds is too long, the limit is ${MAX_SECONDS}.`); continue; }
      if (seconds < 0.3) { problems.push(`${file.name}: too short to be a loop.`); continue; }
      const auto = await analyzer.run({ name: file.name, channels: audio, sampleRate: SAMPLE_RATE });
      const s: Sample = { id: crypto.randomUUID(), name: file.name, added: Date.now(), bytes: file.size, frames: audio[0].length, auto, manual: {} };
      await store.add(s, data);
      library.unshift(s);
      added++;
    } catch (err) {
      problems.push(`${file.name}: ${(err as DOMException)?.name === 'QuotaExceededError' ? 'not enough storage space.' : err instanceof Error ? err.message : err}`);
    }
  }
  importing = '';
  if (added) isProtected = await protect(true);
  say([added ? `Imported ${added} ${added === 1 ? 'loop' : 'loops'}.` : '', ...problems].filter(Boolean).join('\n'));
  $('main').scrollTop = 0;
  drawLibrary();
}

/* ---------- Events ---------- */

el.play.onclick = () => void player.toggle();
el.click.onclick = () => { player.setClick(!player.click); draw(); };
$('#down').onclick = () => setBpm(player.bpm - 1);
$('#up').onclick = () => setBpm(player.bpm + 1);
$('#tap').onpointerdown = e => { const v = tap.tap(e.timeStamp); if (v) setBpm(v); };
el.slider.oninput = () => setBpm(Number(el.slider.value));
el.bpm.onfocus = () => el.bpm.select();
el.bpm.onkeydown = e => { if (e.key === 'Enter') el.bpm.blur(); };
el.bpm.onblur = () => { const v = parseFloat(el.bpm.value.replace(',', '.')); setBpm(v > 0 ? v : player.bpm); };

const go = (to: typeof view, pick: number | null = null) => { view = to; picking = pick; $('main').scrollTop = 0; draw(); drawLibrary(); };
document.querySelectorAll<HTMLElement>('[data-view]').forEach(b => { b.onclick = () => { say(''); go(b.dataset.view as typeof view); }; });
$('#key').onclick = () => keySheet.show();
$('#import').onclick = () => el.files.click();
el.files.onchange = () => { const list = [...(el.files.files ?? [])]; el.files.value = ''; if (list.length) void importFiles(list); };
el.list.onclick = e => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id;
  const s = library.find(x => x.id === id);
  if (!s) return;
  if (picking === null) return editor.show(s);
  const i = picking;
  void assign(s, i).then(() => go('tracks'));
};
cards.forEach((card, i) => {
  $('.edit', card).onclick = () => editor.show(tracks[i]!.sample);
  $('.pick', card).onclick = () => { say(''); go('library', i); };
  $('.lock', card).onclick = () => setPitch(i, t => toggleLock(t.pitch, pitchOf(t)));
  card.querySelectorAll<HTMLElement>('[data-s]').forEach(b => {
    b.onclick = () => setPitch(i, t => ({ ...t.pitch, manual: clampShift(t.pitch.manual + Number(b.dataset.s)) }));
  });
  $('.reset', card).onclick = () => setPitch(i, t => ({ ...t.pitch, manual: 0 }));
  $('.last', card).onclick = () => setPitch(i, t => ({ ...t.pitch, manual: t.pitch.last ?? 0 }));
  const gain = () => { const t = tracks[i]!; player.setGain(i, t.volume, t.muted); saveSession(); };
  $('.mute', card).onclick = () => { tracks[i]!.muted = !tracks[i]!.muted; gain(); draw(); };
  $('.vol', card).oninput = e => { tracks[i]!.volume = Number((e.target as HTMLInputElement).value); gain(); };
});
player.onChange = draw;
player.onState = drawPlayer;
player.onMessage = say;
document.addEventListener('visibilitychange', () => { if (document.hidden) writeSession(); });
document.addEventListener('gesturestart', e => e.preventDefault());

/* ---------- Start ---------- */

async function start() {
  const [samples, session] = await Promise.all([store.samples(), store.session()]);
  library = samples.sort((a, b) => b.added - a.added);
  isProtected = await protect(false);
  if (!session) {
    for (const [demo, name, make] of [['chords', 'Demo chords 100 BPM', demoChords], ['drums', 'Demo drums 124 BPM', demoDrums]] as const) {
      const audio = make(SAMPLE_RATE);
      const auto = await analyzer.run({ name, channels: audio, sampleRate: SAMPLE_RATE });
      const s: Sample = { id: `demo-${demo}`, name, added: demo === 'drums' ? 1 : 0, bytes: 0, frames: audio[0].length, auto, manual: {}, demo };
      await store.add(s);
      library.unshift(s);
    }
    await Promise.all([assign(library[0], 0), assign(library[1], 1)]);
    writeSession();
  } else {
    player.setBpm(session.bpm);
    projectKey = session.key ?? null;
    keyFrom = session.keyFrom ?? null;
    await Promise.all(session.tracks.slice(0, TRACKS).map((t, i) => {
      const s = t && library.find(x => x.id === t.sample);
      return s ? assign(s, i, t.volume, t.muted, t.pitch) : undefined;
    }));
  }
}

draw();
drawLibrary();
drawPlayer();
start().catch(failed('Could not open the saved loops')).finally(() => { draw(); drawLibrary(); });

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
