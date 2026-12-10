// Task 9: the live render against the approved targets at their framing (1400×760, hfov 64°, heading Dunagiri + 0.05,
// pitch 0.035, visibility 150 km, chrome hidden). Box means within tolerance, no hard white, few specks, and the
// view stays uniform-only while panning, zooming and flying. Every wait is bounded.
const fs = require('fs'), path = require('path');
const { PNG } = require('pngjs');
const { H, lum, quiet } = require('./art-util');
const ART = path.join(__dirname, '..', 'docs', 'art');
const target = (f) => { const p = PNG.sync.read(fs.readFileSync(path.join(ART, f))); return { width: p.width, height: p.height, data: p.data, px: (x, y) => { const i = (y * p.width + x) * 4; return [p.data[i], p.data[i + 1], p.data[i + 2]]; } }; };
const mean = (img, x0, y0, x1, y1) => { let s = 0, n = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { s += lum(img.px(x, y)); n++; } return s / n; };
const BOX = { cap: [628, 335, 656, 360], flank: [1000, 520, 1150, 600], near: [300, 620, 700, 700], mid: [380, 430, 560, 480], far: [150, 400, 300, 420], sky: [600, 100, 800, 140] };
async function frame(page) {
  await H.enter(page, 'pangarchulla', 240000); await quiet(page);
  await page.evaluate(() => { const g = window.__game, p = g.CUR.peaks.find(q => q.name === 'Dunagiri');
    g.setFov(64 * Math.PI / 180, true); g.view.heading = p.az + 0.05; g.view.pitch = 0.035; g.onViewChanged(); });
  await page.waitForFunction(() => window.__game.flowSettled(), null, { timeout: 240000, polling: 500 });
  await page.waitForTimeout(600);
  return H.pixels(page);
}

H.run('acceptance: Stage 2 art against the targets', async (keep) => {
  let { page, browser, errors } = await H.open({ theme: 'dark', noMap: true, lines: true, viewport: { width: 1400, height: 760 } });
  keep(browser);
  let img = await frame(page), T = target('target-dark-summit-noir.png');
  const cap = [mean(img, ...BOX.cap), mean(T, ...BOX.cap)], fl = [mean(img, ...BOX.flank), mean(T, ...BOX.flank)];
  H.check(Math.abs(cap[0] - cap[1]) <= 22, `dark: Dunagiri cap ${cap[0].toFixed(0)} vs target ${cap[1].toFixed(0)} (± 22)`);
  H.check(Math.abs(fl[0] - fl[1]) <= 18, `dark: flank ${fl[0].toFixed(0)} vs target ${fl[1].toFixed(0)} (± 18)`);
  const cells = await page.evaluate(() => window.__game.gridInfo().map(c => [c.x, c.y, c.h]));
  let max = 0, over = 0, n = 0;
  for (const [x, y] of cells) for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) { const m = Math.max(...img.px(x + i, y + j)); n++; if (m > max) max = m; if (m > 205) over++; }
  H.check(max <= 228 && over / n < 0.0005, `dark: brightest terrain channel ${max} (≤ 228), ${(100 * over / n).toFixed(3)} % above 205 (< 0.05 %)`);
  // specks: tiny bright blobs (luminance > 150, ≤ 4 px) on ground below 4,200 m, from the flow lines (outlines off:
  // a broken 1 px ridge line is not a speck; river sparkles off)
  await page.evaluate(() => { window.__game.setArt({ edges: false, spark: false }); window.__game.onViewChanged(); }); await page.waitForTimeout(500);
  img = await H.pixels(page);
  await page.evaluate(() => { window.__game.setArt({ edges: true, spark: true }); window.__game.onViewChanged(); }); await page.waitForTimeout(300);
  const low = new Set(); for (const [x, y, h] of cells) if (h < 4200) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) low.add((y + j) * img.width + x + i);
  // a speck: a bright pixel (luminance > 150) standing alone, everything on the ring 3 px around it at least 60 darker
  let specks = 0;
  for (const k of low) {
    const x = k % img.width, y = Math.floor(k / img.width); if (x < 3 || y < 3 || x >= img.width - 3 || y >= img.height - 3) continue;
    const L = lum(img.px(x, y)); if (L <= 150) continue;
    let alone = true; for (let t = -3; t <= 3 && alone; t++) for (const [dx, dy] of [[t, -3], [t, 3], [-3, t], [3, t]]) if (lum(img.px(x + dx, y + dy)) > L - 60) { alone = false; break; }
    if (alone) { specks++; if (specks <= 5) console.log('    speck at', x, y, L.toFixed(0)); }
  }
  H.check(specks < 15, `dark: ${specks} bright specks below 4,200 m (< 15)`);
  // panning, zoom and fly stay uniform-only
  const ctr = () => page.evaluate(() => { const s = window.__game.stats(); return [s.flowTraces, s.lineUploads, s.meshBuilds, s.themeBuilds, s.riverUploads].join('/'); });
  const c0 = await ctr();
  const rp0 = await page.evaluate(() => window.__game.stats().depthReadPixels);
  for (let k = 0; k < 240; k++) await page.evaluate((k) => { const g = window.__game;
    if (k < 120) g.view.heading += 0.004; else if (k < 180) g.setFov(g.view.hfov * 0.995, true); else g.setEyeOffset(3000);
    g.onViewChanged(); return new Promise(requestAnimationFrame); }, k);
  const rp1 = await page.evaluate(() => window.__game.stats().depthReadPixels);
  H.check(await ctr() === c0, `240 pan, zoom and fly frames: traces/uploads/mesh/theme/river uploads unchanged (${c0})`);
  H.check(rp1 === rp0, 'and no depth read while moving');
  H.check(await page.evaluate(() => window.__game.stats().lineDraws) <= 16, 'at most 16 sector draws a frame');
  H.check(errors.length === 0, 'dark: no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();

  ({ page, browser, errors } = await H.open({ theme: 'light', noMap: true, lines: true, viewport: { width: 1400, height: 760 } }));
  keep(browser);
  img = await frame(page); T = target('target-light-ink-and-mist.png');
  for (const [k, tol] of [['sky', 8], ['near', 22], ['mid', 22], ['far', 22]]) {
    const a = mean(img, ...BOX[k]), b = mean(T, ...BOX[k]);
    H.check(Math.abs(a - b) <= tol, `light: ${k} ${a.toFixed(0)} vs target ${b.toFixed(0)} (± ${tol})`);
  }
  let white = 0; for (let i = 0; i < img.data.length; i += 4) if (img.data[i] === 255 && img.data[i + 1] === 255 && img.data[i + 2] === 255) white++;
  H.check(white === 0, `light: no pure-white pixel (${white})`);
  H.check(errors.length === 0, 'light: no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
