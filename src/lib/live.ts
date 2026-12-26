/**
 * Ableton Live project: a folder with the set and its audio, packed as ZIP.
 * The set itself is written by vendor/live-set, which is shared with Pattern Cloner. Do not edit it here, see scripts/vendor-live-set.mjs.
 */
import { buildLiveSet, type LiveClip, type LiveTrack, type Marker } from '../../vendor/live-set/src/index';
import type { Key } from './keys';
import { fileName, WAV_HEADER } from './wav';
import { barInRun, BLOCK_BARS, labels, type Song } from './song';
import { crcOf, zip, type ZipFile } from './zip';

export type { LiveClip, LiveTrack, Marker };

export const liveSet = (bpm: number, sampleRate: number, tracks: LiveTrack[], key: Key | null = null, markers: Marker[] = [], date = Date.now()) =>
  buildLiveSet({ bpm, audio: { sampleRate, tracks, date }, key, markers });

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
