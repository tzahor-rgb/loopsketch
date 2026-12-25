import { expect, test } from 'vitest';
import { analyze } from '../src/engine/analyze';
import { keyName } from '../src/lib/keys';
import { demoChords, demoDrums } from '../src/lib/demo';
import { synth } from './synth';
const sr = 48000;

test('built-in loops with neutral names', () => {
  expect(analyze('a.wav', demoDrums(sr), sr)).toMatchObject({ bpm: 124, type: 'drums', key: null });
  const c = analyze('b.wav', demoChords(sr), sr);
  expect(c).toMatchObject({ bpm: 100, type: 'tonal' });
  // F and C chords in A minor: the relative major is musically the same.
  expect(['A minor', 'C major']).toContain(keyName(c.key));
});

test('synthetic progressions in many keys and tempos', () => {
  let tempo = 0, key = 0, n = 0; const wrong: string[] = [];
  for (const mode of ['major', 'minor'] as const) for (let root = 0; root < 12; root += 1) {
    const bpm = [72, 85, 93, 104, 118, 126, 140, 150][(root * 5 + (mode === 'major' ? 0 : 3)) % 8];
    const a = analyze('x.wav', synth(root, mode, bpm, root % 2 ? 4 : 2, 24000), 24000);
    n++;
    if (Math.abs(a.bpm / bpm - 1) < 0.005) tempo++;
    if (a.key?.root === root && a.key.mode === mode) key++;
    else wrong.push(`${root} ${mode} -> ${keyName(a.key)} ${a.keyLevel}`);
    if (Math.abs(a.bpm / bpm - 1) >= 0.005) wrong.push(`${bpm} -> ${a.bpm.toFixed(1)} ${a.bpmLevel}`);
  }
  expect({ tempo: tempo / n >= 0.8, key: key / n >= 0.85 }, `tempo ${tempo}/${n} key ${key}/${n}\n${wrong.join('\n')}`).toEqual({ tempo: true, key: true });
}, 60000);

test('names win over audio', () => {
  expect(analyze('x_100_Fm.wav', demoChords(sr), sr)).toMatchObject({ bpmFrom: 'name', keyFrom: 'name', key: { root: 5, mode: 'minor' } });
});
test('silence does not crash', () => {
  expect(analyze('x.wav', [new Float32Array(sr * 2)], sr)).toMatchObject({ key: null, bpmLevel: 'low' });
});
