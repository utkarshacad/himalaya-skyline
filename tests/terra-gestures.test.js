// Owner, 13 Dec (after using Google Earth): two fingers slid up or down tilt the camera; a pinch still zooms;
// a double tap zooms in. Synthetic pointer events on the Terra canvas.
const H = require('./harness');
H.run('terra: two-finger tilt, pinch zoom, double-tap zoom', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra&nointro', theme: 'light', viewport: { width: 393, height: 852 } });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });
  await page.evaluate(() => window.__terra.jumpTo({ center: [84, 28.5], zoom: 9, pitch: 50, bearing: 0 }));
  await page.waitForTimeout(800);
  const gesture = (moves) => page.evaluate((moves) => { const el = window.__terra.canvas, ev = (type, id, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, isPrimary: id === 1, pointerType: 'touch' }));
    const [s1, s2] = moves[0]; ev('pointerdown', 1, ...s1); ev('pointerdown', 2, ...s2);
    for (const [p1, p2] of moves.slice(1)){ ev('pointermove', 1, ...p1); ev('pointermove', 2, ...p2); }
    const [e1, e2] = moves[moves.length - 1]; ev('pointerup', 1, ...e1); ev('pointerup', 2, ...e2); }, moves);
  const st = () => page.evaluate(() => ({ p: window.__terra.t.pitch, z: window.__terra.t.zoom }));
  let a = await st();
  const tilt = []; for (let k = 0; k <= 10; k++) tilt.push([[150, 400 + k * 10], [250, 400 + k * 10]]);
  await gesture(tilt); await page.waitForTimeout(600);
  let b = await st();
  H.check(b.p < a.p - 20 && Math.abs(b.z - a.z) < 0.05, `two fingers down tilt toward looking down (${a.p.toFixed(1)}° -> ${b.p.toFixed(1)}°, zoom kept)`);
  const up = []; for (let k = 0; k <= 10; k++) up.push([[150, 500 - k * 10], [250, 500 - k * 10]]);
  await gesture(up); await page.waitForTimeout(600);
  const c = await st();
  H.check(c.p > b.p + 20, `two fingers up tilt toward the horizon (${b.p.toFixed(1)}° -> ${c.p.toFixed(1)}°)`);
  const pinch = []; for (let k = 0; k <= 10; k++) pinch.push([[180 - k * 8, 400], [220 + k * 8, 400]]);
  await gesture(pinch); await page.waitForTimeout(600);
  const d = await st();
  H.check(d.z > c.z + 0.5, `pinch out zooms in (${c.z.toFixed(2)} -> ${d.z.toFixed(2)})`);
  await page.evaluate(() => { const el = window.__terra.canvas, ev = (t) => el.dispatchEvent(new PointerEvent(t, { pointerId: 5, clientX: 196, clientY: 420, bubbles: true, isPrimary: true, pointerType: 'touch' })); ev('pointerdown'); ev('pointerup'); ev('pointerdown'); ev('pointerup'); });
  await page.waitForTimeout(600);
  const e = await st();
  H.check(e.z > d.z + 0.8, `double tap zooms in (${d.z.toFixed(2)} -> ${e.z.toFixed(2)})`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
