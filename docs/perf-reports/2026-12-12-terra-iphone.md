# 2026-12-12, Terra M2 close-up branch, iPhone (Safari)

- **Build:** `claude/terra-m2-closeup` at `6686f9e` (M2 1/2 detail patch, grey-wait fix, M2 2/? camera to ground), opened through a raw.githack preview with `?engine=terra&perf&nointro`.
- **Phone:** iPhone, iOS 18.7, Safari 27.2, 393×852 @3x. Wi-Fi. Two scripted runs: run 1 cold cache, run 2 warm.
- **Verdict:** run 1 FAIL (7 lines), run 2 FAIL (3 lines). Phone stayed cool. The "eyes" boxes were not answered yet, and there was no free play.
- **Owner's note:** the perf kit's top bar did not fit the iPhone screen (fixed in the kit in the same PR as this report).

## Fix list for the Terra agent

1. **Long freezes while detail streams in (both runs).** Worst frames: 2.4 s (zoom pump, run 1, 75 tiles), 1.6 s (ride along the range, run 2, **only 2 tiles**), 869 ms (ride, run 1), 382 ms (dive, run 2). Hitches over 50 ms: 3.1 % and 2.7 % (target ≤ 1 %). Because run 2 froze for 1.6 s with almost no new tiles, the cause looks like main-thread or GPU-upload work rather than the network: probably rebuilding or re-uploading the whole detail-height atlas, or re-centring the patch, in one frame. Suggest incremental `texSubImage2D` per tile, decoding with `createImageBitmap` off the main thread, and spreading the uploads over frames (a budget of a few ms each).
2. **The dive to Everest drops to 36-39 fps** (p95 61-87 ms) on both runs. This is the same work as item 1, plus `_settleCam` running every frame when zoom > 9. Check that `_eyeInfo()` doesn't read back from the GPU or sample a large array each frame.
3. **The first map picture takes 9.0 s on both runs, cold and warm** (target ≤ 3 s). The warm run being just as slow points away from the network. Check what the reveal waits for under `&nointro` (the new `warmOpen` fast path, the mosaic decode, fonts, or a timer). The githack preview may add some latency, so recheck on the live site after the merge.
4. **Redraws while still: 45 per second on the cold run** (0 per second on the warm run). The map didn't go to sleep while the first load was still settling, for example a mist fade or a detail ease that keeps `_wake()` going. It should stop drawing once everything has arrived.
5. **Tile requests: 314 on the cold run** (target ≤ 300; warm run 32). This is just over. Consider not requesting z11-z12 during fast camera moves, or cancelling requests that are no longer in view.

Passing: median frame 17 ms (60 fps feel), 3 draw calls per frame, 42 MB GPU, detail settled 0 ms (warm) / 6.9 s (cold, target 5 s).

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
