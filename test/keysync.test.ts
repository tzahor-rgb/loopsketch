import { expect, test } from 'vitest';
import { relative, type Key } from '../src/lib/keys';
import { autoShift, clampShift, freshPitch, pitchState, toggleLock, transpose } from '../src/lib/keysync';

const k = (root: number, mode: Key['mode']): Key => ({ root, mode });
const Am = k(9, 'minor'), C = k(0, 'major');
const all = Array.from({ length: 24 }, (_, i) => k(i % 12, i < 12 ? 'major' : 'minor'));
const same = (a: Key, b: Key) => a.root === b.root && a.mode === b.mode;

test('every key pair: smallest shift lands on the project key or its relative', () => {
  for (const a of all) for (const b of all) {
    const s = autoShift(a, b), r = transpose(a, s);
    expect(s).toBeGreaterThanOrEqual(-6);
    expect(s).toBeLessThanOrEqual(6);
    expect(same(r, b) || same(r, relative(b))).toBe(true);
    // Nothing smaller works.
    for (let t = -Math.abs(s) + 1; t < Math.abs(s); t++) { const x = transpose(a, t); expect(same(x, b) || same(x, relative(b))).toBe(false); }
  }
});
test('known shifts', () => {
  expect(autoShift(Am, C)).toBe(0);
  expect(autoShift(k(4, 'minor'), Am)).toBe(5);
  expect(autoShift(k(11, 'minor'), Am)).toBe(-2);
  expect(autoShift(k(3, 'minor'), Am)).toBe(6);
  expect(autoShift(k(7, 'major'), Am)).toBe(5);
});
test('lock defaults and flags', () => {
  const tonal = { key: k(4, 'minor'), level: 'high' as const, type: 'tonal' as const };
  expect(pitchState(freshPitch(), tonal, Am)).toMatchObject({ locked: true, shift: 5, result: Am });
  expect(pitchState(freshPitch(), { ...tonal, level: 'low' }, Am)).toMatchObject({ shift: 0, reason: 'unsure-key' });
  expect(pitchState(freshPitch(), { ...tonal, key: null }, Am)).toMatchObject({ shift: 0, reason: 'unknown-key' });
  expect(pitchState(freshPitch(), tonal, null)).toMatchObject({ shift: 0, reason: 'no-project-key' });
  expect(pitchState(freshPitch(), { key: null, level: 'low', type: 'drums' }, Am)).toMatchObject({ locked: false, shift: 0, reason: 'ok' });
});
test('unlock keeps the sound, relock returns to automatic and remembers', () => {
  const loop = { key: k(4, 'minor'), level: 'high' as const, type: 'tonal' as const };
  let p = toggleLock(freshPitch(), pitchState(freshPitch(), loop, Am));
  expect(pitchState(p, loop, Am)).toMatchObject({ locked: false, shift: 5 });
  p = { ...p, manual: -7 };
  p = toggleLock(p, pitchState(p, loop, Am));
  expect(pitchState(p, loop, Am)).toMatchObject({ locked: true, shift: 5 });
  expect(p.last).toBe(-7);
  p = toggleLock(p, pitchState(p, loop, Am));
  expect(pitchState(p, loop, Am).shift).toBe(5);
  expect(p.last).toBe(-7);
});
test('manual limit', () => expect([clampShift(30), clampShift(-25), clampShift(12)]).toEqual([24, -24, 12]));
