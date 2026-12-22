// 22 Dec 2026 (owner's iPhone): one failed download of the terrain picture left the home map as empty sky for good,
// with no message, and the phone test (?perf) scored the empty sky as smooth. Terra must try again until the ground
// arrives, say that it is waiting, and the phone test must not score a map with no ground.
const H = require('./harness');
const PIC = /overview-z7-half\.webp/;

// open the page with the terrain picture answered by reply(n, route), n = 1 for the first request
async function openWith(browser, query, reply) {
  let n = 0;
  const context = await browser.newContext({ viewport: { width: 414, height: 896 }, isMobile: true, hasTouch: true });
  await context.route(PIC, (route) => reply(++n, route));   // context.route also sees the worker's requests
  const o = await H.open({ browser, context, theme: 'light', query });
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
    H.check(said && /connection/i.test(text || ''), `while the ground is missing the map says so (${text})`);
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
    await o.context.close();
  })();

  await Promise.all([errorPage, stalled, kit]);
  return browser;
});
