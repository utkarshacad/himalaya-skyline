// Fly-In (the trek film) from inside the panorama (owner, 19 Dec): a round trek button at the top of the bottom-right column (top left until 2 Jan 2027) shows on a viewpoint
// where a trek ends (Pangarchulla), not elsewhere; it fades the film's first frame over the view and opens the film, and
// Back from the film returns to the same panorama (no map, no postcard), also when the browser reloads the page.
const H = require('./harness');
const press = (page, sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
const enter = (page, id) => page.evaluate(async (id) => { const g = window.__game; if (await g.enterViewpoint(g.VIEWPOINTS.find(v => v.id === id))) g.showPlay(); }, id);
const btnShown = (page) => page.evaluate(() => { const b = document.getElementById('trek-btn'); return !b.hidden && b.getBoundingClientRect().width > 0; });

H.run('trek-pano: Fly-In from the panorama and come back to it', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', viewport: { width: 1280, height: 800 }, query: '?nointro', drawSwitch: true });
  keep(browser);
  await page.waitForFunction(() => window.map && window.__game, null, { timeout: 180000, polling: 500 });
  await H.drawing(page, false);   // the first viewpoint is only asked whether it has the button
  await enter(page, 'kalapatthar');
  await page.waitForFunction(() => window.__game.CUR && window.__game.CUR.def.id === 'kalapatthar', null, { timeout: 180000, polling: 500 });
  H.check(!(await btnShown(page)), 'a viewpoint without a trek has no trek button');
  await page.evaluate(() => window.__game.goHome());
  await H.homeSettled(page); await H.drawing(page, true);
  await enter(page, 'pangarchulla');
  await page.waitForFunction(() => window.__game.CUR && window.__game.CUR.def.id === 'pangarchulla', null, { timeout: 180000, polling: 500 });
  await H.panoDrawn(page);
  H.check(await btnShown(page), 'Pangarchulla\'s panorama shows the round trek button');
  const pos = await page.evaluate(() => { const b = document.getElementById('trek-btn').getBoundingClientRect(); return { x: innerWidth - b.right, above: document.getElementById('up-btn').getBoundingClientRect().top - b.bottom }; });
  H.check(pos.x < 40 && pos.above >= 0 && pos.above < 40, `it sits on the right, just above the bird (${Math.round(pos.x)} px from the edge, ${Math.round(pos.above)} px over the bird)`);
  await H.shot(page, 'trek-pano-button');
  await page.evaluate(() => { const v = document.getElementById('trek-veil');
    new MutationObserver(() => { if (v.classList.contains('on')) sessionStorage.setItem('veil', v.style.backgroundImage); }).observe(v, { attributes: true }); });
  await press(page, '#trek-btn');
  await page.waitForURL(/flythrough\.html\?from=map/, { timeout: 60000 });
  H.check(true, 'the button opens the film page');
  H.check(/poster-dawn-wide\.webp/.test(await page.evaluate(() => sessionStorage.getItem('veil') || '')), 'on the way, the film\'s first frame faded up over the panorama');
  await page.waitForFunction(() => !!document.getElementById('back'), null, { timeout: 60000 });
  H.check(/back=pano/.test(page.url()) && await page.evaluate(() => document.getElementById('back').getAttribute('aria-label') === 'Back to the panorama'),
    'the film\'s back button says "Back to the panorama" (not "Back to the map")');
  await press(page, '#back');
  await page.waitForURL(/index\.html/, { timeout: 60000 });
  // the browser may keep the page as it was (instant), or load it afresh: then it dives straight back into the same viewpoint
  await page.waitForFunction(() => window.__game && window.__game.CUR && window.__game.CUR.def.id === 'pangarchulla' && window.__game.ready()
    && document.getElementById('home').classList.contains('gone') && !document.getElementById('trek-veil').classList.contains('on'), null, { timeout: 240000, polling: 500 }).catch(() => {});
  console.log('  back via ' + await page.evaluate(() => (performance.getEntriesByType('navigation')[0] || {}).type));
  const back = await page.evaluate(() => ({ cur: window.__game.CUR && window.__game.CUR.def.id, home: document.getElementById('home').classList.contains('gone'),
    card: !document.getElementById('lp-card').hidden }));
  H.check(back.cur === 'pangarchulla' && back.home && !back.card, `Back from the film lands in the same panorama, with no postcard (${JSON.stringify(back)})`);
  await H.shot(page, 'trek-pano-back');
  // no band behind the compass ruler (owner, 19 Dec), and no live blur either (speed trims, 22 Dec): its numbers must still
  // stand out from the ground behind them, in the ruler's own pixels: light ink with a dark halo round it
  const strip = await page.evaluate(() => { const el = document.getElementById('compass'), st = [getComputedStyle(el), getComputedStyle(el, '::before')];
    const c = document.getElementById('compass-c'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let light = 0, halo = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 200 && d[i] > 220) light++; if (d[i + 3] > 40 && d[i + 3] < 200 && d[i] < 120) halo++; }
    return { band: st[0].backgroundColor, blur: st.some((s) => /blur/.test(s.backdropFilter || s.webkitBackdropFilter || '')), light, halo }; });
  H.check(strip.band === 'rgba(0, 0, 0, 0)' && !strip.blur && strip.light > 100 && strip.halo > 100, `the compass ruler has no band and no blur, and light numbers with a dark halo (${JSON.stringify(strip)})`);
  const bad = errors.filter(e => !/favicon|ERR_|net::|Failed to load resource/.test(e));
  H.check(bad.length === 0, 'no page errors' + (bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''));
  return browser;
});
