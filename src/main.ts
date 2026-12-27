import './style.css';
import { readBackup, writeBackup } from './backup';
import { analyzer, decode, SAMPLE_RATE, stretcher } from './engine/audio';
import type { ExportEvent, Exported, ExportRequest } from './engine/export.worker';
import ExportWorker from './engine/export.worker.ts?worker';
import { SessionPlayer } from './engine/session';
import { bpmOf, clampBpm, framesPerBar, loopFrames, projectBpm } from './lib/bars';
import { demoChords, demoDrums } from './lib/demo';
import { keyName, sameKey, type Key } from './lib/keys';
import { freshFx, readFx, type Fx } from './lib/fx';
import { clampShift, freshPitch, pitchState, toggleLock, type Pitch } from './lib/keysync';
import { fitLoop, takeRegion } from './lib/loop';
import { History } from './lib/history';
import * as S from './lib/song';
import { clipsOf, liveProject, markersOf } from './lib/live';
import { fileName } from './lib/wav';
import { protect, store, type Project, type Sample, type Session } from './store';
import { $, escape, fmt } from './ui/dom';
import { Editor } from './ui/editor';
import { Grid } from './ui/grid';
import { effectText, EffectSheet } from './ui/effectsheet';
import { ExportSheet, type ExportChoice } from './ui/exportsheet';
import { GaterSheet } from './ui/gatersheet';
import { KeySheet } from './ui/keysheet';
import { ProjectSheet } from './ui/projectsheet';
import { SectionSheet } from './ui/sectionsheet';
import { ShareSheet } from './ui/sharesheet';
import { Sheet } from './ui/sheet';
import { TempoSheet } from './ui/temposheet';
import { TrackPanel } from './ui/trackpanel';

declare const __APP_VERSION__: string;
const splash = document.querySelector('#splash small');
if (splash) splash.textContent = `v${__APP_VERSION__.split(' ')[0]}`;

const MAX_TRACKS = 8;
/** Extra player voice for previews, always running in sync with the song. */
const PREVIEW = MAX_TRACKS;
/** Long enough for a whole drum track of 128 bars from Patterner 27. */
const MAX_SECONDS = 300;

interface Track {
  /** Fixed player voice, so that removing a track does not disturb the others. */
  slot: number;
  sample: Sample; source: Float32Array[];
  volume: number; pan: number; muted: boolean; solo: boolean;
  pitch: Pitch;
  fx: Fx;
  cells: boolean[];
}

const player = new SessionPlayer(MAX_TRACKS + 1);
let project = { id: '', name: '', created: 0 };
/** All of them as last saved, the open one included. */
let projects: Project[] = [];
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
/** What undo brings back: everything about the project except playback. */
interface Edit { bpm: number; key: Key | null; keyFrom: string | null; bars: number; sections: S.Section[]; tracks: (Omit<Track, 'sample' | 'source'> & { sample: string })[] }
const history = new History<Edit>();
/** Track whose loop is being replaced from the library. */
let picking: Track | null = null;
/** Latched library tool: every tap on a loop does this until it is switched off. */
let latch: 'delete' | 'rename' | null = null;
/** Loop that will be deleted by the next tap on it. */
let armed: string | null = null;
let importing: { text: string; stop: boolean } | null = null;
let preview: { id: string; synced: boolean } | null = null;

/* ---------- Layout ---------- */

const icon = (paths: string) => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

$('#app').innerHTML = `
  <header><button id="menu" aria-label="Project, export and backup">${icon('<path d="M4 7h16M4 12h16M4 17h16"/>')}</button><button id="tempo"></button><button id="key"></button><button id="length"></button><button id="view"></button></header>
  <p id="message" role="status"></p>
  <main id="grid-view">
    <div class="seg wide" id="pages"></div>
    <div id="grid"></div>
    <div class="tools">
      <div class="seg wide" id="select-tools"><button data-do="copy">Copy</button><button data-do="paste">Paste</button><button data-do="fill">Fill</button><button data-do="clear">Clear</button><button data-do="extend">Extend</button><button data-do="section">Name</button></div>
      <div class="bar"><div class="switch"><button data-mode="draw">Draw</button><button data-mode="select">Select</button></div><button id="loop">Loop</button><button id="undo" aria-label="Undo">${icon('<path d="M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-4"/>')}</button><button id="redo" aria-label="Redo">${icon('<path d="M16 5l4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h4"/>')}</button></div>
    </div>
  </main>
  <main id="library">
    <div class="seg wide" id="library-tools">
      <button id="import" aria-label="Import files">${icon('<path d="M9 18V6l9-2v7"/><circle cx="6.5" cy="18" r="2.5"/><path d="M18 15v6M15 18h6"/>')}</button>
      <button id="import-folder" aria-label="Import a folder">${icon('<path d="M3 18V6a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM12 10.500v5M9.5 13h5"/>')}</button>
      <button data-latch="delete" aria-label="Delete loops">${icon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>')}</button>
      <button data-latch="rename" aria-label="Rename loops">${icon('<path d="M4 20l1-4L16.5 4.500a2 2 0 0 1 3 3L8 19zM14.5 6.500l3 3"/>')}</button>
    </div>
    <button id="stop-import" hidden></button>
    <p id="picking"></p>
    <div id="list"></div>
    <p id="storage"></p>
    <footer>Sketcher 27 v${__APP_VERSION__} · <a href="./help.html">Help</a> · <a href="./rescue.html">Rescue</a></footer>
    <input id="files" type="file" multiple accept="audio/*,.wav,.wave,.aif,.aiff,.aifc,.mp3" hidden>
    <input id="folder" type="file" webkitdirectory multiple hidden>
  </main>
  <nav>
    <button id="click"><i class="led"></i>Click</button>
    <button id="play"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path class="go" d="M7 4.5v15l12-7.500z"/><rect class="halt" x="6" y="6" width="12" height="12" rx="1.500"/></svg><span>Play</span></button>
    <button id="pos" aria-label="Go to bar"><b>1</b><span class="beats"><i></i><i></i><i></i><i></i></span></button>
  </nav>`;

