import { expect, test } from 'vitest';
import { render, type RenderJob } from '../src/engine/render';
import { framesPerBar, loopFrames } from '../src/lib/bars';
import { crc32, crcJoin } from '../src/lib/crc';
import { freshFx, type Fx } from '../src/lib/fx';
import { barInRun } from '../src/lib/song';
import { fileName, toPcm24, wavHeader } from '../src/lib/wav';
import { crcOf, unzip, zip } from '../src/lib/zip';

const sr = 48000;
const cells = (s: string) => Array.from({ length: 32 }, (_, i) => s[i] === 'x');
const tone = (bars: number, bpm: number, hz: number) => Float32Array.from({ length: loopFrames(bars, bpm, sr) }, (_, i) => 0.3 * Math.cos((2 * Math.PI * hz * i) / sr));
const track = (row: string, bpm: number, hz = 200, fx: Fx = freshFx()) => ({ loop: { channels: [tone(2, bpm, hz)], bars: 2 }, cells: cells(row), gain: [0.8, 0.6] as [number, number], fx });
const job = (p: Partial<RenderJob>): RenderJob => ({ sampleRate: sr, bpm: 120, tracks: [], from: 0, to: 8, tail: false, mix: true, stems: 'effects', ...p });
function all(j: RenderJob, blocks?: number) {
  const out: { mix: number[][]; stems: number[][][]; frames: number } = { mix: [[], []], stems: j.stems === 'none' ? [] : j.tracks.map(() => [[], []]), frames: 0 };
  const put = (to: number[], x: Float32Array) => { for (const v of x) to.push(v); };
  for (const c of render(j, blocks)) {
    out.frames += c.frames;
    c.mix?.forEach((x, i) => put(out.mix[i], x));
    c.stems.forEach((s, t) => s.forEach((x, i) => put(out.stems[t][i], x)));
  }
  return out;
}
const first = (x: number[]) => x.findIndex(v => Math.abs(v) > 1e-4);
const peak = (x: number[], a = 0, b = x.length) => { let m = 0; for (let i = a; i < b; i++) m = Math.max(m, Math.abs(x[i])); return m; };

test.each([60, 97.3, 127.31, 174])('all files have exactly the length of the range at %s BPM', bpm => {
  const j = job({ bpm, tracks: [track('x.', bpm), track('.x', bpm, 300)], from: 0, to: 8 });
  const r = all(j), want = Math.round(8 * framesPerBar(bpm, sr));
  expect([r.frames, r.mix[0].length, r.mix[1].length, ...r.stems.flat().map(s => s.length)]).toEqual(Array(7).fill(want));
});

test('silence before, between and after blocks is part of every stem, and sound starts exactly on its bar', () => {
  const r = all(job({ tracks: [track('x.x.', 120), track('..x.', 120), track('...x', 120)], to: 16 })), bar = 96000;
  expect(r.stems.map(s => s[0].length)).toEqual([16 * bar, 16 * bar, 16 * bar]);
  expect(peak(r.stems[1][0], 0, 8 * bar)).toBe(0);
  expect(peak(r.stems[1][0], 12 * bar)).toBe(0);
  expect(peak(r.stems[0][0], 4 * bar, 8 * bar)).toBe(0);
  expect(r.stems.map(s => Math.abs(first(s[0]) - [0, 8 * bar, 12 * bar][r.stems.indexOf(s)]) <= 1)).toEqual([true, true, true]);
  expect(first(r.mix[0])).toBeLessThanOrEqual(1);
});

test('stems add up to the mix, with effects and tail', () => {
  const fx = freshFx(); fx.delay.on = fx.reverb.on = fx.phaser.on = fx.gater.on = true;
  const r = all(job({ tracks: [track('x', 120, 200, fx), track('.x', 120, 317)], tail: true }));
  let worst = 0;
  for (let c = 0; c < 2; c++) for (let i = 0; i < r.frames; i++) worst = Math.max(worst, Math.abs(r.mix[c][i] - r.stems[0][c][i] - r.stems[1][c][i]));
  expect(worst).toBeLessThan(1e-5);
});

test('tail: rings out in every file equally, or stops on the last bar line', () => {
  const fx = freshFx(); fx.reverb = { ...fx.reverb, on: true, type: 'Small room' };
  const tracks = [track('xx', 120, 200, fx), track('x.', 120, 300)];
  const long = all(job({ tracks, tail: true })), short = all(job({ tracks }));
  expect(short.frames).toBe(8 * 96000);
  expect(long.frames).toBeGreaterThan(8 * 96000 + 20000);
  expect(new Set([long.mix[0].length, ...long.stems.map(s => s[0].length)]).size).toBe(1);
  expect(peak(long.mix[0], long.frames - 1000)).toBeLessThan(1e-4);
  expect(Math.abs(short.mix[0].at(-1)!)).toBeLessThan(0.001);
  // Endless echoes are faded out after half a minute.
  fx.delay = { ...fx.delay, on: true, time: '1/2', feedback: 0.9, mix: 1 };
  const capped = all(job({ bpm: 60, to: 4, mix: false, tracks: [track('x', 60, 200, fx)], tail: true }));
  expect(capped.frames).toBe(4 * 192000 + 30 * sr);
  expect(Math.abs(capped.stems[0][0].at(-1)!)).toBeLessThan(1e-5);
}, 30000);

