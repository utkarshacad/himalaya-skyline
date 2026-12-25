"""Heights from Copernicus GLO-30 (public S3), downloaded one degree tile at a time into dem/."""

import os

CA = os.path.expanduser('~/.ccr/ca-bundle.crt')
import os, rasterio, numpy as np, math

os.environ['CURL_CA_BUNDLE'] = CA
os.makedirs('dem', exist_ok=True)
import urllib.request, ssl

ctx = ssl.create_default_context(cafile=CA)


def fetch(la, lo):
    f = f'dem/N{la:02d}E{lo:03d}.tif'
    if not os.path.exists(f):
        n = f'Copernicus_DSM_COG_10_N{la:02d}_00_E{lo:03d}_00_DEM'
        d = urllib.request.urlopen(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif', context=ctx).read()
        open(f + '.t', 'wb').write(d)
        os.rename(f + '.t', f)
    return f


C = {}


def tile(la, lo):
    if (la, lo) not in C:
        with rasterio.open(fetch(la, lo)) as r:
            C[la, lo] = (r.read(1), r.transform)
        if len(C) > 16:
            C.pop(next(iter(C)))
    return C[la, lo]


def ele(P):
    P = np.asarray(P, float)
    out = np.zeros(len(P))
    la = np.floor(P[:, 1]).astype(int)
    lo = np.floor(P[:, 0]).astype(int)
    for a, b in set(zip(la, lo)):
        m = (la == a) & (lo == b)
        A, t = tile(a, b)
        c, r = ~t * (P[m, 0], P[m, 1])
        c = np.clip(c - 0.5, 0, A.shape[1] - 1.001)
        r = np.clip(r - 0.5, 0, A.shape[0] - 1.001)
        i, j = r.astype(int), c.astype(int)
        u, v = r - i, c - j
        out[m] = A[i, j] * (1 - u) * (1 - v) + A[i + 1, j] * u * (1 - v) + A[i, j + 1] * (1 - u) * v + A[i + 1, j + 1] * u * v
    return out
