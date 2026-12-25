import { framesPerBar } from '../lib/bars';
import { barInRun } from '../lib/song';
import type { Fx } from '../lib/fx';
import { FxChain } from './fx/chain';
import { Limiter } from './limiter';

export interface Loop {
  channels: Float32Array[];
  bars: number;
}
/** `undefined` keeps a voice as it is, `null` clears it. */
export interface Update {
  bpm: number;
  loops: (Loop | null | undefined)[];
}
export interface Plan {
  bars: number;
  /** Blocks per voice. `null` = always on. */
  rows: (boolean[] | null)[];
  /** Bars, end exclusive. */
  loop: [number, number] | null;
}

interface Sounding { loop: Loop; start: number; phase: number; age: number; ending: boolean }
/** What happens on the coming bar line. */
interface Next { bar: number; update: Update | null; voices: (Sounding | 'keep' | null)[] }

const HEADROOM = 0.5;

/**
 * Sample-counting playback core. Runs inside the AudioWorklet and in tests.
 * Bar lines are derived from an anchor, never accumulated, so nothing can drift.
 * Changes (blocks, jumps, loop range, new audio) happen on bar lines. They are settled 3 ms earlier,
 * so that whatever stops can fade out before the line and never leaks into the next bar.
 */
export class LoopCore {
  playing = false;
  click = false;
  /** Bar of the song that is sounding. */
  bar = 0;
  private plan: Plan = { bars: 128, rows: [], loop: null };
  private frame = 0;
  /** Bars played since start, and the anchor of the current tempo. */
  private count = 0;
  private anchorCount = 0;
  private anchorFrame = 0;
  private bpm = 120;
  private jumpTo: number | null = null;
  private pending: Update | null = null;
  private readonly loops: (Loop | null)[];
  private readonly voices: (Sounding | null)[];
  private readonly target: [number, number][];
  private readonly gain: [number, number][];
  private next: Next | null = null;
  private env = 0;
  private stopping = false;
  /** After the last bar only echoes and reverb are left, and `playing` is already false. */
  private ringing = false;
  /** For export: receives every track on its own, before the limiter and without its delay. */
  taps: [Float32Array, Float32Array][] | null = null;
  private readonly chains: FxChain[];
  private busL = new Float32Array(128);
  private busR = new Float32Array(128);
  private readonly limiter: Limiter;
  private readonly fade: number;
  private readonly rise: number;
  private readonly smooth: number;

  constructor(readonly sampleRate: number, readonly tracks: number) {
    this.loops = Array(tracks).fill(null);
    this.voices = Array(tracks).fill(null);
    this.target = Array.from({ length: tracks }, () => [1, 1]);
    this.gain = Array.from({ length: tracks }, () => [1, 1]);
    this.chains = Array.from({ length: tracks }, () => new FxChain(sampleRate));
    this.limiter = new Limiter(sampleRate);
    this.fade = Math.round(sampleRate * 0.003);
    this.rise = Math.round(sampleRate * 0.001);
    this.smooth = 1 - Math.exp(-1 / (sampleRate * 0.008));
  }

  /** Constant output delay in frames. */
  get latency() { return this.limiter.delay; }

  /** Something can still be heard, be it only a tail. */
  get active() { return this.playing || this.ringing; }

  private lineFrame(count: number) {
    return this.anchorFrame + Math.round((count - this.anchorCount) * framesPerBar(this.bpm, this.sampleRate));
  }

  get position() {
    const start = this.lineFrame(this.count);
    const beat = Math.floor(((this.frame - start) * 4) / (this.lineFrame(this.count + 1) - start));
    return { bar: this.bar, beat: Math.max(0, Math.min(3, beat)), swapping: !!(this.pending ?? this.next?.update) };
  }

  setGain(track: number, left: number, right: number) {
    this.target[track] = [left, right];
    if (!this.playing && !this.ringing) this.gain[track] = [left, right];
  }

  setPlan(plan: Plan) { this.plan = plan; }

  setFx(track: number, fx: Fx) { this.chains[track].set(fx); }

