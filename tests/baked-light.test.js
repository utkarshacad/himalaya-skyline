// Baked light (owner's pick 18 Dec: "First light"): each mesh vertex carries a soft cast shadow and a sky openness,
// worked out once per viewpoint, and the Dawn panorama draws them (cooler shadows, darker valleys, warm sunlit faces).
const H = require('./harness');

H.run('baked light: shadows and openness in the panorama mesh', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, viewport: { width: 900, height: 500 } });
  keep(browser);
  await H.enter(page, 'pangarchulla');
  const s = await page.evaluate(async () => {
    const t0 = performance.now(), m = await window.__game.buildMeshForTest(), ms = performance.now() - t0;
    let n = 0, shade = 0, part = 0, ao = 0, lo = 1, bad = 0;
    for (let i = 0; i < m.attr.length / 6; i++) {
      if (m.attr[i * 6 + 3] === -32768) continue;
      const b = m.attr[i * 6 + 5]; if (b < 0) { bad++; continue; }
      const sh = (b >> 8) / 127, o = (b & 255) / 255; n++;
      if (sh < .5) shade++; if (sh > .05 && sh < .95) part++; ao += o; lo = Math.min(lo, o);
    }
    return { n, shade: shade / n, part: part / n, ao: ao / n, lo, bad, ms, bake: !!GL_THEMES.dawn.bake };
  });
  H.check(s.bake, 'the Dawn theme turns baked light on');
  H.check(s.bad === 0 && s.n > 1e6, `every vertex has a baked value (${s.n} vertices)`);
  H.check(s.shade > .02 && s.shade < .6, `some ground lies in cast shadow, not all (${(s.shade * 100).toFixed(1)} %)`);
  H.check(s.part > .002, `shadow edges are soft (${(s.part * 100).toFixed(2)} % in the penumbra)`);
  H.check(s.ao > .6 && s.ao < .99 && s.lo < .7, `valleys are less open than ridges (mean ${s.ao.toFixed(2)}, lowest ${s.lo.toFixed(2)})`);
  console.log(`  mesh build with baked light: ${Math.round(s.ms)} ms`);
  // fails on a blank screen: the ground has light and shade
  const { PNG } = require('pngjs');
  const png = PNG.sync.read(await page.screenshot({ clip: { x: 100, y: 300, width: 700, height: 150 } }));
  let k = 0, sum = 0, sq = 0;
  for (let i = 0; i < png.data.length; i += 4) { const l = .299 * png.data[i] + .587 * png.data[i + 1] + .114 * png.data[i + 2]; sum += l; sq += l * l; k++; }
  const sd = Math.sqrt(sq / k - (sum / k) ** 2);
  H.check(sd > 8, `the ranges are drawn with light and shade (spread ${sd.toFixed(1)})`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
});
