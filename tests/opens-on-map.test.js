// The game opens straight on the map, also for somebody who has never been here (owner, 27 Dec 2026: "directly open on the
// map view"). Opened as a visitor, not as a test, because tests never got the window anyway. On the old code the cabin is up.
//   SHOTS=1 node opens-on-map.test.js      full-size screenshots (deviceScaleFactor 2)
const H = require('./harness');
const fs = require('fs');
const { PNG } = require('pngjs');

H.run('opens on the map: first visit, wordmark, ?intro', async (keep) => {
  const dpr = process.env.SHOTS ? 2 : 1;
  const cabin = (page) => page.evaluate(() => !document.getElementById('lp-cabin').hidden);
  for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['laptop', { width: 1440, height: 900 }]]) {
    // note every moment the cabin is shown, not only the state at the end
    const { page, browser, errors } = await H.open({ visitor: true, theme: 'light', query: '?engine=default', viewport, dpr,
      init: () => { window.__sawCabin = false; const look = () => { const c = document.getElementById('lp-cabin'); if (c && !c.hidden) window.__sawCabin = true; requestAnimationFrame(look); }; look(); } });
    keep(browser);
    const t0 = Date.now(), coach = await page.waitForSelector('#lp-coach', { timeout: 120000 }).then(() => true, () => false);
    H.check(coach, `${name}: a first visitor gets the short how-to on the map (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    H.check(!(await page.evaluate(() => window.__sawCabin)), `${name}: the window seat never shows`);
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
        for (const e of document.querySelectorAll('#lp-route, #home .bar button, #map-reset, #home .terra-attrib')) { const r = e.getBoundingClientRect();
          if (r.width && r.left < c.right + 4 && r.right > c.left - 4 && r.top < c.bottom + 4 && r.bottom > c.top - 4) out.push(e.id || e.className); }
        return out; });
      H.check(hit.length === 0, `${name}: how-to card ${step} covers no control` + (hit.length ? ': ' + hit.join(', ') : ''));
      if (step === 1) await page.evaluate(() => document.querySelector('#lp-coach button').click());
    }
    if (name === 'laptop') { await page.evaluate(() => document.getElementById('home-brand').click()); H.check(await cabin(page), 'the wordmark still goes back to the window'); }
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
  const { page, browser } = await H.open({ visitor: true, theme: 'light', query: '?engine=default&intro' }); keep(browser);
  H.check(await cabin(page), '?intro still shows the window');
  return browser;
});
