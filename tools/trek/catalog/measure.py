"""Step 3 of the trek database: measure every traced line and split it into days.

    python3 measure.py <work dir> [trek ids]

Reads   <work dir>/lines.pkl (route.py), <work dir>/dem/ (Copernicus GLO-30 tiles), <work dir>/gaz.json (OSM places),
        nights.txt (where people sleep, from published itineraries) and treks.json (names, countries).
Writes  assets/data/trek-routes/<area>.json, one file per area: the line with heights, its named points and its days.

Line format: "line" is whole numbers, three per point (longitude, latitude, height), the first point in full and every
later one as the difference from the point before. Degrees are times 100,000, heights are metres.
"""

import functools
import json
import math
import multiprocessing
import os
import pickle
import re
import sys

import numpy as np
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, HERE)
from areas import area_of  # noqa: E402

STEP = 25  # metres between height samples
WIGGLE = 10  # climbs and drops smaller than this are noise in the height data
NOT_PLACES = ('peak', 'glacier', 'bridge', 'bus_stop', 'bus_station')
# how sure we are of a named point: on the map, close to where we expect it, or placed by its published height
POSITION = {'osm': 'mapped', 'set': 'mapped', 'guess': 'near', 'trail': 'near', 'placed': 'estimated'}
TOLERANCE = 12  # metres a simplified line may stray from the traced one


def metres(a, b):
    k = math.pi / 180 * 6371000
    return math.hypot((a[0] - b[0]) * math.cos(math.radians((a[1] + b[1]) / 2)), a[1] - b[1]) * k


def chain(points):
    """Distance from the start to every point."""
    return np.r_[0, np.cumsum([metres(a, b) for a, b in zip(points, points[1:])])]


def climb(h):
    """Metres up and down along a row of heights."""
    up = down = 0
    ref = h[0]
    for v in h:
        if v - ref > WIGGLE:
            up, ref = up + v - ref, v
        elif ref - v > WIGGLE:
            down, ref = down + ref - v, v
    return round(float(up)), round(float(down))


def simplify(xy, keep):
    """Douglas-Peucker in metres; the indices in `keep` always stay."""
    k = np.array([math.cos(math.radians(xy[:, 1].mean())), 1]) * 111195
    p, on = xy * k, np.zeros(len(xy), bool)
    on[list(keep) + [0, len(xy) - 1]] = True
    stops = np.where(on)[0]
    todo = list(zip(stops, stops[1:]))
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        d, q = p[b] - p[a], p[a + 1 : b] - p[a]
        n = float(d @ d)
        t = np.clip(q @ d / n, 0, 1) if n else np.zeros(len(q))
        off = np.hypot(*(q - np.outer(t, d)).T)
        i = int(off.argmax())
        if off[i] > TOLERANCE:
            on[a + 1 + i] = True
            todo += [(a, a + 1 + i), (a + 1 + i, b)]
    return np.where(on)[0]


def read_aside(text):
    if text == 'rest':
        return {'rest': True}
    name, km, top = (x.strip() for x in text.split(';'))
    side = {'name': name.lstrip('?')}
    if km != '?':
        side['km'] = float(km)
    if top != '?':
        side['topM'] = int(top)
    if name[0] == '?':
        side['optional'] = True
    return {'side': side}


class BeforeTop(int):
    """A height written as 4801<: the camp lies before the highest ground of that stretch, not at the same height behind it."""


def read_height(text):
    return None if text == '?' else BeforeTop(text[:-1]) if text[-1] == '<' else int(text)


def read_nights():
    out = {}
    with open(os.path.join(HERE, 'nights.txt'), encoding='utf8') as f:
        for row in f:
            if row.strip() and row[0] != '#':
                trek, source, start, nights = row.strip().split('|')
                places, asides = [], {}
                for x in nights.split('>'):
                    # {rest} or {Valley of Flowers; 7.5; 3505}: what a second night in one place is for
                    x, _, aside = x.strip().rstrip('}').partition('{')
                    if aside:
                        asides[len(places) + 1] = read_aside(aside)
                    name, height = x.strip().rsplit(' ', 1)
                    places.append((name, read_height(height)))
                out[trek] = (source, start, places, asides)
    return out


