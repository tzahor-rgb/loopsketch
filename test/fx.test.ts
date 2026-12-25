import { expect, test } from 'vitest';
import { LoopCore } from '../src/engine/core';
import { framesPerBar, loopFrames } from '../src/lib/bars';
import { DELAY_PRESETS, DELAY_TIMES, freshFx, PHASER_PRESETS, readFx, REVERB_PRESETS, reverbSeconds, type DelayTime, type Fx } from '../src/lib/fx';

const sr = 48000;
type Patch = { [K in keyof Fx]?: Partial<Fx[K]> };
const make = (p: Patch): Fx => { const f = freshFx(); for (const k in p) Object.assign(f[k as keyof Fx], p[k as keyof Fx]); return f; };
const impulse = (n: number) => { const x = new Float32Array(n); x[480] = 1; return x; };
const sine = (n: number, hz = 220) => { const w = Math.round((hz * n) / sr) / n; return Float32Array.from({ length: n }, (_, i) => 0.3 * Math.sin(2 * Math.PI * w * i)); };
const noise = (n: number) => { let s = 1; return Float32Array.from({ length: n }, () => { s = (s * 16807) % 2147483647; return (s / 2147483647 - 0.5) * 0.4; }); };

function setup(bpm: number, fx: Patch, sound: (n: number) => Float32Array, cells: boolean[] | null = null, bars = 128) {
  // `once` plays one four-bar loop, then silence.
  const long = cells === once ? 4 : 1;
  const core = new LoopCore(sr, 1);
  core.setPlan({ bars, rows: [cells], loop: null });
  core.update({ bpm, loops: [{ channels: [sound(loopFrames(long, bpm, sr))], bars: long }] });
  core.setFx(0, make(fx));
  core.play();
  const run = (frames: number) => {
    const n = Math.ceil(frames / 128) * 128, L = new Float32Array(n), R = new Float32Array(n);
    for (let i = 0; i < n; i += 128) core.process(L.subarray(i, i + 128), R.subarray(i, i + 128));
    return [L, R];
  };
  return { core, run, set: (p: Patch) => core.setFx(0, make(p)) };
}
const once = [true, ...Array(31).fill(false)];
const rms = (x: Float32Array, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); };
const hits = (x: Float32Array, min: number) => { const o: [number, number][] = []; for (let i = 1; i < x.length - 1; i++) { const v = Math.abs(x[i]); if (v > min && v >= Math.abs(x[i - 1]) && v > Math.abs(x[i + 1])) o.push([i, v]); } return o; };
const open = { lowCut: 20, highCut: 18000 };

test.each(Object.keys(DELAY_TIMES).flatMap(t => [60, 127.3, 200].map(b => [t as DelayTime, b] as const)))('echoes of %s at %s BPM land on the grid', (time, bpm) => {
  const { core, run } = setup(bpm, { delay: { on: true, time, feedback: 0.6, mix: 0.5, ...open } }, impulse, once);
  const step = DELAY_TIMES[time] * framesPerBar(bpm, sr);
  const got = hits(run(step * 4 + 2000)[0], 0.02).map(h => h[0] - core.latency - 480);
  expect(got.length).toBe(5);
  got.forEach((f, i) => expect(Math.abs(f - i * step)).toBeLessThanOrEqual(0.5 * i + 0.5));
});

test('ping-pong changes sides, and each echo is quieter by the feedback', () => {
  const { core, run } = setup(120, { delay: { on: true, time: '1/8', feedback: 0.5, pingPong: true, mix: 0.5, ...open } }, impulse, once);
  const [L, R] = run(60000), at = (x: Float32Array, i: number) => +Math.abs(x[core.latency + 480 + i * 12000]).toFixed(3);
  expect([1, 2, 3, 4].map(i => at(L, i))).toEqual([0.5, 0, 0.125, 0]);
  expect([1, 2, 3, 4].map(i => at(R, i))).toEqual([0, 0.25, 0, 0.063]);
});

