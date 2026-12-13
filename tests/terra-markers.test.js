// Round 13 (owner, 13 Dec 2026): "the mountain icons move too much when I zoom" and "Nanda Devi and Pangarchulla clash".
// 1. Icons and peak dots stand on the ground the GPU draws (the overview mesh, ~7 km cells, sits up to ~1 km below a
//    summit), not on the true summit height, so a tilted icon no longer floats above the ground and slides against it.
// 2. A peak name that would cover a viewpoint icon stays hidden until zooming in pulls them apart, then fades in.
const H = require('./harness');

H.run('terra: icons stand on the drawn ground, peak names give way to icons', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra&nointro&nofullmos', theme: 'light', viewport: { width: 393, height: 852 } });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready && window.__terra._bigPeaks && window.__terra._bigPeaks.length, null, { timeout: 30000 });
  // 1. ground
  const g = await page.evaluate(() => { const t = window.__terra; t.jumpTo({ center: [79.6, 30.3], zoom: 5.5, pitch: 50, bearing: 0 });
    const v = VIEWPOINTS.find(x => x.id === 'pangarchulla');
    return { drawn: t.drawnHeightAt(v.lon, v.lat), mesh: t._meshH(v.lon, v.lat), truth: t.heightAt(v.lon, v.lat) }; });
  H.check(Math.abs(g.drawn - g.mesh) < 1, `at the overview the Pangarchulla icon stands on the drawn mesh (${g.drawn.toFixed(0)} m vs mesh ${g.mesh.toFixed(0)} m)`);
  H.check(g.truth - g.mesh > 300, `the mesh really is lower than the summit there (${g.truth.toFixed(0)} vs ${g.mesh.toFixed(0)} m), so the old icon floated`);
  // 2. names give way
  const at = (z) => page.evaluate((z) => { const t = window.__terra; t.jumpTo({ center: [79.78, 30.3], zoom: z, pitch: 45, bearing: 180 });
    try { SAVE.solved.kausani = Object.assign({}, SAVE.solved.kausani, { 'Nanda Devi': 1 }); } catch (e) {}
    t._lblA = new Map(); for (let i = 0; i < 4; i++){ t._needDraw = true; t._mat = null; t._lblT = performance.now() - 400; t._draw(); t._drawOverlay(); }
    return t._labelNames.slice(); }, z);
  const far = await at(7.0), near = await at(8.5);
  H.check(!far.includes('Nanda Devi'), `zoomed out, Nanda Devi's name gives way to the Pangarchulla icon (shown: ${far.join(', ') || 'none'})`);
  H.check(near.includes('Nanda Devi'), `zoomed in, Nanda Devi's name is back (shown: ${near.join(', ') || 'none'})`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''));
});
