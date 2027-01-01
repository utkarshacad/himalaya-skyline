// ---------- the dive: from the map down to a viewpoint's panorama ----------
// Dive.into(v, main) flies there; Dive.stats.last is what the last one took (tests and the phone kit read it).
const Dive = (() => {
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);   // smootherstep: no jolt at either end of the pull
function camNow() { const c = map.getCenter(); return { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() }; }
function camLerp(a, b, t) {
  const c = (b.center.lng !== undefined) ? [b.center.lng, b.center.lat] : b.center;
  let db = ((b.bearing - a.bearing + 540) % 360) - 180;
  return { center: [a.center[0] + (c[0] - a.center[0]) * t, a.center[1] + (c[1] - a.center[1]) * t], zoom: a.zoom + (b.zoom - a.zoom) * t,
    pitch: a.pitch + (b.pitch - a.pitch) * t, bearing: a.bearing + db * t };
}
// Dive in: one unbroken camera move from the map down to the summit, then the panorama sweeps in over the last of it.
// The build was warmed while the postcard was open (warmViewpoint), so there is no loading screen. The move is driven
// frame by frame along one path (u from 0 to 1) with a smooth speed: it starts at once with a gentle turn and lean toward
// the peak, and if the build or the map engine isn't ready yet it eases to a stop at HOLD_U, a calm finished frame, then
// carries on when everything is in. The path's end is the eye-level camera at the viewpoint, first estimated from the
// postcard's own numbers and blended to the exact one when the build is in.
// LOOK: the hand-off look (GLPano.handoff; owner's pick 18 Dec 'mist': a veil of the panorama's mist rises from VEIL_U,
// then the ranges sweep in through it)
// About 5 s from the tap to the view (it was 8 until 27 Dec 2026; owner: "make it short and super smooth")
const DIVE = { DUR: 4400, ACC: 1.5, HOLD_U: .12, PANO_U: .7, SWEEP_U: .8, SWEEP_MS: 1700, BLEND_MS: 900, VEIL_U: [.4, .8], LOOK: GLPano.handoff };
// Hooks for the map engine (Terra). All optional, none needed by MapLibre:
//  map.prepareDive(endCam) -> Promise   the dive holds at its calm opening pose until this resolves (at most 15 s)
//  window events 'hs-dive' with detail { phase: 'start' | 'hold' | 'swoop' | 'land', id, end }
function diveEvent(phase, v, end) { try { window.dispatchEvent(new CustomEvent('hs-dive', { detail: { phase, id: v.id, end: end || null } })); } catch (e) {} }
function eyeCamAt(lon, lat, eye, heading, pitch) {
  return map.calculateCameraOptionsFromCameraLngLatAltRotation([lon, lat], eye, heading * 180 / Math.PI, Math.max(30, Math.min(89, 90 + pitch * 180 / Math.PI)), 0);
}
// the copper route line belongs to the atlas: it thins away as the camera leaves the overview, and is back for the return
let routeK = 1;
function routeFade(k) { if (Math.abs(k - routeK) < .01 && k !== 0 && k !== 1) return; routeK = k; try { if (map && map.getLayer && map.getLayer('lp-route')) map.setPaintProperty('lp-route', 'line-opacity', .85 * k); } catch (e) {} }
function camOf(c) { const ce = c.center.lng !== undefined ? [c.center.lng, c.center.lat] : c.center; return { center: [ce[0], ce[1]], zoom: c.zoom, pitch: c.pitch, bearing: c.bearing }; }
async function into(v, main) {   // main: the viewpoint's main peak, [name, lat, lon, height]
  if (Warm.diving) return; setDiving(true); if (map && map.onePatch) map.onePatch(true);
  const home = $('home'), play = $('play');
  document.body.classList.add('lp-diving');
  markSelected(v); Sound.swell(.7);
  const tTap = performance.now(); diveStats.last = { id: v.id, tap: tTap, warmAtTap: !!(Warm.job && Warm.job.def === v && Warm.job.S) };
  const done = (ok) => { setDiving(false); if (!ok && map && map.onePatch) map.onePatch(false);   // after a landing the map stays hidden: suppressDetail(false) ends it on the way back
    document.body.classList.remove('lp-diving'); diveStats.last.total = performance.now() - tTap; diveStats.last.ok = ok; };
  const build = enterViewpoint(v);                         // finishes the warm build (or starts one) and commits it
  if (!map || !GLPano.ok) {                                // no map or no WebGL2: wait, then the older reveal
    const ok = await build; done(ok); if (ok) return map ? playIntro() : showPlay(); return;
  }
  const az0 = azDist(v.lat, v.lon, main[1], main[2])[0];
  const pitch0 = -0.035, hfov = Math.max(0.7, Math.min(1.75, mapHfov()));
  let endEst = null;
  try { const g = map.queryTerrainElevation ? map.queryTerrainElevation([v.lon, v.lat]) : null;
    endEst = camOf(eyeCamAt(v.lon, v.lat, (g > 0 ? g : 4500) + (v.eyeAdd || 2), az0, pitch0)); } catch (e) {}
  const start = camOf(camNow());
  if (!endEst) endEst = { ...start };
  let end = endEst, endReal = null, tReal = 0, ready = false, engineReady = !map.prepareDive, held = false;
  diveEvent('start', v, endEst);
  build.then((ok) => {
    if (!ok || !CUR || CUR.def !== v) return;
    // the panorama, set up for its sweep (transparent until then); the path's end becomes the exact eye-level camera
    beginReveal({ stage: 'wait', gl: true, look: DIVE.LOOK }); GLPano.reveal(0, 0); GLPano.moving();   // drawn at the size of a move from the start, so the sweep begins without new buffers
    play.classList.add('intro'); play.classList.remove('fade'); resizeCanvases();
    PanoCam.look(view.heading, pitch0); PanoCam.lens(hfov); requestDraw();
    endReal = camOf(eyeCamera(view.heading, view.pitch)); tReal = performance.now();
    if (map.prepareDive) Promise.race([Promise.resolve(map.prepareDive(endReal)).catch(() => {}), sleep(15000)]).then(() => { engineReady = true; });
    ready = true; diveStats.last.built = performance.now() - tTap;
  });
  // the camera: a smooth speed along one path, braking to a stop wherever it has to wait
  const T = DIVE.DUR / 1000, vNom = 1 / (T - DIVE.ACC), acc = vNom / DIVE.ACC;
  let u = 0, vel = 0, last = performance.now(), sweepOn = false, graded = false, failed = false, lastU = -1, lastEnd = null;
  build.then((ok) => { if (!ok) failed = true; });
  await new Promise((resolve) => {
    const frame = (now) => {
      if (failed) return resolve();
      const dt = Math.min(.25, (now - last) / 1000); last = now; diveStats.last.frames = (diveStats.last.frames || 0) + 1;
      if (endReal && end !== endReal) { const k = Math.min(1, (now - tReal) / DIVE.BLEND_MS); end = k >= 1 ? endReal : camLerp(endEst, endReal, smoother(k)); }
      const gate = !(ready && engineReady) ? DIVE.HOLD_U : GLPano.ok && !GLPano.ready ? DIVE.PANO_U : 1;   // not ok any more: the older renderer takes over, don't wait for the GPU one
      if (reduced) { if (gate >= 1) u = 1; }
      else {
        const want = Math.min(vNom, Math.sqrt(2 * acc * Math.max(0, gate - u)));
        vel += Math.max(-acc * dt, Math.min(acc * dt, want - vel));
        u = Math.min(gate, u + vel * dt);
      }
      if (gate < 1 && u >= gate - 1e-3 && vel < 1e-3 && !held) { held = true; diveStats.last.held = true; diveStats.last.holdReason = !ready ? 'build' : !engineReady ? 'engine' : 'pano'; diveEvent('hold', v, end); }
      if (u !== lastU || end !== lastEnd) { lastU = u; lastEnd = end; map.jumpTo(camLerp(start, end, u)); }   // held still: the map can sleep
      if (routeK > 0) routeFade(1 - smoother(Math.min(1, u / .3)));
      if (intro && DIVE.LOOK === 'mist' && !sweepOn) GLPano.veil(smoother(Math.max(0, Math.min(1, (u - DIVE.VEIL_U[0]) / (DIVE.VEIL_U[1] - DIVE.VEIL_U[0])))));
      if (ready && !graded && u > 0) { graded = true; home.classList.add('grade', 'native'); mapGradeTo(DIVE.LOOK === 'grey' ? 1 : 0, reduced ? 0 : 2400); diveEvent('swoop', v, endReal); }
      if (!sweepOn && intro && u >= DIVE.SWEEP_U) { sweepOn = true; sweepReveal(reduced ? 0 : DIVE.SWEEP_MS, now); }
      if (u >= 1 && (!intro || intro.done || !sweepOn)) return resolve();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  if (failed || !intro) { GLPano.veil(-1); done(false); routeFade(1); return; }
  await waitFor(() => !intro || intro.done, 8000);
  if (!GLPano.ok) newGen();                                // the GPU panorama gave up during the dive: draw the older one
  done(!!intro);
  if (!intro) return;
  diveEvent('land', v, endReal);
  home.classList.add('fade');
  GLPano.showAll(); endReveal(); GLPano.veil(-1); GLPano.fade(''); play.classList.remove('intro'); Ripple.play(play); requestDraw(); viewMoved();
  setTimeout(() => { home.classList.remove('grade', 'native'); home.classList.add('gone'); mapGradeTo(0, 0); routeFade(1); }, 800);
  animateTo(view.heading, CUR.startPitch, 1800);
}
const diveStats = { last: null };
if (TEST_HOOKS) window.__diveStats = diveStats;
return { into, stats: diveStats };
})();
