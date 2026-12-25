import { CUTS, reverbSeconds, type ReverbSettings, type ReverbType } from '../../lib/fx';
import { Blend, pole, QUIET, Tap, TINY } from './common';

const LINES = 8;
const SIZE = 1 << 13; // per line, 170 ms
const MASK = SIZE - 1;
const PRE = 1 << 14; // 340 ms
const CONTROL = 32;
/** Line lengths relative to the shortest one, without common multiples. */
const RATIO = [1, 1.173, 1.319, 1.487, 1.663, 1.831, 2.027, 2.213];
const DIFFUSE = [[142, 107, 379, 277], [131, 119, 353, 293]];
/** Shortest line in ms, treble limit in Hz, and movement of the lines in frames. */
const TYPES: Record<ReverbType, { line: number; damp: number; move: number }> = {
  'Small room': { line: 9, damp: 7000, move: 2 },
  Plate: { line: 17, damp: 11000, move: 5 },
  Hall: { line: 31, damp: 5500, move: 9 },
  'Long wash': { line: 43, damp: 4500, move: 14 },
};

/** Feedback delay network: diffused input, eight slowly moving lines, energy-preserving mixing. */
export class Reverb {
  private s: ReverbSettings | null = null;
  /** Type that is sounding. A new one waits until the old one has faded out. */
  private type: ReverbType = 'Hall';
  private readonly blend: Blend;
  private readonly tap: Tap;
  private pre: Float32Array[] = [];
  private lines: Float32Array | null = null;
  private diffuse: Float32Array[][] = [];
  private at = 0;
  private readonly lp = new Float64Array(LINES);
  private readonly len = new Float64Array(LINES);
  private readonly read = new Float64Array(LINES);
  private readonly slide = new Float64Array(LINES);
  private readonly gain = new Float64Array(LINES);
  private readonly out = new Float64Array(LINES);
  private hpL = 0; private hpR = 0;
  private time = 0;
  private toControl = 0;
  private level = 0;
  /** Fades the input in after switching on, or the first echo would start with a click. */
  private feed = 1;
  private quietFor = 0;
  private fresh = true;
  private idle = true;
  private dirty = false;

  constructor(private readonly sampleRate: number) {
    this.blend = new Blend(sampleRate);
    this.tap = new Tap(sampleRate);
  }

  set(s: ReverbSettings) {
    this.s = s;
    if (s.on && !this.lines) {
      this.lines = new Float32Array(LINES * SIZE);
      this.pre = [new Float32Array(PRE), new Float32Array(PRE)];
      this.diffuse = DIFFUSE.map(d => d.map(() => new Float32Array(1024)));
    }
    if (this.idle) this.type = s.type;
    if (s.on && this.idle) { this.feed = 0; this.idle = false; }
    this.aim();
  }

  private aim() {
    const s = this.s!;
    // During a change of type the dry level already goes where it will end up.
    this.blend.set(s.on, s.mix);
    if (s.on && s.type !== this.type) this.blend.to(Math.min(1, 2 - 2 * s.mix), 0);
  }

  reset() {
    this.clear();
    if (this.s) { this.type = this.s.type; this.aim(); }
    this.blend.snap();
    this.feed = 1;
    this.idle = !this.s?.on;
    this.time = 0;
  }

  clear() {
    if (this.dirty) {
      this.lines!.fill(0);
      this.pre.forEach(p => p.fill(0));
      this.diffuse.forEach(d => d.forEach(x => x.fill(0)));
    }
    this.dirty = false;
    this.lp.fill(0);
    this.hpL = this.hpR = 0;
    this.toControl = 0;
    this.fresh = true;
    this.quietFor = 0;
  }

  get quiet() { return this.idle || !this.dirty || this.quietFor > Math.max(this.tap.a, this.tap.b) + SIZE * 2; }

  /** Slow movement and size changes, once per CONTROL frames. */
  private control(s: ReverbSettings) {
    const sr = this.sampleRate, t = TYPES[this.type], seconds = reverbSeconds(this.type, s.size);
    const follow = this.fresh ? 1 : 1 - Math.exp(-CONTROL / (sr * 0.15));
    this.time += CONTROL / sr;
    let kept = 0;
    for (let i = 0; i < LINES; i++) {
      const want = (t.line / 1000) * sr * RATIO[i] * (0.7 + 0.6 * s.size);
      this.len[i] += (want - this.len[i]) * follow;
      const to = this.len[i] + t.move * Math.sin(2 * Math.PI * (0.31 + 0.083 * i) * this.time + i * 2.4);
      if (this.fresh) this.read[i] = to;
      this.slide[i] = (to - this.read[i]) / CONTROL;
      this.gain[i] += (10 ** ((-3 * this.len[i]) / (seconds * sr)) - this.gain[i]) * follow;
      kept += this.gain[i] ** 2 / LINES;
    }
    // Long reverbs collect more sound, so they are turned down to match short ones.
    const level = Math.sqrt(1 - kept) * 1.6;
    this.level = this.fresh ? level : this.level + (level - this.level) * follow;
    this.fresh = false;
  }

