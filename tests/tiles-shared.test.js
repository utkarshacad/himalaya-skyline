// One downloader for the map and the panorama (src/tiles.js; quality check, 23 Dec 2026). On the old code all of these failed:
// one lost download kept a panorama waiting for ever, a broken answer stayed on the device for good, and every dive
// downloaded the same ground twice.
const H = require('./harness');
const TILE = /terrarium\/(\d+\/\d+\/\d+)/, ID = 'kalapatthar', LOST = '12/3035/1714';
const OK = { status: 200, headers: { 'access-control-allow-origin': '*' } };

H.run('terrain tiles: one downloader for the map and the panorama', async (keep) => {
  const { chromium } = require('playwright'), base = await H.serve();
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  const open = async (init, onTile) => {
    const page = await (await browser.newContext({ viewport: { width: 200, height: 300 } })).newPage(), asked = {};
    await page.addInitScript(H.DRAW_SWITCH); if (init) await page.addInitScript(init);
    await page.context().route(TILE, (r) => { const k = TILE.exec(r.request().url())[1]; asked[k] = (asked[k] || 0) + 1; return onTile ? onTile(r, k, asked[k]) : r.continue(); });
    await page.goto(base + 'index.html?nointro&engine=terra&ground=tiles');
    await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 60000 }); await H.drawing(page, false);
    return { page, asked };
  };
  // the panorama's ground, as a dive asks for it: how it ended, and how high the ground is under the viewpoint
  const build = (page, ms = 60000) => page.evaluate(async ([id, ms]) => {
    const def = VIEWPOINTS.find((v) => v.id === id), late = new Promise((r) => setTimeout(() => r('still waiting'), ms));
    return Promise.race([prepareViewpoint(def, false).then(({ vp }) => ({ eye: Math.round(vp.eye), missing: vp.tilesMissing }), (e) => 'failed: ' + e.message), late]);
  }, [ID, ms]);
  const good = (r) => r.eye > 5500 && r.eye < 5800;   // Kala Patthar: 5,644 m

  await Promise.all([
    (async () => {
      const { page, asked } = await open(null, (r, k, n) => (k === LOST && n === 1 ? undefined : r.continue()));   // its first download never answers
      const r = await build(page); H.check(good(r) && !r.missing && asked[LOST] === 2, `a lost download is started again, and the panorama is whole: ${JSON.stringify(r)}, asked ${asked[LOST]} times`);
    })(),
    (async () => {
      let bad = true; const { page, asked } = await open(null, (r, k) => (k === LOST && bad ? r.fulfill({ ...OK, body: 'please log in' }) : r.continue()));
      const first = await build(page); await H.hold(page, 1000, 'the device store writes in batches, 300 ms later'); bad = false;
      await page.reload(); await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 60000 }); await H.drawing(page, false);
      const n = asked[LOST], total = Object.keys(asked).length, second = await build(page);
      H.check(first.missing === 1 && good(second) && !second.missing && asked[LOST] === n + 1, `a broken answer is not kept: ${first.missing} missing, after a reload ${second.missing}`);
      H.check(Object.keys(asked).length === total && Object.entries(asked).every(([k, v]) => k === LOST || v === 1), 'and the tiles that were fine come from the device, not the network');
    })(),
    (async () => {
      const { page, asked } = await open();   // the map wants the ground of its landing while the panorama is being built
      const n = await page.evaluate(async (id) => {
        const v = VIEWPOINTS.find((v) => v.id === id), t = window.__terra, W = 4096, x = Math.floor((v.lon + 180) / 360 * W), y = Math.floor((1 - mercN(v.lat) / Math.PI) / 2 * W), list = [];
        for (let dy = -2; dy < 3; dy++) for (let dx = -2; dx < 3; dx++) list.push({ z: 12, x: x + dx, y: y + dy });
        t.tiles.want(list); await prepareViewpoint(v, false);
        while (t.tiles.inflight.size) await new Promise((r) => setTimeout(r, 50));
        const whole = list.every((q) => { const m = t.tiles.get(q.z, q.x, q.y); return m && m.px.length === 262144; });
        const same = await Promise.all(list.map(async (q) => { const p = t.tiles.get(q.z, q.x, q.y).px, h = await loadTile(q.z, q.x, q.y); return [0, 777, 65535].every((i) => h[i] === p[i * 4] * 256 + p[i * 4 + 1] + p[i * 4 + 2] / 256 - 32768); }));
        return { whole, same: same.every(Boolean), n: list.length };
      }, ID);
      const twice = Object.values(asked).filter((v) => v > 1).length;
      H.check(n.whole && n.same, `the map and the panorama both have the ${n.n} tiles, with the same heights`);
      H.check(!twice && Object.keys(asked).length > 100, `${Object.keys(asked).length} tiles downloaded, ${twice} of them twice`);
    })(),
    (async () => {   // no worker for the tiles: the page does the work. One fails at once, one only after it has started
      for (const how of ['throws', 'breaks']) {
        const { page } = await open(`{ const W = Worker, B = Blob, tile = new WeakSet(), urls = new Set(), make = URL.createObjectURL;
          window.Blob = function (p, o) { const b = new B(p, o); if (p && /tileDesk/.test(p[0])) tile.add(b); return b; }; window.Blob.prototype = B.prototype;
          URL.createObjectURL = (b) => { const u = make.call(URL, b); if (tile.has(b)) urls.add(u); return u; };
          window.Worker = function (u, o) { if (!urls.has(u)) return new W(u, o); window.__cut = (window.__cut || 0) + 1; if ('${how}' === 'throws') throw new Error('no workers'); return new W(make.call(URL, new B(['throw 1']))); }; }`);
        const r = await build(page); H.check(good(r) && !r.missing && await page.evaluate(() => window.__cut) === 1, `a tile worker that ${how}: map and panorama still get their ground ${JSON.stringify(r)}`);
        await page.context().close();
      }
    })(),
    (async () => {   // a host that goes silent for good on some tiles. The 45 s limit is cut to 4 s here
      const { page } = await open(`{ const s = setTimeout; window.setTimeout = (f, ms, ...a) => s(f, ms === 45000 ? 4000 : ms, ...a); }`, (r, k) => (/^9\/\d*[05]\//.test(k) ? undefined : r.continue()));
      const r = await build(page, 40000); H.check(good(r) && r.missing > 0, `ground that never comes is left out, the panorama does not wait for ever: ${JSON.stringify(r)}`);
    })(),
  ]);
  return browser;
});
