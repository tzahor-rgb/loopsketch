/** Effect settings, shared by the UI, storage and the audio engine. */
export const GATE_RATES = { '1/8': 8, '1/16': 16, '1/32': 32, '1/8T': 12, '1/16T': 24, '1/32T': 48 } as const;
export type GateRate = keyof typeof GATE_RATES;
export const isTriplet = (r: GateRate) => r.endsWith('T');
/** Triplets use 12 steps, so that the pattern always starts over on a bar line. */
export const stepCount = (r: GateRate) => (isTriplet(r) ? 12 : 16);

export interface GaterSettings {
  on: boolean;
  steps: boolean[]; // always 16
  rate: GateRate;
  /** How far closed steps are turned down, 0-1. */
  depth: number;
  /** Open part of a step, 0.1-1. At 1, neighbouring steps join. */
  length: number;
  attack: number; // ms
  release: number; // ms
  /** Position of every second step within its pair, 0.5-0.75. */
  swing: number;
  /** Gate at the end of the chain, so that echoes and reverb are chopped too. */
  last: boolean;
}

/** Length of one sweep in bars, or free running. */
export const PHASER_RATES = { Free: 0, '4 bars': 4, '2 bars': 2, '1 bar': 1, '1/2': 0.5, '1/4': 0.25 } as const;
export type PhaserRate = keyof typeof PHASER_RATES;
export interface PhaserSettings {
  on: boolean;
  rate: PhaserRate;
  speed: number; // Hz, when free
  depth: number;
  feedback: number; // 0-0.8
  mix: number;
}

/** Echo times in bars. D is dotted, T is a triplet. */
export const DELAY_TIMES = {
  '1/16': 1 / 16, '1/8T': 1 / 12, '1/16D': 3 / 32, '1/8': 1 / 8, '1/4T': 1 / 6, '1/8D': 3 / 16, '1/4': 1 / 4, '1/4D': 3 / 8, '1/2': 1 / 2,
} as const;
export type DelayTime = keyof typeof DELAY_TIMES;
/** Below 1, so echoes always die out. */
export const MAX_FEEDBACK = 0.9;
export const CUTS = { lowOff: 20, lowMax: 1000, highMin: 800, highOff: 18000 };
export interface DelaySettings {
  on: boolean;
  time: DelayTime;
  feedback: number;
  pingPong: boolean;
  lowCut: number; // Hz
  highCut: number; // Hz
  mix: number;
}

export const REVERB_TYPES = ['Small room', 'Plate', 'Hall', 'Long wash'] as const;
export type ReverbType = (typeof REVERB_TYPES)[number];
export interface ReverbSettings {
  on: boolean;
  type: ReverbType;
  size: number;
  preDelay: number; // ms
  lowCut: number; // Hz
  mix: number;
}

export interface Fx { gater: GaterSettings; phaser: PhaserSettings; delay: DelaySettings; reverb: ReverbSettings }
export type FxId = keyof Fx;

const steps = (s: string) => Array.from({ length: 16 }, (_, i) => s[i] === 'x');
type GatePreset = Omit<GaterSettings, 'on' | 'last'>;
const base = { rate: '1/16' as GateRate, depth: 1, length: 0.75, attack: 3, release: 15, swing: 0.5 };
export const GATE_PRESETS: { name: string; settings: GatePreset }[] = [
  { name: 'Classic', settings: { ...base, steps: steps('x.xxx.xxx.xxx.xx') } },
  { name: 'Pulse', settings: { ...base, steps: steps('x.x.x.x.x.x.x.x.'), length: 1, release: 30 } },
  { name: 'Offbeat', settings: { ...base, steps: steps('..xx..xx..xx..xx'), length: 1, release: 25 } },
  { name: 'Syncopated', settings: { ...base, steps: steps('x..x..x.x..x..x.'), length: 1, release: 40 } },
  { name: 'Stutter', settings: { ...base, steps: steps('xxxx..xxxxxx..xx'), rate: '1/32', length: 0.6, release: 8 } },
  { name: 'Triplets', settings: { ...base, steps: steps('x.xx.xx.xx.x'), rate: '1/16T' } },
];

