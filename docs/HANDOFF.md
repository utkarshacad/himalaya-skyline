# Handoff log

What changed lately and what must not be undone, newest first. Several of the owner's Claude threads work on this repo and cannot see each other's chat, so this file is how they tell each other. (Until 18 Dec it was also the line to a second agent, "Terra agent", who has left.)

- **Before you start:** `git pull`, then read the newest entries.
- **In the same PR as your change:** add an entry at the top, 5-10 lines: what changed, which files, what others must keep working. Say it if another thread has to do something.
- **Keep it short:** past about 40 KB, move the oldest entries to a file in `docs/archive/`.

## 2027-01-02, owner's agent: truer mountains

- The six viewpoints now open from one file each (`assets/ground/<id>.bin`, Copernicus GLO-30, 3.4 to 8.2 MB) and `Ground.lift` raises each listed top to its surveyed height, on packs and on tiles. Both satellite height maps shave off sharp summits (Everest 100 m, Makalu 240, Jannu 240 to 350). The shape of a lifted tip is ours: only its height is surveyed.
- 51 peak views, the ground's top against the listed height: median 109 m off before, 70 with the packs alone, 2 with the lift; over 100 m off 27, 21, 0.
- The mesh is today's. A test on 26 Dec used twice the columns and crowded rings; that gave four times the triangles and no better skyline.
- The same peaks count as in sight as before. A top at its real height has to clear the ground in front by about a pixel (`slack` in `lineOfSight`): Kamet from Kausani clears it by less, so it stays out. Only on packs: on lifted tiles the same rule would lose Trisul from Pangarchulla, so there Kamet does count.
- A level from a pack has `idx` instead of `w`, `h`: read heights with `elevAt` or `blockPixel`, never straight from `L.data`.
- The Copernicus credit is in the map's (i) button, the README and `assets/ground/ATTRIBUTION.md`. A saved hike needs no pack: without a connection the viewpoint opens on the saved tiles.
- The file is fetched and unpacked in a worker of its own (on the page it held up the opening card for up to 80 ms). Ten silent seconds end it and the viewpoint opens on the tiles; with no signal a place seen before opens from the browser's own copy.
- The owner's iPhone 16, 2 Jan, tiles against packs: picture ready 2.1 s both, no late frames in turning, flicking, zooming and landing with either, card 0.8 % late with both, dive 1.0 % against 2.1 % late (3 and 6 frames of about 280, longest 42 and 43 ms).
- A line that is there but slow: after five seconds the viewpoint opens on the tiles, if the device has them all (a saved hike, an earlier visit). Otherwise it keeps waiting for the file as long as something arrives.
- Found on the way and fixed: rivers traced from a pack lay half a pixel off (95 m at z10); Khangsar Kang's and Tarke Kang's names look for their top within 500 m, as the lift raised each other's slopes; the night sky's skyline (`calmSurvey`) stepped over sharp summits and began 30 m out, so a star could shine through a mountain (at Pangarchulla 794 of 2,552 directions were more than half a degree off, now 2).
- Where the place is a summit one stands on the very top (`snapHigh` to within 15 m, in the packs and in the tool that bakes them): 50 m beside Pangarchulla's summit its last 3 m hid half the view. The quiz-names, peak-names and gl-edges tests found it. Its eye is now at the real summit height too (4,590 m and a person, `eyeAdd` 29): the satellites flatten the top to 4,563 m, and from there it filled the lower right of the view like a dune (golden found that). A viewpoint whose eye moves needs its pack and its small names made again.
- The lists of small names (`assets/data/names`) are measured again on the packs: the same names, minus five that are hidden now (Tatakuti Peak, Sundartop, Nangi; Hathi Parbat, Balakun). No new ones were looked for; the next full run of `tools/names` does that. On the tiles a few names end some pixels off.
- Not from this change, still open: from Gulmarg the slope beside the viewer hides Nanga Parbat, on the old heights as well. The viewpoint has to move.
- Left as it is: behind Khangsar Kang the lift leaves a step of up to 46 m at the edge of a fine block, out of sight from the camp.
- The way back is `?ground=tiles`; `?panotest&ground=fine` compares the two. Tests about tiles ask for them. Test: `tests/ground.test.js`.

## 2027-01-02, owner's agent: no square hole in the contour lines after zooming out

- Zoomed out from close up, the close-up patch faded for over a second, and the contour lines are not drawn under it. Below zoom 7.1 it now goes in about a quarter of a second (`_patchEase` in `src/terra.js`, test in `tests/terra-detail.test.js`).
- Two tests that turned `main` red after the night map: `early-ground` asked for the old night's line colour, `buttons` pressed buttons while a slow machine drew the ground (it now runs that part with drawing off).- `H.enter` in `tests/harness.js` waits until the panorama has faded in, so no test has to do that itself any more.

## 2027-01-02, owner's agent: no card over a dive

- The owner's card for Kala Patthar was still open inside the panorama and had to be closed by hand. The card does close at the tap on Dive in, but the map's places could still be touched while the camera flew, and that opened a card again, on top of the panorama. Seen on the live site by touching the place during the dive; the owner's own touch was not recorded.
- `selectVp` and the treks' `open` now do nothing while a dive runs (`Warm.diving`). Test: `tests/dive-hold.test.js`, which fails without it.
- `tests/gl-edges.test.js` now waits until the page has faded in, as `gl-terrain` does: it read the picture too early on a slow machine.

## 2027-01-02, owner's agent: the night map is the day map in moonlight

- Owner, 2 Jan: the night map "doesn't look good"; picked the day map in moonlight for the whole range, fading into today's snow and stone near the ground. The dark panorama is unchanged.
- `glsl-moonlight-lib` (`src/shaders.js`) and `_nightUniforms` (`src/terra.js`); details under "Moonlight" in `docs/technical-design.md`. In the dark theme Terra now gets the day map's colours from `applyMapTheme`; the snow and stone has its own sky, sun and haze (`uRk...`, `Terra.MOON`).
- So the night map has contour lines and settling ink too (`mapContoursOn`). Names and pins stand on night blue (`color.cut.night`).
- The first switch to night no longer waits for a program to be built (owner: "very slow the first time"): keep `moonlight()` in the day's ground programs. Test: `tests/terra-firstpaint.test.js`.
- Tests: `tests/snow-stone.test.js`. Not measured on a real phone.

## 2027-01-02, owner's agent: the sandbox's cut-paper buttons, everywhere

