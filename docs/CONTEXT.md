# Project context

This file records how Himalaya Skyline came about, so anyone (including a future Claude session) can pick it up without the original chat. It was written on 14 November 2026 at the end of the first working session.

## Who and why

- Utkarsh is building a browser-based Indian geography game suite. The first game is a Travle-style district chain game (UP Travle: UP, Punjab and J&K), hosted at `utkarshacad/up-travle`.
- He wanted a new game "related to mountains" to get **a good geographical sense of all the mountains and treks in India**. The goal is to learn the detailed geography of the region through the whole exercise, not just to trivia-test it.
- A personal hook: he is looking at the **Pangarchulla** trek for **December 2026**, his first trek, so Pangarchulla is one of the viewpoints.

## How we work

- He wants to be **asked clarifying questions** on skill-based tasks, so he can make the decisions where he has an information gap. He also sometimes says "take control" and lets Claude decide.
- He reacts to drafts and gives precise feedback.
- He likes visuals (diagrams, charts) in the chat.

## Decisions, in order

### Round 1: scope and direction

Claude pitched five concepts:
1. **Ridge Route**: Travle for mountains, chaining valleys through passes.
2. **Trek-dle**: a daily mystery trek with attribute feedback.
3. **Peak Pinpoint**: Globle-style click-on-map.
4. **Range Sorter**: sort peaks into ranges.
5. **Higher or Lower**: a streak game.

His answers:
- **Scope: the Himalaya only** for now.
- **Content focus:** undecided. He wants to learn the region's detailed geography.
- **Game modes:** make a **combination** and see which he likes best.
- **Map (most important):** it should be **somewhat 3D**, like how Google Earth shows terrain, but using stylised rendering instead of satellite photos to keep it light. It has to be **pretty and fun**.
- **Format: unlimited play**, not a daily puzzle.

### Round 2: first prototype (`prototypes/terrain-3d-prototype.html`)

- This was MapLibre 3D terrain with an elevation colour ramp, hillshade, sky and fog, about 30 markers, an Explore mode, a tour, and a Pinpoint teaser.
- First run: a black screen with `maplibregl is not defined` because the CDN was blocked in a preview pane. Fixed with a multi-CDN loader and a clear error card.
- **Verdict:** he **didn't like the look**, and **the top-left panel was always in the way**. He asked what the prototype was even trying to achieve. It was a tech test of 3D terrain, not a game yet.

### Round 3: research

He asked Claude to research how alpine courses teach mountains and how people remember the ranges, and to find out everything about the Himalayan ranges. Findings are in `research-himalaya.md` and `research-learning-and-peakfinder.md`.

### Round 4: what he loved

From the research and suggestions, he picked:
- **PeakFinder's whole look, feel and UI/UX.** "Absolutely brilliant and spot on", but it isn't gamified.
- **PeakFinder's 2D peak maps**, which can be gamified with a **Name the Skyline** mechanic.
- **PeakFinder's 3D fly-above view.**
- **The Himalaya as a memorable grid**: river-cut sections × mountain belts.
- **Rivers** as the thing this game adds over PeakFinder.
- He asked how PeakFinder is made and on which platform. See the research doc.

### Round 5: build decisions

- **Build our own renderer.** Don't embed PeakFinder's engine. The licence couldn't be confirmed, we'd depend on their servers, and we need control over hidden labels and rivers.
- **Viewpoints:** the four famous ones (one per section idea: Gulmarg, Kausani, Kala Patthar, Tiger Hill) **plus Pangarchulla** and the peaks around it.
- **Rivers both** on the 2D map and **glinting in the valleys** of the panorama. "The game should be pretty."
- **Theme: keep PeakFinder's exact theme** (dark night-blue sky, white ridgelines, slanted white labels, orange highlight). He'll change things afterwards.
- He asked whether Claude Code is used to build it. Yes: the game was written and tested in a Claude Code session.

### Round 6: v1 delivered (`index.html`)

- Home: map, Himalaya grid, viewpoint cards, a 3D fly-in.
- Play: the panorama renderer, quiz markers, autocomplete guessing, hints, scoring, fact cards, mini-map, compass, traced rivers with glints.
- Tested on real terrain in his browser (see `technical-design.md`).
- He then asked to push the project to its own GitHub repo with all the context. That's this repo.

### Round 7: the PeakFinder look, renderer v2 (14 November 2026)

- He shared PeakFinder screenshots (dark theme, target-circle telescope, sliders, marks) and later a **light theme** screenshot. He wants **both themes** in the game.
- What he called essential:
  - the **view of the mountains** as a line drawing;
  - a **visibility slider** that controls how many ranges show;
  - **butter-smooth, lag-free** panning;
  - **cinematic camera** movement;
  - **flags and favourites** on peaks;
  - free exploration where **terrain height and water come first and little else is loaded**;
  - the **fly-up** feature, "really important to the feel".
