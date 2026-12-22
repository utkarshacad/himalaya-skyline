// A map at rest redraws when something on it changes (found 22 Dec): Terra's frame loop sleeps when nothing moves, and a
// layer switch or a colour change used to be noted without waking it, so the screen kept the old picture until the next touch.
const H = require('./harness');

const asleep = (page) => page.waitForFunction(() => { const t = window.__terra; return t && t.ready && !t._running && !t.anim; }, null, { timeout: 90000, polling: 100 });

H.run('terra: a still map redraws when a layer or the theme changes', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra&nointro', theme: 'light', viewport: { width: 800, height: 500 } });
  keep(browser);
  // the mean colour of the map's own canvas as the screen shows it, and how much it varies (0 on a blank one)
  const look = async () => { const { PNG } = require('pngjs'), p = PNG.sync.read(await page.locator('#map canvas').first().screenshot({ timeout: 180000 })), L = [];
    for (let i = 0; i < p.data.length; i += 4 * 97) L.push(0.299 * p.data[i] + 0.587 * p.data[i + 1] + 0.114 * p.data[i + 2]);
    const mean = L.reduce((a, b) => a + b, 0) / L.length; return { mean, sd: Math.sqrt(L.reduce((a, b) => a + (b - mean) ** 2, 0) / L.length) }; };
  for (const [name, change] of [['the theme', () => setAppTheme('dark')], ['a layer', () => { const id = window.__terra._layers.find((l) => l.type === 'line').id; window.__terra.setLayoutProperty(id, 'visibility', 'none'); }]]) {
    await asleep(page);
    const before = await look();
    await page.evaluate(change);
    const drawn = await page.waitForFunction(() => !window.__terra._needDraw, null, { timeout: 15000, polling: 100 }).then(() => true, () => false);
    H.check(drawn, `${name} changed on a still map: it was drawn again`);
    if (name === 'the theme') { await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); const after = await look();
      H.check(before.mean - after.mean > 40 && after.sd > 5, `light to dark on a still map: the picture is dark now (brightness ${before.mean.toFixed(0)} -> ${after.mean.toFixed(0)}, spread ${after.sd.toFixed(0)})`); }
  }
  // low over a slope that stands between the eye and its target, the ground lifted the camera as fast as the spring pulled
  // it down: the loop never slept (found 22 Dec). Nothing is painted here, so the ease does not depend on the machine
  const { out: stuck, wheels } = await page.evaluate(async () => { const t = window.__terra; t._draw = () => {}; const out = [], wheels = [];
    for (const [lon, lat] of [[86.95, 28.0], [87.0, 27.98], [86.92, 28.05]]) { t.jumpTo({ center: [lon, lat], zoom: 19, pitch: 80, bearing: 0 });
      const t0 = performance.now(); while (t._running && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 100));
      if (t._running || t._eyeInfo(t.s).agl < 0) out.push([lon, lat, t.s.zoom.toFixed(2), t.t.zoom.toFixed(2)].join(' ')); }
    // the same on the way down by wheel: there only the tilt toward the horizon is held up
    const wheel = () => t.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, clientX: 400, clientY: 250, bubbles: true, cancelable: true }));
    for (const [lon, lat] of [[86.925, 27.98], [86.9, 27.95]]) { t.jumpTo({ center: [lon, lat], zoom: 13, pitch: 35, bearing: 0 });
      for (let i = 0; i < 5; i++) { wheel(); await new Promise((r) => setTimeout(r, 150)); }
      const t0 = performance.now(); while (t._running && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 100));
      if (t._running || t._eyeInfo(t.s).agl < 0) out.push(['wheel', lon, lat, t.s.pitch.toFixed(1), t.t.pitch.toFixed(1)].join(' ')); wheels.push([t.s.zoom.toFixed(1), t.s.pitch.toFixed(0)].join('/')); }
    delete t._draw; return { out, wheels }; });
  H.check(!stuck.length, 'a camera held up by a slope comes to rest, above the ground' + (stuck.length ? ': still moving at ' + stuck.join('; ') : ` (wheel: zoom/tilt ${wheels.join(', ')})`));
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
