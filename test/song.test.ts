import { expect, test } from 'vitest';
import { LoopCore } from '../src/engine/core';
import { Limiter } from '../src/engine/limiter';
import { framesPerBar, loopFrames } from '../src/lib/bars';
import * as S from '../src/lib/song';

const cells = (s: string) => [...s.padEnd(32, '.')].map(c => c === 'x');
const show = (s: S.Song) => s.rows.map(r => r.slice(0, S.blocksOf(s)).map(v => (v ? 'x' : '.')).join(''));
const song = (rows: string[], sections: [string, number, number][] = [], bars = 32): S.Song =>
  ({ bars, rows: rows.map(cells), sections: sections.map(([name, start, len]) => ({ name, start, len })) });
const text = (s: S.Song) => S.labels(s).map(l => l.text);

test('a loop starts over each time its track comes in', () => {
  const c = cells('.xx.x');
  expect([0, 4, 7, 11, 12, 16, 19].map(b => S.barInRun(c, b))).toEqual([-1, 0, 3, 7, -1, 0, 3]);
});
test('fill, copy and paste across tracks', () => {
  let s = S.fill(song(['', '', '']), { top: 0, bottom: 1, from: 1, to: 2 }, true);
  expect(show(s)).toEqual(['.xx.....', '.xx.....', '........']);
  s = S.paste(s, S.copy(s, { top: 0, bottom: 0, from: 0, to: 2 }), 2, 5);
  expect(show(s)[2]).toBe('......xx');
  // Runs off the edges without harm.
  expect(show(S.paste(s, [[true, true], [true, true]], 2, 7))[2]).toBe('......xx');
});
test('repeat moves the rest of the song', () => {
  const s = S.repeatSection(song(['xx..x', '..xx.'], [['A', 0, 2], ['B', 2, 2]]), 0)!;
  expect(show(s)).toEqual(['xxxx..x.', '....xx..']);
  expect(s.sections.map(x => [x.name, x.start])).toEqual([['A', 0], ['A', 2], ['B', 4]]);
});
test('repeat and append grow the song, and stop at 128 bars', () => {
  const full = song(['xxxxxxxx'], [['A', 0, 4]]);
  expect(S.repeatSection(full, 0)!.bars).toBe(64);
  const a = S.appendSection(full, 0)!;
  expect([a.bars, show(a)[0]]).toEqual([64, 'xxxxxxxxxxxx....']);
  const max = song(['x'.repeat(31)], [['A', 0, 4]], 128);
  expect([S.repeatSection(max, 0), S.appendSection(max, 0)]).toEqual([null, null]);
});
test('append does not bring back hidden blocks', () => {
  const s = song(['xx......xxxx'], [['A', 0, 2]]);
  expect(show(S.appendSection({ ...s, rows: [cells('xxxxxxxxxxxx')] }, 0)!)[0]).toBe('xxxxxxxxxx......');
});
test('copies are independent and get alt labels', () => {
  let s = S.appendSection(S.appendSection(song(['xx', '..'], [['A', 0, 2]]), 0)!, 0)!;
  expect(text(s)).toEqual(['A', 'A', 'A']);
  s = S.fill(s, { top: 1, bottom: 1, from: 2, to: 2 }, true);
  expect(text(s)).toEqual(['A', 'A alt', 'A']);
  expect(show(s)[1]).toBe('..x.....');
  s = S.fill(s, { top: 1, bottom: 1, from: 5, to: 5 }, true);
  expect(text(s)).toEqual(['A', 'A alt', 'A alt 2']);
  s = S.matchOriginal(s, 1);
  expect(text(s)).toEqual(['A', 'A', 'A alt']);
  s = S.fill(s, { top: 1, bottom: 1, from: 0, to: 0 }, true);
  expect(text(s)).toEqual(['A', 'A alt', 'A alt 2']);
});
test('a new section replaces names in its way', () => {
  const s = S.addSection(song(['xxxx'], [['A', 0, 2], ['B', 2, 2]]), { name: 'C', start: 1, len: 1 });
  expect(s.sections.map(x => x.name)).toEqual(['C', 'B']);
  expect(S.nextName(s)).toBe('A');
});