test('without effects: stems are dry, the mix is not, and lengths still agree', () => {
  const fx = freshFx(); fx.reverb = { ...fx.reverb, on: true, type: 'Small room' };
  const tracks = [track('x', 120, 200, fx)];
  const both = all(job({ to: 4, tracks, tail: true, stems: 'dry' }));
  expect(both.stems[0][0].length).toBe(both.mix[0].length);
  expect(peak(both.stems[0][0], 4 * 96000)).toBe(0);
  expect(peak(both.mix[0], 4 * 96000)).toBeGreaterThan(0.01);
  expect(all(job({ to: 4, tracks, tail: true, stems: 'dry', mix: false })).frames).toBe(4 * 96000);
});

test('a range in the middle equals the same part of the whole song, also inside a block', () => {
  const tracks = [track('xxxx', 120, 200), track('.xx.', 120, 317)];
  const whole = all(job({ tracks, to: 16 })), part = all(job({ tracks, from: 6, to: 11 }));
  expect(part.frames).toBe(5 * 96000);
  for (const [a, b] of [[whole.mix[0], part.mix[0]], [whole.stems[1][1], part.stems[1][1]]]) {
    let worst = 0;
    // The first and last few ms hold the fade at the cut.
    for (let i = 100; i < part.frames - 200; i++) worst = Math.max(worst, Math.abs(a[6 * 96000 + i] - b[i]));
    expect(worst).toBeLessThan(1e-5);
  }
  expect(barInRun(tracks[1].cells, 6)).toBe(2);
});

test('size of the chunks makes no difference', () => {
  const fx = freshFx(); fx.delay.on = true;
  const j = job({ bpm: 133.7, to: 4, tail: true, tracks: [track('x', 133.7, 200, fx)] }), a = all(j, 375), b = all(j, 7);
  expect(a.frames).toBe(b.frames);
  expect(a.mix[0].every((v, i) => v === b.mix[0][i]) && a.stems[0][1].every((v, i) => v === b.stems[0][1][i])).toBe(true);
});

test('24-bit WAV: header, values and overload', () => {
  const h = new DataView(wavHeader(1000, sr).buffer);
  expect([h.getUint32(4, true), h.getUint16(20, true), h.getUint16(22, true), h.getUint32(24, true), h.getUint32(28, true), h.getUint16(32, true), h.getUint16(34, true), h.getUint32(40, true)])
    .toEqual([6036, 1, 2, 48000, 288000, 6, 24, 6000]);
  const { bytes, over } = toPcm24(Float32Array.of(0.5, -1, 1.25), Float32Array.of(-0.5, 1 / 8388608, 0), 3);
  expect([...bytes]).toEqual([0, 0, 0x40, 0, 0, 0xc0, 0, 0, 0x80, 1, 0, 0, 0xff, 0xff, 0x7f, 0, 0, 0]);
  expect(over).toBe(1.25);
  expect([fileName(' a/b: "c" '), fileName('...'), fileName('שיר 1')]).toEqual(['a b c', 'Untitled', 'שיר 1']);
});

test('CRC and ZIP round trip, damage is noticed', async () => {
  const a = new TextEncoder().encode('123456789'), b = Uint8Array.from({ length: 5000 }, (_, i) => (i * 7) & 255);
  expect(crc32(a)).toBe(0xcbf43926);
  const both = new Uint8Array([...a, ...b]);
  expect(crcJoin(crc32(a), crc32(b), b.length)).toBe(crc32(both));
  const files = await Promise.all([['project.json', a], ['samples/לופ.wav', b]].map(async ([n, d]) => { const data = new Blob([d as Uint8Array<ArrayBuffer>]); return { name: n as string, data, crc: await crcOf(data) }; }));
  const z = zip(files), back = await unzip(z);
  expect([...back.keys()]).toEqual(['project.json', 'samples/לופ.wav']);
  expect(new Uint8Array(await back.get('samples/לופ.wav')!())).toEqual(b);
  const raw = new Uint8Array(await z.arrayBuffer()); raw[120] ^= 1;
  await expect((await unzip(new Blob([raw]))).get('samples/לופ.wav')!()).rejects.toThrow('damaged');
  await expect(unzip(z.slice(0, 3000))).rejects.toThrow('not a complete');
});
