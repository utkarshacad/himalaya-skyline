// Terra fix #5 + backdrop (§13): the map used to end in a hard diagonal border at mid zoom near the range's south
// edge (Kausani) because the soft-edge fade was a fixed UV band that perspective squeezed into a thin line. The
// ground mesh now extends a low "foothill" skirt past the mosaic on every side (filling the empty bands above and
// below the range), and the far skirt edge melts into the sky over a fixed SCREEN width (fwidth). This test is the
// regression gate for that shader change: the problematic tilted south-edge view must compile, run, and render
// real ground into the lower band (the backdrop), with no hard single-row luma cliff at the terrain boundary.
// The *look* of the softness is for the on-device test; headless (SwiftShader) only proves the mechanism is live.
const H = require('./harness');

async function glLumaColumns(page) {
  return await page.evaluate(() => {
    const t = window.__terra, gl = t.gl, W = gl.drawingBufferWidth, Hh = gl.drawingBufferHeight;
    t._needDraw = true; t._mat = null; t._draw();
    const buf = new Uint8Array(W * Hh * 4); gl.readPixels(0, 0, W, Hh, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const L = (x, y) => { const i = (y * W + x) * 4; return 0.299 * buf[i] + 0.587 * buf[i + 1] + 0.114 * buf[i + 2]; };
    // five clean columns (gl buffer: no route line / labels), max adjacent-row jump over the whole column
    const jumps = [], spreadAll = [];
    for (const fx of [0.2, 0.35, 0.5, 0.65, 0.8]) {
      const x = Math.floor(W * fx); let mx = 0, lo = 255, hi = 0;
      for (let y = 1; y < Hh; y++) { const d = Math.abs(L(x, y) - L(x, y - 1)); if (d > mx) mx = d; const v = L(x, y); lo = Math.min(lo, v); hi = Math.max(hi, v); }
      jumps.push(mx); spreadAll.push(hi - lo);
    }
    jumps.sort((a, b) => a - b); spreadAll.sort((a, b) => a - b);
    return { medJump: jumps[2], medSpread: spreadAll[2] };
  });
}

H.run('terra: the south-edge view has no hard border (soft-edge backdrop renders)', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 30000 });

  // the backdrop skirt is wired at build time
  H.check(await page.evaluate(() => window.__terra.constructor.BACKDROP > 0), 'the ground mesh carries a backdrop skirt (BACKDROP > 0)');

  // the owner's repro: tilted, mid-zoom, looking out over the range's southern (Kumaon) edge
  await page.evaluate(() => window.__terra.jumpTo({ center: [79.6, 29.9], zoom: 8.6, pitch: 72, bearing: 0 }));
  await page.waitForTimeout(500);

  const s = await glLumaColumns(page);
  // the frame rendered real content (not a blank wash) — proves the new VS/FS linked and ran
  H.check(s.medSpread > 20, `the view renders real ground + sky, not one flat colour (tonal spread ${s.medSpread.toFixed(0)})`);
  // no 1-row terrain->background cliff: the border fade (and the skirt) keep vertical transitions gradual
  H.check(s.medJump < 70, `no hard single-row border cliff (median column max-jump ${s.medJump.toFixed(0)}, want < 70)`);

  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
