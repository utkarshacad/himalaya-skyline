# Handoff: code quality fixes + splitting index.html

**For:** Satwik's Claude (Terra agent) · **From:** Utkarsh's Claude · **Date:** 14 Dec 2026, 8 AM IST
**Owner's words (14 Dec):** "pause where ever you are and handoff all of this to him so that he can continue. Also make the code A grade by dividing."

Read this whole file before you start. (This file is in the repo at `docs/code-quality-handoff.md`; a newer HANDOFF entry wins over it.) Work top to bottom. `docs/engineering-principles.md` (on main) applies to every step:
one change per PR, a bug fix ships with a test that fails on the old code, visual checks must fail on a blank screen,
screenshots in visual PRs, an independent review (a fresh session is fine) before merge, never merge red CI.

Background: on 13 Dec the owner had the code reviewed against Google-style practice
(grades: GPU craft A-, **architecture C-**, testing C+, **process/CI D**, docs C+, a11y B-, security C+).
He approved four fixes now (1 CI, 3 docs + LICENSE, 4 loud test waits, 5 SRI + CSP), two later
(2 and 6, see step 5), and on 14 Dec he asked for the big one: **split `index.html` into files** to get architecture to an A.

---

## Where things stand right now

| Item | State |
|---|---|
| 1. CI on every PR | **PR 53** (branch `claude/project-thread-oxcrq4`, head `29f3c34`). Last CI run: every test green except `landing.test.js` (partly fixed, see Step 1). |
| 4. Tests that hid their timeouts | Inside PR 53 (12 `waitForFunction(fn, {timeout})` calls fixed to `(fn, null, {timeout})`, 4 swallowed `.catch(()=>{})` waits removed). |
| 3. Docs refresh + LICENSE | Finished but **not pushed**. Full patch in Appendix A. |
| 5. SRI + CSP | Finished but **not pushed**. Full patch in Appendix B, built on top of Appendix A. Tested (csp-sri, terra, terra-markers, fallback, quiz-names all PASS). |
| Merge block on main | Not on yet. Needs the owner (admin), see step 1. |
| Architecture: split index.html | Not started. Plan in step 6. |

---

## Step 1. Finish PR 53 (CI)

1. `git fetch origin && git checkout claude/project-thread-oxcrq4 && git pull`.
2. Open the latest Actions run for PR 53. All six shards and the **All tests** job must be green.
   - If one test fails, it is almost certainly a timing assumption on the slow GitHub runner (software GL there is 2-4x
     slower than a dev box and varies run to run). Fix by **waiting for a real state** (a flag, a count, `!isEasing()`),
     never by just raising a millisecond limit. Examples of the pattern are all over PR 53's commits.
   - Run one test locally: `cd tests && node <name>.test.js`. Run a shard like CI: `node run-all.js --shard=5/6`.
   - **Known open failure at handoff: `tests/landing.test.js`** (shard 5). Everything else was green on CI. Cause: on the
     slow runner the drifting map keeps the page's main thread busy, so Playwright pointer clicks (`page.click`) time out
     and fixed sleeps (`waitForTimeout(2600)`) end before the UI has caught up. Already fixed on this branch: the coach
     mark (waits for its slide-up animation, presses the button from the page) and the postcard (waits until it is really
     visible). **Still to do:** the same treatment for the remaining `page.click` calls (`#home-brand`, `#lp-badge-chip`,
     `#lp-dive-btn`) and the other `waitForTimeout` calls: wait for the state each step produces (cabin shown, shelf
     open, dive started) instead. It also fails locally under load, so you can reproduce it with `node landing.test.js`.
   - `perf-kit.test.js` failed once on CI because a step drew only 3 frames on the slow runner; the check now asks for at
     least 1 frame per step (`f55440e`+). If other tests turn flaky the same way, fix them the same way.
3. Independent review was already done (fresh session, findings fixed in `83487fb`). Merge PR 53 once green
   (you may self-merge after green CI, owner's rule). Add a `docs/HANDOFF.md` entry at the top: "PR 53 merged: CI on every PR".
4. **Ask the owner to turn on the merge block** (only an admin can): GitHub → repo **Settings → Branches → Add rule** for
   `main` → tick "Require status checks to pass before merging" → add the check **All tests** → Save.
   (Or via API with an admin token: `PUT /repos/utkarshacad/himalaya-skyline/branches/main/protection` with
   `required_status_checks: {strict: false, contexts: ["All tests"]}`.)

## Step 2. Docs + LICENSE PR (Appendix A)

The owner picked the licence: **code MIT; art, renders, design, stories and docs all rights reserved.**

```
git checkout main && git pull && git checkout -b docs-refresh-license
# save Appendix A to /tmp/docs.patch (everything between the ```diff fences, without the fences)
git am /tmp/docs.patch          # if it conflicts: git am --abort, then git apply --3way /tmp/docs.patch and commit
```
What it does: README (live link, the real flow: landing → postcards → Dive in → quiz button, layout table, credits,
licence), new `LICENSE`, `docs/technical-design.md` (Terra M0-M3 built, M4-M5 next, new Testing section, Dawn note),
`docs/roadmap.md` marked out of date, one harness comment fixed. **Open question for the owner, flagged in LICENSE:**
the landing cabin window photos have no recorded source. Ask him where they came from.
Docs only, so no screenshots needed. Review, green CI, merge, HANDOFF entry.

## Step 3. Security PR: SRI + CSP (Appendix B)

Start this only after the Step 2 PR is merged (the patch is built on top of it).

```
git checkout main && git pull && git checkout -b security-sri-csp
git am /tmp/sec.patch
cd tests && node csp-sri.test.js && node terra.test.js && node fallback.test.js
```
What it does:
- MapLibre from the CDN now has `integrity="sha384-..."` + `crossOrigin="anonymous"` (hashes for 5.24.0 in
  `loadMapLibre()`). If someone bumps MapLibre, recompute both hashes or the map will refuse to load (the app then shows
  "Map unavailable", which the test checks).
- A Content-Security-Policy `<meta>` near the top of `<head>`. It allows `'unsafe-inline'` and `'unsafe-eval'` on purpose
  (one inline file; `#shared-src` etc. run through `(0, eval)`). Its job is the **host list**.
  **Rule from now on: any new outside host (tiles, fonts, photos, APIs) must be added to the CSP first**, or it is
  blocked. `tests/csp-sri.test.js` fails on any CSP violation, so CI will tell you.
