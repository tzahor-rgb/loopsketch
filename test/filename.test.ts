import { expect, test } from 'vitest';
import { bpmFromName, keyFromName, typeFromName } from '../src/lib/filename';
import { keyName } from '../src/lib/keys';

const bars = (n: number, bpm: number) => (n * 240) / bpm;
test.each<[string, number, number | null, boolean?]>([
  ['SO_128bpm_bass_Am.wav', 7.5, 128, true],
  ['Pad 92.5 BPM.wav', 5, 92.5, true],
  ['bpm140_lead.aif', 5, 140, true],
  ['KSHMR_drum_loop_110_Fmin.wav', bars(4, 110), 110, true],
  ['128Am_pluck.wav', bars(8, 128), 128, true],
  ['kick_808_120.wav', 4, 120, true],
  ['loop_120_Cm_tail.wav', 9.1, 120, false],
  ['vocal 99 bottles 77.wav', 3.3, null],
  ['Piano 01.wav', 8, null],
  ['Synth_2024.wav', 8, null],
])('bpm: %s', (name, seconds, bpm, sure) => {
  expect(bpmFromName(name, seconds)).toEqual(bpm === null ? null : { bpm, sure });
});

test.each<[string, string | null]>([
  ['SO_128bpm_bass_Am.wav', 'A minor'], ['lead_F#m_120.wav', 'F♯ minor'], ['Pad Bb Major.wav', 'B♭ major'],
  ['chords_C_min_90.wav', 'C minor'], ['keys_Dbmaj7_90.wav', 'C♯ major'], ['X_100_Gmin.wav', 'G minor'],
  ['arp c sharp minor.wav', 'C♯ minor'], ['bass_c#m.wav', 'C♯ minor'], ['bass_fmin_100.wav', 'F minor'],
  ['128Am_pluck.wav', 'A minor'], ['Cb_minor.wav', 'B minor'], ['PAD_EBMIN.wav', 'E♭ minor'],
  ['bass_120_G.wav', 'G ?'], ['bass_Ab_120.wav', 'A♭ ?'], ['KSHMR_Lead_128_D#.wav', 'E♭ ?'],
  ['Big Bass Drum.wav', null], ['drum_loop_120.wav', null], ['I am here.wav', null], ['Amen break.wav', null],
  ['Admin tape.wav', null], ['take a break.wav', null], ['Domino.wav', null], ['Camera.wav', null],
])('key: %s', (name, want) => {
  const k = keyFromName(name);
  expect(k && (k.mode ? keyName({ root: k.root, mode: k.mode }) : `${keyName({ root: k.root, mode: 'major' }).split(' ')[0]} ?`)).toBe(want);
});

test('type from names', () => {
  expect(typeFromName('KSHMR_Drum_Loop_01.wav')).toBe('drums');
  expect(typeFromName('top loop 120.wav')).toBe('drums');
  expect(typeFromName('Warm_Bass_120.wav')).toBe('tonal');
  expect(typeFromName('laptop 3.wav')).toBeNull();
});
