const pw = require('playwright'); const _l = pw.chromium.launch.bind(pw.chromium); pw.chromium.launch = (o = {}) => _l({ ...o, executablePath: require('fs').readdirSync('/opt/pw-browsers').includes('chromium') ? '/opt/pw-browsers/chromium' : undefined });
const H = require('./harness');
const fs = require('fs'), path = require('path');
const OUT = '/tmp/bake'; fs.mkdirSync(OUT, { recursive: true });
const [vpId, theme, azDeg, elDeg, headsArg] = process.argv.slice(2);
(async () => {
  const sun = [(+azDeg) * Math.PI / 180, (+elDeg) * Math.PI / 180];
  const { page, browser, errors } = await H.open({ theme, noMap: true, dpr: 2, viewport: { width: 1400, height: 700 },
    init: `window.__bakeSun = ${JSON.stringify(sun)};` });
  await page.evaluate(({ az, el }) => { for (const k of ['dawn', 'light', 'dark']) { GL_THEMES[k].sunAz = az; GL_THEMES[k].sunEl = el; } }, { az: +azDeg, el: +elDeg });
  const t0 = Date.now();
  await H.enter(page, vpId, 300000);
  console.log('entered in', (Date.now() - t0) / 1000, 's');
  const heads = headsArg.split(',').map(Number);
  const variants = { off: { on: 0 }, B: { on: 1, shadow: 1, ao: 0.45 }, C: { on: 1, shadow: 1, ao: 0.45, warm: 0.55 } };
  for (const hd of heads) {
    for (const [k, b] of Object.entries(variants)) {
      await page.evaluate(({ hd, b }) => { window.__bake = b; const g = window.__game; g.view.heading = hd * Math.PI / 180; g.onViewChanged(); }, { hd, b });
      await page.waitForTimeout(1500);
      await page.waitForFunction(() => window.__game.ready(), null, { timeout: 120000, polling: 200 });
      await page.screenshot({ path: path.join(OUT, `${vpId}-${theme}-s${elDeg}-h${hd}-${k}.png`), timeout: 180000 });
    }
  }
  console.log('errors', errors.slice(0, 5));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
