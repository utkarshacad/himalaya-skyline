// Task 7: the "Flow lines" setting. Dark only, on by default, remembered across theme switches and reloads.
// The light theme never draws or traces lines (owner decision 2); turning lines on for an untraced viewpoint traces it.
const H = require('./harness');
const { quiet } = require('./art-util');
const vis = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none'; }, sel);
const flowPick = (page) => page.evaluate(() => document.querySelector('#seg-flow button.on').dataset.v);

H.run('gl-flow-setting: Flow lines row', async (keep) => {
  let { page, browser, errors, context } = await H.open({ theme: 'dark', noMap: true, lines: true });
  keep(browser);
  await H.enter(page, 'kausani');
  H.check(await page.evaluate(() => !!document.getElementById('seg-flow') && !document.getElementById('seg-contours')), 'the settings card has "Flow lines" and no "Contours"');
  H.check(await vis(page, '.t-flow') && await flowPick(page) === 'on', 'dark: the row shows and starts On');
  const m0 = await page.evaluate(() => window.__game.stats().meshBuilds);
  await page.click('#tune-btn'); await page.click('#seg-flow button[data-v=off]');
  H.check(await page.evaluate(() => !window.__game.GLPano.flowOn), 'Off switches the lines off at once');
  await page.click('#seg-theme button[data-v=light]');
  H.check(!(await vis(page, '.t-flow')), 'light: the row is hidden');
  await page.click('#seg-theme button[data-v=dark]');
  H.check(await flowPick(page) === 'off', 'back in dark the choice is still Off');
  // (the harness rewrites the saved prefs on every load, so check what a reload would read)
  H.check(await page.evaluate(() => JSON.parse(localStorage.getItem('himalaya-skyline-prefs')).fl === false), 'and it is saved for the next visit');
  await page.evaluate(() => { const b = document.querySelector('#seg-flow button[data-v=on]'); b.click(); });
  H.check(await page.evaluate(() => window.__game.stats().meshBuilds) <= m0 + 1, 'toggling does not rebuild the mesh');
  await browser.close();

  // light: a fresh viewpoint traces nothing and draws exactly what lines-off draws; switching to dark traces and fades in
  ({ page, browser, errors } = await H.open({ theme: 'light', noMap: true, lines: true }));
  keep(browser);
  await H.enter(page, 'pangarchulla'); await quiet(page);
  await page.evaluate(() => { window.__game.setArt({ spark: false }); window.__game.onViewChanged(); }); await page.waitForTimeout(800);   // the river sparkle moves
  H.check(await page.evaluate(() => (window.__game.stats().flowTraces || 0) === 0 && window.__game.Flow.state().done === 0), 'light: entering a viewpoint traces no lines');
  const a = (await H.pixels(page)).data;
  await page.evaluate(() => { window.__game.setArt({ flow: false }); window.__game.onViewChanged(); }); await page.waitForTimeout(500);
  const b = (await H.pixels(page)).data;
  let diff = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
  H.check(diff === 0, `light: the frame is identical to one with lines switched off (${diff} bytes differ)`);
  await page.evaluate(() => { window.__game.setArt({ flow: true }); document.querySelector('#seg-theme button[data-v=dark]').click(); });
  await page.waitForFunction(() => window.__game.Flow.state().done === 16, null, { timeout: 240000, polling: 500 });
  H.check(await page.evaluate(() => window.__game.stats().flowTraces > 0 && window.__game.GLPano.flowOn), 'switching to dark traces the lines and shows them');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
