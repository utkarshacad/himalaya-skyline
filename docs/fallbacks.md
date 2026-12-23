# Fallbacks

Code that most visitors never run, moved here from `technical-design.md` as it was written in November and December 2026.

- **Without WebGL2** (or when a lost graphics context stays lost) the panorama is drawn by the strip renderer, in workers on the processor.
- **Without WebGL2, with `?engine=maplibre`, or when Terra fails to start** the home map is MapLibre.

## Panorama renderer (v2, November 2026; the fallback since v3)

The goal is PeakFinder's feel: a monochrome line drawing, and panning with no lag.

### Render once, pan by sliding images
- The full 360° is cut into **vertical strips 256 render-pixels wide**. Each is rendered in a worker and kept as an `ImageBitmap` plus a `Uint16` depth buffer in decametres (65535 = sky).
- Strips are queued nearest-to-the-view first and spread round-robin over the workers. A worker renders one strip per macrotask, so `cancel` messages get through between strips.
- **Panning only draws finished strips** at new offsets (`drawGen`). No worker work happens while dragging.
- A **generation** (`newGen`) is one full set of strips for a given zoom, pitch window, eye height, visibility range, theme and contour setting. A new one is started when:
  - zoom changes by more than 1.3× or less than 0.62×;
  - the view leaves the pitch window, which is 1.7× the screen height;
  - the visibility, theme, contours or fly-up height change;
  - the window is resized.
- While a new generation fills in, the previous one stays on screen, scaled.
- Render scale is `min(2, devicePixelRatio)`, lowered until the full 360° is at most 18 M pixels.
- **Measured** in headless Chromium (software GL, 3 workers, 1330×640):
  - Pangarchulla: the view was sharp **0.7 s** after the terrain arrived, and the whole 360° took **0.9 s**.
  - A synthetic pan held **16.7 ms** per frame (60 fps), median and p95.

### How a column is drawn (`renderStrip`)
- March outward from 12 m with step `max(8 m, d·0.0042)`. Apply Earth curvature plus refraction, `d²·(1−0.13)/(2R)`.
- Fill front to back. Each newly visible stretch gets a flat tone that combines:
  - near → far colour;
  - slope light (facing the viewer = lighter in dark, white in light);
  - a little snow above 4,900 m;
  - haze toward the horizon colour as distance approaches the visibility limit.
- **Crest lines:** while the ray is hidden, track the lowest angle reached (`minHid`). When terrain becomes visible again, the crest it was hidden behind gets a line if `dip = angTop − minHid > 0.0006 rad` and `dip·d > 5 m`.
  - Line weight is `0.2 + drop/110`, multiplied by a distance fade.
  - The fade goes to zero between 55 % and 100 % of the visibility range.
  - This replaces v1's rule (`d > lastD·1.1 + 250`), which drew nothing in the first 2–3 km and left a flat foreground wedge.
