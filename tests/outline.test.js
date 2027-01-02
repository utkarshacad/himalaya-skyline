// Outline look (Dec 2026): a flat line drawing with a fine copper skyline (~1.5 css px), in both themes.
const H = require('./harness');
H.run('outline: copper skyline (camera overlay look), both themes', async (keep) => {
  for (const theme of ['dark', 'light']) {
    const { page, browser, errors } = await H.open({ theme, noMap: true });
    keep(browser);
    await H.enter(page, 'pangarchulla');
    await page.addStyleTag({ content: '#home, #home *, #play *:not(#stage):not(#gl) { visibility: hidden !important; }' });   // count the drawing alone: the buttons have copper in them too, and the map's page is still fading out
    const count = async () => { const px = await H.pixels(page); let c = 0;
      for (let y = 60; y < px.height - 60; y += 2) for (let x = 0; x < px.width; x += 3) { const [r, g, b] = px.px(x, y); if (r - b > 50 && r > 120 && g > 60 && g < r - 20) c++; } return c; };
    const before = await count();
    // owner, 13 Dec: the Look switch is gone (the panorama stays Shaded); the outline is still drawn over the camera
    H.check(await page.evaluate(() => !document.getElementById('seg-style') && window.__game.GLPano.style === 'shaded'), `${theme}: no Look switch, Shaded`);
    await page.evaluate(() => { window.__game.GLPano.style = 'outline'; requestDraw(); });
    await H.panoDrawn(page);
    const after = await count();
    H.check(after > 150 && after > before * 3, `${theme}: copper skyline pixels ${before} → ${after}`);
    const clear = await page.evaluate(() => window.__game.glAlphaMin());
    H.check(clear === 255, `${theme}: with no camera picture the paper fill is solid (least opaque pixel ${clear} of 255)`);
    H.check(errors.length === 0, `${theme}: no console errors`);
    await browser.close();
  }
});
