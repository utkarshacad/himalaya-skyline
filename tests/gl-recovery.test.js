// The phone takes a page's drawing surface away when the app goes to the background (iPhones do this a lot), and gives
// it back later. Quality review 13 Dec 2026: the cabin window and the fly-up warp did not recover (the page stayed
// without a shader program), and the panorama's frame loop kept running on the home map.
// Checks: after losing and restoring the context, the cabin and the fly-up each have their program again; the
// panorama frame loop sleeps on the home map, wakes when a panorama opens and sleeps again on the way back.
const H = require('./harness');

// lose the canvas's context, wait for it to be given back, report whether a shader program is current again (and the fly-up's own flag)
async function loseAndRestore(page, sel) {
  return page.evaluate((sel) => new Promise((res) => {
    const cv = document.querySelector(sel), gl = cv.getContext('webgl2'), ext = gl.getExtension('WEBGL_lose_context');
    if (!ext) return res({ err: 'no WEBGL_lose_context' });
    let t = 0;
    cv.addEventListener('webglcontextrestored', () => {
      // give the page's own handler (and one frame) time to rebuild, then look
      setTimeout(() => res({ lostBefore: true, program: !!gl.getParameter(gl.CURRENT_PROGRAM), lost: gl.isContextLost(), flyLost: typeof flyGL !== 'undefined' && flyGL() ? flyGL().lost : null }), 600);
    }, { once: true });
    cv.addEventListener('webglcontextlost', () => { t = 1; setTimeout(() => ext.restoreContext(), 100); setTimeout(() => res({ err: 'never restored (the page did not let it come back)' }), 8000); }, { once: true });
    ext.loseContext();
    setTimeout(() => { if (!t) res({ err: 'never lost' }); }, 5000);
  }), sel);
}

H.run('gl-recovery: lost drawing surfaces come back; the panorama loop sleeps at home', async (keep) => {
  // 1. the cabin window on the title screen
  const c = await H.open({ theme: 'light', query: '?intro', viewport: { width: 1000, height: 700 } });
  keep(c.browser);
  await c.page.waitForFunction(() => { const e = document.getElementById('lp-cabin'); return e && !e.hidden && document.getElementById('lc-gl').width > 0; }, null, { timeout: 90000, polling: 200 });
  const r1 = await loseAndRestore(c.page, '#lc-gl');
  H.check(!r1.err && r1.program && !r1.lost, 'the cabin window has its shader program again after a lost context' + (r1.err ? ': ' + r1.err : ''));
  H.check(c.errors.length === 0, 'cabin: no console errors' + (c.errors.length ? ': ' + c.errors.slice(0, 3).join(' | ') : ''));
  await c.browser.close();

  // 2. the fly-up warp inside the panorama; and the frame loop
  const { page, browser, errors } = await H.open({ theme: 'light', query: '?engine=terra', viewport: { width: 1100, height: 700 } });
  keep(browser);
  await page.waitForFunction(() => typeof map !== 'undefined' && map && map.isTerra, null, { timeout: 90000, polling: 200 });
  await page.waitForTimeout(1500);
  H.check(await page.evaluate(() => typeof window.__game.tickAsleep === 'function' && window.__game.tickAsleep()), 'on the home map the panorama frame loop sleeps');

  await H.enter(page, 'pangarchulla');
  H.check(await page.evaluate(() => typeof window.__game.tickAsleep === 'function' && !window.__game.tickAsleep()), 'opening a panorama wakes the frame loop');
  const drew = await page.evaluate(() => window.__game.ready());
  H.check(drew, 'the panorama is drawn after the wake');

  await page.evaluate(() => { flyGL(); });   // the fly-up's surface is only made when the older renderer first flies
  const r2 = await loseAndRestore(page, '#play > canvas:not([id])');   // the fly-up's canvas has no id
  H.check(!r2.err && r2.flyLost === false && !r2.lost, 'the fly-up warp is usable again after a lost context (rebuilt, not stuck)' + (r2.err ? ': ' + r2.err : ''));

  await page.evaluate(() => window.__game.goHome());
  await page.waitForFunction(() => typeof window.__game.tickAsleep === 'function' && window.__game.tickAsleep(), null, { timeout: 30000, polling: 200 })
    .then(() => H.check(true, 'going home puts the frame loop back to sleep'), () => H.check(false, 'going home puts the frame loop back to sleep'));
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
