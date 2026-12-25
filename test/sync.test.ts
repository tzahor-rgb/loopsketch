import { expect, test } from 'vitest';
import factory from '../vendor/signalsmith-stretch-core.js';
import { LoopCore } from '../src/engine/core';
import { renderLoop, type Character } from '../src/engine/stretch';
import { framesPerBar, loopFrames } from '../src/lib/bars';

const sr = 48000;
const mod = factory().then(m => (m._main(), m));

const impulses = (bars: number, bpm: number) => {
  const c = new Float32Array(loopFrames(bars, bpm, sr));
  for (let b = 0; b < bars * 4; b++) c[Math.round((b * framesPerBar(bpm, sr)) / 4)] = 1;
  return c;
};
/** Short decaying noise-like click, survives stretching better than one sample. */
const clicks = (bars: number, bpm: number) => {
  const c = new Float32Array(loopFrames(bars, bpm, sr));
  for (let b = 0; b < bars * 4; b++) {
    const at = Math.round((b * framesPerBar(bpm, sr)) / 4);
    for (let i = 0; i < 480; i++) c[at + i] = Math.sin(i * 0.4) * Math.exp(-i / 90);
  }
  return c;
};
/** Output with the limiter's constant delay removed for a run that starts at play(). */
const run = (core: LoopCore, frames: number) => {
  const L = new Float32Array(frames), R = new Float32Array(frames);
  for (let i = 0; i < frames; i += 128) core.process(L.subarray(i, i + 128), R.subarray(i, i + 128));
  return [L, R];
};

test.each([60, 93, 127.3, 174, 200])('two click tracks stay sample-locked for 128 bars at %s BPM', bpm => {
  const core = new LoopCore(sr, 2);
  core.setPlan({ bars: 128, rows: [null, null], loop: null });
  // Different loop lengths, so rounding differs between them.
  core.update({ bpm, loops: [{ channels: [impulses(1, bpm), new Float32Array(loopFrames(1, bpm, sr))], bars: 1 }, { channels: [new Float32Array(loopFrames(8, bpm, sr)), impulses(8, bpm)], bars: 8 }] });
  core.play();
  const [L, R] = run(core, loopFrames(128, bpm, sr) + 128);
  let worst = 0;
  for (let bar = 0; bar < 128; bar++) {
    const ideal = Math.round(bar * framesPerBar(bpm, sr)) + core.latency;
    for (const ch of [L, R]) {
      let hit = -99;
      for (let d = -40; d <= 40; d++) if (ch[ideal + d] > 0.4 || (bar === 0 && ch[ideal + d] > 0)) { hit = d; break; }
      worst = Math.max(worst, Math.abs(hit));
    }
  }
  expect(worst).toBeLessThanOrEqual(1);
});

test.each<[number, number, Character]>([[120, 90, 'drums'], [120, 174, 'drums'], [120, 90, 'tonal'], [100, 124, 'tonal'], [140, 70, 'drums']])(
  'stretched clicks land on the beat: %s -> %s BPM (%s)', async (from, to, character) => {
    const src = clicks(2, from);
    const outFrames = loopFrames(2, to, sr);
    const [out] = renderLoop(await mod, { channels: [src], sourceFrames: src.length, outFrames, character, sampleRate: sr });
    expect(out.length).toBe(outFrames);
    const beat = framesPerBar(to, sr) / 4;
    const errors: number[] = [];
    for (let b = 0; b < 8; b++) {
      // Energy centre around each beat; the source click's own centre is ~45 samples late.
      let e = 0, m = 0;
      for (let d = -2400; d < 2400; d++) {
        const v = out[(Math.round(b * beat) + d + outFrames) % outFrames] ** 2;
        e += v; m += v * d;
      }
      expect(e).toBeGreaterThan(1);
      errors.push((m / e / sr) * 1000);
    }
    expect(Math.max(...errors.map(Math.abs))).toBeLessThan(character === 'drums' ? 5 : 12);
  });

test('stretching keeps pitch and the seam is smooth', async () => {
  const src = new Float32Array(loopFrames(2, 120, sr)).map((_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / sr));
  for (const bpm of [70, 90, 110, 150]) {
    const outFrames = loopFrames(2, bpm, sr);
    const [o] = renderLoop(await mod, { channels: [src], sourceFrames: src.length, outFrames, character: 'tonal', sampleRate: sr });
    let zc = 0, jump = 0;
    for (let i = 0; i < outFrames; i++) {
      const next = o[(i + 1) % outFrames];
      if (o[i] < 0 && next >= 0) zc++;
      jump = Math.max(jump, Math.abs(next - o[i]));
    }
    const want = 440;
    expect(Math.abs(1200 * Math.log2((zc * sr) / outFrames / want))).toBeLessThan(5);
    expect(jump).toBeLessThan(((2 * Math.PI * want) / sr) * 0.5 * 1.4);
  }
});

test('original tempo is bit-exact', async () => {
  const src = clicks(1, 120);
  const [o] = renderLoop(await mod, { channels: [src], sourceFrames: src.length, outFrames: src.length, character: 'tonal', sampleRate: sr });
  expect(o).toEqual(src);
});

test('tempo change lands on the next bar line and stays in phase', () => {
  const core = new LoopCore(sr, 1);
  core.setPlan({ bars: 128, rows: [null], loop: null });
  core.update({ bpm: 120, loops: [{ channels: [impulses(4, 120)], bars: 4 }] });
  core.play();
  const [a] = run(core, 96000 + 24064); // into bar 2
  core.update({ bpm: 100, loops: [{ channels: [impulses(4, 100)], bars: 4 }] });
  expect(core.position.swapping).toBe(true);
  const [b] = run(core, 600064);
  const all = new Float32Array(a.length + b.length); all.set(a); all.set(b, a.length);
  const hits = [...all.keys()].filter(i => all[i] > 0.005).map(i => i - core.latency);
  // bar 1-2 at 24000 per beat, then from frame 192000 at 28800 per beat
  const want: number[] = [];
  for (let i = 1; i < 8; i++) want.push(i * 24000);
  for (let f = 192000; f < all.length - core.latency; f += 28800) want.push(f);
  expect(hits).toEqual(want);
});

test('stop fades out, and restart begins at bar 1', () => {
  const core = new LoopCore(sr, 1);
  core.setPlan({ bars: 128, rows: [null], loop: null });
  core.update({ bpm: 120, loops: [{ channels: [new Float32Array(96000).fill(0.8)], bars: 1 }] });
  core.play(); run(core, 128 * 900);
  core.stop();
  const [x] = run(core, 1408);
  let jump = 0; for (let i = 1; i < x.length; i++) jump = Math.max(jump, Math.abs(x[i] - x[i - 1]));
  expect(jump).toBeLessThan(0.002);
  expect(core.playing).toBe(false);
  core.play(); expect(core.position.bar).toBe(0);
});
