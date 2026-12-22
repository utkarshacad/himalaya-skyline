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
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
