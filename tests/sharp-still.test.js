// Sharp when still, budgeted while moving (Swarm study, 18 Dec). A settled panorama is drawn at the screen's own
// resolution (up to 3x, 8.3 M px); while the view moves, frames use the 4.2 M px budget scaled by an adaptive
// factor; one sharp frame follows the settle.
const H = require('./harness');

H.run('sharp-still: full resolution at rest, budget while moving', async (keep) => {
  // the adaptive step is pure: check it in the page without any GL
  let { page, browser, errors } = await H.open({ theme: 'light', noMap: true, query: '?pano=1', dpr: 3, viewport: { width: 390, height: 844 } });
  keep(browser);
  const steps = await page.evaluate(() => {
    const f = window.__game.panoMoveStep, n = (v) => Array(30).fill(v), st = (level, good = 0, ceil = 0, up = false) => ({ level, good, ceil, up });
    let r = st(0), seq = [];
    // a phone that can't hold the target at full size: down, then three good windows step back up, then it fails
    // again right after the step up, so that level is remembered and it stays one down
    for (const ms of [25, 16.7, 16.7, 16.7, 25, 16.7, 16.7, 16.7, 16.7]) { r = f(r, n(ms)); seq.push(r.level); }
    return {
      slow: f(st(0), n(19)).level,             // over the 18 ms target: one level down
      hold: f(st(1), n(17.8)).level,           // between the two thresholds: hold
      at60: f(st(1, 2), n(16.7)).level,        // a 60 Hz screen at its own rate recovers (third good window)
      wait: f(st(1, 1), n(16.7)).level,        // ...but only after three windows in a row
      few: f(st(0), Array(10).fill(40)).level, // needs 30 samples
      floor: f(st(3), n(40)).level, top: f(st(0, 5), n(5)).level,
      seq: seq.join(''),
    };
  });
  H.check(steps.slow === 1 && steps.hold === 1 && steps.at60 === 0 && steps.wait === 1 && steps.few === 0 && steps.floor === 3 && steps.top === 0,
    `adaptive step: slow frames step down, 60 Hz frames step up after 3 windows, steady holds, needs 30 samples, stops at the ends (${JSON.stringify(steps)})`);
  H.check(steps.seq === '111011111', `a level that fails right after a step up is remembered, so it doesn't flip back and forth (levels ${steps.seq})`);

  // phone at dpr 3: the still view is drawn at 3x, exactly the screen's pixels (was 2x)
  await H.enter(page, 'pangarchulla');
  await page.waitForFunction(() => window.__game.glStill(), null, { timeout: 60000 });
  let b = await page.evaluate(() => ({ ...window.__game.glBufferSize(), cw: document.getElementById('gl').getBoundingClientRect().width }));
  H.check(b.w === Math.round(b.cw * 3), `phone @3: settled view drawn at ${b.w} px wide for ${b.cw} css px (3x)`);
  await H.shot(page, 'sharp-still-phone');
  // while moving, a phone draws at 2x (the old size), not 3x: smoothness first. The old engine only: the tiles stay sharp in a turn (pano-slide.test.js)
  const phoneMove = await page.evaluate(() => new Promise((res) => {
    const g = window.__game; let n = 0, worst = 0;
    const tick = () => { g.view.heading += 0.003; g.onViewChanged(); requestAnimationFrame(() => {
      if (!g.glStill()) worst = Math.max(worst, g.glBufferSize().w); if (++n < 8) tick(); else res(worst);
    }); };
    tick();
  }));
  H.check(phoneMove > 0 && phoneMove <= Math.round(b.cw * 2) + 1, `phone @3: moving frames drawn at 2x (${phoneMove} px wide)`);
  H.check(errors.length === 0, 'phone: no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();

  // the tiles everyone gets rest at the screen's own pixels too
  for (const [dpr, width, height] of [[3, 390, 844], [2, 1600, 900]]) {
    const t = await H.open({ theme: 'light', noMap: true, dpr, viewport: { width, height } }); keep(t.browser);
    await H.enter(t.page, 'pangarchulla'); await H.panoDrawn(t.page);
    const r = await t.page.evaluate(() => ({ ...window.__game.glBufferSize(), slides: GLPano.slides, cw: document.getElementById('gl').getBoundingClientRect().width }));
    H.check(r.slides && r.w === Math.round(r.cw * dpr), `tiles @${dpr}: at rest ${r.w} px wide for ${r.cw} css px`);
    await t.browser.close();
  }

  // laptop at dpr 2: 1600×900 css is 5.8 M px still; moving frames stay within the 4.2 M budget, then sharp again
  ({ page, browser, errors } = await H.open({ theme: 'light', noMap: true, query: '?pano=1', dpr: 2, viewport: { width: 1600, height: 900 } }));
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
  // the sharp frame is a real picture: hiding the GL canvas must change the screen a lot (fails on a blank canvas,
  // even with the sky-coloured page and the HTML labels still there)
  const a = await H.pixels(page);
  await page.evaluate(() => { document.getElementById('gl').style.visibility = 'hidden'; });
  const z = await H.pixels(page);
  await page.evaluate(() => { document.getElementById('gl').style.visibility = ''; });
  let diff = 0, n = 0;
  for (let y = 0; y < a.height; y += 8) for (let x = 0; x < a.width; x += 8) { const p = a.px(x, y), q = z.px(x, y); diff += Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]); n++; }
  H.check(diff / n > 30, `after the turn settles, a sharp full-resolution frame of terrain is drawn (GL canvas changes the screen by ${(diff / n).toFixed(0)} per pixel)`);
  H.check(errors.length === 0, 'laptop: no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
  return null;
});
