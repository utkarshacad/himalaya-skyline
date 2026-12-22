// The camera's "where you stand" view inside the Himalaya box but far from every listed peak (Delhi, Lhasa) has no peaks
// at all. It used to stop with "Terrain data didn't arrive" although the terrain was there (found in review, 22 Dec 2026).
const H = require('./harness');

H.run('no-peaks: a place with no listed peak still opens', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', noMap: true }); keep(browser);
  const ok = await page.evaluate(async () => {
    const g = window.__game, d = g.VIEWPOINTS.find((v) => v.id === 'pangarchulla');
    const r = await g.enterViewpoint({ ...d, id: 'here-test', here: true, name: 'Where you stand', short: 'Here', peaks: [], main: undefined, rivers: [] });
    if (r) g.showPlay(); return r;
  });
  H.check(ok, 'the viewpoint opens, no failure card');
  if (!ok) return browser;
  await page.waitForFunction(() => window.__game.ready(), null, { timeout: 90000, polling: 200 });
  H.check(await page.evaluate(() => window.__game.view.heading === 0), 'it faces north');
  const cells = await page.evaluate(() => window.__game.gridInfo().length);
  H.check(cells > 100, `terrain is on screen (${cells} depth cells)`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
