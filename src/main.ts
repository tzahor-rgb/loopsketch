import './style.css';
import { analyzer, decode, SAMPLE_RATE } from './engine/audio';
import { SessionPlayer } from './engine/session';
import { bpmOf, clampBpm } from './lib/bars';
import { demoChords, demoDrums } from './lib/demo';
import { keyName, sameKey, type Key } from './lib/keys';
import { clampShift, freshPitch, pitchState, toggleLock, type Pitch } from './lib/keysync';
import { fitLoop, takeRegion } from './lib/loop';
import * as S from './lib/song';
import { protect, store, type Sample } from './store';
import { $, escape, fmt } from './ui/dom';
import { Editor } from './ui/editor';
import { Grid } from './ui/grid';
import { KeySheet } from './ui/keysheet';
import { SectionSheet } from './ui/sectionsheet';
import { Sheet } from './ui/sheet';
import { TempoSheet } from './ui/temposheet';
import { TrackPanel } from './ui/trackpanel';

declare const __APP_VERSION__: string;

const MAX_TRACKS = 8;
/** Extra player voice for previews, always running in sync with the song. */
const PREVIEW = MAX_TRACKS;
const MAX_SECONDS = 90;

interface Track {
  /** Fixed player voice, so that removing a track does not disturb the others. */
  slot: number;
  sample: Sample; source: Float32Array[];
  volume: number; pan: number; muted: boolean; solo: boolean;
  pitch: Pitch;
  cells: boolean[];
}

const player = new SessionPlayer(MAX_TRACKS + 1);
let tracks: Track[] = [];
let bars = 32;
let sections: S.Section[] = [];
let loop = { on: false, from: 0, to: 1 };
let startBar = 0;
let library: Sample[] = [];
let projectKey: Key | null = null;
/** Loop the project key was taken from; its key edits carry over. */
let keyFrom: string | null = null;
let isProtected = false;

let view: 'grid' | 'library' = 'grid';
let page = 0;
let mode: 'draw' | 'select' = 'draw';
let range: S.Range | null = null;
let extending = false;
let clip: boolean[][] | null = null;
let undo: S.Song[] = [];
/** What a tap in the library does: nothing special, add a track, or replace the loop of a track. */
let picking: 'add' | Track | null = null;
let importing = '';
let preview: { id: string; synced: boolean } | null = null;

/* ---------- Layout ---------- */

$('#app').innerHTML = `
  <header><button id="tempo"></button><button id="key"></button><button id="length"></button><button id="view"></button></header>
  <p id="message" role="status"></p>
  <main id="grid-view">
    <div class="seg wide" id="pages"></div>
    <div id="grid"></div>
    <div class="tools">
      <div class="seg wide" id="select-tools"><button data-do="copy">Copy</button><button data-do="paste">Paste</button><button data-do="fill">Fill</button><button data-do="clear">Clear</button><button data-do="extend">Extend</button><button data-do="section">Name</button></div>
      <div class="seg wide"><button data-mode="draw">Draw</button><button data-mode="select">Select</button><button id="loop">Loop</button><button id="undo">Undo</button></div>
    </div>
  </main>
  <main id="library">
    <button id="import">Import loops</button>
    <p id="picking"></p>
    <div id="list"></div>
    <p id="storage"></p>
    <footer>Stage 4 test · v${__APP_VERSION__}</footer>
    <input id="files" type="file" multiple accept="audio/*,.wav,.wave,.aif,.aiff,.aifc,.mp3" hidden>
  </main>
  <nav>
    <button id="click">Click</button>
    <button id="play">Play</button>
    <button id="pos" aria-label="Go to bar"><b>1</b><span class="beats"><i></i><i></i><i></i><i></i></span></button>
  </nav>`;

const el = {
  files: $<HTMLInputElement>('#files'), play: $('#play'), click: $('#click'), message: $('#message'), list: $('#list'),
  pages: $('#pages'), bar: $('#pos b'), beats: [...document.querySelectorAll<HTMLElement>('.beats i')],
};
const say = (text: string) => { el.message.textContent = text; };
el.message.onclick = () => say('');

/* ---------- Derived values ---------- */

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
function speed(s: Sample) {
  const f = fitOf(s), change = Math.round((player.bpm / bpmOf(f.frames, f.bars, SAMPLE_RATE) - 1) * 100);
  return change === 0 ? 'original speed' : change > 0 ? `${change}% faster` : `${-change}% slower`;
}

