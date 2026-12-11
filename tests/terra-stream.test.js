// Terra M2 core (step 1): detail tiles stream from the Terrarium bucket around the camera, decode
// off-thread into bitmaps, and cache. The overview never needs them (that is checked in terra.test.js);
// only zooming past the detail threshold asks for them. Real s3 tiles load in the sandbox.
const H = require('./harness');

H.run('terra: detail tiles stream and decode around the camera', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, { timeout: 30000 });

  // aim at Everest and a detail zoom, then request the covering tiles
  const req = await page.evaluate(() => { const t = window.__terra; t.s.lon = 86.925; t.s.lat = 27.98; t.s.zoom = 11; Object.assign(t.t, t.s);
    const list = t._detailTiles(); t.tiles.want(list); return { z: list[0].z, n: list.length }; });
  H.check(req.z >= 8 && req.z <= 12 && req.n > 0, `requested ${req.n} detail tiles at z${req.z}`);

  const ok = await page.waitForFunction(() => window.__terra.tiles.mem.size >= 4, { timeout: 30000 }).then(() => true).catch(() => false);
  H.check(ok, 'detail tiles decoded into memory (' + (await page.evaluate(() => window.__terra.tiles.mem.size)) + ')');

  // a decoded tile is a 256px bitmap whose Terrarium RGB yields a plausible Himalaya elevation
  const dec = await page.evaluate(() => { const first = [...window.__terra.tiles.mem.values()][0]; if (!first) return null;
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.drawImage(first.bmp, 0, 0);
    const d = g.getImageData(128, 128, 1, 1).data; return { w: first.bmp.width, elev: d[0] * 256 + d[1] + d[2] / 256 - 32768 }; });
  H.check(dec && dec.w === 256 && dec.elev > -500 && dec.elev < 9000, `tile decodes to a real elevation (${dec && dec.elev | 0} m)`);

  // the overview stayed healthy while detail streamed
  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy while streaming');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