const el = {
  files: $<HTMLInputElement>('#files'), folder: $<HTMLInputElement>('#folder'), play: $('#play'), click: $('#click'), message: $('#message'), list: $('#list'),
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
    page, mode, range, loop, start: Math.floor(startBar / S.BLOCK_BARS),
  });
  document.querySelectorAll<HTMLElement>('[data-mode]').forEach(b => { if (b.closest('.tools')) b.classList.toggle('on', b.dataset.mode === mode); });
  $('#loop').classList.toggle('on', loop.on);
  drawHistory();
  $('#select-tools').hidden = mode !== 'select';
  document.querySelectorAll<HTMLButtonElement>('[data-do]').forEach(b => { b.disabled = !range || (b.dataset.do === 'paste' && !clip); });
  $('[data-do=extend]').classList.toggle('on', extending);
  panel.draw();
  drawPlayhead();
}

function drawHistory() {
  ($('#undo') as HTMLButtonElement).disabled = !history.canUndo;
  ($('#redo') as HTMLButtonElement).disabled = !history.canRedo;
}

const usedElsewhere = (s: Sample) => projects.filter(p => p.id !== project.id && p.tracks.some(t => t?.sample === s.id));
function deleteText(s: Sample, n: number) {
  const also = [n ? (n > 1 ? `its ${n} tracks` : 'its track') : '', usedElsewhere(s).length ? `its tracks in ${usedElsewhere(s).length} other ${usedElsewhere(s).length > 1 ? 'projects' : 'project'}` : ''].filter(Boolean);
  return `Tap again to delete${also.length ? ` it and ${also.join(' and ')}` : ''}`;
}

function drawLibrary() {
  document.querySelectorAll<HTMLButtonElement>('#library-tools button').forEach(b => {
    b.disabled = !!importing;
    b.classList.toggle('on', !!b.dataset.latch && b.dataset.latch === latch);
    if (b.dataset.latch) b.setAttribute('aria-pressed', String(b.dataset.latch === latch));
  });
  $('#stop-import').hidden = !importing;
  $('#stop-import').textContent = importing ? `${importing.text} Tap to stop` : '';
  $('#picking').textContent = latch === 'delete' ? 'Tap the loop you want to delete' : latch === 'rename' ? 'Tap the loop you want to rename'
    : picking ? `Choose a loop to replace "${picking.sample.name}"` : '';
  el.list.innerHTML = library.map(s => {
    const n = tracks.filter(t => t.sample.id === s.id).length, first = tracks.findIndex(t => t.sample.id === s.id);
    const on = preview?.id === s.id;
    return `<div class="item"><button class="hear${on ? ' on' : ''}" data-hear="${s.id}" aria-label="${on ? 'Stop preview' : 'Preview'}">${on ? '■' : '▶\uFE0E'}</button>
      <button class="loop${armed === s.id ? ' danger' : n ? ` used t${first % 8}` : ''}" data-id="${s.id}">${n && armed !== s.id ? `<small aria-label="In use">✓${n > 1 ? ` ×${n}` : ''}</small>` : ''}<b>${escape(s.name)}</b>
      <span class="${bpmDoubt(s) || keyDoubt(s) ? 'warn' : ''}">${armed === s.id ? deleteText(s, n) : escape(summary(s))}</span></button>
      <button class="plus" data-add="${s.id}" aria-label="Add as a track"${tracks.length >= MAX_TRACKS || latch || picking ? ' disabled' : ''}>${icon('<path d="M12 5v14M5 12h14"/>')}</button></div>`;
  }).join('') || '<p class="blank">No loops yet. Use the first two buttons to import files or a whole folder.</p>';
  const mb = library.reduce((n, s) => n + s.bytes, 0) / 1e6;
  $('#storage').textContent = `${library.length} ${library.length === 1 ? 'loop' : 'loops'}, ${mb.toFixed(1)} MB on this device. `
    + (isProtected ? 'Storage is protected from automatic clearing.' : 'The browser may clear this storage if space runs low, so keep your original files.');
}

