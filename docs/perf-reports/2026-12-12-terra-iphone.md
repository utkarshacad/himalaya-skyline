# 2026-12-12, Terra M2 close-up branch, iPhone (Safari)

- **Build:** `claude/terra-m2-closeup` at `6686f9e` (M2 1/2 detail patch, grey-wait fix, M2 2/? camera to ground), opened through a raw.githack preview with `?engine=terra&perf&nointro`.
- **Phone:** iPhone, iOS 18.7, Safari 27.2, 393×852 @3x. Wi-Fi. Two scripted runs: run 1 cold cache, run 2 warm.
- **Verdict:** run 1 FAIL (7 lines), run 2 FAIL (3 lines). Phone stayed cool. The owner played freely afterwards (6:22 to 7:05 PM IST, see "Free play" below); that showed bigger problems than the scripted runs did.
- **Owner's note:** the perf kit's top bar did not fit the iPhone screen (fixed in the kit in the same PR as this report).

## Fix list for the Terra agent

1. **Long freezes while detail streams in (both runs).** Worst frames: 2.4 s (zoom pump, run 1, 75 tiles), 1.6 s (ride along the range, run 2, **only 2 tiles**), 869 ms (ride, run 1), 382 ms (dive, run 2). Hitches over 50 ms: 3.1 % and 2.7 % (target ≤ 1 %). Because run 2 froze for 1.6 s with almost no new tiles, the cause looks like main-thread or GPU-upload work rather than the network: probably rebuilding or re-uploading the whole detail-height atlas, or re-centring the patch, in one frame. Suggest incremental `texSubImage2D` per tile, decoding with `createImageBitmap` off the main thread, and spreading the uploads over frames (a budget of a few ms each).
2. **The dive to Everest drops to 36-39 fps** (p95 61-87 ms) on both runs. This is the same work as item 1, plus `_settleCam` running every frame when zoom > 9. Check that `_eyeInfo()` doesn't read back from the GPU or sample a large array each frame.
3. **The first map picture takes 9.0 s on both runs, cold and warm** (target ≤ 3 s). The warm run being just as slow points away from the network. Check what the reveal waits for under `&nointro` (the new `warmOpen` fast path, the mosaic decode, fonts, or a timer). The githack preview may add some latency, so recheck on the live site after the merge.
4. **Redraws while still: 45 per second on the cold run** (0 per second on the warm run). The map didn't go to sleep while the first load was still settling, for example a mist fade or a detail ease that keeps `_wake()` going. It should stop drawing once everything has arrived.
5. **Tile requests: 314 on the cold run** (target ≤ 300; warm run 32). This is just over. Consider not requesting z11-z12 during fast camera moves, or cancelling requests that are no longer in view.

Passing: median frame 17 ms (60 fps feel), 3 draw calls per frame, 42 MB GPU, detail settled 0 ms (warm) / 6.9 s (cold, target 5 s).

## Free play (owner, by hand, with screenshots)

The owner used the map and the panorama with their fingers. Their words, summarised:

- **Zoomed in, the map stays white or blank and never fills in, even after waiting.** Screenshots: `map-zoomed-washed-out.jpg` (pale, washed-out relief with almost no shape) and `map-zoomed-blank.jpg` (nearly the whole screen flat white or grey, only the route strip and the score chips drawn).
- **Lag gets worse the further you zoom in.** Zoomed out, the map is fine.
- **Drag answers about 2 s late and goes the wrong way vertically:** finger up moves the map down, finger down moves it up. There are jumps and freezes too.
- **The colours are fine.**
- **The map-to-panorama blend (M2 4/?) did not show:** flying low never turned into the panorama look. The panorama appeared only after tapping Dive in.
- **The panorama (`GLPano`) is smooth and the owner loves it.** No lag zooming in and out of the valleys. Screenshots: `pano-pangarchulla-1.jpg`, `pano-pangarchulla-tags.jpg`, `pano-kala-patthar.jpg`, `pano-quiz.jpg`.
- Also captured: `intro-title.jpg` (the title screen, fine) and `loading-kala-patthar.jpg` ("Building the terrain mesh" loader).
- The perf kit's top bar is cut off in every screenshot. That build predates the kit fix in this PR.

