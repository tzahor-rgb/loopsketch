import { expect, test } from 'vitest';
import { formatOf, readAiff, trimMp3, mp3Gap } from '../src/lib/formats';

function aiff(bits: number, kind: string | null, values: number[]) {
  const bytes = bits / 8, comm = kind ? 24 : 18, size = 12 + 8 + comm + 8 + 8 + values.length * bytes;
  const v = new DataView(new ArrayBuffer(size)); let p = 0;
  const str = (s: string) => { for (const c of s) v.setUint8(p++, c.charCodeAt(0)); };
  const u32 = (x: number) => { v.setUint32(p, x); p += 4; }, u16 = (x: number) => { v.setUint16(p, x); p += 2; };
  str('FORM'); u32(size - 8); str(kind ? 'AIFC' : 'AIFF');
  str('COMM'); u32(comm); u16(2); u32(values.length / 2); u16(bits); u16(16383 + 15); u32(44100 * 65536); u32(0);
  if (kind) { str(kind); u16(0); }
  str('SSND'); u32(8 + values.length * bytes); u32(0); u32(0);
  for (const x of values) {
    if (kind === 'fl32') v.setFloat32(p, x);
    else if (bits === 16) v.setInt16(p, x * 32768, kind === 'sowt');
    else { const i = x * 8388608; v.setInt8(p, i >> 16); v.setUint8(p + 1, (i >> 8) & 255); v.setUint8(p + 2, i & 255); }
    p += bytes;
  }
  return v.buffer;
}
test.each<[number, string | null]>([[16, null], [24, null], [16, 'sowt'], [32, 'fl32']])('AIFF %s bit %s', (bits, kind) => {
  const data = aiff(bits, kind, [0.5, -0.5, 0.25, -1]);
  expect(formatOf(data)).toBe('aiff');
  const r = readAiff(data)!;
  expect(r.sampleRate).toBe(44100);
  expect(r.channels.map(c => [...c])).toEqual([[0.5, 0.25], [-0.5, -1]]);
});
test('compressed AIFC is refused', () => expect(readAiff(aiff(16, 'ima4', [0, 0]))).toBeNull());

test('MP3 encoder silence', () => {
  const v = new DataView(new ArrayBuffer(400));
  v.setUint32(0, 0xfffb9000);
  const put = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  put(36, 'Info'); v.setUint32(40, 1); v.setUint32(44, 100); put(48, 'LAME3.100');
  const bits = (576 << 12) | 1000;
  v.setUint8(69, bits >> 16); v.setUint8(70, (bits >> 8) & 255); v.setUint8(71, bits & 255);
  const gap = mp3Gap(v.buffer)!;
  expect(gap).toEqual({ total: 115200, delay: 576, padding: 1000, sampleRate: 44100 });
  const full = [Float32Array.from({ length: 115200 + 1105 }, (_, i) => i)];
  const cut = trimMp3(full, 44100, gap)[0];
  expect([cut[0], cut.length]).toEqual([1105, 113624]);
  expect(trimMp3([cut], 44100, gap)[0]).toBe(cut);
});
