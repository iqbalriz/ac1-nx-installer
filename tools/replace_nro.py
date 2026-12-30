"""Put a new NRO into release/ without making the shader lists again (the same game, the same shaders): ac1-nx.nro and its
SHA-256 in every build of release/manifest.json; the version too with --version. (ac1-nx-installer, 2026-12-30)
    python tools/replace_nro.py <renut.nro> [--version 1.0.1]
Only for an NRO that draws with the same shader variants (the same cache tag, GLSL passes and shader_common.h)."""
import argparse
import hashlib
import json
import os
import shutil

REL = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'release')
ap = argparse.ArgumentParser()
ap.add_argument('nro')
ap.add_argument('--version')
a = ap.parse_args()
data = open(a.nro, 'rb').read()
if data[16:20] != b'NRO0':
    raise SystemExit(f'{a.nro} is not an NRO')
path = os.path.join(REL, 'manifest.json')
manifest = json.load(open(path, encoding='utf-8'))
for build in manifest['builds']:
    shutil.copyfile(a.nro, os.path.join(REL, build['nro']))
    build['nro_sha256'] = hashlib.sha256(data).hexdigest()
if a.version:
    manifest['version'] = a.version
with open(path, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(manifest, f, indent=2)
    f.write('\n')
print(f"{os.path.basename(a.nro)}: {len(data):,} bytes, {hashlib.sha256(data).hexdigest()[:16]} in {len(manifest['builds'])} build(s), version {manifest['version']}")
