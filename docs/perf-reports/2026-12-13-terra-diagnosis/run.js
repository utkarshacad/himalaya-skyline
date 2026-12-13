// node run.js <cpuThrottle> <name> <scripted|boot> [netKbps] [reps]   (needs tests/ deps; serves the repo checkout it sits in)
// usage: node run.js <cpuThrottle> <outName> <mode: scripted|boot> [netKbps]
const fs = require('fs');
const H = require(require('path').resolve(__dirname, '../../../tests/harness.js'));
const { chromium } = require(require('path').resolve(__dirname, '../../../tests/node_modules/playwright'));
const [thr = '1', name = 'run', mode = 'scripted', kbps = '0', reps = '1'] = process.argv.slice(2);
(async () => {
  const base = await H.serve();
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS });
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const results = [];
  for (let rep = 0; rep < +reps; rep++) {
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const cdp = await ctx.newCDPSession(page);
  if (+thr > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +thr });
  if (+kbps > 0) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: +kbps * 1024 / 8, uploadThroughput: 750 * 1024 / 8 }); }
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript({ path: require('path').join(__dirname, 'instrument.js') });
  await page.addInitScript(() => { try { localStorage.setItem('himalaya-skyline-prefs', JSON.stringify({ theme: 'light', keepTheme: true })); } catch (e) {} });
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
  const tNav = Date.now();
  await page.goto(base + 'index.html?engine=terra&perf&nointro');
  await page.waitForFunction(() => window.__P && window.__P.marks['CPU heights ready'] != null, null, { timeout: 180000, polling: 200 });
  await page.waitForTimeout(1500);
  let report = null;
  if (mode === 'scripted') {
    await page.evaluate(() => { window.__P.slow = []; window.__P.calls = {}; window.__P.runStart = performance.now(); window.HSPerf.scripted(); });
    await page.waitForFunction(() => !!window.HSPerf.last, null, { timeout: 900000, polling: 1000 });
    report = await page.evaluate(() => ({ text: window.HSPerf.report ? null : null, rows: window.HSPerf.last.rows, segs: window.HSPerf.last.segs.map(s => ({ name: s.name, t0: s.t0, fps: s.fps, median: s.median, p95: s.p95, worst: s.worst, tiles: s.tiles })) }));
  }
  const prof = (await cdp.send('Profiler.stop')).profile;
  const P = await page.evaluate(() => { const P = window.__P; const m = window.__terra; return { bySeg: P.bySeg, marks: P.marks, calls: P.calls, slow: P.slow, long: P.long, runStart: P.runStart, perf: { firstMapDraw: window.HSPerf && window.HSPerf.state.firstMapDraw, nav: performance.getEntriesByType('navigation')[0] && performance.getEntriesByType('navigation')[0].toJSON() }, mem: m && m.tiles ? m.tiles.mem.size : null, gw: m && [m._gw, m._gh, m._dg], canvas: m && [m.canvas.width, m.canvas.height], segT: window.HSPerf.last ? window.HSPerf.last.segs.map(s => s.name) : null }; });
  fs.writeFileSync(`${__dirname}/out-${name}-${rep}.json`, JSON.stringify({ thr, mode, P, report, errors }, null, 1));
  fs.writeFileSync(`${__dirname}/out-${name}-${rep}.cpuprofile`, JSON.stringify(prof));
  console.log('done', name, rep, 'errors', errors.slice(0, 3));
  await page.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
