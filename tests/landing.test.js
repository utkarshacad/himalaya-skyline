// Landing: the night cabin and its scroll through the clouds, the map's postcard route points, the dive into a viewpoint, and the badge chip.
const H = require('./harness');

H.run('landing: night cabin → clouds → map → postcard → dive', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', query: '?intro', viewport: { width: 1440, height: 900 } });
  keep(browser);
  const vis = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05; }, sel);

  H.check(await vis('#lp-cabin'), 'the night cabin shows on load');
  H.check(!(await page.$('#lp-go')), 'there is no begin button');
  await page.waitForTimeout(2500);
  H.check(await page.evaluate(() => document.getElementById('lc-word').textContent) === 'Himalayas', 'the title spells Himalayas');
  H.check(await page.evaluate(() => { const c = document.getElementById('lc-gl'); return c.width > 0 && c.height > 0; }), 'the cabin canvas is drawn');
  await H.shot(page, 'landing-1-cabin');

  // scroll down: the window pushes in, clouds close over it (virtual, eased scrolling)
  await page.mouse.move(720, 450);
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 260); await page.waitForTimeout(200); }
  await page.waitForTimeout(1200);
  const p1 = await page.evaluate(() => window.__cabin.p);
  H.check(p1 > .1 && p1 < .6, `scrolling pushes in to the window (progress ${p1.toFixed(2)})`);
  await H.shot(page, 'landing-2-push');
  await page.keyboard.press('End');
  await page.waitForFunction(() => document.getElementById('lp-cabin').hidden, null, { timeout: 60000 });
  H.check(true, 'the clouds part and the cabin gives way to the map');
  // the map is up under the parted clouds with the app's own layers. This does not wait for every tile: with software
  // GL a CI runner never had them all in (10 min while drifting, 5 min after a tap), and nothing below needs them.
  // The landing-3-map screenshot may therefore be partly drawn on CI.
  await page.waitForFunction(() => map && !!map.getLayer('lp-route'), null, { timeout: 120000 });
  await page.mouse.click(5, 450);
  await page.waitForTimeout(5200);
  H.check(await vis('#lp-coach'), 'a coach mark explains the map');
  await H.shot(page, 'landing-3-map');
  // the card slides up (0.7 s CSS animation, restarted on each step): wait for it to end, then press the button
  const coachNext = async () => {
    await page.waitForFunction(() => { const c = document.getElementById('lp-coach'); return c && c.getAnimations().every(a => a.playState !== 'running'); }, null, { timeout: 60000 });
    // a real pointer click needs the page to handle input, and on CI the drifting map can keep the main thread busy
    // for over a minute; the coach's own logic is what is tested here, so press the button from the page itself
    await page.evaluate(() => document.querySelector('#lp-coach button').click());
  };
  await coachNext();
  H.check(await page.evaluate(() => { const d = document.querySelectorAll('#lp-coach .dots i'); return d.length === 2 && d[1].classList.contains('on'); }), 'Next moves the coach mark to step 2');
  await coachNext();
  H.check(!(await page.$('#lp-coach')), 'the coach marks close after two steps');
  // the wordmark takes you back to the window seat, and scrolling brings you down again
  await page.click('#home-brand');
  await page.waitForTimeout(400);
  H.check(await vis('#lp-cabin'), 'the wordmark brings the cabin back');
  await page.waitForFunction(() => window.__cabin.p < .02, null, { timeout: 60000 });   // software WebGL draws the close-up window view slowly
  H.check(true, 'the clouds close and the window pulls back out');
  await H.shot(page, 'landing-3b-back');
  await page.keyboard.press('End');
  await page.waitForFunction(() => document.getElementById('lp-cabin').hidden, null, { timeout: 60000 });
  H.check(true, 'scrolling down again returns to the map');
  H.check(await page.evaluate(() => /0\/5/.test(document.getElementById('lp-badge-chip').textContent)), 'the badge chip reads 0/5');
  H.check(await page.evaluate(() => !!(map && map.getLayer('lp-route'))), 'the copper route line is on the map');

  await page.evaluate(() => vpMarkerEls.kalapatthar.click());
  // the card opens after the camera move to the viewpoint, which takes far longer than its 2.6 s on a slow runner
  const card = await page.waitForFunction(() => { const c = document.getElementById('lp-card'); if (!c || c.hidden) return false; const st = getComputedStyle(c); return c.getBoundingClientRect().width > 0 && st.visibility !== 'hidden' && +st.opacity > 0.05; }, null, { timeout: 60000 }).then(() => true, () => false);
  H.check(card && await vis('#lp-card'), 'a viewpoint opens its postcard');
  H.check(await page.evaluate(() => { const i = document.getElementById('lp-img'); return i.complete && i.naturalWidth > 0; }), 'the postcard photograph loaded');
  H.check(await page.evaluate(() => document.getElementById('lp-card-name').textContent) === 'Kala Patthar', 'the postcard names the viewpoint');
  await H.shot(page, 'landing-4-postcard');

  await page.click('#lp-badge-chip');
  H.check(await vis('#lp-shelf'), 'the badge chip opens the badge shelf');
  await H.shot(page, 'landing-5-badges');
  await page.keyboard.press('Escape');

  await page.evaluate(() => vpMarkerEls.kalapatthar.click());
  await page.waitForTimeout(1200);
  await page.waitForFunction(() => { const w = window.__game.warmState(); return w && w.id === 'kalapatthar' && w.ready; }, null, { timeout: 240000 });
  H.check(true, 'the postcard builds the panorama while it is open');
  await page.click('#lp-dive-btn');
  await page.waitForTimeout(600);
  H.check(!(await page.$('#lp-dive')) && !(await vis('#loader')), 'Dive in shows no loading screen');
  H.check(await page.evaluate(() => window.__game.CUR && window.__game.CUR.def.id === 'kalapatthar'), 'the warm build is committed at the tap');
  await H.shot(page, 'landing-7-pull');
  await page.waitForFunction(() => !document.getElementById('play').classList.contains('intro'), null, { timeout: 60000 });
  H.check(await page.evaluate(() => window.__game.ready()), 'the pull ends in the panorama');
  await H.shot(page, 'landing-8-panorama');
  H.check(await page.evaluate(() => !!document.querySelector('#play .c-tl .lp-sound')), 'the panorama has a sound button');

  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