- Owner, 2 Jan: the sandbox's buttons replace the old ones everywhere; layout A, "extras tucked away". Pictures: project files `game-buttons/`.
- **New:** `src/buttons.js` (`Paper`: every drawing, and the one way to make a button: `class="rb" data-ic="..."` in the page, `Paper.dress` or `Paper.pill` from code), `css/buttons.css` (all button looks; its colours are written from `color.cut` in the tokens by `tools/build-tokens.js`), IM Fell English Italic for places and buttons (`font.hand`, 41 KB, does not hold up the page).
- **Map:** whole range, plus and minus bottom right (`#map-tools`, both engines), search on a paper strip, the places as beads on a cord. On a phone an open card hides them. **Panorama:** mini map and telescope sit behind the beads button (`#more-btn`), the bird (`#up-btn`) flies 1,000 m up and lands again, and hangs on the thread to choose the height. The degree pill is gone; the compass turns as before.
- **Trek films** use the same two files: change `tools/trek/flythrough.template.html` and both films together.
- Each button moves once, on a press. Nothing moves by itself (speed), nothing blurs what is behind it. Tests: `tests/buttons.test.js`.
- Not in it: animals, weather, colour and the starry night (they wait for the painted views), and the night map, which the owner does not like yet. Not measured on a real phone.

## 2027-01-01, owner's agent: three names stood on the wrong mountain

- Changabang's position was Kalanka's, Bandarpunch's was Kalanag's, and Jannu's was a shoulder 700 m east of its top: in December they had been moved "onto the highest terrain within a few km", which finds the higher neighbour. All three are now at OpenStreetMap's summits. Pandim, Machapuchare and Chomolhari moved by about half a kilometre, also to OpenStreetMap's.
- All 68 positions in `assets/data/peaks.json` were compared with Wikipedia's, and those seen from a viewpoint or moved by hand with OpenStreetMap's. **Never move a position onto the highest ground nearby**: check it against a second source.
- The panorama still looks for a drawn top within 1.6 km. A sixth number in a `VIEWPOINTS` peak narrows that: 500 m for Changabang, Jannu, Varaha Shikhar and Tharpu Chuli (the last two stood on ridges 1.5 km from their tops). `tools/sync-peaks.js` leaves it alone.
- Khangsar Kang's tag still stands 1.6 km off, on the ridge towards Annapurna: the height tiles show no top of its own there. The truer heights (the entry above) give it one.
- Jannu now counts as in sight from Tiger Hill, so its quiz has one more peak. The search list (`assets/data/places.json`) and the Pangarchulla film were corrected by hand, and Kalanka and Kalanag added to the search. The Annapurna film still has Machapuchare half a kilometre off, until `tools/trek/build.py` runs again. Test: `tests/peak-places.test.js`.

## 2027-01-01, owner's agent: two tests that failed on a slow machine

- Tests only, the game is unchanged. `gl-terrain` read the sky while the panorama was still fading in; it now waits for the fade. `peak-fly` expected the shading even when the flight had waited its full six seconds (`whole` in `src/peak-fly.js`); that is allowed now, flying off early is not.

## 2027-01-01, owner's agent: the last hitches of an opening card and of the tap on Dive in

- The owner's iPhone 16 (`?panotest`, 1 Jan): turning, stopping, flicking, zooming and landing have no late frames; the dive takes 4.8 s. Left were four late frames of a card, always about 70, 590, 785 and 1650 ms after the tap, and one of 61 to 68 ms at Dive in (the old engine: 33).
- The card: 750 ms is the end of `lpPop`, 1.6 s that of `lpDevelop`. Its photo went through an SVG filter (blur, tone steps, noise), worked out again each time an animation made or dropped a layer. The wash is now in the files (`assets/postcards/wash/`, made by `tools/postcards/wash.js` from the photographs beside them: **run it when you add one**), and card and photo keep their layers while it is open. The photo no longer starts blurred, it only fades in.
- Dive in: `makeRoom` asked for about 50 MB in the frame of the tap, and the canvas beside it then waited for the driver. It is now taken in four pieces while the card is read (`S.step` in `src/pano-slide.js`, asked for by `warmSoon` in `src/landing.js`), and given back when the card is put away or another one opens (`GLPano.dropRoom`). A dive tapped sooner takes the rest itself.
- Laptop, the live version and this one in turns: a card loses 31 to 70 ms to late frames instead of 62 to 90, with a noisy round on each side; the longest frame at the tap is 47 to 55 ms instead of 74. **Not measured on a phone yet**: the iPhone's `?panotest` decides.

## 2027-01-01, owner's agent: a saved hike works without signal

- Owner: "works without signal": save a trek at home, open its panoramas on the trail. Searching a hike offers "Save ... for the trail (14 MB)"; the empty search field then lists the saved hikes, and a hike lists its places.
- `src/offline.js` saves, `sw.js` hands the site back. **The service worker is installed only when somebody saves a hike**, so a mistake in it cannot reach other visitors. With a connection every file still comes from the network; only when the page itself does not come within 4 s does everything come from the copy, never a mix.
- **A new file that the page fetches late** (not a script or style in `index.html`, not in a style sheet) must go into `assets/data/offline-files.json`, or it is missing on the trail.
- `panoTiles(lat, lon)` (`src/pano.js`), taken out of `buildLevels`, says which tiles a panorama needs. `Tiles.drop(keys)` is new. `assets/data/trek-stops.json` comes from `tools/trek/stops.py`: run it again when a route changes.
- Safari on an iPhone clears a site's storage after seven days of use without a visit; the page says so. The map close up is soft without signal, the panoramas are whole.
- Test: `tests/offline.test.js`. Not tried on a real phone.

## 2027-01-01, owner's agent: the panorama turns with the phone

- Owner: "turn with the phone is also beautiful. I would love that". On a touch screen a tap on the compass starts it, a second tap ends it and faces north. Dragging, or anything else that moves the view, ends it. With a mouse the compass faces north as before.
- `src/phone-turn.js` (`PhoneTurn.frame`, called by `tick`). It notices other movement by comparing the view with the one it set itself, so no other file has to tell it.
- `src/phone-pose.js` (`PhonePose`) now reads the sensor for the camera stencil too; it was inside `src/camera-stencil.js`.
- Test: `tests/phone-turn.test.js`, with made-up readings. No real compass has been tried yet.

## 2026-12-27, owner's agent: fly from peak to peak, and "What can I see?"

- Owner: a list of what is in view that turns to the mountain you tap, and a flight from where you stand to a mountain, from its card or from the list, ending in the panorama from its top.
- `src/in-view.js` (`InView`): the list button in the panorama's corner. In the quiz it shows no name, no height and no flight.
- `src/peak-fly.js` (`PeakFly`): the way over is drawn from the mesh already on screen. `PanoCam.go(e, n, up)` (`src/pano.js`) moves the eye over the ground, the `uGo` uniform (`src/shaders.js`) moves the mesh. Always fly along the direction you look in: the mesh leaves out columns outside the view.
- `warmViewpoint(def, { after })` (`src/game.js`) builds everything but keeps the old mesh on screen until `after` is done. Whoever changes that step must keep it, or the flight loses its ground half way.
- A top is a viewpoint with `place: true`, `face` (first direction), `tall` (its real height, shown instead of the drawn one) and `eyeAdd`.
- Test: `tests/peak-fly.test.js`. Not measured on a real phone.

