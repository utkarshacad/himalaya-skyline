"""Step 1a of the trek database: OpenStreetMap paths and places for the whole range, from Overture Maps (public S3).

    cd <work dir>; python3 <here>/download.py      about 2 million path pieces, a few minutes, 1 GB

The public Overpass servers refuse this machine. Overture carries the same OSM ways with their ids.
"""

import os

CA = os.path.expanduser('~/.ccr/ca-bundle.crt')
import os, sys, time
import pyarrow.dataset as ds, pyarrow.fs as pfs, pyarrow.compute as pc, pyarrow.parquet as pq, pyarrow as pa

kw = dict(anonymous=True, region='us-west-2', proxy_options=os.environ['HTTPS_PROXY'], tls_ca_file_path=CA)
fs = pfs.S3FileSystem(**kw)
F = lambda k: pc.field(('bbox', k))
W, S, E, N = 71.3, 26.4, 97.2, 37.0
box = (F('xmin') < E) & (F('xmax') > W) & (F('ymin') < N) & (F('ymax') > S)


def band():  # drop the plains: south edge of the hills, piecewise
    b = None
    for x0, x1, s in [
        (71.3, 73, 34.5),
        (73, 75, 33.3),
        (75, 77, 31.8),
        (77, 79, 30.2),
        (79, 80.5, 29.3),
        (80.5, 83, 28.4),
        (83, 86, 27.5),
        (86, 88.6, 26.7),
        (88.6, 97.2, 26.7),
    ]:
        c = (F('xmin') >= x0) & (F('xmin') < x1) & (F('ymax') > s)
        b = c if b is None else b | c
    return b


R = 'overturemaps-us-west-2/release/2026-12-16.0/'


def get(name, path, cols, extra=None):
    t = time.time()
    f = box & band()
    if extra is not None:
        f = f & extra
    d = ds.dataset(R + path, filesystem=fs, format='parquet')
    cols = [c for c in cols if c in d.schema.names]
    tb = d.to_table(filter=f, columns=cols)
    pq.write_table(tb, name + '.parquet')
    print(name, tb.num_rows, round(time.time() - t), 's', cols, flush=True)


C = pc.field
get(
    'land',
    'theme=base/type=land',
    ['id', 'geometry', 'names', 'class', 'subtype', 'elevation', 'sources', 'source_tags'],
    C('class').isin(['peak', 'saddle', 'volcano', 'ridge', 'glacier', 'valley', 'cliff']) | C('subtype').isin(['physical']),
)
get(
    'water',
    'theme=base/type=water',
    ['id', 'geometry', 'names', 'class', 'subtype', 'sources', 'source_tags'],
    C('names').is_valid() & ~C('subtype').isin(['river', 'stream', 'canal']),
)
get('division', 'theme=divisions/type=division', ['id', 'geometry', 'names', 'class', 'subtype', 'country', 'sources'])
get(
    'infra',
    'theme=base/type=infrastructure',
    ['id', 'geometry', 'names', 'class', 'subtype', 'sources', 'source_tags'],
    C('class').isin(['camp_site', 'bridge', 'viewpoint', 'information', 'camp_pitch', 'toll_booth']) | C('names').is_valid(),
)
get(
    'segments',
    'theme=transportation/type=segment',
    ['id', 'geometry', 'names', 'class', 'subclass', 'subtype', 'sources', 'connectors', 'routes', 'road_surface'],
    C('subtype') == 'road',
)
