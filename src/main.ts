import './style.css';
import { AudioOut, decode, SAMPLE_RATE, Stretcher, type PlayerState } from './engine/audio';
import type { Loop } from './engine/core';
import type { Character } from './engine/stretch';
import { bpmOf, clampBpm, guessLoop, loopFrames, MAX_BPM, MIN_BPM, TapTempo } from './lib/bars';
import { demoChords, demoDrums } from './lib/demo';

declare const __APP_VERSION__: string;

const TRACKS = 2;
const MAX_SECONDS = 90;
const MAX_LOOP_BARS = 32;

interface Track {
  id: number;
  name: string;
  source: Float32Array[];
  frames: number;
  bars: number;
  sure: boolean;
  character: Character;
  volume: number;
  muted: boolean;
}

const tracks: (Track | null)[] = Array(TRACKS).fill(null);
const busy: string[] = Array(TRACKS).fill('');
let bpm = 120;
let click = false;
let player: PlayerState = { playing: false, bar: 0, beat: 0, swapping: false };
let nextId = 0;

const out = new AudioOut(TRACKS);
const stretcher = new Stretcher();
const tap = new TapTempo();

/* ---------- UI skeleton ---------- */

const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
$('#app').innerHTML = `
  <header>
    <div class="tempo">
      <button id="down" aria-label="Slower">−</button>
      <label><input id="bpm" inputmode="decimal" autocomplete="off" aria-label="BPM"><span>BPM</span></label>
      <button id="up" aria-label="Faster">+</button>
      <button id="tap">Tap</button>
    </div>
    <input id="slider" type="range" min="${MIN_BPM}" max="${MAX_BPM}" step="1" aria-label="Tempo">
  </header>
  <main>${Array.from({ length: TRACKS }, (_, i) => `
    <section class="track" data-t="${i}">
      <div class="head"><strong class="name"></strong><button class="pick">Choose file</button></div>
      <p class="info"></p>
      <div class="controls">
        <div class="row"><span>Bars</span>
          <div class="bars"><button class="half" aria-label="Half the bars">÷2</button><button class="less" aria-label="One bar less">−</button><output class="count"></output><button class="more" aria-label="One bar more">+</button><button class="double" aria-label="Double the bars">×2</button></div>
        </div>
        <div class="row"><span>Stretch for</span>
          <div class="seg"><button data-c="tonal">Tonal</button><button data-c="drums">Drums</button></div>
        </div>
        <div class="row"><button class="mute">Mute</button><input class="vol" type="range" min="0" max="1" step="0.01" aria-label="Volume"></div>
        <button class="match"></button>
      </div>
      <input class="file" type="file" hidden>
    </section>`).join('')}
    <p id="message" role="status"></p>
    <footer>Stage 1 test · v${__APP_VERSION__} · files are not saved yet</footer>
  </main>
  <nav>
    <button id="click">Click</button>
    <button id="play">Play</button>
    <div id="pos"><b>1</b><span class="beats"><i></i><i></i><i></i><i></i></span></div>
  </nav>`;

const el = {
  bpm: $<HTMLInputElement>('#bpm'), slider: $<HTMLInputElement>('#slider'),
  play: $('#play'), click: $('#click'), message: $('#message'),
  bar: $('#pos b'), beats: [...document.querySelectorAll<HTMLElement>('.beats i')],
};
const cards = [...document.querySelectorAll<HTMLElement>('.track')];

const say = (text = '') => { el.message.textContent = text; };
const fmt = (n: number) => String(Math.round(n * 100) / 100);

function draw() {
  if (document.activeElement !== el.bpm) el.bpm.value = fmt(bpm);
  el.slider.value = String(bpm);
  el.click.classList.toggle('on', click);
  cards.forEach((card, i) => {
    const t = tracks[i];
    card.classList.toggle('empty', !t);
    $('.name', card).textContent = t?.name ?? `Track ${i + 1}`;
    $('.pick', card).textContent = t ? 'Replace' : 'Choose file';
    const info = $('.info', card);
    info.classList.toggle('warn', !!t && !t.sure && !busy[i]);
    if (!t) { info.textContent = busy[i] || 'WAV, AIFF or MP3'; return; }
    const source = bpmOf(t.frames, t.bars, SAMPLE_RATE);
    const change = Math.round((bpm / source - 1) * 100);
    info.textContent = busy[i] || (t.sure ? '' : 'Check the bar count. ')
      + `Original ${fmt(source)} BPM, now ${change === 0 ? 'unchanged' : change > 0 ? `${change}% faster` : `${-change}% slower`}`;
    $('.count', card).textContent = String(t.bars);
    ($('.half', card) as HTMLButtonElement).disabled = t.bars % 2 !== 0;
    ($('.double', card) as HTMLButtonElement).disabled = t.bars * 2 > MAX_LOOP_BARS;
    ($('.less', card) as HTMLButtonElement).disabled = t.bars <= 1;
    ($('.more', card) as HTMLButtonElement).disabled = t.bars >= MAX_LOOP_BARS;
    card.querySelectorAll<HTMLElement>('.seg button').forEach(b => b.classList.toggle('on', b.dataset.c === t.character));
    $('.mute', card).classList.toggle('on', t.muted);
    $<HTMLInputElement>('.vol', card).value = String(t.volume);
    const match = $<HTMLButtonElement>('.match', card);
    match.textContent = `Set project to ${fmt(source)} BPM (hear original)`;
    match.disabled = source < MIN_BPM || source > MAX_BPM;
  });
}

