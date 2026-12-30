// banjo-nx-installer: one GLSL worker (lib/glsl_job.js) on a Node worker thread, for test/full_node.mjs (the page's
// is glsl_worker.js on a Web Worker).
import fs from 'node:fs';
import path from 'node:path';
import { parentPort } from 'node:worker_threads';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { glslJob } from '../lib/glsl_job.js';
import { openMemo } from './memo.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = async (f) => (await import(pathToFileURL(path.join(root, 'wasm', f)).href)).default;
const { loadPyodide } = await import(pathToFileURL(path.join(root, 'vendor', 'pyodide', 'pyodide.mjs')).href);
const handle = await glslJob({
  createDxc: await imp('dxc_web.mjs'),
  createSpirvCross: await imp('spirv_cross.mjs'),
  loadPyodide,
  pyodideIndex: path.join(root, 'vendor', 'pyodide') + path.sep,
  readPy: async (n) => fs.readFileSync(path.join(root, 'py', n), 'utf8'),
});
const memo = openMemo(root, 'glsl', ['wasm/dxc_web.mjs', 'wasm/dxc_web.wasm', 'wasm/spirv_cross.mjs', 'wasm/spirv_cross.wasm',
                                     'py', 'lib/glsl_job.js', 'lib/chain.js', 'lib/py.js']);  // full_node.mjs --memo
parentPort.on('message', (data) => {
  const key = memo?.key(data.name, data.hlsl);
  const kept = memo?.get(key);
  const reply = kept ? { id: data.id, glsl: kept } : handle(data);
  if (memo && !kept && reply.glsl) memo.put(key, reply.glsl);
  parentPort.postMessage(reply, reply.glsl ? [reply.glsl.buffer] : []);
});
parentPort.postMessage({ ready: true });
