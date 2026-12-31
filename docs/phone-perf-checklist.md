# Phone performance checklist

How to judge a map build (for example Terra M2) on a real phone in about five minutes, and what counts as a pass.
The tool is the **perf kit**: `perf/perf.js`, switched on by adding `perf` to the link. It watches the map from outside and never changes engine code, so it works the same on Terra and on MapLibre.

## Quick start

1. On the phone, open the build with `&perf&nointro` added. For the live site:
   - Terra: <https://utkarshacad.github.io/himalaya-skyline/?engine=terra&perf&nointro>
   - MapLibre (today's map, for comparison): <https://utkarshacad.github.io/himalaya-skyline/?perf&nointro>
   - Or open <https://utkarshacad.github.io/himalaya-skyline/perf/> for buttons, a cache reset and past results.
   For a preview link, add the same words to its address (`?perf&nointro`, or `&perf&nointro` if it already has a `?`).
2. A small bar appears at the top: live frame rate, slow frames, redraws, GPU and JS memory, tile requests.
3. Tap **Run test** and keep your fingers off the screen for about 50 seconds. The camera holds still, glides across the range, dives to Everest, waits for detail, rides along the range (Kangchenjunga, Everest, Annapurna, Nanda Devi), pumps the zoom, and flies back.
4. A report card opens. Tick the "Your eyes" boxes that were true, add a note if you like, and tap **Share results** (or **Copy**) to send the text.
5. Tap **Free play** and use the map with your fingers for 30 seconds (pinch, drag, spin), then tap Stop. That scores real touch handling.
6. Run the scripted test twice: the first run is a cold load, the second shows the tile cache working.

Before testing: battery over 30 %, low-power mode off, other apps closed, phone at room temperature, on Wi-Fi (note it if you use 4G). Hold the phone upright.

## Which phone counts as mid-range

A 2021-2023 Android phone in the middle of the market (around 4-6 GB RAM, Snapdragon 7-series or similar), or an iPhone 11/12. Test on the slowest phone you care about. A pass there means flagships are fine.

## Targets

**Bar in use:** "60 fps feel, 30 fps floor" (the default; add `&perfbar=strict` or `&perfbar=30` to try the other bars).
Each line scores ✓✓ great, ✓ pass or ✗ fix. A build passes when nothing is ✗ and every "eyes" box is ticked.

| What | Pass | Great | Why it matters |
|---|---|---|---|
| Smooth while moving (median frame time) | ≤ 18 ms | ≤ 17 ms | Half the frames at 60 fps: glides feel like film, not slides. |
| Slow frames (95th percentile) | ≤ 33 ms | ≤ 20 ms | Even the slow frames stay above 30 fps. |
| Visible hitches (frames over 50 ms) | ≤ 1 % | ≤ 0.25 % | A hitch is a stutter you can see. |
| Longest freeze | ≤ 200 ms | ≤ 100 ms | A long freeze breaks the feeling of flying. |
| First map picture after opening | ≤ 3 s | ≤ 1.5 s | Measured from tapping the link, with the intro skipped. Since 22 Dec, on Terra: when the ground is there. Reports before that timed the empty sky, which comes a little earlier. |
| Detail finished after the dive stops | ≤ 5 s | ≤ 2 s | Mist may cover it meanwhile, but it must clear quickly. |
| Redraws while nothing moves | ≤ 2 per s | ≤ 0.5 per s | A still map should cost no battery. |
| Draw calls in one frame (peak) | ≤ 200 | ≤ 80 | Phones choke on many small draws more than on big ones. |
| GPU memory, estimate (peak) | ≤ 300 MB | ≤ 150 MB | Safari on iPhone kills tabs that use too much. |
| JavaScript memory (peak, Android only) | ≤ 250 MB | ≤ 120 MB | Same, for the browser's heap. iPhone shows n/a. |
| Tile requests during the scripted run | ≤ 300 | ≤ 120 | Data use and load on the tile server. |

### By eye (tick on the report card)

- No holes, gaps or missing ground, at any zoom.
- No sudden pops: detail fades or mists in, it never jumps.
- No white or black flash, no flicker at tile edges.
- Peak tags and markers stay glued to their peaks while moving.
- Pinch and drag follow the finger with no lag or overshoot.
- The phone is not hot and the battery did not visibly drop after two runs.

## How the numbers are measured

- **Frame times** come from the kit's own `requestAnimationFrame` loop. A stall in JavaScript or on the GPU shows up as a long gap between frames. Only the moving steps count toward the smoothness lines.
- **No ground, no score**: if Terra's terrain picture has not arrived after 30 s, the kit stops and says why. An empty sky is one cheap draw call and always looks smooth. The page-load line shows when the ground arrived and how many tries failed.
- **Draw calls and GPU memory**: the kit wraps the WebGL functions before the page creates any context. It counts draws on canvases inside `#map`. It adds up texture, buffer and renderbuffer sizes, plus the canvas buffers. That is an estimate (drivers add overhead), but it is good for comparing builds.
- **Tile requests**: the browser's resource timeline (Terra fetches on the page) and MapLibre's `dataloading` events (MapLibre fetches in workers). Byte counts are often hidden by the tile server, so the report counts requests instead.
- **Detail finished**: after the dive, the time until no tile is in flight (Terra's `tiles.inflight`, MapLibre's `areTilesLoaded()`) and no new request has started for 0.7 s.
- **JS memory** uses `performance.memory`, which only Chrome has.
- Headless or desktop numbers say nothing about phones. Only judge on the phone.

## Test loop between the two agents

1. **Terra agent:** when a build is ready for a phone, add a line at the top of `docs/HANDOFF.md`: `**Ready for phone test:** <link> (what changed, what to look at)`. The link can be the live site after a merge or any preview URL. Run `HSPerf.scripted()` headless first (as `tests/perf-kit.test.js` does) to catch crashes. Headless timings mean nothing.
2. **Owner:** opens the link with `&perf&nointro` on the phone, runs the test and free play, and taps Share results.
3. **Owner's agent:** saves the shared text as `docs/perf-reports/<date>-<engine>-<phone>.md` and links it from `docs/HANDOFF.md`, with the lines marked ✗ written out as a fix list.
4. **Terra agent:** reads the report, fixes, and posts the next "Ready for phone test" line. Each report shows "last time" numbers, so progress on the same phone is easy to see.

## For the engine author

- The kit reads, and never writes, these Terra fields: `isTerra`, `tiles.inflight`, `tiles.mem`, plus the public camera verbs (`jumpTo`, `easeTo`, `flyTo`, `stop`, `isEasing`, `getMinZoom`, `isStyleLoaded`, `areTilesLoaded`). If you rename them, tell the owner's agent in `docs/HANDOFF.md`.
- `window.HSPerf` exposes `scripted()`, `freeStart()`, `stop()`, `state`, `last` (the last report) and `history()`, for your own scripts.
- Results are kept in `localStorage` (`hs-perf-history`, the last 12 runs). The report shows "last time" beside each number, so you can compare before and after a change on the same phone.

## The panorama test (`?panotest`)

`perf/pano.js` measures the panorama, not the map: <https://utkarshacad.github.io/himalaya-skyline/?panotest>. One tap, then hands off for about three minutes.

- After a step's late frames, "late at 412:52" means a frame of 52 ms came 412 ms into that step (up to twelve of them).
- It taps Kala Patthar on the map, waits two seconds on its card and taps *Dive in*, five times, loading the page again each time: once to fill the terrain cache (not counted), then new, old, old, new. *New* is what everyone gets, *old* is `?pano=1`.
- Per round: the time from the tap on the place to each step of the opening, then the frames of the dive, the first 1.5 s after landing, a slow turn, stopping, a fast flick, a zoom and a fly-up.
- The table shows the average of the two rounds of each. *Late* is a frame over 25 ms, so a 60 Hz screen missed one. The text to share holds every round.
- A round during which the page was hidden is reported but not counted. A round in which the page reloaded itself, as iOS does when memory runs out, is reported as failed.
- It has no pass mark: it compares two engines on one phone. Low-power mode limits an iPhone to 30 frames a second and spoils the numbers.
