"""Package the exact Tactics source revision used by the browser library.

Usage: python3 tools/package-remix.py /path/to/universal-modder-mac
No network, installs, game files, or working-tree edits are included.
"""
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
game = root / 'public/games/tactics-possession'
manifest = json.loads((game / 'SOURCE_MANIFEST.json').read_text())
revision = manifest['source'].split('/tree/')[1].split('/')[0]
repo = Path(sys.argv[1]).resolve()
raw = subprocess.check_output(['git', '-C', str(repo), 'archive', '--format=zip',
    '--prefix=tactics-possession/', revision + ':examples/tactics-possession'])
adaptations = []
with zipfile.ZipFile(io.BytesIO(raw)) as archive:
    for name, expected in manifest['files'].items():
        local = (game / name).read_bytes()
        upstream = archive.read('tactics-possession/' + name)
        if hashlib.sha256(local).hexdigest() != expected:
            raise SystemExit('Local source mismatch: ' + name)
        if upstream != local:
            adapted = upstream.replace(b'<title>', b'<link rel="icon" href="/icon.svg"><title>', 1).replace(b'<a href="/">PURE EXPLORATION</a>', '<a href="/arcade">← GAME LIBRARY</a>'.encode())
            if name != 'index.html' or adapted != local:
                raise SystemExit('Unexpected upstream difference: ' + name)
            adaptations.append('Hosted index.html adds the site favicon and arcade back link; archive contains the standalone upstream page.')
    for name in archive.namelist():
        if '..' in Path(name).parts or any(p in {'.env', '.dev.vars', 'node_modules', '.git'} for p in Path(name).parts):
            raise SystemExit('Unexpected archive member: ' + name)
    required = ['package.json', 'node-register.mjs', 'tests/command.test.mjs',
                'LICENSE', 'vendor/0ad/license_gpl-2.0.txt', 'vendor/three/LICENSE']
    for name in required:
        archive.read('tactics-possession/' + name)
dest = root / 'public/downloads'
dest.mkdir(exist_ok=True)
name = 'tactics-possession-source.zip'
(dest / name).write_bytes(raw)
receipt = {'file': name, 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest(),
           'source': manifest['source'], 'edition': manifest['edition'],
           'license': manifest['license'], 'verifiedBrowserFiles': len(manifest['files']), 'hostAdaptations': adaptations}
(dest / 'tactics-possession-source.json').write_text(json.dumps(receipt, indent=2) + '\n')
print(json.dumps(receipt, indent=2))
