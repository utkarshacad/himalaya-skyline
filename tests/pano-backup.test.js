// A phone short of graphics memory: WebGL refuses the tiles' store without an exception, and a store that is not there reads as
// black. The page must notice and draw whole frames instead, the same picture as the old engine (?pano=1).
const { H, quiet } = require('./art-util');

H.run('pano-backup: no memory for the tiles, still a panorama', async (keep) => {
  const VIEW = { theme: 'light', noMap: true, viewport: { width: 390, height: 700 } }, shots = [];
  for (const old of [false, true]) {
    const { page, browser, errors } = await H.open({ ...VIEW, query: old ? '?pano=1' : '', init: () => {
      const P = WebGL2RenderingContext.prototype, make = P.texStorage3D;
      P.texStorage3D = function (...a) { if (a[5] > 1) { window.__refused = (window.__refused || 0) + 1; return; } return make.apply(this, a); };   // what "out of memory" looks like: nothing is made
    } });
    keep(browser);
    await H.enter(page, 'pangarchulla'); await quiet(page); await H.panoDrawn(page);
    if (!old) {
      const s = await page.evaluate(() => ({ refused: window.__refused, slides: GLPano.slides, ok: GLPano.ok }));
      H.check(s.refused === 1 && !s.slides && s.ok, `the store was refused once, and whole frames took over (${JSON.stringify(s)})`);
      H.check(errors.length === 0, 'no console errors');
    }
    shots.push(await H.pixels(page)); await browser.close();
  }
  const [a, b] = shots; let d = 0, n = 0;
  for (let i = 0; i < a.data.length; i += 4) { d += Math.abs(a.data[i] - b.data[i]); n++; }
  H.check(d / n < 2, `the picture is that of the old engine (mean difference ${(d / n).toFixed(2)} of 255)`);
});
