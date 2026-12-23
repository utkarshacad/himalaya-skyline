// Detail tiles that never answer (owner's iPhone, 23 Dec 2026: after a dive 42 of 49 tiles never came, and the detail with
// them). Two ways to get there: the device's own store goes silent, or the tile host does. Both must end with every tile, and so
// must a slow line, which looks silent at first.
const H = require('./harness');

// in every worker, before its own code: a store whose reads never answer
const silentStore = () => { const B = self.Blob; self.Blob = function (parts, o) {
  return new B(o && /javascript/.test(o.type || '') ? ['IDBObjectStore.prototype.get = () => ({});', ...parts] : parts, o); }; self.Blob.prototype = B.prototype; };

H.run('terra: tiles that get stuck are asked for again', async (keep) => {
  const { chromium } = require('playwright'), base = await H.serve();
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  // no limit on the time: a slow test machine took 20 s for the slow line (23 Dec). The old code never got there
  await Promise.all(['store', 'net', 'slow'].map(async (what) => {
    const page = await browser.newPage({ viewport: { width: 200, height: 300 } }); let held = 0;
    await page.addInitScript(H.DRAW_SWITCH);
    if (what === 'store') await page.addInitScript(silentStore);
    else if (what === 'slow') await page.context().route(/terrarium/, (r) => setTimeout(() => r.continue().catch(() => {}), 8000));   // a slow line: nothing for 8 s, then the tile
    else await page.context().route(/terrarium/, (r) => { if (held < 6) held++; else r.continue(); });   // the first six downloads hang for good
    await page.goto(base + 'index.html?engine=terra&nointro');
    await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 60000 });
    const N = what === 'slow' ? 6 : 20, r = await page.evaluate(async (N) => { const s = window.__terra.tiles, list = []; for (let x = 0; x < N; x++) list.push({ z: 12, x: 3030 + x % 5, y: 1715 + (x / 5 | 0) });
      const t0 = performance.now(); s.want(list); while (list.some((t) => !s.mem.has(`${t.z}/${t.x}/${t.y}`)) && performance.now() - t0 < 45000) await new Promise((r) => setTimeout(r, 50));
      return { got: list.filter((t) => s.mem.has(`${t.z}/${t.x}/${t.y}`)).length, ms: Math.round(performance.now() - t0), stuck: s.stats.stuck, failed: s.stats.fail }; }, N);
    H.check(r.got === N && !r.failed, `${what}: ${r.got} of ${N} tiles are there after ${r.ms} ms, ${r.failed} given up`);
    if (what !== 'slow') H.check(r.stuck && r.stuck[what] === (what === 'net' ? 6 : 1), `${what}: the page knows (${JSON.stringify(r.stuck)})`);
  }));
  return browser;
});
