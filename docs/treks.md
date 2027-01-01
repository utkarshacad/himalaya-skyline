# Trek data

Two things live here: the **trek database** (every trek, its line, days and sources) and the **trek films** (a few treks, told day by day).

## The trek database

258 treks of the Himalaya, Karakoram and Hindu Kush. Data only, for the painted (2D) and the 3D version alike. Nothing in the game loads it yet.

| File | What is in it | Load it |
|---|---|---|
| `assets/data/treks-catalog.json` | facts, path difficulty, season, closures, sources of every trek | for lists and trek pages |
| `assets/data/trek-lines.json` | every line, coarse (150 m), without heights | for the map of the whole range |
| `assets/data/trek-summits.json` | summits that get a flag | for the map of the whole range |
| `assets/data/trek-routes/<area>.json` | the exact lines of one area with heights, named points and days | when someone opens an area |
| `assets/data/trek-stops.json` | the places along every hike: name, position, height (from `tools/trek/stops.py`) | when a hike is saved for the trail (`src/offline.js`) |

**Catalog, per trek:** `path` (`level` 1 to 4, `label`, `why`, and `basis`: "described" when a source describes the ground, "estimated" when we judged it from the route) is the **only filter** the owner wants. `level` 1 to 5 is the older overall level (height and length count too). `area` is one of 21 names. `season` is month numbers, empty when no source says. `km.published` is the range the sources give. `km.measured` and `climb` are for the whole walk along our line, there and back; `start` and `end` are those of our line. `km.fits: false` means the guides describe a longer or shorter version than our line: say "about" or show only our figure. `status` and `closure` were checked on the `checked` date and get old quickly. `verified` is true when at least two independent witnesses agree on the high point within 120 m; `agree` names them ("map" is our own measurement). `highPoint.measured` appears when our line climbs more than 120 m above the published figure; such a trek is never `verified`. `line` says how good the line is:

- `mapped`, `mostly` (up to 25% unmapped): draw it.
- `partly` (up to 50%): draw it, the gaps dashed.
- `approximate`: more than half has no mapped trail (a glacier, an open ridge), but the line joins camps and tops that we checked against published heights and distances. Draw the gaps dashed and call it the approximate route. Hand-kept in `approximate.txt`.
- `sketch`: only shows roughly where the trek is. **Never present it as a route.**
- `none`: no line.

**Lines.** `line` in a route file is whole numbers, three per point (longitude, latitude, height). The first point is in full, every later one is the difference from the point before; degrees are times 100,000, heights in metres. In `trek-lines.json` each trek is `[line, gaps]` with two numbers per point, degrees times 10,000. `gaps` are pairs of point numbers between which nobody has mapped a path; there the line follows the easiest ground, so draw it dashed. A "there and back" line is stored one way only. `km`, `up` and `down` in the route file are for the line as stored.

**Days.** `days.rows` has one row per day: `from`, `to`, `km`, `up`, `down`, `top` (metres), `rest: true` on a rest day, `side` when the day is a side walk from the same camp that our line does not hold (`name`, and `km` there and back and `topM` when the source gives them; `optional: true` when it is only offered; the row's own `km` is 0), `stay: true` when it is a second night in one place and we have not yet checked if it is a rest or a side walk (do not call it a rest day), `via` when the day goes out to the goal and comes back. `sleep` is the night: `at` (metres along the line, so the line can be cut there), `lonLat`, `m` (measured) and `publishedM`. `position` says how the place was found: `mapped` (its name is on the map), `near` (close to where we expect it), `estimated` (the spot at the published height between two known places), `rough` (a guess by distance: do not name it as an exact spot). `km` is null when the published start is not on our line. `days.source` is the itinerary to credit and link (`name`, `url`); `adapted: true` means it was shortened to fit our line. A `sketch` never has days.

**What the game shows.** `shown` is true for 69 treks (`shortlist.txt`); keep the others hidden. A trek is on the list when it is popular (companies on its side of the border that sell it, out of 4, plus "best treks" lists that name it, out of 12, make 3 or more, or two lists name it), has a real trail (`mapped` or `mostly`) and a day plan, and misses at most two smaller facts. Five more came from research into books, trip reports and Reddit threads (25 Dec): Jomolhari, Gondogoro La, Satopanth Tal, Jiri to Everest and Warwan Valley. Ranthan Kharak, Phulara Ridge and Biafo-Hispar with Snow Lake are complete but stay hidden, because their lines are partly dashed (owner, 27 Dec). Closed treks are shown too: put a closed stamp on every one with `status` "closed" and give the reason from `closure.text` (owner, 25 Dec).

**Summit flags.** `assets/data/trek-summits.json` lists the summits that get a flag: `name`, `m` (published height), `lonLat`, `status` and `closure` as for treks. `kind` is "walk" (a top you walk up, the goal of the shown trek named in `trek`) or "climb" (rope, crampons or a climbing permit; no trail in our data). Draw the two differently. "open" means only that we found no closure. Hand-kept in `summits.txt`.

**What is still thin (24 Dec 2026).** Of 258 treks, 22 have no source page yet and 95 have one; 122 path levels are "estimated" and 110 high points are not confirmed twice; 174 have days. To add one, put a row in `facts.txt` or `nights.txt` and rebuild.

**Rebuild** (`tools/trek/catalog/`): the text files there are the hand-kept part, one row per fact.

1. `python3 tools/trek/catalog/build.py` after a change in `facts.txt`, `ratings.txt`, `corrections.txt`, `closures.txt`, `rough.txt`, `approximate.txt`, `shortlist.txt`, `summits.txt` or `treks.json`. Needs nothing else.
2. A new or changed line or itinerary needs the map data (about 3 GB, in a work folder outside the repo): `download.py`, `relations.py`, `places.py`, `graph.py`, then `route.py` and `measure.py <work folder>`, then `build.py`. Python packages: numpy, scipy, shapely, pyarrow, rasterio, osmium, duckdb.
3. `node tests/trek-catalog.test.js`.

**Rules.** Lines come from OpenStreetMap only (show "© OpenStreetMap contributors"), heights from Copernicus GLO-30. The guides are linked and their figures compared; their words are never copied.

## Trek films (fly-through data)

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
