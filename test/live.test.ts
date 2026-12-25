import { expect, test } from 'vitest';
import { validateGeneratedSet } from 'ableton-als/web';
import { clipsOf, liveProject, liveSet, markersOf, withTails } from '../src/lib/live';
import { row } from '../src/lib/song';
import { unzip } from '../src/lib/zip';

const tracks = Array.from({ length: 8 }, (_, i) => ({ name: i ? `Loop ${i}` : 'בס & "לב" <1>', file: `0${i + 1} x.wav`, frames: 768000, clips: [{ start: 0, end: 8 }, { start: 16, end: 32 }] }));
const values = (x: string, tag: string) => [...x.matchAll(new RegExp(`<${tag} Value="([^"]*)"`, 'g'))].map(m => m[1]);

test('Live set: every track in order, in tempo, from the first bar', () => {
  const x = liveSet(120, 48000, tracks);
  expect(x).not.toMatch(/\{\{|undefined|NaN/);
  expect(validateGeneratedSet(x)).toEqual([]);
  expect(x.match(/<AudioTrack /g)!.length).toBe(8);
  expect(values(x, 'UserName').filter(Boolean)[0]).toBe('בס &amp; &quot;לב&quot; &lt;1&gt;');
  expect(x.match(/<AudioClip /g)!.length).toBe(16);
  expect(x.match(/<AudioClip Id="1" Time="16">/g)!.length).toBe(8);
  // Every clip plays the stretch of the file that belongs at its place.
  for (const [at, inFile] of [['CurrentStart', 'LoopStart'], ['CurrentStart', 'HiddenLoopStart'], ['CurrentEnd', 'LoopEnd'], ['CurrentEnd', 'OutMarker'], ['CurrentEnd', 'HiddenLoopEnd']]) {
    expect(values(x.slice(0, x.indexOf('<MasterTrack')), inFile)).toEqual(values(x, at));
  }
  expect(values(x, 'CurrentEnd').slice(0, 2)).toEqual(['8', '32']);
  expect(/<Tempo>[^]*?<Manual Value="([^"]+)"/.exec(x)![1]).toBe('120');
  expect(x).toMatch(/<Locators>\s*<Locators>\s*<\/Locators>\s*<\/Locators>/);
  expect(x).toContain('SecTime="0.015625" BeatTime="0.03125"');
});

test('Live set: project key', () => {
  const scale = (x: string) => /<ScaleInformation>\s*<RootNote Value="(\d+)" \/>\s*<Name Value="(\w+)"/.exec(x)!.slice(1);
  expect(scale(liveSet(120, 48000, tracks, { root: 9, mode: 'minor' }))).toEqual(['9', 'Minor']);
  expect(scale(liveSet(120, 48000, tracks, { root: 6, mode: 'major' }))).toEqual(['6', 'Major']);
  expect(scale(liveSet(120, 48000, tracks))).toEqual(['0', 'Major']);
});

test('Live set: ids of automation targets are unique and below the next free one', () => {
  const x = liveSet(97.35, 48000, tracks), ids = [...x.matchAll(/<(?:\w*ModulationTarget|AutomationTarget|Pointee) Id="(\d+)"/g)].map(m => Number(m[1]));
  expect(new Set(ids).size).toBe(ids.length);
  expect(Math.max(...ids)).toBeLessThan(Number(values(x, 'NextPointeeId')[0]));
  for (const p of values(x, 'PointeeId')) expect(ids).toContain(Number(p));
  // Balanced tags.
  const open: string[] = [];
  for (const m of x.matchAll(/<(\/?)([\w.]+)[^>]*?(\/?)>/g)) { if (m[1]) expect(open.pop()).toBe(m[2]); else if (!m[3]) open.push(m[2]); }
  expect(open).toEqual([]);
});

test('Live project: files are where the set looks for them', async () => {
  const z = await unzip(await liveProject('My/Song', 120, 48000, [{ name: 'Bass', number: 3, data: new Blob([new Uint8Array(44 + 600)]), crc: 0, clips: [{ start: 0, end: 4 }] }]));
  expect([...z.keys()]).toEqual(['My Song Project/Ableton Project Info/', 'My Song Project/My Song.als', 'My Song Project/Samples/Imported/03 Bass.wav']);
  const x = await new Response(new Blob([await z.get('My Song Project/My Song.als')!()]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  expect(x).toMatch(/Dir="Samples" \/>\s*<RelativePathElement Id="1" Dir="Imported" \/>\s*<\/RelativePath>\s*<Name Value="03 Bass.wav"/);
  expect(values(x, 'DefaultDuration')).toEqual(['100']);
});

const on = (...blocks: number[]) => row().map((_, i) => blocks.includes(i));
const arranged = { bars: 32, rows: [on(0, 1, 2, 4), on(3)], sections: [{ name: 'A', start: 0, len: 2 }, { name: 'B <', start: 4, len: 2 }] };

test('Live clips: one for each entry, cut at sections, none where the track is silent', () => {
  expect(clipsOf(arranged, 0, 0, 24)).toEqual([{ start: 0, end: 32 }, { start: 32, end: 48 }, { start: 64, end: 80 }]);
  expect(clipsOf(arranged, 1, 0, 24)).toEqual([{ start: 48, end: 64 }]);
  // Only bars 7 to 18, counted from the first of them.
  expect(clipsOf(arranged, 0, 6, 18)).toEqual([{ start: 0, end: 8 }, { start: 8, end: 24 }, { start: 40, end: 48 }]);
  expect(clipsOf(arranged, 1, 0, 8)).toEqual([]);
});

test('Live locators: sections by name', () => {
  expect(markersOf(arranged, 0, 24)).toEqual([{ beat: 0, name: 'A' }, { beat: 64, name: 'B <' }]);
  expect(markersOf(arranged, 6, 16)).toEqual([{ beat: 0, name: 'A' }]);
  const x = liveSet(120, 48000, tracks, null, markersOf(arranged, 0, 24));
  expect(x).toMatch(/<Locator Id="1">\s*<LomId Value="0" \/>\s*<Time Value="64" \/>\s*<Name Value="B &lt;" \/>/);
  expect(validateGeneratedSet(x)).toEqual([]);
});

test('Live clips: an echo becomes a clip up to where it has faded, silence stays empty', async () => {
  // 100 frames per beat; sound until beat 9, then once more in beats 16 to 19 and to the end of the file, beat 22.
  const wav = new Uint8Array(44 + 2200 * 6);
  for (let f = 0; f < 2200; f++) if (f < 900 || f >= 1600) wav[44 + f * 6 + 2] = 40;
  const data = new Blob([wav]);
  expect(await withTails([{ start: 0, end: 4 }, { start: 16, end: 20 }], data, 60, 100)).toEqual([
    { start: 0, end: 4 }, { start: 4, end: 12, tail: true }, { start: 16, end: 20 }, { start: 20, end: 22, tail: true }]);
  expect(await withTails([{ start: 0, end: 12 }], data, 60, 100)).toEqual([{ start: 0, end: 12 }]);
});
