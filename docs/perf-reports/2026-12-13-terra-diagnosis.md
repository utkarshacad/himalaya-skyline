# Terra on iPhone: why it freezes and starts slowly (diagnosis, round 3)

Build: `01c166b` on `claude/terra-m2-closeup` (PR 30), `?engine=terra&perf&nointro`.
Written by the owner's agent, 13 Dec 2026. **Diagnosis only: no engine code was changed.**
Profiling scripts: `docs/perf-reports/2026-12-13-terra-diagnosis/` (`run.js`, `instrument.js`, `ana.js`). Copy them into a checkout of the build you want to test (they serve the checkout they sit in, and need the `tests/` deps).

## The phone results this explains (owner, iPhone, Safari 18.7, 12 Dec, 20:33 to 20:40 UTC)

| | Run 1 | Run 2 | Free play |
|---|---|---|---|
| Longest freeze | 3.7 s (zoom pump) | 1.2 s (ride) | 5.1 s |
| Hitches over 50 ms | 2.3 % | 2.5 % | 3.4 % |
| First map picture | 10.2 s | 10.2 s | |
| Dive to Everest | 39 fps, worst 606 ms | 43 fps, worst 861 ms | |
| Network tile requests | 0 to 1 per step | 0 to 1 per step | 188 |

The owner's notes: the empty bands above and below the range are still empty, the dive is still not smooth, and Dive in shows a long loading screen.

**Pattern that matters:** every freeze is in a step where the camera is at zoom 7.5 or closer (dive, ride at zoom 8.6, zoom pump, free play). The two steps that stay at the overview (glide, back to overview) run at 60 fps with a worst frame of 17 to 30 ms, even though the overview is where the canvas overlay is busiest. So the freezes come from the **detail-tile path**, not from the base drawing.

## How it was measured

- Headless Chromium (SwiftShader), phone viewport 393×852 at 3x (Terra caps at 2x, so the canvas is 786×1704), touch on. Runs with no CPU throttle and with 4x throttle, and one with an 8 Mbps / 80 ms network.
- The `?perf` scripted run, plus an injected probe that times every Terra method, every WebGL upload, `getImageData`, `createImageBitmap`, long tasks, and counts atlas resets, uploads and new tile requests per step. A V8 CPU profile and a Chrome trace for the long frames.
- **Limit:** headless Chromium is not iPhone Safari. Chromium decodes images and talks to the GPU off the main thread, and SwiftShader makes every frame GPU-bound (about 100 ms). So the multi-second freezes do **not** reproduce headless; the longest main-thread task in an unthrottled run was 582 ms, and the trace shows it is the compositor waiting on SwiftShader, not JavaScript. What headless does show exactly is **how much work** Terra queues, and where. The ranking of the iPhone causes below combines those counts with known WebKit behaviour.

## Finding 0: the kit's "0 tiles" does not mean the tile path was idle

`perf/perf.js` counts tile **network requests**. Terra keeps tiles in IndexedDB (`hs-tiles-v1`), so on a repeat run every tile comes from the cache: no request, but the full read, decode, and upload still run. Headless, the "Ride along the range" step needed **85 new z9 tiles**, and the phone reported 0 tiles for the same step because they were already cached from earlier runs. So the 1.2 to 3.7 s freezes with "0 tiles" are fully consistent with the detail path doing the work.

## Finding 1 (main cause of the freezes): the detail atlas is thrown away and rebuilt over and over

`Terra._updateDetailAtlas()` keeps one 1280×1280 RGB8 texture for a 5×5 block of tiles around the camera. Whenever the block's key (`zoom/x0/y0`) changes, it calls `gl.texImage2D(..., null)`, which **reallocates the whole texture and discards all 25 tiles already uploaded**, then re-uploads them at 3 per frame.

The key changes whenever the camera crosses a tile edge **or** `_detailZoom()` changes level. `_detailZoom()` is `round(zoom)` clamped to 8 to 12, and capped at 10 while `anim` or `coasting` is set, so it also jumps the moment a flight or coast ends.

