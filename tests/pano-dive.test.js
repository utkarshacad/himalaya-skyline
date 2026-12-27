// ?pano=2: nothing big is made while the camera dives. The canvas keeps one size from its first frame to the landing, and the
// tiles' memory has been used once before the camera leaves the map: each of these held two or three frames of every dive up.
const H = require('./harness');

H.run('pano-dive: one canvas size, and the tiles\' memory in use before the swoop', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', query: '?nointro&pano=2', dpr: 3, viewport: { width: 393, height: 852 } });
  keep(browser);
  await page.waitForFunction(() => window.map && map.areTilesLoaded(), null, { timeout: 240000 });
  await page.evaluate(() => vpMarkerEls.kalapatthar.click());
  await page.waitForFunction(() => { const w = window.__game.warmState(); return w && w.id === 'kalapatthar' && w.ready; }, null, { timeout: 240000, polling: 200 });
  await page.evaluate(() => {
    const D = window.__D = { scale: GLPano.MOVE_DPR, sizes: [], firstUse: 0, moved: 0, sweep: 0 }, gl = GLPano.gl, use = gl.framebufferTextureLayer, c = GLPano.canvas;
    gl.framebufferTextureLayer = function (...a) { D.firstUse = D.firstUse || performance.now(); return use.apply(this, a); };
    const z0 = map.getZoom();
    (function tick() {
      if (!D.moved && Math.abs(map.getZoom() - z0) > 1e-4) D.moved = performance.now();
      if (!D.sweep && intro && intro.stage === 'sweep') D.sweep = performance.now();
      if (intro && D.sizes[D.sizes.length - 1] !== c.width + 'x' + c.height && GLPano.ready) D.sizes.push(c.width + 'x' + c.height);
      const d = window.__game.diveStats(); if (!(d && d.total)) requestAnimationFrame(tick); else D.end = c.width + 'x' + c.height;
    })();
  });
  await page.click('#lp-dive-btn');
  await page.waitForFunction(() => window.__D.end, null, { timeout: 240000, polling: 200 });
  const d = await page.evaluate(() => window.__D);
  H.check(d.scale < 2.9, `a moving frame is drawn smaller than the screen here, as on an iPhone (${d.scale} of 3)`);
  H.check(d.sizes.length === 1 && d.sizes[0] === d.end, `the canvas has one size through the whole dive (${d.sizes.join(', ')}; at the landing ${d.end})`);
  H.check(d.firstUse > 0 && d.firstUse < d.sweep, `the tiles' memory is used once before the view appears (${Math.round(d.sweep - d.firstUse)} ms before)`);
  H.check(!d.moved || d.firstUse <= d.moved + 100, `and at the tap, not on the way down (${Math.round(d.firstUse - d.moved)} ms after the camera moved)`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
