import { GATE_RATES, isTriplet, stepCount, type GaterSettings } from '../../lib/fx';

/** Where in the song a piece of audio lies. */
export interface SongPos {
  bar: number;
  /** Frame within the bar, and the bar's length. */
  frame: number;
  barFrames: number;
}

/** First frame of a step within its bar. Every second step moves with the swing. */
export function stepStart(k: number, perBar: number, swing: number, barFrames: number) {
  return Math.round(((k + (k % 2 ? 2 * swing - 1 : 0)) * barFrames) / perBar);
}

/**
 * Volume gate driven by the position in the song, never by its own clock.
 * All movement goes through a ramp of at least 1 ms, so nothing can click.
 */
export class Gater {
  private s: GaterSettings | null = null;
  /** Ramp position: 1 = open. */
  private ramp = 1;
  private wet = 0;
  private depth = 1;

  constructor(private readonly sampleRate: number) {}

  set(s: GaterSettings) { this.s = s; }
  /** True while it changes the sound, including the fade after switching off. */
  get active() { return !!this.s && (this.s.on || this.wet > 0); }

  /** Before playback starts: nothing to fade from. */
  reset() {
    this.wet = this.s?.on ? 1 : 0;
    this.depth = this.s?.depth ?? 1;
    this.ramp = 0;
  }

  process(l: Float32Array, r: Float32Array, len: number, pos: SongPos) {
    const s = this.s;
    if (!s) return;
    const perBar = GATE_RATES[s.rate];
    const count = stepCount(s.rate);
    const swing = isTriplet(s.rate) ? 0.5 : s.swing;
    const patternBars = Math.max(1, count / perBar);
    const offset = (pos.bar % patternBars) * perBar;
    const start = (k: number) => stepStart(k, perBar, swing, pos.barFrames);
    const ms = this.sampleRate / 1000;
    const up = 1 / (Math.max(1, s.attack) * ms);
    const down = 1 / (Math.max(1, s.release) * ms);
    const wetStep = 1 / (10 * ms);
    const smooth = 1 - Math.exp(-1 / (8 * ms));

    let i = 0;
    while (i < len) {
      const f = pos.frame + i;
      let k = Math.floor((f * perBar) / pos.barFrames);
      while (k > 0 && start(k) > f) k--;
      while (k < perBar - 1 && start(k + 1) <= f) k++;
      const from = start(k);
      const next = k === perBar - 1 ? pos.barFrames : start(k + 1);
      const close = from + Math.round((next - from) * s.length);
      const open = s.steps[(offset + k) % count] && f < close;
      const end = Math.min(len, (open ? close : next) - pos.frame);
      for (; i < end; i++) {
        this.ramp = open ? Math.min(1, this.ramp + up) : Math.max(0, this.ramp - down);
        this.wet = s.on ? Math.min(1, this.wet + wetStep) : Math.max(0, this.wet - wetStep);
        this.depth += (s.depth - this.depth) * smooth;
        const x = this.ramp;
        const g = 1 - this.wet * this.depth * (1 - x * x * (3 - 2 * x));
        l[i] *= g;
        r[i] *= g;
      }
    }
  }
}
