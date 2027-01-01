#!/usr/bin/env python3
"""How grand is the view? A score for every camp, pass and kilometre of the treks. For choosing places to paint; the game does not use it.

  pip install numpy numba pillow
  python3 tools/trek/views.py /tmp/views      writes views.csv (every point) and best.csv (the best point of every trek)

The score is Vistarama's V (github.com/pbaer/vistarama, MIT, (c) 2026 Peter Baer), written anew for our height tiles: look out along
720 directions; every newly seen strip of land counts by how much of the view it fills, times the square root of its distance,
up to three times as much when it towers above eye level, less through haze. Its land cover map is not used here: height stands in
for it (snow and rock above 5,000 m count 1, meadows 0.6, forest and fields below 3,800 m 0.3).
Not known: trees in the way (every point below 3,800 m is marked), clouds, and how beautiful a place is. The author calls it untuned.
"""
import csv, glob, json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from numba import njit, prange
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
NEAR_Z, FAR_Z, NEAR, FAR, TREES = 11, 9, 12e3, 100e3, 3800
KEPT = '/tmp/names-tiles'


def tile(j):
    z, x, y = j; f = f'{KEPT}/{z}-{x}-{y}.png'
    for _ in range(4):
        try:
            if not os.path.exists(f):
                b = urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', timeout=40).read()
                open(f + '.part', 'wb').write(b); os.replace(f + '.part', f)
            a = np.asarray(Image.open(f).convert('RGB')).astype(np.int32)
            return (a[..., 0] * 256 + a[..., 1] - 32768).astype(np.int16)
        except OSError: err = sys.exc_info()[1]
    raise err


def xy(lat, lon, z): n = 2 ** z; return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def stack(points, z, reach):
    """The tiles within reach of the points -> which tile lies where, and the tiles themselves."""
    want = set()
    for lat, lon in points:
        dla, dlo = reach / 111320, reach / (111320 * math.cos(math.radians(lat)))
        x0, y0 = xy(lat + dla, lon - dlo, z); x1, y1 = xy(lat - dla, lon + dlo, z)
        want |= {(z, x, y) for x in range(int(x0), int(x1) + 1) for y in range(int(y0), int(y1) + 1)}
    want = sorted(want); print(f'zoom {z}: {len(want)} tiles', flush=True)
    with ThreadPoolExecutor(32) as ex: data = np.stack(list(ex.map(tile, want)))
    ox, oy = min(w[1] for w in want), min(w[2] for w in want)
    at = np.full((max(w[2] for w in want) - oy + 1, max(w[1] for w in want) - ox + 1), -1, np.int32)
    for i, (_, x, y) in enumerate(want): at[y - oy, x - ox] = i
    return at, ox, oy, data


@njit
def height(lat, lon, z, at, ox, oy, data):
    n = 2.0 ** z; px = ((lon + 180) / 360 * n - ox) * 256 - .5; r = lat * math.pi / 180
    py = ((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n - oy) * 256 - .5
    ix, iy = int(px), int(py); fx, fy = px - ix, py - iy; s = 0.0
    for dy in range(2):
        for dx in range(2):
            x, y = ix + dx, iy + dy; t = -1
            if 0 <= y >> 8 < at.shape[0] and 0 <= x >> 8 < at.shape[1]: t = at[y >> 8, x >> 8]
            if t < 0: return np.nan
            s += data[t, y & 255, x & 255] * (fx if dx else 1 - fx) * (fy if dy else 1 - fy)
    return s


@njit(parallel=True)
def score(pts, a1, x1, y1, d1, a2, x2, y2, d2):
    out = np.zeros((len(pts), 3)); RAYS = 720; da = 2 * math.pi / RAYS
    for i in prange(len(pts)):
        lat, lon = pts[i]; h0 = height(lat, lon, 11, a1, x1, y1, d1); eye = h0 + 1.7; v = 0.0; far = 0.0; k = 111320 * math.cos(lat * math.pi / 180)
        for q in range(RAYS):
            ca, sa = math.cos(q * da), math.sin(q * da); top = -math.pi / 2; d = 45.0
            while d < 100e3:
                la, lo = lat + d * ca / 111320, lon + d * sa / k
                h = height(la, lo, 11, a1, x1, y1, d1) if d < 12e3 else height(la, lo, 9, a2, x2, y2, d2)
                if h == h:
                    up = math.atan2(h - d * d * 0.87 / 12742000 - eye, d)
                    if up > top:
                        if d >= 90:
                            mid = (up + top) / 2 * 180 / math.pi; c = 1.0 if h > 5000 else .6 if h > 3800 else .3
                            v += da * (math.sin(up) - math.sin(top)) * c * (1 + 2 * min(1, max(0, mid / 20))) * math.exp(-d / 65e3) * math.sqrt(d / 1000)
                            if d > far: far = d
                        top = up
                d += max(45.0, d * .008)
        out[i] = v, h0, far
    return out


def main(out):
    os.makedirs(out, exist_ok=True); os.makedirs(KEPT, exist_ok=True)
    cat = {t['id']: t for t in json.load(open(f'{ROOT}/assets/data/treks-catalog.json'))['treks']}
    rows = []
    for f in sorted(glob.glob(f'{ROOT}/assets/data/trek-routes/*.json')):
        d = json.load(open(f))
        for t in d['treks']:
            line = np.cumsum(np.array(t['line']).reshape(-1, 3), 0); km, last = 0.0, 0.0; named = {p['i']: p for p in t['points']}
            for i, (lo, la, h) in enumerate(line):
                if i: km += math.hypot((lo - line[i - 1][0]) * math.cos(math.radians(la / 1e5)), la - line[i - 1][1]) * 1.1132 / 1000
                if i in named or km - last >= 1: last = km; rows.append([t['id'], d['area'], named[i]['name'] if i in named else '', round(km, 1), la / 1e5, lo / 1e5])
    pts = np.array([r[4:6] for r in rows]); print(len(rows), 'points', flush=True)
    near, far = stack(pts, NEAR_Z, NEAR), stack(pts, FAR_Z, FAR)
    s = score(pts, *near, *far)
    head = ['trek', 'area', 'place', 'km', 'lat', 'lon', 'score', 'height_m', 'sees_km', 'trees_possible']
    full = [r + [round(v, 3), round(h), round(f / 1000), 'yes' if h < TREES else ''] for r, (v, h, f) in zip(rows, s)]
    best = {}
    for r in full:
        if r[2] and (r[0] not in best or r[6] > best[r[0]][6]): best[r[0]] = r
    for name, data in (('views', full), ('best', sorted(best.values(), key=lambda r: -r[6]))):
        with open(f'{out}/{name}.csv', 'w', newline='') as fh: w = csv.writer(fh); w.writerow(head + (['shown'] if name == 'best' else [])); w.writerows(r + ([cat[r[0]]['shown']] if name == 'best' else []) for r in data)


if __name__ == '__main__': main(sys.argv[1])
