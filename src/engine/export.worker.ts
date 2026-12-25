import { crc32, crcJoin } from '../lib/crc';
import { toPcm24, WAV_HEADER, wavHeader } from '../lib/wav';
import { render, type RenderJob } from './render';

export interface ExportRequest { job: RenderJob; dir: string; mixName: string; stemNames: string[] }
export interface Exported { name: string; crc: number; over: number; blob?: Blob }
export type ExportEvent = { progress: number } | { files: Exported[] } | { error: string };

interface SyncFile { write(data: Uint8Array, at: { at: number }): number; truncate(n: number): void; flush(): void; close(): void }

/** Writes straight to a file on the device. Without file access the parts are kept as blobs. */
class Wav {
  crc = 0;
  over = 0;
  private frames = 0;
  private parts: BlobPart[] = [];
  constructor(readonly name: string, private readonly file: SyncFile | null) {}
  add(l: Float32Array, r: Float32Array, frames: number) {
    const { bytes, over } = toPcm24(l, r, frames);
    this.over = Math.max(this.over, over);
    this.crc = crc32(bytes, this.crc);
    if (this.file) {
      // A full disk can also show up as a short write.
      if (this.file.write(bytes, { at: WAV_HEADER + this.frames * 6 }) !== bytes.length) throw new DOMException('', 'QuotaExceededError');
    } else this.parts.push(new Blob([bytes as BlobPart]));
    this.frames += frames;
  }
  finish(sampleRate: number): Exported {
    const head = wavHeader(this.frames, sampleRate);
    const crc = crcJoin(crc32(head), this.crc, this.frames * 6);
    if (!this.file) return { name: this.name, crc, over: this.over, blob: new Blob([head as BlobPart, ...this.parts], { type: 'audio/wav' }) };
    this.file.write(head, { at: 0 });
    this.file.flush();
    return { name: this.name, crc, over: this.over };
  }
  close() { this.file?.close(); }
}

self.onmessage = async (e: MessageEvent<ExportRequest>) => {
  const { job, dir, mixName, stemNames } = e.data;
  const post = (m: ExportEvent) => self.postMessage(m);
  const files: Wav[] = [];
  try {
    const folder = await navigator.storage.getDirectory().then(r => r.getDirectoryHandle(dir, { create: true })).catch(() => null);
    const open = async (name: string) => {
      const h = folder && await folder.getFileHandle(name, { create: true }) as unknown as { createSyncAccessHandle?(): Promise<SyncFile> } | null;
      const f = new Wav(name, h?.createSyncAccessHandle ? await h.createSyncAccessHandle() : null);
      files.push(f);
      return f;
    };
    const mix = job.mix ? await open(mixName) : null;
    const stems: Wav[] = [];
    if (job.stems !== 'none') for (const n of stemNames) stems.push(await open(n));
    for (const c of render(job)) {
      if (c.mix) mix!.add(...c.mix, c.frames);
      c.stems.forEach((s, i) => stems[i].add(...s, c.frames));
      post({ progress: c.progress });
    }
    const done = files.map(f => f.finish(job.sampleRate));
    files.forEach(f => f.close());
    post({ files: done });
  } catch (err) {
    files.forEach(f => { try { f.close(); } catch { /* already closed */ } });
    post({ error: (err as DOMException)?.name === 'QuotaExceededError' ? 'there is not enough free space on this device' : err instanceof Error ? err.message : String(err) });
  }
};