const audible = (t: Track) => !t.muted && (t.solo || !tracks.some(x => x.solo));
const gainOf = (t: Track): [number, number] => {
  const g = audible(t) ? t.volume ** 2 : 0;
  return [g * Math.min(1, 1 - t.pan), g * Math.min(1, 1 + t.pan)];
};
const song = (): S.Song => ({ bars, rows: tracks.map(t => t.cells), sections });
const visibleSections = () => sections.filter(x => x.start < bars / S.BLOCK_BARS);

/* ---------- Drawing ---------- */

function draw() {
  $('#tempo').textContent = `${fmt(player.bpm)} BPM`;
  $('#key').textContent = projectKey ? keyName(projectKey) : 'Set key';
  $('#length').textContent = `${bars} bars`;
  $('#view').textContent = view === 'grid' ? 'Loops' : 'Grid';
  $('#grid-view').hidden = view !== 'grid';
  $('#library').hidden = view !== 'library';
  el.click.classList.toggle('on', player.click);

  const pages = bars / 32;
  page = Math.min(page, pages - 1);
  el.pages.hidden = pages === 1;
  el.pages.innerHTML = Array.from({ length: pages }, (_, i) => `<button data-page="${i}" class="${i === page ? 'on' : ''}">${i * 32 + 1}–${i * 32 + 32}</button>`).join('');

  grid.draw({
    song: { ...song(), sections: visibleSections() },
    tracks: tracks.map(t => ({
      name: t.sample.name.replace(/\.[A-Za-z0-9]{2,4}$/, '').replace(/_/g, ' '), muted: t.muted, silent: !audible(t),
      busy: player.rendering[t.slot], warn: ['unknown-key', 'unsure-key'].includes(pitchOf(t).reason) && !!projectKey,
    })),
    loopBars: tracks.map(t => fitOf(t.sample).bars),
    page, mode, range, loop, start: Math.floor(startBar / S.BLOCK_BARS), canAdd: tracks.length < MAX_TRACKS,
  });
  document.querySelectorAll<HTMLElement>('[data-mode]').forEach(b => { if (b.closest('.tools')) b.classList.toggle('on', b.dataset.mode === mode); });
  $('#loop').classList.toggle('on', loop.on);
  ($('#undo') as HTMLButtonElement).disabled = !undo.length;
  $('#select-tools').hidden = mode !== 'select';
  document.querySelectorAll<HTMLButtonElement>('[data-do]').forEach(b => { b.disabled = !range || (b.dataset.do === 'paste' && !clip); });
  $('[data-do=extend]').classList.toggle('on', extending);
  panel.draw();
  drawPlayhead();
}

function drawLibrary() {
  $('#import').textContent = importing || 'Import loops';
  ($('#import') as HTMLButtonElement).disabled = !!importing;
  $('#picking').textContent = picking === null ? '' : picking === 'add' ? 'Choose a loop for the new track' : `Choose a loop to replace "${picking.sample.name}"`;
  el.list.innerHTML = library.map(s => {
    const n = tracks.filter(t => t.sample.id === s.id).length;
    const on = preview?.id === s.id;
    return `<div class="item"><button class="hear${on ? ' on' : ''}" data-hear="${s.id}" aria-label="${on ? 'Stop preview' : 'Preview'}">${on ? '■' : '▶\uFE0E'}</button>
      <button class="loop" data-id="${s.id}"><b>${escape(s.name)}</b>
      <span class="${bpmDoubt(s) || keyDoubt(s) ? 'warn' : ''}">${escape(summary(s))}</span>${n ? `<small>${n > 1 ? `${n}× ` : ''}in use</small>` : ''}</button></div>`;
  }).join('') || '<p class="blank">No loops yet. Import WAV, AIFF or MP3 files from the Files app.</p>';
  const mb = library.reduce((n, s) => n + s.bytes, 0) / 1e6;
  $('#storage').textContent = `${library.length} ${library.length === 1 ? 'loop' : 'loops'}, ${mb.toFixed(1)} MB on this device. `
    + (isProtected ? 'Storage is protected from automatic clearing.' : 'The browser may clear this storage if space runs low, so keep your original files.');
}

function drawPlayhead() {
  const { playing, bar, beat } = player.state;
  grid.playhead(playing ? (bar + beat / 4) / S.BLOCK_BARS : null);
}

