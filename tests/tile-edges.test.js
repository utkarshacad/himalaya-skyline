// The close-up ground is put together from height tiles. Along a tile's edge the slope must be read across the edge: until
// 22 Dec 2026 it held on to the tile's last row, which made every edge flat, a thin double line across the mountains.
// Looking straight down at a tile edge, the picture there must be no rougher than a few pixels to the side.
const H = require('./harness');
const LON = 79.96, LAT = 30.37, Z = 12;                    // steep ground west of Nanda Devi

H.run('terra: no lines along the edges of the height tiles', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra&nointro', theme: 'light', viewport: { width: 900, height: 600 } });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 120000 });
  const edge = (Math.floor((LON + 180) / 360 * 2 ** Z)) / 2 ** Z * 360 - 180;   // the tile's west edge
  await page.evaluate(([lon, lat]) => { if (window.Glide && Glide.stop) Glide.stop(); window.__terra.jumpTo({ center: [lon, lat], zoom: 13.4, pitch: 0, bearing: 0 }); }, [edge, LAT]);
  await page.waitForFunction(() => { const t = window.__terra; return !t.anim && t._det && t._det.loaded >= 16 && t._detailMix > 0.99 && !t._needDraw; }, null, { timeout: 120000, polling: 250 });
  // read the ground itself, with no names or lines over it; rows from the middle, where the edge is upright
  const r = await page.evaluate((lon) => {
    const t = window.__terra, gl = t.gl, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, y0 = Math.round(H * .2), n = Math.round(H * .6);
    t._needDraw = true; t._mat = null; t._draw();
    const buf = new Uint8Array(W * n * 4); gl.readPixels(0, y0, W, n, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const x = Math.round(t.project([lon, t.s.lat]).x * W / t.canvas.clientWidth), px = Math.max(2, Math.round(512 * 2 ** (t.s.zoom - 12) / 256)), L = (i, j) => { const k = (j * W + i) * 4; return .299 * buf[k] + .587 * buf[k + 1] + .114 * buf[k + 2]; };
    // how much a thin upright line stands out from its two sides at column c, averaged over the rows
    const rough = (c) => { let s = 0; for (let j = 0; j < n; j++) s += Math.abs(L(c, j) - (L(c - px, j) + L(c + px, j)) / 2); return s / n; };
    const best = (c) => Math.max(...[-2, -1, 0, 1, 2].map((d) => rough(c + d)));
    const sides = []; for (let k = 4; k <= 24; k++) for (const g of [-1, 1]) sides.push(best(x + g * k * px));
    sides.sort((a, b) => a - b);
    return { x, px, at: best(x), side: sides[sides.length >> 1] };
  }, edge);
  H.check(r.side > .4, `there is relief to compare with (roughness ${r.side.toFixed(2)} beside the edge)`);
  H.check(r.at < r.side * 1.2, `the tile edge is as smooth as the ground beside it (${r.at.toFixed(2)}, beside it ${r.side.toFixed(2)}, limit 1.2 times that)`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
