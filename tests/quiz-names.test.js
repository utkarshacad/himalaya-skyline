// Quiz hides every peak name, solved ones too (Dec 2026: names of named peaks kept showing in Quiz).
// Solved peaks show a copper tick marker instead (owner's pick); All shows the names again. Also: the Contours setting draws
// the GPU contours in the dark theme (it did nothing in v3).
const H = require('./harness');
H.run('quiz-names: Quiz blanks names, Contours toggle works', async (keep) => {
  const browser = await require('playwright').chromium.launch({ args: H.LAUNCH_ARGS });
  keep(browser);
  const { page, errors } = await H.open({ browser, theme: 'dark', noMap: true, viewport: { width: 1100, height: 560 },
    init: `try{localStorage.setItem('himalaya-skyline', JSON.stringify({score:20, solved:{pangarchulla:{Dunagiri:10, Changabang:10}}}));}catch(e){}` });
  await H.enter(page, 'pangarchulla');
  await page.evaluate(() => { const g = window.__game, p = g.CUR.peaks.find(q => q.name === 'Dunagiri'); g.view.heading = p.az + .12; g.onViewChanged(); });
  await page.waitForTimeout(1000);
  const tags = () => page.evaluate(() => [...document.querySelectorAll('.pk')].filter(e => !e.hidden).map(e => ({ t: e.textContent })));
  let t = await tags();
  H.check(t.length === 0, `quiz: no name tags shown (${JSON.stringify(t.map(x => x.t))})`);
  const done = await page.evaluate(() => [...document.querySelectorAll('.q.done')].filter(e => !e.hidden).length);
  H.check(done >= 2, `quiz: ${done} tick markers for named peaks`);
  await page.evaluate(() => document.querySelector('#seg-labels button[data-v=all]').click()); await page.waitForTimeout(600);
  t = await tags();
  H.check(t.some(x => x.t.includes('Dunagiri')) && t.length >= 2, 'all: names shown again');

  const lum = async () => { const { PNG } = require('pngjs'); const png = PNG.sync.read(await page.screenshot({ clip: { x: 0, y: 300, width: 1100, height: 200 } })); return png.data; };
  const a = await lum();
  await page.evaluate(() => document.querySelector('#seg-contours button[data-v=on]').click()); await page.waitForTimeout(800);
  const b = await lum();
  let diff = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 6) diff++;
  H.check(diff > 500, `contours on changes the terrain (${diff} px)`);
  H.check(errors.length === 0, 'no console errors');
  return browser;
});
