"""Step 4 of the trek database: put everything together.

    python3 build.py            no downloads, works from the files in this folder and in assets/data/trek-routes/

Reads   treks.json        the list of treks: names, countries, overall level, days, notes
        facts.txt         what each source says about each trek, one row per source and trek
        ratings.txt       path difficulty with its reason
        corrections.txt   high points put right
        rough.txt         lines that are only a sketch
        approximate.txt   mostly unmapped, but the line joins camps we checked against published heights
        shortlist.txt     the treks the game shows
        summits.txt       the summits that get a flag
        closures.txt      what is closed or limited
        sites.json        the sources: name and address
        assets/data/trek-routes/*.json   lines and days (measure.py)
Writes  assets/data/treks-catalog.json   every trek with its facts and sources
        assets/data/trek-lines.json      all lines in one small file, for the map of the whole range
        assets/data/trek-summits.json    the summit flags
"""

import collections
import glob
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.abspath(os.path.join(HERE, '..', '..', '..', 'assets', 'data'))
LEVELS = {1: 'Easy', 2: 'Easy-Moderate', 3: 'Moderate', 4: 'Hard', 5: 'Very hard'}
PATHS = {1: 'Easy path', 2: 'Mountain path', 3: 'Rough ground', 4: 'Glacier or ropes'}
MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()
AGREE = 120  # two heights this close (metres) count as agreeing
FAR = 150  # metres a line on the big map may stray from the traced one


def rows(name, width):
    """Rows of a text table: fields split at |, comments and empty lines left out."""
    with open(os.path.join(HERE, name), encoding='utf8') as f:
        for n, text in enumerate(f, 1):
            if text.strip() and not text.startswith('#'):
                row = [x.strip() for x in text.strip().split('|')]
                if len(row) != width:
                    raise SystemExit(f'{name}:{n}: {len(row)} fields, not {width}')
                yield row


def read(name):
    with open(os.path.join(HERE, name), encoding='utf8') as f:
        return json.load(f)


def numbers(text):
    """[5, 5] for '5', [4, 6] for '4-6', [] for '?'."""
    m = re.fullmatch(r'([\d.]+)(?:-([\d.]+))?', text)
    return [float(m[1]), float(m[2] or m[1])] if m else []


def height(fact):
    return (numbers(fact['height']) or [0])[-1]


def months(text):
    out = set()
    for part in text.split(','):
        ends = [MONTHS.index(x.strip()) for x in part.split('-')]
        a, b = ends[0], ends[-1]
        out |= {(a + k) % 12 for k in range((b - a) % 12 + 1)}
    return out


def season(facts):
    """Months that at least half of the sources call good, as numbers 1 to 12."""
    said = [months(f['months']) for f in facts if f['months'] != '?']
    count = collections.Counter(m for s in said for m in s)
    return sorted(m + 1 for m, n in count.items() if n * 2 >= len(said))


def commonest(values):
    values = [v for v in values if v != '?']
    return collections.Counter(values).most_common(1)[0][0] if values else None


def link(source, sites):
    kind, _, slug = source.partition(':')
    site = sites.get(source) or sites[kind]
    return {'name': site['name'], 'url': site['url'].format(slug)}


def quality(route, rough, approximate):
    if not route:
        return 'none'
    if approximate:
        return 'approximate'
    share = route['unmapped']
    return 'sketch' if rough or share > 0.5 else 'partly' if share > 0.25 else 'mostly' if share > 0.05 else 'mapped'


def decode(line):
    x = y = h = 0
    out = []
    for i in range(0, len(line), 3):
        x, y, h = x + line[i], y + line[i + 1], h + line[i + 2]
        out.append((x, y))
    return out


def thin(points, keep):
    """Douglas-Peucker for the whole-range map. Points are degrees times 100,000."""
    on = set(keep) | {0, len(points) - 1}
    stops = sorted(on)
    todo = list(zip(stops, stops[1:]))
    while todo:
        a, b = todo.pop()
        (ax, ay), (bx, by) = points[a], points[b]
        dx, dy = (bx - ax) * 0.85, by - ay
        n = dx * dx + dy * dy
        worst, at = 0, None
        for i in range(a + 1, b):
            px, py = (points[i][0] - ax) * 0.85, points[i][1] - ay
            t = max(0, min(1, (px * dx + py * dy) / n)) if n else 0
            off = ((px - t * dx) ** 2 + (py - t * dy) ** 2) ** 0.5 * 1.112
            if off > worst:
                worst, at = off, i
        if worst > FAR:
            on.add(at)
            todo += [(a, at), (at, b)]
    return sorted(on)


