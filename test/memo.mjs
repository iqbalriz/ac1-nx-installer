// ac1-nx-installer (2026-12-30): what the GLSL and uam workers of test/full_node.mjs made, kept on disk (--memo=<folder>), so a
// second install (another coverage level, a list with a few variants more) makes only what the first did not. A result is found by the SHA-256
// of the whole job, in a folder named by the SHA-256 of the files that make it: another compiler or pass starts afresh.
// Only for the Node tests: the page has none. Holds shaders of the game: never commit or share it.
//   NAME.dat the results one after another; NAME.idx 48 bytes each: the key (32), the offset (u64), the size (u64)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { threadId } from 'node:worker_threads';

const REC = 48;

export function openMemo(root, kind, makers) {
  const base = process.env.RENUT_MEMO;
  if (!base) return null;
  const h = crypto.createHash('sha256');
  for (const f of makers.flatMap((m) => (fs.statSync(path.join(root, m)).isDirectory()
    ? fs.readdirSync(path.join(root, m)).filter((n) => /\.(py|m?js|wasm|txt|json)$/.test(n)).sort().map((n) => `${m}/${n}`) : [m]))) {
    h.update(f).update(fs.readFileSync(path.join(root, f)));
  }
  const dir = path.join(base, `${kind}_${h.digest('hex').slice(0, 16)}`);
  fs.mkdirSync(dir, { recursive: true });
  const index = new Map();  // key (hex) -> [file, offset, size]
  const files = [];
  for (const n of fs.readdirSync(dir).filter((x) => x.endsWith('.idx')).sort()) {
    const dat = path.join(dir, n.slice(0, -4) + '.dat');
    const idx = fs.readFileSync(path.join(dir, n));
    const size = fs.statSync(dat).size;
    files.push(fs.openSync(dat, 'r'));
    for (let at = 0; at + REC <= idx.length; at += REC) {
      const off = Number(idx.readBigUInt64LE(at + 32)), len = Number(idx.readBigUInt64LE(at + 40));
      if (off + len <= size) index.set(idx.toString('latin1', at, at + 32), [files.length - 1, off, len]);
    }
  }
  const mine = path.join(dir, `${process.pid}_${threadId}`);
  let out = null, end = 0;
  return {
    key: (...parts) => {
      const k = crypto.createHash('sha256');
      for (const p of parts) k.update(`${Buffer.byteLength(String(p))}:`).update(String(p));
      return k.digest();
    },
    get(key) {
      const r = index.get(key.toString('latin1'));
      if (!r) return null;
      const b = new Uint8Array(r[2]);  // its own buffer: the worker gives it away
      if (fs.readSync(files[r[0]], b, 0, r[2], r[1]) !== r[2]) throw new Error('the memo is cut short');
      return b;
    },
    put(key, bytes) {
      if (!out) out = [fs.openSync(`${mine}.dat`, 'w'), fs.openSync(`${mine}.idx`, 'w')];
      fs.writeSync(out[0], bytes);
      const rec = Buffer.alloc(REC);
      key.copy(rec);
      rec.writeBigUInt64LE(BigInt(end), 32);
      rec.writeBigUInt64LE(BigInt(bytes.length), 40);
      fs.writeSync(out[1], rec);
      end += bytes.length;
    },
  };
}
