// ac1-nx-installer (2026-12-22): a compressed run of Assassin's Creed's .forge archives (Ubisoft's "scimitar"), unpacked.
// The page needs it for the game's shaders only, which sit inside those runs (ac1-nx's tools/ac1_forge.c finds them;
// a record of release/manifest.json names the run's place in its archive).
//
// A run, big-endian: the magic 1004FA9957FBAA33, u16 version (1), u8 compression (3: LZX), u16 largest unpacked, u16
// largest packed (0x8000 each), u16 count, count x {u16 unpacked, u16 packed}, then count x {u32 checksum, data}. A chunk
// whose two sizes are equal is stored. Else it is one XMemCompress frame: FF, u16 unpacked, u16 packed (a frame shorter
// than 32 KB) or u16 packed, then the LZX data; each chunk starts a new LZX stream (window 2^17). The game's encoder
// writes no padding byte after an uncompressed LZX block of odd length.
const MAGIC = [0x10, 0x04, 0xfa, 0x99, 0x57, 0xfb, 0xaa, 0x33];
const SLOTS = 34;  // position slots of a 2^17 window
const MAIN = 256 + SLOTS * 8;
const BASE = new Uint32Array(SLOTS), EXTRA = new Uint8Array(SLOTS);
for (let s = 0, b = 0; s < SLOTS; ++s) {
  EXTRA[s] = s < 4 ? 0 : (s >> 1) - 1;
  BASE[s] = b;
  b += 1 << EXTRA[s];
}

// A canonical Huffman code as a table: the next 'bits' bits give symbol << 5 | length (-1: no such code).
function codeTable(lengths, n) {
  let max = 0;
  for (let i = 0; i < n; ++i) if (lengths[i] > max) max = lengths[i];
  if (!max) return { bits: 0, t: null };
  const t = new Int32Array(1 << max).fill(-1);
  let pos = 0;
  for (let len = 1; len <= max; ++len) {
    const step = 1 << (max - len);
    for (let s = 0; s < n; ++s) {
      if (lengths[s] !== len) continue;
      if (pos + step > t.length) throw new Error('LZX: too many codes');
      t.fill((s << 5) | len, pos, pos + step);
      pos += step;
    }
  }
  return { bits: max, t };
}

// The bits of an LZX stream: 16-bit little-endian words, the highest bit first. At most 16 bits at a time, so never
// more than 31 are held.
class Bits {
  constructor(src, from, to) { this.src = src; this.at = from; this.to = to; this.buf = 0; this.have = 0; }
  peek(n) {
    while (this.have < n) {
      if (this.at > this.to + 8) throw new Error('LZX: past the end');
      const w = this.at + 1 < this.to ? this.src[this.at] | (this.src[this.at + 1] << 8)
        : this.at < this.to ? this.src[this.at] : 0;
      this.at += 2;
      this.buf = (this.buf << 16) | w;
      this.have += 16;
    }
    return (this.buf >>> (this.have - n)) & ((1 << n) - 1);
  }
  drop(n) { this.have -= n; }  // the bits above 'have' are never looked at
  read(n) {
    if (!n) return 0;
    if (n > 16) { const high = this.read(n - 16); return high * 65536 + this.read(16); }
    const v = this.peek(n);
    this.have -= n;
    return v;
  }
  symbol(code) {
    if (!code.t) throw new Error('LZX: an empty code is used');
    const e = code.t[this.peek(code.bits)];
    if (e < 0) throw new Error('LZX: no such code');
    this.have -= e & 31;
    return e >> 5;
  }
}

function readLengths(b, lens, from, to) {
  const pre = new Uint8Array(20);
  for (let i = 0; i < 20; ++i) pre[i] = b.read(4);
  const code = codeTable(pre, 20);
  for (let i = from; i < to;) {
    const c = b.symbol(code);
    if (c === 17 || c === 18) {
      const n = c === 17 ? b.read(4) + 4 : b.read(5) + 20;
      for (let k = 0; k < n && i < to; ++k) lens[i++] = 0;
    } else if (c === 19) {
      const n = b.read(1) + 4;
      const v = (lens[i] - b.symbol(code) + 17) % 17;
      for (let k = 0; k < n && i < to; ++k) lens[i++] = v;
    } else {
      lens[i] = (lens[i] - c + 17) % 17;
      ++i;
    }
  }
}

