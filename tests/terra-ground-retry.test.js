// 22 Dec 2026 (owner's iPhone): one failed download of the terrain picture left the home map as empty sky for good,
// with no message, and the phone test (?perf) scored the empty sky as smooth. Terra must try again until the ground
// arrives, say that it is waiting, and the phone test must not score a map with no ground.
const H = require('./harness');
const PIC = /overview-z7-(half|soft)\.webp/;   // both: with only one of them missing there is ground (tests/soft-ground.test.js)

// open the page with the terrain picture answered by reply(n, route), n = 1 for each file's first request
async function openWith(browser, query, reply, theme = 'light') {
  let n = 0; const per = {};
  const context = await browser.newContext({ viewport: { width: 414, height: 896 }, isMobile: true, hasTouch: true });
  await context.route(PIC, (route) => { const u = route.request().url(); n++; per[u] = (per[u] || 0) + 1; reply(per[u], route); });   // context.route also sees the worker's requests
  const o = await H.open({ browser, context, theme, query });
  return { ...o, asked: () => n };
}
const ready = (page, timeout) => page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout, polling: 100 }).then(() => true, () => false);
const waitLine = (page) => page.evaluate(() => { const e = document.querySelector('.map-wait'); return e ? e.textContent : null; });

H.run('terra: the ground still arrives after failed downloads, and an empty map is never scored', async (keep) => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);

  const errorPage = (async () => {
    const o = await openWith(browser, '?engine=terra', (n, r) => (n === 1 ? r.fulfill({ status: 503, contentType: 'text/html', body: 'busy' }) : n === 2 ? r.abort() : r.continue()));
    const said = await o.page.waitForFunction(() => document.querySelector('.map-wait'), null, { timeout: 10000, polling: 50 }).then(() => true, () => false);
    const text = await waitLine(o.page);
    H.check(said && /keeps trying/i.test(text || ''), `while the ground is missing the map says so (${text})`);
    if (said) await H.shot(o.page, 'terra-ground-wait');
    H.check(await ready(o.page, 20000), `the ground arrives after an error page and a dropped connection (${o.asked()} requests)`);
    H.check(await waitLine(o.page) === null, 'the message is gone once the ground is there');
    H.check(await o.page.evaluate(() => { const g = window.__terra.gl; let c = 0; const d = g.drawElements; g.drawElements = function () { c++; return d.apply(g, arguments); }; window.__terra._needDraw = true; window.__terra._draw(); g.drawElements = d; return c; }) > 0, 'the ground mesh is really drawn');
    await o.context.close();
  })();

  const stalled = (async () => {
    const o = await openWith(browser, '?engine=terra', (n, r) => { if (n > 1) r.continue(); });   // the first request never gets an answer
    H.check(await ready(o.page, 30000), `the ground arrives after a request that never answers (${o.asked()} requests)`);
    await o.context.close();
  })();

  const kit = (async () => {
    const o = await openWith(browser, '?perf&nointro&engine=terra', (n, r) => r.abort());
    await o.page.waitForFunction(() => window.HSPerf && document.getElementById('hsperf'), null, { timeout: 15000 });
    await o.page.evaluate(() => { window.HSPerf.scripted(); });
    const s = await o.page.waitForFunction(() => /ground/i.test(document.querySelector('#hsperf .status').textContent) && !window.HSPerf.isRunning(), null, { timeout: 45000, polling: 200 }).then(() => true, () => false);
    const status = await o.page.evaluate(() => document.querySelector('#hsperf .status').textContent);
    H.check(s, `the phone test stops and says the ground never arrived (${status})`);
    H.check(await o.page.evaluate(() => !window.HSPerf.last), 'no score is given for a map with no ground');
    // ground that disappears in the middle of a run is no better
    await o.page.evaluate(() => { window.__terra.ready = true; window.HSPerf.freeStart(); });
    await H.hold(o.page, 400, 'a short stretch of the measured run'); await o.page.evaluate(() => { window.__terra.ready = false; }); await H.hold(o.page, 400, 'a short stretch of the measured run');
    await o.page.evaluate(() => { window.__terra.ready = true; window.HSPerf.stop(); });
    H.check(await o.page.evaluate(() => !window.HSPerf.last && /ground/i.test(document.querySelector('#hsperf .status').textContent)), 'no score either when the ground is lost during a run');
    // stopping while it waits for the ground must not bring an older free-play score back
    await o.page.evaluate(async () => { window.__terra.ready = true; window.HSPerf.freeStart(); await new Promise((r) => setTimeout(r, 300)); window.HSPerf.stop();
      window.HSPerf.last = null; window.__terra.ready = false; window.HSPerf.scripted(); await new Promise((r) => setTimeout(r, 300)); window.HSPerf.stop(); });
    await o.page.waitForFunction(() => !window.HSPerf.isRunning(), null, { timeout: 5000 });
    H.check(await o.page.evaluate(() => !window.HSPerf.last), 'stopping the wait shows no old score');
    await o.context.close();
  })();

  // the phone drops the WebGL context while the picture is still missing (app in the background), in the dark theme
  const lostWhileWaiting = (async () => {
    let let_through = false;
    const o = await openWith(browser, '?engine=terra', (n, r) => (let_through ? r.continue() : r.abort()), 'dark');
    await o.page.waitForFunction(() => document.querySelector('.map-wait'), null, { timeout: 10000, polling: 50 });
    // the sky is still the light one here, so the line must be readable on its own background
    const ratio = await o.page.evaluate(() => {
      const c = getComputedStyle(document.querySelector('.map-wait')), v = (x) => x.match(/[\d.]+/g).map(Number), b = v(c.backgroundColor), a = b[3] == null ? 1 : b[3];
      const lum = (p) => p.slice(0, 3).map((q) => { q /= 255; return q <= .03928 ? q / 12.92 : ((q + .055) / 1.055) ** 2.4; }).reduce((t, q, i) => t + q * [.2126, .7152, .0722][i], 0);
      const back = lum([0, 1, 2].map((i) => b[i] * a + [230, 237, 244][i] * (1 - a))), ink = lum(v(c.color));
      return (Math.max(back, ink) + .05) / (Math.min(back, ink) + .05); });
    H.check(ratio >= 4.5, `dark theme: the waiting line is readable over the light sky (contrast ${ratio.toFixed(1)})`);
    await H.shot(o.page, 'terra-ground-wait-dark');
    await o.page.evaluate(() => { const t = window.__terra; window.__loads = 0; t.on('load', () => window.__loads++); const x = t.gl.getExtension('WEBGL_lose_context'); x.loseContext(); setTimeout(() => x.restoreContext(), 300); });
    await H.hold(o.page, 800, 'lets the context come back while the ground is still blocked'); let_through = true;
    H.check(await ready(o.page, 20000), 'the ground arrives after the context was lost while waiting');
    await H.hold(o.page, 300, 'a second load event would arrive here');
    H.check(await o.page.evaluate(() => window.__loads) === 1, "'load' fires exactly once (theme colours, place labels and late code wait for it)");
    await o.context.close();
  })();

  await Promise.all([errorPage, stalled, kit, lostWhileWaiting]);
  return browser;
});
