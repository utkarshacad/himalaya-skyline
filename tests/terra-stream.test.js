// Terra M2 core (step 1): detail tiles stream from the Terrarium bucket around the camera, decode
// off-thread into bitmaps, and cache. The overview never needs them (that is checked in terra.test.js);
// only zooming past the detail threshold asks for them. Real s3 tiles load in the sandbox.
const H = require('./harness');

H.run('terra: detail tiles stream and decode around the camera', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 30000 });

  // aim at Everest and a detail zoom, then request the covering tiles
  const req = await page.evaluate(() => { const t = window.__terra; t.s.lon = 86.925; t.s.lat = 27.98; t.s.zoom = 11; Object.assign(t.t, t.s);
    const list = t._detailTiles(); t.tiles.want(list); return { z: list[0].z, n: list.length }; });
  H.check(req.z >= 8 && req.z <= 12 && req.n > 0, `requested ${req.n} detail tiles at z${req.z}`);

  const ok = await page.waitForFunction(() => window.__terra.tiles.mem.size >= 4, null, { timeout: 30000 }).then(() => true).catch(() => false);
  H.check(ok, 'detail tiles decoded into memory (' + (await page.evaluate(() => window.__terra.tiles.mem.size)) + ')');

  // a decoded tile is 256x256 RGBA bytes (decoded in the worker) whose Terrarium RGB yields a plausible Himalaya
  // elevation, and the bytes match a page-side decode of the same PNG exactly (no colour conversion, no premultiply)
  const dec = await page.evaluate(async () => { const t = window.__terra, first = [...t.tiles.mem.values()][0]; if (!first) return null;
    let px = first.px; const w = px ? Math.round(Math.sqrt(px.length / 4)) : first.bmp.width;
    if (!px){ const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.drawImage(first.bmp, 0, 0); px = g.getImageData(0, 0, 256, 256).data; }
    const i = (128 * 256 + 128) * 4, elev = px[i] * 256 + px[i + 1] + px[i + 2] / 256 - 32768;
    const url = t._demTiles[0].replace('{z}', first.z).replace('{x}', first.x).replace('{y}', first.y);
    const bmp = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
    const ref = g.getImageData(0, 0, 256, 256).data; let diff = 0; for (let k = 0; k < ref.length; k++) if (ref[k] !== px[k]) diff++;
    return { w, elev, diff, worker: !!first.px }; });
  H.check(dec && dec.w === 256 && dec.elev > -500 && dec.elev < 9000, `tile decodes to a real elevation (${dec && dec.elev | 0} m)`);
  H.check(dec && dec.diff === 0, `worker-decoded tile bytes match a page decode exactly (${dec && dec.diff} bytes differ, worker ${dec && dec.worker})`);

  // the overview stayed healthy while detail streamed
  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy while streaming');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
