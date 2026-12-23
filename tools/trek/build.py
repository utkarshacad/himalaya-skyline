# Builds a trek's fly-through data from its OSM ways, the free Terrarium height tiles
# and the hand-written chapters file.
#
# Used: python3 tools/trek/build.py pangarchulla
# Needs numpy and Pillow. Reads:
#   assets/treks/<trek>/osm-ways.geojson   (from tools/trek/fetch-osm.py)
#   tools/trek/<trek>.trek.json            (waypoints, days, story, peaks)
# Writes:
#   assets/treks/<trek>/route.geojson      (one 3D line per leg)
#   assets/treks/<trek>/trek.json          (chapters, camps, profile, peaks per hold, film timing)
#   assets/treks/<trek>/relief.jpg + preview.html  (review page; open preview.html in a browser)
# Terrarium tiles are cached in /tmp/trek-tiles.
import json, math, os, sys, heapq, urllib.request
import numpy as np
import zopfli.zlib   # smaller height files (save_res)
from PIL import Image

trek = sys.argv[1] if len(sys.argv) > 1 else 'pangarchulla'
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(os.path.dirname(here))
outdir = os.path.join(root, 'assets', 'treks', trek)
cfg = json.load(open(os.path.join(here, trek + '.trek.json')))
osm = json.load(open(os.path.join(outdir, 'osm-ways.geojson')))
CACHE = '/tmp/trek-tiles'; os.makedirs(CACHE, exist_ok=True)
R_EARTH = 6371008.8

# ---------- height tiles ----------
_tiles = {}
def tile(z, x, y):
    k = (z, x, y)
    if k not in _tiles:
        p = f'{CACHE}/{z}_{x}_{y}.png'
        if not os.path.exists(p):
            for k in range(4):   # the tile host sometimes cuts a transfer short
                try:
                    urllib.request.urlretrieve(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', p + '.part'); os.replace(p + '.part', p); break
                except Exception:
                    if k == 3: raise
        a = np.asarray(Image.open(p).convert('RGB')).astype(np.float64)
        _tiles[k] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return _tiles[k]
# Optional better heights: "heights": "copernicus" in the trek file samples the Copernicus GLO-30 DEM (public on AWS,
# 1° tiles, needs rasterio) into Terrarium-shaped tiles, so everything below works unchanged. Terrarium's SRTM fill has
# false hills in some deep gorges (a ~450 m one near Bagar on the Annapurna Base Camp trail); GLO-30 does not.
_glo = {}
def glo_tile(lat0, lon0):
    k = (lat0, lon0)
    if k not in _glo:
        name = f'Copernicus_DSM_COG_10_N{lat0:02d}_00_E{lon0:03d}_00_DEM'
        p = f'{CACHE}/glo30_{name}.npy'
        if not os.path.exists(p):
            import rasterio
            os.environ.setdefault('AWS_NO_SIGN_REQUEST', 'YES')
            if os.path.exists('/root/.ccr/ca-bundle.crt'): os.environ.setdefault('CURL_CA_BUNDLE', '/root/.ccr/ca-bundle.crt')
            with rasterio.open(f'/vsis3/copernicus-dem-30m/{name}/{name}.tif') as ds:
                np.save(p, ds.read(1).astype(np.float32))
        _glo[k] = np.load(p)
    return _glo[k]
def glo_sample(lon, lat):
    """Bilinear GLO-30 heights at arrays of lon/lat (pixel-is-point grid, rows north to south)."""
    out = np.zeros(lon.shape)
    for la in np.unique(np.floor(lat)).astype(int):
        for lo in np.unique(np.floor(lon)).astype(int):
            m = (np.floor(lat) == la) & (np.floor(lon) == lo)
            if not m.any(): continue
            g = glo_tile(la, lo); h, w = g.shape
            x = (lon[m] - lo) * w - .5; y = (la + 1 - lat[m]) * h - .5
            x0 = np.clip(np.floor(x).astype(int), 0, w - 2); y0 = np.clip(np.floor(y).astype(int), 0, h - 2)
            fx = np.clip(x - x0, 0, 1); fy = np.clip(y - y0, 0, 1)
            out[m] = (g[y0, x0] * (1 - fx) + g[y0, x0 + 1] * fx) * (1 - fy) + (g[y0 + 1, x0] * (1 - fx) + g[y0 + 1, x0 + 1] * fx) * fy
    return out
if cfg.get('heights') == 'copernicus':
    def tile(z, x, y):
        k = (z, x, y)
        if k not in _tiles:
            X, Y = np.meshgrid(x * 256 + np.arange(256) + .5, y * 256 + np.arange(256) + .5)
            n = 2 ** z * 256
            lon = X / n * 360 - 180; lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * Y / n))))
            _tiles[k] = glo_sample(lon, lat)
        return _tiles[k]

