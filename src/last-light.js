// Last light (owner, 22 Dec 2026: "keep it the slow slow fade that was calming"; 23 Dec: "start at the bottom and merge and
// dissolve slowly into a grey"): switch the panorama from a light look to dark and a soft band of warm light rises from the
// bottom of the picture, over the mountains and out into the sky. Behind it the colour drains to grey, and the grey settles
// into the night palette. About 20 seconds; pressing the button again goes straight to night.
//   The band is a few numbers in the terrain and sky shaders, and the palette is a blend of two that exist already
//   (GLPano.setDusk in pano.js), so nothing is loaded and nothing is built. It draws 20 frames a second.
//   The buttons and names stay light until the picture is about half dark, then change over (setAppTheme) while they fade.
// Only in the panorama, with WebGL. Off with "reduce motion", in the outline and camera views, and in tests unless the address has ?dusk.
const LastLight = (() => {
  const OFF = reduced || (TEST_HOOKS && !/[?&]dusk(=|&|$)/.test(location.search));
  const DUR = 20, FLIP = 11, playEl = $('play');
  const ss = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  // t seconds in: how much night, how strong the light and the grey behind it (all 0..1), and where the band is (radians above the horizon)
  const at = (t) => ({ night: ss(4, 19.6, t), light: ss(0, 4, t) * (1 - ss(9.5, 17, t)), grey: ss(0.5, 6, t) * (1 - ss(12, 19.8, t)), level: -0.5 + 0.88 * ss(-3, 19, t) });
  let run = null, lastDraw = 0, turning = false;

  // true if it took over the switch to dark
  function start() {
    if (OFF || !CUR || !GLPano.ok || !GLPano.ready || GLPano.style === 'outline' || intro || flying || Cam.on || PREFS.theme === 'dark' || playEl.classList.contains('fade') || (typeof Exploded !== 'undefined' && Exploded.isOpen())) return false;
    run = { t0: performance.now(), cur: CUR, flipped: false };
    GLPano.setDusk(at(0)); lastDraw = 0; playEl.classList.add('dusk'); requestDraw();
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
    GLPano.setDusk(at(t)); requestDraw();
  }
  GameHooks.goHome.push(end);
  return { start, end, stop, frame, at, on: () => !!run, night: () => (run ? at((performance.now() - run.t0) / 1000).night : PREFS.theme === 'dark' ? 1 : 0), flipping: () => turning, test: { seek: (t) => { if (run) run.t0 = performance.now() - t * 1000; lastDraw = 0; } } };
})();
