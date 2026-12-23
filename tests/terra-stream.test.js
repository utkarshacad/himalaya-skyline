// Terra M2 core (step 1): detail tiles stream from the Terrarium bucket around the camera, decode
// off-thread into bitmaps, and cache. The overview never needs them (that is checked in terra.test.js);
// only zooming past the detail threshold asks for them. Real s3 tiles load in the sandbox.
const H = require('./harness');

H.run('terra: detail tiles stream and decode around the camera', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 60000 });

  // aim at Everest and a detail zoom, then request the covering tiles
  const req = await page.evaluate(() => { const t = window.__terra; t.s.lon = 86.925; t.s.lat = 27.98; t.s.zoom = 11; Object.assign(t.t, t.s);
    const list = t._detailTiles(); t.tiles.want(list); return { z: list[0].z, n: list.length }; });
  H.check(req.z >= 8 && req.z <= 12 && req.n > 0, `requested ${req.n} detail tiles at z${req.z}`);

  const ok = await page.waitForFunction(() => window.__terra.tiles.mem.size >= 4, null, { timeout: 60000 }).then(() => true).catch(() => false);
  H.check(ok, 'detail tiles decoded into memory (' + (await page.evaluate(() => window.__terra.tiles.mem.size)) + ')');

  // a decoded tile is 256x256 RGBA bytes (decoded in the worker) whose Terrarium RGB yields a plausible Himalaya
  // elevation, and the bytes match a page-side decode of the same PNG exactly (no colour conversion, no premultiply)
  const dec = await page.evaluate(async () => { const t = window.__terra, first = [...t.tiles.mem.values()][0]; if (!first) return null;
    const px = first.px, w = Math.round(Math.sqrt(px.length / 4));
    const i = (128 * 256 + 128) * 4, elev = px[i] * 256 + px[i + 1] + px[i + 2] / 256 - 32768;
    const url = t._demTiles[0].replace('{z}', first.z).replace('{x}', first.x).replace('{y}', first.y);
    const bmp = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
    const ref = g.getImageData(0, 0, 256, 256).data; let diff = 0; for (let k = 0; k < ref.length; k++) if (ref[k] !== px[k]) diff++;
    return { w, elev, diff }; });
  H.check(dec && dec.w === 256 && dec.elev > -500 && dec.elev < 9000, `tile decodes to a real elevation (${dec && dec.elev | 0} m)`);
  H.check(dec && dec.diff === 0, `worker-decoded tile bytes match a page decode exactly (${dec && dec.diff} bytes differ)`);

  // a broken answer (200, but no picture) is not kept in the cache: the next try gets the real tile
  let bad = true; await page.context().route(/terrarium\/12\/3040\/1720\.png/, (r) => (bad ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: 'busy' }) : r.continue()));
  const ask = () => page.evaluate(async () => { const s = window.__terra.tiles; s.failed.delete('12/3040/1720'); s.request(12, 3040, 1720); while (s.inflight.has('12/3040/1720')) await new Promise((r) => setTimeout(r, 50)); return !!s.get(12, 3040, 1720); });
  const first = await ask(); await H.hold(page, 1000, 'the cache writes in batches, 300 ms later'); bad = false;
  H.check(!first && await ask(), 'a broken tile answer is asked for again, not kept');

  // the overview stayed healthy while detail streamed
  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy while streaming');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