Measured per step in the scripted run (headless, same script as the phone):

| Step | Atlas resets (`texImage2D` 1280×1280) | Tile uploads (`texSubImage2D`) | New tiles requested |
|---|---|---|---|
| Dive to Everest | 8 | 18 | 120 (z8 25, z9 25, z10 45, z12 25) |
| Detail fills in | 0 | 25 | 0 |
| Ride along the range | **19** | **251** | 85 (z9) |
| Zoom pump | 5 | 0 | 75 (z8, z10, z12) |

So the ride uploads about **3 times** more tiles than it needs, and the dive and zoom pump fetch and decode whole 5×5 blocks at levels the camera passes through in under a second (the zoom pump uploads none of its 75 tiles: pure waste).

**Why that is so much worse on an iPhone (WebKit):**
- `texSubImage2D(..., gl.RGB, gl.UNSIGNED_BYTE, imageBitmap)` is the slowest upload path in Safari. WebKit has open bugs on ImageBitmap upload cost on iOS ([WebKit 234920](https://bugs.webkit.org/show_bug.cgi?id=234920), [WebKit 235043](https://bugs.webkit.org/show_bug.cgi?id=235043)); the bitmap's pixels have to be read back, converted, and sent to the GPU process.
- Metal has no 24-bit RGB format, so ANGLE stores `RGB8` as RGBA8 and **repacks every RGB upload on the CPU**, and the 1280×1280 zero-fill on each reset goes through the same path ([ANGLE's own RGB upload perf tests](https://chromium.googlesource.com/angle/angle.git/+/main/src/tests/perf_tests/RGBImageAllocation.cpp) exist for this case).
- On iOS, WebGL runs in Safari's GPU process. When it is busy with this conversion work, the page's main thread blocks on it, which shows up as a freeze with no JavaScript on the stack.

**Fix (file `index.html`, `Terra._updateDetailAtlas`, `Terra._detailZoom`, `TileStore`):**
1. Never reallocate. Allocate the detail storage once, for example a `TEXTURE_2D_ARRAY` of 256×256 **RGBA8** layers (48 to 64 slots) or a fixed atlas with slots, and keep a map from tile key to slot. When the camera moves, only the tiles that are new get uploaded into free (least recently used) slots. Pass the slot table to the shader as a small uniform array or a 2D lookup texture.
2. Upload **RGBA8 from a `Uint8Array`**, not RGB from an ImageBitmap: `texSubImage2D(TEXTURE_2D_ARRAY, 0, 0, 0, slot, 256, 256, 1, RGBA, UNSIGNED_BYTE, pixels)`.
3. Budget uploads by time, not count: stop when `performance.now()` passes about 4 ms in the frame.
4. Add hysteresis to the level choice: change `_detailZoom()` only when the zoom is more than about 0.3 past the rounding point, and keep the coarser level's tiles visible until the finer one is complete. Don't request levels the camera is only passing through (request while `anim` only for the flight's **end** level and centre).

## Finding 2: tile decoding and the cache run on the page's thread in Safari

`TileStore.request()` reads IndexedDB, then `createImageBitmap(new Blob([buf]))` on the page's thread, then `_cachePut()` opens one `readwrite` transaction **per tile**. Chromium decodes `createImageBitmap` off-thread, which is why headless shows only about 0.3 ms per tile on the main thread. WebKit's ImageBitmap path is much heavier on iOS (bugs above, and [WebKit 280601](https://lists.webkit.org/pipermail/webkit-unassigned/2024-October/1192138.html) for transfers). When 25 cached tiles come back from IndexedDB at once (the normal case on a repeat run), their decodes and callbacks land back to back.

**Fix:** move the whole tile pipeline into a Worker: fetch, IndexedDB get and put (batched, one transaction per burst), PNG decode (`createImageBitmap` + `OffscreenCanvas`, both available in Safari 16.4+ workers, or decode the Terrarium heights straight into a `Float32Array`/`Uint8Array`), then `postMessage` the RGBA bytes as a transferable `ArrayBuffer`. The page then only does step 2 of Finding 1.

## Finding 3: the dive stalls (606 to 861 ms on the phone)

Three things land at once:
1. The detail program (`pDetail`, `glsl-terra-detail-*`) draws for the **first time** in the dive. On iOS, ANGLE builds the Metal pipeline on first draw, which can take hundreds of milliseconds for a shader this size. `_prog()` also checks `COMPILE_STATUS` straight after each compile, which forces the compile to finish right then.
2. The flight crosses z8, z9, z10 and lands at z12, so 120 tiles across 4 levels are requested and decoded during one 7-second flight (table above), plus 8 atlas resets.
3. When the flight ends, `_detailZoom()` jumps from the capped 10 to 12, which resets the atlas again and refills 25 tiles.

**Fix:** warm all three programs once after the first picture (draw each into a 1×1 viewport while the map is still), use `KHR_parallel_shader_compile` where present, and check status only after the work has had time to finish. For flights, follow the owner's no-pop rule already in HANDOFF: request the **target's** end-level tiles at the tap, hold the slow opening move until they are decoded and uploaded, then swoop, without streaming the levels in between.

## Finding 4: the canvas overlay costs about 9 ms every moving frame

`Terra._drawOverlay()` redraws the whole 786×1704 2D overlay every frame. It is **97 %** of Terra's JavaScript time per frame: 9.1 ms on average unthrottled and 39 ms at 4x throttle, from about **14,600 `project()` calls per frame** (6.99 million in one 50 s run). Nearly all of it is the loader-contour layers `lp-topo` and `lp-topo-dots` (201 lines, 14,489 points). Each point is projected with a terrain height lookup and stroked, and the dotted layer uses a dash pattern.

Those layers fade to `line-opacity` 0 at zoom 8.2 and above, but `_drawOverlay()` never checks for that: it still projects and strokes every point at full cost during the dive, the ride and the close zoom.

This is not what causes the multi-second freezes (the overview runs at 60 fps on the phone with this cost), but it is a steady tax that eats the frame budget exactly where the detail path needs it.

**Fix (in `Terra._drawOverlay`):** skip a layer when its evaluated opacity is ≤ 0.01; skip lines whose bounding box is off screen; only redraw the overlay when the camera moved more than a pixel; project once per frame into a cached `Float32Array` per layer. Longer term, draw these lines in the ground shader (the contour code is already there) and drop the 2D overlay for them.

## Finding 5: the first picture (10.2 s)

Headless, Terra draws its first sky frame 0.1 to 0.2 s after opening (0.74 s with 4x throttle) and the ground at 0.3 to 0.5 s from a local server. So the engine's own start-up code is not the 10 s. What sits in front of it on a phone:

- **The first draw can't happen until `initMap()` runs**, which is near the end of the 564 KB `index.html`, after the render-blocking Google Fonts stylesheet (12 font families) and the `document.write`-loaded `perf/perf.js`. Safari also doesn't run `requestAnimationFrame` before the first paint. The test pages come from `raw.githack.com` (the uncached development host) over a phone connection, which fits about 10 s, and fits it being the same on both runs. **Re-test once on GitHub Pages or `rawcdn.githack.com` to separate host from engine.**
- **The ground then needs the 5.76 MB `overview-z7.png`**, which is 86 % of the 6.7 MB start-up download. On 8 Mbps it took 5.8 s to arrive, and the ground appeared at 7.1 s. The PNG fetch also waits for `overview-z7.json` to finish first (one extra round trip).
- Start-up main-thread work at 4x throttle: `_initGL` 82 ms (builds 1.3 million mesh indices in JavaScript), mosaic upload `texImage2D` 58 ms (RGB8 from ImageBitmap again, so worse on iOS), then a 283 ms task for `getImageData` on the 2816×1536 mosaic plus the 4.3-million-step height loop, and 53 to 66 ms per early overlay draw.

**Fix (`Terra._loadMosaic`, `tools/make-mosaic.js`):** ship a small first mosaic and upgrade it: a half-resolution copy (nearest-neighbour, which is safe for Terrarium bytes) is **1.54 MB as PNG or 1.13 MB as lossless WebP**, against 5.76 MB now (full-res lossless WebP is 4.24 MB). Fetch the JSON and PNG in parallel, or put the JSON in `index.html`. Build the CPU height array in a Worker. Close `_mosBmp` after upload and refetch it on context restore (it holds 17 MB for ever now).
Owner side (not Terra): load only the 4 font families the app uses, and record `responseEnd`/`domInteractive` in the perf report so network and engine time show separately.

## Finding 6: why the backdrop doesn't show on the phone

The backdrop **is drawn**: `Terra.BACKDROP = 0.4` stretches the ground mesh 40 % past the mosaic on each side, and on the 393×852 phone it covers the whole screen (projected skirt edges: north y = −90, south y = 940). It just has nothing to show:

1. There is **no height data** out there. The mosaic covers only lon 70 to 98, lat 25 to 38. `glsl-terra-ground-vs` samples the edge texel (`clamp(t, 0, 1)`) and blends it to a flat 180 m (`mix(decode(t), 180.0, smoothstep(skirt))`). A flat 180 m plain gets one ramp colour, no hillshade (the normal points straight up) and no contours. Then the fog (`uFogAmt` 0.62) and the 70-pixel sky melt at the outer edge push it to the background colour. On paper-white Ink & Mist, it reads as empty.
2. North of the range, the real ground is the Tibetan Plateau at 4,500 to 5,000 m, so flattening it to 180 m is the wrong picture anyway, and the edge-texel clamp leaves faint stretched streaks near the mosaic border (visible in the headless phone shot, `2026-12-13-terra-diagnosis/backdrop-phone-headless.png`).
3. Side effect: the 640×300 mesh is now stretched over 1.8 times the width and height, so the range itself gets about 55 % of the mesh detail it had per axis.

**Fix:** bundle a second, coarse height mosaic for the whole camera box (`maxBounds` lon 55 to 112, lat 4 to 47) at z4 or z5 (roughly 0.5 to 1 MB), drape it on the skirt with the same ramp, hillshade and contours, and keep the fine z7 mosaic for the range. Give the skirt its own mesh so the range keeps its full mesh resolution. That is what the owner asked for: the same Terra style continued all around.

## Not Terra: the Dive in loading screen

The photo-and-progress-bar screen after tapping Dive in is the owner's app code (`diveInto()` waits on `enterViewpoint()`, which streams and builds the panorama). Headless it takes 3.4 s and 95 tiles for Kala Patthar on a fast link, so on a phone connection it is several seconds more. That's the owner's agent's job: start building the panorama when the postcard opens (or when the dive starts, behind Terra's opening move) so the loader is gone or very short. Listed here so the Terra agent doesn't chase it.

## Fix order for the Terra agent

1. Detail storage that is never reallocated, RGBA8, uploads from bytes, time-budgeted (Finding 1). Expect most of the ride and zoom freezes to go.
2. Tile fetch, cache and decode in a Worker (Finding 2).
3. Warm the shaders, and only stream the flight's end level (Finding 3).
4. Skip zero-opacity and off-screen overlay lines (Finding 4). A few lines of code, about 9 ms per frame back.
5. Smaller first mosaic, parallel fetch, height array in a Worker (Finding 5).
6. Coarse surround mosaic for the backdrop (Finding 6).

**To confirm on the phone,** before or after the fixes: connect the iPhone to a Mac, open Safari → Develop → the phone → Timelines (JavaScript and Events, plus Layout and Rendering), and record one zoom pump. The freeze should show as a long gap at the moment of an atlas reset or upload. Or add `performance.mark()` around `_updateDetailAtlas` and the `TileStore` decode and read them in the Timelines view.
