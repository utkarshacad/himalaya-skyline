// Treks on the home map: the labelled Treks button, the trails switch (off by default), the trek postcard,
// ?trek= links, Dive in and Fly-In side by side on the Pangarchulla postcard, and the hand-over into the 3D film (both engines).
const H = require('./harness');
// press buttons from the page (no pointer clicks): CI runners draw the 3D film slowly, and a pointer click waits for the page to settle
const press = (page, sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
const ENGINES = (process.env.ENGINES || 'maplibre,terra').split(',');

H.run('treks: button, trails switch, trek postcard, ?trek= link, fly into the film', async (keep) => {
  for (const eng of ENGINES) {
    const q = eng === 'terra' ? '?engine=terra&nointro' : '?engine=maplibre&nointro';
    const { page, browser, errors } = await H.open({ theme: 'light', viewport: { width: 1280, height: 800 }, query: q,
      init: () => { navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }; } });
    keep(browser);
    console.log(' engine: ' + eng);
    await page.waitForFunction(() => typeof map !== 'undefined' && map && map.getLayer && map.getLayer('hs-treks'), null, { timeout: 180000, polling: 500 });
    const chip = await page.evaluate(() => { const c = document.getElementById('lp-treks-chip'); return c && { text: c.getAttribute('aria-label'), vis: c.getBoundingClientRect().width > 0 }; });
    H.check(chip && chip.text === 'Treks' && chip.vis, 'a visible "Treks" button sits in the top bar');
    const vis0 = await page.evaluate(() => [map.getLayoutProperty ? map.getLayoutProperty('hs-treks', 'visibility') : map.getLayer('hs-treks').layout.visibility,
      !document.querySelector('.trek-marker')]);
    H.check(vis0[0] === 'none' && vis0[1], 'trails are off by default, and the map has no extra trek badge (owner: only the mountain pin)');
    await press(page, '#lp-treks-chip');
    H.check(await page.evaluate(() => !document.getElementById('lp-treks').hidden && document.querySelectorAll('#lp-treks .tk').length >= 1), 'the Treks list opens with Pangarchulla');
    await H.shot(page, `treks-list-${eng}`);
    await press(page, '#lp-treks [role=switch]');
    await page.waitForFunction(() => { const s = map.getSource('hs-treks'); const L = map.getLayer('hs-treks');
      const v = map.getLayoutProperty ? map.getLayoutProperty('hs-treks', 'visibility') : L.layout.visibility; return v === 'visible'; }, null, { timeout: 60000 });
    H.check(await page.evaluate(() => localStorage.getItem('hs-trails') === '1'
      && document.querySelector('#lp-treks [role=switch]').getAttribute('aria-checked') === 'true'), 'the switch shows the trails and is remembered');
    await press(page, '#lp-treks [role=switch]');
    H.check(await page.evaluate(() => localStorage.getItem('hs-trails') === '0' && (map.getLayoutProperty ? map.getLayoutProperty('hs-treks', 'visibility') : map.getLayer('hs-treks').layout.visibility) === 'none'), 'switching it off hides them again');
    // the trek postcard, from the list
    await press(page, '#lp-treks .tk');
    await page.waitForFunction(() => !document.getElementById('lp-card').hidden, null, { timeout: 60000 });
    const card = await page.evaluate(() => ({ name: document.getElementById('lp-card-name').textContent, btn: document.getElementById('lp-dive-btn').textContent,
      trek: document.getElementById('lp-card').classList.contains('trek'), url: location.search,
      line: map.getLayoutProperty ? map.getLayoutProperty('hs-treks', 'visibility') : map.getLayer('hs-treks').layout.visibility }));
    H.check(card.name === 'Pangarchulla trek' && card.btn === 'Fly-In' && card.trek, 'the trek postcard opens with "Fly-In"');
    H.check(await page.evaluate(() => { const a = document.getElementById('lp-alt-btn'); return !a.hidden && a.textContent.trim() === 'Dive in'; }),
      'the same card also offers "Dive in" to the Pangarchulla panorama (owner, 19 Dec: both on one card)');
    H.check(card.line === 'visible', 'its trail shows while the postcard is open, even with trails off');
    H.check(/[?&]trek=pangarchulla/.test(card.url) && (eng !== 'terra' || /engine=terra/.test(card.url)), 'the address follows the postcard and keeps other parameters');
    await page.waitForFunction(() => { const i = document.getElementById('lp-img'); return i.complete && !document.getElementById('lp-card').getAnimations().some((a) => a.playState === 'running'); }, null, { timeout: 60000 }); await H.shot(page, `treks-card-${eng}`);
    await press(page, '#lp-share'); await page.waitForFunction(() => window.__shared, null, { timeout: 60000 });
    H.check(/\?trek=pangarchulla$/.test(await page.evaluate(() => window.__shared.url)), 'Share sends a ?trek=pangarchulla link');
    await press(page, '#lp-card-close');
    H.check(await page.evaluate(() => !/trek=/.test(location.search) && (map.getLayoutProperty ? map.getLayoutProperty('hs-treks', 'visibility') : map.getLayer('hs-treks').layout.visibility) === 'none'),
      'closing the postcard hides the trail again and clears the address');
    // the viewpoint where the trek ends offers it, and a viewpoint postcard is back to "Dive in"
    await page.evaluate(() => selectVp(window.__game.VIEWPOINTS.find(v => v.id === 'pangarchulla')));
    await page.waitForFunction(() => !document.getElementById('lp-card').hidden, null, { timeout: 60000 });
    H.check(await page.evaluate(() => { const a = document.getElementById('lp-alt-btn');
      return document.getElementById('lp-dive-btn').textContent === 'Dive in' && !document.getElementById('lp-card').classList.contains('trek') && !a.hidden && a.textContent.trim() === 'Fly-In'; }),
      'the Pangarchulla viewpoint postcard has "Dive in" and "Fly-In" side by side');
    // layout positions, not screen ones: the postcard pops in tilted (lpPop, up to 7 degrees), which on a slow runner put the
    // two buttons more than 4 px apart on screen while they were still on one row
    H.check(await page.evaluate(() => { const a = document.getElementById('lp-alt-btn'), d = document.getElementById('lp-dive-btn');
      return a.offsetWidth > 0 && a.offsetParent === d.offsetParent && Math.abs(a.offsetTop - d.offsetTop) < 4; }), 'both buttons sit on the same row');
    await H.shot(page, `treks-vp-card-${eng}`);
    await page.evaluate(() => selectVp(window.__game.VIEWPOINTS.find(v => v.id === 'kalapatthar')));
    H.check(await page.evaluate(() => document.getElementById('lp-alt-btn').hidden), 'other viewpoints show no trek button');
    await press(page, '#lp-card-close');
    // ?trek= opens the trek postcard, then Fly-In hands over to the film page
    const base = await H.serve();
    await page.goto(base + 'index.html' + q + '&trek=pangarchulla');
    await page.waitForFunction(() => { const c = document.getElementById('lp-card'); return c && !c.hidden && c.classList.contains('trek'); }, null, { timeout: 90000 });
    H.check(true, '?trek=pangarchulla opens the trek postcard');
    // the page changes soon after, so the veil reports itself into sessionStorage (kept across the navigation)
    await page.evaluate(() => { const v = document.getElementById('trek-veil');
      new MutationObserver(() => { if (v.classList.contains('on')) sessionStorage.setItem('veil', v.style.backgroundImage); }).observe(v, { attributes: true }); });
    await press(page, '#lp-dive-btn');
    await page.waitForURL(/flythrough\.html\?from=map/, { timeout: 60000 });
    H.check(true, 'then the film page opens (?from=map)');
    H.check(/poster-dawn-wide\.webp/.test(await page.evaluate(() => sessionStorage.getItem('veil') || '')), 'on the way, the film\'s own first frame (its poster) faded up over the map');
    await page.waitForFunction(() => { const b = document.getElementById('back'); return b && getComputedStyle(b).display !== 'none'; }, null, { timeout: 60000 }).catch(() => {});
    H.check(await page.evaluate(() => getComputedStyle(document.getElementById('back')).display !== 'none'), 'the film page shows a round "back to the map" button');
    await H.shot(page, `treks-film-${eng}`);
    await press(page, '#back');
    await page.waitForURL(/index\.html/, { timeout: 60000 });
    await page.waitForFunction(() => { const c = document.getElementById('lp-card'); return c && !c.hidden && c.classList.contains('trek') && !document.getElementById('trek-veil').classList.contains('on'); }, null, { timeout: 90000 });
    H.check(true, 'back from the film lands on the trek postcard with the veil lifted');
    const bad = errors.filter(e => !/favicon|ERR_|net::|Failed to load resource/.test(e));
    H.check(bad.length === 0, 'no page errors' + (bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''));
    await browser.close();
  }
});
