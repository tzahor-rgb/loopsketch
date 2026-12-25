/**
 * Ableton Live project: a folder with the set and its audio, packed as ZIP.
 * The set is made from one saved by Live 10, because the format is not documented. Newer versions open older sets.
 */
import template from '../../vendor/live-set.xml?raw';
import type { Key } from './keys';
import { fileName, WAV_HEADER } from './wav';
import { barInRun, BLOCK_BARS, labels, type Song } from './song';
import { crcOf, zip, type ZipFile } from './zip';

/** A stretch of the track, in beats. All clips of a track are windows into its one file, so their edges can be dragged open. */
export interface LiveClip { start: number; end: number; tail?: boolean }
export interface LiveTrack { name: string; file: string; frames: number; clips: LiveClip[] }
export interface Marker { beat: number; name: string }

const xml = (s: string) => s.replace(/[\u0000-\u001f]/g, ' ').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** Color numbers of Live's palette. Tracks count from 140, clips from 0. */
const COLORS = [1, 9, 12, 5, 10, 14, 7, 3];
/** Things that automation can point at. Their ids must be unique in the whole set. */
const TARGETS = /<((?:\w*ModulationTarget)|AutomationTarget) Id="\d+">/g;

export function liveSet(bpm: number, sampleRate: number, tracks: LiveTrack[], key: Key | null = null, markers: Marker[] = [], date = Date.now()): string {
  let next = Number(/<VolumeModulationTarget Id="(\d+)"/.exec(template)![1]);
  for (const m of template.matchAll(/ Id="(\d+)"/g)) next = Math.max(next, Number(m[1]) + 1);
  const from = template.indexOf('<AudioTrack '), to = template.indexOf('</AudioTrack>') + 14;
  const model = template.slice(from, to);
  const put = (s: string, values: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => String(values[k]));
  const a = model.indexOf('<AudioClip '), b = model.indexOf('</AudioClip>') + 13;
  const clipModel = model.slice(a, b), clipsHere = '{{CLIPS}}\n';
  const body = tracks.map((t, i) => {
    const color = COLORS[i % COLORS.length];
    const shared = { NAME: xml(t.name), FILE: xml(t.file), DATE: Math.floor(date / 1000), CLIPCOLOR: color, FRAMES: t.frames, RATE: sampleRate,
      // The second marker sits 1/32 beat in and sets the tempo of the clip.
      MARKER: (60 / bpm) * 0.03125 };
    const clips = t.clips.map((c, k) => put(clipModel, { ...shared, CLIP: k, START: c.start, END: c.end, CLIPNAME: xml(t.name) + (c.tail ? ' tail' : '') })).join('');
    return put((model.slice(0, a) + clipsHere + model.slice(b)).replace(TARGETS, (_, name) => `<${name} Id="${next++}">`), {
      ...shared, TRACK: 100 + i, TRACKCOLOR: 140 + color, CLIPS: clips,
    });
  }).join('');
  const locators = markers.map((m, i) => `
<Locator Id="${i}">
<LomId Value="0" />
<Time Value="${m.beat}" />
<Name Value="${xml(m.name)}" />
<Annotation Value="" />
<IsSongStart Value="false" />
</Locator>`).join('') + '\n';
  return put(template.slice(0, from) + body + template.slice(to), { BPM: bpm, NEXT: next, ROOT: key?.root ?? 0, SCALE: key?.mode === 'minor' ? 'Minor' : 'Major', LOCATORS: locators });
}

/** One clip for each time the track comes in, cut where named sections begin and end. Beats count from bar `from`. */
export function clipsOf(song: Song, row: number, from: number, to: number): LiveClip[] {
  const cells = song.rows[row], cuts = new Set(song.sections.flatMap(s => [s.start, s.start + s.len]).map(x => x * BLOCK_BARS));
  const out: LiveClip[] = [];
  for (let bar = from; bar < to; bar++) {
    if (barInRun(cells, bar) < 0) continue;
    const last = out[out.length - 1], beat = (bar - from) * 4;
    if (last?.end === beat && !cuts.has(bar)) last.end += 4;
    else out.push({ start: beat, end: beat + 4 });
  }
  return out;
}

/** Sections as locators. One that is already going on at bar `from` is marked at the start. */
export function markersOf(song: Song, from: number, to: number): Marker[] {
  const names = labels(song);
  return song.sections.flatMap((s, i) => {
    const a = Math.max(from, s.start * BLOCK_BARS);
    return a < Math.min(to, (s.start + s.len) * BLOCK_BARS) ? [{ beat: (a - from) * 4, name: names[i].text }] : [];
  });
}

const QUIET = 2 ** 23 * 10 ** (-72 / 20);
/** Echoes and reverb after a clip become a clip of their own, up to where they fade away. Silence gets none. */
export async function withTails(clips: LiveClip[], data: Blob, bpm: number, sampleRate: number): Promise<LiveClip[]> {
  const perBeat = (sampleRate * 60) / bpm, frames = (data.size - WAV_HEADER) / 6, end = frames / perBeat;
  const loud = async (a: number, b: number) => {
    const at = (beat: number) => WAV_HEADER + Math.min(frames, Math.round(beat * perBeat)) * 6;
    const x = new Uint8Array(await data.slice(at(a), at(b)).arrayBuffer());
    for (let i = 0; i < x.length; i += 3) if (Math.abs(((x[i] | (x[i + 1] << 8) | (x[i + 2] << 16)) << 8) >> 8) > QUIET) return true;
    return false;
  };
  const out: LiveClip[] = [];
  for (const [i, c] of clips.entries()) {
    out.push(c);
    const stop = clips[i + 1]?.start ?? end;
    let to = c.end;
    // The last bar before the end of the file can be a part of one; rounding alone is no bar.
    while (to < stop - 0.001 && await loud(to, Math.min(stop, to + 4))) to = Math.min(stop, to + 4);
    if (to > c.end) out.push({ start: c.end, end: to, tail: true });
  }
  return out;
}

export async function liveProject(name: string, bpm: number, sampleRate: number, stems: { name: string; number: number; data: Blob; crc: number; clips: LiveClip[] }[], key: Key | null = null, markers: Marker[] = []): Promise<Blob> {
  const folder = `${fileName(name)} Project`;
  const files = stems.map(s => ({ ...s, file: `${String(s.number).padStart(2, '0')} ${fileName(s.name)}.wav` }));
  const tracks: LiveTrack[] = [];
  for (const f of files) tracks.push({ name: f.name, file: f.file, frames: (f.data.size - WAV_HEADER) / 6, clips: await withTails(f.clips, f.data, bpm, sampleRate) });
  const set = liveSet(bpm, sampleRate, tracks, key, markers);
  const als = await new Response(new Blob([set]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  const out: ZipFile[] = [
    // Live takes a folder with this one inside for a project, and then finds samples relative to it.
    { name: `${folder}/Ableton Project Info/`, data: new Blob([]), crc: 0 },
    { name: `${folder}/${fileName(name)}.als`, data: als, crc: await crcOf(als) },
    ...files.map(f => ({ name: `${folder}/Samples/Imported/${f.file}`, data: f.data, crc: f.crc })),
  ];
  return zip(out);
}
