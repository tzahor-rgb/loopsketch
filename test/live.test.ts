import { expect, test } from 'vitest';
import { validateGeneratedSet } from 'ableton-als/web';
import { liveProject, liveSet } from '../src/lib/live';
import { unzip } from '../src/lib/zip';

const tracks = Array.from({ length: 8 }, (_, i) => ({ name: i ? `Loop ${i}` : 'בס & "לב" <1>', file: `0${i + 1} x.wav`, frames: 768000 }));
const values = (x: string, tag: string) => [...x.matchAll(new RegExp(`<${tag} Value="([^"]*)"`, 'g'))].map(m => m[1]);

test('Live set: every track in order, in tempo, from the first bar', () => {
  const x = liveSet(120, 48000, tracks);
  expect(x).not.toMatch(/\{\{|undefined|NaN/);
  expect(validateGeneratedSet(x)).toEqual([]);
  expect(x.match(/<AudioTrack /g)!.length).toBe(8);
  expect(values(x, 'UserName').filter(Boolean)[0]).toBe('בס &amp; &quot;לב&quot; &lt;1&gt;');
  expect(x.match(/<AudioClip Id="0" Time="0">/g)!.length).toBe(8);
  // 16 seconds at 120 BPM.
  expect(new Set([...values(x, 'CurrentEnd'), ...values(x, 'LoopEnd')])).toEqual(new Set(['32']));
  expect(/<Tempo>[^]*?<Manual Value="([^"]+)"/.exec(x)![1]).toBe('120');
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
  const z = await unzip(await liveProject('My/Song', 120, 48000, [{ name: 'Bass', number: 3, data: new Blob([new Uint8Array(44 + 600)]), crc: 0 }]));
  expect([...z.keys()]).toEqual(['My Song Project/Ableton Project Info/', 'My Song Project/My Song.als', 'My Song Project/Samples/Imported/03 Bass.wav']);
  const x = await new Response(new Blob([await z.get('My Song Project/My Song.als')!()]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  expect(x).toMatch(/Dir="Samples" \/>\s*<RelativePathElement Id="1" Dir="Imported" \/>\s*<\/RelativePath>\s*<Name Value="03 Bass.wav"/);
  expect(values(x, 'DefaultDuration')).toEqual(['100']);
});