class Line:
    """One traced trek: its points, heights, and where along it things are."""

    def __init__(self, trace, ele):
        xy, self.parts, self.points = [], [], []
        for j, leg in enumerate(trace['legs']):
            self.points.append((trace['wp'][j], max(len(xy) - 1, 0)))
            for part in leg:
                first = max(len(xy) - 1, 0)
                for q in part['g']:
                    if not xy or metres(xy[-1], q) > 0.5:
                        xy.append(tuple(map(float, q)))
                self.parts.append((part['t'], first, len(xy) - 1))
        self.points.append((trace['wp'][-1], len(xy) - 1))
        self.shape = trace['shape']
        self.xy = np.array(xy)
        self.at = chain(xy)
        self.length = float(self.at[-1])
        self.s = np.r_[np.arange(0, self.length, STEP), self.length]
        raw = ele(np.c_[np.interp(self.s, self.at, self.xy[:, 0]), np.interp(self.s, self.at, self.xy[:, 1])])
        self.top = float(raw.max())
        self.h = np.convolve(np.pad(raw, 3, 'edge'), np.ones(7) / 7, 'valid')
        self.scale = np.array([math.cos(math.radians(self.xy[:, 1].mean())), 1]) * 111195
        self.sxy = np.c_[np.interp(self.s, self.at, self.xy[:, 0]), np.interp(self.s, self.at, self.xy[:, 1])]
        self.tree = cKDTree(self.sxy * self.scale)

    def height(self, at):
        return float(np.interp(at, self.s, self.h))

    def place(self, at):
        return [round(float(np.interp(at, self.at, self.xy[:, k])), 5) for k in (0, 1)]

    def passes(self, lon, lat, within):
        """Every stretch of the line that comes within reach of a place: (distance along, metres off)."""
        near = sorted(self.tree.query_ball_point(np.array([lon, lat]) * self.scale, within))
        out, group = [], []
        for i in near + [None]:
            if group and (i is None or i - group[-1] > 40):
                off = np.hypot(*((self.sxy[group] - [lon, lat]) * self.scale).T)
                out.append((float(self.s[group[int(off.argmin())]]), float(off.min())))
                group = []
            if i is not None:
                group.append(i)
        return out

    def walk(self, a, b):
        """Kilometres, climb, drop and top height walking from a to b (either way along the line)."""
        lo, hi = min(a, b), max(a, b)
        i = np.where((self.s >= lo) & (self.s <= hi))[0]
        if len(i) < 2:
            return 0, 0, 0, self.height(a)
        up, down = climb(self.h[i])
        if b < a:
            up, down = down, up
        return (hi - lo) / 1000, up, down, float(self.h[i].max())

    def gap_share(self, a, b):
        lo, hi = min(a, b), max(a, b)
        gap = sum(max(0, min(hi, self.at[e]) - max(lo, self.at[s])) for t, s, e in self.parts if t == 'gap')
        return gap / (hi - lo) if hi > lo else 0


def candidates(line, name, height, places):
    """Where along the line a sleeping place could be, best matches first: (distance along, penalty in metres, how)."""
    from resolve import norm, sim

    want, out = norm(name), []
    if re.fullmatch(r'(high|base|interim|advanced?|lower|upper)?\s*camp\s*\w?', name.lower()):
        places = []                  # "Camp 3" is a different camp in every valley: only its height can place it

    def alike(other):                # a camp named after a pass, or at its foot, is not on the pass
        if 'base' in name.lower() and 'base' not in other.lower():
            return 0
        other = norm(other)
        return 0 if ('pas' in want.split()) != ('pas' in other.split()) else sim(want, other)

    for wp, i in line.points:
        if alike(wp['name']) >= 0.84:
            how = POSITION[wp['src']]
            out.append((float(line.at[i]), 0, how))
            out += [(at, off, how) for at, off in line.passes(*line.xy[i], 300)]
    for names, lon, lat in places:
        s = max((alike(n) for n in names), default=0)
        if s >= 0.86:
            out += [(at, off + (1 - s) * 5000, 'mapped') for at, off in line.passes(lon, lat, 1200)]
    if height:
        out = [c for c in out if abs(line.height(c[0]) - height) < (150 if c[2] == 'near' else 200)]
    return out


