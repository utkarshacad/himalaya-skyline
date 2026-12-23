# Trek fly-through data

Data for the day-by-day trek films (research: project file `reports/Trek flythrough competitors and design.md`).
It is **data only**. No engine code reads it yet. It is built so the Terra engine (M2+) or MapLibre can play
it later without changes. The first trek is **Pangarchulla**, on the Bikat Adventures Tugasi plan. The second is
**Annapurna Base Camp** (`assets/treks/annapurna-base-camp/`), the classic seven-day route from Siwai: every leg is an
OSM trail, nothing is traced from terrain.

```
assets/treks/pangarchulla/
  trek.json         chapters, camps, acclimatisation, peaks per stop, skyline per stop, profile, film timing
  route.geojson     one 3D LineString per leg: [lon, lat, metres]
  osm-ways.geojson  the OpenStreetMap ways the route uses (ODbL), the raw input
  relief.jpg        review picture only (not for the app)
  preview.html      review page: open it in a browser (needs relief.jpg next to it)
  flythrough.html   standalone 3D film (WebGL2): chase camera along the trail, stops with peak names
  heights-near.bin  25 m height grid around the trek (quarter metres; our own deflated format, see save_res and src/heights.js)
  heights-ridges.bin  HD only: 25 m patches (z13) on ridge tops within about 50 km; whole metres, extra byte = blend weight (16 levels)
  heights-far.bin   90 m height grid (whole metres) (z11) for the outer ring
tools/trek/
  pangarchulla.osm.json   bounding box + OSM way ids
  pangarchulla.trek.json  hand-written input: waypoints, days, story, peaks, film seconds
  fetch-osm.py            OSM ways -> osm-ways.geojson (needs pyarrow)
  build.py                -> route.geojson, trek.json, relief.jpg, preview.html (needs numpy, Pillow, zopfli)
  preview.template.html, flythrough.template.html
```

Each trek has the same files, named by its id. Rebuild: `python3 tools/trek/build.py pangarchulla`
(or `annapurna-base-camp`). Re-fetch OSM only when the trail changes:
`python3 tools/trek/fetch-osm.py pangarchulla`. Test: `node tests/trek-data.test.js` (Pangarchulla) and
`node tests/trek-abc.test.js` (Annapurna Base Camp).

### Adding a trek

1. Find the OSM ways: route over all paths in a bounding box between the waypoints (Overture segments carry OSM way
   ids), then list the ids in `tools/trek/<id>.osm.json` and run `fetch-osm.py <id>`.
2. Write `tools/trek/<id>.trek.json`: waypoints (prefer OSM place nodes), peaks (`db` id when
   `assets/data/peaks.json` has the peak), days with legs, holds and story (second person, quiet, present tense),
   `film` (`focus` = waypoint a hold with no `look_at` faces; `end` = closing wide shot: `center` [lon, lat, m],
   camera `offset` [east, up, south] in metres, `home` waypoint), `search` (one-line page descriptions),
   `flythrough` grids and `preview` box.
3. Run `build.py <id>`. Check every hold's `look_at` is in its `peaks` (the build computes what is really in view),
   and that each waypoint's terrain height is within 120 m of the published one. Add `ATTRIBUTION.md` and a test.

## Sources and rules

- **Trail:** OpenStreetMap only (ODbL; credit "© OpenStreetMap contributors"). Never Strava, AllTrails,
  Wikiloc or GHT GPX. The public Overpass servers ban this sandbox's shared IP, so `fetch-osm.py` reads the
  same OSM ways from Overture Maps' GeoParquet on public S3. Each feature keeps its OSM id.
- **Annapurna Base Camp heights:** Copernicus GLO-30 (`"heights": "copernicus"` in the trek file; `build.py` samples
  the public 1° COGs into Terrarium-shaped tiles, needs `rasterio`). The Terrarium tiles have a false hill of about
  450 m in the gorge near Bagar (between Deurali and Machapuchare Base Camp), which made Day 4 read +1,581 m instead
  of about +900 m. Credit: Copernicus WorldDEM-30 © DLR e.V. / Airbus, provided under COPERNICUS by the EU and ESA.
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

## The 3D fly-through page (until the engine can fly a trek)

Build: `python3 tools/trek/build.py`, then from `tests/`: `node ../tools/trek/make-posters.js` (writes
`poster-<look>-<wide|tall>.webp`, the film's opening frame, shown until the live picture is ready and then dissolved;
re-run it whenever the look or the opening camera changes). The height files are preloaded from the page head.
Close-up surface detail (gullies, broken rock on steep ground, forest grain below ~3,300 m) is shading only and fades
out by ~9 km; `?detail=0` turns it off.

`flythrough.html` is a standalone stand-in, not engine code. Terra M2 (close-up terrain) is still a PR, so the film
draws its own terrain from two baked height grids: a 25 m grid over the trek and a 90 m grid out to the far peaks. On HD devices, small 25 m patches (16-bit quarter metres on the GPU) sit on the ridge tops
(cells within 250 m of the highest point in a 2 km square, 8x8-cell instanced blocks, about a quarter of the ring);
the far ring sinks under them and their edges ease back to the far heights, so valleys stay coarse and skylines sharp.
HD is decided after the base grids load: never with Data Saver; yes if the browser reports wifi/ethernet; otherwise it
times the base download (Safari has no network API) and needs >= 10 Mbit/s plus a strong GPU (big screen, or
MAX_TEXTURE_SIZE >= 8192, e.g. recent iPhones). `__fly.net` shows the reading;
`?hd=1` / `?hd=0` force it. The tier is fixed at load, so detail never pops in mid-film.
It paints the ground the way the panorama does (`GL_THEMES` and `glsl-terrain-fs`/`glsl-edge-fs` in `index.html`):
tone by distance, north-west light plus convexity, snow, valley mist, then crest and skyline lines found from jumps
in a distance target. Three looks, Ink & Mist, Dawn (tokens timeOfDay.dawn; layered haze, warm horizon band, alpenglow) and Summit Noir, Dawn by default (owner pick, 13 Dec), cycled by a round button top right (`?theme=light|dawn|dark`,
remembered in `localStorage`). Seen from above, the ground is toned as if further off, so it reads like the
panorama's middle distance. Flow lines are not ported yet. The camera is a critically damped spring (drift and
settle, no bounce). `days[].light` is kept in the data but the page no longer changes the sky by chapter.

- Travel: chase camera about 950 m behind and 270 m above the walker, looking a little ahead. Drives fly higher.
- Stops: the eye stands at the camp, pass or summit and pans slowly across `look_at` (summit 150°). The visible
  peaks from `holds[].peaks` fade in as slanted labels.
- Controls: play or pause, drag the altitude strip, ← → for chapters, space. `?still` skips autoplay;
  `?capture` stops the clock so a script can step it with `__fly.tick(dt)` (used to record the video).
- `prefers-reduced-motion`: the camera jumps instead of gliding.

## For the engine (later)

- Camera path: smooth `route.geojson` with a centripetal Catmull-Rom curve, and the look-at path more heavily.
  Hold at each `holds[]` entry facing `look_at`, then pan slowly. Labels come from `peaks[]`.
- The film needs height tiles along the route before it plays (for the dive and the summit stop).
- `skyline` lets a stop draw its horizon before the panorama renderer is ready, or check the renderer.
