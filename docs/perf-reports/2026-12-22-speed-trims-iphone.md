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

## Live site after PRs 151, 154 and 156 (9a63ca9, GitHub Pages, 23 Dec, 06:50 UTC)

- PASS: 60 fps in every step, longest freeze 40 ms, detail after the dive 0 ms (was 12 s on the preview), GPU peak 84 MB, 167 tiles.
- Opening slower than on 22 Dec: ground 2.3 s (was 1.4-1.5 s), sharp 4.3 s (was 2.5-3.0 s). The HTML page itself took 786 ms (was 389 and 461 ms) and the kit script 1.6 s (was 0.8-0.9 s), so most of the ground's delay was there before any of our map code ran.
- Not explained: 2.0 s between the sharp picture's download and its display (was 0.6-0.7 s, also on the preview with the same decoder). Headless, light and dark, this build is no slower there than e4fddec: 2.0-2.3 s against 2.6-3.2 s with software drawing. A first visit has to compile the new ground shaders, which is a guess, not measured.
- Second run, 06:58 UTC, PASS: page 346 ms, ground **1.1 s**, sharp **1.8 s** (0.6 s after its download), longest freeze 33 ms, 60 fps. The delay did not come back. The phone's cache was warm (8 tiles from the network), so a first visit on a slow line can still look like the first run.
- Third run, 07:00 UTC, FAIL (2): ground **0.6 s**, sharp 1.3 s, 60 fps, but detail after the dive 12 s and one 253 ms pause in the glide.
  - Of 49 tiles asked for at the dive, 7 came and none in the 12 s after it; none came from the phone's store, though it had them two minutes before. The later steps got theirs from the network. So the 42 were waiting for something that never answered, and nothing asked again. They are now given up and asked for again (`tests/tiles-stuck.test.js`). What went silent is not known, so a phone run has to confirm it.
  - The pause is not explained. The report now says when a pause came.
