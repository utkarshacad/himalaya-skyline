// Peak name tags: every leader line ends on its summit as drawn (owner, Dec 2026: one tag sat inside Dunagiri,
// another stopped short of Changabang). The drawn summit is the topmost terrain pixel near the projected summit
// whose distance matches the peak's.
const H = require('./harness');
H.run('peak-tags: leader lines touch their summits', async (keep) => {
  await H.serve();
  const browser = await require('playwright').chromium.launch({ args: H.LAUNCH_ARGS });
  keep(browser);
  for (const vp of ['pangarchulla', 'kausani', 'abc', 'kalapatthar', 'tigerhill']) {
    const { page, errors } = await H.open({ browser, theme: 'light', noMap: true, viewport: { width: 1400, height: 760 } });
    await H.enter(page, vp);
    await page.evaluate(() => { setLabels('all'); window.__game.onViewChanged(); });
    await H.panoDrawn(page);
    const r = await page.evaluate(() => {
      const g = window.__game, D = g.GLPano.readDepth(), out = [];
      for (const p of g.CUR.peaks) {
        const el = [...document.querySelectorAll('.pk:not(.more)')].find(e => !e.hidden && e.textContent.includes(p.name)); if (!el) continue;
        const at = p.crest || p;   // a top behind a crest of its own mountain is named on that crest
        const st = el.querySelector('.stem').getBoundingClientRect(), x = st.left, bottom = st.bottom;
        let top = null;
        for (let y = Math.max(0, Math.round((bottom - 60) * D.s)); y < Math.min(D.h, (bottom + 60) * D.s) && top == null; y++)
          for (let xx = Math.round((x - 4) * D.s); xx <= (x + 4) * D.s; xx++) { const d = D.data[y * D.w + xx]; if (d !== Infinity && Math.abs(d - at.d) < 0.15 * at.d) { top = y / D.s; break; } }
        out.push({ name: p.name, gap: top == null ? null : top - bottom, tol: Math.max(3, 25 / at.d * innerWidth / g.view.hfov) });
      }
      return out;
    });
    // tolerance: 3 px, or 25 m at the peak's distance for near summits (the mesh's ring spacing there)
    for (const t of r) H.check(t.gap != null && Math.abs(t.gap) <= t.tol, `${vp}: ${t.name} leader line ends ${t.gap == null ? '?' : t.gap.toFixed(1)} px from its summit (± ${t.tol.toFixed(1)})`);
    const own = { kalapatthar: 'Nuptse', tigerhill: 'Kabru' }[vp];
    if (own) H.check(r.some(t => t.name === own), `${vp}: ${own}, the wall one sees, has its name`);
    H.check(r.length >= 2, `${vp}: ${r.length} name tags checked`);
    H.check(errors.length === 0, `${vp}: no console errors`);
    await page.close();
  }
  return browser;
});