function drawPlayhead() {
  const { playing, bar, beat } = player.state;
  grid.playhead(playing ? (bar + beat / 4) / S.BLOCK_BARS : null);
}

let shownPage = 0;
let wasPlaying = false;
function drawPlayer() {
  const { playing, bar, beat } = player.state;
  $('span', el.play).textContent = player.interrupted ? 'Continue' : playing ? 'Stop' : 'Play';
  el.play.classList.toggle('on', playing);
  el.bar.textContent = String((playing ? bar : startBar) + 1);
  el.beats.forEach((b, i) => b.classList.toggle('on', playing && i === beat));
  if (wasPlaying && !playing && preview?.synced) stopPreview();
  wasPlaying = playing;
  // Follow the song from page to page, unless another page was opened on purpose.
  const at = Math.floor(bar / 32);
  if (playing && at !== shownPage && page === shownPage && !range) { page = at; draw(); }
  if (playing) shownPage = at;
  drawPlayhead();
}

/* ---------- Saving ---------- */

const failed = (what: string) => (err: unknown) =>
  say((err as DOMException)?.name === 'QuotaExceededError' ? 'This device is out of storage space for the app.' : `${what}: ${err instanceof Error ? err.message : err}`);

const session = (): Session => ({
  bpm: player.bpm, key: projectKey, keyFrom, bars, sections, loop, start: startBar,
  tracks: tracks.map(t => ({ sample: t.sample.id, volume: t.volume, pan: t.pan, muted: t.muted, solo: t.solo, pitch: t.pitch, cells: t.cells, fx: t.fx })),
});
const edit = (): Edit => ({
  bpm: player.bpm, key: projectKey, keyFrom, bars, sections,
  tracks: tracks.map(({ source: _, sample, ...t }) => ({ ...t, sample: sample.id })),
});
/** Ends an undo step. Changes in quick succession, such as a slider being moved, become one step. */
function mark() {
  if (!loaded) return;
  history.mark(edit());
  drawHistory();
}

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
  mark();
  const p: Project = { ...project, ...session(), updated: Date.now() }, i = projects.findIndex(x => x.id === p.id);
  if (i >= 0 && JSON.stringify({ ...projects[i], updated: 0 }) === JSON.stringify({ ...p, updated: 0 })) return;
  // The list keeps its own copy, so it never changes behind our back.
  if (i >= 0) projects[i] = structuredClone(p); else projects.push(structuredClone(p));
  store.saveProject(p).catch(failed('Could not save'));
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
  mark();
  putSong(s);
  mark();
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
  strokeStart: mark,
  paint(y, x, on) {
    if (tracks[y].cells[x] === on) return;
    tracks[y].cells = tracks[y].cells.map((v, i) => (i === x ? on : v));
    pushPlan();
    draw();
  },
  strokeEnd() { mark(); saveSession(); },
  select(r) {
    if (extending && range) {
      r = { top: Math.min(range.top, r.top), bottom: Math.max(range.bottom, r.bottom), from: Math.min(range.from, r.from), to: Math.max(range.to, r.to) };
    }
    range = r;
    draw();
  },
  openTrack: i => panel.show(i),
  openLoops: () => { say(''); go('library'); },
  mute(i) { mark(); tracks[i].muted = !tracks[i].muted; pushGains(); mark(); saveSession(); draw(); },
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
    const t: Track = { sample: s, source, volume: 0.9, pan: 0, muted: false, solo: false, pitch: freshPitch(), fx: freshFx(), cells: S.row(), ...saved, slot };
    tracks.push(t);
    range = null;
    player.setFx(t.slot, t.fx);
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
    mark();
    saveSession();
  } catch (err) {
    failed(`Could not open "${s.name}"`)(err);
  }
}

