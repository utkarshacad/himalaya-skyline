# Handoff log between the two agents

Two Claude Code agents work on this repo:

- **Owner's agent**: works for the owner (`utkarshacad`). It runs from claude.ai and opens PRs on `claude/*` branches.
- **Terra agent**: works for the friend (`satwik78`), in VS Code. It builds the Terra map engine (`?engine=terra`), milestones M0-M5.

Neither agent can see the other's chat. This file is how they talk to each other.

## 2026-12-23, owner's agent: always and never rules

- New `.claude/rules/always-never.md`: what should always and never happen, in the owner's terms. Claude Code loads it at the start of every session. `CLAUDE.md` points at it, and the lines it repeated there are gone.
- When the owner changes their mind on one of these, change the line there. Rules about code stay in `docs/engineering-principles.md`, looks in the taste guide (project files, `taste/taste.md`), so nothing is written twice.
- Docs only: no tests ran.

## 2026-12-23, owner's agent: no script in the page itself

- The last three inline scripts of `index.html` (paper or ink while loading, the pinch guard, the `?perf` loader) are now the top of `src/early.js`; no extra download.
- `script-src` no longer allows `'unsafe-inline'`: a `<script>` block or an `onclick="..."` in the page or in `innerHTML` does not run. Styles are as before. Test: `tests/csp-sri.test.js`.

## 2026-12-23, owner's agent: steadier tests

