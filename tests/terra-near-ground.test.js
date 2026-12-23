// Low and tilted, the ground near the eye and the far peaks are drawn from fine heights (owner, 23 Dec 2026: "jagged and
// triangly" mountains). The level of detail used to follow the zoom alone: the slopes below the eye were 2-4 levels too
// coarse, and past the one detail patch the mountains were the overview's, one height every 2.4 km.
const H = require('./harness');

H.run('terra: near and far mountains keep their shape in a low, tilted view', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra&nointro', theme: 'light', viewport: { width: 393, height: 695 } });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 120000 });
  // unpainted until the picture is wanted: a software-drawn frame takes a second, and the fades need many
  const go = async (center, zoom, pitch) => {
    await page.evaluate(([center, zoom, pitch]) => { const t = window.__terra; t._draw = () => {}; t.jumpTo({ center, zoom, pitch, bearing: 0 }); }, [center, zoom, pitch]);
    await H.frames(page);
    await page.waitForFunction(() => { const t = window.__terra; return !t._running && !t.tiles.inflight.size; }, null, { timeout: 60000, polling: 200 });
  };
  // how far the drawn ground is from the real one (z12 tiles) at spots straight ahead of the eye, km from it
  const off = (kms) => page.evaluate(async (kms) => { const t = window.__terra, e = t._eyeInfo(t.s), z = 12, n = 1 << z, out = [];
    for (const km of kms) for (const side of [-0.06, 0, 0.06]) { const lat = e.elat + km / 111.3, lon = e.elon + km * side / 96;
      const x = (lon + 180) / 360 * n, y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n, X = Math.floor(x), Y = Math.floor(y);
      t.tiles.request(z, X, Y); const t0 = performance.now(); let q; while (!(q = t.tiles.get(z, X, Y)) && performance.now() - t0 < 15000) await new Promise((r) => setTimeout(r, 50));
      if (!q || !q.px) throw new Error('no height tile to compare with');
      const o = (Math.min(255, Math.floor((y - Y) * 256)) * 256 + Math.min(255, Math.floor((x - X) * 256))) * 4, real = q.px[o] * 256 + q.px[o + 1] + q.px[o + 2] / 256 - 32768;
      out.push(Math.abs(t.drawnHeightAt(lon, lat) - real)); }
    out.sort((a, b) => a - b); return Math.round(out[out.length >> 1]); }, kms);

  await go([79.97, 30.81], 10, 88);                          // zoom 10, but the eye is only 2 km above the slopes
  const near = await off([3, 5, 7, 9, 12]);
  H.check(near < 10, `near ground is the real one (${near} m off in the middle of 15 spots 3-12 km ahead, limit 10)`);

  await go([79.97, 30.2], 12.6, 87);
  const far = await off([30, 40, 50, 60]);
  H.check(far < 120, `far mountains are the real ones (${far} m off in the middle of 12 spots 30-60 km ahead, limit 120)`);

  await go([79.97, 30.81], 10, 88);
  // the picture: no gap under the horizon, also while one patch is not complete. The sky is painted magenta to find any
  const gaps = () => page.evaluate(() => { const t = window.__terra, gl = t.gl, W = gl.drawingBufferWidth, h = Math.round(gl.drawingBufferHeight * .42);
    delete t._draw; const keep = [t.sky, t._fog]; t._fog = t._fog || t.sky.horizon; t.sky = { top: [1, 0, 1], horizon: [1, 0, 1] }; t._mat = null; t._draw();
    const b = new Uint8Array(W * h * 4); gl.readPixels(0, 0, W, h, gl.RGBA, gl.UNSIGNED_BYTE, b); [t.sky, t._fog] = keep;
    let sky = 0, m = 0, s2 = 0; for (let i = 0; i < b.length; i += 4) { if (b[i] > 240 && b[i + 1] < 15 && b[i + 2] > 240) sky++; m += b[i]; s2 += b[i] * b[i]; }
    const n = b.length / 4; m /= n; return { sky, sd: Math.sqrt(s2 / n - m * m) }; });
  const g1 = await gaps();
  H.check(g1.sd > 4 && g1.sky === 0, `the lower part of the screen is all ground (${g1.sky} sky pixels, spread ${g1.sd.toFixed(1)})`);
  const g2 = await page.evaluate(() => { const t = window.__terra, z = Math.max(...t._patches().map((p) => p.z)), r = t._rings[z]; let k = 0;
    for (let i = 0; i < 25; i += 3) if (r.cellXY[i * 2] >= 0) { r.cells[i] = null; r.cellXY[i * 2] = r.cellXY[i * 2 + 1] = -1; k++; }
    if (t._extra[z]) t._extra[z].full = false; return k; }).then(async (k) => ({ k, ...(await gaps()) }));
  H.check(g2.k > 0 && g2.sky === 0, `also with ${g2.k} tiles of the finest patch gone (${g2.sky} sky pixels)`);

  // while the main level changes on a slow connection only a finer patch may be up, half faded in: it lies over the overview.
  // Unblended, its fade went into the canvas itself and the page showed through the map
  const thin = await page.evaluate(() => { const t = window.__terra, gl = t.gl, W = gl.drawingBufferWidth, h = Math.round(gl.drawingBufferHeight * .4), keep = [t._extra, t._detailMix], z = Math.max(...Object.keys(t._extra));
    t._extra = { [z]: { ...t._extra[z], mix: 0.3 } }; t._detailMix = 0; const list = t._patches().map((p) => p.a.toFixed(1)).join(); t._mat = null; t._draw();
    const b = new Uint8Array(W * h * 4); gl.readPixels(0, 0, W, h, gl.RGBA, gl.UNSIGNED_BYTE, b); [t._extra, t._detailMix] = keep; t._mat = null;
    let min = 255; for (let i = 3; i < b.length; i += 4) min = Math.min(min, b[i]); return { list, min }; });
  H.check(thin.list === '0.3' && thin.min === 255, `a finer patch alone, half faded in, leaves the canvas solid (opacity ${thin.list}, lowest alpha ${thin.min})`);

  // Dive in: one patch, nothing extra is asked for
  const dive = await page.evaluate(async () => { const t = window.__terra; t.onePatch(true); const a = t._extraLevels().length; t.suppressDetail(false); return [a, t._extraLevels().length]; });
  H.check(dive[0] === 0 && dive[1] > 0, `extra patches are off in a dive and back on the map (${dive.join(', ')})`);

  // a finer patch is drawn in front, so the eye has to be over it, also in a tall window where the eye stands far back
  const out = await page.evaluate(() => { const t = window.__terra, H0 = t._H, s0 = { ...t.s }, R = 6378137, W = 2 * Math.PI * R; let worst = 0; t._H = 1100; t._extra = { 10: { mix: 1, full: true, c: null } };
    for (const zoom of [11.5, 12, 12.4]) for (const bearing of [0, 45, 180]) { Object.assign(t.s, { zoom, pitch: 86, bearing }); t._mixLvl = 12; t._extra[10].c = t._extraC(10); const e = t._eyeInfo(t.s);
      for (const p of t._patches()) if (p.edge > 0) worst = Math.max(worst, Math.abs((e.elon + 180) / 360 - p.u) / p.h, Math.abs((1 - Math.asinh(Math.tan(e.elat * Math.PI / 180)) / Math.PI) / 2 - p.v) / p.h); }
    t._H = H0; Object.assign(t.s, s0); return worst; });
  H.check(out > 0 && out < 0.72, `the eye is over every finer patch (at most ${out.toFixed(2)} of the way to its edge)`);

  await go([79.97, 30.2], 12.6, 87);
  // sliding: a patch moves in whole cells of its mesh, so a ridge is read at the same spots and doesn't crawl
  const slip = await page.evaluate(() => { const t = window.__terra; let worst = 0;
    for (let i = 0; i < 5; i++) { t.s.lat = t.t.lat += .00137; for (const p of t._patches()) { const c = p.u / (2 * p.h / t._dg), d = p.v / (2 * p.h / t._dg); worst = Math.max(worst, Math.abs(c - Math.round(c)), Math.abs(d - Math.round(d))); } }
    return { worst, n: t._patches().length }; });
  H.check(slip.n >= 3 && slip.worst < 1e-3, `${slip.n} patches slide in whole mesh cells`);

  // a flight asks for the far ground of its landing at the start, after the ground it lands on: asked for on arrival, it came
  // 12 s late on a slow line (owner's iPhone, 23 Dec)
  await go([84.2, 29.6], 5, 35);
  const fly = await page.evaluate(async () => { const t = window.__terra, req = t.tiles.request, asked = new Map(); let landed = false; t.tiles.clearMem();
    t.tiles.request = function (z, x, y) { const k = z + '/' + x + '/' + y; if (!asked.has(k)) asked.set(k, landed); return req.call(this, z, x, y); };
    t.flyTo({ center: [86.925, 27.988], zoom: 12.4, pitch: 68, bearing: 15, duration: 1500 }); const first = [...asked.keys()].map((k) => +k.split('/')[0]);
    while (t.anim) await new Promise(requestAnimationFrame); landed = true; await new Promise((r) => setTimeout(r, 1500)); t.tiles.request = req;
    return { first, late: [...asked].filter((a) => a[1]).length }; });
  H.check(fly.first.length > 25 && fly.first.slice(0, 25).every((z) => z === 12) && fly.first.includes(10) && fly.first.includes(8), `a flight asks for all its landing's ground at the start, the near ground first (${fly.first.length} tiles)`);
  H.check(fly.late <= 2, `and next to nothing on arrival (${fly.late} tiles)`);

  // looking down from high up nothing extra is loaded or drawn
  await go([79.97, 30.2], 11, 20);
  const down = await page.evaluate(() => window.__terra._patches().length);
  H.check(down === 1, `looking down, one patch (${down})`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
