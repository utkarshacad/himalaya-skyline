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
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 60000 });
  H.check(await page.evaluate(() => !document.getElementById('lp-cabin').hidden), 'cabin intro is showing');

  // the bug this guards: warmOpen fell into MapLibre's settle loop, waiting on map.once('idle') with 6 s timeouts.
  // Count those waits directly (a structural check that doesn't depend on how fast the machine is)
  await page.evaluate(() => { window.__idleWaits = 0; const o = map.once.bind(map); map.once = (ev, f) => { if (ev === 'idle') window.__idleWaits++; return o(ev, f); }; });
  // scroll to the bottom of the virtual scroll to ask the clouds to part, then time how long until they do
  const t0 = Date.now();
  await page.mouse.move(665, 320);
  for (let i = 0; i < 24; i++) { await page.mouse.wheel(0, 1600); await H.hold(page, 60, 'the pace of a person scrolling'); }
  const parted = await page.waitForFunction(() => { const c = document.getElementById('lp-cabin'); return c.classList.contains('done') || c.hidden; }, null, { timeout: 60000 }).then(() => true).catch(() => false);
  const secs = (Date.now() - t0) / 1000;
  H.check(parted, 'clouds parted / cabin done');
  H.check(await page.evaluate(() => window.__idleWaits) === 0, `warmOpen took Terra's fast path (idle waits: ${await page.evaluate(() => window.__idleWaits)})`);
  // wall-clock time is only reported: shared CI runners with software GL vary 2-4x (8 s on a dev machine, 14-35 s on
  // CI), so a time limit can't tell the bug from a slow machine. The idle-wait count above is the real guard.
  console.log(`  info revealed in ${secs.toFixed(1)}s (the bug took ~17-30 s on a dev machine)`);

  // and the map underneath is a complete overview (relief), not grey
  await H.terraDrawn(page);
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
