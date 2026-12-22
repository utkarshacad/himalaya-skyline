#!/usr/bin/env python3
"""Pack the home map's height pictures as lossless WebP, about a quarter smaller than the PNGs (speed trims, 22 Dec 2026).

The red, green and blue bytes hold heights (Terrarium), so nothing may change: the script reads its own output back and
compares every byte, then writes the pixels' SHA-256 into the picture's .json. tests/speed.test.js decodes the WebP in
the browser and checks it against that hash.

  pip install pillow
  python3 tools/pack-terrain.py <folder with PNGs from make-mosaic.js>     (default: assets/terrain)

It packs overview-z7, overview-z7-half, overview-z7-soft and surround-z4, whichever .png files the folder holds, into assets/terrain.
"""
import hashlib, json, os, sys
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'terrain')
SRC = sys.argv[1] if len(sys.argv) > 1 else OUT

for name in ('overview-z7', 'overview-z7-half', 'overview-z7-soft', 'surround-z4'):
    png, webp, meta = os.path.join(SRC, name + '.png'), os.path.join(OUT, name + '.webp'), os.path.join(OUT, name + '.json')
    if not os.path.exists(png):
        continue
    im = Image.open(png).convert('RGB')
    im.save(webp, lossless=True, quality=100, method=6, exact=True)
    if Image.open(webp).convert('RGB').tobytes() != im.tobytes():
        os.remove(webp)
        sys.exit(f'{name}: the WebP does not hold the same bytes')
    with open(meta) as f:
        m = json.load(f)
    m['rgbSha256'] = hashlib.sha256(im.tobytes()).hexdigest()
    with open(meta, 'w') as f:
        json.dump(m, f, indent=2)
    print(f'{name}: {os.path.getsize(png) // 1024} KB -> {os.path.getsize(webp) // 1024} KB')