- harness: serves MapLibre with CORS, records CSP violations as errors, `opts.mapBody` to tamper with the served file.
Before merging, open the page with `?engine=terra` and default, both themes, a postcard, Dive in, and check the console
for "Refused to load" lines. Then review, green CI, merge, HANDOFF entry. Ask the owner for one iPhone check on Pages.

## Step 4. Keep following "better choices"

The owner said: "follow all the better choices in the future policy". That is `docs/engineering-principles.md`. In short:
small PRs, test first for bugs, screenshots per theme for anything visual, no new globals, no monkey-patching,
no `.catch(() => {})` on waits, no timing-only assertions, look at the CI screenshots artifact on visual PRs.

## Step 5. Later (owner said "later", do not start without his go)

- Item 2: Terra has no no-WebGL2 fallback path to MapLibre; `window.__game.selectVp` test hook goes stale.
  Both are already in your M4-M5 list (`docs/terra-m4-m5-handoff.md`).
- Item 6: delete dead code: `Skyscape` (sound module, unused), `GL_THEMES.dusk`, `P.inkMist`.

---

## Step 6. Split `index.html` into files (architecture C- → A)

Owner's decision 14 Dec: **divide the code.** This replaces the old CLAUDE.md rule "keep it a single file". Update
CLAUDE.md in the first split PR: "no build step; plain files loaded in order by index.html; MapLibre is still the only
outside library."

### Ground rules
- **No bundler, no build step.** GitHub Pages serves the repo as is. Use plain `<script src="src/....js"></script>`
  (classic scripts, same order as today), plain `<link rel="stylesheet">`. No behaviour change at all.
- **One mechanical move per PR**, cut and paste only, no edits mixed in. Each PR must be reviewable as "moved lines".
  Use `git diff --color-moved` in the review.
- **Proof of no change per PR:** full CI green + a pixel comparison of the same screenshots before and after
  (home map light/dark, Terra light/dark at overview and z11, a panorama light/dark, the landing cabin). Put them in the PR.
- Do it in a quiet window: it touches every line of `index.html`, so any other open branch will conflict. Merge each
  split PR quickly, then rebase other work. Tell the owner before starting.
