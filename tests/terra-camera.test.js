// Terra M2 free camera to ground (§13.2): the camera can descend from orbit toward standing height, a soft
// floor keeps the eye above the terrain (never underground) and eases it up over rising ground, and the view
// auto-tilts toward the horizon as it nears the ground (fully level by ~300 m). No hard zoom cap at the peaks.
const H = require('./harness');

H.run('terra: free camera to ground — soft floor + auto-tilt, never underground', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });

  // aim at Everest and request a descent far past the old zoom-16 cap
  await page.evaluate(() => window.__terra.jumpTo({ center: [86.925, 27.98], zoom: 11, pitch: 45, bearing: 0 }));
  await H.terraDrawn(page);
  const high = await page.evaluate(() => window.__terra._eyeInfo(window.__terra.s).agl);
  H.check(high > 0, `eye above ground at the overview-ish zoom (${high | 0} m)`);

  // drive the camera to the ground: ask for a very low zoom, let the spring settle under the floor
  await page.evaluate(() => window.__terra.easeTo({ zoom: 19.5, duration: 0 }));
  await H.terraDrawn(page);
  const low = await page.evaluate(() => { const t = window.__terra; return { agl: t._eyeInfo(t.s).agl, pitch: t.s.pitch, zoom: t.s.zoom }; });
  H.check(low.agl > -1, `eye never goes underground at the floor (agl ${low.agl.toFixed(1)} m)`);
  H.check(low.agl < high, `camera descended much closer to the ground (${high | 0} m -> ${low.agl.toFixed(0)} m)`);
  H.check(low.pitch > 70, `view auto-tilted toward the horizon when low (pitch ${low.pitch.toFixed(0)}°)`);

  // sweep many ground points near Everest: the floor must hold the eye above terrain everywhere (no underground)
  const worst = await page.evaluate(async () => {
    const t = window.__terra; let worst = 1e9;
    for (const [lon, lat] of [[86.9, 27.95], [86.95, 28.0], [86.88, 27.9], [87.0, 27.98], [86.92, 28.05]]) {
      t.jumpTo({ center: [lon, lat], zoom: 19, pitch: 80, bearing: 0 }); await new Promise(r => setTimeout(r, 120));
      worst = Math.min(worst, t._eyeInfo(t.s).agl);
    }
    return worst;
  });
  H.check(worst > -1, `eye stays above the ground across a low sweep (worst agl ${worst.toFixed(1)} m)`);


  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  await browser.close();

  // the finer full-size mosaic swaps in once the map is still (_idleUpgrade). It raises the ground under some low
  // eyes (here by ~3 m): the camera must lift at the swap itself, or a read before the next frame sees it underground.
  // A fresh page, with the idle swap held off so this test (not the clock) decides when it happens.
  const b2 = await H.open({ query: '?engine=terra&nofullmos', theme: 'light' }); keep(b2.browser);   // nofullmos: a slow runner could swap before the next line
  await b2.page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });
  const swapAgl = await b2.page.evaluate(async () => {
    const t = window.__terra; t._idleUpgrade = () => {}; if (t._fullMos || t._bands) return 'already swapped';
    t.jumpTo({ center: [87.0, 27.98], zoom: 19, pitch: 80, bearing: 0 });
    await t._upgradeMosaic(); let n = 0; while (t._bands && n++ < 5000) t._stepBands();
    return t._fullMos ? t._eyeInfo(t.s).agl : 'no swap';
  });
  H.check(typeof swapAgl === 'number' && swapAgl > -1, `eye stays above the ground when the finer mosaic swaps in (agl ${typeof swapAgl === 'number' ? swapAgl.toFixed(1) + ' m' : swapAgl})`);
  H.check(b2.errors.length === 0, 'swap page: no console errors' + (b2.errors.length ? ': ' + b2.errors.slice(0, 2).join(' | ') : ''));
  return b2.browser;
});
