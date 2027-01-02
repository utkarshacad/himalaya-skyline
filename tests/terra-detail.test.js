// Terra M2 close-up: the streamed z8-z12 tiles are drawn as a camera-centred detail patch over the overview.
// Flying to Everest at a detail zoom assembles the tiles into the atlas, eases the detail in, and clears the
// mist as they land — the rendered picture changes (sharpens) versus the tile-less overview, with no errors.
// The patch is off at overview zooms (detailMix eases back to ~0). Real s3 tiles load in the sandbox.
const H = require('./harness');

function sig(pic, x0, x1, y0, y1, step) { const a = []; for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) { const [r, g, b] = pic.px(x, y); a.push(0.299 * r + 0.587 * g + 0.114 * b); } return a; }

H.run('terra: M2 detail patch sharpens the close-up as tiles land, off at overview', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 60000 });

  // fly to Everest at a detail zoom; snapshot the tile-less overview first
  await page.evaluate(() => window.__terra.jumpTo({ center: [86.925, 27.98], zoom: 11, pitch: 46, bearing: 0 }));
  await page.evaluate(() => { const t = window.__terra; t._needDraw = true; t._mat = null; t._draw(); });
  const before = sig(await H.pixels(page), 200, 1130, 80, 560, 16);

  // wait for the atlas to take real tiles and the detail to ease in
  const ok = await page.waitForFunction(() => { const t = window.__terra; return t._det && t._det.loaded >= 4 && t._detailMix > 0.6; }, null, { timeout: 60000 }).then(() => true).catch(() => false);
  H.check(ok, 'detail tiles assembled into the atlas and eased in' + (await page.evaluate(() => { const t = window.__terra; return t._det ? ` (loaded ${t._det.loaded}/${t._det.total}, mix ${t._detailMix.toFixed(2)})` : ' (no atlas)'; })));

  await H.terraDrawn(page);
  await page.evaluate(() => { const t = window.__terra; t._needDraw = true; t._mat = null; t._draw(); });
  const after = sig(await H.pixels(page), 200, 1130, 80, 560, 16);

  // the detail changed the picture: a real fraction of sampled points shifted tone
  let changed = 0; for (let i = 0; i < before.length; i++) if (Math.abs(before[i] - after[i]) > 6) changed++;
  const frac = changed / before.length;
  H.check(frac > 0.02, `close-up sharpened vs the overview (${(frac * 100).toFixed(1)}% of samples changed)`);

  H.check(await page.evaluate(() => window.__terra._det.loaded > 0), 'atlas holds streamed tiles');
  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy with the detail pass');

  // zoom back out to the overview: the detail patch eases off
  await page.evaluate(() => window.__terra.jumpTo({ center: [83.2, 30.4], zoom: 5, pitch: 20, bearing: 0 }));
  // the ease is per-frame (dt is capped), so slow software GL on CI needs many seconds; wait for the state, not a clock
  const off = await page.waitForFunction(() => window.__terra._detailMix < 0.1, null, { timeout: 60000 }).then(() => true).catch(() => false);
  H.check(off, 'detail patch eases off at overview zoom (mix ' + (await page.evaluate(() => window.__terra._detailMix.toFixed(2))) + ')');

  // the contour lines are not drawn under the patch: back at the overview a slow fade left a square hole in them for over a second
  const gone = await page.evaluate(() => { const t = window.__terra, d = t._draw, o = t._drawOverlay, raf = window.requestAnimationFrame; let n = 0, now = performance.now() + 1e5;
    t._draw = t._drawOverlay = () => {}; window.requestAnimationFrame = () => 0; t._detailMix = 0.5; t._extra[10] = { mix: 0.5, up: true, full: false, c: null }; t._last = now;   // the main patch and a finer one in front of it
    try { while ((t._detailMix > 0.01 || t._extra[10]) && n < 200) { n++; t._frame(now += 16); } } finally { delete t._draw; delete t._drawOverlay; window.requestAnimationFrame = raf; t._running = false; t._last = performance.now(); t._needDraw = true; }
    return { ms: n * 16, zoom: t.s.zoom, own: t._draw === d && t._drawOverlay === o }; });
  H.check(gone.zoom < 6 && gone.own && gone.ms <= 400, `zoomed out, the last half of the patches is gone within 0.4 s of frames (${gone.ms} ms)`);

  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
