// "What can I see?" and the flight from peak to peak (owner, 27 Dec 2026): the list names what stands in view and turns to it, a flight
// crosses the ground on screen without an empty or black frame and lands on the real top, the way back works, and the quiz gives nothing away.
const H = require('./harness');
// how much the picture varies: a blank one, whatever its colour, has almost no spread
const spread = (page) => page.evaluate(() => { drawGL(); const c = document.createElement('canvas'); c.width = 60; c.height = 100; const x = c.getContext('2d'); x.drawImage(document.getElementById('gl'), 0, 0, 60, 100);
  const d = x.getImageData(0, 0, 60, 100).data, v = []; for (let i = 0; i < d.length; i += 4) v.push(d[i + 3] < 250 ? NaN : (d[i] + d[i + 1] + d[i + 2]) / 3); const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); });
H.run('peak-fly: the list of mountains, and the flight to one', async (keep) => {
  await H.serve();
  const browser = await require('playwright').chromium.launch({ args: H.LAUNCH_ARGS });
  keep(browser);
  const { page, errors } = await H.open({ browser, theme: 'light', noMap: true, viewport: { width: 393, height: 700 } });
  await H.enter(page, 'kalapatthar'); await page.waitForFunction(() => CUR.more.length); await H.panoDrawn(page);
  // the list
  await page.click('#inview-btn'); await H.shot(page, 'inview-list');
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.iv-row')].map((r) => r.textContent));
  const all = await rows(), hs = await page.evaluate(() => InView.seen().map((p) => p.h));
  H.check(/^Everest8,849 m/.test(all[0]) && all.some((t) => t.startsWith('Nuptse')) && all.length > 12, `the highest first, small names too (${all.length}: ${all.slice(0, 3).join(', ')})`);
  H.check(hs.every((h, i) => !i || h <= hs[i - 1]), 'in the order of height');
  await page.click('.iv-row:has-text("Ama Dablam") button'); await H.panoDrawn(page);
  await page.waitForFunction(() => { const p = CUR.peaks.find((q) => q.name === 'Ama Dablam'); return Math.abs(angDiff(p.az, view.heading)) < 0.01; });
  H.check(await page.evaluate(() => document.getElementById('inview').hidden && infoPeak.name === 'Ama Dablam'), 'a tap turns to the mountain, opens its card and closes the list');
  // a tap on the mountain itself, below its top; and on the open sky
  await page.evaluate(() => hideInfo()); await H.panoDrawn(page);
  const at = await page.evaluate(() => { const p = projectPeak(CUR.peaks.find((q) => q.name === 'Ama Dablam')); return [p.x, p.y]; });
  await page.mouse.click(at[0], at[1] + 12); H.check(await page.evaluate(() => infoPeak && infoPeak.name) === 'Ama Dablam', 'a tap on the mountain itself opens its card');
  await page.mouse.click(at[0], 130); H.check(await page.evaluate(() => infoPeak) === null, 'a tap on the sky closes it');
  // the quiz: neither names nor heights
  await page.evaluate(() => setLabels('quiz')); await page.click('#inview-btn');
  const quiz = (await rows()).join(' '); H.check(!/Everest|Nuptse|\d,\d{3} m/.test(quiz) && /Not named yet/.test(quiz) && await page.evaluate(() => !document.querySelector('.iv-fly')), 'in the quiz the list gives no name, height or flight away');
  await page.keyboard.press('Escape'); await page.evaluate(() => setLabels('all'));
  const open = () => page.evaluate(() => !document.getElementById('inview').hidden);
  await page.click('#inview-btn'); await page.evaluate(() => setLabels('quiz')); H.check(!await open(), 'a quiz that starts closes the open list with its names'); await page.evaluate(() => setLabels('all'));
  await page.click('#inview-btn'); const h0 = await page.evaluate(() => view.heading);
  await page.mouse.move(200, 130); await page.mouse.down(); await page.mouse.move(120, 130, { steps: 4 }); await page.mouse.up();
  H.check(!await open() && await page.evaluate((h) => view.heading !== h, h0), 'a drag closes the list and turns the view'); await page.evaluate(() => { cancelMoves(); vel = 0; });
  // a build that fails, and one that never comes
  const failed = await page.evaluate(async () => { const real = warmViewpoint; warmViewpoint = () => Promise.reject(new Error('no signal')); PanoCam.go(0, 0, 900); const went = await PeakFly.to(CUR.peaks.find((p) => p.name === 'Everest')); warmViewpoint = real;
    const r = { went, up: Math.round(eyeOff), go: eyeGo.e || eyeGo.n, busy: Warm.diving || !!intro, says: document.getElementById('info').textContent }; PanoCam.go(0, 0, 0); hideInfo(); return r; });
  H.check(!failed.went && failed.up === 900 && !failed.go && !failed.busy && /did not load/.test(failed.says), 'without a connection the eye comes back to where and how high it was, and says so');
  // the flight
  const pictures = await page.evaluate(() => GLPano.mesh.eye); H.check(pictures > 5000, 'it starts from the ground on screen');
  await page.click('#inview-btn'); await page.click('.iv-row:first-child .iv-fly');
  const seen = [];
  for (const u of [0.1, 0.45, 0.8]) { await page.waitForFunction((u) => PeakFly.trip && PeakFly.trip.u > u, u, { polling: 20 }); seen.push(await spread(page)); }
  await H.shot(page, 'peak-fly-way');
  H.check(seen.every((s) => s > 12), `ground and sky all the way, no empty picture (${seen.map((s) => s.toFixed(0)).join(', ')})`);
  await page.waitForFunction(() => !PeakFly.trip); await H.panoDrawn(page); await H.shot(page, 'peak-fly-top');
  const top = await page.evaluate(() => ({ name: CUR.def.name, lat: CUR.lat, lon: CUR.lon, says: document.getElementById('pl-elev').textContent, own: InView.seen().some((p) => p.name === 'Everest'), lhotse: InView.seen().some((p) => p.name === 'Lhotse'), go: eyeGo.e || eyeGo.n, busy: Warm.diving || !!intro }));
  H.check(top.name === 'Everest' && Math.abs(top.lat - 27.988) < 0.006 && Math.abs(top.lon - 86.925) < 0.006, `it lands on the top of Everest (${top.lat.toFixed(4)}, ${top.lon.toFixed(4)})`);
  H.check(top.says === '8,849 m' && top.lhotse && !top.own, `with its real height (${top.says}) and its neighbours in the list, not itself`);
  H.check(!top.go && !top.busy, 'the eye stands on the new ground and the view can be moved again');
  // and back
  await page.click('#inview-btn'); await page.click('.iv-back'); await page.waitForFunction(() => PeakFly.trip); await page.waitForFunction(() => !PeakFly.trip);
  H.check(await page.evaluate(() => CUR.def.id === 'kalapatthar' && PeakFly.from === null), 'the way back leads to the place it came from');
  // off at once after a switch to dark: the ground that comes into sight on the way has its shading. The flight waits for it, but
  // six seconds at most, which a slow machine can need more than: then it must have waited them
  await H.panoDrawn(page); const lit = await page.evaluate(async () => {
    const m = GLPano.mesh, real = warmViewpoint, lit = () => !!m.whole && !m.relighting && m.light === meshLight(); let land; const held = new Promise((r) => { land = r; });
    warmViewpoint = async (...a) => { await held; return real(...a); };                                // no landing before the shading has been looked at
    setAppTheme('dark'); const t0 = performance.now(); PeakFly.to(CUR.peaks.find((p) => p.name === 'Everest'));
    await waitFor(() => PeakFly.trip && PeakFly.trip.u > 0.02, 60000); const r = { ms: Math.round(performance.now() - t0), u: PeakFly.trip.u, lit: lit() };
    await waitFor(() => lit() || (finishMesh(m), false), 60000); r.later = lit(); warmViewpoint = real; land(); return r; });
  H.check(lit.u > 0 && lit.later && (lit.lit || lit.ms > 6000), `after a switch to dark it waits for the new shading, and the shading comes (${JSON.stringify(lit)})`);
  await page.waitForFunction(() => !PeakFly.trip);
  H.check(errors.length === 0, 'no console errors ' + errors.join(' | ').slice(0, 200));
  return browser;
});