  /** While playing, the change lands on the next bar line. */
  update(u: Update) {
    const merged = { bpm: u.bpm, loops: [...(this.pending?.loops ?? Array(this.tracks).fill(undefined))] };
    u.loops.forEach((l, i) => { if (l !== undefined) merged.loops[i] = l; });
    this.pending = merged;
    if (!this.playing) this.applyPending();
  }

  /** `solid` leaves out the short fade-in, for exports that start on the first sample. */
  play(bar = 0, solid = false) {
    this.count = this.anchorCount = this.anchorFrame = this.frame = 0;
    if (this.next?.update) this.update(this.next.update);
    this.next = null;
    this.applyPending();
    this.jumpTo = null;
    this.voices.fill(null);
    // Tails of the previous run carry on under the new start.
    if (!this.ringing) {
      this.target.forEach((t, i) => { this.gain[i] = [...t]; });
      this.chains.forEach(c => c.reset());
      this.env = 0;
    }
    if (solid) this.env = 1;
    this.ringing = false;
    this.stopping = false;
    this.playing = true;
    this.settle(Math.max(0, Math.min(this.plan.bars - 1, bar)), 0);
    this.cross();
  }

  /** While playing, moves at the next bar line. */
  jump(bar: number) { if (this.playing) this.jumpTo = bar; }

  stop() { if (this.playing) this.stopping = true; }

  private applyPending() {
    const p = this.pending;
    this.pending = null;
    if (p) this.apply(p);
  }

  private apply(p: Update) {
    p.loops.forEach((l, i) => { if (l !== undefined) this.loops[i] = l; });
    this.anchorCount = this.count;
    this.anchorFrame = this.frame;
    this.bpm = p.bpm;
  }

  /** Decides what every voice does in the coming bar, `count` bars after the start. */
  private settle(bar: number, count: number) {
    const update = this.pending;
    this.pending = null;
    const over = bar >= this.plan.bars;
    const voices = this.voices.map((v, i) => {
      const loop = update?.loops[i] !== undefined ? update.loops[i] : this.loops[i];
      const cells = this.plan.rows[i];
      const run = over || cells === undefined ? -1 : cells === null ? count : barInRun(cells, bar);
      if (!loop || run < 0) return null;
      const phase = run % loop.bars;
      if (v && v.loop === loop && phase === (v.phase + 1) % loop.bars && (!update || update.bpm === this.bpm)) return 'keep' as const;
      return { loop, phase, start: 0, age: 0, ending: false };
    });
    this.voices.forEach((v, i) => { if (v) v.ending = voices[i] !== 'keep'; });
    this.next = { bar, update, voices };
  }

  /** Crosses the bar line. */
  private cross() {
    const { bar, update, voices } = this.next!;
    this.next = null;
    if (update) this.apply(update);
    if (bar >= this.plan.bars) { this.playing = false; this.ringing = !this.stopping; this.voices.fill(null); this.bar = bar; return; }
    this.bar = bar;
    const fpb = framesPerBar(this.bpm, this.sampleRate);
    voices.forEach((n, i) => {
      if (n === 'keep') {
        const v = this.voices[i]!;
        v.phase = (v.phase + 1) % v.loop.bars;
        // Each pass starts exactly on its bar line.
        if (v.phase === 0) v.start = this.frame;
      } else {
        if (n) n.start = this.frame - Math.round(n.phase * fpb);
        this.voices[i] = n;
      }
    });
  }

  private settleNext() {
    const loop = this.plan.loop;
    let to = this.bar + 1;
    if (loop && to === loop[1]) to = loop[0];
    if (this.jumpTo !== null) to = this.jumpTo;
    this.jumpTo = null;
    this.settle(to, this.count + 1);
  }

