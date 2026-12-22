// Ink settling (owner, 22 Dec 2026): pick a place and the contour lines round it darken like wet ink, then dry.
// The map must look exactly as before once it is dry, and go back to sleep (speed comes first).
const H = require('./harness');

H.run('terra: ink settles on the contour lines round a picked place', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra&ink', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready && window.__terra._layers.some((l) => l.id === 'lp-topo'), null, { timeout: 30000 });
  await H.terraIdle(page);

  // how dark the map is near the place and far from it, with the ink held at a given age (null = no ink)
  const look = (age) => page.evaluate((age) => {
    const m = window.__terra, gl = m.gl, v = VIEWPOINTS.find((q) => q.id === 'abc'), k = m._dpr || 1;
    if (age == null) m._ink = null; else { m.inkAt([v.lon, v.lat]); m._ink.t0 = performance.now() - age * 1000; }
    m._mat = null; m._draw();
    const p = m.project([v.lon, v.lat]), at = (cx, cy, r) => { const n = Math.round(r * 2 * k), d = new Uint8Array(n * n * 4);
      gl.readPixels(Math.round((cx - r) * k), Math.round(m.canvas.height - (cy + r) * k), n, n, gl.RGBA, gl.UNSIGNED_BYTE, d); let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3; };
    const g = VIEWPOINTS.find((q) => q.id === 'gulmarg'), f = m.project([g.lon, g.lat]);
    return { near: at(p.x, p.y, 24), far: at(f.x, f.y, 24) };
  }, age);
  const dry = await look(null), wet = await look(2.8), late = await look(6.99), after = await look(null);
  H.check(dry.near > 60, `the map is drawn (${dry.near.toFixed(1)})`);
  H.check(dry.near - wet.near > 3, `wet: the lines round the place are darker (${dry.near.toFixed(1)} to ${wet.near.toFixed(1)})`);
  H.check(Math.abs(dry.far - wet.far) < .05, `and the rest of the map is not touched (${dry.far.toFixed(2)}, ${wet.far.toFixed(2)})`);
  H.check(Math.abs(late.near - dry.near) < .3 && after.near === dry.near, `it dries back to the same picture (${late.near.toFixed(2)}, ${after.near.toFixed(2)})`);

  // through the app: picking a place starts it; when it is dry the map sleeps
  await page.evaluate(() => { selectVp(VIEWPOINTS.find((q) => q.id === 'abc')); });
  H.check(await page.evaluate(() => !!window.__terra._ink), 'picking a place starts the ink');
  const asleep = await page.waitForFunction(() => !window.__terra._ink && !window.__terra._running, null, { timeout: 40000, polling: 200 }).then(() => true).catch(() => false);
  H.check(asleep, 'when it is dry the map stops drawing');
  // dark has no contour lines on the map: a pick must not keep the map drawing for nothing
  await page.evaluate(() => { setAppTheme('dark'); selectVp(VIEWPOINTS.find((q) => q.id === 'kausani')); });
  H.check(await page.evaluate(() => !window.__terra._ink), 'dark: no lines, so no ink');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));

  // off with reduced motion
  const still = await H.open({ browser, query: '?engine=terra&ink', theme: 'light' });
  await still.page.emulateMedia({ reducedMotion: 'reduce' }); await still.page.reload();
  await still.page.waitForFunction(() => window.__terra && window.__terra.ready && GameHooks.selectVp, null, { timeout: 30000 });
  await still.page.evaluate(() => { selectVp(VIEWPOINTS.find((q) => q.id === 'abc')); });
  H.check(await still.page.evaluate(() => reduced && !window.__terra._ink), 'off with reduced motion');
  return browser;
});
