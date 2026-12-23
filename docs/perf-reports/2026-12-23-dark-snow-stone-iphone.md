# Moonlit dark theme on the owner's iPhone, 23 Dec 2026

Build `e604a25` (PR 151 before the dark ground got its own shader programs), Safari 27.2, 393x852 @3x, through rawcdn.githack, `?perf&nointro`. The report does not say which theme was on.

| Step | fps | median | p95 | worst |
|---|---|---|---|---|
| Still overview | 59.1 | 17 ms | 17 ms | 65 ms, 5.0 redraws/s |
| Glide, dive, ride, zoom pump, back | 59.4 to 60.0 | 17 ms | 18 to 19 ms | 26 ms |
| Window to map, map to window | 59.8, 59.9 | 17 ms | 18 ms | 23 ms |
| Free play | 58.0 | 17 ms | 23 ms | 180 ms |

- ✗ Ground at 3.8 s (limit 3 s): 3.7 s of it is the picture's download from the preview host. Live baseline 2.2 s; judge it there. First draw 1.7 s, GPU setup 211 ms.
- ✗ 5 redraws/s at rest (limit 2). While the close-up shader was still being built, each look at whether it was done also redrew the map, and this build's shader was bigger, so it took longer. Fixed: the wait no longer redraws (`tests/terra-firstpaint.test.js`), and the shader is smaller. The next run should show it.
- Free play: one 180 ms frame, cause not known (the kit does not record what was being done).
- GPU memory 79 MB in the run, 190 MB at most in free play (limit 300).

## Second run, build `777a3b3`

| Step | fps | median | p95 | worst |
|---|---|---|---|---|
| Still overview | 60.1 | 17 ms | 17 ms | 18 ms, 0 redraws/s |
| Glide across the range | 58.9 | 17 ms | 19 ms | **136 ms** |
| Dive to Everest | 58.5 | 17 ms | 18 ms | **151 ms** |
| Ride, zoom pump, back | 58.2 to 59.8 | 17 ms | 18 to 22 ms | 78 ms |
| Window to map, map to window | 59.8, 60.2 | 17 ms | 18 ms | 36 ms |
| Free play | 59.0 | 17 ms | 20 ms | 99 ms |

- ✓ 0 redraws/s at rest: the fix worked.
- ✗ Ground at 3.5 s, 3.4 s of it the download from the preview host. This build does not have the soft first ground (PR 148) yet.
- Two pauses that the first run did not have. This build made the other theme's shaders in the background a few seconds after the start; that is the likely cause, not a proven one. They are now built at a theme switch instead, while the last picture stays up. The next run should show it.
- GPU memory 79 MB in the run, 222 MB at most in free play.

## Third run, build `8a4c63c` (the one that was merged), 414x896 @3x

- ✓ Every line of the scripted run passed: 60 fps, median 17 ms, p95 18 ms.
- ✓ Longest freeze 34 ms, in the ride (glide 19 ms, dive 23 ms). The 136 and 151 ms pauses are gone now that the other theme's shaders are no longer built in the background.
- ✓ Ground at 2.7 s, 2.6 s of it the download from the preview host; sharp at 4.7 s. GPU setup 396 ms, 0.8 redraws/s at rest, 79 MB.
- Free play: 59.5 fps, one 178 ms frame, cause not known. GPU memory 173 MB at most.

## On the live site, 23 Dec 06:50 UTC (PRs 151, 154 and 156 live), 414x896 @3x

- ✓ Every line passed: 60 fps in every step, median 17 ms, p95 18 ms, no frame over 50 ms, longest freeze 40 ms (dive), 1.0 redraws/s at rest, 84 MB, 167 tiles, detail there as the dive ends (12 s on PR 154's preview).
- ✓ Ground at 2.3 s, all of it download (limit 3 s); sharp at 4.3 s. The morning's live runs had 1.3 to 1.5 s and 2.5 to 3.0 s. The page itself took 786 ms to arrive here, so a slower connection is likely, but one run does not prove it.
- Safari changed the canvas reads (up to 3 of 255) in this run too; heights no longer pass through a canvas.
