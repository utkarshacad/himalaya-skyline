# Design system

One source for every colour, font, size and motion value in the app. The landing, the MapLibre map, the panorama (`GLPano`) and the Terra engine should all read from here, so light and dark look like one place.

| File | What it is |
|---|---|
| `tokens.json` | **The source of truth.** Edit only this. |
| `tokens.css` | Generated CSS variables (`--c-paper`, `--c-accent`, `--f-display`, `--ease-glide`, `--t-ui` …). Light is `:root`, dark is `[data-theme=dark]`. |
| `tokens.js` | Generated classic script that defines the global `DESIGN` (also `require`-able in Node). `DESIGN.rgb(hex)` gives shader-ready 0..1 triples; `DESIGN.tod(hour)` gives the time-of-day sky palette, blended at quarter changes. |
| `tokens-build.js` | Turns `tokens.json` into the CSS variables. Shared by `tools/build-tokens.js` and the visual board. |
| `board.html`, `board.css`, `board.js` | **The visual board** (below). Live at https://utkarshacad.github.io/himalaya-skyline/design/board.html, or serve the repo and open `/design/board.html`. |
| `board-parts.json`, `stills/` | The game's parts and the mountains behind them, taken from the game by `tools/board-parts.js`. |

Regenerate after editing: `node tools/build-tokens.js`. `tests/tokens.test.js` fails if the generated files are stale, if any colour is yellow, if the light paper is pure white, or if an easing curve overshoots.

## The visual board

Every card, button, pin, label and panel on one page, in light and dark, at computer and phone size. Each part sits in its own frame with `css/app.css` and `css/landing.css` and none of the game's code, so a change to a style sheet shows on the board and in the game alike. The mountains are still pictures: they are drawn by shaders, not by the style sheets.

- **Trying a look:** the panel changes the palette, the lettering and the arrival curve everywhere, or the size, spacing and colours of the part that was clicked. Tweaks are a draft in that browser. Nothing writes to the repo.
- **Applying a list ("Use this (from the visual board): ..."):** each line ends with where it belongs. `design/tokens.json color light.ink` is `color.themes.inkmist.ink`, `dark.*` is the chosen `noir` option, `copper*` is `color.copper*`. Give the same new value to every other entry of that theme (for copper: anywhere under `color`) that holds the old colour, also inside `rgba(...)`: the board does the same (`recolour` in `board.js`). Then run `node tools/build-tokens.js`. `css/<file> <selector> { <property> }` is a rule in that file; edit the value there (add the property if the rule lacks it), and use a token if one has that value. A list is the owner's pick of the look: still show before and after in the pull request.
- **Refreshing the parts:** after changing the HTML of a part (`index.html` or the templates in `src/`), run `node tools/board-parts.js` (`--parts` leaves the stills alone). `tests/board-parts.test.js` fails when the board shows something the game no longer has. Changing only CSS or tokens needs nothing.
- **A new part:** bring it up in `tools/board-parts.js`, add a line to `WALL` in `board.js`, and its name in `WORDS`.

## Colours in the style sheets

Never type a palette colour into `css/`: `tests/tokens.test.js` fails on it, because it would not follow the token. Use `var(--c-ink)` where the colour follows the theme, and `var(--light-ink)`, `var(--dark-ink)`, `var(--copper)` where a rule keeps one theme's colour. For a see-through tint: `rgb(var(--light-ink-rgb) / .14)`.

## How the parts map

- **Themes:** `light` = Ink & Mist (panorama and UI, default), `atlas` = the light map relief, `dark` = Summit Noir (the variant named in `decisions.dark`).
- **Time of day** (light only): four quarters, 0-6 night, 6-12 dawn, 12-18 day, 18-24 dusk. `timeOfDay.reach` says how much of the scene it tints (`sky`, `mist`, `shade` weights from 0 to 1).
- **Accent:** copper `#b8734a` (`lift` on dark grounds, `deep` for thin lines). Never pink, never yellow.
- **Alerts:** `alert.light` / `alert.dark` → `fine`, `caution`, `danger`, `passRing`.
- **Type:** Forum (display, caps, .12em), Pinyon Script (one line), Rozha One (Devanagari), JetBrains Mono (numbers, clock), plus the reading font in `decisions.text`.
- **Motion:** `glide` for arrivals, `film` for scripted flights and scene changes, `leave` for exits, `linear` drift. No curve goes past 1 (no bounce). Camera numbers come from the engine brief §13.

## Using it in `index.html`

The game stays one self-contained file, so the generated CSS and JS are meant to be pasted (or injected by a later build step) into `index.html`, not linked. Migration is gradual: replace a hard-coded value with its token when you touch that code. Shader code reads `DESIGN.rgb(DESIGN.themes.dark.mist)` etc. instead of its own hex tables (`THEMES`, `GL_THEMES`, `applyMapTheme`, Terra's style).
