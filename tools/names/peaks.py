#!/usr/bin/env python3
"""Named peaks around the viewpoints, with how much each stands out. Step 1 of 2 (step 2: bake.js).

  pip install pyarrow numpy numba pillow
  python3 tools/names/peaks.py /tmp/names        writes /tmp/names/<viewpoint>.json

Names and places: OpenStreetMap (ODbL), read from Overture Maps' free copy. Prominence: the "falling water level" sweep of
Andrew Kirmse, as described in panorama-cpp (MIT, (c) 2025-2026 Pavel Perina), done on the game's own height tiles: go through the
ground from high to low and join neighbours into islands; when two islands meet, the lower top's prominence is its height above
that saddle. A main ridge that leaves the window makes a top look more prominent than it is, never less.
"""
import io, json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, pyarrow.dataset as ds, pyarrow.fs as pafs
from numba import njit
from PIL import Image

RELEASE = '2026-12-16.0'
REACH, MARGIN, Z = 150e3, 20e3, 10          # the panorama shows 150 km
HERE = os.path.dirname(os.path.abspath(__file__))
PEAKS = json.load(open(os.path.join(HERE, '../../assets/data/peaks.json')))


def osm(box):
    kw = dict(anonymous=True, region='us-west-2')
    if os.environ.get('HTTPS_PROXY'): kw['proxy_options'] = os.environ['HTTPS_PROXY']
    if os.environ.get('SSL_CERT_FILE'): kw['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
    d = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme=base/type=land/', filesystem=pafs.S3FileSystem(**kw), format='parquet')
    b = lambda k: ds.field('bbox', k)
    f = (b('xmin') > box[0]) & (b('xmax') < box[2]) & (b('ymin') > box[1]) & (b('ymax') < box[3]) & ds.field('class').isin(['peak', 'volcano'])
    out = []
    for r in d.to_table(filter=f, columns=['names', 'elevation', 'bbox', 'wikidata']).to_pylist():
        name = latin(r['names'])
        if name: out.append(dict(name=name, lat=(r['bbox']['ymin'] + r['bbox']['ymax']) / 2, lon=(r['bbox']['xmin'] + r['bbox']['xmax']) / 2, ele=r['elevation'], wiki=bool(r['wikidata'])))
    return out


def latin(names):
    """The name in our letters: the English one, else the main one if it is written in them. No name we can print: None."""
    if not names: return None
    common = dict(names.get('common') or [])
    for n in (common.get('en'), names.get('primary')):
        n = (n or '').strip()
        if n and all(ord(c) < 0x250 or c in '’ʻ' for c in n) and any(c.isalpha() for c in n): return n
    return None


def tile(x, y):
    f = f'/tmp/names-tiles/{Z}-{x}-{y}.png'
    if not os.path.exists(f):
        os.makedirs('/tmp/names-tiles', exist_ok=True)
        b = urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png', timeout=60).read()
        open(f, 'wb').write(b)
    a = np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def ground(lat, lon, reach):
    n = 2 ** Z
    px = lambda lo: (lo + 180) / 360 * n
    py = lambda la: (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n
    dla, dlo = reach / 111320, reach / (111320 * math.cos(math.radians(lat)))
    x0, x1, y0, y1 = int(px(lon - dlo)), int(px(lon + dlo)), int(py(lat + dla)), int(py(lat - dla))
    jobs = [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    with ThreadPoolExecutor(24) as ex: t = list(ex.map(lambda j: tile(*j), jobs))
    w = x1 - x0 + 1
    g = np.vstack([np.hstack(t[i * w:(i + 1) * w]) for i in range(y1 - y0 + 1)])
    return g, lambda la, lo: ((py(la) - y0) * 256, (px(lo) - x0) * 256)


@njit(cache=True)
def sweep(h, W, order):
    n = h.size; root = np.full(n, -1, np.int32); top = np.zeros(n, np.int32); prom = np.zeros(n, np.float32)
    def find(a):
        while root[a] != a: root[a] = root[root[a]]; a = root[a]
        return a
    for c in order:
        root[c] = c; top[c] = c
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                k = c + dy * W + dx
                if k < 0 or k >= n or abs(k % W - c % W) > 1 or root[k] < 0: continue
                a, b = find(c), find(k)
                if a == b: continue
                if h[top[a]] < h[top[b]]: a, b = b, a
                prom[top[b]] = h[top[b]] - h[c]; root[b] = a
    prom[order[0]] = h[order[0]]
    return prom


def main(out):
    os.makedirs(out, exist_ok=True)
    for v in PEAKS['viewpoints']:
        r = REACH + MARGIN; dla, dlo = REACH / 111320, REACH / (111320 * math.cos(math.radians(v['lat'])))
        raw = osm((v['lon'] - dlo, v['lat'] - dla, v['lon'] + dlo, v['lat'] + dla))
        g, at = ground(v['lat'], v['lon'], r); H, W = g.shape; h = g.ravel()
        prom = sweep(h, W, np.argsort(-h, kind='stable')).reshape(H, W)
        cell = 40075016 * math.cos(math.radians(v['lat'])) / 2 ** Z / 256; R = int(math.ceil(500 / cell)); best = {}
        for p in raw:
            y, x = at(p['lat'], p['lon']); y, x = int(y), int(x)
            if not (R < y < H - R and R < x < W - R): continue
            win = prom[y - R:y + R + 1, x - R:x + R + 1]; j = int(win.argmax()); jy, jx = divmod(j, win.shape[1]); key = (y - R + jy, x - R + jx)
            p['prom'] = round(float(win.max())); p['top'] = round(float(g[key]))
            if p['prom'] < 30: continue
            # one name per top: the one people know (on Wikidata), then the one nearest to it
            rank = (p['wiki'], -math.hypot(key[0] - y, key[1] - x))
            if key not in best or rank > best[key][0]: best[key] = (rank, p)
        peaks = sorted((p for _, p in best.values()), key=lambda p: -p['prom'])
        json.dump(peaks, open(f"{out}/{v['id']}.json", 'w'), ensure_ascii=False)
        print(v['id'], len(raw), 'names,', len(peaks), 'on a real top;', ', '.join(f"{p['name']} {p['prom']}" for p in peaks[:12]))


if __name__ == '__main__': main(sys.argv[1])
