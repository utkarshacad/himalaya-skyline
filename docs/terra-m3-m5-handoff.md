# Terra M3 to M5 handoff

**For:** the Terra agent (satwik78's Claude Code). **From:** the owner's agent. **Date:** 13 Dec 2026.

Read this whole file before you start. It is self-contained: where M2 stands, what the owner's agent changed on top of your PR 30, how to merge it, what M3 to M5 must deliver, the owner's rules, and how phone testing works. After this, keep using `docs/HANDOFF.md` as normal (pull main, read the newest entries, add one at the top after every merged PR).

---

## 1. Where M2 stands (short version)

- **M2 (streamed detail, free camera to the ground) works on the owner's iPhone.** It is your PR 30 (`claude/terra-m2-closeup`) plus the owner's agent's PR 36 on top of it.
- **Phone results (iPhone, iOS 18 Safari, 393x852, rounds 9-10):** every scripted run passes in full, including the zoom pump (worst frame 17-25 ms, 60 fps throughout). Free play passes (worst 179-188 ms). First picture 78 ms to 1.5 s when cached.
- **Still open:** see section 4. The owner's top item is the **slow first load** (28.9 s once, on a fresh link).

## 2. Branches, PRs and merge order

| PR | Branch → base | What | State |
|---|---|---|---|
| 30 | `claude/terra-m2-closeup` → main | Your M2 with PR 36 and PR 43 inside | **merged to main** (owner's go, 13 Dec) |
| 36 | `claude/terra-perf-fixes` → `claude/terra-m2-closeup` | Owner's agent's phone fixes (section 3) | merged into your branch |
| 43 | `claude/terra-gestures` → `claude/terra-m2-closeup` | Round 10 gestures + back-to-range button | merged into your branch |
| 37 | `claude/perf-kit-fonts` → main | Perf kit fixes + non-blocking Google Fonts | merged |
| 34 | `claude/project-thread-d90kpb` → main | Diagnosis notes (`docs/perf-reports/2026-12-13-terra-diagnosis.md`) | merged |

**Before you do anything: `git pull` main.** Everything is on main now. The owner had his agent merge PR 36 and PR 43 into your `claude/terra-m2-closeup` branch (you had no newer commits there, so nothing of yours was overwritten) and then PR 30 into main. If you have local unpushed commits on the old branch, merge main into them; don't force-push. Start M3 on a new branch from main.

If `docs/HANDOFF.md` conflicts at any point, keep both sides (entries are independent).

## 3. What PR 36 changed on top of PR 30

All inside `index.html` unless noted. Tests are in `tests/terra-*.test.js`.

**Detail streaming and freezes**
- **Ring atlas per detail level:** one RGBA8 `texStorage2D` texture per level, a 5x5 ring of cells (`uCell[25]`), updated with `texSubImage2D`. Before, the detail atlas was reallocated and re-uploaded on every block or level change: that was the main iPhone freeze.
- **TileStore Worker:** fetch, IndexedDB cache and decode run off the main thread. Worker fetches don't show in the page's resource timeline.
- **Hysteresis** in `_detailZoom`, whole-level crossfade (`_mixLvl`), `_prefetch` ahead of the camera, and `_warmDetail(z)`: while the camera is still, every level's ring is pre-allocated, one per 400 ms.
- **`prepareDive(endCam)`** returns a Promise once the dive's end view is loaded. Dive in (PR 35, merged) calls it.
- **Half mosaic on phones:** the full z7 mosaic upgrade is skipped on phones and deferred to idle elsewhere (`_idleUpgrade`, `&nofullmos` to force off). Far detail rings are freed.

**Filling the empty bands (owner request)**
- **Backdrop:** `assets/terrain/surround-z4.png/json` (lon 40-130, lat 4-52, 1280x768, built by `tools/make-mosaic.js`) is drawn around the range with `Terra.BACKDROP = 1.0`. The ground grid is non-uniform (64% of cells on the range). It loads right after the first picture with retries (`_surP`, `_surTry`), and a paper background shows while it loads (`html[data-pre]` early script).
- **Pitch cap:** `Terra.pitchCap(z) = 35 + 54*clamp((z-5.5)/2, 0, 1)` degrees, applied in `_clampCam` and `_frame`. Zoomed out you can't tilt into the sky past the world edge, and zooming out levels the camera back to looking down (owner request).

**Look**
- **One unified contour map (round 9):** all map contour lines are drawn in the ground fragment shader from `topoH(vT)` (mosaic height smoothed by a 3x3 gaussian, the surround past it, blended over a 2% band). The MapLibre-style `lp-topo` overlay is skipped in Terra (`_drawOverlay`). Index lines 1200/3000/5700 m, plain 400/1800/3600/5000, dotted 800/2400/4200, coast, 200 m dotted; a crowding fade hides lines where they would pile up. The owner wants the whole map to read as one map, with no visible seam between the range and the backdrop.
- `uRelief`: darken-only normal shading for the light overview, toned down on the backdrop.
- Map contours are on in light, off in dark, and **not** tied to the panorama's Contours switch (`mapContoursOn`).

**Gestures (round 10, the owner's exact wish, keep them):** pinch out/in = zoom in/out; twist = turn (works together with the pinch); both fingers up = flatter, looking straight down; both fingers down = tilt toward the horizon (tilt is picked only when both fingers slide the same way side by side); double tap = zoom in; two-finger tap = zoom out. A drag near the horizon is capped (`_capPan`) so the camera can't be flung away, and a tilted pinch zooms about a point pulled toward the screen centre. A round button bottom-right (`#map-reset`, `map.overview()`) flies back to the opening view of the range. Also fixed: at pitch exactly 0 the camera's up vector was parallel to the view and the map went blank (`_matrices`). Test: `tests/terra-gestures.test.js`.

**App changes that ride in PR 36:** the orange route line (`lp-route`) is hidden; peak names show by default with a corner quiz button (`#quiz-btn`); light panorama contours (`GL_THEMES.light.contA .45`); `setAppTheme` re-applies map contours; perf kit fixes from PR 37.

## 4. Known open issues

1. **Slow first load (owner's top priority, do this first).** On a link the phone had never opened, the page took 28.9 s to the first picture (document 28.9 s). Cached opens are 78 ms to 1.5 s. Part of it is githack fetching a fresh commit, so first re-measure on GitHub Pages (`https://utkarshacad.github.io/himalaya-skyline/?engine=terra&perf&nointro`). Then cut what the first picture waits for: `index.html` size, the overview mosaic, fonts, the surround backdrop (it already loads after the first picture), and anything fetched before Terra draws.
2. **Navigation polish.** The owner says round 10's gestures are much better but wants "little navigation tweaks" later. Ask him which, with options. Keep the gesture directions in section 3.
3. **Cold zoom-pump freeze:** fixed in rounds 9-10 runs (worst 18-19 ms), but watch it on a truly cold cache.
4. **Close-up looks "cartoony"** (owner's word). Owner parked it for later, but it must be solved before M4's hand-off to the panorama.
5. **5000 m plateau contours** are a bit busy on the Tibetan plateau.
6. **Redraws while still** spiked to 44/s once right after a very fast load (not reproducible headless). Should be ≤2/s.
7. **GPU memory estimate** peaked at 366 MB once (target ≤300).
8. Pending owner answers (not your work): whether to remove the settings Names chips now that a quiz button exists.

## 5. M3 to M5 scope (from the brief)

The brief is `reports/Custom map engine brief.md` (the owner holds it; ask if you don't have it). Section 6 is the parity list, section 11 the acceptance criteria, section 13 the owner's picks.

**M3: app features on Terra.** Viewpoint pins, route-strip flights, postcard cards, badges, clouds parting on "engine ready", rivers path, keyboard and reduced motion. *Accept:* every item in brief section 6 works with `?engine=terra`.

**M4: Dive and the way back.** Preloaded flight path, the 8.2 s pull, film-grade uniform, exact eye-camera hand-off to `GLPano` (the panorama renderer), reverse path back to the window. *Accept:* the panorama sweep lines up with the map with no jump; nothing sharpens mid-pull. PR 35's Dive in already drives a frame-by-frame `jumpTo` path and calls `prepareDive`; build on it rather than replacing it, and coordinate in HANDOFF since `diveInto` belongs to the owner's agent.

**M5: Terra becomes the default.** Performance pass on real phones, tests, docs (`docs/technical-design.md` section "Map engine"), Terra default, MapLibre as a lazy fallback for no-WebGL2. *Accept:* all section 11 criteria: no patchwork or seams, smooth, free camera, the opening view, close-up look, no quiz spoilers, both themes, dive, parity tests, ≤6 MB extra, no new libraries, still one `index.html`, side-by-side screenshots against MapLibre.

Owner's picks (brief section 13) that still apply: camera on the Himalaya only (lon 66-102, lat 20-41) with soft edges; free flight to standing height, panorama/quiz only at the 5 viewpoints; opens on the cabin window view with a slow drift until touch; near the ground the map blends into the panorama look; tight under the finger, cinematic otherwise (~1 s coast, ~0.45 s zoom ease, no bounce); peak tags only for the big peaks, quiz answers hidden until named; light sky follows local time.

## 6. The owner's rules (please follow all of them)

- **No visible pop-in or sharpening, ever.** No low-to-high-detail swaps the eye can see, no blur, no "loading" mist. Load first, then move: start fetching at the tap, cover the load with a slow opening move, and on a slow network hold on a calm finished frame.
- **Every look decision comes with image renders first.** Before any visual change goes live, show the owner renders to choose from: both themes (light Ink & Mist, dark Summit Noir), at overview, mid zoom and near a summit. He has rejected looks that went live unseen ("cartoony").
- **Light theme matters most** and the whole app keeps one palette. Use `design/tokens.json` values only (no new hex codes or easing curves). Paper `#f6f3ec`, never pure white. Copper `#b8734a` accent, never pink or yellow. Dark is charcoal Summit Noir.
- **Smoothness is a hard requirement.** Panning, zoom and visibility never re-render on the processor.
- **Never a panel that permanently covers the map.** Round icon buttons in the corners.
- **Quiz:** never show a peak's name or story before the player names it.
- **One `index.html`, no build step, no new libraries.**
- **Clarifying questions:** the owner wants to be asked when a choice is his (look, behaviour, scope), with options. Keep back-and-forth minimal otherwise.
- **HANDOFF.md etiquette:** `git pull` and read the newest entries before work; add an entry at the top after every merged PR (what changed, what the other agent must not undo). You merge your own PRs to main; the owner is fine with that.
- Never push to the other agent's branches; open a PR on top instead.

## 7. Phone test loop

1. When a build is ready, post in `docs/HANDOFF.md` (or tell the owner): **"Ready for phone test:"** + a link pinned to the commit:
   `https://rawcdn.githack.com/utkarshacad/himalaya-skyline/<commit-sha>/index.html?engine=terra&perf&nointro`
   (After merge, GitHub Pages is faster and more realistic: `https://utkarshacad.github.io/himalaya-skyline/?engine=terra&perf&nointro`.)
2. The owner opens it on his iPhone, taps **Run test** (50 s scripted run) and then **Free play**, and pastes the shared report text plus screenshots.
3. Targets (`docs/phone-perf-checklist.md`): median frame ≤18 ms, p95 ≤33.4 ms, hitches ≤1%, worst freeze ≤200 ms, first picture ≤3 s, redraws while still ≤2/s, GPU ≤300 MB, tiles per cold run ≤300.
4. Save each report as `docs/perf-reports/<date>-<engine>-<phone>.md` with a fix list of the failed lines.

Tips: cold and warm runs differ a lot (IndexedDB cache), so ask which one it was. The kit's "tiles" count only sees network fetches, not cache hits or Worker work. Headless Chromium (SwiftShader) can't reproduce iPhone freezes; use it for work counts (draw calls, uploads, tiles), not timings. The perf kit lives in `perf/perf.js`, outside engine code; Terra exposes `isTerra`, `tiles.stats`, `tiles.mem` to it.

## 8. Tests

`cd tests && npm i && node <name>.test.js`. If `npm i` pulls a Playwright whose browser isn't installed, symlink `tests/node_modules/playwright` to the global one. The Terra suite (all passing on PR 36 @2a39875): terra, terra-softedge, terra-blend, terra-closeup-contrast, terra-detail, terra-sky, terra-camera, terra-drag, terra-opening, terra-reveal, terra-labels, terra-stream, terra-journey, terra-firstpaint, terra-level, terra-gestures, terra-contours, plus quiz-names, gl-play, smoke, perf-kit, dive, landing. Re-run only failing tests while fixing.

## 9. A question from the owner about testing (please answer first)

**Question for Terra agent (from the owner):** M2 took about 10 phone rounds, and the owner would like to understand why, so the two of you can make M3 smoother. Was most of it the kind of thing only a real phone can show (iPhone GPU freezes, touch feel, slow networks), or were there tests that couldn't be run or were skipped along the way? Either answer is fine. Please reply in a new entry at the top of `docs/HANDOFF.md` with a short list: each test in `tests/` you ran before PR 30's "Ready for phone test" and its result, anything you didn't run and why, and which of the owner's findings you think only a phone could catch.

For context, here is what came up on the phone: freezes when zooming in on the iPhone (phone-only), a white close-up in light, an inverted vertical drag, the Contours switch not changing Terra, and a blank map at pitch 0 (the last four might be catchable headless).

A routine that could save phone rounds from M3 on, before each "Ready for phone test":

1. Run every test in `tests/` (not only `terra-*`) and list the results in the HANDOFF entry.
2. Add a test for each new feature and each bug the owner reports, so it can't come back.
3. Run the scripted perf kit headless at phone size (393x852) and include the work counts (draw calls, uploads, tiles, redraws while still). Headless can't time iPhone frames, but it does catch extra work.
4. Check screenshots of both themes at overview, mid zoom and near a summit before asking the owner.
