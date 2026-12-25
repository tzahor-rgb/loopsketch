import { PHASER_RATES, type PhaserSettings } from '../../lib/fx';
import { Blend, TINY, type SongPos } from './common';

const STAGES = 6;
const CONTROL = 16; // frames between sweep updates

/** Six allpass stages per side, swept by a sine. Synced sweeps read the song position, so they repeat exactly. */
export class Phaser {
  private s: PhaserSettings | null = null;
  private readonly blend: Blend;
  private readonly z = [new Float64Array(STAGES), new Float64Array(STAGES)];
  private readonly last = [0, 0];
  private readonly coef = [0, 0];
  /** Sweep position, smoothed twice so that jumps in the song only bend it. */
  private readonly lfo = [0, 0];
  private readonly soft = [0, 0];
  private phase = 0;
  private feedback = 0;
  private fresh = true;
  private idle = true;

  constructor(private readonly sampleRate: number) { this.blend = new Blend(sampleRate); }

  set(s: PhaserSettings) {
    this.s = s;
    // Half and half gives the deepest notches, so that is what 100% means.
    this.blend.to(s.on ? 1 - s.mix / 2 : 1, s.on ? s.mix / 2 : 0);
    if (s.on) this.idle = false;
  }

  reset() {
    this.clear();
    this.phase = 0;
    this.blend.snap();
    this.idle = !this.s?.on;
  }

  private clear() {
    this.z.forEach(z => z.fill(0));
    this.last.fill(0);
    this.fresh = true;
  }

  process(l: Float32Array, r: Float32Array, len: number, pos: SongPos) {
    const s = this.s;
    if (!s || this.idle) return;
    const sr = this.sampleRate, bars = PHASER_RATES[s.rate], b = this.blend;
    const follow = 1 - Math.exp(-CONTROL / (sr * 0.01));
    for (let i = 0; i < len; i += CONTROL) {
      const n = Math.min(CONTROL, len - i);
      if (bars) this.phase = ((pos.bar + (pos.frame + i) / pos.barFrames) / bars) % 1;
      else this.phase = (this.phase + (s.speed * n) / sr) % 1;
      const fb0 = this.fresh ? s.feedback : this.feedback, level0 = Math.sqrt(1 - fb0 * fb0);
      this.feedback = this.fresh ? s.feedback : this.feedback + (s.feedback - this.feedback) * follow;
      const dfb = (this.feedback - fb0) / n, dlevel = (Math.sqrt(1 - this.feedback * this.feedback) - level0) / n;
      const dry0 = b.dry, wet0 = b.wet;
      for (let c = 0; c < 2; c++) {
        // Starts at the bottom of the sweep. The right side runs a quarter behind.
        const want = -Math.cos(2 * Math.PI * (this.phase - c / 4)) * s.depth;
        this.soft[c] = this.fresh ? want : this.soft[c] + (want - this.soft[c]) * follow;
        this.lfo[c] = this.fresh ? want : this.lfo[c] + (this.soft[c] - this.lfo[c]) * follow;
        const t = Math.tan((Math.PI * 900 * 2 ** (this.lfo[c] * 2.2)) / sr);
        const to = (t - 1) / (t + 1);
        let a = this.fresh ? to : this.coef[c];
        const da = (to - a) / n;
        this.coef[c] = to;
        const z = this.z[c], x = c ? r : l;
        let y = this.last[c], fb = fb0, level = level0;
        b.dry = dry0;
        b.wet = wet0;
        for (let k = i; k < i + n; k++) {
          a += da;
          fb += dfb;
          level += dlevel;
          y = x[k] * level - fb * y + TINY;
          for (let q = 0; q < STAGES; q++) {
            const o = a * y + z[q];
            z[q] = y - a * o;
            y = o;
          }
          b.next();
          x[k] = x[k] * b.dry + y * b.wet;
        }
        this.last[c] = y;
      }
      this.fresh = false;
    }
    if (b.settle()) { this.idle = true; this.clear(); }
  }
}
