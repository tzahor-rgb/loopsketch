/** Everything kept on the device: original files, their settings and the projects. */
import type { Fx } from './lib/fx';
import type { Key } from './lib/keys';
import type { Pitch } from './lib/keysync';
import type { Auto, Manual } from './lib/loop';
import type { Section } from './lib/song';

export interface Sample {
  id: string;
  name: string;
  /** File name at import, kept when the loop is renamed. */
  file?: string;
  added: number;
  bytes: number;
  /** Decoded length at the app's sample rate, after encoder silence is removed. */
  frames: number;
  auto: Auto;
  manual: Manual;
  demo?: 'drums' | 'chords';
}
export interface Session {
  bpm: number;
  key?: Key | null;
  /** Loop that the project key was taken from. */
  keyFrom?: string | null;
  tracks: ({ sample: string; volume: number; muted: boolean; pitch?: Pitch; pan?: number; solo?: boolean; cells?: boolean[]; fx?: Fx } | null)[];
  bars?: number;
  sections?: Section[];
  loop?: { on: boolean; from: number; to: number };
  start?: number;
}
export interface Project extends Session { id: string; name: string; created: number; updated: number }

let opening: Promise<IDBDatabase> | null = null;
const open = () => (opening ??= new Promise<IDBDatabase>((ok, fail) => {
  const r = indexedDB.open('loopsketch', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('samples', { keyPath: 'id' });
    r.result.createObjectStore('files');
    r.result.createObjectStore('state');
  };
  r.onsuccess = () => {
    // iOS can close the database while the app is in the background; reopen on next use.
    r.result.onclose = () => { opening = null; };
    ok(r.result);
  };
  r.onerror = () => { opening = null; fail(r.error); };
}));

async function run<T>(stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  const attempt = async () => {
    const tx = (await open()).transaction(stores, mode);
    return new Promise<T>((ok, fail) => {
      const req = work(tx);
      tx.oncomplete = () => ok(req?.result as T);
      tx.onabort = tx.onerror = () => fail(tx.error ?? new Error('Storage failed'));
    });
  };
  try {
    return await attempt();
  } catch (err) {
    if ((err as DOMException)?.name !== 'InvalidStateError') throw err;
    opening = null;
    return attempt();
  }
}

export const store = {
  samples: () => run<Sample[]>(['samples'], 'readonly', tx => tx.objectStore('samples').getAll()),
  file: (id: string) => run<ArrayBuffer | undefined>(['files'], 'readonly', tx => tx.objectStore('files').get(id)),
  add: (s: Sample, file?: ArrayBuffer) => run<unknown>(['samples', 'files'], 'readwrite', tx => {
    tx.objectStore('samples').put(s);
    if (file) tx.objectStore('files').put(file, s.id);
  }),
  save: (s: Sample) => run<unknown>(['samples'], 'readwrite', tx => { tx.objectStore('samples').put(s); }),
  remove: (id: string) => run<unknown>(['samples', 'files'], 'readwrite', tx => {
    tx.objectStore('samples').delete(id);
    tx.objectStore('files').delete(id);
  }),
  /** The only project of versions before 0.6. */
  session: () => run<Session | undefined>(['state'], 'readonly', tx => tx.objectStore('state').get('session')),
  projects: () => run<Project[]>(['state'], 'readonly', tx => tx.objectStore('state').getAll(IDBKeyRange.bound('project:', 'project;'))),
  current: () => run<string | undefined>(['state'], 'readonly', tx => tx.objectStore('state').get('current')),
  setCurrent: (id: string) => run<unknown>(['state'], 'readwrite', tx => { tx.objectStore('state').put(id, 'current'); }),
  saveProject: (p: Project) => run<unknown>(['state'], 'readwrite', tx => { tx.objectStore('state').put(p, `project:${p.id}`); }),
  removeProject: (id: string) => run<unknown>(['state'], 'readwrite', tx => { tx.objectStore('state').delete(`project:${id}`); }),
};

/** Asks the browser not to clear our data. Returns whether it agreed. */
export async function protect(ask: boolean): Promise<boolean> {
  try {
    if (await navigator.storage.persisted()) return true;
    return ask ? await navigator.storage.persist() : false;
  } catch {
    return false;
  }
}
