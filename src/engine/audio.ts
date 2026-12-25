import workletUrl from './player.worklet.ts?worker&url';
import StretchWorker from './stretch.worker.ts?worker';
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

/** One background worker, one job at a time, to keep iPhone memory use low. */
export class Stretcher {
  private worker = new StretchWorker();
  private next = 0;
  private waiting = new Map<number, { ok: (c: Float32Array[]) => void; fail: (e: Error) => void }>();
  constructor() {
    this.worker.onmessage = e => {
      const p = this.waiting.get(e.data.id);
      this.waiting.delete(e.data.id);
      if (e.data.error) p?.fail(new Error(e.data.error)); else p?.ok(e.data.channels);
    };
    this.worker.onerror = () => {
      this.waiting.forEach(p => p.fail(new Error('Audio worker failed')));
      this.waiting.clear();
    };
  }
  render(job: StretchJob): Promise<Float32Array[]> {
    const id = this.next++;
    return new Promise((ok, fail) => {
      this.waiting.set(id, { ok, fail });
      this.worker.postMessage({ id, job });
    });
  }
}

export async function decode(data: ArrayBuffer): Promise<Float32Array[]> {
  const ctx = new OfflineAudioContext(2, 1, SAMPLE_RATE);
  const buf = await ctx.decodeAudioData(data);
  return Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, c) => buf.getChannelData(c).slice());
}
