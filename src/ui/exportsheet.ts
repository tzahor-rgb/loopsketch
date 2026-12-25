import { $ } from './dom';
import { Sheet } from './sheet';

export interface ExportChoice { from: number; to: number; mix: boolean; stems: boolean; live: boolean; effects: boolean; tail: boolean }
interface Source {
  /** Bars are counted from 0, ends are exclusive. */
  bars: number;
  used: number;
  loop: [number, number] | null;
  /** Seconds and tracks of a range, for the summary. */
  describe(from: number, to: number): { seconds: number; tracks: number; muted: number };
}

export class ExportSheet {
  private src!: Source;
  private range: 'song' | 'loop' | 'custom' = 'song';
  private mix = true;
  private stems = false;
  private live = false;
  private effects = true;
  private tail = true;
  private busy = false;
  private readonly sheet = new Sheet(`
    <div class="setup">
      <div class="field"><div class="label"><span>Bars</span></div>
        <div class="ranges"><button data-range="song"><b>Whole song</b><span></span></button><button data-range="loop"><b>Current loop</b><span></span></button><button data-range="custom"><b>Choose bars</b><span>Type the first and last bar</span></button></div>
        <div class="custom"><label>From bar<input class="num from" inputmode="numeric" autocomplete="off"></label><label>To bar<input class="num to" inputmode="numeric" autocomplete="off"></label></div></div>
      <div class="field"><div class="label"><span>Files</span></div>
        <div class="seg wide"><button class="mix">Mix</button><button class="stems">Stems</button><button class="live">Ableton Live</button></div>
        <button class="stem-fx wide"></button></div>
      <button class="tail wide"></button>
      <p class="note sum"></p>
      <button class="go big"></button>
    </div>
    <div class="working" hidden><p class="info"></p><progress max="1"></progress><button class="cancel wide">Cancel</button><p class="note">Keep the app open and the screen on until this is done.</p></div>
    <p class="status" role="status"></p>`);

  constructor(private readonly source: () => Source, private readonly run: (c: ExportChoice) => void, private readonly stop: () => void) {
    const r = this.sheet.body;
    this.sheet.title = 'Export';
    r.querySelectorAll<HTMLElement>('[data-range]').forEach(b => {
      b.onclick = () => {
        this.range = b.dataset.range as typeof this.range;
        // A loop is normally used as a loop again, so it ends on the bar line.
        this.tail = this.range !== 'loop';
        this.draw();
        if (this.range === 'custom') $<HTMLInputElement>('.from', r).focus();
      };
    });
    const flip = (sel: string, key: 'mix' | 'stems' | 'live' | 'effects' | 'tail') => { $(sel, r).onclick = () => { this[key] = !this[key]; this.draw(); }; };
    flip('.mix', 'mix'); flip('.stems', 'stems'); flip('.live', 'live'); flip('.stem-fx', 'effects'); flip('.tail', 'tail');
    for (const sel of ['.from', '.to']) {
      const input = $<HTMLInputElement>(sel, r);
      input.onfocus = () => input.select();
      input.oninput = () => this.draw();
      input.onkeydown = e => { if (e.key === 'Enter') input.blur(); };
    }
    $('.go', r).onclick = () => { const x = this.bars(); if (typeof x !== 'string') this.run({ from: x[0], to: x[1], mix: this.mix, stems: this.stems, live: this.live, effects: this.effects, tail: this.tail }); };
    $('.cancel', r).onclick = () => this.stop();
    this.sheet.root.addEventListener('close', () => { if (this.busy) this.stop(); });
  }

  show() {
    this.src = this.source();
    const r = this.sheet.body;
    if (this.range === 'loop' && !this.src.loop) this.range = 'song';
    if (this.range !== 'custom') {
      $<HTMLInputElement>('.from', r).value = '1';
      $<HTMLInputElement>('.to', r).value = String(this.src.used || this.src.bars);
    }
    this.status('');
    this.progress(null);
    this.draw();
    this.sheet.open();
  }
  close() { this.busy = false; this.sheet.close(); }
  status(text: string) { $('.status', this.sheet.body).textContent = text; }