/** Adds a loop as the lowest track, with no blocks on. The first track also sets the project's tempo and key. */
let adding = false;
async function addFromLibrary(s: Sample) {
  if (adding) return;
  adding = true;
  const first = !tracks.length, before = tracks.length;
  say('');
  mark();
  await addTrack(s);
  adding = false;
  if (tracks.length > before) {
    const f = fitOf(s), key = loopKey(s), set: string[] = [];
    if (first) {
      setBpm(projectBpm(bpmOf(f.frames, f.bars, SAMPLE_RATE)));
      set.push(`${fmt(player.bpm)} BPM${bpmDoubt(s) ? ' (estimated)' : ''}`);
    }
    // After a drum loop, the first loop with a key still gets to set it.
    if ((first || !projectKey) && key.type === 'tonal' && key.key && key.level !== 'low') {
      setProjectKey(key.key, s.id);
      set.push(`${keyName(key.key)}${keyDoubt(s) ? ' (estimated)' : ''}`);
    }
    say(`Added as track ${tracks.length}.${set.length ? ` Project set to ${set.join(', ')}.` : ''}`);
  }
  mark();
  draw();
  drawLibrary();
}

function removeTrack(t: Track) {
  mark();
  tracks = tracks.filter(x => x !== t);
  player.setVoice(t.slot, null);
  player.setFx(t.slot, freshFx()); // fades out its tails
  range = null;
  pushGains();
  pushPlan();
  mark();
  saveSession();
}

/** Brings back an earlier state. Tracks that stayed keep playing without a break. */
let restoring = false;
async function restore(step: () => Edit | null) {
  if (restoring) return;
  restoring = true;
  try {
    const e = step();
    if (!e) return;
    const found: [Track | undefined, Edit['tracks'][number], Sample, Float32Array[]][] = [];
    for (const t of e.tracks) {
      const s = library.find(x => x.id === t.sample);
      if (s) found.push([tracks.find(x => x.slot === t.slot), t, s, await load(s)]);
    }
    player.setBpm(e.bpm);
    projectKey = e.key;
    keyFrom = e.keyFrom;
    for (const t of tracks) if (!e.tracks.some(x => x.slot === t.slot)) { player.setVoice(t.slot, null); player.setFx(t.slot, freshFx()); }
    tracks = found.map(([old, t, sample, source]) => Object.assign(old ?? {} as Track, t, { sample, source }));
    range = null;
    tracks.forEach(t => { player.setFx(t.slot, t.fx); pushVoice(t); });
    pushGains();
    putSong({ bars: e.bars, sections: e.sections, rows: tracks.map(t => t.cells) });
    drawLibrary();
  } catch (err) {
    failed('Could not undo')(err);
  } finally {
    restoring = false;
  }
}

function setPitch(i: number, change: (t: Track) => Pitch) {
  const t = tracks[i];
  t.pitch = change(t);
  pushVoice(t, 200);
  saveSession();
  draw();
}

function pushFx(t: Track) {
  player.setFx(t.slot, t.fx);
  saveSession();
  panel.draw();
}
const gaterSheet = new GaterSheet();
const effectSheet = new EffectSheet();

