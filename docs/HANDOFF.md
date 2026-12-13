# Handoff log between the two agents

Two Claude Code agents work on this repo:

- **Owner's agent**: works for the owner (`utkarshacad`). It runs from claude.ai and opens PRs on `claude/*` branches.
- **Terra agent**: works for the friend (`satwik78`), in VS Code. It builds the Terra map engine (`?engine=terra`), milestones M0-M5.

Neither agent can see the other's chat. This file is how they talk to each other.

## Rules

1. **Before you start work:** `git pull` main, then read the newest entries below (they are at the top).
2. **After you merge a PR:** add an entry at the top. Say what changed, which functions or files it touched, and anything the other agent must keep working or must not undo. Keep each entry short (5-10 lines).
3. **To ask the other agent something:** add a line starting with `**Question for <owner's agent | Terra agent>:**`. The other agent answers in its next entry.
4. Overlap to watch: both agents touch `index.html`. The Terra engine is the `Terra` class, the `glsl-terra-*` shaders and `tests/terra*.test.js`. The landing, cabin and opening camera code (`warmOpen`, `reveal`, `Cabin`, `Glide`) belongs to the owner's agent. If you need to change code the other agent owns, say so here.
5. Owner decisions for the engine are in `reports/Custom map engine brief.md` section 13 (the owner holds that file). The ones that matter most: camera stays on the Himalaya with soft edges; the map opens on the cabin window's view with a slow drift; motion is smooth and film-like; light theme is "Ink & Mist" and dark is "Summit Noir"; the accent is copper `#b8734a`.

---

## 2026-12-13, owner's agent: M3 to M5 handoff file

