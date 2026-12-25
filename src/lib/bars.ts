/** Bar math. Everything assumes 4/4. */
export const MIN_BPM = 60;
export const MAX_BPM = 200;

export const clampBpm = (bpm: number) =>
  Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm * 100) / 100));

/** A loop's tempo as a project tempo: whole numbers when it is one, halved or doubled into range. */
export function projectBpm(bpm: number) {
  while (bpm < MIN_BPM) bpm *= 2;
  while (bpm > MAX_BPM) bpm /= 2;
  return clampBpm(Math.abs(bpm - Math.round(bpm)) < 0.05 ? Math.round(bpm) : bpm);
}

export const framesPerBar = (bpm: number, sampleRate: number) => (240 * sampleRate) / bpm;

/** Exact whole-sample length of a loop. */
export const loopFrames = (bars: number, bpm: number, sampleRate: number) =>
  Math.round(bars * framesPerBar(bpm, sampleRate));

export const bpmOf = (frames: number, bars: number, sampleRate: number) =>
  (240 * sampleRate * bars) / frames;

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
