import type { Mode } from './keys';

export interface NameBpm {
  bpm: number;
  /** False for a bare number that does not give whole bars. */
  sure: boolean;
}

const wholeBars = (seconds: number, bpm: number) => {
  const bars = (seconds * bpm) / 240;
  return Math.round(bars) >= 1 && Math.abs(bars - Math.round(bars)) * (240 / bpm) < 0.06;
};

export function bpmFromName(name: string, seconds: number): NameBpm | null {
  const base = name.replace(/\.[A-Za-z0-9]{2,4}$/, '');
  const explicit = /(?:^|[^\d.])(\d{2,3}(?:\.\d+)?)[ _-]*bpm/i.exec(base) ?? /bpm[ _-]*(\d{2,3}(?:\.\d+)?)/i.exec(base);
  if (explicit) {
    const v = Number(explicit[1]);
    if (v >= 40 && v <= 240) return { bpm: v, sure: true };
  }
  // A bare number, also when a key is glued to it as in "128Am".
  const found = [...base.matchAll(/(?<![\dA-Za-z.])(\d{2,3})(?![\d.])(?=$|[^A-Za-z]|[A-G][#b♯♭]?m)/g)]
    .map(m => Number(m[1])).filter(v => v >= 60 && v <= 200);
  const exact = found.find(v => wholeBars(seconds, v));
  if (exact) return { bpm: exact, sure: true };
  return found.length === 1 ? { bpm: found[0], sure: false } : null;
}

export interface NameKey {
  root: number;
  /** Null when the name has only a note, such as "_G.wav". */
  mode: Mode | null;
}

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const rootOf = (letter: string, acc = '') =>
  (NOTE[letter.toUpperCase()] + (/^(#|♯|s)/i.test(acc) ? 1 : /^(b|♭|f)/i.test(acc) ? 11 : 0)) % 12;

export function keyFromName(name: string): NameKey | null {
  const base = name.replace(/\.[A-Za-z0-9]{2,4}$/, '');
  const L = '(?<![A-Za-z#♯♭])';
  // "A minor", "F#_min", "Bbmaj7", "c sharp minor"
  const word = new RegExp(`${L}([A-Ga-g])[ _-]*(#|♯|♭|b|sharp|flat)?[ _-]*(major|minor|maj|min)(?![a-z])`, 'i').exec(base);
  if (word) return { root: rootOf(word[1], word[2]), mode: /^maj/i.test(word[3]) ? 'major' : 'minor' };
  // "Am", "F#m", "Bbm7", "c#m"
  const short = new RegExp(`${L}(?:([A-G])(#|♯|♭|b)?|([a-g])(#|♯))(m|M)7?(?![A-Za-z])`).exec(base);
  if (short) return { root: rootOf(short[1] ?? short[3], short[2] ?? short[4]), mode: short[5] === 'M' ? 'major' : 'minor' };
  // "F#" or "Bb" alone, or one capital letter as the last part or right next to a number.
  const sharp = new RegExp(`${L}([A-G])(#|♯|♭|b)(?![A-Za-z])`).exec(base);
  if (sharp) return { root: rootOf(sharp[1], sharp[2]), mode: null };
  const lone = /\d{2,3}(?:[ _-]*bpm)?[ _-]+([A-G])(?![A-Za-z\d])/i.exec(base) ?? /[ _-]([A-G])$/.exec(base) ?? /(?:^|[ _-])([A-G])[ _-]+\d{2,3}(?!\d)/.exec(base);
  return lone && lone[1] === lone[1].toUpperCase() ? { root: rootOf(lone[1]), mode: null } : null;
}

export function typeFromName(name: string): 'drums' | 'tonal' | null {
  const n = name.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  if (/\b(drums?|beats?|perc\w*|kicks?|hats?|hihats?|snares?|claps?|breaks?|breakbeats?|tops?|toploops?|rides?|cymbals?|shakers?|congas?|bongos?|toms?|rims?|tamb\w*)\b/.test(n)
    || /(drum|hihat|snare|percussion)/.test(n)) return 'drums';
  if (/(bass|synth|chord|piano|keys|guitar|melod|vocal|vox|pad|lead|pluck|arp|string|brass|organ|rhodes|flute|sax|choir)/.test(n)) return 'tonal';
  return null;
}
