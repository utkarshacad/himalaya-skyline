// Terra M2 big-peak labels (§13.6): the tier-1 giants (the 8000ers + Nanda Devi / Kamet / Namcha Barwa /
// Rakaposhi, from peaks.json) get slanted serif tags that fade in within ~80 km, snapped to the highest terrain
// nearby. NO SPOILERS: a peak that is a quiz answer stays unlabelled until the player names it, so flying to
// Everest shows its neighbours (Lhotse/Makalu/Cho Oyu) but hides "Everest" until it has been named.
const H = require('./harness');

H.run('terra: big-peak labels fade in near the giants and never spoil the quiz', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });
  // the tier-1 set streams in from peaks.json
  const n = await page.waitForFunction(() => window.__terra._bigPeaks && window.__terra._bigPeaks.length >= 15, null, { timeout: 15000 }).then(() => page.evaluate(() => window.__terra._bigPeaks.length)).catch(() => 0);
  H.check(n >= 15, `tier-1 giants loaded from peaks.json (${n})`);
  H.check(await page.evaluate(() => window.__terra._bigPeaks.some(p => p.name === 'Everest')), 'the set includes the eight-thousanders (Everest)');

  const draw = () => page.evaluate(() => { const t = window.__terra; t._needDraw = true; t._mat = null; t._draw(); t._drawOverlay(); return t._labelNames.slice(); });

  // fly to the Everest cluster, fresh save: Everest is a quiz answer -> hidden; its non-answer neighbours show
  await page.evaluate(() => { try { for (const k in SAVE.solved) delete SAVE.solved[k]; } catch (e) {} window.__terra.jumpTo({ center: [86.925, 27.98], zoom: 8.5, pitch: 35, bearing: 0 }); });
  const near = await draw();
  H.check(!near.includes('Everest'), `Everest stays hidden before it is named (spoiler guard) — drew [${near.join(', ')}]`);
  H.check(near.includes('Lhotse') || near.includes('Makalu') || near.includes('Cho Oyu'), `non-answer neighbours are labelled (${near.join(', ')})`);

  // name Everest at any viewpoint -> its label is allowed to appear
  const afterSolve = await page.evaluate(() => { SAVE.solved.kalapatthar = { Everest: 1 }; const t = window.__terra; t._needDraw = true; t._mat = null; t._draw(); t._drawOverlay(); return t._labelNames.slice(); });
  H.check(afterSolve.includes('Everest'), `Everest is labelled once named (${afterSolve.join(', ')})`);

  // Nanga Parbat is a quiz answer too and not yet named: hidden even when we fly to it
  await page.evaluate(() => window.__terra.jumpTo({ center: [74.589, 35.2375], zoom: 9, pitch: 35, bearing: 0 }));
  const atNanga = await draw();
  H.check(!atNanga.includes('Nanga Parbat'), `Nanga Parbat hidden before naming (${atNanga.join(', ')})`);

  // far from every giant: nothing labels
  await page.evaluate(() => window.__terra.jumpTo({ center: [84.0, 32.2], zoom: 7, pitch: 20, bearing: 0 }));
  const far = await draw();
  H.check(far.length === 0, `no labels far from the range (${far.join(', ')})`);

  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
