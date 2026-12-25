const ZEROS = 16;
const STEPS = 512;
/** Windowed sinc, one side, sampled finely enough for linear interpolation. */
const kernel = Float32Array.from({ length: ZEROS * STEPS + 2 }, (_, i) => {
  const x = i / STEPS;
  if (x >= ZEROS) return 0;
  const w = 0.42 + 0.5 * Math.cos((Math.PI * x) / ZEROS) + 0.08 * Math.cos((2 * Math.PI * x) / ZEROS);
  return x ? (w * Math.sin(Math.PI * x)) / (Math.PI * x) : 1;
});

/** Squeezes or spreads a loop to `length` samples, which moves its pitch by exactly the same ratio. */
export function resampleLoop(x: Float32Array, length: number): Float32Array {
  const n = x.length;
  const ratio = n / length;
  // Going up in pitch must remove what would no longer fit below the top frequency.
  const cut = Math.min(1, 1 / ratio) * (ratio > 1 ? 0.96 : 1);
  const reach = ZEROS / cut;
  const step = cut * STEPS;
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const pos = i * ratio;
    let p = Math.ceil(pos - reach);
    const end = Math.floor(pos + reach);
    let t = (p - pos) * step;
    let j = ((p % n) + n) % n;
    let s = 0;
    for (; p <= end; p++, t += step) {
      const a = t < 0 ? -t : t;
      const k = a | 0;
      s += x[j] * (kernel[k] + (kernel[k + 1] - kernel[k]) * (a - k));
      if (++j === n) j = 0;
    }
    out[i] = s * cut;
  }
  return out;
}