def by_height(line, height, lo, hi, share):
    """No map knows the name: the spot between two known places where the line is at (or nearest to) the published height."""
    i = np.where((line.s >= lo) & (line.s <= hi))[0]
    if len(i) < 2:
        return None
    want = lo + (hi - lo) * share
    if height:
        off = np.abs(line.h[i] - height)
        i = i[off < max(40, min(off.min() + 5, 150))]
        if not len(i):
            return None
    return float(line.s[i[np.abs(line.s[i] - want).argmin()]])


def effort(step, back):
    """Cost of a day's walk when choosing between places: even days beat one huge one, walking backwards costs `back` times."""
    return abs(step) * (1 + abs(step) / 40000) * (back if step < 0 else 1)


def locate(line, start, nights, places):
    """Put every night on the line. Picks the combination that walks least, and walks backwards only on there-and-back treks."""
    first = candidates(line, start, None, places)
    first = [c for c in first if c[1] <= 300] or first  # the start is a place we know well: no look-alikes far off the line
    rows = [first or [(0.0, 0, None)]]
    rows += [candidates(line, n, h, places) for n, h in nights]
    known = [k for k, r in enumerate(rows) if r]
    back = 1 if line.shape == 'o' else 6
    best = {j: (rows[0][j][0] / 5 + rows[0][j][1], [j]) for j in range(len(rows[0]))}
    for a, b in zip(known, known[1:]):
        new = {}
        for j, (at, pen, _) in enumerate(rows[b]):
            new[j] = min((c + pen + effort(at - rows[a][path[-1]][0], back), path + [j]) for c, path in best.values())
        best = new
    path = min(best.values())[1]
    spots = [None] * len(rows)
    for k, j in zip(known, path):
        spots[k] = (rows[k][j][0], rows[k][j][2])
    if line.shape == 'o':  # the highest night decides how far in the unknown camps can lie
        high = max(range(len(nights)), key=lambda k: nights[k][1] or 0) + 1
        if not spots[high] and nights[high - 1][1]:
            at = by_height(line, nights[high - 1][1], 0, line.length, 0.9)
            spots[high] = (at, 'estimated') if at is not None else None
    # a walk that ends where its last night was, after a round trip to a summit: the last day reaches the end of the line
    if line.shape == 'p' and len(nights) > 1 and nights[-1][0] == nights[-2][0] == line.points[-1][0]['name']:
        spots[-1] = (line.length, 'mapped')
    for k in range(1, len(rows)):
        if spots[k]:
            continue
        nxt = next((m for m in range(k + 1, len(rows)) if spots[m]), None)
        if nxt is None:  # the trek ends at a place we do not know: the end of the line
            nxt, end = len(rows) - 1, 0.0 if line.shape == 'o' else line.length
            if k == nxt:
                spots[k] = (end, 'rough')
                continue
        else:
            end = spots[nxt][0]
        prev, (name, h) = spots[k - 1][0], nights[k - 1]
        if name == ([start] + [n for n, _ in nights])[k - 1]:
            spots[k] = spots[k - 1]  # a rest day
            continue
        share = 1 / (nxt - k + 1)
        lo, hi = min(prev, end), max(prev, end)
        if isinstance(h, BeforeTop):
            i = np.where((line.s >= lo) & (line.s <= hi))[0]
            hi = float(line.s[i[line.h[i].argmax()]])
        at = by_height(line, h, lo, hi, share if end >= prev else 1 - share)
        spots[k] = (at, 'estimated') if at is not None and h else (prev + (end - prev) * share, 'rough')
    if sum(s[1] == 'rough' for s in spots) > len(spots) / 3:
        return None, 'enough nights'
    return spots, None


