/** Built-in test loops, computed on the device so no audio files live in the repo. */
import { loopFrames } from './bars';

const make = (bars: number, bpm: number, sr: number) => {
  const n = loopFrames(bars, bpm, sr);
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  const beat = (60 * sr) / bpm;
  const add = (atBeat: number, seconds: number, f: (t: number) => number, pan = 0) => {
    const from = Math.round(atBeat * beat);
    for (let i = 0; i < seconds * sr; i++) {
      const s = f(i / sr);
      l[(from + i) % n] += s * (1 - Math.max(0, pan));
      r[(from + i) % n] += s * (1 + Math.min(0, pan));
    }
  };
  const finish = () => {
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
    for (let i = 0; i < n; i++) { l[i] *= 0.85 / peak; r[i] *= 0.85 / peak; }
    return [l, r];
  };
  return { add, finish };
};

export function demoDrums(sr: number) {
  const { add, finish } = make(2, 124, sr);
  let seed = 1;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;
  const hat = (at: number, len: number, vol: number, pan: number) => {
    let a = 0, b = 0;
    add(at, len, t => { const x = noise(); const y = x - 2 * a + b; b = a; a = x; return y * vol * Math.exp((-7 * t) / len); }, pan);
  };
  for (let b = 0; b < 8; b++) {
    add(b, 0.32, t => Math.sin(2 * Math.PI * (48 * t + 9 * (1 - Math.exp(-t * 28)) / 2)) * Math.exp(-t * 9) * Math.min(1, t * 2000));
    if (b % 2) add(b, 0.22, t => (noise() * 0.45 + Math.sin(2 * Math.PI * 190 * t) * 0.3) * Math.exp(-t * 20));
    hat(b + 0.5, 0.16, 0.13, 0.2);
    for (const s of [0, 0.25, 0.75]) hat(b + s, 0.04, 0.07, -0.25);
  }
  return finish();
}

export function demoChords(sr: number) {
  const { add, finish } = make(4, 100, sr);
  const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
  const chords = [[45, 57, 60, 64, 67], [41, 53, 57, 60, 64], [48, 55, 60, 64, 67], [43, 55, 59, 62, 66]];
  const tone = (f: number, t: number, bright: number) => {
    let s = 0;
    for (let h = 1; h <= 6; h++) s += Math.sin(2 * Math.PI * f * h * t) * Math.exp(-(h - 1) * (0.7 + bright * t));
    return s;
  };
  chords.forEach((chord, bar) => {
    for (const at of [0, 1.5, 2.75]) {
      chord.forEach((note, i) => add(bar * 4 + at, 1.1,
        t => tone(hz(note) * (1 + i * 0.0006), t, 5) * (i ? 0.16 : 0.32) * Math.min(1, t * 250) * Math.exp(-t * 3.2) * Math.min(1, (1.1 - t) * 20),
        (i - 2) * 0.2));
    }
  });
  return finish();
}
