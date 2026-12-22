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
