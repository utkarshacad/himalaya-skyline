// Terra M3 (brief §6 parity): the app's own features must work on the Terra engine, not just MapLibre. terra-journey
// already covers pins -> card and the route-strip pip -> card in both themes; this test covers the rest of the M3
// list that could silently break on Terra: the score chip, the data-source attribution, keyboard ←/→ navigation,
// the rivers code path surviving (off by default), and reduced-motion flights jumping instead of easing.
const H = require('./harness');

H.run('terra M3: score, attribution, keyboard nav and the rivers path all work on Terra', async (keep) => {
  // rivers:true exercises the (default-off) rivers code path under Terra — it must not throw.
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light', rivers: true });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });

  // one progress count on the map (owner's pick, 19 Dec): the summit badges chip, no separate score chip
  H.check(await page.evaluate(() => !!document.getElementById('lp-badge-chip') && !document.getElementById('home-score')), 'the map shows the Summits chip and no separate score chip');

  // data-source attribution (brief §6: terrain credit must stay visible)
  const attrib = await page.evaluate(() => { const a = document.querySelector('.terra-attrib .tx'); return a ? a.textContent : null; });
  H.check(!!attrib && /Mapzen|AWS|Natural Earth/i.test(attrib), `the terrain attribution is shown (${attrib || 'none'})`);

  // the route strip exists with all five stops
  const pips = await page.evaluate(() => document.querySelectorAll('#lp-route li').length);
  H.check(pips >= 5, `the route strip has the five stops (${pips})`);

  // keyboard ←/→ drives the journey: ArrowRight runs step() -> selectVp() -> a flight, so the camera target moves
  const t0 = await page.evaluate(() => ({ lon: window.__terra.t.lon, lat: window.__terra.t.lat }));
  await page.evaluate(() => window.focus());
  await page.keyboard.press('ArrowRight');
  // wait (up to 5 s) for the flight to start moving the target: a fixed 200 ms raced the flight start on slower machines
  await page.waitForFunction((t0) => Math.abs(window.__terra.t.lon - t0.lon) > 0.05 || Math.abs(window.__terra.t.lat - t0.lat) > 0.05, t0, { timeout: 5000, polling: 50 });
  const t1 = await page.evaluate(() => ({ lon: window.__terra.t.lon, lat: window.__terra.t.lat }));
  H.check(Math.abs(t1.lon - t0.lon) > 0.05 || Math.abs(t1.lat - t0.lat) > 0.05, `ArrowRight moved the camera toward a viewpoint (Δlon ${(t1.lon - t0.lon).toFixed(2)}, Δlat ${(t1.lat - t0.lat).toFixed(2)})`);

  // rivers path survived loading with HS_RIVERS on
  H.check(errors.length === 0, 'rivers path + home load raised no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));

  // ---- reduced motion: a viewpoint flight must JUMP, not ease (brief §6 / reduced-motion rule) ----
  const rctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1330, height: 640 } });
  const r = await H.open({ query: '?engine=terra', theme: 'light', browser, context: rctx });
  await r.page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });
  // click the last route pip and check the camera has already settled on it a moment later (no long ease)
  await r.page.evaluate(() => { const li = document.querySelectorAll('#lp-route li'); const b = li[li.length - 1] && li[li.length - 1].querySelector('button'); b && b.click(); });
  await r.page.waitForTimeout(150);
  const settled = await r.page.evaluate(() => { const m = window.__terra; return { easing: m.isEasing(), gap: Math.abs(m.s.lon - m.t.lon) + Math.abs(m.s.lat - m.t.lat) }; });
  H.check(!settled.easing && settled.gap < 0.01, `reduced motion jumps the flight instead of easing (easing ${settled.easing}, gap ${settled.gap.toFixed(3)})`);
  H.check(r.errors.length === 0, 'reduced-motion page raised no console errors' + (r.errors.length ? ': ' + r.errors.slice(0, 4).join(' | ') : ''));

  return browser;
});