Screenshots are in `docs/perf-reports/2026-12-12-terra-iphone/`. The build was the close-up branch preview; the owner opened the `6686f9e` link (the time-of-day and blend commits came later at `97f67aa`).

### Fix list from free play (higher priority than the scripted numbers)

A. **Close zoom draws nothing usable (white or blank).** Check on iOS Safari: detail tiles failing to decode or upload (float or `R16`/`RGBA` texture formats, `texSubImage2D` from an `ImageBitmap`, CORS from the githack origin), the detail patch fading to white while tiles never land (mist stuck at full), or the detail atlas too large for the iPhone's max texture size. Headless Chromium can't show this, so add a check that reads back pixels at a close zoom.
B. **Vertical drag is inverted at close zoom, with about 2 s of delay.** Likely from the auto-tilt or soft-floor changes (`_settleCam` fighting the drag, or the pan basis flipping at high pitch). The delay is probably the same main-thread stall as the freezes. Touch handling should apply on the same frame.
C. **The low-altitude blend into the panorama look never appeared** on the phone (it may simply not have been in the tested build).
D. **Keep the panorama exactly as it is.** The owner calls it the best part.

## Free play, round 2 (owner, 7:54 PM IST, build `51750f8`, PR 30 head)

The owner played again on the finished-M2 build (`?engine=terra&nointro`, dark theme). Screenshot: `round2-dark-overview-empty-bands.jpg`, which is Terra's dark overview: the range drawn as an outline band with empty dark sky above and plain navy below.

