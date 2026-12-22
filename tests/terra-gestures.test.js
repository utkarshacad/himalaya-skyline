// Owner, round 10 (13 Dec): pinch in/out zooms out/in, twist turns, both fingers up = flatter (look down), both
// fingers down = tilt toward the horizon. Double tap zooms in, two-finger tap zooms out, a round button goes back to
// the whole range, and a drag near the horizon can't fling the camera away. Synthetic pointer events on the canvas.
const H = require('./harness');
H.run('terra: gestures (pinch, twist, two-finger tilt, taps, back to the whole range)', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra&nointro', theme: 'light', viewport: { width: 393, height: 852 }, drawSwitch: true });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });
  await H.drawing(page, false);                            // every check here reads the camera
  await page.evaluate(() => window.__terra.jumpTo({ center: [84, 28.5], zoom: 9, pitch: 50, bearing: 0 }));
  await page.waitForTimeout(800);
  const gesture = (moves) => page.evaluate((moves) => { const el = window.__terra.canvas, ev = (type, id, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, isPrimary: id === 1, pointerType: 'touch' }));
    const [s1, s2] = moves[0]; ev('pointerdown', 1, ...s1); ev('pointerdown', 2, ...s2);
    for (const [p1, p2] of moves.slice(1)){ ev('pointermove', 1, ...p1); ev('pointermove', 2, ...p2); }
    const [e1, e2] = moves[moves.length - 1]; ev('pointerup', 1, ...e1); ev('pointerup', 2, ...e2); }, moves);
  const st = () => page.evaluate(() => ({ p: window.__terra.t.pitch, z: window.__terra.t.zoom, b: window.__terra.t.bearing, lon: window.__terra.s.lon, lat: window.__terra.s.lat }));
  // wait until the camera has stopped easing/coasting and the drawn camera has caught up with its target (pitch and
  // zoom springs take ~1 s, far longer at the few frames a second of software GL on a CI runner): a fixed 600 ms sleep
  // let the next gesture start mid-spring there
  const settle = () => page.waitForFunction(() => { const T = window.__terra; return !T.isEasing() && Math.abs(T.s.pitch - T.t.pitch) < 0.05 && Math.abs(T.s.zoom - T.t.zoom) < 0.005 && Math.abs(((T.s.bearing - T.t.bearing + 540) % 360) - 180) < 0.05; }, null, { timeout: 30000, polling: 50 }).catch(async (e) => { throw new Error('camera never settled: ' + JSON.stringify(await page.evaluate(() => { const T = window.__terra; return { easing: T.isEasing(), s: [T.s.pitch, T.s.zoom, T.s.bearing], t: [T.t.pitch, T.t.zoom, T.t.bearing] }; }))); });
  const a = await st();
  const down = []; for (let k = 0; k <= 10; k++) down.push([[150, 400 + k * 10], [250, 400 + k * 10]]);
  await gesture(down); await settle();
  const b = await st();
  H.check(b.p > a.p + 20 && Math.abs(b.z - a.z) < 0.05, `two fingers down tilt toward the horizon (${a.p.toFixed(1)}° -> ${b.p.toFixed(1)}°, zoom kept)`);
  // real fingers: one leads by a dozen pixels and the events arrive one finger at a time (round 11)
  const b1 = await st();
  await page.evaluate(() => { const el = window.__terra.canvas, ev = (type, id, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, isPrimary: id === 1, pointerType: 'touch' }));
    ev('pointerdown', 1, 150, 300); ev('pointerdown', 2, 250, 302);
    for (let k = 1; k <= 12; k++){ ev('pointermove', 1, 150 + (k % 2), 300 - k * 9); ev('pointermove', 2, 251, 302 - Math.max(0, k - 2) * 9); }
    ev('pointerup', 1, 150, 192); ev('pointerup', 2, 251, 212); });
  await H.terraIdle(page);
  const b2 = await st();
  H.check(b2.p < b1.p - 15 && Math.abs(b2.z - b1.z) < 0.08, `uneven two-finger slide up still tilts (${b1.p.toFixed(1)}° -> ${b2.p.toFixed(1)}°, zoom ${b1.z.toFixed(2)} -> ${b2.z.toFixed(2)})`);
  await page.evaluate(() => window.__terra.jumpTo({ pitch: 77 })); await page.waitForTimeout(300);
  // a finger landing on a peak tag or viewpoint mark still counts as one of the two fingers (round 11)
  await page.evaluate(() => window.__terra.jumpTo({ center: [79.59, 30.30], zoom: 9, pitch: 60, bearing: 0 })); await page.waitForTimeout(1200);
  const m0 = await st();
  const ok = await page.evaluate(() => { const el = window.__terra.canvas, mk = [...document.querySelectorAll('#map .vp-marker, #map [class*=marker]')].find(m => { const r = m.getBoundingClientRect(); return r.width > 0 && r.top > 150 && r.bottom < 700 && r.left > 40 && r.right < 350; });
    if (!mk) return false; const r = mk.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2, x1 = x0 < 196 ? x0 + 100 : x0 - 100;
    const ev = (t, tg, id, x, y) => tg.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }));
    ev('pointerdown', mk, 11, x0, y0); ev('pointerdown', el, 12, x1, y0 + 2);
    for (let k = 1; k <= 10; k++){ ev('pointermove', mk, 11, x0, y0 - k * 9); ev('pointermove', el, 12, x1, y0 + 2 - k * 9); }
    ev('pointerup', mk, 11, x0, y0 - 90); ev('pointerup', el, 12, x1, y0 - 88); return true; });
  await H.terraIdle(page);
  const m1 = await st();
  H.check(ok && m1.p < m0.p - 15 && Math.abs(m1.z - m0.z) < 0.08, `two-finger tilt works with one finger on a map mark (${m0.p.toFixed(1)}° -> ${m1.p.toFixed(1)}°${ok ? '' : ', no mark on screen'})`);
  await page.evaluate(() => window.__terra.jumpTo({ center: [84, 28.5], zoom: 9, pitch: 77, bearing: 0 })); await page.waitForTimeout(300);
  const up = []; for (let k = 0; k <= 14; k++) up.push([[150, 500 - k * 10], [250, 500 - k * 10]]);
  await gesture(up); await settle();
  const c = await st();
  H.check(c.p < b.p - 30, `two fingers up flatten the map (${b.p.toFixed(1)}° -> ${c.p.toFixed(1)}°)`);
  const pinch = []; for (let k = 0; k <= 10; k++) pinch.push([[180 - k * 8, 400], [220 + k * 8, 400]]);
  await gesture(pinch); await settle();
  const d = await st();
  H.check(d.z > c.z + 0.5 && Math.abs(d.p - c.p) < 2, `pinch out zooms in, tilt kept (zoom ${c.z.toFixed(2)} -> ${d.z.toFixed(2)}, tilt ${c.p.toFixed(1)}° -> ${d.p.toFixed(1)}°)`);
  const pin = []; for (let k = 0; k <= 10; k++) pin.push([[100 + k * 8, 400], [300 - k * 8, 400]]);
  await gesture(pin); await settle();
  const d2 = await st();
  H.check(d2.z < d.z - 0.5, `pinch in zooms out (${d.z.toFixed(2)} -> ${d2.z.toFixed(2)})`);
  const tw = []; for (let k = 0; k <= 10; k++){ const t = k * 0.06; tw.push([[200 - 80 * Math.cos(t), 420 - 80 * Math.sin(t)], [200 + 80 * Math.cos(t), 420 + 80 * Math.sin(t)]]); }
  await gesture(tw); await settle();
  const d3 = await st(), db = ((d3.b - d2.b + 540) % 360) - 180;
  H.check(Math.abs(db) > 15 && Math.abs(d3.z - d2.z) < 0.15, `twist turns the map (${db.toFixed(1)}°, zoom ~kept)`);
  await page.evaluate(() => { const el = window.__terra.canvas, ev = (t) => el.dispatchEvent(new PointerEvent(t, { pointerId: 5, clientX: 196, clientY: 420, bubbles: true, isPrimary: true, pointerType: 'touch' })); ev('pointerdown'); ev('pointerup'); ev('pointerdown'); ev('pointerup'); });
  await H.terraIdle(page);
  const e = await st();
  H.check(e.z > d3.z + 0.8, `double tap zooms in (${d3.z.toFixed(2)} -> ${e.z.toFixed(2)})`);
  await gesture([[[150, 400], [250, 400]], [[150, 400], [250, 400]]]); await H.terraIdle(page);
  const f = await st();
  H.check(f.z < e.z - 0.8, `two-finger tap zooms out (${e.z.toFixed(2)} -> ${f.z.toFixed(2)})`);
  // a drag along the top of a steeply tilted view stays bounded
  await page.evaluate(() => window.__terra.jumpTo({ center: [86.9, 27.9], zoom: 10, pitch: 80, bearing: 0 })); await H.terraIdle(page);
  const g0 = await st();
  await page.evaluate(() => { const el = window.__terra.canvas, ev = (t, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: 196, clientY: y, bubbles: true, isPrimary: true, pointerType: 'touch' }));
    ev('pointerdown', 120); for (let k = 1; k <= 8; k++) ev('pointermove', 120 + k * 5); });   // finger still down: no coast (synthetic events have no real timing)
  const g1 = await st(), km = Math.hypot((g1.lon - g0.lon) * 111 * Math.cos(g0.lat * Math.PI / 180), (g1.lat - g0.lat) * 111);
  H.check(km < 12, `40 px drag near the horizon moves the camera ${km.toFixed(1)} km (bounded)`);
  await page.evaluate(() => window.__terra.canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, clientX: 196, clientY: 160, bubbles: true, pointerType: 'touch' })));
  await page.click('#map-reset'); await H.terraIdle(page);
  const h = await st();
  H.check(Math.abs(h.z - 4.7) < 0.3 && Math.abs(h.p - 20) < 1 && Math.abs(((h.b + 540) % 360) - 180) < 0.5, `the round button flies back to the opening view of the range (zoom ${h.z.toFixed(2)}, pitch ${h.p.toFixed(1)}°)`);
  // fully flat (pitch 0) still draws the map: the camera's up vector used to be parallel to the view there
  await page.evaluate(() => window.__terra.jumpTo({ center: [83.2, 30.4], zoom: 5, pitch: 0, bearing: 0 })); await page.waitForTimeout(1500);
  const ys = await page.evaluate(() => [window.__terra.project([83.2, 28.5]).y, window.__terra.project([83.2, 32]).y]);
  H.check(ys[0] - ys[1] > 100, `flat map is drawn properly: 3.5° of latitude spans ${Math.round(ys[0] - ys[1])} px (was squashed to a line)`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
