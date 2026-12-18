// Exploded mountain (owner's pick 18 Dec: "Terrain bands"): the panorama's layers button opens the real ground
// around the viewpoint cut into height bands that drift apart, with the trek route where one passes.
const H = require('./harness');

H.run('exploded: the ground around a viewpoint in height bands', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, viewport: { width: 640, height: 420 } });   // small: software GL draws about 1 frame a second here
  keep(browser);
  await H.enter(page, 'pangarchulla');
  H.check(await page.evaluate(() => !!document.getElementById('ex-btn') && !window.__game.exploded().open), 'a layers button in the panorama, closed at first');
  await page.click('#ex-btn');
  await page.waitForFunction(() => { const s = window.__game.exploded(); return s.open && s.km && s.ex > .3; }, null, { timeout: 240000, polling: 500 });
  const s = await page.evaluate(() => window.__game.exploded());
  H.check(s.km > 9 && s.km < 13, `about 11 km across (${s.km.toFixed(1)} km)`);
  H.check(s.lo > 1.2 && s.lo < 2.5 && s.hi > 4.3 && s.hi < 5.2, `real heights: ${Math.round(s.lo * 1000)} to ${Math.round(s.hi * 1000)} m (Pangarchulla is 4,590 m)`);
  H.check(s.exTo === 0.7 && s.ex > .3 && s.frames > 2, `the bands drift apart on the spring (${s.frames} frames, explode ${s.ex} on its way to ${s.exTo})`);
  H.check(s.legs > 0, `the Tugasi trek is drawn (${s.legs} pieces inside the square)`);
  H.check(s.tags.includes('You are here') && s.tags.includes('Khulara'), `tags: ${s.tags.join(', ')} (the trek's stops inside the square)`);
  H.check(!s.tags.includes('Joshimath'), 'stops outside the square get no tag');
  await H.shot(page, 'exploded-bands');
  // fails on a blank screen: the middle of the canvas has light and shade, not one flat colour
  const { PNG } = require('pngjs');
  const png = PNG.sync.read(await page.screenshot({ clip: { x: 170, y: 110, width: 300, height: 200 } }));
  let n = 0, sum = 0, sq = 0;
  for (let i = 0; i < png.data.length; i += 4) { const l = .299 * png.data[i] + .587 * png.data[i + 1] + .114 * png.data[i + 2]; sum += l; sq += l * l; n++; }
  const sd = Math.sqrt(sq / n - (sum / n) ** 2);
  H.check(sd > 15, `the bands are drawn with light and shade (spread ${sd.toFixed(1)})`);
  // the explode slider moves the spring, the sun slider redraws
  await page.evaluate(() => { const r = document.getElementById('ex-ex'); r.value = 0; r.dispatchEvent(new Event('input')); });
  await page.waitForFunction(() => window.__game.exploded().exTo === 0, null, { timeout: 20000 });
  H.check(true, 'explode slider at 0: the spring heads for one solid mountain');
  // keys stop at the panel: arrows don't turn the panorama behind it
  const az0 = await page.evaluate(() => window.__game.view.heading);
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(400);
  H.check(await page.evaluate((a) => window.__game.view.heading === a, az0), 'arrow keys do not turn the panorama behind the panel');
  // Escape closes even after a drag left focus on the page, and focus goes back to the button
  await page.mouse.move(320, 200); await page.mouse.down(); await page.mouse.move(360, 210); await page.mouse.up();
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Escape');
  H.check(await page.evaluate(() => !window.__game.exploded().open && document.activeElement && document.activeElement.id === 'ex-btn'), 'Escape closes it and focus returns to the layers button');
  // a second open works (no errors from the first view's leftovers)
  await page.click('#ex-btn');
  await page.waitForFunction(() => { const s = window.__game.exploded(); return s.open && s.km && s.frames > 1; }, null, { timeout: 240000, polling: 500 });
  H.check(true, 'opens again after closing');
  await page.click('#ex-close');
  H.check(await page.evaluate(() => !window.__game.exploded().open), 'the close button closes it');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
});