// One LZX stream (at most 32 KB out): src[from, to) to out[start, start + size).
function unlzx(src, from, to, out, start, size) {
  const b = new Bits(src, from, to);
  const mainLens = new Uint8Array(MAIN), lengthLens = new Uint8Array(249);
  if (b.read(1)) throw new Error('LZX: x86 calls translated');  // no such data in these archives
  let r0 = 1, r1 = 1, r2 = 1, w = start;
  const end = start + size;
  while (w < end) {
    const type = b.read(3);
    let left = b.read(24);
    if (type === 1 || type === 2) {
      let aligned = null;
      if (type === 2) {
        const lens = new Uint8Array(8);
        for (let i = 0; i < 8; ++i) lens[i] = b.read(3);
        aligned = codeTable(lens, 8);
      }
      readLengths(b, mainLens, 0, 256);
      readLengths(b, mainLens, 256, MAIN);
      const main = codeTable(mainLens, MAIN);
      readLengths(b, lengthLens, 0, 249);
      const lengths = codeTable(lengthLens, 249);
      while (left > 0 && w < end) {
        const s = b.symbol(main);
        if (s < 256) { out[w++] = s; --left; continue; }
        let len = (s - 256) & 7;
        const slot = (s - 256) >> 3;
        if (len === 7) len += b.symbol(lengths);
        len += 2;
        let off;
        if (slot === 0) off = r0;
        else if (slot === 1) { off = r1; r1 = r0; r0 = off; }
        else if (slot === 2) { off = r2; r2 = r0; r0 = off; }
        else {
          const x = EXTRA[slot];
          off = BASE[slot] - 2;
          if (aligned && x >= 3) {
            if (x > 3) off += b.read(x - 3) * 8;
            off += b.symbol(aligned);
          } else off += b.read(x);
          r2 = r1; r1 = r0; r0 = off;
        }
        if (off > w - start) throw new Error('LZX: a match before the start');
        if (w + len > end) throw new Error('LZX: a match past the end');
        for (let i = 0; i < len; ++i, ++w) out[w] = out[w - off];
        left -= len;
      }
    } else if (type === 3) {
      // to the next 16-bit boundary (a whole word when already at one), then the three offsets and the bytes
      if (b.have === 0) b.at += 2;
      else if (b.have > 15) b.at -= 2;
      b.have = 0;
      const u32 = () => {
        const v = (src[b.at] | (src[b.at + 1] << 8) | (src[b.at + 2] << 16) | (src[b.at + 3] << 24)) >>> 0;
        b.at += 4;
        return v;
      };
      r0 = u32(); r1 = u32(); r2 = u32();
      const n = Math.min(left, end - w);
      if (b.at + n > to) throw new Error('LZX: stored bytes past the end');
      out.set(src.subarray(b.at, b.at + n), w);
      b.at += n;
      w += n;
    } else throw new Error(`LZX: block type ${type}`);
  }
}

// stored: the run's bytes, from its magic. Returns the unpacked bytes.
export function unpackForgeRun(stored) {
  const r16 = (p) => (stored[p] << 8) | stored[p + 1];
  if (MAGIC.some((v, i) => stored[i] !== v) || r16(8) !== 1 || stored[10] !== 3) throw new Error('not a .forge run');
  const count = r16(15);
  let total = 0;
  for (let k = 0; k < count; ++k) total += r16(17 + 4 * k);
  const out = new Uint8Array(total);
  let p = 17 + 4 * count, w = 0;
  for (let k = 0; k < count; ++k) {
    const raw = r16(17 + 4 * k), packed = r16(19 + 4 * k), d = p + 4;
    if (raw === packed) out.set(stored.subarray(d, d + raw), w);
    else {
      const short = stored[d] === 0xff;
      if (short && r16(d + 1) !== raw) throw new Error('.forge: a frame of another size');
      const from = d + (short ? 5 : 2);
      unlzx(stored, from, from + r16(d + (short ? 3 : 0)), out, w, raw);
    }
    w += raw;
    p = d + packed;
  }
  return out;
}
