import { bpmOf } from '../lib/bars';
import { keyName, relative, ROOTS, sameKey, type Key } from '../lib/keys';
import { fitLoop, LOOP_BPM, MAX_LOOP_BARS, type Level } from '../lib/loop';
import type { Sample } from '../store';
import { SAMPLE_RATE } from '../engine/audio';
import { $, escape, fmt } from './dom';

export interface EditorActions {
  changed(s: Sample): void;
  assign(s: Sample, track: number): void;
  remove(s: Sample): void;
  matchProject(bpm: number): void;
  trackOf(s: Sample): number[];
}

export const origin = (from: 'name' | 'audio', level: Level, manual: boolean) =>
  manual ? { text: 'Set by you', cls: '' }
    : from === 'name' ? { text: level === 'high' ? 'From file name' : 'From file name, check it', cls: level === 'high' ? '' : 'warn' }
      : { text: `Estimated, ${level} confidence`, cls: level === 'high' ? '' : 'warn' };

export const keyGrid = (none: string) => `
  <div class="roots">${ROOTS.map((r, i) => `<button data-root="${i}">${r}</button>`).join('')}</div>
  <div class="seg wide"><button data-mode="major">Major</button><button data-mode="minor">Minor</button><button class="nokey">${none}</button></div>`;

/** Full-screen panel for one loop's BPM, bars, key and type. Every edit applies at once. */
export class Editor {
  private sample: Sample | null = null;
  private armed = false;
  private readonly root = document.createElement('dialog');

  constructor(tracks: number, private act: EditorActions) {
    this.root.className = 'sheet';
    this.root.innerHTML = `
      <div class="sheet-head"><strong class="title"></strong><button class="close">Done</button></div>
      <div class="sheet-body">
        <div class="field"><div class="label"><span>Type</span><em class="type-src"></em></div>
          <div class="seg wide"><button data-type="tonal">Tonal</button><button data-type="drums">Drums</button></div></div>
        <div class="field"><div class="label"><span>Original BPM</span><em class="bpm-src"></em></div>
          <div class="line"><button data-bpm="-1" aria-label="Lower BPM">−</button><input class="num bpm" inputmode="decimal" autocomplete="off" aria-label="Original BPM"><button data-bpm="1" aria-label="Higher BPM">+</button></div>
          <div class="seg wide"><button class="half">Half-time</button><button class="double">Double-time</button></div></div>
        <div class="field"><div class="label"><span>Bars</span><em class="bars-src"></em></div>
          <div class="line"><button data-bars="-1" aria-label="One bar less">−</button><output class="num bars"></output><button data-bars="1" aria-label="One bar more">+</button></div>
          <p class="note region"></p></div>
        <div class="field"><div class="label"><span>Key</span><em class="key-src"></em></div>
          ${keyGrid('Unknown')}
          <p class="note key-note"></p></div>
        <button class="auto">Back to automatic values</button>
        <div class="field"><div class="label"><span>Use on</span></div>
          <div class="seg wide">${Array.from({ length: tracks }, (_, i) => `<button data-track="${i}">Track ${i + 1}</button>`).join('')}</div>
          <button class="match"></button></div>
        <button class="remove">Delete loop</button>
      </div>`;
    document.body.append(this.root);
    this.bind();
  }

  get openId() { return this.root.open ? this.sample?.id : undefined; }

  show(s: Sample) {
    this.sample = s;
    this.armed = false;
    this.draw();
    if (!this.root.open) this.root.showModal();
    $('.sheet-body', this.root).scrollTop = 0;
  }

  close() { if (this.root.open) this.root.close(); }

  private edit(change: (s: Sample) => void) {
    if (!this.sample) return;
    change(this.sample);
    this.armed = false;
    this.draw();
    this.act.changed(this.sample);
  }

  private fit() { return fitLoop(this.sample!.auto, this.sample!.manual, this.sample!.frames, SAMPLE_RATE); }
  private key(): Key | null { const { auto, manual } = this.sample!; return manual.key !== undefined ? manual.key : auto.key; }

