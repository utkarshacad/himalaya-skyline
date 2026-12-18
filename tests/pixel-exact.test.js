// Pixel-exact canvas sizes (Swarm study, 18 Dec): every panorama canvas's buffer matches its on-screen size in
// device pixels, so the browser never resamples it (soft look). Text and line overlays (compass, mini map) go up
// to 3x so an iPhone (devicePixelRatio 3) draws them at full sharpness; the GL panorama keeps its 2x cap.
const H = require('./harness');

async function sizes(page) {
  return page.evaluate(() => {
    const m = document.getElementById('mini'); m.classList.remove('off');   // the mini map is hidden until asked for
    window.dispatchEvent(new Event('resize'));
    return new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const out = { dpr: devicePixelRatio };
      for (const id of ['gl', 'pano', 'fx', 'compass-c', 'mini']) {
        const el = document.getElementById(id), r = el.getBoundingClientRect();
        out[id] = { w: el.width, h: el.height, cw: id === 'mini' ? el.clientWidth : r.width, ch: r.height };   // the mini map scales in: use its layout size
      }
      res(out);
    })));
  });
}

H.run('pixel-exact: canvas buffers match the screen', async (keep) => {
  for (const [vw, vh, dpr] of [[390, 844, 3], [1331, 641, 1.25], [1280, 720, 1.5]]) {
    const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, dpr, viewport: { width: vw, height: vh } });
    keep(browser);
    await H.enter(page, 'pangarchulla');
    const s = await sizes(page), tag = `${vw}×${vh} @${dpr}`;
    for (const id of ['gl', 'pano', 'fx']) {
      const d = Math.min(2, dpr), o = s[id], ew = Math.round(o.cw * d), eh = Math.round(o.ch * d);
      H.check(Math.abs(o.w - ew) <= 1 && Math.abs(o.h - eh) <= 1 && o.w >= o.cw, `${tag} ${id}: ${o.w}×${o.h} for ${o.cw}×${o.ch} css (want ${ew}×${eh})`);
    }
    for (const id of ['compass-c', 'mini']) {
      const d = Math.min(3, dpr), o = s[id], ew = Math.round(o.cw * d);
      H.check(Math.abs(o.w - ew) <= 1 && o.cw > 20, `${tag} ${id}: ${o.w} px wide for ${o.cw} css (want ${ew}, ${d}x)`);
    }
    H.check(errors.length === 0, `${tag}: no console errors` + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    await H.shot(page, `pixel-exact-${vw}x${vh}`);
    await browser.close();
  }
  return null;
});