function drawPlayer() {
  el.play.textContent = player.playing ? 'Stop' : 'Play';
  el.play.classList.toggle('on', player.playing);
  el.bar.textContent = String(player.bar + 1);
  el.beats.forEach((b, i) => b.classList.toggle('on', player.playing && i === player.beat));
}

/* ---------- Rendering ---------- */

const keyOf = (t: Track, atBpm: number) => [t.id, t.bars, t.character, atBpm].join('|');
/** What the player holds, or what is ready to be handed to it. */
const sent: string[] = Array(TRACKS).fill('');
const ready: ({ key: string; loop: Loop } | null)[] = Array(TRACKS).fill(null);
let sentBpm = 0;
let working = false;
let timer = 0;

/** Slider drags settle for a moment before the heavy work starts. */
function renderSoon(delay = 0) {
  clearTimeout(timer);
  timer = window.setTimeout(renderAll, delay);
}

/** Renders everything that is out of date, then swaps all tracks at the same bar line. */
async function renderAll() {
  if (working) return;
  working = true;
  try {
    for (let again = true; again;) {
      again = false;
      const goal = bpm;
      for (let i = 0; i < TRACKS; i++) {
        const t = tracks[i];
        if (!t) continue;
        const key = keyOf(t, goal);
        if (sent[i] === key || ready[i]?.key === key) continue;
        ready[i] = null;
        busy[i] = 'Rendering…';
        draw();
        const channels = await stretcher.render({
          channels: t.source, sourceFrames: t.frames, outFrames: loopFrames(t.bars, goal, SAMPLE_RATE),
          character: t.character, sampleRate: SAMPLE_RATE,
        });
        busy[i] = '';
        ready[i] = { key, loop: { channels, bars: t.bars } };
        if (bpm !== goal || (tracks[i] && keyOf(tracks[i]!, goal) !== key)) { again = true; break; }
      }
      // A track that was handled early in the pass may have been edited since.
      if (!again) again = bpm !== goal || tracks.some((t, i) => t && sent[i] !== keyOf(t, goal) && ready[i]?.key !== keyOf(t, goal));
    }
    handOver();
  } catch (err) {
    busy.fill('');
    say(`Could not render the loop: ${err instanceof Error ? err.message : err}`);
  } finally {
    working = false;
    draw();
  }
}

/** Gives finished loops to the player. Buffers are moved, not copied. */
function handOver() {
  if (!out.alive) return;
  const loops = tracks.map((t, i) => {
    const r = ready[i];
    if (!t || !r || r.key !== keyOf(t, bpm)) return undefined;
    sent[i] = r.key;
    ready[i] = null;
    return r.loop;
  });
  if (loops.every(l => !l) && sentBpm === bpm) return;
  sentBpm = bpm;
  out.send({ type: 'update', update: { bpm, loops } });
}

const sendGain = (i: number) => {
  const t = tracks[i];
  if (t) out.send({ type: 'gain', track: i, gain: t.muted ? 0 : t.volume ** 2 });
};

/* ---------- Actions ---------- */

function setBpm(value: number) {
  if (!Number.isFinite(value)) return draw();
  bpm = clampBpm(value);
  draw();
  renderSoon(250);
}

function setTrack(i: number, name: string, source: Float32Array[], character: Character) {
  const guess = guessLoop(name, source[0].length, SAMPLE_RATE);
  tracks[i] = { id: nextId++, name, source, ...guess, character, volume: tracks[i]?.volume ?? 0.9, muted: false };
  sendGain(i);
  draw();
  renderSoon();
}

