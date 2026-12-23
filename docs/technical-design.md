# Technical design

No build step and no bundler: GitHub Pages serves the repo as plain files. MapLibre GL JS 5.24.1 loads from unpkg, falling back to jsDelivr; it is the only outside library.

### Files (split finished 18 Dec 2026)

`index.html` (~270 lines) holds the CSP, the markup and the list of scripts. Classic `<script src>` files, in load order, share one global scope: code that runs **while a file loads** may use only earlier files; function bodies may use anything.

| File | What |
|---|---|
| `css/fonts.css`, `css/app.css`, `css/landing.css` | self-hosted fonts; app layout and design-token variables; landing, trek and badge styles |
| `src/early.js` | first script of the page: starts the download of the home map's small first ground before the other files (Terra swaps in the sharp one, `_sharpen`); `fetchWhole` (shared with Terra's worker) |
| `src/tokens.js` | `DESIGN` (built from `design/tokens.json` by `tools/build-tokens.js`) |
| `src/util.js` | `clamp`, `easeIO`, `glideIO`: the page's maths helpers, one copy each (not in the worker) |
| `src/heights.js` | terrain tiles and the bundled height files decoded by our own code (`pngPixels`, `unpackHeights`); page and the tile worker. See "Heights never pass through a canvas" |
| `src/shared.js`, `src/mesh.js` | code shared by the page and the render worker (`var` globals) |
| `src/worker.js` | render worker only (`makeWorker()` builds a `blob:` that `importScripts` shared, worker, mesh) |
| `src/shaders.js` | every GLSL program as `window.GLSL[id]` |
| `src/exploded.js` | `Exploded`: terrain bands around a viewpoint (fetched after the map shows, `loadExploded()`) |
| `src/tiles.js` | `Tiles`: the one downloader of terrain tiles (worker, device store, time limits). See "Tile cache" |
| `src/terra.js` | `Terra`: the WebGL2 home-map engine, and `window.ENGINE_TERRA` |
| `src/topo-data.js` | `VIEWPOINTS`, sections, rivers, tile URLs, contour data `TOPO` |
| `src/pano.js` | helpers, `Motion`, terrain streaming, strip panorama, projection, `GLPano` |
| `src/rivers.js` | rivers in the panorama (switched off for now) |
| `src/calm.js` | small ambient movements over the panorama and the postcard's lifting corner |
| `src/last-light.js` | the slow sunset when the panorama switches from light to dark (`GLPano.setDusk`) |
| `src/pano-ui.js` | labels, info bar, mini map, fly-up, fly-in, `Ripple`, interaction |
| `src/flags.js` | prayer flags across the photo of a postcard whose badge is won |
| `src/sound.js` | `Sound`: every sound, made in code |
| `src/game.js` | guessing, loading a viewpoint, `GameHooks`, the frame loop `tick` |
| `src/camera-stencil.js` | `Cam`: the live camera behind the outline |
| `src/home-map.js` | home map (`initMap`, `loadMapLibre`, markers, labels), and its start |
| `src/test-hooks.js` | `window.__game`, for tests only |
| `src/descent.js` | `Descent`: the flight between the cabin window and the map |
| `src/dive.js` | `Dive`: the dive from the map into the panorama |
| `src/cabin.js` | `Cabin`: the cabin window and its clouds |
| `src/treks.js` | `Treks`: the trek list, the trails on the map, the flight into a trek's film |
| `src/landing.js` | landing IIFE: opening, postcards, route strip, keys |
| `src/skyscape.js` | dormant dive sound, not loaded by the page |


## Data

- **Elevation:** AWS Terrain Tiles, Terrarium PNG encoding. Elevation = `R*256 + G + B/256 - 32768`. Tiles come from `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`, with a fallback host. CORS is open.
- **Peaks:** a hand-made list in `VIEWPOINTS` with approximate coordinates. At load time each peak is **snapped to the highest terrain cell within 1.6 km**, so its marker sits on the rendered summit. Published heights are shown; the snapped DEM height is used only for placing the marker.
- **Viewer:** snapped to the local high point within `snap` metres. `eyeAdd` metres are added for standing height.
- **Overview rivers:** Natural Earth 1:50m rivers, clipped to 72–97.5°E and 25.5–37.2°N, embedded as `NE_RIVERS` (about 14 KB).

## Loading a viewpoint

`buildLevels()` builds four mosaics around the viewer. Near the end of each level's range the height fades into the next level over the last 20 %, so level changes don't show as shading bands.

| Level | Zoom | Used for distances | Covers |
|---|---|---|---|
| 0 | z12 (~33 m) | < 7 km | 9 km |
| 1 | z11 (~70 m) | < 20 km | 23 km |
| 2 | z10 (~140 m) | < 72 km | 76 km |
| 3 | z9 (~270 m) | < 235 km | 243 km |

- Corner tiles outside the circle are skipped. Tiles are fetched 12 at a time; the cache is cleared on each new viewpoint.
- The levels are copied into a **pool of 1–4 workers** (`hardwareConcurrency − 1`). The main thread keeps no copy.

### Warm builds and Dive in without a loading screen (December 2026)

- **Warm build:** opening a postcard calls `warmViewpoint(def)`, which runs the whole build (`buildViewpoint`: tiles, workers, sight lines, rivers, mesh) in the background. It waits for the map to stand still before the two main-thread copies (posting the levels to the workers, uploading the mesh). The mesh goes to the GPU but stays hidden (`Warm.parked`, `drawGL` skips) until Dive in. One warm build is kept (`Warm.job`); `goHome` drops it.
- **Commit:** `enterViewpoint(def)` awaits the warm build (or starts one, with the `#loader` for direct callers such as tests and the GPS view) and `commitViewpoint` sets `CUR`, the view and the labels. With a warm build this takes under 10 ms.
- **The swoop (`Dive.into`, `src/dive.js`):** no overlay. The camera is driven frame by frame along one path, start camera to eye-level camera, with a smooth speed profile (accelerate, cruise, brake: `DIVE` constants). If the build isn't in, it brakes to a stop at `HOLD_U` (a gentle turn and lean, a calm finished frame) and carries on when it is. The path's end starts as an estimate from the postcard's own numbers and blends into the exact camera over 1.4 s. The panorama sweeps in from `SWEEP_U`. The copper route line fades out on the way down and back on landing.
- **Map tiles:** the map's DEM protocol (`hdem://`) reads the device tile store first, so the close-up ground during the swoop comes from the tiles the warm build already fetched. `warmMapTiles` adds the z8 tiles around the viewpoint.
- **Engine hooks:** an engine may define `map.prepareDive(endCam) → Promise`; the dive holds at the opening pose until it resolves (15 s cap). The page fires `hs-dive` window events (`start`, `hold`, `swoop`, `land`). Tests: `tests/dive.test.js` (MapLibre, warm), `tests/dive-hold.test.js` (Terra, early tap, second dive).

