# Window flight on the owner's iPhone, 22 Dec 2026

Build `2490420` (PR 135 with PR 132, plus the preview-only security rule), Safari 27.2, 393x852 @3x, through rawcdn.githack, `?perf&nointro`.

| Step | fps | median | p95 | worst |
|---|---|---|---|---|
| Window to map | 59.7 | 17 ms | 17 ms | 65 ms |
| Map to window | 60.1 | 17 ms | 17 ms | 29 ms |
| Dive to Everest | 59.5 | 17 ms | 17 ms | 96 ms (147 ms on 19 Dec) |
| Glide, ride, zoom pump, back | 59.9 to 60.1 | 17 ms | 17 to 18 ms | 30 ms |

- Ground at 3.2 s (limit 3 s, the one failed line). The preview host took 2.3 s to deliver the kit's script, so judge opening time on GitHub Pages only. First draw 2.5 s, live baseline 2.1 s.
- GPU memory 79 MB, 4 draw calls at most, 0 redraws at rest. Tiles came from the cache.
- The 65 ms frame: the flight could start before its programs had been drawn once. `Descent.ready` now waits for that first draw.
