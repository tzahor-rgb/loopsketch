/** How a stored file maps onto bars. Automatic values stay untouched; manual values win. */
import { bpmOf, framesPerBar } from './bars';
import type { Key } from './keys';

export type LoopType = 'tonal' | 'drums';
export type Level = 'high' | 'medium' | 'low';
export type Origin = 'name' | 'audio' | 'manual';

export interface Auto {
  bpm: number; bpmFrom: 'name' | 'audio'; bpmLevel: Level;
  key: Key | null; keyFrom: 'name' | 'audio'; keyLevel: Level;
  type: LoopType; typeFrom: 'name' | 'audio';
}
export interface Manual { bpm?: number; bars?: number; key?: Key | null; type?: LoopType }

export const MAX_LOOP_BARS = 128;
export const LOOP_BPM = { min: 30, max: 300 };

export interface Fit {
  bars: number;
  bpm: number;
  /** Frames of the file used by the loop. More than the file has means silence is added. */
  frames: number;
}

const limitBars = (n: number) => Math.min(MAX_LOOP_BARS, Math.max(1, Math.round(n)));

/** Whole bars for a known BPM. Cuts a tail, or fills up a last bar that is nearly complete. */
export function barsAt(bpm: number, frames: number, sampleRate: number) {
  const exact = frames / framesPerBar(bpm, sampleRate);
  const near = Math.round(exact);
  return limitBars(near - exact <= 0.12 && near >= 1 ? near : Math.floor(exact));
}

export function fitLoop(auto: Auto, manual: Manual, fileFrames: number, sampleRate: number): Fit {
  const trusted = manual.bpm ?? (auto.bpmFrom === 'name' ? auto.bpm : undefined);
  // Only the bar count is known for sure: the whole file must be that many bars.
  if (manual.bars && !trusted) return { bars: manual.bars, bpm: bpmOf(fileFrames, manual.bars, sampleRate), frames: fileFrames };
  const bpm = trusted ?? auto.bpm;
  const bars = manual.bars ?? barsAt(bpm, fileFrames, sampleRate);
  const frames = Math.round(bars * framesPerBar(bpm, sampleRate));
  // Up to 10 ms off is export rounding, so keep the file whole.
  if (Math.abs(frames - fileFrames) < sampleRate * 0.01) return { bars, bpm, frames: fileFrames };
  return { bars, bpm, frames };
}

/** The part of a file used by the loop, padded with silence if needed, with a soft edge where it was cut. */
export function takeRegion(channels: Float32Array[], frames: number, sampleRate: number): Float32Array[] {
  if (channels[0].length === frames) return channels;
  const have = Math.min(frames, channels[0].length);
  const edge = Math.min(have, Math.round(sampleRate * 0.004));
  return channels.map(c => {
    const out = new Float32Array(frames);
    out.set(c.subarray(0, have));
    for (let i = 0; i < edge; i++) out[have - 1 - i] *= i / edge;
    return out;
  });
}