let shownPage = 0;
function drawPlayer() {
  const { playing, bar, beat } = player.state;
  el.play.textContent = player.interrupted ? 'Continue' : playing ? 'Stop' : 'Play';
  el.play.classList.toggle('on', playing);
  el.bar.textContent = String((playing ? bar : startBar) + 1);
  el.beats.forEach((b, i) => b.classList.toggle('on', playing && i === beat));
  if (!playing && preview?.synced) stopPreview();
  // Follow the song from page to page, unless another page was opened on purpose.
  const at = Math.floor(bar / 32);
  if (playing && at !== shownPage && page === shownPage && !range) { page = at; draw(); }
  if (playing) shownPage = at;
  drawPlayhead();
}

/* ---------- Saving ---------- */

const failed = (what: string) => (err: unknown) =>
  say((err as DOMException)?.name === 'QuotaExceededError' ? 'This device is out of storage space for the app.' : `${what}: ${err instanceof Error ? err.message : err}`);

let loaded = false;
let saveTimer = 0;
function saveSession() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(writeSession, 300);
}
function writeSession() {
  clearTimeout(saveTimer);
  // Never overwrite saved work with a half-opened session.
  if (!loaded) return;
  store.saveSession({
    bpm: player.bpm, key: projectKey, keyFrom, bars, sections, loop, start: startBar,
    tracks: tracks.map(t => ({ sample: t.sample.id, volume: t.volume, pan: t.pan, muted: t.muted, solo: t.solo, pitch: t.pitch, cells: t.cells })),
  }).catch(failed('Could not save'));
}

/* ---------- Sending to the player ---------- */

function pushPlan() {
  const rows: (boolean[] | null)[] = Array.from({ length: MAX_TRACKS }, () => S.row());
  tracks.forEach(t => { rows[t.slot] = t.cells; });
  rows[PREVIEW] = null;
  player.setPlan({ bars, rows, loop: loop.on ? [loop.from * S.BLOCK_BARS, loop.to * S.BLOCK_BARS] : null });
}
const pushVoice = (t: Track, delay = 0) =>
  player.setVoice(t.slot, { sample: t.sample.id, source: t.source, fit: fitOf(t.sample), type: typeOf(t.sample), shift: pitchOf(t).shift, gain: gainOf(t) }, delay);
const pushGains = () => tracks.forEach(t => player.setGain(t.slot, gainOf(t)));

/* ---------- Song edits ---------- */

const remember = () => { undo.push(song()); if (undo.length > 50) undo.shift(); };
function putSong(s: S.Song) {
  bars = s.bars;
  sections = s.sections;
  s.rows.forEach((cells, i) => { tracks[i].cells = cells; });
  const end = bars / S.BLOCK_BARS;
  if (startBar >= bars) startBar = 0;
  if (loop.to > end) loop = { on: loop.on && loop.from < end, from: Math.min(loop.from, end - 1), to: end };
  if (range && range.to >= end) range = null;
  pushPlan();
  saveSession();
  draw();
}
const change = (s: S.Song | null) => {
  if (!s) return say('There is no room for that. A song can be up to 128 bars.');
  say('');
  remember();
  putSong(s);
};

function setLoop(from: number, to: number) {
  loop = { on: true, from, to };
  startBar = from * S.BLOCK_BARS;
  const now = player.state.bar / S.BLOCK_BARS;
  if (player.state.playing && (now < from || now >= to)) player.jump(startBar);
  pushPlan();
  saveSession();
  draw();
  drawPlayer();
}

function goTo(bar: number) {
  startBar = Math.max(0, Math.min(bars - 1, bar));
  const block = startBar / S.BLOCK_BARS;
  // Leaving the looped part on purpose ends the loop.
  if (loop.on && (block < loop.from || block >= loop.to)) { loop.on = false; pushPlan(); }
  if (player.state.playing) player.jump(startBar);
  saveSession();
  draw();
  drawPlayer();
}

