// Reference images (Terra M5, handoff §6.6): the finished look of the default map (Terra, both themes, overview /
// mid / close-up), the MapLibre fallback and the panorama in both themes. Each run renders the same views and
// compares them with tests/golden/*.png; a look change that was not meant fails here.
//
// Rule: the picture is compared in 8x8 blocks (their mean colour); a block "differs" when any channel is off by more
// than 16 (of 255), and a view fails when more than 2% of its blocks differ. Why: font hinting and anti-aliased edges
// differ between the CI runner and other machines, and streamed detail can land a frame apart (a few blocks along one
// ridge); a real look change (a new colour, a moved ridge, a missing layer) moves far more than 2% of the blocks by far
// more than 16. A solid frame of the same mean colour must fail (sabotage check, ~60% of blocks).
//
// Update on purpose: `GOLDEN_UPDATE=1 node golden.test.js`, then add a row to docs/decisions/README.md saying why.
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const H = require('./harness');

const DIR = path.join(__dirname, 'golden');
const UPDATE = !!process.env.GOLDEN_UPDATE;
const VIEW = { width: 800, height: 500 };
const CH = 16, MAX_SHARE = 0.02;
// the light Terra sky follows the local hour; pin it to 10:00 so the pictures do not depend on when the test runs
const TEN_AM = () => { Date.prototype.getHours = () => 10; Date.prototype.getMinutes = () => 0; };

const CAMS = {
  overview: { center: [83.5, 29.6], zoom: 5.6, pitch: 30, bearing: 0 },
  mid: { center: [86.9, 27.95], zoom: 10.5, pitch: 60, bearing: 10 },
  close: { center: [79.93, 30.33], zoom: 12, pitch: 72, bearing: 200 },
};

// compare 8x8 block means, not single pixels: font hinting and anti-aliased edges differ between the CI runner and
// another machine (2% of single pixels, all along text and ridge edges), and averaging over a block removes that
// while a real change of colour, shape or a missing layer still moves whole blocks
const B = 8;
function blocks(p) {
  const w = Math.floor(p.width / B), h = Math.floor(p.height / B), out = new Float32Array(w * h * 3);
  for (let y = 0; y < h * B; y++) for (let x = 0; x < w * B; x++) {
    const i = (y * p.width + x) * 4, o = (Math.floor(y / B) * w + Math.floor(x / B)) * 3;
    out[o] += p.data[i]; out[o + 1] += p.data[i + 1]; out[o + 2] += p.data[i + 2];
  }
  for (let i = 0; i < out.length; i++) out[i] /= B * B;
  return { w, h, out };
}
function diff(a, b) {
  if (a.width !== b.width || a.height !== b.height) return 1;
  const A = blocks(a), Bb = blocks(b); let bad = 0;
  for (let i = 0; i < A.out.length; i += 3) {
    if (Math.abs(A.out[i] - Bb.out[i]) > CH || Math.abs(A.out[i + 1] - Bb.out[i + 1]) > CH || Math.abs(A.out[i + 2] - Bb.out[i + 2]) > CH) bad++;
  }
  return bad / (A.w * A.h);
}

function compare(name, buf) {
  const file = path.join(DIR, name + '.png');
  fs.mkdirSync(H.OUT, { recursive: true });
  fs.writeFileSync(path.join(H.OUT, 'golden-' + name + '.png'), buf);   // uploaded by CI, to look at on a failure
  if (UPDATE || !fs.existsSync(file)) {
    fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(file, buf);
    H.check(UPDATE, `${name}: reference image ${UPDATE ? 'written' : 'MISSING (run with GOLDEN_UPDATE=1)'}`);
    return;
  }
  const want = PNG.sync.read(fs.readFileSync(file)), got = PNG.sync.read(buf), d = diff(want, got);
  H.check(d <= MAX_SHARE, `${name}: matches its reference image (${(d * 100).toFixed(2)}% of 8x8 blocks differ, limit ${MAX_SHARE * 100}%)`);
  // sabotage: the same reference against a solid frame of its own mean colour must fail
  if (name === 'terra-light-mid') {
    const solid = new PNG({ width: want.width, height: want.height }); let r = 0, g = 0, b = 0; const n = want.width * want.height;
    for (let i = 0; i < want.data.length; i += 4) { r += want.data[i]; g += want.data[i + 1]; b += want.data[i + 2]; }
    for (let i = 0; i < solid.data.length; i += 4) { solid.data[i] = r / n; solid.data[i + 1] = g / n; solid.data[i + 2] = b / n; solid.data[i + 3] = 255; }
    H.check(diff(want, solid) > MAX_SHARE, `sabotage: a solid frame of the same mean colour fails the comparison (${(diff(want, solid) * 100).toFixed(1)}% differ)`);
  }
}

