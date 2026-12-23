// The phone performance kit (?perf, perf/perf.js): it loads only behind the flag, watches both engines
// from outside, and a scripted run produces a scored report. Frame times in headless runs are meaningless
// (software GL), so this checks the plumbing, not the numbers.
const H = require('./harness');

H.run('perf-kit: off by default, scripted run on Terra and MapLibre', async (keep) => {
  // 1. without the flag nothing loads
  let o = await H.open({ theme: 'light' }); keep(o.browser);
  await H.hold(o.page, 1500, 'proves nothing loads');
  H.check(await o.page.evaluate(() => !window.HSPerf && !document.getElementById('hsperf')), 'no perf kit without ?perf');
  await o.page.close();

  for (const engine of ['terra', 'maplibre']) {
    const q = '?perf&nointro' + (engine === 'terra' ? '&engine=terra' : '');
    const { page, errors } = await H.open({ theme: 'light', browser: o.browser, query: q });
    await page.waitForFunction(() => window.HSPerf && document.getElementById('hsperf'), null, { timeout: 60000 });
    await page.waitForFunction(() => window.HSPerf.state.firstMapDraw != null, null, { timeout: 60000 });
    await page.waitForFunction(() => /fps/.test(document.querySelector('#hsperf .live').textContent), null, { timeout: 60000 });
    const live = await page.evaluate(() => document.querySelector('#hsperf .live').textContent);
    H.check(/fps/.test(live) && /GPU/.test(live), `${engine}: live readout shows (${live.trim().slice(0, 80)})`);
    // the game's own .pill style (pale text, 30 px tall) must not leak in: round 5 the Free play button was invisible on the phone
    const ink = await page.evaluate(() => ['.live', 'button[data-a=free]'].map(q => getComputedStyle(document.querySelector('#hsperf ' + q)).color));
    H.check(ink.every(c => { const v = c.match(/\d+/g).map(Number); return v[0] + v[1] + v[2] < 300; }), `${engine}: readout and Free play are dark ink (${ink})`);
    await page.evaluate(() => { window.HSPerf.scripted(); });
    await page.waitForFunction(() => !!window.HSPerf.last, null, { timeout: 300000, polling: 1000 });
    const r = await page.evaluate(() => { const l = window.HSPerf.last; return { engine: l.engine, verdict: l.verdict, rows: l.rows, segs: l.segs.map(s => [s.name, s.frames, s.maxDraws, s.tiles, s.settle]), card: getComputedStyle(document.getElementById('hsperf-card')).display, gpu: window.HSPerf.gpuPeakMB(), draws: window.HSPerf.state.mapDraws }; });
    console.log('   ', engine, r.verdict, r.segs.map(s => s.join('/')).join(' | '));
    H.check(r.engine.toLowerCase() === engine, `${engine}: engine detected as ${r.engine}`);
    // each step must record frames; how many depends on the machine (a CI runner drew only 3 in "Back to overview")
    H.check(r.segs.length === (engine === 'terra' ? 9 : 7) && r.segs.filter(s => s[0] !== 'Detail fills in').every(s => s[1] > 0), `${engine}: every step recorded frames`);
    H.check(r.draws > 0 && r.segs.some(s => s[2] > 0), `${engine}: map draw calls counted (${r.draws})`);
    H.check(r.gpu > 1, `${engine}: GPU memory estimated (${r.gpu.toFixed(0)} MB peak)`);
    H.check(r.rows.length === 11 && r.rows.every(x => ['great', 'pass', 'fail', 'na'].includes(x[3])), `${engine}: 11 scored rows`);
    H.check(r.rows.find(x => /Tile requests/.test(x[0]))[1] > 0, `${engine}: tile requests counted`);
    H.check(r.card === 'flex', `${engine}: report card opens`);
    await H.shot(page, 'perf-kit-' + engine);
    H.check(errors.length === 0, `${engine}: no console errors` + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    await page.close();
  }
  return o.browser;
});
