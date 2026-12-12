// Terra fix #7 (§13 / round 2): the Contours On/Off switch was wired only to the panorama; on the map the topo
// (loader-contour) lines ignored it. Now the switch drives the map's lp-topo / lp-topo-dots layers too (Terra and
// MapLibre honour layout visibility). Toggling Off hides them; On shows them again.
const H = require('./harness');

H.run('terra: the Contours switch hides/shows the map topo lines', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, { timeout: 30000 });
  // the topo lines are added when the home map is built
  const has = await page.waitForFunction(() => window.__terra._layers && window.__terra._layers.some(l => l.id === 'lp-topo'), { timeout: 20000 }).then(() => true).catch(() => false);
  H.check(has, 'the map has the topo (contour) lines');

  const vis = () => page.evaluate(() => { const L = window.__terra._layers.find(l => l.id === 'lp-topo'); return (L.layout || {}).visibility || 'visible'; });
  const click = (v) => page.evaluate((val) => { const b = document.querySelector(`#seg-contours button[data-v="${val}"]`); b && b.click(); }, v);

  await click('on'); await page.waitForTimeout(100);
  H.check((await vis()) !== 'none', `Contours On -> topo lines visible (${await vis()})`);
  await click('off'); await page.waitForTimeout(100);
  H.check((await vis()) === 'none', `Contours Off -> topo lines hidden (${await vis()})`);
  await click('on'); await page.waitForTimeout(100);
  H.check((await vis()) !== 'none', `Contours On again -> topo lines back (${await vis()})`);

  H.check(await page.evaluate(() => !!window.__terra.gl), 'Terra GL present');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