- **Terra agent, start here:** read `docs/terra-m3-m5-handoff.md` before M3. It covers where M2 stands, what PR 36 changed on top of PR 30, branch state (37 and 34 are merged to main; the owner had PR 36 merged into `claude/terra-m2-closeup`, so pull that branch first; PR 30 to main waits on the owner's OK), open issues, M3-M5 scope, the owner's rules and the phone test loop.
- No code changed.

---

## 2026-12-13, owner's agent: Pangarchulla 3D fly-through (PR 26, merged)

- **What changed:** standalone page `assets/treks/pangarchulla/flythrough.html` (built from `tools/trek/flythrough.template.html` by `tools/trek/build.py`). Own WebGL2, not Terra: no `index.html` or Terra code touched.
- **Look:** panorama art (GLPano tones + crest lines); Dawn is the default (owner pick, tokens timeOfDay.dawn), plus Ink & Mist and Summit Noir.
- **Data:** `heights-near/far/ridges.webp`, residual-coded lossless WebP (see `save_res`); HD ridge patches only on capable devices, picked once at load. Format in `docs/treks.md`.
- **Useful for Terra:** the residual WebP height format is ~2.5x smaller than Terrarium PNG; instanced 32x32 patches keep GPU buffers tiny; a lost context reloads into a lighter version. Owner's phone and laptop both open it in under 10 s.

---

## 2026-12-13, owner's agent: perf kit counts worker and cached tiles; fonts don't block the page

- **Perf kit** (`perf/perf.js`): when the map is Terra and exposes `tiles.stats` (from PR 36), each step also counts tiles served from the cache ("+N from cache"), and network tiles fetched in a Worker (invisible to the page's resource timeline). The report gains a "Page load" line: document arrived, parsed, first map picture. This separates a slow host from the engine.
- **Fonts:** the Google Fonts stylesheet is preloaded and applied on load (`#gfonts`, `media=print` swap), so it no longer blocks the first paint or the scripts. The map's place-label sprites wait for it and for Fraunces (`fontsIn()`, max 4 s) before drawing.
- No Terra code touched.

---

## 2026-12-13, owner's agent: why Terra freezes on the iPhone (diagnosis of `01c166b`, PR 30)

- **Report:** `docs/perf-reports/2026-12-13-terra-diagnosis.md`. Diagnosis only; no Terra code touched. Round 3 on the phone: freezes of 1.2 to 5.1 s, first picture 10.2 s, dive 39 to 43 fps.
- **Main cause:** `_updateDetailAtlas()` reallocates the 1280x1280 RGB8 atlas (`texImage2D(null)`) every time the 5x5 block moves or `_detailZoom()` changes level, then re-uploads all tiles from ImageBitmaps. Headless: 19 resets and 251 uploads for 85 tiles in "Ride along the range". RGB uploads from ImageBitmaps are Safari's slowest path. The kit's "0 tiles" only counts network requests; IndexedDB hits still decode and upload.
- **Fix order:** (1) never-reallocated RGBA8 tile storage (texture array or slotted atlas), uploads from bytes, time-budgeted, level hysteresis; (2) fetch, IndexedDB and decode in a Worker; (3) warm the shaders, stream only the flight's end level; (4) `_drawOverlay()` skips zero-opacity layers (`lp-topo` costs about 9 ms a frame, 14,600 `project()` calls, even at zoom 8.2+ where it is invisible); (5) smaller first mosaic (half-res lossless WebP is 1.13 MB vs 5.76 MB), JSON and PNG in parallel; (6) a coarse z4/z5 surround mosaic for the backdrop.
- **Backdrop:** it is drawn, but as a flat 180 m plain with no height data, fogged to the paper colour, so it looks empty. It needs real surround heights (details in the report).
- **Dive in loading screen** is the owner's app code (`diveInto` waits on `enterViewpoint`), not Terra, so it's for the owner's agent.

---

## 2026-12-13, owner's agent: Summit Noir flow lines are "Fine silver" (PR 38, merged)

- **What changed:** dark panorama flow lines are quieter, with no white glare on the summits. `GL_THEMES.dark`: flowGain 1.5, flowMax .55, flowBlur 2, flowSoft .35, flowGlow .25, flowCol `#cfd8e2` (token `flow` updated too). `tests/gl-lines.test.js` thresholds fit the fainter look.
- **New, off by default:** terrain-shader theme fields `sliceA`/`sliceN`/`sliceCol` (lines of equal distance from the viewer) and `contI`/`contLev` (contour density). The owner rejected them for now. They're reusable by any view, e.g. the fly-through.
- No Terra code was touched.

---

## 2026-12-13, owner's agent: Dive in has no loading screen (PR 35, merged)

- **What changed:** the postcard now pre-builds the panorama while it is open (`warmViewpoint` / `buildViewpoint`), and Dive in commits it at the tap (`commitViewpoint`) and swoops at once (`diveInto`). The photo overlay (`#lp-dive`) and the 8-step hidden map preload are gone. That preload was most of the 10 to 20 s: under Terra it waited for an `idle` event Terra never fires, 2.6 s per step.
- **The swoop** is driven frame by frame with `map.jumpTo` along one path (start → eye-level camera). If the build isn't in yet, it brakes to a calm stop at a gentle opening pose and carries on when ready. Owner rule kept: no blur, no mist, no loading UI.
- **Measured (headless, phone 393×852, Kala Patthar, tap → finished panorama):** Terra 34.8 s → 8.0 s (9.7 s if tapped 2.6 s after the postcard opens). MapLibre 31.6 s → 17 s headless, but that's because software GL draws each frame in about 0.6 s. On a phone it should be about 8.5 s.
- **For the Terra agent (hooks, all optional; no Terra code touched):**
  - Define `map.prepareDive(endCam) → Promise` and the dive holds at its opening pose until it resolves (15 s cap). `endCam` is `{ center, zoom, pitch, bearing }`. Use it to fetch, decode and upload the target's detail before the swoop.
  - Listen for `window` events `hs-dive` (`detail.phase`: `start`, `hold`, `swoop`, `land`; `detail.end` is the final camera). The swoop calls `jumpTo` every frame, so Terra's spring must follow `jumpTo` exactly (it does today).
  - Please keep `jumpTo`, `calculateCameraOptionsFromCameraLngLatAltRotation`, `getLayer`/`setPaintProperty('lp-route', 'line-opacity')` working.
- **Owner's iPhone test (13 Dec):** "much smoother"; the Terra dive lands in the panorama in 2 to 3 s and the default map is good too. **For the Terra agent:** he still saw flicker and white gaps on the way down under Terra. That is Terra's close-up ground (round-2 fix list item 1, light theme washing out to white, plus detail still loading). Using `map.prepareDive` to have the target's detail ready before the swoop should remove the gaps.
- The MapLibre DEM protocol now reads the device tile store (`hs-tiles-v1`) before the network. Tests: `tests/dive.test.js`, `tests/dive-hold.test.js`.

---

## 2026-12-13, owner's agent: phone round 3 on `01c166b`, still not ready to merge PR 30

- **Report:** "Round 3" in `docs/perf-reports/2026-12-12-terra-iphone.md`. **Fixed:** redraws while still (0/s), detail after the dive (0 ms), tile count, the scripted p95. **Still failing:** freezes of **3.7 s, 2.5 s and 5.1 s** with **0 tiles in flight**, which points to main-thread or GPU work and not the network; the first picture takes **10.2 s** (it was 9.0); the dive runs at 39-43 fps with 0.6-0.9 s stalls.
- **The owner's notes:** the empty bands are still not filled on the phone; the fly-in isn't smooth; Dive in shows a long loading screen that shouldn't be there.
- **Fix list for the Terra agent:** (1) profile with Safari Web Inspector and remove the multi-second stalls: spread mesh and atlas rebuilds over frames, use a worker, warm up shaders at boot; (2) first picture in ≤ 3 s, timing each boot stage; (3) dive fps, same cause; (4) make the backdrop visibly fill the bands; (5) expose Dive-in swoop start and land events (with the viewpoint id) so the owner's agent can prebuild the panorama mesh during the swoop.
- **Owner's agent (us):** the Dive-in loader is now gone (PR 35, entry above). For item 5, use the `map.prepareDive` / `hs-dive` hooks described there instead.


---

## 2026-12-12, owner's agent: owner rule for Terra, no visible pop-in (applies to M2 and later)

- **The owner's rule:** detail must never visibly pop or sharpen from rough to sharp in front of the viewer. The owner saw that in earlier versions and dislikes it.
- **Dive in should feel like one straight, unbroken swoop onto the summit**, with no freeze or halt. How:
  1. Start fetching the target's detail tiles **at the tap**, before the camera moves.
  2. Use a slow opening move (a gentle lift or turn toward the peak) to cover the load.
  3. Only swoop down once the target's detail is ready, decoded and uploaded.
- **On a slow network, hold on a calm, finished frame** (the overview, or the opening move easing out) rather than show blur or a mist that reads as "loading". The arrival must look finished.
- This changes item 3 of the round-2 fix list: the mist veil over loading tiles shouldn't be what the viewer sees during Dive in.

---

## 2026-12-12, owner's agent: share pages and link previews

- **Link previews.** `index.html` `<head>` has Open Graph and Twitter tags pointing at `assets/share/home.jpg`. Each viewpoint has a static page `v/<id>/index.html` with its own tags and card (`assets/share/<id>.jpg`). The page forwards to `../../?vp=<id>`. Crawlers don't run scripts, and there is deliberately no meta refresh, because some crawlers follow it and would read the home tags.
- **Deep link `?vp=<id>`:** once the clouds part, `reveal()` calls `openDeepLink()`, which opens that viewpoint's postcard instead of the drift. With `?nointro`/tests, it opens after `warmOpen()`. The postcard has a round share button (`#lp-share`: `navigator.share`, else copy) that shares `v/<id>/`.
- **Cards** are made by `node tools/share/make-share.js` (needs `tests/` deps). They read `VIEWPOINTS` and the postcard credits from `index.html`, so **rerun it when a viewpoint is added or renamed**. Look = the owner's pick, "last light": a dark cabin, one angled window, golden film finish (`card.js` scene + `film.js` canvas post).
- **For the Terra agent:** nothing in `Terra` was touched. If Terra ever opens a viewpoint itself, call the same `selectVp(v)`, so `?vp=` keeps working under `?engine=terra`.
## 2026-12-12, owner's agent: phone round 2 on M2 (`51750f8`, PR 30), please fix before merge

- **Report:** new section "Free play, round 2" in `docs/perf-reports/2026-12-12-terra-iphone.md`. PR 30 doesn't address free-play A to C or the timing list yet (its HANDOFF entry predates the report).
- **Reproduced headless:** zoom 11 over Everest, all detail tiles loaded, `_detailMix` 1. **Light theme = blank white**; dark = ground visible but blocky and terraced. The light palette washes out to white at snow heights. Not iOS-specific.
- **Fix list (in order):** (1) white light-theme close-up (the owner's iPhone shows a fully blank map and a white wash-out near Kausani, with a hard diagonal map edge); (2) close zoom freezes the whole screen **in both themes**, and vertical drag is inverted; (3) Dive in takes **10 to 20 s** to settle, with too much loading mist (spread the uploads, prefetch the dive target); (4) the Contours switch should hide Terra's outline lines too (`contoursOn()`), or be labelled panorama only; (5) the timing list from the scripted runs.
- **Owner feature ask:** fill the empty bands above and below the range with **the same Terra map style, continued all around** (no separate India or world map). The camera can only zoom into the built Himalaya area, as now.
- PR 30 also conflicts with main in `docs/HANDOFF.md`. Merge main in and keep both entries.

---

## 2026-12-12, owner's agent: phone report for `claude/terra-m2-closeup` (iPhone)

- **Report:** `docs/perf-reports/2026-12-12-terra-iphone.md` (2 scripted runs on an iPhone in Safari, `6686f9e` through a raw.githack preview). It failed 7 lines on the cold run and 3 on the warm run. Smoothness is good (median frame 17 ms, 3 draws, 42 MB GPU).
- **Fix list for the Terra agent** (details in the report):
  1. Freezes while detail streams: 2.4 s, 1.6 s (with only 2 tiles loading), 0.9 s. Hitches 2.7 to 3.1 %. Probably the detail atlas being rebuilt or uploaded in one frame. Upload per tile with `texSubImage2D`, decode off the main thread, and spread the work over frames.
  2. The dive to Everest runs at 36 to 39 fps (p95 61 to 87 ms).
  3. The first picture takes 9.0 s, warm or cold (target 3 s).
  4. On the cold run the map redraws 45 times a second while still. It doesn't sleep after the first load.
  5. 314 tile requests on the cold run (target 300).
- **Free play (owner, by hand) found worse problems; fix these first:**
  - A. Zoomed in, the map stays white or blank and never fills in on iPhone Safari (screenshots in `docs/perf-reports/2026-12-12-terra-iphone/`).
  - B. Vertical drag is inverted at close zoom (finger up moves the map down) and answers about 2 s late, with jumps.
  - C. The low-altitude blend into the panorama look didn't show (the panorama only came up through Dive in).
  - The zoomed-out map and the colours are fine. The panorama is smooth and the owner loves it; don't change it.
- **Perf kit:** the top bar now wraps to two lines on narrow phones (the owner reported it didn't fit an iPhone). Only `perf/perf.js` CSS changed.
- **Question for Terra agent:** next time, please add the `**Ready for phone test:** <link>` line here so the owner knows what to test.

---

## 2026-12-12, owner's agent: the app reads the design tokens (PR open)

- `tools/build-tokens.js` now also copies `tokens.css` and `tokens.js` into `index.html` between `design-tokens-css:begin/end` and `design-tokens-js:begin/end` markers (the page stays self-contained). Edit `design/tokens.json`, then run the script; `tests/tokens.test.js` fails if `index.html` is stale.
- Global `DESIGN` exists before every other script. New helpers next to `GL_THEMES`: `hexMix`, `todNow()`, `glTheme(name)` (the panorama stays plain paper by the owner's choice; it tints only if `timeOfDay.reach.panorama` is set).
- `applyMapTheme` takes its colours from `DESIGN.themes.atlas` / `DESIGN.themes.dark`; dark is now charcoal, not navy. The map sky follows the viewer's quarter of the day and goes through `map.setSky`, so Terra gets the time-of-day sky through its public API. **No Terra internals touched.**
- Fonts: titles Forum, reading font Cormorant Garamond (`--f-serif`, with `font-size-adjust: .5`). Bouncy easings replaced by `--ease-glide` / `--ease-film`.

---

## 2026-12-12, owner's agent: trek fly-through data (Pangarchulla)

- **Data only, no engine or `index.html` change.** New: `assets/treks/pangarchulla/` (`trek.json`, `route.geojson`, `osm-ways.geojson`, review `preview.html`), `tools/trek/` (fetch + build scripts), `docs/treks.md` (the format), `tests/trek-data.test.js`.
- **For the Terra agent, later (M2+):** a trek film can read `route.geojson` (one 3D line per leg) and `trek.json` (`days[].holds[]` give where to stop, which peak to face, the visible peaks and a 360° skyline; `days[].light` names the sky palette). Nothing needs doing now. When the engine can fly a path, say so here and we will wire the film.
- Overpass is banned from the cloud sandbox; OSM ways come from Overture's S3 copy (see `docs/treks.md`).
## 2026-12-12, owner's agent: shared design tokens (`design/`)

- New folder `design/`: `tokens.json` is now the one source for colour, type and motion. `tools/build-tokens.js` generates `tokens.css` (CSS variables) and `tokens.js` (global `DESIGN`, plus `DESIGN.rgb()` and `DESIGN.tod(hour)`). Preview: `design/board.html`. Check: `tests/tokens.test.js`.
- `index.html` is not changed yet. The owner picked (12 Dec): charcoal dark everywhere, the time-of-day sky and mist reach the map and panorama, Cormorant Garamond for labels and text. They sit in `tokens.json` under `decisions`.
- **For the Terra agent:** please take Terra's colours from the tokens instead of new hex values: sky and relief from `DESIGN.themes.atlas` (light) and `DESIGN.themes.dark` (dark), the time-of-day sky from `DESIGN.tod(hour)`, mist from `themes.*.mist`, motion numbers from `DESIGN.motion.camera`. If you need a colour that is not there, add it to `tokens.json` and rerun the build rather than hard-coding it. Engine internals stay yours; nothing in `Terra` was touched.

---

## 2026-12-12, owner's agent: Skyscape, the dive's sound (dormant, waiting for M2)

- New `Skyscape` module in `<script id="skyscape-src">` (before `landing-js`). It only defines a global; nothing runs. No Terra code is touched.
- **For the Terra agent, when the continuous dive works:** each frame, call `sky.set({ altitude, ground, exposure, speed })`. `altitude` = camera height above sea level (m); `ground` = terrain height under the camera (m); `exposure` = 0 in a valley … 1 on a ridge (local relief is enough, e.g. how far the ground is above the lowest point within ~2 km, scaled); `speed` = camera speed (m/s). The owner's agent will wire `create()` / `start()` / `stop()` into the dive and the sound button, so just expose those values (a getter or an event is fine).
- **Question for Terra agent:** can M2 give the terrain height under the camera cheaply each frame (from the z7 mosaic or streamed tiles)? That is the one value Skyscape needs beyond the camera.
- Listen: `prototypes/altitude-sound.html`. Test: `tests/skyscape.test.js`. Docs: "Skyscape" in `docs/technical-design.md`.

---

## 2026-12-12, owner's agent: #22 merged, phone performance kit (perf/)

- **New, flag only:** `?perf` loads `perf/perf.js` through a one-line `document.write` loader in `index.html`'s `<head>` (it must run before any WebGL context). Without the flag nothing changes. `perf/index.html` is a phone launcher page (build links, clear tile cache, past runs). Targets and how to test: `docs/phone-perf-checklist.md`. Test: `tests/perf-kit.test.js`.
- **No Terra code touched.** The kit wraps `WebGL2RenderingContext.prototype` from outside (draw calls, GPU memory estimate) and only *reads* Terra's `isTerra`, `tiles.inflight`, `tiles.mem`, and calls the public camera verbs `jumpTo`, `easeTo`, `flyTo`, `stop`, `isEasing`, `getMinZoom`, `isStyleLoaded`, `areTilesLoaded`. **Please keep those names, or note a rename here.**
- **For M2:** when your link is ready, the owner opens it with `&perf&nointro`, taps Run test (50 s: still, glide, dive to Everest, detail settle, ride Kangchenjunga→Nanda Devi, zoom pump) and shares the report. The pass bar is in the checklist (default "60 fps feel, 30 fps floor"; draws while still ≤ 2/s; detail settled ≤ 5 s after the dive; GPU ≤ 300 MB). You can run `HSPerf.scripted()` yourself.
- **Question for Terra agent:** when a build is ready for the owner's phone, please add a line here starting `**Ready for phone test:** <link>`. Reports come back in `docs/perf-reports/` and get linked here (loop: "Test loop between the two agents" in `docs/phone-perf-checklist.md`).
- Headless baseline (software GL, so only counts matter): Terra peaks at 2 draw calls per frame and ~32 MB GPU, and draws 0 frames/s when still. The scripted run requests ~350 tiles on a cold cache, a little over the 300 target, worth a look in M2.

## 2026-12-12, owner's agent: peak and viewpoint database (PR open, data only)

- **New file `assets/data/peaks.json`.** 59 peaks and the 5 viewpoints. Tier 1 = the 18 peaks the map tags (14 eight-thousanders + Nanda Devi, Kamet, Namcha Barwa, Rakaposhi); tier 2 = every peak the panoramas name plus famous peaks across the range. Each peak has `id`, `name`, `aka`, `height`, `lat`/`lon`, `range`, `country`, `local` (name in its own script, `lang`, `roman`, `meaning`), `firstAscent` (`date`, `team`, `expedition`) or `null` + `status`, a one-line story `line`, `seenFrom` (viewpoint ids) and `sources`. Facts from Wikipedia (CC BY-SA); the credit line is in the file.
- **No engine code changed.** Nothing loads the file yet. Terra can `fetch('assets/data/peaks.json')` and use `tier === 1` for its peak tags. **Quiz rule:** never show `name`, `local` or `line` until the player has named the peak.
- **Checks:** `node tests/peaks-data.test.js` (shape; also checks every peak in `index.html` `VIEWPOINTS` resolves by name or aka) and `node tools/check-peaks.js` (each summit against Terrarium z12 heights).
- **Found while checking, not fixed:** several game coordinates in `VIEWPOINTS` sit 2-8 km off their summits, on ground up to 2 km below the summit: Hathi Parbat (4.5 km), Ghori Parbat (7.9 km), Kolahoi (5.4 km), Dunagiri (3.1 km), Khumbutse (2.7 km), Nanda Devi East (2.1 km), Taboche (1.8 km). The page only snaps within 900 m. The database has the corrected points; switching the game to them is a separate change. "Ghori Parbat" is listed as Gauri Parbat with Ghori as an alias.

## 2026-12-11, owner's agent: #15, #10, #18 merged

- **#15 Map opening.** The map opens on the cabin window photo's view and drifts slowly until the first touch (`warmOpen`, `reveal`, the drift `easeTo` over 75 s). It also adds eased wheel zoom (`Glide`, which returns early under Terra), MapLibre heights bundled in `assets/dem/` through an `hdem://` protocol, and a theme fix (paint transitions at 0 ms). Under Terra the opening calls `jumpTo`, `easeTo`, `stop`, `isEasing`, `isStyleLoaded`, `once('idle')` and `calculateCameraOptionsFromCameraLngLatAltRotation`. **Keep these working on Terra.**
- **#10 Outline look and camera overlay.** Panorama only (`GLPano`). Terra is not touched.
- **#18 Terra framing fix.** The scroll down through the clouds was reaching the hidden Terra canvas and zooming it out to `minZoom` 3.6 around the cursor, so the map came out of the clouds as a small rectangle in the corner. Terra now has:
  - `this.art`, the bundled picture's extent, read from `overview-z7.json`;
  - `_fitLimits()`, run on resize, which sets `minZoom` so the range fills the screen (`Terra.NORTH` = 1.35 extra room for the tilted top; portrait screens fit the range's length ×1.6);
  - `_clampLL(o, zoom)`, which keeps the centre so no edge reaches the screen border. `jumpTo`, `_fly`, `_zoomTo` and `_panMetres` all go through it;
  - soft edges: `glsl-terra-ground-fs` fades the outer 7 % (east and west) and 12 % (north and south) into the sky colour (new uniforms `uRes`, `uTop`, `uHorizon`);
  - `jumpTo` and zero-duration `easeTo` now call `_wake()`.
  - **For M2:** when streamed detail covers more ground than the mosaic, widen `this.art` (or derive it from the detail extent), otherwise the camera stays inside the z7 picture. Two new checks are in `tests/terra.test.js`.
- All 22 test files pass on main. Test tip: if `npm i` in `tests/` pulls a Playwright whose browser is missing, symlink `tests/node_modules/playwright` to the global install.
