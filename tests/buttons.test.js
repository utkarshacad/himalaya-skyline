// The cut-paper buttons (owner, 2 Jan 2027: the sandbox's buttons replace the old ones everywhere). Every round button is drawn on
// paper and has a name; the beads hold the mini map and the telescope; the old buttons are gone; the trek films wear the same ones.
const H = require('./harness');
const { PNG } = require('pngjs');

// how much of a button's disc is paper on the real screen (a missing drawing or a blank page gives 0)
async function paper(page, sel) {
  const b = await page.locator(sel).first().boundingBox(), img = PNG.sync.read(await page.screenshot({ clip: b })); let n = 0;
  for (let i = 0; i < img.data.length; i += 4) { const [r, g, c] = img.data.subarray(i, i + 3); if (Math.abs(r - 241) < 14 && Math.abs(g - 229) < 14 && Math.abs(c - 205) < 16) n++; }
  return n / (img.data.length / 4);
}
const bare = () => [...document.querySelectorAll('.rb')].filter((b) => !b.querySelector('svg .bd') || !b.getAttribute('aria-label')).map((b) => b.id || b.className);

H.run('buttons: cut paper everywhere, each with a name', async (keep) => {
  for (const [theme, viewport] of [['light', { width: 390, height: 844 }], ['dark', { width: 1440, height: 900 }]]) {
    const { page, browser, errors } = await H.open({ theme, viewport, query: '?engine=terra&nointro', drawSwitch: true }); keep(browser);
    await H.terraDrawn(page);
    for (const sel of ['#lp-treks-chip', '#home .lp-theme', '#map-in', '.se-field']) { const k = await paper(page, sel); H.check(k > .25, `${theme}: ${sel} is cut paper (${(k * 100).toFixed(0)}%)`); }
    await H.drawing(page, false);   // pressing buttons, not pictures: near the ground a frame takes a slow machine seconds, and a press waits for frames
    const z = await page.evaluate(() => map.getZoom()); for (let i = 1; i <= 2; i++) { await page.click('#map-in'); await page.waitForFunction((to) => map.getZoom() > to, z + .7 * i); }
    const z2 = await page.evaluate(() => map.getZoom()); await page.click('#map-reset'); await page.waitForFunction((z) => map.getZoom() < z - .2, z2);
    H.check(true, `${theme}: the plus goes closer, the folded map shows the whole range again`);
    await H.drawing(page, true); await page.evaluate(() => { window.__terra._needDraw = true; }); await H.terraIdle(page); await H.shot(page, `buttons-map-${theme}`);
    const tied = await page.evaluate(() => { const path = document.querySelector('#lp-route .cord path'), m = path.getScreenCTM(), n = path.getTotalLength();
      return [0, n].map((d, i) => { const q = path.getPointAtLength(d).matrixTransform(m), b = document.querySelectorAll('#lp-route > .rb')[i], r = b.getBoundingClientRect();
        return Math.hypot(q.x - (r.left + r.right) / 2, q.y - (r.top + r.bottom) / 2) < r.width / 2 - 4 && b.contains(document.elementFromPoint(q.x, q.y)) && getComputedStyle(b).zIndex === '1'; }); });
    H.check(tied.every(Boolean), `${theme}: the cord is tied behind both arrow buttons (${tied})`);
    await page.evaluate(() => document.querySelector('#lp-route li[data-id=pangarchulla] button').click()); await page.waitForFunction(() => !document.getElementById('lp-card').hidden);
    const words = await page.evaluate(() => [...document.querySelectorAll('.lp-card-row .paper-pill')].filter((b) => !b.hidden).map((b) => b.textContent));
    H.check(words.join() === 'Dive in,Fly-In,Close', `${theme}: the place card's paper pills (${words.join(', ')})`);
    await page.evaluate(() => document.getElementById('lp-card-close').click());

    await H.enter(page, 'pangarchulla'); await H.panoDrawn(page);
    const still = await page.waitForFunction(() => document.getElementById('home').classList.contains('gone') && !document.querySelector('.ripple, .intro') && !document.getAnimations().some((a) => a.playState === 'running' && (a.effect.target.closest('.rb, .corner') || a.effect.target.matches('#home, #play'))), null, { timeout: 60000 }).then(() => true, () => false);
    H.check(still, `${theme}: once the panorama has opened, no untouched button moves`);
    for (const sel of ['#to-map', '#theme-btn', '#rose', '#quiz-btn', '#up-btn', '#z-in']) { const k = await paper(page, sel); H.check(k > .25, `${theme}: ${sel} is cut paper (${(k * 100).toFixed(0)}%)`); }
    const left = await page.evaluate(bare); H.check(left.length === 0, `${theme}: every round button is dressed and named` + (left.length ? ': ' + left.join(', ') : ''));
    H.check(!await page.isVisible('#mini-btn') && !await page.isVisible('#scope-btn'), `${theme}: the mini map and telescope wait behind the beads`);
    await page.click('#more-btn'); await H.shot(page, `buttons-pano-${theme}`);
    H.check(await page.isVisible('#scope-btn') && await page.getAttribute('#more-btn', 'aria-expanded') === 'true', `${theme}: the beads open them`);
    await page.click('#mini-btn');
    H.check(!await page.isVisible('#mini-btn') && await page.evaluate(() => miniOn && document.getElementById('more-btn').classList.contains('on')), `${theme}: a choice closes the column, and the beads stay marked while the mini map is open`);
    await page.click('#more-btn'); await page.keyboard.press('Escape'); H.check(!await page.isVisible('#mini-btn'), `${theme}: Escape closes the column`);
    await page.click('#quiz-btn'); await page.waitForFunction(() => document.querySelector('.c-tl .pill').offsetWidth);
    const hit = await page.evaluate(() => { const p = document.querySelector('.c-tl .pill').getBoundingClientRect();
      return [...document.querySelectorAll('#play .rb')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top; }).map((b) => b.id); });
    H.check(hit.length === 0, `${theme}: the "Peaks named" slip lies on no button` + (hit.length ? ': ' + hit.join(', ') : ''));
    H.check(errors.length === 0, `${theme}: no console errors` + (errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''));
    await browser.close();
  }
  const { page, browser } = await H.open({ theme: 'light', noMap: true }); keep(browser);
  for (const trek of ['pangarchulla', 'annapurna-base-camp']) {
    await page.goto(page.url().split('index.html')[0] + `assets/treks/${trek}/flythrough.html?from=map&still&noposter`); await page.waitForFunction(() => window.__fly && __fly.ready, null, { timeout: 120000 });
    const k = await paper(page, '#play'), left = await page.evaluate(bare);
    H.check(k > .25 && left.length === 0, `film ${trek}: the same paper buttons (${(k * 100).toFixed(0)}% paper on play)` + (left.length ? ', but not ' + left.join(', ') : ''));
    await page.evaluate(() => document.getElementById('play').click()); H.check(await page.getAttribute('#play', 'aria-label') === 'Pause', `film ${trek}: play turns into pause`);
  }
  return browser;
});
