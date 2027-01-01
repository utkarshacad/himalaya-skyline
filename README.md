# Himalaya Skyline

**Learn the Himalaya by its skylines.** Stand at a real viewpoint, turn through the full 360°, and name the peaks in front of you. It runs in the browser, and the mountains are drawn live from real elevation data.

### [▶ Play it here](https://utkarshacad.github.io/himalaya-skyline/)

Free, nothing to install, works on phones and computers.

![Everest, Lhotse and Changtse from Kala Patthar, in the dark theme](docs/readme/kala-patthar.jpg)

## What you can do

| | |
|---|---|
| ![Map of the whole Himalaya with six viewpoints](docs/readme/map.jpg) | ![Quiz mode, with a question mark above each peak](docs/readme/quiz.jpg) |
| **Travel the whole range.** Open on a 3D map of the whole range, pick a viewpoint and dive in without a loading screen. | **Name the skyline.** Press **?** to hide the names, then type each peak you recognise. Every answer opens a short story about the mountain. |
| ![The Pangarchulla trek film, with the trail and its stops](docs/readme/trek-film.jpg) | ![Pangarchulla cut into paper-like height layers](docs/readme/exploded.jpg) |
| **Fly a trek.** Follow the six-day Pangarchulla trek as a 3D film, stop by stop. | **Pull a mountain apart.** Lift the ground around you into height layers to see how it is shaped. |

In a panorama you can also:

- **Fly up** to 5,000 m above the viewpoint to see what stands behind the first ridge.
- **Point the telescope** at any slope to read its height and distance.
- **Line up the real mountains** by laying the copper outline over your phone's camera.
- **Save peaks** as favourites or flag them for later.
- **Switch themes:** dawn haze in light, moonlit snow and stone in dark.

**Scoring:** 3 points for a first try, 2 for a second, 1 after that or with a hint. *Show me* gives the answer for 0. Only peaks you can really see from the viewpoint are asked.

## Viewpoints

| Viewpoint | Where | Peaks to look for |
|---|---|---|
| Apharwat, Gulmarg | Jammu & Kashmir | Nanga Parbat, Haramukh, Kolahoi, Amarnath Peak |
| Pangarchulla summit | Uttarakhand | Nanda Devi, Trisul, Dunagiri, Changabang, Kamet, Neelkanth, Chaukhamba and more |
| Kausani | Uttarakhand | Trisul, Nanda Devi, Nanda Kot, Panchachuli, Chaukhamba and more |
| Annapurna Base Camp | Nepal | Annapurna, Machapuchare, Gangapurna, Tharpu Chuli and more |
| Kala Patthar | Nepal | Everest, Lhotse, Nuptse, Pumori, Ama Dablam, Makalu, Cho Oyu and more |
| Tiger Hill, Darjeeling | West Bengal | Kangchenjunga, Kabru, Jannu, Pandim, Everest, Makalu and more |

## Run it on your computer

There is no build step. Serve the folder and open the address it prints:

```bash
git clone https://github.com/utkarshacad/himalaya-skyline.git
cd himalaya-skyline
npx serve .
```

You need a recent browser and an internet connection, because the detailed terrain streams in as you explore. Opening `index.html` straight from disk won't work.

To run the tests (headless Chromium):

```bash
cd tests
npm install
npx playwright install chromium
node smoke.test.js   # one test
npm test             # all of them
```

## How it works

The site is plain HTML, CSS and JavaScript with its own WebGL2 graphics code.

- **The map** is drawn by Terra, an engine written for this project. [MapLibre](https://maplibre.org/) is the only outside library, and it loads only if Terra can't run.
- **The panorama** turns the terrain around a viewpoint into a 3D mesh once. After that the graphics card does the work, which keeps turning and zooming smooth.
- **Peak facts** (heights, local names, first ascents, stories) live in one file, [`assets/data/peaks.json`](assets/data/peaks.json).

| Folder | What is in it |
|---|---|
| `src/`, `css/` | The app. `index.html` loads the files in order. |
| `assets/` | Peak facts, bundled terrain, trek films, photos and fonts |
| `design/` | Colours, type and motion values |
| `docs/` | Design notes, decisions and research |
| `tests/`, `perf/` | Browser tests and a phone speed test |
| `tools/` | Scripts that prepare the data |

**Working on the code?** Start with [the architecture on one page](docs/architecture.md), then [the technical design](docs/technical-design.md) and [the engineering rules](docs/engineering-principles.md). [Trek data](docs/treks.md) has its own guide, and [the handoff log](docs/HANDOFF.md) lists recent changes.

## Credits

- **Elevation:** [Mapzen / AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (SRTM, GMTED, ETOPO1). The heights of the six viewpoints' panoramas come from Copernicus GLO-30 ([full credit](assets/ground/ATTRIBUTION.md)). The data for the Annapurna Base Camp trek uses Copernicus GLO-30 ([full credit](assets/treks/annapurna-base-camp/ATTRIBUTION.md)).
- **Trails and the smaller peak names:** © OpenStreetMap contributors, ODbL (the names through Overture Maps).
- **Postcard photos:** Wikimedia Commons, credited on each card.
- **Inspiration:** [PeakFinder](https://www.peakfinder.com/) by Fabio Soldati. This is an independent project and uses none of its code or data.

Peak positions are approximate. This is a game for learning, so please don't navigate with it.

## Licence

The code is [MIT](LICENSE). The art, design, stories and written docs are all rights reserved. Third-party data keeps its own terms, listed in [LICENSE](LICENSE).
