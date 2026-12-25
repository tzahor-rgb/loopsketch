import { MAX_BPM, MIN_BPM, TapTempo } from '../lib/bars';
import { $, fmt } from './dom';
import { Sheet } from './sheet';

export class TempoSheet {
  private readonly tap = new TapTempo();
  private readonly sheet = new Sheet(`
    <div class="line"><button class="down" aria-label="Slower">−</button><input class="num bpm" inputmode="decimal" autocomplete="off" aria-label="Project BPM"><button class="up" aria-label="Faster">+</button></div>
    <input class="slide" type="range" min="${MIN_BPM}" max="${MAX_BPM}" step="1" aria-label="Project tempo">
    <button class="tap">Tap tempo</button>
    <p class="note">${MIN_BPM} to ${MAX_BPM} BPM. Changes come in on the next bar.</p>`);

  constructor(private get: () => number, private set: (bpm: number) => void) {
    const r = this.sheet.body, input = $<HTMLInputElement>('.bpm', r);
    const put = (v: number) => { if (v > 0) this.set(v); this.draw(); };
    $('.down', r).onclick = () => put(this.get() - 1);
    $('.up', r).onclick = () => put(this.get() + 1);
    $('.slide', r).oninput = e => put(Number((e.target as HTMLInputElement).value));
    $('.tap', r).onpointerdown = e => { const v = this.tap.tap(e.timeStamp); if (v) put(v); };
    input.onfocus = () => input.select();
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } };
    input.onblur = () => put(parseFloat(input.value.replace(',', '.')));
  }
  show() { this.sheet.title = 'Tempo'; this.sheet.open(); this.draw(); }
  private draw() {
    const input = $<HTMLInputElement>('.bpm', this.sheet.body);
    if (document.activeElement !== input) input.value = fmt(this.get());
    $<HTMLInputElement>('.slide', this.sheet.body).value = String(this.get());
  }
}