1. **Feature ask, the overview looks empty above and below the range.** Fill those bands with a backdrop (see the owner's answers below: the same Terra map style continued all around). It can't be zoomed into, and zooming stays limited to the Himalaya as now. The camera clamp (`_clampLL`, `this.art`) stays; only the backdrop is new.
2. **The Contours On/Off switch does nothing on the map.** It is wired only to the panorama (`GLPano.art.contours`, `seg-contours`). The outline lines on the Terra map are the loader contours baked onto the atlas, and they ignore the switch. Either Terra honours `contoursOn()` (fade those lines out when off), or the switch should say it is panorama only.
3. **Dive in is still laggy, with a lot of loading and mist.** The mist veil over loading tiles reads as "loading" more than as atmosphere. It needs the upload and stall fixes from the scripted runs (item 1 above) and faster tile arrival for the dive target, for example prefetching the target's tiles while the flight starts.
4. **Zoomed in close, the map fades away and the whole screen freezes,** with very little detail after 5 s. This is the same as free-play A and B. **Headless reproduction (cloud, SwiftShader):** at zoom 11 over Everest with all 25 detail tiles loaded and `_detailMix` = 1, the **light** theme draws a blank white screen and the **dark** theme shows the ground, but blocky and terraced (`headless-dark-vs-light-closeup.jpg`). So the white close-up is not an iOS bug: the light palette washes out to white at high, snowy heights and the hillshade disappears. The terracing in dark suggests 8-bit height steps in the detail atlas.

### Round 2, owner's answers (8:07 PM IST)

- **Build confirmed:** the newest phone link, `51750f8`.
- **Backdrop, clarified:** the *same* Terra map style, continued all around beyond the range (no separate India or world map). Zooming is allowed only inside the built Himalaya area.
- **The close-zoom freeze happens in both dark and light themes.**
- **Dive in takes 10 to 20 s** to settle.
- **Light-theme screenshots:** `round2-light-blank.jpg`, where the whole map area is flat pale grey with nothing drawn, and `round2-light-washout-kausani.jpg`, near Kausani at a mid zoom. In that one the relief is almost pure white with only faint shading, and the map ends in a hard diagonal edge at the bottom, against the soft-edges rule.

## Round 3 (13 Dec, 2:03-2:10 AM IST): fixed build `01c166b` (PR 30 "Ready for phone test")

Two scripted runs and one free play on the same iPhone in Safari.

| Line | Run 1 (cold) | Run 2 (warm) | Free play | vs 12 Dec |
|---|---|---|---|---|
| Median frame | 17 ms ✓ | 17 ms ✓ | 17 ms ✓ | same |
| p95 frame | 21 ms ✓ | 19 ms ✓✓ | 38 ms ✗ | better in scripted runs |
| Hitches > 50 ms | 2.3 % ✗ | 2.5 % ✗ | 3.4 % ✗ | about the same |
| Longest freeze | **3.7 s** ✗ (zoom pump) | 1.2 s ✗ (ride) | **5.1 s** ✗ | worse |
| First picture | **10.2 s** ✗ | 10.2 s ✗ | – | worse (was 9.0 s) |
| Detail after dive | 0 ms ✓✓ | 0 ms ✓✓ | – | fixed |
| Redraws while still | 0/s ✓✓ | 0/s ✓✓ | – | fixed (was 45/s) |
| Tile requests | 0 ✓✓ | 1 ✓✓ | 188 ✓ | fixed |
| GPU memory | 81 MB ✓✓ | 81 MB ✓✓ | 81 MB ✓✓ | up from 42 MB, fine |

Steps: dive to Everest 39-43 fps (worst 606-861 ms); ride along the range worst 2.5 s / 1.2 s; zoom pump worst 3.7 s (run 1) / 160 ms (run 2). Free play ran at 32.8 fps overall with a 5.1 s freeze. The "eyes" boxes weren't answered.

**What this says:** freezes of 1 to 5 s happen with **0 tiles in flight**, so they are not the network. They are main-thread or GPU work done in one go: probably rebuilding the detail patch mesh or atlas, re-centring it, or compiling or linking a shader on first use (Safari compiles lazily). The first picture also got slower (10.2 s) despite the "sky-first" change, so something blocks before the first frame (a synchronous mosaic decode, the CPU height array, shader compile, or waiting on fonts or the intro code under `&nointro`).

**The owner's notes:**
- **The empty map bands are still not filled.** The backdrop skirt (`Terra.BACKDROP` 0.4) isn't visible on the phone's overview.
- **The fly-in is still not smooth.**
- **Dive in brings up a loading screen that takes a long time and maybe shouldn't be there at all.** Per the no pop-in rule, Dive in should be one swoop. Note for both agents: that loader ("Building the terrain mesh", the viewpoint postcard) is the **panorama's** mesh build (`GLPano`, owner's-agent code), not Terra. The owner's agent will look at prebuilding the panorama mesh during the Terra swoop so the loader never shows.

### Fix list, round 3 (Terra agent)

1. **Kill the multi-second freezes** (3.7 s zoom pump, 2.5 s ride, 5.1 s free play) with no tiles loading. Profile in Safari's Web Inspector (Timelines, JavaScript and Rendering) on the iPhone. Spread any mesh or atlas rebuild over frames, build meshes in a worker, and warm up every shader program at boot (draw once offscreen) so Safari doesn't compile mid-flight.
2. **First picture in ≤ 3 s** (now 10.2 s). Log `performance.now()` at each boot stage and find what blocks the first frame. Show the overview texture before any CPU work.
3. **Dive smoothness:** 39-43 fps with 0.6-0.9 s stalls. Same cause as 1.
4. **The backdrop isn't visible on the phone.** The owner still sees empty bands above and below the range on the overview. Make the continued map clearly visible there, in the same style, with zoom still limited to the Himalaya.
5. Hand over a Dive-in hook for the owner's agent: an event or promise when the swoop starts (with the target viewpoint) and when it lands, so the panorama can be prebuilt during the swoop and the loader removed.

## Run 1 (cold)

```
Himalaya Skyline phone test: Terra, FAIL (7 to fix)
Scripted run · bar: 60 fps feel, 30 fps floor · 2026-12-12 12:42 UTC
Phone: iPhone OS 18.7 · Safari/27.2 · 393×852 @3x · 4 cores · RAM ? · GPU Apple GPU


✓  Smooth while moving (median frame): 17 ms (target ≤ 18 ms)
✗  Slow frames (95th percentile): 39 ms (target ≤ 33.4 ms)
✗  Visible hitches (frames over 50 ms): 3.1% (target ≤ 1 %)
✗  Longest freeze: 2.4 s (target ≤ 200 ms)
✗  First map picture after opening: 9.0 s (target ≤ 3 s)
✗  Detail finished after the dive: 6.9 s (target ≤ 5 s)
✗  Redraws while still (battery): 45.0/s (target ≤ 2 /s)
✓✓ Draw calls in one frame (peak): 3 (target ≤ 200)
✓✓ GPU memory, estimate (peak): 41.9 MB (target ≤ 300 MB)
–  JavaScript memory (peak): n/a (target ≤ 250 MB)
✗  Tile requests during the run: 314 (target ≤ 300)

Steps:
- Still overview: 57.6 fps, median 17 ms, p95 17 ms, worst 147 ms, 0 tiles, 45.0 redraws/s
- Glide across the range: 60.1 fps, median 17 ms, p95 17 ms, worst 22 ms, 0 tiles, 49.6 redraws/s
- Dive to Everest: 39.3 fps, median 17 ms, p95 61 ms, worst 257 ms, 26 tiles, 38.9 redraws/s
- Detail fills in: 6.9 s
- Ride along the range: 43.1 fps, median 17 ms, p95 39 ms, worst 869 ms, 100 tiles, 42.1 redraws/s
- Zoom pump: 21.8 fps, median 17 ms, p95 30 ms, worst 2.4 s, 75 tiles, 21.7 redraws/s
- Back to overview: 60.1 fps, median 17 ms, p95 17 ms, worst 17 ms, 0 tiles, 58.8 redraws/s

Eyes:
? No holes, gaps or missing ground, at any zoom
? No sudden pops: detail fades or mists in, it never jumps
? No white or black flash, no flicker at tile edges
? Peak tags and markers stay glued to their peaks while moving
? Pinch and drag follow the finger, no lag or overshoot
✓ Phone is not hot and the battery did not visibly drop
```

## Run 2 (warm)

```
Himalaya Skyline phone test: Terra, FAIL (3 to fix)
Scripted run · bar: 60 fps feel, 30 fps floor · 2026-12-12 12:45 UTC
Phone: iPhone OS 18.7 · Safari/27.2 · 393×852 @3x · 4 cores · RAM ? · GPU Apple GPU

✓  Smooth while moving (median frame): 17 ms (target ≤ 18 ms)
✓  Slow frames (95th percentile): 27 ms (target ≤ 33.4 ms)
✗  Visible hitches (frames over 50 ms): 2.7% (target ≤ 1 %)
✗  Longest freeze: 1.6 s (target ≤ 200 ms)
✗  First map picture after opening: 9.0 s (target ≤ 3 s)
✓✓ Detail finished after the dive: 0 ms (target ≤ 5 s)
✓✓ Redraws while still (battery): 0/s (target ≤ 2 /s)
✓✓ Draw calls in one frame (peak): 3 (target ≤ 200)
✓✓ GPU memory, estimate (peak): 41.9 MB (target ≤ 300 MB)
–  JavaScript memory (peak): n/a (target ≤ 250 MB)
✓✓ Tile requests during the run: 32 (target ≤ 300)

Steps:
- Still overview: 60.1 fps, median 17 ms, p95 17 ms, worst 18 ms, 0 tiles, 0 redraws/s
- Glide across the range: 60.1 fps, median 17 ms, p95 17 ms, worst 26 ms, 0 tiles, 58.4 redraws/s
- Dive to Everest: 36.5 fps, median 17 ms, p95 87 ms, worst 382 ms, 5 tiles, 36.1 redraws/s
- Detail fills in: 0 ms
- Ride along the range: 38.6 fps, median 17 ms, p95 23 ms, worst 1.6 s, 2 tiles, 37.6 redraws/s
- Zoom pump: 44.5 fps, median 17 ms, p95 31 ms, worst 311 ms, 4 tiles, 44.3 redraws/s
- Back to overview: 60.1 fps, median 17 ms, p95 17 ms, worst 17 ms, 21 tiles, 58.8 redraws/s

Notes: The top bar was not entirely visible and did not fit my screen perfectly
```
