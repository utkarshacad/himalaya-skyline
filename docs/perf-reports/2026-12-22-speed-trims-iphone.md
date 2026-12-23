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

## Live site after PR 136 (9bbb27f, GitHub Pages, 14:17 UTC)

- Two PASS reports from one page load: first draw 1.4 s, engine start 1.3 s, **ground 2.2 s** (was 3.6 s; its picture finished downloading at 2.2 s), worst frame in the first dive 22 and 23 ms, one 125 ms frame in the second run's ride.
- All the waiting left is the 1.1 MB picture, so a small one comes first next. On a simulated phone (5 Mbps, 60 ms, headless, median of 4) the ground comes at about 1.6 s instead of 2.7 s; the sharp picture has downloaded at about 3.4 s instead of 2.6 s.

## Live site after PR 148 (e4fddec, GitHub Pages, 22:49-22:52 UTC)

- Two scripted runs (the second in a private tab, 146 tiles from the network) and free play, all PASS: first draw 1.0 s, **ground 1.5 and 1.4 s** (was 2.2 s), sharp at 2.5 and 3.0 s, longest freeze while moving 22 and 27 ms, GPU peak 84 MB.
- Free play: 60 fps, one 143 ms frame, GPU peak 101 MB.

## Preview of PR 154 (22250a1, preview host, 23 Dec, 05:02 UTC)

- 60 fps, longest freeze while moving 30 ms, GPU peak 79 MB, 187 tiles. One FAIL: detail finished 5.4 s after the dive (target 5 s).
- The owner's screenshot shows needles all over the ground: Safari's noise on canvas reads (see "Heights never pass through a canvas" in `docs/technical-design.md`).

## Preview of PR 154 with the heights fix (c6cc870, preview host, 23 Dec, 05:36 UTC)

- The owner: the jagged mountains are fixed. "Canvas reads: changed by the browser (up to 3 of 255)" confirms the cause on the phone.
- 60 fps in every step, longest freeze 23 ms, GPU peak 79 MB, 170 tiles. Two FAILs:
  - First map picture 13.4 s: the kit script was there at 1.6 s, the map engine started only at 13.0 s, so the wait was for the page's files from the preview host. Judge the opening on the live site.
  - Detail after the dive 12 s (the kit's limit, so it had not finished). Partly ours: the far patches were asked for on arrival, 58 tiles and 4.3 MB instead of 25 and 1.5 MB. Now they are asked for when the flight starts, and fewer of them (49 tiles, 3.5 MB). Headless on a simulated 4 Mbps line the wait after landing went from 5.6 s to 0.05 s.
