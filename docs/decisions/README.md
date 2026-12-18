# Decision log

One row per look or engineering choice made while finishing the friend's work (from 18 Dec 2026), with how to switch back.
Owner picks are marked as such; the rest were decided by the owner's agent under `docs/terra-final-handoff.md` §1.1.

| Date | Topic | What we chose | Why | Other options and how to switch | Renders |
|---|---|---|---|---|---|
| 18 Dec | Dive in hand-off look (M4) | **Mist veil** (owner's pick): from 40% of the pull a veil of the panorama's own mist colour (`GL_THEMES.*.mist`) rises over the map, then the ranges sweep in through it. The way back plays it in reverse. | Hides the coarse map near the ground (the old dive showed washed grey or nearly black frames), one continuous shot in both themes. A pixel-exact skyline join is not possible: Terra's ground at eye level is far coarser than the panorama's. | `&dive=grey` (the look until 18 Dec: the map greys itself), `&dive=colour` (no veil), `&dive=dissolve` (fade, no sweep) | `docs/decisions/dive-transition/` |
| 18 Dec | Dormant dive sound | `Skyscape` moved to `src/skyscape.js` and not loaded by the page (kept, not deleted). | The owner's sound work is parked, not dropped; the page no longer parses ~380 unused lines. | Add `<script src="src/skyscape.js">` before `src/landing.js` | none |
| 18 Dec | Dead code | `GL_THEMES.dusk` and `P.inkMist` removed. | Nothing could reach them. | git history | none |
| 18 Dec | Fly control layout | The fly-height control stays between the top-left buttons and the bottom-left column; under 560 px tall it sits beside the column. | It was under the column's buttons and could not be dragged. | none (bug fix) | `docs/screenshots/fly-layout/` |
| 18 Dec | Terra dark close-up look | **Mix** (owner's pick): keeps the Summit Noir near/far tones and adds lit ridges (`GL_THEMES.dark.glow`, `litK .3`) plus the relief boost. `Terra.DARK_CLOSE_LOOK = 'mix'`. | Owner liked today's darker feel (Nanda Devi) but Silver's terrain detail (Everest, Khumbu): wants high-detail, realistic ground. | `&dclose=flat` (the look until 18 Dec), `&dclose=silver` (brighter, lifted tones), `&dclose=plain` | `docs/decisions/dark-closeup/` |
| 18 Dec | Home map engine | **Terra by default** (owner's go, after the dark close-up fix). MapLibre loads only as the fallback. | Terra opens in ~1 s from one bundled picture and is the project's own engine; MapLibre needed a CDN and its tiles. | `?engine=maplibre` | `project files: finish-friend/terra-default/` |
