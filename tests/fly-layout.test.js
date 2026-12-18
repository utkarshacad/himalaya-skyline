// The fly-height control (left middle) must never sit under the bottom-left button column (sliders, exploded view,
// camera, quiz). It did on 18 Dec after the column grew (PR 92) and moved up for the taller compass (PR 81): at
// 1330x640 the handle's centre hit the sliders button, and on a landscape phone the whole control sat on the column.
const H = require('./harness');

H.run('fly-layout: the fly control stays clear of the corner buttons', async (keep) => {
  for (const vp of [{ width: 1330, height: 640 }, { width: 393, height: 852 }, { width: 852, height: 393 }, { width: 1440, height: 900 }]) {
    const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, viewport: vp });
    keep(browser);
    await H.enter(page, 'pangarchulla');
    const r = await page.evaluate(() => {
      const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
      const fly = box(document.querySelector('.c-ml .fly'));
      const shown = (e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
      const others = [...document.querySelectorAll('.c-bl .rb, .c-tl > *, .c-br > *')].filter(shown);
      const over = others.filter((e) => hit(fly, box(e))).map((e) => e.id || e.className);
      const h = document.getElementById('fly-handle'), hb = box(h), at = document.elementFromPoint((hb.l + hb.r) / 2, (hb.t + hb.b) / 2);
      return { over, handleHit: !!at && (at === h || h.contains(at) || at.id === 'fly-track'), inView: fly.t >= 0 && fly.b <= innerHeight };
    });
    const tag = `${vp.width}x${vp.height}`;
    H.check(r.over.length === 0, `${tag}: the fly control overlaps no corner button` + (r.over.length ? ` (overlaps ${r.over.join(', ')})` : ''));
    H.check(r.handleHit, `${tag}: a press on the handle reaches the handle`);
    H.check(r.inView, `${tag}: the fly control is fully on screen`);
    H.check(errors.length === 0, `${tag}: no console errors` + (errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''));
    if (vp.height === 393) await H.shot(page, 'fly-layout-landscape-phone');
    await browser.close();
  }
});
