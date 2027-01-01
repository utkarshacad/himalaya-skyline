// ?paint, every place painted on the device (a test version): nothing is made beforehand. A normal visit loads none of it; with the switch every piece is painted once and
// then only the light moves, so pulling the sun or turning back paints nothing again; flying up and the map get the normal game back.
const H = require('./harness');
const FILES = /paint-|pano-paint|assets\/panorama/;

const mean = (page) => page.evaluate(() => { drawGL(); const gl = GLPano.gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
  const s = [0, 0, 0], tones = new Set(); let n = 0; for (let i = 0; i < b.length; i += 4 * 97, n++) { for (let k = 0; k < 3; k++) s[k] += b[i + k]; tones.add(b[i] >> 3); } return { rgb: s.map((v) => v / n), tones: tones.size }; });
const away = (a, b) => Math.hypot(...a.rgb.map((v, i) => v - b.rgb[i]));

H.run('paint: the painted panorama is painted once, and only behind its switch', async (keep) => {
  const plain = await H.open({ theme: 'light', noMap: true, viewport: { width: 300, height: 520 } }); keep(plain.browser);
  const asked = await plain.page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
  H.check(asked.length > 10 && !asked.some((u) => FILES.test(u)), 'a normal visit loads none of its files');
  H.check(await plain.page.evaluate(() => !PAINT && GLPano.paint === null && VIEWPOINTS.find((v) => v.id === 'kalapatthar').snap === 300), 'and nothing about the game is changed');
  await plain.browser.close();

  const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, viewport: { width: 300, height: 520 }, query: '?paint' }); keep(browser);
  await H.enter(page, 'kalapatthar');
  const there = () => page.waitForFunction(() => GLPano.last() && GLPano.last().painted && !GLPano.paint.easing && GLPano.paint.inView(), null, { timeout: 120000, polling: 200 });
  await there();
  const morning = await mean(page);
  H.check(morning.tones > 8, `the painting is on the screen (${morning.tones} tones)`);
  H.check(await page.evaluate(() => !$('sunarc').hidden), 'and the sun can be pulled');

  // the sun, a whole day: another picture, not one new piece of the places already painted
  const made = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((u) => /assets\/panorama/.test(u)).length);
  H.check(made === 0, 'nothing prepared beforehand was loaded');
  const day = await page.evaluate(async () => { const P = GLPano.paint, input = document.querySelector('#sunarc input'), seen = P.names(); let again = 0;
    for (const t of [0, 250, 500, 750, 1000]) { input.value = t; input.dispatchEvent(new Event('input')); for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); if (!P.inView()) again++; }
    return { again, kept: seen.every((k) => P.names().includes(k)), text: document.querySelector('#sunarc output').textContent }; });
  const dusk = await mean(page);
  H.check(day.again === 0 && day.kept, 'a whole day of sun painted nothing in view again');
  H.check(/^(5:5|6:0)\d PM$/.test(day.text) && away(morning, dusk) > 12, `the light changed the picture (${away(morning, dusk).toFixed(0)} apart, clock ${day.text})`);

  // turning away and back finds the finished pieces
  const back = await page.evaluate(async () => { const P = GLPano.paint, h = view.heading; PanoCam.look(h + .3, view.pitch); viewMoved(); drawGL(); PanoCam.look(h, view.pitch); viewMoved(); drawGL(); return P.inView(); });
  H.check(back, 'turning back finds every piece finished');

  // the names stand on the painted tops: Everest's outline is where the game says its summit is
  const top = await page.evaluate(() => { const e = CUR.peaks.find((p) => p.name === 'Everest'); return { at: Math.atan2(e.hs - e.d * e.d * CURV - CUR.eye, e.d), land: GLPano.paint.skylineAt(e.az) }; });
  H.check(Math.abs(top.at - top.land) < 0.012, `Everest is painted ${((top.land - top.at) * 57.3).toFixed(2)} degrees from its name`);

  // distances still come from the real ground
  const far = await page.evaluate(() => { GLPano.settle(); drawGL(); GLPano.readDepthGrid(4); const g = GLPano.grid; let n = 0; for (const d of g.data) if (Number.isFinite(d)) n++; return n / g.data.length; });
  H.check(far > .2 && far < .95, `the telescope still has its distances (${(far * 100).toFixed(0)} % ground)`);

  // up in the air the normal look takes over, and nothing is left behind on the map
  const air = await page.evaluate(async () => { PanoCam.eye(600); viewMoved(); for (let i = 0; i < 600 && GLPano.last().painted; i++) await new Promise(requestAnimationFrame);   // the normal look's shaders may still be building
    const up = !!GLPano.last().painted; PanoCam.resetEye(); drawGL(); return { up, down: !!GLPano.last().painted }; });
  H.check(!air.up && air.down, 'flying up shows the normal ground, back down the painting');
  // a searched spot nobody prepared: its own painting, snow line and hour, and nothing of the last place
  const was = await page.evaluate(() => ({ snow: PanoPaint.PLACE.snow, at: PanoPaint.PLACE.lat }));
  await page.evaluate(async () => { await Search.load(); await enterViewpoint(Search.viewpoint({ name: 'A meadow', lat: 34.3, lon: 75.05, kind: 'Spot', h: 0 })); });
  await there(); const other = await mean(page), now = await page.evaluate(() => ({ snow: PanoPaint.PLACE.snow, at: PanoPaint.PLACE.lat, id: PanoPaint.PLACE.id === CUR.def.id, times: Object.keys(GLPano.paint.times).length }));
  H.check(now.id && Math.abs(now.at - 34.3) < .01 && now.snow < was.snow - 800 && other.tones > 8, `a searched meadow in Kashmir is painted too (snow from ${Math.round(now.snow)} m, ${other.tones} tones)`);
  H.check(now.times === 6, 'and every step of it was timed');
  const freed = await page.evaluate(() => { const P = GLPano.paint; GLPano.clearMesh(); return { state: P.state, names: P.names().length, err: GLPano.gl.getError() }; });
  H.check(freed.state === 'off' && freed.names === 0 && freed.err === 0, 'back on the map its memory is given back');
  H.check(errors.length === 0, `no page errors (${errors.slice(0, 2)})`);
});
