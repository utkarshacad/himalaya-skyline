// The height slider shows the viewing height in feet (viewpoint + fly height), in GL and in the v2.4 fallback.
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
  const box = await page.evaluate(() => { const r = document.getElementById('fly-alt').getBoundingClientRect(), f = document.querySelector('.fly').getBoundingClientRect(); return { a: r.left >= f.left - 1 && r.right <= f.right + 1, w: r.width }; });
  H.check(box.a, `the label fits inside the slider (${box.w.toFixed(0)} px wide)`);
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
