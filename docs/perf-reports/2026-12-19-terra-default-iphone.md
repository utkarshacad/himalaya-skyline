# 19 Dec 2026: Terra as the default map, owner's iPhone

iPhone, iOS 18.7, Safari 27.2, 393×852 @3x, GitHub Pages build at 9f0ad2b (PR 100). The page was the default (no `?engine`), with `?perf&nointro`.

| Run | Low Power Mode | Verdict | Median frame | p95 | Worst | First picture | GPU peak | Tiles |
|---|---|---|---|---|---|---|---|---|
| Scripted 1 | on | FAIL (3) | 33 ms | 34 ms | 37 ms | 3.1 s | 121 MB | 90 |
| Free play | on/off? | PASS | 17 ms | 18 ms | 76 ms | 3.1 s | 209 MB | 56 |
| Scripted 2 | off | FAIL (1) | 17 ms | 17 ms | 21 ms | 3.1 s | 209 MB | 0 (+149 cached) |

Page load (same in all three runs): document 364 ms, kit script 850 ms, engine start 1.5 s, GPU setup 1.5 s, parsed 3.1 s, first map picture 3.1 s.

## Reading

- **Smooth:** pass. Scripted 1 sat at exactly 30.0 fps in every step, even the still overview. That was Low Power Mode, which caps Safari at 30 fps; the owner confirmed it was on. With it off (Scripted 2), every step held 60 fps.
- **First map picture: 3.1 s (target 3 s).** The engine started at 1.5 s, and its GPU setup took 1.5 s; headless it takes about 50 ms. That is Safari building Terra's shaders, and the picture waited for all three of them.

## Fix list

- [x] First picture: build the close-up detail shader in the background after the first whole-range frame (`_detailReady`, `KHR_parallel_shader_compile` where the browser has it). The test is in `terra-firstpaint`. PR 101.

## Re-run after PR 101 (06:24-06:28 UTC, Low Power Mode off): PASS

| Run | Verdict | Median | p95 | Worst | First picture | GPU peak | Tiles |
|---|---|---|---|---|---|---|---|
| Scripted 1 | PASS | 17 ms | 17 ms | 147 ms (in Dive to Everest) | 2.1 s | 61 MB | 0 (+156 cached) |
| Free play | PASS | 17 ms | 18 ms | 168 ms | 2.1 s | 235 MB | 105 |
| Scripted 2 | PASS | 17 ms | 18 ms | 24 ms | 2.1 s | 213 MB | 0 (+156 cached) |

Page load: GPU setup is now 15 ms (was 1.5 s), and the first map picture comes at 2.1 s (was 3.1 s). Every row passes. The one 147 ms frame in the first dive of the session is probably the close-up shader being taken into use (it is gone in run 2). It is under the 200 ms limit, so nothing to fix now. Terra's phone pass is done.
