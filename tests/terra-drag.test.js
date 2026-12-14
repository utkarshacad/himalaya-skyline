// Terra fix #3 (§13): vertical drag must move the map the same way at every pitch — the owner saw it inverted at
// close zoom (finger up moved the map down) because the old pan used an approximate pitch basis. The pan now drags
// the grabbed ground point to stay under the finger (unproject), so a given screen drag moves the centre in the
// SAME direction at low and high pitch, following the finger (drag up -> look further back -> centre moves south).
const H = require('./harness');

async function vdrag(page, upPixels) {
  const { cx, cy } = await page.evaluate(() => ({ cx: window.__terra._W / 2, cy: window.__terra._H / 2 }));
  const lat0 = await page.evaluate(() => window.__terra.s.lat);
  await page.mouse.move(cx, cy + 50);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(cx, cy + 50 - (upPixels * i) / 10);
  await page.mouse.up();
  const lat1 = await page.evaluate(() => window.__terra.s.lat);
  return lat1 - lat0;
}

H.run('terra: vertical drag is not inverted at high pitch (same direction at every pitch)', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });

  // low pitch (overview-like)
  await page.evaluate(() => window.__terra.jumpTo({ center: [86.9, 28.2], zoom: 9, pitch: 20, bearing: 0 }));
  await page.waitForTimeout(150);
  const dLow = await vdrag(page, 140);

  // high pitch (close-up) at the same spot
  await page.evaluate(() => window.__terra.jumpTo({ center: [86.9, 28.2], zoom: 9, pitch: 78, bearing: 0 }));
  await page.waitForTimeout(150);
  const dHigh = await vdrag(page, 140);

  H.check(Math.abs(dLow) > 0.01 && Math.abs(dHigh) > 0.01, `the drag moved the map at both pitches (low ${dLow.toFixed(3)}, high ${dHigh.toFixed(3)})`);
  H.check(Math.sign(dLow) === Math.sign(dHigh), `vertical drag goes the same way at low and high pitch — not inverted (low ${dLow.toFixed(3)}, high ${dHigh.toFixed(3)})`);
  // dragging the finger up pulls the view back: the centre moves south (lat decreases) at bearing 0
  H.check(dLow < 0, `drag up moves the centre the natural way (lat ${dLow.toFixed(3)} < 0)`);

  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