def days(line, spots, start, nights, asides):
    """One row per walking day. On a there-and-back trek whose goal lies beyond the last camp, one day goes there and back."""
    names, out = [start] + [n for n, _ in nights], []
    far = max(range(len(spots)), key=lambda k: (spots[k][0], k))
    beyond = line.shape == 'o' and line.length - spots[far][0] > 700
    rest = [k for k in range(1, len(spots)) if spots[k][0] == spots[k - 1][0] and spots[k][0] == spots[far][0] and k not in asides]
    goal_day = (rest[0] if rest else far + 1) if beyond else None
    goal = line.points[-1][0]['name']
    for k in range(1, len(spots) + (1 if goal_day == len(spots) else 0)):
        a = spots[k - 1][0]
        b, how = spots[k] if k < len(spots) else (0.0, 'mapped')
        name = names[k] if k < len(spots) else start
        row = {'day': k, 'from': names[k - 1], 'to': name}
        if k == goal_day:
            out_, home = line.walk(a, line.length), line.walk(line.length, b)
            km, up, down, top = out_[0] + home[0], out_[1] + home[1], out_[2] + home[2], out_[3]
            row['via'] = goal
        else:
            km, up, down, top = line.walk(a, b)
        if km < 0.3 or (names[k] if k < len(names) else '') == names[k - 1] and km < 1.5 and k != goal_day:
            row.update(asides.get(k, {'stay': True}))  # stay: the source has not been asked if it is a rest or a side walk
            km = up = down = 0
        row.update(km=round(km, 1), up=up, down=down, top=round(top))
        if k == 1 and spots[0][1] is None:  # the published start is not on our line
            for key in ('rest', 'stay', 'side'):
                row.pop(key, None)
            row.update(km=None, up=None, down=None)
        if k < len(spots):
            row['sleep'] = {'name': name, 'at': round(b), 'lonLat': line.place(b), 'm': round(line.height(b)), 'position': how}
            if nights[k - 1][1]:
                row['sleep']['publishedM'] = nights[k - 1][1]
        out.append(row)
    return out


def encode(line):
    corners = {i for _, i in line.points} | {i for _, a, b in line.parts for i in (a, b)}
    keep = simplify(line.xy, corners)
    h = np.interp(line.at[keep], line.s, line.h)
    q = np.c_[np.round(line.xy[keep] * 1e5), np.round(h)].astype(int)
    flat = np.r_[q[:1], np.diff(q, axis=0)].ravel().tolist()
    index = {int(k): n for n, k in enumerate(keep)}
    unmapped = [[index[a], index[b]] for t, a, b in line.parts if t == 'gap' and line.at[b] - line.at[a] > 250]
    points = [
        {
            'name': wp['name'],
            'i': index[i],
            'm': round(line.height(line.at[i])),
            'position': POSITION[wp['src']],
        }
        for wp, i in line.points
        if wp['name'] != '-'
    ]
    return flat, unmapped, points


def plan(source):
    """Name and address of the itinerary; "adapted" when it was shortened to fit our line."""
    from build import link, read
    return dict(link(source.lstrip('~'), read('sites.json')), adapted=source.startswith('~'))


