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
      const tapped = (window.__game.diveStats() || {}).tap > W.t0; if (tapped && W.firstMove == null) W.framesAfterTap = (W.framesAfterTap || 0) + 1;
      if (W.firstMove == null && (Math.abs(map.getZoom() - z0) > 1e-4 || Math.abs(map.getPitch() - p0) > 1e-3)) { W.firstMove = Math.round(performance.now() - W.t0); W.firstMoveFrame = W.framesAfterTap || 0; }
      const d = window.__game.diveStats(); if (!(d && d.total && d.tap > W.t0)) requestAnimationFrame(tick);
    })();
  });
  await page.click('#lp-dive-btn');
  await page.waitForFunction(() => { const d = window.__game.diveStats(); return d && d.total && d.tap > window.__W.t0; }, null, { timeout: 240000, polling: 200 });
  return page.evaluate(() => ({ ...window.__W, stats: window.__game.diveStats(), ready: window.__game.ready(), intro: document.getElementById('play').classList.contains('intro') }));
}

H.run('dive: warm postcard → instant swoop (MapLibre, phone)', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', query: '?nointro', viewport: PHONE });
  keep(browser);
  await page.waitForFunction(() => window.map && map.areTilesLoaded(), null, { timeout: 240000 });
  // the tap only opens the card: getting the panorama ready starts after it, and hands the ground over in pieces
  const tap = await page.evaluate(() => {
    const post = Worker.prototype.postMessage; window.__most = 0;
    const size = (v) => (ArrayBuffer.isView(v) ? v.byteLength : v && typeof v === 'object' ? Object.values(v).reduce((n, x) => n + size(x), 0) : 0);
    Worker.prototype.postMessage = function (m, ...rest) { window.__most = Math.max(window.__most, size(m)); return post.call(this, m, ...rest); };
    const seq = () => (Warm.job ? Warm.job.id : 0), was = seq(); vpMarkerEls.kalapatthar.click(); return { started: seq() !== was };
  });
  H.check(!tap.started, 'the tap on a place opens its card and leaves the heavy work for after it');
  await openCard(page, 'kalapatthar');
  await page.waitForFunction(() => { const w = window.__game.warmState(); return w && w.id === 'kalapatthar' && w.ready; }, null, { timeout: 240000, polling: 200 });
  H.check(await page.evaluate(() => !window.__game.CUR || window.__game.CUR.def.id !== 'kalapatthar'), 'the warm build waits unseen while the postcard is open');
  H.check(await page.evaluate(() => document.getElementById('loader').hidden), 'warming shows no loader');
  const most = await page.evaluate(() => window.__most);
  H.check(most > 0 && most <= 1 << 20, `the ground goes to the workers in pieces of at most 1 MB (largest ${(most / 1048576).toFixed(2)} MB; it was 36 MB at once)`);
  const r = await watchDive(page);
  H.check(!r.loader && !r.overlay, 'no loading screen at any point of the dive');
  H.check(r.stats.warmAtTap && r.stats.built < 200, `the tap commits the warm build at once (${Math.round(r.stats.built)} ms)`);
  // counted in frames, not ms: a CI runner's software GL can take over a second per frame
  H.check(r.firstMove != null && r.firstMoveFrame <= 6, `the camera starts moving within 6 frames of the tap (0.1 s at 60 Hz) (frame ${r.firstMoveFrame}, ${r.firstMove} ms, software GL)`);
  H.check(!r.stats.held, 'a warm dive never holds');
  H.check(r.phases.map(p => p[0]).join() === 'start,swoop,land', 'dive events: ' + r.phases.map(p => p.join('@')).join(' '));
  H.check(r.ready && !r.intro && r.stats.ok, `the dive ends in the finished panorama (${(r.stats.total / 1000).toFixed(1)} s, ${r.stats.frames} frames)`);
  // software GL can be slower than the dive's own clock, which then runs late: the length only counts when frames came quickly
  if (r.stats.frames > 150) H.check(r.stats.total < 6000, `from the tap to the view in under 6 s (${(r.stats.total / 1000).toFixed(1)} s)`);
  await H.shot(page, 'dive-1-panorama');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
