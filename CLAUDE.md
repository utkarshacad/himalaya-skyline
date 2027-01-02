# Notes for Claude

**Read first:** `docs/CONTEXT.md` (the owner's decisions and preferences), `docs/architecture.md` (the code on one page: files, load order, state owners, hooks), and the newest entries of `docs/HANDOFF.md` after a `git pull`. Before changing a renderer or the map: `docs/technical-design.md`.

## How to work here

- Follow `docs/engineering-principles.md`: one change per PR, no new globals or monkey-patching, a bug fix ships with a test that fails on the old code, visual checks must fail on a blank screen, screenshots in every visual PR, independent review before merge.
- **Handoff log:** several of the owner's threads work in parallel. Add an entry at the top of `docs/HANDOFF.md` in the same PR as the change, not in a second one.
- **Always and never:** the owner's standing rules (speed first, talk before building, pictures for every look choice, nothing live without a yes) are in `.claude/rules/always-never.md`, which Claude Code loads by itself. If you do not see them, read that file. They win over this one.
- No build step and no bundler: the site is served as plain files, classic scripts loaded in order by `index.html`. Code that runs while a file loads may use only earlier files. `src/shared.js` and `src/mesh.js` also run in the worker, so they declare shared globals with `var`. Shaders live in `src/shaders.js` as `window.GLSL[id]`.
- **Security:** the Content Security Policy at the top of `index.html` lists every allowed host and allows no inline scripts (code goes in a file). A new host goes into the policy first. MapLibre, the only external library, loads with SRI hashes in `loadMapLibre()` (`src/home-map.js`); a version bump needs new hashes. `tests/csp-sri.test.js` checks both, and every test counts CSP violations as console errors.

## The app

- **Smoothness is a hard requirement:** panning, zoom, visibility and fly height never re-render on the processor. `GLPano` draws the panorama on the GPU from a mesh built once per viewpoint; every view change is a uniform.
- **Home map:** Terra (`src/terra.js`), our own WebGL2 engine, draws the whole range from one bundled height file. MapLibre is the fallback (`?engine=maplibre`, no WebGL2, or Terra fails to start); the two never run together. See `docs/fallbacks.md`.
- **Look of the live game** (new look work follows the painted look in the taste guide, `/mnt/project-files/taste/taste.md`, in a sandbox first): PeakFinder at heart, motion smooth and film-like, in two themes. **Dark "Summit Noir":** the map far out is the day map in moonlight, near and in the panorama moonlit snow and stone, no ridge or flow lines (`noir.snowStone` in the tokens). **Light "Ink & Mist":** warm paper `#f6f3ec`, never pure white, ink-wash ranges, fine ink lines; the light *panorama* draws the Dawn palette (`GL_THEMES.dawn`). Slanted labels, a **copper** accent `#b8734a` (**not pink, never yellow**), cut-paper buttons in the corners and on the trek films (`src/buttons.js`, the owner's sandbox design). Approved art: `docs/art/`; spec: `docs/superpowers/specs/2026-11-15-webgl-renderer-v3-design.md` §2 and §10.2.
- **Design tokens:** colours, fonts, sizes and motion live in `design/tokens.json` (build with `node tools/build-tokens.js`, preview `design/board.html`). Take values from there, don't invent hex codes or easing curves.
- Rivers are a core feature: traced from terrain, and glinting (switched off for now).
- **Peak facts** live in `assets/data/peaks.json`, the one source for peak positions too: after a change run `node tools/sync-peaks.js`, and check with `node tests/peaks-data.test.js` and `node tools/check-peaks.js`. The quiz must never show a name or story before the player names the peak.
- **Trek database** (258 treks, 69 of them `shown` in the game: path difficulty, lines, days, sources): `assets/data/treks-catalog.json`, `trek-lines.json`, `trek-routes/`, summit flags in `trek-summits.json`, kept by hand in `tools/trek/catalog/*.txt`, built from there (`docs/treks.md`). Test: `tests/trek-catalog.test.js`.
- **Trek films** are data only, no engine code, in `assets/treks/<trek>/`, built by `tools/trek/` (`docs/treks.md`). OSM is the only trail source. Tests: `tests/trek-data.test.js`, `tests/trek-abc.test.js`.

## Tests

- `cd tests && npm i`, then `node <name>.test.js`, `npm run changed` (what your PR would run) or `npm test` (all). Full output: `tests/out/logs/`.
- **CI:** a PR runs only quick, relevant tests (`tests/pick-tests.js`); the whole suite runs on every push to `main`: fix anything it turns red. Nothing blocks a merge (owner's choice), so it is on you: wait for green **All tests** and **PR notes** (it wants a `Reviewed: <commit> by <who>. <result>` line in the description, `tests/pr-notes.js`), never merge red, and look at the uploaded screenshots for visual changes.
- The harness (`tests/harness.js`) serves the repo, MapLibre from `node_modules`, and real terrain tiles through `tests/tile-host.js`; the test browser reaches nothing else outside, and `H.serve()` must run before a browser is launched with `H.LAUNCH_ARGS`. Use synthetic tiles only if the terrain host is blocked. Tests open MapLibre unless they ask for `?engine=terra` (Terra itself: `tests/terra.test.js`; the switch: `tests/engine-default.test.js`).
- A changed reference image (`tests/golden/`) needs a row in `docs/decisions/README.md`.
- Software WebGL is slow: judge smoothness on a real device via https://utkarshacad.github.io/himalaya-skyline/, with `?perf&nointro` for the phone kit (`perf/`, targets in `docs/phone-perf-checklist.md`). Keep the kit outside engine code.
