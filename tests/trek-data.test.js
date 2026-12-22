// Trek fly-through data (assets/treks/pangarchulla): the route, chapters and profile hang together,
// match the trek plan, carry their credits, and the review page opens without errors.
// Data only: no engine code is involved. Rebuild with `python3 tools/trek/build.py pangarchulla`.
const fs = require('fs');
const path = require('path');
const H = require('./harness');

const DIR = path.join(__dirname, '..', 'assets', 'treks', 'pangarchulla');
const trek = JSON.parse(fs.readFileSync(path.join(DIR, 'trek.json'), 'utf8'));
const route = JSON.parse(fs.readFileSync(path.join(DIR, 'route.geojson'), 'utf8'));

H.run('trek data: pangarchulla', async (keep) => {
  // plan: Joshimath > Guling > three nights at Khulara > Joshimath
  H.check(trek.days.length === 6, '6 days');
  H.check(trek.days.map((d) => d.sleep).join() === 'joshimath,guling,khulara,khulara,khulara,joshimath', 'sleeping places follow the plan');
  const wp = Object.fromEntries(trek.waypoints.map((w) => [w.id, w]));
  for (const [id, m] of [['joshimath', 1890], ['guling', 2857], ['khulara', 3390], ['kuari-pass', 3814], ['pangarchulla', 4590]])
    H.check(wp[id] && wp[id].ele === m, `${id} at ${m} m`);
  // the terrain heights land near the published ones (30 m source data, so allow 120 m)
  for (const w of trek.waypoints) H.check(Math.abs(w.dem_m - w.ele) < 120, `${w.id}: terrain ${w.dem_m} m vs ${w.ele} m`);

  // route: one 3D line per leg, legs join end to start within each day
  H.check(route.features.length === trek.days.reduce((n, d) => n + d.legs.length, 0), 'one route feature per leg');
  let joined = true;
  for (const d of trek.days) {
    const f = route.features.filter((x) => x.properties.day === d.day);
    for (let i = 1; i < f.length; i++) {
      const a = f[i - 1].geometry.coordinates.at(-1), b = f[i].geometry.coordinates[0];
      if (Math.abs(a[0] - b[0]) > 1e-4 || Math.abs(a[1] - b[1]) > 1e-4) joined = false;
    }
  }
  H.check(joined, 'legs join up within each day');
  H.check(route.features.every((f) => f.geometry.coordinates.every((c) => c.length === 3 && c[2] > 1500 && c[2] < 4700)), 'every point has a height in range');
  H.check(route.features.every((f) => f.properties.source === 'terrain' || f.properties.osm.length > 0), 'every OSM leg names its OSM ways');
  H.check(route.features.filter((f) => f.properties.source === 'terrain').every((f) => f.properties.day === 5), 'only the summit climb is traced from terrain');

  // profile: walking distance only, increasing, summit near the top
  const p = trek.profile.points;
  H.check(p.every((q, i) => i === 0 || q[0] >= p[i - 1][0]), 'profile distance never goes back');
  H.check(Math.abs(trek.totals.high_point_m - 4590) < 120, `profile high point ${trek.totals.high_point_m} m near the 4,590 m summit`);

  // acclimatisation: Khulara (+533 m above 3,000 m) is a caution night saved by the two rest nights after it
  const acc = (n) => trek.days[n - 1].acclimatisation;
  H.check(acc(3).level === 'caution' && acc(3).rest_credit, 'night 3 (Khulara) is caution with rest-day credit');
  H.check(acc(4).level === 'fine' && acc(5).level === 'fine', 'nights 4 and 5 are rest nights');
  H.check(trek.days.every((d) => !d.acclimatisation || d.acclimatisation.token === 'alert.' + d.acclimatisation.level), 'alert colours are named by token');

  // holds: the summit sees the big names; every hold has a 360° skyline
  const summit = trek.days[4].holds[0];
  for (const id of ['nanda-devi', 'dronagiri', 'hathi-parbat', 'neelkanth']) H.check(summit.peaks.some((v) => v.id === id), `summit sees ${id}`);
  H.check(trek.days.flatMap((d) => d.holds).every((h) => h.skyline.length === 360), 'every hold has a 360-step skyline');
  H.check(trek.days.flatMap((d) => d.holds).every((h) => h.look_at === null || h.peaks.some((v) => v.id === h.look_at)), 'each hold looks at a peak that is in view (or at nothing)');

  // credits and safety text
  H.check(/OpenStreetMap/.test(trek.attribution) && /ODbL/.test(trek.attribution) && /OpenStreetMap/.test(route.attribution), 'OSM / ODbL credit present');
  H.check(/not medical advice/.test(trek.disclaimer), 'altitude disclaimer present');
  const film = trek.days.reduce((s, d) => s + d.film.seconds, 0) + trek.film.credits_seconds;
  H.check(film >= 60 && film <= 90, `film length ${film} s is within 60-90 s`);

  // review page
  const { chromium } = require('playwright');
  const base = await H.serve();
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/favicon/.test((m.location() || {}).url || '') && errors.push(m.text()));   // the test server has no favicon
  await page.goto(base + 'assets/treks/pangarchulla/preview.html');
  await page.waitForFunction(() => document.querySelectorAll('#route path.leg').length > 0, null, { timeout: 20000 }).catch(() => {});
  H.check(errors.length === 0, 'preview opens without errors' + (errors.length ? ': ' + errors[0] : ''));
  H.check(await page.evaluate(() => document.querySelectorAll('#route path.leg').length) === route.features.length, 'preview draws every leg');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  H.check(/Day 3/i.test(await page.textContent('#chapter')), 'arrow keys step through the chapters');
  fs.mkdirSync(H.OUT, { recursive: true });
  await page.screenshot({ path: path.join(H.OUT, 'trek-preview.png') });

  // 3D fly-through page: loads its two height grids, renders, and the summit stop names the big peaks
  const fly = await browser.newPage({ viewport: { width: 1100, height: 680 } });
  const ferr = []; fly.on('pageerror', (e) => ferr.push(e.message)); fly.on('console', (m) => m.type() === 'error' && ferr.push(m.text()));
  await fly.goto(base + 'assets/treks/pangarchulla/flythrough.html?capture&still');
  await fly.waitForFunction(() => window.__fly && window.__fly.ready, null, { timeout: 60000 });
  const tSummit = await fly.evaluate(() => { const s = __fly.tl.find((s) => s.type === 'hold' && s.h.at === 'pangarchulla'); __fly.seek(s.t0 + 4, true); __fly.tick(1 / 30); return s.t0; });
  H.check(ferr.length === 0, 'fly-through renders without errors' + (ferr.length ? ': ' + ferr[0] : ''));
  const shown = await fly.evaluate(() => [...document.querySelectorAll('.pk.on span')].map((e) => e.textContent));
  H.check(shown.includes('Nanda Devi') && shown.length >= 8, `summit stop names the peaks (${shown.length}: ${shown.slice(0, 4).join(', ')}...)`);
  const total = await fly.evaluate(() => __fly.tAll);
  H.check(tSummit > 0 && total >= 60 && total <= 100, `film runs ${Math.round(total)} s`);
  await fly.screenshot({ path: path.join(H.OUT, 'trek-flythrough-summit.png') });
  return browser;
});
