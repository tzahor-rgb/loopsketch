import { GATE_PRESETS, GATE_RATES, isTriplet, sameGate, stepCount, type GaterSettings, type GateRate } from '../lib/fx';
import { $ } from './dom';
import { Sheet } from './sheet';

type Knob = 'depth' | 'length' | 'swing' | 'attack' | 'release';
const KNOBS: Record<Knob, { name: string; min: number; max: number; step: number; text: (v: number) => string }> = {
  depth: { name: 'Depth', min: 0, max: 1, step: 0.01, text: v => `${Math.round(v * 100)}%` },
  length: { name: 'Gate length', min: 0.1, max: 1, step: 0.01, text: v => `${Math.round(v * 100)}% of a step` },
  swing: { name: 'Swing', min: 0.5, max: 0.75, step: 0.01, text: v => (v === 0.5 ? 'Straight' : `${Math.round(v * 100)}%`) },
  attack: { name: 'Attack', min: 1, max: 60, step: 1, text: v => `${v} ms` },
  release: { name: 'Release', min: 1, max: 200, step: 1, text: v => `${v} ms` },
};

export class GaterSheet {
  private s!: GaterSettings;
  private changed: () => void = () => {};
  private readonly sheet = new Sheet(`
    <button class="power big"></button>
    <div class="field"><div class="label"><span>Presets</span></div><div class="chips presets">${GATE_PRESETS.map((p, i) => `<button data-preset="${i}">${p.name}</button>`).join('')}</div></div>
    <div class="field"><div class="label"><span>Steps</span><em class="span"></em></div><div class="steps">${Array.from({ length: 16 }, (_, i) => `<i data-step="${i}"></i>`).join('')}</div></div>
    <button class="last wide"></button>
    <div class="field"><div class="label"><span>Rate</span></div><div class="chips">${Object.keys(GATE_RATES).map(r => `<button data-rate="${r}">${r}</button>`).join('')}</div></div>
    ${(Object.keys(KNOBS) as Knob[]).map(k => `<div class="field knob-${k}"><div class="label"><span>${KNOBS[k].name}</span><em></em></div>
      <input data-knob="${k}" type="range" min="${KNOBS[k].min}" max="${KNOBS[k].max}" step="${KNOBS[k].step}" aria-label="${KNOBS[k].name}"></div>`).join('')}`);

  constructor() {
    const r = this.sheet.body;
    const edit = (f: () => void) => { f(); this.draw(); this.changed(); };
    $('.power', r).onclick = () => edit(() => { this.s.on = !this.s.on; });
    $('.last', r).onclick = () => edit(() => { this.s.last = !this.s.last; });
    r.querySelectorAll<HTMLElement>('[data-preset]').forEach(b => {
      // Picking a preset means wanting to hear it.
      b.onclick = () => edit(() => Object.assign(this.s, structuredClone(GATE_PRESETS[Number(b.dataset.preset)].settings), { on: true }));
    });
    r.querySelectorAll<HTMLElement>('[data-rate]').forEach(b => { b.onclick = () => edit(() => { this.s.rate = b.dataset.rate as GateRate; }); });
    r.querySelectorAll<HTMLInputElement>('[data-knob]').forEach(k => { k.oninput = () => edit(() => { this.s[k.dataset.knob as Knob] = Number(k.value); }); });

    const pad = $('.steps', r);
    let value = false, last = -1;
    const at = (e: PointerEvent) => {
      const b = pad.getBoundingClientRect(), n = stepCount(this.s.rate), cols = n / 2;
      const x = Math.max(0, Math.min(cols - 1, Math.floor(((e.clientX - b.left) / b.width) * cols)));
      return (e.clientY - b.top > b.height / 2 ? cols : 0) + x;
    };
    const put = (i: number) => edit(() => { this.s.steps[i] = value; });
    pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); last = at(e); value = !this.s.steps[last]; put(last); };
    pad.onpointermove = e => { if (last < 0) return; const i = at(e); if (i !== last) { last = i; put(i); } };
    pad.onpointerup = pad.onpointercancel = () => { last = -1; };
  }

  /** Edits the given settings in place. */
  show(track: string, s: GaterSettings, changed: () => void) {
    this.s = s;
    this.changed = changed;
    this.sheet.title = `Gater · ${track}`;
    this.sheet.open();
    this.draw();
  }

  private draw() {
    const r = this.sheet.body, s = this.s, n = stepCount(s.rate);
    const power = $('.power', r);
    power.textContent = s.on ? 'Gater is on' : 'Gater is off';
    power.classList.toggle('on', s.on);
    const last = $('.last', r);
    last.textContent = s.last ? 'Gate comes last: chops echoes and reverb' : 'Gate comes first: echoes and reverb ring on';
    last.classList.toggle('on', !!s.last);
    last.setAttribute('aria-pressed', String(!!s.last));
    r.querySelectorAll<HTMLElement>('[data-preset]').forEach((b, i) => b.classList.toggle('on', sameGate(GATE_PRESETS[i].settings, s)));
    r.querySelectorAll<HTMLElement>('[data-rate]').forEach(b => b.classList.toggle('on', b.dataset.rate === s.rate));
    $('.steps', r).style.gridTemplateColumns = `repeat(${n / 2}, 1fr)`;
    const perBeat = isTriplet(s.rate) ? 3 : 4;
    r.querySelectorAll<HTMLElement>('[data-step]').forEach((b, i) => {
      b.hidden = i >= n;
      b.className = `${s.steps[i] ? 'on' : ''}${i % perBeat === 0 ? ' beat' : ''}`;
    });
    const bars = n / GATE_RATES[s.rate];
    $('.span', r).textContent = `${n} steps, ${bars === 1 ? '1 bar' : bars > 1 ? `${bars} bars` : `1/${1 / bars} bar`}`;
    (Object.keys(KNOBS) as Knob[]).forEach(k => {
      $<HTMLInputElement>(`[data-knob=${k}]`, r).value = String(s[k]);
      $(`.knob-${k} em`, r).textContent = KNOBS[k].text(s[k]);
    });
    // Triplets have no straight pairs to swing.
    $('.knob-swing', r).hidden = isTriplet(s.rate);
  }
}
