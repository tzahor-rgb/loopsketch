import type { FxId } from '../lib/fx';
import { keyName, type Key } from '../lib/keys';
import { MAX_SHIFT, type PitchState } from '../lib/keysync';
import { $, escape } from './dom';
import { Sheet } from './sheet';

export interface TrackInfo {
  name: string; summary: string;
  volume: number; pan: number; muted: boolean; solo: boolean;
  effects: { id: FxId; name: string; on: boolean; text: string }[];
  key: Key | null; drums: boolean; pitch: PitchState; last: number | null;
}
export interface TrackActions {
  info(i: number): TrackInfo | null;
  volume(i: number, v: number): void;
  pan(i: number, v: number): void;
  mute(i: number): void;
  solo(i: number): void;
  lock(i: number): void;
  shift(i: number, by: number): void;
  setShift(i: number, to: number): void;
  effect(i: number, id: FxId): void;
  toggleEffect(i: number, id: FxId): void;
  edit(i: number): void;
  replace(i: number): void;
  fill(i: number, on: boolean): void;
  remove(i: number): void;
}

const LOCK = (closed: boolean) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="${closed ? 'M8 11V8a4 4 0 0 1 8 0v3' : 'M8 11V7a4 4 0 0 1 7.6-1.7'}"/></svg>`;
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** Sound, key and blocks of one track. */
export class TrackPanel {
  private track = -1;
  private armed = false;
  private readonly sheet = new Sheet(`
    <p class="note info"></p>
    <div class="field"><div class="label"><span>Volume</span><em class="vol-text"></em></div><input class="vol" type="range" min="0" max="1" step="0.01" aria-label="Volume"></div>
    <div class="field"><div class="label"><span>Pan</span><em class="pan-text"></em></div><input class="pan" type="range" min="-1" max="1" step="0.05" aria-label="Pan"></div>
    <div class="seg wide"><button class="mute">Mute</button><button class="solo">Solo</button></div>
    <div class="field pitch"><div class="label"><span>Key</span></div>
      <div class="row"><button class="lock"></button><p class="key-line"></p></div>
      <div class="shift"><button data-s="-12">−12</button><button data-s="-1" aria-label="Down one semitone">−</button><output></output><button data-s="1" aria-label="Up one semitone">+</button><button data-s="12">+12</button><button class="reset">Reset</button></div>
      <button class="last"></button></div>
    <div class="field"><div class="label"><span>Effects</span></div><div class="effects"></div></div>
    <div class="field"><div class="label"><span>Loop</span></div><div class="seg wide"><button class="edit">Edit loop</button><button class="replace">Replace loop</button></div></div>
    <div class="field"><div class="label"><span>Blocks</span></div><div class="seg wide"><button class="fill">Fill all</button><button class="clear">Clear all</button></div></div>
    <button class="remove">Remove track</button>`);

  constructor(private act: TrackActions) {
    const r = this.sheet.body;
    const on = (sel: string, f: () => void) => { $(sel, r).onclick = () => { this.armed = false; f(); this.draw(); }; };
    $('.vol', r).oninput = e => { this.act.volume(this.track, Number((e.target as HTMLInputElement).value)); this.draw(); };
    $('.pan', r).oninput = e => {
      const v = Number((e.target as HTMLInputElement).value);
      this.act.pan(this.track, Math.abs(v) < 0.08 ? 0 : v);
      this.draw();
    };
    on('.mute', () => this.act.mute(this.track));
    on('.solo', () => this.act.solo(this.track));
    on('.lock', () => this.act.lock(this.track));
    r.querySelectorAll<HTMLElement>('[data-s]').forEach(b => { b.onclick = () => { this.act.shift(this.track, Number(b.dataset.s)); this.draw(); }; });
    on('.reset', () => this.act.setShift(this.track, 0));
    on('.last', () => this.act.setShift(this.track, this.act.info(this.track)?.last ?? 0));
    $('.effects', r).onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (b?.dataset.fx) this.act.effect(this.track, b.dataset.fx as FxId);
      if (b?.dataset.power) { this.act.toggleEffect(this.track, b.dataset.power as FxId); this.draw(); }
    };
    $('.edit', r).onclick = () => this.act.edit(this.track);
    $('.replace', r).onclick = () => { this.close(); this.act.replace(this.track); };
    on('.fill', () => this.act.fill(this.track, true));
    on('.clear', () => this.act.fill(this.track, false));
    $('.remove', r).onclick = () => {
      if (!this.armed) { this.armed = true; return this.draw(); }
      this.close();
      this.act.remove(this.track);
    };
  }

  show(i: number) { this.track = i; this.armed = false; this.sheet.open(); this.draw(); }
  close() { this.sheet.close(); }

  draw() {
    if (!this.sheet.isOpen) return;
    const t = this.act.info(this.track), r = this.sheet.body;
    if (!t) return this.close();
    this.sheet.title = t.name;
    this.sheet.root.classList.add('tinted');
    this.sheet.root.style.setProperty('--c', `var(--c${this.track % 8})`);
    $('.info', r).textContent = t.summary;
    $<HTMLInputElement>('.vol', r).value = String(t.volume);
    $('.vol-text', r).textContent = `${Math.round(t.volume * 100)}%`;
    $<HTMLInputElement>('.pan', r).value = String(t.pan);
    $('.pan-text', r).textContent = t.pan === 0 ? 'Center' : `${Math.round(Math.abs(t.pan) * 100)}% ${t.pan < 0 ? 'left' : 'right'}`;
    $('.mute', r).classList.toggle('on', t.muted);
    $('.solo', r).classList.toggle('on', t.solo);

    $('.effects', r).innerHTML = t.effects.map(x => `<button class="power${x.on ? ' on' : ''}" data-power="${x.id}" aria-label="${x.name} ${x.on ? 'off' : 'on'}">${x.on ? 'On' : 'Off'}</button>
      <button class="effect" data-fx="${x.id}"><b>${x.name}</b><span>${escape(x.text)}</span></button>`).join('');

    const p = t.pitch, lock = $('.lock', r);
    lock.innerHTML = LOCK(p.locked);
    lock.classList.toggle('on', p.locked);
    lock.setAttribute('aria-label', p.locked ? 'Unlock from project key' : 'Lock to project key');
    const line = $('.key-line', r);
    line.classList.toggle('warn', p.locked && (p.reason === 'unknown-key' || p.reason === 'unsure-key'));
    const moved = t.key ? (p.shift ? `${keyName(t.key)} → ${keyName(p.result)}` : keyName(t.key)) : t.drums ? 'No key' : 'Key unknown';
    line.innerHTML = p.reason === 'unknown-key' ? 'Key unknown, not transposed. Set it in Edit loop.'
      : p.reason === 'unsure-key' ? `${escape(keyName(t.key))}? Not sure, so not transposed. Confirm it in Edit loop.`
        : p.reason === 'no-project-key' ? `${escape(moved)}<br>Choose a project key to transpose`
          : `${escape(moved)}<br>${p.shift ? `${signed(p.shift)} ${Math.abs(p.shift) === 1 ? 'semitone' : 'semitones'}` : 'Original pitch'}${p.locked ? ', follows project' : ', manual'}`;
    $('.shift', r).hidden = p.locked;
    $('.shift output', r).textContent = signed(p.shift);
    r.querySelectorAll<HTMLButtonElement>('[data-s]').forEach(b => { b.disabled = Math.abs(p.shift + Number(b.dataset.s)) > MAX_SHIFT; });
    $<HTMLButtonElement>('.reset', r).disabled = p.shift === 0;
    $('.last', r).hidden = p.locked || t.last === null || t.last === p.shift;
    $('.last', r).textContent = `Use last manual shift (${signed(t.last ?? 0)})`;
    $('.remove', r).textContent = this.armed ? 'Tap again to remove' : 'Remove track';
    $('.remove', r).classList.toggle('danger', this.armed);
  }
}
