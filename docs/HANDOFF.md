# Handoff log between the two agents

Two Claude Code agents work on this repo:

- **Owner's agent**: works for the owner (`utkarshacad`). It runs from claude.ai and opens PRs on `claude/*` branches.
- **Terra agent**: works for the friend (`satwik78`), in VS Code. It builds the Terra map engine (`?engine=terra`), milestones M0-M5.

Neither agent can see the other's chat. This file is how they talk to each other.

## 2026-12-23, owner's agent: heights are never read through a canvas

- Owner's iPhone, 23 Dec: needles and leopard spots all over the zoomed-in ground. Safari's fingerprinting protection adds noise to every `getImageData`, and our heights were read that way; one step of red is 256 m. Copying the noise into headless Chromium gives the same picture on the old code.
- `src/heights.js` (`pngPixels`, `unpackHeights`) decodes tiles and bundled files itself, for Terra and the panorama. **Never read a height with `getImageData`.** Terra has no ImageBitmap path any more: a tile or mosaic is always bytes (`px`).
- `assets/terrain/*.webp` became `*.bin` (same heights, same size; `tools/pack-terrain.py`). Without `DecompressionStream` the home map is MapLibre.
- **Still open: the trek films** read heights through a canvas (`decodeRes` in `tools/trek/flythrough.template.html`), and there the errors add up. Next PR.
- A tile that cannot be read is no longer kept in the cache.
- Test: `tests/exact-heights.test.js`. The perf kit's report says whether the phone's canvas reads are noisy.

## 2026-12-23, owner's agent: fine ground near the eye and far away

