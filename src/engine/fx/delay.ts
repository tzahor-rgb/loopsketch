import { CUTS, DELAY_TIMES, MAX_FEEDBACK, type DelaySettings } from '../../lib/fx';
import { Blend, pole, QUIET, Tap, TINY, type SongPos } from './common';

const SIZE = 1 << 17; // 2.7 s, more than half a bar at 60 BPM
const MASK = SIZE - 1;

/** Synced echoes. The filters sit inside the loop, so every repeat gets thinner. */
export class Delay {
  private s: DelaySettings | null = null;
  private readonly blend: Blend;
  private readonly tap: Tap;
  private bufL: Float32Array | null = null;
  private bufR: Float32Array | null = null;
  private at = 0;
  private feedback = 0;
  private cross = 0;
  private lp = 1;
  private hp = 0;
  private lpL = 0; private lpR = 0; private hpL = 0; private hpR = 0;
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

  set(s: DelaySettings) {
    this.s = s;
    this.blend.set(s.on, s.mix);
    if (s.on) {
      this.bufL ??= new Float32Array(SIZE);
      this.bufR ??= new Float32Array(SIZE);
      if (this.idle) this.feed = 0;
      this.idle = false;
    }
  }

  reset() {
    this.clear();
    this.blend.snap();
    this.feed = 1;
    this.idle = !this.s?.on;
  }

  clear() {
    if (this.dirty) { this.bufL!.fill(0); this.bufR!.fill(0); }
    this.dirty = false;
    this.lpL = this.lpR = this.hpL = this.hpR = 0;
    this.fresh = true;
    this.quietFor = 0;
  }

  /** True when no echo is left to hear. */
  get quiet() { return this.idle || !this.dirty || this.quietFor > Math.max(this.tap.a, this.tap.b) + 4800; }

  process(l: Float32Array, r: Float32Array, len: number, pos: SongPos) {
    const s = this.s;
    if (!s || this.idle) return;
    const L = this.bufL!, R = this.bufR!, b = this.blend, tap = this.tap, step = b.step;
    tap.set(Math.min(SIZE - 1, Math.round(DELAY_TIMES[s.time] * pos.exactBar)), this.fresh);
    const fbTo = Math.min(MAX_FEEDBACK, s.feedback), crossTo = s.pingPong ? 1 : 0;
    const lpTo = s.highCut >= CUTS.highOff ? 1 : pole(s.highCut, this.sampleRate);
    const hpTo = s.lowCut <= CUTS.lowOff ? 0 : pole(s.lowCut, this.sampleRate);
    if (this.fresh) { this.feedback = fbTo; this.cross = crossTo; this.lp = lpTo; this.hp = hpTo; this.fresh = false; }
    let { at, feedback: fb, cross, feed, lp, hp, lpL, lpR, hpL, hpR } = this;
    const slow = 1 / (this.sampleRate * 0.02);
    let peak = 0;
    for (let k = 0; k < len; k++) {
      let a = L[(at - tap.a) & MASK], c = R[(at - tap.a) & MASK];
      if (tap.x < 1) {
        a = a * tap.x + L[(at - tap.b) & MASK] * (1 - tap.x);
        c = c * tap.x + R[(at - tap.b) & MASK] * (1 - tap.x);
        tap.next();
      }
      lp += (lpTo - lp) * step;
      hp += (hpTo - hp) * step;
      // Even when switched off, what the filter still holds has to drain.
      const keep = 1 - Math.max(hp, 0.0005);
      lpL += (a - lpL) * lp + TINY;
      lpR += (c - lpR) * lp + TINY;
      hpL = hpL * keep + lpL * hp;
      hpR = hpR * keep + lpR * hp;
      const wl = lpL - hpL, wr = lpR - hpR;
      fb += (fbTo - fb) * step;
      cross += (crossTo - cross) * step;
      const x = l[k], y = r[k];
      if (feed < 1) feed = Math.min(1, feed + slow);
      const ix = x * feed, iy = y * feed;
      // Ping-pong: mono in on the left, then every repeat changes sides.
      L[at] = (1 - cross) * (ix + fb * wl) + cross * ((ix + iy) / 2 + fb * wr);
      R[at] = (1 - cross) * (iy + fb * wr) + cross * fb * wl;
      at = (at + 1) & MASK;
      b.next();
      l[k] = x * b.dry + wl * b.wet;
      r[k] = y * b.dry + wr * b.wet;
      peak = Math.max(peak, Math.abs(wl), Math.abs(wr), Math.abs(x), Math.abs(y));
    }
    this.at = at; this.feedback = fb; this.cross = cross; this.feed = feed; this.lp = lp; this.hp = hp;
    this.lpL = lpL; this.lpR = lpR; this.hpL = hpL; this.hpR = hpR;
    this.dirty = true;
    this.quietFor = peak > QUIET ? 0 : this.quietFor + len;
    if (b.settle()) { this.idle = true; this.clear(); }
  }
}
