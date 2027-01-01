#!/usr/bin/env python3
"""The places along every hike, for saving a hike on the device (src/offline.js): its named points and its nights, in the order one walks them.

  python3 tools/trek/stops.py        writes assets/data/trek-stops.json, from assets/data/trek-routes/ and treks-catalog.json

The name of a hike is its name in assets/data/places.json too. Nights whose place is only a guess ("rough", docs/treks.md) are left out."""
import glob, json, math, os
DATA = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'data')
NEAR = 600  # metres: two places closer than this look at the same mountains


def apart(a, b):
    return math.hypot(a[1] - b[1], (a[2] - b[2]) * math.cos(math.radians(a[1]))) * 111320


def stops(trek):
    line, xy, x, y = trek['line'], [], 0, 0
    for i in range(0, len(line), 3):
        x += line[i]; y += line[i + 1]; xy.append((x / 1e5, y / 1e5))
    found = [(p['i'], p['name'], xy[p['i']], p['m']) for p in trek['points'] if p['position'] != 'rough']
    for row in (trek.get('days') or {}).get('rows', []):
        s = row.get('sleep')
        if s and s['position'] != 'rough':
            lon, lat = s['lonLat']
            i = min(range(len(xy)), key=lambda k: (xy[k][0] - lon) ** 2 + (xy[k][1] - lat) ** 2)
            found.append((i, s['name'], (lon, lat), s['m']))
    out = []
    for _, name, (lon, lat), m in sorted(found, key=lambda f: f[0]):
        spot = [name, round(lat, 5), round(lon, 5), round(m)]
        if not any(o[0] == name or apart(o, spot) < NEAR for o in out): out.append(spot)
    return out


if __name__ == '__main__':
    catalog = json.load(open(os.path.join(DATA, 'treks-catalog.json')))
    names = {t['id']: t['name'] for t in (catalog['treks'] if isinstance(catalog, dict) else catalog)}
    hikes = {}
    for f in sorted(glob.glob(os.path.join(DATA, 'trek-routes', '*.json'))):
        for t in json.load(open(f))['treks']: hikes[names[t['id']]] = stops(t)
    with open(os.path.join(DATA, 'trek-stops.json'), 'w') as f:
        json.dump({'about': 'Places along every hike: name, latitude, longitude, height in metres. Built by tools/trek/stops.py.', 'credit': '© OpenStreetMap contributors (ODbL)', 'hikes': dict(sorted(hikes.items()))},
                  f, ensure_ascii=False, separators=(',', ':'))
    n = [len(h) for h in hikes.values()]
    print(len(n), 'hikes,', sum(n), 'places, most', max(n), 'fewest', min(n))