async function importFile(i: number, file: File) {
  say();
  busy[i] = 'Reading file…';
  draw();
  try {
    let source: Float32Array[];
    try {
      source = await decode(await file.arrayBuffer());
    } catch {
      return say(`Safari could not decode "${file.name}". Try a WAV version of it.`);
    }
    const seconds = source[0].length / SAMPLE_RATE;
    if (seconds > MAX_SECONDS) return say(`"${file.name}" is ${Math.round(seconds)} seconds long. Loops can be up to ${MAX_SECONDS} seconds.`);
    if (seconds < 0.3) return say(`"${file.name}" is too short to be a loop.`);
    setTrack(i, file.name, source, /drum|beat|perc|kick|hat|snare|clap|break|top/i.test(file.name) ? 'drums' : 'tonal');
  } finally {
    if (busy[i] === 'Reading file…') busy[i] = '';
    draw();
  }
}

let starting = false;
async function togglePlay() {
  if (player.playing) {
    if (out.contextState !== 'running') {
      // Interrupted while playing: continue from the same place.
      const fresh = await out.ensure();
      if (fresh) await start(true);
      return;
    }
    return out.send({ type: 'stop' });
  }
  await start(false);
}

async function start(fresh: boolean) {
  if (starting) return;
  starting = true;
  try {
    fresh = (await out.ensure()) || fresh;
    if (fresh) {
      sent.fill('');
      sentBpm = 0;
      tracks.forEach((_, i) => sendGain(i));
      out.send({ type: 'click', on: click });
    }
    say();
    clearTimeout(timer);
    await renderAll();
    while (working) await new Promise(r => setTimeout(r, 30));
    handOver();
    out.send({ type: 'play' });
  } catch (err) {
    say(`Audio could not start: ${err instanceof Error ? err.message : err}`);
  } finally {
    starting = false;
  }
}

/* ---------- Events ---------- */

el.play.onclick = () => void togglePlay();
el.click.onclick = () => { click = !click; out.send({ type: 'click', on: click }); draw(); };
$('#down').onclick = () => setBpm(bpm - 1);
$('#up').onclick = () => setBpm(bpm + 1);
$('#tap').onpointerdown = e => { const v = tap.tap(e.timeStamp); if (v) setBpm(v); };
el.slider.oninput = () => setBpm(Number(el.slider.value));
el.bpm.onfocus = () => el.bpm.select();
el.bpm.onkeydown = e => { if (e.key === 'Enter') el.bpm.blur(); };
el.bpm.onblur = () => { const v = parseFloat(el.bpm.value.replace(',', '.')); setBpm(v > 0 ? v : bpm); };

cards.forEach((card, i) => {
  const file = $<HTMLInputElement>('.file', card);
  $('.pick', card).onclick = () => file.click();
  file.onchange = () => { const f = file.files?.[0]; file.value = ''; if (f) void importFile(i, f); };
  const setBars = (f: (bars: number) => number) => () => {
    const t = tracks[i]!;
    t.bars = Math.min(MAX_LOOP_BARS, Math.max(1, f(t.bars)));
    t.sure = true;
    draw();
    renderSoon(250);
  };
  $('.half', card).onclick = setBars(b => b / 2);
  $('.double', card).onclick = setBars(b => b * 2);
  $('.less', card).onclick = setBars(b => b - 1);
  $('.more', card).onclick = setBars(b => b + 1);
  card.querySelectorAll<HTMLElement>('.seg button').forEach(b => {
    b.onclick = () => { tracks[i]!.character = b.dataset.c as Character; draw(); renderSoon(); };
  });
  $('.mute', card).onclick = () => { tracks[i]!.muted = !tracks[i]!.muted; sendGain(i); draw(); };
  $('.vol', card).oninput = e => { tracks[i]!.volume = Number((e.target as HTMLInputElement).value); sendGain(i); };
  $('.match', card).onclick = () => { const t = tracks[i]!; setBpm(bpmOf(t.frames, t.bars, SAMPLE_RATE)); };
});

out.onState = s => {
  if (s.playing !== player.playing || s.bar !== player.bar || s.beat !== player.beat) { player = s; drawPlayer(); }
};
out.onContext = state => {
  if (!player.playing) return;
  if (state === 'running') say();
  else say('Audio was interrupted. Tap Continue.');
  el.play.textContent = state === 'running' ? 'Stop' : 'Continue';
};
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && player.playing && out.contextState !== 'running') void out.resume();
});
document.addEventListener('gesturestart', e => e.preventDefault());

/* ---------- Start ---------- */

setTrack(0, 'Demo drums 124 BPM', demoDrums(SAMPLE_RATE), 'drums');
setTrack(1, 'Demo chords 100 BPM', demoChords(SAMPLE_RATE), 'tonal');
drawPlayer();

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
