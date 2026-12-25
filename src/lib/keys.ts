export type Mode = 'major' | 'minor';
export interface Key { root: number; mode: Mode }

export const ROOTS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const keyName = (k: Key | null) => (k ? `${ROOTS[k.root]} ${k.mode}` : 'Unknown');
export const sameKey = (a: Key | null, b: Key | null) => a?.root === b?.root && a?.mode === b?.mode;
/** Same notes, other mode: A minor and C major. */
export const relative = (k: Key): Key =>
  k.mode === 'minor' ? { root: (k.root + 3) % 12, mode: 'major' } : { root: (k.root + 9) % 12, mode: 'minor' };
