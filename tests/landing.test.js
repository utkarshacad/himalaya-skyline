// Landing: the night cabin and its scroll through the clouds, the map's postcard route points, the dive into a viewpoint, and the badge chip.
const H = require('./harness');

H.run('landing: night cabin → clouds → map → postcard → dive', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', query: '?intro', viewport: { width: 1440, height: 900 } });
  keep(browser);
  const shown = (s) => { const e = document.querySelector(s); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05; };
  const vis = (sel) => page.evaluate(shown, sel);
  // On a CI runner (software GL) the drifting map can keep the page's main thread busy for a minute or more, so this
  // test never sleeps a fixed time and never uses Playwright pointer clicks (they time out waiting for the page to take
  // input). Each step presses its button from the page and then waits for the state that step produces.
  const waitVis = (sel, ms = 60000) => page.waitForFunction(new Function('s', `return (${shown})(s)`), sel, { timeout: ms }).then(() => true, () => false);
  const press = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);

  H.check(await vis('#lp-cabin'), 'the night cabin shows on load');
  H.check(!(await page.$('#lp-go')), 'there is no begin button');
  const word = await page.waitForFunction(() => document.getElementById('lc-word').textContent === 'Himalayas', null, { timeout: 60000 }).then(() => true, () => false);
  H.check(word, 'the title spells Himalayas');
  H.check(await page.evaluate(() => { const c = document.getElementById('lc-gl'); return c.width > 0 && c.height > 0; }), 'the cabin canvas is drawn');
  await H.shot(page, 'landing-1-cabin');

  // scroll down: the window pushes in, clouds close over it (virtual, eased scrolling)
  await page.mouse.move(720, 450);
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 260); await page.waitForTimeout(200); }
  const pushed = await page.waitForFunction(() => window.__cabin.p > .1, null, { timeout: 60000 }).then(() => true, () => false);
  const p1 = await page.evaluate(() => window.__cabin.p);
  H.check(pushed && p1 < .6, `scrolling pushes in to the window (progress ${p1.toFixed(2)})`);
  await H.shot(page, 'landing-2-push');
  await page.keyboard.press('End');
  await page.waitForFunction(() => document.getElementById('lp-cabin').hidden, null, { timeout: 60000 });
  H.check(true, 'the clouds part and the cabin gives way to the map');
  // the map is up under the parted clouds with the app's own layers. This does not wait for every tile: with software
  // GL a CI runner never had them all in (10 min while drifting, 5 min after a tap), and nothing below needs them.
  // The landing-3-map screenshot may therefore be partly drawn on CI.
  await page.waitForFunction(() => map && !!map.getLayer('lp-route'), null, { timeout: 120000 });
  await page.mouse.click(5, 450);
  H.check(await waitVis('#lp-coach', 120000), 'a coach mark explains the map');
  await H.shot(page, 'landing-3-map');
  // the card slides up (0.7 s CSS animation, restarted on each step): wait for it to end, then press the button
  const coachNext = async () => {
    await page.waitForFunction(() => { const c = document.getElementById('lp-coach'); return c && c.getAnimations().every(a => a.playState !== 'running'); }, null, { timeout: 60000 });
    await press('#lp-coach button');
  };
  await coachNext();
  H.check(await page.evaluate(() => { const d = document.querySelectorAll('#lp-coach .dots i'); return d.length === 2 && d[1].classList.contains('on'); }), 'Next moves the coach mark to step 2');
  await coachNext();
  H.check(!(await page.$('#lp-coach')), 'the coach marks close after two steps');
  // the wordmark takes you back to the window seat, and scrolling brings you down again
  await press('#home-brand');
  H.check(await waitVis('#lp-cabin'), 'the wordmark brings the cabin back');
  // the pull-back eases per frame and software GL draws the close-up window view slowly, so this can take minutes on CI
  const tb = Date.now(), pulled = await page.waitForFunction(() => window.__cabin.p < .02, null, { timeout: 480000, polling: 500 }).then(() => true, () => false);
  H.check(pulled, `the clouds close and the window pulls back out (${((Date.now() - tb) / 1000).toFixed(0)} s, progress ${(await page.evaluate(() => window.__cabin.p)).toFixed(2)})`);
  await H.shot(page, 'landing-3b-back');
  await page.keyboard.press('End');
  await page.waitForFunction(() => document.getElementById('lp-cabin').hidden, null, { timeout: 60000 });
  H.check(true, 'scrolling down again returns to the map');
  // one badge per viewpoint on the map (5 until PR 60 added Annapurna Base Camp): read the count instead of hard-coding it
  const chip = await page.evaluate(() => ({ text: document.getElementById('lp-badge-chip').textContent, n: Object.keys(vpMarkerEls).length }));
  H.check(chip.n >= 5 && new RegExp('0/' + chip.n + '(?!\\d)').test(chip.text), `the badge chip reads 0/${chip.n} (${chip.text.trim()})`);
  // owner's pick (19 Dec): one count per place, each named: "Summits" on the map, "Peaks named" in the valley, no Score chip
  const counts = await page.evaluate(() => ({ score: !!document.getElementById('home-score'), pano: document.querySelector('#pl-progress').previousElementSibling.textContent }));
  H.check(/^Summits\s*0\//.test(chip.text.trim()) && !counts.score && counts.pano === 'Peaks named', `progress labels: "${chip.text.trim()}", panorama "${counts.pano}", score chip ${counts.score ? 'still there' : 'gone'}`);
  H.check(await page.evaluate(() => !!(map && map.getLayer('lp-route'))), 'the copper route line is on the map');

  await page.evaluate(() => vpMarkerEls.kalapatthar.click());
  H.check(await waitVis('#lp-card'), 'a viewpoint opens its postcard');
  H.check(await page.evaluate(() => { const i = document.getElementById('lp-img'); return i.complete && i.naturalWidth > 0; }), 'the postcard photograph loaded');
  H.check(await page.evaluate(() => document.getElementById('lp-card-name').textContent) === 'Kala Patthar', 'the postcard names the viewpoint');
  await H.shot(page, 'landing-4-postcard');

  await press('#lp-badge-chip');
  H.check(await waitVis('#lp-shelf'), 'the badge chip opens the badge shelf');
  await H.shot(page, 'landing-5-badges');
  await page.keyboard.press('Escape');

  await page.evaluate(() => vpMarkerEls.kalapatthar.click());
  await waitVis('#lp-card');
  await page.waitForFunction(() => { const w = window.__game.warmState(); return w && w.id === 'kalapatthar' && w.ready; }, null, { timeout: 240000 });
  H.check(true, 'the postcard builds the panorama while it is open');
  await press('#lp-dive-btn');
  const committed = await page.waitForFunction(() => window.__game.CUR && window.__game.CUR.def.id === 'kalapatthar', null, { timeout: 60000 }).then(() => true, () => false);
  H.check(!(await page.$('#lp-dive')) && !(await vis('#loader')), 'Dive in shows no loading screen');
  H.check(committed, 'the warm build is committed at the tap');
  await H.shot(page, 'landing-7-pull');
  // the pull into the panorama also eases per frame: minutes on a CI runner (the pull-back above took 270 s there)
  const landed = await page.waitForFunction(() => !document.getElementById('play').classList.contains('intro'), null, { timeout: 300000, polling: 500 }).then(() => true, () => false);
  H.check(landed && await page.evaluate(() => window.__game.ready()), 'the pull ends in the panorama');
  await H.shot(page, 'landing-8-panorama');
  H.check(await page.evaluate(() => !!document.querySelector('#play .c-tl .lp-sound')), 'the panorama has a sound button');

  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