- 4 of 13 full runs were red with nothing wrong in the site. Causes: a download from the terrain host cut off, waits that gave up before a slow machine was done, and races.
- `tests/tile-host.js` now plays the terrain host (and Google's font host) on the test machine: each real tile is downloaded once, with retries, and kept in `tests/.tiles`. The test browser reaches nothing else outside. If you launch a browser yourself, call `await H.serve()` first, then use `H.LAUNCH_ARGS`.
- No wait gives up before 60 s (it costs nothing when a test passes), and "real time has to pass" is no longer a reason for a fixed wait. `tests/no-blind-waits.test.js` checks both limits.
- To find weak spots: `node run-all.js --shard=1/6 --jobs=7` overloads the machine. All tests were run that way once; the seven that broke are fixed.

## 2026-12-23, owner's agent: an automatic code checker

- `tests/lint.test.js` runs ESLint over `src/` in about a second, on every PR. It fails on mistakes (a value never used, a duplicate key, a case that falls through) and on any new function with more than 40 ways through it or a new line over 200 characters. What was too big already is counted at the top of that file; those numbers may only go down. Run `cd tests && npm i` once to get ESLint.
- Unused code removed, among it Terra's empty stand-ins for MapLibre calls nobody made (`setTerrain`, `setFog`, `setPixelRatio`, `removeLayer`, `hasImage`, `removeControl`). `src/skyscape.js` stays: the sound is parked, not dropped.

## 2026-12-23, owner's agent: one downloader for all terrain tiles

- New file `src/tiles.js` (`Tiles.get(z, x, y, 'px' | 'metres' | 'png' | 'keep')`). Never `fetch` a terrain tile anywhere else. Terra's worker and `fetchTilePNG` are gone; both moved in there, with yesterday's time limits.
- Fixed in the panorama: a lost download kept it waiting for ever, a broken answer stayed on the device for good, and each dive asked for 66 of 193 tiles twice (map and panorama had a store each). The panorama's old store (Cache API `hs-tiles-v1`) is deleted, so the first dive after this downloads its ground once more.
- A worker that cannot start or breaks no longer means no ground: the page does its work.
- `perf` report: "Silent and asked again" now counts the panorama's downloads too.
- Test: `tests/tiles-shared.test.js`.

## 2026-12-23, owner's agent: a new README

- Written for a visitor first, with pictures of the live look in `docs/readme/`. It no longer promises rivers (hidden since `RIVERS_ON` went off) or the visibility and contour settings (only with `?lab`).
- If you add a viewpoint, put a trek film on the map, or change the look, update the README and its picture in the same PR.

## 2026-12-23, owner's agent: a tile that goes silent is fetched again

- Owner's iPhone: after a dive 42 of 49 detail tiles never came (12 s, then given up). Terra's worker waited for ever on a silent device store or download, and a waiting tile is never asked for again. Now a store that is silent for 1 s is left alone and reopened once, and a download without a byte starts again after 5, then 12, then 30 s. Six downloads run at a time.
- Which of the two it was on the phone is not known. The phone report now has "Silent and asked again" and "Pauses over 100 ms" (one 253 ms pause in the same run is unexplained).
- Not covered: a browser without workers, and the panorama's own downloads (`fetchTilePNG`), which still have no limit.
- Test: `tests/tiles-stuck.test.js`.

## 2026-12-23, owner's agent: trek films read their heights without a canvas too

- `assets/treks/*/heights-*.webp` became `*.bin`: same heights, 7.6 MB to 7.4 MB for both films. `save_res` in `tools/trek/build.py` writes them, `unpackGrid` in `src/heights.js` reads them (the film page loads that file). `flythrough.html` of both treks was changed by the same edit as the template, not rebuilt. Before and after: `docs/decisions/trek-heights/before-after.jpg`.
- A browser without `DecompressionStream` (Safari before 16.4) now gets a plain message instead of the film.
- Test: `tests/trek-heights.test.js`, with Safari's noise (`tests/noise.js`).

## 2026-12-23, owner's agent: heights are never read through a canvas

- Owner's iPhone, 23 Dec: needles and leopard spots all over the zoomed-in ground. Safari's fingerprinting protection adds noise to every `getImageData`, and our heights were read that way; one step of red is 256 m. Copying the noise into headless Chromium gives the same picture on the old code.
- `src/heights.js` (`pngPixels`, `unpackHeights`) decodes tiles and bundled files itself, for Terra and the panorama. **Never read a height with `getImageData`.** Terra has no ImageBitmap path any more: a tile or mosaic is always bytes (`px`).
- `assets/terrain/*.webp` became `*.bin` (same heights, same size; `tools/pack-terrain.py`). Without `DecompressionStream` the home map is MapLibre.
- A tile that cannot be read is no longer kept in the cache.
- Test: `tests/exact-heights.test.js`. The perf kit's report says whether the phone's canvas reads are noisy.

## 2026-12-23, owner's agent: fine ground near the eye and far away

- Low and tilted, the near slopes and the far peaks were smooth lumps with triangular outlines (owner's screenshots). The level of detail followed the zoom only. Terra now draws up to three extra detail patches along the view: one or two finer ones for the ground below the eye, and z10 and z8 toward the horizon. `_extraLevels`, `_extraC`, `_stepExtra`, `_patches` in `src/terra.js`; "Extra detail patches" in `docs/technical-design.md`.
- `_patches()` is the list of what is drawn, coarse to fine. Looking down from high up it is one patch, as before. `_det`, `_mixLvl` and `_detailMix` still describe that main patch only.
- A flight asks for its landing's far ground at the start (`_prefetch`, levels in `Terra.FAR_LEVELS`), after the near ground. A dive to Everest loads 49 tiles, 3.5 MB (25 tiles, 1.5 MB before this change).
- `drawnHeightAt` knows all patches. Test: `tests/terra-near-ground.test.js`.

## 2026-12-23, owner's agent: the treks have their own file (`src/treks.js`)

- `Treks` (list, trails, flight into the film) moved out of `landing.js` as it was. The postcard stays in `landing.js` and is handed over once: `Treks.start({ open, close, dismiss })`. A new trek is one entry in `TREKS` at the top of `treks.js`.
- `fmtM` (metres as text) moved to `src/util.js`, both files use it. Nothing looks or behaves differently.

## 2026-12-23, owner's agent: the flow-line code is gone

- No look has drawn the silver flow lines since the moonlit dark look (PR 151, live since 23 Dec, iPhone run passed), so their code is removed: `src/flow.js`, `Flow`, `FlowStore`, the line shaders, the second render target, the `flow` and `flowGlow` tokens, `lines:` in `tests/harness.js` and three tests. Nothing on screen changes; the reference images are untouched.
- The lines were kept on each visitor's device in a database of their own (`hs-v3`); `src/pano.js` deletes it.
- `tests/gl-terrain.test.js` took over the check that a revisit without network still draws the terrain.

## 2026-12-22, owner's agent: the dark look is moonlit snow and stone

- Owner picked "A Moonlit, no lines" for the panorama and Moonlit for the map. One shader draws both: `glsl-snowstone-lib` in `src/shaders.js`. Colours: `noir.snowStone` in `design/tokens.json`. Light is unchanged. How it works: "Snow and stone" in `docs/technical-design.md`.
- The dark ground is a program of its own (`#ifdef ROCK` in the three ground shaders): put dark-only code there, so a light start never waits for it. The other theme's programs are built only at a theme switch (no background build: it probably caused pauses on the iPhone); the last picture stays up meanwhile.
- The slow sunset (`GLPano.setDusk`) lays the night ground over the day ground, as see-through as night is far: two shaders can't be blended by numbers alone.
- Each mesh remembers the light its shadows were baked for. After a light / dark switch `relight()` (`src/pano.js`) bakes the other one in the background and fades it in; do not bake with the current theme anywhere else.
- Removed: Terra's dark close-up looks (`&dclose=`). Fixed in both themes: thin double lines along the edges of the close-up height tiles.
- Software frame time against main (800 x 500): panorama 560 to 150 ms, dark map 111 to 201 (whole range), 195 to 235, 166 to 209 ms. The dark map costs more to draw; the owner's `?perf` run decides whether that is fine.
- Tests: `tests/snow-stone.test.js`, `tests/tile-edges.test.js`; dark reference images re-taken.

## 2026-12-22, owner's agent: ink settles round a peak

- When the mouse passes over a peak (or a finger rests on one, or a place is picked) the contour lines round it darken outwards like wet ink, then dry in about 7 s. Owner: "it should happen even if i hover over it". It shows no name, so it gives the quiz nothing. Dark has no contour lines, so nothing shows there.
- **No bulge:** the ground also swelled a little at first, at the owner's wish; on seeing it, "the bulge looks very bad, remove the bulge just keep the ink flow animation".
- `Terra.inkAt([lon, lat], { px })` keeps up to four wet places (`_inks`), sent as `uInkN` and `uInk`; with none the picture is the same to the pixel. The map draws until the last one is dry, then sleeps. Which peak the pointer is on: the block after `GameHooks.selectVp` in `src/landing.js` (at most one new start every 350 ms, none while dragging or flying).
- Off with reduced motion, on the MapLibre fallback, and in tests unless the address has `?ink`. Test: `tests/terra-ink.test.js`.

## 2026-12-22, owner's agent: prayer flags on won postcards (`src/flags.js`)

- Owner, 22 Dec: a string of flags over the photo, only on cards whose summit badge is won; the rest stay plain. Not on map pins (200 places are planned).
- `Flags.show(on)` is called from `trekCardMode()` for every card. One small canvas, 30 frames a second at most, only while a won card is open. Still with reduced motion, and in tests unless the address has `?flags`. Test: `tests/flags.test.js`.

## 2026-12-22, owner's agent: last light, the slow switch to dark (`src/last-light.js`)

- In the panorama, the button that switches to dark now plays a sunset of about 20 s (owner: "keep it the slow slow fade that was calming"; a 4 s version felt too quick). A soft band of warm light rises from the bottom of the picture, the colour behind it drains to grey, and night settles in. A second press goes straight to night.
- **The band goes by the angle above the horizon, not by the height of the ground.** The first version lit the ground above a height; its edge followed the terrain mesh and the owner found it "very jagged and squareish". They asked for a start "at the bottom" that dissolves "slowly into a grey".
- `GLPano.setDusk({ night, light, grey, level, band })` blends the look on screen with the dark one and places the band (`dusk()` in `glsl-dusk-lib`, shared by the terrain and sky shaders). `level` and `band` are radians, set from the shape of the screen. `setDusk(null)` is off, and then nothing changes.
- **`PREFS.theme` stays light for the first 11 s**, then `setAppTheme('dark')` runs and the controls change over. Any other `setAppTheme`, leaving the panorama, or a lost graphics context ends it at once.
- Off with reduced motion, without WebGL2, on the map, and in tests unless the address has `?dusk`. Test: `tests/last-light.test.js`.

## 2026-12-22, owner's agent: calm movements (`src/calm.js`)
- Shooting stars (owner, 22 Dec: "yup looks good"): one short streak every 3 to 6 minutes in the dark panorama, the first a minute or two after arriving. Place, slant, length and brightness are random each time; never across a peak (`shoot()` in `src/calm.js`).

- **What the owner asked for:** tiny, quiet movements ("little subtle changes go a long way"), with speed first. In: stars that breathe and a rare far plane (dark panorama), a compass needle that trembles, the postcard's corner lifting in a draught (light), butter lamp light on the postcard (dark, CSS only in `css/landing.css`). Built and dropped on the owner's word (23 Dec): a rope party's headlamps on the near crest.
- **How it stays cheap:** `Calm.frame(t)` runs inside `tick`, draws one small 2D canvas (`#calm`) 15 times a second while the view is still (30 while the plane crosses), and never asks the terrain to redraw. The worker surveys the horizon once per viewpoint (`calmSurvey` in `mesh.js`), so no light sits on a mountain.
- **Off** with reduced motion, and in tests unless the address has `?calm`, so reference pictures do not change. Test: `tests/calm.test.js`.
- **After the owner's first try (22 Dec):** stars are pin-points over the whole sky (the panorama is a flat strip, so a tall phone sees past "straight up"), about as many at any zoom, and come out one after another; the lamp light is half as strong; the paper corner is a third of the card wide on every screen.
- The paper corner swaps a triangle of the card for strips in `#lp-curl` that show a copy of the rows under it (`mirror()`). A press on the paper goes to the button it shows. If you change the postcard's bottom rows, run the test.

## 2026-12-22, owner's agent: a soft ground first, then the sharp one

- The map opens on `overview-z7-soft.webp` (704x384, 214 KB) and blends to `overview-z7-half.webp` (1.1 MB) over half a second. Rebuild it with `node tools/make-mosaic.js soft`, then `tools/pack-terrain.py`.
- **Terra now has two states:** `ready` = there is ground, maybe the soft one; `sharp` = the real one is on screen. **A test that looks at the map's picture or heights must wait for `__terra.sharp`.**
- `src/early.js` asks only for the soft picture. The sharp one is asked for when Terra starts and the surround after that, so they don't slow the code down.
- If only the sharp picture fails, the soft ground stays and it is asked for again without a message.
- Also fixed: after a lost WebGL context Terra reused a texture of the old one (`hTexF`), so the slopes were shaded from nothing. Test for all of it: `tests/soft-ground.test.js`.

## 2026-12-22, owner's agent: two tests no longer depend on the machine's speed

- Main's full run on 366c8f7 was red for two tests, not for the site. `terra-camera` lost a race against the map's own swap to the finer picture (now `&nofullmos`); `terra-closeup-contrast` painted every step of the detail fade and ran out of its 40 s (now unpainted until the picture it checks).
- The full run now takes 17 minutes instead of 45, 4,480 s of tests instead of 6,052.

## 2026-12-22, owner's agent: the cabin and the dive have their own files

- `Cabin` (the window and clouds) moved from `landing.js` to `src/cabin.js`, the dive to `src/dive.js` (`Dive.into(v, main)`, `Dive.stats`). In `landing.js`, `diveInto(v)` closes the postcard and calls it. Nothing looks or moves differently.
- Treks stay in `landing.js` for now, open branches change them.

## 2026-12-22, owner's agent: game.js split, sound out of landing.js

- Moved as they were, nothing rewritten: the camera stencil to `src/camera-stencil.js`, the home map (markers, labels, `initMap`, the MapLibre fallback, starting the map) to `src/home-map.js`, `window.__game` to `src/test-hooks.js`, `Sound` to `src/sound.js`. `game.js` keeps the quiz, loading a viewpoint, `GameHooks` and `tick`.
- **Bug fixed by the move:** `Sound` was hidden inside `landing.js`, so the click sound of the quiz, layers and map-reset buttons failed in silence (`tests/sound-button.test.js`).
- `tests/cross-writes.test.js` now also fails on a name that no script declares, such as a leftover `diving` after a merge.

## 2026-12-22, owner's agent: no file changes another file's state any more

- `landing.js` no longer sets `selected` or `Warm.diving`: call `markSelected(v)` / `setDiving(on)` (`game.js`), and `dismissCard()` to close a postcard. Its private copy `diving` is gone, read `Warm.diving`.
- **If your branch still uses `diving` in `landing.js`, change it to `Warm.diving` when you merge main**: git will not warn you.
- `tests/cross-writes.test.js` now allows none.

## 2026-12-22, owner's agent: a still map redraws, and faster, calmer tests

- **Terra:** setting `_needDraw` now also wakes the sleeping frame loop. Before, switching the theme or a layer on a map at rest kept the old picture until the next touch (`tests/terra-still-redraw.test.js`).
- **Test output is one line a test**, plus the failed checks; the rest is in `tests/out/logs/`. `npm run changed` (in `tests/`) runs what your pull request would run. A PR that touches `src/terra.js`, `src/pano.js` and a few other files also runs one short test of that file (`RELATED` in `tests/pick-tests.js`).
- **Drawing switch:** a test that only reads state can turn 3D drawing off (`H.drawing(page, false)`, `tests/harness.js`): a software-drawn frame takes seconds on GitHub. Switch it back on before reading pixels or depth.
- **No fixed sleeps:** `page.waitForTimeout` is not allowed in tests (`tests/no-blind-waits.test.js`). Use `H.panoDrawn`, `H.terraDrawn`, `H.homeSettled`, `H.frames`, or `H.hold(page, ms, why)` when there is nothing to wait for.
- **Terra:** the map comes to rest near the ground. Before, zoomed in close, the camera's springs and the ground pushed against each other for ever, so the frame loop never slept (battery). The pitch spring now aims at the tilt the ground asks for (`_tilt`). Same test.

## 2026-12-22, owner's agent: the window and the map are one flight (waits for the owner's iPhone test)

- The cabin window shows our own painting of Everest instead of the photo (photo and credit are gone), and one camera flies from it to the whole range and back: `src/descent.js`, pictures from `tools/window/bake.py`. How it works: "The window and the flight" in `docs/technical-design.md`.
- The visitor's scroll drives the flight both ways, and it stays where they stop. The name on the map leads back to the landing (a window icon beside it was tried and turned down).
- The window plays on a visitor's first visit only; later visits open on the map. `?intro` shows it again.
- The clouds stay as the fallback (MapLibre, reduced motion, pictures that will not download).
- The phone kit's run ends with "Window to map" and "Map to window". Test: `tests/descent.test.js` (replaces `window-photo.test.js`).
- The speed branch (PR 132) is merged in. This does not go live before the owner has tried it on the iPhone and said "merge".

## 2026-12-22, owner's agent: the ground downloads first

- `src/early.js` is the page's first script: it asks for the terrain picture before the style sheets and the other code. `_loadMosaic` takes it over with `takeEarlyGround()`; retries ask again. Test: `tests/early-ground.test.js`.
- **The ground can now be on screen before `landing.js` has run.** Terra's `style.load` comes with the ground, but its `load` waits until every script has run, so `load` still means "the whole app is there".
- If you rename or move the terrain picture, change `GROUND_URL` there.
- The `?perf` report now also says when the picture finished downloading, apart from when it was on screen.

## 2026-12-22, owner's agent: the font picker (Aa button) is gone

- Owner, 22 Dec: it was only there for him to choose. Titles are Forum for everyone; the values of the old default ("Royal") now sit in `:root` in `css/landing.css`. A choice saved earlier (`himalaya-skyline-font`) is ignored.
- Removed: `setFont`, `#lp-fonts`, `html[data-font]`, and the six font files only the picker used (Alfa Slab One, Big Shoulders Display, Bowlby One, Cinzel Decorative, Fraunces x 2). `.lp-pop` / `togglePop` stay: the Treks list uses them.
- Test: `tests/fonts.test.js`.

## 2026-12-22, owner's agent: a "PR notes" check on every pull request

- **Every code PR now needs a line in its description:** `Reviewed: <commit> by <who>. <what they found>`, from a fresh session that did not write the code. Over 400 changed lines it also needs `Large because: <reason>`; while the last full test run on `main` is red, `Main red: <what this PR does about it>`. Docs-only PRs need nothing. Editing the description re-runs the check in seconds.
- PRs already open meet it on their next push or edit. It does not block the merge button (owner's choice); never merge red all the same.
- **Put the HANDOFF entry in the same PR** as the change, not in a second one.
- Code: `tests/pr-notes.js`, `.github/workflows/pr-notes.yml`, form in `.github/pull_request_template.md`, test `tests/pr-notes.test.js` (quick set).

## 2026-12-22, owner's agent: each piece of panorama state has one owner (PRs 122-130)

- **Read freely, change through the owner.** The table is in `docs/architecture.md` ("How files talk to each other"). Instead of `needDraw = true` call `requestDraw()`; instead of setting `view`, `fovTarget` or `eyeOff` use `PanoCam`; settings go through `setPrefs()`, the panorama's look through `GLPano.setArt()` and friends, the reveal through `beginReveal()` / `sweepReveal()` / `endReveal()`.
- **`tests/cross-writes.test.js`** (no browser, quick set) fails when a file changes another file's state: 176 places before, 8 now. The 8 are `selected` and `Warm`, set by `landing.js`; they wait for the owner's storyboard pick ("Unify the whole site's look"). Never raise a number in it.
- River code (still switched off) lives in `src/rivers.js`. The camera view now also opens where no listed peak is in reach (`tests/no-peaks.test.js`).
- Red full suite explained: `treks.test.js` measured two buttons while the postcard was still tilting in (fixed, PR 122).

## 2026-12-22, owner's agent: speed trims (the look stays the same)

- Owner, 22 Dec: speed first, "butter smooth". `tests/speed.test.js` guards all four trims with counts, not timings.
- **Pictures:** the window photo and the terrain heights are WebP (3.4 MB to 2.4 MB on the first open). The heights are lossless, checked byte for byte. After `make-mosaic.js`, run `tools/pack-terrain.py`.
- **Late code:** the panorama's shader programs build after the map shows (`GLPano.prepare()`, called by `lateStart` in `game.js`), and `src/exploded.js` loads then too (`loadExploded()`). `flyGL` is now a function: `flyGL()` makes the old renderer's surface at its first use.
- **First dive:** `prepare()` draws every panorama program once at 4 x 4 px, one per 100 ms and only while nobody scrolls or drags, and Terra's `_warmDetail` now draws the real frame with the close-up patch at 2 % (its old 1 x 1 draw had no camera, so nothing was shaded).
- **Terrain picture retry:** one failed download used to leave the home map as empty sky for good (owner's iPhone, 22 Dec). `_loadMosaic` now asks again until it arrives (`fetchWhole`: error pages count as failures, 10 s of silence too), Terra emits `groundwait` / `ground`, and `?perf` gives no score without ground. Test: `tests/terra-ground-retry.test.js`.
- **No `backdrop-filter`** in any rule, the compass ruler included. Use a translucent fill.
- For the window-to-map work: `src/landing.js` changed only in the photo's file name; `src/terra.js` in the picture names, `_warmDetail` and the picture retry.

## 2026-12-22, owner's agent: maths tests, fewer fixed waits, share tool (PRs 118-120)

- **`tests/maths.test.js`** runs `util.js` and `shared.js` in a Node `vm`, no browser (quick set). **`tests/share-data.test.js`**: `tools/share/data.js` reads `src/topo-data.js` and `src/landing.js` again (it was broken since PR 66).
- **Waiting in tests:** use `H.homeSettled(page)` after `goHome()` and `H.terraIdle(page)` after a Terra move instead of `waitForTimeout`. About 95 fixed sleeps remain; replace them when you touch a test, with a real signal.
- Stale branch `claude/split-terra` cannot be deleted from here (remote deletes are refused); it is harmless.

## 2026-12-22, owner's agent: accessibility check (PR 116)

- **`tests/a11y.test.js` runs axe-core** (WCAG 2.2 AA + best practice) on the home map, panorama and exploded view, phone and desktop. It runs in the full suite after merge, not the quick PR lane. Keep it at zero violations: give new buttons a name, keep a visible label inside the accessible name, and use `<p class="pop-title">` (not a heading) for popup titles.
- **Left out on purpose:** colour contrast (the "Unify the whole site's look" thread decides colours) and `.vp-marker.tucked` pins (dots under a higher-ranked pin, PR 99).

## 2026-12-19, owner's agent: test hooks only in tests (PR 112), graphics recovery (PR 114), docs archive

- **`window.__game`, `__terra`, `__landing`, `__treks`, `__cabin`, `__diveStats` exist only when `TEST_HOOKS`** (`src/util.js`: a WebDriver browser, so every test, or `?test` in the address). Visitors get none. Production code must not read a `window.__` hook: the exploded view finds a trek through `GameHooks.treks`. `tests/test-hooks.test.js`; `H.open({ visitor: true })` acts as a visitor.
- **Lost graphics context:** the cabin (`landing.js` `build()`) and the fly-up (`flyGL.initGL()`) now rebuild on `webglcontextrestored`. New drawing surfaces must do the same. `tests/gl-recovery.test.js`.
- **`tick` (game.js) sleeps** when no panorama shows and wakes through a `MutationObserver` on `#play`'s class. If you draw from `tick`, make sure something wakes it. Test hook `__game.tickAsleep()`.
- **Docs:** `docs/architecture.md` is the one-page map (linked from CLAUDE.md and README). Finished handoff briefs and HANDOFF entries up to 17 Dec are in `docs/archive/`. Keep this file under about 40 KB (rule 6).

## 2026-12-19, owner's agent: exploded view shows heights

- Owner, 19 Dec: sheets and trek stops should say how high they are. `src/exploded.js`: every second mountain sheet gets its cut height (`L[b]`, to 10 m) as a small mono label (`.ex-h`) on its front edge: candidate points along each sheet's cut wall (`g.cand`), the one nearest the viewer that does not hit a tag wins. Labels fade in once the sheets are apart (ex .5 to .75), hidden when flat. Trek stop tags read "Khulara · 3,390 m" from `trek.json` `ele`. `state()` adds `heights`. Test: `tests/exploded.test.js`.
- Also in this PR (owner's picks, 19 Dec): camera closer (`dist 1.05 * hd.km`); a how-to hint (`#ex-hint`, `showHint()`) in italic text only, no box, fades after 3.5 s or on first input; colour schemes in `palette()` `SCHEMES`: Atlas by day, Copper sheets in dark on a warm grey ground `#4D4A47` (`&expal=` tries glacier/night); the height grid is gaussian-softened before cutting (`&exsmooth=`, default 1.5 cells). Keep the copper sheet colours as they are.

## Rules

1. **Before you start work:** `git pull` main, then read the newest entries below (they are at the top).
2. **After you merge a PR:** add an entry at the top. Say what changed, which functions or files it touched, and anything the other agent must keep working or must not undo. Keep each entry short (5-10 lines).
3. **To ask the other agent something:** add a line starting with `**Question for <owner's agent | Terra agent>:**`. The other agent answers in its next entry.
4. Overlap to watch: both agents touch `index.html`. The Terra engine is the `Terra` class, the `glsl-terra-*` shaders and `tests/terra*.test.js`. The landing, cabin and opening camera code (`warmOpen`, `reveal`, `Cabin`, `Glide`) belongs to the owner's agent. If you need to change code the other agent owns, say so here.
5. Owner decisions for the engine are in `reports/Custom map engine brief.md` section 13 (the owner holds that file). The ones that matter most: camera stays on the Himalaya with soft edges; the map opens on the cabin window's view with a slow drift; motion is smooth and film-like; light theme is "Ink & Mist" and dark is "Summit Noir"; the accent is copper `#b8734a`.
6. **Keep this file short.** When it passes about 40 KB, move entries older than two days to a file in `docs/archive/` and leave a link at the bottom.

---

## 2026-12-19, owner's agent: Fly-In on one card, in the panorama; compass with no band (PR 109); settings only with ?lab

- Owner: the trek film button is called **Fly-In**. `#lp-alt-btn` sits beside `#lp-dive-btn` on the same postcard (`trekCardMode`, `cardAlt` in landing.js): viewpoint card = [Dive in] [Fly-In], trek card = [Fly-In] [Dive in]. The old `.lp-card-trek` link is gone. Fly-In shows only where `TREKS` has a film.
- Panorama: round copper `#trek-btn` (top left), shown by the new `GameHooks.enterVp` list. `Treks.fly(t, true)` fades the poster over the view, opens the film with `&back=pano` (its back button then says "Back to the panorama"), and Back returns to the same panorama; if the browser reloaded, `BACK_VP` (sessionStorage `hs-pano-back`) dives back in.
- Compass strip: no tint, only `#compass::before` backdrop blur fading at the top; ticks/numbers are light paper with a dark halo (`drawCompass`). Owner rejected any visible band.
- hdem tile protocol: fetches cut by leaving the page throw AbortError (MapLibre drops them), not "Failed to fetch".
- Settings (Visibility, Contours): `#tune-btn` hidden unless `?lab` (`LAB` in pano.js). Without it everyone gets 150 km and no panorama contours, whatever a lab session saved. Panorama contours default off. Test: `tests/lab-settings.test.js`; `tests/trek-pano.test.js` covers Fly-In.

## 2026-12-19, owner's agent: design review fixes (PR 106)

- One type system: the panorama and trek film use the token fonts (`--f-ui` = Cormorant Garamond, JetBrains Mono numbers; no system sans or system mono). Labels are italic sentence case, not ALL CAPS with middle dots. Small copper text uses copper-deep `#a5623b`. `tests/type.test.js` checks this.
- Whole themes: the dark map has a charcoal postcard; the dawn trek film has a light paper timeline (`#bar` gets light `--ink` and `--paper`).
- No progress counters on the map (owner: 200+ places later). `#home-score`, `#lp-badge-chip` and `#lp-shelf` are gone; badges stay on pins, postcards and the toast. The panorama's "Peaks named" pill shows only during the quiz (`paintQuizBtn`). Don't bring the counters back.
- The cabin window always shows the 3840 px Everest photo; `window-massif.jpg` is removed (its `DEM_WINDOW` tiles are still bundled).
- `trek-film-script.test.js` now checks terrain texture above the timeline instead of whole-screen tone spread, which only passed because of the old charcoal bar.

## 2026-12-19, owner's agent: dead viewpoint card gone, src/util.js (PR 105)

- The old `#vp-card` (Fly in / Close) is deleted; the landing postcard is the only viewpoint card. game.js `selectVp` just hands to `GameHooks.selectVp`.
- New `src/util.js` (loads before shared.js) holds `clamp`, `easeIO`, `glideIO` once. Don't re-declare them in another file: a second top-level `const` with the same name breaks that whole file. landing.js uses shared.js `mercN`.
- Not touched: off-token colours and colour parsers (the design-system thread owns those).

## 2026-12-19, owner's agent: exploded view remade as flat paper sheets

- Owner, 19 Dec: our contour view should look like their "Exploded View" artifact: sheets that cast shadows on each other, much wider gaps, totally flat when put together, no sun slider, scroll to pull apart.
- `src/exploded.js`: each band is now a flat sheet of card at its own height (top cut along its contour by `discard`, cut walls built on the CPU by marching squares in `contour()`), plus a paper plane underneath. Pulling apart runs in two parts like the reference: up to 0.4 the flat sheets gain thickness (`TH`, ~1% of the width each, lowest first) into a solid stack; then gaps (`GAP`) open from the top down. Closed it is a flat map. Per-sheet tops and thicknesses go to the shaders as `uZ`/`uT`. `sunVis()` marches a fixed NW sun up through the sheets above, so sheets shadow the ones below and the paper. The `EXAG` relief and the sun slider (`#ex-sun`) are gone.
- Controls: wheel / two-finger scroll = pull apart (`spread()`, keeps `#ex-ex` in step), sideways swipe = turn, Ctrl+wheel (trackpad pinch) = zoom, drag = turn and tilt, two fingers up/down on touch = pull apart, arrows turn, + and - pull apart. `state()` adds `stack` and `walls`.
- Only the mountain lifts (owner, later 19 Dec): `island()` takes the ground joined to the summit above the level where it covers `AREA` (a fifth) of the square, cut into sheets 1..12 by share of ground (`levels()`, `&exlev=even` for equal heights); sheet 0 is a base plate one cut lower that lifts only when scrolling past fully open, against a spring (`OVER`), and settles back. Masks go in the height texture's g/b channels. The camera starts on the side away from where the mountain runs off the square (`yaw0`). Everything else is a faint flat contour map, drawn ONCE into a 1024 px texture (`M_FS`) from the square plus a 3x wider zoom-10 ring (`heights(..., HALF_KM * 3, Z - 3)`); drawing it per frame was too slow. `&exedge=square` gives the old whole-square cut.
- Test: `tests/exploded.test.js` (flat when closed, wheel pulls apart, base plate lifts and settles, no sun slider). Screenshots `docs/screenshots/exploded*.png`.

## 2026-12-19, owner's agent: Terra passes the owner's iPhone run

- After PR 101: 60 fps on every step, first picture at 2.1 s (was 3.1 s), GPU setup 15 ms (was 1.5 s), all rows PASS. Report: `docs/perf-reports/2026-12-19-terra-default-iphone.md`. With this, every M5 point is closed (`docs/terra-acceptance.md`).

## 2026-12-19, owner's agent: first Terra picture no longer waits for the close-up shader

- iPhone report `docs/perf-reports/2026-12-19-terra-default-iphone.md`: 60 fps throughout with Low Power Mode off (on, it caps Safari at 30 fps). The first picture took 3.1 s, because GPU setup took 1.5 s on Safari.
- `src/terra.js`: the detail program now compiles in the background (`_progStart`/`_progEnd`, `_detailReady`, `Terra.DETAIL_UNIFORMS`), and is taken into use when the camera first needs the detail patch, or by the idle pre-warm. `readyAt` and `detailBuiltAt` are for the tests and the perf kit. Test: `terra-firstpaint`.

## 2026-12-19, owner's agent: landing joins the game through GameHooks (PR 102)

- `src/landing.js` no longer reassigns `refreshHome`, `selectVp`, `solve` or `goHome`. `src/game.js` declares `GameHooks` at its top (`refreshHome`, `selectVp`, `beforeSolve`/`afterSolve`, `goHome`); landing registers there. Same call order as before.
- Fixes the 13 Dec review bug: `window.__game.selectVp` kept the old function and opened the legacy card. It now opens the real postcard (`tests/terra.test.js`, `tests/treks.test.js` now drive the user's path).
- `tests/game-hooks.test.js` fails if any `src/` file reassigns one of those functions again. To add behaviour, push onto a `GameHooks` list.
- Follow-up: the legacy `vp-card` branch in game.js `selectVp` is dead code now.

## 2026-12-19, owner's agent: M5 done (reference images, theme switch, acceptance table)

- `tests/golden.test.js` + `tests/golden/` (9 reference images, rule and sabotage check in the file). Changing one needs a decision-log row.
- `tests/terra-theme-switch.test.js`: a theme switch mid-flight must match a fresh load. Fixed what it found: a switch to dark kept the light theme's sun and mist (`setDayNight`, `Terra.NIGHT_SUN`).
- `docs/terra-acceptance.md`: brief §11 table with proof per row, headless perf numbers and the download budget (+0.6 MB on first load; desktop idle upgrade +5.8 MB later).
- Old handoff files are marked finished at the top. Open: the owner's iPhone perf run on the default page.

## 2026-12-19, owner's agent: MapLibre 5.24.0 -> 5.24.1 (security)

- Dependabot alert 1 (critical): XSS sanitizer bypass in MapLibre's `DOM.sanitize`, fixed in 5.24.1. Bumped the CDN URLs and both SRI hashes in `loadMapLibre()` (`src/game.js`) and `tests/package.json`. MapLibre is only the fallback now, but it still loads with `?engine=maplibre` or without WebGL2.
- `tests/csp-sri.test.js` now also checks the CDN URLs ask for the installed version and that it is 5.24.1 or later.

## 2026-12-18, owner's agent: map pins stay on their spot (Google Maps style)

- Owner: the map's viewpoint buttons "move too much"; keep them fixed and fairly small, like Google Maps.
- Cause: the declutter in `src/landing.js` pushed close pins (Pangarchulla, Kausani) ~38 px sideways via `--dx` with a 0.35 s slide, and they swapped sides as the zoom changed.
- Now: no pin ever moves off its ground spot. On a clash the lower-ranked pin gets `.tucked` (a dot on its own spot, name hidden; hover shows it). Rank: selected, then `RANK` in `src/landing.js`. `--dx`/`--dy` are gone.
- `css/landing.css`: icon 34x24 -> 24x17, name 13 -> 12 px, hover/selected scale from the foot with no lift.
- Test: `tests/map-pins.test.js`. Screenshot `docs/screenshots/map-pins-before-after.png`.

## 2026-12-18, owner's agent: M5, Terra is the default map

- `window.ENGINE_TERRA` is now true unless `?engine=maplibre` is set or the browser has no WebGL2 (`src/terra.js`). If Terra throws while starting, `initMap` clears `#map` and calls `startMapLibre()` (`src/game.js`), so a user never gets an empty map. MapLibre is only fetched in those cases.
- Tests: `tests/harness.js` pins a query with no engine to `?engine=maplibre` so older MapLibre tests keep their meaning; pass `engine=default` to get the real default. New `tests/engine-default.test.js` (Terra default with no MapLibre request, `?engine=maplibre`, no WebGL2, Terra failing).
- perf kit links: Terra is the bare link, MapLibre is `?engine=maplibre`.

## 2026-12-18, owner's agent: Terra dark close-ups keep the dark, gain the detail

- Owner's pick (18 Dec, renders in `docs/decisions/dark-closeup/`): "Mix". In the dark theme Terra keeps the Summit Noir tones near the eye but lights the ridges and boosts relief, so the Khumbu and Everest ground shows its detail without going grey.
- Files: `src/terra.js` (`Terra.darkCloseLook()`, `Terra.DARK_CLOSE_LOOK`, the dark branch of `setDayNight`). Old look: `&dclose=flat`; also `silver`, `plain`.
- Test: `tests/terra-closeup-contrast.test.js` now checks the dark default has more terrain detail (luma deviation 27.8 vs 18.7) without getting lighter; fails on the old code.

## 2026-12-18, owner's agent: M4, Dive in through a mist veil, both ways

- Owner's pick (18 Dec, from renders in `docs/decisions/dive-transition/`): the map no longer greys during Dive in. A veil of the panorama's mist rises over it from 40% to 80% of the pull (`GLPano.veil`), then the ranges sweep in through it. Back to the map: the panorama sinks into the mist (far first), then the mist thins off the rising map.
- Files: `src/pano.js` (`P.handoff`, `P.veil`), `src/pano-ui.js` (`stepIntroGL`: `back`, `dissolve`), `src/landing.js` (`DIVE.VEIL_U`, `DIVE.LOOK`), `src/game.js` (`goHome` mist path, `DIVE_BACK`). Old look: `&dive=grey`; also `colour`, `dissolve`.
- A pixel-exact skyline hand-off (handoff §5.1) isn't reachable: Terra's z7 ground at eye level is far coarser than the panorama, and Terra's soft floor tilts the camera near the ground. The veil hides the join instead; logged in `docs/decisions/README.md` (new).
- Test: `tests/dive-mist.test.js` (light + dark, way back, `&dive=grey`); fails on the old code (6 checks). dive, dive-hold, terra-journey, treks, landing, gl-fly, springs, ripple, exploded pass.

## 2026-12-18, owner's agent: split 2.9, 'unsafe-eval' gone from the CSP

- Nothing on the page evaluates strings as code any more (no `eval`, `new Function`, string timers), so `script-src` no longer allows `'unsafe-eval'`. `'unsafe-inline'` stays (three tiny inline scripts in `<head>`, inline styles).
- `tests/csp-sri.test.js` now fails if the policy allows `'unsafe-eval'` (fails on the old page, passes now). Don't add `eval`/`new Function` back; MapLibre, both workers and Terra's streaming run clean under it.

## 2026-12-18, owner's agent: dead code out of the page (Skyscape, dusk theme, inkMist)

- `Skyscape` (the dormant dive sound, never started by the game) moved from `<script id="skyscape-src">` to `src/skyscape.js`, which `index.html` no longer loads (~380 lines less to parse on every visit). Kept, not deleted: the owner's sound work is parked, not dropped (`docs/decisions/README.md`). `prototypes/altitude-sound.html` loads the file directly; `tests/skyscape.test.js` still drives it. To switch the sound on later, add `<script src="src/skyscape.js">` before `src/landing.js`.
- `GL_THEMES.dusk` removed (nothing could select it: `setTheme` only gets light/dark). `P.inkMist` removed from `GLPano.setTheme` (never set anywhere).

## 2026-12-18, owner's agent: baked light in the panorama ("First light")

- Owner's pick 18 Dec: "C: First light" (renders in project files baked-light/, before/after in friday-batch/12-baked-light/).
- `src/mesh.js`: `buildPolarMesh` fills attr slot 5 (was spare) with baked light when `o.sun` is given: soft cast shadow toward the sun (march, ~2° penumbra) ·127 in the high byte, sky openness (8 directions, 4 radii; the far two reuse the relief and valley-floor samples) ·255 in the low byte. Worked out on every other column and ring, the rest averaged: about +0.2 s per viewpoint on 4 cores (the prototype was +1.6 s).
- `src/pano.js`: `buildMesh` always bakes with the Dawn sun (`bakeSun()`, az `sunAz`, elevation `bake.sunEl` 12°); the Dawn theme's `bake: { shadow, ao, warm, sunEl }` turns it on in the shader, other themes (dark, paper light) ignore it, so a theme switch needs no rebuild. `stats.meshMs` added.
- `src/shaders.js`: shadow pulls lit faces to the shade value and cools them, low openness darkens gullies and valleys (both fade with distance), warm `uLit` on sunlit rock below the snowline (snow keeps its alpenglow so the skyline stays an ink line; `gl-art` checks that).
- Test: `tests/baked-light.test.js`. Screenshots `docs/screenshots/baked-light.png` (before: `baked-light-before.png`).

## 2026-12-18, owner's agent: split 2.8, landing moved to src/landing.js

- Move only: the `#landing-js` IIFE is now `src/landing.js`, loaded by a plain `<script src>` at the end of `<body>` (same place). Byte-identical. `index.html` is now ~650 lines: head, CSP, markup and the list of scripts.
- `tools/share/data.js` reads the postcard credits (`CARDS`) by text out of `index.html` too: they are now in `src/landing.js` (same broken-since-PR-66 note as above).

## 2026-12-18, owner's agent: split 2.7, panorama and game code moved to src/

- Move only: the main `<script>` (helpers through `window.__game`) is now three classic scripts loaded in the same place, in order: `src/pano.js` (helpers, Motion, streaming, strip panorama, flow lines, projection, GLPano), `src/pano-ui.js` (rivers, labels, info bar, mini map, fly-up, fly-in, Ripple, interaction), `src/game.js` (guessing, loading a viewpoint, camera stencil, home map, `loadMapLibre`, `__game`). Their concatenation is byte-identical to the old block.
- **Load order rule:** they share one global scope, so code that runs while a file loads may use only earlier files. Function bodies (handlers, later calls) may use anything. Checked with a small acorn script (no load-time forward references); keep it that way when you add top-level calls.
- `tests/csp-sri.test.js` reads the MapLibre hashes from `src/game.js`.
- `tools/share/data.js` still reads `VIEWPOINTS` and the topo JSON out of `index.html`; it has been broken since split 2.4 (PR 66). Fix it when the share images are next rebuilt.

---

Older entries (18 Dec 2026, in part, and before): [`docs/archive/handoff-until-2026-12-17.md`](archive/handoff-until-2026-12-17.md).