  process(left: Float32Array, right: Float32Array) {
    left.fill(0);
    right.fill(0);
    this.taps?.forEach(([l, r]) => { l.fill(0); r.fill(0); });
    const n = left.length;
    let i = 0;
    while (this.playing && i < n) {
      const next = this.lineFrame(this.count + 1);
      const decide = next - this.fade;
      if (!this.next && this.frame >= decide) this.settleNext();
      const len = Math.min(n - i, (this.next ? next : decide) - this.frame);
      this.mix(left, right, i, len, next);
      i += len;
      this.frame += len;
      if (this.frame === next && this.playing) { this.count++; this.cross(); }
    }
    while (this.ringing && i < n) {
      const next = this.lineFrame(this.count + 1);
      const len = Math.min(n - i, next - this.frame);
      this.mix(left, right, i, len, next);
      i += len;
      this.frame += len;
      if (this.frame === next) { this.count++; this.bar++; }
      if (this.chains.every(c => c.asleep)) this.ringing = false;
    }
    this.limiter.process(left, right);
  }

  private mix(left: Float32Array, right: Float32Array, at: number, len: number, line: number) {
    if (this.busL.length < len) { this.busL = new Float32Array(len); this.busR = new Float32Array(len); }
    const busL = this.busL, busR = this.busR;
    const barStart = this.lineFrame(this.count);
    const pos = { bar: this.bar, frame: this.frame - barStart, barFrames: line - barStart, exactBar: framesPerBar(this.bpm, this.sampleRate) };
    for (let t = 0; t < this.tracks; t++) {
      const v = this.voices[t], g = this.gain[t], [tl, tr] = this.target[t];
      const chain = this.chains[t];
      if (v) {
        const l = v.loop.channels[0];
        const r = v.loop.channels[1] ?? l;
        let o = (this.frame - v.start) % l.length;
        for (let k = 0; k < len; k++) {
          let e = v.age < this.rise ? ++v.age / this.rise : 1;
          if (v.ending) e *= (line - this.frame - k - 1) / this.fade;
          busL[k] = l[o] * e;
          busR[k] = r[o] * e;
          if (++o === l.length) o = 0;
        }
      } else {
        if (chain.asleep) { g[0] = tl; g[1] = tr; continue; }
        busL.fill(0, 0, len);
        busR.fill(0, 0, len);
      }
      // Effects come before volume, pan and mute.
      chain.process(busL, busR, len, pos, !!v);
      let gl = g[0], gr = g[1];
      const tap = this.taps?.[t];
      for (let k = 0; k < len; k++) {
        gl += (tl - gl) * this.smooth;
        gr += (tr - gr) * this.smooth;
        left[at + k] += busL[k] * gl;
        right[at + k] += busR[k] * gr;
        if (tap) { tap[0][at + k] = busL[k] * gl * HEADROOM; tap[1][at + k] = busR[k] * gr * HEADROOM; }
      }
      g[0] = Math.abs(tl - gl) < 1e-5 ? tl : gl;
      g[1] = Math.abs(tr - gr) < 1e-5 ? tr : gr;
    }

    if (this.click && this.playing) this.mixClick(left, right, at, len);

    // 1 ms fade in, 10 ms fade out for play and stop.
    const up = 1 / (this.sampleRate * 0.001);
    const down = 1 / (this.sampleRate * 0.01);
    for (let k = at; k < at + len; k++) {
      this.env = this.stopping ? Math.max(0, this.env - down) : Math.min(1, this.env + up);
      left[k] *= this.env * HEADROOM;
      right[k] *= this.env * HEADROOM;
    }
    if (this.stopping && this.env === 0) this.playing = false;
  }

  private mixClick(left: Float32Array, right: Float32Array, at: number, len: number) {
    const start = this.lineFrame(this.count);
    const beatLen = framesPerBar(this.bpm, this.sampleRate) / 4;
    const size = Math.round(this.sampleRate * 0.03);
    for (let b = 0; b < 4; b++) {
      const from = start + Math.round(b * beatLen);
      const a = Math.max(this.frame, from);
      const z = Math.min(this.frame + len, from + size);
      const w = (2 * Math.PI * (b === 0 ? 1600 : 1000)) / this.sampleRate;
      for (let f = a; f < z; f++) {
        const x = f - from;
        const s = Math.sin(w * x) * Math.exp((-6 * x) / size) * 0.6;
        left[at + f - this.frame] += s;
        right[at + f - this.frame] += s;
      }
    }
  }
}
