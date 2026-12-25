/** Two-way glue between the tracks and the player: renders what changed, then swaps it in on a bar line. */
import { loopFrames } from '../lib/bars';
import { takeRegion, type Fit, type LoopType } from '../lib/loop';
import { AudioOut, SAMPLE_RATE, stretcher, type PlayerState } from './audio';
import type { Loop } from './core';

export interface Voice {
  sample: string;
  source: Float32Array[];
  fit: Fit;
  type: LoopType;
  shift: number;
  volume: number;
  muted: boolean;
}

const keyOf = (v: Voice, bpm: number) => [v.sample, v.fit.bars, v.fit.frames, v.type, v.shift, bpm].join('|');

export class SessionPlayer {
  bpm = 120;
  click = false;
  state: PlayerState = { playing: false, bar: 0, beat: 0, swapping: false };
  readonly rendering: boolean[];
  onChange: () => void = () => {};
  onState: () => void = () => {};
  onMessage: (text: string) => void = () => {};

  private readonly voices: (Voice | null)[];
  private readonly out: AudioOut;
  private readonly sent: string[];
  private readonly ready: ({ key: string; loop: Loop } | null)[];
  private sentBpm = 0;
  private working: Promise<void> | null = null;
  private timer = 0;
  private starting = false;

  constructor(readonly tracks: number) {
    this.voices = Array(tracks).fill(null);
    this.rendering = Array(tracks).fill(false);
    this.sent = Array(tracks).fill('');
    this.ready = Array(tracks).fill(null);
    this.out = new AudioOut(tracks);
    this.out.onState = s => {
      const p = this.state;
      if (s.playing !== p.playing || s.bar !== p.bar || s.beat !== p.beat) { this.state = s; this.onState(); }
    };
    this.out.onContext = state => {
      if (!this.state.playing) return;
      this.onMessage(state === 'running' ? '' : 'Audio was interrupted. Tap Continue.');
      this.onState();
    };
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.interrupted) void this.out.resume();
    });
  }

  get interrupted() { return this.state.playing && this.out.contextState !== 'running'; }

  setBpm(bpm: number) { this.bpm = bpm; this.soon(250); }
  setClick(on: boolean) { this.click = on; this.out.send({ type: 'click', on }); }

  setVoice(i: number, v: Voice | null, delay = 0) {
    this.voices[i] = v;
    this.sendGain(i);
    this.soon(delay);
  }

  setGain(i: number, volume: number, muted: boolean) {
    const v = this.voices[i];
    if (!v) return;
    v.volume = volume;
    v.muted = muted;
    this.sendGain(i);
  }

  /** Call directly from a tap. */
  async toggle() {
    if (this.starting) return;
    if (this.state.playing && !this.interrupted) return this.out.send({ type: 'stop' });
    const resuming = this.interrupted;
    this.starting = true;
    try {
      if (await this.out.ensure()) {
        this.sent.fill('');
        this.sentBpm = 0;
        this.voices.forEach((_, i) => this.sendGain(i));
        this.out.send({ type: 'click', on: this.click });
      } else if (resuming) return;
      this.onMessage('');
      clearTimeout(this.timer);
      await this.render();
      this.out.send({ type: 'play' });
    } catch (err) {
      this.onMessage(`Audio could not start: ${err instanceof Error ? err.message : err}`);
    } finally {
      this.starting = false;
    }
  }

  private sendGain(i: number) {
    const v = this.voices[i];
    if (v) this.out.send({ type: 'gain', track: i, gain: v.muted ? 0 : v.volume ** 2 });
  }

  private soon(delay: number) {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.render(), delay);
  }

  private fresh(i: number) {
    const v = this.voices[i];
    if (!v) return true;
    const key = keyOf(v, this.bpm);
    return this.sent[i] === key || this.ready[i]?.key === key;
  }

  /** Resolves when every track matches its settings and has been handed over. */
  private render(): Promise<void> {
    return (this.working ??= this.work().finally(() => { this.working = null; this.rendering.fill(false); this.onChange(); }));
  }

  private async work() {
    try {
      // Always picks the first outdated track again, so edits made meanwhile are never missed.
      for (let i; (i = this.voices.findIndex((_, t) => !this.fresh(t))) >= 0;) {
        const v = this.voices[i]!;
        const bpm = this.bpm;
        const key = keyOf(v, bpm);
        this.ready[i] = null;
        this.rendering.fill(false)[i] = true;
        this.onChange();
        const channels = await stretcher.run({
          channels: takeRegion(v.source, v.fit.frames, SAMPLE_RATE), sourceFrames: v.fit.frames,
          outFrames: loopFrames(v.fit.bars, bpm, SAMPLE_RATE), character: v.type, shift: v.shift, sampleRate: SAMPLE_RATE,
        });
        this.ready[i] = { key, loop: { channels, bars: v.fit.bars } };
      }
      this.handOver();
    } catch (err) {
      this.onMessage(`Could not render the loop: ${err instanceof Error ? err.message : err}`);
    }
  }

  /** Buffers are moved to the player, not copied. */
  private handOver() {
    if (!this.out.alive) return;
    const loops = this.voices.map((v, i) => {
      if (!v) {
        const had = this.sent[i] !== '';
        this.sent[i] = '';
        return had ? null : undefined;
      }
      const r = this.ready[i];
      if (!r || r.key !== keyOf(v, this.bpm)) return undefined;
      this.sent[i] = r.key;
      this.ready[i] = null;
      return r.loop;
    });
    if (loops.every(l => l === undefined) && this.sentBpm === this.bpm) return;
    this.sentBpm = this.bpm;
    this.out.send({ type: 'update', update: { bpm: this.bpm, loops } });
  }
}