export interface Preset<T> { name: string; settings: Omit<T, 'on'> }
export const PHASER_PRESETS: Preset<PhaserSettings>[] = [
  { name: 'Slow sweep', settings: { rate: '4 bars', speed: 0.2, depth: 0.8, feedback: 0.4, mix: 0.8 } },
  { name: 'Deep', settings: { rate: '2 bars', speed: 0.3, depth: 1, feedback: 0.7, mix: 1 } },
  { name: 'Bar sweep', settings: { rate: '1 bar', speed: 0.5, depth: 0.7, feedback: 0.3, mix: 0.8 } },
  { name: 'Pulse', settings: { rate: '1/4', speed: 2, depth: 0.6, feedback: 0.4, mix: 0.7 } },
  { name: 'Drift', settings: { rate: 'Free', speed: 0.12, depth: 0.6, feedback: 0.2, mix: 0.6 } },
  { name: 'Vibes', settings: { rate: 'Free', speed: 4, depth: 0.35, feedback: 0.1, mix: 0.7 } },
];
export const DELAY_PRESETS: Preset<DelaySettings>[] = [
  { name: 'Dotted', settings: { time: '1/8D', feedback: 0.45, pingPong: false, lowCut: 200, highCut: 6000, mix: 0.3 } },
  { name: 'Ping-pong', settings: { time: '1/8D', feedback: 0.55, pingPong: true, lowCut: 200, highCut: 8000, mix: 0.35 } },
  { name: 'Quarter', settings: { time: '1/4', feedback: 0.35, pingPong: false, lowCut: 150, highCut: 7000, mix: 0.25 } },
  { name: 'Triplet', settings: { time: '1/4T', feedback: 0.5, pingPong: true, lowCut: 200, highCut: 7000, mix: 0.3 } },
  { name: 'Slap', settings: { time: '1/16', feedback: 0.1, pingPong: false, lowCut: 120, highCut: 9000, mix: 0.3 } },
  { name: 'Dub', settings: { time: '1/4D', feedback: 0.75, pingPong: false, lowCut: 300, highCut: 2500, mix: 0.4 } },
];
/** The type is part of the preset, and only a preset sets it. */
export const REVERB_PRESETS: Preset<ReverbSettings>[] = [
  { name: 'Small room', settings: { type: 'Small room', size: 0.4, preDelay: 0, lowCut: 120, mix: 0.25 } },
  { name: 'Plate', settings: { type: 'Plate', size: 0.5, preDelay: 10, lowCut: 200, mix: 0.3 } },
  { name: 'Hall', settings: { type: 'Hall', size: 0.5, preDelay: 25, lowCut: 200, mix: 0.35 } },
  { name: 'Long wash', settings: { type: 'Long wash', size: 0.5, preDelay: 40, lowCut: 300, mix: 0.45 } },
];
/** A short, even seconds value for what the size control does. */
export const reverbSeconds = (type: ReverbType, size: number) => {
  const [from, to] = { 'Small room': [0.25, 1.2], Plate: [0.6, 3.5], Hall: [1, 6], 'Long wash': [3, 16] }[type];
  return from * (to / from) ** size;
};

export const freshFx = (): Fx => ({
  gater: { on: false, last: false, ...structuredClone(GATE_PRESETS[0].settings) },
  phaser: { on: false, ...PHASER_PRESETS[0].settings },
  delay: { on: false, ...DELAY_PRESETS[0].settings },
  reverb: { on: false, ...REVERB_PRESETS[2].settings },
});

/** Saved settings may come from a version that had fewer of them. */
export function readFx(saved?: Partial<Fx>): Fx {
  const f = freshFx();
  for (const id of Object.keys(f) as FxId[]) Object.assign(f[id], structuredClone(saved?.[id]));
  return f;
}

export const samePreset = <T extends object>(preset: Partial<T>, s: T) =>
  (Object.keys(preset) as (keyof T)[]).every(k => (typeof preset[k] === 'number' ? Math.abs((preset[k] as number) - (s[k] as number)) < 1e-6 : preset[k] === s[k]));

export const sameGate = (a: GatePreset, b: GatePreset) =>
  a.rate === b.rate && a.steps.slice(0, stepCount(a.rate)).every((v, i) => v === b.steps[i])
  && (['depth', 'length', 'attack', 'release', 'swing'] as const).every(k => Math.abs(a[k] - b[k]) < 1e-6);
