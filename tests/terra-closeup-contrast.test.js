// Terra M2 close-up contrast (owner fix #1, §13): the light theme must show CLEAR relief at every zoom, never a
// blank/near-white wash at snow heights, and dark must not terrace. We read the terrain straight from the WebGL
// buffer (not the composited overlay, so route lines and labels can't skew it) and sample the foreground band
// (below the sky). Repro the owner gave: Everest at zoom 11 and 13 with the detail patch fully in.
const H = require('./harness');

// mean / spread of terrain luma in a foreground band, read from the GL buffer (readPixels origin is bottom-left,
// so low y = bottom of screen = foreground terrain; we avoid the top where the pale sky sits).
async function terrainLuma(page) {
  return await page.evaluate(() => {
    const t = window.__terra, gl = t.gl, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    t._needDraw = true; t._mat = null; t._draw();
    const buf = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const lum = [];
    for (let y = Math.floor(H * 0.08); y < H * 0.42; y += 6) for (let x = Math.floor(W * 0.28); x < W * 0.72; x += 6) {
      const i = (y * W + x) * 4; lum.push(0.299 * buf[i] + 0.587 * buf[i + 1] + 0.114 * buf[i + 2]);
    }
    const mean = lum.reduce((a, b) => a + b, 0) / lum.length;
    const sd = Math.sqrt(lum.reduce((a, b) => a + (b - mean) * (b - mean), 0) / lum.length);
    return { mean, sd, spread: Math.max(...lum) - Math.min(...lum) };
  });
}

async function closeUp(page, zoom) {
  await H.drawing(page, false);   // the detail loads and fades in without painting every step, which takes a slow machine 40 s
  await page.evaluate((z) => window.__terra.jumpTo({ center: [86.925, 27.98], zoom: z, pitch: 52, bearing: 0 }), zoom);
  await page.waitForFunction(() => { const t = window.__terra; return t._det && t._det.loaded >= 16 && t._detailMix > 0.85; }, null, { timeout: 40000, polling: 50 })
    .catch(async () => { throw new Error(`zoom ${zoom}: the detail never came up, ` + await page.evaluate(() => { const t = window.__terra; return JSON.stringify([t._det && t._det.loaded, t._detailMix, t._running]); })); });
  await H.drawing(page, true);
  await H.terraDrawn(page);
}

H.run('terra: light close-up shows clear relief (not near-white) at zoom 11 and 13', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light', drawSwitch: true });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });

  for (const z of [11, 13]) {
    await closeUp(page, z);
    const s = await terrainLuma(page);
    H.check(s.spread > 30, `z${z} light close-up has clear relief (tonal spread ${s.spread.toFixed(0)}, want > 30)`);
    H.check(s.mean < 225, `z${z} light close-up is not a white wash (foreground mean luma ${s.mean.toFixed(0)}, want < 225)`);
  }

  await page.evaluate(() => window.__terra.setDayNight(false));
  await closeUp(page, 12);
  const d = await terrainLuma(page);
  H.check(d.spread > 30, `dark close-up has relief (tonal spread ${d.spread.toFixed(0)})`);

  // moonlit snow and stone (owner's pick 22 Dec): both must be there, and the picture stays a dark one
  H.check(d.sd > 18 && d.mean > 25 && d.mean < 150, `dark close-up shows snow and stone, and stays dark (luma deviation ${d.sd.toFixed(1)}, mean ${d.mean.toFixed(0)})`);

  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
