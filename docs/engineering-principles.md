# Engineering principles

Rules for every agent that works on this repo: the owner's threads and the friend's Terra agent. They come from a code-quality review on 13 Dec 2026 that compared the repo with Google's engineering practices, MDN's WebGL guidance and how three.js and MapLibre test their renderers.

**What the review found, in one paragraph.** The GPU code is near expert level (draws only when something changes, no per-frame allocation, upload budgets, context-loss recovery). What is weak is everything that needs a second party: there is no CI, 1 review across 49 PRs, tests with loose number checks and no reference images, and docs that drift from the code. That is how a blank white close-up shipped with "all tests green". The rules below aim at those gaps. Where a rule can be enforced by a machine (CI, a test, a hook), the goal is to move it there.

## 1. Before you start

- `git pull`, read the newest `docs/HANDOFF.md` entries, and read the docs for the code you will touch.
- If CLAUDE.md, a doc and the code disagree, the **code is the truth**. Fix the doc in the same PR.
- For look or scope choices, ask the owner and show image renders to choose from. For engineering details, decide yourself and write down why.

## 2. While you write code

- **One change per PR.** Aim for under ~400 changed lines. Keep refactors apart from features and look changes.
- **No new globals, no monkey-patching.** Don't reassign another script's functions (`selectVp = function…`). Add an explicit hook or event instead. (`var` stays only where `#shared-src` / `#mesh-src` must share a name between page and worker.)
- **Don't copy helpers.** Reuse the existing one (shader compile, mercator maths, easing, colour parsing) or move it somewhere shared.
- **Tokens, not literals.** Colours, easing curves, sizes and durations come from `design/tokens.json`. If you need a new one, add it there.
- **GPU rules** (MDN WebGL best practices):
  - Nothing that blocks the GPU in the frame loop: no `readPixels`, `getError`, `getParameter` or shader-log reads per frame.
  - No allocation (`new`, `.map`, array literals) in draw paths.
  - Every WebGL context handles `webglcontextlost` / `webglcontextrestored`.
  - Respect the per-frame upload budget; cap caches with LRU eviction and free what you evict.
  - Render on demand: the loop sleeps when nothing moves.
- **Every feature has a visible fallback.** A missing API (WebGL2, a worker, a tile host) shows the user something useful, never an empty screen.
- **Delete dead code.** Don't ship dormant engines, unused themes or "for later" flags. Git keeps history.
- Comments explain **why** (a constraint, a device bug, an owner choice), not what the line does.

## 3. Tests

- **A bug fix comes with a test that fails on the old code.** Prove it: run the new test against the commit before the fix and say so in the PR.
- **The blank-screen question.** For every visual check ask: "Would this pass on a solid white, solid black or solid paper screen?" If yes, it is too weak. Check spread of brightness, number of distinct colours or edge density, not one mean value.
- **Reference images.** Visual work should be guarded by a small set of saved "known good" screenshots (theme × engine × overview / close-up, plus the panorama) compared with a pixel tolerance. The owner approves any new or changed reference image by looking at it.
- **Never swallow a timeout.** No `.catch(() => {})` on a wait. Prefer waiting for an explicit "frame ready" signal over fixed sleeps.
- **Pure maths gets pure unit tests** (camera, projection, tile maths) that run in Node without a browser, in under a second.
- **Prefer local fixture tiles** in tests that must be repeatable; keep real-tile tests as a separate, slower run.
- **Performance in tests = counts, not timings**: draws, uploads, redraws while idle. Judge smoothness only on a real phone with the perf kit (`?perf`).

## 4. Before merge

- **CI is green:** both **All tests** and **PR notes**. "I ran it locally" is not enough. PR notes (`tests/pr-notes.js`) takes seconds and reads three lines in the description: `Reviewed:`, and when they apply `Large because:` and `Main red:`. Fill in the form GitHub offers (`.github/pull_request_template.md`); a PR opened through the API has to copy it.
- **A red main comes first.** The full 3D suite runs only after a merge, so whoever merged looks at that run and fixes what it turned red before starting anything else. Until then PR notes goes red on every other code PR that is opened, pushed or edited; once `main` is green again, edit the description to re-check.
- **Screenshots in the PR** for any visible change, in both themes, before and after.
- **Independent review.** The other agent or a fresh session that did not write the code reviews against the request and this file. Self-merge within minutes of opening is not a review. Write the result in the PR as `Reviewed: <commit> by <who>. <what they found>`. If you change more than the review asked for afterwards, get it reviewed again: the check does not notice.
- **HANDOFF entry** (5-10 lines) **in the same PR**, not in a second one: what changed, which tests ran on which commit, what the other agent must not undo.

## 5. Always

- Report failures plainly, including ones you think come from the test setup. Say what you could not verify.
- At each milestone (Terra M3, M4, M5) ask "is this still the right structure?", not only "does the feature work?".

## Settled by the owner

1. **CI** runs on every PR (quick set) and in full on `main`. There is **no merge block** on `main` (14 Dec, to keep things simple), so waiting for green is on you.
2. **`index.html` is split** into plain files, loaded in order; no modules, no bundler, no build step.
3. **One independent review** before a merge. Since 22 Dec the PR notes check asks for it.
