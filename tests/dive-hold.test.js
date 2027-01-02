// Dive in, tapped before the warm build is in (Terra engine). Shares its helpers with dive.test.js.
// Dive in without a loading screen: the postcard warms the panorama while it is open, the tap commits it at once and the
// camera swoops straight away; tapped too early, the camera holds on a calm frame until the build is in. Phone-sized.
const H = require('./harness');
const PHONE = { width: 393, height: 852 };

async function openCard(page, id) {
  await page.evaluate((id) => vpMarkerEls[id].click(), id);
  await page.waitForFunction(() => !document.getElementById('lp-card').hidden, null, { timeout: 60000 });
}
// watch the dive from the page: loader or old photo overlay ever shown, camera moving soon after the tap, dive phases
async function watchDive(page) {
  await page.evaluate(() => {
    const W = window.__W = { t0: performance.now(), loader: false, overlay: false, firstMove: null, phases: [] };
    const z0 = map.getZoom(), p0 = map.getPitch();
    addEventListener('hs-dive', (e) => W.phases.push([e.detail.phase, Math.round(performance.now() - W.t0)]));
    (function tick() {
      if (!document.getElementById('loader').hidden) W.loader = true;
      if (document.getElementById('lp-dive')) W.overlay = true;
      if (W.firstMove == null && (Math.abs(map.getZoom() - z0) > 1e-4 || Math.abs(map.getPitch() - p0) > 1e-3)) W.firstMove = Math.round(performance.now() - W.t0);
      const d = window.__game.diveStats(); if (!(d && d.total && d.tap > W.t0)) requestAnimationFrame(tick);
    })();
  });
  // software GL on a shared CI runner can keep the main thread busy for a while after a dive (other waits here allow 240 s)
  await page.click('#lp-dive-btn', { timeout: 120000 });
  // a second touch lands on the map while the camera flies: no card may open over the dive (owner's iPhone, 2 Jan 2027)
  const diving = await page.evaluate(() => { const on = Warm.diving; for (const el of Object.values(vpMarkerEls)) el.click(); Treks.TREKS.forEach((t) => Treks.open(t)); return on; });
  await page.waitForFunction(() => { const d = window.__game.diveStats(); return d && d.total && d.tap > window.__W.t0; }, null, { timeout: 240000, polling: 200 });
  return page.evaluate((diving) => ({ ...window.__W, diving, card: !document.getElementById('lp-card').hidden, stats: window.__game.diveStats(), ready: window.__game.ready(), intro: document.getElementById('play').classList.contains('intro') }), diving);
}

H.run('dive: tapped before the build is in → calm hold, then the swoop; home and dive again (Terra, phone)', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', query: '?nointro&engine=terra', viewport: PHONE, drawSwitch: true });
  keep(browser);
  await page.waitForFunction(() => window.map && map.areTilesLoaded(), null, { timeout: 240000 });
  await H.drawing(page, false);                            // phases and state only; dive.test.js does the same dive with the picture drawn
  await openCard(page, 'pangarchulla');
  const r = await watchDive(page);
  H.check(!r.loader && !r.overlay, 'no loading screen on an early tap');
  H.check(r.diving && !r.card, 'a place touched on the map during the dive opens no card over the panorama');
  H.check(r.firstMove != null && r.firstMove < 800, `the opening move starts at once (${r.firstMove} ms)`);
  const ph = r.phases.map(p => p[0]).join();
  // one calm hold at most: before the swoop for the build, or just after it for the map's close-up tiles or the panorama's
  // upload (which one depends on the machine: CI, 22 Dec, 'swoop@3077 hold@3371')
  H.check(/^start,(hold,)?swoop,land$/.test(ph) || (ph === 'start,swoop,hold,land' && r.stats.holdReason !== 'build'), 'dive events: ' + r.phases.map(p => p.join('@')).join(' '));
  H.check(r.ready && !r.intro && r.stats.ok, `ends in the panorama (${(r.stats.total / 1000).toFixed(1)} s, built ${(r.stats.built / 1000).toFixed(1)} s after the tap)`);
  // back to the map, then another postcard: its own warm build, a second clean dive
  await page.evaluate(() => window.__game.goHome());
  await H.homeSettled(page);
  await openCard(page, 'kausani');
  await page.waitForFunction(() => { const w = window.__game.warmState(); return w && w.id === 'kausani' && w.ready; }, null, { timeout: 240000, polling: 200 });
  const r2 = await watchDive(page);
  // a warm postcard must never wait for its build. The camera may still pause for the engine's detail tiles or the GPU
  // upload of the panorama: that depends on machine speed (software GL on a CI runner is 2-4x slower), so it is reported
  H.check(r2.stats.warmAtTap && !r2.loader && r2.stats.holdReason !== 'build', `after going home, the next postcard is warm and its dive never waits for the build (warmAtTap ${r2.stats.warmAtTap}, hold ${r2.stats.held ? 'for ' + r2.stats.holdReason : 'none'}, loader ${!!r2.loader})`);
  console.log(`  info second dive: ${r2.phases.map(p => p.join('@')).join(' ')}`);
  H.check(r2.ready && (await page.evaluate(() => window.__game.CUR.def.id)) === 'kausani', 'the second dive lands in Kausani\'s panorama');
  await H.drawing(page, true); await page.evaluate(() => window.__game.onViewChanged());
  await H.shot(page, 'dive-2-kausani');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
