"""Step 1b: the hiking routes of OpenStreetMap (relations), which Overture leaves out.

    cd <work dir>; python3 <here>/relations.py     reads only the last part of the planet file, about 2 GB

Writes routes.json. A path that belongs to a signed route is preferred by route.py.
"""

import os

CA = os.path.expanduser('~/.ccr/ca-bundle.crt')
import time, json, osmium, duckdb
import struct, zlib, urllib.request, ssl, os, re, concurrent.futures as cf

U = 'https://osm-planet-us-west-2.s3.us-west-2.amazonaws.com/planet/pbf/2026/planet-261214.osm.pbf'
ctx = ssl.create_default_context(cafile=CA)


def rng(a, b):
    for k in range(5):
        try:
            return urllib.request.urlopen(urllib.request.Request(U, headers={'Range': f'bytes={a}-{b-1}'}), context=ctx, timeout=120).read()
        except Exception as e:
            err = e
    raise err


def size():
    return int(urllib.request.urlopen(urllib.request.Request(U, method='HEAD'), context=ctx).headers['Content-Length'])


def sync(off, n=40 << 20):
    """first blob header at/after off -> (file offset of blob start)"""
    d = rng(off, off + n)
    for m in re.finditer(b'\x0a\x07OSMData', d):
        i = m.start() - 4
        if i >= 0:
            L = struct.unpack('>I', d[i : i + 4])[0]
            if 9 < L < 64:
                return off + i, d[i:]
    raise Exception('nosync')


def varint(b, i):
    r = s = 0
    while 1:
        c = b[i]
        i += 1
        r |= (c & 127) << s
        s += 7
        if c < 128:
            return r, i


def fields(b):
    i = 0
    while i < len(b):
        k, i = varint(b, i)
        t = k & 7
        if t == 0:
            v, i = varint(b, i)
        elif t == 2:
            n, i = varint(b, i)
            v = b[i : i + n]
            i += n
        elif t == 5:
            v = b[i : i + 4]
            i += 4
        elif t == 1:
            v = b[i : i + 8]
            i += 8
        yield k >> 3, v


def head(d, i=0):
    L = struct.unpack('>I', d[i : i + 4])[0]
    ds = 0
    for f, v in fields(d[i + 4 : i + 4 + L]):
        if f == 3:
            ds = v
    return 4 + L, ds


def first(d):
    """(kind, first id) of the blob starting d"""
    h, n = head(d)
    blob = d[h : h + n]
    raw = None
    for f, v in fields(blob):
        if f == 1:
            raw = v
        if f == 3:
            raw = zlib.decompress(v)
    for f, v in fields(raw):
        if f == 2:
            for g, w in fields(v):
                if g in (1, 2):
                    return 'n', 0
                if g in (3, 4):
                    for a, b in fields(w):
                        if a == 1:
                            return ('w' if g == 3 else 'r'), b


S = size()
print(S / 1e9)
lo, hi = 0, S  # first relation block
t = time.time()
while hi - lo > 8 << 20:
    m = (lo + hi) // 2
    try:
        o, d = sync(m, 24 << 20)
        k = first(d)[0]
    except Exception as e:
        k = 'r'
    if k == 'r':
        hi = m
    else:
        lo = m
o, d = sync(lo)
print('relations from', o, (S - o) / 1e9, 'GB', time.time() - t, flush=True)
h, n = head(rng(0, 1 << 20))
hd = rng(0, h + n)
C = 32 << 20
parts = [(a, min(a + C, S)) for a in range(o, S, C)]
with open('rel.pbf', 'wb') as f, cf.ThreadPoolExecutor(12) as ex:
    f.write(hd)
    for p in ex.map(lambda p: rng(*p), parts):
        f.write(p)
print('done', time.time() - t)
c = duckdb.connect()
ids = {
    int(r[0])
    for r in c.sql(
        "select distinct split_part(substr(sources[1].record_id,2),'@',1) from 'segments.parquet' where class in ('path','footway','track','steps','unclassified','bridleway','service','residential','tertiary','unknown')"
    ).fetchall()
    if r[0]
}
print(len(ids))
out = []
byid = {}
for r in osmium.FileProcessor('rel.pbf', osmium.osm.RELATION):
    t = r.tags
    if t.get('route') in ('hiking', 'foot', 'walking', 'trekking') or (t.get('type') in ('superroute', 'network') and t.get('route')):
        m = [(x.type, x.ref, x.role) for x in r.members]
        byid[r.id] = (dict(t), m)
        w = [x[1] for x in m if x[0] == 'w']
        k = sum(x in ids for x in w)
        if k:
            out.append({'id': r.id, 'tags': dict(t), 'ways': w, 'in': k})
keep = {o['id'] for o in out}
for i, (t, m) in byid.items():
    s = [x[1] for x in m if x[0] == 'r']
    if any(x in keep for x in s):
        out.append({'id': i, 'tags': t, 'ways': [], 'subs': s, 'in': 0})
json.dump(out, open('routes.json', 'w'), ensure_ascii=False)
print(len(out))
for o in sorted(out, key=lambda o: o['tags'].get('name', '')):
    print(
        o['id'],
        o['in'],
        o['tags'].get('name:en') or o['tags'].get('name'),
        '|',
        o['tags'].get('from', ''),
        '>',
        o['tags'].get('to', ''),
        o['tags'].get('distance', ''),
        o['tags'].get('sac_scale', ''),
        'S%d' % len(o.get('subs', [])) if 'subs' in o else '',
    )
