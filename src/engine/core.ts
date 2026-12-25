import { framesPerBar } from '../lib/bars';

export interface Loop {
  channels: Float32Array[];
  bars: number;
}
/** `undefined` keeps a track as it is, `null` clears it. */
export interface Update {
  bpm: number;
  loops: (Loop | null | undefined)[];
}

interface OldVoice { loop: Loop; offset: number; gain: number; left: number }

const HEADROOM = 0.5;

/**
 * Sample-counting playback core. Runs inside the AudioWorklet and in tests.
 * Positions are always derived from an anchor bar, never accumulated, so nothing can drift.
 */
export class LoopCore {
  playing = false;
  click = false;
  bar = 0;
  private frame = 0;
  private anchorBar = 0;
  private anchorFrame = 0;
  private bpm = 120;
  private loops: (Loop | null)[];
  private target: number[];
  private gain: number[];
  private pending: Update | null = null;
  private old: OldVoice[] = [];
  private env = 0;
  private stopping = false;
  private readonly fade: number;
  private readonly smooth: number;

  constructor(readonly sampleRate: number, readonly tracks: number) {
    this.loops = Array(tracks).fill(null);
    this.target = Array(tracks).fill(1);
    this.gain = Array(tracks).fill(1);
    this.fade = Math.round(sampleRate * 0.005);
    this.smooth = 1 - Math.exp(-1 / (sampleRate * 0.008));
  }

  /** First frame of a bar on the current tempo grid. */
  barFrame(bar: number) {
    return this.anchorFrame + Math.round((bar - this.anchorBar) * framesPerBar(this.bpm, this.sampleRate));
  }

  get position() {
    const start = this.barFrame(this.bar);
    const beat = Math.floor(((this.frame - start) * 4) / (this.barFrame(this.bar + 1) - start));
    return { bar: this.bar, beat: Math.max(0, Math.min(3, beat)), swapping: !!this.pending };
  }

  setGain(track: number, gain: number) {
    this.target[track] = gain;
    if (!this.playing) this.gain[track] = gain;
  }

  /** While playing, the change lands on the next bar line. */
  update(u: Update) {
    const merged = { bpm: u.bpm, loops: [...(this.pending?.loops ?? Array(this.tracks).fill(undefined))] };
    u.loops.forEach((l, i) => { if (l !== undefined) merged.loops[i] = l; });
    this.pending = merged;
    if (!this.playing) this.applyPending();
  }

  play() {
    this.applyPending();
    this.bar = this.anchorBar = this.anchorFrame = this.frame = 0;
    this.old = [];
    this.gain = [...this.target];
    this.env = 0;
    this.stopping = false;
    this.playing = true;
  }

  stop() {
    if (this.playing) this.stopping = true;
  }

  private offset(loop: Loop, frame: number) {
    const start = this.barFrame(Math.floor(this.bar / loop.bars) * loop.bars);
    return (frame - start) % loop.channels[0].length;
  }

  private applyPending() {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    if (this.playing) {
      p.loops.forEach((l, i) => {
        const cur = this.loops[i];
        if (l === undefined || !cur) return;
        // Let the outgoing loop ring for 5 ms so the swap cannot click.
        const prevBar = Math.floor((this.bar - 1) / cur.bars) * cur.bars;
        this.old.push({ loop: cur, offset: (this.frame - this.barFrame(prevBar)) % cur.channels[0].length, gain: this.gain[i], left: this.fade });
      });
    }
    p.loops.forEach((l, i) => { if (l !== undefined) this.loops[i] = l; });
    this.anchorBar = this.bar;
    this.anchorFrame = this.frame;
    this.bpm = p.bpm;
  }

  process(left: Float32Array, right: Float32Array) {
    left.fill(0);
    right.fill(0);
    const n = left.length;
    let i = 0;
    while (this.playing && i < n) {
      const next = this.barFrame(this.bar + 1);
      const count = Math.min(n - i, next - this.frame);
      this.mix(left, right, i, count);
      i += count;
      this.frame += count;
      if (this.frame === next) {
        this.bar++;
        this.applyPending();
      }
    }
  }

  private mix(left: Float32Array, right: Float32Array, at: number, count: number) {
    for (let t = 0; t < this.tracks; t++) {
      const loop = this.loops[t];
      if (!loop) { this.gain[t] = this.target[t]; continue; }
      const l = loop.channels[0];
      const r = loop.channels[1] ?? l;
      let o = this.offset(loop, this.frame);
      let g = this.gain[t];
      const target = this.target[t];
      for (let k = at; k < at + count; k++) {
        g += (target - g) * this.smooth;
        left[k] += l[o] * g;
        right[k] += r[o] * g;
        if (++o === l.length) o = 0;
      }
      this.gain[t] = Math.abs(target - g) < 1e-5 ? target : g;
    }

    for (const v of this.old) {
      const l = v.loop.channels[0];
      const r = v.loop.channels[1] ?? l;
      for (let k = at; k < at + count && v.left > 0; k++, v.left--) {
        const g = (v.gain * v.left) / this.fade;
        left[k] += l[v.offset] * g;
        right[k] += r[v.offset] * g;
        if (++v.offset === l.length) v.offset = 0;
      }
    }
    if (this.old.length) this.old = this.old.filter(v => v.left > 0);

    if (this.click) this.mixClick(left, right, at, count);

    // 1 ms fade in, 10 ms fade out for play and stop.
    const up = 1 / (this.sampleRate * 0.001);
    const down = 1 / (this.sampleRate * 0.01);
    for (let k = at; k < at + count; k++) {
      this.env = this.stopping ? Math.max(0, this.env - down) : Math.min(1, this.env + up);
      left[k] *= this.env * HEADROOM;
      right[k] *= this.env * HEADROOM;
    }
    if (this.stopping && this.env === 0) this.playing = false;
  }

  private mixClick(left: Float32Array, right: Float32Array, at: number, count: number) {
    const start = this.barFrame(this.bar);
    const beatLen = framesPerBar(this.bpm, this.sampleRate) / 4;
    const len = Math.round(this.sampleRate * 0.03);
    for (let b = 0; b < 4; b++) {
      const from = start + Math.round(b * beatLen);
      const a = Math.max(this.frame, from);
      const z = Math.min(this.frame + count, from + len);
      const w = (2 * Math.PI * (b === 0 ? 1600 : 1000)) / this.sampleRate;
      for (let f = a; f < z; f++) {
        const x = f - from;
        const s = Math.sin(w * x) * Math.exp((-6 * x) / len) * 0.6;
        left[at + f - this.frame] += s;
        right[at + f - this.frame] += s;
      }
    }
  }
}
