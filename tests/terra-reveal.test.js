// Terra reveal timing: with the cabin intro (?intro), scrolling to the bottom must part the clouds onto a
// complete Terra overview within a few seconds — not the ~17-30 s grey wait caused by warmOpen's MapLibre
// settle loop (Terra fires 'idle' synchronously inside jumpTo, so the once('idle') listener always missed it
// and fell through to 6 s timeouts). The bundled overview has nothing to stream, so warmed flips as soon as
// the mosaic is up.
const H = require('./harness');

H.run('terra: the cabin reveals the map within a few seconds (no long grey wait)', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra&intro', theme: 'light' });
  keep(browser);
  // the cabin is shown with the intro; wait for Terra's overview to be ready underneath
  await page.waitForFunction(() => window.__terra && window.__terra.ready, { timeout: 30000 });
  H.check(await page.evaluate(() => !document.getElementById('lp-cabin').hidden), 'cabin intro is showing');

  // scroll to the bottom of the virtual scroll to ask the clouds to part, then time how long until they do
  const t0 = Date.now();
  await page.mouse.move(665, 320);
  for (let i = 0; i < 24; i++) { await page.mouse.wheel(0, 1600); await page.waitForTimeout(60); }
  const parted = await page.waitForFunction(() => { const c = document.getElementById('lp-cabin'); return c.classList.contains('done') || c.hidden; }, { timeout: 20000 }).then(() => true).catch(() => false);
  const secs = (Date.now() - t0) / 1000;
  H.check(parted, 'clouds parted / cabin done');
  H.check(parted && secs < 10, `revealed in ${secs.toFixed(1)}s (was ~17-30s before the warmOpen fix)`);

  // and the map underneath is a complete overview (relief), not grey
  await page.waitForTimeout(500);
  await page.evaluate(() => { const t = window.__terra; t._needDraw = true; t._mat = null; t._draw(); });
  const { PNG } = require('pngjs');
  const png = PNG.sync.read(await page.screenshot());
  const px = (x, y) => { const i = (y * png.width + x) * 4; return 0.299 * png.data[i] + 0.587 * png.data[i + 1] + 0.114 * png.data[i + 2]; };
  const lum = []; for (let y = 120; y < 520; y += 20) for (let x = 200; x < 1130; x += 40) lum.push(px(x, y));
  const spread = Math.max(...lum) - Math.min(...lum);
  H.check(spread > 10, `the revealed map shows terrain relief, not grey (luma spread ${spread.toFixed(0)})`);

  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
