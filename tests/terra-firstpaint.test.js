// Terra fix #6 (§13 perf): the first map picture took ~9 s (cold AND warm) because the first draw waited for the
// whole mosaic chain — PNG decode + the CPU height array — before anything appeared. Now Terra draws the sky at
// once (one frame after boot, before the mosaic is up) so there is an immediate picture, and the ground draws as
// soon as the GPU texture is uploaded (the CPU height array is built afterward). The map must also go to sleep
// when nothing is moving and everything has arrived (battery / redraws-while-still).
const H = require('./harness');

H.run('terra: first picture is the sky (before the mosaic) and the loop sleeps when still', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  // the very first draw happened before ready (it was the sky), not after the whole mosaic chain
  await page.waitForFunction(() => window.__terra && window.__terra._firstDrawReady !== undefined, null, { timeout: 60000 });
  const firstWasSky = await page.evaluate(() => window.__terra._firstDrawReady === false);
  H.check(firstWasSky, 'the first map picture is drawn before the mosaic is ready (sky-first, no blank wait)');

  // the ground still comes up
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 60000 });
  H.check(true, 'the ground (mosaic) becomes ready');
  // 19 Dec (iPhone: GPU setup 1.5 s held the first picture to 3.1 s): the close-up detail program is built after the
  // first whole-range picture, not before it (it is only needed once the camera nears the ground)
  const det = await page.evaluate(() => ({ ready: window.__terra.readyAt, built: window.__terra.detailBuiltAt }));
  H.check(det.ready > 0 && (det.built == null || det.built > det.ready), `the close-up shader is taken into use only after the ground is ready (ready ${det.ready | 0} ms, shader ${det.built == null ? 'not yet' : (det.built | 0) + ' ms'})`);

  // the dark look's ground is a program of its own (22 Dec: in one program with the light one it doubled the light start)
  const rock = await page.evaluate(() => { const t = window.__terra; return t.gl.getAttachedShaders(t.pGround).some((x) => /snowStone/.test(t.gl.getShaderSource(x).replace(/^#ifdef ROCK\n[^]*?^#(else|endif)$/gm, (m) => (/^#define ROCK$/m.test(t.gl.getShaderSource(x)) ? m : '')))); });
  H.check(!rock, 'a light start does not wait for the dark ground');

  // settle on a still overview, then count draws over ~1.2 s: when nothing moves and tiles have arrived, the loop
  // must stop (a few draws from late tiles are fine; a spinning loop would be ~45+ in this window).
  await page.evaluate(() => window.__terra.jumpTo({ center: [82.5, 30.2], zoom: 6.6, pitch: 50, bearing: 0 }));
  // wait (up to 30 s) for the loop to park once the late tiles are in: a fixed 2.5 s was too short on a slow CI runner.
  // A loop that never parks times out here and fails the test
  await page.waitForFunction(() => !window.__terra._running, null, { timeout: 60000, polling: 100 });
  const n0 = await page.evaluate(() => { window.__terra.__drawCount = 0; const d = window.__terra._draw.bind(window.__terra), s = window.__terra._drawSky.bind(window.__terra); window.__terra._draw = function(){ window.__terra.__drawCount++; return d(); }; window.__terra._drawSky = function(){ window.__terra.__drawCount++; return s(); }; return 0; });
  await H.hold(page, 1200, 'counts the draws of a map at rest');
  const draws = await page.evaluate(() => window.__terra.__drawCount);
  H.check(draws <= 4, `the loop sleeps when still (${draws} draws in 1.2 s on a still overview, want <= 4 ~ 2/s)`);
  // a late tile may wake the loop for a frame or two (counted above), so check it parks again rather than sampling one instant
  const parked = await page.waitForFunction(() => !window.__terra._running, null, { timeout: 60000, polling: 50 }).then(() => true, () => false);
  H.check(parked, 'the raf loop has parked itself (not running) while still');

  // and it is taken into use once the camera goes near the ground
  await page.evaluate(() => window.__terra.jumpTo({ center: [86.925, 27.98], zoom: 12, pitch: 52, bearing: 0 }));
  await page.waitForFunction(() => { const t = window.__terra; return t.pDetail && t._det && t._det.loaded >= 16 && t._detailMix > 0.85; }, null, { timeout: 60000, polling: 200 });
  H.check(true, 'close up, the detail shader is built and the detail patch draws');
  // while the close-up shader is still being built, the wait for it must not redraw a map at rest (iPhone run, 23 Dec: 5 redraws/s)
  const idle = await page.evaluate(() => { const t = window.__terra, keep = t.pDetail, k = t._kpc, g = t.gl.getProgramParameter; let asked = 0;
    t.pDetail = null; t._kpc = { COMPLETION_STATUS_KHR: 1 }; t.gl.getProgramParameter = () => { asked++; return false; };
    t._ask = false; const later = window.setTimeout; window.setTimeout = () => 0;
    try { t._warmDetail(); return { asked, redraw: t._needDraw }; } finally { window.setTimeout = later; delete t.gl.getProgramParameter; t.pDetail = keep; t._kpc = k; } });
  H.check(idle.asked === 1 && !idle.redraw, 'waiting for the close-up shader does not redraw the map');

  // snow and stone is not built ahead of time (iPhone, 22 Dec: that work is the likely cause of two pauses while moving). The
  // first night does not wait for it either (owner, 2 Jan 2027: "very slow the first time"): the very next frame is moonlit,
  // drawn by the day's own program; the driver builds the other one behind it, and it takes over without a visible change far out
  await page.waitForFunction(() => { const t = window.__terra; for (let k = 8; k <= (t._demMaxzoom || 12); k++) if (!(t._warmedLv || {})[k]) return false; return true; }, null, { timeout: 60000, polling: 200 });
  H.check(await page.evaluate(() => !window.__terra._looks[1]), 'the dark ground is not built while the map is light');
  await page.evaluate(() => window.__terra.jumpTo({ center: [86.9, 27.95], zoom: 6, pitch: 30, bearing: 0 }));
  const sw = await page.evaluate(async () => { const t = window.__terra, g = t.gl, k = t._kpc, ask = g.getProgramParameter.bind(g), frame = () => new Promise((r) => requestAnimationFrame(r)); let busy = true, n = 0;
    const d = t._draw, px = () => { d.call(t); const o = new Uint8Array(64 * 64 * 4); g.readPixels(g.drawingBufferWidth / 2 - 32, g.drawingBufferHeight / 2 - 32, 64, 64, g.RGBA, g.UNSIGNED_BYTE, o); return o; };
    const far = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
    for (let i = 0; i < 400 && (t._needDraw || t._running); i++) await frame();
    const day = px();
    let first = null;   // noted in the frame itself: a slow machine may start the other program before the third one
    t._draw = function () { n++; d.call(this); first = first || { n, look: t._look, built: !!t._looks[1] }; };
    t._kpc = { COMPLETION_STATUS_KHR: 37297 }; g.getProgramParameter = (p, q) => (q === 37297 ? !busy : ask(p, q));
    try {
      t.setDayNight(false); for (let i = 0; i < 3; i++) await frame();
      const moon = px();
      for (let i = 0; i < 600 && !t._looks[1]; i++) await frame();
      n = 0; for (let i = 0; i < 20; i++) await frame();
      const wait = { n, look: t._look, asked: !!t._looks[1] };
      busy = false; for (let i = 0; i < 600 && t._look !== 1; i++) await frame();
      return { first, wait, look: t._look, turned: far(day, moon), jump: far(moon, px()) };
    } finally { delete t._draw; delete g.getProgramParameter; t._kpc = k; } });
  H.check(sw.first && sw.first.look === 0 && !sw.first.built && sw.turned > 40, `the first night is on the map in the next frames, with nothing built yet (${JSON.stringify(sw.first)}, colours moved by ${sw.turned})`);
  H.check(sw.wait.asked && sw.wait.n === 0 && sw.wait.look === 0, `snow and stone is built behind it without redrawing the map (${JSON.stringify(sw.wait)})`);
  H.check(sw.look === 1 && sw.jump <= 3, `and takes over far out without a visible change (${sw.jump} of 255)`);
  await page.evaluate(() => window.__terra.setDayNight(true));
  await page.waitForFunction(() => window.__terra._look === 0, null, { timeout: 60000 });

  // a dark ground that can't be built leaves the light one on the map, and the map keeps moving
  const bad = await page.evaluate(() => { const t = window.__terra, warn = console.warn; let n = 0; console.warn = () => { n++; };
    t._looks[1] = { groundP: t._progStart('broken', 'broken'), startDetail: t._looks[0].startDetail }; t._looks[1].detP = t._looks[0].detP; t._light = false;
    try { t._draw(); t._draw(); } finally { console.warn = warn; t._light = true; } return { n, look: t._look }; });
  H.check(bad.look === 0 && bad.n === 1, `a look that can't be built keeps the old one (look ${bad.look}, ${bad.n} warning)`);
  // opened dark, the day's close-up is not built; if snow and stone can't be built either, the map still gets its close-up
  const near = await page.evaluate(() => { const t = window.__terra, L = t._looks[0], keep = { ...L }, pD = t.pDetail; t._light = false; L.detP = null; L.pDetail = null; t.pDetail = null;
    const bad = t._badLook; t._badLook = -1; const wait = t._detailReady(true); t._badLook = 1; t._detailReady(true); const asked = !!L.detP;
    Object.assign(L, keep); t.pDetail = pD; t._badLook = bad; t._light = true; return { wait, asked }; });
  H.check(!near.wait && near.asked, `in the dark the day's close-up is built only when snow and stone can't be (${JSON.stringify(near)})`);
  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
