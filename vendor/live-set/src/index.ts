/**
 * Writes the XML of an Ableton Live Set with audio tracks, MIDI tracks and locators.
 * Everything is copied from sets saved by Live 10, because the format is not documented. Newer versions open older sets.
 * Shared by Pattern Cloner and LoopSketch. No browser or Node code in here: an .als file is this text, gzipped.
 */
import midiTrack from './midi-track-template.ts';
import template from './set-template.ts';

/** All times are in beats (quarter notes) from the start of the set. */
export interface LiveClip { start: number; end: number; tail?: boolean }
/** An audio track whose clips are windows into its one file, so their edges can be dragged open. */
export interface LiveTrack { name: string; file: string; frames: number; clips: LiveClip[] }
/** `start` counts from the beginning of the clip. */
export interface LiveNote { pitch: number; start: number; length: number; velocity: number }
export interface LiveMidiClip { name?: string; start: number; end: number; notes: LiveNote[] }
export interface LiveMidiTrack { name: string; clips: LiveMidiClip[] }
export interface Marker { beat: number; name: string }
export interface LiveKey { root: number; mode: 'major' | 'minor' }

export interface LiveSetOptions {
  bpm: number;
  audio?: { sampleRate: number; tracks: LiveTrack[]; date?: number };
  midi?: LiveMidiTrack[];
  key?: LiveKey | null;
  markers?: Marker[];
}

const xml = (s: string) => s.replace(/[\u0000-\u001f]/g, ' ').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  // A name must never look like one of our placeholders.
  .replace(/\{\{/g, '&#123;&#123;');
const put = (s: string, values: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => String(values[k]));
/** Color numbers of Live's palette. Tracks count from 140, clips from 0. */
const COLORS = [1, 9, 12, 5, 10, 14, 7, 3];
/** Things that automation can point at. Their ids must be unique in the whole set. */
const TARGETS = /<((?:\w*ModulationTarget)|AutomationTarget|ControllerTargets\.\d+) Id="\d+">/g;

/** Splits a track into the text around its clip and the clip itself. */
function parts(model: string, clip: string) {
  const a = model.indexOf(`<${clip} `), b = model.indexOf(`</${clip}>`) + clip.length + 4;
  return { around: `${model.slice(0, a)}{{CLIPS}}\n${model.slice(b)}`, clip: model.slice(a, b) };
}

function keyTracks(notes: LiveNote[]): string {
  const byPitch = new Map<number, LiveNote[]>();
  for (const n of [...notes].sort((a, b) => a.start - b.start)) byPitch.set(n.pitch, [...(byPitch.get(n.pitch) ?? []), n]);
  let id = 1;
  return [...byPitch].sort((a, b) => a[0] - b[0]).map(([pitch, list], i) => `
<KeyTrack Id="${i}">
<Notes>
${list.map(n => `<MidiNoteEvent Time="${n.start}" Duration="${n.length}" Velocity="${n.velocity}" OffVelocity="64" IsEnabled="true" NoteId="${id++}" />`).join('\n')}
</Notes>
<MidiKey Value="${pitch}" />
</KeyTrack>`).join('');
}

export function buildLiveSet({ bpm, audio, midi = [], key = null, markers = [] }: LiveSetOptions): string {
  let next = Number(/<VolumeModulationTarget Id="(\d+)"/.exec(template)![1]);
  for (const m of template.matchAll(/ Id="(\d+)"/g)) next = Math.max(next, Number(m[1]) + 1);
  const from = template.indexOf('<AudioTrack '), to = template.indexOf('</AudioTrack>') + 14;
  const freshIds = (s: string) => s.replace(TARGETS, (_, name) => `<${name} Id="${next++}">`);

  const audioModel = parts(template.slice(from, to), 'AudioClip'), audioTracks = audio?.tracks ?? [];
  const audioXml = audioTracks.map((t, i) => {
    const color = COLORS[i % COLORS.length];
    const shared = { NAME: xml(t.name), FILE: xml(t.file), DATE: Math.floor((audio!.date ?? Date.now()) / 1000), CLIPCOLOR: color, FRAMES: t.frames, RATE: audio!.sampleRate,
      // The second marker sits 1/32 beat in and sets the tempo of the clip.
      MARKER: (60 / bpm) * 0.03125 };
    const clips = t.clips.map((c, k) => put(audioModel.clip, { ...shared, CLIP: k, START: c.start, END: c.end, CLIPNAME: xml(t.name) + (c.tail ? ' tail' : '') })).join('');
    return put(freshIds(audioModel.around), { ...shared, TRACK: 100 + i, TRACKCOLOR: 140 + color, CLIPS: clips });
  }).join('');

  const midiModel = parts(midiTrack, 'MidiClip');
  const midiXml = midi.map((t, i) => {
    const at = audioTracks.length + i, color = COLORS[at % COLORS.length];
    const clips = t.clips.map((c, k) => put(midiModel.clip, {
      CLIP: k, START: c.start, END: c.end, LENGTH: c.end - c.start, CLIPNAME: xml(c.name ?? t.name), CLIPCOLOR: color,
      KEYTRACKS: keyTracks(c.notes), NEXTNOTE: c.notes.length + 1,
    })).join('');
    return put(freshIds(midiModel.around), { NAME: xml(t.name), TRACK: 100 + at, TRACKCOLOR: 140 + color, CLIPS: clips });
  }).join('');

  const locators = markers.map((m, i) => `
<Locator Id="${i}">
<LomId Value="0" />
<Time Value="${m.beat}" />
<Name Value="${xml(m.name)}" />
<Annotation Value="" />
<IsSongStart Value="false" />
</Locator>`).join('') + '\n';
  return put(template.slice(0, from) + audioXml + midiXml + template.slice(to), {
    BPM: bpm, NEXT: next, ROOT: key?.root ?? 0, SCALE: key?.mode === 'minor' ? 'Minor' : 'Major', LOCATORS: locators,
  });
}