const grid = new Grid($('#grid'), {
  strokeStart: remember,
  paint(y, x, on) {
    if (tracks[y].cells[x] === on) return;
    tracks[y].cells = tracks[y].cells.map((v, i) => (i === x ? on : v));
    pushPlan();
    draw();
  },
  strokeEnd: saveSession,
  select(r) {
    if (extending && range) {
      r = { top: Math.min(range.top, r.top), bottom: Math.max(range.bottom, r.bottom), from: Math.min(range.from, r.from), to: Math.max(range.to, r.to) };
    }
    range = r;
    draw();
  },
  openTrack: i => panel.show(i),
  mute(i) { tracks[i].muted = !tracks[i].muted; pushGains(); saveSession(); draw(); },
  addTrack: () => { say(''); go('library', 'add'); },
  section: i => sectionSheet.show(i),
  jump: block => goTo(block * S.BLOCK_BARS),
  loopRange: setLoop,
});

const sectionSheet = new SectionSheet({
  song,
  repeat: i => change(S.repeatSection(song(), i)),
  append: i => change(S.appendSection(song(), i)),
  loop: i => setLoop(sections[i].start, Math.min(bars / S.BLOCK_BARS, sections[i].start + sections[i].len)),
  rename: (i, name) => change(S.renameSection(song(), i, name)),
  match: i => change(S.matchOriginal(song(), i)),
  drop: i => change(S.dropSection(song(), i)),
});

function selectionTool(what: string) {
  const r = range;
  if (!r) return;
  if (what === 'extend') { extending = !extending; return draw(); }
  extending = false;
  if (what === 'copy') { clip = S.copy(song(), r); say('Copied. Tap where it should go, then Paste.'); draw(); }
  else if (what === 'paste' && clip) change(S.paste(song(), clip, r.top, r.from));
  else if (what === 'fill' || what === 'clear') change(S.fill(song(), r, what === 'fill'));
  else if (what === 'section') {
    change(S.addSection(song(), { name: S.nextName(song()), start: r.from, len: r.to - r.from + 1 }));
    mode = 'draw';
    range = null;
    draw();
  }
}

/* ---------- Tracks ---------- */

async function load(s: Sample): Promise<Float32Array[]> {
  const open = tracks.find(t => t.sample.id === s.id);
  if (open) return open.source;
  if (s.demo) return s.demo === 'drums' ? demoDrums(SAMPLE_RATE) : demoChords(SAMPLE_RATE);
  const file = await store.file(s.id);
  if (!file) throw new Error('the audio file is missing from storage');
  return decode(file);
}

async function addTrack(s: Sample, saved: Partial<Track> = {}) {
  try {
    const source = await load(s);
    if (!library.includes(s) || tracks.length >= MAX_TRACKS) return;
    const slot = Array.from({ length: MAX_TRACKS }, (_, i) => i).find(i => !tracks.some(t => t.slot === i))!;
    const t: Track = { sample: s, source, volume: 0.9, pan: 0, muted: false, solo: false, pitch: freshPitch(), cells: S.row(true), ...saved, slot };
    tracks.push(t);
    undo = [];
    range = null;
    pushVoice(t);
    pushGains();
    pushPlan();
    saveSession();
  } catch (err) {
    failed(`Could not open "${s.name}"`)(err);
  }
}

async function replaceLoop(t: Track, s: Sample) {
  try {
    const source = await load(s);
    if (!tracks.includes(t) || !library.includes(s)) return;
    // The blocks and mix stay. The pitch settings belonged to the old loop.
    Object.assign(t, { sample: s, source, pitch: freshPitch() });
    pushVoice(t);
    saveSession();
  } catch (err) {
    failed(`Could not open "${s.name}"`)(err);
  }
}

function removeTrack(t: Track) {
  tracks = tracks.filter(x => x !== t);
  player.setVoice(t.slot, null);
  undo = [];
  range = null;
  pushGains();
  pushPlan();
  saveSession();
}

function setPitch(i: number, change: (t: Track) => Pitch) {
  const t = tracks[i];
  t.pitch = change(t);
  pushVoice(t, 200);
  saveSession();
  draw();
}

