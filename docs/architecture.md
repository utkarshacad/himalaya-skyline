# Architecture on one page

Read this first, then `docs/technical-design.md` for the part you touch. Last checked 23 Dec 2026.

## The shape

A plain-file site: no build step, no bundler. MapLibre is the only outside library, and it is only a fallback. `index.html` holds the page's HTML, a Content Security Policy and a list of `<script src>` tags; the policy lets no script in the page itself run. Every script is a **classic script**, so all of them share one global scope, and a file may use only names from files loaded before it while it loads. Order matters.

| Order | File | What lives there |
|---|---|---|
| 0 | `src/early.js` | In the head, before the style sheets: paper or ink while the page loads, the pinch guard, the `?perf` kit and the panorama test for a phone (`?panotest`, `perf/pano.js`); starts the download of the home map's small first ground (`takeEarlyGround`), and `fetchWhole` |
| 1 | `src/tokens.js` | `DESIGN`, built from `design/tokens.json` (`node tools/build-tokens.js`) |
| 2 | `src/util.js` | `clamp`, `easeIO`, `glideIO`, `fmtM` (one copy each) and `TEST_HOOKS` |
| 2 | `src/ground.js` | The heights of a viewpoint from one file (`assets/ground/<id>.bin`, made by `tools/pano/bake-ground.js`), and every listed top lifted to its surveyed height |
| 2 | `src/buttons.js` | `Paper`: the cut-paper buttons of the whole game and the trek films (`face`, `dress`, `pill`, `strip`), their drawings (`ICON`) and the small movement on a press; looks in `css/buttons.css` |
| 2 | `src/heights.js` | Reads heights from the terrain files itself (`pngPixels`, `unpackHeights`), never through a canvas; also pasted into the tile worker |
| 3 | `src/shared.js`, `mesh.js` | Maths shared with the render worker. These use `var` on purpose, because the worker `importScripts` them |
| 4 | `src/shaders.js` | Every GLSL program as `window.GLSL[id]` |
| 5 | `src/tiles.js` | `Tiles`: the one downloader of terrain tiles, for the map, the panorama and the exploded view; its worker, the device store, the time limits |
| 5 | `src/terra.js` | `Terra`: the default home map (WebGL2), as one IIFE |
| 6 | `src/topo-data.js` | `VIEWPOINTS`, sections, rivers, `TOPO` contour data |
| 7 | `src/pano-slide.js` | `PanoSlide`, `PANO2`: the panorama's finished picture kept in tiles, so a turn slides it and a zoom scales it (for everyone since 28 Dec; `?pano=1` is the old way, the backup) |
| 7 | `src/pano.js` | Helpers, `Motion` (springs), terrain streaming, `PanoCam` (the camera), `GLPano` (the GPU panorama), `SAVE`, `PREFS`, `CUR` |
| 8 | `src/rivers.js` | Rivers in the panorama (switched off for now) |
| 9 | `src/peak-names.js` | `PeakNames`: the smaller names between the game's own peaks, from `assets/data/names/`, made by `tools/names/` |
| 9 | `src/pano-ui.js` | Labels, info bar, mini map, fly-up (`flyGL`), fly-in, `Ripple`, input |
| 10 | `src/calm.js` | `Calm`: small ambient movements (stars, far plane, compass needle, the postcard's paper corner) |
| 10 | `src/sky-times.js` | `SkyTimes`: when the sun and moon stand clear of the ridge, any day (a tap on the place's name); loads `src/vendor/meeus.min.js` then |
| 11 | `src/sound.js` | `Sound`: every sound, made in code |
| 12 | `src/game.js` | The quiz, loading a viewpoint, `GameHooks`, the one animation loop `tick` |
| 13 | `src/flags.js` | `Flags`: prayer flags across the photo of a won postcard |
| 14 | `src/last-light.js` | `LastLight`: the slow sunset when the panorama switches from light to dark |
| 15 | `src/phone-pose.js`, `src/camera-stencil.js` | `PhonePose`: where the phone points (compass and tilt); `Cam`: the live phone camera behind the copper outline |
| 15 | `src/phone-turn.js` | `PhoneTurn`: a tap on the compass and the panorama turns with the phone (touch screens) |
| 16 | `src/home-map.js` | The home map around the engine: `map`, `selected`, markers, place labels, the MapLibre fallback; starts the map |
| 17 | `src/test-hooks.js` | `window.__game`, for tests only |
| 18 | `src/dive.js` | `Dive`: the camera move from the map down into a viewpoint's panorama |
| 19 | `src/treks.js` | `Treks`: the trek list, the trails on the map, the flight into a trek's film |
| 20 | `src/search.js` | `Search`: the search field on the map; names from `assets/data/places.json` (made by `tools/names/places.py`), coordinates, and the flight to any spot (`def.place`; its names and first direction: `PeakNames.survey`) |
| 21 | `src/peak-fly.js` | `PeakFly`: the flight from the open panorama to the top of a mountain in view, drawn from the ground on screen (`PanoCam.go` moves the eye), and the way back |
| 22 | `src/in-view.js` | `InView`: the "What can I see?" list, and a tap on a mountain itself |
| 23 | `src/offline.js` | `Offline`: saves a hike on the device (the site's files and the tiles around its places) for the trail; `sw.js` hands the site back without a connection and is installed only then |
| 24 | `src/landing.js` | One IIFE: the opening view, postcards, the thread of places with its beads, keys |

Styles: `css/fonts.css` (self-hosted fonts), `css/app.css` (layout and the token variables), `css/landing.css` (postcards, treks, badges).

Loaded late: `src/exploded.js` (`Exploded`, the exploded mountain behind the panorama's layers button). `loadExploded()` in `pano-ui.js` fetches it once the map shows, or at the first tap. Other files must not assume `Exploded` exists.

Not loaded by the page: `src/worker.js` (the render worker; `makeWorker()` in `pano.js` builds a `blob:` that imports it with the shared files) and `src/skyscape.js` (dormant dive sound, used by a prototype).

## Two views, one app

- **Home map.** `window.ENGINE_TERRA` picks the engine. Terra is the default: it draws the whole range from one bundled height picture. MapLibre loads only with `?engine=maplibre`, without WebGL2, or if Terra fails to start. Both are used through the same small set of MapLibre-style calls on the global `map`.
- **Panorama.** Opens at a viewpoint (`enterViewpoint`, `showPlay`). Terrain tiles are fetched and sampled by workers, `mesh.js` builds a polar mesh once per viewpoint, and `GLPano` draws it. Every pan, zoom or height change is a uniform, never a re-render on the processor. Without WebGL2 the older strip renderer runs (`docs/fallbacks.md`).
- **Dive.** The hand-off between the two (`Dive.into` in `dive.js`, `Terra.prepareDive`) with the mist-veil look.

## How files talk to each other

- **Every piece of state has one owner: the file that declares it.** Other files may read it, but change it only by calling the owner. `tests/cross-writes.test.js` counts the changes that break this (it cannot see one made through another name), and the count is zero: keep it there. Do not add new globals; put new state inside the module that owns it.

  | To change | Call | In |
  |---|---|---|
  | Where the panorama looks: `view`, `fovTarget`, `eyeOff`, `eyeTarget` | `PanoCam.look`, `.lens`, `.eye`, `.zoomTo`, `.flyTo`, or the smooth moves `animateTo`, `setFov`, `setEyeOffset` | `pano.js`, `pano-ui.js` |
  | The open viewpoint `CUR` | `openViewpoint` | `pano.js` |
  | The next picture | `requestDraw`, or `viewMoved` after a camera move | `pano.js` |
  | The panorama's look | `GLPano.setStyle`, `.setArt`, `.setCam`, `.reveal`, `.showAll`, `.fade` | `pano.js` |
  | The chosen viewpoint `selected`; whether a dive is running (`Warm.diving`) | `markSelected`; `setDiving` | `home-map.js`, `game.js` |
  | Settings `PREFS`, answers and marks `SAVE` | `setPrefs`, `saveSolved`, `toggleMark` | `pano.js` |
  | The map-to-panorama reveal `intro`, the climb `flying` | `beginReveal`, `sweepReveal`, `endReveal`, `cancelMoves`, `resetPanoUi` | `pano-ui.js` |
- **Hooks, not patches.** `landing.js` loads last and joins the game through `GameHooks` (top of `game.js`): `refreshHome`, `selectVp`, `beforeSolve`, `afterSolve`, `goHome`, `enterVp`, `treks`. Never reassign another file's function. `tests/game-hooks.test.js` fails if someone does.
- **The frame loop.** `tick` in `game.js` runs only while a panorama is showing. It sleeps on the home map and wakes when `#play` loses its `fade` class. Terra has its own loop and also sleeps when nothing moves.
- **Start-up order.** What the first map picture does not need waits for it: `lateStart` in `home-map.js` runs after the map's `load` and calls `GLPano.prepare()` (builds the panorama's shader programs in the background and draws each once, so the first dive does not stutter) and `loadExploded()`. A new heavy thing goes there, not at file load. `tests/speed.test.js` checks it, and also the weight of the first pictures and that no CSS rule uses `backdrop-filter`.
- **Lost graphics context.** Terra, the panorama and the fly-up each handle `webglcontextlost` and rebuild on `webglcontextrestored`. (`Exploded` handles the loss only: it asks the user to reopen it.) A new drawing surface must do the same (`tests/gl-recovery.test.js`).
- **Test hooks.** `window.__game`, `__terra`, `__landing` and friends exist only when `TEST_HOOKS` is true: a WebDriver browser (every test) or `?test` in the address. Visitors get none (`tests/test-hooks.test.js`). Production code must never read them.

## Data

`assets/data/peaks.json` is the one source for peak facts; `node tools/sync-peaks.js` copies positions into `VIEWPOINTS`. Terrain comes from public Terrarium tiles at run time and from the lossless `assets/terrain/*.bin` height files for the home map (`tools/make-mosaic.js`, then `tools/pack-terrain.py`). Trek films are data in `assets/treks/<trek>/`, built by `tools/trek/`.

## Tests and CI

`cd tests && npm i && npm test`, or `node <name>.test.js` for one. Tests drive the real page in headless Chromium (`tests/harness.js`). A pull request runs a quick set (`tests/pick-tests.js`); the whole suite runs after a merge to `main`. Rules for code, tests and review: `docs/engineering-principles.md`.

## Where to put things

| You want to | Go to |
|---|---|
| Change a colour, font, size or easing | `design/tokens.json`, then rebuild tokens |
| Add a viewpoint or peak | `assets/data/peaks.json`, then `tools/sync-peaks.js` |
| Change how the panorama looks | `GLPano` in `pano.js`, shaders in `shaders.js` |
| Change the home map | `terra.js` (and `home-map.js` for markers, labels and the fallback) |
| Change the dive | `dive.js` |
| Add a trek, or change the Treks list or the trails | `treks.js` (its postcard is in `landing.js`) |
| Add a title-screen or postcard feature | `landing.js`, reaching the game only through `GameHooks` |
| Add or change a button | a drawing in `ICON` in `buttons.js`, then `class="rb" data-ic="name"` in the page, or `Paper.dress(button, 'name')` from code |
| Add or change a sound | `sound.js` |
| Change the camera stencil | `camera-stencil.js` |
| Add a small shared maths helper | `util.js` (page only) or `shared.js` (page and worker) |
