import workletUrl from './player.worklet.ts?worker&url';
import StretchWorker from './stretch.worker.ts?worker';
import AnalyzeWorker from './analyze.worker.ts?worker';
import { formatOf, mp3Gap, readAiff, trimMp3 } from '../lib/formats';
import type { Auto } from '../lib/loop';
import type { StretchJob } from './stretch';
import type { ToPlayer } from './player.worklet';

export const SAMPLE_RATE = 48000;

export interface PlayerState { playing: boolean; bar: number; beat: number; swapping: boolean }

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** Owns the AudioContext and rebuilds it if iOS does not give it back after an interruption. */
export class AudioOut {
  onState: (s: PlayerState) => void = () => {};
  onContext: (state: string) => void = () => {};
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;

  constructor(readonly tracks: number) {}

  get alive() { return !!this.node; }
  get contextState(): string { return this.ctx?.state ?? 'none'; }

  /** Call directly from a tap. Resolves true when a fresh player was created and needs its loops again. */
  async ensure(): Promise<boolean> {
    // Asks iOS to treat this as media playback, which should ignore the silent switch.
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) { try { session.type = 'playback'; } catch { /* unsupported */ } }

    if (this.ctx && this.node) {
      if (this.contextState === 'running') return false;
      await Promise.race([this.ctx.resume().catch(() => {}), wait(800)]);
      if (this.contextState === 'running') return false;
      this.discard();
    }
    const ctx = new AudioContext({ sampleRate: SAMPLE_RATE, latencyHint: 'interactive' });
    this.ctx = ctx;
    const resumed = ctx.resume().catch(() => {});
    ctx.onstatechange = () => { if (this.ctx === ctx) this.onContext(ctx.state); };
    try {
      await ctx.audioWorklet.addModule(workletUrl);
      const node = new AudioWorkletNode(ctx, 'loop-player', {
        numberOfInputs: 0, outputChannelCount: [2], processorOptions: { tracks: this.tracks },
      });
      node.port.onmessage = e => this.onState(e.data);
      node.connect(ctx.destination);
      this.node = node;
      await Promise.race([resumed, wait(1500)]);
    } catch (err) {
      this.discard();
      throw err;
    }
    return true;
  }

  loopRaw(channels: Float32Array[]): AudioBufferSourceNode | null {
    if (!this.ctx) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = this.ctx.createBuffer(channels.length, channels[0].length, SAMPLE_RATE);
    channels.forEach((c, i) => src.buffer!.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    src.loop = true;
    // Same level as a track at full volume.
    const gain = new GainNode(this.ctx, { gain: 0.5 });
    src.connect(gain).connect(this.ctx.destination);
    src.start();
    return src;
  }

  async resume() {
    await this.ctx?.resume().catch(() => {});
  }

  send(msg: ToPlayer) {
    const transfer = msg.type === 'update'
      ? msg.update.loops.flatMap(l => l?.channels.map(c => c.buffer as ArrayBuffer) ?? [])
      : [];
    this.node?.port.postMessage(msg, transfer);
  }

  private discard() {
    this.node?.disconnect();
    if (this.ctx) { this.ctx.onstatechange = null; void this.ctx.close().catch(() => {}); }
    this.ctx = null;
    this.node = null;
  }
}

/** Runs one job at a time in a background worker. */
class Jobs<Job, Result> {
  private next = 0;
  private waiting = new Map<number, { ok: (r: Result) => void; fail: (e: Error) => void }>();
  constructor(private worker: Worker) {
    worker.onmessage = e => {
      const p = this.waiting.get(e.data.id);
      this.waiting.delete(e.data.id);
      if (e.data.error) p?.fail(new Error(e.data.error)); else p?.ok(e.data.result);
    };
    worker.onerror = () => {
      this.waiting.forEach(p => p.fail(new Error('Audio worker failed')));
      this.waiting.clear();
    };
  }
  run(job: Job): Promise<Result> {
    const id = this.next++;
    return new Promise((ok, fail) => {
      this.waiting.set(id, { ok, fail });
      this.worker.postMessage({ id, job });
    });
  }
}

export const stretcher = new Jobs<StretchJob, Float32Array[]>(new StretchWorker());
export const analyzer = new Jobs<{ name: string; channels: Float32Array[]; sampleRate: number }, Auto>(new AnalyzeWorker());

const offline = (channels: number, frames: number) => new OfflineAudioContext(channels, frames, SAMPLE_RATE);

/** Decodes a file to 48 kHz. Uses our own reader for AIFF if the browser refuses it. */
export async function decode(data: ArrayBuffer): Promise<Float32Array[]> {
  let buf: AudioBuffer;
  const gap = formatOf(data) === 'mp3' ? mp3Gap(data) : null;
  try {
    // decodeAudioData takes the buffer away, so give it a copy.
    buf = await offline(2, 1).decodeAudioData(data.slice(0));
  } catch (err) {
    const own = formatOf(data) === 'aiff' ? readAiff(data) : null;
    if (!own) throw err;
    const ctx = offline(own.channels.length, Math.round((own.channels[0].length * SAMPLE_RATE) / own.sampleRate));
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(own.channels.length, own.channels[0].length, own.sampleRate);
    own.channels.forEach((c, i) => src.buffer!.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    src.connect(ctx.destination);
    src.start();
    buf = await ctx.startRendering();
  }
  const channels = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, c) => buf.getChannelData(c).slice());
  return gap ? trimMp3(channels, SAMPLE_RATE, gap) : channels;
}
