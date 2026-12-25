/** Plain ZIP files without compression: audio hardly shrinks, and nothing has to be copied. */
import { crc32 } from './crc';

export interface ZipFile { name: string; data: Blob; crc: number }

export async function crcOf(blob: Blob): Promise<number> {
  let crc = 0;
  for (let at = 0; at < blob.size; at += 4e6) crc = crc32(new Uint8Array(await blob.slice(at, at + 4e6).arrayBuffer()), crc);
  return crc;
}

export function zip(files: ZipFile[], when = new Date()): Blob {
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = (Math.max(0, when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const parts: BlobPart[] = [], index: BlobPart[] = [];
  let at = 0, indexSize = 0;
  for (const f of files) {
    const name = new TextEncoder().encode(f.name);
    const head = (central: boolean) => {
      const v = new DataView(new ArrayBuffer((central ? 46 : 30) + name.length));
      let o = 0;
      const u16 = (n: number) => { v.setUint16(o, n, true); o += 2; }, u32 = (n: number) => { v.setUint32(o, n, true); o += 4; };
      u32(central ? 0x02014b50 : 0x04034b50);
      if (central) u16(20);
      u16(20); u16(0x0800); u16(0); u16(time); u16(date); u32(f.crc); u32(f.data.size); u32(f.data.size); u16(name.length); u16(0);
      if (central) { u16(0); u16(0); u16(0); u32(0); u32(at); }
      new Uint8Array(v.buffer).set(name, o);
      return v.buffer;
    };
    const local = head(false), entry = head(true);
    parts.push(local, f.data);
    index.push(entry);
    at += local.byteLength + f.data.size;
    indexSize += entry.byteLength;
  }
  if (at + indexSize > 0xffffffff) throw new Error('more than 4 GB does not fit into one ZIP file');
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, indexSize, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...index, end.buffer], { type: 'application/zip' });
}

/** Reads the index only. Contents are read when asked for, so big files do not fill the memory. */
export async function unzip(file: Blob): Promise<Map<string, () => Promise<ArrayBuffer>>> {
  const bad = () => new Error('this is not a complete ZIP file');
  const tailAt = Math.max(0, file.size - 65557), tail = new DataView(await file.slice(tailAt).arrayBuffer());
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw bad();
  const count = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), start = tail.getUint32(e + 16, true);
  const v = new DataView(await file.slice(start, start + size).arrayBuffer());
  const out = new Map<string, () => Promise<ArrayBuffer>>();
  for (let i = 0, o = 0; i < count; i++) {
    if (o + 46 > v.byteLength || v.getUint32(o, true) !== 0x02014b50) throw bad();
    const method = v.getUint16(o + 10, true), crc = v.getUint32(o + 16, true), packed = v.getUint32(o + 20, true);
    const n = v.getUint16(o + 28, true), extra = v.getUint16(o + 30, true) + v.getUint16(o + 32, true), local = v.getUint32(o + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(v.buffer, o + 46, n));
    o += 46 + n + extra;
    out.set(name, async () => {
      const h = new DataView(await file.slice(local, local + 30).arrayBuffer());
      const from = local + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      let body: Blob = file.slice(from, from + packed);
      // Not written by us, but another app may have packed the files again.
      if (method === 8) body = await new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      else if (method !== 0) throw new Error(`"${name}" is packed in an unknown way`);
      const data = await body.arrayBuffer();
      if (crc32(new Uint8Array(data)) !== crc) throw new Error(`"${name}" is damaged`);
      return data;
    });
  }
  return out;
}
