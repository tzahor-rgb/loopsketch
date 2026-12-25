export const WAV_HEADER = 44;

/** Header of a stereo 24-bit PCM file. */
export function wavHeader(frames: number, sampleRate: number): Uint8Array {
  const v = new DataView(new ArrayBuffer(WAV_HEADER)), bytes = frames * 6;
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 6, true);
  v.setUint16(32, 6, true); v.setUint16(34, 24, true); text(36, 'data'); v.setUint32(40, bytes, true);
  return new Uint8Array(v.buffer);
}

/** Interleaved 24-bit samples. `over` is the highest level that did not fit, or 0. */
export function toPcm24(left: Float32Array, right: Float32Array, frames: number): { bytes: Uint8Array; over: number } {
  const bytes = new Uint8Array(frames * 6);
  let over = 0;
  for (let i = 0, o = 0; i < frames; i++) {
    for (let c = 0; c < 2; c++) {
      const x = c ? right[i] : left[i], a = Math.abs(x);
      if (a > 1 && a > over) over = a;
      const n = Math.max(-8388608, Math.min(8388607, Math.round(x * 8388608)));
      bytes[o++] = n; bytes[o++] = n >> 8; bytes[o++] = n >> 16;
    }
  }
  return { bytes, over };
}

/** A name that every file system and cloud drive accepts. */
export const fileName = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80).trim() || 'Untitled';
