// Outline look (Dec 2026): a flat line drawing with a fine copper skyline (~1.5 css px), in both themes.
const H = require('./harness');
H.run('outline: copper skyline, no shading, both themes', async (keep) => {
  for (const theme of ['dark', 'light']) {
    const { page, browser, errors } = await H.open({ theme, noMap: true });
    keep(browser);
    await H.enter(page, 'pangarchulla');
    const count = async () => { const px = await H.pixels(page); let c = 0;
      for (let y = 60; y < px.height - 60; y += 2) for (let x = 0; x < px.width; x += 3) { const [r, g, b] = px.px(x, y); if (r - b > 50 && r > 120 && g > 60 && g < r - 20) c++; } return c; };
    const before = await count();
    await page.evaluate(() => document.querySelector('#seg-style button[data-v=outline]').click());
    await page.waitForTimeout(800);
    const after = await count();
    H.check(after > 150 && after > before * 3, `${theme}: copper skyline pixels ${before} → ${after}`);
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem('himalaya-skyline-prefs')).style);
    H.check(st === 'outline', `${theme}: the look is remembered (${st})`);
    H.check(errors.length === 0, `${theme}: no console errors`);
    await browser.close();
  }
});
