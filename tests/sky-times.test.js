// Sun and moon times over the real ridge (owner, 27 Dec 2026: use MeeusJs). The sun is checked against a second, independent
// formula, the ridge against made-up ones, and the card is opened the way a visitor does.
const H = require('./harness');
const RAD = Math.PI / 180;
// NOAA's short formula for the sun, within about a tenth of a degree -> sunrise and sunset over a flat horizon, ms
function flatDay(date, lat, lon) {
  const noon0 = Date.parse(date + 'T12:00:00Z') - lon / 15 * 3600e3, T = (noon0 / 86400e3 + 2440587.5 - 2451545) / 36525;
  const L = 280.46646 + 36000.76983 * T, M = (357.52911 + 35999.05029 * T) * RAD, C = 1.914602 * Math.sin(M) + 0.019993 * Math.sin(2 * M), lam = (L + C - 0.00569) * RAD;
  const eps = 23.4393 * RAD, dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) / RAD;
  let eot = (L - 0.0057 - ra) % 360; if (eot > 180) eot -= 360; if (eot < -180) eot += 360;
  const noon = noon0 - eot * 4 * 60e3, h = Math.acos((Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(dec)) / (Math.cos(lat * RAD) * Math.cos(dec))) / RAD;
  return [noon - h / 15 * 3600e3, noon + h / 15 * 3600e3];
}
H.run('sky-times: the sun and the moon over the ridge', async (keep) => {
  await H.serve();
  const browser = await require('playwright').chromium.launch({ args: H.LAUNCH_ARGS });
  keep(browser);
  const { page, errors } = await H.open({ browser, theme: 'light', noMap: true, viewport: { width: 393, height: 760 } });
  await H.enter(page, 'kalapatthar'); await H.panoDrawn(page);
  H.check(await page.evaluate(() => typeof window.A === 'undefined'), 'nothing is loaded before the tap');
  const flat = (date, id, wall) => page.evaluate(async ([date, id, wall]) => {
    const A = await SkyTimes.lib(), d = VIEWPOINTS.find((v) => v.id === id), land = new Float32Array(720).fill(0);
    if (wall) for (let i = 0; i < 360; i++) land[i] = 0.35;      // 20 degrees of mountain, all along the east
    return SkyTimes.times(A, date, d, d.lat, d.lon, 0, land);
  }, [date, id, wall]);
  for (const [id, lat, lon] of [['kalapatthar', 27.9957, 86.8285], ['gulmarg', 34.0105, 74.336]]) for (const date of ['2026-12-27', '2026-06-21']) {
    const { sun } = await flat(date, id), [rise, set] = flatDay(date, lat, lon), off = [sun[0][0] - rise, sun[0][1] - set].map((v) => v / 60e3);
    H.check(sun.length === 1 && off.every((m) => Math.abs(m) <= 4), `${id} ${date}: sunrise and sunset agree with the second formula (${off.map((m) => m.toFixed(1))} min)`);
  }
  const open = await flat('2026-12-27', 'kalapatthar'), walled = await flat('2026-12-27', 'kalapatthar', true), late = (walled.sun[0][0] - open.sun[0][0]) / 60e3;
  H.check(late > 80 && late < 150 && walled.sun[0][1] === open.sun[0][1], `a wall in the east holds the sun back ${late.toFixed(0)} minutes, and leaves the evening alone`);
  // known moons: full on 24 December 2026, new on 9 December 2026
  const full = (await flat('2026-12-23', 'kalapatthar')).phase, dark = (await flat('2026-12-08', 'kalapatthar')).phase;
  H.check(full.lit > 0.98 && dark.lit < 0.03, `full and new moon on the right nights (${full.lit.toFixed(3)}, ${dark.lit.toFixed(3)})`);
  await page.click('#vpbar'); await page.waitForFunction(() => /^Sun /.test(document.getElementById('info-meta').textContent));
  const card = () => page.evaluate(() => [document.getElementById('info-nm').textContent, document.getElementById('info-meta').textContent, document.getElementById('info-txt').textContent]);
  const pick = async (day) => {
    const was = (await card())[1]; await page.fill('#info .day', day);
    await page.waitForFunction((w) => document.getElementById('info-meta').textContent !== w, was); return card();
  };
  const june = await pick('2026-06-21'), dec = await pick('2026-12-27'); console.log('       ' + JSON.stringify({ june, dec }));
  H.check(/Kala Patthar/.test(dec[0]) && /AM to .*PM/.test(dec[1]) && /moon/.test(dec[2]) && dec[1] !== june[1], 'the card tells the sun and the moon, and follows the day picked');
  // the moon can be up at noon on both days and gone in between: the card must tell the gap
  const gap = await page.evaluate(async () => {
    const A = await SkyTimes.lib(), d = VIEWPOINTS.find((v) => v.id === 'kalapatthar'), t = SkyTimes.times(A, '2026-12-04', d, d.lat, d.lon, 0, new Float32Array(720));
    return { n: t.moon.length, txt: SkyTimes.words(t).txt };
  });
  H.check(gap.n === 2 && /until 1:\d\d PM, then from 3:\d\d AM/.test(gap.txt), `both stretches of the moon are told (${gap.txt})`);
  // "Where you stand" follows the phone's clock, not India's
  const here = await page.evaluate(async () => {
    const A = await SkyTimes.lib(), t = SkyTimes.times(A, '2026-12-27', { here: true }, 27.99, 86.83, 0, new Float32Array(720)); return { zone: t.zone === undefined, start: t.night[0], want: new Date(2026, 11, 27, 12).getTime() };
  });
  H.check(here.zone && here.start === here.want, 'where you stand uses the phone\'s own time');
  // the date field stays the same field while the day changes, and a late answer never comes back over a closed card
  const kept = await page.evaluate(async () => {
    const f = document.querySelector('#info .day'); f.focus(); f.value = '2026-03-01'; f.dispatchEvent(new Event('change'));
    await new Promise((r) => setTimeout(r, 0)); const same = document.querySelector('#info .day') === f && document.activeElement === f;
    const late = SkyTimes.open('2026-05-05'); setInfo({ nm: 'Another card' }, true); await late;
    return { same, nm: document.getElementById('info-nm').textContent, meta: document.getElementById('info-meta').textContent };
  });
  H.check(kept.same, 'the date field keeps its place while the day changes'); H.check(kept.nm === 'Another card' && kept.meta === '', 'a late answer leaves a newer card alone');
  await page.evaluate(() => SkyTimes.open('2026-12-27'));
  await H.shot(page, 'sky-times'); H.check(errors.length === 0, 'no console errors');
  return browser;
});