def merc(lon, lat, z):
    n = 2 ** z * 256; r = math.radians(lat)
    return (lon + 180) / 360 * n, (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n
def unmerc(X, Y, z):
    n = 2 ** z * 256
    return X / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * Y / n))))
def hpx(z, X, Y):
    return tile(z, X // 256, Y // 256)[Y % 256, X % 256]
def elev(lon, lat, z=14):
    X, Y = merc(lon, lat, z); X -= .5; Y -= .5
    x0, y0 = math.floor(X), math.floor(Y); fx, fy = X - x0, Y - y0
    a, b, c, d = hpx(z, x0, y0), hpx(z, x0 + 1, y0), hpx(z, x0, y0 + 1), hpx(z, x0 + 1, y0 + 1)
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
def grid(z, W, S, E, N):
    """Height grid (rows north to south) covering a box, with its pixel origin."""
    X0, Y0 = merc(W, N, z); X1, Y1 = merc(E, S, z)
    X0, Y0, X1, Y1 = int(X0), int(Y0), int(X1) + 1, int(Y1) + 1
    g = np.zeros((Y1 - Y0, X1 - X0))
    for ty in range(Y0 // 256, (Y1 - 1) // 256 + 1):
        for tx in range(X0 // 256, (X1 - 1) // 256 + 1):
            t = tile(z, tx, ty)
            ya, yb = max(Y0, ty * 256), min(Y1, ty * 256 + 256)
            xa, xb = max(X0, tx * 256), min(X1, tx * 256 + 256)
            g[ya - Y0:yb - Y0, xa - X0:xb - X0] = t[ya - ty * 256:yb - ty * 256, xa - tx * 256:xb - tx * 256]
    return g, X0, Y0

# ---------- geometry ----------
def dist(a, b):
    p1, p2 = math.radians(a[1]), math.radians(b[1])
    dp, dl = p2 - p1, math.radians(b[0] - a[0])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R_EARTH * math.asin(math.sqrt(h))
def bearing(a, b):
    p1, p2, dl = math.radians(a[1]), math.radians(b[1]), math.radians(b[0] - a[0])
    y = math.sin(dl) * math.cos(p2); x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(y, x)) + 360) % 360
def lerp(a, b, t): return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
def densify(pts, step):
    out = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(dist(a, b) // step))
        out += [lerp(a, b, (i + 1) / n) for i in range(n)]
    return out

# ---------- trail graph from OSM ----------
key = lambda p: (round(p[0], 6), round(p[1], 6))
G = {}
for f in osm['features']:
    if f['geometry']['type'] != 'LineString': continue
    cs = [tuple(c) for c in f['geometry']['coordinates']]
    for a, b in zip(cs, cs[1:]):
        w = dist(a, b); ka, kb = key(a), key(b)
        G.setdefault(ka, []).append((kb, w, f['properties']['osm']))
        G.setdefault(kb, []).append((ka, w, f['properties']['osm']))
def nearest(p): return min(G, key=lambda k: dist(k, p))
def trail(a, b):
    a, b = nearest(a), nearest(b); best = {a: 0}; prev = {}; h = [(0, a)]
    while h:
        c, u = heapq.heappop(h)
        if u == b: break
        if c > best[u]: continue
        for v, w, src in G[u]:
            if c + w < best.get(v, 1e18): best[v] = c + w; prev[v] = (u, src); heapq.heappush(h, (c + w, v))
    if b not in best: raise SystemExit(f'no OSM trail between {a} and {b}')
    pts, srcs = [b], set()
    while pts[-1] != a:
        u, s = prev[pts[-1]]; pts.append(u); srcs.add(s)
    return pts[::-1], sorted(srcs)

def terrain_trace(a, b, z=14):
    """Least-effort line over the height grid: cost grows with slope, cliffs are avoided.
    Used only where OSM has no path (the last climb to the summit)."""
    pad = 0.006
    W, E = min(a[0], b[0]) - pad, max(a[0], b[0]) + pad; S, N = min(a[1], b[1]) - pad, max(a[1], b[1]) + pad
    g, X0, Y0 = grid(z, W, S, E, N)
    cell = 40075016.7 * math.cos(math.radians((S + N) / 2)) / (2 ** z * 256)
    def ij(p): X, Y = merc(p[0], p[1], z); return int(Y - Y0), int(X - X0)
    s, t = ij(a), ij(b); H, Wd = g.shape
    best = np.full(g.shape, np.inf); best[s] = 0; prev = {}; h = [(0, s)]
    nb = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]
    while h:
        c, u = heapq.heappop(h)
        if u == t: break
        if c > best[u]: continue
        for di, dj in nb:
            v = (u[0] + di, u[1] + dj)
            if not (0 <= v[0] < H and 0 <= v[1] < Wd): continue
            run = cell * math.hypot(di, dj); slope = abs(g[v] - g[u]) / run
            if slope > 1.0: continue                       # > 45°: not walkable
            w = run * (1 + 12 * slope * slope)
            if c + w < best[v]: best[v] = c + w; prev[v] = u; heapq.heappush(h, (c + w, v))
    path = [t]
    while path[-1] != s: path.append(prev[path[-1]])
    pts = [unmerc(X0 + j + .5, Y0 + i + .5, z) for i, j in path[::-1]]
    pts[0], pts[-1] = a, b
    # smooth the pixel staircase (keep the ends)
    arr = np.array(pts)
    for _ in range(3):
        arr[1:-1] = (arr[:-2] + 2 * arr[1:-1] + arr[2:]) / 4
    return [tuple(p) for p in arr[::3]] + [b]

# ---------- build legs ----------
WP = {w['id']: w for w in cfg['waypoints']}
def ll(wid): return tuple(WP[wid]['lonlat'])
STEP = 20.0
legs = []
for day in cfg['days']:
    for i, leg in enumerate(day.get('legs', [])):
        a, b = ll(leg['from']), ll(leg['to'])
        if leg.get('source') == 'terrain':
            pts, srcs = terrain_trace(a, b), ['terrain']
        else:
            pts, srcs = trail(a, b)
            pts = [a] + pts + [b]
        pts = densify(pts, STEP)
        h = np.array([elev(*p) for p in pts])
        # 5-sample (≈100 m) running mean: the 30 m source heights are noisy on steep paths
        k = 5; hs = np.convolve(np.pad(h, k // 2, mode='edge'), np.ones(k) / k, mode='valid')
        hs[0], hs[-1] = h[0], h[-1]
        d = [0.0]
        for p, q in zip(pts, pts[1:]): d.append(d[-1] + dist(p, q))
        dh = np.diff(hs)
        legs.append(dict(day=day['day'], index=i, frm=leg['from'], to=leg['to'], mode=leg.get('mode', 'walk'),
                         source='terrain' if srcs == ['terrain'] else 'osm', osm=srcs if srcs != ['terrain'] else [],
                         pts=pts, h=hs, d=np.array(d), up=float(dh[dh > 0].sum()), down=float(-dh[dh < 0].sum())))

# ---------- visibility of named peaks ----------
# summit positions and heights come from the shared peak database where it has the peak (id or `db` id)
peaks = cfg['peaks']
dbp = os.path.join(root, 'assets', 'data', 'peaks.json')
if os.path.exists(dbp):
    raw = json.load(open(dbp)); db = {q['id']: q for q in (raw['peaks'] if isinstance(raw, dict) else raw)}
    for pk in peaks:
        q = db.get(pk.get('db', pk['id']))
        if q:
            pk['lonlat'] = [q['lon'], q['lat']]; pk['ele'] = q['height']; pk['source'] = 'assets/data/peaks.json'
VZ = 11
lons = [p['lonlat'][0] for p in peaks] + [w['lonlat'][0] for w in cfg['waypoints']]
lats = [p['lonlat'][1] for p in peaks] + [w['lonlat'][1] for w in cfg['waypoints']]
HOR = 60000   # skyline reach in metres
hl = [WP[h['at']]['lonlat'] for d in cfg['days'] for h in d.get('holds', [])]
vg, vX0, vY0 = grid(VZ, min(lons + [p[0] - .65 for p in hl]), min(lats + [p[1] - .56 for p in hl]),
                    max(lons + [p[0] + .65 for p in hl]), max(lats + [p[1] + .56 for p in hl]))
def vh(lon, lat):
    X, Y = merc(lon, lat, VZ); i, j = int(Y - vY0), int(X - vX0)
    return vg[i, j]
def look(eye, peak):
    """Is the summit above every ridge between eye and summit? Earth curve with standard refraction."""
    e = (eye[0], eye[1]); eh = eye[2] + 1.7
    D = dist(e, peak['lonlat']); n = max(2, int(D / 60))
    def ang(dd, hh): return math.atan2(hh - eh - dd * dd * (1 - 0.13) / (2 * R_EARTH), dd)
    target = ang(D, peak['ele']); block = -9.0
    for i in range(1, n):
        t = i / n; dd = D * t
        if dd < 150 or D - dd < 600: continue     # skip own spot and the peak's own shoulders
        block = max(block, ang(dd, vh(*lerp(e, peak['lonlat'], t))))
    return dict(id=peak['id'], azimuth=round(bearing(e, peak['lonlat']), 1), distance_km=round(D / 1000, 1),
                elevation_deg=round(math.degrees(target), 2), visible=bool(target > block + math.radians(0.05)),
                clearance_deg=round(math.degrees(target - block), 2))

def skyline(eye):
    """Horizon height (degrees above level) every 1° of azimuth, out to HOR metres."""
    eh = eye[2] + 1.7; kx = 1 / (111320 * math.cos(math.radians(eye[1]))); ky = 1 / 110574
    ds = np.concatenate([np.arange(100, 3000, 30), np.arange(3000, HOR, 90)])
    out = []
    for az in range(360):
        a = math.radians(az); lon = eye[0] + np.sin(a) * ds * kx; lat = eye[1] + np.cos(a) * ds * ky
        n = 2 ** VZ * 256; X = (lon + 180) / 360 * n; r = np.radians(lat)
        Y = (1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * n
        hh = vg[(Y - vY0).astype(int), (X - vX0).astype(int)]
        ang = np.arctan2(hh - eh - ds * ds * (1 - 0.13) / (2 * R_EARTH), ds)
        out.append(round(math.degrees(float(ang.max())), 2))
    return out

# ---------- acclimatisation (CDC Yellow Book / WMS guidance, paraphrased) ----------
def nights():
    out = []; prev = None
    for day in cfg['days']:
        s = day.get('sleep')
        if not s: continue
        alt = WP[s]['ele']; gain = None if prev is None else alt - prev
        out.append((day['day'], s, alt, gain)); prev = alt
    return out
def rate():
    res = {}; ns = nights()
    for k, (dn, s, alt, gain) in enumerate(ns):
        level, why = 'fine', []
        if k == 0 and alt >= 2750: level = 'caution'; why.append(f'first night at {alt} m, {alt - 2750} m over the 2,750 m line')
        if gain is not None and alt > 3000 and gain > 500:
            level = 'danger' if gain > 1000 else 'caution'
            why.append(f'sleeping {gain} m higher than the night before (guidance: no more than 500 m a night above 3,000 m)')
        if gain == 0 and k > 0: why.append('same bed as last night: a rest night for acclimatisation')
        nxt = ns[k + 1] if k + 1 < len(ns) else None
        credit = bool(level == 'caution' and nxt and nxt[3] == 0)
        if credit: why.append('the next night is at the same height, which gives the body time to adjust')
        res[dn] = dict(level=level, token='alert.' + level, sleep=s, sleep_m=alt, gain_m=gain, rest_credit=credit, notes=why)
    return res
acc = rate()

# ---------- outputs ----------
def r1(x): return round(float(x), 1)
feats = []
for L in legs:
    feats.append({'type': 'Feature', 'properties': {
        'day': L['day'], 'leg': L['index'], 'from': L['frm'], 'to': L['to'], 'mode': L['mode'], 'source': L['source'],
        'osm': L['osm'], 'distance_m': round(L['d'][-1]), 'ascent_m': round(L['up']), 'descent_m': round(L['down'])},
        'geometry': {'type': 'LineString', 'coordinates': [[round(p[0], 6), round(p[1], 6), round(float(h))] for p, h in zip(L['pts'], L['h'])]}})
route = {'type': 'FeatureCollection', 'attribution': cfg['attribution'], 'features': feats}

# altitude profile over walking distance (drives are left out, they would flatten the chart)
profile, km = [], 0.0
for L in legs:
    if L['mode'] != 'walk': continue
    for j in range(0, len(L['pts']), 3):
        profile.append([round(km + L['d'][j] / 1000, 3), round(float(L['h'][j])), L['day']])
    km += L['d'][-1] / 1000
    profile.append([round(km, 3), round(float(L['h'][-1])), L['day']])

days_out = []
for day in cfg['days']:
    ls = [L for L in legs if L['day'] == day['day']]
    walk = [L for L in ls if L['mode'] == 'walk']
    hi = max((float(L['h'].max()) for L in walk), default=None)
    holds = []
    for hd in day.get('holds', []):
        w = WP[hd['at']]; eye = (w['lonlat'][0], w['lonlat'][1], elev(*w['lonlat']))
        seen = []
        for p in peaks:
            if p['id'] == hd['at']: continue
            v = look(eye, p)
            if v['visible']:
                v['seen'] = 'clear' if v['clearance_deg'] >= 1 else 'edge'
            else:
                # a few steps away? (the hold is one point; trekkers walk around a camp or a pass)
                for a in range(0, 360, 45):
                    q = (eye[0] + 150 / 96000 * math.sin(math.radians(a)), eye[1] + 150 / 110574 * math.cos(math.radians(a)))
                    if look((q[0], q[1], elev(*q)), p)['visible']:
                        v['visible'] = True; v['seen'] = 'nearby'; break
            seen.append(v)
        holds.append(dict(hd, lonlat=w['lonlat'], ground_m=round(eye[2]), skyline=skyline(eye),
                          peaks=sorted([s for s in seen if s['visible']], key=lambda s: s['azimuth']),
                          hidden=[s['id'] for s in seen if not s['visible']]))
    days_out.append(dict({k: v for k, v in day.items() if k not in ('legs', 'holds')},
        walk_km=r1(sum(L['d'][-1] for L in walk) / 1000), drive_km=r1(sum(L['d'][-1] for L in ls if L['mode'] == 'drive') / 1000),
        ascent_m=round(sum(L['up'] for L in walk)), descent_m=round(sum(L['down'] for L in walk)),
        high_point_m=None if hi is None else round(hi),
        acclimatisation=acc.get(day['day']), holds=holds,
        legs=[dict(leg=L['index'], frm=L['frm'], to=L['to'], mode=L['mode'], source=L['source'], distance_m=round(L['d'][-1])) for L in ls]))

out = {k: v for k, v in cfg.items() if k not in ('days', 'peaks', 'waypoints', 'search')}
out['waypoints'] = [dict(w, dem_m=round(elev(*w['lonlat']))) for w in cfg['waypoints']]
out['peaks'] = peaks
out['days'] = days_out
out['profile'] = {'columns': ['km', 'm', 'day'], 'note': 'walking distance only; heights from Terrarium tiles, smoothed over ~100 m', 'points': profile}
out['totals'] = {'walk_km': r1(sum(L['d'][-1] for L in legs if L['mode'] == 'walk') / 1000),
                 'ascent_m': round(sum(L['up'] for L in legs if L['mode'] == 'walk')),
                 'high_point_m': max(p[1] for p in profile)}
json.dump(route, open(os.path.join(outdir, 'route.geojson'), 'w'), separators=(',', ':'))
json.dump(out, open(os.path.join(outdir, 'trek.json'), 'w'), indent=1, ensure_ascii=False)

# ---------- relief picture for the preview (Ink & Mist) ----------
W, S, E, N = cfg['preview']['bbox']; z = cfg['preview'].get('zoom', 14)
g, X0, Y0 = grid(z, W, S, E, N)
cell = 40075016.7 * math.cos(math.radians((S + N) / 2)) / (2 ** z * 256)
gy, gx = np.gradient(g, cell)
az, alt = math.radians(315), math.radians(40)
slope = np.arctan(np.hypot(gx, gy)); aspect = np.arctan2(-gx, gy)
shade = np.clip(np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect), 0, 1)
t = np.clip((g - 1500) / 3500, 0, 1)
paper = np.array([246, 243, 236.]); ink = np.array([62, 66, 78.]); snow = np.array([252, 251, 248.])
base = paper * (1 - t[..., None] * .25) + ink * (t[..., None] * .25)
base = np.where((g > 4200)[..., None], base * .4 + snow * .6, base)
img = base * (0.55 + 0.45 * shade[..., None])
# fine ink contours every 200 m
c = (np.floor(g / 200) != np.floor(np.roll(g, 1, 0) / 200)) | (np.floor(g / 200) != np.floor(np.roll(g, 1, 1) / 200))
img = np.where(c[..., None], img * .82, img)
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(os.path.join(outdir, 'relief.jpg'), quality=80, optimize=True, progressive=True)
meta = {'bbox_px': [X0, Y0], 'zoom': z, 'size': [g.shape[1], g.shape[0]], 'm_per_px': round(cell, 3)}

# ---------- height grids for the 3D fly-through (plain lon/lat grids, Terrarium colour code) ----------
def lonlat_grid(z, W, S, E, N, step_m):
    lat0 = (S + N) / 2
    nx = int((E - W) * 111320 * math.cos(math.radians(lat0)) / step_m) + 1
    ny = int((N - S) * 110574 / step_m) + 1
    g, gX0, gY0 = grid(z, W - .01, S - .01, E + .01, N + .01)
    lons = np.linspace(W, E, nx); lats = np.linspace(N, S, ny)
    n = 2 ** z * 256
    X = (lons + 180) / 360 * n - gX0 - .5
    r = np.radians(lats); Y = (1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * n - gY0 - .5
    x0 = np.clip(np.floor(X).astype(int), 0, g.shape[1] - 2); y0 = np.clip(np.floor(Y).astype(int), 0, g.shape[0] - 2)
    fx = (X - x0)[None, :]; fy = (Y - y0)[:, None]
    a = g[y0][:, x0]; b = g[y0][:, x0 + 1]; c = g[y0 + 1][:, x0]; d = g[y0 + 1][:, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
def save_res(hint, path, extra=None):
    """Heights as integer steps, stored as the residual of a plane predictor (left + up - up-left), zigzagged into
    16 bits: all high bytes, all low bytes, then `extra` (0..255) if given, deflated. The page unpacks it itself
    (unpackGrid in src/heights.js). It was a lossless WebP until 23 Dec 2026, but Safari adds noise when a page reads a
    picture back, and here one wrong residual shifts every height right of and below it."""
    import struct
    h = hint.astype(np.int64)
    p = np.zeros_like(h); p[1:, 1:] = h[1:, :-1] + h[:-1, 1:] - h[:-1, :-1]; p[0, 1:] = h[0, :-1]; p[1:, 0] = h[:-1, 0]
    r = h - p; z = np.where(r >= 0, 2 * r, -2 * r - 1)
    assert z.max() < 65536, 'residual too large'
    planes = [z >> 8, z & 255] + ([] if extra is None else [extra])
    with open(path, 'wb') as f:
        f.write(b'HGT2' + struct.pack('>HHB', h.shape[1], h.shape[0], len(planes)))
        f.write(zopfli.zlib.compress(b''.join(a.astype(np.uint8).tobytes() for a in planes), numiterations=5))
def save_heights(h, path, q=0):
    if q: h = np.round(h / q) * q              # coarse rings: quarter metres, so the blue byte takes 4 values and the PNG packs smaller
    v = np.clip(h + 32768, 0, 65535.99)
    rgb = np.stack([np.floor(v / 256), np.floor(v) % 256, np.floor((v % 1) * 256)], -1).astype(np.uint8)
    Image.fromarray(rgb).save(path, optimize=True)
def _slide(h, w, f):
    from numpy.lib.stride_tricks import sliding_window_view as sw
    p = np.pad(h, ((w // 2, w // 2), (0, 0)), mode='edge'); r = f(sw(p, w, axis=0), -1)
    p = np.pad(r, ((0, 0), (w // 2, w // 2)), mode='edge'); return f(sw(p, w, axis=1), -1)
def _blur(h, w):
    return _slide(h, w, np.mean)
def ridge_patches(L, near_bbox, path):
    """HD ridge patches: a fine grid kept only in blocks that hold ridge tops (within top_m of the highest
    point in a window_m square). Everything else stays 0, so the file packs small. The extra byte carries the
    height's quarter metres in its top 2 bits and a 0..63 blend weight s in its low 6 bits: the far ring sinks
    by s under a patch, and the patch eases from the far heights to its own over s 0.55..1 at its edges."""
    h = lonlat_grid(L['zoom'], *L['bbox'], L['step_m'])
    ny, nx = h.shape; B = L['block']
    win = int(L['window_m'] / L['step_m']) | 1
    ridge = h >= _slide(h, win, np.max) - L['top_m']
    bx, by = (nx - 1) // B, (ny - 1) // B
    W, S, E, N = L['bbox']; nW, nS, nE, nN = near_bbox
    sel = np.zeros((by, bx), bool)
    for j in range(by):
        for i in range(bx):
            if not ridge[j * B:(j + 1) * B + 1, i * B:(i + 1) * B + 1].any(): continue
            lo0 = W + (E - W) * i * B / (nx - 1); lo1 = W + (E - W) * (i + 1) * B / (nx - 1)
            la1 = N - (N - S) * j * B / (ny - 1); la0 = N - (N - S) * (j + 1) * B / (ny - 1)
            if lo1 > nW and lo0 < nE and la1 > nS and la0 < nN: continue     # the 25 m near grid already covers it
            sel[j, i] = True
    cells = np.zeros((ny, nx)); 
    for j, i in zip(*np.nonzero(sel)): cells[j * B:(j + 1) * B + 1, i * B:(i + 1) * B + 1] = 1
    s = np.clip(_blur(_slide(cells, 9, np.min), 9), 0, 1) * cells      # 0 at a patch edge, 1 about 9 cells in
    keep = _slide(cells, 5, np.max) > 0
    hm = np.where(keep, np.round(h), 0)                    # whole metres; blend weight 0..255 in the extra byte
    save_res(hm, path, np.round(s * 15) * 17)          # 16 levels are plenty and pack far smaller
    bits = np.packbits(sel.ravel().astype(np.uint8))
    import base64
    print('ridges', nx, ny, 'blocks', int(sel.sum()), 'of', sel.size, 'ridge cells %.2f' % ridge.mean(), file=sys.stderr)
    return {'bytes': os.path.getsize(path), 'unit': 1.0, 'bbox': L['bbox'], 'size': [nx, ny], 'block': B, 'blocks': [bx, by], 'sel': base64.b64encode(bits.tobytes()).decode()}
fly = cfg.get('flythrough')
flymeta = None
if fly:
    flymeta = {}
    for name in ('near', 'far'):
        L = fly[name]
        h = lonlat_grid(L['zoom'], *L['bbox'], L['step_m'])
        unit = .25 if name == 'near' else 1.0        # the near grid keeps quarter metres for its 25 m shading
        save_res(np.round(h / unit), os.path.join(outdir, f'heights-{name}.bin'))
        flymeta[name] = {'bbox': L['bbox'], 'size': [h.shape[1], h.shape[0]], 'min': round(float(h.min())), 'max': round(float(h.max()))}
        flymeta[name]['bytes'] = os.path.getsize(os.path.join(outdir, f'heights-{name}.bin')); flymeta[name]['unit'] = unit
    if 'ridges' in fly:
        flymeta['ridges'] = ridge_patches(fly['ridges'], fly['near']['bbox'], os.path.join(outdir, 'heights-ridges.bin'))

# page text that names the trek: the name, and one-line descriptions from the trek file (`search`)
def fill(tpl):
    return (tpl.replace('__NAME_UPPER__', cfg['name'].upper()).replace('__NAME__', cfg['name'])
               .replace('__HEIGHTS_NOTE__', 'Copernicus GLO-30 heights' if cfg.get('heights') == 'copernicus' else 'free Terrarium heights')
               .replace('__SEARCH_PREVIEW__', cfg['search']['preview']).replace('__SEARCH__', cfg['search']['flythrough']))

tpl = fill(open(os.path.join(here, 'preview.template.html')).read())
html = (tpl.replace('/*TREK*/null', json.dumps(out, ensure_ascii=False, separators=(',', ':')))
           .replace('/*ROUTE*/null', json.dumps(route, separators=(',', ':')))
           .replace('/*RELIEF*/null', json.dumps(meta)))
open(os.path.join(outdir, 'preview.html'), 'w').write(html)
if fly:
    tpl = fill(open(os.path.join(here, 'flythrough.template.html')).read())
    html = (tpl.replace('/*TREK*/null', json.dumps(out, ensure_ascii=False, separators=(',', ':')))
               .replace('/*ROUTE*/null', json.dumps(route, separators=(',', ':')))
               .replace('/*HEIGHTS*/null', json.dumps(flymeta))
               .replace('/*TOD*/null', json.dumps(json.load(open(os.path.join(root, 'design', 'tokens.json')))['color']['timeOfDay'])))
    open(os.path.join(outdir, 'flythrough.html'), 'w').write(html)
print('legs', len(legs), 'walk km', out['totals'], file=sys.stderr)
for d in days_out:
    print(d['day'], d['title'], d['walk_km'], 'km', '+%d' % d['ascent_m'], (d['acclimatisation'] or {}).get('level'),
          [(h['at'], [p['id'] for p in h['peaks']]) for h in d['holds']], file=sys.stderr)
