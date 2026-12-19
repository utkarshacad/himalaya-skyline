# Himalaya Skyline

*A gamified version of PeakFinder.*

A browser game for learning the geography of the Himalaya the way mountaineers do: stand at a real viewpoint, look at the skyline, and name the peaks.

It draws the mountains in the style of the PeakFinder app, as clean ridgelines rendered live from real elevation data, and adds two things PeakFinder doesn't have: a game, and rivers that glint in the valleys.

## Play

Live at **https://utkarshacad.github.io/himalaya-skyline/**. Locally, serve the repo folder over http (for example `npx serve .`) and open `index.html` in a recent Chrome, Edge or Safari with an internet connection. The elevation data streams from a public server, so the game won't load inside preview panes that block outside data.

1. **Landing.** A night window seat over the range: scroll down through the clouds onto the map. Light theme ("Ink & Mist") by default; the moon button switches to dark ("Summit Noir").
2. **Home map.** A relief map of the Himalaya with rivers and six viewpoints, shown as postcards. Trek fly-through routes can be toggled on with the **Trails** switch. The map engine is Terra, the project's own WebGL2 map engine; MapLibre takes over with `?engine=maplibre`, on browsers without WebGL2, or if Terra fails to start.
3. **Dive in.** Pick a postcard and press *Dive in*: the camera swoops from the map straight into that viewpoint's panorama, with no loading screen.
4. **Name the Skyline.** You see the full 360° panorama, drawn on the GPU. Drag to look around and scroll or pinch to zoom. Peak names show by default; the round **?** button starts the quiz, where every peak you can actually see carries a **?** marker. Click one and type its name.
   - Scoring: 3 points on the first try, 2 on the second, 1 after a hint. *Show me* reveals the answer for 0 points.
   - Each answer opens a short fact card.
   - The compass rose (top right) opens a mini-map with your view cone, the traced rivers, and the peaks.
5. **Explore like PeakFinder.**
   - **Fly up:** the chevrons on the left raise your eye up to +5,000 m in a smooth climb.
   - **Settings card:** visibility range (20–230 km) and height contours.
   - **Camera:** the camera button overlays the skyline outline on your phone's camera.
   - **Telescope** (bottom right): reads out what's under the crosshair, either terrain height and distance or the peak's name.
   - **Marks:** tap a named peak to favourite (♥) or flag (⚑) it.

### Viewpoints in v1

| Viewpoint | Grid cell | Peaks on the list |
|---|---|---|
| Apharwat, Gulmarg | Punjab Himalaya · Lesser (Pir Panjal) | Nanga Parbat, Haramukh, Kolahoi, Amarnath Peak |
| Kausani | Kumaon Himalaya · Lesser | Trisul, Nanda Devi, Nanda Devi East, Nanda Kot, Panchachuli, Chaukhamba, Nanda Ghunti, Kamet, Dunagiri |
| Pangarchulla summit | Kumaon Himalaya · edge of the Greater | Nanda Devi, Trisul, Dunagiri, Changabang, Hathi Parbat, Ghori Parbat, Kamet, Mana Peak, Neelkanth, Chaukhamba, Nanda Ghunti |
| Kala Patthar | Nepal Himalaya · Greater | Everest, Lhotse, Nuptse, Pumori, Changtse, Ama Dablam, Makalu, Cho Oyu, Taboche, Cholatse, Khumbutse |
| Tiger Hill, Darjeeling | Nepal Himalaya (west of the Teesta) · Lesser | Kangchenjunga, Kabru, Jannu, Pandim, Everest, Lhotse, Makalu, Chomolhari |

Only peaks with a clear line of sight from the viewpoint become questions.

## Repository layout

| Path | What it is |
|---|---|
| `index.html` | The page, with no build step: it loads `css/` and the `src/` files in order. MapLibre (the only library) loads from a CDN only when it is needed. |
| `assets/` | Bundled data: peak facts (`data/peaks.json`), the Terra overview mosaic (`terrain/`), landing and postcard photos, share images, trek fly-through data (`treks/`). |
| `design/` | Design tokens (`tokens.json`, the source of every colour, font, size and easing) and the preview board. |
| `docs/architecture.md` | The code on one page: files, load order, hooks, engines. |
| `docs/CONTEXT.md` | How the project came about and every decision so far. **Start here.** |
| `docs/engineering-principles.md` | The code, test, PR and review rules every contributor and agent follows. |
| `docs/HANDOFF.md` | Running log between the two coding agents; newest entry first. |
| `docs/technical-design.md` | How the renderers, Terra, rivers, line-of-sight and loading work. |
| `docs/archive/` | Finished handoff briefs and the HANDOFF entries up to 17 Dec (reference only). |
| `docs/research-*.md`, `docs/research-notes/` | Background research on the Himalaya, peak recognition and PeakFinder. |
| `docs/phone-perf-checklist.md`, `perf/` | Phone performance targets and the `?perf` kit that measures them. |
| `docs/treks.md`, `tools/trek/` | Trek fly-through data format and its build scripts. |
| `tests/` | Headless Chromium tests (`cd tests && npm i && npm test`). CI runs them on every PR (`.github/workflows/tests.yml`). |
| `tools/` | Small build scripts: design tokens, the overview mosaic, peak checks. |
| `v/` | Static share pages with link previews for each viewpoint. |
| `prototypes/` | Early experiments kept for reference. |
| `CLAUDE.md` | Working notes for Claude sessions on this repo. |

## Data and credits

- **Elevation:** Mapzen / AWS Terrain Tiles (Terrarium encoding; SRTM, GMTED, ETOPO1), streamed at runtime.
- **Rivers:** traced live from the terrain using flow accumulation. The overview map uses Natural Earth 1:50m rivers (public domain).
- **Map engine:** [MapLibre GL JS](https://maplibre.org/) 5.24.1 (BSD-3).
- **Peak positions:** approximate coordinates from public sources, snapped to the highest nearby terrain cell. Heights shown are the published heights.
- **Trails:** OpenStreetMap contributors, ODbL (trek fly-through data in `assets/treks/`).
- **Postcard photos:** Wikimedia Commons, each credited on its card with its own licence.
- **Cabin window photo (Everest):** “Everest desde el aire” by Manuel Velazquez, via [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:EVEREST_DESDE_EL_AIRE_-_panoramio.jpg), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/); retouched (dust spot removed, resized, grain and grade in the shader). Credited in the cabin.
- **Visual reference:** [PeakFinder](https://www.peakfinder.com/) by Fabio Soldati. This project is an independent re-implementation of the visual idea and uses no PeakFinder code or data.

## Licence

The **code** is under the MIT licence. The **art, renders, photos we made, design, and written docs** are all rights reserved. See [LICENSE](LICENSE). Third-party data keeps its own terms (listed above and in `LICENSE`).
