// Last light (owner, 22 Dec 2026): in the panorama, the switch from light to dark plays a slow sunset. A soft light rises
// from the bottom and leaves grey behind, then night. It must end exactly on the dark look, and never stand in anyone's way.
const H = require('./harness');

H.run('last light: the slow switch from light to dark', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, query: '?dusk', viewport: { width: 900, height: 600 } });
  keep(browser);
  await H.enter(page, 'pangarchulla');
  await page.waitForFunction(() => GLPano.ready && !document.getElementById('play').classList.contains('intro'), null, { timeout: 60000 });
  const press = () => page.evaluate(() => document.getElementById('theme-btn').click());
  const state = () => page.evaluate(() => ({ on: LastLight.on(), theme: PREFS.theme, body: document.body.dataset.theme, cls: document.getElementById('play').classList.contains('dusk') }));
  // average colour just under a summit, and of the sky, from a fresh frame
  const look = (t) => page.evaluate((t) => new Promise((done) => {
    if (t != null) LastLight.test.seek(t);
    requestDraw(); requestAnimationFrame(() => requestAnimationFrame(() => {
      const v = GLPano.last ? GLPano.last() : null, gl = GLPano.gl, cv = GLPano.canvas, k = cv.width / cv.clientWidth; requestDraw(); drawGL();
      for (let i = 0; i < 90 && GLPano.slides && !GLPano.slide.settled; i++) drawGL();   // a frame that leaves the finished picture standing has nothing to read back
      const px = (x, y, r) => { const n = Math.round(r * 2 * k), d = new Uint8Array(n * n * 4); gl.readPixels(Math.round((x - r) * k), Math.round(cv.height - (y + r) * k), n, n, gl.RGBA, gl.UNSIGNED_BYTE, d);
        const s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) s[c] += d[i + c]; return s.map((q) => q / (d.length / 4)); };
      const main = CUR.peaks.find((p) => p.name === CUR.def.main), at = project(main.az, main.d, main.hs);
      done({ peak: px(at.x, at.y + 9, 4), low: px(at.x, at.y + 70, 8), sky: px(450, 40, 10), foot: px(450, 520, 10) });
    }));
  }), t);
  const warm = (c) => c[0] - c[2], lum = (c) => (c[0] + c[1] + c[2]) / 3;

  const day = await look(null);
  await press();
  H.check((await state()).on && (await state()).theme === 'light', 'the button starts the sunset; the controls are still light');
  const first = await look(4); await look(5.3);   // night begins to show at 5 s; first seen later, it fades in over 1.5 s of its own
  const glow = await look(8.5), late = await look(12), last = await look(14), dusk = await look(18.8);
  const up = (a, k) => warm(a[k]) - warm(day[k]), fmt = (...v) => v.map((q) => q.toFixed(0)).join(', ');
  H.check(up(first, 'foot') > 15 && up(first, 'foot') > up(first, 'peak') + 10, `the light starts at the bottom (${fmt(up(first, 'foot'), up(first, 'peak'))} on the peak)`);
  H.check(up(glow, 'peak') > 25, `then it reaches the main peak (${fmt(up(glow, 'peak'))})`);
  H.check(Math.abs(warm(last.foot)) < 12 && Math.abs(warm(last.low)) < 14 && warm(late.peak) > warm(late.foot), `behind it the ground turns grey, the lowest part first (${fmt(warm(late.foot), warm(late.peak), warm(last.foot), warm(last.low))})`);
  H.check(lum(day.sky) > lum(glow.sky) && lum(glow.sky) > lum(late.sky) && lum(late.sky) > lum(dusk.sky), `the sky goes down step by step (${[day, glow, late, last, dusk].map((q) => lum(q.sky).toFixed(0)).join(', ')})`);
  const mid = await state(); H.check(mid.theme === 'dark' && mid.body === 'dark', 'the controls have turned dark on the way');
  await page.evaluate(() => LastLight.test.seek(21));
  await page.waitForFunction(() => !LastLight.on(), null, { timeout: 60000 });
  await page.waitForFunction(() => GLPano.mesh.light === 'moon' && !GLPano.fading, null, { timeout: 60000 });   // the night's own shadows are in
  const night = await look(null), end = await state();
  H.check(!end.cls && end.theme === 'dark', 'it ends in the dark look');
  await page.evaluate(() => { GLPano.setTheme('dark'); });
  const plain = await look(null);
  H.check(['peak', 'low', 'sky'].every((k) => night[k].every((v, i) => Math.abs(v - plain[k][i]) < .01)), 'which is the same picture as dark always was');
  H.check(['peak', 'low', 'sky', 'foot'].every((k) => dusk[k].every((v, i) => Math.abs(v - night[k][i]) < 14)), 'and nothing jumps at the end');

  // never in the way: a second press goes straight to night, another choice wins, leaving finishes it
  await page.evaluate(() => { setPanoLightLook('dawn'); setAppTheme('light'); }); await press();
  H.check((await state()).on, 'it plays again next time');
  await press(); H.check(!(await state()).on && (await state()).theme === 'dark', 'a second press goes straight to night');
  await page.evaluate(() => setAppTheme('light')); await press(); await page.evaluate(() => LastLight.test.seek(12.5));
  await page.waitForFunction(() => PREFS.theme === 'dark', null, { timeout: 60000 });
  await press(); H.check(!(await state()).on && (await state()).theme === 'dark', 'also once the buttons have changed over (it used to jump back to paper)');
  await page.evaluate(() => setAppTheme('light')); await press(); await page.evaluate(() => setAppTheme('light'));
  H.check(!(await state()).on && (await state()).theme === 'light', 'choosing light while it plays wins at once');
  await press(); await page.evaluate(() => goHome());
  H.check(!(await state()).on && (await state()).theme === 'dark', 'going back to the map finishes it');
  H.check(errors.length === 0, 'no console errors ' + errors.slice(0, 3).join(' | '));

  // a phone held upright sees much further down: the light must start at the bottom edge there too
  const tall = await H.open({ browser, theme: 'light', noMap: true, query: '?dusk', viewport: { width: 390, height: 844 } });
  await H.enter(tall.page, 'pangarchulla');
  await tall.page.waitForFunction(() => GLPano.ready && !document.getElementById('play').classList.contains('intro'), null, { timeout: 60000 });
  const rows = (t) => tall.page.evaluate((t) => { if (t != null) { document.getElementById('theme-btn').click(); LastLight.test.seek(t); LastLight.frame(performance.now()); } drawGL();
    const gl = GLPano.gl, cv = GLPano.canvas, d = new Uint8Array(4), at = (y) => { gl.readPixels(cv.width >> 1, Math.round(cv.height * (1 - y)), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); return d[0] - d[2]; }; return [at(.97), at(.7)]; }, t);
  const p0 = await rows(null), p1 = await rows(2.5);
  H.check(p1[0] - p0[0] > 8 && p1[0] - p0[0] > p1[1] - p0[1], `on a tall phone it starts at the bottom edge too (${fmt(p1[0] - p0[0], p1[1] - p0[1])} higher up)`);

  const still = await H.open({ browser, theme: 'light', noMap: true, query: '?dusk' });
  await still.page.emulateMedia({ reducedMotion: 'reduce' }); await still.page.reload(); await still.page.waitForFunction(() => !!window.__game);
  await H.enter(still.page, 'pangarchulla');
  await still.page.waitForFunction(() => GLPano.ready, null, { timeout: 60000 });
  await still.page.evaluate(() => document.getElementById('theme-btn').click());
  H.check(await still.page.evaluate(() => !LastLight.on() && PREFS.theme === 'dark'), 'with reduced motion it switches at once');
  return browser;
});
