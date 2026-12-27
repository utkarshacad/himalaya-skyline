// The panorama test for a phone (perf/pano.js, ?panotest): there only with the switch, starts on a tap, and its report puts the
// average of the rounds of each engine side by side, a failed round left out but told.
const H = require('./harness');

H.run('pano-phone-test: the sheet, the report', async (keep) => {
  const a = await H.open({ theme: 'light', noMap: true, query: '?nointro' }); keep(a.browser);
  H.check(await a.page.evaluate(() => typeof window.PanoTest === 'undefined'), 'nothing of it without ?panotest');
  const { page, errors } = await H.open({ theme: 'light', noMap: true, browser: a.browser, query: '?panotest&nointro&pano=2' });
  await page.waitForSelector('#pt button[data-b=start]', { timeout: 60000 });
  H.check(true, 'a sheet with a start button');
  await page.evaluate(() => {
    const f = (late, worst) => ({ frames: 100, median: 16.7, p95: 17, worst, late, over50: 0, when: late ? ['412:' + worst] : [] });
    const round = (kind, pic, late) => ({ kind, step: { 'dive in tapped': 1000, 'first picture': pic, landed: pic + 6000 }, upload: 10, held: 'build', dive: f(late, 40), landing: f(0, 17), slow: f(0, 17), stop: f(0, 17), fast: f(0, 17), zoom: f(late, 60), fly: f(0, 17) });
    sessionStorage.setItem('hs-panotest', JSON.stringify({ t: 1, at: 5, res: [round('warm', 9000, 50), round('new', 2000, 2), round('today', 3000, 8), round('today', 3200, 10), { kind: 'new', step: {}, failed: 'made up' }, { ...round('new', 90000, 90), hidden: true }] }));
  });
  await page.reload(); await page.waitForSelector('#pt textarea', { timeout: 60000 });
  const r = await page.evaluate(() => ({ text: PanoTest.text, rows: [...document.querySelectorAll('#pt tr')].map((x) => [...x.children].map((c) => c.textContent)), share: !!document.querySelector('#pt [data-b=share]') }));
  const pic = r.rows.find((x) => /picture ready/.test(x[0])), zoom = r.rows.find((x) => /Zoom: late/.test(x[0]));
  H.check(pic[1] === '3.1 s' && pic[2] === '2.0 s' && zoom[1] === '9 %' && zoom[2] === '2 %', `side by side, without the warm-up round: ${pic.join(' | ')}, ${zoom.join(' | ')}`);
  H.check(r.share && /FAILED: made up/.test(r.text) && /late at 412:/.test(r.text) && /Place tapped to picture ready: 3100 \| 2000 ms/.test(r.text), 'the text to share holds the numbers and tells of the failed round; a round with the page hidden is not counted');
  H.check(!errors.length, 'no console errors');
});