async function terraShots(theme) {
  const { page, browser, errors } = await H.open({ theme, viewport: VIEW, query: '?engine=terra&nointro', init: TEN_AM, drawSwitch: true });
  // the full-size heights, not the half-size copy the first picture uses: the dark look shows the difference
  await page.waitForFunction(() => window.__terra && window.__terra.ready && window.__terra._fullMos, null, { timeout: 120000 });
  for (const [k, cam] of Object.entries(CAMS)) {
    await page.evaluate((c) => { if (window.Glide && Glide.stop) Glide.stop(); window.__terra.jumpTo(c); }, cam);
    // settled: detail streamed in for close views, nothing left to draw. The fade on the way is not painted: on a slow machine
    // its 30 or so close-up frames took longer than the wait
    await H.drawing(page, false);
    await page.waitForFunction((k) => { const t = window.__terra; if (t.anim) return false;
      if (k !== 'overview' && !(t._det && t._det.loaded === t._det.total && t._detailMix > 0.99)) return false; return !t._needDraw; }, k, { timeout: 120000, polling: 250 });
    await H.drawing(page, true);
    await H.terraDrawn(page);
    compare(`terra-${theme}-${k}`, await page.locator('#map canvas').first().screenshot({ timeout: 180000 }));
  }
  H.check(errors.length === 0, `terra ${theme}: no console errors` + (errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''));
  await browser.close();
}

H.run('golden: reference images of Terra, the MapLibre fallback and the panorama', async (keep) => {
  for (const theme of ['light', 'dark']) await terraShots(theme);

  // MapLibre fallback, light, overview (its own opening camera)
  let o = await H.open({ theme: 'light', viewport: VIEW, query: '?engine=maplibre&nointro', init: TEN_AM }); keep(o.browser);
  await o.page.waitForFunction(() => typeof map !== 'undefined' && map && map.loaded && map.loaded(), null, { timeout: 120000, polling: 250 });
  await o.page.evaluate(() => { if (window.Glide && Glide.stop) Glide.stop(); map.jumpTo({ center: [83.5, 29.6], zoom: 5.6, pitch: 30, bearing: 0 }); });
  await o.page.waitForFunction(() => map.areTilesLoaded() && !map.isMoving() && !Glide.raf, null, { timeout: 120000, polling: 250 });
  await H.hold(o.page, 2500, 'MapLibre fades its tiles in and reports nothing when done');
  compare('maplibre-light-overview', await o.page.locator('#map canvas').first().screenshot({ timeout: 180000 }));
  await o.browser.close();

  // the panorama, one viewpoint per theme, at rest
  for (const theme of ['light', 'dark']) {
    o = await H.open({ theme, viewport: VIEW, noMap: true, init: TEN_AM }); keep(o.browser);
    await H.enter(o.page, 'pangarchulla');
    await o.page.waitForFunction(() => window.__game.glStill(), null, { timeout: 90000 });
    // and the home screen's fade-out has finished (no CSS transition still running over the panorama)
    await o.page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 30000, polling: 100 });
    await o.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    compare(`pano-${theme}`, await o.page.locator('#gl').screenshot({ timeout: 180000 }));
    H.check(o.errors.length === 0, `panorama ${theme}: no console errors` + (o.errors.length ? ': ' + o.errors.slice(0, 2).join(' | ') : ''));
    await o.browser.close();
  }
  return null;
});
