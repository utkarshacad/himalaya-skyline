// Trek fly-through data for Annapurna Base Camp (assets/treks/annapurna-base-camp): same checks as
// trek-data.test.js, for the classic seven-day route. Data only: no engine code is involved.
// Rebuild with `python3 tools/trek/build.py annapurna-base-camp`.
const fs = require('fs');
const path = require('path');
const H = require('./harness');
const ADIR = path.join(__dirname, '..', 'assets', 'treks', 'annapurna-base-camp');
const abc = JSON.parse(fs.readFileSync(path.join(ADIR, 'trek.json'), 'utf8'));
const aroute = JSON.parse(fs.readFileSync(path.join(ADIR, 'route.geojson'), 'utf8'));

H.run('trek data: annapurna-base-camp', async (keep) => {
  // classic plan: Chhomrong > Bamboo > Deurali > ABC > Bamboo > Jhinu > out
  H.check(abc.days.length === 7, '7 days');
  H.check(abc.days.map((d) => d.sleep).join() === 'chhomrong,bamboo,deurali,abc,bamboo,jhinu,', 'sleeping places follow the classic plan');
  const wp = Object.fromEntries(abc.waypoints.map((w) => [w.id, w]));
  for (const [id, m] of [['chhomrong', 2170], ['bamboo', 2310], ['deurali', 3230], ['mbc', 3700], ['abc', 4130]])
    H.check(wp[id] && wp[id].ele === m, `${id} at ${m} m`);
  for (const w of abc.waypoints) H.check(Math.abs(w.dem_m - w.ele) < 120, `${w.id}: terrain ${w.dem_m} m vs ${w.ele} m`);

  // every leg is an OSM trail (no traced legs), joined within each day, heights in range
  H.check(aroute.features.length === abc.days.reduce((n, d) => n + d.legs.length, 0), 'one route feature per leg');
  H.check(aroute.features.every((f) => f.properties.source === 'osm' && f.properties.osm.length > 0), 'every leg follows named OSM ways');
  let joined = true;
  for (const d of abc.days) {
    const f = aroute.features.filter((x) => x.properties.day === d.day);
    for (let i = 1; i < f.length; i++) {
      const a = f[i - 1].geometry.coordinates.at(-1), b = f[i].geometry.coordinates[0];
      if (Math.abs(a[0] - b[0]) > 1e-4 || Math.abs(a[1] - b[1]) > 1e-4) joined = false;
    }
  }
  H.check(joined, 'legs join up within each day');
  H.check(aroute.features.every((f) => f.geometry.coordinates.every((c) => c.length === 3 && c[2] > 1200 && c[2] < 4300)), 'every point has a height in range');
  H.check(Math.abs(abc.totals.high_point_m - 4130) < 120, `high point ${abc.totals.high_point_m} m near ABC's 4,130 m`);
  // heights come from Copernicus GLO-30: Terrarium had a false ~450 m hill near Bagar that made Day 4 read +1,581 m
  H.check(abc.heights === 'copernicus' && abc.days[3].ascent_m < 1250, `Day 4 climbs ${abc.days[3].ascent_m} m (real ~900 m, no false hill)`);
  H.check(abc.totals.walk_km > 50 && abc.totals.walk_km < 80, `walk ${abc.totals.walk_km} km`);

  // acclimatisation: Deurali and ABC are each about +900 m above 3,000 m: caution, not danger
  const acc = (n) => abc.days[n - 1].acclimatisation;
  H.check(acc(1).level === 'fine' && acc(2).level === 'fine', 'Chhomrong and Bamboo nights are fine');
  H.check(acc(3).level === 'caution' && acc(4).level === 'caution', 'Deurali and ABC nights are caution');
  H.check(acc(7) == null, 'last day has no night on the trail');

  // holds: ABC sits inside the ring; every hold faces a peak in view
  const holds = abc.days.flatMap((d) => d.holds);
  const at = holds.find((h) => h.at === 'abc');
  for (const id of ['annapurna', 'hiunchuli', 'gangapurna', 'machapuchare']) H.check(at.peaks.some((v) => v.id === id), `ABC sees ${id}`);
  H.check(at.kind === 'summit', 'ABC gets the long panning stop');
  H.check(holds.every((h) => h.skyline.length === 360), 'every hold has a 360-step skyline');
  H.check(holds.every((h) => h.look_at === null || h.peaks.some((v) => v.id === h.look_at)), 'each hold looks at a peak that is in view (or at nothing)');
  H.check(abc.film.focus === 'abc' && wp[abc.film.end.home], 'film focus and closing shot point at real waypoints');

  H.check(/OpenStreetMap/.test(abc.attribution) && /ODbL/.test(abc.attribution) && /OpenStreetMap/.test(aroute.attribution), 'OSM / ODbL credit present');
  H.check(/not medical advice/.test(abc.disclaimer), 'altitude disclaimer present');
  H.check(fs.existsSync(path.join(ADIR, 'ATTRIBUTION.md')), 'ATTRIBUTION.md present');

  const { chromium } = require('playwright');
  const base = await H.serve();
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/favicon/.test((m.location() || {}).url || '') && errors.push(m.text()));   // the test server has no favicon
  await page.goto(base + 'assets/treks/annapurna-base-camp/preview.html');
  await page.waitForFunction(() => document.querySelectorAll('#route path.leg').length > 0, null, { timeout: 60000 }).catch(() => {});
  H.check(errors.length === 0, 'preview opens without errors' + (errors.length ? ': ' + errors[0] : ''));
  H.check(/ANNAPURNA BASE CAMP/.test(await page.textContent('h1')), 'preview is titled for this trek, not Pangarchulla');
  H.check(await page.evaluate(() => document.querySelectorAll('#route path.leg').length) === aroute.features.length, 'preview draws every leg');

  const fly = await browser.newPage({ viewport: { width: 1100, height: 680 } });
  const ferr = []; fly.on('pageerror', (e) => ferr.push(e.message)); fly.on('console', (m) => m.type() === 'error' && ferr.push(m.text()));
  await fly.addInitScript(H.DRAW_SWITCH);
  await fly.goto(base + 'assets/treks/annapurna-base-camp/flythrough.html?capture&still');
  await fly.waitForFunction(() => window.__fly && window.__fly.ready, { timeout: 90000 });
  H.check(/Annapurna Base Camp/.test(await fly.title()), 'fly-through page is titled for this trek');
  H.check(/Copernicus/.test(await fly.textContent('#note')), 'fly-through credits the Copernicus heights');
  await fly.evaluate(() => { const s = __fly.tl.find((s) => s.type === 'hold' && s.h.at === 'abc'); __fly.seek(s.t0 + 1, true); for (let i = 0; i < 30; i++) { window.__draw = i === 29; __fly.tick(0.1); } });   // 3 s for the names to come up; only the last frame is drawn
  H.check(ferr.length === 0, 'fly-through renders without errors' + (ferr.length ? ': ' + ferr[0] : ''));
  const shown = await fly.evaluate(() => [...document.querySelectorAll('.pk.on span')].map((e) => e.textContent));
  H.check(shown.length >= 2, `ABC stop names peaks (${shown.join(', ')})`);
  // the camera stands above the ground at every stop (a camp on a steep slope used to put it inside the hill)
  await H.drawing(fly, false);
  const under = await fly.evaluate(() => __fly.tl.filter((s) => s.type === 'hold').map((s) => { __fly.seek(s.t0 + s.dur / 2, true); __fly.tick(1 / 30);
    const c = __fly.cam(); return c.eye[1] - __fly.groundW(c.eye) < 20 ? s.h.at : null; }).filter(Boolean));
  H.check(under.length === 0, 'camera is above the ground at every stop' + (under.length ? ': ' + under.join(', ') : ''));
  const total = await fly.evaluate(() => __fly.tAll);
  H.check(total >= 60 && total <= 100, `film runs ${Math.round(total)} s`);
  fs.mkdirSync(H.OUT, { recursive: true });
  await H.drawing(fly, true); await fly.evaluate(() => __fly.tick(1 / 30));
  await fly.screenshot({ path: path.join(H.OUT, 'trek-abc-flythrough.png') });
  return browser;
});