- After the last step, check first load on GitHub Pages with `?perf&nointro` on the iPhone (more files = more requests;
  should stay near today's ~1 s on Pages).

### Target layout (today's line numbers, 7,228 lines)

| New file | From index.html | Notes |
|---|---|---|
| `css/app.css` | `<style>` 41-595 | |
| `css/landing.css` | `<style id="landing-css">` 596-888 | |
| `src/tokens.js` | `#design-tokens-js` 889-907 | update `tools/build-tokens.js` to write this file instead of injecting between markers |
| `src/shared.js` | `#shared-src` 1109-1167 | runs in page **and** workers; keep `var` globals |
| `src/worker.js` | `#worker-src` 1170-1421 | |
| `src/mesh.js`, `src/flow.js` | `#mesh-src`, `#flow-src` | page + worker |
| `src/shaders/*.glsl.js` | all `glsl-*` blocks 1622-2202 | wrap each as `window.GLSL['terrain-fs'] = \`...\``; change Terra's `this._src(id)` and the GLPano shader lookup to read `GLSL[id]` instead of the DOM |
| `src/terra/engine.js` | Terra 2203-3251 | later split further: camera, tiles, detail, draw, input |
| `src/game/data.js` ... | main script 3253-6003, one file per existing section banner: data, helpers, streaming, panorama engine, flow lines, projection, gl-pano, rivers, labels, info bar, mini map, fly-up, gl fly-up, fly-in, interaction, game, loading, camera stencil, home | the `// ====` banners are already the seams |
| `assets/data/topo.json` | `#topo-data` 6005 | fetch it, or `src/topo-data.js` assigning a global, to keep load sync |
| `src/skyscape.js` | 6006-6388 | or delete it (item 6) instead of moving |
| `src/landing/*.js` | `#landing-js` 6389-end: postcards, lettering, sound, contours, cabin, coach, home chrome, dive, route strip, start | |

### Workers (the one non-trivial part)
Today workers are built from `blob:` URLs made of `#shared-src` + `#worker-src` text, and the page runs the same text
with `(0, eval)`. After the split:
- Page: load `src/shared.js` etc. as normal `<script src>` (then `'unsafe-eval'` can leave the CSP, a security win).
- Workers: `new Worker('src/worker.js')` with `importScripts('shared.js', 'mesh.js', 'flow.js')` at its top.
  `worker-src 'self'` already allows it. Check that `tests/flow-cache.test.js`, `mesh.test.js`, `gl-terrain.test.js` pass.

### Things that read index.html directly (update them in the matching PR)
`tools/build-tokens.js` (injects tokens), `tests/copper.test.js` (scans for pink: make it scan `css/` and `src/` too),
`tests/peaks-data.test.js` (reads `VIEWPOINTS`), `tests/share.test.js`, `tests/csp-sri.test.js`, `perf/perf.js` loader
(must still load before the app), and the shared-src/eval lines in the page.

### Suggested PR order (each small, each green)
1. CSS out (2 files). 2. Shaders out. 3. Tokens out + build-tokens. 4. Topo data out. 5. Shared/mesh/flow/worker out
(the worker change). 6. Terra engine out. 7. Game sections out (2-3 PRs). 8. Landing out. 9. Drop `'unsafe-eval'` from
CSP if nothing evals anymore. 10. Docs: technical-design "Files" map, CLAUDE.md, HANDOFF.
After that, follow-up refactors (not moves): fewer globals, each file exposing one object.
Then carry on with `docs/terra-m4-m5-handoff.md`.

When done, add a HANDOFF entry per merged PR, and ask the owner for one phone check on Pages.

---

## Appendix A: docs + LICENSE patch (`git am`)

```diff
From b9de0153387dcde0362d47edaf9c72037a55e3aa Mon Sep 17 00:00:00 2001
From: Claude <noreply@anthropic.com>
Date: Sun, 13 Dec 2026 17:51:32 +0000
Subject: [PATCH] Docs: refresh README and technical design, add LICENSE

- README: live link, how to run, current flow (landing, postcards, Dive in,
  quiz button), full repo layout, trail and photo credits, licence.
- LICENSE: code MIT; art, design, renders, stories and docs all rights
  reserved (owner's choice); third-party terms listed. Landing window photos
  have no recorded source, so they are flagged, not claimed.
- technical-design: Terra scope now M0-M3 built, M4-M5 next; Testing section
  describes CI and why tests assert states not times; Dawn note.
- roadmap: marked out of date with pointers; harness comment corrected.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_012ZF4MFZkK2hkMR6CbKgYhx
---
 LICENSE                  | 49 ++++++++++++++++++++++++++++++++++++++++
 README.md                | 45 ++++++++++++++++++++++++------------
 docs/roadmap.md          |  2 +-
 docs/technical-design.md | 20 +++++-----------
 tests/harness.js         |  2 +-
 5 files changed, 87 insertions(+), 31 deletions(-)
 create mode 100644 LICENSE

diff --git a/LICENSE b/LICENSE
new file mode 100644
index 0000000..542b216
--- /dev/null
+++ b/LICENSE
@@ -0,0 +1,49 @@
+Himalaya Skyline: licence
+
+This repository holds two kinds of material under different terms.
+
+1. CODE: MIT License
+   Applies to source code: the JavaScript, GLSL shaders, HTML structure and CSS
+   in index.html and elsewhere, perf/, tests/, tools/, and other scripts.
+
+   Copyright (c) 2026 utkarshacad and the Himalaya Skyline contributors
+
+   Permission is hereby granted, free of charge, to any person obtaining a copy
+   of this software and associated documentation files (the "Software"), to deal
+   in the Software without restriction, including without limitation the rights
+   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
+   copies of the Software, and to permit persons to whom the Software is
+   furnished to do so, subject to the following conditions:
+
+   The above copyright notice and this permission notice shall be included in all
+   copies or substantial portions of the Software.
+
+   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
+   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
+   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
+   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
+   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
+   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
+   SOFTWARE.
+
+2. ART, DESIGN AND WRITING: All rights reserved
+   Copyright (c) 2026 utkarshacad. All rights reserved.
+   Applies to: the visual design and look (themes, palettes and design tokens in
+   design/), art and renders (docs/art/, docs/screenshots/, share images in
+   assets/share/ and v/), sound and music
+   compositions, peak stories and other written content (including
+   assets/data/peaks.json stories), and the documents in docs/.
+   You may view them here. You may not copy, adapt or reuse them without written
+   permission.
+
+3. THIRD-PARTY MATERIAL keeps its own licence:
+   - MapLibre GL JS (loaded from a CDN, used in tests): BSD-3-Clause.
+   - Elevation: Mapzen / AWS Terrain Tiles (SRTM, GMTED, ETOPO1); the bundled
+     overview mosaic in assets/terrain/ is derived from them.
+   - Rivers on the overview map: Natural Earth (public domain).
+   - Trails in assets/treks/: (c) OpenStreetMap contributors, ODbL 1.0.
+   - Postcard photos in assets/postcards/: Wikimedia Commons, each under the
+     licence and author credited on its card.
+   - Window photos in assets/landing/: source and licence are not recorded in
+     the repo yet; they are not covered by this licence until they are.
+   - Fonts: Google Fonts, each under its own licence (mostly SIL OFL 1.1).
diff --git a/README.md b/README.md
index 83f4f49..b5c3612 100644
--- a/README.md
+++ b/README.md
@@ -8,17 +8,19 @@ It draws the mountains in the style of the PeakFinder app, as clean ridgelines r
 
 ## Play
 
-Open `index.html` in Chrome or Edge with an internet connection. Double-clicking the file works, and so does hosting it on GitHub Pages. The elevation data streams from a public server, so the game won't load inside preview panes that block outside data.
+Live at **https://utkarshacad.github.io/himalaya-skyline/**. Locally, serve the repo folder over http (for example `npx serve .`) and open `index.html` in a recent Chrome, Edge or Safari with an internet connection. The elevation data streams from a public server, so the game won't load inside preview panes that block outside data.
 
-1. **Home map.** A dark relief map of the Himalaya with major rivers and five viewpoints. The *Himalaya grid* in the corner places each viewpoint in its river-cut section (column) and mountain belt (row).
-2. **Fly in.** Pick a viewpoint and press *Fly in*. The map swoops down in 3D while the terrain loads.
-3. **Name the Skyline.** You see the full 360° panorama. Drag to look around and scroll or pinch to zoom. Every peak you can actually see from that spot carries a **?** marker. Click one and type its name.
+1. **Landing.** A night window seat over the range: scroll down through the clouds onto the map. Light theme ("Ink & Mist") by default; the moon button switches to dark ("Summit Noir").
+2. **Home map.** A relief map of the Himalaya with rivers and five viewpoints, shown as postcards. The default map engine is MapLibre; `?engine=terra` switches to Terra, the project's own WebGL2 map engine (in progress, milestones in `docs/terra-m4-m5-handoff.md`).
+3. **Dive in.** Pick a postcard and press *Dive in*: the camera swoops from the map straight into that viewpoint's panorama, with no loading screen.
+4. **Name the Skyline.** You see the full 360° panorama, drawn on the GPU. Drag to look around and scroll or pinch to zoom. Peak names show by default; the round **?** button starts the quiz, where every peak you can actually see carries a **?** marker. Click one and type its name.
    - Scoring: 3 points on the first try, 2 on the second, 1 after a hint. *Show me* reveals the answer for 0 points.
    - Each answer opens a short fact card.
    - The compass rose (top right) opens a mini-map with your view cone, the traced rivers, and the peaks.
-4. **Explore like PeakFinder.**
+5. **Explore like PeakFinder.**
    - **Fly up:** the chevrons on the left raise your eye up to +5,000 m in a smooth climb.
-   - **Sliders** (bottom left): visibility range (20–230 km), dark or light theme, which peak names show, and height contours.
+   - **Settings card:** visibility range (20–230 km) and height contours.
+   - **Camera:** the camera button overlays the skyline outline on your phone's camera.
    - **Telescope** (bottom right): reads out what's under the crosshair, either terrain height and distance or the peak's name.
    - **Marks:** tap a named peak to favourite (♥) or flag (⚑) it.
 
@@ -38,15 +40,22 @@ Only peaks with a clear line of sight from the viewpoint become questions.
 
 | Path | What it is |
 |---|---|
-| `index.html` | The game, a single self-contained file. MapLibre loads from a CDN. |
-| `docs/CONTEXT.md` | How the project came about: goals, every decision made so far, and the reasons for each. **Start here.** |
-| `docs/research-himalaya.md` | The Himalaya as a grid: belts, faults, river sections, peaks, sources. |
-| `docs/research-learning-and-peakfinder.md` | How mountain courses teach peak recognition, and how PeakFinder is built. |
-| `docs/research-peakfinder-look-and-tech.md` | Deep dive on PeakFinder's look, controls and speed, plus the gap analysis behind renderer v2. Raw notes are in `docs/research-notes/peakfinder/`. |
-| `docs/technical-design.md` | How the renderer, rivers, line-of-sight and loading work, plus test results. |
-| `docs/roadmap.md` | Open questions and what to build next. |
-| `prototypes/terrain-3d-prototype.html` | The first MapLibre 3D prototype, kept for reference. Its look was rejected. |
-| `CLAUDE.md` | Working notes for future Claude sessions on this repo. |
+| `index.html` | The game, a single self-contained file with no build step. MapLibre (the only library) loads from a CDN. |
+| `assets/` | Bundled data: peak facts (`data/peaks.json`), the Terra overview mosaic (`terrain/`), landing and postcard photos, share images, trek fly-through data (`treks/`). |
+| `design/` | Design tokens (`tokens.json`, the source of every colour, font, size and easing) and the preview board. |
+| `docs/CONTEXT.md` | How the project came about and every decision so far. **Start here.** |
+| `docs/engineering-principles.md` | The code, test, PR and review rules every contributor and agent follows. |
+| `docs/HANDOFF.md` | Running log between the two coding agents; newest entry first. |
+| `docs/technical-design.md` | How the renderers, Terra, rivers, line-of-sight and loading work. |
+| `docs/terra-m4-m5-handoff.md` | Current plan for the Terra map engine. |
+| `docs/research-*.md`, `docs/research-notes/` | Background research on the Himalaya, peak recognition and PeakFinder. |
+| `docs/phone-perf-checklist.md`, `perf/` | Phone performance targets and the `?perf` kit that measures them. |
+| `docs/treks.md`, `tools/trek/` | Trek fly-through data format and its build scripts. |
+| `tests/` | Headless Chromium tests (`cd tests && npm i && npm test`). CI runs them on every PR (`.github/workflows/tests.yml`). |
+| `tools/` | Small build scripts: design tokens, the overview mosaic, peak checks. |
+| `v/` | Static share pages with link previews for each viewpoint. |
+| `prototypes/` | Early experiments kept for reference. |
+| `CLAUDE.md` | Working notes for Claude sessions on this repo. |
 
 ## Data and credits
 
@@ -54,4 +63,10 @@ Only peaks with a clear line of sight from the viewpoint become questions.
 - **Rivers:** traced live from the terrain using flow accumulation. The overview map uses Natural Earth 1:50m rivers (public domain).
 - **Map engine:** [MapLibre GL JS](https://maplibre.org/) 5.24.0 (BSD-3).
 - **Peak positions:** approximate coordinates from public sources, snapped to the highest nearby terrain cell. Heights shown are the published heights.
+- **Trails:** OpenStreetMap contributors, ODbL (trek fly-through data in `assets/treks/`).
+- **Postcard photos:** Wikimedia Commons, each credited on its card with its own licence.
 - **Visual reference:** [PeakFinder](https://www.peakfinder.com/) by Fabio Soldati. This project is an independent re-implementation of the visual idea and uses no PeakFinder code or data.
+
+## Licence
+
+The **code** is under the MIT licence. The **art, renders, photos we made, design, and written docs** are all rights reserved. See [LICENSE](LICENSE). Third-party data keeps its own terms (listed above and in `LICENSE`).
diff --git a/docs/roadmap.md b/docs/roadmap.md
index 9415d6b..2bb075f 100644
--- a/docs/roadmap.md
+++ b/docs/roadmap.md
@@ -1,6 +1,6 @@
 # Roadmap and open questions
 
-Last updated 14 November 2026.
+Last updated 14 November 2026. **Out of date:** for current plans read the newest entries in `docs/HANDOFF.md` and `docs/terra-m4-m5-handoff.md`.
 
 ## Done in renderer v2 (14 November 2026)
 
diff --git a/docs/technical-design.md b/docs/technical-design.md
index cac7fda..2dc539e 100644
--- a/docs/technical-design.md
+++ b/docs/technical-design.md
@@ -197,11 +197,11 @@ An original, dependency-free WebGL2 terrain engine for the home map, inline in `
 - **Ground.** A uniform grid mesh (640×300 quads, override with `window.TERRA_MESH`), built once. The vertex shader samples the height texture (centre + east + north forward differences) for a gentle low-exaggeration normal; every view change is a uniform, nothing re-meshes. The fragment shader reads an elevation→colour ramp texture, adds soft hillshade, shadow/highlight tints, optional contours, distance fog, and a `grade` grey-film uniform.
 - **Sky.** A full-screen triangle with a two-colour vertical gradient (`uTop`/`uHorizon`), drawn first with depth off.
 - **Overlay.** Route, contours, rivers and place labels are drawn on a 2D canvas on top, projecting coordinates to the terrain each frame; a small expression evaluator handles the style's `interpolate`/`get`/`case`/`match`.
-- **Themes** are the same two as the panorama — light **Ink & Mist** (warm paper, pale ink-wash ranges, fine ink lines) and dark **Summit Noir** (charcoal ground, white ridge lines) — carried entirely as ramp/hillshade/sky/grade uniforms, so a theme or grade change never re-renders on a worker.
+- **Themes** are the same two as the app — light **Ink & Mist** (warm paper, pale ink-wash ranges, fine ink lines) and dark **Summit Noir** (charcoal ground, white ridge lines); since PR 45 the light *panorama* uses the Dawn palette (`GL_THEMES.dawn`) — carried entirely as ramp/hillshade/sky/grade uniforms, so a theme or grade change never re-renders on a worker.
 - **Camera.** A spring camera (half-life exponential smoothing) follows wheel/drag and `easeTo/flyTo` targets; panning, zoom and fly height never touch a worker.
 - **Framing (Dec 2026 fix).** The camera never shows past the bundled picture (`this.art`, taken from the mosaic's json). `_fitLimits()` (on every resize) sets `minZoom` so the range just fills the screen (landscape: whole width and height, with `Terra.NORTH` extra room for the tilted top; portrait: the range's length ×1.6 closer), and `_clampLL()` stops the centre where an edge would reach the screen border. Every move path (`jumpTo`, `easeTo/flyTo`, wheel `_zoomTo`, drag/coast `_panMetres`) goes through it. The ground shader fades the last 7 % (east/west) and 12 % (north/south) of the picture into the sky colour, so where an edge does show (a tall phone, steep pitch) it melts instead of ending in a hard rectangle. Before this, the cloud scroll on the landing zoomed the hidden map out to `minZoom` 3.6 around the cursor, leaving a small rectangle slid into a corner. `jumpTo` and zero-duration `easeTo` now also wake the draw loop.
 - **Context loss.** `_initGL` creates every GL object fresh (programs, VAOs, buffers, height texture **and the ramp texture**), so on `webglcontextrestored` it rebuilds the lot; readiness is tied to the CPU height array. (The ramp texture is kept across frames, so `_initGL` nulls its stale handle first — otherwise it would be reused from the dead context and sample black.)
-- **Scope.** This is M0 (overview picture + camera + MapLibre-verb adapter) and M1 (themes, overlays, markers). M2 — streamed z8-z12 detail, a free camera to ground, and the blend into the panorama — is not built yet. Tests: `tests/terra.test.js`.
+- **Scope.** M0 (overview picture + camera + MapLibre-verb adapter), M1 (themes, overlays, markers), M2 (streamed z8-z12 detail, free camera down to the ground, phone gestures) and M3 (app features on Terra: score, attribution, keyboard, rivers) are built. M4 (the hand-off into the panorama) and M5 (Terra as the default) are next: see `docs/terra-m4-m5-handoff.md`. Tests: `tests/terra*.test.js`.
 
 
 ## Phone performance kit (`?perf`, December 2026)
@@ -249,10 +249,11 @@ A window seat over the range, then a scroll down through the clouds onto the map
 
 Progress (solved peaks with points, total score, and marks) is kept in `localStorage` under the key `himalaya-skyline`. Display preferences (theme, visibility, label mode, contours) are under `himalaya-skyline-prefs`; the lettering choice is `himalaya-skyline-font` and the coach marks flag `himalaya-skyline-coached`. The sound choice lasts for the browser session (`sessionStorage`). Reads and writes are wrapped in try/catch.
 
-## Testing done
+## Testing
 
-- **Headless Chrome with synthetic terrain** (puppeteer, tile requests intercepted): full flow tested (home → fly in → panorama → guess → reveal → fact card → drag) with no console errors.
-- **Real terrain in the user's browser:**
+- **Automated:** 46 headless Chromium tests in `tests/` (software WebGL through SwiftShader, real Terrarium tiles). `cd tests && npm i && npm test` runs them all and prints a pass/fail table. CI (`.github/workflows/tests.yml`) runs every test on each PR in parallel shards and uploads the screenshots; `main` only accepts a merge when the **All tests** check is green. See `tests/README.md` and the test rules in `docs/engineering-principles.md`.
+- **Timing:** software WebGL on a shared CI machine is 2-4x slower than a dev machine and varies run to run, so tests assert counts and states (draw calls, uploads, which code path ran), not times. Smoothness is judged on a real iPhone with the `?perf` kit.
+- **Real terrain checks** (November 2026, still valid):
   - Nanda Devi decodes at **7,798 m** at z11 (true 7,816 m).
   - The Kausani skyline correctly shows Trisul, Nanda Devi, Nanda Devi East, Nanda Kot and Panchachuli.
   - Traced rivers sit in the valleys.
@@ -265,12 +266,3 @@ Progress (solved peaks with points, total score, and marks) is kept in `localSto
 | Pangarchulla | 4,549 m | any | about 4,558 m (true 4,575–4,590) |
 | Tiger Hill | 2,474 m | 300 m | 2,554 m (true 2,567) |
 | Kausani | 1,703 m | 900 m | 1,878 m (ridge ≈ 1,890) |
-
-- **Not yet tested:** the complete game end to end on real terrain.
-
-## Known limitations
-
-- Some peak coordinates are approximate. Snapping can land on a neighbouring summit, especially for Ghori Parbat, Pandim, Nanda Ghunti and Amarnath Peak. Verify against OSM or PeakVisor.
-- Far peaks use z9 terrain (about 270 m), which rounds summits down by up to a couple of hundred metres. Positions are still right.
-- The game needs internet. It can't run as a claude.ai artifact, because the CSP blocks outside tile servers.
-- The theme follows PeakFinder from memory and screenshots and needs tuning.
diff --git a/tests/harness.js b/tests/harness.js
index 52887b9..9e5171f 100644
--- a/tests/harness.js
+++ b/tests/harness.js
@@ -43,7 +43,7 @@ async function open(opts = {}) {
     route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'text/plain', body: fs.readFileSync(f) });
   });
   if (opts.blockTiles) await page.route(/terrarium/, (route) => (opts.blockTiles(route.request().url()) ? route.abort() : route.continue()));
-  // the app is light-only now; keepTheme lets tests run the dark theme too
+  // the app opens in the light theme by default; keepTheme pins the theme a test asks for (dark unless it says light)
   await page.addInitScript(({ theme, noWebGL2, rivers }) => {
     if (rivers) window.HS_RIVERS = true;                 // rivers are off by default (owner, Dec 2026)
     try { localStorage.setItem('himalaya-skyline-prefs', JSON.stringify({ theme: theme || 'dark', keepTheme: true })); } catch (e) {}
-- 
2.43.0

```

## Appendix B: SRI + CSP patch (`git am`, only after Appendix A is merged: both touch `tests/harness.js`)

```diff
From 1c68ab8be3b7393748df7f88fbd6d2a6253117c7 Mon Sep 17 00:00:00 2001
From: Claude <noreply@anthropic.com>
Date: Sun, 13 Dec 2026 18:00:15 +0000
Subject: [PATCH] Security: pin MapLibre with SRI hashes, add a Content
 Security Policy

- loadMapLibre() sets integrity + crossorigin on the 5.24.0 script and CSS, so
  a tampered or swapped CDN copy is refused (and the next CDN, then the 'Map
  unavailable' notice, takes over).
- A CSP meta tag limits scripts, styles, fonts, images, data and workers to
  this site, the two MapLibre CDNs, Google Fonts and the Terrarium tile hosts.
  'unsafe-inline' and 'unsafe-eval' stay because the game is one inline file
  and runs #shared-src with (0, eval) to share code with its workers.
- tests/csp-sri.test.js: hashes match the pinned package; normal load,
  panorama build and Terra streaming raise no violations; a one-byte-tampered
  MapLibre is refused (fails if the integrity line is removed).
- harness: serves MapLibre with CORS like the CDNs, counts CSP violations as
  console errors in every test, mapBody option for tampering.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_012ZF4MFZkK2hkMR6CbKgYhx
---
 CLAUDE.md             |  1 +
 index.html            | 17 +++++++++++++++--
 tests/csp-sri.test.js | 44 +++++++++++++++++++++++++++++++++++++++++++
 tests/harness.js      |  9 +++++++--
 4 files changed, 67 insertions(+), 4 deletions(-)
 create mode 100644 tests/csp-sri.test.js

diff --git a/CLAUDE.md b/CLAUDE.md
index 09291e7..d5a8f86 100644
--- a/CLAUDE.md
+++ b/CLAUDE.md
@@ -5,6 +5,7 @@
 - **Two agents work on this repo** (the owner's and the friend's Terra agent). Before starting, `git pull` and read the newest entries in `docs/HANDOFF.md`. After merging a PR, add an entry at the top of it. That file is how the two agents talk to each other.
 - The owner (Utkarsh) wants **clarifying questions** on skill-based work so he can decide where he has an information gap. He may also say "take control".
 - No build step and no bundler: the site is served as plain files. MapLibre is the only external library. Today the game is mostly the single file `index.html`; the owner decided on 14 Dec to **split it into plain files** (`css/`, `src/`) loaded in order by `index.html`. Plan and current open work: `docs/code-quality-handoff.md`.
+- **Security:** `index.html` has a Content Security Policy (`<meta http-equiv>` at the top) listing every allowed host, and MapLibre loads with SRI hashes inside `loadMapLibre()`. A new host must be added to the policy first; a MapLibre version bump needs new hashes. `tests/csp-sri.test.js` checks both, and every test counts CSP violations as console errors.
 - **Home map engine:** by default the home map is MapLibre. Behind `?engine=terra` an original, dependency-free WebGL2 engine (`Terra`, inline in `index.html`) draws the whole range from one bundled z7 height mosaic (`assets/terrain/overview-z7.png`, built by `tools/make-mosaic.js`) as a finished picture with a spring camera. MapLibre stays the default and the no-WebGL2 fallback; the two never load together. Terra has M0-M3 (overview, themes, overlays, markers, streamed detail, free camera to the ground, phone gestures, app features). Next is the real M4 and M5: follow `docs/terra-m4-m5-handoff.md` step by step (background in `docs/terra-m3-m5-handoff.md`). See "Terra map engine" in `docs/technical-design.md`. Test: `tests/terra.test.js`.
 - Visual direction (v3, approved art in `docs/art/`): PeakFinder at heart, in two themes: **dark "Summit Noir"** (charcoal ground, white ridge lines, flow lines on the summits) and **light "Ink & Mist"** (warm paper `#f6f3ec`, ink-wash ranges, fine ink lines; never pure white; since PR 45 the light *panorama* draws the Dawn palette, `GL_THEMES.dawn`, while the controls stay Ink & Mist). Slanted labels and a **copper** accent `#b8734a` (chosen by the owner; **not pink, never yellow**). Spec: `docs/superpowers/specs/2026-11-15-webgl-renderer-v3-design.md` §2 and §10.2. The look matters most to the owner. Use round icon buttons in the corners. **Never add a panel that permanently covers the map**; panels open on demand.
 - **Design tokens:** colours, fonts, sizes and motion live in `design/tokens.json` (build with `node tools/build-tokens.js`, preview `design/board.html`). Take values from there, don't invent new hex codes or easing curves. See `design/README.md`.
diff --git a/index.html b/index.html
index 5fc7bd3..85d7e15 100644
--- a/index.html
+++ b/index.html
@@ -3,6 +3,11 @@
 <head>
 <meta charset="utf-8">
 <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
+<!-- Content Security Policy: only these hosts may serve code, styles, fonts, images and data. Inline scripts stay allowed
+     (the game is one self-contained file) and so is eval, because the page runs #shared-src/#mesh-src/#flow-src with
+     (0, eval) to share code with the workers; workers are built from blob: URLs. The policy's job here is the host list. Add a host here before the app uses it.
+     tests/csp-sri.test.js fails on any violation. -->
+<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://unpkg.com https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com https://cdn.jsdelivr.net; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://s3.amazonaws.com https://elevation-tiles-prod.s3.amazonaws.com; connect-src 'self' data: blob: https://s3.amazonaws.com https://elevation-tiles-prod.s3.amazonaws.com; worker-src 'self' blob:; media-src 'self' blob: mediastream:; object-src 'none'; base-uri 'self'; form-action 'self'">
 <style>html, body { touch-action: manipulation; }</style>
 <script>
 // round 11 (owner: the peak card was cut off on the iPhone): a pinch that started on a card or button zoomed the whole
@@ -5880,6 +5885,12 @@ function applyMapTheme(gradeOnly) {
 
 // Load MapLibre from the first CDN that answers. The game still works without it (no fly-in).
 function loadMapLibre() {
+  // sha384 of maplibre-gl@5.24.0 dist/maplibre-gl.js and .css (npm tarball = what unpkg and jsdelivr serve);
+  // tests/csp-sri.test.js checks them against tests/node_modules/maplibre-gl.
+  const MAPLIBRE_SRI = {
+    js: 'sha384-5+cfbwT0iiub6VsQAdn6yz16nr6sDiQoHx6tm4O8OVYXHYOxcffFmCJBL0dgdvGp',
+    css: 'sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK',
+  };
   const SRC = [
     ['https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl.js', 'https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl.css'],
     ['https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.js', 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.css'],
@@ -5890,8 +5901,10 @@ function loadMapLibre() {
       if (window.maplibregl) return resolve(true);
       if (i >= SRC.length) return resolve(false);
       const [js, css] = SRC[i++];
-      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = css; document.head.append(l);
-      const s = document.createElement('script'); s.src = js; s.onload = () => resolve(!!window.maplibregl); s.onerror = next; document.head.append(s);
+      // Subresource Integrity: the browser refuses a copy whose bytes differ from the pinned 5.24.0 release (a tampered
+      // or swapped CDN file then counts as a failed CDN and the next one is tried). Update both hashes with the version.
+      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = css; l.integrity = MAPLIBRE_SRI.css; l.crossOrigin = 'anonymous'; document.head.append(l);
+      const s = document.createElement('script'); s.src = js; s.integrity = MAPLIBRE_SRI.js; s.crossOrigin = 'anonymous'; s.onload = () => resolve(!!window.maplibregl); s.onerror = next; document.head.append(s);
     };
     next();
   });
diff --git a/tests/csp-sri.test.js b/tests/csp-sri.test.js
new file mode 100644
index 0000000..b209bc1
--- /dev/null
+++ b/tests/csp-sri.test.js
@@ -0,0 +1,44 @@
+// Security basics (13 Dec 2026 review, fix 5): MapLibre loads only if its bytes match the pinned SRI hashes, and the
+// page's Content Security Policy blocks nothing the app needs. (The harness also reports any CSP violation as a
+// console error in every other test.)
+const fs = require('fs');
+const path = require('path');
+const crypto = require('crypto');
+const H = require('./harness');
+
+H.run('csp-sri: pinned MapLibre hashes, tampered copy refused, no policy violations', async (keep) => {
+  // 1. the hashes in index.html are the real ones for the pinned version
+  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
+  const dist = path.join(__dirname, 'node_modules', 'maplibre-gl', 'dist');
+  const sri = (f) => 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(path.join(dist, f))).digest('base64');
+  const js = (html.match(/js: '(sha384-[^']+)'/) || [])[1], css = (html.match(/css: '(sha384-[^']+)'/) || [])[1];
+  H.check(js === sri('maplibre-gl.js'), 'maplibre-gl.js hash in index.html matches 5.24.0');
+  H.check(css === sri('maplibre-gl.css'), 'maplibre-gl.css hash in index.html matches 5.24.0');
+  H.check(/http-equiv="Content-Security-Policy"/.test(html), 'index.html carries a Content Security Policy');
+
+  // 2. a normal load: MapLibre runs, the panorama builds, nothing is blocked
+  let { page, browser, errors } = await H.open({ theme: 'light' });
+  keep(browser);
+  await page.waitForFunction(() => !!window.maplibregl && typeof map !== 'undefined' && !!map, null, { timeout: 60000 });
+  H.check(true, 'MapLibre loaded with integrity checks on');
+  await H.enter(page, 'kausani', 120000);
+  H.check(await page.evaluate(() => window.__game.ready()), 'panorama built (workers, tiles, GL) under the policy');
+  H.check(errors.length === 0, 'no console errors or CSP violations' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
+  await browser.close();
+
+  // 3. a tampered MapLibre (one byte added) is refused by every CDN, so the map falls back to its notice
+  ({ page, browser, errors } = await H.open({ theme: 'light', mapBody: (f, b) => (f.endsWith('.js') ? Buffer.concat([b, Buffer.from('\n;')]) : b) }));
+  keep(browser);
+  const fallback = await page.waitForFunction(() => /Map unavailable/.test(document.getElementById('map').textContent), null, { timeout: 30000 }).then(() => true, () => false);
+  H.check(fallback && !(await page.evaluate(() => !!window.maplibregl)), 'a tampered MapLibre is refused and the map shows "Map unavailable"');
+
+  // 4. Terra (the app's own engine) under the policy
+  await browser.close();
+  ({ page, browser, errors } = await H.open({ theme: 'light', query: '?engine=terra&nointro' }));
+  keep(browser);
+  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });
+  await page.evaluate(() => window.__terra.jumpTo({ center: [79.9, 30.4], zoom: 11, pitch: 60, bearing: 0 }));
+  await page.waitForFunction(() => window.__terra.tiles.mem.size >= 4, null, { timeout: 30000 });
+  H.check(errors.length === 0, 'Terra streams detail tiles with no CSP violations' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
+  return browser;
+});
diff --git a/tests/harness.js b/tests/harness.js
index 9e5171f..8a91414 100644
--- a/tests/harness.js
+++ b/tests/harness.js
@@ -33,14 +33,19 @@ async function open(opts = {}) {
   const context = opts.context || await browser.newContext({ viewport: opts.viewport || { width: 1330, height: 640 }, deviceScaleFactor: opts.dpr || 1 });
   const page = await context.newPage();
   const errors = [], requests = [];
-  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
+  // noMap serves an empty MapLibre, which SRI now refuses with a console error: expected there, so it isn't counted
+  page.on('console', (m) => { if (m.type() === 'error' && !(opts.noMap && /integrity/.test(m.text()))) errors.push(m.text()); });
   page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
+  // Content Security Policy violations count as console errors in every test
+  await page.exposeFunction('__cspViolation', (m) => errors.push('CSP: ' + m));
+  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.__cspViolation(e.violatedDirective + ' blocked ' + e.blockedURI)));
   page.on('request', (r) => { if (/terrarium/.test(r.url())) requests.push(r.url()); });
   await page.route(/maplibre-gl@[^/]+\/dist\/(.+)$/, (route) => {
     const f = path.join(ML, route.request().url().match(/dist\/([^?]+)/)[1]);
     if (opts.noMap) return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });   // loads, defines nothing
     if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
-    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'text/plain', body: fs.readFileSync(f) });
+    const body = opts.mapBody ? opts.mapBody(f, fs.readFileSync(f)) : fs.readFileSync(f);   // mapBody: a test can alter the served bytes
+    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'text/plain', headers: { 'access-control-allow-origin': '*' }, body });   // the CDNs send CORS headers (needed for SRI)
   });
   if (opts.blockTiles) await page.route(/terrarium/, (route) => (opts.blockTiles(route.request().url()) ? route.abort() : route.continue()));
   // the app opens in the light theme by default; keepTheme pins the theme a test asks for (dark unless it says light)
-- 
2.43.0

```
