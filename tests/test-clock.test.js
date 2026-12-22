// Frame-stepping test hook: with open({ clock: true }) a test freezes the page's time and steps it frame by frame.
// Checks that a camera ease (animateTo) lands exactly on its curve at each stepped frame, holds still while the
// clock is paused, and that two runs draw the same pixels at the same frame.
const H = require('./harness');
const crypto = require('crypto');
const easeIO = (k) => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

async function run(keep) {
  const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, clock: true });
  keep(browser);
  await H.enter(page, 'pangarchulla');
  await H.pauseClock(page);
  const p0 = await page.evaluate(() => window.__game.view.pitch), p1 = p0 + 0.08, DUR = 1000;
  await page.evaluate(({ p1, DUR }) => window.__game.animateTo(window.__game.view.heading, p1, DUR), { p1, DUR });
  const seen = [];
  for (let f = 1; f <= 30; f++) { await H.stepFrames(page, 1); seen.push(await page.evaluate(() => window.__game.view.pitch)); }
  // held: no time passes, so nothing moves
  await H.hold(page, 300, 'proves the paused clock does not move');
  const held = await page.evaluate(() => window.__game.view.pitch);
  const img = await page.screenshot({ timeout: 180000 });
  // not blank: the frame holds a real spread of tones (two blank screens would also hash the same)
  const px = await H.pixels(page), ls = [];
  for (let y = 0; y < px.height; y += 8) for (let x = 0; x < px.width; x += 8) { const c = px.px(x, y); ls.push(c[0] + c[1] + c[2]); }
  ls.sort((a, b) => a - b);
  const spread = ls[Math.floor(ls.length * 0.95)] - ls[Math.floor(ls.length * 0.05)];
  await browser.close();
  return { p0, p1, DUR, seen, held, spread, hash: crypto.createHash('sha1').update(img).digest('hex'), errors };
}

H.run('test-clock: frame-by-frame camera ease', async (keep) => {
  const a = await run(keep);
  // animateTo starts on a frame-grid point, so stepped frame f samples k = f·16 ms / DUR exactly
  const want = (k) => a.p0 + (a.p1 - a.p0) * easeIO(Math.min(1, Math.max(0, k)));
  let worst = 0;
  a.seen.forEach((p, i) => { worst = Math.max(worst, Math.abs(p - want((i + 1) * 16 / a.DUR))); });
  H.check(worst < 1e-9, `every stepped frame sits exactly on the ease curve (worst ${worst.toExponential(1)} rad)`);
  const spread = a.seen[a.seen.length - 1] - a.seen[0];
  H.check(spread > 0.02, `the camera really moved over 30 frames (${spread.toFixed(4)} rad)`);
  H.check(a.held === a.seen[a.seen.length - 1], 'paused clock: the camera holds still between steps');
  const b = await run(keep);
  H.check(JSON.stringify(a.seen) === JSON.stringify(b.seen), 'two runs step through identical camera values');
  H.check(a.spread > 120, `frame 30 is a real picture, not a blank screen (tone spread ${a.spread})`);
  H.check(a.hash === b.hash, `two runs draw the same pixels at frame 30 (${a.hash.slice(0, 8)} vs ${b.hash.slice(0, 8)})`);
  H.check(a.errors.length === 0 && b.errors.length === 0, 'no console errors' + (a.errors.concat(b.errors).length ? ': ' + a.errors.concat(b.errors).slice(0, 3).join(' | ') : ''));
  return null;
});
