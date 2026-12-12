# Trek fly-through data

Data for the day-by-day trek films (research: project file `reports/Trek flythrough competitors and design.md`).
It is **data only**. No engine code reads it yet. It is built so the Terra engine (M2+) or MapLibre can play
it later without changes. The first trek is **Pangarchulla**, on the Bikat Adventures Tugasi plan.

```
assets/treks/pangarchulla/
  trek.json         chapters, camps, acclimatisation, peaks per stop, skyline per stop, profile, film timing
  route.geojson     one 3D LineString per leg: [lon, lat, metres]
  osm-ways.geojson  the OpenStreetMap ways the route uses (ODbL), the raw input
  relief.jpg        review picture only (not for the app)
  preview.html      review page: open it in a browser (needs relief.jpg next to it)
tools/trek/
  pangarchulla.osm.json   bounding box + OSM way ids
  pangarchulla.trek.json  hand-written input: waypoints, days, story, peaks, film seconds
  fetch-osm.py            OSM ways -> osm-ways.geojson (needs pyarrow)
  build.py                -> route.geojson, trek.json, relief.jpg, preview.html (needs numpy, Pillow)
  preview.template.html
```

Rebuild: `python3 tools/trek/build.py pangarchulla`. Re-fetch OSM only when the trail changes:
`python3 tools/trek/fetch-osm.py pangarchulla`. Test: `node tests/trek-data.test.js`.

## Sources and rules

- **Trail:** OpenStreetMap only (ODbL; credit "© OpenStreetMap contributors"). Never Strava, AllTrails,
  Wikiloc or GHT GPX. The public Overpass servers ban this sandbox's shared IP, so `fetch-osm.py` reads the
  same OSM ways from Overture Maps' GeoParquet on public S3. Each feature keeps its OSM id.
- **Summit climb:** OSM has no path from the Kuari Pass trail fork (about 4,010 m) to the summit. That leg is
  traced over the terrain by a least-effort search (`source: "terrain"`, drawn dashed). Replace it when someone
  maps the path in OSM.
- **Heights:** the free Terrarium tiles the app already uses (z14 for the route, z11 for the skylines). Profile
  heights are smoothed over about 100 m. Camp heights shown to people are the published ones (`ele`).
  `dem_m` is the terrain value, for checking.
- **Distances:** `walk_km` is measured on the OSM line, which cuts corners, so it is shorter than the guides'
  figures. Those are kept in `published`. Show both, or prefer `published` in the film.

## trek.json, field by field

- `waypoints[]`: `id`, `name`, `kind` (town, roadhead, camp, pass, summit, junction, road), `lonlat`, `ele`
  (published), `dem_m`.
- `days[]`: one chapter each.
  - `title`, `story` (short text for the chapter card), `sleep` (waypoint id), `light` (which of the
    four sky palettes to use: `night`, `dawn`, `day`, `dusk`; `>` means a change over the chapter), `start_time`.
  - `walk_km`, `drive_km`, `ascent_m`, `descent_m`, `high_point_m`, `published` (the guides' figures), `badges`
    (`climb-high-sleep-low`, `long-day`).
  - `acclimatisation`: `level` (`fine`, `caution`, `danger`), `token` (`alert.fine` and so on, the shared design
    tokens), `sleep_m`, `gain_m`, `rest_credit`, `notes`. Rules paraphrased from the CDC Yellow Book and WMS:
    first night not at 2,750 m or higher, and no more than +500 m a night above 3,000 m (more than +1,000 m is
    `danger`). A caution night followed by a night at the same height gets `rest_credit`.
  - `holds[]`: where the camera stops. `at`, `kind`, `look_at` (peak id to face, or null), `caption`, `lonlat`,
    `ground_m`, `skyline` (360 numbers: horizon height in degrees for each degree of azimuth, 0 = north,
    out to 60 km), `peaks[]` (`id`, `azimuth`, `distance_km`, `elevation_deg`, `clearance_deg`, `seen`:
    `clear` = well above the ridge in front, `edge` = less than 1° clear, `nearby` = only from a spot within
    150 m) and `hidden[]`. Trees are not counted, so a forest camp may see less.
  - `legs[]`: `frm`, `to`, `mode` (`walk`, `drive`), `source` (`osm`, `terrain`), `distance_m`. These match the
    features in `route.geojson` (same `day` and `leg`).
  - `film`: `seconds` for the chapter and a one-line `shot` note.
- `peaks[]`: named peaks used for the stops. Positions and heights come from `assets/data/peaks.json` where it has the peak (`db` names its id there), otherwise from the trek file.
- `profile`: `points` = `[km, m, day]` along the walking legs only (drives would flatten the chart).
- `film`: `target_seconds`, `credits_seconds`. The preview gives each stop fixed time (summit 8 s, pass 7 s,
  camp 3 s, town 4 s) and shares the rest of each chapter between its legs by distance (drives count 15 %).

## For the engine (later)

- Camera path: smooth `route.geojson` with a centripetal Catmull-Rom curve, and the look-at path more heavily.
  Hold at each `holds[]` entry facing `look_at`, then pan slowly. Labels come from `peaks[]`.
- The film needs height tiles along the route before it plays (for the dive and the summit stop).
- `skyline` lets a stop draw its horizon before the panorama renderer is ready, or check the renderer.
