import json, re, unicodedata, difflib, sys, math

G = json.load(open('gaz.json'))


def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r"[^a-z0-9 ]", ' ', s)
    for a, b in (
        ('bhanjyang', 'pass'),
        ('ph', 'f'),
        ('kh', 'k'),
        ('bh', 'b'),
        ('dh', 'd'),
        ('th', 't'),
        ('gh', 'g'),
        ('sh', 's'),
        ('ch', 'c'),
        ('ee', 'i'),
        ('oo', 'u'),
        ('aa', 'a'),
        ('w', 'v'),
        ('y', 'i'),
        (' la', ' pass'),
        ('tso', 'lake'),
        ('tsho', 'lake'),
        ('tal ', 'lake '),
        ('pokari', 'lake'),
    ):
        s = (s + ' ').replace(a, b).strip()
    s = re.sub(r'(.)\1', r'\1', s)
    return ' '.join(s.split())


GEN = {'pass', 'lake', 'base', 'camp', 'glacier', 'top', 'peak', 'village', 'campsite', 'camping', 'the', 'to'}
grid = {}
for g in G:
    # "Dumak to Rudranath" or "Manimahesh Lake Dhanchho Trail" is a bridge or a signpost on the way there, not the place itself
    ns = [norm(a) for a in g[0] if not re.search(r' to |\b(trail|path|road)\b', a.lower())]
    ns = [n for n in ns if n]
    if ns:
        grid.setdefault((int(g[3] * 5), int(g[4] * 5)), []).append((ns, g))


def km(a, b, c, d):
    return math.hypot((a - c) * 111.2, (b - d) * 111.2 * math.cos(math.radians(a)))


def sim(a, b):
    if a == b:
        return 1
    x = ' '.join(w for w in a.split() if w not in GEN) or a
    y = ' '.join(w for w in b.split() if w not in GEN) or b
    r = difflib.SequenceMatcher(None, x, y).ratio()
    if x in y.split() or y in x.split():
        r = max(r, 0.9)
    return min(r, 0.97)


def resolve(name, la, lo, R=15):
    n = norm(name)
    best = None
    k = int(R / 20) + 1
    for i in range(int(lo * 5) - k, int(lo * 5) + k + 1):
        for j in range(int(la * 5) - k, int(la * 5) + k + 1):
            for ns, g in grid.get((i, j), []):
                d = km(la, lo, g[4], g[3])
                if d > R:
                    continue
                s = max(sim(n, m) for m in ns)
                if s < 0.78:
                    continue
                w = set(n.split())
                cl = g[2]
                pen = 0
                if 'glacier' in w and cl != 'glacier':
                    pen += 0.1
                if 'glacier' not in w and cl == 'glacier':
                    pen += 0.2
                if 'pass' in w and cl not in ('saddle', 'pass'):
                    pen += 0.08
                if 'lake' in w and g[1] != 'water':
                    pen += 0.05
                if cl in ('peak', 'spring', 'waterfall', 'substation', 'atm', 'bus_stop', 'bridge', 'cliff', 'ridge') and not (
                    {'peak', 'top'} & w
                ):
                    pen += 0.08
                sc = s - pen - d / 60
                if best is None or sc > best[0]:
                    best = (sc, s, d, g)
    return best


if __name__ == '__main__':
    bad = 0
    tot = 0
    out = {}
    for l in open('wp.txt'):
        i, sh, w = l.strip().split('|')
        row = []
        for x in w.split(';'):
            n, c = x.strip().rsplit('@', 1)
            la, lo = map(float, c.split(','))
            r = resolve(n, la, lo)
            tot += 1
            if r and r[0] > 0.62:
                row.append([n, r[3][4], r[3][3], r[3][0][0], r[3][2], round(r[2], 1), r[3][5], r[3][6], round(r[1], 2)])
            else:
                row.append([n, la, lo, None, None, None, None, None, 0])
                bad += 1
        out[i] = {'shape': sh, 'wp': row}
    json.dump(out, open('wp.json', 'w'), ensure_ascii=False)
    print(tot, 'unresolved', bad)
    for i, o in out.items():
        u = [r[0] for r in o['wp'] if not r[3]]
        f = [f"{r[0]}={r[3]}[{r[4]},{r[5]}km]" for r in o['wp'] if r[3] and (r[8] < 0.88 or r[5] > 4)]
        if u or f:
            print(i, '| MISS', u, '| ?', f)
