"""Step 2 of the trek database: find the trail through the waypoints of every trek.

    cd <work dir>; python3 <here>/route.py [trek ids]

Reads   waypoints.txt   trek | o (there and back), l (loop) or p (one way) | Name@lat,lon; ...  A final ! means: exactly here,
                        ~ exactly here, but we placed it ourselves by its published height and the shape of the ground.
                        The name - marks a point that only steers the line
        fixes.txt       waypoints whose name leads to the wrong place on the map
        graph.npz, gaz.json, routes.json, dem/ in the work dir
Writes  lines.pkl. Stretches nobody has mapped follow the easiest ground and are marked "gap".
"""

import json, numpy as np, pickle, math, sys, heapq, os, multiprocessing as mp
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
import resolve as RS

HERE = os.path.dirname(os.path.abspath(__file__))
z = np.load('graph.npz', allow_pickle=True)
NX, A, B, S0, S1, SEG, CL, LEN, xy, way, cn, cw = [z[k] for k in ('NX', 'A', 'B', 'S0', 'S1', 'SEG', 'CL', 'LEN', 'xy', 'way', 'cn', 'w')]
RT = json.load(open('routes.json'))
relw = {}
for r in RT:
    for w in r['ways']:
        relw.setdefault(w, []).append(r['id'])
inrel = np.isin(way[SEG], np.array(list(relw)))
COST = LEN * cw[CL] * np.where(inrel, 0.7, 1)
FIX = {}
for l in open(os.path.join(HERE, 'fixes.txt'), encoding='utf8'):
    a, b = l.strip().split('|')
    FIX[a] = b
R = 6371000.0


def dist(a, b):
    return math.hypot((a[0] - b[0]) * math.cos(math.radians((a[1] + b[1]) / 2)), a[1] - b[1]) * math.pi / 180 * R


def wps():
    out = {}
    for l in open(os.path.join(HERE, 'waypoints.txt'), encoding='utf8'):
        i, sh, w = l.strip().split('|')
        row = []
        for x in w.split(';'):
            x = x.strip()
            n, c = x.rsplit('@', 1)
            la, lo = map(float, c.rstrip('!~').split(','))
            if c[-1] in '!~':
                row.append(dict(name=n, lat=la, lon=lo, src='set' if c[-1] == '!' else 'placed'))
                continue
            f = FIX.get(x, '')
            if f == 'DROP':
                continue
            if f.startswith('FORCE'):
                la, lo = map(float, f[6:].split(','))
                row.append(dict(name=n, lat=la, lon=lo, src='set'))
                continue
            r = RS.resolve(n, la, lo)
            if r and r[0] > 0.62:
                g = r[3]
                row.append(dict(name=n, lat=g[4], lon=g[3], src='osm', osm=g[6], osmName=g[0][0], kind=g[2], ele=g[5]))
            else:
                row.append(dict(name=n, lat=la, lon=lo, src='guess'))
        out[i] = (sh, row)
    return out