  progress(p: { text: string; value: number } | null) {
    const r = this.sheet.body;
    this.busy = !!p;
    $('.setup', r).hidden = !!p;
    $('.working', r).hidden = !p;
    if (p) { $('.working .info', r).textContent = p.text; $<HTMLProgressElement>('progress', r).value = p.value; }
  }

  /** First bar and end, or what is wrong with them. */
  private bars(): [number, number] | string {
    const s = this.src;
    if (this.range === 'song') return s.used ? [0, s.used] : 'The song is empty. Fill some blocks first.';
    if (this.range === 'loop') return s.loop!;
    const r = this.sheet.body, from = Number($<HTMLInputElement>('.from', r).value), to = Number($<HTMLInputElement>('.to', r).value);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to > s.bars) return `Bars go from 1 to ${s.bars}.`;
    return to < from ? 'The last bar comes before the first.' : [from - 1, to];
  }

  private draw() {
    const r = this.sheet.body, s = this.src, x = this.bars();
    const span = (from: number, to: number) => `Bars ${from + 1}–${to}`;
    r.querySelectorAll<HTMLButtonElement>('[data-range]').forEach(b => b.classList.toggle('on', b.dataset.range === this.range));
    $('[data-range=song] span', r).textContent = s.used ? span(0, s.used) : 'Empty';
    $('[data-range=loop] span', r).textContent = s.loop ? span(...s.loop) : 'Loop is off';
    $<HTMLButtonElement>('[data-range=loop]', r).disabled = !s.loop;
    $('.custom', r).hidden = this.range !== 'custom';
    const on = (sel: string, v: boolean, text?: string) => { const b = $(sel, r); b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); if (text) b.textContent = text; };
    on('.mix', this.mix);
    on('.stems', this.stems);
    on('.live', this.live);
    on('.stem-fx', this.effects, `${this.stems ? 'Stems' : 'Tracks'} with${this.effects ? '' : 'out'} effects`);
    $('.stem-fx', r).hidden = !this.stems && !this.live;
    on('.tail', this.tail, this.tail ? 'Echo and reverb ring out after the last bar' : 'Ends exactly on the last bar');
    const go = $<HTMLButtonElement>('.go', r);
    go.disabled = true;
    go.textContent = 'Export';
    const sum = $('.sum', r);
    if (typeof x === 'string') { sum.textContent = x; return; }
    const d = s.describe(...x), n = (this.mix ? 1 : 0) + (this.stems ? d.tracks : 0) + (this.live ? 1 : 0);
    const audio = (this.mix ? 1 : 0) + (this.stems ? d.tracks : 0) + (this.live ? d.tracks : 0);
    if (!d.tracks) { sum.textContent = 'No track can be heard in these bars.'; return; }
    if (!n) { sum.textContent = 'Choose Mix, Stems or Ableton Live.'; return; }
    const time = `${Math.floor(d.seconds / 60)}:${String(Math.round(d.seconds % 60)).padStart(2, '0')}`;
    sum.textContent = `${span(...x)}, ${time}. WAV, 24-bit, 48 kHz, about ${Math.max(1, Math.round(d.seconds * 0.288 * audio))} MB.`
      + (this.stems ? ' All stems start at the first bar and have the same length, silence included.' : '')
      + (this.live ? ' The Live project is a ZIP with a clip for every part that plays. Unpack it on the computer, then open the .als file.' : '')
      + (d.muted ? ` ${d.muted} muted ${d.muted === 1 ? 'track is' : 'tracks are'} left out.` : '');
    go.textContent = n === 1 ? 'Export 1 file' : `Export ${n} files`;
    go.disabled = false;
  }
}