- Low and tilted, the near slopes and the far peaks were smooth lumps with triangular outlines (owner's screenshots). The level of detail followed the zoom only. Terra now draws up to three extra detail patches along the view: one or two finer ones for the ground below the eye, and z10 and z8 toward the horizon. `_extraLevels`, `_extraC`, `_stepExtra`, `_patches` in `src/terra.js`; "Extra detail patches" in `docs/technical-design.md`.
- `_patches()` is the list of what is drawn, coarse to fine. Looking down from high up it is one patch, as before. `_det`, `_mixLvl` and `_detailMix` still describe that main patch only.
- `drawnHeightAt` knows all patches. Test: `tests/terra-near-ground.test.js`.

## 2026-12-23, owner's agent: the treks have their own file (`src/treks.js`)

- `Treks` (list, trails, flight into the film) moved out of `landing.js` as it was. The postcard stays in `landing.js` and is handed over once: `Treks.start({ open, close, dismiss })`. A new trek is one entry in `TREKS` at the top of `treks.js`.
- `fmtM` (metres as text) moved to `src/util.js`, both files use it. Nothing looks or behaves differently.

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
## 2026-12-18, owner's agent: fly control no longer under the bottom-left buttons (main was red)

- Main's full suite went red after PR 81: `gl-fly` (the drag did nothing). Cause: the bottom-left column grew (exploded-view button, PR 92) and moved up 16 px for the taller compass (PR 81), so at 1330x640 the sliders button covered the fly handle; on a landscape phone the whole fly control sat on the column.
- `css/app.css` `.c-ml`: centred but clamped between the top-left buttons and the column (`clamp(160px, 50%, 100% - 386px)`); under 560 px tall it sits beside the column, bottom-aligned. If the column gets a fifth button, raise 386 by ~58.
- New `tests/fly-layout.test.js` (4 viewports: no overlap, the handle takes presses, on screen); fails on the old CSS at 1330x640 and 852x393.

## 2026-12-18, owner's agent: split 2.6, Terra engine moved to src/terra.js

- The friend has left the project; the owner's agent now finishes `docs/archive/terra-final-handoff.md` (split, M4, M5). Nobody else is working on Terra.
- Move only: the whole Terra `<script>` (IIFE + `window.ENGINE_TERRA`) is now `src/terra.js`, loaded by a plain `<script src>` in the same place (after `src/exploded.js`, before `src/topo-data.js`). Byte-identical to the old block (`diff` clean). `index.html` is ~4,600 lines.
- Flat `src/terra.js` (not `src/terra/engine.js`) so `copper.test.js`'s one-level `src/` scan covers it.
- Pixel check before/after (Terra overview + z11, MapLibre, both themes): identical except 0.02-0.03% at z11 (tile arrival timing).
- Next: game sections out (3 PRs), landing out, dead code, drop `'unsafe-eval'`, docs.

## 2026-12-18, owner's agent: map shortcuts, open on the whole range, clickable panorama compass (PR 81)

- **Map keys + Shift+drag** (`index.html`): `MapNav`, `rangeCam()`, `mapMouseTurn()` next to `smoothMap()`; the key handler (`KEYS`, `toggleKeys`) sits in the landing script by the route strip. Arrows pan, Shift+arrows turn/tilt, +/- zoom, N, U, 0 (whole range), [ ] route stops, ? key list. Shift+drag turns/tilts on MapLibre and Terra; MapLibre's boxZoom and keyboard handler are off. Inside `#lp-route` the arrows still step stops.
- **Opening view** (owner's pick 18 Dec): `startCam()` = `rangeCam()`, the clouds part onto the whole range; `windowCam`/`DRIFT_M` are gone, `driftCam()` is a slow glide toward the peaks. MapLibre `maxBounds` is now `[[55,-4],[112,50]]` so a tall phone fits the range; Terra keeps `[[55,4],[112,47]]`.
- **Panorama compass**: `COMPASS_H` = 46 px (was 30), bigger type; `#cmp-left` / `#cmp-right` buttons turn by half the field of view (`compassTurn`). Corner controls, `#tune`, `#info`, `#vpbar` moved up to 56 px (`css/app.css`).
- Tests: new `map-keys`, `compass`; `terra-opening` rewritten for the new opening.

## 2026-12-18, owner's agent: exploded mountain (terrain bands) in the panorama

- New `src/exploded.js` (`Exploded` module, loaded after `src/shaders.js`): the real ground around a viewpoint, 11 x 11 km from z13 Terrarium tiles (through the page's `loadTile`, shared cache), cut into 12 height bands that drift apart on a critically damped spring (`Motion.step`, omega 7.7). Sun slider marches shadows over the height field; drag turns, wheel/pinch zooms; renders only while something moves. Owner's pick 18 Dec: "Terrain bands".
- Opens from a new layers button `#ex-btn` (bottom-left of the panorama, before the sliders). Closes with its round button, Escape, or leaving the panorama (`goHome`). The overlay is on demand only, never permanent.
- Where a trek ends at the viewpoint, its trail (red, `DESIGN.alert.danger`) and named stops from `trek.json` waypoints are drawn inside the square. The trek list is read from `window.__landing.treks` (the landing script owns `TREKS`; added to the existing object, no new global).
- Quiz mode: only peaks the player has already named get tags. Tags that would overlap wait until there is room.
- Themes: light = paper and ink; dark = Summit Noir (charcoal ground `groundFar`/`groundDeep`, white edges `ridgeLine`).
- `__game.exploded()` returns state for tests. Test: `tests/exploded.test.js` (slow in software GL, about 3 minutes). Screenshots `docs/screenshots/exploded.png`, `exploded-dark.png`.
- Next: open it from trek film stops too, depending on the owner's answer.

## 2026-12-18, owner's agent: cabin window photo C (3840 px, credited)

- `assets/landing/window-everest.jpg` is now "EVEREST DESDE EL AIRE" by Manuel Velazquez (CC BY 3.0, Wikimedia Commons), 3840×2550, q72 (600 KB), one dust spot in the sky patched. Owner's pick from friday-batch/08-landing-photos. `WINDOW_VIEWS[0]` got `hz .36, cl .62` and a `credit` object; the massif view (owner's own photo) has none.
- `#lc-credit` in the cabin shows "Photo: <name>, <licence>" with links (CC BY needs it); it hides when the clouds part (`#lp-cabin.done`). Keep it if the photo stays.
- The cabin's photo texture now has mipmaps (`tex(..., mip)`), so the big photo doesn't shimmer while it is small in the window. It is decoded off the main thread (`img.decode()` + `createImageBitmap`, shrunk if over `MAX_TEXTURE_SIZE`); on an upload error the flat placeholder stays. GPU cost about 50 MB with mipmaps (the old photo was ~1.4 MB): if phones lose contexts, try 3072 px first.
- Credit links stop taking taps once the top text fades (`--lc-top`). Phones show a one-line credit (`.lc-cr-x` parts hidden); caption and cue moved up to fit. README "Data and credits" lists the photo. `__landing.cabinPhoto()` added for tests.
- Test: `tests/window-photo.test.js`.

## 2026-12-18, owner's agent: ripple reveal when the panorama opens (motion kit)

- New `Ripple` module in `index.html` (just before `playIntroGL`). `Ripple.play(play)` runs where each of the three intros removes `#play.intro` (GL intro, 2D intro, dive landing). For two frames `#play.ripple` holds the corner buttons, compass, tags and the place pill back; then each piece rises 10 px out of a 6 px blur (Web Animations on `opacity`, `translate`, `filter`), delayed by its distance from the screen centre (glide ease). One keyframe, so dimmed pieces end on their own opacity. Hidden/.off/opacity-0 pieces are skipped (the closed mini map stays closed). Reduced motion: no ripple, the old fades.
- Timings live in the new token `motion.ripple` (start 120, spread 900, duration 700 ms, rise 10 px, blur 6 px). Tags skip the blur (phones); tags hidden at the start join the wave from their last position. `goHome` calls `Ripple.cancel()`.
- `__game.ripple()` returns the last wave (count, origin, items with distance and delay). Test: `cd tests && node ripple.test.js` (real dive, phone). Keep the `translate` property (not `transform`) for the rise, or it fights the tags' positioning.

## 2026-12-18, owner's agent: springs for panels and cards (motion kit)

- New `Motion` module in `index.html` (after the shared helpers): one critically damped spring per element (`DESIGN.motion.spring.omega` = 16, new token), no overshoot, keeps its speed when reversed. `Motion.panel(el, {x, y, s, base})` follows the `.off` class; `Motion.enter(el, {y, s})` springs a card in each time `hidden` is removed (hiding stays instant).
- On springs: `#info` (y 48, and it can be dragged down to put it away), `#tune`, `#mini`, `#guess`, `#done`, `#vp-card`. The `.off` class / `hidden` attribute are still the state: keep toggling those, don't set these elements' inline transform/opacity or CSS transitions (the spring owns them).
- `__game.motion()` and `__game.springStep` added. Test: `tests/springs.test.js`. Under reduced motion the spring jumps to its end. The spring sets `transition: none` inline only while it moves, and the CSS transitions for `#info`, `#tune`, `#mini` are gone (`#info` has `touch-action: none` for the drag).

## 2026-12-18, owner's agent: trek film beats and "Yours now" handback

- `tools/trek/flythrough.template.html` (both treks rebuilt): `BEATS` (built from the timeline: each day's start, then each hold's place and height) drive `#beat`, one tiny line at the top left while `data-film=play` only (never story text; the paused `#card` takes the same corner).
- At `t >= tAll` with the film stopped, `handback()` is true: `#yours` ("Yours now") shows instead of the credits, and drags/wheel/pinch turn `ORB` (yaw, pitch, zoom) round `T.film.end` instead of the look offset. Play restarts from 0 and resets `ORB`. Recentre also resets it.
- `__fly.beats`, `__fly.handback`, `__fly.orb` added to the test hook. Test: `tests/trek-film-script.test.js`.
- trek-data / trek-abc preview checks now ignore the test server's missing favicon (was red on main too).

## 2026-12-18, owner's agent: trek film paused view

- PR 85 (merged) added the stops; this PR adds the paused view, all in `tools/trek/flythrough.template.html`.
- `<html data-film="play|rest|look">` drives the UI. play: no story at all. rest (paused): `#card` (holds `#cap` + Walk on, prev/next) at the top left, `#row` of numbered stops above the bar, pin names show, `#ink` copper line from the card to the current stop's pin. look (paused and the view moved within 2 s): `#chip` "<place> BACK" instead of the card, row hidden, `#mini` dimmed.
- `caption(day, st)` now takes the stop (heads the card with "Stop 05 · Day 4 · 3,814 m"). `#cap` is no longer position:fixed; `#card` places it. Friday thread: build on `#card`/`caption()` from here.
- Stops now rest at the arrival moment (end of the move), so the place's pin is in view; Walk on continues into the hold's panorama.
- Test: `tests/trek-film-ui.test.js` (reduced motion emulated so states switch at once).
## 2026-12-18, owner's agent: trek film mini map + clickable stops

- PR 80 (merged): `#mini` line map in the top-right of the trek film (`Mini` module in `tools/trek/flythrough.template.html`); walked legs turn copper, dot parks at the box edge during drives, hidden for credits; smaller, no names on phones.
- This PR: ~10 stops (`STOPS`, built from the timeline: first arrivals, camps slept at again, the last leg). Numbered pins `.st` on the 3D trail (one per place, "03 · 06 · 09" for a repeat camp) and copper beads `#beads` on the height bar; a click pauses and glides there (`goStop`). Pangarchulla = the owner's 10 stops; ABC = 13.
- Height bar floor now comes from the trek's lowest point (was fixed 1,800 m; ABC's ends sat below the bar).
- `__fly.stops` and `__fly.playing` added to the test hook. Test: `tests/trek-film-ui.test.js`.
- Next PR (same files): paused view (ink-line card, numbered row). The Friday-upgrades thread builds on `#cap`/`caption()` after that.
## 2026-12-18, owner's agent: anti-banding dither

- New `glsl-dither-lib` (src/shaders.js) with `dither8(c)`: about one 8-bit level of triangular noise fixed to the pixel (no shimmer). Pulled in with `// #include dither-lib` by GLPano's `src()` and Terra's `_src()`.
- Used where colour is written: panorama terrain + sky (into the colour target, before it is rounded to 8 bits), edge and outline composites, Terra ground, detail and sky. New shaders with soft gradients should call it too.
- Ints in the hash are `highp` (phones may run mediump ints at 16 bits).
- No 16-bit targets: dithering at each 8-bit write hides the bands without doubling GPU memory (it would be about +66 MB at the new 8.3 M px still size).
- Test: `tests/anti-banding.test.js` (fails on the old code: 100% flat sky rows); `gl-art` grain limit raised to σ < 1.2. Dither once per pixel: terrain and sky dither the colour target, so the edge composite does not; outline dithers only its own paper fill and camera picture (premultiplied, clamped to alpha).

## 2026-12-18, owner's agent: panorama sharp when still, budgeted while moving

- All inside `GLPano` (no globals): `P.DPR_MAX/STILL_PX/MOVE_DPR/MOVE_PX/LEVELS`. Still: up to 3x DPR and 8.3 M px. Moving: up to 2x and 4.2 M px, times `P.moveK` from `P.LEVELS` [1, .8, .64, .5].
- `P.moveStep(st, ms)` (pure): median of 30 moving frames >18 ms steps down; three windows <=17.5 ms step up (60 Hz can recover), never above a level that failed right after a step up (`ceil`).
- Call `GLPano.moving()` for any motion (`viewMoved`, intro sweep) and `GLPano.settle()` at rest; `glSettle()` draws the one sharp frame before `readDepthGrid` and finishes the frame itself (no second GL draw).
- Moving and still sizes differ, so the GL targets are rebuilt on the first moving frame and at settle (a few ms on a GPU).
- Test: `tests/sharp-still.test.js`; `gl-terrain` and `pixel-exact` (now waits for rest) updated.


## 2026-12-18, owner's agent: self-hosted fonts

- Google Fonts are gone from index.html: the same 11 families are in `assets/fonts/` (Latin only, plus Devanagari for Rozha One) with `@font-face` rules in `css/fonts.css`, built by `python3 tools/fetch-fonts.py`. Forum and Cormorant are preloaded.
- CSP: `fonts.googleapis.com` / `fonts.gstatic.com` removed, `font-src 'self'`. Don't add a Google Fonts link back; add a family to the tool instead.
- Still on Google Fonts, separate pages: `design/board.html`, prototypes, `assets/treks/*/flythrough.html`; `design/tokens.json` keeps a `googleFonts` note.
- Test: `tests/fonts.test.js` (fails on the old code).

## 2026-12-18, owner's agent: pixel-exact canvas sizes

- `measureDevice(el, cap)` / `deviceSize(el)` (index.html, next to `cssSize`): canvas buffer sizes from the fractional CSS box, refined by ResizeObserver `device-pixel-content-box` (ignored if it disagrees by more than 1 px). Measured in `resizeCanvases()` only; per-frame code reads the cached size, no allocation. The observer refits once when the exact box arrives.
- GLPano at full scale uses the stage's exact size and sets `s = bw / v.W`; the 4.2 M px budget is unchanged (next PR).
- Compass strip and mini map go up to 3x (`DPR_OVERLAY`), so iPhones draw them sharp. Their draw code already scales from the canvas size.
- Test: `tests/pixel-exact.test.js` (fails on the old code: 3x overlays and a fractional box at 1.25x).

## 2026-12-18, owner's agent: "can't show this here" notice when the map can't start

- Before: with no WebGL at all the home map stayed blank and MapLibre's "Failed to initialize WebGL" was an uncaught console error.
- `startMap()` (index.html) wraps `initMap()` for both engines. If the map object never got built it shows `mapUnavailable('webgl')` (no WebGL at all, probed) or `mapUnavailable('error')`, a centred status card (`.card.map-off`, css/app.css) in `#map`; a late error after the map exists only logs, as before. The old "library didn't load" card uses the same function.
- `window.ENGINE_TERRA` is now also false when the browser has no WebGL2, so `?engine=terra` on WebGL1 gets MapLibre (the documented fallback).
- Viewpoints still play from the route bar (Dive in falls back to the older reveal, panorama uses the strip renderer).
- Test: `tests/no-webgl.test.js` (fails on the old code: no notice).

## 2026-12-18, owner's agent: frame-stepping test hook

- `tests/harness.js`: `open({ clock: true })` installs Playwright's fake clock; `pauseClock(page)` freezes the page's time on the 16 ms frame grid, `stepFrames(page, n)` advances it n animation frames. No app code fakes time.
- `window.__game.animateTo` is exposed for tests (the existing camera ease, unchanged).
- New `tests/test-clock.test.js`: an animateTo ease lands exactly on its curve at each stepped frame, holds while paused, and two runs give identical values and identical pixels.
- First of the Friday upgrade batch (owner said go, 18 Dec). Later motion work (springs, reveals, film) will use this to test frames.

## 2026-12-18, owner's agent: gl-art green again after the peak fixes

- The full suite on main went red after PR 72/75: only `gl-art` (Dunagiri cap, Pangarchulla valley mist, light skyline ink). Cause: the panorama opens facing the main peak and tilted up to it, so moving Dunagiri's snapped summit by a few metres turned the opening view by about 0.1°, and those checks pick fixed pixels from that view. No change to the rendering itself.
- `tests/gl-art.test.js`: the Pangarchulla checks now face the view they were tuned on (`PANG_VIEW`, the pre-fix heading and pitch). The cap check stays on the opening view.
- `tests/art-util.js` `capAndFlank`: measures down the drawn summit's column (top-most terrain within 8 px of the projected summit). The projected point can sit a few px off a sharp drawn tip.
- Ran: `gl-art`, `gl-lines` pass (both fail or are unaffected on main as noted in the PR).

## 2026-12-18, owner's agent: trek catalog data (213 treks by difficulty), data only

- New `assets/data/treks-catalog.json`: 213 treks across India, Nepal, Pakistan, Bhutan and Tibet, sorted easiest to hardest on the research's 5 levels. Each has name, country, region, range (Pakistan's Karakoram and Hindu Kush flagged), high point, days, operator grades, notes, status (open / restricted / closed, Dec 2026) and `verified`. 103 treks have at least one unchecked figure (`verified: false`).
- Built by `python3 tools/trek/build-catalog.py` from the master tables in `docs/research/himalayan-treks-by-difficulty.md` (the deep-research report, copied in). Edit the report table, then rebuild.
- Nothing loads it yet; the on-screen list comes later, from the owner's design. Levels are hand-assigned and provisional: calibrate against operator grades before showing them.
- Test: `node tests/trek-catalog.test.js`.