def terrain(a, b):
    """least-effort line over the ground between two points, for stretches nobody has mapped"""
    import dem

    d = dist(a, b)
    m = max(0.006, d / 111000 * 0.35)
    W, E = min(a[0], b[0]) - m, max(a[0], b[0]) + m
    S, N = min(a[1], b[1]) - m, max(a[1], b[1]) + m
    st = max(1 / 3600 * 1.5, max(E - W, N - S) / 260)
    nx, ny = int((E - W) / st) + 1, int((N - S) / st) + 1
    gx, gy = np.meshgrid(W + np.arange(nx) * st, S + np.arange(ny) * st)
    H = dem.ele(np.c_[gx.ravel(), gy.ravel()]).reshape(ny, nx)
    sx = st * 111200 * math.cos(math.radians((S + N) / 2))
    sy = st * 111200
    I = np.arange(nx * ny).reshape(ny, nx)
    r = []
    c = []
    w = []
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1), (1, 2), (2, 1), (1, -2), (2, -1)):
        y0 = slice(0, ny - dy)
        y1 = slice(dy, ny)
        x0, x1 = (slice(0, nx - dx), slice(dx, nx)) if dx >= 0 else (slice(-dx, nx), slice(0, nx + dx))
        L = math.hypot(dx * sx, dy * sy)
        g = abs(H[y1, x1] - H[y0, x0]) / L
        k = L * (1 + 12 * g**1.6 + 60 * np.maximum(0, g - 0.6) ** 1.5)
        r.append(I[y0, x0].ravel())
        c.append(I[y1, x1].ravel())
        w.append(k.ravel())
    G = csr_matrix((np.concatenate(w), (np.concatenate(r), np.concatenate(c))), shape=(nx * ny,) * 2)
    f = lambda p: int(round((p[1] - S) / st)) * nx + int(round((p[0] - W) / st))
    s, t = f(a), f(b)
    D, P = dijkstra(G, directed=False, indices=s, return_predecessors=True)
    q = [t]
    while q[-1] != s:
        q.append(P[q[-1]])
    q = q[::-1]
    L = [(gx.flat[k], gy.flat[k]) for k in q]
    return [tuple(a)] + L[1:-1] + [tuple(b)]


def route(i, sh, row):
    P = np.array([[r['lon'], r['lat']] for r in row])
    m = 0.09
    W, S = P.min(0) - m
    E, N = P.max(0) + m
    na, nb = NX[A], NX[B]
    k = np.where(
        (na[:, 0] > W)
        & (na[:, 0] < E)
        & (na[:, 1] > S)
        & (na[:, 1] < N)
        & (nb[:, 0] > W)
        & (nb[:, 0] < E)
        & (nb[:, 1] > S)
        & (nb[:, 1] < N)
    )[0]
    if len(k):
        u, inv = np.unique(np.r_[A[k], B[k]], return_inverse=True)
        a, b = inv[: len(k)], inv[len(k) :]
        Q = NX[u]
    else:
        u = np.array([], int)
        a = b = np.array([], int)
        Q = np.zeros((0, 2))
    n = len(u)
    sc = np.array([math.cos(math.radians(P[:, 1].mean())), 1]) * 111195
    r = list(a)
    c = list(b)
    w = list(COST[k])
    e = list(k)
    if n:
        T = cKDTree(Q * sc)
        deg = np.bincount(np.r_[a, b], minlength=n)
        dang = np.where(deg == 1)[0]
        for x, nn in zip(dang, T.query_ball_point(Q[dang] * sc, 300)):
            for y in nn:
                if y != x:
                    r.append(x)
                    c.append(y)
                    w.append(4 * np.hypot(*((Q[x] - Q[y]) * sc)) + 30)
                    e.append(-1)
        for j, p in enumerate(P):
            d = np.hypot(*((Q - p) * sc).T)
            q = np.where(d < 7000)[0]
            if len(q) > 4000:
                q = q[np.argsort(d[q])[:4000]]
            pen = 4.5
            soft = row[j]['src'] == 'guess' and 0 < j < len(P) - 1
            for y in q:
                v = (1.5 * d[y] if d[y] < 250 else 375 + pen * (d[y] - 250)) + 1
                ee = -1
                if soft and d[y] < 3500 and 0.35 * d[y] < v:
                    v = 0.35 * d[y] + 1
                    ee = -2
                r.append(n + j)
                c.append(y)
                w.append(v)
                e.append(ee)
    for j in range(len(P) - 1):
        r.append(n + j)
        c.append(n + j + 1)
        w.append(4.5 * dist(P[j], P[j + 1]) + 1)
        e.append(-1)
    M = n + len(P)
    best = {}
    for x, y, v, ee in zip(r, c, w, e):
        q = (x, y) if x < y else (y, x)
        if x != y and (q not in best or v < best[q][0]):
            best[q] = (v, ee)
    K = list(best)
    G = csr_matrix(([best[q][0] for q in K], ([q[0] for q in K], [q[1] for q in K])), shape=(M, M))
    pos = lambda v: tuple(Q[v]) if v < n else tuple(P[v - n])
    legs = []
    for j in range(len(P) - 1):
        D, Pr = dijkstra(G, directed=False, indices=n + j, return_predecessors=True)
        t = n + j + 1
        q = [t]
        while q[-1] != n + j:
            q.append(int(Pr[q[-1]]))
        q = q[::-1]
        parts = []
        for x, y in zip(q, q[1:]):
            ee = best[(x, y) if x < y else (y, x)][1]
            if ee >= 0:
                g = xy[S0[ee] : S1[ee]]
                fwd = dist(g[0], pos(x)) <= dist(g[-1], pos(x))
                g = g if fwd else g[::-1]
                parts.append(('osm', [tuple(v) for v in g], int(way[SEG[ee]]), str(cn[CL[ee]])))
            elif ee == -2:
                o = y if x >= n else x
                row[max(x, y) - n].setdefault('snap', []).append(o)
            else:
                parts.append(('gap', [pos(x), pos(y)], None, None))
        # snapping to a trail near a camp or lake is not a gap in the walk
        if j >= 0 and parts:
            for z_ in (0, -1):
                if len(parts) > 1 and parts[z_][0] == 'gap' and dist(*parts[z_][1]) < 250:
                    parts.pop(z_)
        legs.append(parts)
    out = []
    for j, parts in enumerate(legs):
        mg = []
        for t, g, wy, cl in parts:
            if t == 'gap' and dist(*g) > 350:
                try:
                    g = terrain(g[0], g[1])
                except Exception as ex:
                    pass
            if mg and mg[-1]['t'] == t:
                mg[-1]['g'] += g[1:]
                mg[-1]['w'] += [wy] if wy and wy not in mg[-1]['w'] else []
                mg[-1]['cl'].append((cl, sum(dist(x, y) for x, y in zip(g, g[1:]))))
            else:
                mg.append(dict(t=t, g=list(g), w=[wy] if wy else [], cl=[(cl, sum(dist(x, y) for x, y in zip(g, g[1:])))]))
        out.append(mg)
    return dict(id=i, shape=sh, wp=row, legs=out, Q={o: tuple(Q[o]) for p in row for o in p.get('snap', [])})


