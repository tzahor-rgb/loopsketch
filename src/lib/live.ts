/**
 * Ableton Live project: a folder with the set and its audio, packed as ZIP.
 * The set is made from one saved by Live 10, because the format is not documented. Newer versions open older sets.
 */
import template from '../../vendor/live-set.xml?raw';
import type { Key } from './keys';
import { fileName, WAV_HEADER } from './wav';
import { crcOf, zip, type ZipFile } from './zip';

export interface LiveTrack { name: string; file: string; frames: number }

const xml = (s: string) => s.replace(/[\u0000-\u001f]/g, ' ').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** Color numbers of Live's palette. Tracks count from 140, clips from 0. */
const COLORS = [1, 9, 12, 5, 10, 14, 7, 3];
/** Things that automation can point at. Their ids must be unique in the whole set. */
const TARGETS = /<((?:\w*ModulationTarget)|AutomationTarget) Id="\d+">/g;

export function liveSet(bpm: number, sampleRate: number, tracks: LiveTrack[], key: Key | null = null, date = Date.now()): string {
  let next = Number(/<VolumeModulationTarget Id="(\d+)"/.exec(template)![1]);
  for (const m of template.matchAll(/ Id="(\d+)"/g)) next = Math.max(next, Number(m[1]) + 1);
  const from = template.indexOf('<AudioTrack '), to = template.indexOf('</AudioTrack>') + 14;
  const model = template.slice(from, to);
  const put = (s: string, values: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => String(values[k]));
  const body = tracks.map((t, i) => {
    const color = COLORS[i % COLORS.length];
    return put(model.replace(TARGETS, (_, name) => `<${name} Id="${next++}">`), {
      TRACK: 100 + i, NAME: xml(t.name), FILE: xml(t.file), TRACKCOLOR: 140 + color, CLIPCOLOR: color, DATE: Math.floor(date / 1000),
      FRAMES: t.frames, RATE: sampleRate, BEATS: (t.frames / sampleRate) * (bpm / 60),
      // The second marker sits 1/32 beat in and sets the tempo of the clip.
      MARKER: (60 / bpm) * 0.03125,
    });
  }).join('');
  return put(template.slice(0, from) + body + template.slice(to), { BPM: bpm, NEXT: next, ROOT: key?.root ?? 0, SCALE: key?.mode === 'minor' ? 'Minor' : 'Major' });
}

export async function liveProject(name: string, bpm: number, sampleRate: number, stems: { name: string; number: number; data: Blob; crc: number }[], key: Key | null = null): Promise<Blob> {
  const folder = `${fileName(name)} Project`;
  const files = stems.map(s => ({ ...s, file: `${String(s.number).padStart(2, '0')} ${fileName(s.name)}.wav` }));
  const set = liveSet(bpm, sampleRate, files.map(f => ({ name: f.name, file: f.file, frames: (f.data.size - WAV_HEADER) / 6 })), key);
  const als = await new Response(new Blob([set]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  const out: ZipFile[] = [
    // Live takes a folder with this one inside for a project, and then finds samples relative to it.
    { name: `${folder}/Ableton Project Info/`, data: new Blob([]), crc: 0 },
    { name: `${folder}/${fileName(name)}.als`, data: als, crc: await crcOf(als) },
    ...files.map(f => ({ name: `${folder}/Samples/Imported/${f.file}`, data: f.data, crc: f.crc })),
  ];
  return zip(out);
}
