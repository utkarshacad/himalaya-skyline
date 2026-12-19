// Fly-In (the trek film) from inside the panorama (owner, 19 Dec): a round trek button in the top-left corner shows on a viewpoint
// where a trek ends (Pangarchulla), not elsewhere; it fades the film's first frame over the view and opens the film, and
// Back from the film returns to the same panorama (no map, no postcard), also when the browser reloads the page.
const H = require('./harness');
const press = (page, sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
const enter = (page, id) => page.evaluate(async (id) => { const g = window.__game; if (await g.enterViewpoint(g.VIEWPOINTS.find(v => v.id === id))) g.showPlay(); }, id);
const btnShown = (page) => page.evaluate(() => { const b = document.getElementById('trek-btn'); return !b.hidden && b.getBoundingClientRect().width > 0; });

H.run('trek-pano: Fly-In from the panorama and come back to it', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', viewport: { width: 1280, height: 800 }, query: '?nointro' });
  keep(browser);
  await page.waitForFunction(() => window.map && window.__game, null, { timeout: 180000, polling: 500 });
  await enter(page, 'kalapatthar');
  await page.waitForFunction(() => window.__game.CUR && window.__game.CUR.def.id === 'kalapatthar', null, { timeout: 180000, polling: 500 });
  H.check(!(await btnShown(page)), 'a viewpoint without a trek has no trek button');
  await page.evaluate(() => window.__game.goHome());
  await page.waitForTimeout(1500);
  await enter(page, 'pangarchulla');
  await page.waitForFunction(() => window.__game.CUR && window.__game.CUR.def.id === 'pangarchulla', null, { timeout: 180000, polling: 500 });
  await page.waitForTimeout(3000);
  H.check(await btnShown(page), 'Pangarchulla\'s panorama shows the round trek button');
  const pos = await page.evaluate(() => { const b = document.getElementById('trek-btn').getBoundingClientRect(); return { x: b.left, y: b.top }; });
  H.check(pos.x < 200 && pos.y < 200, `it sits in the top-left corner (${Math.round(pos.x)}, ${Math.round(pos.y)})`);
  await H.shot(page, 'trek-pano-button');
  await page.evaluate(() => { const v = document.getElementById('trek-veil');
    new MutationObserver(() => { if (v.classList.contains('on')) sessionStorage.setItem('veil', v.style.backgroundImage); }).observe(v, { attributes: true }); });
  await press(page, '#trek-btn');
  await page.waitForURL(/flythrough\.html\?from=map/, { timeout: 60000 });
  H.check(true, 'the button opens the film page');
  H.check(/poster-dawn-wide\.webp/.test(await page.evaluate(() => sessionStorage.getItem('veil') || '')), 'on the way, the film\'s first frame faded up over the panorama');
  await page.waitForTimeout(800);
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
  // the compass strip is frosted glass: see-through (alpha < 1) with a backdrop blur, so the panorama shows behind it
  const glass = await page.evaluate(() => { const st = getComputedStyle(document.getElementById('compass'), '::before');
    const a = /rgba\([^)]*,\s*([\d.]+)\)/.exec(st.backgroundColor); return { blur: st.backdropFilter || st.webkitBackdropFilter, a: a ? +a[1] : 1 }; });
  H.check(/blur\(/.test(glass.blur) && glass.a < 0.8, `the compass strip is see-through frosted glass (${JSON.stringify(glass)})`);
  const bad = errors.filter(e => !/favicon|ERR_|net::|Failed to load resource/.test(e));
  H.check(bad.length === 0, 'no page errors' + (bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''));
  return browser;
});
