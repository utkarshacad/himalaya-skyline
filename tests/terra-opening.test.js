// Terra M2 opening on the cabin window's view + slow drift (§13.3): the map opens framed exactly on the window
// photo's camera (one of two per-photo views — Everest from the south, or the Kangchenjunga massif), looking
// near-horizontal at the range, then glides slowly forward along the heading until the first input, which stops
// it. All of it runs through Terra's easeTo / stop / calculateCameraOptionsFromCameraLngLatAltRotation adapter.
const H = require('./harness');

H.run('terra: opens on the window photo and drifts forward until the first input', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready && window.__landing && window.__landing.startCam, null, { timeout: 30000 });

  // the chosen window view is one of the two per-photo cameras, near-horizontal over the range
  const view = await page.evaluate(() => window.__landing.windowView());
  H.check(/window-(everest|massif)\.jpg$/.test(view.src), `a per-photo window view is chosen (${view.src.split('/').pop()})`);
  H.check(view.cam && view.cam.pitch >= 80, `the window camera looks near-horizontal (pitch ${view.cam && view.cam.pitch})`);

  // opening on that view: Terra frames it (high pitch, bearing matching the photo, looking forward of the aircraft)
  const open = await page.evaluate(() => { const m = window.__terra; m.jumpTo(window.__landing.startCam()); return { lon: m.s.lon, lat: m.s.lat, pitch: m.s.pitch, bearing: m.s.bearing }; });
  H.check(open.pitch > 80, `opens near-horizontal (pitch ${open.pitch.toFixed(1)})`);
  H.check(Math.abs(((open.bearing - view.cam.bearing + 540) % 360) - 180) < 3, `bearing matches the photo (${open.bearing.toFixed(1)} vs ${view.cam.bearing})`);
  // both photos look roughly north, so the framed ground point sits north of the aircraft
  H.check(open.lat > view.cam.from[1], `looks forward onto the range (centre lat ${open.lat.toFixed(3)} > aircraft ${view.cam.from[1]})`);

  // the drift: a slow forward glide that is actually easing, and advances the centre along the heading
  const start = await page.evaluate(() => { const m = window.__terra; window.__landing.drift(); return { lat: m.t.lat, lon: m.t.lon, easing: m.isEasing() }; });
  H.check(start.easing, 'the opening drift is easing');
  await page.waitForTimeout(1300);
  const moved = await page.evaluate(() => { const m = window.__terra; return { lat: m.s.lat, easing: m.isEasing() }; });
  H.check(moved.lat > start.lat, `the view glides forward (centre lat ${start.lat.toFixed(4)} -> ${moved.lat.toFixed(4)})`);
  H.check(moved.easing, 'still drifting a second in (75 s glide)');

  // the first input stops the drift (the real stop listener drift() put on the window)
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  const stopped = await page.waitForFunction(() => !window.__terra.isEasing(), null, { timeout: 3000 }).then(() => true).catch(() => false);
  H.check(stopped, 'the first input stops the drift');

  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
