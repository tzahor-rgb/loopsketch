import { expect, test } from 'vitest';
import { bpmOf, projectBpm, loopFrames, TapTempo } from '../src/lib/bars';
const sr = 48000;

test('loop length is exact', () => {
  expect(loopFrames(4, 120, sr)).toBe(384000);
  expect(bpmOf(loopFrames(8, 93, sr), 8, sr)).toBeCloseTo(93, 3);
});
test('loop tempo as project tempo', () => {
  expect([127.98, 92.5, 45, 240].map(projectBpm)).toEqual([128, 92.5, 90, 120]);
});
test('tap tempo', () => {
  const t = new TapTempo();
  expect([0, 500, 1000, 1500].map(x => t.tap(x))).toEqual([null, null, 120, 120]);
  expect(t.tap(9000)).toBeNull();
});
