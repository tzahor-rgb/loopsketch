/** The arrangement: which 4-bar blocks each track plays, plus named sections. All functions are pure. */
export const BLOCK_BARS = 4;
export const MAX_BLOCKS = 32;
export const LENGTHS = [32, 64, 96, 128];

export interface Section { name: string; start: number; len: number }
export interface Song {
  bars: number;
  /** One row per track, always MAX_BLOCKS long. Blocks past the end are kept but silent. */
  rows: boolean[][];
  /** Sorted, never overlapping. In blocks. */
  sections: Section[];
}

export const row = (on = false): boolean[] => Array(MAX_BLOCKS).fill(on);
export const blocksOf = (s: Song) => s.bars / BLOCK_BARS;

/** Bars since the track last came in, or -1 when it is silent. A loop starts over each time its track comes in. */
export function barInRun(cells: boolean[], bar: number): number {
  let b = Math.floor(bar / BLOCK_BARS);
  if (!cells[b]) return -1;
  while (b > 0 && cells[b - 1]) b--;
  return bar - b * BLOCK_BARS;
}

const sorted = (s: Section[]) => [...s].sort((a, b) => a.start - b.start);
const overlaps = (a: Section, b: Section) => a.start < b.start + b.len && b.start < a.start + a.len;

export interface Range { top: number; bottom: number; from: number; to: number } // inclusive

export const fill = (s: Song, r: Range, on: boolean): Song => ({
  ...s, rows: s.rows.map((c, y) => (y < r.top || y > r.bottom ? c : c.map((v, x) => (x < r.from || x > r.to ? v : on)))),
});

export const copy = (s: Song, r: Range): boolean[][] => s.rows.slice(r.top, r.bottom + 1).map(c => c.slice(r.from, r.to + 1));

/** Pastes with its top-left corner at the given cell. What does not fit is dropped. */
export const paste = (s: Song, clip: boolean[][], top: number, from: number): Song => ({
  ...s, rows: s.rows.map((c, y) => c.map((v, x) => (x < blocksOf(s) ? clip[y - top]?.[x - from] ?? v : v))),
});

/** Number of blocks up to the last one that has sound or a section. */
export function usedBlocks(s: Song): number {
  let n = 0;
  for (const c of s.rows) for (let x = blocksOf(s) - 1; x >= n; x--) if (c[x]) { n = x + 1; break; }
  for (const x of s.sections) if (x.start < blocksOf(s)) n = Math.max(n, x.start + x.len);
  return n;
}

const barsFor = (blocks: number) => LENGTHS.find(l => l >= blocks * BLOCK_BARS) ?? 0;

export function nextName(s: Song): string {
  const used = new Set(s.sections.map(x => x.name));
  for (let i = 0; i < 26; i++) { const n = String.fromCharCode(65 + i); if (!used.has(n)) return n; }
  return 'Part';
}

/** Names a range. Names that were in the way are removed, the blocks stay. */
export function addSection(s: Song, sec: Section): Song {
  return { ...s, sections: sorted([...s.sections.filter(x => !overlaps(x, sec)), sec]) };
}
export const dropSection = (s: Song, i: number): Song => ({ ...s, sections: s.sections.filter((_, k) => k !== i) });
export const renameSection = (s: Song, i: number, name: string): Song =>
  ({ ...s, sections: s.sections.map((x, k) => (k === i ? { ...x, name } : x)) });

/** Copies a section to right after itself, moving the rest of the song along. Null if it would pass 128 bars. */
export function repeatSection(s: Song, i: number): Song | null {
  const sec = s.sections[i], at = sec.start + sec.len, end = blocksOf(s);
  // Inserting in the middle of the song pushes real content; an empty rest can simply be used.
  const used = usedBlocks(s);
  const bars = Math.max(s.bars, barsFor(Math.max(used, at) + sec.len));
  if ((Math.max(used, at) + sec.len) > MAX_BLOCKS) return null;
  const rows = s.rows.map(c => {
    const own = c.slice(sec.start, at);
    return [...c.slice(0, at), ...own, ...c.slice(at, end), ...row()].slice(0, bars / BLOCK_BARS).concat(row()).slice(0, MAX_BLOCKS);
  });
  const moved = s.sections.filter(x => x.start < end).map(x => (x.start >= at ? { ...x, start: x.start + sec.len } : x));
  return { bars, rows, sections: sorted([...moved, { ...sec, start: at }]) };
}

/** Copies a section to just after everything else in the song. */
export function appendSection(s: Song, i: number): Song | null {
  const sec = s.sections[i], at = usedBlocks(s), end = blocksOf(s);
  if (at + sec.len > MAX_BLOCKS) return null;
  const bars = Math.max(s.bars, barsFor(at + sec.len));
  const rows = s.rows.map(c => c.map((v, x) => (x >= at && x < at + sec.len ? c[sec.start + x - at] : x >= end ? false : v)));
  return { bars, rows, sections: sorted([...s.sections.filter(x => x.start < end), { ...sec, start: at }]) };
}

const pattern = (s: Song, x: Section) => `${x.len}:` + s.rows.map(c => c.slice(x.start, x.start + x.len).map(Number).join('')).join('/');

/** "A", "A alt", "A alt 2": the first section with a name is the original, copies that differ are alternates. */
export function labels(s: Song): { text: string; alt: boolean }[] {
  const seen = new Map<string, string[]>();
  return s.sections.map(x => {
    const known = seen.get(x.name) ?? [];
    seen.set(x.name, known);
    const p = pattern(s, x);
    let i = known.indexOf(p);
    if (i < 0) i = known.push(p) - 1;
    return { text: x.name + (i === 0 ? '' : i === 1 ? ' alt' : ` alt ${i}`), alt: i > 0 };
  });
}

/** Makes an alternate equal to its original again. */
export function matchOriginal(s: Song, i: number): Song {
  const x = s.sections[i], o = s.sections.find(y => y.name === x.name)!;
  return { ...s, rows: s.rows.map(c => c.map((v, k) => (k >= x.start && k < x.start + Math.min(x.len, o.len) ? c[o.start + k - x.start] : v))) };
}
