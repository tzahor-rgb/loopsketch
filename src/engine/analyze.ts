/** Tempo, key and type estimates for loops. The audio is treated as circular. */
import type { Key, Mode } from '../lib/keys';
import type { Auto, Level, LoopType } from '../lib/loop';
import { bpmFromName, keyFromName, typeFromName } from '../lib/filename';

const RATE = 12000;

function fftPlan(n: number) {
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint32Array(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = -Math.sin((2 * Math.PI * i) / n); }
  for (let i = 1; i < n; i++) rev[i] = (rev[i >> 1] >> 1) | (i & 1 ? n >> 1 : 0);
  const win = Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  const re = new Float32Array(n), im = new Float32Array(n);
  /** Magnitudes of one windowed frame starting at `at`, reading `x` as a loop. */
  return (x: Float32Array, at: number, mag: Float32Array) => {
    for (let i = 0; i < n; i++) { re[rev[i]] = x[(at + i) % x.length] * win[i]; im[i] = 0; }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2, step = n / size;
      for (let i = 0; i < n; i += size) for (let j = 0; j < half; j++) {
        const a = i + j, b = a + half, c = cos[j * step], s = sin[j * step];
        const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    for (let k = 0; k < n / 2; k++) mag[k] = Math.hypot(re[k], im[k]);
  };
}

/** Mono mix at 12 kHz, enough for everything below. */
function reduce(channels: Float32Array[], sampleRate: number) {
  const q = Math.max(1, Math.round(sampleRate / RATE));
  const taps = 16 * q + 1, mid = (taps - 1) / 2;
  const h = Float32Array.from({ length: taps }, (_, i) => {
    const x = (i - mid) / q;
    return (0.85 * (x ? Math.sin(Math.PI * 0.85 * x) / (Math.PI * 0.85 * x) : 1) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 1)) / (taps + 1)))) / q;
  });
  const n = channels[0].length;
  const out = new Float32Array(Math.floor(n / q));
  for (const c of channels) for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (let k = 0; k < taps; k++) { const p = i * q + k - mid; if (p >= 0 && p < n) s += c[p] * h[k]; }
    out[i] += s / channels.length;
  }
  return { x: out, rate: sampleRate / q };
}

const HOPS = 100; // onset frames per second

function onsets(x: Float32Array, rate: number) {
  const N = 512, spectrum = fftPlan(N), hop = rate / HOPS;
  const frames = Math.floor(x.length / hop);
  const env = new Float32Array(frames);
  let prev = new Float32Array(N / 2), cur = new Float32Array(N / 2);
  const at = (f: number) => (Math.round(f * hop) - N / 2 + 8 * x.length) % x.length;
  const load = (f: number, into: Float32Array) => { spectrum(x, at(f), into); for (let k = 0; k < N / 2; k++) into[k] = Math.log1p(20 * into[k]); };
  load(frames - 1, prev);
  for (let f = 0; f < frames; f++) {
    load(f, cur);
    let s = 0;
    for (let k = 1; k < N / 2; k++) s += Math.max(0, cur[k] - prev[k]);
    env[f] = s;
    [prev, cur] = [cur, prev];
  }
  const mean = env.reduce((a, b) => a + b, 0) / frames;
  // Compress, so one big hit does not decide everything.
  for (let f = 0; f < frames; f++) env[f] = Math.sqrt(env[f] / (mean || 1));
  const m2 = env.reduce((a, b) => a + b, 0) / frames;
  for (let f = 0; f < frames; f++) env[f] -= m2;
  return env;
}

const octaves = (a: number, b: number) => { const d = Math.abs(Math.log2(a / b)); return Math.abs(d - Math.round(d)) < 0.03; };
const level = (x: number): Level => (x >= 0.6 ? 'high' : x >= 0.3 ? 'medium' : 'low');

