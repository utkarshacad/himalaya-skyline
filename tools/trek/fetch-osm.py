# Pulls the OpenStreetMap ways a trek uses and writes them as one GeoJSON file.
#
# Used: python3 tools/trek/fetch-osm.py pangarchulla
# Needs pyarrow. Reads tools/trek/<trek>.osm.json (bounding box + OSM way ids).
#
# Why not Overpass: the public Overpass servers ban the shared cloud IP this repo's
# agents run from. Overture Maps republishes OSM ways (with their OSM way id and
# version; road segments built from a route relation carry the relation id) as GeoParquet on public S3, which loads fine. The geometry is OSM's, so the
# output is OSM data under ODbL: keep the attribution in ATTRIBUTION.md.
import json, os, sys
import pyarrow.dataset as ds, pyarrow.fs as pfs, pyarrow.compute as pc
import shapely.wkb

trek = sys.argv[1] if len(sys.argv) > 1 else 'pangarchulla'
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(os.path.dirname(here))
cfg = json.load(open(os.path.join(here, trek + '.osm.json')))
W, S, E, N = cfg['bbox']
release = cfg.get('overture_release', '2026-11-18.0')

proxy = os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
kw = dict(anonymous=True, region='us-west-2')
if proxy: kw['proxy_options'] = proxy
if os.path.exists('/root/.ccr/ca-bundle.crt'): kw['tls_ca_file_path'] = '/root/.ccr/ca-bundle.crt'
fs = pfs.S3FileSystem(**kw)
F = lambda k: pc.field(('bbox', k))
box = (F('xmin') > W) & (F('xmax') < E) & (F('ymin') > S) & (F('ymax') < N)

def read(path):
    return ds.dataset(f'overturemaps-us-west-2/release/{release}/{path}', filesystem=fs, format='parquet').to_table(filter=box).to_pylist()

want = set(cfg['ways'])
feats = []
for r in read('theme=transportation/type=segment'):
    rid = (r['sources'] or [{}])[0].get('record_id') or ''
    wid, _, ver = rid.partition('@')
    if wid not in want: continue
    g = shapely.wkb.loads(r['geometry'])
    feats.append({'type': 'Feature',
        'properties': {'osm': ('relation/' if wid[0] == 'r' else 'way/') + wid[1:], 'osm_version': int(ver or 0), 'highway': r['class'],
                       'name': (r['names'] or {}).get('primary'), 'overture_id': r['id']},
        'geometry': {'type': 'LineString', 'coordinates': [[round(x, 6), round(y, 6)] for x, y in g.coords]}})
for r in read('theme=base/type=land'):
    if r['class'] not in ('peak', 'saddle'): continue
    rid = (r['sources'] or [{}])[0].get('record_id') or ''
    g = shapely.wkb.loads(r['geometry'])
    feats.append({'type': 'Feature',
        'properties': {'osm': 'node/' + rid.partition('@')[0][1:], 'natural': r['class'], 'name': (r['names'] or {}).get('primary')},
        'geometry': {'type': 'Point', 'coordinates': [round(g.x, 6), round(g.y, 6)]}})

missing = want - {f['properties']['osm'][0] + f['properties']['osm'].split('/')[1] for f in feats if f['geometry']['type'] == 'LineString'}
if missing: print('missing ways:', sorted(missing), file=sys.stderr)
feats.sort(key=lambda f: (f['geometry']['type'], f['properties']['osm'], f['properties'].get('overture_id', '')))
out = os.path.join(root, 'assets', 'treks', trek, 'osm-ways.geojson')
os.makedirs(os.path.dirname(out), exist_ok=True)
json.dump({'type': 'FeatureCollection',
           'attribution': '© OpenStreetMap contributors, ODbL 1.0 (via Overture Maps release %s)' % release,
           'features': feats}, open(out, 'w'), separators=(',', ':'))
print(out, len(feats), 'features')
