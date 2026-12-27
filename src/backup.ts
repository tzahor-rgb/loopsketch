/** One project with its audio in one ordinary ZIP file. */
import { fileName } from './lib/wav';
import { crcOf, unzip, zip, type ZipFile } from './lib/zip';
import type { Project, Sample } from './store';

interface Contents { app: 'loopsketch'; format: 1; project: Project; samples: (Sample & { path?: string })[] }

export async function writeBackup(project: Project, samples: Sample[], file: (id: string) => Promise<ArrayBuffer | undefined>): Promise<Blob> {
  const files: ZipFile[] = [], list: Contents['samples'] = [];
  for (const [i, s] of samples.entries()) {
    if (s.demo) { list.push(s); continue; }
    const data = await file(s.id);
    if (!data) throw new Error(`the audio of "${s.name}" is missing from storage`);
    const path = `loops/${String(i + 1).padStart(2, '0')} ${fileName(s.file ?? s.name)}`;
    const blob = new Blob([data]);
    files.push({ name: path, data: blob, crc: await crcOf(blob) });
    list.push({ ...s, path });
  }
  const contents: Contents = { app: 'loopsketch', format: 1, project, samples: list };
  const json = new Blob([JSON.stringify(contents)]);
  return zip([{ name: 'project.json', data: json, crc: await crcOf(json) }, ...files]);
}

/** Loops that are already here with the same settings are used again. Everything else is added, nothing is changed. */
export async function readBackup(
  file: Blob, library: Sample[], add: (s: Sample, data?: ArrayBuffer) => Promise<unknown>, newId: () => string,
): Promise<{ project: Project; added: Sample[] }> {
  const entries = await unzip(file), json = entries.get('project.json');
  const contents = json && JSON.parse(new TextDecoder().decode(await json())) as Contents;
  if (contents?.app !== 'loopsketch' || !contents.project?.tracks) throw new Error('this is not a Sketcher 27 backup');
  if (contents.format !== 1) throw new Error('this backup was made by a newer version of Sketcher 27');
  // Reads all audio before storing any, so a damaged file changes nothing.
  const ids = new Map<string, string>(), fresh: { s: Sample; read?: () => Promise<ArrayBuffer> }[] = [];
  const settings = (s: Sample) => JSON.stringify([s.frames, s.bytes, s.auto, s.manual]);
  for (const { path, ...s } of contents.samples) {
    const here = library.find(x => settings(x) === settings(s) && (x.id === s.id || (x.file ?? x.name) === (s.file ?? s.name)));
    if (here) { ids.set(s.id, here.id); continue; }
    const read = path ? entries.get(path) : undefined;
    if (!s.demo && !read) throw new Error(`the audio of "${s.name}" is missing from the backup`);
    if (read) await read();
    const id = library.some(x => x.id === s.id) ? newId() : s.id;
    ids.set(s.id, id);
    fresh.push({ s: { ...s, id }, read });
  }
  for (const f of fresh) await add(f.s, await f.read?.());
  const p = contents.project;
  return {
    added: fresh.map(f => f.s),
    project: {
      ...p, id: newId(), updated: Date.now(), keyFrom: p.keyFrom ? ids.get(p.keyFrom) ?? null : p.keyFrom,
      tracks: p.tracks.map(t => (t && ids.has(t.sample) ? { ...t, sample: ids.get(t.sample)! } : null)),
    },
  };
}
