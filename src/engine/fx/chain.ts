import type { Fx } from '../../lib/fx';
import type { SongPos } from './common';
import { Delay } from './delay';
import { Gater } from './gater';
import { Phaser } from './phaser';
import { Reverb } from './reverb';

/** Effects of one track: gater, phaser, delay, reverb. The gater can also sit at the end. */
export class FxChain {
  private readonly gate: Gater;
  private readonly endGate: Gater;
  private readonly phaser: Phaser;
  private readonly delay: Delay;
  private readonly reverb: Reverb;
  private readonly hold: number;
  private since: number;

  constructor(sampleRate: number) {
    this.gate = new Gater(sampleRate);
    this.endGate = new Gater(sampleRate);
    this.phaser = new Phaser(sampleRate);
    this.delay = new Delay(sampleRate);
    this.reverb = new Reverb(sampleRate);
    this.hold = this.since = Math.round(sampleRate * 0.1);
  }

  set(fx: Fx) {
    // Two gates, one of them faded out: moving the gate is then as click-free as switching it.
    this.gate.set({ ...fx.gater, on: fx.gater.on && !fx.gater.last });
    this.endGate.set({ ...fx.gater, on: fx.gater.on && fx.gater.last });
    this.phaser.set(fx.phaser);
    this.delay.set(fx.delay);
    this.reverb.set(fx.reverb);
  }

  reset() {
    for (const e of [this.gate, this.endGate, this.phaser, this.delay, this.reverb]) e.reset();
    this.since = this.hold;
  }

  /** Nothing left to hear from earlier input. */
  get asleep() { return this.since >= this.hold && this.delay.quiet && this.reverb.quiet; }

  process(l: Float32Array, r: Float32Array, len: number, pos: SongPos, input: boolean) {
    this.since = input ? 0 : this.since + len;
    if (this.gate.active) this.gate.process(l, r, len, pos);
    this.phaser.process(l, r, len, pos);
    this.delay.process(l, r, len, pos);
    this.reverb.process(l, r, len);
    if (this.endGate.active) this.endGate.process(l, r, len, pos);
  }
}
