import { expect, test } from 'vitest';
import { LoopCore } from '../src/engine/core';
import { stepStart } from '../src/engine/fx/gater';
import { framesPerBar, loopFrames } from '../src/lib/bars';
import { freshFx, GATE_PRESETS, GATE_RATES, type GateRate, type GaterSettings } from '../src/lib/fx';

const sr = 48000;
const steps = (s: string) => Array.from({ length: 16 }, (_, i) => s[i] === 'x');

/** A constant signal shows the gate itself. */
function setup(bpm: number, gater: Partial<GaterSettings>) {
  const core = new LoopCore(sr, 1);
  core.setPlan({ bars: 128, rows: [null], loop: null });
  core.update({ bpm, loops: [{ channels: [new Float32Array(loopFrames(1, bpm, sr)).fill(0.8)], bars: 1 }] });
  const set = (g: Partial<GaterSettings>) => { gater = { ...gater, ...g }; core.setFx(0, { ...freshFx(), gater: { ...freshFx().gater, on: true, swing: 0.5, attack: 1, release: 1, depth: 1, ...gater } }); };
  set({});
  core.play();
  const run = (frames: number) => {
    const L = new Float32Array(Math.ceil(frames / 128) * 128), R = new Float32Array(128);
    for (let i = 0; i < L.length; i += 128) core.process(L.subarray(i, i + 128), R);
    return L;
  };
  return { core, set, run };
}
/** Frames where the gate starts to open. */
const openings = (x: Float32Array, latency: number) => {
  const out: number[] = [];
  for (let i = 1; i < x.length; i++) if (x[i] > 1e-7 && x[i - 1] <= 1e-7) out.push(i - latency);
  return out;
};
const maxStep = (x: Float32Array, from = 0) => { let m = 0; for (let i = from + 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };

test.each<[GateRate, number]>([['1/8', 60], ['1/16', 127.3], ['1/32', 200], ['1/8T', 93], ['1/16T', 127.3], ['1/32T', 140]])(
  'every %s step opens on the grid for 128 bars at %s BPM', (rate, bpm) => {
    const { core, run } = setup(bpm, { rate, steps: steps('xxxxxxxxxxxxxxxx'), length: 0.5 });
    const got = openings(run(loopFrames(128, bpm, sr)), core.latency);
    const n = GATE_RATES[rate], fpb = framesPerBar(bpm, sr);
    expect(got.length).toBe(128 * n);
    let worst = 0;
    got.forEach((f, i) => { worst = Math.max(worst, Math.abs(f - (Math.floor(i / n) + (i % n) / n) * fpb)); });
    expect(worst).toBeLessThanOrEqual(1.01);
  });

test('pattern follows the song: 1/8 spans two bars, triplets restart every bar', () => {
  const eight = setup(120, { rate: '1/8', steps: steps('x.......x.x.....'), length: 0.5 });
  expect(openings(eight.run(96000 * 4), eight.core.latency).map(f => f / 12000)).toEqual([0, 8, 10, 16, 24, 26]);
  const trip = setup(120, { rate: '1/8T', steps: steps('x....x......'), length: 0.5 });
  expect(openings(trip.run(96000 * 2), trip.core.latency).map(f => f / 8000)).toEqual([0, 5, 12, 17]);
});

test('swing moves only every second step', () => {
  expect([0, 1, 2, 3].map(k => stepStart(k, 16, 0.5, 96000))).toEqual([0, 6000, 12000, 18000]);
  expect([0, 1, 2, 3].map(k => stepStart(k, 16, 0.75, 96000))).toEqual([0, 9000, 12000, 21000]);
  const { core, run } = setup(120, { steps: steps('xxxxxxxxxxxxxxxx'), length: 0.5, swing: 0.66 });
  expect(openings(run(24000), core.latency)).toEqual([0, 7920, 12000, 19920]);
});

test('gate length, joining steps and depth', () => {
  const level = (x: Float32Array, f: number) => Math.round((x[f + 120] / 0.4) * 100);
  const short = setup(120, { steps: steps('x...'), length: 0.5 });
  const x = short.run(12000);
  expect([level(x, 2900), level(x, 3100), level(x, 8000)]).toEqual([100, 0, 0]);
  const joined = setup(120, { steps: steps('xx..'), length: 1 });
  const y = joined.run(24000);
  expect(Math.min(...y.subarray(300, 12000))).toBeCloseTo(0.4, 4);
  const half = setup(120, { steps: steps('x...'), depth: 0.5 });
  expect(level(half.run(24000), 12000)).toBe(50);
});

test('no clicks: gate edges, presets, live edits and bypass are all ramped', () => {
  // 1 ms smooth ramp of a 0.4 signal moves at most 1.5 * 0.4 / 48 per sample.
  const limit = (1.5 * 0.4) / 48 + 1e-4;
  for (const p of GATE_PRESETS) expect(maxStep(setup(128, p.settings).run(96000))).toBeLessThan(limit);
  const { core, set, run } = setup(128, { steps: steps('x.x.x.x.x.x.x.x.') });
  const parts = [run(20000)];
  set({ on: false }); parts.push(run(20000));
  set({ on: true, steps: steps('.x.x.x.x.x.x.x.x') }); parts.push(run(20000));
  set({ depth: 0.2, rate: '1/32' }); parts.push(run(20000));
  core.jump(5); parts.push(run(200000));
  const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((at, p) => (all.set(p, at), at + p.length), 0);
  // The first 5 ms after Play hold three overlapping 1 ms fade-ins, so that ramp is steeper, but still a ramp.
  expect(maxStep(all.subarray(0, 240 + core.latency))).toBeLessThan(0.02);
  expect(maxStep(all, 240 + core.latency)).toBeLessThan(limit);
  // Off means untouched.
  expect(Math.min(...parts[1].subarray(2000))).toBeCloseTo(0.4, 5);
});
