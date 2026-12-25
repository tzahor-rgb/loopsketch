/** Look-ahead peak limiter. Output never passes the ceiling, and quiet material is only delayed. */
export class Limiter {
  readonly delay: number;
  private readonly bufL: Float32Array;
  private readonly bufR: Float32Array;
  private readonly held: Float64Array;
  /** Ring of envelope values with their time, kept increasing so the front is the window minimum. */
  private readonly value: Float64Array;
  private readonly time: Float64Array;
  private head = 0;
  private count = 0;
  private sum: number;
  private env = 1;
  private n = 0;
  private readonly release: number;

  constructor(sampleRate: number, private readonly ceiling = 0.97) {
    this.delay = Math.round(sampleRate * 0.0025);
    this.bufL = new Float32Array(this.delay);
    this.bufR = new Float32Array(this.delay);
    this.held = new Float64Array(this.delay).fill(1);
    this.value = new Float64Array(this.delay + 1);
    this.time = new Float64Array(this.delay + 1);
    this.sum = this.delay;
    this.release = 1 - Math.exp(-1 / (sampleRate * 0.12));
  }

  process(left: Float32Array, right: Float32Array) {
    const D = this.delay, Q = D + 1;
    for (let i = 0; i < left.length; i++) {
      const l = left[i], r = right[i];
      const peak = Math.max(Math.abs(l), Math.abs(r));
      this.env += (1 - this.env) * this.release;
      if (peak * this.env > this.ceiling) this.env = this.ceiling / peak;

      while (this.count && this.value[(this.head + this.count - 1) % Q] >= this.env) this.count--;
      const tail = (this.head + this.count++) % Q;
      this.value[tail] = this.env;
      this.time[tail] = this.n;
      if (this.time[this.head] <= this.n - Q) { this.head = (this.head + 1) % Q; this.count--; }

      const slot = this.n % D;
      const low = this.value[this.head];
      this.sum += low - this.held[slot];
      this.held[slot] = low;
      // Refresh once per window so rounding cannot build up.
      if (slot === D - 1) { let s = 0; for (let k = 0; k < D; k++) s += this.held[k]; this.sum = s; }
      const g = this.sum / D;
      left[i] = this.bufL[slot] * g;
      right[i] = this.bufR[slot] * g;
      this.bufL[slot] = l;
      this.bufR[slot] = r;
      this.n++;
    }
  }
}
