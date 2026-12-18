// Sharp when still, budgeted while moving (Swarm study, 18 Dec). A settled panorama is drawn at the screen's own
// resolution (up to 3x, 8.3 M px); while the view moves, frames use the 4.2 M px budget scaled by an adaptive
// factor; one sharp frame follows the settle.
const H = require('./harness');

H.run('sharp-still: full resolution at rest, budget while moving', async (keep) => {
  // the adaptive step is pure: check it in the page without any GL
  let { page, browser, errors } = await H.open({ theme: 'light', noMap: true, dpr: 3, viewport: { width: 390, height: 844 } });
  keep(browser);
  const steps = await page.evaluate(() => {
    const f = window.__game.panoMoveStep, n = (v) => Array(30).fill(v);
    return { slow: f(0, n(30)), fast: f(2, n(8)), ok: f(1, n(16)), few: f(0, Array(10).fill(40)), floor: f(3, n(40)), top: f(0, n(5)) };
  });
  H.check(steps.slow === 1 && steps.fast === 1 && steps.ok === 1 && steps.few === 0 && steps.floor === 3 && steps.top === 0,
    `adaptive step: slow frames step down, fast step up, steady holds, needs 30 samples, stops at the ends (${JSON.stringify(steps)})`);

  // phone at dpr 3: the still view is drawn at 3x, exactly the screen's pixels (was 2x)
  await H.enter(page, 'pangarchulla');
  await page.waitForFunction(() => window.__game.glStill(), null, { timeout: 30000 });
  let b = await page.evaluate(() => ({ ...window.__game.glBufferSize(), cw: document.getElementById('gl').getBoundingClientRect().width }));
  H.check(b.w === Math.round(b.cw * 3), `phone @3: settled view drawn at ${b.w} px wide for ${b.cw} css px (3x)`);
  await H.shot(page, 'sharp-still-phone');
  H.check(errors.length === 0, 'phone: no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();

  // laptop at dpr 2: 1600×900 css is 5.8 M px still; moving frames stay within the 4.2 M budget, then sharp again
  ({ page, browser, errors } = await H.open({ theme: 'light', noMap: true, dpr: 2, viewport: { width: 1600, height: 900 } }));
  keep(browser);
  await H.enter(page, 'pangarchulla', 300000);
  await page.waitForFunction(() => window.__game.glStill(), null, { timeout: 60000 });
  const still = await page.evaluate(() => window.__game.glBufferPixels());
  const moving = await page.evaluate(() => new Promise((res) => {
    const g = window.__game; let n = 0, worst = 0, sawMoving = false;
    const tick = () => { g.view.heading += 0.003; g.onViewChanged(); requestAnimationFrame(() => {
      const px = g.glBufferPixels(); if (!g.glStill()) { sawMoving = true; worst = Math.max(worst, px); }
      if (++n < 12) tick(); else res({ worst, sawMoving });
    }); };
    tick();
  }));
  H.check(still === 3200 * 1800, `laptop @2: settled view drawn at full resolution (${(still / 1e6).toFixed(2)} M px)`);
  H.check(moving.sawMoving && moving.worst > 0 && moving.worst <= 4.2e6 + 1e4, `while turning, frames stay within the budget (${(moving.worst / 1e6).toFixed(2)} M px)`);
  await page.waitForFunction(() => window.__game.glStill() && window.__game.glBufferPixels() === 3200 * 1800, null, { timeout: 60000, polling: 100 });
  H.check(true, 'after the turn settles, one sharp full-resolution frame is drawn again');
  // and it is a real picture, not a blank frame
  const img = await H.pixels(page), ls = [];
  for (let y = 0; y < img.height; y += 16) for (let x = 0; x < img.width; x += 16) { const c = img.px(x, y); ls.push(c[0] + c[1] + c[2]); }
  ls.sort((a, c) => a - c);
  H.check(ls[Math.floor(ls.length * 0.95)] - ls[Math.floor(ls.length * 0.05)] > 120, 'the sharp frame shows terrain (tone spread)');
  H.check(errors.length === 0, 'laptop: no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
  return null;
});