test('highest feedback stays bounded and dies out', () => {
  const { run } = setup(120, { delay: { on: true, time: '1/16', feedback: 5, mix: 1, ...open } }, noise, once);
  const [x] = run(96000 * 16);
  expect(x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeLessThanOrEqual(1);
  expect(rms(x, 96000 * 8, 96000 * 9)).toBeLessThan(rms(x, 96000 * 3, 96000 * 4) / 50);
  expect(rms(x, 96000 * 14, 96000 * 15)).toBeLessThan(1e-4);
});

test.each(REVERB_PRESETS)('$name: tail length and level', ({ settings }) => {
  // Noise for four bars, then only the tail.
  const { core, run } = setup(120, { reverb: { ...settings, on: true, mix: 1, lowCut: 20, preDelay: 0 } }, noise, once);
  const seconds = reverbSeconds(settings.type, settings.size);
  const [L, R] = run(384000 + sr * Math.min(8, seconds) + 9600);
  const from = 384000 + core.latency + 4800, span = Math.round(sr * Math.min(6, seconds) * 0.4), w = Math.round(span / 5);
  const drop = 20 * Math.log10(rms(L, from, from + w) / rms(L, from + span, from + span + w));
  const measured = (60 * span) / sr / drop;
  // Treble dies sooner, so the whole is somewhat shorter than the setting.
  expect(measured / seconds).toBeGreaterThan(0.6);
  expect(measured / seconds).toBeLessThan(1.15);
  // Both sides equally loud, but different.
  expect(rms(L, 0, 384000) / rms(R, 0, 384000)).toBeGreaterThan(0.8);
  expect(rms(L, 0, 384000) / rms(R, 0, 384000)).toBeLessThan(1.25);
  let c = 0; for (let i = 300000; i < 340000; i++) c += L[i] * R[i];
  expect(Math.abs(c / 40000 / (rms(L, 300000, 340000) * rms(R, 300000, 340000)))).toBeLessThan(0.3);
});

test('effects never move the dry sound', () => {
  const dry = setup(120, {}, noise).run(96000)[0];
  // Only the dry part is left at a mix of nearly zero.
  const wet = setup(120, { phaser: { on: true, mix: 0 }, delay: { on: true, mix: 0 }, reverb: { on: true, mix: 0 } }, noise).run(96000)[0];
  let worst = 0; for (let i = 0; i < dry.length; i++) worst = Math.max(worst, Math.abs(dry[i] - wet[i]));
  expect(worst).toBeLessThan(1e-6);
});

test('tails ring through the gaps of the gater, and are chopped when it comes last', () => {
  const steps = Array.from({ length: 16 }, (_, i) => i % 4 === 0);
  const go = (last: boolean) => {
    const { core, run } = setup(120, { gater: { on: true, steps, rate: '1/16', length: 1, attack: 1, release: 1, depth: 1, last }, reverb: { on: true, mix: 0.5 } }, noise);
    const [x] = run(96000 * 2), gap = 96000 + 24000 + core.latency + 9000;
    return rms(x, gap, gap + 12000);
  };
  expect(go(false)).toBeGreaterThan(0.005);
  expect(go(true)).toBeLessThan(1e-7);
});

test('tails outlive a block, and the end of the song, then the track goes to sleep', () => {
  const { core, run } = setup(120, { reverb: { on: true, mix: 0.5, type: 'Small room', size: 0.3 } }, noise, [true, true], 2);
  run(96000 * 2 + 1200);
  expect(core.playing).toBe(false);
  expect(rms(run(4800)[0])).toBeGreaterThan(0.005);
  run(sr * 3);
  expect(Math.max(...run(4800)[0].map(Math.abs))).toBe(0);
  // Stop, on the other hand, is silent at once.
  core.play(); run(20000); core.stop(); run(2000);
  expect(Math.max(...run(4800)[0].map(Math.abs))).toBe(0);
});

test('synced phaser repeats exactly with its sweep and depends only on the position', () => {
  const { core, run } = setup(120, { phaser: { ...PHASER_PRESETS[2].settings, on: true } }, sine);
  run(96000 * 2 + core.latency - core.latency % 128);
  const a = run(96000)[0], b = run(96000)[0];
  let worst = 0; for (let i = 0; i < 96000; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
  expect(worst).toBeLessThan(0.002);
  let min = 1, max = 0; for (let i = 0; i < 96000; i += 4800) { const v = rms(a, i, i + 4800); min = Math.min(min, v); max = Math.max(max, v); }
  expect(max / min).toBeGreaterThan(1.3);
});

/** A click is a jump in the slope. For a pure tone the second difference is tiny. */
const bend = (x: Float32Array) => { let m = 0; for (let i = 2; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - 2 * x[i - 1] + x[i - 2])); return m; };
const cases: [string, Patch[]][] = [
  ['phaser', [{ phaser: { on: true } }, {}, { phaser: { on: true, depth: 1, feedback: 0.8, mix: 1 } }, { phaser: { on: true, rate: '1/4' } }, { phaser: { on: true, rate: 'Free', speed: 4 } }, {}]],
  ['delay', [{ delay: { on: true } }, {}, { delay: { on: true, feedback: 0.9, mix: 1 } }, { delay: { on: true, time: '1/4T', pingPong: true } }, { delay: { on: true, lowCut: 20, highCut: 18000 } }, { delay: { on: true, lowCut: 1000, highCut: 800 } }, {}]],
  ['reverb', [{ reverb: { on: true } }, {}, { reverb: { on: true, mix: 1, size: 1 } }, { reverb: { on: true, type: 'Small room', size: 0 } }, { reverb: { on: true, type: 'Long wash', preDelay: 200 } }, { reverb: { on: true, preDelay: 0, lowCut: 1000 } }, {}]],
];
test.each(cases)('%s: switching and every setting change is free of clicks', (_, patches) => {
  const { run, set } = setup(120, {}, sine);
  run(30000);
  const base = bend(run(24000)[0]);
  const got = patches.map(p => { set(p); return +(bend(run(37000)[0]) / base).toFixed(1); });
  // A cut of the tone at its peak would give about 1200. Where a glide begins, a small bend is normal.
  expect(Math.max(...got), got.join(' ')).toBeLessThan(10);
  expect(bend(run(24000)[0]) / base).toBeLessThan(1.05);
});

test('playing again over a ringing tail does not click', () => {
  const start = (on: boolean) => {
    const { core, run } = setup(120, { reverb: { on, mix: 0.5 } }, sine, [true, true], 2);
    run(96000 * 2 + 4800);
    core.play(1);
    return bend(run(9600)[0]);
  };
  // No worse than the loop's own entry.
  expect(start(true) / start(false)).toBeLessThan(1.3);
});

test('presets differ, and older projects get the new effects switched off', () => {
  for (const list of [PHASER_PRESETS, DELAY_PRESETS, REVERB_PRESETS]) expect(new Set(list.map(p => JSON.stringify(p.settings))).size).toBe(list.length);
  const old = readFx({ gater: { ...freshFx().gater, on: true, last: undefined as never } });
  expect([old.gater.on, !!old.gater.last, old.phaser.on, old.delay.on, old.reverb.on]).toEqual([true, false, false, false, false]);
  expect(readFx(undefined)).toEqual(freshFx());
});
