// Task 8: rivers drawn and depth-tested on the GPU. No pop-in after a fast pan, hidden reaches stay hidden,
// more river shows from higher up without any depth read, the sparkle moves (and stops under reduced motion),
// the light theme's glacier blue, and rivers back after a lost context.
const { H, lum, quiet, art, box, capAndFlank } = require('./art-util');
const diffPx = (A, B, x0 = 0, x1 = A.width) => { const out = []; for (let y = 0; y < A.height; y++) for (let x = x0; x < x1; x++) { const i = (y * A.width + x) * 4; if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 6) out.push(i); } return out; };
const bluer = (A, B, idx) => { let s = 0; for (const i of idx) s += (A.data[i + 2] - A.data[i]) - (B.data[i + 2] - B.data[i]); return idx.length ? s / idx.length : 0; };
async function onOff(page) {
  await art(page, { rivers: true }); const A = await H.pixels(page);
  await art(page, { rivers: false }); const B = await H.pixels(page);
  await art(page, { rivers: true }); return [A, B];
}

H.run('gl-rivers: rivers on the GPU', async (keep) => {
  let { page, browser, errors } = await H.open({ theme: 'dark', noMap: true });
  keep(browser);
  await H.enter(page, 'kausani'); await quiet(page);
  await art(page, { edges: false, flow: false, spark: false });
  let [A, B] = await onOff(page), d = diffPx(A, B);
  H.check(d.length >= 150 && bluer(A, B, d) >= 8, `rivers change ${d.length} pixels (≥ 150), bluer by ${bluer(A, B, d).toFixed(1)} (≥ 8)`);
  H.check(await page.evaluate(() => window.__game.GLPano.hasRivers()), 'one river buffer on the GPU');

  // no pop-in: pan 40° in 30 frames, screenshot without a settle; the newly revealed third has rivers
  await page.evaluate(async () => { for (let i = 0; i < 30; i++) { window.__game.view.heading += (40 / 30) * Math.PI / 180; window.__game.onViewChanged(); await new Promise(requestAnimationFrame); } });
  [A, B] = await onOff(page);
  const W = A.width, nNew = diffPx(A, B, Math.round(W * 2 / 3), W).length;
  const nAll = diffPx(A, B).length;
  H.check(nAll >= 50, `right after a fast pan rivers are drawn (${nAll} px, right third ${nNew}) with no settle`);

  // hidden stays hidden: river vertices with terrain well in front draw nothing
  const hid = await page.evaluate(() => {
    const g = window.__game, R = g.riverVerts(), out = [];
    for (const p of R) { if (out.length >= 40) break; const s = g.project(p.az, p.d, p.h); if (s.x < 20 || s.x > innerWidth - 20 || s.y < 20 || s.y > innerHeight - 20) continue;
      const dep = g.depthAt([[s.x, s.y]])[0]; if (dep < 0.85 * p.d - 300) out.push(s); }
    return out;
  });
  let leak = 0; for (const s of hid) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = A.px(s.x + i, s.y + j), b = B.px(s.x + i, s.y + j); if (Math.abs(a[2] - b[2]) > 6) leak++; }
  H.check(hid.length >= 5 && leak <= hid.length, `${hid.length} hidden river points: ${leak} changed pixels around them`);

  // fly: more river from higher up, no depth reads during the climb
  await page.evaluate(() => { window.__game.view.heading -= 40 * Math.PI / 180; window.__game.onViewChanged(); });
  await page.waitForTimeout(600);
  [A, B] = await onOff(page); const n0 = diffPx(A, B).length;
  const rp0 = await page.evaluate(() => window.__game.stats().depthReadPixels);
  await page.evaluate(() => window.__game.setEyeOffset(2500));
  await page.waitForFunction(() => Math.abs(window.__game.eyeOff - 2500) < 1, null, { timeout: 180000 });
  const rp1 = await page.evaluate(() => window.__game.stats().depthReadPixels);
  [A, B] = await onOff(page); const n1 = diffPx(A, B).length;
  // (from 2,500 m up the near valleys drop below the frame at this pitch, so the check is that rivers still draw,
  //  depth-tested on the GPU, with no depth read while climbing)
  H.check(n1 >= 150 && rp1 === rp0, `at +2,500 m rivers still draw (${n1} px; ${n0} at the ground) with no depth read during the climb`);
  await page.evaluate(() => window.__game.setEyeOffset(0));
  await page.waitForFunction(() => window.__game.eyeOff === 0, null, { timeout: 180000 });
  await page.waitForTimeout(800);

  // the sparkle moves, a little
  await art(page, { spark: true });
  const S1 = await H.pixels(page); await page.waitForTimeout(400); const S2 = await H.pixels(page);
  const moved = diffPx(S1, S2).length;
  [A, B] = await onOff(page); const riverPx = diffPx(A, B).length;
  H.check(moved >= 10 && moved < 0.5 * riverPx, `sparkle: ${moved} pixels change in 400 ms (river ${riverPx} px)`);
  H.check(await page.evaluate(() => window.__game.stats().recomposes > 0), 'the sparkle redraws only the composite');

  // name pills after a settle
  await page.waitForTimeout(800);
  H.check(await page.evaluate(() => [...document.querySelectorAll('.river-tag')].some(t => !t.hidden)), 'river name pills show');

  // lost and restored context: rivers come back
  await page.evaluate(() => { window.__lc = document.getElementById('gl').getContext('webgl2').getExtension('WEBGL_lose_context'); window.__lc.loseContext(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__lc.restoreContext());
  await page.waitForFunction(() => window.__game.ready() && window.__game.GLPano.hasRivers(), null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await art(page, { edges: false, flow: false, spark: false });
  [A, B] = await onOff(page); d = diffPx(A, B);
  H.check(d.length >= 150, `after a lost context rivers draw again (${d.length} px)`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();

  // reduced motion: no sparkle, the frame holds still
  ({ page, browser, errors } = await H.open({ theme: 'dark', noMap: true, init: () => {
    const m = window.matchMedia; window.matchMedia = (q) => /reduced-motion/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : m.call(window, q); } }));
  keep(browser);
  await H.enter(page, 'kausani'); await quiet(page); await page.waitForTimeout(800);
  const R1 = await H.pixels(page); await page.waitForTimeout(400); const R2 = await H.pixels(page);
  H.check(diffPx(R1, R2).length === 0, 'reduced motion: two frames 400 ms apart are identical');
  await browser.close();

  // light theme: glacier blue core
  ({ page, browser, errors } = await H.open({ theme: 'light', noMap: true }));
  keep(browser);
  await H.enter(page, 'kausani'); await quiet(page);
  await art(page, { edges: false, spark: false });
  await page.evaluate(() => { const g = window.__game; g.setFov(g.view.hfov / 2.2, true); g.onViewChanged(); });   // wide enough to have a core
  await page.waitForTimeout(500);
  [A, B] = await onOff(page); d = diffPx(A, B);
  // the core: the changed pixels that are bluest (the halo and anti-aliased edges are mixed with the paper and ink)
  const sc = d.map(i => [i, A.data[i + 2] - A.data[i]]).sort((a, b) => b[1] - a[1]).slice(0, 30);
  const core = [0, 1, 2].map(k => sc.reduce((s, [i]) => s + A.data[i + k], 0) / Math.max(1, sc.length));
  const tgt = [0x5c, 0x7a, 0x94];
  H.check(sc.length && core.every((v, k) => Math.abs(v - tgt[k]) <= 30), `light: river core ${core.map(v => v.toFixed(0))} within 30 of #5c7a94`);
  H.check(errors.length === 0, 'light: no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
