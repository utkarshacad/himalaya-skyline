// Exploded mountain (owner's pick 18 Dec: "Terrain bands", remade 19 Dec as flat paper sheets): the panorama's layers
// button opens the real ground around the viewpoint cut into sheets that lie flat, then float apart on a spring, with
// the trek route where one passes. Scroll pulls them apart (no sun slider any more).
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
  H.check(s.exTo === 1 && s.ex > .3 && s.frames > 2, `the sheets drift apart on the spring (${s.frames} frames, explode ${s.ex} on its way to ${s.exTo})`);
  H.check(s.walls > 1000, `each sheet has a cut wall along its contour (${s.walls} wall vertices)`);
  H.check(await page.evaluate(() => !document.getElementById('ex-sun')), 'no sun slider (owner, 19 Dec)');
  H.check(s.legs > 0, `the Tugasi trek is drawn (${s.legs} pieces inside the square)`);
  H.check(s.tags.includes('You are here') && s.tags.some((t) => t.startsWith('Khulara')), `tags: ${s.tags.join(', ')} (the trek's stops inside the square)`);
  H.check(!s.tags.some((t) => t.startsWith('Joshimath')), 'stops outside the square get no tag');
  // owner, 19 Dec: a stop says how high it is
  H.check(s.tags.includes('Khulara · 3,390 m'), 'trek stops show their height (Khulara · 3,390 m)');
  // pulled apart, sheets carry their cut heights on their front edges
  await page.waitForFunction(() => { const s = window.__game.exploded(); return s.ex > .97 && !s.moving; }, null, { timeout: 240000, polling: 500 });
  const hs = (await page.evaluate(() => window.__game.exploded())).heights;
  H.check(hs.length >= 3 && hs.every((h) => /^\d,\d{3} m$/.test(h)), `pulled apart, sheets show their heights (${hs.join(', ')})`);
  await H.shot(page, 'exploded-bands');
  // fails on a blank screen: the middle of the canvas has light and shade, not one flat colour
  const { PNG } = require('pngjs');
  const png = PNG.sync.read(await page.screenshot({ clip: { x: 170, y: 110, width: 300, height: 200 } }));
  let n = 0, sum = 0, sq = 0;
  for (let i = 0; i < png.data.length; i += 4) { const l = .299 * png.data[i] + .587 * png.data[i + 1] + .114 * png.data[i + 2]; sum += l; sq += l * l; n++; }
  const sd = Math.sqrt(sq / n - (sum / n) ** 2);
  H.check(sd > 15, `the bands are drawn with light and shade (spread ${sd.toFixed(1)})`);
  // the slider at 0: the sheets settle into one flat map, a stack only twelve cards thick
  await page.evaluate(() => { const r = document.getElementById('ex-ex'); r.value = 0; r.dispatchEvent(new Event('input')); });
  await page.waitForFunction(() => { const s = window.__game.exploded(); return s.exTo === 0 && s.ex < .005 && !s.moving; }, null, { timeout: 240000, polling: 500 });
  const flat = (await page.evaluate(() => window.__game.exploded())).stack;
  H.check(flat > 0 && flat < .02, `put together it lies flat: the stack is ${(flat * 100).toFixed(1)}% of its width`);
  H.check((await page.evaluate(() => window.__game.exploded())).heights.length === 0, 'lying flat, the height labels are hidden');
  // owner, 19 Dec: opening shows how to use it for a few seconds; the first scroll puts it away
  H.check(await page.evaluate(() => /pull apart/.test(document.getElementById('ex-hint').textContent) && /zoom/.test(document.getElementById('ex-hint').textContent)), 'a how-to hint is shown on opening');
  // scrolling (two fingers on a trackpad, or a mouse wheel) pulls the sheets apart; before 19 Dec it zoomed
  await page.mouse.move(320, 200); await page.mouse.wheel(0, 200);
  await page.waitForFunction(() => window.__game.exploded().exTo > .2, null, { timeout: 20000 });
  H.check(await page.evaluate(() => +document.getElementById('ex-ex').value > .2), 'scrolling pulls the sheets apart and moves the slider with it');
  H.check(await page.evaluate(() => !document.querySelector('#ex-hint.on')), 'the hint is gone after the first scroll');
  // scrolling on past fully open lifts the base plate against a spring; when the scrolling stops it settles back
  await page.evaluate(() => { const r = document.getElementById('ex-ex'); r.value = 1; r.dispatchEvent(new Event('input')); });
  await page.evaluate(() => { window.__wh = setInterval(() => document.getElementById('ex-cv').dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true })), 80); });
  await page.waitForFunction(() => window.__game.exploded().exTo > 1.05, null, { timeout: 20000 });
  const over = await page.evaluate(() => { clearInterval(window.__wh); return { to: window.__game.exploded().exTo, slider: +document.getElementById('ex-ex').value }; });
  H.check(over.to <= 1.15 && over.slider === 1, `scrolling past open lifts the base plate (to ${over.to.toFixed(2)}), the slider stays at its end`);
  await page.waitForFunction(() => window.__game.exploded().exTo === 1, null, { timeout: 20000 });
  H.check(true, 'when the scrolling stops the base plate settles back');
  // keys stop at the panel: arrows don't turn the panorama behind it
  const az0 = await page.evaluate(() => window.__game.view.heading);
  await page.keyboard.press('ArrowLeft'); await H.hold(page, 400, 'proves the view does not turn');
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
