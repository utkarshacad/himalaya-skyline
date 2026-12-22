// Last light (owner, 22 Dec 2026: "keep it the slow slow fade that was calming"): switch the panorama from a light look to
// dark and the sun goes down first. A warm glow comes onto the high ground, climbs it, stays longest on the place's main
// peak, and the night palette settles in underneath. About 20 seconds; pressing the button again goes straight to night.
//   The glow is one height and one strength in the terrain shader, and the palette is a blend of two that exist already
//   (GLPano.setDusk in pano.js), so nothing is loaded and nothing is built. It draws 20 frames a second.
//   The buttons and names stay light until the picture is about half dark, then change over (setAppTheme) while they fade.
// Only in the panorama, with WebGL. Off with "reduce motion", in the outline and camera views, and in tests unless the address has ?dusk.
const LastLight = (() => {
  const OFF = reduced || (TEST_HOOKS && !/[?&]dusk(=|&|$)/.test(location.search));
  const DUR = 20, FLIP = 11, playEl = $('play');
  const ss = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  // t seconds in: how much night, how strong the glow, and how far up the lit line has climbed (all 0..1)
  const at = (t) => ({ night: ss(3.5, 19.5, t), glow: ss(0, 3.5, t) * (1 - ss(17, DUR, t)), climb: 1 - (1 - ss(1.5, 21, t)) ** 1.35 });
  let run = null, lastDraw = 0, turning = false;

  // true if it took over the switch to dark
  function start() {
    if (OFF || !CUR || !GLPano.ok || !GLPano.ready || GLPano.style === 'outline' || intro || flying || Cam.on || PREFS.theme === 'dark' || playEl.classList.contains('fade') || (typeof Exploded !== 'undefined' && Exploded.isOpen())) return false;
    // paced on the place's own main peak, so it keeps the light last (anything taller keeps it as long)
    const seen = CUR.peaks.filter((p) => p.visible), main = seen.find((p) => p.name === CUR.def.main) || seen.sort((a, b) => b.h - a.h)[0];
    const top = main ? main.hs : CUR.eye + 1500;
    run = { t0: performance.now(), cur: CUR, lo: Math.min(top - 1200, Math.max(top - 3800, CUR.eye + 150)), top: top - 60, flipped: false };
    GLPano.setDusk({ night: 0, glow: 0, level: run.lo }); lastDraw = 0; playEl.classList.add('dusk'); requestDraw();
    return true;
  }
  function flip() { if (!run.flipped) { run.flipped = turning = true; try { setAppTheme('dark'); } finally { turning = false; } } }
  // finish at once: the night look is complete and nothing of the dusk is left
  function end() {
    if (!run) return;
    flip(); stop();
  }
  function stop() { if (!run) return; run = null; GLPano.setDusk(null); playEl.classList.remove('dusk'); requestDraw(); }
  // called from the panorama's frame loop (tick in game.js)
  function frame(now) {
    if (!run) return;
    const t = (performance.now() - run.t0) / 1000;
    if (t >= DUR || CUR !== run.cur || !GLPano.ready || GLPano.style === 'outline' || flying || Cam.on || playEl.classList.contains('fade') || (typeof Exploded !== 'undefined' && Exploded.isOpen())) return end();
    if (now - lastDraw < 48) return;                         // a fade this slow looks the same at 20 a second (a drag still draws every frame)
    lastDraw = now;
    if (t >= FLIP) flip();
    const a = at(t); GLPano.setDusk({ night: a.night, glow: a.glow, level: run.lo + (run.top - run.lo) * a.climb }); requestDraw();
  }
  GameHooks.goHome.push(end);
  return { start, end, stop, frame, at, on: () => !!run, night: () => (run ? at((performance.now() - run.t0) / 1000).night : PREFS.theme === 'dark' ? 1 : 0), flipping: () => turning, test: { seek: (t) => { if (run) run.t0 = performance.now() - t * 1000; lastDraw = 0; } } };
})();
