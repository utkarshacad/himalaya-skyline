// Ink settling (owner, 22 Dec 2026): pick a place and the contour lines round it darken like wet ink, then dry.
// The map must look exactly as before once it is dry, and go back to sleep (speed comes first).
const H = require('./harness');

H.run('terra: ink settles on the contour lines round a picked place', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra&ink', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready && window.__terra._layers.some((l) => l.id === 'lp-topo'), null, { timeout: 30000 });
  await H.terraIdle(page);

  // how dark the map is near the place and far from it, with the ink held at a given age (null = no ink)
  const look = (age) => page.evaluate((age) => {
    const m = window.__terra, gl = m.gl, v = VIEWPOINTS.find((q) => q.id === 'abc'), k = m._dpr || 1;
    m._inks = []; if (age != null) { m.inkAt([v.lon, v.lat]); m._inks[0].t0 = performance.now() - age * 1000; }
    m._mat = null; m._draw();
    const p = m.project([v.lon, v.lat]), at = (cx, cy, r) => { const n = Math.round(r * 2 * k), d = new Uint8Array(n * n * 4);
      gl.readPixels(Math.round((cx - r) * k), Math.round(m.canvas.height - (cy + r) * k), n, n, gl.RGBA, gl.UNSIGNED_BYTE, d); let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3; };
    const g = VIEWPOINTS.find((q) => q.id === 'gulmarg'), f = m.project([g.lon, g.lat]);
    return { near: at(p.x, p.y, 24), far: at(f.x, f.y, 24) };
  }, age);
  const dry = await look(null), wet = await look(2.8), late = await look(6.99), after = await look(null);
  H.check(dry.near > 60, `the map is drawn (${dry.near.toFixed(1)})`);
  H.check(dry.near - wet.near > 3, `wet: the lines round the place are darker (${dry.near.toFixed(1)} to ${wet.near.toFixed(1)})`);
  H.check(Math.abs(dry.far - wet.far) < .05, `and the rest of the map is not touched (${dry.far.toFixed(2)}, ${wet.far.toFixed(2)})`);
  H.check(Math.abs(late.near - dry.near) < .3 && after.near === dry.near, `it dries back to the same picture (${late.near.toFixed(2)}, ${after.near.toFixed(2)})`);

  // through the app: picking a place starts it; when it is dry the map sleeps
  await page.evaluate(() => { selectVp(VIEWPOINTS.find((q) => q.id === 'abc')); });
  H.check(await page.evaluate(() => window.__terra._inks.length > 0), 'picking a place starts the ink');
  const asleep = await page.waitForFunction(() => !window.__terra._inks.length && !window.__terra._running, null, { timeout: 40000, polling: 200 }).then(() => true).catch(() => false);
  H.check(asleep, 'when it is dry the map stops drawing');
  // by itself: the mouse passes over a peak, no click (owner: "it should happen even if i hover over it")
  const at = await page.evaluate(() => { const m = window.__terra; m.stop(); const v = VIEWPOINTS.find((q) => q.id === 'gulmarg'), k = VIEWPOINTS.find((q) => q.id === 'abc').peaks.find((q) => q[0] === 'Dhaulagiri') || VIEWPOINTS.find((q) => q.id === 'abc').peaks[0];
    m.jumpTo({ center: [84.5, 28.5], zoom: 5.4, pitch: 30, bearing: 0 }); const c = document.getElementById('lp-card'); if (c) c.style.visibility = 'hidden'; m._mat = null; return m.project([k[2], k[1]]); });
  const box = await page.evaluate(() => { const b = window.__terra.canvas.getBoundingClientRect(); return [b.left, b.top]; }), px = box[0] + at.x, py = box[1] + at.y;
  const inks = () => page.evaluate(() => window.__terra._inks.length), soon = () => page.waitForFunction(() => window.__terra._inks.length > 0, null, { timeout: 30000, polling: 50 }).then(() => true, () => false);
  await page.mouse.move(px, py + 230); await H.hold(page, 500, 'real time has to pass');
  H.check(await inks() === 0, 'nothing starts away from the peaks');
  await page.mouse.move(px, py + 2, { steps: 4 });
  H.check(await soon(), 'passing over a peak starts the ink without a click');
  const lift = await page.evaluate(() => { const m = window.__terra, k = m._inks[0], ll = [k.ll[0] + .35, k.ll[1]]; const p = (age) => { k.t0 = performance.now() - age * 1000; m._inkA = m._inkNow(); m._mat = null; return m.project(ll); };
    const flat = p(0), up = p(.9), o = Terra.inkLevel(Terra.SWELL_S); k.t0 = performance.now() - 900; return { dx: up.x - flat.x, end: o.lift }; });
  H.check(lift.dx > .5 && lift.dx < 14 && lift.end === 0, `the peak bulges a little, and goes flat again (${lift.dx.toFixed(1)} px)`);
  const zoomed = await page.evaluate(() => { const m = window.__terra, k = m._inks[0], z = m.s.zoom, out = []; for (const q of [z, 6.4, 7.5, 10.5]) { m.s.zoom = q; k.t0 = performance.now() - 900; const a = m._inkNow()[0]; out.push([a.lift, +(a.b * Math.pow(2, q)).toFixed(6)]); } m.s.zoom = z; return out; });
  H.check(zoomed[0][1] === zoomed[1][1] && zoomed[1][0] > .5 && zoomed[2][0] === 0 && zoomed[3][0] === 0, 'zooming in: the bulge keeps its size on screen, and is gone before the close-up ground');
  const t0 = await page.evaluate(() => window.__terra._inks[0].t0); for (const [a, b] of [[3, 0], [-6, 4], [5, -7], [0, 9]]) { await page.mouse.move(px + a, py + b); await H.hold(page, 420, 'real time has to pass'); }
  H.check(await page.evaluate((t) => window.__terra._inks.length === 1 && window.__terra._inks[0].t0 === t, t0), 'small moves on the same peak, or onto one a few pixels away, do not start it again');
  await page.mouse.move(px, py + 230); await H.hold(page, 500, 'real time has to pass'); await page.evaluate(() => { window.__terra._inks = []; });
  await page.mouse.down(); await page.mouse.move(px, py + 120, { steps: 3 }); const dragged = await inks(); await page.mouse.up();
  H.check(dragged === 0, 'dragging the map starts nothing');
  const many = await page.evaluate(() => { const m = window.__terra; for (let i = 0; i < 9; i++) m.inkAt([80 + i, 30]); const n = m._inks.length; m._draw(); const e = m.gl.getError(); m._inks = []; return [n, e]; });
  H.check(many[0] === 4 && many[1] === 0, 'at most four wet places at once');
  // a finger: resting on a peak starts it, dragging from there does not
  // each gesture is sent in one go: on a slow machine two calls can be further apart than the 140 ms that make a rest
  const touch = (list) => page.evaluate((list) => { const c = window.__terra.canvas; for (const [type, x, y] of list) c.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, clientX: x, clientY: y })); }, list);
  const home = async () => { await page.evaluate(() => { window.__terra.jumpTo({ center: [84.5, 28.5], zoom: 5.4, pitch: 30, bearing: 0 }); }); await H.terraDrawn(page); await page.evaluate(() => { window.__terra._inks = []; }); };
  await home(); await touch([['pointerdown', px, py], ['pointermove', px + 30, py]]); await H.hold(page, 400, 'proving that nothing starts'); const pan = await inks(); await touch([['pointerup', px + 30, py]]);
  await home(); await touch([['pointerdown', px, py]]); const rest = await soon(); await touch([['pointerup', px, py]]);
  H.check(pan === 0 && rest, 'a finger resting on a peak starts it, a drag does not');
  // dark has no contour lines on the map: a pick only lifts the ground a little
  await page.evaluate(() => { setAppTheme('dark'); selectVp(VIEWPOINTS.find((q) => q.id === 'kausani')); });
  H.check(await page.evaluate(() => window.__terra._inks.length > 0 && !window.__terra._inks[window.__terra._inks.length - 1].ink), 'dark: no lines, so no ink, only the bulge');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));

  // off with reduced motion
  const still = await H.open({ browser, query: '?engine=terra&ink', theme: 'light' });
  await still.page.emulateMedia({ reducedMotion: 'reduce' }); await still.page.reload();
  await still.page.waitForFunction(() => window.__terra && window.__terra.ready && GameHooks.selectVp, null, { timeout: 30000 });
  await still.page.evaluate(() => { selectVp(VIEWPOINTS.find((q) => q.id === 'abc')); });
  H.check(await still.page.evaluate(() => reduced && !window.__terra._inks.length), 'off with reduced motion');
  return browser;
});