  process(l: Float32Array, r: Float32Array, len: number) {
    const s = this.s;
    if (!s || this.idle) return;
    const sr = this.sampleRate, b = this.blend, tap = this.tap, lines = this.lines!, { lp, read, slide, gain, out } = this;
    const [preL, preR] = this.pre, [dl, dr] = this.diffuse;
    tap.set(Math.round((s.preDelay / 1000) * sr), this.fresh);
    const hp = s.lowCut <= CUTS.lowOff ? 0 : pole(s.lowCut, sr);
    // When switched off, what the filter still holds has to drain.
    const keep = hp ? 1 - hp : 0.999;
    const damp = pole(TYPES[this.type].damp, sr);
    const slow = 1 / (sr * 0.02);
    let { at, hpL, hpR, feed } = this;
    let peak = 0;
    for (let k = 0; k < len; k++) {
      if (this.toControl === 0) { this.control(s); this.toControl = CONTROL; }
      this.toControl--;
      const x = l[k], y = r[k], p = at & (PRE - 1);
      if (feed < 1) feed = Math.min(1, feed + slow);
      const ix = x * feed, iy = y * feed;
      hpL = hpL * keep + ix * hp + TINY;
      hpR = hpR * keep + iy * hp + TINY;
      preL[p] = ix - hpL;
      preR[p] = iy - hpR;
      let a = preL[(p - tap.a) & (PRE - 1)], c = preR[(p - tap.a) & (PRE - 1)];
      if (tap.x < 1) {
        a = a * tap.x + preL[(p - tap.b) & (PRE - 1)] * (1 - tap.x);
        c = c * tap.x + preR[(p - tap.b) & (PRE - 1)] * (1 - tap.x);
        tap.next();
      }
      const d = at & 1023;
      for (let q = 0; q < 4; q++) {
        const bl = dl[q], br = dr[q];
        const ol = bl[(d - DIFFUSE[0][q]) & 1023], or = br[(d - DIFFUSE[1][q]) & 1023];
        const vl = a + 0.62 * ol + TINY, vr = c + 0.62 * or + TINY;
        bl[d] = vl; br[d] = vr;
        a = ol - 0.62 * vl;
        c = or - 0.62 * vr;
      }
      const w = at & MASK;
      for (let i = 0; i < LINES; i++) {
        read[i] += slide[i];
        const f = read[i], whole = f | 0, part = f - whole, base = i * SIZE;
        const o = lines[base + ((w - whole) & MASK)] * (1 - part) + lines[base + ((w - whole - 1) & MASK)] * part;
        lp[i] += (o - lp[i]) * damp + TINY;
        out[i] = lp[i] * gain[i];
      }
      const wl = (out[0] - out[2] + out[4] - out[6]) * this.level;
      const wr = (out[1] - out[3] + out[5] - out[7]) * this.level;
      // Fast Hadamard transform: every line feeds all others.
      const a0 = out[0] + out[1], a1 = out[0] - out[1], a2 = out[2] + out[3], a3 = out[2] - out[3];
      const a4 = out[4] + out[5], a5 = out[4] - out[5], a6 = out[6] + out[7], a7 = out[6] - out[7];
      const b0 = a0 + a2, b1 = a1 + a3, b2 = a0 - a2, b3 = a1 - a3, b4 = a4 + a6, b5 = a5 + a7, b6 = a4 - a6, b7 = a5 - a7;
      const h = Math.SQRT1_2 / 2, u = a * 0.5, v = c * 0.5;
      lines[w] = (b0 + b4) * h + u;
      lines[SIZE + w] = (b1 + b5) * h + v;
      lines[2 * SIZE + w] = (b2 + b6) * h - u;
      lines[3 * SIZE + w] = (b3 + b7) * h - v;
      lines[4 * SIZE + w] = (b0 - b4) * h + u;
      lines[5 * SIZE + w] = (b1 - b5) * h + v;
      lines[6 * SIZE + w] = (b2 - b6) * h - u;
      lines[7 * SIZE + w] = (b3 - b7) * h - v;
      at = (at + 1) & (PRE - 1);
      b.next();
      l[k] = x * b.dry + wl * b.wet;
      r[k] = y * b.dry + wr * b.wet;
      peak = Math.max(peak, Math.abs(wl), Math.abs(wr), Math.abs(x), Math.abs(y));
    }
    this.at = at; this.hpL = hpL; this.hpR = hpR; this.feed = feed;
    this.dirty = true;
    this.quietFor = peak > QUIET ? 0 : this.quietFor + len;
    if (b.settle()) {
      this.clear();
      if (s.on && s.type !== this.type) { this.type = s.type; this.feed = 0; this.aim(); } else if (!s.on) { this.idle = true; this.type = s.type; }
    }
  }
}
