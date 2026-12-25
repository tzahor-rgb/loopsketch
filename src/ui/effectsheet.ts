import {
  CUTS, DELAY_PRESETS, DELAY_TIMES, GATE_PRESETS, MAX_FEEDBACK, PHASER_PRESETS, PHASER_RATES, REVERB_PRESETS, reverbSeconds, sameGate, samePreset,
  type Fx, type FxId, type ReverbSettings,
} from '../lib/fx';
import { $ } from './dom';
import { Sheet } from './sheet';

type Id = Exclude<FxId, 'gater'>;
type Values = Record<string, number | string | boolean>;
interface Knob { key: string; name: string; min: number; max: number; step?: number; log?: boolean; text(v: number, all: Values): string; show?(all: Values): boolean }
interface Spec {
  name: string;
  presets: { name: string; settings: object }[];
  presetTitle: string;
  choice?: { key: string; name: string; options: string[] };
  toggle?: { key: string; text(on: boolean): string };
  knobs: Knob[];
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const hz = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`);
const mix: Knob = { key: 'mix', name: 'Mix', min: 0, max: 1, text: pct };
const lowCut: Knob = { key: 'lowCut', name: 'Low cut', min: CUTS.lowOff, max: CUTS.lowMax, log: true, text: v => (v <= CUTS.lowOff ? 'Off' : hz(v)) };

const SPECS: Record<Id, Spec> = {
  phaser: {
    name: 'Phaser', presets: PHASER_PRESETS, presetTitle: 'Presets',
    choice: { key: 'rate', name: 'Sweep length', options: Object.keys(PHASER_RATES) },
    knobs: [
      { key: 'speed', name: 'Speed', min: 0.05, max: 6, log: true, text: v => (v < 1 ? `${(1 / v).toFixed(1)} s per sweep` : `${v.toFixed(1)} per second`), show: s => s.rate === 'Free' },
      { key: 'depth', name: 'Depth', min: 0, max: 1, text: pct },
      { key: 'feedback', name: 'Feedback', min: 0, max: 0.8, text: pct },
      mix,
    ],
  },
  delay: {
    name: 'Delay', presets: DELAY_PRESETS, presetTitle: 'Presets',
    choice: { key: 'time', name: 'Time', options: Object.keys(DELAY_TIMES) },
    toggle: { key: 'pingPong', text: on => `Ping-pong is ${on ? 'on' : 'off'}` },
    knobs: [
      { key: 'feedback', name: 'Feedback', min: 0, max: MAX_FEEDBACK, text: pct },
      mix, lowCut,
      { key: 'highCut', name: 'High cut', min: CUTS.highMin, max: CUTS.highOff, log: true, text: v => (v >= CUTS.highOff ? 'Off' : hz(v)) },
    ],
  },
  reverb: {
    name: 'Reverb', presets: REVERB_PRESETS, presetTitle: 'Type',
    knobs: [
      { key: 'size', name: 'Size', min: 0, max: 1, text: (v, s) => `${reverbSeconds((s as unknown as ReverbSettings).type, v).toFixed(1)} s` },
      mix,
      { key: 'preDelay', name: 'Pre-delay', min: 0, max: 200, step: 1, text: v => `${v} ms` },
      lowCut,
    ],
  },
};

const presetName = (id: Id, s: object) => SPECS[id].presets.find(p => samePreset(p.settings, s))?.name ?? 'Custom';

/** Rows for the track panel, in the order the sound passes through. */
export function effectText(fx: Fx): { id: FxId; name: string; on: boolean; text: string }[] {
  const { gater: g, phaser: p, delay: d, reverb: r } = fx;
  const gate = { id: 'gater' as const, name: 'Trance gater', on: g.on, text: `${GATE_PRESETS.find(x => sameGate(x.settings, g))?.name ?? 'Custom'}, ${g.rate}` };
  const rest = [
    { id: 'phaser' as const, name: 'Phaser', on: p.on, text: `${presetName('phaser', p)}, ${p.rate}` },
    { id: 'delay' as const, name: 'Delay', on: d.on, text: `${presetName('delay', d)}, ${d.time}` },
    { id: 'reverb' as const, name: 'Reverb', on: r.on, text: `${r.type}, ${reverbSeconds(r.type, r.size).toFixed(1)} s` },
  ];
  return g.last ? [...rest, gate] : [gate, ...rest];
}

/** One sheet for phaser, delay and reverb, filled from the tables above. */
export class EffectSheet {
  private readonly sheet = new Sheet('');

  show(id: Id, track: string, fx: Fx, changed: () => void) {
    const spec = SPECS[id], s = fx[id] as unknown as Values, r = this.sheet.body;
    const knobs = spec.knobs;
    r.innerHTML = `
      <button class="power big"></button>
      <div class="field"><div class="label"><span>${spec.presetTitle}</span></div><div class="chips">${spec.presets.map((p, i) => `<button data-preset="${i}">${p.name}</button>`).join('')}</div></div>
      ${spec.choice ? `<div class="field"><div class="label"><span>${spec.choice.name}</span></div><div class="chips">${spec.choice.options.map(o => `<button data-choice="${o}">${o}</button>`).join('')}</div></div>` : ''}
      ${spec.toggle ? '<button class="toggle wide"></button>' : ''}
      ${knobs.map((k, i) => `<div class="field" data-field="${i}"><div class="label"><span>${k.name}</span><em></em></div>
        <input data-knob="${i}" type="range" min="${k.log ? 0 : k.min}" max="${k.log ? 1 : k.max}" step="${k.log ? 0.001 : k.step ?? 0.01}" aria-label="${k.name}"></div>`).join('')}`;

    const draw = () => {
      const power = $('.power', r);
      power.textContent = `${spec.name} is ${s.on ? 'on' : 'off'}`;
      power.classList.toggle('on', !!s.on);
      r.querySelectorAll<HTMLElement>('[data-preset]').forEach((b, i) => {
        const settings = spec.presets[i].settings;
        b.classList.toggle('on', id === 'reverb' ? (settings as ReverbSettings).type === s.type : samePreset(settings, s));
      });
      r.querySelectorAll<HTMLElement>('[data-choice]').forEach(b => b.classList.toggle('on', b.dataset.choice === s[spec.choice!.key]));
      if (spec.toggle) {
        const t = $('.toggle', r), on = !!s[spec.toggle.key];
        t.textContent = spec.toggle.text(on);
        t.classList.toggle('on', on);
      }
      knobs.forEach((k, i) => {
        const field = $(`[data-field="${i}"]`, r), v = s[k.key] as number;
        field.hidden = !!k.show && !k.show(s);
        $<HTMLInputElement>('input', field).value = String(k.log ? Math.log(v / k.min) / Math.log(k.max / k.min) : v);
        $('em', field).textContent = k.text(v, s);
      });
    };
    const edit = (f: () => void) => { f(); draw(); changed(); };
    $('.power', r).onclick = () => edit(() => { s.on = !s.on; });
    // Picking a preset means wanting to hear it.
    r.querySelectorAll<HTMLElement>('[data-preset]').forEach((b, i) => { b.onclick = () => edit(() => Object.assign(s, spec.presets[i].settings, { on: true })); });
    r.querySelectorAll<HTMLElement>('[data-choice]').forEach(b => { b.onclick = () => edit(() => { s[spec.choice!.key] = b.dataset.choice!; }); });
    if (spec.toggle) $('.toggle', r).onclick = () => edit(() => { s[spec.toggle!.key] = !s[spec.toggle!.key]; });
    r.querySelectorAll<HTMLInputElement>('[data-knob]').forEach((input, i) => {
      const k = knobs[i];
      input.oninput = () => edit(() => {
        const v = Number(input.value);
        s[k.key] = !k.log ? v : v >= 1 ? k.max : v <= 0 ? k.min : Number((k.min * (k.max / k.min) ** v).toPrecision(3));
      });
    });
    this.sheet.title = `${spec.name} · ${track}`;
    draw();
    this.sheet.open();
  }
}
