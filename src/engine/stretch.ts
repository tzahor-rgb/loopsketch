import type { StretchModule } from '../../vendor/signalsmith-stretch-core.js';

export type Character = 'tonal' | 'drums';

export interface StretchJob {
  channels: Float32Array[];
  /** Frames of the source that make up the loop. */
  sourceFrames: number;
  outFrames: number;
  character: Character;
  sampleRate: number;
}

const BLOCK = 512;

/**
 * Renders one seamless loop of exactly `outFrames` samples.
 * The source is read as an endless loop, so the start has real audio before it,
 * and the seam is hidden with a short crossfade of material from the same musical time.
 */
export function renderLoop(m: StretchModule, job: StretchJob): Float32Array[] {
  const { channels, sourceFrames, outFrames, sampleRate } = job;
  const nCh = channels.length;
  // Same tempo: leave the audio untouched.
  if (sourceFrames === outFrames) return channels.map(c => c.slice(0, outFrames));

  if (job.character === 'drums') {
    // Shorter blocks keep hits tighter at the cost of low-pitch accuracy.
    m._configure(nCh, Math.round(sampleRate * 0.05), Math.round(sampleRate * 0.0125), false);
  } else {
    m._presetDefault(nCh, sampleRate);
  }
  m._reset();
  // The library's own transpose measured up to 17 cents sharp on low notes, so it stays at 0.
  // Pitch shifts (stage 3) will be done as extra stretch + exact resampling instead.
  m._setTransposeSemitones(0, 0);

  const rate = sourceFrames / outFrames;
  const inLat = m._inputLatency();
  const outLat = m._outputLatency();
  const fade = Math.min(Math.round(sampleRate * 0.02), outFrames >> 1);
  const preroll = outLat + Math.round(sampleRate * 0.25);
  const total = preroll + outFrames + fade;

  const cap = Math.ceil(BLOCK * rate) + 2;
  const stride = Math.max(cap, BLOCK);
  const ptr = m._setBuffers(nCh, stride);
  const view = (i: number, n: number) => new Float32Array(m.HEAP8.buffer, ptr + i * stride * 4, n);

  // Input position chosen so that output sample `preroll` is exactly the loop start.
  const inputAt = (j: number) => Math.round(inLat + (j - (preroll - outLat)) * rate);
  const raw = channels.map(() => new Float32Array(outFrames + fade));

  for (let j = 0; j < total; j += BLOCK) {
    const nOut = Math.min(BLOCK, total - j);
    const from = inputAt(j);
    const nIn = inputAt(j + nOut) - from;
    for (let c = 0; c < nCh; c++) {
      const dst = view(c, nIn);
      const src = channels[c];
      let p = ((from % sourceFrames) + sourceFrames) % sourceFrames;
      for (let i = 0; i < nIn; i++) {
        dst[i] = src[p];
        if (++p === sourceFrames) p = 0;
      }
    }
    m._process(nIn, nOut);
    const skip = Math.max(0, preroll - j);
    if (skip < nOut) {
      for (let c = 0; c < nCh; c++) raw[c].set(view(nCh + c, nOut).subarray(skip), j + skip - preroll);
    }
  }

  return raw.map(r => {
    const out = r.slice(0, outFrames);
    for (let i = 0; i < fade; i++) {
      const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
      out[i] = r[i] * w + r[outFrames + i] * (1 - w);
    }
    return out;
  });
}
