// Owner, round 7 (13 Dec): after standing at eye level and zooming out, the map stayed tipped up like a strip at the
// horizon, with no way back to looking down on it. Zooming out must level the view to Terra.pitchCap(zoom).
const H = require('./harness');
H.run('terra: zooming out from eye level levels the map', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra&nointro', theme: 'light', viewport: { width: 393, height: 852 } });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 60000 });
  await page.evaluate(() => window.__terra.jumpTo({ center: [86.9, 27.95], zoom: 11.5, pitch: 80, bearing: 0 }));
  await H.terraDrawn(page);
  const p0 = await page.evaluate(() => window.__terra.s.pitch);
  H.check(p0 > 60, `starts tilted near the ground (${p0.toFixed(1)}°)`);
  // keep the cursor off the Kala Patthar marker, which swallows wheel events once it sits under the screen centre
  await page.mouse.move(130, 640); for (let i = 0; i < 16; i++){ await page.mouse.wheel(0, 500); await H.hold(page, 120, 'the pace of a person scrolling'); }
  await H.terraDrawn(page);
  const r = await page.evaluate(() => { const t = window.__terra; return { z: t.s.zoom, p: t.s.pitch, cap: window.__terra.constructor.pitchCap(t.s.zoom) }; });
  H.check(r.z < 6, `zoomed out (zoom ${r.z.toFixed(2)})`);
  H.check(r.p <= r.cap + 1, `the view levelled to the cap (${r.p.toFixed(1)}° ≤ ${r.cap.toFixed(1)}°)`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