## Panorama renderer v3 (WebGL2, Stage 1, November 2026)

Spec: `docs/superpowers/specs/2026-11-15-webgl-renderer-v3-design.md`. Plan: `docs/superpowers/plans/2026-11-15-webgl-renderer-v3-stage1.md`. Stage 1 ships the GPU core: terrain, Summit Noir shading (no snow yet), outlines, cached tiles, drag-to-fly. Without WebGL2 the v2 renderer below runs unchanged.

### Tile cache
- Every terrain tile comes through `Tiles` (`src/tiles.js`, 23 Dec 2026), for Terra, the panorama (`loadTile`) and the exploded view. One worker downloads, keeps (IndexedDB `hs-tiles-v1`) and decodes; two that want the same tile share one download. A tile is kept only after it could be read. Without a worker the same function (`tileDesk`) runs on the page. If the device store refuses (private mode), tiles just stream.
- Every wait ends: a download without a byte starts again after 5, 12 and 30 s, then the second address is tried; a store silent for 1 s is left alone. Six downloads run at a time, handed out in turn to the map and the panorama. `buildLevels` goes on without the missing tiles when none has come for 45 s (`TILES_QUIET`).
- Tiles that never arrive stay **NaN** in the level mosaics (they were 0 m before), so `elevAt` falls through to the coarser level instead of drawing a pit.

### Polar mesh (`src/mesh.js`, worker command `mesh`)
- 2,048 azimuth columns × 600 rings. Ring `r` sits at `12 m · (235 km / 12 m)^(r/599)`: about 1.7 % of the distance apart, so screen density is even at every range.
- Each vertex stays on its column's ray but moves to the **highest of 5 points inside its ring cell**, so a summit between two rings is never cut off the skyline (without this a sharp peak 36 km out drew 3–4 px low).
- Per vertex: east, north, height (m) and `nx, ny, conv, rel` — normal from the level-spaced gradient, v2.4 curvature at 2.5× spacing, relief above the mean of 8 samples at `max(1.2 km, 6 % of d)`. Missing heights are `h = −1e4` with `rel = −1e9`; the shader drops them, nothing is NaN.
- Built in row bands across the worker pool (Pangarchulla: about 0.7 s in the sandbox). The index (a wrapped grid, 7.4 M entries) is the same for every viewpoint and built once on the page. The arrays live only on the GPU after upload.

### Drawing (`GLPano`)
- **Vertex shader:** cylindrical projection, the same maths as `project()`: x = azimuth from the heading, y = `atan(h − d²·CURV − eye, d)` from the pitch. Triangles more than 2.2 rad from the heading (the seam behind the viewer) are discarded.
- **Offscreen target:** colour (RGBA8) + distance (RGBA8, 24-bit fixed point over 0–300 km, 1.8 cm steps) + a depth buffer. RGBA8 works on every WebGL2 device; no float targets.
- **Sky:** a gradient by altitude, from the theme's `skyTop` to its `skyHor` at the horizon.
- **Terrain tone** (the drawn dark look; since 22 Dec the dark theme shows "Snow and stone" below instead): near `#0f1114` → far `#2a2f37`; light `L = 0.5 + 1.4·sun + 0.45·tanh(0.55·conv)` lifts toward `#8d939c` and shadows toward `#07080a`; mist toward `#3a414b` in low ground and with distance. Beyond the visibility range fragments are discarded, so the slider is a uniform.
- **Outlines** (full-screen pass; the dark theme draws them at alpha .1 and .04 since 22 Dec): a crest pixel is near terrain with farther terrain or sky right above it. Skyline alpha 0.58, ridges 0.55 × `0.15 + 0.85·smoothstep(0.06, 1, dFar/dNear − 1)`, both fading toward the visibility limit; 1 px plus a 0.3-alpha pixel below.
- **Drawing buffer:** css size × `min(dpr, 2)`, capped at 4.2 M pixels.
- Labels, quiz markers, rivers and the telescope keep using `project()` and `depthAtAng()`. In v3 `depthAtAng` reads a distance grid (every 4th buffer pixel) read back from the GPU when the view settles; river visibility is recomputed then too.

### Fly by dragging
- The fly control is a vertical track: the handle's travel maps linearly to 0–5,000 m. The eye eases toward the target (τ = 120 ms); nothing is rebuilt. Double-click or double-tap lands; Shift + ↑/↓ is ±250 m; on touch a two-finger vertical slide flies (a spreading pinch still zooms).

