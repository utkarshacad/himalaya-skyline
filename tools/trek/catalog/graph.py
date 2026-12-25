"""Step 1d: turn the path pieces into a network that can be walked (graph.npz)."""

import pyarrow.parquet as pq, numpy as np, shapely, pickle, time

t = time.time()
T = pq.read_table('segments.parquet', columns=['geometry', 'names', 'class', 'sources', 'connectors'])
cls = T['class'].to_pylist()
W = {
    'path': 1,
    'footway': 1,
    'steps': 1,
    'bridleway': 1,
    'pedestrian': 1,
    'track': 1.1,
    'unknown': 1.3,
    'cycleway': 1.2,
    'unclassified': 1.35,
    'residential': 1.4,
    'living_street': 1.4,
    'service': 1.4,
    'tertiary': 1.7,
    'secondary': 2,
    'primary': 2.2,
    'trunk': 2.5,
    'motorway': 9,
}
g = shapely.from_wkb(T['geometry'].to_numpy(zero_copy_only=False))
con = T['connectors'].to_pylist()
src = T['sources'].to_pylist()
nm = T['names'].to_pylist()
xy, idx = shapely.get_coordinates(g, return_index=True)
st = np.searchsorted(idx, np.arange(len(g) + 1))
nid = {}
NX = []
A = []
B = []
S0 = []
S1 = []
SEG = []
CL = []
cn = sorted(W)
ci = {c: i for i, c in enumerate(cn)}
KX = 100000 * np.cos(np.radians(31))
FINE = {'path', 'footway', 'track', 'steps', 'bridleway', 'unknown', 'unclassified', 'tertiary'}
way = np.zeros(len(g), np.int64)
name = [None] * len(g)
for i in range(len(g)):
    r = (src[i] or [{}])[0].get('record_id') or ''
    way[i] = int(r[1:].split('@')[0]) if r[:1] == 'w' else (-int(r[1:].split('@')[0]) if r[:1] == 'r' else 0)
    if nm[i]:
        name[i] = nm[i]['primary']
    p = xy[st[i] : st[i + 1]]
    if len(p) < 2 or cls[i] not in W:
        continue
    cs = [(c['connector_id'], c['at']) for c in con[i] or []]
    if len(cs) < 2:
        continue
    d = np.r_[0, np.cumsum(np.hypot(np.diff(p[:, 0]) * 0.857, np.diff(p[:, 1])))]
    L = d[-1] or 1
    prev = None
    for c, a in sorted(cs, key=lambda q: q[1]):
        k = int(np.argmin(abs(d / L - a)))
        if c not in nid:
            nid[c] = len(NX)
            NX.append(p[k])
        if prev is not None and k > prev[1]:
            u, k0 = prev
            if cls[i] in FINE:
                q0 = d[k0]
                for v in range(k0 + 1, k):
                    if d[v] - q0 > 0.0018 and d[k] - d[v] > 0.0009:
                        A.append(u)
                        B.append(len(NX))
                        S0.append(st[i] + k0)
                        S1.append(st[i] + v + 1)
                        SEG.append(i)
                        CL.append(ci[cls[i]])
                        u = len(NX)
                        NX.append(p[v])
                        k0 = v
                        q0 = d[v]
            A.append(u)
            B.append(nid[c])
            S0.append(st[i] + k0)
            S1.append(st[i] + k + 1)
            SEG.append(i)
            CL.append(ci[cls[i]])
        prev = (nid[c], k)
A, B, S0, S1, SEG = [np.array(a, np.int64) for a in (A, B, S0, S1, SEG)]
R = 6371000
la = np.radians(xy[:, 1])
lo = np.radians(xy[:, 0])
seg = np.r_[0, np.hypot(np.diff(lo) * np.cos(la[:-1]), np.diff(la)) * R]
cum = np.cumsum(seg)
LEN = cum[S1 - 1] - cum[S0]
np.savez(
    'graph.npz',
    NX=np.array(NX),
    A=A,
    B=B,
    S0=S0,
    S1=S1,
    SEG=SEG,
    CL=np.array(CL),
    LEN=LEN,
    xy=xy,
    way=way,
    cn=np.array(cn),
    w=np.array([W[c] for c in cn]),
)
pickle.dump(name, open('segnames.pkl', 'wb'))
print(len(NX), len(A), time.time() - t)
