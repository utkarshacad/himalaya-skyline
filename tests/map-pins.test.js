// Map pins stay pinned (owner, 18 Dec 2026: "keep them in place and fixed, they move too much ... relatively small ...
// treat them how Google Maps treats such things"). Before this, pins that sat close on screen (Pangarchulla and Kausani)
// were pushed ~38 px sideways off their spots and swapped sides as the zoom changed.
// 1. At every zoom each viewpoint icon's foot sits on its own ground spot (within 1.5 px).
// 2. The icon keeps one small screen size at every zoom.
// 3. Where two pins clash, the lower-ranked one tucks into a dot on its own spot (name hidden); zoomed in, both open.
const H = require('./harness');

H.run('map pins: fixed on their spot, small, the lesser one tucks on a clash', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra&nointro&nofullmos', theme: 'light', viewport: { width: 1330, height: 640 }, drawSwitch: true });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 60000 });
  await H.drawing(page, false);                            // positions and styles only, no pixels
  const at = (z, p) => page.evaluate(async ([z, p]) => {
    const t = window.__terra; t.jumpTo({ center: [79.75, 30.05], zoom: z, pitch: p, bearing: 0 });
    for (let i = 0; i < 30; i++) await new Promise(requestAnimationFrame);   // the declutter runs on the next frame; give the tuck its 0.25 s
    await new Promise(r => setTimeout(r, 400));
    const out = {};
    for (const v of VIEWPOINTS) {
      const el = vpMarkerEls[v.id], q = t.project([v.lon, v.lat]);
      if (q.x < 0 || q.y < 0 || q.x > innerWidth || q.y > innerHeight) continue;
      const b = el.querySelector('.badge').getBoundingClientRect();
      out[v.id] = { off: Math.hypot(b.x + b.width / 2 - q.x, b.bottom - q.y), w: el.querySelector('.mt').getBoundingClientRect().width,
        tucked: el.classList.contains('tucked'), nm: +getComputedStyle(el.querySelector('.nm')).opacity };
    }
    return out; }, [z, p]);
  const steps = [[4.9, 30], [5.5, 40], [6.0, 45], [6.5, 50], [7.5, 55], [8.5, 60]], seen = [];
  for (const [z, p] of steps) seen.push([z, await at(z, p)]);
  let worst = 0, wMin = 1e9, wMax = 0;
  for (const [, r] of seen) for (const id in r) { worst = Math.max(worst, r[id].off); if (!r[id].tucked) { wMin = Math.min(wMin, r[id].w); wMax = Math.max(wMax, r[id].w); } }
  H.check(worst <= 1.5, `every icon's foot stays on its ground spot at zoom ${steps[0][0]}-${steps[steps.length - 1][0]} (worst ${worst.toFixed(1)} px off)`);
  H.check(wMax - wMin < 0.5 && wMax <= 26, `icons keep one small size at every zoom (${wMin.toFixed(1)}-${wMax.toFixed(1)} px wide)`);
  const far = seen[0][1], near = seen[seen.length - 2][1];
  H.check(far.pangarchulla && !far.pangarchulla.tucked && far.kausani && far.kausani.tucked && far.kausani.nm < 0.05,
    `zoomed out, Kausani tucks under Pangarchulla (pangarchulla tucked=${far.pangarchulla && far.pangarchulla.tucked}, kausani tucked=${far.kausani && far.kausani.tucked}, name ${far.kausani && far.kausani.nm})`);
  H.check(near.pangarchulla && near.kausani && !near.pangarchulla.tucked && !near.kausani.tucked && near.kausani.nm > 0.95, 'zoomed in, both pins open with their names');
  // a selected pin never tucks, even when it is the lower-ranked one
  const sel = await page.evaluate(async () => { selected = VIEWPOINTS.find(v => v.id === 'kausani'); refreshHome();
    window.__terra.jumpTo({ center: [79.75, 30.05], zoom: 4.95, pitch: 30, bearing: 0 });
    for (let i = 0; i < 30; i++) await new Promise(requestAnimationFrame); await new Promise(r => setTimeout(r, 400));
    return { k: +getComputedStyle(vpMarkerEls.kausani.querySelector('.nm')).opacity, p: vpMarkerEls.pangarchulla.classList.contains('tucked') }; });
  H.check(sel.k > 0.95 && sel.p, `a selected Kausani shows and Pangarchulla tucks instead (kausani name ${sel.k}, pangarchulla tucked ${sel.p})`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''));
});