### Fly-in
- As v2.1 (the map lands at eye level, greys), then the ranges sweep in: the composite pass gives terrain beyond a growing radius (`maxD · e^2.2` over 2 s) zero alpha and the sky fades in last, over the map.
- **Mist veil (default since 18 Dec, owner's pick, M4):** the map keeps its colours; from `DIVE.VEIL_U[0]` (40% of the pull) to `[1]` (80%) `GLPano.veil(k)` turns the GL canvas's own CSS background into the panorama's mist colour (`GL_THEMES.dark|light|dawn.mist`, at most 92%), so the coarse ground near the eye fades into haze; then the ranges sweep in through it. The way back (`goHome`) plays it in reverse: `intro.back` sinks the panorama into a full veil (sky first, nearest ranges last, `DIVE_BACK.SINK_MS`), then the veil thins off the map while it rises (`THIN_MS`). `GLPano.handoff` holds the look: `&dive=grey` (the old grey map), `colour`, `dissolve`. Test: `tests/dive-mist.test.js`. Decision log: `docs/decisions/README.md`.

### Context loss and fallback
- On `webglcontextlost` the page stops drawing; on `webglcontextrestored` the programs are rebuilt and the mesh is rebuilt from the workers (they keep the terrain). If the context isn't back within 8 s the v2.4 strip renderer takes over for the session.

### Tests
- `tests/`: headless Chromium (SwiftShader) on real tiles. `smoke`, `cache` (zero tile requests on a revisit), `mesh` (geometry, heights vs `elevAt`, holes without NaN), `gl-terrain` (sky colour, GPU skyline within 3 px of a CPU ray march, resize, dpr-3 cap), `gl-edges`, `gl-play` (quiz, telescope, no processor renders while panning, visibility as a uniform), `gl-fly`, `fallback` (no WebGL2; context loss and restore).

## Panorama renderer (v2, November 2026; the fallback since v3)

The goal is PeakFinder's feel: a monochrome line drawing, and panning with no lag.

### Render once, pan by sliding images
- The full 360° is cut into **vertical strips 256 render-pixels wide**. Each is rendered in a worker and kept as an `ImageBitmap` plus a `Uint16` depth buffer in decametres (65535 = sky).
- Strips are queued nearest-to-the-view first and spread round-robin over the workers. A worker renders one strip per macrotask, so `cancel` messages get through between strips.
- **Panning only draws finished strips** at new offsets (`drawGen`). No worker work happens while dragging.
- A **generation** (`newGen`) is one full set of strips for a given zoom, pitch window, eye height, visibility range, theme and contour setting. A new one is started when:
  - zoom changes by more than 1.3× or less than 0.62×;
  - the view leaves the pitch window, which is 1.7× the screen height;
  - the visibility, theme, contours or fly-up height change;
  - the window is resized.
- While a new generation fills in, the previous one stays on screen, scaled.
- Render scale is `min(2, devicePixelRatio)`, lowered until the full 360° is at most 18 M pixels.
- **Measured** in headless Chromium (software GL, 3 workers, 1330×640):
  - Pangarchulla: the view was sharp **0.7 s** after the terrain arrived, and the whole 360° took **0.9 s**.
  - A synthetic pan held **16.7 ms** per frame (60 fps), median and p95.

### How a column is drawn (`renderStrip`)
- March outward from 12 m with step `max(8 m, d·0.0042)`. Apply Earth curvature plus refraction, `d²·(1−0.13)/(2R)`.
- Fill front to back. Each newly visible stretch gets a flat tone that combines:
  - near → far colour;
  - slope light (facing the viewer = lighter in dark, white in light);
  - a little snow above 4,900 m;
  - haze toward the horizon colour as distance approaches the visibility limit.
- **Crest lines:** while the ray is hidden, track the lowest angle reached (`minHid`). When terrain becomes visible again, the crest it was hidden behind gets a line if `dip = angTop − minHid > 0.0006 rad` and `dip·d > 5 m`.
  - Line weight is `0.2 + drop/110`, multiplied by a distance fade.
  - The fade goes to zero between 55 % and 100 % of the visibility range.
  - This replaces v1's rule (`d > lastD·1.1 + 250`), which drew nothing in the first 2–3 km and left a flat foreground wedge.
- **Skyline:** the strongest line, fading only near the visibility limit.
- **Sun hillshade:** each newly visible sample also reads the terrain gradient (2 extra height samples, spaced at the current level's resolution). Slopes facing a north-west sun 40° up get lighter; slopes facing away get darker. The effect fades with distance.
- **Height contours (optional, v2.2):** the interval is **adaptive**: it doubles (50, 100, 200 … m) wherever lines would come closer than `contMinPx` pixels (8 in dark, 4.5 in light). Near slopes and far peaks get the same calm density, and the newest level fades in. Each line is **anti-aliased** across the two pixels it falls between. Contours fade over the last half of the visibility range.
- (v2.1 note) Contours are drawn in a per-pixel pass after the march. Each terrain pixel's height is rebuilt from its depth, as `eye + d·tan(alt) + d²·CURV`. A contour pixel is marked where its 50 m band differs from the pixel below or to the right on the same surface, with a bold line every 250 m, out to 24 km. Where contours would crowd into one pixel they fade out, so distant slopes stay clean.

### Themes
`THEMES.dark` follows PeakFinder's dark theme and `THEMES.light` its light theme (white ground, ink lines). Colours go to the worker as RGB arrays. CSS custom properties on `body[data-theme]` theme the labels, the telescope and the home map (`applyMapTheme`).

### Shading (v2.4): PeakFinder's curvature glow
PeakFinder's look is not sunlight: ridges and spurs glow, faces and gullies sink. Each visible sample reads 4 extra heights at 2.5× the level spacing and computes `conv = (4h − ΣN,E,S,W) / spacing`. Then `tanh(conv·curvK)·curv` pulls the tone toward `glow` on convex ground and toward `shadow` in concave ground. The sun hillshade remains as a weaker layer (`shade` .32 in dark). Ridge lines get a one-pixel halo above them (`halo`). The dark palette is charcoal (`bg #1f1f21`). Contours are a per-theme preference: off in dark, on in light.

### Fly-up (v2.4): WebGL depth warp
- A WebGL2 canvas sits above the panorama during a climb. The current picture (texture A) and its distance at a mesh vertex every 3 px (R32F texture) are drawn as a grid mesh.
- The vertex shader moves each point to `atan(d·tan(alt) − Δeye, d)`, so near ridges drop fast and far ranges barely move. That is true parallax at 60 fps from the first frame, with no wait. The depth test keeps nearer terrain in front.
- One worker renders a single real frame at the target height (B, about 0.9 s here in software). B is warped back the other way and cross-faded in from 30 % to 90 % of the climb, so ground revealed behind ridges ends up exact. If B is late, the clock waits only at the 35 % mark.
- At the end the canvas fades out over the full-quality strips. Without WebGL2 the older frame film (`flyStepFilm`) is used.
- Headless Chromium in the sandbox uses a software rasterizer, so frames there are slow. On a real GPU the warp itself costs well under a millisecond.

### Fly-up (v2.1, now the fallback)
- PeakFinder's "elevation offset". Steps are 0, +300, +800, +1,600, +3,000 and +5,000 m.
- On a step, the current picture is frozen as frame 0. Workers then render **20 frames at full screen resolution** (capped at 1,400 columns) at eased heights. v2.1 used 26 frames at 0.4×, which looked like the screen blurring between steps.
  - The frames are queued before the full-quality strips and at top priority.
  - The film starts when 4 frames are ready, about 0.25 s.
- The **film clock only advances while the next frame exists**, so a slow frame pauses the climb instead of jumping it.
- The frames cross-fade over about 2.4–3 s. The film ends with a 320 ms fade into the full-quality view.
- While playing, the home map is fully hidden (`#home.gone`). Compositing it behind the film, with a CSS filter running, made frames take about 600 ms each.
- Labels follow the animated eye height. Quiz visibility is still decided from the ground.

### Interaction
- Dragging is 1:1, and momentum decays with τ = 260 ms, independent of frame rate.
- Wheel and buttons ease the zoom toward a target (τ = 90 ms); pinch is direct.
- Arrow keys turn with eased animation; Shift + ↑/↓ flies up or down.
- A single `requestAnimationFrame` loop redraws only when something moved. It also draws the river glints.

### Chrome
- Round icon buttons in the corners:
  - map / back;
  - compass rose, which toggles the mini-map;
  - fly-up chevrons;
  - sliders (visibility 20–230 km, contours; owner, 13 Dec: the Names and Look switches were removed, names are shown by default and the round ? button starts the quiz);
  - zoom;
  - telescope.
- A thin degree ruler runs along the bottom.
- The bottom pill shows the viewpoint. The **info bar** replaces it for:
  - a tapped label;
  - a just-solved peak (with its fact);
  - telescope readings: terrain height and distance from the depth buffer, or "Unnamed peak · Name it".
- **Marks:** favourite (♥) and flag (⚑) per peak, saved in `SAVE.marks` and shown on labels and the mini-map.
- **Labels:** slanted −52°, "Name 7,120 m", on one band above the highest labelled summit, with thin leader lines. They are decluttered left to right, keeping the higher peak.

### Fly-in and fly-out (v2.1)
1. The map's `flyTo` (about 6.5 s, during terrain loading) ends above the viewpoint.
2. The panorama renders invisibly underneath, with `view.hfov` set to the map's horizontal FOV and pitch −2°.
3. `#home.grade` greys the map with a CSS filter. The map then eases to an **eye-level camera** built with `calculateCameraOptionsFromCameraLngLatAltRotation(viewpoint, eye altitude, heading, 90° + pitch, roll 0)`. Roll must be given: `undefined` crashes MapLibre 5.24.
4. **Sweep:** 9 alpha-masked copies of the current view are cut by depth (nearest ranges first, sky last) and cross-faded over the map for 2 s.
5. The map fades out and the camera tilts up to the starting pitch.

Leaving plays it in reverse: the map jumps to the same eye-level camera, already grey, the panorama dissolves into it, then the map regains colour and flies out. Terrain exaggeration is now 1.0, so the map and panorama heights match.

## Line of sight (which peaks become questions)

The worker `los` command (run on worker 0, from the ground eye height) marches each peak's ray. The peak is visible if no terrain rises above the sight line by more than 0.0006 rad.

## Rivers traced from terrain

(v2.1) Channel cells are chained into **downstream polylines**: walk from each channel head until meeting an already-walked river. Each line is smoothed twice with 1-2-1 weights and once with Chaikin, then drawn as quadratic curves. Drawing (v2.2) takes three passes: a soft wide halo at 13 % that melts the river into its valley, a thin core, and sparse sparkles that travel downstream. All three fade with distance, like the terrain. The old output, one segment per D8 cell, made sharp zigzags.


The worker `rivers` command runs on the z10 mosaic within 48 km:
1. **Priority-flood** depression filling (binary heap, +0.01 m epsilon). The cell each cell was flooded from becomes its downstream (`parent`).
2. **Flow accumulation** in reverse pop order.
3. Cells with accumulation ≥ 450 (about 8 km² of catchment) become channel segments: `[lon, lat, elev, lon2, lat2, elev2, acc]`.

On Kausani this gave **10,739 segments in about 445 ms**. They sit exactly in the Garur and Gomati valleys on real terrain.

**In the panorama:** segment angles are computed once per generation and bucketed by strip. As each strip arrives, its segments are tested against that strip's depth buffer and kept if not hidden. Each frame draws them in river blue, with width by catchment size and distance, plus a slow travelling glint (`sin(t - phase(lon, lat))`). Named rivers are labelled at the visible segment nearest a hand-placed anchor point.

## Map home

- MapLibre style: dark background, a `color-relief` ramp, multidirectional hillshade, Natural Earth rivers, and detailed traced rivers for visited viewpoints (zoom ≥ 7).
- Terrain exaggeration 1.25. Sky and fog in PeakFinder night-blue.
- Fly-in: `flyTo` at zoom 12.6 and pitch 76, facing the main peak, run while the tiles stream.
- Loading without square patches (Dec 2026, research in project files `reports/Seamless smooth Himalaya map.md`):
  - `assets/dem/{z}/{x}/{y}.webp` holds the Terrarium tiles for zoom 0-7 over lon 66-102, lat 20-41, as lossless WebP (same values). The `hdem://` protocol (`demProtocol`) serves them from the site and streams closer zooms from AWS.
  - Terrain keeps source `dem`; relief and hillshade share `demArt`.
  - The map opens on the cabin window's own view (owner's choice, until 18 Dec; now it opens on the whole range): each `WINDOW_VIEWS` entry carried `cam` (eye position, height, heading, tilt). `warmOpen` loads the drift's end and start under the clouds, and they part once it has settled (cap 30 s). `drift` then glides the camera forward 2.5 km over 75 s until the first input or until the tab is hidden.
  - `DEM_WINDOW` lists the z8-12 tiles those two views need (recorded at 1440 and 1920 px), bundled in `assets/dem` too. A new window photo needs its tiles added.
  - Known cost: these eye-level views make MapLibre draw 36-43 terrain tiles, more than its render-to-texture pool of 30, so the drape is redrawn every moving frame.
  - `FOG_GROUND` / `FOG_HORIZON` pull the fog back at high zoom so far peaks stand clear.
  - Style `transition` is 0: a paint fade left the terrain's render-to-texture drape stuck on the old theme. `applyMapTheme` also frees the drape.
- Camera: wheel, trackpad and the zoom buttons move a target zoom that a critically damped spring follows (`Glide` in `smoothMap`); past zoom 7 the pitch lifts toward 68°. Spring omega 16 (light and quick); drag inertia deceleration 2600. MapLibre's own scroll zoom is off. Any other camera move stops the spring.

## Terra map engine (the default home map since 18 Dec 2026, WebGL2)

An original, dependency-free WebGL2 terrain engine for the home map, in `src/terra.js` (one IIFE: the `Terra` class, `TerraMarker` and a small `mat4` kit `M`; its `glsl-terra-*` shaders are in `src/shaders.js`). Since 18 Dec 2026 it is **the default**; MapLibre is the fallback, loaded only with `?engine=maplibre`, without WebGL2, or when Terra throws while starting (then `startMapLibre()` clears `#map` and starts MapLibre), so the two never run together. Terra exposes the subset of MapLibre verbs the app uses (`getCenter/Zoom/Pitch/Bearing`, `project`, `jumpTo/easeTo/flyTo`, `on/once/off`, `setPaintProperty`, `setSky`, `addSource/addLayer/getLayer`, `addImage`, markers), so `initMap`, `smoothMap`, `mapGradeTo` and `applyMapTheme` change very little — each new branch is guarded by `window.ENGINE_TERRA` or `map.isTerra`.

- **Bundled overview mosaic.** `tools/make-mosaic.js` (pure Node, its own PNG decode/encode on `zlib`) stitches the z7 Terrarium tiles for lon 70-98°E, lat 25-38N into one lossless PNG, `assets/terrain/overview-z7.png` (2816×1536, ~5.5 MB) with an `overview-z7.json` of bounds and tile extents. The page loads lossless `.bin` copies made by `tools/pack-terrain.py` (about a quarter smaller; the script and `tests/speed.test.js` check that every byte is the same). RGB is byte-exact, so the Terrarium encoding (`R*256 + G + B/256 - 32768`) survives and heights are read back on the CPU for `project`/`heightAt`. The whole range draws as a finished picture on the first frame — **no tile streaming** for the overview.
- **Heights never pass through a canvas** (23 Dec 2026). Tiles and mosaics store a height in the red, green and blue of a picture. Until now they were drawn on a canvas and read back with `getImageData`. Safari's fingerprinting protection adds up to 3 steps of noise per channel to every canvas read ([WebKit source](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/html/CanvasNoiseInjection.cpp)), and one step of red is 256 m: the owner's iPhone showed needles all over the ground. `src/heights.js` decodes the PNG tiles itself (`DecompressionStream`, then the row filters), and the bundled files are our own format. In Node on this machine: a tile about 3 ms, the soft ground 9 ms, the half one 30 ms, all in the tile worker (`src/tiles.js`). A browser without `DecompressionStream` (Safari before 16.4, which has no such noise) gets MapLibre and the canvas read in the panorama. The trek films (`unpackGrid`, `assets/treks/*/heights-*.bin`) do the same. There one wrong residual shifts every height right of and below it. A film needs `DecompressionStream` (Safari 16.4). Tests: `tests/exact-heights.test.js` and `tests/trek-heights.test.js` add the noise (`tests/noise.js`) in headless Chromium.
- **Soft first, then sharp** (22 Dec 2026). The map opens on `overview-z7-soft.bin` (704×384, 211 KB, asked for by `src/early.js`): `ready`. The half mosaic (1408×768, 1.1 MB) is asked for when Terra starts, goes up in bands (`_sharpen`, `_stepBands`) and the ground shader blends the heights over half a second (`uSoft`, `uSoftK`): `sharp`. Not during a flight or a dive. The close-up patch, the pins and the camera switch at once. Then come the surround and, on larger screens, the full mosaic.
- **World.** Web Mercator in metres (`mercX = R·lon`, `mercY = R·asinh(tan lat)`); height is scaled by `sec(lat) = cosh(π(1−2v))` so relief matches the horizontal mercator scale. A per-frame origin keeps coordinates near zero for float precision.
- **Ground.** A uniform grid mesh (640×300 quads, override with `window.TERRA_MESH`), built once. The vertex shader samples the height texture (centre + east + north forward differences) for a gentle low-exaggeration normal; every view change is a uniform, nothing re-meshes. The fragment shader reads an elevation→colour ramp texture, adds soft hillshade, shadow/highlight tints, optional contours, distance fog, and a `grade` grey-film uniform.
- **Sky.** A full-screen triangle with a two-colour vertical gradient (`uTop`/`uHorizon`), drawn first with depth off.
- **Overlay.** Route, contours, rivers and place labels are drawn on a 2D canvas on top, projecting coordinates to the terrain each frame; a small expression evaluator handles the style's `interpolate`/`get`/`case`/`match`.
- **Themes** are the same two as the app — light **Ink & Mist** (warm paper, pale ink-wash ranges, fine ink lines) and dark **Summit Noir** (moonlit snow and stone since 22 Dec); since PR 45 the light *panorama* uses the Dawn palette (`GL_THEMES.dawn`) — carried entirely as ramp/hillshade/sky/grade uniforms, so a theme or grade change never re-renders on a worker.
- **Camera.** A spring camera (half-life exponential smoothing) follows wheel/drag and `easeTo/flyTo` targets; panning, zoom and fly height never touch a worker.
- **Framing (Dec 2026 fix).** The camera never shows past the bundled picture (`this.art`, taken from the mosaic's json). `_fitLimits()` (on every resize) sets `minZoom` so the range just fills the screen (landscape: whole width and height, with `Terra.NORTH` extra room for the tilted top; portrait: the range's length ×1.6 closer), and `_clampLL()` stops the centre where an edge would reach the screen border. Every move path (`jumpTo`, `easeTo/flyTo`, wheel `_zoomTo`, drag/coast `_panMetres`) goes through it. The ground shader fades the last 7 % (east/west) and 12 % (north/south) of the picture into the sky colour, so where an edge does show (a tall phone, steep pitch) it melts instead of ending in a hard rectangle. Before this, the cloud scroll on the landing zoomed the hidden map out to `minZoom` 3.6 around the cursor, leaving a small rectangle slid into a corner. `jumpTo` and zero-duration `easeTo` now also wake the draw loop.
- **Context loss.** `_initGL` creates every GL object fresh (programs, VAOs, buffers, height texture **and the ramp texture**), so on `webglcontextrestored` it rebuilds the lot; readiness is tied to the CPU height array. (The ramp texture is kept across frames, so `_initGL` nulls its stale handle first — otherwise it would be reused from the dead context and sample black.)
- **Scope.** M0 (overview picture + camera + MapLibre-verb adapter), M1 (themes, overlays, markers), M2 (streamed z8-z12 detail, free camera down to the ground, phone gestures), M3 (app features on Terra), M4 (Dive in through a mist veil, both ways) and M5 (Terra default, MapLibre lazy fallback, reference images in `tests/golden/`, theme-switch check). Proof per brief §11 point: `docs/terra-acceptance.md`.
- **Extra detail patches** (23 Dec 2026). The main patch (5x5 tiles, z8-z12) takes its level from the zoom, which fits the ground at the distance of the point looked at. In a low, tilted view the ground below the eye is up to ten times nearer and the horizon far past the patch, so more patches of the same kind lie along the view (`_extra`, `_stepExtra`): up to two finer ones, as fine as the nearest visible ground asks for, and z10 and z8 once the horizon is in view (pitch above 65). Each starts just behind the eye, uses that level's own ring texture, and loads only tiles that can be on screen. `_patches()` lists them coarse to fine. The coarsest melts into the overview by height, as before; a finer one keeps its heights and fades as a picture over the coarser one (`uFade`). Every finer patch gets a nearer slice of the depth range (the eye is over every finer patch, so a line of sight leaves the near ground before it reaches the rest; the main patch leans toward the eye as far as that takes), and coarser ground is left out under a patch's solid part (`uFineR`), or its lumps would stand above the real ridges. Patches move in whole cells of their mesh, so ridges don't crawl while the map slides. Not during flights, and Dive in switches them off (`onePatch`).
- **Close-up looks.** Light: `Terra.CLOSE_LOOK = 'dawn'` (`&close=ink|paper|dawn`). Dark has one look at every height, snow and stone (next point). A switch to dark puts the sun back to the moon (`Terra.MOON`) and drops the light theme's hour mist.
- **Snow and stone** (dark, owner's pick 22 Dec 2026, "A Moonlit, no lines"). `glsl-snowstone-lib` colours the ground of the map *and* the panorama from height, slope and noise; nothing is downloaded.
  - *Ground:* plain, forest, stone, pale stone by height; snow above a line that climbs from the wet southern face to the dry plateau (`rkSnowLine`, the same rule as `snowLineAt` in `src/pano.js`), less on steep faces. Steep rock gets ribs down the fall line (noise on two upright planes).
  - *Two programs:* the ground shaders are built with `ROCK` defined (dark) or without (light), and a start waits only for the look on screen (`_useLook` in `src/terra.js`, `startGround` in `src/pano.js`). The other look is built at a theme switch: the last picture stays on screen until the browser says it is ready (`_lookReady`, the top of `P.render`), so the switch does not freeze the page. It used to be built in the background a few seconds after the start, which is the likely cause of two pauses (136 and 151 ms) in an iPhone run on 22 Dec. In one program, the first version doubled the light start in software.
  - *Slow sunset (`P.setDusk`):* the day ground is drawn first, then the night ground over it with `blendColor` alpha = how far night has come, at equal depth (`invariant gl_Position`). The sun's shadows fade out before the controls change over, and the moon's fade in once baked.
  - *No shimmer:* each layer of noise fades out before it is smaller than two pixels (`px` = metres one pixel covers).
  - *Map:* the slope is read per pixel at every zoom. Until then the zoomed-out dark map was shaded from mesh corners about 7 km apart, which looked blurred. Slopes are drawn steeper from afar (`Terra.MOON.gain`). Under the close-up patch the overview takes the cheap path.
  - *Panorama:* the moon stands 125 degrees left of the main peak (`MOON_LEFT`), and the workers bake its shadows into the mesh. The mesh keeps `light` ('moon' or 'sun') and `moonAz`. After a theme switch `relight()` bakes the other light in the background; until it is there the ranges have no cast shadows, then they fade in (`LIGHT_MS`).
  - Colours: `noir.snowStone` in `design/tokens.json`. Tests: `tests/snow-stone.test.js`, `tests/tile-edges.test.js`.


## Phone performance kit (`?perf`, December 2026)

`perf/perf.js` loads only when the URL has `perf` (a one-line `document.write` loader in `<head>`, so it runs before any WebGL context exists). It watches from outside: it wraps the WebGL prototypes to count draw calls on `#map` canvases and estimate GPU memory (textures, buffers, renderbuffers, canvas buffers), runs its own `requestAnimationFrame` loop for frame times, and uses `PerformanceObserver` for tile requests and long tasks (MapLibre's tiles come from workers, so it counts `dataloading` events). A scripted camera run and a free-play recorder produce a report scored against `docs/phone-perf-checklist.md`. It runs the same on MapLibre and Terra. `perf/index.html` is the phone launcher. Test: `tests/perf-kit.test.js`.

## Landing: night cabin, clouds, postcards (December 2026)

A window seat over the range, then a scroll down through the clouds onto the map with pop-up stops. Original art and copy. It lives in `css/landing.css`, the `#lp-*` markup in `index.html`, `src/cabin.js` (the window) and `src/landing.js` (loaded last).

- **Flow:** `#lp-cabin` (a dark, grainy cabin with one tall aircraft window; no button) → scrolling pushes in to the window, clouds rise and close over it, then part from the middle onto the live map → a slow camera move and two coach marks (shown once, `himalaya-skyline-coached`). The scroll runs only as far as the full cloud (progress .62); the parting then plays by itself, and only once the map's style and tiles have loaded (15 s at most), so the map is never revealed half-drawn. Esc or End jumps to the cloud. Without WebGL2 the clouds are skipped.
- **Cabin (built for smoothness):** one WebGL2 canvas (`#lc-gl`) draws everything: the wall, the window (superellipse surround, reveal and pane, so it stays sharp at any zoom), the shade, the painting of Everest (see "The window and the flight"), the clouds (only where nothing can fly) and the grain. Every change is a uniform: nothing is laid out, resized or repainted while it moves, and the type above it only changes opacity and transform. Noise comes from a 256² tileable fbm texture built once on the CPU (R billows, G detail). Scrolling is virtual and eased, in the spirit of Lenis: wheel, touch (with a flick) and keys move a target that the view follows with frame-rate-independent damping, at the display's refresh rate. The canvas renders at up to 1.75x device pixels (1.5x on phones) and steps down by 15% when frames run past ~21 ms, stepping back up once they are fast again. Type: Forum, Pinyon Script, JetBrains Mono.
- **The window and the flight** (owner, 22 Dec: "fly right in and out"): the view outside is our own painting of Everest, made offline from the real heights by `tools/window/bake.py`, never a photo. The cabin keeps it still while the frame slides past. When the frame has left the screen (`FLY_AT` in `cabin.js`), Terra shows the same painting from the same camera and flies on to the whole range (`src/descent.js`). The wordmark (`#home-brand`) runs the same camera in reverse and the frame closes round the view.
  - *How it stays light:* four small pictures (about 335 KB on a phone, of which the window itself needs 109 KB). `everest*.webp` is the painting, `everest-depth` the distance of each of its points, `everest-above*` the same dawn from above with its relief (the cloud sea is part of the relief). The first is laid back over the ground it was painted from (a 25,000-point sheet that tears at ridges and melts at its sides), the second takes over as the camera climbs, then Terra's own ground. While the pictures hide the ground, it is not drawn, so the first half of the flight costs less than the map.
  - *The visitor is in control* (owner, 22 Dec: "very responsive to the touch or mouse feedback"; a flight that played by itself at an even pace was tried and turned down): one scroll drives the whole way, first the frame, then the camera (`Descent.go(map, share)`), in both directions, and it stays where the visitor stops. Wheel, touch, mouse drag and keys feed one target; a spring without bounce follows it (tight behind a finger, a little softer behind a wheel). Only End, Home, Escape and the map's name start a ride, and any touch takes over from it. After the landing the rest of a trackpad's sweep is swallowed, so it does not zoom the map.
  - *First visit only* (owner, 22 Dec): landing on the map once writes `himalaya-skyline-window` in localStorage (no cookie), and later visits open on the map (`openOnMap`). `readyFlight` fetches the flight's pictures after 3 s without a touch, so the wordmark can still fly back. `?intro` always shows the window.
  - *Hooks in Terra:* `setFlight(f)`. The page sets its place (`Descent.go`); the flight bends the camera (`camera`), tints haze and sky (`tint`, `sky`, `map` 0..1) and draws last (`draw`). At the end of the path the frame equals the map's own frame, so landing shows no jump.
  - *When it can't fly:* MapLibre, reduced motion, or pictures that fail four times in a row: the clouds close and part onto the map as they did before, both ways. A lost WebGL context rebuilds the flight (Terra's `restored` event).
  - *Repainting:* the camera constants in `bake.py` and `descent.js` must match. Test: `tests/descent.test.js`.
- **Contours:** `#topo-data` holds contours traced offline from Terrarium z7 tiles (400 to 5,700 m, Gaussian-smoothed, Douglas-Peucker simplified) as compact relative paths in a 1000-wide Web Mercator frame of 72-97.5°E, 25.8-37°N.
- **Hooks, by name:** the landing script joins the game through `GameHooks` (top of `src/game.js`), never by reassigning its functions: `GameHooks.selectVp` (a postcard replaces the old viewpoint card), `beforeSolve`/`afterSolve` (badge toast), `refreshHome` (earned markers, chip) and `goHome` (closes the postcard). `tests/game-hooks.test.js` fails if a file reassigns one of those functions again. It reads `map`, `selected`, `CUR`, `SAVE`, `VIEWPOINTS`.
- **Postcards:** photos in `assets/postcards/` (Wikimedia Commons, credited on the card) drawn through the SVG filter `#lp-inkwash` (greyscale, posterised washes mapped onto warm ink and paper, grain) and a pastel multiply wash. "Dive in" swoops straight from the map into the panorama (see "Warm builds and Dive in" above); the photo overlay is gone.
- **Summit badges:** earned when the viewpoint's `main` peak is solved, so they are derived from `SAVE.solved` and need no new storage.
- **Sound:** synthesised with Web Audio, no files: brown-noise wind with gusts, inharmonic prayer-flag chimes (D major pentatonic), a singing bowl, a slow open-fifth swell with an original horn call, and a bansuri-like flute playing raga Bhupali phrases far away (panned, valley echo, long reverb). On by default from the first tap or key (browsers allow audio only after one); the speaker button turns it off for the session; suspended while the tab is hidden.
- **Lettering:** titles are Forum (`--f-display`, weight 400, tracking .12em), for everyone. The Aa button that tried other faces is gone (owner, 22 Dec 2026).
- **Theme:** light by default; the moon/sun button (`.lp-theme`, top right on the map and in the panorama) calls `setAppTheme`, which saves `PREFS.themePicked` and themes the map atlas, contours, chrome and panorama together.
- Fonts come from Google Fonts; the system fonts take over offline.
- **Tests:** automated browsers skip the intro unless the URL has `?intro` (`?nointro` skips it anywhere). `tests/landing.test.js` walks the whole flow.

## Skyscape: altitude-aware sound for the dive (December 2026, dormant)

`Skyscape` (in `src/skyscape.js`, not loaded by the game page until the dive sound is switched on; the listening page `prototypes/altitude-sound.html` loads it) is the sound for the continuous dive from orbit to the valley that Terra M2 will bring. Nothing calls it yet. It is pure Web Audio synthesis like `Sound`, with its own buses, and can share `Sound`'s `AudioContext` through `Skyscape.create({ ctx })`.

- **Input:** `sky.set({ altitude, ground, exposure, speed })`. `altitude` is the camera height above sea level in metres; `ground` is the terrain height under the camera; `exposure` runs from 0 (deep valley) to 1 (bare ridge or summit) and decides water and bells against wind; `speed` (m/s) adds a rush of air. Call it every frame; it applies changes about 12 times a second with smoothed gain ramps.
- **Layers by height:** orbit (earth rumble) above about 16 km; the cabin hum of the window seat at 6.5-21 km, which also muffles everything outside through one low-pass; soft wind in the summit band (3.2-15 km, strongest close to exposed ground; low-passed at 950 Hz with no sharp whistle, because the owner found the first version piercing; gusts are slow, Alto's Adventure is the reference for calm); prayer flags and chimes near the ground at 2.7-6.4 km; yak bells (2.2-5.3 km), a stream (below about 5.6 km) and valley life in sheltered places: water drops into the valley echo, two or three people talking softly far off with the odd laugh, and a herd boy's call across the valley into a long mountain echo (voices are a sawtooth through three vowel formants, low-passed and reverbed so they stay distant). `Skyscape.mix(state, mood, cabinOn)` returns the levels as plain numbers, for meters or tests.
- **Epic theme:** an original horn tune (D E F# A B, so it sits on the drone) doubled an octave down over swelling strings on a D pedal, with soft timpani. It plays now and then below 14 km and on `sky.cue('epic')`, which the dive should call as it begins. Other cues: `'call'`, `'chatter'`, `'flute'`.
- **Score:** a high shimmer (A4 D5 E5 A5) that takes over as you climb, and a low voice by mood: `raga` (the owner's pick: tanpura Pa-Sa-Sa-Sa in D plus the far bansuri in Bhupali, panned and sent to the mountain echo), `sky` (the landing swell's open fifths held as pads, with the horn call now and then) or `none`. `sky.mood(m)` crossfades; `sky.cabin(false)` drops the hum.
- **Switching on with the dive:** create it when the dive starts, pass `Sound`'s context if `Sound.on`, then feed it the camera each frame. Keep `Sound`'s random gusts and chimes quiet while it runs, or the wind doubles.
- **Listening page:** `prototypes/altitude-sound.html` loads `src/skyscape.js` (so there is one copy) and has an altimeter dot, a 48 s automatic dive, three landing places and the mood choices. Test: `tests/skyscape.test.js` (mix checks plus offline renders of each zone for level and clipping).

## Outline look and camera stencil (December 2026)

- **Outline look** (`GLPano.style = 'outline'`; since 13 Dec only the camera stencil uses it, the panorama itself is always Shaded and the settings no longer offer a Look switch). Two full-screen passes after the terrain pass. `glsl-crest-fs` classifies each pixel once from the distance target: R = skyline (terrain with sky above or beside it), G = inner crest strength (vertical and side depth jumps; ridges within a few px under the skyline dropped), B = range focus, `smoothstep(OUTLINE_FOCUS)` of the crest point's height. `glsl-outline-fs` widens that map to a soft ~1.5 css px line with at most 7×7 reads of one texture (the first version re-derived every crest per neighbour, about 4× slower: 659 → 157 ms a frame in software GL). Paper: copper skyline, ink ranges, foothills faded to `OUTLINE_LOW`. Camera: copper skyline and only the highest crests (focus > 0.75), foothills hidden. Flow lines and snow are off in this look.
- **Camera stencil** (`Cam`, the camera button in the bottom-left corner). The camera stream is a texture the same compose pass samples: each buffer pixel's (azimuth, altitude) is turned into the rectilinear lens' tangent coordinates (pitched and rolled), so the outline matches the photo across the whole frame and not only in the middle. The view's width is set so the camera image covers the screen; the lens' long-side field of view (default 67°) is what a pinch calibrates.
- Pose: W3C `deviceorientation` (camera looks along −z of R = Rz(α)Rx(β)Ry(γ)); `deviceorientationabsolute` on Android, `webkitCompassHeading` learns the iOS offset. A one-finger drag adds a heading/pitch correction; the correction and lens width are kept in `localStorage['himalaya-skyline-cam']`. Lock stops drags from changing it.
- GPS: inside the Himalaya and more than ~1 km from the current spot, the outline is rebuilt at the GPS position (`def.here`), labelled with every listed peak within 230 km. Outside the Himalaya or without a fix, the current viewpoint stays.
- Redraws: a pose change (beyond ~0.02° of sensor noise) moves the view; a new camera frame alone (`requestVideoFrameCallback`) only re-runs the outline compose, since the terrain, distance and crest targets still hold.
- The shutter draws the GL frame plus the peak names into a JPEG (share sheet where supported, else a download).

## Persistence

Progress (solved peaks with points, total score, and marks) is kept in `localStorage` under the key `himalaya-skyline`. Display preferences (theme, visibility, label mode, contours) are under `himalaya-skyline-prefs`; the coach marks flag is `himalaya-skyline-coached`. The sound choice lasts for the browser session (`sessionStorage`). Reads and writes are wrapped in try/catch.

## Testing

- **Automated:** about 100 headless Chromium tests in `tests/` (software WebGL through SwiftShader, real Terrarium tiles). The browser of a test never leaves the machine: `tests/tile-host.js` plays the terrain host, downloads each tile once with retries and keeps it in `tests/.tiles`. No wait may give up before a minute or rest on a fixed time without a reason (`tests/no-blind-waits.test.js`). `cd tests && npm i && npm test` runs them all and prints a pass/fail table. CI (`.github/workflows/tests.yml`) runs every test on each PR in parallel shards and uploads the screenshots; `main` only accepts a merge when the **All tests** check is green. See `tests/README.md` and the test rules in `docs/engineering-principles.md`.
- **Timing:** software WebGL on a shared CI machine is 2-4x slower than a dev machine and varies run to run, so tests assert counts and states (draw calls, uploads, which code path ran), not times. Smoothness is judged on a real iPhone with the `?perf` kit.
- **Real terrain checks** (November 2026, still valid):
  - Nanda Devi decodes at **7,798 m** at z11 (true 7,816 m).
  - The Kausani skyline correctly shows Trisul, Nanda Devi, Nanda Devi East, Nanda Kot and Panchachuli.
  - Traced rivers sit in the valleys.
- **Viewpoint snaps checked on z12 terrain:**

| Viewpoint | Raw | Snap | Result |
|---|---|---|---|
| Gulmarg | 3,853 m | 300 m | 3,994 m (Apharwat gondola top ≈ 3,980) |
| Kala Patthar | 5,608 m | 300 m | 5,659 m (true 5,644) |
| Pangarchulla | 4,549 m | any | about 4,558 m (true 4,575–4,590) |
| Tiger Hill | 2,474 m | 300 m | 2,554 m (true 2,567) |
| Kausani | 1,703 m | 900 m | 1,878 m (ridge ≈ 1,890) |
