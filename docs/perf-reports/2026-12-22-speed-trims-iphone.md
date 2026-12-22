# 22 Dec 2026: speed trims (PR 132), owner's iPhone

iPhone, iOS 18.7, Safari 27.2, 393×852 @3x. The build was PR 135's preview (`2490420`), which contains PR 132 at `3a6e610` plus the window flight. Host: rawcdn.githack, with `?perf&nointro`.

| | 19 Dec, scripted 1 (GitHub Pages) | 22 Dec (preview host) |
|---|---|---|
| Median / p95 | 17 / 17 ms | 17 / 18 ms |
| Worst frame in the first dive | 147 ms | 96 ms |
| GPU peak | 61 MB | 79 MB (this build also holds the window flight) |
| First draw (sky) | 2.1 s | 2.5 s |
| Ground on screen | not measured | 3.2 s |

## Reading

- **Smooth:** 60 fps in every step. The first dive's worst frame is shorter but not gone. One run each, so the size of the gain is uncertain.
- **Opening: cannot be judged here.** The preview host needed 2.3 s just to deliver the kit script (0.85 s on GitHub Pages on 19 Dec) and sends every picture through a redirect. Measure it on the live site after the merge.
- An earlier run the same day (`58fa1c6`) is void: the preview host's redirect was blocked by our security rule, so only the sky was drawn.

## Live site after the merge (671ed81, GitHub Pages, 13:19 UTC)

| | 19 Dec, scripted 1 | 22 Dec, live |
|---|---|---|
| First draw (sky) | 2.1 s | **1.3 s** |
| Ground on screen | not measured | 3.6 s |
| Median / p95 | 17 / 17 ms | 17 / 19 ms |
| Worst frame in the first dive | 147 ms | **23 ms** |
| GPU peak | 61 MB | 66 MB |

- One run each, both with tiles from the phone's cache. The report says FAIL because "first map picture" is now the ground, not the sky.
- The ground waited for every script before its download began. Fixed next in `src/early.js`: on a simulated phone (10 Mbps, 60 ms, 4x slower processor, median of 4) it comes at 2.0 s instead of 3.1 s, and at 2.0 s instead of 3.8 s with the title screen.