- Exploration scope: **A first** (curated viewpoints explored deeply), **built so B can follow** (stand anywhere on the map).
- **"The entire look of the game is what is most essential right now."** He approved all the critique fixes and said "I trust you".
- Research and critique: `research-peakfinder-look-and-tech.md`. v1's real-terrain render showed a flat dark foreground wedge, few ridge layers, a blue fill instead of grey line-art, and laggy panning.
- Built (renderer v2):
  - the 360° renders once into strips across a worker pool, so panning slides images at 60 fps;
  - crest-line detection and z12 near terrain;
  - optional height contours;
  - dark and light themes, with the home map themed too;
  - visibility slider and fly-up film;
  - telescope with info bar, marks, PeakFinder-style labels, and round-button chrome;
  - the mini-map moved behind the compass rose.
- Animation taste, as far as known: cinematic and smooth (eased camera, momentum, fly-in and fly-up). Terrain Travle's playful layer (sparks, mascot) has **not** been brought into Skyline; ask before adding it.

### Round 8: feedback on renderer v2 (14 November 2026)

He asked for:
1. smoother rivers;
2. a fly-in that merges into the panorama instead of feeling like a separate game mode (he chose **both** eye-level landing and ranges sweeping in);
3. and 8. **pink accents like PeakFinder** everywhere instead of yellow;
4. overlap fixes (waiting on his screenshot);
5. a fly-up that isn't laggy;
6. the compass to snap to true north, a separate mini-map button, and a **greyscale** mini-map;
7. a light theme with stronger contrast;
9. more visible and denser contours, plus a shaded look.

All but 4 were done in v2.1 (see `technical-design.md`).

### Round 9: feedback on v2.1 (14 November 2026)

He sent screenshots. What he asked for, and what was done in v2.2:
1. **Light-theme contours missing on far peaks:** the contour interval is now adaptive.
2. **The sliders panel looked tacky, with buttons too big:** it's now a small frosted card with text chips, a thin slider, and a sun/moon theme switch at the bottom.
3. **Dark theme had too many contours; wanted PeakFinder's clean shaded mountains:** contours are sparser and fainter, shading is smoother, and ridge lines are finer.
4. **The Himalaya grid looked tacky:** it's now a hairline schematic with the boundary rivers along the bottom.
5. **The settings panel covered the fly-up control:** the panel opens beside its button and the fly-up control hides while it's open.
6. **Viewpoints as small line-art mountains instead of pink dots:** done on both the map and the grid.
7. **The screen blurred between fly-up steps:** film frames are now full resolution.
8. **Rivers didn't blend in:** they now have a halo, a thinner core, distance fade and quieter sparkles.

He said "I will be away"; the work was pushed for him to check on his phone.

### Round 10: feedback on v2.2 (15 November 2026)

He likes the Pangarchulla views, the fly-ins and the shading. He wants the mountains even sharper, closer to the PeakFinder app, and still smooth; he'll send PeakFinder video frames later. He asked whether this should be an app instead of an HTML page.

Done in v2.3:
1. **River names hard to read:** they're now pills (dark or light background).
2. **Jagged straight lines in the mini-map:** a bug, river vertices read at the wrong offset.
3. and 4. **Home-map markers and rivers lost on the white snow of the high Himalaya:** snow is now a cool grey, never white. Markers sit on dark round badges, and rivers have a casing line.
5. **Himalaya grid as a slide-in popup:** it's now a drawer with a slim edge tab. It slides in about 0.9 s after load and can be tucked away.

Also: sharper terrain, with z12 out to 7 km, z11 to 20 km and z10 to 72 km, and a render scale of up to 2× on retina screens.

### Round 11: PeakFinder video frames (15 November 2026)

He sent three frames from the PeakFinder app: an even darker look, with ridges and spurs glowing and no contours. He also said fly-up still lagged and asked what WebGL is. v2.4 adds the curvature glow, the darker palette, per-theme contours (off in dark), and a WebGL depth-warp fly-up. GitHub Pages was still off; he was given the githack link and the steps to turn Pages on.

### Round 12: v3 design and Stage 1 (15 November 2026)

