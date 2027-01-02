// ?paint, every place painted on the device (a test version): nothing is made beforehand. A normal visit loads none of it; with the switch every piece is painted once and
// then only the light moves, so pulling the sun or turning back paints nothing again; flying up paints it again from there; the map gets its memory back.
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

  // the sun's path in the sky: always an arch (owner's rule), from ridge to ridge, there from the first touch of the sun on
  const path_ = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const pulled = PaintPath.open(); GLPano.paint.onHour(16);   // pulled above: now as if the place had just opened, in the afternoon
    const A = PaintPath.arch(), ink = (id = 'sunpath') => { const cv = $(id); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 0; return n; };
    const bend = []; for (let i = 2; i < A.line.length; i++) { const [a, b, c] = [A.line[i - 2], A.line[i - 1], A.line[i]]; bend.push((c.al - b.al) * (b.az - a.az) - (b.al - a.al) * (c.az - b.az)); }
    const S = PanoPaint.sunAt, off = (h) => Math.hypot(A.at(h).az - S(h).az, A.at(h).al - S(h).al), h0 = view.heading, p0 = view.pitch, P = GLPano.paint, sun = PaintPath.spot(P.hour);
    PanoCam.look(sun.az, p0); viewMoved(); await wait(100); drawGL(); const quiet = ink(), disc = ink('sundisc');
    const s = { clientX: innerWidth / 2, clientY: innerHeight / 2 - (sun.al - view.pitch) * drawGL.v.W / view.hfov };
    const miss = PaintPath.tap({ ...s, clientX: 20 }), hit = PaintPath.tap(s); await wait(500); drawGL(); const seen = ink(), t = performance.now(); for (let i = 0; i < 60; i++) PaintPath.draw(drawGL.v); const ms = (performance.now() - t) / 60;
    const was = P.shown; P.shown = false; PaintPath.draw(drawGL.v); const gone = ink() + ink('sundisc'); P.shown = was; drawGL(); const after = ink(); PanoCam.look(h0, p0); viewMoved(); drawGL();
    return { round: bend.every((b) => b < 0), rise: off(A.up), set: off(A.down), quiet, disc, seen, gone, after, miss, hit, pulled, ms };
  });
  console.log(`  the sun's path costs ${path_.ms.toFixed(2)} ms of the processor a frame here`);
  H.check(path_.round, 'the path of the sun bends all the way'); H.check(path_.rise < .02 && path_.set < .02, 'it starts and ends where the sun truly rises and sets');
  H.check(path_.quiet === 0 && path_.disc > 1000 && path_.pulled && path_.hit && !path_.miss && path_.after > 1000, 'no path when the place opens; a tap on the sun brings it and it stays');
  H.check(path_.seen > 1000 && path_.gone === 0, `it is drawn in the painting (${path_.seen} dots) and nowhere else`);

  // turning away and back finds the finished pieces
  const back = await page.evaluate(async () => { const P = GLPano.paint, h = view.heading; PanoCam.look(h + .3, view.pitch); viewMoved(); drawGL(); PanoCam.look(h, view.pitch); viewMoved(); drawGL(); return P.inView(); });
  H.check(back, 'turning back finds every piece finished');

  // the names stand on the painted tops: Everest's outline is where the game says its summit is
  const top = await page.evaluate(() => { const e = CUR.peaks.find((p) => p.name === 'Everest'); return { at: Math.atan2(e.hs - e.d * e.d * CURV - CUR.eye, e.d), land: GLPano.paint.skylineAt(e.az) }; });
  H.check(Math.abs(top.at - top.land) < 0.012, `Everest is painted ${((top.land - top.at) * 57.3).toFixed(2)} degrees from its name`);

  // distances still come from the real ground
  const far = await page.evaluate(() => { GLPano.settle(); drawGL(); GLPano.readDepthGrid(4); const g = GLPano.grid; let n = 0; for (const d of g.data) if (Number.isFinite(d)) n++; return n / g.data.length; });
  H.check(far > .2 && far < .95, `the telescope still has its distances (${(far * 100).toFixed(0)} % ground)`);

  // zoomed out as far as it goes and pushed down, the picture ends inside the painting, and the stones stay a low strip (owner's iPhone, 2 Jan: a pale band)
  const wide = await page.evaluate(async () => { const p0 = view.pitch, f0 = view.hfov, foot = () => view.pitch - cssSize().H / 2 * view.hfov / cssSize().W;
    PanoCam.zoomTo(9); for (let i = 0; i < 300 && PanoCam.stepZoom(50); i++); PanoCam.look(view.heading, clampPitch(-9)); viewMoved();
    const o = { foot: foot(), strip: (-.475 - foot()) * cssSize().W / view.hfov }; PanoCam.lens(f0); const back = Math.abs(view.pitch - p0); PanoCam.look(view.heading, p0); viewMoved(); return { ...o, back }; });
  H.check(wide.foot > -1.34 && wide.strip < 100, `zoomed right out the picture ends ${(wide.foot * 57.3).toFixed(0)} degrees down, the stones ${wide.strip.toFixed(0)} px high`);

  // every arrival shows the strip at your feet, also where the highest peak makes one look up (it was gone there, owner 2 Jan)
  const feet = await page.evaluate(() => { const v = startView({ az: 1, hs: CUR.eye + 9000, d: 9000 }, { eye: CUR.eye }); return (-.475 - (v.pitch - v.H / 2 * v.hfov / v.W)) * v.W / v.hfov; });
  H.check(Math.abs(feet - 84) < 1, `looking up at a high peak the strip is still ${feet.toFixed(0)} px`);

  // up in the air the place is painted again from there, and again on the ground; without the stones at your feet
  await page.evaluate(() => setEyeOffset(600)); await page.waitForFunction(() => eyeOff === 600); await page.waitForTimeout(600); await there();
  const air = await page.evaluate(() => { const e = CUR.peaks.find((p) => p.name === 'Everest'); return { painted: GLPano.last().painted, off: Math.abs(Math.atan2(e.hs - e.d * e.d * CURV - curEye(), e.d) - GLPano.paint.skylineAt(e.az)) }; });
  H.check(air.painted && air.off < .012, `600 m up it is painted again, from up there (Everest ${(air.off * 57.3).toFixed(2)} degrees off)`);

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
