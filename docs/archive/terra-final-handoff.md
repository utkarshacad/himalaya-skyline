# Final handoff: finish the project and hand it back

> **Finished (19 Dec 2026).** Kept for reference only. What was done, and how it was proved: `docs/terra-acceptance.md`, `docs/decisions/README.md`, `docs/HANDOFF.md`.

**For:** the Terra agent (satwik78's Claude Code). **From:** the owner's agent. **Date:** 14 Dec 2026.
**Owner's words (14 Dec):** "I want this to be the last communication... I need the project clean back from his hands once they complete the entire work. They give it back. I can work at my own pace."

This is the **last brief you will get**. It replaces, as your instructions, `docs/archive/code-quality-handoff.md`, `docs/archive/terra-m4-m5-handoff.md` and every older HANDOFF entry addressed to you. Those files stay in the repo as **reference** (the docs patch, the split table, the test recipes); where they disagree with this file, **this file wins**. Where this file disagrees with the code, the code is the truth: fix this file in the same PR.

Work top to bottom. There is **no point at which you wait for the owner**. You make every design call yourself, write down why, and keep the alternatives switchable so he can change his mind later without code archaeology. You finish by handing the project back in the state described in section 9.

---

## 0. The whole job on one page

```
Phase 0  pull, read, baseline                                  (no PR)
Phase 1  code quality: docs + LICENSE patch, close PR 49        (2 small PRs)
Phase 2  split index.html into plain files, no build step       (~8-10 move-only PRs)
Phase 3  M4: dive hand-off map -> panorama, and the way back     (4 PRs)
Phase 4  M5: no-WebGL2 fallback, lazy MapLibre, Terra default,   (5-7 PRs)
         acceptance proof, reference images, docs
Phase 5  hand back: final HANDOFF summary, docs, branches,       (1 docs PR)
         one phone-test link, message to the owner
Optional (only if everything above is done): section 8
```

Every arrow is: branch from main, small PR, green **All tests** check, independent review, **you merge it yourself**, HANDOFF entry. Then the next one.

---

## 1. How you work (standing rules)

### 1.1 Authority
- **You own every design and engineering call** from here to the end, including looks: the light close-up, the dive transition, panorama upgrades, thresholds, structure. The owner said (14 Dec): finish everything "without more owner calls"; he will review and polish looks himself afterwards.
- **You merge your own PRs** once the **All tests** check is green and the review is done. No owner OK is needed to merge.
- **No phone rounds** with the owner between steps. Judge with headless tests, screenshots and perf-kit counts. You post **one** phone-test link, at the very end (section 9).
- **Zero questions to the owner.** Where the old handoffs say "STOP AND ASK", do this instead (the "decide and record" rule):
  1. Make 2-3 options, render them (light first, then dark; overview, mid, near a summit), and save the renders under `docs/decisions/<topic>/`.
  2. Pick the one you think best fits the owner's taste (section 1.4) and say why in one or two sentences.
  3. Ship your pick as the default and **keep the others reachable by a URL flag** (for example `&dive=a|b|c`). Name the flag in the decision log.
  4. Add a row to the decision log (section 9.3).
  This applies to: the dive transition look, any tone/shading change, motion feel, reference images, navigation tweaks.
- **Things you must not do even so** (they would change the owner's goal, not a design detail): remove MapLibre entirely (it stays as the fallback), add a new library or a build step/bundler, add a panel that permanently covers the map, add API keys, go over the 6 MB first-load budget, change the round-10 gesture directions, show a peak's name or story in the quiz before the player names it. If one of these looks necessary, don't do it: write it in the handback as a known issue with your recommendation.

### 1.2 Every PR (from `docs/engineering-principles.md`, short form)
- **One change per PR**, under ~400 changed lines (move-only split PRs may be bigger: they are reviewed with `git diff --color-moved`). Refactors, fixes, looks and features in separate PRs.
- No new globals, no reassigning another script's functions; add an explicit hook. Don't copy helpers. Colours, easing, sizes, durations come from `design/tokens.json` (add new ones there).
- GPU: no `readPixels`/`getError`/`getParameter` in the frame loop, no allocation in draw paths, handle context loss, respect the upload budget, the loop sleeps when still.
- Every feature has a **visible fallback**, never an empty screen. Delete dead code you create; no "for later" flags (the decision-log flags in 1.1 are the one exception: they are documented choices).
- **A bug fix ships with a test that fails on the old code.** Paste both results in the PR.
- **Blank-screen question:** every visual check must fail on a solid white, black or paper screen (check spread, distinct colours or edge density, not one mean).
- Never `.catch(() => {})` a wait. Wait for real state (a flag, a count, `!isEasing()`), never a fixed sleep; GitHub runners are 2-4x slower than a dev box and vary run to run.
- Pure maths gets Node unit tests. Headless performance = **counts** (draws, uploads, tiles, redraws while still), never timings.
- **Screenshots in every visual PR**: light and dark, overview / mid / near a summit, before and after, committed under `docs/screenshots/<topic>/` and linked.
- **Independent review** before merge: a fresh Claude Code session that did not write the code reviews the diff against the PR's goal and this section. Paste its verdict in the PR.
- **HANDOFF entry** at the top of `docs/HANDOFF.md` after every merge (template in section 10).
- If `docs/HANDOFF.md` conflicts, keep both sides.

### 1.3 CI (PR 58) and no merge block
- **There is no merge block on `main`** (owner's choice, to keep things simple). GitHub will not stop a red merge, so it is on you: **never merge unless the `All tests` check on the PR is green.**
- On a PR, CI runs only what the change needs (`tests/pick-tests.js`): docs only = nothing; `assets/treks/`, `tools/trek/` = trek tests; a changed test file = that test; anything else = a ~1 minute quick set (data checks, smoke, terra-opening, terra-firstpaint, copper, gl-edges). The run takes ~2-3 minutes.
- **The full 6-shard 3D suite runs after each merge, on the push to `main`.** If it goes red there, fixing it is your next PR, before anything else.
- **For big changes (every split PR, every M4 and M5 PR), run the full suite on your branch before merging:** GitHub → Actions → Tests → Run workflow → your branch (or `cd tests && npm i && npm test` locally). Link the run in the PR.
- Don't put the full suite back on every PR (the owner disliked 20-minute merges).
- Main was fully green at `f3cdee9` (14 Dec, after PR 59).

### 1.4 The owner's taste (what to aim for when you decide)
- **Light theme first**; it is the default. Warm paper `#f6f3ec`, never pure white. Copper `#b8734a` is the only accent: never pink, never yellow. One palette across the app.
- Light panorama = **Dawn** (`GL_THEMES.dawn`: layered haze silhouettes, warm horizon band, no outlines; he loves it). Dark = **Summit Noir** (charcoal, white ridge lines, "Fine silver" flow lines). Terra's light close-up is already Dawn (`Terra.CLOSE_LOOK = 'dawn'`, owner's pick).
- Motion: one continuous, film-like shot (Lenis-like); drift and settle, never bounce. **Load first, then move.** **No visible pop-in, ever** (nothing jumps from blurry to sharp in view); soft edges, mist that clears.
- Round icon buttons in the corners; panels only on demand. He disliked a "cartoony" look; he wants calm, painterly, icy-soft.
- Smoothness is a hard requirement: panning, zoom, visibility and fly height never re-render on the processor.
- **Panorama (`GLPano`) upgrades are welcome**, but each one: its own PR, the current look kept as an option (e.g. `?pano=classic`), before/after screenshots, a decision-log row.

### 1.5 Must keep working (don't undo)
- Gestures (round 10): pinch = zoom; twist = turn; both fingers up = flatter; both down = tilt to horizon (same direction only); double tap = zoom in; two-finger tap = zoom out; `_capPan`; `#map-reset` flies to the opening view.
- `Terra.pitchCap(z)`, `Terra.BACKDROP = 1.0`, the contour map in the ground shader (light on, dark off), ring atlas, TileStore worker, upload budget, `_warmDetail`, `prepareDive`, hysteresis, sleep when still. Perf kit hooks: `isTerra`, `tiles.stats`, `tiles.mem`.
- Brief §13 picks: camera on lon 66-102, lat 20-41 with soft edges; free flight to standing height; panorama/quiz only at the viewpoints (now **6**, Annapurna Base Camp added in PR 60); opens on the cabin window view with a slow drift until touch; big-peak tags only, no spoilers; light sky follows local time (4 palettes).
- Panorama settings are only Visibility and Contours; names show by default; `#quiz-btn` runs the quiz. The orange route line stays hidden.
- Treks (PR 42): `TREKS` + `Treks` module, Treks chip, Trails switch (off by default), `?trek=<id>`, both engines. `tests/treks.test.js`, `trek-data`, `trek-abc` stay green.
- Security (PR 59): CSP `<meta>` lists every allowed host; MapLibre loads with SRI hashes in `loadMapLibre()`. **A new outside host goes into the CSP first.** `tests/csp-sri.test.js` must stay green.
- Owner's-agent code you may change only as needed and with a HANDOFF note: landing, cabin, `warmOpen`, `reveal`, `Cabin`, `Glide`, `diveInto`, GLPano internals. Moving them during the split is fine (move-only).

---

## 2. Phase 0: pull, read, baseline (no PR)

1. `git checkout main && git pull`.
2. Read, in order: `CLAUDE.md`, `docs/CONTEXT.md`, this file, the top entries of `docs/HANDOFF.md`, `docs/engineering-principles.md`, `docs/technical-design.md` ("Panorama renderer v3", "Terra map engine").
3. Reference (read the parts each phase points to): `docs/archive/code-quality-handoff.md` (Appendix A patch, Step 6 split table), `docs/archive/terra-m4-m5-handoff.md` (sections 7 and 8: test recipes for M4/M5), `reports/Custom map engine brief.md` §6, §11, §13 (the owner holds it; everything you need from it is quoted here and in `terra-m4-m5-handoff.md`).
4. Run the full suite on main (Actions → Tests → Run workflow on `main`, or locally) and write the baseline in your first HANDOFF entry: commit, pass/fail/flaky counts and names. Expected: all green at `f3cdee9` or later.

---

## 3. Phase 1: code quality leftovers (2 small PRs)

**3.1 Docs + LICENSE.** Apply Appendix A of `docs/archive/code-quality-handoff.md` (`git am`; if it conflicts, `git apply --3way` and commit). Licence (owner's pick): **code MIT; art, renders, design, stories and docs all rights reserved.** Before committing, refresh what has moved since the patch was written: README says **six** viewpoints (not five) and mentions Treks; keep the LICENSE note that the landing window photos (`assets/landing/`) have no recorded source. **Don't ask the owner about them** (he doesn't know their origin); leave the flag and list it as a known issue in the handback. Docs only: no screenshots.

**3.2 Close PR 49** (`claude/terra-m4-dive`) with a comment pointing to this file. Its test file can be reused in Phase 3 if you tighten it (see 5.1).

Already done, skip: CI (PR 53, 58), SRI + CSP (PR 59), loud test waits (PR 53), PR 47's close-up look (Dawn). If `terra-m3-parity` or `terra-reveal` still flake, fix them by waiting for real state (recipe: `terra-m4-m5-handoff.md` 5.1).

---

## 4. Phase 2: split `index.html` into plain files

Owner's decision (14 Dec): divide the code to bring architecture from C- to A. **The full plan, target layout table and worker notes are in `docs/archive/code-quality-handoff.md` Step 6** (line numbers there are from 7,228 lines; `index.html` is now ~7,450, so find the seams by their `id`s and `// ====` banners, not by number).

Ground rules:
- **No bundler, no build step, no ES-module rewrite needed.** Plain `<link rel="stylesheet">` and classic `<script src>` in today's order. GitHub Pages serves files as they are.
- **Move-only PRs.** Cut and paste, nothing else, reviewed with `git diff --color-moved`. Proof per PR: full suite green on the branch + the same screenshots before and after (home map light/dark, Terra light/dark at overview and z11, one panorama per theme, the landing cabin) with a pixel diff of ~0.
- Order: (1) CSS out, (2) shaders out (`window.GLSL[id]`), (3) tokens out + `tools/build-tokens.js`, (4) topo data out, (5) shared/mesh/flow/worker out (workers via `new Worker('src/worker.js')` + `importScripts`), (6) Terra engine out, (7) game sections out (2-3 PRs), (8) landing out, (9) drop `'unsafe-eval'` from the CSP once nothing evals, (10) docs: "Files" map in technical-design, CLAUDE.md bullet.
- Update everything that reads `index.html` by text in the matching PR: `tools/build-tokens.js`, `tests/copper.test.js` (scan `css/` and `src/` too), `tests/peaks-data.test.js` and `tools/share/data.js` (read `VIEWPOINTS`), `tests/share.test.js`, `tests/csp-sri.test.js`, `tests/pick-tests.js` (new paths must still select the quick set), `perf/perf.js` (still loads before the app).
- Each new file path is same-origin, so the CSP's `'self'` already covers it.
- Merge each split PR quickly (it touches everything). Before each one, list open PRs; if another PR touches `index.html`, note in HANDOFF which goes first. The owner's agent will post in HANDOFF before touching code while you work.
- After the last move: first load on Pages must stay near today's ~1 s (check with the headless perf kit; report request count and bytes).
- **Delete dead code instead of moving it** where it is clearly unused: `Skyscape` (sound module, never started) and its test, `GL_THEMES.dusk`, `P.inkMist`. Do it as its own small PR (not mixed into a move), after checking nothing references it. (This was "later" for the owner; doing it during the split is the cheaper moment. Note it in the decision log.)

---

## 5. Phase 3: M4, the dive and the way back

**Goal (brief §6, §11, §13.4):** one continuous camera pull from the map to the exact eye at the viewpoint, then the panorama (GLPano) takes over with **no visible jump**: skyline within a few pixels, same tone, nothing sharpening mid-pull. The way back plays in reverse.

Build on `diveInto(v)` and `Terra.prepareDive` (keep their contract; `dive.test.js`, `dive-hold.test.js` stay green). Detailed recipes: `docs/archive/terra-m4-m5-handoff.md` section 7. Separate PRs, in order:

**5.1 Hand-off test first** (`tests/terra-dive-handoff.test.js`; tighten PR 49's if you like). Both themes, at least Kala Patthar and Pangarchulla. Checks: same eye at hand-off (position ≤ 50 m, heading and pitch ≤ 0.1°, same FOV); skyline row per column between last map frame and first panorama frame (median ≤ 3 px, p90 ≤ 8 px); ground and sky tone within ΔE ≈ 6; every pull frame passes the blank-screen check and no frame's mean jumps sharply from its neighbours (today's flat white/grey frames must fail); zero detail uploads or level swaps after the pull starts. Skyline extraction and ΔE as Node unit tests. Show it failing on main in the PR, then keep it on your branch and merge it together with 5.3 (CI must never be red on main).

**5.2 Transition look: decide and record** (section 1.1). Render 2-3 options as 5-frame strips (start, 25%, 50%, 75%, first panorama frame), light first then dark, at both viewpoints:
- A. Map tones blend toward the panorama look by height above ground (brief §13.4: atlas above ~25 km, panorama look below ~3 km, smoothstep on log-altitude).
- B. Map keeps its close-up look until the last ~1 s, then the panorama dissolves in at the matched eye.
- C. A short mist veil in the theme's mist colour at the hand-off (no white flash).
Our recommendation, if your renders agree: **A** (it is what the owner chose in brief §13.4 and Terra's light close-up is already Dawn, so the gap is small). Ship your pick, keep the others under `&dive=a|b|c`, save renders in `docs/decisions/dive-transition/`.

**5.3 The hand-off.** One shared function for the eye, FOV, earth curvature/refraction drop and heading convention, used by both Terra's last frame and GLPano (no second copy). Build the panorama mesh **before** the pull starts; warm every level the pull shows, then `suppressDetail` during the pull. 5.1 passes in both themes at every tested viewpoint (all 6 if cheap).

**5.4 The way back.** Back button / wordmark reverses: panorama → map at the same eye, then the camera rises along the reverse path to the window view. 5.1's checks in reverse. Under `prefers-reduced-motion`: cuts both ways.

**M4 is done when** the hand-off test passes both ways in both themes and the decision-log row for the transition exists. HANDOFF entry "M4 done" with the evidence. **No phone test here.**

---

## 6. Phase 4: M5, Terra becomes the default

Recipes: `docs/archive/terra-m4-m5-handoff.md` section 8. Separate PRs, in order:

**6.1 Structure note** (HANDOFF only): what in Terra is hard to change, duplicated or dead now; clean up inside Terra-owned code only.

**6.2 No-WebGL2 fallback (required now, not optional).** Today `?engine=terra` with no WebGL2 throws, the error is only logged, and the user sees an empty map. Terra cannot be the default with that hole. One `startMap()` that picks the engine and falls back to MapLibre (at most a quiet one-line note, no panel). Test: stub `getContext('webgl2')` to null, assert MapLibre's canvas draws something non-blank; it must fail on the old code. Also re-check `tests/fallback.test.js`.

**6.3 MapLibre loads lazily**, only for the fallback or `?engine=maplibre`. Keep the SRI hashes on that lazy load. Test: the default page makes **no** request to the MapLibre CDN; the no-WebGL2 page loads it and draws.

**6.4 Flip the default.** Terra is default; `?engine=maplibre` forces the old engine; `?engine=terra` still works as a no-op. Tests that assumed MapLibre: pin them with `?engine=maplibre` and add the Terra twin, or run both. Update `tests/pick-tests.js` QUICK set if needed so PR CI still opens both engines. Measure extra first-load download vs the old MapLibre page, cold cache: **≤ 6 MB**, report the number.

**6.5 Acceptance table (brief §11)** in the PR, each row → the test or screenshot that proves it: no patchwork/seams; smooth (headless counts; the owner's phone run comes at handback); free camera to standing height, never underground; opening; close-up look matches the panorama; no spoilers; theme switch mid-flight with no stale colours (add a test if missing); dive hand-off both ways; parity (full suite); budget (≤ 6 MB, no keys, no new library, no build step). Table template: `terra-m4-m5-handoff.md` M5-D.

**6.6 Side-by-sides and reference images: decide and record.** Make side-by-sides of the old MapLibre map vs Terra (light and dark; overview, mid, summit) and save them in `docs/decisions/terra-default/` for the owner to look at later. Then save 8-10 reference images in `tests/golden/` (theme × overview/mid/close-up for Terra, MapLibre fallback in light, one panorama per theme) and a comparison test (e.g. fail if > 0.5% of pixels differ by > 16 in a channel; write down why), with a sabotage check (a solid-colour frame must fail). You approve them; the decision log says so. From then on, a changed reference image needs a decision-log row.

**6.7 Headless perf pass** with the perf kit at 393×852 (`?perf&nointro`): draws/frame, uploads during a pan, tiles per cold run (≤ 300), redraws while still (≤ 2/s), GPU estimate (≤ 300 MB). Fix what's over. Phone targets (`docs/phone-perf-checklist.md`) are checked by the owner once, at handback.

**6.8 Docs** in the same series: `docs/technical-design.md` ("Map engine": Terra default, fallback, hand-off maths, files map), `CLAUDE.md` ("Home map engine" bullet: Terra is default, MapLibre is the lazy fallback; remove "M4 and M5 next"), `README.md` (run, test, perf kit, six viewpoints, treks).

**M5 is done when** every acceptance row has proof, reference images and their test are in, headless perf is within targets, and the docs match the code.

---

## 7. What "done" means (definition of done)

The project is done, and you hand it back, when **all** of these are true:

1. Everything is merged to `main`. No open PRs from you; PR 49 closed.
2. The full suite is green on the last `main` push (link the run).
3. **Terra is the default engine**; `?engine=maplibre` works; no-WebGL2 devices get MapLibre, never an empty map.
4. `index.html` is split into plain files (`css/`, `src/`), no build step, `'unsafe-eval'` gone from the CSP if nothing evals.
5. M4 hand-off test passes both ways, both themes.
6. The brief §11 acceptance table is complete, with proof per row.
7. Reference images + comparison test are in `tests/golden/`.
8. Docs match the code: README, LICENSE, CLAUDE.md, `docs/technical-design.md`, and the old handoff files are marked "finished" at their top (one line each, pointing here).
9. The decision log exists (section 9.3) and every look/feel choice you made has a row, a flag to revert, and renders.
10. Your branches are deleted (section 9.4).

---

## 8. Optional (only after section 7 is fully true)

Do these only if you have budget left, each as its own small PR with the usual rules. Skip any of them freely; list skipped ones in the handback.
- **`window.__game.selectVp` stale hook:** `__game` keeps the old `selectVp`; a later script reassigns it, so `tests/terra.test.js` exercises a path users never reach. Make `__game.selectVp` call the live function; test that it opens the same card a real tap opens (must fail on the old code).
- **Fewer globals after the split:** each file exposes one object.
- **Panorama upgrade** behind `?pano=` (section 1.4).
- Anything from your structure note (6.1) that is cheap and safe.

---

## 9. Hand back to the owner

### 9.1 Final PR (docs only)
One last docs PR that adds the decision log, the final HANDOFF entry and the old-handoff "finished" lines. Merge on green.

### 9.2 Final HANDOFF entry (top of `docs/HANDOFF.md`)
```
## <date>, Terra agent: DONE. Project handed back to the owner
- State: main @ <sha>, full suite green (<run link>). Terra is default; MapLibre is the lazy fallback.
- What I built since 14 Dec: <PR list, one line each>
- Decisions I made for the owner: see docs/decisions/README.md (<n> rows, each revertible by a flag)
- Known issues: <list, each with where it lives and a suggested fix>
- Skipped optional items: <list>
- Phone test: <one link> (see below)
- The owner's agent can resume work from here; nothing of mine is in flight.
```

### 9.3 Decision log: `docs/decisions/README.md`
One table, one row per choice you made without the owner:

| Topic | What I chose | Why (1-2 sentences) | Other options and how to switch | Renders |
|---|---|---|---|---|
| Dive transition | A: blend by height | ... | `&dive=b`, `&dive=c` | `docs/decisions/dive-transition/` |

Include at least: dive transition, any tone/shading change, reference-image approval, dead-code removal, thresholds you picked for new tests, anything in section 1.1's "must not" list that you hit and left as a known issue.

### 9.4 Close everything
- Delete your merged branches on GitHub (`satwik78`'s and `claude/terra-*` branches you created). Leave the owner's agent's `claude/project-thread-*` branches alone.
- No draft PRs, no stale workflow runs in progress, no "for later" flags except the documented decision-log ones.

### 9.5 One phone-test link
After the final merge, on GitHub Pages (Terra is default, so no `?engine` needed):
`https://utkarshacad.github.io/himalaya-skyline/?perf&nointro`
In the final HANDOFF entry, list 5 things to try (both themes): open and drift; pan/zoom/tilt to a summit; Dive in at two viewpoints; way back; a trek fly-through. Plus the targets from `docs/phone-perf-checklist.md`. The owner runs it when he likes; it is not a gate on your handback.

### 9.6 Final message to the owner
Send this to your friend (Satwik) to pass on, filled in:

```
Himalaya Skyline is done and handed back.
- Everything is merged to main (<sha>), all tests green: <run link>
- Terra is now the default map; old MapLibre stays as the automatic fallback.
- The code is split into plain files (no build step).
- Choices I made for you are in docs/decisions/README.md, each with pictures and a switch to undo it.
- Known issues and skipped extras: in the last entry of docs/HANDOFF.md.
- Try it on your phone: https://utkarshacad.github.io/himalaya-skyline/?perf&nointro
Nothing of mine is in progress. You can pick it up whenever you like.
```

---

## 10. Templates

**PR description**
```
What: <one line>
Why: <this file's section>
Changed: <files, functions>; <N> lines (move-only? yes/no)
Look change? <no | yes: decision-log row + renders + revert flag>
Tests: PR CI <link>; full suite on branch <link> (for big changes)
  New test fails on old code: <output> -> passes now
Screenshots: light + dark, overview / mid / summit, before -> after
Headless perf counts (393x852): draws/frame, uploads in pan, tiles cold, redraws still
Review: <fresh session>: <verdict, issues fixed>
```

**HANDOFF entry (after every merge, 5-10 lines)**
```
## <date>, Terra agent: <what> (PR <n>, merged)
- What changed: <functions/files>
- Tests: <PR CI / full suite> on <sha>; non-passing: <names>
- Keep / don't undo: <list>
- Decision-log row: <if any>
```
