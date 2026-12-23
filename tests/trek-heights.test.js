// The trek films' ground with Safari's canvas noise (23 Dec 2026, see tests/exact-heights.test.js). Film heights are stored as
// differences from their neighbours, so one changed byte shifted all the ground right of and below it: a wall of spikes.
const H = require('./harness'), noisy = require('./noise');

H.run('trek films: canvas noise cannot bend the ground', async (keep) => {
  const { chromium } = require('playwright'), base = await H.serve();
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  await Promise.all(['pangarchulla', 'annapurna-base-camp'].map(async (trek) => {
    const page = await browser.newPage({ viewport: { width: 414, height: 896 } }), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(H.DRAW_SWITCH); await page.addInitScript(noisy);
    await page.addInitScript(() => { window.__draw = false; });
    await page.goto(`${base}assets/treks/${trek}/flythrough.html?still&hd=1`);
    await page.waitForFunction(() => window.__fly && window.__fly.ready, null, { timeout: 60000 });
    // against numbers that come from the build and the map data, not from the height files
    const r = await page.evaluate(() => { const span = (n) => { let lo = 1e9, hi = -1e9; for (const h of grids[n].h) { lo = Math.min(lo, h); hi = Math.max(hi, h); } return [Math.round(lo), Math.round(hi), HM[n].min, HM[n].max]; };
      const g = grids.near, [W, S, E, N] = g.box, off = [];
      const walk = (c) => { if (typeof c[0] !== 'number') return c.forEach(walk); const x = Math.round((c[0] - W) / (E - W) * (g.w - 1)), y = Math.round((N - c[1]) / (N - S) * (g.hgt - 1)); if (c.length > 2 && x >= 0 && y >= 0 && x < g.w && y < g.hgt) off.push(Math.abs(g.h[y * g.w + x] - c[2])); };
      return fetch('route.geojson').then((q) => q.json()).then((j) => { j.features.forEach((f) => walk(f.geometry.coordinates)); off.sort((a, b) => a - b); return { near: span('near'), far: span('far'), spots: off.length, mid: off[off.length >> 1], worst: off[off.length - 1], hd: window.__fly.hd }; }); });
    H.check(r.hd, `${trek}: the fine ridges loaded too`);
    for (const n of ['near', 'far']) H.check(Math.abs(r[n][0] - r[n][2]) <= 1 && Math.abs(r[n][1] - r[n][3]) <= 1, `${trek}: ${n} ground runs from ${r[n][0]} to ${r[n][1]} m, as built (${r[n][2]} to ${r[n][3]})`);
    H.check(r.spots > 500 && r.mid < 15, `${trek}: the trail lies on the ground (${r.mid.toFixed(1)} m apart in the middle of ${r.spots} spots, ${r.worst | 0} m at worst)`);
    H.check(errors.length === 0, `${trek}: no page errors` + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    await page.close();
  }));
  return browser;
});