const panel = new TrackPanel({
  info(i) {
    const t = tracks[i];
    return t ? {
      name: t.sample.name, summary: `${summary(t.sample)} · ${speed(t.sample)}`, volume: t.volume, pan: t.pan, muted: t.muted, solo: t.solo,
      effects: effectText(t.fx),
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
  effect(i, id) {
    const t = tracks[i], changed = () => pushFx(t);
    if (id === 'gater') gaterSheet.show(t.sample.name, t.fx.gater, changed); else effectSheet.show(id, t.sample.name, t.fx, changed);
  },
  toggleEffect(i, id) { tracks[i].fx[id].on = !tracks[i].fx[id].on; pushFx(tracks[i]); },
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
  const heard = preview?.synced && library.find(s => s.id === preview!.id);
  if (heard) load(heard).then(source => { if (preview?.synced && preview.id === heard.id) previewInSync(heard, source); }).catch(() => {});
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

function deleteLoop(s: Sample) {
  if (preview?.id === s.id) stopPreview();
  library = library.filter(x => x !== s);
  if (keyFrom === s.id) keyFrom = null;
  tracks.filter(t => t.sample.id === s.id).forEach(removeTrack);
  for (const p of usedElsewhere(s)) {
    p.tracks = p.tracks.filter(t => t?.sample !== s.id);
    if (p.keyFrom === s.id) p.keyFrom = null;
    store.saveProject(p).catch(failed('Could not save'));
  }
  store.remove(s.id).catch(failed('Could not delete'));
  // Its tracks cannot come back.
  history.reset(edit());
  writeSession();
  draw();
  drawLibrary();
}

const renameSheet = new Sheet('<input class="name-in" maxlength="80" autocomplete="off" autocorrect="off" aria-label="Loop name"><button class="save">Save name</button><p class="note"></p>');
renameSheet.title = 'Rename loop';
const renameInput = $<HTMLInputElement>('.name-in', renameSheet.body);
let renaming: Sample | null = null;
renameInput.onkeydown = e => { if (e.key === 'Enter') $('.save', renameSheet.body).click(); };
$('.save', renameSheet.body).onclick = () => {
  const s = renaming, name = renameInput.value.trim();
  renameSheet.close();
  if (!s || !name || name === s.name) return;
  s.file ??= s.name;
  s.name = name;
  store.save(s).catch(failed('Could not save'));
  draw();
  drawLibrary();
};
function renameLoop(s: Sample) {
  renaming = s;
  renameInput.value = s.name;
  $('.note', renameSheet.body).textContent = `File: ${s.file ?? s.name}. The name also changes on its tracks. BPM and key stay as they are.`;
  renameSheet.open();
  renameInput.focus();
}

const editor = new Editor({
  changed(s) {
    store.save(s).catch(failed('Could not save'));
    if (s.id === keyFrom && keyOf(s)) setProjectKey(keyOf(s), s.id);
    tracks.forEach(t => { if (t.sample.id === s.id) pushVoice(t, 250); });
    draw();
    drawLibrary();
  },
  remove: deleteLoop,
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

/* ---------- Projects ---------- */

const newest = () => [...projects].sort((a, b) => b.updated - a.updated)[0] as Project | undefined;
function freshProject(): Project {
  let n = projects.length + 1;
  while (projects.some(p => p.name === `Project ${n}`)) n++;
  return { id: crypto.randomUUID(), name: `Project ${n}`, created: Date.now(), updated: Date.now(), bpm: 120, tracks: [] };
}

/** One thing at a time, with errors shown where the user is looking. */
let changing = false;
async function projectJob(what: string, work: () => Promise<unknown>) {
  if (changing) return;
  changing = true;
  projectSheet.status('One moment…');
  try {
    await work();
    projectSheet.status('');
  } catch (err) {
    projectSheet.status((err as DOMException)?.name === 'QuotaExceededError' ? 'This device is out of storage space for the app.' : `${what}: ${err instanceof Error ? err.message : err}`);
  } finally {
    changing = false;
    projectSheet.draw();
  }
}
async function switchTo(p: Project) {
  say('');
  await openProject(p);
  view = 'grid';
  draw();
  projectSheet.close();
}

const shareSheet = new ShareSheet();
const projectSheet: ProjectSheet = new ProjectSheet({
  current: () => project.id,
  list: () => [...projects].sort((a, b) => b.updated - a.updated),
  open(id) {
    const p = projects.find(x => x.id === id);
    if (id === project.id || !p) projectSheet.close(); else void projectJob('Could not open the project', () => switchTo(p));
  },
  create: () => void projectJob('Could not make a project', () => switchTo(freshProject())),
  rename(name) { project.name = name; writeSession(); },
  duplicate: () => void projectJob('Could not duplicate', async () => {
    writeSession();
    const base = `${project.name.replace(/ copy( \d+)?$/, '')} copy`;
    let name = base;
    for (let n = 2; projects.some(p => p.name === name); n++) name = `${base} ${n}`;
    await switchTo({ ...structuredClone(projects.find(p => p.id === project.id)!), id: crypto.randomUUID(), name, created: Date.now() });
    say(`This is now "${name}". The original is untouched.`);
  }),
  remove: id => void projectJob('Could not delete', async () => {
    projects = projects.filter(p => p.id !== id);
    if (id === project.id) {
      // Keeps the deleted project from being saved again.
      loaded = false;
      await openProject(newest() ?? freshProject());
    }
    await store.removeProject(id);
  }),
  export: () => exportSheet.show(),
  backup: () => void projectJob('Could not make the backup', async () => {
    writeSession();
    const p = projects.find(x => x.id === project.id)!, used = library.filter(s => p.keyFrom === s.id || p.tracks.some(t => t?.sample === s.id));
    const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    const file = new File([await writeBackup(p, used, store.file)], `${fileName(p.name)} backup ${day}.zip`, { type: 'application/zip' });
    await shareSheet.show('Backup', `"${p.name}" with ${used.length} ${used.length === 1 ? 'loop' : 'loops'}. Keep it outside this phone, for example in Google Drive.`, [{ file }], file.name);
  }),
  restore: file => void projectJob('Could not restore', async () => {
    const { project: p, added } = await readBackup(file, library, async (s, data) => { await store.add(s, data); library.push(s); }, () => crypto.randomUUID());
    library.sort((a, b) => b.added - a.added);
    if (projects.some(x => x.name === p.name)) p.name = `${p.name} restored`;
    await switchTo(p);
    say(`Restored "${p.name}"${added.length ? ` and ${added.length} ${added.length === 1 ? 'loop' : 'loops'}` : ''}.`);
  }),
});

/* ---------- Export ---------- */

const niceName = (s: Sample) => s.name.replace(/\.[A-Za-z0-9]{2,4}$/, '').replace(/_/g, ' ');
const soundsIn = (t: Track, from: number, to: number) => t.cells.slice(Math.floor(from / S.BLOCK_BARS), Math.ceil(to / S.BLOCK_BARS)).some(Boolean);
const lastBar = () => {
  const end = bars / S.BLOCK_BARS;
  return Math.max(0, ...tracks.filter(audible).map(t => t.cells.slice(0, end).lastIndexOf(true) + 1)) * S.BLOCK_BARS;
};

/** Removes files of earlier exports. They were only kept to be shared. */
async function clearExports() {
  try {
    const root = await navigator.storage.getDirectory(), names: string[] = [];
    for await (const name of (root as unknown as { keys(): AsyncIterable<string> }).keys()) if (name.startsWith('export-')) names.push(name);
    for (const n of names) await root.removeEntry(n, { recursive: true }).catch(() => {});
  } catch { /* no file access, nothing to remove */ }
}

let stopExport: (() => void) | null = null;
const exportSheet = new ExportSheet(() => ({
  bars, used: lastBar(), loop: loop.on ? [loop.from * S.BLOCK_BARS, loop.to * S.BLOCK_BARS] : null,
  describe: (from, to) => {
    const there = tracks.filter(t => soundsIn(t, from, to)), heard = there.filter(audible).length;
    return { seconds: ((to - from) * framesPerBar(player.bpm, SAMPLE_RATE)) / SAMPLE_RATE, tracks: heard, muted: there.length - heard };
  },
}), c => void runExport(c), () => stopExport?.());

async function runExport(c: ExportChoice) {
  if (stopExport) return;
  let stopped = false, worker: Worker | null = null, lock: { release(): Promise<void> } | null = null;
  let abort = () => {};
  stopExport = () => { stopped = true; worker?.terminate(); abort(); };
  exportSheet.status('');
  exportSheet.progress({ text: 'Preparing the loops…', value: 0 });
  stopPreview();
  player.halt();
  try {
    // Keeps the screen on where that is possible.
    lock = await (navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen').catch(() => null) ?? null;
    await clearExports();
    const bpm = player.bpm, chosen = tracks.filter(t => audible(t) && soundsIn(t, c.from, c.to));
    const done = new Map<string, Float32Array[]>(), loops: { channels: Float32Array[]; bars: number }[] = [];
    for (const [i, t] of chosen.entries()) {
      const fit = fitOf(t.sample), type = typeOf(t.sample), shift = pitchOf(t).shift, id = [t.sample.id, shift].join();
      if (!done.has(id)) done.set(id, await stretcher.run({
        channels: takeRegion(t.source, fit.frames, SAMPLE_RATE), sourceFrames: fit.frames,
        outFrames: loopFrames(fit.bars, bpm, SAMPLE_RATE), character: type, shift, sampleRate: SAMPLE_RATE,
      }));
      if (stopped) return;
      loops.push({ channels: done.get(id)!, bars: fit.bars });
      exportSheet.progress({ text: 'Preparing the loops…', value: (0.1 * (i + 1)) / chosen.length });
    }
    const title = fileName(project.name), whole = c.from === 0 && c.to === lastBar(), part = whole ? '' : ` bars ${c.from + 1}-${c.to}`;
    const info = `${fmt(bpm)} BPM${projectKey ? ` ${keyName(projectKey).replace('♯', '#').replace('♭', 'b')}` : ''}${part}`;
    const stemNames = chosen.map(t => `${title} - ${String(tracks.indexOf(t) + 1).padStart(2, '0')} ${fileName(niceName(t.sample))} - ${info}.wav`);
    const request: ExportRequest = {
      dir: `export-${Date.now()}`, mixName: `${title} - Mix - ${info}.wav`, stemNames,
      job: {
        sampleRate: SAMPLE_RATE, bpm, from: c.from, to: c.to, tail: c.tail, mix: c.mix, stems: !c.stems && !c.live ? 'none' : c.effects ? 'effects' : 'dry',
        tracks: chosen.map((t, i) => ({ loop: loops[i], cells: t.cells, gain: gainOf(t), fx: t.fx })),
      },
    };
    const files = await new Promise<Exported[]>((ok, fail) => {
      abort = () => fail(new Error('stopped'));
      worker = new ExportWorker();
      worker.onerror = () => fail(new Error('the export stopped unexpectedly'));
      worker.onmessage = (e: MessageEvent<ExportEvent>) => {
        const m = e.data;
        if ('progress' in m) exportSheet.progress({ text: `Rendering, ${Math.round(m.progress * 100)}%`, value: 0.1 + 0.9 * m.progress });
        else if ('files' in m) ok(m.files); else fail(new Error(m.error));
      };
      worker.postMessage(request, [...new Set(loops.flatMap(l => l.channels.map(x => x.buffer as ArrayBuffer)))]);
    });
    const folder = files.some(f => !f.blob) ? await (await navigator.storage.getDirectory()).getDirectoryHandle(request.dir) : null;
    const all = [];
    for (const f of files) all.push({ crc: f.crc, file: new File([f.blob ?? await (await folder!.getFileHandle(f.name)).getFile()], f.name, { type: 'audio/wav' }) });
    const ready: { file: File; crc?: number }[] = c.stems ? [...all] : all.slice(0, c.mix ? 1 : 0);
    if (c.live) {
      const arranged = { ...song(), sections: visibleSections() };
      const parts = all.slice(c.mix ? 1 : 0).map((x, i) => ({ name: niceName(chosen[i].sample), number: tracks.indexOf(chosen[i]) + 1, data: x.file, crc: x.crc, clips: clipsOf(arranged, tracks.indexOf(chosen[i]), c.from, c.to) }));
      const name = `${title} - ${info}`;
      ready.push({ file: new File([await liveProject(name, bpm, SAMPLE_RATE, parts, projectKey, markersOf(arranged, c.from, c.to))], `${name} - Ableton Live.zip`, { type: 'application/zip' }) });
    }
    if (stopped) return;
    const seconds = (all[0].file.size - 44) / 6 / SAMPLE_RATE, loud = files.filter(f => f.over);
    exportSheet.close();
    await shareSheet.show('Export ready', `${ready.length} ${ready.length === 1 ? 'file' : 'files'}, ${ready.length > 1 ? 'each ' : ''}${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')} long.`
      + (loud.length ? ` Too loud and slightly distorted: ${loud.map(f => f.name.split(' - ')[1]).join(', ')}. Lower the volume of the track and export again.` : ''), ready, `${title} - ${info}.zip`);
  } catch (err) {
    if (!stopped) exportSheet.status(`The export did not work: ${err instanceof Error ? err.message : err}`);
  } finally {
    (worker as Worker | null)?.terminate();
    void lock?.release().catch(() => {});
    stopExport = null;
    exportSheet.progress(null);
  }
}

/* ---------- Library ---------- */

function stopPreview() {
  if (!preview) return;
  if (preview.synced) player.setVoice(PREVIEW, null); else player.stopRaw();
  preview = null;
  drawLibrary();
}

function previewInSync(s: Sample, source: Float32Array[]) {
  player.setVoice(PREVIEW, { sample: s.id, source, fit: fitOf(s), type: typeOf(s), shift: pitchState(freshPitch(), loopKey(s), projectKey).shift, gain: [0.8, 0.8] });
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
    if (mine.synced) previewInSync(s, source); else player.playRaw(takeRegion(source, fitOf(s).frames, SAMPLE_RATE));
  } catch (err) {
    if (preview === mine) stopPreview();
    failed(`Could not play "${s.name}"`)(err);
  }
}

/** Folders hold all kinds of files, so only audio is taken, in name order. */
function importFolder(all: File[]) {
  const audio = all.filter(f => /\.(wav|wave|aiff?|aifc|mp3)$/i.test(f.name) && !f.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (audio.length) void importFiles(audio); else say('No WAV, AIFF or MP3 files in that folder.');
}

async function importFiles(files: File[]) {
  const problems: string[] = [];
  let added = 0;
  say('');
  for (const [n, file] of files.entries()) {
    if (importing?.stop) break;
    importing = { text: `Importing ${n + 1} of ${files.length}.`, stop: false };
    if (n % 10 === 0) drawLibrary(); else $('#stop-import').textContent = `${importing.text} Tap to stop`;
    if (library.some(s => (s.file ?? s.name) === file.name && s.bytes === file.size)) { problems.push(`${file.name}: already imported.`); continue; }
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
  const stopped = importing?.stop;
  importing = null;
  if (added) isProtected = await protect(true);
  const more = problems.length - 8;
  say([`${stopped ? 'Stopped. ' : ''}Imported ${added} ${added === 1 ? 'loop' : 'loops'}.`, ...problems.slice(0, 8), more > 0 ? `And ${more} more files were skipped.` : ''].filter(Boolean).join('\n'));
  $('#library').scrollTop = 0;
  drawLibrary();
}

/* ---------- Events ---------- */

function go(to: typeof view, pick: typeof picking = null) {
  if (to === 'grid') stopPreview();
  view = to;
  picking = pick;
  latch = armed = null;
  if (to === 'library') $('#library').scrollTop = 0;
  draw();
  drawLibrary();
}

el.play.onclick = () => {
  if (preview && !preview.synced) {
    // The preview carries on, now in the project's tempo and key.
    const s = library.find(x => x.id === preview!.id)!, mine = preview;
    player.stopRaw();
    load(s).then(source => { if (preview === mine) { mine.synced = true; previewInSync(s, source); } }).catch(failed(`Could not play "${s.name}"`));
  }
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
$('#undo').onclick = () => { mark(); void restore(() => history.undo()); };
$('#redo').onclick = () => { mark(); void restore(() => history.redo()); };
$('#menu').onclick = () => { writeSession(); projectSheet.show(); };

$('#import').onclick = () => el.files.click();
$('#import-folder').onclick = () => el.folder.click();
$('#stop-import').onclick = () => { if (importing) importing.stop = true; };
document.querySelectorAll<HTMLElement>('[data-latch]').forEach(b => {
  b.onclick = () => {
    latch = latch === b.dataset.latch ? null : b.dataset.latch as typeof latch;
    armed = null;
    picking = null;
    say('');
    drawLibrary();
  };
});
el.folder.onchange = () => { const list = [...(el.folder.files ?? [])]; el.folder.value = ''; importFolder(list); };
el.files.onchange = () => { const list = [...(el.files.files ?? [])]; el.files.value = ''; if (list.length) void importFiles(list); };
el.list.onclick = async e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  const s = library.find(x => x.id === (b?.dataset.hear ?? b?.dataset.add ?? b?.dataset.id));
  if (!s) return;
  if (b!.dataset.hear) return void togglePreview(s);
  if (b!.dataset.add) return void addFromLibrary(s);
  if (latch === 'rename') return renameLoop(s);
  if (latch === 'delete') {
    if (armed === s.id) { armed = null; deleteLoop(s); } else { armed = s.id; drawLibrary(); }
    return;
  }
  if (picking === null) return editor.show(s);
  const target = picking;
  picking = null;
  await replaceLoop(target, s);
  go('grid');
};
player.onChange = draw;
player.onState = drawPlayer;
player.onMessage = say;
document.addEventListener('visibilitychange', () => { if (document.hidden) writeSession(); });
document.addEventListener('gesturestart', e => e.preventDefault());

/* ---------- Start ---------- */

/** Puts a saved project on the screen and into the player. */
async function openProject(p: Project) {
  writeSession();
  loaded = false;
  clearTimeout(saveTimer);
  stopPreview();
  player.halt();
  tracks.forEach(t => { player.setVoice(t.slot, null); player.setFx(t.slot, freshFx()); });
  tracks = [];
  project = { id: p.id, name: p.name, created: p.created };
  player.setBpm(p.bpm);
  projectKey = p.key ?? null;
  keyFrom = p.keyFrom ?? null;
  bars = p.bars ?? 32;
  sections = p.sections ?? [];
  loop = p.loop ?? { on: false, from: 0, to: 1 };
  startBar = p.start ?? 0;
  page = Math.floor(startBar / 32);
  mode = 'draw';
  range = clip = picking = latch = armed = null;
  extending = false;
  let missing = 0;
  // One after the other, to keep the order and spare memory.
  for (const t of structuredClone(p.tracks)) {
    const s = t && library.find(x => x.id === t.sample);
    if (!t || !s) { missing++; continue; }
    const { sample: _, ...saved } = t;
    await addTrack(s, { ...saved, pitch: t.pitch ?? freshPitch(), fx: readFx(t.fx), cells: t.cells ?? S.row(true) });
  }
  if (missing) say(`${missing} ${missing === 1 ? 'track' : 'tracks'} could not be opened, because the loop is no longer here.`);
  loaded = true;
  history.reset(edit());
  pushPlan();
  store.setCurrent(p.id).catch(failed('Could not save'));
  writeSession();
  draw();
  drawLibrary();
  drawPlayer();
}

async function start() {
  void clearExports();
  const [samples, saved, last] = await Promise.all([store.samples(), store.projects(), store.current()]);
  library = samples.sort((a, b) => b.added - a.added);
  projects = saved;
  isProtected = await protect(false);
  if (projects.length) return openProject(projects.find(p => p.id === last) ?? newest()!);
  const old = await store.session();
  if (old) return openProject({ ...freshProject(), ...old });
  for (const [demo, name, make] of [['chords', 'Demo chords 100 BPM', demoChords], ['drums', 'Demo drums 124 BPM', demoDrums]] as const) {
    const audio = make(SAMPLE_RATE);
    const auto = await analyzer.run({ name, channels: audio, sampleRate: SAMPLE_RATE });
    const s: Sample = { id: `demo-${demo}`, name, added: demo === 'drums' ? 1 : 0, bytes: 0, frames: audio[0].length, auto, manual: {}, demo };
    await store.add(s);
    library.unshift(s);
  }
  const demo = (id: string) => ({ sample: id, volume: 0.9, muted: false, cells: S.row(true) });
  await openProject({ ...freshProject(), tracks: [demo('demo-drums'), demo('demo-chords')] });
}

draw();
drawLibrary();
drawPlayer();
start().catch(failed('Could not open the saved loops')).finally(() => { draw(); drawLibrary(); drawPlayer(); });

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
// For index.html: everything above worked. Must stay the last line.
document.documentElement.dataset.started = '';
