// node test/records_node.mjs GAME_FOLDER RECORDS.json: lib/sources.js's search over the game's own files with the
// port's records (ac1-nx's tools/ac1_shader_records.py): every container found and its SHA-256 right, or it throws.
import { openSync, readSync, readFileSync } from 'node:fs';
import { gameContainers } from '../lib/sources.js';

const [game, recordsFile] = process.argv.slice(2);
const { records } = JSON.parse(readFileSync(recordsFile, 'utf8'));
const files = [...new Set(records.map((r) => r.file))].map((path) => {
  const f = openSync(`${game}/${path}`);
  return { path, read: async (at, n) => { const o = new Uint8Array(n); readSync(f, o, 0, n, at); return o; } };
});
const t = performance.now();
const found = await gameContainers(files, null, { records }, null, console.log);
console.log(`${found.length} shaders from ${records.length} records in ${((performance.now() - t) / 1000).toFixed(1)} s`);