## 2026-12-28, owner's agent: the new panorama engine is the one everyone gets

- Owner, 27 Dec, asked whether every visitor should get it once the tests pass: "yes. why is that even a question". `PANO2` (`src/pano-slide.js`) is now true unless the address has `?pano=1`, the old engine, kept as the backup. `?pano=2` in older entries and links is simply what the page does now.
- Backup by itself: if the tiles fail on a device, `src/pano.js` draws whole frames (`slideOff`), also on a phone without the graphics memory for them (`make` in `src/pano-slide.js` checks; `tests/pano-backup.test.js`); if WebGL fails, the older renderer takes over as before.
- What a visitor notices: turning keeps the full sharpness, zooming scales stored tiles, the buttons come in without a blur, less waiting before and after the dive.
- `?panotest` compares it with the old one (`?pano=1`); its columns are now "old" and "new".
- Tests run on the new engine. The old one keeps its own checks in `gl-perf` and `sharp-still`. `gl-art` looks at the median of nine valley points (within 30 of the mist colour, was 20) and 150 m below a summit: the new picture sits on whole screen pixels, up to half a pixel off, and single points on an edge flipped.
- Keep both until a phone has shown a week without trouble; then the old paths (every `!PANO2`) can go.

## 2026-12-27, owner's agent: search any place on the map