def measure(t, trace, ele, places, nights):
    """Everything about one trek as a row for its area file, with the area and a remark when its days could not be placed."""
    from build import rows as table

    line = Line(trace, ele)
    if line.length < 300:
        return None
    flat, unmapped, points = encode(line)
    up, down = climb(line.h)
    row = {
        'id': t['id'],
        'shape': {'o': 'there and back', 'l': 'loop', 'p': 'one way'}[line.shape],
        'km': round(line.length / 1000, 1),
        'up': up,
        'down': down,
        'top': round(line.top),
        'low': round(float(line.h.min())),
        'unmapped': round(line.gap_share(0, line.length), 2),
        'points': points,
        'gaps': unmapped,
        'line': flat,
    }
    remark = None
    approximate = t['id'] in {r[0] for r in table('approximate.txt', 1)}
    if t['id'] in nights and (row['unmapped'] <= .5 or approximate):      # no days on a line that is only a sketch
        source, start, sleeps, asides = nights[t['id']]
        (w, s), (e, n) = line.xy.min(0) - 0.02, line.xy.max(0) + 0.02
        close = [p for p in places if w < p[1] < e and s < p[2] < n]
        spots, lost = locate(line, start, sleeps, close)
        if spots:
            row['days'] = {'source': plan(source), 'start': start, 'rows': days(line, spots, start, sleeps, asides)}
            steps = [b[0] - a[0] for a, b in zip(spots, spots[1:])]
            if min(steps) < -2000 and line.shape == 'p' or max(map(abs, steps)) > 32000:
                remark = f'{t["id"]} odd days: {[round(s / 1000, 1) for s in steps]}'
        else:
            remark = f'{t["id"]} no days: cannot place {lost}'
    return area_of(t, line.xy.mean(0)), row, remark


def run(ele, places, nights, t, trace):
    return measure(t, trace, ele, places, nights)


def show(row):
    print(json.dumps({k: v for k, v in row.items() if k not in ('line', 'gaps', 'points', 'days')}))
    for d in row.get('days', {}).get('rows', []):
        s = d.get('sleep', {})
        print(
            '  ',
            d['day'],
            d['from'],
            '>',
            d['to'],
            d['km'],
            'km',
            d['up'],
            d['down'],
            'rest' if d.get('rest') else d.get('side') or ('stay' if d.get('stay') else ''),
            d.get('via', ''),
            s.get('m'),
            s.get('publishedM'),
            s.get('position'),
        )


def main():
    work = os.path.abspath(sys.argv[1])
    sys.path.insert(0, HERE)
    os.chdir(work)
    from dem import ele

    only = sys.argv[2:]
    with open('lines.pkl', 'rb') as f:
        traces = pickle.load(f)
    with open('gaz.json', encoding='utf8') as f:
        places = [(g[0], g[3], g[4]) for g in json.load(f) if g[2] not in NOT_PLACES]
    nights = read_nights()
    with open(os.path.join(HERE, 'treks.json'), encoding='utf8') as f:
        treks = [t for t in json.load(f) if any(traces.get(t['id'], {}).get('legs', [])) and (not only or t['id'] in only)]
    with multiprocessing.get_context('fork').Pool() as pool:
        rows = pool.starmap(functools.partial(run, ele, places, nights), [(t, traces[t['id']]) for t in treks], chunksize=4)
    areas = {}
    for area, row, remark in filter(None, rows):
        if remark:
            print(remark)
        if only:
            show(row)
        areas.setdefault(area, []).append(row)
    if only:
        return
    folder = os.path.join(ROOT, 'assets', 'data', 'trek-routes')
    os.makedirs(folder, exist_ok=True)
    for area, rows in areas.items():
        out = {
            'about': 'Trek lines and days. Format: docs/treks.md. Built by tools/trek/catalog/measure.py.',
            'credit': '© OpenStreetMap contributors (ODbL). Heights: Copernicus GLO-30.',
            'area': area,
            'treks': rows,
        }
        name = area.lower().replace(' ', '-') + '.json'
        with open(os.path.join(folder, name), 'w', encoding='utf8') as f:
            json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
            f.write('\n')
        print(
            area, len(rows), 'treks', os.path.getsize(os.path.join(folder, name)) // 1024, 'KB', sum('days' in r for r in rows), 'with days'
        )


if __name__ == '__main__':
    main()
