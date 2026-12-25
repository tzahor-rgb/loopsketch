import { framesPerBar } from '../lib/bars';
import type { Fx } from '../lib/fx';
import { LoopCore, type Loop } from './core';

export interface RenderJob {
  sampleRate: number;
  bpm: number;
  tracks: { loop: Loop; cells: boolean[]; gain: [number, number]; fx: Fx }[];
  /** First bar and the bar after the last one, counted from 0. */
  from: number;
  to: number;
  /** Lets echoes and reverb ring out after the last bar. */
  tail: boolean;
  mix: boolean;
  stems: 'none' | 'effects' | 'dry';
}
/** The same stretch of time of every file. Buffers are reused, so take what you need at once. */
export interface Chunk { frames: number; mix: [Float32Array, Float32Array] | null; stems: [Float32Array, Float32Array][]; progress: number }

export const MAX_TAIL = 30; // seconds
const FADE = 2; // seconds, only heard when a tail is still going after MAX_TAIL
const BLOCK = 128;

/**
 * Renders the mix and all stems in one go, with the engine that also plays live.
 * Every file therefore starts at the first bar and has the same length, silence included.
 */
export function* render(job: RenderJob, blocks = 375): Generator<Chunk> {
  const { sampleRate, tracks } = job, n = tracks.length, size = blocks * BLOCK;
  const make = (fx: boolean) => {
    const core = new LoopCore(sampleRate, n);
    core.update({ bpm: job.bpm, loops: tracks.map(t => t.loop) });
    core.setPlan({ bars: job.to, rows: tracks.map(t => t.cells), loop: null });
    tracks.forEach((t, i) => {
      core.setGain(i, ...t.gain);
      if (fx) core.setFx(i, t.fx);
    });
    core.play(job.from, true);
    return core;
  };
  const wet = job.mix || job.stems === 'effects' ? make(true) : null;
  const dry = job.stems === 'dry' ? make(false) : null;
  const late = (wet ?? dry)!.latency;
  const pair = (length: number): [Float32Array, Float32Array] => [new Float32Array(length), new Float32Array(length)];
  // The limiter delays the mix. Stems are held back as much, then the start of everything is cut.
  const stems = job.stems === 'none' ? [] : tracks.map(() => pair(size + late));
  const mix = pair(size), unused = pair(BLOCK);
  const source = job.stems === 'effects' ? wet : dry;

  const song = Math.round((job.to - job.from) * framesPerBar(job.bpm, sampleRate));
  // Without effects nothing rings on, and the files end exactly on the bar line.
  const tail = job.tail && !!wet && tracks.some(t => t.fx.phaser.on || t.fx.delay.on || t.fx.reverb.on);
  const longest = song + (tail ? MAX_TAIL * sampleRate : 0);
  let total = tail ? longest : song;
  let ended = !tail;
  let at = -late; // position in the files of the first frame of this chunk
  while (at < total) {
    for (let b = 0; b < blocks; b++) {
      const o = b * BLOCK;
      if (source) source.taps = stems.map(([l, r]) => [l.subarray(late + o, late + o + BLOCK), r.subarray(late + o, late + o + BLOCK)]);
      wet?.process(mix[0].subarray(o, o + BLOCK), mix[1].subarray(o, o + BLOCK));
      dry?.process(unused[0], unused[1]);
      if (!ended && !(wet ?? dry)!.active) { ended = true; total = Math.min(longest, Math.max(song, at + late + o + BLOCK)); }
    }
    const skip = Math.max(0, -at), frames = Math.min(size, total - at) - skip;
    const cut = ([l, r]: [Float32Array, Float32Array]): [Float32Array, Float32Array] => {
      const out: [Float32Array, Float32Array] = [l.subarray(skip, skip + frames), r.subarray(skip, skip + frames)];
      const fadeAt = tail ? longest - FADE * sampleRate : song - 0.003 * sampleRate;
      for (let i = Math.max(0, Math.ceil(fadeAt - at - skip)); i < frames; i++) {
        const g = Math.max(0, (total - (at + skip + i)) / (longest - fadeAt));
        out[0][i] *= Math.min(1, g);
        out[1][i] *= Math.min(1, g);
      }
      return out;
    };
    if (frames > 0) yield { frames, mix: job.mix ? cut(mix) : null, stems: stems.map(cut), progress: Math.min(1, (at + size) / song) };
    for (const p of stems) for (const x of p) x.copyWithin(0, size);
    at += size;
  }
}
