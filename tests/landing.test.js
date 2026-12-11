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
  H.check(await page.evaluate(() => { const c = document.getElementById('lc-view'); return c.width > 0 && c.height > 0; }), 'the window view is drawn');
  await H.shot(page, 'landing-1-cabin');

  // scroll down: the window pushes in, clouds close over it
  await page.mouse.move(720, 450);
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 500); await page.waitForTimeout(250); }
  await page.waitForTimeout(1200);
  H.check(await page.evaluate(() => +getComputedStyle(document.getElementById('lp-cabin')).getPropertyValue('--lc-zoom') > 1.2 || +document.getElementById('lp-cabin').style.getPropertyValue('--lc-zoom') > 1.2), 'scrolling pushes in to the window');
  await H.shot(page, 'landing-2-push');
  await page.evaluate(() => { const s = document.getElementById('lc-scroll'); s.scrollTop = s.scrollHeight; });
  await page.waitForFunction(() => document.getElementById('lp-cabin').hidden, null, { timeout: 60000 });
  H.check(true, 'the clouds part and the cabin gives way to the map');
  await page.mouse.click(5, 450);
  await page.waitForTimeout(5200);
  H.check(await vis('#lp-coach'), 'a coach mark explains the map');
  await H.shot(page, 'landing-3-map');
  await page.click('#lp-coach button'); await page.click('#lp-coach button');
  H.check(!(await page.$('#lp-coach')), 'the coach marks close after two steps');
  H.check(await page.evaluate(() => /0\/5/.test(document.getElementById('lp-badge-chip').textContent)), 'the badge chip reads 0/5');
  H.check(await page.evaluate(() => !!(map && map.getLayer('lp-route'))), 'the copper route line is on the map');

  await page.evaluate(() => vpMarkerEls.kalapatthar.click());
  await page.waitForTimeout(2600);
  H.check(await vis('#lp-card'), 'a viewpoint opens its postcard');
  H.check(await page.evaluate(() => { const i = document.getElementById('lp-img'); return i.complete && i.naturalWidth > 0; }), 'the postcard photograph loaded');
  H.check(await page.evaluate(() => document.getElementById('lp-card-name').textContent) === 'Kala Patthar', 'the postcard names the viewpoint');
  await H.shot(page, 'landing-4-postcard');

  await page.click('#lp-badge-chip');
  H.check(await vis('#lp-shelf'), 'the badge chip opens the badge shelf');
  await H.shot(page, 'landing-5-badges');
  await page.keyboard.press('Escape');

  await page.evaluate(() => vpMarkerEls.kalapatthar.click());
  await page.waitForTimeout(1200);
  await page.click('#lp-dive-btn');
  await page.waitForTimeout(1500);
  H.check(await vis('#lp-dive'), 'Dive in fills the screen with the photograph while the terrain loads');
  await H.shot(page, 'landing-6-dive');
  await page.waitForFunction(() => window.__game.CUR && window.__game.CUR.def.id === 'kalapatthar', null, { timeout: 240000 });
  H.check(true, 'the terrain for Kala Patthar loads behind the photograph');
  await page.waitForFunction(() => document.getElementById('lp-dive').hidden, null, { timeout: 90000 });
  H.check(await page.evaluate(() => map.isMoving()), 'the photograph dissolves into one camera pull');
  await H.shot(page, 'landing-7-pull');
  await page.waitForFunction(() => !document.getElementById('play').classList.contains('intro'), null, { timeout: 60000 });
  H.check(await page.evaluate(() => window.__game.ready()), 'the pull ends in the panorama');
  await H.shot(page, 'landing-8-panorama');
  H.check(await page.evaluate(() => !!document.querySelector('#play .c-tl .lp-sound')), 'the panorama has a sound button');

  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
