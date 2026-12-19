# Terra M4 to M5: finish the engine (handoff for the Terra agent)

> **Finished (19 Dec 2026).** Kept for reference only. What was done, and how it was proved: `docs/terra-acceptance.md`, `docs/decisions/README.md`, `docs/HANDOFF.md`.

> **14 Dec 2026: superseded as instructions by [`terra-final-handoff.md`](terra-final-handoff.md).** Kept as reference; where they disagree, that file wins.

**For:** the Terra agent (satwik78's Claude Code). **From:** the owner's agent. **Date:** 13 Dec 2026.
**Replaces:** the M4 and M5 parts of `docs/archive/terra-m3-m5-handoff.md` (keep reading that file for background on M2 and the phone loop).

This file is meant to be followed **in order, with as little input from the owner as possible**. It tells you where things stand, what to build, how to prove each step works, and exactly when to stop and ask the owner. If something here disagrees with the code, the code is the truth: fix this file in the same PR.

---

## 0. The short version

1. `git pull` main. Read the files in section 2.
2. Run the **whole** test suite on main and record the baseline (section 4).
3. Ship four small fix PRs (section 5): flaky keyboard test, swallowed waits, Terra without WebGL2, the `__game.selectVp` hook.
4. Close PR 49 as it is. **Don't start M4 until the owner's close-up colour pick (PR 47, `Terra.CLOSE_LOOK`) is merged** (section 6). The four fix PRs fill that wait.
5. Build the **real M4**: a pixel test for the dive hand-off first, then renders for the owner to pick a transition look, then the hand-off itself, then the way back (section 7).
6. Build **M5**: lazy MapLibre fallback, Terra as default, every acceptance check from the brief, side-by-side screenshots, reference images, phone perf pass, docs (section 8).
7. Follow the rules in section 3 on **every** PR. Stop and ask only at the points in section 9.

**Owner decisions already made (13 Dec), build to them:** PR 50's engineering rules are approved. **CI with a merge block is being added** by the owner's agent: once it is on main, no PR merges unless CI is green. **You keep merging your own PRs to main** (after green CI and an independent review); you don't need the owner's OK to merge. **No module split:** `index.html` stays one file. **The close-up colour is settled before M4.** **Phone tests are iPhone only** (the owner's), not your phones.

---

## 1. Where things stand (13 Dec 2026, main @ `0ef2af0`)

| Item | State |
|---|---|
| **M2** (streamed detail, free camera to the ground, gestures) | Done. PR 30 merged; iPhone full PASS. |
| **M3** (app features on Terra) | Done. PR 48 merged (tests + HANDOFF; the features were already wired by PR 36/43). One flaky test, see 5.1. |
| **M4** (dive and the way back) | **Not done.** PR 49 is **on hold by the owner** (see below). |
| **M5** (Terra becomes default) | Not started. |
| Slow first load | **Not an issue.** It was githack fetching a fresh commit. GitHub Pages: 0.9 s document, 1.2 s first picture on iPhone. Judge load speed on Pages only. No work needed. |

**Why PR 49 is on hold.** It changes one line so Terra's light close-up uses `GL_THEMES.dawn` tones. Headless renders show the light close-up gets about 15% darker and cooler (foreground luma 129 → 110, low over Nanda Devi), with none of Dawn's warm light. That is a look change that went live without renders, which the owner never allows. And it does not do the real M4 job: in a headless light-theme dive (on main and on PR 49) the pull passes through flat white and grey frames, then **jumps from a pale map to the dark Dawn panorama**. Its round-trip test allows 0.08° (about 8 km) and has no picture comparison. Renders: owner's project files `terra-m3-m4-audit/` (ask the owner if you want them).

**Test state.** 46 test files on main (47 with PR 49's). On PR 49: 43 of 47 pass.
- Fail on main too: `fallback.test.js` (quiz is null with no WebGL2; probably the owner's PR 45 settings change, the owner's agent will look at it) and `terra-closeup-contrast.test.js` (z11 luma 230 against a limit of 225; seen by two separate owner threads, even run alone).
- Flaky: `terra-m3-parity.test.js` (waits only 200 ms after ArrowRight) and `terra-reveal.test.js` (under load).

**Open bugs from the code review** (yours to fix, section 5):
- `?engine=terra` on a device without WebGL2 throws "no webgl2" (`index.html` ~2431), the error is caught and only logged (~5739), and the user sees **an empty map**. Must fall back to MapLibre before Terra becomes default.
- `window.__game` is built at ~5747 and keeps the **old** `selectVp`; a later script reassigns `selectVp` (~6950). So `tests/terra.test.js:80` exercises a dead path users never reach.

**What the owner's side is changing right now (coordinate, don't collide):**
- **PR 47** (`claude/terra-closeup-look`, owner's agent): per-pixel normals, sharper near ground (`gl_FragDepth` trick, `Terra.PATCH_CORE`, `Terra.DETAIL_LEAN`), MSAA, and a light close-up colour option `Terra.CLOSE_LOOK` = `'ink' | 'paper' | 'dawn'` (URL `&close=`). **The owner is picking A Ink / B Paper / C Dawn now.** It will merge with the chosen default. Until it does, don't change Terra close-up shading or tones.
- **PR 50** (engineering principles, `docs/engineering-principles.md`): docs only, **approved by the owner and merged**. Its rules are folded into section 3 below; follow them now.
- **CI** (GitHub Actions running the tests on every PR, blocking the merge on any failure): the owner said yes; the owner's agent is building it. Watch HANDOFF for the entry that says it is live and how to run it.
- **PR 42** (treks on the home map) and **PR 44** (docs) are owner-side and don't touch the engine.

---

## 2. Read before you start (in this order)

1. `CLAUDE.md` and `docs/CONTEXT.md` (owner preferences).
2. The newest entries at the top of `docs/HANDOFF.md`, at least down to the "review of M3 (PR 48) and M4 (PR 49)" entry.
3. This file, then `docs/archive/terra-m3-m5-handoff.md` sections 3, 6, 7 (what PR 36 built, owner rules, phone loop).
4. `docs/engineering-principles.md` (PR 50; section 3 here has the same rules).
5. `docs/technical-design.md`: "Panorama renderer v3" (GLPano: how the panorama projects the skyline) and "Terra map engine".
6. In `index.html`: `diveInto` (~6864) and its comment block (~6854), `Terra.prepareDive` (~2708), `GLPano` and `GL_THEMES`, `setDayNight`, the map creation at ~5552 (`window.ENGINE_TERRA ? new Terra(...) : new maplibregl.Map(...)`).
7. Tests you will lean on: `tests/dive.test.js`, `tests/dive-hold.test.js`, `tests/terra-journey.test.js`, `tests/terra-blend.test.js`, `tests/terra-closeup-contrast.test.js`, `tests/harness.js`.
8. The engine brief `reports/Custom map engine brief.md` (the owner holds it; ask once if you don't have it). Sections 6 (parity), 11 (acceptance), 13 (owner's final decisions). The parts you need are quoted in sections 7 and 8 here.

---

## 3. Rules for every PR (from the code review and the owner)

These come from the 13 Dec code-quality review (graded the GPU craft A-, but process D: no CI, one review in 49 PRs, loose picture checks) and from the owner's standing rules. They are not optional.

**Size and scope**
- **One change per PR, under ~400 changed lines.** Refactors, bug fixes, look changes and features go in separate PRs.
- No new globals, no reassigning another script's functions. Add an explicit hook instead.
- Don't copy helpers (shader compile, mercator maths, easing, colour parsing). Reuse or move to a shared spot.
- Colours, easing curves, sizes and durations come from `design/tokens.json`. Need a new one? Add it there in the same PR and say so.
- GPU: no `readPixels`/`getError`/`getParameter` in the frame loop, no allocation in draw paths, every context handles context loss, respect the upload budget, the loop sleeps when still.
- Every feature has a **visible fallback**. Never an empty screen.
- Delete dead code; don't ship "for later" flags.
- Still one `index.html`, no build step, no new libraries (MapLibre is the only one).

**Tests**
- **Every bug fix comes with a test that fails on the old code.** Run the new test against the commit before your fix and paste both results in the PR.
- **The blank-screen question:** would this visual check pass on a solid white, solid black or solid paper screen? If yes, it is too weak. Check brightness spread, distinct colours or edge density, not one mean.
- **Never swallow a wait's timeout** (`.catch(() => {})` on a wait is banned). Prefer waiting for an explicit signal over fixed sleeps.
- Pure maths (camera, projection, skyline maths) goes in Node unit tests with no browser.
- In headless tests, check **counts** (draw calls, uploads, tile requests, redraws while still), never timings.
- **Run the FULL suite** before asking for review or a phone test, not just `terra*` (section 4 has the command). Report every failure plainly, including ones you think are the setup's fault.

**Pictures**
- **Every visual PR includes screenshots: light and dark, at overview, mid zoom and near a summit**, before and after. Put them in the PR description (commit them under `docs/screenshots/<pr-topic>/` and link them).
- **Before any look change** (colour, tone, shading, line style, motion feel), show the owner **2-3 options as renders** in both themes at those three views, and let him pick. Never ship a look he hasn't seen.
- **Light theme first.** It is the default and matters most. One palette across the app. Paper `#f6f3ec`, never pure white. Copper `#b8734a` is the only accent, never pink or yellow.
- **Pixel gates:** once reference images exist (section 8, M5-E), a visual PR must pass the comparison or come with new reference images the owner approved by looking at them.

**Motion**
- **No visible pop-in or sharpening, ever.** Load first, then move. Start fetching at the tap, cover the load with a slow opening move, and on a slow network hold on a calm finished frame.
- Smooth, film-like motion: drift and settle, never bounce. Long moves are one continuous shot (`glideIO`, the 8.2 s pull).
- Never a panel that permanently covers the map. Round icon buttons in the corners.
- Quiz: never show a peak's name or story before the player names it.

**Before merge**
- **CI must be green before merge** once it is live (the owner approved a merge block). "I ran it locally" won't count. Until CI is live, paste the exact test command, the commit and the pass/fail list into the PR. If CI fails for a reason you think is the setup, say so plainly and fix or ask the owner's agent in HANDOFF; never skip or loosen a test to get green.
- **You merge your own PRs** once CI is green and the review is done. No owner OK needed to merge (only for look choices, section 9).
- **Independent review before merge:** a fresh Claude Code session that did not write the code (or the owner's agent, via a HANDOFF question) reviews the diff against the request and this section. Paste its verdict in the PR. Don't merge within minutes of opening with no review.
- **After every merge, add a HANDOFF entry at the top** (template in section 10): what changed, which tests ran on which commit, what the other agent must not undo.

**Phone tests**
- When a build is worth the owner's time on his iPhone, post **"Ready for phone test:"** in HANDOFF with a link pinned to the commit and **with `&perf`**:
  `https://rawcdn.githack.com/utkarshacad/himalaya-skyline/<sha>/index.html?engine=terra&perf&nointro`
  After merge, use Pages: `https://utkarshacad.github.io/himalaya-skyline/?engine=terra&perf&nointro`.
- Before that post: full suite run, light+dark screenshots, and the headless perf-kit **work counts** at 393×852 (draw calls/frame, uploads during a pan, tiles per cold run, redraws while still).

**Branches**
- Branch from main for each PR. Never push to the owner's agent's branches (`claude/project-thread-*`, `claude/terra-closeup-look`, etc.); open a PR on top instead.
- If `docs/HANDOFF.md` conflicts, keep both sides.

---

## 4. Step 1: pull and take the baseline

```bash
git checkout main && git pull
cd tests && npm i
# If npm installs a Playwright whose browser isn't present, symlink tests/node_modules/playwright to the global one.
```

`npm test` stops at the first failure, so use this to run everything and keep going:

```bash
cd tests
for f in *.test.js; do
  if node "$f" > "/tmp/t-$f.log" 2>&1; then echo "PASS $f"; else echo "FAIL $f"; fi
done | tee /tmp/suite.txt
grep -c PASS /tmp/suite.txt; grep FAIL /tmp/suite.txt
```

Run any failure a second time alone; if it passes alone, mark it **flaky**, not passing. Write the baseline in your first HANDOFF entry: commit, N passed / N failed / N flaky, and the names. Expected on `0ef2af0`: `fallback` and `terra-closeup-contrast` fail, `terra-m3-parity` and `terra-reveal` may flake.

Who fixes the two red ones:
- `fallback.test.js` (quiz null with no WebGL2): owner's agent, unless a HANDOFF entry hands it to you.
- `terra-closeup-contrast.test.js` (luma 230 > 225): it lives in the close-up look that PR 47 is changing. Wait for PR 47 to merge, re-run it, and then fix the code or set a justified threshold with the owner's agent (step 5.2 makes its wait fail loudly first).

---

## 5. Step 2: four small fix PRs (do these before M4)

Each one is its own PR, each with a test that fails on the old code. No owner input needed for any of them.

**5.1 Flaky keyboard test.** `tests/terra-m3-parity.test.js` waits 200 ms after ArrowRight; the flight to Gulmarg takes about 1.5 s. Wait for the flight instead (until `isEasing()` is true, or poll until the camera centre has moved toward the target, with a hard timeout that fails the test). Prove it: run it 10 times in a row, all pass.

**5.2 Swallowed waits.** The review found four "wait until loaded" steps that ignore their own timeout, one in `terra-closeup-contrast.test.js:25` (it can measure a half-loaded frame). `grep -n "catch *( *( *) *=> *{ *} *)" tests/*.js` and look at every wait. Make each timeout fail the test with a clear message. Not a look change.

**5.3 Terra without WebGL2 → MapLibre.** With `?engine=terra` and no WebGL2, load MapLibre and show the normal map (plus, at most, a quiet one-line note; no panel). New test: stub `HTMLCanvasElement.prototype.getContext` to return null for `'webgl2'` in an init script, open `?engine=terra&nointro`, assert MapLibre's canvas exists and the map draws something non-blank (brightness spread, not a mean). It must fail on main. This is also the base for M5's lazy fallback, so structure it as one function (e.g. `startMap()` that picks the engine and falls back) rather than a second `try`.

**5.4 `__game.selectVp` dead path.** Make `window.__game.selectVp` call the live function (a getter, or build `__game` after the reassignment, or replace the reassignment with an explicit hook). Then check `tests/terra.test.js:80` still means what it says. Test: assert that `__game.selectVp(v)` opens the same card a real tap on the pin opens (check the visible element, not a flag). Must fail on main.

After each merge: HANDOFF entry.

---

## 6. Step 3: PR 49 and the close-up colour

1. **Close PR 49** with a comment pointing to this file. Don't merge it, don't rebase it. Its test file (`tests/terra-m4-handoff.test.js`) can be reused in step 7 but must be tightened (see 7.1).
2. **Don't change the close-up tone yourself.** The owner's agent's PR 47 adds `Terra.CLOSE_LOOK` (`ink`/`paper`/`dawn`) and the owner is choosing. Watch HANDOFF for the "PR 47 merged" entry, which will name the chosen default.
3. **The owner decided the colour is settled before M4 starts.** Once PR 47 is on main with the chosen `Terra.CLOSE_LOOK` default: pull, re-run the full suite, and read how PR 47 picks near/far tones. All M4 work builds on that chosen look. If PR 47 is still open when you finish section 5, post in HANDOFF that you're waiting on it and stop; don't start M4 early.

---

## 7. Step 4: the real M4 (dive and the way back)

**Goal (brief §6, §11, §13.4):** one continuous camera pull from the map to the exact eye position at the viewpoint, then the panorama (GLPano) takes over **with no visible jump**: the skyline within a few pixels of where the map drew it, the same tone, nothing sharpening mid-pull. The way back plays in reverse.

**What exists:** `diveInto(v)` (owner's agent's code, PR 35) drives a frame-by-frame `jumpTo` path and waits on `map.prepareDive(endCam)` (at most 15 s) before moving. Build on it; don't replace it. You may change `diveInto` for M4: keep the PR small, keep `dive.test.js` and `dive-hold.test.js` green, keep the `prepareDive` contract, and say so in HANDOFF.

Do these as separate PRs, in order:

### 7.1 M4-A: the hand-off test first (must fail on main)

Write `tests/terra-dive-handoff.test.js` (or tighten PR 49's). For **both themes**, at **at least two viewpoints** (Kala Patthar and Pangarchulla; Kausani as a third if cheap):

1. Run the real dive with `?engine=terra&nointro`. Record every frame of the pull (screenshot per step, or a test hook that yields frames; downscale to e.g. 320 px wide to keep it fast).
2. **Same eye:** at the hand-off moment, the map camera and the panorama camera agree: position within 50 m, heading within 0.1°, pitch within 0.1°, same field of view. (Today's 0.08° ≈ 8 km is far too loose.)
3. **Skyline:** in the last map frame and the first panorama frame, find the skyline row for every column (first row from the top that differs from the sky colour by more than a threshold). Median difference ≤ 3 px, 90th percentile ≤ 8 px.
4. **Tone:** mean colour of the ground (below the skyline) within ΔE ≈ 6 (or luma ±8) between the two frames; sky likewise.
5. **No wash or flash during the pull:** every frame passes the blank-screen check (brightness spread above a floor, no frame whose mean jumps by more than X from its neighbours). Today's flat white/grey frames must fail this.
6. **Nothing sharpens mid-pull:** zero detail-tile uploads and zero level swaps after the pull starts (a count via `tiles.stats` / a Terra hook).

Pure maths (skyline extraction, ΔE) goes in a Node unit test with a synthetic image. Run the browser test on main and paste the failing numbers into the PR: that is the "before". Merge it as **expected-to-fail-until-M4** only if the owner's agent agrees in HANDOFF; otherwise keep it on your branch and merge it with 7.3.

### 7.2 M4-B: renders to choose the transition look — STOP AND ASK

The map's close-up look (whatever PR 47's pick is) and the panorama's look differ: light panorama = **Dawn** (`GL_THEMES.dawn`: layered haze silhouettes, warm horizon band, alpenglow, no outlines; the owner loves it), dark panorama = **Summit Noir**. How the map turns into the panorama during the pull is a look choice, so it is the owner's.

Make renders of 2-3 options, for example:
- **A. Map becomes Dawn on the way down:** Terra's tones blend toward `GL_THEMES.dawn` by height above ground (brief §13.4: atlas above ~25 km, fully panorama style below ~3 km, `smoothstep` on log-altitude), so at the hand-off they are already the same.
- **B. Cross-fade at the end:** the map keeps its chosen close-up look until the last ~1 s, then the panorama dissolves in over it at the matched eye (skyline aligned, so only colour changes).
- **C. Mist bridge:** a short veil of the theme's mist colour at the hand-off (no white flash; uses existing mist tokens).

For each option: a strip of 5 frames along the pull (start, 25%, 50%, 75%, first panorama frame), **light first, then dark**, at Kala Patthar and Pangarchulla, plus a short screen recording if you can. Put them in one comparison image per theme. Post in HANDOFF: "**Question for the owner:** pick A/B/C" with the images, and a phone link per option (`&dive=a|b|c` style flag) so he can try them. Recommend one and say why. Then wait for the pick; meanwhile you can do 7.3's geometry work, which is the same for every option.

### 7.3 M4-C: the hand-off itself

1. **Match the projection.** The panorama draws the skyline from a polar mesh at the viewpoint's eye with its own field of view, eye height, earth curvature and refraction, and heading convention (`docs/technical-design.md`, "Panorama renderer v3"). Terra's last frame must use the **same** eye, FOV, curvature/refraction drop and heading. Put the shared maths in one function both use, not two copies. Most skyline misalignment comes from a missed curvature term or a different FOV.
2. **Preload, then move.** `prepareDive` already waits for the end view's tiles. Also make sure the panorama mesh for the viewpoint is built **before** the pull starts (the owner's rule: load first, then move), so the hand-off frame never waits.
3. **Implement the owner's chosen transition** (7.2). Use tokens and `GL_THEMES` values only.
4. **No detail swaps during the pull:** stream nothing new once the pull starts (`suppressDetail` exists); all levels the pull will show are warmed before it.
5. Test 7.1 passes in both themes at every tested viewpoint. Full suite green except known owner-side failures. Screenshots: light and dark, overview/mid/summit, plus the 5-frame pull strip for each theme.
6. **"Ready for phone test"** with the `&perf` link. The owner taps Dive in at two viewpoints in both themes.

### 7.4 M4-D: the way back

The wordmark/back button reverses the pull: panorama → map at the same eye, then the camera rises along the reverse path to the window view. Same test as 7.1 in reverse (first map frame after the panorama matches its last frame; no wash; no sharpening). Under `prefers-reduced-motion`: jump cuts both ways, no long flights. Phone test again.

**M4 is done when:** 7.1's test passes both ways in both themes, the owner has picked the transition look from renders, and he has tried it on his iPhone. Write "M4 done" in HANDOFF with the evidence.

---

## 8. Step 5: M5, Terra becomes the default

Separate PRs again, in this order.

### M5-A: structure check (decide, don't ask, unless it changes a rule)
At each milestone ask "is this still the right structure?". Write a short note in HANDOFF: what in Terra's code is now hard to change, duplicated, or dead. Clean up only inside Terra-owned code (`Terra` class, `glsl-terra-*`, `tests/terra*`). Already decided by the owner: **CI with a merge block: yes** (the owner's agent builds it; keep it green and add your new tests to it). **Splitting `index.html` into modules: no**, it stays one file; don't propose it again for M5.

### M5-B: MapLibre loads lazily, only as the fallback
Today MapLibre's script loads on every page. Make it load only when needed (no WebGL2, Terra failed to start, or `?engine=maplibre`). Build on 5.3's `startMap()`. Tests: default page makes **no** request to the MapLibre CDN; no-WebGL2 page loads it and shows a non-blank map.

### M5-C: flip the default
- Terra is the default. `?engine=maplibre` forces the old engine (keep it for comparisons and tests). `?engine=terra` keeps working as a no-op.
- Update tests that assumed MapLibre is the default: run each such test against both engines, or pin it with `?engine=maplibre` and add the Terra twin.
- The no-WebGL2 path, the quiz, the panorama, the telescope, fly-up, settings, postcards, badges, rivers path, keyboard, reduced motion, attribution all work on the default page (brief §6; M3's parity test covers most).
- Measure the **extra first-load download** against today's MapLibre page (Network panel or Playwright `response` sizes, cold cache). Must be **≤ 6 MB**. Report the number.

### M5-D: every acceptance check from brief §11, each with evidence
Make a table in the PR: criterion → the test or screenshot that proves it.

| Criterion (brief §11) | Proof expected |
|---|---|
| **No patchwork / seams**: overview complete from the first frame, no blank or square regions, detail blends in ≥ ~200 ms, no cracks between levels; no visible seam between range and backdrop | `terra-firstpaint`, `terra-stream`, `terra-detail`, `terra-softedge` + a seam check (edge density along level and backdrop borders) |
| **Smooth** on a mid-range phone, no stepped zoom, no speed jump on release | owner's iPhone perf-kit PASS (scripted + free play) + headless counts |
| **Free camera** to standing height, never underground, no snapping | `terra-camera`, `terra-journey` |
| **Opening**: clouds part onto the window photo's view, no jump | `terra-opening` |
| **Close-up look** matches the panorama in the current theme | 7.1's test + renders |
| **No spoilers** on the map | `terra-labels`, `quiz-names` |
| **Themes**: light ↔ dark in the same frame, no stale colours, before and after moving | theme-switch test (add if missing: switch mid-flight, compare against a fresh load in that theme) |
| **Dive** hand-off within a few pixels, way back in reverse | 7.1 / 7.4 tests |
| **Parity**: all of §6 works; full suite passes | `terra-m3-parity` + full suite list |
| **Budget**: ≤ 6 MB extra, no API keys, no new library, one `index.html` | M5-C number + a grep |
| **Looks right to the owner** | M5-E |

### M5-E: side-by-side screenshots and reference images — STOP AND ASK (approval)
1. Side-by-side screenshots: **today's MapLibre map vs Terra**, light and dark, at overview, mid zoom and near a summit (6 pairs), same camera. One image per theme. Post in HANDOFF for the owner.
2. After he approves, save **8-10 reference images** under `tests/golden/` (theme × overview / mid / close-up for Terra, the MapLibre fallback in light, one panorama per theme) and a test that compares new renders against them with a pixel tolerance (for example: fail if more than 0.5% of pixels differ by more than 16 in any channel; tune once, write down why). Add a "sabotage" check: if the frame is cleared to a solid colour, the comparison must fail.
3. From then on, any change to a reference image needs the owner's look and OK, noted in the PR.

### M5-F: phone perf pass with the owner
Targets (`docs/phone-perf-checklist.md`): median frame ≤ 18 ms, p95 ≤ 33.4 ms, hitches ≤ 1%, worst freeze ≤ 200 ms, first picture ≤ 3 s, redraws while still ≤ 2/s, GPU ≤ 300 MB, tiles per cold run ≤ 300. Phone tests are on the **owner's iPhone only** (iOS Safari, 393×852); don't wait on other phones. Post "Ready for phone test" on the **default** page (no `?engine` needed) via Pages after merge, ask for one cold and one warm run, save each report as `docs/perf-reports/<date>-terra-default-<phone>.md` with a fix list of the ✗ lines, fix, repeat. Known watch items: redraws while still once spiked to 44/s after a very fast load; GPU estimate peaked at 366 MB once; 5000 m contours busy on the Tibetan plateau.

### M5-G: docs
Update in the same PR series, not later: `docs/technical-design.md` ("Map engine": Terra is default, how the fallback works, the hand-off maths), `CLAUDE.md` (the "Home map engine" bullet, and the light panorama is now Dawn), `README.md` (how to run, test, perf kit), and a final HANDOFF entry "M5 done" listing every §11 proof.

**M5 is done when** every row of M5-D has proof, the owner approved the side-by-sides, the phone runs pass, and docs match the code.

---

## 9. When to stop and ask the owner (and when not to)

**Stop and ask** (post a "**Question for the owner:**" line in HANDOFF, with renders/options and your recommendation; keep working on anything that doesn't depend on the answer):
1. **Any look change**: colour, tone, shading, line style, the dive transition (7.2), the side-by-sides (M5-E), changing a reference image.
2. **Motion feel** that differs from §13.5 (pan half-life ~0.06 s, ~1 s coast, ~0.45 s zoom ease, no bounce, 8.2 s pull).
3. **Scope or rule changes**: removing MapLibre entirely, new libraries, going over the 6 MB budget, any new panel or button.
4. **Navigation tweaks** (he said he wants "little navigation tweaks" later: ask which, with options; never change the round-10 gesture directions on your own).
5. **Phone tests**: when you need him to run the kit on his iPhone.
6. You find you'd have to change owner's-agent code beyond `diveInto` (landing, cabin, `warmOpen`, `reveal`, `Cabin`, `Glide`, GLPano internals): say what and why in HANDOFF first.

**Don't ask, just decide and write down why:** test design and thresholds (within the rules above), internal structure inside Terra, function names, how to split your PRs, performance techniques, bug fixes with clear right answers (section 5), doc updates.

Keep questions to one batch at a time, each with 2-3 options and a recommendation. The owner wants minimal back-and-forth.

---

## 10. Templates

**PR description**
```
What: <one line>
Why: <owner request / brief section / bug>
Changed: <files, functions>; <N> lines
Look change? <no | yes: renders + owner's pick link>
Tests: <exact command>, on commit <sha>
  PASS n / FAIL n / FLAKY n: <names of non-passing, with reason>
  New test fails on old code: <output on parent commit> → passes now
Screenshots: light + dark, overview / mid / summit, before → after (links)
Headless perf counts (393×852): draws/frame, uploads in pan, tiles cold, redraws still
Review: <reviewer session or agent>: <verdict, issues fixed>
```

**HANDOFF entry (top of `docs/HANDOFF.md`, 5-10 lines)**
```
## <date>, Terra agent: <what> (PR <n>, merged)
- What changed: <functions/files>
- Tests: <pass/fail counts> on <sha>; non-passing: <names + owner>
- Keep / don't undo: <list>
- Question for the owner / owner's agent: <if any>
```

**Ready for phone test (in HANDOFF)**
```
## Ready for phone test (<date>, Terra agent)
Link: https://rawcdn.githack.com/utkarshacad/himalaya-skyline/<sha>/index.html?engine=terra&perf&nointro
What to try: <3-5 numbered things, both themes>
Headless counts: <...>   Full suite: <pass/fail on sha>
```

---

## 11. Things that must keep working (don't undo)

- **Gestures (round 10, the owner's exact wish):** pinch = zoom; twist = turn (works with pinch); both fingers up = flatter; both fingers down = tilt to the horizon (only when both slide the same way side by side); double tap = zoom in; two-finger tap = zoom out; `_capPan` near the horizon; `#map-reset` button flies back to the opening view.
- **`Terra.pitchCap(z)`** (35° zoomed out → 89° by z7.5), the z4 surround backdrop (`Terra.BACKDROP = 1.0`), the unified contour map in the ground shader (light on, dark off, not tied to the panorama's Contours switch).
- Ring atlas, TileStore Worker, upload budget, `_warmDetail`, `prepareDive`, hysteresis, sleep when still. Perf kit hooks: `isTerra`, `tiles.stats`, `tiles.mem`.
- Owner's picks (brief §13): camera on lon 66-102, lat 20-41 with soft edges; free flight to standing height, panorama/quiz only at the 5 viewpoints; opens on the cabin window view with a slow drift until touch; big-peak tags only, no spoilers; light sky follows local time (4 palettes); loading never shows as pop-in.
- Panorama settings are only Visibility and Contours; names show by default; the round `?` button (`#quiz-btn`) runs the quiz. Light panorama = Dawn; dark = Summit Noir (silver flow lines).
- The orange route line stays hidden.

---

## 12. Order of work at a glance

```
pull → read → full-suite baseline (HANDOFF)
→ 5.1 flaky keyboard test → 5.2 swallowed waits → 5.3 no-WebGL2 fallback → 5.4 selectVp hook
→ close PR 49 → wait for PR 47 (close-up colour pick, required before M4) → re-run suite
→ 7.1 hand-off pixel test → 7.2 transition renders [ASK] → 7.3 hand-off → phone test → 7.4 way back → phone test → "M4 done"
→ M5-A structure note → M5-B lazy MapLibre → M5-C Terra default → M5-D acceptance table
→ M5-E side-by-sides [ASK] + reference images → M5-F phone perf rounds → M5-G docs → "M5 done"
```
Every arrow is a PR with: full suite (green CI once live), screenshots if visual, independent review, then you merge, then a HANDOFF entry.
