// Brief §11 "Themes" (Terra M5 acceptance): switching light <-> dark while the camera is flying leaves no stale
// colours. After a switch mid-flight and the flight's end, the map must look like a fresh load of that theme that
// made the same flight (same rule as golden.test.js: at most 0.5% of pixels off by more than 16 in a channel). It must also
// look clearly different from the theme it left, so a switch that did nothing fails too.
const { PNG } = require('pngjs');
const H = require('./harness');

const VIEW = { width: 800, height: 500 };
const TEN_AM = () => { Date.prototype.getHours = () => 10; Date.prototype.getMinutes = () => 0; };
// not 10.5: that lies on the line between two detail levels, and a slow machine's few frames ended on the other one (17% of pixels)
const END = { center: [86.9, 27.95], zoom: 10.3, pitch: 60, bearing: 10 };

function share(a, b) {
  let bad = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (Math.abs(a.data[i] - b.data[i]) > 16 || Math.abs(a.data[i + 1] - b.data[i + 1]) > 16 || Math.abs(a.data[i + 2] - b.data[i + 2]) > 16) bad++;
  }
  return bad / (a.width * a.height);
}

// _fullMos: the full-size heights come in a few seconds after the half-size ones; the dark look reads its slopes from them, so both pictures wait
async function settledShot(page) {
  await page.waitForFunction(() => { const t = window.__terra; return !t.anim && t._det && t._det.loaded === t._det.total && t._detailMix > 0.99 && !t._needDraw && t._fullMos; },
    null, { timeout: 120000, polling: 250 });
  await H.drawing(page, true);
  await H.terraDrawn(page);
  return PNG.sync.read(await page.locator('#map canvas').first().screenshot({ timeout: 180000 }));
}

async function fresh(theme) {
  const { page, browser } = await H.open({ theme, viewport: VIEW, query: '?engine=terra&nointro', init: TEN_AM, drawSwitch: true });
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 120000 });
  await H.drawing(page, false);
  // the same flight as the switched page (a jump settles on a finer detail level than a flight does)
  await page.evaluate((c) => { if (window.Glide && Glide.stop) Glide.stop(); window.__terra.flyTo({ ...c, duration: 4000 }); }, END);
  const img = await settledShot(page); await browser.close(); return img;
}

H.run('terra: theme switch mid-flight leaves no stale colours', async (keep) => {
  const ref = { light: await fresh('light'), dark: await fresh('dark') };

  for (const [from, to] of [['dark', 'light'], ['light', 'dark']]) {
    const { page, browser, errors } = await H.open({ theme: from, viewport: VIEW, query: '?engine=terra&nointro', init: TEN_AM, drawSwitch: true }); keep(browser);
    await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 120000 });
    await H.drawing(page, false);   // the flight and the fade are not painted: slow frames let the 4 s flight end before the switch
    await page.evaluate((c) => { if (window.Glide && Glide.stop) Glide.stop(); window.__terra.flyTo({ ...c, duration: 4000 }); }, END);
    await page.waitForFunction(() => !!window.__terra.anim, null, { timeout: 60000 });
    await H.hold(page, 800, 'some way into the flight');
    const midFlight = await page.evaluate((to) => { const flying = !!window.__terra.anim; setAppTheme(to); return flying; }, to);
    H.check(midFlight, `${from} -> ${to}: the switch happened while the camera was flying`);
    const got = await settledShot(page);
    require('fs').writeFileSync(require('path').join(H.OUT, `theme-switch-${from}-to-${to}.png`), PNG.sync.write(got));
    const dSame = share(got, ref[to]), dOld = share(got, ref[from]);
    H.check(dSame <= 0.005, `${from} -> ${to}: matches a fresh ${to} load at the same camera (${(dSame * 100).toFixed(2)}% of pixels differ, limit 0.5%)`);
    H.check(dOld > 0.2, `${from} -> ${to}: no longer looks like ${from} (${(dOld * 100).toFixed(0)}% of pixels differ from it)`);
    H.check(errors.length === 0, `${from} -> ${to}: no console errors` + (errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''));
    await browser.close();
  }
  return null;
});
