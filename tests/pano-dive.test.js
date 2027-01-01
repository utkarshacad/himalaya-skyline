// Nothing big is made while the camera dives. The canvas keeps one size from its first frame to the landing, and the tiles'
// memory is there before Dive in is tapped: each of these held two or three frames of every dive up. And the card itself has
// nothing a phone must work out again when one of its animations ends.
const H = require('./harness');

H.run('pano-dive: one canvas size, and the tiles\' memory in use before the swoop', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', query: '?nointro', dpr: 3, viewport: { width: 393, height: 852 } });
  keep(browser);
  await page.waitForFunction(() => window.map && map.areTilesLoaded(), null, { timeout: 240000 });
  await page.evaluate(() => {
    const M = window.__M = { stores: [], made: [] }, P = WebGL2RenderingContext.prototype;
    for (const n of ['texStorage3D', 'texStorage2D', 'renderbufferStorage']) { const f = P[n]; P[n] = function (...a) { M.made.push([n, performance.now()]); if (n === 'texStorage3D' && a[5] > 1) M.stores.push(this.getParameter(this.TEXTURE_BINDING_2D_ARRAY)); return f.apply(this, a); }; }
    M.has = () => M.stores.filter((t) => GLPano.gl.isTexture(t)).length;
  });
  // the small map-size target is the last piece
  const room = () => page.waitForFunction(() => window.__M.has() === 1 && performance.now() - window.__M.made[window.__M.made.length - 1][1] > 600, null, { timeout: 240000, polling: 200 });
  await page.evaluate(() => vpMarkerEls.kalapatthar.click());
  await page.waitForFunction(() => { const w = window.__game.warmState(); return w && w.id === 'kalapatthar' && w.ready; }, null, { timeout: 240000, polling: 200 });
  await room();
  const card = await page.evaluate(() => { const f = (s) => getComputedStyle(document.querySelector(s)); return { filter: f('#lp-img').filter, photo: f('#lp-img').willChange, card: f('#lp-card').willChange, loaded: document.getElementById('lp-img').naturalWidth }; });
  H.check(card.filter === 'none' && card.loaded > 0, `the card's photo needs no filter (${card.filter}, ${card.loaded} px wide)`);
  H.check(/transform/.test(card.card) && /transform/.test(card.photo), 'the card and its photo keep a layer of their own while it is open');
  await page.click('#lp-card-close');
  H.check(await page.evaluate(() => window.__M.has()) === 0, 'a card put away gives the tiles\' memory back');
  await page.evaluate(() => vpMarkerEls.kalapatthar.click()); await room();
  H.check(true, 'opened again, it is taken again, before the tap');
  await page.evaluate(() => {
    const D = window.__D = { scale: GLPano.MOVE_DPR, sizes: [], sweep: 0, before: window.__M.stores.length }, c = GLPano.canvas;
    (function tick() {
      if (!D.sweep && intro && intro.stage === 'sweep') D.sweep = performance.now();
      if (intro && D.sizes[D.sizes.length - 1] !== c.width + 'x' + c.height && GLPano.ready) D.sizes.push(c.width + 'x' + c.height);
      const d = window.__game.diveStats(); if (!(d && d.total)) requestAnimationFrame(tick); else D.end = c.width + 'x' + c.height;
    })();
  });
  await page.click('#lp-dive-btn');
  await page.waitForFunction(() => window.__D.end, null, { timeout: 240000, polling: 200 });
  const d = await page.evaluate(() => window.__D);
  H.check(d.scale < 2.9, `a moving frame is drawn smaller than the screen here, as on an iPhone (${d.scale} of 3)`);
  H.check(d.sizes.length === 1 && d.sizes[0] === d.end, `the canvas has one size through the whole dive (${d.sizes.join(', ')}; at the landing ${d.end})`);
  const after = await page.evaluate(() => window.__M.stores.length);
  H.check(after === d.before, `no memory for tiles is asked for during the dive (${after - d.before} times)`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
