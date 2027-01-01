// The game opens straight on the map, also for somebody who has never been here (owner, 27 Dec 2026: "directly open on the
// map view"). Opened as a visitor, not as a test, because tests skip the opening's drift and
// how-to cards. The aeroplane window that used to open the game is gone (it is in the history: docs/technical-design.md).
//   SHOTS=1 node opens-on-map.test.js      full-size screenshots (deviceScaleFactor 2)
const H = require('./harness');
const fs = require('fs');
const { PNG } = require('pngjs');

H.run('opens on the map: first visit, how-to cards, no jump', async (keep) => {
  const dpr = process.env.SHOTS ? 2 : 1;
  for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['laptop', { width: 1440, height: 900 }]]) {
    const { page, browser, errors } = await H.open({ visitor: true, theme: 'light', query: '?engine=default', viewport, dpr });
    keep(browser);
    const t0 = Date.now(), coach = await page.waitForSelector('#lp-coach', { timeout: 120000 }).then(() => true, () => false);
    H.check(coach, `${name}: a first visitor gets the short how-to on the map (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    const png = PNG.sync.read(fs.readFileSync(await H.shot(page, `opens-on-map-${name}`))), seen = new Set();
    // only the bare map between the bar and the how-to: a blank screen has one colour there
    for (let y = png.height * .15 | 0; y < png.height * .5; y += 3) for (let x = 0; x < png.width; x += 3) { const i = (y * png.width + x) * 4; seen.add((png.data[i] >> 3) << 10 | (png.data[i + 1] >> 3) << 5 | png.data[i + 2] >> 3); }
    H.check(seen.size > 40, `${name}: the map is drawn, not a blank screen (${seen.size} colours)`);
    // both how-to cards stay whole on the screen and clear of the strip and the buttons (owner, 27 Dec)
    for (const step of [1, 2]) {
      await page.waitForFunction(() => document.getElementById('lp-coach').getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 60000 });
      if (step === 2) await H.shot(page, `opens-on-map-${name}-2`); else await H.shot(page, `opens-on-map-${name}`);
      const hit = await page.evaluate(() => { const c = document.getElementById('lp-coach').getBoundingClientRect(), out = [];
        if (c.left < 0 || c.right > innerWidth || c.top < 0) out.push('the screen edge');
        for (const e of document.querySelectorAll('#lp-route, #home .se-field, #home .bar button, #map-reset, #home .terra-attrib')) { const r = e.getBoundingClientRect();
          if (r.width && r.left < c.right + 4 && r.right > c.left - 4 && r.top < c.bottom + 4 && r.bottom > c.top - 4) out.push(e.id || e.className); }
        return out; });
      H.check(hit.length === 0, `${name}: how-to card ${step} covers no control` + (hit.length ? ': ' + hit.join(', ') : ''));
      if (step === 1) await page.evaluate(() => document.querySelector('#lp-coach button').click());
    }
    if (name === 'laptop') H.check(await page.evaluate(() => document.querySelectorAll('h1').length === 1 && document.getElementById('home-brand').matches('h1')), 'the map has one page heading');
    H.check(errors.length === 0, `${name}: no console errors` + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    await browser.close();
  }
  {  // a quick tap on a place, before the how-to: the postcard has the screen to itself, and the how-to comes once it is closed
    const { page, browser } = await H.open({ visitor: true, theme: 'light', query: '?engine=default' }); keep(browser);
    await page.waitForFunction(() => typeof vpMarkerEls !== 'undefined' && vpMarkerEls.kalapatthar, null, { timeout: 60000 });
    await page.evaluate(() => { window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); vpMarkerEls.kalapatthar.click(); });
    await page.waitForFunction(() => !document.getElementById('lp-card').hidden, null, { timeout: 60000 });
    await H.hold(page, 5000, 'the how-to used to come 2.6 s after the map was up');
    const howTo = () => page.evaluate(() => { const c = document.getElementById('lp-coach'); return !!c && c.getClientRects().length > 0; });
    H.check(!(await howTo()), 'the how-to does not open over a postcard');
    await page.evaluate(() => document.getElementById('lp-card-close').click());
    H.check(await page.waitForSelector('#lp-coach', { timeout: 60000 }).then(() => true, () => false), 'it comes once the postcard is closed');
    await page.evaluate(() => vpMarkerEls.kalapatthar.click()); await page.waitForFunction(() => !document.getElementById('lp-card').hidden, null, { timeout: 60000 });
    H.check(!(await howTo()), 'a how-to that is already up makes way for a postcard');
    await browser.close();
  }
  // the ground may be up before landing.js arrives: the map must stand in its place already then
  const { page, browser } = await H.open({ visitor: true, theme: 'light', query: '?engine=terra&test' }); keep(browser);
  await page.route('**/src/landing.js', async (r) => { await new Promise((k) => setTimeout(k, 4000)); await r.continue(); }); await page.reload({ waitUntil: 'commit' });
  const early = await (await page.waitForFunction(() => typeof map !== 'undefined' && map && map.ready && [map.getZoom(), map.getCenter().lng, !!window.__landing], null, { timeout: 60000 })).jsonValue();
  await page.waitForFunction(() => window.__landing, null, { timeout: 60000 });
  const home = await page.evaluate(() => { const c = window.__landing.startCam(); return [c.zoom, c.center[0]]; });
  H.check(!early[2] && Math.abs(early[0] - home[0]) < .02 && Math.abs(early[1] - home[1]) < .2, `the map never jumps into place (zoom ${early[0].toFixed(2)} before the last script, ${home[0].toFixed(2)} after)`);
  H.check(!(await page.evaluate(() => document.cookie)), 'no cookie is set');
  return browser;
});
