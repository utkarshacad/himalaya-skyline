// Landing: the title screen, the contour loader, the map's postcard route points, the dive into a viewpoint, and the badge chip.
const H = require('./harness');

H.run('landing: title → loader → map → postcard → dive', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', query: '?intro', viewport: { width: 1440, height: 900 } });
  keep(browser);
  const vis = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05; }, sel);

  H.check(await vis('#lp-title'), 'the title screen shows on load');
  await page.waitForTimeout(3200);
  H.check(await page.evaluate(() => document.getElementById('lp-word').textContent) === 'Himalayas', 'the title spells Himalayas');
  H.check(await page.evaluate(() => document.getElementById('lp-n2').textContent) === '8,848', 'the height counts up to 8,848');
  await H.shot(page, 'landing-1-title');

  await page.click('#lp-font-btn');
  H.check(await vis('#lp-fonts'), 'the Aa button opens the lettering picker');
  await page.click('#lp-fonts [data-font=roadside]');
  H.check(await page.evaluate(() => document.documentElement.dataset.font) === 'roadside', 'picking Roadside switches the lettering');
  await H.shot(page, 'landing-1b-title-roadside');
  await page.click('#lp-fonts [data-font=summit]');
  await page.mouse.click(5, 450);

  await page.click('#lp-go');
  H.check(await page.evaluate(() => window.__landing.Sound.on), 'Begin the climb turns the sound on');
  await page.waitForTimeout(2600);
  H.check(await vis('#lp-load'), 'the contour loader shows after Begin');
  const m = await page.evaluate(() => +document.getElementById('lp-metres').textContent.replace(/,/g, ''));
  H.check(m > 0 && m < 8848, `the metre counter is climbing (${m} m)`);
  await H.shot(page, 'landing-2-loader');

  await page.waitForFunction(() => document.getElementById('lp-load').hidden, null, { timeout: 30000 });
  H.check(await page.evaluate(() => document.getElementById('lp-metres').textContent) === '8,848', 'the counter finishes at 8,848 m');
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
