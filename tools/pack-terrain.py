#!/usr/bin/env python3
"""Pack the home map's height pictures into small files the app decodes itself (src/heights.js, unpackHeights).

They were lossless WebP until 23 Dec 2026, but a picture can only be read back through a canvas, and Safari's
fingerprinting protection adds noise to that: needles all over the mountains. Same size as the WebP files.

The red and green bytes hold whole metres (Terrarium; blue is 0), so nothing may change: the script unpacks its own
output and compares, then writes the pixels' SHA-256 into the file's .json. tests/speed.test.js unpacks the files in the
browser and checks them against that hash. The format is described at unpackHeights.

  pip install pillow numpy zopfli
  python3 tools/pack-terrain.py <folder with PNGs from make-mosaic.js>     (default: assets/terrain; then names, to pack only those)

It packs overview-z7, overview-z7-half, overview-z7-soft and surround-z4, whichever .png files the folder holds, into assets/terrain.
"""
import hashlib, json, os, struct, sys, zlib
import numpy as np
import zopfli.zlib
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'terrain')
SRC = sys.argv[1] if len(sys.argv) > 1 else OUT


def pack(rgb):
    v = rgb[:, :, 0].astype(np.int32) * 256 + rgb[:, :, 1]
    if rgb[:, :, 2].any():
        sys.exit('blue is not 0: these heights are not whole metres')
    step = 4 if not (v % 4).any() else 1   # the soft picture is rounded to 4 m
    v //= step
    guess = np.empty_like(v)   # the mean of left and up; on the first row and column the one there is; sea level to start
    guess[1:, 1:] = (v[1:, :-1] + v[:-1, 1:]) // 2
    guess[0, 1:], guess[1:, 0], guess[0, 0] = v[0, :-1], v[:-1, 0], 32768 // step
    r = v - guess
    z = np.where(r >= 0, 2 * r, -2 * r - 1).ravel()
    planes = (z >> 8).astype(np.uint8).tobytes() + (z & 255).astype(np.uint8).tobytes()
    return b'HGT1' + struct.pack('>HHB', v.shape[1], v.shape[0], step) + zopfli.zlib.compress(planes, numiterations=5)


def unpack(b):
    w, h, step = struct.unpack('>HHB', b[4:9])
    d = np.frombuffer(zlib.decompress(b[9:]), np.uint8).astype(np.int32)
    z = d[:w * h] * 256 + d[w * h:]
    r = np.where(z & 1, -((z + 1) >> 1), z >> 1).reshape(h, w).tolist()
    out, prev = [], None
    for row in r:
        cur = []
        for x, e in enumerate(row):
            guess = (cur[-1] + prev[x]) // 2 if cur and prev else cur[-1] if cur else prev[x] if prev else 32768 // step
            cur.append(guess + e)
        out.append(cur)
        prev = cur
    v = np.array(out) * step
    return np.stack([v >> 8, v & 255, np.zeros_like(v)], 2).astype(np.uint8)


for name in sys.argv[2:] or ('overview-z7', 'overview-z7-half', 'overview-z7-soft', 'surround-z4'):
    png, packed, meta = os.path.join(SRC, name + '.png'), os.path.join(OUT, name + '.bin'), os.path.join(OUT, name + '.json')
    if not os.path.exists(png):
        continue
    rgb = np.array(Image.open(png).convert('RGB'))
    b = pack(rgb)
    if (unpack(b) != rgb).any():
        sys.exit(f'{name}: the packed file does not hold the same heights')
    with open(packed, 'wb') as f:
        f.write(b)
    with open(meta) as f:
        m = json.load(f)
    m['rgbSha256'] = hashlib.sha256(rgb.tobytes()).hexdigest()
    with open(meta, 'w') as f:
        json.dump(m, f, indent=2)
    print(f'{name}: {os.path.getsize(png) // 1024} KB -> {len(b) // 1024} KB')
