// Quiz hides every peak name, solved ones too (Dec 2026: names of named peaks kept showing in Quiz).
// Solved peaks show letter blanks, one dash per letter (owner's pick); All shows the names again. Also: the Contours setting draws
// the GPU contours in the dark theme (it did nothing in v3).
const H = require('./harness');
H.run('quiz-names: Quiz blanks names, Contours toggle works', async (keep) => {
  const browser = await require('playwright').chromium.launch({ args: H.LAUNCH_ARGS });
  keep(browser);
  const { page, errors } = await H.open({ browser, theme: 'dark', noMap: true, viewport: { width: 1100, height: 560 },
    init: `try{localStorage.setItem('himalaya-skyline', JSON.stringify({score:20, solved:{pangarchulla:{Dunagiri:10, Changabang:10}}}));}catch(e){}` });
  await H.enter(page, 'pangarchulla');
  // owner, 13 Dec: names show by default; the corner Quiz button starts the quiz
  H.check(await page.evaluate(() => PREFS.labels === 'all' && !document.getElementById('quiz-btn').classList.contains('on')), 'names shown by default (All), quiz button off');
  // owner, 19 Dec: the "Peaks named" count shows only during the quiz
  H.check(!(await page.evaluate((() => getComputedStyle(document.getElementById('pl-progress').parentElement).display !== 'none'))), 'outside the quiz there is no "Peaks named" count');
  await page.evaluate(() => document.getElementById('quiz-btn').click());
  H.check(await page.evaluate(() => PREFS.labels === 'quiz' && document.getElementById('quiz-btn').classList.contains('on')), 'quiz button starts the quiz');
  H.check(await page.evaluate((() => getComputedStyle(document.getElementById('pl-progress').parentElement).display !== 'none')), 'the quiz shows the "Peaks named" count');
  await page.evaluate(() => { const g = window.__game, p = g.CUR.peaks.find(q => q.name === 'Dunagiri'); g.view.heading = p.az + .12; g.onViewChanged(); });
  await page.waitForTimeout(1000);
  const tags = () => page.evaluate(() => [...document.querySelectorAll('.pk')].filter(e => !e.hidden).map(e => ({ t: e.textContent })));
  let t = await tags();
  H.check(t.length >= 2 && t.every(x => !/[A-Za-z0-9]/.test(x.t)), `quiz: no names shown (${JSON.stringify(t.map(x => x.t))})`);
  const dashes = await page.evaluate(() => [...document.querySelectorAll('.pk.blank')].filter(e => !e.hidden).map(e => e.querySelectorAll('.lb i').length));
  H.check(dashes.includes(8) && dashes.includes(10), `quiz: one dash per letter (${dashes})`);
  H.check(await page.evaluate(() => !document.getElementById('seg-labels')), 'no Names switch in the settings (the ? button does it)');
  await page.evaluate(() => document.getElementById('quiz-btn').click()); await page.waitForTimeout(600);
  t = await tags();
  H.check(t.some(x => x.t.includes('Dunagiri')) && t.length >= 2, '? again: names shown again');

  const lum = async () => { const { PNG } = require('pngjs'); const png = PNG.sync.read(await page.screenshot({ clip: { x: 0, y: 300, width: 1100, height: 200 } })); return png.data; };
  const a = await lum();
  await page.evaluate(() => document.querySelector('#seg-contours button[data-v=on]').click()); await page.waitForTimeout(800);
  const b = await lum();
  let diff = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 6) diff++;
  H.check(diff > 500, `contours on changes the terrain (${diff} px)`);
  // light theme (Ink & Mist) too: it had no contour values, so the switch did nothing there (owner, round 5)
  const L = await H.open({ browser, theme: 'light', noMap: true, viewport: { width: 1100, height: 560 } });
  await H.enter(L.page, 'pangarchulla'); await L.page.waitForTimeout(1000);
  const lum2 = async () => { const { PNG } = require('pngjs'); return PNG.sync.read(await L.page.screenshot({ clip: { x: 0, y: 300, width: 1100, height: 200 } })).data; };
  await L.page.evaluate(() => document.querySelector('#seg-contours button[data-v=off]').click()); await L.page.waitForTimeout(1000);
  const c = await lum2();
  await L.page.evaluate(() => document.querySelector('#seg-contours button[data-v=on]').click()); await L.page.waitForTimeout(1500);
  const d = await lum2(); await L.page.screenshot({ path: '/tmp/lon.png' });
  let diff2 = 0; for (let i = 0; i < c.length; i += 4) if (Math.abs(c[i] - d[i]) > 6) diff2++;
  H.check(diff2 > 500, `light: contours on changes the terrain (${diff2} px)`);
  H.check(L.errors.length === 0, 'light: no console errors');
  H.check(errors.length === 0, 'no console errors ' + errors.join(' | ').slice(0, 300));
  return browser;
});
