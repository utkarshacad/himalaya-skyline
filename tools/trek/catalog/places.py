"""Step 1c: a list of every named place, peak, pass, lake and camp (gaz.json) from the downloaded files."""

import json

out = []
import pyarrow.parquet as pq, shapely

for f in ['land', 'water', 'division', 'infra']:
    T = pq.read_table(f + '.parquet')
    g = shapely.from_wkb(T['geometry'].to_numpy(zero_copy_only=False))
    p = shapely.centroid(g)
    N = T['names'].to_pylist()
    K = T['class'].to_pylist()
    S = T['subtype'].to_pylist()
    E = T['elevation'].to_pylist() if 'elevation' in T.column_names else [None] * len(N)
    R = T['sources'].to_pylist()
    for i, n in enumerate(N):
        if not n:
            continue
        alt = [n['primary']] + [v for k, v in (n.get('common') or [])] + [r['value'] for r in (n.get('rules') or [])]
        out.append(
            [
                sorted(set(a for a in alt if a)),
                f,
                K[i] or S[i],
                round(p[i].x, 5),
                round(p[i].y, 5),
                E[i],
                (R[i] or [{}])[0].get('record_id'),
            ]
        )
json.dump(out, open('gaz.json', 'w'), ensure_ascii=False)
print(len(out))
