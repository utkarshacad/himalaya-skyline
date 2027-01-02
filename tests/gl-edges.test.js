// Depth-edge outlines, on the paper look: the skyline is an ink line, darker than the sky above it, and ridges inside the
// terrain get lines too. The dark look has none (owner, 22 Dec 2026: "A Moonlit, no lines").
const H = require('./harness');
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

H.run('gl-edges: ink lines on paper, none in the dark', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, init: () => localStorage.setItem('trek-theme', 'light') });
  keep(browser);
  await H.enter(page, 'pangarchulla');
  await page.waitForFunction(() => getComputedStyle(document.getElementById('play')).opacity === '1');      // it fades in: until then the page behind it shines through
  // hide the DOM overlays so they can't sit on the sampled pixels
  await page.addStyleTag({ content: '#labels, .corner, #vpbar, #compass { display: none !important; }' });
  const W = await page.evaluate(() => innerWidth);
  const xs = Array.from({ length: 9 }, (_, k) => Math.round(W * (k + 0.5) / 9));
  const rows = await page.evaluate((xs) => window.__game.glSkylineRows(xs), xs);
  const on = await H.pixels(page);
  let good = 0;
  const notes = [];
  xs.forEach((x, k) => {
    const y = rows[k]; if (y == null) return;
    const ls = Math.min(lum(on.px(x, y)), lum(on.px(x, y + 1))), la = lum(on.px(x, y - 4));
    if (la - ls >= 40) good++; else notes.push(`x${x}: line ${ls.toFixed(0)} sky ${la.toFixed(0)}`);
  });
  H.check(good === rows.filter(r => r != null).length && good >= 5, `the skyline is ≥ 40 darker than the sky at ${good} columns ${notes.join('; ')}`);
  await H.shot(page, 'stage1-edges');

  // ridge lines: pixels the outline pass changes, away from the skyline
  const ridges = async () => {
    await page.evaluate(() => { window.__game.glSetEdges(true); window.__game.onViewChanged(); }); await H.panoDrawn(page); const a = await H.pixels(page);
    await page.evaluate(() => { window.__game.glSetEdges(false); window.__game.onViewChanged(); }); await H.panoDrawn(page); const b = await H.pixels(page);
    const sky = await page.evaluate((w) => window.__game.glSkylineRows(Array.from({ length: w }, (_, x) => x)), a.width);
    let n = 0; for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) if (!(sky[x] != null && Math.abs(y - sky[x]) <= 2) && Math.abs(lum(a.px(x, y)) - lum(b.px(x, y))) > 12) n++;
    return n;
  };
  const paper = await ridges();
  H.check(paper > 2000, `paper: ridge-line pixels in the view: ${paper} (> 2,000)`);
  await page.evaluate(() => setAppTheme('dark')); await page.waitForFunction(() => GLPano.mesh.light === 'moon' && !GLPano.fading, null, { timeout: 60000, polling: 200 });
  const dark = await ridges();
  H.check(dark < 100, `dark: no ridge lines (${dark} pixels)`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
