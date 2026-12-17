// The plain paper look in the panorama (owner, 18 Dec: "there is no plain white paper theme on the dive in anymore,
// it is there in the fly-ins"). The panorama's theme button steps through the fly-through's three looks,
// paper -> dawn -> dark, and the light look is shared with the fly-through through its 'trek-theme' key.
const H = require('./harness');

const hex = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const cdist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const lum = (c) => .299 * c[0] + .587 * c[1] + .114 * c[2];
function box(img, cx, cy, r) { const s = [0, 0, 0]; let n = 0;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) { const p = img.px(x, y); s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; n++; }
  return s.map(v => v / n); }
// sky colour at the top centre, and how much dark ink the lower half holds (0 on a blank screen)
async function look(page) {
  await page.waitForTimeout(800);
  const img = await H.pixels(page);
  let ink = 0, n = 0;
  for (let y = Math.round(img.height * .5); y < img.height - 40; y += 6) for (let x = 40; x < img.width - 40; x += 6) { n++; if (lum(img.px(x, y)) < 150) ink++; }
  return { sky: box(img, img.width / 2, 10, 6), ink: ink / n, btn: await page.evaluate(() => document.getElementById('theme-btn').dataset.look || null) };
}
const SKY = (page, name) => page.evaluate((n) => glTheme(n).skyTop, name).then(hex);

H.run('pano-paper: the panorama offers the paper look again, shared with the fly-through', async (keep) => {
  let { page, browser, errors } = await H.open({ theme: 'light', noMap: true });
  keep(browser);
  await H.enter(page, 'pangarchulla');
  const dawnSky = await SKY(page, 'dawn'), paperSky = await SKY(page, 'light');
  H.check(cdist(dawnSky, paperSky) > 30, `the two light skies differ (dawn ${dawnSky}, paper ${paperSky})`);

  let r = await look(page);
  H.check(r.btn === 'dawn', `the light panorama opens in the Dawn look by default (button says ${r.btn})`);
  H.check(cdist(r.sky, dawnSky) <= 10, `dawn: sky ${r.sky.map(Math.round)} ≈ ${dawnSky}`);

  await page.click('#theme-btn');   // dawn -> dark
  r = await look(page);
  H.check(r.btn === 'dark' && (await page.evaluate(() => PREFS.theme)) === 'dark', `one tap: dark (${r.btn})`);
  H.check(lum(r.sky) < 60, `dark: the sky is dark (${r.sky.map(Math.round)})`);

  await page.click('#theme-btn');   // dark -> paper
  r = await look(page);
  H.check(r.btn === 'paper' && (await page.evaluate(() => PREFS.theme)) === 'light', `two taps: the paper look (${r.btn})`);
  H.check(cdist(r.sky, paperSky) <= 10, `paper: sky ${r.sky.map(Math.round)} ≈ ${paperSky} (plain paper, not the dawn blue ${dawnSky})`);
  H.check(Math.min(...r.sky) < 250, 'paper: never pure white');
  H.check(r.ink > 0.02, `paper: the ranges are drawn in ink below the sky (${(r.ink * 100).toFixed(1)}% dark pixels; 0 on a blank screen)`);
  H.check(await page.evaluate(() => localStorage.getItem('trek-theme')) === 'light', 'the choice is saved where the fly-through reads it (trek-theme = light)');
  await H.shot(page, 'pano-paper-1-paper');

  await page.click('#theme-btn');   // paper -> dawn
  r = await look(page);
  H.check(r.btn === 'dawn' && cdist(r.sky, dawnSky) <= 10, `three taps: back to dawn (${r.btn}, sky ${r.sky.map(Math.round)})`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();

  // the paper look picked in a trek film is the look the next panorama (and so the next Dive in) lands in
  ({ page, browser, errors } = await H.open({ theme: 'light', noMap: true, init: () => { try { localStorage.setItem('trek-theme', 'light'); } catch (e) {} } }));
  keep(browser);
  await H.enter(page, 'pangarchulla');
  r = await look(page);
  H.check(r.btn === 'paper' && cdist(r.sky, paperSky) <= 10, `film chose Light: the panorama opens on paper (${r.btn}, sky ${r.sky.map(Math.round)})`);
  H.check(r.ink > 0.02, `and it is drawn (${(r.ink * 100).toFixed(1)}% ink)`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
