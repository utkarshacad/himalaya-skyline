#!/usr/bin/env python3
"""Paint the view from the cabin window: Everest at dawn, from the real heights, as one still picture.

    pip install numpy numba scipy pillow
    python3 tools/window/bake.py --cache /tmp/wb            # writes assets/landing/everest*.webp
    python3 tools/window/bake.py --cache /tmp/wb --preview  # one PNG, less smooth, in the cache folder

The app shows this picture in the cabin window and then lays it back over the same ground (src/descent.js), so the
camera here and in src/descent.js must stay the same. All the slow work (shadows that reach across
valleys, sky light, snow, haze) happens here, once, and costs the visitor's phone nothing.
Heights: Terrarium tiles (AWS Open Data), the same source as the map.
"""
import argparse, concurrent.futures as cf, io, math, os, urllib.request
import numpy as np
from numba import njit, prange
from PIL import Image
from scipy.ndimage import gaussian_filter

EYE = (86.48546, 27.76489, 8062.6)            # lon, lat, metres
BEARING, PITCH = 62.0, -4.0                    # degrees
HALF_W, HALF_H = 23.0, 21.5                    # degrees each side of the middle
WIDTH, SMALL = 1840, .75                       # the picture's width in pixels; phones get it at three quarters
MIDDLE = (86.78, 27.9); ABOVE_N, ABOVE_HALF, ABOVE_CORE = 1280, 520e3, 13e3; RELIEF_N = 288   # the picture from above: its middle, pixels, half width and dense core in metres; points across its relief
DEPTH_H = 214; CLOUD = (4700., 1500.)           # rows in the distance picture; cloud sea level and thickness, metres
CURVE = 6.8e-8                                 # metres of drop per square metre of distance: earth's curve less refraction

R = 6378137.0
KM = 2 * math.pi * R * math.cos(math.radians(27.9))          # mercator unit to metres near Everest
def tx(lon): return (lon + 180) / 360
def ty(lat): return (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2

SUN_AZ, SUN_EL = 150.0, 15.0
def vec(az, el):
    a, e = math.radians(az), math.radians(el)
    return np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)])   # x east, y south, z up
SUN = vec(SUN_AZ, SUN_EL)

def tile(cache, z, x, y):
    f = os.path.join(cache, f'{z}_{x}_{y}.png')
    if not os.path.exists(f):
        for k in range(4):
            try:
                b = urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', timeout=30).read()
                open(f, 'wb').write(b); break
            except Exception:
                if k == 3: raise
    p = np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
    return p[..., 0] * 256 + p[..., 1] + p[..., 2] / 256 - 32768

