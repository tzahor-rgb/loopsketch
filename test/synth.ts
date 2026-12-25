import { loopFrames } from '../src/lib/bars';
/** I-vi-IV-V style progressions with bass and a decaying saw-like tone. */
export function synth(root: number, mode: 'major' | 'minor', bpm: number, bars: number, sr: number) {
  const scale = mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
  const steps = mode === 'major' ? [0, 5, 3, 4] : [0, 5, 3, 4];
  const n = loopFrames(bars, bpm, sr), out = new Float32Array(n), beat = (60 * sr) / bpm;
  const perChord = bars * 4 / 4;
  for (let c = 0; c < 4; c++) for (let hit = 0; hit < perChord; hit++) for (const d of [-7, 0, 2, 4]) {
    const deg = steps[c] + d, note = 48 + root + 12 * Math.floor(deg / 7) + scale[((deg % 7) + 7) % 7];
    const f = 440 * 2 ** ((note - 69) / 12), at = Math.round((c * perChord + hit) * beat);
    for (let i = 0; i < beat * 0.95; i++) {
      const t = i / sr; let s = 0;
      for (let h = 1; h < 8; h++) s += Math.sin(2 * Math.PI * f * h * t) / h;
      out[(at + i) % n] += s * 0.1 * Math.min(1, t * 200) * Math.exp(-t * 3);
    }
  }
  return [out];
}