const panel = new TrackPanel({
  info(i) {
    const t = tracks[i];
    return t ? {
      name: t.sample.name, summary: `${summary(t.sample)} · ${speed(t.sample)}`, volume: t.volume, pan: t.pan, muted: t.muted, solo: t.solo,
      key: keyOf(t.sample), drums: typeOf(t.sample) === 'drums', pitch: pitchOf(t), last: t.pitch.last,
    } : null;
  },
  volume(i, v) { tracks[i].volume = v; pushGains(); saveSession(); },
  pan(i, v) { tracks[i].pan = v; pushGains(); saveSession(); },
  mute(i) { tracks[i].muted = !tracks[i].muted; pushGains(); saveSession(); draw(); },
  solo(i) { tracks[i].solo = !tracks[i].solo; pushGains(); saveSession(); draw(); },
  lock: i => setPitch(i, t => toggleLock(t.pitch, pitchOf(t))),
  shift: (i, by) => setPitch(i, t => ({ ...t.pitch, manual: clampShift(t.pitch.manual + by) })),
  setShift: (i, to) => setPitch(i, t => ({ ...t.pitch, manual: clampShift(to) })),
  edit: i => editor.show(tracks[i].sample),
  replace: i => { say(''); go('library', tracks[i]); },
  fill: (i, on) => change(S.fill(song(), { top: i, bottom: i, from: 0, to: bars / S.BLOCK_BARS - 1 }, on)),
  remove(i) { removeTrack(tracks[i]); draw(); drawLibrary(); },
});

/* ---------- Project settings ---------- */

function setBpm(value: number) {
  if (Number.isFinite(value)) { player.setBpm(clampBpm(value)); saveSession(); }
  draw();
}

function setProjectKey(key: Key | null, from: string | null) {
  projectKey = key;
  keyFrom = from;
  tracks.forEach(t => pushVoice(t, 200));
  saveSession();
  draw();
}

const tempoSheet = new TempoSheet(() => player.bpm, setBpm);
const lengthSheet = new Sheet(`<div class="lengths">${S.LENGTHS.map(n => `<button data-bars="${n}">${n} bars</button>`).join('')}</div>
  <p class="note">Shortening keeps the hidden blocks, so you can go back.</p>`);
lengthSheet.title = 'Song length';
lengthSheet.body.onclick = e => {
  const n = Number((e.target as HTMLElement).dataset.bars);
  if (n) { if (n !== bars) change({ ...song(), bars: n }); lengthSheet.close(); }
};

const barSheet = new Sheet('<input class="num bar-in" inputmode="numeric" autocomplete="off" aria-label="Bar"><button class="go">Go to bar</button><p class="note"></p>');
barSheet.title = 'Go to bar';
const barInput = $<HTMLInputElement>('.bar-in', barSheet.body);
barInput.onfocus = () => barInput.select();
barInput.onkeydown = e => { if (e.key === 'Enter') $('.go', barSheet.body).click(); };
$('.go', barSheet.body).onclick = () => {
  const n = parseInt(barInput.value, 10);
  barSheet.close();
  if (n > 0) { goTo(n - 1); page = Math.floor(startBar / 32); draw(); }
};

const editor = new Editor({
  changed(s) {
    store.save(s).catch(failed('Could not save'));
    if (s.id === keyFrom && keyOf(s)) setProjectKey(keyOf(s), s.id);
    tracks.forEach(t => { if (t.sample.id === s.id) pushVoice(t, 250); });
    draw();
    drawLibrary();
  },
  full: () => (tracks.length >= MAX_TRACKS ? 'All 8 tracks are in use' : ''),
  addTrack: s => void addTrack(s).then(() => { panel.close(); go('grid'); }),
  remove(s) {
    if (preview?.id === s.id) stopPreview();
    library = library.filter(x => x !== s);
    if (keyFrom === s.id) keyFrom = null;
    tracks.filter(t => t.sample.id === s.id).forEach(removeTrack);
    store.remove(s.id).catch(failed('Could not delete'));
    writeSession();
    draw();
    drawLibrary();
  },
  matchProject: setBpm,
});

