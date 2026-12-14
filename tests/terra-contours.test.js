// Contour lines on the map. Round 2 wired the panorama's Contours switch to the map's lp-topo lines too; owner's
// round 7 (13 Dec): that left the map opening washed out after the switch was turned off in the panorama. Now the
// map's lines belong to the light map's look: always on in light, off in Summit Noir; the switch drives the panorama.
const H = require('./harness');

H.run('terra: the map keeps its contour lines in light, hides them in dark', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });
  // the topo lines are added when the home map is built
  const has = await page.waitForFunction(() => window.__terra._layers && window.__terra._layers.some(l => l.id === 'lp-topo'), null, { timeout: 20000 }).then(() => true).catch(() => false);
  H.check(has, 'the map has the topo (contour) lines');

  const vis = () => page.evaluate(() => { const L = window.__terra._layers.find(l => l.id === 'lp-topo'); return (L.layout || {}).visibility || 'visible'; });
  const click = (v) => page.evaluate((val) => { const b = document.querySelector(`#seg-contours button[data-v="${val}"]`); b && b.click(); }, v);

  await click('off'); await page.waitForTimeout(100);
  H.check((await vis()) !== 'none', `light: Contours Off in the panorama keeps the map's lines (${await vis()})`);
  await page.evaluate(() => setAppTheme('dark')); await page.waitForTimeout(200);
  H.check((await vis()) === 'none', `dark: the map's lines are hidden (${await vis()})`);
  await page.evaluate(() => setAppTheme('light')); await page.waitForTimeout(200);
  H.check((await vis()) !== 'none', `back to light: the lines are back (${await vis()})`);
  await click('on');

  H.check(await page.evaluate(() => !!window.__terra.gl), 'Terra GL present');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
