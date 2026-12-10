// Side-by-side sheets: the approved target on the left, the live GPU render on the right, at the target's framing
// (1400×760, hfov 64°, heading = Dunagiri + 0.05, pitch 0.035, visibility 150 km, labels and chrome hidden).
//   node compare.js [tag] [--tour]   → out/compare-<theme>[-tag].png, out/render-<theme>[-tag].png, and with --tour
//                                      out/tour-<viewpoint>-<theme>[-tag].png for all five viewpoints.
// Every wait is bounded (BUDGET ms per render): a render that has not settled by then is taken as it stands and the
// sheet says so, so this script can never spin for hours under software GL.
const fs = require('fs'), path = require('path');
const { PNG } = require('pngjs');
const H = require('./harness');
const { quiet } = require('./art-util');
const BUDGET = +(process.env.COMPARE_BUDGET || 240000);
const args = process.argv.slice(2), tour = args.includes('--tour'), tag = args.find(a => !a.startsWith('--'));
const sfx = tag ? '-' + tag : '';
const ART = path.join(__dirname, '..', 'docs', 'art');

async function frame(page, id, peak) {
  await H.enter(page, id, BUDGET);
  await quiet(page);
  await page.evaluate((peak) => {
    const g = window.__game, p = peak && g.CUR.peaks.find(q => q.name === peak);
    g.view.hfov = 64 * Math.PI / 180; g.setFov && g.setFov(g.view.hfov, true);
    g.view.heading = p ? p.az + 0.05 : g.view.heading; g.view.pitch = 0.035; g.onViewChanged();
  }, peak);
  const t0 = Date.now();
  let settled = true;
  try { await page.waitForFunction(() => window.__game.flowSettled ? window.__game.flowSettled() : window.__game.ready(), null, { timeout: BUDGET, polling: 500 }); }
  catch (e) { settled = false; }
  await page.waitForTimeout(600);
  return { settled, ms: Date.now() - t0 };
}

function sheet(left, right, out) {
  const a = PNG.sync.read(fs.readFileSync(left)), b = PNG.sync.read(fs.readFileSync(right));
  const w = a.width + b.width + 12, h = Math.max(a.height, b.height), o = new PNG({ width: w, height: h });
  o.data.fill(40);
  for (let y = 0; y < a.height; y++) a.data.copy(o.data, (y * w) * 4, y * a.width * 4, (y + 1) * a.width * 4);
  for (let y = 0; y < b.height; y++) b.data.copy(o.data, (y * w + a.width + 12) * 4, y * b.width * 4, (y + 1) * b.width * 4);
  fs.writeFileSync(out, PNG.sync.write(o));
}

(async () => {
  fs.mkdirSync(H.OUT, { recursive: true });
  const browser = await (require('playwright').chromium).launch({ args: H.LAUNCH_ARGS });
  for (const theme of ['dark', 'light']) {
    const { page, errors } = await H.open({ browser, theme, noMap: true, lines: true, viewport: { width: 1400, height: 760 } });
    const r = await frame(page, 'pangarchulla', 'Dunagiri');
    const f = path.join(H.OUT, `render-${theme}${sfx}.png`);
    await page.screenshot({ path: f });
    sheet(path.join(ART, theme === 'dark' ? 'target-dark-summit-noir.png' : 'target-light-ink-and-mist.png'), f, path.join(H.OUT, `compare-${theme}${sfx}.png`));
    console.log(`${theme}: ${r.settled ? 'settled' : 'NOT settled (budget hit)'} in ${(r.ms / 1000).toFixed(0)} s, ${errors.length} console errors → out/compare-${theme}${sfx}.png`);
    if (tour) for (const v of ['gulmarg', 'kausani', 'kalapatthar', 'tigerhill', 'pangarchulla']) {
      const id = (await page.evaluate(() => window.__game.VIEWPOINTS.map(d => d.id))).find(x => x.startsWith(v.slice(0, 4)));
      if (!id) continue;
      const main = await page.evaluate((id) => window.__game.VIEWPOINTS.find(d => d.id === id).main, id);
      const t = await frame(page, id, main);
      await page.screenshot({ path: path.join(H.OUT, `tour-${id}-${theme}${sfx}.png`) });
      console.log(`  tour ${id}: ${t.settled ? 'settled' : 'NOT settled'} in ${(t.ms / 1000).toFixed(0)} s`);
    }
    await page.close();
  }
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