## 2026-12-18, owner's agent: peak database is the one source for panorama peaks

- `tools/sync-peaks.js` copies each panorama peak's position and height from `assets/data/peaks.json` into `VIEWPOINTS` (`src/topo-data.js`); `--check` changes nothing. 36 entries updated (most by under 100 m). Fix a peak in the database, then run the tool.
- `tests/peaks-data.test.js` now needs an exact match (was: within 1.5 km).
- `snapHigh` (index.html) takes an optional fine pass (15 m steps around the best 90 m sample). The coarse grid is centred on the listed point, so Everest's 30 m move put its tag 4.6 px into the mountain. Peaks use the fine point for the tag; visibility still uses the coarse point (`p.los`), because the sight-line check is tuned to it (the fine top let Kamet show from Kausani behind a nearer ridge). Visible-peak lists for all 6 viewpoints are unchanged.
- Ran on this branch: peaks-data, peak-tags, quiz-names, smoke, copper, gl-edges, terra-opening, terra-firstpaint, tokens, pick-tests, cache, flow-cache, dive: all pass.

## 2026-12-18, owner's agent: plain paper look back in the panorama (PR 73)

- Owner missed the plain white paper look in Dive in (the trek fly-through still has it). Since PR 45 the light panorama always drew Dawn.
- `index.html`: the panorama's `#theme-btn` now cycles Paper -> Dawn -> Dark like the fly-through (`cyclePanoLook`, `paintThemeBtn`); the map's theme button is still light/dark. `GLPano.setTheme` draws `GL_THEMES.light` when `panoLightLook()` is 'paper'.
- The light look is shared with the fly-through through its localStorage key `trek-theme` ('light' = paper, else dawn). Dawn stays the default. Keep both in step.
- Test: `tests/pano-paper.test.js`. Note: `gl-art` has 2 failures already on main (Dunagiri cap, light skyline ink line), not from this PR.


---

Older entries (17 Dec 2026 and before): [`docs/archive/handoff-until-2026-12-17.md`](archive/handoff-until-2026-12-17.md).
