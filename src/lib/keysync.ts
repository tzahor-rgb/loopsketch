/** Which transposition a track gets, and why. */
import type { Key } from './keys';
import type { Level, LoopType } from './loop';

export const MAX_SHIFT = 24;
export const clampShift = (n: number) => Math.max(-MAX_SHIFT, Math.min(MAX_SHIFT, Math.round(n)));

/** A minor and C major use the same notes, so both count as C. */
const majorRoot = (k: Key) => (k.mode === 'major' ? k.root : (k.root + 3) % 12);

/** Smallest shift that brings a loop into the project key. A tritone goes up. */
export function autoShift(loop: Key, project: Key): number {
  const up = (majorRoot(project) - majorRoot(loop) + 12) % 12;
  return up > 6 ? up - 12 : up;
}

export const transpose = (k: Key, shift: number): Key => ({ root: (((k.root + shift) % 12) + 12) % 12, mode: k.mode });

export interface Pitch {
  /** Null = never touched: tonal loops start locked, drums start unlocked. */
  locked: boolean | null;
  /** Shift while unlocked. */
  manual: number;
  /** Manual value from before the last relock, offered again after unlocking. */
  last: number | null;
}
export const freshPitch = (): Pitch => ({ locked: null, manual: 0, last: null });

export interface LoopKey { key: Key | null; level: Level; type: LoopType }

export type Reason = 'ok' | 'no-project-key' | 'unknown-key' | 'unsure-key';
export interface PitchState {
  locked: boolean;
  shift: number;
  /** Why a locked track is or is not transposed. */
  reason: Reason;
  result: Key | null;
}

export function pitchState(p: Pitch, loop: LoopKey, project: Key | null): PitchState {
  const locked = p.locked ?? loop.type === 'tonal';
  const result = (shift: number) => loop.key && transpose(loop.key, shift);
  if (!locked) return { locked, shift: p.manual, reason: 'ok', result: result(p.manual) };
  const reason: Reason = !loop.key ? 'unknown-key' : loop.level === 'low' ? 'unsure-key' : !project ? 'no-project-key' : 'ok';
  const shift = reason === 'ok' ? autoShift(loop.key!, project!) : 0;
  return { locked, shift, reason, result: result(shift) };
}

/** Unlock keeps the shift that is sounding now. Relock goes back to automatic and remembers the manual value. */
export function toggleLock(p: Pitch, now: PitchState): Pitch {
  return now.locked ? { locked: false, manual: now.shift, last: p.last } : { locked: true, manual: p.manual, last: p.manual };
}
