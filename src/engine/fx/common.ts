/** Where in the song a piece of audio lies. */
export interface SongPos {
  bar: number;
  /** Frame within the bar, and the bar's length in whole frames. */
  frame: number;
  barFrames: number;
  /** Bar length before rounding, for times that must not change from bar to bar. */
  exactBar: number;
}

/** About -90 dB: below this a tail counts as over. */
export const QUIET = 3e-5;

/** Keeps decaying filters away from denormal numbers, which are very slow. */
export const TINY = 1e-20;

/** Dry and wet levels that glide, so that mix changes and bypass never click. */
export class Blend {
  dry = 1;
  wet = 0;
  private toDry = 1;
  private toWet = 0;
  readonly step: number;
  constructor(sampleRate: number) { this.step = 1 - Math.exp(-1 / (sampleRate * 0.008)); }
  /** The dry sound stays full up to half way, then gives way to the effect. */
  set(on: boolean, mix: number) { this.to(on ? Math.min(1, 2 - 2 * mix) : 1, on ? Math.min(1, 2 * mix) : 0); }
  to(dry: number, wet: number) { this.toDry = dry; this.toWet = wet; }
  snap() { this.dry = this.toDry; this.wet = this.toWet; }
  next() {
    this.dry += (this.toDry - this.dry) * this.step;
    this.wet += (this.toWet - this.wet) * this.step;
  }
  /** Call after a block. True once the effect has fully faded out. */
  settle() {
    if (this.toWet === 0 && this.wet < 1e-5) this.snap();
    return this.wet === 0 && this.toWet === 0;
  }
}

/** Read distance into a delay line. A change fades to the new distance instead of sliding, so pitch stays. */
export class Tap {
  a = 0;
  b = 0;
  /** 1 = only `a` is heard. */
  x = 1;
  private readonly step: number;
  constructor(sampleRate: number) { this.step = 1 / (sampleRate * 0.03); }
  set(frames: number, snap: boolean) {
    if (snap) { this.a = this.b = frames; this.x = 1; } else if (this.x === 1 && frames !== this.a) { this.b = this.a; this.a = frames; this.x = 0; }
  }
  next() { if (this.x < 1) this.x = Math.min(1, this.x + this.step); }
}

/** One-pole coefficient: 0 = nothing passes, 1 = all of it. */
export const pole = (hz: number, sampleRate: number) => 1 - Math.exp((-2 * Math.PI * hz) / sampleRate);
