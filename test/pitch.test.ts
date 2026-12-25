import { expect, test } from 'vitest';
import factory from '../vendor/signalsmith-stretch-core.js';
import { renderLoop } from '../src/engine/stretch';
import { framesPerBar, loopFrames } from '../src/lib/bars';

const sr = 48000;
const mod = factory().then(m => (m._main(), m));

/** Phase slope against the expected frequency gives the pitch error in cents. */
function centsOff(o: Float32Array, hz: number) {
  const H = 4800; let prev = 0, sum = 0, n = 0;
  for (let a = 4800; a + H < o.length - 4800; a += H) {
    let re = 0, im = 0;
    for (let i = a; i < a + H; i++) { const p = (2 * Math.PI * hz * i) / sr; re += o[i] * Math.cos(p); im -= o[i] * Math.sin(p); }
    const ph = Math.atan2(im, re);
    if (n++) { let d = ph - prev; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); sum += d; }
    prev = ph;
  }
  const df = sum / (((n - 1) * H) / sr) / (2 * Math.PI);
  return 1200 * Math.log2((hz + df) / hz);
}

test.each([[-24, 120], [-12, 90], [-5, 128], [-1, 120], [1, 120], [3, 100], [6, 150], [12, 120], [24, 90]])('%s semitones at %s BPM is in tune, exact length, seamless', async (shift, bpm) => {
  for (const hz of [110, 440]) {
    const src = new Float32Array(loopFrames(2, 120, sr)).map((_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / sr));
    const outFrames = loopFrames(2, bpm, sr);
    const [o] = renderLoop(await mod, { channels: [src], sourceFrames: src.length, outFrames, shift, character: 'tonal', sampleRate: sr });
    expect(o.length).toBe(outFrames);
    const want = hz * 2 ** (shift / 12);
    expect(Math.abs(centsOff(o, want))).toBeLessThan(1);
    let jump = 0, seam = 0, power = 0;
    for (let i = 0; i < outFrames; i++) {
      const d = Math.abs(o[(i + 1) % outFrames] - o[i]);
      jump = Math.max(jump, d);
      if (i < 1200 || i > outFrames - 1200) seam = Math.max(seam, d);
      power += o[i] ** 2;
    }
    const slope = ((2 * Math.PI * want) / sr) * 0.5;
    expect(seam).toBeLessThan(slope * 1.5 + 0.002);
    expect(jump).toBeLessThan(slope * 1.5 + 0.002);
    expect(Math.sqrt((2 * power) / outFrames)).toBeGreaterThan(0.42);
  }
});

test.each([-12, -5, 5, 12])('hits stay on the beat when transposed by %s', async shift => {
  const src = new Float32Array(loopFrames(2, 120, sr));
  for (let b = 0; b < 8; b++) for (let i = 0; i < 480; i++) src[b * 24000 + i] = Math.sin(i * 0.4) * Math.exp(-i / 90);
  const outFrames = loopFrames(2, 100, sr), beat = framesPerBar(100, sr) / 4;
  const [o] = renderLoop(await mod, { channels: [src], sourceFrames: src.length, outFrames, shift, character: 'drums', sampleRate: sr });
  for (let b = 0; b < 8; b++) {
    let e = 0, m = 0;
    for (let d = -2400; d < 2400; d++) { const v = o[(Math.round(b * beat) + d + outFrames) % outFrames] ** 2; e += v; m += v * d; }
    expect(Math.abs(m / e / sr) * 1000).toBeLessThan(5);
  }
});
