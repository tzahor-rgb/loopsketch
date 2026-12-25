export interface StretchModule {
  HEAP8: Int8Array;
  _main(): void;
  _setBuffers(channels: number, length: number): number;
  _presetDefault(channels: number, sampleRate: number): void;
  _configure(channels: number, block: number, interval: number, split: boolean): void;
  _reset(): void;
  _inputLatency(): number;
  _outputLatency(): number;
  _setTransposeSemitones(semitones: number, tonalityLimit: number): void;
  _process(inputSamples: number, outputSamples: number): void;
}
export default function factory(): Promise<StretchModule>;