- **Skyline:** the strongest line, fading only near the visibility limit.
- **Sun hillshade:** each newly visible sample also reads the terrain gradient (2 extra height samples, spaced at the current level's resolution). Slopes facing a north-west sun 40° up get lighter; slopes facing away get darker. The effect fades with distance.
- **Height contours (optional, v2.2):** the interval is **adaptive**: it doubles (50, 100, 200 … m) wherever lines would come closer than `contMinPx` pixels (8 in dark, 4.5 in light). Near slopes and far peaks get the same calm density, and the newest level fades in. Each line is **anti-aliased** across the two pixels it falls between. Contours fade over the last half of the visibility range.
- (v2.1 note) Contours are drawn in a per-pixel pass after the march. Each terrain pixel's height is rebuilt from its depth, as `eye + d·tan(alt) + d²·CURV`. A contour pixel is marked where its 50 m band differs from the pixel below or to the right on the same surface, with a bold line every 250 m, out to 24 km. Where contours would crowd into one pixel they fade out, so distant slopes stay clean.

### Themes
`THEMES.dark` follows PeakFinder's dark theme and `THEMES.light` its light theme (white ground, ink lines). Colours go to the worker as RGB arrays. CSS custom properties on `body[data-theme]` theme the labels, the telescope and the home map (`applyMapTheme`).

### Shading (v2.4): PeakFinder's curvature glow
PeakFinder's look is not sunlight: ridges and spurs glow, faces and gullies sink. Each visible sample reads 4 extra heights at 2.5× the level spacing and computes `conv = (4h − ΣN,E,S,W) / spacing`. Then `tanh(conv·curvK)·curv` pulls the tone toward `glow` on convex ground and toward `shadow` in concave ground. The sun hillshade remains as a weaker layer (`shade` .32 in dark). Ridge lines get a one-pixel halo above them (`halo`). The dark palette is charcoal (`bg #1f1f21`). Contours are a per-theme preference: off in dark, on in light.

### Fly-up (v2.4): WebGL depth warp
- A WebGL2 canvas sits above the panorama during a climb. The current picture (texture A) and its distance at a mesh vertex every 3 px (R32F texture) are drawn as a grid mesh.
- The vertex shader moves each point to `atan(d·tan(alt) − Δeye, d)`, so near ridges drop fast and far ranges barely move. That is true parallax at 60 fps from the first frame, with no wait. The depth test keeps nearer terrain in front.
- One worker renders a single real frame at the target height (B, about 0.9 s here in software). B is warped back the other way and cross-faded in from 30 % to 90 % of the climb, so ground revealed behind ridges ends up exact. If B is late, the clock waits only at the 35 % mark.
- At the end the canvas fades out over the full-quality strips. Without WebGL2 the older frame film (`flyStepFilm`) is used.
- Headless Chromium in the sandbox uses a software rasterizer, so frames there are slow. On a real GPU the warp itself costs well under a millisecond.

### Fly-up (v2.1, now the fallback)
- PeakFinder's "elevation offset". Steps are 0, +300, +800, +1,600, +3,000 and +5,000 m.
- On a step, the current picture is frozen as frame 0. Workers then render **20 frames at full screen resolution** (capped at 1,400 columns) at eased heights. v2.1 used 26 frames at 0.4×, which looked like the screen blurring between steps.
  - The frames are queued before the full-quality strips and at top priority.
  - The film starts when 4 frames are ready, about 0.25 s.
- The **film clock only advances while the next frame exists**, so a slow frame pauses the climb instead of jumping it.
- The frames cross-fade over about 2.4–3 s. The film ends with a 320 ms fade into the full-quality view.
- While playing, the home map is fully hidden (`#home.gone`). Compositing it behind the film, with a CSS filter running, made frames take about 600 ms each.
- Labels follow the animated eye height. Quiz visibility is still decided from the ground.

## Home map on MapLibre (the fallback since 18 Dec 2026)

- MapLibre style: dark background, a `color-relief` ramp, multidirectional hillshade, Natural Earth rivers, and detailed traced rivers for visited viewpoints (zoom ≥ 7).
- Terrain exaggeration 1.25. Sky and fog in PeakFinder night-blue.
- Fly-in: `flyTo` at zoom 12.6 and pitch 76, facing the main peak, run while the tiles stream.
- Loading without square patches (Dec 2026, research in project files `reports/Seamless smooth Himalaya map.md`):
  - `assets/dem/{z}/{x}/{y}.webp` holds the Terrarium tiles for zoom 0-7 over lon 66-102, lat 20-41, as lossless WebP (same values). The `hdem://` protocol (`demProtocol`) serves them from the site and streams closer zooms from AWS.
  - Terrain keeps source `dem`; relief and hillshade share `demArt`.
  - The map opens on the cabin window's own view (owner's choice, until 18 Dec; now it opens on the whole range): each `WINDOW_VIEWS` entry carried `cam` (eye position, height, heading, tilt). `warmOpen` loads the drift's end and start under the clouds, and they part once it has settled (cap 30 s). `drift` then glides the camera forward 2.5 km over 75 s until the first input or until the tab is hidden.
  - `DEM_WINDOW` lists the z8-12 tiles those two views need (recorded at 1440 and 1920 px), bundled in `assets/dem` too. A new window photo needs its tiles added.
  - Known cost: these eye-level views make MapLibre draw 36-43 terrain tiles, more than its render-to-texture pool of 30, so the drape is redrawn every moving frame.
  - `FOG_GROUND` / `FOG_HORIZON` pull the fog back at high zoom so far peaks stand clear.
  - Style `transition` is 0: a paint fade left the terrain's render-to-texture drape stuck on the old theme. `applyMapTheme` also frees the drape.
- Camera: wheel, trackpad and the zoom buttons move a target zoom that a critically damped spring follows (`Glide` in `smoothMap`); past zoom 7 the pitch lifts toward 68°. Spring omega 16 (light and quick); drag inertia deceleration 2600. MapLibre's own scroll zoom is off. Any other camera move stops the spring.
