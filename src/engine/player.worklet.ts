import { LoopCore, type Update } from './core';

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, ctor: unknown): void;

export type ToPlayer =
  | { type: 'play' } | { type: 'stop' }
  | { type: 'update'; update: Update }
  | { type: 'gain'; track: number; gain: number }
  | { type: 'click'; on: boolean };

class Player extends AudioWorkletProcessor {
  core: LoopCore;
  count = 0;
  constructor(options: { processorOptions: { tracks: number } }) {
    super();
    this.core = new LoopCore(sampleRate, options.processorOptions.tracks);
    this.port.onmessage = (e: MessageEvent<ToPlayer>) => {
      const m = e.data;
      if (m.type === 'play') this.core.play();
      else if (m.type === 'stop') this.core.stop();
      else if (m.type === 'update') this.core.update(m.update);
      else if (m.type === 'gain') this.core.setGain(m.track, m.gain);
      else this.core.click = m.on;
    };
  }
  process(_in: unknown, outputs: Float32Array[][]) {
    const [l, r] = outputs[0];
    this.core.process(l, r ?? l);
    if (++this.count % 16 === 0) this.port.postMessage({ playing: this.core.playing, ...this.core.position });
    return true;
  }
}
registerProcessor('loop-player', Player);
