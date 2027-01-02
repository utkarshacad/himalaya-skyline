// Ripple reveal (motion kit, owner's pick 18 Dec: "Springs and ripple only"). At the end of the dive the
// panorama's tags, buttons and compass appear in a wave from the screen centre, each rising out of a soft blur,
// instead of all fading in at once. Real dive, phone-sized, MapLibre.
const H = require('./harness');
const PHONE = { width: 393, height: 852 };

H.run('ripple: the panorama opens in a wave from where you came in', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', query: '?nointro', viewport: PHONE, drawSwitch: true });
  keep(browser);
  await page.waitForFunction(() => window.map && map.areTilesLoaded(), null, { timeout: 240000 });
  await page.evaluate(() => vpMarkerEls.kalapatthar.click());
  await page.waitForFunction(() => !document.getElementById('lp-card').hidden, null, { timeout: 60000 });
  await page.waitForFunction(() => { const w = window.__game.warmState(); return w && w.id === 'kalapatthar' && w.ready; }, null, { timeout: 240000, polling: 200 });

  // watch from the page: the first frame the wave exists
  await page.evaluate(() => {
    const R = window.__R = { seen: null };
    (function tick() {
      const st = window.__game.ripple && window.__game.ripple();
      if (st && st.count) {
        const btn = document.querySelector('#play .c-tl > *'), play = document.getElementById('play');
        R.seen = { st, cornerOpacity: btn ? +getComputedStyle(btn).opacity : null, introGone: !play.classList.contains('intro') };
        return;
      }
      requestAnimationFrame(tick);
    })();
  });
  await H.drawing(page, false);                            // the dive itself is covered by the dive tests; here only the wave after it
  await page.click('#lp-dive-btn');
  await page.waitForFunction(() => window.__R.seen, null, { timeout: 240000, polling: 200 });
  const r = await page.evaluate(() => window.__R.seen), it = r.st.items;

  H.check(r.introGone && r.st.count >= 6 && r.st.animations === r.st.count, `after the dive ${r.st.count} pieces ripple in (${it.filter((i) => i.tag).length} tags, ${it.filter((i) => i.hidden).length} of them still hidden and joining when shown)`);
  H.check(it.some((i) => i.tag) && it.some((i) => !i.tag), 'the wave covers both tags and buttons');
  H.check(r.st.origin[0] === Math.round(PHONE.width / 2) && Math.abs(r.st.origin[1] - PHONE.height / 2) < 2, `the wave starts at the screen centre (${r.st.origin})`);
  const sorted = it.slice().sort((a, b) => a.d - b.d);
  let ordered = true; for (let i = 1; i < sorted.length; i++) if (sorted[i].delay < sorted[i - 1].delay) ordered = false;
  const near = sorted[0], far = sorted[sorted.length - 1];
  // 150: with the cut-paper buttons (2 Jan 2027) the nearest piece stands further from the middle, so the wave has less way to go
  H.check(ordered && far.delay - near.delay > 150, `ordered by distance: nearest starts at ${near.delay} ms, farthest at ${far.delay} ms`);

  // all of it settles: each piece ends on its own opacity, put-away panels stay away
  await page.waitForFunction(() => !document.getAnimations().some((a) => a.playState === 'running' && a.effect && a.effect.getKeyframes && (a.effect.getKeyframes()[0] || {}).translate === '0px 10px'), null, { timeout: 60000, polling: 200 });
  const end = await page.evaluate(() => ({
    btn: +getComputedStyle(document.querySelector('#play .c-tl > *')).opacity,
    mini: +getComputedStyle(document.getElementById('mini')).opacity,
    compass: +getComputedStyle(document.querySelector('#compass > *')).opacity,
    ripple: document.getElementById('play').classList.contains('ripple'),
  }));
  H.check(end.btn === 1 && end.compass === 1 && end.mini === 0 && !end.ripple, `settled: buttons and compass shown, the closed mini map stays closed (${JSON.stringify(end)})`);
  await H.drawing(page, true); await page.evaluate(() => window.__game.onViewChanged());
  await H.shot(page, 'ripple-settled');
  // a visual check that fails on a blank screen: the corner buttons are really drawn
  const box = await page.evaluate(() => { const r = document.querySelector('#play .c-tl').getBoundingClientRect(); return { x: r.x, y: r.y, width: Math.max(1, r.width), height: Math.max(1, r.height) }; });
  await page.waitForFunction(() => GLPano.still && !needDraw, null, { timeout: 60000, polling: 50 });   // the two pictures may differ only in the buttons
  const shown = await page.screenshot({ clip: box });
  await page.evaluate(() => { document.querySelector('#play .c-tl').style.visibility = 'hidden'; });
  const hidden = await page.screenshot({ clip: box });
  await page.evaluate(() => { document.querySelector('#play .c-tl').style.visibility = ''; });
  H.check(!shown.equals(hidden), 'the corner buttons are drawn on screen after the wave');

  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
});