- Owner: a search bar for a place, a hike or coordinates that opens the panorama there, in today's game look; the painted look later.
- `src/search.js` (field, finding, coordinates) and `assets/data/places.json` (25,500 names, about 370 KB packed, loaded when the field is first touched). Nothing typed leaves the phone. Rebuild: `tools/names/places.py`, which needs `views.csv` from `tools/trek/views.py`.
- A searched spot is a viewpoint with `place: true` that is not in `VIEWPOINTS`. Code that looks a viewpoint up by id must cope with not finding it.
- `buildViewpoint` (`src/game.js`) asks `PeakNames.survey` for such a spot: what can be seen, and where to look first.
- `src/mesh.js`: where the ground rises from the viewer, the first ring now hangs down to the level of the feet. Before, the sky showed through there. The six viewpoints are tops, so their pictures stay the same.
- `tools/trek/views.py` scores the view along every hike (the method of Vistarama, MIT); a hike opens at its best view among its high places.
- The field sits above the viewpoints strip (owner's pick) and moves to the top on phones while in use (`#search.on`). The how-to card is hidden then, and in the panorama.
- Test: `tests/search.test.js`.

## 2026-12-27, owner's agent: a dive of 5 seconds, and the last stutters the owner's iPhone 16 showed

- Owner: "make it short and super smooth". `DIVE` in `src/dive.js`: 4.8 s from the tap to the view, was 8. For everyone, with or without `?pano=2`.
- For everyone: the tap on a place only opens its card, and the panorama is prepared from the next frames on (`warmSoon`, `src/landing.js`). `buildLevels` and `startWorkers` (`src/pano.js`) work in pieces of 1 MB with a pause for the page (`breather`). The workers get `init` without heights, then `heights` pieces, then `whole`; they answer `ready` to the last one.
- For everyone: the screen's size is read once a frame (`cssSize.hold`, in `tick` and at a settle). Code that changes the layout inside a frame and wants the new size must run outside of it.
- `?pano=2`: the canvas keeps its full size while the eye flies and during a reveal; a smaller frame is scaled up onto it (`P.render`). Changing its size at each start and stop held a frame up. `S.room` uses the tiles' memory once at the tap, and `S.warm` draws one tile on the map: a driver does the real work at the first use, and that fell into the dive.
- `?pano=2`, on purpose: the first frames at rest are still the soft ones of the move (about 6 on an upright phone), until the tiles are in. One sharp straight draw there is what held the stop up; do not bring it back.
- `?panotest` also says when each late frame came ("late at").
- Tests: `tests/pano-dive.test.js` (new), `gl-fly`, `pano-slide`, `dive`.
- Measured on the laptop, not yet on the phone.

## 2026-12-27, owner's agent: sun and moon times over the real ridge

- The place's name at the bottom of the panorama is now a button with a small sun: it tells when the sun and the moon stand clear of the mountains, for any day, in the place's own time. `src/sky-times.js`; positions from MeeusJs (MIT, `src/vendor/meeus.min.js`, 8 KB packed), loaded with the first tap.
- The ridge comes from the worker's `calm` command (half a degree a step). If that command changes, `SkyTimes` must follow.
- A viewpoint in Nepal is known by "Nepal" in its `state`: it gets Nepal's time, all others India's.
- `tests/golden/pano-light` and `pano-dark` re-taken: the small names (the entry below) and the sun in the pill. The old light one was also from before PR 113 (settings button and height lines, both off since 20 Dec).
- The light and the moon in the pictures are unchanged. "Where you stand" uses the phone's time. Test: `tests/sky-times.test.js`.

## 2026-12-27, owner's agent: the panorama names 172 more mountains

- Owner: "dont test run just use them", about the open code of panorama-cpp. Small names without a card now stand between the game's own peaks: `src/peak-names.js`, drawn by `updateLabels`.
- Everything is worked out beforehand by `tools/names/` (names from OpenStreetMap, how much each top stands out, what can be seen): `assets/data/names/<viewpoint>.json`, 7 KB for all six. **Run it again** when a viewpoint, the height tiles or the sight-line rules change; a new viewpoint has no small names until then.
- Which names show depends on the zoom only, so turning does not make them come and go. A game peak always wins the space.
- They are not in `CUR.peaks`: the quiz, its count and the mini map do not know them, and Quiz hides them. They are in `CUR.more`.
- `.pk` now also matches small names; use `.pk:not(.more)` for the game's peaks. Test: `tests/peak-names.test.js`.

## 2026-12-27, owner's agent: a mountain whose top hides behind its own wall gets its name

- Nuptse had no name from Kala Patthar, though its wall is the biggest thing in view: the sight line went to the listed top, which stands 1.3 km behind the crest one sees. Same for Kabru from Tiger Hill. No other peak at the six viewpoints changes.
- `ownRidge` (`src/shared.js`) finds that crest: within 2.5 km of the top, no saddle deeper than 150 m between. `crestIsOf` drops it when another listed top is nearer to it (Annapurna and Fang share a ridge). The worker's `los` answers true, the crest, or null; `buildViewpoint` stores it as `p.crest`.
- **Keep working:** anything that points at a peak on the screen goes through `projectPeak(p)` (`src/pano.js`), not `project(p.az, p.d, p.hs)`.
- The quiz has one question more at those two places, so someone who had finished them has one left.
- Tests: `tests/maths.test.js` (the rule), `tests/peak-tags.test.js` (both names).

## 2026-12-27, owner's agent: `?pano=2` opens smoother and zooms from stored tiles; `?panotest` measures it on a phone

- Asked for after the owner's first try on the iPhone: smoother, but it opened later than today's version. On the laptop it opens sooner, so the cause on the phone is not known yet. `?panotest` (`perf/pano.js`) is there to find it: one tap, five rounds by itself, a report to share. It wraps functions from outside; if `startWorkers`, `buildMesh`, `commitViewpoint`, `GLPano.setMesh` or `Dive.into` change, it must follow.
- Zoom (`src/pano-slide.js`): tiles belong to a zoom. While the lens moves, those on hand are shown larger or smaller (about 0.8 to 1.3 times on an upright phone, about 1.9 in quick zooms with the phone held sideways, more in very quick ones) and sharper ones for where the zoom is heading are drawn one or two strips a frame; at rest the picture is exact again. A screen too large for two sets (1920 x 1080 at 2x) zooms with straight draws, as before. Zoom is therefore no longer in the list in `slideFrame`. Eye height, light and look still are.
- The ground goes to the GPU sector by sector, each in buffers of its own (`P.startMesh`, `P.putPart`, `setSectors`), as soon as a worker has built it. `buildSector` returns 65 columns, the last one being the next sector's first.
- The first tiles are drawn during the reveal, without the reveal in them (`bare` in `src/pano.js`: whatever a tile must not keep goes there), and `finishMesh` waits until the dive is over.
- `Ripple` has no blur with `?pano=2`: it held frames up after every landing, in today's version too.
- Without `?pano=2` and `?panotest` nothing changes.

## 2026-12-27, owner's agent: the window seat is taken out

- Owner: remove the window altogether, "but keep the code in history if i ever want that feature back". Where it is and how to bring it back: "The window seat is gone" in `docs/technical-design.md`.
- Gone: `src/cabin.js`, `src/descent.js`, `assets/landing/`, `tools/window/`, the `glsl-descent-*` shaders, Terra's `setFlight` and `Terra.kit`, `?intro`, the perf kit's two flight steps (so new phone results have two motion steps fewer than old ones), `tests/descent.test.js` and `tests/terra-reveal.test.js`.
- The wordmark on the map is now the page's heading (`h1`), no longer a button. The round button still goes back to the whole range.
- `warmOpen` in `src/landing.js` became `mapUp`; `backToCabin`, `readyFlight` and `mapReady` are gone.

## 2026-12-27, owner's agent: the game opens straight on the map

- Owner, 27 Dec: "why do we even need an opening page. i want the game to directly open on the map view". Every visit, the first one too, now takes the road later visits already took (`openOnMap` in `src/landing.js`). The slow glide, the first visitor's two how-to cards and shared links (`?vp=`, `?trek=`) work as before.
- The `himalaya-skyline-window` note in the browser is no longer read or written.
- A first visitor who grabs the map before it has drawn still gets the how-to cards.
- The how-to cards (`#lp-coach`) sit clear above the route strip, and on a phone above the round button too; the test measures it. If the strip grows, raise `bottom` in `css/landing.css`.
- Test: `tests/opens-on-map.test.js` opens the page as a visitor (`visitor: true`); other tests always skipped the window, so they could not see this.

## 2026-12-27, owner's agent: three more treks, and two that were in the wrong place

- Ranthan Kharak, Phulara Ridge, and Biafo-Hispar with Snow Lake now have a line, camps, months and at least two sources; 174 treks have days. They stay hidden: the owner does not want treks with dashed lines on the shown list, which stays at 69.
- Fixed: the old Ranthan Kharak line ran near Badiyakot, about 30 km too far west, and Phulara Ridge lay north of Sankri instead of south. Copies of the old files (the sandbox) should be replaced.
- New `line` value `approximate` (Phulara Ridge, Biafo-Hispar): more than half has no mapped trail, but the camps fit the published heights within 60 m. Whoever draws lines: dash the `gaps` and say "approximate route". Ranthan Kharak is `partly`, so its ridge is dashed too.
- Fixed in `measure.py`: named points and mapped camps sat one line point too far along, up to 445 m on straight stretches (Hispar La). All lines were measured again, so the route files change for most treks by a few metres. The hidden sketch `snow-lake-out-and-back` now follows the glacier too.
- In `waypoints.txt` a point ending in `~` is one we placed ourselves by height (position `estimated`); the name `-` only steers the line.

## 2026-12-26, owner's agent: the panorama draws once, then slides (`?pano=2`, a test version)

- Without `?pano=2` nothing changes. With it, `src/pano-slide.js` keeps the finished picture in tiles of screen pixels. The panorama maps azimuth to x and height angle to y in a straight line, so turning and tilting only move the picture: a frame lays the tiles out and draws at most a strip. It stays at full sharpness while it moves, and a stop no longer waits for the distances (they arrive a few frames later, `GLPano.idle`).
- Zoom, eye height, light, theme or an `art` switch changes the picture: frames are then drawn straight, as before, and the tiles fill again within a few frames. A new thing that changes the picture must go into the list in `slideFrame` (`src/pano.js`), or old tiles stay up. Outline, camera, last light and the fly-in sweep always draw straight.
- For a painted look: put the brushwork in the last pass (`finishPass`). It is worked out once per pixel, not once per frame. It may read up to 8 pixels around (`PAD`) and must not depend on `gl_FragCoord` of the screen, on time or on the heading, or the tiles won't fit together.
- `buildSector` (`src/mesh.js`) builds the mesh in sectors of 64 columns: heights everywhere, but look and triangles first for the ground in sight from the eye only; `finishMesh` adds the rest after the opening, for flying up. The numbers equal `buildPolarMesh`'s.
- The mesh first lacks the shading of the ground out of sight. `P.mesh.whole` says it is all there; it is part of the tile key, so a picture drawn in the air too early is drawn again.
- Tests: `tests/pano-slide.test.js`; the panorama tests also ran with the switch forced on (list in PR 167). Measured on a laptop only, not on an iPhone yet.

## 2026-12-24, owner's agent: the trek database

- `assets/data/treks-catalog.json` is rebuilt: 258 treks with path difficulty (4 levels, the only filter the owner wants), season, start and end, closures, sources and how far the sources agree. The old fields stay, except `levelRange`, `likelyHarder` and `asOf` (now `checked`), which nothing read.
- `shown` is true for 69 treks: popular or praised by those who walked them, and well documented (`tools/trek/catalog/shortlist.txt`, rules in `docs/treks.md`). The game should show only those and keep the other 189 hidden. The owner chose "about 60" and does not mind if it moves a little; the names are our proposal. Closed treks are shown on purpose: they get a closed stamp.
- New: `assets/data/trek-summits.json`, 17 summits for flags on the map (owner, 25 Dec): 7 walk-up tops of shown treks and 10 climbing peaks, which stay out of the trek list. How the flag and the stamp look is not decided.
- New: `assets/data/trek-lines.json` (all lines, coarse) and `assets/data/trek-routes/<area>.json` (exact lines with heights, and days with sleeping places). Nothing in the game loads them yet. Format and how to rebuild: `docs/treks.md`.
- Lines marked `sketch` must not be shown as real routes; gaps are to be drawn dashed. Show "© OpenStreetMap contributors" wherever a line is drawn.
- `tools/trek/build-catalog.py` is gone; the hand-kept rows are in `tools/trek/catalog/*.txt`. Georgia's Atsunta Pass is out (it is in the Caucasus); 46 treks are new, 36 of them because Indian or Nepali companies sell them. 22 treks still have no source page, and 171 have days so far: `docs/treks.md` says how to add more. Climbs that need gear or a permit (summits) stay out of this list. A height written `4801<` in `nights.txt` puts that camp before the pass; four last camps had landed behind theirs.

## 2026-12-23, owner's agent: shorter docs

- `docs/architecture.md` has the only table of files; the copy in `technical-design.md` is gone.
- What runs only without WebGL2 or without Terra (the strip renderer, the MapLibre map) moved from `technical-design.md` to `docs/fallbacks.md`.
- The November roadmap and this log's entries of 18 and 19 Dec are in `docs/archive/`. `CLAUDE.md` lost its history, not its rules.

## 2026-12-23, owner's agent: always and never rules

- New `.claude/rules/always-never.md`: what should always and never happen, in the owner's terms. Claude Code loads it at the start of every session. `CLAUDE.md` points at it, and the lines it repeated there are gone.
- When the owner changes their mind on one of these, change the line there. Rules about code stay in `docs/engineering-principles.md`, looks in the taste guide (project files, `taste/taste.md`), so nothing is written twice.
- Docs only: no tests ran.

## 2026-12-23, owner's agent: no script in the page itself

- The last three inline scripts of `index.html` (paper or ink while loading, the pinch guard, the `?perf` loader) are now the top of `src/early.js`; no extra download.
- `script-src` no longer allows `'unsafe-inline'`: a `<script>` block or an `onclick="..."` in the page or in `innerHTML` does not run. Styles are as before. Test: `tests/csp-sri.test.js`.

## 2026-12-23, owner's agent: steadier tests

- 4 of 13 full runs were red with nothing wrong in the site. Causes: a download from the terrain host cut off, waits that gave up before a slow machine was done, and races.
- `tests/tile-host.js` now plays the terrain host (and Google's font host) on the test machine: each real tile is downloaded once, with retries, and kept in `tests/.tiles`. The test browser reaches nothing else outside. If you launch a browser yourself, call `await H.serve()` first, then use `H.LAUNCH_ARGS`.
- No wait gives up before 60 s (it costs nothing when a test passes), and "real time has to pass" is no longer a reason for a fixed wait. `tests/no-blind-waits.test.js` checks both limits.
- To find weak spots: `node run-all.js --shard=1/6 --jobs=7` overloads the machine. All tests were run that way once; the seven that broke are fixed.

## 2026-12-23, owner's agent: an automatic code checker

- `tests/lint.test.js` runs ESLint over `src/` in about a second, on every PR. It fails on mistakes (a value never used, a duplicate key, a case that falls through) and on any new function with more than 40 ways through it or a new line over 200 characters. What was too big already is counted at the top of that file; those numbers may only go down. Run `cd tests && npm i` once to get ESLint.
- Unused code removed, among it Terra's empty stand-ins for MapLibre calls nobody made (`setTerrain`, `setFog`, `setPixelRatio`, `removeLayer`, `hasImage`, `removeControl`). `src/skyscape.js` stays: the sound is parked, not dropped.

## 2026-12-23, owner's agent: one downloader for all terrain tiles

- New file `src/tiles.js` (`Tiles.get(z, x, y, 'px' | 'metres' | 'png' | 'keep')`). Never `fetch` a terrain tile anywhere else. Terra's worker and `fetchTilePNG` are gone; both moved in there, with yesterday's time limits.
- Fixed in the panorama: a lost download kept it waiting for ever, a broken answer stayed on the device for good, and each dive asked for 66 of 193 tiles twice (map and panorama had a store each). The panorama's old store (Cache API `hs-tiles-v1`) is deleted, so the first dive after this downloads its ground once more.
- A worker that cannot start or breaks no longer means no ground: the page does its work.
- `perf` report: "Silent and asked again" now counts the panorama's downloads too.
- Test: `tests/tiles-shared.test.js`.

## 2026-12-23, owner's agent: a new README

- Written for a visitor first, with pictures of the live look in `docs/readme/`. It no longer promises rivers (hidden since `RIVERS_ON` went off) or the visibility and contour settings (only with `?lab`).
- If you add a viewpoint, put a trek film on the map, or change the look, update the README and its picture in the same PR.

## 2026-12-23, owner's agent: a tile that goes silent is fetched again

- Owner's iPhone: after a dive 42 of 49 detail tiles never came (12 s, then given up). Terra's worker waited for ever on a silent device store or download, and a waiting tile is never asked for again. Now a store that is silent for 1 s is left alone and reopened once, and a download without a byte starts again after 5, then 12, then 30 s. Six downloads run at a time.
- Which of the two it was on the phone is not known. The phone report now has "Silent and asked again" and "Pauses over 100 ms" (one 253 ms pause in the same run is unexplained).
- Not covered: a browser without workers, and the panorama's own downloads (`fetchTilePNG`), which still have no limit.
- Test: `tests/tiles-stuck.test.js`.

## 2026-12-23, owner's agent: trek films read their heights without a canvas too

- `assets/treks/*/heights-*.webp` became `*.bin`: same heights, 7.6 MB to 7.4 MB for both films. `save_res` in `tools/trek/build.py` writes them, `unpackGrid` in `src/heights.js` reads them (the film page loads that file). `flythrough.html` of both treks was changed by the same edit as the template, not rebuilt. Before and after: `docs/decisions/trek-heights/before-after.jpg`.
- A browser without `DecompressionStream` (Safari before 16.4) now gets a plain message instead of the film.
- Test: `tests/trek-heights.test.js`, with Safari's noise (`tests/noise.js`).

## 2026-12-23, owner's agent: heights are never read through a canvas

- Owner's iPhone, 23 Dec: needles and leopard spots all over the zoomed-in ground. Safari's fingerprinting protection adds noise to every `getImageData`, and our heights were read that way; one step of red is 256 m. Copying the noise into headless Chromium gives the same picture on the old code.
- `src/heights.js` (`pngPixels`, `unpackHeights`) decodes tiles and bundled files itself, for Terra and the panorama. **Never read a height with `getImageData`.** Terra has no ImageBitmap path any more: a tile or mosaic is always bytes (`px`).
- `assets/terrain/*.webp` became `*.bin` (same heights, same size; `tools/pack-terrain.py`). Without `DecompressionStream` the home map is MapLibre.
- A tile that cannot be read is no longer kept in the cache.
- Test: `tests/exact-heights.test.js`. The perf kit's report says whether the phone's canvas reads are noisy.

## 2026-12-23, owner's agent: fine ground near the eye and far away

- Low and tilted, the near slopes and the far peaks were smooth lumps with triangular outlines (owner's screenshots). The level of detail followed the zoom only. Terra now draws up to three extra detail patches along the view: one or two finer ones for the ground below the eye, and z10 and z8 toward the horizon. `_extraLevels`, `_extraC`, `_stepExtra`, `_patches` in `src/terra.js`; "Extra detail patches" in `docs/technical-design.md`.
- `_patches()` is the list of what is drawn, coarse to fine. Looking down from high up it is one patch, as before. `_det`, `_mixLvl` and `_detailMix` still describe that main patch only.
- A flight asks for its landing's far ground at the start (`_prefetch`, levels in `Terra.FAR_LEVELS`), after the near ground. A dive to Everest loads 49 tiles, 3.5 MB (25 tiles, 1.5 MB before this change).
- `drawnHeightAt` knows all patches. Test: `tests/terra-near-ground.test.js`.

## 2026-12-23, owner's agent: the treks have their own file (`src/treks.js`)

- `Treks` (list, trails, flight into the film) moved out of `landing.js` as it was. The postcard stays in `landing.js` and is handed over once: `Treks.start({ open, close, dismiss })`. A new trek is one entry in `TREKS` at the top of `treks.js`.
- `fmtM` (metres as text) moved to `src/util.js`, both files use it. Nothing looks or behaves differently.

## 2026-12-23, owner's agent: the flow-line code is gone

- No look has drawn the silver flow lines since the moonlit dark look (PR 151, live since 23 Dec, iPhone run passed), so their code is removed: `src/flow.js`, `Flow`, `FlowStore`, the line shaders, the second render target, the `flow` and `flowGlow` tokens, `lines:` in `tests/harness.js` and three tests. Nothing on screen changes; the reference images are untouched.
- The lines were kept on each visitor's device in a database of their own (`hs-v3`); `src/pano.js` deletes it.
- `tests/gl-terrain.test.js` took over the check that a revisit without network still draws the terrain.

## 2026-12-22, owner's agent: the dark look is moonlit snow and stone

- Owner picked "A Moonlit, no lines" for the panorama and Moonlit for the map. One shader draws both: `glsl-snowstone-lib` in `src/shaders.js`. Colours: `noir.snowStone` in `design/tokens.json`. Light is unchanged. How it works: "Snow and stone" in `docs/technical-design.md`.
- The dark ground is a program of its own (`#ifdef ROCK` in the three ground shaders): put dark-only code there, so a light start never waits for it. The other theme's programs are built only at a theme switch (no background build: it probably caused pauses on the iPhone); the last picture stays up meanwhile.
- The slow sunset (`GLPano.setDusk`) lays the night ground over the day ground, as see-through as night is far: two shaders can't be blended by numbers alone.
- Each mesh remembers the light its shadows were baked for. After a light / dark switch `relight()` (`src/pano.js`) bakes the other one in the background and fades it in; do not bake with the current theme anywhere else.
- Removed: Terra's dark close-up looks (`&dclose=`). Fixed in both themes: thin double lines along the edges of the close-up height tiles.
- Software frame time against main (800 x 500): panorama 560 to 150 ms, dark map 111 to 201 (whole range), 195 to 235, 166 to 209 ms. The dark map costs more to draw; the owner's `?perf` run decides whether that is fine.
- Tests: `tests/snow-stone.test.js`, `tests/tile-edges.test.js`; dark reference images re-taken.

## 2026-12-22, owner's agent: ink settles round a peak

- When the mouse passes over a peak (or a finger rests on one, or a place is picked) the contour lines round it darken outwards like wet ink, then dry in about 7 s. Owner: "it should happen even if i hover over it". It shows no name, so it gives the quiz nothing. Dark has no contour lines, so nothing shows there.
- **No bulge:** the ground also swelled a little at first, at the owner's wish; on seeing it, "the bulge looks very bad, remove the bulge just keep the ink flow animation".
- `Terra.inkAt([lon, lat], { px })` keeps up to four wet places (`_inks`), sent as `uInkN` and `uInk`; with none the picture is the same to the pixel. The map draws until the last one is dry, then sleeps. Which peak the pointer is on: the block after `GameHooks.selectVp` in `src/landing.js` (at most one new start every 350 ms, none while dragging or flying).
- Off with reduced motion, on the MapLibre fallback, and in tests unless the address has `?ink`. Test: `tests/terra-ink.test.js`.

## 2026-12-22, owner's agent: prayer flags on won postcards (`src/flags.js`)

- Owner, 22 Dec: a string of flags over the photo, only on cards whose summit badge is won; the rest stay plain. Not on map pins (200 places are planned).
- `Flags.show(on)` is called from `trekCardMode()` for every card. One small canvas, 30 frames a second at most, only while a won card is open. Still with reduced motion, and in tests unless the address has `?flags`. Test: `tests/flags.test.js`.

## 2026-12-22, owner's agent: last light, the slow switch to dark (`src/last-light.js`)

- In the panorama, the button that switches to dark now plays a sunset of about 20 s (owner: "keep it the slow slow fade that was calming"; a 4 s version felt too quick). A soft band of warm light rises from the bottom of the picture, the colour behind it drains to grey, and night settles in. A second press goes straight to night.
- **The band goes by the angle above the horizon, not by the height of the ground.** The first version lit the ground above a height; its edge followed the terrain mesh and the owner found it "very jagged and squareish". They asked for a start "at the bottom" that dissolves "slowly into a grey".
- `GLPano.setDusk({ night, light, grey, level, band })` blends the look on screen with the dark one and places the band (`dusk()` in `glsl-dusk-lib`, shared by the terrain and sky shaders). `level` and `band` are radians, set from the shape of the screen. `setDusk(null)` is off, and then nothing changes.
- **`PREFS.theme` stays light for the first 11 s**, then `setAppTheme('dark')` runs and the controls change over. Any other `setAppTheme`, leaving the panorama, or a lost graphics context ends it at once.
- Off with reduced motion, without WebGL2, on the map, and in tests unless the address has `?dusk`. Test: `tests/last-light.test.js`.

## 2026-12-22, owner's agent: calm movements (`src/calm.js`)
- Shooting stars (owner, 22 Dec: "yup looks good"): one short streak every 3 to 6 minutes in the dark panorama, the first a minute or two after arriving. Place, slant, length and brightness are random each time; never across a peak (`shoot()` in `src/calm.js`).

- **What the owner asked for:** tiny, quiet movements ("little subtle changes go a long way"), with speed first. In: stars that breathe and a rare far plane (dark panorama), a compass needle that trembles, the postcard's corner lifting in a draught (light), butter lamp light on the postcard (dark, CSS only in `css/landing.css`). Built and dropped on the owner's word (23 Dec): a rope party's headlamps on the near crest.
- **How it stays cheap:** `Calm.frame(t)` runs inside `tick`, draws one small 2D canvas (`#calm`) 15 times a second while the view is still (30 while the plane crosses), and never asks the terrain to redraw. The worker surveys the horizon once per viewpoint (`calmSurvey` in `mesh.js`), so no light sits on a mountain.
- **Off** with reduced motion, and in tests unless the address has `?calm`, so reference pictures do not change. Test: `tests/calm.test.js`.
- **After the owner's first try (22 Dec):** stars are pin-points over the whole sky (the panorama is a flat strip, so a tall phone sees past "straight up"), about as many at any zoom, and come out one after another; the lamp light is half as strong; the paper corner is a third of the card wide on every screen.
- The paper corner swaps a triangle of the card for strips in `#lp-curl` that show a copy of the rows under it (`mirror()`). A press on the paper goes to the button it shows. If you change the postcard's bottom rows, run the test.

## 2026-12-22, owner's agent: a soft ground first, then the sharp one

- The map opens on `overview-z7-soft.webp` (704x384, 214 KB) and blends to `overview-z7-half.webp` (1.1 MB) over half a second. Rebuild it with `node tools/make-mosaic.js soft`, then `tools/pack-terrain.py`.
- **Terra now has two states:** `ready` = there is ground, maybe the soft one; `sharp` = the real one is on screen. **A test that looks at the map's picture or heights must wait for `__terra.sharp`.**
- `src/early.js` asks only for the soft picture. The sharp one is asked for when Terra starts and the surround after that, so they don't slow the code down.
- If only the sharp picture fails, the soft ground stays and it is asked for again without a message.
- Also fixed: after a lost WebGL context Terra reused a texture of the old one (`hTexF`), so the slopes were shaded from nothing. Test for all of it: `tests/soft-ground.test.js`.

## 2026-12-22, owner's agent: two tests no longer depend on the machine's speed

- Main's full run on 366c8f7 was red for two tests, not for the site. `terra-camera` lost a race against the map's own swap to the finer picture (now `&nofullmos`); `terra-closeup-contrast` painted every step of the detail fade and ran out of its 40 s (now unpainted until the picture it checks).
- The full run now takes 17 minutes instead of 45, 4,480 s of tests instead of 6,052.

## 2026-12-22, owner's agent: the cabin and the dive have their own files

- `Cabin` (the window and clouds) moved from `landing.js` to `src/cabin.js`, the dive to `src/dive.js` (`Dive.into(v, main)`, `Dive.stats`). In `landing.js`, `diveInto(v)` closes the postcard and calls it. Nothing looks or moves differently.
- Treks stay in `landing.js` for now, open branches change them.

## 2026-12-22, owner's agent: game.js split, sound out of landing.js

- Moved as they were, nothing rewritten: the camera stencil to `src/camera-stencil.js`, the home map (markers, labels, `initMap`, the MapLibre fallback, starting the map) to `src/home-map.js`, `window.__game` to `src/test-hooks.js`, `Sound` to `src/sound.js`. `game.js` keeps the quiz, loading a viewpoint, `GameHooks` and `tick`.
- **Bug fixed by the move:** `Sound` was hidden inside `landing.js`, so the click sound of the quiz, layers and map-reset buttons failed in silence (`tests/sound-button.test.js`).
- `tests/cross-writes.test.js` now also fails on a name that no script declares, such as a leftover `diving` after a merge.

## 2026-12-22, owner's agent: no file changes another file's state any more

- `landing.js` no longer sets `selected` or `Warm.diving`: call `markSelected(v)` / `setDiving(on)` (`game.js`), and `dismissCard()` to close a postcard. Its private copy `diving` is gone, read `Warm.diving`.
- **If your branch still uses `diving` in `landing.js`, change it to `Warm.diving` when you merge main**: git will not warn you.
- `tests/cross-writes.test.js` now allows none.

## 2026-12-22, owner's agent: a still map redraws, and faster, calmer tests

- **Terra:** setting `_needDraw` now also wakes the sleeping frame loop. Before, switching the theme or a layer on a map at rest kept the old picture until the next touch (`tests/terra-still-redraw.test.js`).
- **Test output is one line a test**, plus the failed checks; the rest is in `tests/out/logs/`. `npm run changed` (in `tests/`) runs what your pull request would run. A PR that touches `src/terra.js`, `src/pano.js` and a few other files also runs one short test of that file (`RELATED` in `tests/pick-tests.js`).
- **Drawing switch:** a test that only reads state can turn 3D drawing off (`H.drawing(page, false)`, `tests/harness.js`): a software-drawn frame takes seconds on GitHub. Switch it back on before reading pixels or depth.
- **No fixed sleeps:** `page.waitForTimeout` is not allowed in tests (`tests/no-blind-waits.test.js`). Use `H.panoDrawn`, `H.terraDrawn`, `H.homeSettled`, `H.frames`, or `H.hold(page, ms, why)` when there is nothing to wait for.
- **Terra:** the map comes to rest near the ground. Before, zoomed in close, the camera's springs and the ground pushed against each other for ever, so the frame loop never slept (battery). The pitch spring now aims at the tilt the ground asks for (`_tilt`). Same test.

## 2026-12-22, owner's agent: the window and the map are one flight (waits for the owner's iPhone test)

- The cabin window shows our own painting of Everest instead of the photo (photo and credit are gone), and one camera flies from it to the whole range and back: `src/descent.js`, pictures from `tools/window/bake.py`. How it works: "The window and the flight" in `docs/technical-design.md`.
- The visitor's scroll drives the flight both ways, and it stays where they stop. The name on the map leads back to the landing (a window icon beside it was tried and turned down).
- The window plays on a visitor's first visit only; later visits open on the map. `?intro` shows it again.
- The clouds stay as the fallback (MapLibre, reduced motion, pictures that will not download).
- The phone kit's run ends with "Window to map" and "Map to window". Test: `tests/descent.test.js` (replaces `window-photo.test.js`).
- The speed branch (PR 132) is merged in. This does not go live before the owner has tried it on the iPhone and said "merge".

## 2026-12-22, owner's agent: the ground downloads first

- `src/early.js` is the page's first script: it asks for the terrain picture before the style sheets and the other code. `_loadMosaic` takes it over with `takeEarlyGround()`; retries ask again. Test: `tests/early-ground.test.js`.
- **The ground can now be on screen before `landing.js` has run.** Terra's `style.load` comes with the ground, but its `load` waits until every script has run, so `load` still means "the whole app is there".
- If you rename or move the terrain picture, change `GROUND_URL` there.
- The `?perf` report now also says when the picture finished downloading, apart from when it was on screen.

## 2026-12-22, owner's agent: the font picker (Aa button) is gone

- Owner, 22 Dec: it was only there for him to choose. Titles are Forum for everyone; the values of the old default ("Royal") now sit in `:root` in `css/landing.css`. A choice saved earlier (`himalaya-skyline-font`) is ignored.
- Removed: `setFont`, `#lp-fonts`, `html[data-font]`, and the six font files only the picker used (Alfa Slab One, Big Shoulders Display, Bowlby One, Cinzel Decorative, Fraunces x 2). `.lp-pop` / `togglePop` stay: the Treks list uses them.
- Test: `tests/fonts.test.js`.

## 2026-12-22, owner's agent: a "PR notes" check on every pull request

- **Every code PR now needs a line in its description:** `Reviewed: <commit> by <who>. <what they found>`, from a fresh session that did not write the code. Over 400 changed lines it also needs `Large because: <reason>`; while the last full test run on `main` is red, `Main red: <what this PR does about it>`. Docs-only PRs need nothing. Editing the description re-runs the check in seconds.
- PRs already open meet it on their next push or edit. It does not block the merge button (owner's choice); never merge red all the same.
- **Put the HANDOFF entry in the same PR** as the change, not in a second one.
- Code: `tests/pr-notes.js`, `.github/workflows/pr-notes.yml`, form in `.github/pull_request_template.md`, test `tests/pr-notes.test.js` (quick set).

## 2026-12-22, owner's agent: each piece of panorama state has one owner (PRs 122-130)

- **Read freely, change through the owner.** The table is in `docs/architecture.md` ("How files talk to each other"). Instead of `needDraw = true` call `requestDraw()`; instead of setting `view`, `fovTarget` or `eyeOff` use `PanoCam`; settings go through `setPrefs()`, the panorama's look through `GLPano.setArt()` and friends, the reveal through `beginReveal()` / `sweepReveal()` / `endReveal()`.
- **`tests/cross-writes.test.js`** (no browser, quick set) fails when a file changes another file's state: 176 places before, 8 now. The 8 are `selected` and `Warm`, set by `landing.js`; they wait for the owner's storyboard pick ("Unify the whole site's look"). Never raise a number in it.
- River code (still switched off) lives in `src/rivers.js`. The camera view now also opens where no listed peak is in reach (`tests/no-peaks.test.js`).
- Red full suite explained: `treks.test.js` measured two buttons while the postcard was still tilting in (fixed, PR 122).

## 2026-12-22, owner's agent: speed trims (the look stays the same)

- Owner, 22 Dec: speed first, "butter smooth". `tests/speed.test.js` guards all four trims with counts, not timings.
- **Pictures:** the window photo and the terrain heights are WebP (3.4 MB to 2.4 MB on the first open). The heights are lossless, checked byte for byte. After `make-mosaic.js`, run `tools/pack-terrain.py`.
- **Late code:** the panorama's shader programs build after the map shows (`GLPano.prepare()`, called by `lateStart` in `game.js`), and `src/exploded.js` loads then too (`loadExploded()`). `flyGL` is now a function: `flyGL()` makes the old renderer's surface at its first use.
- **First dive:** `prepare()` draws every panorama program once at 4 x 4 px, one per 100 ms and only while nobody scrolls or drags, and Terra's `_warmDetail` now draws the real frame with the close-up patch at 2 % (its old 1 x 1 draw had no camera, so nothing was shaded).
- **Terrain picture retry:** one failed download used to leave the home map as empty sky for good (owner's iPhone, 22 Dec). `_loadMosaic` now asks again until it arrives (`fetchWhole`: error pages count as failures, 10 s of silence too), Terra emits `groundwait` / `ground`, and `?perf` gives no score without ground. Test: `tests/terra-ground-retry.test.js`.
- **No `backdrop-filter`** in any rule, the compass ruler included. Use a translucent fill.
- For the window-to-map work: `src/landing.js` changed only in the photo's file name; `src/terra.js` in the picture names, `_warmDetail` and the picture retry.

## 2026-12-22, owner's agent: maths tests, fewer fixed waits, share tool (PRs 118-120)

- **`tests/maths.test.js`** runs `util.js` and `shared.js` in a Node `vm`, no browser (quick set). **`tests/share-data.test.js`**: `tools/share/data.js` reads `src/topo-data.js` and `src/landing.js` again (it was broken since PR 66).
- **Waiting in tests:** use `H.homeSettled(page)` after `goHome()` and `H.terraIdle(page)` after a Terra move instead of `waitForTimeout`. About 95 fixed sleeps remain; replace them when you touch a test, with a real signal.
- Stale branch `claude/split-terra` cannot be deleted from here (remote deletes are refused); it is harmless.

## 2026-12-22, owner's agent: accessibility check (PR 116)

- **`tests/a11y.test.js` runs axe-core** (WCAG 2.2 AA + best practice) on the home map, panorama and exploded view, phone and desktop. It runs in the full suite after merge, not the quick PR lane. Keep it at zero violations: give new buttons a name, keep a visible label inside the accessible name, and use `<p class="pop-title">` (not a heading) for popup titles.
- **Left out on purpose:** colour contrast (the "Unify the whole site's look" thread decides colours) and `.vp-marker.tucked` pins (dots under a higher-ranked pin, PR 99).

---

Older entries: [18 and 19 Dec](archive/handoff-2026-12-18-to-19.md), [17 Dec and before](archive/handoff-until-2026-12-17.md).
