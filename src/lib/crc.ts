const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });

/** CRC-32 as used in ZIP files. Pass the previous result to continue. */
export function crc32(data: Uint8Array, crc = 0): number {
  let c = ~crc;
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}

const times = (m: Uint32Array, v: number) => { let s = 0; for (let i = 0; v; i++, v >>>= 1) if (v & 1) s ^= m[i]; return s >>> 0; };
const square = (m: Uint32Array) => m.map(v => times(m, v));

/** CRC of two pieces in a row, from the CRC of each and the length of the second. */
export function crcJoin(a: number, b: number, length: number): number {
  // One zero bit as a matrix, squared up to one zero byte.
  let m: Uint32Array = Uint32Array.from({ length: 32 }, (_, i) => (i ? 1 << (i - 1) : 0xedb88320));
  m = square(square(square(m)));
  for (let n = length; n > 0; n = Math.floor(n / 2)) { if (n % 2) a = times(m, a); m = square(m); }
  return (a ^ b) >>> 0;
}
