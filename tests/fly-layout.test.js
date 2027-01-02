// The bird on its thread (the fly height) must never sit under or over a corner button, and every button stays clear of the others,
// on every shape of screen. The old slider did on 18 Dec: at 1330x640 and on a landscape phone the corner column covered it.
const H = require('./harness');

H.run('fly-layout: the bird and the corner buttons stay clear of each other', async (keep) => {
  for (const vp of [{ width: 1330, height: 640 }, { width: 393, height: 852 }, { width: 852, height: 393 }, { width: 1440, height: 900 }]) {
    const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, viewport: vp });
    keep(browser);
    await H.enter(page, 'pangarchulla');
    await page.evaluate(() => document.getElementById('up-btn').click()); await page.waitForFunction(() => window.__game.eyeOff === 1000, null, { timeout: 120000 });
    const r = await page.evaluate(() => {
      const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
      const fly = box(document.getElementById('fly-track'));
      const shown = (e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
      const others = [...document.querySelectorAll('.c-bl .rb, .c-tl > *, .tr-row > *, .c-br > *')].filter(shown);
      const over = others.filter((e) => hit(fly, box(e))).map((e) => e.id || e.className);
      others.forEach((a, i) => others.slice(i + 1).forEach((b) => { if (hit(box(a), box(b))) over.push((a.id || a.className) + ' on ' + (b.id || b.className)); }));
      for (const e of others) { const b = box(e); if (b.l < 0 || b.t < 0 || b.r > innerWidth || b.b > innerHeight) over.push((e.id || e.className) + ' off the screen'); }
      const h = document.getElementById('fly-handle'), hb = box(h), at = document.elementFromPoint((hb.l + hb.r) / 2, (hb.t + hb.b) / 2);
      return { over, handleHit: !!at && (at === h || h.contains(at) || at.id === 'fly-track'), n: others.length, inView: fly.t >= 0 && fly.b <= innerHeight };
    });
    const tag = `${vp.width}x${vp.height}`;
    H.check(r.over.length === 0 && r.n >= 12, `${tag}: ${r.n} corner buttons and the bird, nothing overlaps or leaves the screen` + (r.over.length ? ` (overlaps ${r.over.join(', ')})` : ''));
    H.check(r.handleHit, `${tag}: a press on the handle reaches the handle`);
    H.check(r.inView, `${tag}: the fly control is fully on screen`);
    H.check(errors.length === 0, `${tag}: no console errors` + (errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''));
    if (vp.width === 393) {   // on a phone a peak's card opens over the lowest buttons: the bird must stay in reach
      await page.evaluate(() => document.querySelector('#labels .pk .txt').click()); await page.waitForFunction(() => !document.getElementById('info').classList.contains('off'));
      await page.waitForFunction(() => document.getElementById('info').getBoundingClientRect().top > document.getElementById('lift').getBoundingClientRect().bottom, null, { timeout: 20000 }).catch(() => {});
      const gap = await page.evaluate(() => document.getElementById('info').getBoundingClientRect().top - document.getElementById('lift').getBoundingClientRect().bottom);
      H.check(gap > 0, `${tag}: an open peak card leaves the bird free (${gap.toFixed(0)} px between them)`);
    }
    if (vp.height === 393) await H.shot(page, 'fly-layout-landscape-phone');
    await browser.close();
  }
  // the home map's buttons, at the shapes a review found them overlapping (2 Jan 2027), and the first visitor's how-to
  for (const vp of [{ width: 390, height: 844 }, { width: 640, height: 360 }, { width: 568, height: 320 }, { width: 680, height: 900 }, { width: 375, height: 553 }]) {
    const { page, browser } = await H.open({ theme: 'light', viewport: vp, query: '?engine=terra&nointro' }); keep(browser);
    await page.waitForSelector('#lp-route .cord');
    const bad = await page.evaluate(() => {
      const b = [...document.querySelectorAll('#home .rb, #search .se-field')].filter((e) => e.getBoundingClientRect().width), R = b.map((e) => e.getBoundingClientRect()), out = [];
      const nm = (e) => e.id || e.getAttribute('aria-label') || e.className;
      R.forEach((r, i) => { if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(nm(b[i]) + ' off the screen');
        for (let j = i + 1; j < R.length; j++) { const q = R[j]; if (r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom) out.push(nm(b[i]) + ' on ' + nm(b[j])); } });
      return { n: b.length, out };
    });
    H.check(bad.n >= 9 && !bad.out.length, `${vp.width}x${vp.height}: ${bad.n} map buttons, nothing overlaps or leaves the screen` + (bad.out.length ? ` (${bad.out.join(', ')})` : ''));
    await browser.close();
  }
});
