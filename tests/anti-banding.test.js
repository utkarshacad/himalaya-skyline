// Anti-banding (Swarm study, 18 Dec): soft gradients (the dawn sky, haze, mist) are dithered by about one 8-bit
// step of noise fixed to the pixel, so they no longer break into visible bands. Checks a sky patch of the panorama:
// neighbouring pixels must differ (a banded or blank gradient is flat sideways), the noise must stay tiny, and it
// must not change between frames (no shimmer).
const H = require('./harness');

H.run('anti-banding: dithered gradients, no shimmer', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, dpr: 1, viewport: { width: 1280, height: 720 } });
  keep(browser);
  await H.enter(page, 'pangarchulla');
  // look up into the sky so the patch is all gradient, and hide the HTML on top of the panorama
  await page.evaluate(() => { const g = window.__game; g.view.pitch = 0.25; g.onViewChanged(); });
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: 'body *:not(#gl):not(#stage):not(#play):not(#play *) { visibility: hidden !important; } #stage > *:not(#gl) { visibility: hidden !important; }' });
  await page.waitForTimeout(300);
  const patch = async () => {
    const img = await H.pixels(page), box = await page.evaluate(() => { const r = document.getElementById('gl').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const x0 = Math.round(box.x + box.w * 0.3), y0 = Math.round(box.y + box.h * 0.15), out = [];
    for (let y = y0; y < y0 + 96; y++) for (let x = x0; x < x0 + 160; x++) out.push(img.px(x, y));
    return out;
  };
  const a = await patch();
  let same = 0, pairs = 0, dev = 0;
  for (let j = 0; j < 96; j++) for (let i = 0; i < 159; i++) {
    const p = a[j * 160 + i], q = a[j * 160 + i + 1]; pairs++;
    if (p[0] === q[0] && p[1] === q[1] && p[2] === q[2]) same++;
  }
  // tiny noise: each pixel stays within a few levels of its row's mean (the gradient runs up and down)
  for (let j = 0; j < 96; j++) {
    const m = [0, 1, 2].map((k) => { let s = 0; for (let i = 0; i < 160; i++) s += a[j * 160 + i][k]; return s / 160; });
    for (let i = 0; i < 160; i++) for (let k = 0; k < 3; k++) dev = Math.max(dev, Math.abs(a[j * 160 + i][k] - m[k]));
  }
  const sky = a[0];
  H.check(sky[0] + sky[1] + sky[2] > 300, `the patch is sky (${sky})`);
  H.check(same / pairs < 0.8, `sideways neighbours in the sky differ (${(100 * same / pairs).toFixed(0)}% identical; a banded or blank gradient is ~100%)`);
  H.check(dev <= 4, `the grain is too fine to see (at most ${dev.toFixed(1)} levels from the row mean)`);
  const f0 = await page.evaluate(() => window.__game.stats().glFrames);
  await page.evaluate(() => { window.__game.onViewChanged(); });   // redraw the same view
  await page.waitForTimeout(800);
  const f1 = await page.evaluate(() => window.__game.stats().glFrames);
  H.check(f1 > f0, `the view really was drawn again (${f1 - f0} frames)`);
  const b = await patch();
  let diff = 0; for (let i = 0; i < a.length; i++) diff += Math.abs(a[i][0] - b[i][0]) + Math.abs(a[i][1] - b[i][1]) + Math.abs(a[i][2] - b[i][2]);
  H.check(diff === 0, `the grain is fixed to the pixel: redrawing the same view gives the same pixels (diff ${diff})`);
  await H.shot(page, 'anti-banding');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
  return null;
});
