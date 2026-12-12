# Design system

One source for every colour, font, size and motion value in the app. The landing, the MapLibre map, the panorama (`GLPano`) and the Terra engine should all read from here, so light and dark look like one place.

| File | What it is |
|---|---|
| `tokens.json` | **The source of truth.** Edit only this. |
| `tokens.css` | Generated CSS variables (`--c-paper`, `--c-accent`, `--f-display`, `--ease-glide`, `--t-ui` …). Light is `:root`, dark is `[data-theme=dark]`. |
| `tokens.js` | Generated classic script that defines the global `DESIGN` (also `require`-able in Node). `DESIGN.rgb(hex)` gives shader-ready 0..1 triples; `DESIGN.tod(hour)` gives the time-of-day sky palette, blended at quarter changes. |
| `board.html` | Preview board. Serve the repo and open `/design/board.html`. Every open choice is previewed on a live scene. |

Regenerate after editing: `node tools/build-tokens.js`. `tests/tokens.test.js` fails if the generated files are stale, if any colour is yellow, if the light paper is pure white, or if an easing curve overshoots.

## How the parts map

- **Themes:** `light` = Ink & Mist (panorama and UI, default), `atlas` = the light map relief, `dark` = Summit Noir (the variant named in `decisions.dark`).
- **Time of day** (light only): four quarters, 0-6 night, 6-12 dawn, 12-18 day, 18-24 dusk. `timeOfDay.reach` says how much of the scene it tints (`sky`, `mist`, `shade` weights from 0 to 1).
- **Accent:** copper `#b8734a` (`lift` on dark grounds, `deep` for thin lines). Never pink, never yellow.
- **Alerts:** `alert.light` / `alert.dark` → `fine`, `caution`, `danger`, `passRing`.
- **Type:** Forum (display, caps, .12em), Pinyon Script (one line), Rozha One (Devanagari), JetBrains Mono (numbers, clock), plus the reading font in `decisions.text`.
- **Motion:** `glide` for arrivals, `film` for scripted flights and scene changes, `leave` for exits, `linear` drift. No curve goes past 1 (no bounce). Camera numbers come from the engine brief §13.

## Using it in `index.html`

The game stays one self-contained file, so the generated CSS and JS are meant to be pasted (or injected by a later build step) into `index.html`, not linked. Migration is gradual: replace a hard-coded value with its token when you touch that code. Shader code reads `DESIGN.rgb(DESIGN.themes.dark.mist)` etc. instead of its own hex tables (`THEMES`, `GL_THEMES`, `applyMapTheme`, Terra's style).
