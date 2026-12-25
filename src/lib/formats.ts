/** Format helpers for what the browser cannot do itself. */
export type Format = 'wav' | 'aiff' | 'mp3' | 'other';

const tag = (v: DataView, at: number) =>
  at + 4 <= v.byteLength ? String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3)) : '';

export function formatOf(data: ArrayBuffer): Format {
  const v = new DataView(data);
  const head = tag(v, 0);
  if ((head === 'RIFF' || head === 'RF64') && tag(v, 8) === 'WAVE') return 'wav';
  if (head === 'FORM' && /^AIF[FC]$/.test(tag(v, 8))) return 'aiff';
  if (head.startsWith('ID3') || (v.byteLength > 2 && v.getUint8(0) === 0xff && (v.getUint8(1) & 0xe6) === 0xe2)) return 'mp3';
  return 'other';
}

/** Uncompressed AIFF and AIFC. Returns null for compressed variants. */
export function readAiff(data: ArrayBuffer): { channels: Float32Array[]; sampleRate: number } | null {
  const v = new DataView(data);
  let nCh = 0, frames = 0, bits = 0, sampleRate = 0, kind = 'NONE', sound = -1, soundEnd = 0;
  for (let p = 12; p + 8 <= v.byteLength;) {
    const id = tag(v, p), size = v.getUint32(p + 4), at = p + 8;
    if (id === 'COMM' && at + 18 <= v.byteLength) {
      nCh = v.getUint16(at);
      frames = v.getUint32(at + 2);
      bits = v.getUint16(at + 6);
      // 80-bit extended float
      sampleRate = Math.round((v.getUint32(at + 10) * 2 ** 32 + v.getUint32(at + 14)) * 2 ** ((v.getUint16(at + 8) & 0x7fff) - 16383 - 63));
      if (tag(v, 8) === 'AIFC') kind = tag(v, at + 18);
    } else if (id === 'SSND' && at + 8 <= v.byteLength) {
      sound = at + 8 + v.getUint32(at);
      soundEnd = Math.min(v.byteLength, at + size);
    }
    p = at + size + (size & 1);
  }
  const float = /^fl(32|64)$/i.test(kind);
  if (!nCh || !sampleRate || sound < 0 || !(float || ['NONE', 'twos', 'sowt'].includes(kind))) return null;
  const little = kind === 'sowt';
  const bytes = float ? (kind.endsWith('64') ? 8 : 4) : Math.ceil(bits / 8);
  if (bytes < 1 || (!float && bytes > 4)) return null;
  frames = Math.min(frames, Math.floor((soundEnd - sound) / (bytes * nCh)));
  if (frames < 1) return null;
  const read = float
    ? (at: number) => (bytes === 8 ? v.getFloat64(at) : v.getFloat32(at))
    : bytes === 1 ? (at: number) => v.getInt8(at) / 128
    : bytes === 2 ? (at: number) => v.getInt16(at, little) / 32768
    : bytes === 4 ? (at: number) => v.getInt32(at, little) / 2147483648
    : (at: number) => (little
      ? (v.getInt8(at + 2) << 16) | (v.getUint8(at + 1) << 8) | v.getUint8(at)
      : (v.getInt8(at) << 16) | (v.getUint8(at + 1) << 8) | v.getUint8(at + 2)) / 8388608;
  const channels = Array.from({ length: Math.min(2, nCh) }, (_, c) => {
    const out = new Float32Array(frames);
    for (let i = 0; i < frames; i++) out[i] = read(sound + (i * nCh + c) * bytes);
    return out;
  });
  return { channels, sampleRate };
}

/** MP3 encoders add silence around the audio. Reads how much, so a loop can start on time. */
export function mp3Gap(data: ArrayBuffer): { total: number; delay: number; padding: number; sampleRate: number } | null {
  const v = new DataView(data);
  let p = 0;
  if (tag(v, 0).startsWith('ID3') && v.byteLength > 10) {
    p = 10 + ((v.getUint8(6) & 127) << 21 | (v.getUint8(7) & 127) << 14 | (v.getUint8(8) & 127) << 7 | (v.getUint8(9) & 127));
  }
  for (const end = Math.min(v.byteLength - 4, p + 4096); p < end; p++) {
    const h = v.getUint32(p);
    if ((h >>> 21) !== 0x7ff) continue;
    const version = (h >>> 19) & 3, layer = (h >>> 17) & 3, rate = (h >>> 10) & 3;
    if (version === 1 || layer !== 1 || rate === 3) continue;
    const mpeg1 = version === 3, mono = ((h >>> 6) & 3) === 3;
    const sampleRate = [44100, 48000, 32000][rate] / (mpeg1 ? 1 : version === 2 ? 2 : 4);
    const xing = p + 4 + (mpeg1 ? (mono ? 17 : 32) : mono ? 9 : 17);
    if (!/^(Xing|Info)$/.test(tag(v, xing))) return null;
    const flags = v.getUint32(xing + 4);
    if (!(flags & 1)) return null;
    const count = v.getUint32(xing + 8);
    const lame = xing + 8 + 4 + (flags & 2 ? 4 : 0) + (flags & 4 ? 100 : 0) + (flags & 8 ? 4 : 0);
    if (lame + 24 > v.byteLength || !/^(LAME|Lavf|Lavc)/.test(tag(v, lame))) return null;
    const bits = v.getUint8(lame + 21) << 16 | v.getUint8(lame + 22) << 8 | v.getUint8(lame + 23);
    return { total: count * (mpeg1 ? 1152 : 576), delay: bits >> 12, padding: bits & 0xfff, sampleRate };
  }
  return null;
}

/** Removes encoder silence, unless the decoder already did. */
export function trimMp3(channels: Float32Array[], sampleRate: number, gap: NonNullable<ReturnType<typeof mp3Gap>>): Float32Array[] {
  const k = sampleRate / gap.sampleRate;
  const clean = Math.round((gap.total - gap.delay - gap.padding) * k);
  const have = channels[0].length;
  if (clean <= 0 || have - clean < 300 * k) return channels;
  const start = Math.round((gap.delay + 529) * k);
  if (start + clean > have + 1200 * k) return channels;
  return channels.map(c => c.slice(start, start + clean));
}
