// Dive in, mist veil (owner's pick 18 Dec, M4): as the camera nears the ground, a veil of the panorama's own mist rises
// over the coarse map (no grey map, no flat black or washed frames on show), then the ranges sweep in through it.
// &dive=grey keeps the old look (map greys itself, no veil). Terra, light and dark; counted per frame, never timed.
const H = require('./harness');
const VP = { width: 800, height: 500 };

async function dive(theme, query) {
  const { page, browser, errors } = await H.open({ theme, query: '?engine=terra&nointro' + query, viewport: VP });
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 120000 });
  await page.evaluate(() => vpMarkerEls.kalapatthar.click());
  await page.waitForFunction(() => !document.getElementById('lp-card').hidden, null, { timeout: 60000 });
  await page.waitForFunction(() => { const w = window.__game.warmState(); return w && w.id === 'kalapatthar' && w.ready; }, null, { timeout: 240000, polling: 200 });
  await page.evaluate(() => {
    const R = window.__R = { t0: performance.now(), f: [] }, gl = document.getElementById('gl');
    (function tick() {
      const m = /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(gl.style.background || '');
      R.f.push({ veil: m ? +m[4] : 0, rgb: m ? [+m[1], +m[2], +m[3]] : null, sweep: GLPano.sweep, grade: MAP_GRADE });
      const d = window.__game.diveStats(); if (!(d && d.total && d.tap > R.t0)) requestAnimationFrame(tick);
    })();
  });
  await page.click('#lp-dive-btn', { timeout: 120000 });
  await page.waitForFunction(() => { const d = window.__game.diveStats(); return d && d.total && d.tap > window.__R.t0; }, null, { timeout: 240000, polling: 200 });
  const r = await page.evaluate(() => ({ f: window.__R.f, ok: window.__game.diveStats().ok, bgAfter: document.getElementById('gl').style.background,
    mist: GL_THEMES[PREFS.theme === 'dark' ? 'dark' : panoLightLook() === 'paper' ? 'light' : 'dawn'].mist }));
  return { page, browser, errors, r };
}

H.run('dive-mist: a veil of the panorama mist hides the coarse map, then the ranges sweep in', async (keep) => {
  for (const theme of ['light', 'dark']) {
    const { page, browser, errors, r } = await dive(theme, '');
    keep(browser);
    const f = r.f, n = parseInt(r.mist.slice(1), 16), mist = [n >> 16, (n >> 8) & 255, n & 255];
    const firstSweep = f.findIndex((x) => x.sweep > 0.002), veiled = f.filter((x) => x.veil > 0);
    let drops = 0; for (let i = 1; i < f.length; i++) if (f[i].veil < f[i - 1].veil - 1e-3 && f[i].sweep !== null) drops++;
    H.check(r.ok, `${theme}: the dive ends in the panorama`);
    H.check(veiled.length >= 2 && veiled.every((x) => x.rgb.join() === mist.join()), `${theme}: the veil is the panorama's mist colour ${r.mist} (${veiled.length} veiled frames)`);
    H.check(firstSweep > 0 && f[firstSweep].veil >= 0.9, `${theme}: the veil is full (${firstSweep > 0 ? f[firstSweep].veil : '-'}) before the ranges start to sweep in`);
    H.check(drops === 0, `${theme}: the veil only thickens until the panorama is in (${drops} drops)`);
    H.check(f.every((x) => !x.grade), `${theme}: the map is never greyed`);
    H.check(r.bgAfter === '', `${theme}: the veil is cleared once the panorama has landed`);
    const shot = await H.pixels(page), lum = [];
    for (let y = 80; y < VP.height - 60; y += 6) for (let x = 0; x < VP.width; x += 6) { const p = shot.px(x, y); lum.push(0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]); }
    const mean = lum.reduce((a, b) => a + b, 0) / lum.length, sd = Math.sqrt(lum.reduce((a, b) => a + (b - mean) ** 2, 0) / lum.length);
    H.check(sd > 12, `${theme}: the landed panorama is a picture, not a flat screen (luma spread ${sd.toFixed(1)})`);
    await H.shot(page, `dive-mist-${theme}`);
    // the way back: the panorama sinks into the same mist (sky first, nearest ranges last), then the mist thins off the map
    await page.evaluate(() => {
      const B = window.__B = { f: [], done: false }, gl = document.getElementById('gl'), play = document.getElementById('play');
      (function tick() {
        const m = /rgba\(\d+, \d+, \d+, ([\d.]+)\)/.exec(gl.style.background || '');
        B.f.push({ veil: m ? +m[1] : 0, sweep: GLPano.sweep, sky: GLPano.skyAlpha, grade: MAP_GRADE, gone: play.classList.contains('fade') });
        if (play.classList.contains('fade') && !gl.style.background) B.done = true; else requestAnimationFrame(tick);
      })();
    });
    await page.evaluate(() => document.getElementById('to-map').click());
    await page.waitForFunction(() => window.__B.done, null, { timeout: 240000, polling: 200 });
    const b = await page.evaluate(() => window.__B.f), sunk = b.filter((x) => x.sweep != null && x.veil >= 0.9);
    let up = 0; for (let i = 1; i < sunk.length; i++) if (sunk[i].sweep > sunk[i - 1].sweep + 1e-6) up++;
    const thin = b.filter((x) => x.sweep == null || x.sweep <= 0.002).map((x) => x.veil).filter((v) => v > 0);
    let rise = 0; for (let i = 1; i < thin.length; i++) if (thin[i] > thin[i - 1] + 1e-3) rise++;
    H.check(sunk.length >= 2 && up === 0, `${theme} way back: the ranges sink into a full veil, farthest first (${sunk.length} frames, ${up} reversals)`);
    H.check(rise === 0, `${theme} way back: then the veil only thins (${thin.length} frames)`);
    H.check(b.every((x) => !x.grade), `${theme} way back: the map is never greyed`);
    H.check(await page.evaluate(() => !document.getElementById('home').classList.contains('gone') && map.getZoom() < 14), `${theme} way back: the map is back and rising`);
    H.check(errors.length === 0, `${theme}: no console errors` + (errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''));
    await browser.close();
  }
  // the old look stays one switch away
  const { browser, errors, r } = await dive('light', '&dive=grey');
  keep(browser);
  H.check(r.f.every((x) => x.veil === 0) && r.f.some((x) => x.grade > 0.5), '&dive=grey: no veil, the map greys itself as before');
  H.check(errors.length === 0, '&dive=grey: no console errors');
  return browser;
});