/* ---------- Engine ---------- */
const sr = 48000;
/** Loop whose level tells which of its bars is sounding: bar n = 0.1 * (n + 1). */
const stairs = (bars: number, bpm: number, sign = 1) => {
  const c = new Float32Array(loopFrames(bars, bpm, sr));
  for (let i = 0; i < c.length; i++) c[i] = sign * 0.1 * (Math.floor(i / framesPerBar(bpm, sr)) + 1);
  return { channels: [c], bars };
};
/** Middle-of-bar level for every bar until the core stops. */
function perBar(core: LoopCore, bpm: number, bars: number) {
  const L = new Float32Array(Math.ceil((bars * framesPerBar(bpm, sr)) / 128) * 128), R = new Float32Array(L.length);
  for (let i = 0; i < L.length; i += 128) core.process(L.subarray(i, i + 128), R.subarray(i, i + 128));
  return { L, levels: Array.from({ length: bars }, (_, b) => Math.round(L[Math.round((b + 0.5) * framesPerBar(bpm, sr))] * 20)) };
}
const maxStep = (x: Float32Array) => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };

test('blocks play the right bar of each loop and the song ends by itself', () => {
  const core = new LoopCore(sr, 2);
  core.setPlan({ bars: 32, rows: [cells('xx.x'), cells('...x')], loop: null });
  core.update({ bpm: 200, loops: [stairs(16, 200), stairs(1, 200)] });
  core.play();
  const { L, levels } = perBar(core, 200, 34);
  expect(levels.slice(0, 18)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 0, 0, 0, 0, 2, 3, 4, 5, 0, 0]);
  expect(core.playing).toBe(false);
  // Every entry and exit is ramped.
  expect(maxStep(L)).toBeLessThan(0.06);
});
test('loop range, and jumping on a bar line', () => {
  const core = new LoopCore(sr, 1);
  core.setPlan({ bars: 32, rows: [cells('xx')], loop: [4, 6] });
  core.update({ bpm: 200, loops: [stairs(8, 200)] });
  core.play(3);
  expect(perBar(core, 200, 6).levels).toEqual([4, 5, 6, 5, 6, 5]);
  core.play(0);
  core.process(new Float32Array(128), new Float32Array(128));
  core.jump(7);
  expect(perBar(core, 200, 2).levels).toEqual([1, 8]);
});
test('block edits while playing apply on the next bar', () => {
  const core = new LoopCore(sr, 1);
  core.setPlan({ bars: 32, rows: [cells('x')], loop: null });
  core.update({ bpm: 200, loops: [stairs(1, 200)] });
  core.play();
  expect(perBar(core, 200, 1).levels).toEqual([1]);
  core.setPlan({ bars: 32, rows: [cells('')], loop: null });
  // The block rounding of the first run already started bar 2.
  expect(perBar(core, 200, 3).levels.slice(1)).toEqual([0, 0]);
});
test('eight tracks stay sample-locked for 128 bars through gaps and different lengths', () => {
  const bpm = 127.3, core = new LoopCore(sr, 8);
  const lens = [1, 2, 3, 4, 6, 8, 12, 16];
  core.setPlan({ bars: 128, rows: lens.map((_, i) => cells(Array.from({ length: 32 }, (_, b) => ((b + i) % 5 ? 'x' : '.')).join(''))), loop: null });
  core.update({ bpm, loops: lens.map(bars => {
    const c = new Float32Array(loopFrames(bars, bpm, sr));
    // Second sample of each bar, so the 1 ms entry ramp does not hide it.
    for (let b = 0; b < bars; b++) c[Math.round(b * framesPerBar(bpm, sr)) + 100] = 0.1;
    return { channels: [c], bars };
  }) });
  core.play();
  const { L } = perBar(core, bpm, 128);
  for (let bar = 0; bar < 128; bar++) {
    const ideal = Math.round(bar * framesPerBar(bpm, sr)) + 100 + core.latency;
    const on = lens.filter((_, i) => (Math.floor(bar / 4) + i) % 5).length;
    let near = 0;
    for (let d = -1; d <= 1; d++) near += L[ideal + d];
    expect(near).toBeCloseTo(on * 0.05, 5);
  }
});
test('limiter never passes the ceiling and leaves quiet audio untouched', () => {
  const lim = new Limiter(sr), n = 48000;
  const x = Float32Array.from({ length: n }, (_, i) => Math.sin(i * 0.05) * (0.5 + 3.5 * Math.max(0, 1 - Math.abs(i - 25000) / 4000)));
  const l = x.slice(), r = x.slice();
  for (let i = 0; i < n; i += 128) lim.process(l.subarray(i, i + 128), r.subarray(i, i + 128));
  expect(Math.max(...l.map(Math.abs))).toBeLessThanOrEqual(0.971);
  for (let i = 0; i < 19000; i += 7) expect(l[i + lim.delay]).toBeCloseTo(x[i], 6);
  expect(maxStep(l)).toBeLessThan(0.08);
});
