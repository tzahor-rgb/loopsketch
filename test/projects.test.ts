import { expect, test } from 'vitest';
import { readBackup, writeBackup } from '../src/backup';
import { History } from '../src/lib/history';
import type { Project, Sample } from '../src/store';

test('undo and redo walk through whole states, and a new change drops the redo', () => {
  const h = new History<{ n: number }>(3);
  h.reset({ n: 0 });
  h.mark({ n: 0 });
  expect(h.canUndo).toBe(false);
  [1, 2, 2, 3].forEach(n => h.mark({ n }));
  expect([h.undo(), h.undo(), h.redo()]).toEqual([{ n: 2 }, { n: 1 }, { n: 2 }]);
  h.mark({ n: 9 });
  expect(h.canRedo).toBe(false);
  expect(h.undo()).toEqual({ n: 2 });
  [4, 5, 6, 7].forEach(n => h.mark({ n }));
  expect([h.undo(), h.undo(), h.undo(), h.undo()]).toEqual([{ n: 6 }, { n: 5 }, { n: 4 }, null]);
});

const sample = (id: string, name: string, extra = {}): Sample => ({ id, name, added: 1, bytes: 4, frames: 100, auto: { bpm: 120 } as unknown as Sample['auto'], manual: {}, ...extra });
const project = { id: 'p', name: 'Song', created: 1, updated: 1, bpm: 120, keyFrom: 'a', tracks: [{ sample: 'a', volume: 1, muted: false }, { sample: 'b', volume: 1, muted: false }] } as Project;
const audio: Record<string, ArrayBuffer> = { a: Uint8Array.of(1, 2, 3, 4).buffer, b: Uint8Array.of(5, 6, 7, 8).buffer };
const restore = async (zip: Blob, library: Sample[]) => {
  const files = new Map<string, ArrayBuffer | undefined>();
  let n = 0;
  const r = await readBackup(zip, library, async (s, d) => { files.set(s.id, d); library.push(s); }, () => `new${n++}`);
  return { ...r, files };
};

test('backup: comes back complete on an empty device', async () => {
  const zip = await writeBackup(project, [sample('a', 'Bass.wav'), sample('b', 'Bass.wav')], async id => audio[id]);
  const r = await restore(zip, []);
  expect(r.project.tracks.map(t => t?.sample)).toEqual(['a', 'b']);
  expect(r.project.id).not.toBe('p');
  expect(new Uint8Array(r.files.get('b')!)).toEqual(new Uint8Array(audio.b));
});

test('backup: known loops are used again, changed ones are added beside the current ones', async () => {
  const zip = await writeBackup(project, [sample('a', 'A.wav'), sample('b', 'B.wav')], async id => audio[id]);
  const library = [sample('a', 'A.wav'), sample('b', 'B.wav', { manual: { bars: 8 } })];
  const r = await restore(zip, library);
  expect(r.added.length).toBe(1);
  expect(r.project.keyFrom).toBe('a');
  expect(r.project.tracks[0]!.sample).toBe('a');
  expect(r.project.tracks[1]!.sample).toMatch(/^new/);
  expect(library[1].manual).toEqual({ bars: 8 });
});

test('backup: damaged or foreign files change nothing', async () => {
  const zip = await writeBackup(project, [sample('a', 'A.wav'), sample('b', 'B.wav')], async id => audio[id]);
  const raw = new Uint8Array(await zip.arrayBuffer()), at = raw.findIndex((v, i) => v === 5 && raw[i + 1] === 6 && raw[i + 2] === 7);
  raw[at] = 0;
  const library: Sample[] = [];
  await expect(restore(new Blob([raw]), library)).rejects.toThrow('damaged');
  expect(library).toEqual([]);
  await expect(restore(new Blob(['hello']), library)).rejects.toThrow('ZIP');
  await expect(writeBackup(project, [sample('a', 'A.wav')], async () => undefined)).rejects.toThrow('missing');
});