def overview(route):
    """[line, gaps]: line is longitude, latitude in degrees times 10,000, first point in full and then the differences."""
    points = decode(route['line'])
    kept = thin(points, [i for gap in route['gaps'] for i in gap])
    at = {k: n for n, k in enumerate(kept)}
    flat, px, py = [], 0, 0
    for k in kept:
        x, y = round(points[k][0] / 10), round(points[k][1] / 10)
        flat += [x - px, y - py]
        px, py = x, y
    return [flat, [[at[a], at[b]] for a, b in route['gaps']]]


def flags(known):
    """The summits that get a flag. A closed one carries its reason, like a closed trek."""
    out = []
    for i, name, kind, m, lat, lon, trek, text, url in rows('summits.txt', 9):
        if kind not in ('walk', 'climb') or (trek and trek not in known) or (kind == 'walk') != bool(trek):
            raise SystemExit(f'summits.txt: {i}: a walk names a known trek, a climb names none')
        out.append(
            {
                'id': i,
                'name': name,
                'kind': kind,
                'm': int(m),
                'lonLat': [float(lon), float(lat)],
                'trek': trek or None,
                'status': 'closed' if text else 'open',
                'closure': {'text': text, 'source': url} if text else None,
            }
        )
    return out


def main():
    sites = read('sites.json')
    names = 'source start end km days height months ground permits'.split()
    facts = collections.defaultdict(list)
    for row in rows('facts.txt', 10):
        facts[row[0]].append(dict(zip(names, row[1:])))
    path = {i: (int(level), why) for i, level, why in rows('ratings.txt', 3)}
    fixed = {i: (int(m), why) for i, m, why in rows('corrections.txt', 3)}
    rough = {row[0] for row in rows('rough.txt', 1)}
    approximate = {row[0] for row in rows('approximate.txt', 1)}
    shown = {row[0] for row in rows('shortlist.txt', 1)}
    closed = {i: {'kind': kind, 'text': text, 'source': url} for i, kind, text, url in rows('closures.txt', 4)}
    routes = {}
    for f in sorted(glob.glob(os.path.join(DATA, 'trek-routes', '*.json'))):
        with open(f, encoding='utf8') as g:
            d = json.load(g)
        for r in d['treks']:
            routes[r['id']] = dict(r, area=d['area'])

    treks, lines = [], {}
    base = read('treks.json')
    known = {t['id'] for t in base}
    for table in (facts, path, fixed, rough, approximate, shown, closed):
        if set(table) - known:
            raise SystemExit('rows for unknown treks: ' + ', '.join(sorted(set(table) - known)))
    if rough & approximate:
        raise SystemExit('both rough and approximate: ' + ', '.join(sorted(rough & approximate)))
    for t in base:
        i, mine, route = t['id'], facts[t['id']], routes.get(t['id'])
        kind = quality(route, i in rough, i in approximate)
        surveyed = route if kind in ('mapped', 'mostly') else None
        level, why = path[i]
        high = {'m': t['highPoint']['m'], 'text': t['highPoint']['text']}
        if i in fixed:
            high = {'m': fixed[i][0], 'text': f'{fixed[i][0]:,}', 'why': fixed[i][1]}
        # who agrees with the high point: every website once, and the map as a witness of its own
        said = {
            link(f['source'], sites)['name']
            for f in mine
            if height(f) and high['m'] and abs(height(f) - high['m']) <= AGREE
        }
        # a figure measured on our own line cannot be confirmed by that line
        if surveyed and high['m'] and abs(route['top'] - high['m']) <= AGREE and not high.get('why', '').startswith('measured'):
            said.add('map')
        over = bool(surveyed and high['m'] and route['top'] - high['m'] > AGREE)
        if over:                        # the path goes higher than the guides say: show both, trust neither
            high['measured'] = route['top']
        out = {
            'id': i,
            'name': t['name'],
            'shown': i in shown,
            'level': t['level'],
            'levelLabel': LEVELS[t['level']],
            'country': t['country'],
            'region': t['region'],
            'area': route['area'] if route else t.get('area'),
            'range': t['range'],
            'path': {
                'level': level,
                'label': PATHS[level],
                'why': why,
                'basis': 'described' if any(f['ground'] != '?' for f in mine) else 'estimated',
            },
            'highPoint': high,
            'days': t['days'],
            'daysText': t['daysText'],
        }
        start, end = commonest(f['start'] for f in mine), commonest(f['end'] for f in mine)
        if surveyed:                    # the line is what people see, so it decides where the trek starts and ends
            start = route['points'][0]['name']
            end = route['points'][-1]['name'] if route['shape'] == 'one way' else start
        out['start'], out['end'] = start, end
        published = sorted(x for f in mine for x in numbers(f['km']))
        out['km'] = {'published': [published[0], published[-1]] if published else None}
        if surveyed:
            back = route['shape'] == 'there and back'
            km = round(route['km'] * (2 if back else 1), 1)
            out['shape'] = route['shape']
            out['km']['measured'] = km
            if published:
                out['km']['fits'] = published[0] * .6 <= km <= published[-1] * 1.5
            out['climb'] = route['up'] + (route['down'] if back else 0)
        out['season'] = season(mine)
        out['line'] = kind
        out['nights'] = sum('sleep' in d for d in route['days']['rows']) if route and 'days' in route else 0
        limit = closed.get(i, {}).get('kind')
        out['status'] = 'closed' if limit == 'closed' else 'restricted' if limit else t['status']
        out['closure'] = closed.get(i)
        out['permits'] = max((f['permits'] for f in mine if f['permits'] != '?'), key=len, default=None)
        out['notes'], out['operatorGrades'] = t['notes'], t['operatorGrades']
        out['verified'], out['agree'] = len(said) >= 2 and not over, sorted(said)
        seen = {}
        for f in mine:
            s = link(f['source'], sites)
            seen.setdefault(s['url'], s)
        out['sources'] = list(seen.values())
        treks.append(out)
        if route:
            lines[i] = overview(route)
    missing = [t['id'] for t in treks if not t['area']]
    if missing:
        raise SystemExit('no area: ' + ', '.join(missing))
    treks.sort(key=lambda t: (t['level'], t['path']['level'], t['highPoint']['m'] or 0, t['id']))

    catalog = {
        'about': 'Himalayan treks: facts, path difficulty and sources. Format: docs/treks.md. Built by tools/trek/catalog/build.py.',
        'checked': '2026-12-24',
        'credit': '© OpenStreetMap contributors (ODbL). Heights: Copernicus GLO-30.',
        'count': len(treks),
        'levels': LEVELS,
        'pathLevels': PATHS,
        'treks': treks,
    }
    with open(os.path.join(DATA, 'treks-catalog.json'), 'w', encoding='utf8') as f:
        json.dump(catalog, f, ensure_ascii=False, indent=1)
        f.write('\n')
    about = {
        'about': 'All trek lines, coarse, for the map of the whole range. Format: docs/treks.md. Built by tools/trek/catalog/build.py.',
        'credit': '© OpenStreetMap contributors (ODbL)',
        'lines': lines,
    }
    with open(os.path.join(DATA, 'trek-lines.json'), 'w', encoding='utf8') as f:
        json.dump(about, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')

    summits = {
        'about': 'Summits that get a flag on the map. Format: docs/treks.md. Built by tools/trek/catalog/build.py.',
        'credit': '© OpenStreetMap contributors (ODbL)',
        'summits': flags(known),
    }
    with open(os.path.join(DATA, 'trek-summits.json'), 'w', encoding='utf8') as f:
        json.dump(summits, f, ensure_ascii=False, indent=1)
        f.write('\n')

    count = collections.Counter
    print(len(treks), 'treks,', len(lines), 'lines', dict(count(t['line'] for t in treks)))
    print('path levels', dict(sorted(count(t['path']['level'] for t in treks).items())), dict(count(t['path']['basis'] for t in treks)))
    print(
        'verified',
        sum(t['verified'] for t in treks),
        '| no source',
        sum(not t['sources'] for t in treks),
        '| one source',
        sum(len(t['sources']) == 1 for t in treks),
        '| season',
        sum(bool(t['season']) for t in treks),
        '| days',
        sum(t['nights'] > 0 for t in treks),
        '| status',
        dict(count(t['status'] for t in treks)),
    )


if __name__ == '__main__':
    main()