export function findTempo(x: Float32Array, rate: number, hint?: number): { bpm: number; confidence: number } {
  const seconds = x.length / rate;
  const env = onsets(x, rate);
  const n = env.length;
  const zero = env.reduce((a, b) => a + b * b, 0) || 1;
  const cache = new Map<number, number>();
  const corr = (lag: number) => {
    lag %= n;
    let v = cache.get(lag);
    if (v === undefined) {
      v = 0;
      for (let i = 0; i < n; i++) v += env[i] * env[(i + lag) % n];
      cache.set(lag, (v /= zero));
    }
    return v;
  };
  const at = (lag: number) => { const l = Math.round(lag); return Math.max(corr(l), corr(l + 1), corr(Math.max(1, l - 1))); };
  const pulse = (bpm: number) => {
    const beat = (60 * HOPS) / bpm;
    return Math.max(0, 0.35 * at(beat) + 0.25 * at(beat * 2) + 0.2 * at(beat / 2) + 0.2 * at(beat * 4));
  };
  const prior = (bpm: number) => Math.exp(-0.5 * (Math.log2(bpm / 118) / 0.55) ** 2);

  // Almost every loop is a whole number of bars, usually at a whole BPM.
  const whole: { bpm: number; score: number }[] = [];
  for (const [bars, weight] of [[1, 1], [2, 1], [4, 1], [8, 1], [16, 1], [32, 1], [3, 0.7], [6, 0.7], [12, 0.75], [24, 0.75], [5, 0.5], [7, 0.5]]) {
    const bpm = (240 * bars) / seconds;
    if (bpm < 58 || bpm > 205) continue;
    const round = Math.abs(bpm - Math.round(bpm)) < 0.04 ? 1.25 : 1;
    const hinted = hint && Math.abs(bpm / hint - 1) < 0.02 ? 1.6 : 1;
    whole.push({ bpm: round > 1 ? Math.round(bpm) : bpm, score: (0.12 + pulse(bpm)) * prior(bpm) * weight * round * hinted });
  }
  whole.sort((a, b) => b.score - a.score);
  // Files with a tail or a trimmed end need a free search.
  let free = { bpm: 120, score: 0 };
  for (let bpm = 60; bpm <= 200; bpm++) {
    const s = (0.12 + pulse(bpm)) * prior(bpm) * (hint && Math.abs(bpm / hint - 1) < 0.02 ? 1.6 : 1);
    if (s > free.score) free = { bpm, score: s };
  }
  const best = whole[0];
  if (best && best.score * 1.3 >= free.score) {
    const rival = whole.find(c => !octaves(c.bpm, best.bpm))?.score ?? 0;
    const margin = Math.min(1, (best.score / (rival || 1e-9) - 1) / 0.6);
    const confidence = Math.min(1, 0.35 + pulse(best.bpm)) * (0.4 + 0.6 * margin);
    // Half and double time are often equally valid, so do not claim to be certain.
    const other = whole.find(c => c !== best && octaves(c.bpm, best.bpm))?.score ?? 0;
    return { bpm: best.bpm, confidence: other > best.score * 0.6 ? Math.min(0.55, confidence) : confidence };
  }
  return { bpm: free.bpm, confidence: Math.min(0.55, pulse(free.bpm)) };
}

const zscore = (a: number[]) => {
  const m = a.reduce((x, y) => x + y) / a.length;
  const s = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0)) || 1;
  return a.map(x => (x - m) / s);
};
// Krumhansl-Kessler and Temperley key profiles, averaged.
const blend = (a: number[], b: number[]) => { const x = zscore(a), y = zscore(b); return zscore(x.map((v, i) => v + y[i])); };
const PROFILE: Record<Mode, number[]> = {
  major: blend([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], [5, 2, 3.5, 2, 4.5, 4, 2, 4.5, 2, 3.5, 1.5, 4]),
  minor: blend([6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17], [5, 2, 3.5, 4.5, 2, 4, 2, 4.5, 3.5, 2, 1.5, 4]),
};

export function pitchClasses(x: Float32Array, rate: number): number[] {
  const N = 8192, spectrum = fftPlan(N), mag = new Float32Array(N / 2);
  const chroma: number[] = Array(12).fill(0);
  const lo = Math.ceil((50 * N) / rate), hi = Math.floor((2500 * N) / rate);
  for (let at = 0; at < x.length; at += N / 4) {
    spectrum(x, at, mag);
    let top = 0;
    for (let k = lo; k < hi; k++) top = Math.max(top, mag[k]);
    if (top < 1) continue;
    for (let k = lo; k < hi; k++) {
      const m = mag[k];
      if (m < top * 0.03 || m < mag[k - 1] || m <= mag[k + 1] || m < mag[k - 2] || m < mag[k + 2]) continue;
      const a = Math.log(mag[k - 1] + 1e-9), b = Math.log(m), c = Math.log(mag[k + 1] + 1e-9);
      const f = ((k + (0.5 * (a - c)) / (a - 2 * b + c)) * rate) / N;
      // A partial also supports the notes it could be an overtone of.
      for (let h = 1, w = Math.sqrt(m); h <= 4; h++, w *= 0.45) {
        if (f / h < 45) break;
        const note = 69 + 12 * Math.log2(f / h / 440);
        const off = note - Math.round(note);
        chroma[((Math.round(note) % 12) + 12) % 12] += w * Math.exp(-((off / 0.25) ** 2));
      }
    }
  }
  return chroma;
}

