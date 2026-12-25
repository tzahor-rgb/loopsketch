import { expect, test } from 'vitest';
import { bpmFromName, bpmOf, guessLoop, loopFrames, TapTempo } from '../src/lib/bars';
const sr = 48000;

test('loop length is exact', () => {
  expect(loopFrames(4, 120, sr)).toBe(384000);
  expect(bpmOf(loopFrames(8, 93, sr), 8, sr)).toBeCloseTo(93, 3);
});
test('bpm from file names', () => {
  expect(bpmFromName('SO_128bpm_bass_Am.wav', 7.5)).toBe(128);
  expect(bpmFromName('KSHMR_drum_loop_110_Fmin.wav', (240 / 110) * 4)).toBe(110);
  expect(bpmFromName('kick_808_120.wav', 4)).toBe(120);
  expect(bpmFromName('vocal 99 bottles.wav', 3.3)).toBeNull();
});
test('bar guess, including tails', () => {
  expect(guessLoop('x_100_y.wav', loopFrames(4, 100, sr), sr)).toMatchObject({ bars: 4, sure: true });
  const tail = guessLoop('x 100bpm.wav', loopFrames(4, 100, sr) + 60000, sr);
  expect(tail).toEqual({ bars: 4, frames: loopFrames(4, 100, sr), sure: true });
  expect(guessLoop('x.wav', loopFrames(2, 124, sr), sr)).toMatchObject({ bars: 2, sure: false });
});
test('tap tempo', () => {
  const t = new TapTempo();
  expect([0, 500, 1000, 1500].map(x => t.tap(x))).toEqual([null, null, 120, 120]);
  expect(t.tap(9000)).toBeNull();
});
