// Terra opening (§13.3, changed by the owner on 18 Dec): the clouds part onto the whole range, zoomed out and facing
// north (before: the cabin window photo's close camera), then the view glides very slowly toward the peaks until the
// first input, which stops it. All of it runs through Terra's easeTo / stop adapter.
const H = require('./harness');

H.run('terra: opens on the whole range and drifts slowly until the first input', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready && window.__landing && window.__landing.startCam, null, { timeout: 30000 });

  // opening view: the whole range on screen, Nanga Parbat in the west to Namcha Barwa in the east, north up
  const open = await page.evaluate(() => { const m = window.__terra; m.jumpTo(window.__landing.startCam());
    const r = m.container.getBoundingClientRect(), inside = (ll) => { const p = m.project(ll); const x = p.x != null ? p.x : p[0], y = p.y != null ? p.y : p[1]; return x > 0 && x < r.width && y > 0 && y < r.height; };
    return { zoom: m.s.zoom, pitch: m.s.pitch, bearing: m.s.bearing, nanga: inside([74.59, 35.24]), namcha: inside([95.06, 29.63]), everest: inside([86.925, 27.988]) }; });
  H.check(open.zoom < 6, `opens zoomed out (zoom ${open.zoom.toFixed(2)}; the old window view was a close, low camera)`);
  H.check(Math.abs(open.bearing) < 1 && open.pitch <= 25, `faces north, lightly tilted (bearing ${open.bearing.toFixed(1)}, pitch ${open.pitch.toFixed(1)})`);
  H.check(open.nanga && open.namcha && open.everest, `the whole range is on screen (Nanga Parbat ${open.nanga}, Namcha Barwa ${open.namcha}, Everest ${open.everest})`);

  // the drift: a slow forward glide that is actually easing, and advances the centre along the heading
  const start = await page.evaluate(() => { const m = window.__terra; window.__landing.drift(); return { lat: m.t.lat, lon: m.t.lon, easing: m.isEasing() }; });
  H.check(start.easing, 'the opening drift is easing');
  // a CI runner can draw no frame for a second or more, so wait until the glide has moved (at most 15 s)
  await page.waitForFunction((lat) => window.__terra.s.lat > lat, start.lat, { timeout: 15000, polling: 200 }).catch(() => {});
  const moved = await page.evaluate(() => { const m = window.__terra; return { lat: m.s.lat, easing: m.isEasing() }; });
  H.check(moved.lat > start.lat, `the view glides toward the peaks (centre lat ${start.lat.toFixed(4)} -> ${moved.lat.toFixed(4)})`);
  H.check(moved.easing, 'still drifting a second in (75 s glide)');

  // the first input stops the drift (the real stop listener drift() put on the window)
  // it stops at once, so it is read in the same breath: a CI runner can draw one frame longer than any wait here. Two frames later it still rests
  const stopped = await page.evaluate(() => { window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return !window.__terra.isEasing(); });
  H.check(stopped, 'the first input stops the drift');
  await H.frames(page);
  H.check(!(await page.evaluate(() => window.__terra.isEasing())), 'and it stays stopped');

  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