def layer(cache, z, w, s, e, n):
    N = 1 << z; x0, x1, y0, y1 = int(tx(w) * N), int(tx(e) * N), int(ty(n) * N), int(ty(s) * N)
    k = [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    with cf.ThreadPoolExecutor(16) as ex: r = list(ex.map(lambda a: tile(cache, z, *a), k))
    m = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
    for (x, y), t in zip(k, r): m[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = t
    return np.maximum(m, 0), np.array([(x0 / N - tx(EYE[0])) * KM, (y0 / N - ty(EYE[1])) * KM, KM / N / 256])   # metres from the eye

# ---- detail the 30 m survey can't hold: gullies and ribs, noise smeared along the fall line ----
@njit(parallel=True, fastmath=True, cache=True)
def smear(gx, gy, n, L, out):
    H, W = n.shape
    for j in prange(H):
        for i in range(W):
            a = 0.; w = 0.
            for sg in (-1, 1):
                x = float(i); y = float(j)
                for k in range(L):
                    ii = min(max(int(x), 0), W - 1); jj = min(max(int(y), 0), H - 1)
                    g = math.hypot(gx[jj, ii], gy[jj, ii]) + 1e-6; q = 1 - k / L
                    a += n[jj, ii] * q; w += q; x += sg * gx[jj, ii] / g; y += sg * gy[jj, ii] / g
            out[j, i] = a / w
def streak(m, cell, L, seed, s):
    gy, gx = np.gradient(gaussian_filter(m, 2.2), cell)
    n = gaussian_filter(np.random.default_rng(seed).normal(size=m.shape).astype(np.float32), s); o = np.zeros_like(m)
    smear(gx.astype(np.float32), gy.astype(np.float32), n, L, o); return o / o.std(), np.hypot(gx, gy)

@njit(parallel=True, fastmath=True, cache=True)
def sunlight(m, cell, sx, sy, sz, out):       # 0..1, soft at the edge (the sun is a disc)
    H, W = m.shape; r = math.hypot(sx, sy); top = m.max()
    for j in prange(H):
        for i in range(W):
            sh = 1.; t = 1.5
            while True:
                x = i + sx / r * t; y = j + sy / r * t; z = m[j, i] + t * cell * sz / r
                if x < 0 or y < 0 or x >= W - 1 or y >= H - 1 or z > top: break
                sh = min(sh, .5 + (z - m[int(y), int(x)]) / (t * cell * .035 + 6)); t = t * 1.045 + .5
                if sh <= 0: sh = 0.; break
            out[j, i] = sh
@njit(parallel=True, fastmath=True, cache=True)
def skylight(m, cell, out):                    # how much open sky each point sees
    H, W = m.shape
    for j in prange(H):
        for i in range(W):
            s = 0.
            for a in range(12):
                dx = math.cos(a * math.pi / 6 + .2); dy = math.sin(a * math.pi / 6 + .2); t = 1.5; hi = 0.
                for k in range(16):
                    x = i + dx * t; y = j + dy * t
                    if x < 0 or y < 0 or x >= W - 1 or y >= H - 1: break
                    hi = max(hi, (m[int(y), int(x)] - m[j, i]) / (t * cell)); t = t * 1.42 + .5
                s += 1 - hi / math.sqrt(1 + hi * hi)
            out[j, i] = s / 12

class L: pass
def prepare(cache, name, z, box, detail):
    f = os.path.join(cache, name + '.npz')
    if os.path.exists(f):
        a = np.load(f); q = L(); q.m, q.sun, q.sky, q.snow, q.tone, q.o = (a[k] for k in ('m', 'sun', 'sky', 'snow', 'tone', 'o')); return q
    m, o = layer(cache, z, *box); cell = o[2]; m = gaussian_filter(m, 1.3 if detail else .6); fine = np.zeros_like(m)
    for ln, sd, s, am in detail:
        r, sl = streak(m, cell, ln, sd, s); d = -np.abs(r) * .8 + r * .5 if ln > 20 else r
        fine += d * am * np.clip((sl - .25) * 1.5, 0, 1.3)
    m = (m + fine).astype(np.float32)
    q = L(); q.m = m; q.o = o; q.sun = np.zeros_like(m); q.sky = np.zeros_like(m)
    sunlight(m, cell, *SUN, q.sun); skylight(m, cell, q.sky)
    gy, gx = np.gradient(m, cell); sl = np.hypot(gx, gy); n1, base = streak(m, cell, 13 if detail else 6, 91, 1.2); n2, _ = streak(m, cell, 5, 92, .8)
    hollow = np.clip((gaussian_filter(m, 5) - m) / (cell * 2.2), -1, 1)                       # snow lies in hollows, wind strips ribs
    hold = (1.16 if detail else .98) + .38 * hollow + .17 * n1 + .10 * n2 - (.55 * base + .45 * sl) - .16 * np.clip(-gx * SUN[0] - gy * SUN[1], -1, 1)
    line = 5250 + 260 * n1 - 420 * hollow
    q.snow = (np.clip(hold / .26 + .5, 0, 1) * np.clip((m - line) / 500, 0, 1)).astype(np.float32)
    # rock: beds of the Everest series seen side-on, dipping gently north, with the pale Yellow Band under the summit
    H, W = m.shape; yy = (np.arange(H) * cell + o[1])[:, None]; bed = m - yy * -.16 + 45 * gaussian_filter(np.random.default_rng(7).normal(size=m.shape).astype(np.float32), 14) * 14
    tone = .5 + .16 * np.sin(bed / 41.) + .13 * np.sin(bed / 97. + 1) + .10 * np.sin(bed / 17.) + .12 * n2
    q.tone = tone.astype(np.float32)
    np.savez(f, m=q.m, sun=q.sun, sky=q.sky, snow=q.snow, tone=q.tone, o=q.o); return q

@njit(fastmath=True, inline='always')
def bil(m, u, v):
    i = int(u); j = int(v); a = u - i; b = v - j
    return (m[j, i] * (1 - a) + m[j, i + 1] * a) * (1 - b) + (m[j + 1, i] * (1 - a) + m[j + 1, i + 1] * a) * b
@njit(fastmath=True, inline='always')
def cub(m, u, v):                              # smooth heights: no facets between samples
    i = int(u); j = int(v); a = u - i; b = v - j
    if i < 1 or j < 1 or i > m.shape[1] - 3 or j > m.shape[0] - 3: return bil(m, min(max(u, 0.), m.shape[1] - 1.01), min(max(v, 0.), m.shape[0] - 1.01))
    s = 0.
    for q in range(-1, 3):
        d = abs(b - q); wy = (1.5 * d - 2.5) * d * d + 1 if d < 1 else ((-.5 * d + 2.5) * d - 4) * d + 2
        d0 = 1 + a; d3 = 2 - a; d2 = 1 - a
        r = m[j + q, i - 1] * (((-.5 * d0 + 2.5) * d0 - 4) * d0 + 2) + m[j + q, i] * ((1.5 * a - 2.5) * a * a + 1) + m[j + q, i + 1] * ((1.5 * d2 - 2.5) * d2 * d2 + 1) + m[j + q, i + 2] * (((-.5 * d3 + 2.5) * d3 - 4) * d3 + 2)
        s += r * wy
    return s
@njit(fastmath=True, inline='always')
def inn(u, v, W, H, p): return max(0., min(1., min(min(u, W - 2. - u), min(v, H - 2. - v)) / p))
@njit(fastmath=True, inline='always')
def ground(x, y, A, a, B, b):
    h = cub(A, min(max((x - a[0]) / a[2], 0.), A.shape[1] - 1.01), min(max((y - a[1]) / a[2], 0.), A.shape[0] - 1.01))
    u = (x - b[0]) / b[2]; v = (y - b[1]) / b[2]; e = inn(u, v, B.shape[1], B.shape[0], 60.)
    return h + (cub(B, u, v) - h) * e if e > 0 else h
@njit(fastmath=True, inline='always')
def ns(NZ, x, y): return bil(NZ, x % 511., y % 511.)
@njit(fastmath=True, inline='always')
def cloud(NZ, x, y, d, lvl, amp):              # top of the cloud sea, metres
    fp = d * .00025                            # finer billows only where a pixel can show them
    q = ns(NZ, x * .0011 + 40, y * .0016 + 11) * .46 + ns(NZ, x * .0062 + 200, y * .0075) * .30
    q += ns(NZ, x * .021, y * .024 + 77) * .25 * max(0., 1 - fp / 160) + ns(NZ, x * .066 + 31, y * .07) * .105 * max(0., 1 - fp / 60) + ns(NZ, x * .19, y * .2) * .036 * max(0., 1 - fp / 22)
    return lvl + amp * (q - .5)

@njit(fastmath=True, inline='always')
def surface(x, y, h, c, hd, fp, A, As, Ak, An, At, a, B, Bs, Bk, Bn, Bt, b, NZ, NM, sun, lvl, amp):   # linear light leaving the ground or the cloud over it
    u = min(max((x - a[0]) / a[2], 0.), A.shape[1] - 1.01); v = min(max((y - a[1]) / a[2], 0.), A.shape[0] - 1.01)
    sh = bil(As, u, v); sk = bil(Ak, u, v); sn = bil(An, u, v); tn = bil(At, u, v); u2 = (x - b[0]) / b[2]; v2 = (y - b[1]) / b[2]
    e = inn(u2, v2, B.shape[1], B.shape[0], 60.)
    if e > 0: sh += (bil(Bs, u2, v2) - sh) * e; sk += (bil(Bk, u2, v2) - sk) * e; sn += (bil(Bn, u2, v2) - sn) * e; tn += (bil(Bt, u2, v2) - tn) * e
    q = max(18., fp * .8); nx = (ground(x - q, y, A, a, B, b) - ground(x + q, y, A, a, B, b)) / (2 * q); ny = (ground(x, y - q, A, a, B, b) - ground(x, y + q, A, a, B, b)) / (2 * q)
    r = 1 / math.sqrt(nx * nx + ny * ny + 1); nl = max(0., (nx * sun[0] + ny * sun[1] + sun[2]) * r)
    # crags finer than the height grid: break up the rock and the edges of the snow, in steps a pixel can show
    m1 = ns(NZ, (x + h * .7) * .55, (y - h * .7) * .55 + h * .9) - NM; m2 = ns(NZ, (x - h * .5) * 1.9 + 60, (y + h * .5) * 1.9 + h * 2.4) - NM
    g = m1 * max(0., 1 - fp / 60) + .8 * m2 * max(0., 1 - fp / 22); steep = 1 - r
    nl = max(0., nl * (1 + 1.5 * g * min(1., steep * 2.2))); sk = max(0., min(1., sk * (1 + .9 * g * min(1., steep * 2.2))))
    sn = max(0., min(1., (sn - .47 + g * 1.7) * 1.9 + .5)); tn += g * .9
    dl = nl * sh; up = .55 + .45 * r
    yb = math.exp(-((h - 8350.) / 120.) ** 2)
    tn = max(-.3, tn); r0 = .092 + .092 * tn + .10 * yb; r1 = .085 + .080 * tn + .078 * yb; r2 = .083 + .070 * tn + .040 * yb
    low = max(0., min(1., (4900. - h) / 900.)); r0 += (.05 - r0) * low * .6; r1 += (.062 - r1) * low * .6; r2 += (.05 - r2) * low * .6
    a0 = r0 + (.86 - r0) * sn; a1 = r1 + (.875 - r1) * sn; a2 = r2 + (.90 - r2) * sn
    wrap = dl * (1 - .15 * sn) + .15 * sn * sh * min(1., nl * 3)
    glow = .10 * (1 - sk) * (.4 + sh)                                          # light thrown back by the slopes and cloud around
    l0 = 1.95 * wrap + .235 * sk * up + glow; l1 = 1.40 * wrap + .325 * sk * up + glow * .85; l2 = .92 * wrap + .52 * sk * up + glow * .8
    c0 = a0 * l0; c1 = a1 * l1; c2 = a2 * l2
    cv = max(0., min(1., (c - h) / (150. + 60. * ns(NZ, x * .002, y * .002)) + .15)); cv = cv * cv * (3 - 2 * cv)
    if cv > 0:
        q = max(30., fp * 1.2); nx = (cloud(NZ, x - q, y, hd, lvl, amp) - cloud(NZ, x + q, y, hd, lvl, amp)) / (2 * q); ny = (cloud(NZ, x, y - q, hd, lvl, amp) - cloud(NZ, x, y + q, hd, lvl, amp)) / (2 * q)
        r = 1 / math.sqrt(nx * nx + ny * ny + 1); nl = (nx * sun[0] + ny * sun[1] + sun[2]) * r
        sh2 = 1 - .65 * (1 - sh) * max(0., min(1., (h - c + 900.) / 900.)); nl = max(0., min(1., .28 + .95 * nl)) * sh2; dp = max(0., min(1., .5 + (c - lvl) / amp * 1.6))
        k0 = .27 + .15 * dp + .72 * nl; k1 = .345 + .15 * dp + .47 * nl; k2 = .52 + .12 * dp + .20 * nl
        c0 += (k0 - c0) * cv; c1 += (k1 - c1) * cv; c2 += (k2 - c2) * cv
    return c0, c1, c2

@njit(fastmath=True, inline='always')
def bank(NZ, x, y, lvl):                           # from above, cloud lies deeper around the plane: the camera backs over it, too near for this picture's detail
    b = math.radians(BEARING); ahead = x * math.sin(b) - y * math.cos(b); aside = abs(x * math.cos(b) + y * math.sin(b))
    side = max((aside - max(3000., ahead * .36)) / 15000., (4000. - ahead) / 15000.)       # but not over what the window looks at
    side += .5 * (ns(NZ, x * .009 + 70, y * .009) - .75); side = max(0., min(1., side)); side = side * side * (3 - 2 * side)
    return lvl + 2500 * side * math.exp(-((x + 9000.) ** 2 + (y - 7000.) ** 2) / 34000. ** 2)
# the same ground and cloud seen from straight above, stretched so the pixels crowd around Everest (see "above" in src/descent.js)
@njit(parallel=True, fastmath=True, cache=True)
def paint_above(N, half, core, mx, my, A, As, Ak, An, At, a, B, Bs, Bk, Bn, Bt, b, NZ, NM, sun, lvl, amp, out, top):
    k = math.asinh(half / core)
    for j in prange(N):
        for i in range(N):
            qx = ((i + .5) / N * 2 - 1) * k; qy = ((j + .5) / N * 2 - 1) * k
            x = mx + core * math.sinh(qx); y = my + core * math.sinh(qy); fp = core * k * 2 / N * math.cosh(max(abs(qx), abs(qy)))
            d = max(9000., fp * 2200); h = ground(x, y, A, a, B, b); top[j, i] = max(h, cloud(NZ, x, y, d, bank(NZ, x, y, lvl), amp)); s0 = 0.; s1 = 0.; s2 = 0.
            for q in range(16):                    # an even square of samples, as wide as the pixel's longer side, or the stretched pixels turn into streaks
                u = x + ((q % 4) - 1.5) * .25 * fp; v = y + ((q // 4) - 1.5) * .25 * fp; h = ground(u, v, A, a, B, b); c = cloud(NZ, u, v, d, bank(NZ, u, v, lvl), amp)
                c0, c1, c2 = surface(u, v, h, c, d, fp, A, As, Ak, An, At, a, B, Bs, Bk, Bn, Bt, b, NZ, NM, sun, bank(NZ, u, v, lvl), amp); s0 += c0; s1 += c1; s2 += c2
            out[j, i, 0] = s0 / 16; out[j, i, 1] = s1 / 16; out[j, i, 2] = s2 / 16

@njit(parallel=True, fastmath=True, cache=True)
def paint(W, H, f, cx, cy, F, Rt, U, ez, NM, A, As, Ak, An, At, a, B, Bs, Bk, Bn, Bt, b, NZ, sun, lvl, amp, out, dep):
    for j in prange(H):
        for i in range(W):
            px = (i + .5 - cx) / f; py = (cy - j - .5) / f
            dx = F[0] + Rt[0] * px + U[0] * py; dy = F[1] + Rt[1] * px + U[1] * py; dz = F[2] + U[2] * py
            n = math.sqrt(dx * dx + dy * dy + dz * dz); dx /= n; dy /= n; dz /= n; hr = math.sqrt(dx * dx + dy * dy)
            toward = max(0., (dx * sun[0] + dy * sun[1]) / hr / math.hypot(sun[0], sun[1]))  # 0 across the light, 1 into it
            el = dz + .02; k = max(0., min(1., el / .42)); k = 1 - (1 - k) ** 2.1; w = math.exp(-max(0., el) / .075)
            # sky, linear light: pale blue overhead, a cool band, peach at the horizon
            s0 = .30 + .24 * (1 - k) + .38 * w * (.75 + .5 * toward); s1 = .46 + .21 * (1 - k) + .053 * w; s2 = .74 + .07 * (1 - k) - .17 * w
            g0 = .53 + .20 * toward; g1 = .565 + .07 * toward; g2 = .68 - .08 * toward      # the haze that distance adds
            t = 200.; hit = 0; h = 0.; c = 0.; lt = t
            for s in range(1400):
                hd = t * hr; x = dx * t; y = dy * t; z = ez + dz * t + hd * hd * CURVE
                if t > 330000 or (z > 9000 and dz > -.0005): break
                h = ground(x, y, A, a, B, b); c = cloud(NZ, x, y, hd, lvl, amp) if z < lvl + amp else -1e9
                d = z - max(h, c); fp = t / f
                if d < fp * .3:
                    lo = lt; hi = t                                                    # settle on the surface
                    for q in range(6):
                        t = (lo + hi) * .5; hd = t * hr; z = ez + dz * t + hd * hd * CURVE
                        c = cloud(NZ, dx * t, dy * t, hd, lvl, amp)
                        if z < max(ground(dx * t, dy * t, A, a, B, b), c): hi = t
                        else: lo = t
                    hit = 1; break
                lt = t; t += max(d * .34, fp * .8)
            if not hit: dep[j, i] = 330000.; out[j, i, 0] = s0; out[j, i, 1] = s1; out[j, i, 2] = s2; continue
            dep[j, i] = t; x = dx * t; y = dy * t; fp = t / f; hd = t * hr
            h = ground(x, y, A, a, B, b); c = cloud(NZ, x, y, hd, lvl, amp)
            c0, c1, c2 = surface(x, y, h, c, hd, fp, A, As, Ak, An, At, a, B, Bs, Bk, Bn, Bt, b, NZ, NM, sun, lvl, amp)
            z = max(h, c); thin = math.exp(-max(0., (z + ez) * .5 - 3000.) / 5200.)    # high air is clear
            fz = 1 - math.exp(-(t / 118000.) ** 1.25 * thin * 2.1)
            hz = math.exp(-max(0., -dz + .03) / .05) * min(1., t / 200000.)            # far off, the haze takes the horizon's peach
            g0 += (s0 - g0) * hz; g1 += (s1 - g1) * hz; g2 += (s2 - g2) * hz
            out[j, i, 0] = c0 + (g0 - c0) * fz * .90; out[j, i, 1] = c1 + (g1 - c1) * fz; out[j, i, 2] = c2 + (g2 - c2) * min(1., fz * 1.10)

def noise(n=512):
    r = np.random.default_rng(12); a = np.zeros((n, n))
    for s, w in ((26, 1), (12, .5), (5.5, .24), (2.4, .11)):
        q = gaussian_filter(r.normal(size=(n, n)), s, mode='wrap'); q /= q.std(); a += q * w
    a = a - a.min(); a /= a.max(); a = 1 - np.abs(a * 2 - 1) ** 1.2 * .5 - (1 - a) * .5; a = (a - a.min()) / (a.max() - a.min()); a[-1] = a[0]; a[:, -1] = a[:, 0]
    return a.astype(np.float32)

def grade(x):                                  # linear light to screen: a soft shoulder keeps lit snow from clipping
    x = np.clip(x, 0, None) * 1.06; x = x * (1 + x / 3.2) / (1 + x * .72); return np.clip(x, 0, 1) ** (1 / 2.1)

def screen(x):
    im = grade(x); return Image.fromarray((im * 255 + np.random.default_rng(1).random(im.shape)).clip(0, 255).astype(np.uint8))
def pack(v):                                   # 16-bit numbers, high byte in red, low in green
    e = np.clip(v, 0, 65535).astype(np.uint16); return Image.fromarray(np.dstack([e >> 8, e & 255, 0 * e]).astype(np.uint8))
def save(im, d, n, q):
    f = os.path.join(d, n + '.webp'); im.save(f, method=6, **(dict(quality=q, use_sharp_yuv=True) if q else dict(lossless=True, quality=100, exact=True))); print(f, im.size, os.path.getsize(f) // 1024, 'KB')

def main():
    p = argparse.ArgumentParser(); p.add_argument('--cache', required=True); p.add_argument('--preview', action='store_true'); p.add_argument('--only', choices=['above']); p.add_argument('--out', default='assets/landing'); a = p.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    far = prepare(a.cache, 'far', 11, (85.3, 26.9, 89.6, 29.6), ()); nz = noise(); nm = float(nz.mean())
    lay = lambda q: (q.m, q.sun, q.sky, q.snow, q.tone, q.o)
    if not a.only or a.only == 'above':
        wide = prepare(a.cache, 'wide', 8, (80.0, 22.0, 94.0, 33.0), ()); out = np.empty((ABOVE_N, ABOVE_N, 3), np.float32); top = np.empty((ABOVE_N, ABOVE_N), np.float32)
        mx, my = (tx(MIDDLE[0]) - tx(EYE[0])) * KM, (ty(MIDDLE[1]) - ty(EYE[1])) * KM
        paint_above(ABOVE_N, ABOVE_HALF, ABOVE_CORE, mx, my, *lay(wide), *lay(far), nz, nm, SUN, *CLOUD, out, top)
        save(screen(out), a.out, 'everest-above', 55)
        v = np.linspace(0, ABOVE_N - 1, RELIEF_N).round().astype(int); save(pack(top[np.ix_(v, v)] / 4), a.out, 'everest-above-relief', None)   # in steps of 4 m
        if a.only: return
    near = prepare(a.cache, 'near', 13, (86.5, 27.62, 87.16, 28.2), ((24, 3, 1.7, 15.), (10, 4, 1., 9.), (4, 5, .8, 5.)))
    f = WIDTH / 2 / math.tan(math.radians(HALF_W)); W = WIDTH; H = 2 * round(f * math.tan(math.radians(HALF_H)))
    ss = 1 if a.preview else 2; w, h, f2 = W * ss, H * ss, f * ss
    b, q = math.radians(BEARING), math.radians(PITCH)
    F = np.array([math.sin(b) * math.cos(q), -math.cos(b) * math.cos(q), math.sin(q)]); Rt = np.array([math.cos(b), math.sin(b), 0.]); U = np.array([-math.sin(b) * math.sin(q), math.cos(b) * math.sin(q), math.cos(q)])
    out = np.empty((h, w, 3), np.float32); dep = np.empty((h, w), np.float32)
    paint(w, h, f2, w / 2, h / 2, F, Rt, U, EYE[2], nm, *lay(far), *lay(near), nz, SUN, *CLOUD, out, dep)
    if a.preview: screen(out).save(os.path.join(a.cache, 'preview.png')); return
    im = screen(out.reshape(H, 2, W, 2, 3).mean((1, 3)))
    save(im, a.out, 'everest', 74); save(im.resize((round(W * SMALL), round(H * SMALL)), Image.LANCZOS), a.out, 'everest-small', 74)
    # how far away each part is, for laying the picture back over the ground: 2000 m / distance
    v = np.linspace(0, h - 1, DEPTH_H).round().astype(int); u = np.linspace(0, w - 1, round(DEPTH_H * W / H)).round().astype(int)
    save(pack(2000 / dep[np.ix_(v, u)] * 65535), a.out, 'everest-depth', None)
if __name__ == '__main__': main()