- He asked for the panorama to be "a beautiful art piece": modern, high-tech, PeakFinder at heart, smooth with no lag or blur. Style boards led to the approved targets in `docs/art/`: dark **Summit Noir** (flow lines on the summits) and light **Ink & Mist** (warm paper). He chose a **copper** accent (#b8734a) over pink, glacier blue and sage, and Cormorant Garamond + IBM Plex Mono for type.
- He chose approach 1: a full **WebGL2 renderer** (spec `docs/superpowers/specs/2026-11-15-webgl-renderer-v3-design.md`), delivered in three stages: GPU core, art, look and feel.
- **Stage 1 shipped:** the panorama is a polar mesh on the GPU; pan, zoom, visibility and eye height are live uniforms; Summit Noir terrain tone and outlines; tiles cached on the device; a drag track to fly (0–5,000 m, no steps); the fly-in sweep on the GPU; context-loss recovery; v2.4 as the fallback. Flow lines, snow, the full Ink & Mist theme, copper and the new labels come in Stages 2 and 3.

## Things he has rejected or disliked

- The first prototype's look: MapLibre colour ramp, editorial panel.
- **Any always-visible panel that covers the map.** Keep the chrome thin and out of the way. (v1's permanent mini-map broke this; v2 hides it behind the compass rose.)
- **Lag.** Panning or loading that stutters, as in Google Earth.
- Yellow or orange accents, and (since the v3 style boards) pink. The accent is **copper `#b8734a`**, chosen by the owner over glacier blue, sage and no accent.
- A pale, washed-out light theme. Since v3 the light theme is warm paper "Ink & Mist" (`#f6f3ec`), not white.
- Rivers with sharp, jagged edges, or rivers that sit on top of the terrain instead of in it.
- Big chunky controls ("tacky"). Prefer small, minimal, frosted UI with text chips.
- Dense or jagged contour lines in the dark theme.
- Blur during camera moves.
- From his other project (UP Travle), the topographic survey map aesthetic. It was rejected there, so avoid it here too.

## Landing page (December 2026)

He loved Expedia's Route 66 page and asked for the same opening, pacing, loader and pop-up stops, with original Himalayan art. His answers to the questions:
- Title screen like theirs, both buttons kept, with copy on the grandness and significance of the Himalaya. **Pages in pastels and lighter shades.**
- Loader: **yes** to a contour map of the range drawing itself with a counter climbing to 8,848 m. (Contours were rejected as a map style in UP Travle; he approved them here for the loader.)
- Route points: **the 5 viewpoints first**; more later.
- Postcards: **real photos with an ink-wash filter.**
- Summit badges (0/5) like their key chains: yes.
- Fonts: our pair (Big Shoulders Display + Fraunces), with **a switch** to a chunky retro face because he likes Expedia's lettering too. *(Superseded: titles are Forum since 11 Dec, and the switch was removed on 22 Dec.)*
- Sound **on by default**, with Himalayan chimes, grand "Lord of the Rings"-mood chimes (original, not the film's music) and a soothing flute from far away.

## Outline look and camera stencil (December 2026)

- He asked for a PeakFinder-style 2D outline of the ranges, and for overlaying it on the phone camera like gridlines, so a climber can line it up with the real peaks and identify them.
- Outline look: he liked the **copper skyline** ("looks great, keep it") and wanted it **clean** (no hatching on close slopes). He flagged the skyline not tracing the mountains in places (fixed: far fade, doubled grey lines, hard edges) and misplaced name tags (fixed by PR 5).
- Camera stencil tested on his phone (11 Dec): "it works". He asked for the range in focus: foothill lines much lighter, and over the camera no white lines, only the copper main ridgelines. Also faster code.
- Camera stencil, first version: GPS anywhere in the Himalaya with the peaks already listed (a full OSM peak list later), compass + tilt sensor, drag to line up, pinch for the lens, lock, shutter with names burned in.

## Corrections made along the way

- Tiger Hill is **west of the Teesta**, so in Burrard's scheme it sits in the **Nepal Himalaya** section, not the Assam Himalaya. An early mock-up had it wrong.
- Kausani, Gulmarg and Kala Patthar coordinates needed snapping to the real ridge or summit. The values were checked on real terrain (see the technical doc).

## Still undecided

The ideas of November (game modes, content, design questions) are kept in `archive/roadmap-2026-11-14.md`. Newer plans live with the owner, not in this repo.

## Landing: the night cabin (11 December 2026)

**27 December 2026: no opening page.** Owner: "why do we even need an opening page. i want the game to directly open on the map view". The same day the owner had the window seat below taken out altogether, with the code kept in the history (`docs/technical-design.md`).

The painted title and the contour loader were replaced, at his request, by a dark, grainy aeroplane-window view: a big, tall aircraft window in a near-black cabin with only a small view of the range, drifting like a moving flight (his references: window photos and commuting.to). No "begin" button ("there is nothing to begin"); you scroll down, the window pushes in, clouds close and part onto the peak map. Title Forum, line "Where heaven rests its weight" in Pinyon Script (11 Dec; replaced "The eternal divine"), clock in JetBrains Mono. The window photos in `assets/landing/` come from his own uploads (small, about 480 px); swap in full-size originals or credited Commons photos when available.