export function findKey(chroma: number[]): { key: Key; confidence: number; scores: { key: Key; r: number }[] } | null {
  if (chroma.every(v => v === 0)) return null;
  const c = zscore(chroma);
  const scores = (['major', 'minor'] as Mode[]).flatMap(mode => Array.from({ length: 12 }, (_, root) => ({
    key: { root, mode }, r: PROFILE[mode].reduce((s, p, i) => s + p * c[(i + root) % 12], 0),
  }))).sort((a, b) => b.r - a.r);
  const gap = scores[0].r - scores[1].r;
  const confidence = Math.max(0, Math.min(1, (scores[0].r - 0.45) / 0.35)) * Math.min(1, 0.2 + gap / 0.12);
  return { key: scores[0].key, confidence, scores };
}

/** 0 = all hits, 1 = all sustained notes (median filtering across time and frequency). */
export function sustained(x: Float32Array, rate: number) {
  const N = 1024, hop = 256, R = 8;
  const spectrum = fftPlan(N);
  // A few seconds are enough.
  const frames = Math.min(500, Math.floor(x.length / hop));
  const S = Array.from({ length: frames }, (_, f) => { const m = new Float32Array(N / 2); spectrum(x, f * hop, m); return m; });
  const median = (a: Float32Array) => a.sort()[R];
  const buf = new Float32Array(2 * R + 1);
  let h = 0, p = 0;
  const top = Math.min(N / 2 - R - 1, Math.floor((5000 * N) / rate));
  for (let f = 0; f < frames; f += 2) for (let k = R; k < top; k += 2) {
    for (let i = -R; i <= R; i++) buf[i + R] = S[(f + i + frames * R) % frames][k];
    const t = median(buf);
    for (let i = -R; i <= R; i++) buf[i + R] = S[f][k + i];
    const q = median(buf);
    if (t > q) h += Math.sqrt(S[f][k]); else p += Math.sqrt(S[f][k]);
  }
  return h / (h + p || 1);
}

export function analyze(name: string, channels: Float32Array[], sampleRate: number): Auto {
  const seconds = channels[0].length / sampleRate;
  const named = { bpm: bpmFromName(name, seconds), key: keyFromName(name), type: typeFromName(name) };
  const { x, rate } = reduce(channels, sampleRate);
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < x.length; i++) x[i] /= peak;

  let bpm: Pick<Auto, 'bpm' | 'bpmFrom' | 'bpmLevel'>;
  if (named.bpm?.sure) bpm = { bpm: named.bpm.bpm, bpmFrom: 'name', bpmLevel: 'high' };
  else {
    const t = findTempo(x, rate, named.bpm?.bpm);
    const agrees = named.bpm && Math.abs(t.bpm / named.bpm.bpm - 1) < 0.02;
    bpm = named.bpm
      ? { bpm: named.bpm.bpm, bpmFrom: 'name', bpmLevel: agrees ? 'high' : 'low' }
      : { bpm: t.bpm, bpmFrom: 'audio', bpmLevel: peak > 0 ? level(t.confidence) : 'low' };
  }

  const type: LoopType = named.type ?? (named.key ? 'tonal' : sustained(x, rate) > 0.4 ? 'tonal' : 'drums');
  const typeFrom = named.type || named.key ? 'name' : 'audio';

  let key: Pick<Auto, 'key' | 'keyFrom' | 'keyLevel'> = { key: null, keyFrom: 'audio', keyLevel: 'low' };
  if (named.key?.mode) key = { key: { root: named.key.root, mode: named.key.mode }, keyFrom: 'name', keyLevel: 'high' };
  else if (type === 'tonal' || named.key) {
    const found = findKey(pitchClasses(x, rate));
    if (named.key) {
      // The name gives the note, the audio decides major or minor.
      const root = named.key.root;
      const pick = found?.scores.find(s => s.key.root === root);
      key = { key: { root, mode: pick?.key.mode ?? 'minor' }, keyFrom: 'name', keyLevel: 'medium' };
    } else if (found) key = { key: found.key, keyFrom: 'audio', keyLevel: level(found.confidence) };
  }
  return { ...bpm, ...key, type, typeFrom };
}
