/** Bar math. Everything assumes 4/4. */
export const MIN_BPM = 60;
export const MAX_BPM = 200;

export const clampBpm = (bpm: number) =>
  Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm * 100) / 100));

export const framesPerBar = (bpm: number, sampleRate: number) => (240 * sampleRate) / bpm;

/** Exact whole-sample length of a loop. */
export const loopFrames = (bars: number, bpm: number, sampleRate: number) =>
  Math.round(bars * framesPerBar(bpm, sampleRate));

export const bpmOf = (frames: number, bars: number, sampleRate: number) =>
  (240 * sampleRate * bars) / frames;

/** Finds a BPM in a file name, but only trusts a bare number if it gives whole bars. */
export function bpmFromName(name: string, seconds: number): number | null {
  const explicit = /(?:^|[^\d.])(\d{2,3}(?:\.\d+)?)[ _-]*bpm/i.exec(name) ?? /bpm[ _-]*(\d{2,3}(?:\.\d+)?)/i.exec(name);
  if (explicit) {
    const v = Number(explicit[1]);
    if (v >= 40 && v <= 240) return v;
  }
  for (const m of name.matchAll(/(?:^|[^\dA-Za-z.])(\d{2,3})(?=$|[^\dA-Za-z])/g)) {
    const v = Number(m[1]);
    const bars = (seconds * v) / 240;
    if (v >= 60 && v <= 200 && Math.round(bars) >= 1 && Math.abs(bars - Math.round(bars)) < 0.02) return v;
  }
  return null;
}

/** First guess at a loop's bar count and how much of the file belongs to the loop. */
export function guessLoop(name: string, frames: number, sampleRate: number): { bars: number; frames: number; sure: boolean } {
  const seconds = frames / sampleRate;
  const bpm = bpmFromName(name, seconds);
  if (bpm) {
    const exact = (seconds * bpm) / 240;
    const nearest = Math.round(exact);
    if (nearest >= 1 && Math.abs(exact - nearest) < 0.02) return { bars: nearest, frames, sure: true };
    // The file has a tail after the last whole bar: cut it off.
    const whole = Math.floor(exact);
    if (whole >= 1) return { bars: whole, frames: Math.min(frames, loopFrames(whole, bpm, sampleRate)), sure: true };
  }
  let bars = 1;
  while (bars < 32 && bpmOf(frames, bars, sampleRate) < 80) bars *= 2;
  return { bars, frames, sure: false };
}

/** Tap tempo: averages recent intervals, restarts after a 2 second pause. */
export class TapTempo {
  private taps: number[] = [];
  tap(ms: number): number | null {
    if (this.taps.length && ms - this.taps[this.taps.length - 1] > 2000) this.taps = [];
    this.taps.push(ms);
    if (this.taps.length > 8) this.taps.shift();
    if (this.taps.length < 3) return null;
    const span = this.taps[this.taps.length - 1] - this.taps[0];
    return clampBpm(Math.round((60000 * (this.taps.length - 1)) / span));
  }
}
