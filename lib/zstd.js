// ssasr-nx-installer (2026-11-28, the user: "make sure the installer gives the shaders compressed to save space ... like
// banjo"): the shaders' GLSL compressed against the release's dictionary (release/deko3d_glsl.dict, the native
// package's, trained on the shaders' GLSL), one zstd frame per shader, with wasm/zstd (wasm/src/zstd). The NRO reads
// such a package whole into memory (banjo_renut_deko3d.cpp OpenInstalled: version 2 with a dictionary), so it never
// reads a shader from the card while the game runs, and the package is about a tenth of the raw one (589 MB of GLSL to
// about 52 MB at level 9). banjo-nx's NRO does the same at its first start (renut-nx 2026-11-01); here the page does it.
export const GLSL_LEVEL = 9;

// ac1-nx-installer (2026-12-23): a dictionary made on the page, from the player's own shaders, so the release ships none
// (a trained one holds pieces of the game's shaders). A run of whole items, taken evenly over the list and joined: zstd
// takes bytes without its dictionary magic as raw content, in the page (ZSTD_createCDict) and in the NRO
// (ZSTD_createDDict) alike. Assassin's Creed's 17,319 shaders: 517 MB of GLSL to about 57 MB with 16 of them (48 MB with
// the trained one); its variants 4.5x smaller with 64 (4.1x with a trained one).
export const MADE_GLSL = 16, MADE_DKSH = 64;
const MADE_MAX = 3 << 20;  // under the NRO's 4 MB

export function evenly(list, count) {
  const n = Math.min(count, list.length);
  return Array.from({ length: n }, (_, i) => list[Math.floor((i + 0.5) * list.length / n)]);
}

// items: Uint8Arrays. The shorter first: the longest, with the most in it, is then the nearest to the data.
export function madeDict(items) {
  const sorted = items.map((b, i) => [b, i]).sort((a, b) => a[0].length - b[0].length || a[1] - b[1]).map(([b]) => b);
  while (sorted.reduce((n, b) => n + b.length, 0) > MADE_MAX) sorted.pop();
  const out = new Uint8Array(sorted.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of sorted) { out.set(b, at); at += b.length; }
  if (out.length < 8) throw new Error('no shader to make a dictionary from');
  return out;
}

// mod: wasm/zstd.mjs's module; dict: the dictionary's bytes. Returns { dict, compress(bytes) -> Uint8Array frame }.
export function zstdPacker(mod, dict, level = GLSL_LEVEL) {
  const dp = mod._zs_malloc(dict.length);
  mod.HEAPU8.set(dict, dp);  // the dictionary is copied into zstd's own (ZSTD_createCDict); this copy stays for its life
  if (mod._zs_dict(dp, dict.length, level) !== 0) throw new Error('zstd: the shaders\' dictionary was refused');
  const compress = (bytes) => {
    const src = mod._zs_malloc(bytes.length);
    mod.HEAPU8.set(bytes, src);  // HEAPU8 read after each malloc: memory growth replaces it
    const cap = mod._zs_bound(bytes.length);
    const dst = mod._zs_malloc(cap);
    const n = mod._zs_compress(dst, cap, src, bytes.length);
    const out = n ? mod.HEAPU8.slice(dst, dst + n) : null;
    mod._zs_free(src);
    mod._zs_free(dst);
    if (!out) throw new Error('zstd: a shader could not be compressed');
    return out;
  };
  return { dict, compress };
}
