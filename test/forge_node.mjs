// node test/forge_node.mjs ARCHIVE.forge UNPACKED.bin UNPACKED.bin.idx [most runs]: lib/forge.js against ac1-nx's
// tools/ac1_forge.c (its "scan" output and index), byte for byte.
import { openSync, readSync, readFileSync } from 'node:fs';
import { unpackForgeRun } from '../lib/forge.js';

const [archive, bin, idx, most = '1e9'] = process.argv.slice(2);
const a = openSync(archive), b = openSync(bin);
const read = (f, at, n) => { const o = new Uint8Array(n); readSync(f, o, 0, n, at); return o; };
let runs = 0, bad = 0, bytes = 0;
const t = performance.now();
for (const line of readFileSync(idx, 'utf8').trim().split('\n').slice(0, Number(most))) {
  const [start, end, at, size] = line.split(' ').map(Number);
  ++runs;
  bytes += size;
  try {
    if (Buffer.compare(unpackForgeRun(read(a, start, end - start)), read(b, at, size))) {
      ++bad;
      console.log(`run at ${start}: differs`);
    }
  } catch (e) { ++bad; console.log(`run at ${start}: ${e.message}`); }
}
console.log(`${runs} runs, ${bad} bad, ${(bytes / 1e6).toFixed(0)} MB in ${((performance.now() - t) / 1000).toFixed(1)} s`);
process.exit(bad ? 1 : 0);
