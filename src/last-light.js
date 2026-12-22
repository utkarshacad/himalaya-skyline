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
  // t seconds in: how much night, how strong the light and the grey behind it (all 0..1), and how far up the band has come
  const at = (t) => ({ night: ss(5, 19.6, t), light: ss(0, 3, t) * (1 - ss(10.5, 18, t)), grey: ss(0.5, 6, t) * (1 - ss(12, 19.8, t)), rise: ss(-2, 19, t) });
  // the band goes from under the bottom edge of the picture (lo) into the sky (TOP), and is on the horizon at HORIZON_T whatever
  // the shape of the screen: a phone held upright sees much further down, so there it is deeper and starts off faster
  const TOP = 0.38, HORIZON_T = 10;
  const step = (t) => { const a = at(t); a.level = run.lo + (TOP - run.lo) * a.rise ** run.pow; a.band = (TOP - run.lo) * 0.165; GLPano.setDusk(a); requestDraw(); };
  let run = null, lastDraw = 0, turning = false;

  // true if it took over the switch to dark
  function start() {
    if (OFF || !CUR || !GLPano.ok || !GLPano.ready || GLPano.style === 'outline' || intro || flying || Cam.on || PREFS.theme === 'dark' || playEl.classList.contains('fade') || (typeof Exploded !== 'undefined' && Exploded.isOpen())) return false;
    const lo = view.pitch - (playEl.clientHeight / 2) * view.hfov / playEl.clientWidth - 0.2;
    run = { t0: performance.now(), cur: CUR, lo, pow: Math.log(Math.max(0.1, -lo / (TOP - lo))) / Math.log(at(HORIZON_T).rise), flipped: false };
    step(0); lastDraw = 0; playEl.classList.add('dusk');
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
    step(t);
  }
  GameHooks.goHome.push(end);
  return { start, end, stop, frame, at, on: () => !!run, night: () => (run ? at((performance.now() - run.t0) / 1000).night : PREFS.theme === 'dark' ? 1 : 0), flipping: () => turning, test: { seek: (t) => { if (run) run.t0 = performance.now() - t * 1000; lastDraw = 0; } } };
})();
