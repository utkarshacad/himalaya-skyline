// The bird shows the viewing height in feet (viewpoint + fly height), in GL and in the v2.4 fallback.
const H = require('./harness');
const ft = (page) => page.evaluate(() => document.getElementById('fly-alt').textContent);
H.run('fly-height: viewing height in feet', async (keep) => {
  let { page, browser, errors } = await H.open({ theme: 'dark', noMap: true });
  keep(browser);
  await H.enter(page, 'pangarchulla');
  const eye = await page.evaluate(() => window.__game.CUR.eye);
  const want = (m) => Math.round(m * 3.28084).toLocaleString('en-IN') + 'ft';
  H.check(await ft(page) === want(eye), `on the ground: "${await ft(page)}" (want ${want(eye)})`);
  await page.evaluate(() => window.__game.setEyeOffset(1000));
  await page.waitForFunction(() => Math.abs(window.__game.eyeOff - 1000) < 1, null, { timeout: 180000 });
  H.check(Math.abs(parseInt((await ft(page)).replace(/,/g, '')) - (eye + 1000) * 3.28084) <= 6, `at +1,000 m: "${await ft(page)}" (want ${want(eye + 1000)})`);
  const gap = await page.evaluate(() => { const r = document.getElementById('fly-alt').getBoundingClientRect(), b = document.getElementById('fly-handle').getBoundingClientRect(); return { x: b.left - r.right, y: Math.abs((b.top + b.bottom) / 2 - (r.top + r.bottom) / 2), left: r.left }; });
  H.check(gap.x > 0 && gap.x < 30 && gap.y < 16 && gap.left > 0, `the height flies beside the bird (${gap.x.toFixed(0)} px from it, ${gap.y.toFixed(0)} px off its middle)`);
  await H.shot(page, 'fly-height');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
  ({ page, browser, errors } = await H.open({ theme: 'dark', noMap: true, noWebGL2: true }));
  keep(browser);
  await H.enter(page, 'kausani');
  const e2 = await page.evaluate(() => window.__game.CUR.eye);
  H.check(await ft(page) === want(e2), `fallback: "${await ft(page)}" (want ${want(e2)})`);
  H.check(errors.length === 0, 'fallback: no console errors');
  return browser;
});
