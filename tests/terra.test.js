// Terra map engine (?engine=terra): the whole range draws from the bundled mosaic with no MapLibre and
// no tile streaming, project() is sane, and the spring camera responds to wheel and drag. Light + dark shots saved.
const fs = require('fs');
const H = require('./harness');

H.run('terra: overview renders, no maplibre, camera + project work', async (keep) => {
  const { page, browser, errors, requests } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);

  H.check(await page.evaluate(() => window.ENGINE_TERRA === true), 'ENGINE_TERRA flag is on');
  H.check(await page.evaluate(() => typeof maplibregl === 'undefined'), 'MapLibre was not loaded');

  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 30000 });
  H.check(true, 'Terra mosaic ready');

  // one finished picture from the bundle: the overview needs no terrarium tile requests
  H.check(requests.length === 0, 'no tile streaming for the overview' + (requests.length ? ': ' + requests.length : ''));

  // force a synchronous draw (the engine sleeps when settled; no preserveDrawingBuffer) then sample the frame.
  // SwiftShader can drop the very first context on a cold launch; the engine self-restores, so allow one recovery.
  let lost = await page.evaluate(() => { const t = window.__terra; t._needDraw = true; t._mat = null; t._draw(); t._drawOverlay(); return t.gl.isContextLost(); });
  if (lost) { await page.waitForFunction(() => window.__terra && window.__terra.ready && !window.__terra.gl.isContextLost(), null, { timeout: 10000 });
    lost = await page.evaluate(() => { const t = window.__terra; t._needDraw = true; t._mat = null; t._draw(); t._drawOverlay(); return t.gl.isContextLost(); }); }
  H.check(!lost, 'GL context healthy after a draw (self-restored if the cold context dropped)');
  const pic = await H.pixels(page);
  // the ink-&-mist terrain is deliberately pale, so relief lives in a narrow light band; a handful of
  // fixed points can all land on the same tone. Grid-sample the terrain area and measure the spread.
  const lum = [];
  for (let y = 60; y < 440; y += 20) for (let x = 120; x < 1210; x += 40) { const [r, g, b] = pic.px(x, y); lum.push(0.299 * r + 0.587 * g + 0.114 * b); }
  const spread = Math.max(...lum) - Math.min(...lum);
  H.check(spread > 10, `terrain has relief across the frame (luma spread ${spread.toFixed(0)})`);

  // project() a viewpoint lands inside the viewport
  const p = await page.evaluate(() => window.__terra.project([86.8285, 27.9957]));
  H.check(p.x > 0 && p.x < 1330 && p.y > 0 && p.y < 640, `project(Kala Patthar) on screen (${p.x | 0}, ${p.y | 0})`);

  // the data-source credit is shown (M1 parity with MapLibre's attribution control)
  const attrib = await page.evaluate(() => { const a = document.querySelector('.terra-attrib .tx'); return a ? a.textContent : ''; });
  H.check(/AWS Terrain Tiles/.test(attrib) && /Natural Earth/.test(attrib), `attribution credit shown (${attrib.slice(0, 32)}…)`);

  // wheel zoom and drag pan change the camera without error
  const z0 = await page.evaluate(() => window.__terra.s.zoom);
  await page.mouse.move(665, 320); await page.mouse.wheel(0, -500);
  // the drawn zoom eases toward the wheel's target; wait for it (a fixed 600 ms was too short at CI frame rates)
  const zoomed = await page.waitForFunction((z0) => window.__terra.s.zoom > z0 + 0.3, z0, { timeout: 15000, polling: 50 }).then(() => true, () => false);
  const z1 = await page.evaluate(() => window.__terra.s.zoom);
  H.check(zoomed && z1 > z0 + 0.3, `wheel zoomed in (${z0.toFixed(2)} -> ${z1.toFixed(2)})`);
  const c0 = await page.evaluate(() => window.__terra.s.lon);
  await page.mouse.move(600, 300); await page.mouse.down(); await page.mouse.move(820, 340, { steps: 8 }); await page.mouse.up(); await H.terraIdle(page);
  const c1 = await page.evaluate(() => window.__terra.s.lon);
  H.check(Math.abs(c1 - c0) > 0.2, `drag panned the centre (lon ${c0.toFixed(2)} -> ${c1.toFixed(2)})`);

  await page.evaluate(() => { window.__terra._needDraw = true; window.__terra._mat = null; window.__terra._draw(); window.__terra._drawOverlay(); });
  const shot = await H.shot(page, 'terra-light');
  H.check(fs.existsSync(shot), 'light screenshot written: ' + shot);

  // regression: the engine inits behind the cabin and is revealed later; a size change after the loop has
  // settled must redraw (not leave a blank map with the markers frozen at the centre). No forced _draw here.
  await page.evaluate(() => { document.getElementById('map').style.display = 'none'; });
  await H.hold(page, 250, 'the map stays hidden for a moment');
  await page.evaluate(() => { document.getElementById('map').style.display = ''; });
  await H.terraAsleep(page);   // not terraDrawn: that one asks for a redraw itself
  const pic2 = await H.pixels(page);
  const lum2 = [];
  for (let y = 60; y < 440; y += 20) for (let x = 120; x < 980; x += 40) { const [r, g, b] = pic2.px(x, y); lum2.push(0.299 * r + 0.587 * g + 0.114 * b); }
  const spread2 = Math.max(...lum2) - Math.min(...lum2);
  H.check(spread2 > 10, `terrain redraws after the map is revealed (reveal luma spread ${spread2.toFixed(0)})`);

  // regression: zooming all the way out (the cabin scroll used to do this, with the cursor in a corner) must keep the
  // range filling the screen, never shrink it to a small rectangle slid into a corner.
  await page.mouse.move(4, 4); for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 800); await H.hold(page, 60, 'the pace of a person scrolling'); }
  await H.terraDrawn(page);
  const fit = await page.evaluate(() => { const t = window.__terra, a = t.art, tl = t.unproject(0, t._H * 0.5), br = t.unproject(t._W, t._H);
    return { tl, br, a, zoom: t.s.zoom, min: t.minZoom }; });
  H.check(fit.zoom >= fit.min - 1e-6 && fit.tl[0] >= fit.a[0][0] - 0.05 && fit.br[0] <= fit.a[1][0] + 0.05 && fit.br[1] >= fit.a[0][1] - 0.05,
    `zoomed fully out, the screen stays inside the range picture (zoom ${fit.zoom.toFixed(2)}, lon ${fit.tl[0].toFixed(1)}..${fit.br[0].toFixed(1)}, bottom lat ${fit.br[1].toFixed(1)})`);
  await page.evaluate(() => window.__terra.jumpTo({ center: [60, 45], zoom: 2 }));
  const cl = await page.evaluate(() => { const s = window.__terra.s, a = window.__terra.art; return s.lon > a[0][0] && s.lon < a[1][0] && s.lat > a[0][1] && s.lat < a[1][1]; });
  H.check(cl, 'a jump far outside the range is pulled back inside it');

  // selecting a viewpoint flies without error
  await page.evaluate(() => window.__game.selectVp(window.__game.VIEWPOINTS[3]));
  await H.terraIdle(page);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
