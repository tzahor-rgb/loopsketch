import { expect, test } from 'vitest';
import { fitLoop, takeRegion, type Auto } from '../src/lib/loop';
import { loopFrames } from '../src/lib/bars';
const sr = 48000;
const auto = (bpm: number, bpmFrom: 'name' | 'audio'): Auto =>
  ({ bpm, bpmFrom, bpmLevel: 'high', key: null, keyFrom: 'audio', keyLevel: 'low', type: 'tonal', typeFrom: 'audio' });
const len = (bars: number, bpm: number) => loopFrames(bars, bpm, sr);

test('exact file', () => expect(fitLoop(auto(128, 'name'), {}, len(4, 128), sr)).toEqual({ bars: 4, bpm: 128, frames: len(4, 128) }));
test('a few ms of export rounding keep the file whole', () =>
  expect(fitLoop(auto(128, 'name'), {}, len(4, 128) + 200, sr)).toEqual({ bars: 4, bpm: 128, frames: len(4, 128) + 200 }));
test('tail is cut, short end is filled', () => {
  expect(fitLoop(auto(120, 'name'), {}, len(4, 120) + 40000, sr)).toMatchObject({ bars: 4, frames: len(4, 120) });
  expect(fitLoop(auto(120, 'name'), {}, len(4, 120) - 8000, sr)).toMatchObject({ bars: 4, frames: len(4, 120) });
});
test('manual bars recompute an estimated BPM but keep a known one', () => {
  expect(fitLoop(auto(120, 'audio'), { bars: 3 }, len(4, 120), sr)).toEqual({ bars: 3, bpm: 90, frames: len(4, 120) });
  expect(fitLoop(auto(120, 'name'), { bars: 2 }, len(4, 120), sr)).toEqual({ bars: 2, bpm: 120, frames: len(2, 120) });
});
test('manual BPM wins over name and audio', () => {
  expect(fitLoop(auto(120, 'name'), { bpm: 60 }, len(4, 120), sr)).toEqual({ bars: 2, bpm: 60, frames: len(4, 120) });
  expect(fitLoop(auto(120, 'audio'), { bpm: 240, bars: 8 }, len(4, 120), sr)).toEqual({ bars: 8, bpm: 240, frames: len(4, 120) });
});
test('region cut ends softly, padding is silent', () => {
  const x = [new Float32Array(1000).fill(1)];
  expect(takeRegion(x, 1000, sr)).toBe(x);
  expect(takeRegion(x, 500, sr)[0][499]).toBe(0);
  const p = takeRegion(x, 1500, sr)[0];
  expect([p[100], p[999], p[1499], p.length]).toEqual([1, 0, 0, 1500]);
});
