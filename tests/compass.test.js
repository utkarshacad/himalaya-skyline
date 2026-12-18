// The panorama's degree strip (owner, 15 Dec): taller and easier to read, and a press on its left or right end turns the
// view that way (by half the field of view). The corner controls sit above it.
const H = require('./harness');
const lum = (c) => .299 * c[0] + .587 * c[1] + .114 * c[2];
const deg = (r) => r * 180 / Math.PI;
const dd = (a, b) => ((deg(a - b) % 360) + 540) % 360 - 180;

H.run('compass: a taller degree strip whose ends turn the view', async (keep) => {
  for (const theme of ['light', 'dark']) {
    const { page, browser, errors } = await H.open({ theme, noMap: true, viewport: { width: 1330, height: 760 } });
    keep(browser);
    await H.enter(page, 'pangarchulla');
    await page.waitForTimeout(600);
    const box = await page.evaluate(() => { const r = (id) => document.getElementById(id).getBoundingClientRect();
      const c = r('compass-c'), L = r('cmp-left'), R = r('cmp-right'), br = document.querySelector('.c-br').getBoundingClientRect();
      return { h: c.height, bottom: c.bottom, L: [L.left, L.width, L.height], R: [R.right, R.width], brBottom: br.bottom, top: c.top, H: innerHeight, W: innerWidth }; });
    H.check(box.h >= 44, `${theme}: the strip is taller (${box.h} px, was 30)`);
    H.check(box.L[0] <= 1 && box.L[1] >= 60 && box.L[2] >= 44 && box.R[0] >= box.W - 1 && box.R[1] >= 60, `${theme}: both ends are buttons as tall as the strip and at least 60 px wide`);
    H.check(box.brBottom <= box.top, `${theme}: the corner controls sit above the strip (${box.brBottom.toFixed(0)} <= ${box.top.toFixed(0)})`);

    // the degrees are drawn: ink (light) or bright marks (dark) in the middle of the strip; none on a blank screen
    const img = await H.pixels(page); let marks = 0, n = 0;
    for (let y = Math.round(box.top + 8); y < box.bottom - 2; y += 2) for (let x = 120; x < box.W - 120; x += 2) { n++; const l = lum(img.px(x, y)); if (theme === 'light' ? l < 140 : l > 110) marks++; }
    H.check(marks / n > 0.01, `${theme}: degree marks and numbers are drawn (${(marks / n * 100).toFixed(1)}% of the strip)`);

    const h0 = await page.evaluate(() => window.__game.view.heading), fov = await page.evaluate(() => window.__game.view.hfov);
    // wait for the turn to land, not a fixed time: a CI runner draws software WebGL slowly
    const landed = (want) => page.waitForFunction((w) => Math.abs(((window.__game.view.heading - w) * 180 / Math.PI % 360 + 540) % 360 - 180) < 0.5, want, { timeout: 30000, polling: 100 }).catch(() => {});
    await page.click('#cmp-right'); await landed(h0 + fov / 2);
    const h1 = await page.evaluate(() => window.__game.view.heading);
    H.check(Math.abs(dd(h1, h0) - deg(fov) / 2) < 1, `${theme}: the right end turns right by half the view (${dd(h1, h0).toFixed(1)}°, want ${(deg(fov) / 2).toFixed(1)}°)`);
    await page.click('#cmp-left'); await landed(h0);
    const h2 = await page.evaluate(() => window.__game.view.heading);
    H.check(Math.abs(dd(h2, h0)) < 1, `${theme}: the left end turns back (${dd(h2, h0).toFixed(1)}° from the start)`);
    await page.mouse.move(box.W - 30, box.bottom - 20); await page.waitForTimeout(400);
    await H.shot(page, `compass-${theme}`);
    H.check(errors.length === 0, `${theme}: no console errors` + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    await browser.close();
  }
});
