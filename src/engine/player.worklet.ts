import type { Fx } from '../lib/fx';
import { LoopCore, type Plan, type Update } from './core';

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, ctor: unknown): void;

export type ToPlayer =
  | { type: 'play'; bar: number } | { type: 'jump'; bar: number } | { type: 'stop' }
  | { type: 'update'; update: Update }
  | { type: 'plan'; plan: Plan }
  | { type: 'fx'; track: number; fx: Fx }
  | { type: 'gain'; track: number; left: number; right: number }
  | { type: 'click'; on: boolean };

class Player extends AudioWorkletProcessor {
  core: LoopCore;
  count = 0;
  constructor(options: { processorOptions: { tracks: number } }) {
    super();
    this.core = new LoopCore(sampleRate, options.processorOptions.tracks);
    this.port.onmessage = (e: MessageEvent<ToPlayer>) => {
      const m = e.data;
      switch (m.type) {
        case 'play': this.core.play(m.bar); break;
        case 'jump': this.core.jump(m.bar); break;
        case 'stop': this.core.stop(); break;
        case 'update': this.core.update(m.update); break;
        case 'plan': this.core.setPlan(m.plan); break;
        case 'fx': this.core.setFx(m.track, m.fx); break;
        case 'gain': this.core.setGain(m.track, m.left, m.right); break;
        case 'click': this.core.click = m.on; break;
      }
    };
  }
  process(_in: unknown, outputs: Float32Array[][]) {
    const [l, r] = outputs[0];
    this.core.process(l, r ?? l);
    if (++this.count % 12 === 0) this.port.postMessage({ playing: this.core.playing, ...this.core.position });
    return true;
  }
}
registerProcessor('loop-player', Player);
