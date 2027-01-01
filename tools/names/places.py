#!/usr/bin/env python3
"""The names the search box knows: hikes, peaks, passes, lakes, glaciers, camps, towns and villages of the whole range.

  pip install pyarrow numpy numba pillow
  python3 tools/names/places.py <views.csv>       writes assets/data/places.json   (views.csv: tools/trek/views.py, the view along every hike)

Names and places: OpenStreetMap (ODbL), read from Overture Maps' free copy. How much a peak stands out: the sweep of peaks.py, over the
whole range at once, on tiles one step coarser (z9). Small villages only high up or close to one of our hikes: there are 120,000 of them.
Format: { kinds: [...], places: ["name;kind;lat;lon;height;last", ...] }, most telling first. last: prominence in m for peaks, the country's
two letters for towns and villages (only for the clock of a place, never shown), else empty.
"""
import csv, json, math, os, re, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, pyarrow.dataset as ds, pyarrow.fs as pafs
import peaks as P

BOX = (71.5, 26.4, 97.6, 37.2)
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
KINDS = ['Hike', 'Peak', 'Pass', 'Lake', 'Glacier', 'Camp', 'Viewpoint', 'Town', 'Village']
P.Z = 9; N = 2 ** P.Z
px = lambda lo: (lo + 180) / 360 * N
py = lambda la: (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * N
X0, X1, Y0, Y1 = int(px(BOX[0])), int(px(BOX[2])), int(py(BOX[3])), int(py(BOX[1]))
cell = lambda la, lo: (int((py(la) - Y0) * 256), int((px(lo) - X0) * 256))
DULL = re.compile(r'\d|innominate|unnamed|camp ?ground$|^(point|peak|summit|lake|pond|glacier|viewpoint|view ?point|camp|campsite|camping|base camp|pass|top|village|temple)$|hotel|resort|homestay|guest ?house|\bpvt\b|\bltd\b', re.I)


def rows(path, keep, cols):
    kw = dict(anonymous=True, region='us-west-2')
    if os.environ.get('HTTPS_PROXY'): kw['proxy_options'] = os.environ['HTTPS_PROXY']
    if os.environ.get('SSL_CERT_FILE'): kw['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
    d = ds.dataset(f'overturemaps-us-west-2/release/{P.RELEASE}/{path}', filesystem=pafs.S3FileSystem(**kw), format='parquet')
    b = lambda k: ds.field('bbox', k)
    f = (b('xmin') > BOX[0]) & (b('xmax') < BOX[2]) & (b('ymin') > BOX[1]) & (b('ymax') < BOX[3]) & keep
    out = []
    for r in d.to_table(filter=f, columns=['names', 'bbox', 'class', 'wikidata'] + cols).to_pylist():
        b_ = r['bbox']; r.update(name=P.latin(r['names']), lat=(b_['ymin'] + b_['ymax']) / 2, lon=(b_['xmin'] + b_['xmax']) / 2, size=(b_['ymax'] - b_['ymin']) * 111)
        if r['name'] and not DULL.search(r['name']) and len(r['name']) < 40 and ';' not in r['name']: out.append(r)
    return out


def tidy(n):
    n = re.sub(r'\s*\(.*?\)|[()]', '', n).split('/')[0].strip()
    return ' '.join(w[0] + w[1:].lower() if len(w) > 3 and w == w.upper() else w for w in n.split())


def main(views):
    c, sub = ds.field('class'), ds.field('subtype')
    ask = [('theme=base/type=land/', c.isin(['peak', 'volcano', 'saddle', 'glacier']), ['elevation']), ('theme=base/type=water/', sub.isin(['lake', 'reservoir']), []),
           ('theme=base/type=infrastructure/', c.isin(['camp_site', 'viewpoint']), []), ('theme=divisions/type=division/', c.isin(['city', 'town', 'village', 'hamlet']), ['country'])]
    with ThreadPoolExecutor(4) as ex: land, water, spots, towns = ex.map(lambda a: rows(*a), ask)
    jobs = [(x, y) for y in range(Y0, Y1 + 1) for x in range(X0, X1 + 1)]; w = X1 - X0 + 1
    with ThreadPoolExecutor(32) as ex: t = list(ex.map(lambda j: P.tile(*j), jobs))
    g = np.vstack([np.hstack(t[i * w:(i + 1) * w]) for i in range(Y1 - Y0 + 1)]); h = g.ravel()
    prom = P.sweep(h, g.shape[1], np.argsort(-h, kind='stable').astype(np.int32)).reshape(g.shape)
    trails = {tuple(np.floor(np.array([la, lo]) * 20 + 0.5).astype(int)) for la, lo in lines()}      # squares of about 5 km that a hike goes through
    out = []

    def add(kind, r, last='', height=None, rank=0.0):
        y, x = cell(r['lat'], r['lon']); out.append((rank, tidy(r['name']), kind, r['lat'], r['lon'], round(float(height or g[y, x])), last))
    # a hike opens at its best view among its high places (the top quarter of its climb): a deep valley can score well too
    hikes = {}
    for r in csv.DictReader(open(views)): hikes.setdefault(r['trek'], []).append(r)
    for spots_ in hikes.values():
        hs = [float(r['height_m']) for r in spots_]; low = max(hs) - 0.25 * (max(hs) - min(hs))
        r = max((r for r in spots_ if float(r['height_m']) >= low), key=lambda r: float(r['score']))
        out.append((9, names()[r['trek']], 'Hike', float(r['lat']), float(r['lon']), int(float(r['height_m'])), ''))
    known = json.load(open(os.path.join(ROOT, 'assets/data/peaks.json')))['peaks']; near = lambda a, b, m: math.hypot(a['lat'] - b['lat'], (a['lon'] - b['lon']) * .86) * 111320 < m
    tops = {}
    for r in land:
        if r['class'] in ('peak', 'volcano'):
            y, x = cell(r['lat'], r['lon']); R = 2
            win = prom[y - R:y + R + 1, x - R:x + R + 1]; j = int(win.argmax()); jy, jx = divmod(j, 2 * R + 1); key = (y - R + jy, x - R + jx); p = float(win.max()); top = float(g[key])
            if p < 30 or top < 1200 or any(near(r, k, 1500) and (r['elevation'] or 0) < k['height'] + 30 for k in known) or (r['elevation'] and abs(r['elevation'] - top) > 450): continue
            rank = (bool(r['wikidata']), p)
            if key not in tops or rank > tops[key][0]: tops[key] = (rank, r, p, r['elevation'] or top)
        elif r['class'] == 'saddle': add('Pass', r, rank=3 + bool(r['wikidata']))
        elif r['size'] > 3 or r['wikidata']: add('Glacier', r, rank=1 + bool(r['wikidata']))
    for (wiki, p), r, _, hh in tops.values(): add('Peak', r, round(p), hh, 2 + 2 * wiki + min(p, 1500) / 1000)
    for k in known:
        for n in [k['name'], *(k.get('aka') or [])]: out.append((8 if n == k['name'] else 7, n, 'Peak', k['lat'], k['lon'], k['height'], 2000))
    for r in water:
        if g[cell(r['lat'], r['lon'])] > 1200 or r['wikidata']: add('Lake', r, rank=2 + 2 * bool(r['wikidata']))
    for r in spots:
        if g[cell(r['lat'], r['lon'])] > 1500: add('Camp' if r['class'] == 'camp_site' else 'Viewpoint', r, rank=1.5)
    for r in towns:
        hh, trail = g[cell(r['lat'], r['lon'])], (math.floor(r['lat'] * 20 + .5), math.floor(r['lon'] * 20 + .5)) in trails
        big = r['class'] in ('city', 'town')
        if (big and hh > 300) or (r['class'] == 'village' and hh > 1500) or hh > 2600 or trail: add('Town' if big else 'Village', r, r['country'] or '', rank=(5 if r['class'] == 'city' else 4) if big else 1 + 2 * bool(trail) + bool(r['wikidata']))
    # one entry per name and spot; the more telling one stays
    out.sort(key=lambda o: (-o[0], o[1])); seen, places = {}, []
    for _, n, kind, la, lo, hh, last in out:
        k = n.lower()
        if any(math.hypot(la - a, (lo - b) * .86) * 111 < (4 if kind == q else 1) for a, b, q in seen.get(k, [])): continue
        dp = 4 if kind in ("Hike", "Peak", "Pass") else 3; seen.setdefault(k, []).append((la, lo, kind)); places.append(f"{n};{KINDS.index(kind)};{la:.{dp}f};{lo:.{dp}f};{hh};{last}")
    f = os.path.join(ROOT, 'assets/data/places.json')
    json.dump(dict(credit='© OpenStreetMap contributors (ODbL), via Overture Maps', kinds=KINDS, places=places), open(f, 'w'), ensure_ascii=False, indent=0)
    n = [sum(p.split(';')[1] == str(i) for p in places) for i in range(len(KINDS))]; print(len(places), dict(zip(KINDS, n)), os.path.getsize(f) // 1024, 'KB')


def names(): return {t['id']: t['name'] for t in json.load(open(os.path.join(ROOT, 'assets/data/treks-catalog.json')))['treks']}


def lines():
    for parts in json.load(open(os.path.join(ROOT, 'assets/data/trek-lines.json')))['lines'].values():
        for part in parts[:1]:
            x = y = 0
            for i in range(0, len(part) - 1, 2): x += part[i]; y += part[i + 1]; yield y / 1e4, x / 1e4


if __name__ == '__main__': main(sys.argv[1])
