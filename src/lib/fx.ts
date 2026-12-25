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
}
export interface Fx { gater: GaterSettings }

const steps = (s: string) => Array.from({ length: 16 }, (_, i) => s[i] === 'x');
type GatePreset = Omit<GaterSettings, 'on'>;
const base = { rate: '1/16' as GateRate, depth: 1, length: 0.75, attack: 3, release: 15, swing: 0.5 };
export const GATE_PRESETS: { name: string; settings: GatePreset }[] = [
  { name: 'Classic', settings: { ...base, steps: steps('x.xxx.xxx.xxx.xx') } },
  { name: 'Pulse', settings: { ...base, steps: steps('x.x.x.x.x.x.x.x.'), length: 1, release: 30 } },
  { name: 'Offbeat', settings: { ...base, steps: steps('..xx..xx..xx..xx'), length: 1, release: 25 } },
  { name: 'Syncopated', settings: { ...base, steps: steps('x..x..x.x..x..x.'), length: 1, release: 40 } },
  { name: 'Stutter', settings: { ...base, steps: steps('xxxx..xxxxxx..xx'), rate: '1/32', length: 0.6, release: 8 } },
  { name: 'Triplets', settings: { ...base, steps: steps('x.xx.xx.xx.x'), rate: '1/16T' } },
];

export const freshFx = (): Fx => ({ gater: { on: false, ...structuredClone(GATE_PRESETS[0].settings) } });

export const sameGate = (a: GatePreset, b: GatePreset) =>
  a.rate === b.rate && a.steps.slice(0, stepCount(a.rate)).every((v, i) => v === b.steps[i])
  && (['depth', 'length', 'attack', 'release', 'swing'] as const).every(k => Math.abs(a[k] - b[k]) < 1e-6);
