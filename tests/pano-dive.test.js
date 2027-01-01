// Nothing big is made while the camera dives. The canvas keeps one size from its first frame to the landing, and the tiles'
// memory is there before Dive in is tapped: each of these held two or three frames of every dive up. And the card itself has
// nothing a phone must work out again when one of its animations ends.
const H = require('./harness');

async function card(keep, screen, fit) {
  const { page, browser, errors } = await H.open({ theme: 'light', query: '?nointro', ...screen });
  keep(browser);
  await page.waitForFunction(() => window.map && map.areTilesLoaded(), null, { timeout: 240000 });
  await page.evaluate((fit) => {
    if (fit) { stage.style.right = stage.style.bottom = 'auto'; stage.style.width = fit[0] + 'px'; stage.style.height = fit[1] + 'px'; }
    // every piece of memory the tiles take: its size, the frame it came in, and whether that frame wrote to it
    const M = window.__M = { made: [], stores: [], frame: 0, wiped: new Set() }, P = WebGL2RenderingContext.prototype, gl = GLPano.gl;
    (function f() { M.frame++; requestAnimationFrame(f); })();
    const wrap = (n, size, big) => { const f = P[n]; P[n] = function (...a) { if (this === gl && big(a)) { M.made.push([size(a), M.frame]); if (n === 'texStorage3D') M.stores.push(gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY)); } return f.apply(this, a); }; };
    wrap('texStorage3D', (a) => a.slice(3).join('x'), (a) => a[5] > 1); wrap('texStorage2D', (a) => a.slice(3).join('x'), () => true);
    const clear = P.clear; P.clear = function (...a) { if (this === gl) M.wiped.add(M.frame); return clear.apply(this, a); };
    M.has = () => M.stores.filter((t) => gl.isTexture(t)).length;
  }, fit);
  const open = () => page.evaluate(() => vpMarkerEls.kalapatthar.click());
  const room = () => page.waitForFunction(() => { const M = window.__M; return M.has() === 1 && M.frame - M.made[M.made.length - 1][1] > 40; }, null, { timeout: 240000, polling: 200 });
  const dive = async () => {
    await page.evaluate(() => {
      const M = window.__M, D = window.__D = { scale: GLPano.MOVE_DPR, sizes: [], before: M.made.length }, c = GLPano.canvas;
      (function tick() {
        if (intro && D.sizes[D.sizes.length - 1] !== c.width + 'x' + c.height && GLPano.ready) D.sizes.push(c.width + 'x' + c.height);
        const d = window.__game.diveStats(); if (!(d && d.total)) requestAnimationFrame(tick); else D.end = c.width + 'x' + c.height;
      })();
    });
    await page.click('#lp-dive-btn');
    await page.waitForFunction(() => window.__D.end, null, { timeout: 240000, polling: 200 });
    // pieces of the tiles' memory made since the tap: the sizes they had while the card was read
    return page.evaluate(() => { const M = window.__M, D = window.__D, was = new Set(M.made.slice(0, D.before).map((m) => m[0])); return { ...D, again: M.made.slice(D.before).filter((m) => was.has(m[0])).map((m) => m[0]), slides: GLPano.slides }; });
  };
  return { page, browser, errors, open, room, dive };
}

H.run('pano-dive: one canvas size, and the tiles\' memory in use before the tap', async (keep) => {
  const { page, browser, errors, open, room, dive } = await card(keep, { dpr: 3, viewport: { width: 393, height: 852 } });
  await open();
  await page.click('#lp-card-close');
  await page.waitForFunction(() => { const w = window.__game.warmState(); return w && w.id === 'kalapatthar' && w.ready; }, null, { timeout: 240000, polling: 200 });
  await page.evaluate(() => new Promise((res) => { const M = window.__M, to = M.frame + 30; (function f() { if (M.frame > to) res(); else requestAnimationFrame(f); })(); }));
  H.check(await page.evaluate(() => window.__M.has()) === 0, 'a card closed before its panorama was built takes no memory for tiles');
  await open(); await room();
  const c = await page.evaluate(() => { const f = (s) => getComputedStyle(document.querySelector(s)), M = window.__M, from = M.made.findIndex((m) => m[0].split('x').length === 3),
    at = [...new Set(M.made.slice(from).map((m) => m[1]))];   // the store comes first
    return { filter: f('#lp-img').filter, photo: f('#lp-img').willChange, card: f('#lp-card').willChange, loaded: document.getElementById('lp-img').naturalWidth, at: at.length, wiped: at.every((n) => M.wiped.has(n)) }; });
  H.check(c.filter === 'none' && c.loaded > 0, `the card's photo needs no filter (${c.filter}, ${c.loaded} px wide)`);
  H.check(/transform/.test(c.card) && /transform/.test(c.photo), 'the card and its photo keep a layer of their own while it is open');
  H.check(c.at === 4, `the memory comes in four pieces, each in a frame of its own (${c.at})`);
  H.check(c.wiped, 'and each is written to at once');
  await page.click('#lp-card-close');
  H.check(await page.evaluate(() => window.__M.has()) === 0, 'a card put away gives it back');
  await open(); await room();
  const d = await dive();
  H.check(d.scale < 2.9, `a moving frame is drawn smaller than the screen here, as on an iPhone (${d.scale} of 3)`);
  H.check(d.sizes.length === 1 && d.sizes[0] === d.end, `the canvas has one size through the whole dive (${d.sizes.join(', ')}; at the landing ${d.end})`);
  H.check(d.slides && !d.again.length, `none of it is asked for again during the dive (${d.again.join(', ') || 'nothing'})`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();

  // many Android phones: the page is 411.43 px wide and says 411, a pixel less on the screen
  const a = await card(keep, { dpr: 2.625, viewport: { width: 412, height: 839 } }, [411.43, 838.1]);
  await a.open(); await a.room(); const e = await a.dive();
  H.check(e.slides && !e.again.length, `nor on a screen of a fraction of a pixel more than it says (${e.again.join(', ') || 'nothing'}; canvas ${e.end})`);
  return a.browser;
});
