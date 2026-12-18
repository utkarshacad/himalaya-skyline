// Pixel-exact canvas sizes (Swarm study, 18 Dec): every panorama canvas's buffer matches its on-screen size in
// device pixels, so the browser never resamples it (soft look). Text and line overlays (compass, mini map) go up
// to 3x so an iPhone (devicePixelRatio 3) draws them at full sharpness, as does the settled GL panorama.
const H = require('./harness');

async function sizes(page) {
  return page.evaluate(() => {
    const m = document.getElementById('mini'); m.classList.remove('off');   // the mini map is hidden until asked for
    window.dispatchEvent(new Event('resize'));
    // a resize redraws like a move (budgeted frames, then one sharp frame at rest): measure once it has settled
    const settled = () => new Promise((r) => { const poll = () => (window.__game.glStill() ? r() : setTimeout(poll, 50)); setTimeout(poll, 300); });
    return settled().then(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const out = { dpr: devicePixelRatio };
      for (const id of ['gl', 'pano', 'fx', 'compass-c', 'mini']) {
        const el = document.getElementById(id), r = el.getBoundingClientRect();
        out[id] = { w: el.width, h: el.height, cw: id === 'mini' ? el.clientWidth : r.width, ch: r.height };   // the mini map scales in: use its layout size
      }
      res(out);
    }))));
  });
}

H.run('pixel-exact: canvas buffers match the screen', async (keep) => {
  // the last case narrows the panorama by 0.3 css px: a fractional box, where clientWidth rounds and the old sizing
  // was a device pixel off at 1.25x
  for (const [vw, vh, dpr, frac] of [[390, 844, 3], [1331, 641, 1.25], [1280, 720, 1.5], [1331, 641, 1.25, true]]) {
    const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, dpr, viewport: { width: vw, height: vh } });
    keep(browser);
    if (frac) await page.addStyleTag({ content: '#play { right: 0.3px !important; }' });
    await H.enter(page, 'pangarchulla');
    await page.waitForFunction(() => window.__game.glStill(), null, { timeout: 60000 });   // measured at rest, not mid-motion
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));   // and its sharp frame drawn
    const s = await sizes(page), tag = `${vw}×${vh} @${dpr}${frac ? ' (fractional box)' : ''}`;
    if (frac) H.check(s.gl.cw % 1 !== 0, `${tag}: the panorama box really is fractional (${s.gl.cw} css px)`);
    for (const id of ['gl', 'pano', 'fx']) {
      // the GL panorama goes up to 3x when still (sharp-still, 18 Dec); the 2D canvases keep 2x
      const d = Math.min(id === 'gl' ? 3 : 2, dpr), o = s[id], ew = Math.round(o.cw * d), eh = Math.round(o.ch * d);
      H.check(o.w === ew && o.h === eh, `${tag} ${id}: ${o.w}×${o.h} for ${o.cw}×${o.ch} css (want ${ew}×${eh})`);
    }
    for (const id of ['compass-c', 'mini']) {
      const d = Math.min(3, dpr), o = s[id], ew = Math.round(o.cw * d);
      H.check(Math.abs(o.w - ew) <= 1 && o.cw > 20, `${tag} ${id}: ${o.w} px wide for ${o.cw} css (want ${ew}, ${d}x)`);
    }
    H.check(errors.length === 0, `${tag}: no console errors` + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    await H.shot(page, `pixel-exact-${vw}x${vh}${frac ? '-frac' : ''}`);
    await browser.close();
  }
  return null;
});