def job(a):
    try:
        i, sh, row = a
        for _ in range(3):
            r = route(i, sh, row)
            mv = [p for p in row if p.get('snap')]
            if not mv:
                return r
            p = mv[0]
            q = r['Q'][p['snap'][0]]
            p['moved'] = round(dist(q, (p['lon'], p['lat'])))
            p['lon'], p['lat'] = float(q[0]), float(q[1])
            p['src'] = 'trail'
            for p in mv[1:]:
                q = r['Q'][p['snap'][0]]
                p['moved'] = round(dist(q, (p['lon'], p['lat'])))
                p['lon'], p['lat'] = float(q[0]), float(q[1])
                p['src'] = 'trail'
            for p in row:
                p.pop('snap', None)
        return r
    except Exception as e:
        import traceback

        return dict(id=a[0], err=traceback.format_exc())


if __name__ == '__main__':
    W = wps()
    ids = sys.argv[1:] or list(W)
    J = [(i, *W[i]) for i in ids]
    with mp.Pool(4) as p:
        res = p.map(job, J, chunksize=1)
    old = pickle.load(open('lines.pkl', 'rb')) if sys.argv[1:] and os.path.exists('lines.pkl') else {}
    for r in res:
        old[r['id']] = r
    pickle.dump(old, open('lines.pkl', 'wb'))
    print('errors', [(r['id'], r['err'][-200:]) for r in res if 'err' in r])