  draw() {
    const s = this.sample;
    if (!s) return;
    const { auto, manual } = s;
    const fit = this.fit();
    const type = manual.type ?? auto.type;
    const key = this.key();
    const put = (sel: string, v: { text: string; cls: string }) => { const e = $(sel, this.root); e.textContent = v.text; e.className = `${sel.slice(1)} ${v.cls}`; };
    const each = (sel: string, on: (b: HTMLElement) => boolean) => this.root.querySelectorAll<HTMLElement>(sel).forEach(b => b.classList.toggle('on', on(b)));

    $('.title', this.root).innerHTML = escape(s.name);
    each('[data-type]', b => b.dataset.type === type);
    put('.type-src', { text: manual.type ? 'Set by you' : auto.typeFrom === 'name' ? 'From file name' : 'Estimated', cls: '' });

    const input = $<HTMLInputElement>('input.bpm', this.root);
    if (document.activeElement !== input) input.value = fmt(fit.bpm);
    const derived = !manual.bpm && !!manual.bars && auto.bpmFrom === 'audio';
    put('.bpm-src', derived ? { text: 'From your bar count', cls: '' } : origin(auto.bpmFrom, auto.bpmLevel, !!manual.bpm));
    put('.bars-src', { text: manual.bars ? 'Set by you' : 'From BPM and length', cls: '' });
    $('output.bars', this.root).textContent = String(fit.bars);
    $<HTMLButtonElement>('.half', this.root).disabled = fit.bars % 2 !== 0 || fit.bpm / 2 < LOOP_BPM.min;
    $<HTMLButtonElement>('.double', this.root).disabled = fit.bars * 2 > MAX_LOOP_BARS || fit.bpm * 2 > LOOP_BPM.max;
    const sec = (f: number) => (f / SAMPLE_RATE).toFixed(2);
    const spare = s.frames - fit.frames;
    const region = $('.region', this.root);
    region.textContent = spare === 0 ? `Uses the whole file, ${sec(s.frames)} s.`
      : spare > 0 ? `Uses the first ${sec(fit.frames)} s of ${sec(s.frames)} s.`
        : `The file is ${sec(-spare)} s short, silence is added at the end.`;

    each('[data-root]', b => key?.root === Number(b.dataset.root));
    each('[data-mode]', b => key?.mode === b.dataset.mode);
    $('.nokey', this.root).classList.toggle('on', !key);
    const manualKey = manual.key !== undefined;
    put('.key-src', manualKey ? origin('audio', 'high', true)
      : !auto.key ? { text: type === 'drums' ? 'Not needed for drums' : 'Not found', cls: type === 'drums' ? '' : 'warn' }
        : origin(auto.keyFrom, auto.keyLevel, false));
    $('.key-note', this.root).textContent = !key ? '' : `${keyName(key)}, same notes as ${keyName(relative(key))}`;

    $<HTMLButtonElement>('.auto', this.root).disabled = Object.keys(manual).length === 0;
    const on = this.act.trackOf(s);
    each('[data-track]', b => on.includes(Number(b.dataset.track)));
    const match = $<HTMLButtonElement>('.match', this.root);
    const heard = bpmOf(fit.frames, fit.bars, SAMPLE_RATE);
    match.textContent = `Set project to ${fmt(heard)} BPM`;
    match.disabled = heard < 60 || heard > 200;
    $('.remove', this.root).textContent = this.armed ? 'Tap again to delete' : 'Delete loop';
    $('.remove', this.root).classList.toggle('danger', this.armed);
  }

  private bind() {
    const r = this.root;
    const all = (sel: string, f: (b: HTMLElement) => void) => r.querySelectorAll<HTMLElement>(sel).forEach(b => { b.onclick = () => f(b); });
    $('.close', r).onclick = () => this.close();
    all('[data-type]', b => this.edit(s => { s.manual.type = b.dataset.type as Sample['auto']['type']; }));

    const setBpm = (v: number) => this.edit(s => {
      if (!(v >= LOOP_BPM.min && v <= LOOP_BPM.max)) return;
      s.manual.bpm = Math.round(v * 1000) / 1000;
    });
    all('[data-bpm]', b => { const now = this.fit().bpm, d = Number(b.dataset.bpm); setBpm(d > 0 ? Math.floor(now + 1.001) : Math.ceil(now - 1.001)); });
    const input = $<HTMLInputElement>('input.bpm', r);
    input.onfocus = () => input.select();
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } };
    input.onblur = () => {
      const v = parseFloat(input.value.replace(',', '.'));
      // Closing the keyboard without a change must not turn an estimate into a manual value.
      if (input.value !== fmt(this.fit().bpm)) setBpm(v); else this.draw();
    };
    const scale = (k: number) => () => this.edit(s => {
      const f = this.fit();
      s.manual.bpm = f.bpm * k;
      s.manual.bars = f.bars * k;
    });
    $('.half', r).onclick = scale(0.5);
    $('.double', r).onclick = scale(2);
    all('[data-bars]', b => this.edit(s => { s.manual.bars = Math.min(MAX_LOOP_BARS, Math.max(1, this.fit().bars + Number(b.dataset.bars))); }));

    const setKey = (k: Key | null) => this.edit(s => { if (!sameKey(k, this.key()) || s.auto.keyLevel !== 'high') s.manual.key = k; });
    all('[data-root]', b => setKey({ root: Number(b.dataset.root), mode: this.key()?.mode ?? 'minor' }));
    all('[data-mode]', b => setKey({ root: this.key()?.root ?? 0, mode: b.dataset.mode as Key['mode'] }));
    $('.nokey', r).onclick = () => setKey(null);

    $('.auto', r).onclick = () => this.edit(s => { s.manual = {}; });
    all('[data-track]', b => { this.act.assign(this.sample!, Number(b.dataset.track)); this.draw(); });
    $('.match', r).onclick = () => { const f = this.fit(); this.act.matchProject(bpmOf(f.frames, f.bars, SAMPLE_RATE)); };
    $('.remove', r).onclick = () => {
      if (!this.armed) { this.armed = true; return this.draw(); }
      const s = this.sample!;
      this.close();
      this.act.remove(s);
    };
  }
}