const keySheet = new KeySheet({
  project: () => ({ key: projectKey, from: library.find(s => s.id === keyFrom)?.name ?? null }),
  // Loops in use come first.
  loops: () => library.filter(s => typeOf(s) === 'tonal')
    .sort((a, b) => Number(tracks.some(t => t.sample === b)) - Number(tracks.some(t => t.sample === a))),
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

/* ---------- Library ---------- */

function stopPreview() {
  if (!preview) return;
  if (preview.synced) player.setVoice(PREVIEW, null); else player.stopRaw();
  preview = null;
  drawLibrary();
}

/** Stopped: the loop as it is. While the song plays: in sync, in the project's tempo and key. */
async function togglePreview(s: Sample) {
  const same = preview?.id === s.id;
  stopPreview();
  if (same) return;
  const mine = preview = { id: s.id, synced: player.state.playing };
  drawLibrary();
  try {
    await player.prepare();
    const source = await load(s);
    if (preview !== mine) return;
    const fit = fitOf(s);
    if (mine.synced) {
      player.setVoice(PREVIEW, { sample: s.id, source, fit, type: typeOf(s), shift: pitchState(freshPitch(), loopKey(s), projectKey).shift, gain: [0.8, 0.8] });
    } else player.playRaw(takeRegion(source, fit.frames, SAMPLE_RATE));
  } catch (err) {
    if (preview === mine) stopPreview();
    failed(`Could not play "${s.name}"`)(err);
  }
}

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
  $('#library').scrollTop = 0;
  drawLibrary();
}

/* ---------- Events ---------- */

function go(to: typeof view, pick: typeof picking = null) {
  if (to === 'grid') stopPreview();
  view = to;
  picking = pick;
  if (to === 'library') $('#library').scrollTop = 0;
  draw();
  drawLibrary();
}

el.play.onclick = () => {
  if (preview && !preview.synced) stopPreview();
  if (loop.on && (startBar < loop.from * S.BLOCK_BARS || startBar >= loop.to * S.BLOCK_BARS)) startBar = loop.from * S.BLOCK_BARS;
  void player.toggle(startBar);
};
el.click.onclick = () => { player.setClick(!player.click); draw(); };
$('#tempo').onclick = () => tempoSheet.show();
$('#key').onclick = () => keySheet.show();
$('#length').onclick = () => {
  lengthSheet.body.querySelectorAll<HTMLElement>('[data-bars]').forEach(b => b.classList.toggle('on', Number(b.dataset.bars) === bars));
  lengthSheet.open();
};
$('#pos').onclick = () => {
  barInput.value = String((player.state.playing ? player.state.bar : startBar) + 1);
  $('.note', barSheet.body).textContent = `1 to ${bars}. While playing, the jump happens on the next bar.`;
  barSheet.open();
};
$('#view').onclick = () => { say(''); go(view === 'grid' ? 'library' : 'grid'); };
el.pages.onclick = e => { const p = (e.target as HTMLElement).dataset.page; if (p) { page = Number(p); draw(); } };
document.querySelectorAll<HTMLElement>('.tools [data-mode]').forEach(b => {
  b.onclick = () => { mode = b.dataset.mode as typeof mode; range = null; extending = false; draw(); };
});
document.querySelectorAll<HTMLElement>('[data-do]').forEach(b => { b.onclick = () => selectionTool(b.dataset.do!); });
$('#loop').onclick = () => {
  if (loop.on) { loop.on = false; pushPlan(); saveSession(); draw(); } else if (range) setLoop(range.from, range.to + 1);
  else { loop.on = true; pushPlan(); saveSession(); draw(); }
};
$('#undo').onclick = () => { const s = undo.pop(); if (s) putSong(s); };

$('#import').onclick = () => el.files.click();
el.files.onchange = () => { const list = [...(el.files.files ?? [])]; el.files.value = ''; if (list.length) void importFiles(list); };
el.list.onclick = async e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  const s = library.find(x => x.id === (b?.dataset.hear ?? b?.dataset.id));
  if (!s) return;
  if (b!.dataset.hear) return void togglePreview(s);
  if (picking === null) return editor.show(s);
  const target = picking;
  picking = null;
  await (target === 'add' ? addTrack(s) : replaceLoop(target, s));
  go('grid');
};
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
    for (const s of library.slice(0, 2)) await addTrack(s);
  } else {
    player.setBpm(session.bpm);
    projectKey = session.key ?? null;
    keyFrom = session.keyFrom ?? null;
    bars = session.bars ?? 32;
    sections = session.sections ?? [];
    loop = session.loop ?? loop;
    startBar = session.start ?? 0;
    // One after the other, to keep the order and spare memory.
    for (const t of session.tracks) {
      const s = t && library.find(x => x.id === t.sample);
      if (!t || !s) continue;
      const { sample: _, ...saved } = t;
      await addTrack(s, { ...saved, pitch: t.pitch ?? freshPitch(), cells: t.cells ?? S.row(true) });
    }
  }
  undo = [];
  loaded = true;
  pushPlan();
}

draw();
drawLibrary();
drawPlayer();
start().catch(failed('Could not open the saved loops')).finally(() => { draw(); drawLibrary(); drawPlayer(); });

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
