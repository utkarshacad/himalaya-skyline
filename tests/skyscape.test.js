// Skyscape: the altitude-driven sound for the dive (dormant in the game until Terra's continuous dive lands).
// Checks the mix at each height, renders real audio offline to prove each zone makes sound without clipping,
// and drives the listening page (prototypes/altitude-sound.html).
const H = require('./harness');
const { chromium } = require('playwright');

H.run('skyscape: altitude-aware sound', async (keep) => {
  const url = await H.serve();
  const browser = await chromium.launch({ args: [...H.LAUNCH_ARGS, '--autoplay-policy=no-user-gesture-required'] });
  keep(browser);
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/fonts/.test(m.text())) errors.push(m.text()); });
  await page.goto(url + 'prototypes/altitude-sound.html');
  await page.click('#gate');
  await page.waitForFunction(() => window.__sky && window.__sky.on, null, { timeout: 60000 });
  H.check(true, 'the listening page loads the module from src/skyscape.js and starts');

  // the mix, as pure numbers
  const m = await page.evaluate(() => {
    const S = window.__Skyscape, v = (alt, ground, exposure, mood = 'raga', cabin = true) => S.mix({ altitude: alt, ground, exposure, speed: 0 }, mood, cabin);
    return { orbit: v(36000, 3440, .2), cruise: v(9400, 3440, .2), noCabin: v(9400, 3440, .2, 'raga', false), summits: v(7000, 4790, .5),
      ridge: v(5645, 5640, 1), valley: v(3445, 3440, .2), lakes: v(4795, 4790, .5), none: v(3445, 3440, .2, 'none') };
  });
  const top = (o) => Object.entries(o).filter(([k]) => k !== 'muffle').sort((a, b) => b[1] - a[1])[0][0];
  H.check(m.orbit.space > .9 && m.orbit.cabin < .01 && m.orbit.stream === 0, 'orbit: the earth rumble, no cabin, no water');
  H.check(m.cruise.cabin > .95 && m.cruise.muffle > .95, 'cruising height: the cabin hum, and the outside is muffled');
  H.check(m.noCabin.cabin === 0, 'the cabin hum can be switched off');
  H.check(m.summits.wind > .6 && m.summits.stream === 0, 'among the summits: wind, no water');
  H.check(m.ridge.wind > .95 && m.ridge.flags > .8 && m.ridge.bells === 0 && m.ridge.stream === 0, 'on a ridge: wind and flags, no bells or stream');
  H.check(m.valley.stream > .95 && m.valley.bells > .95 && m.valley.wind < .2 && m.valley.scoreLow > .95, 'valley floor: stream, yak bells, the low score, little wind');
  H.check(m.lakes.flags > .8 && m.lakes.bells > .8, 'high lakes: flags and bells');
  H.check(m.valley.life > .95 && m.ridge.life === 0 && m.cruise.life === 0, 'valley life (voices, water drops) only down in the valley');
  H.check(m.ridge.wind <= 1 && m.valley.wind < .2, 'wind stays bounded');
  H.check(m.none.scoreLow === 0 && m.none.scoreHigh === 0, '"Nature only" drops the score');
  H.check(m.orbit.scoreHigh > .95 && m.valley.scoreHigh < .01, 'the score thins to a high shimmer as you climb');

  // real audio, rendered offline: every zone sounds, nothing clips
  const r = await page.evaluate(async () => {
    const S = window.__Skyscape, res = {};
    for (const [name, alt, ground, ex, mood] of [['orbit', 36000, 3440, .2, 'raga'], ['cruise', 9400, 3440, .2, 'raga'], ['ridge', 5645, 5640, 1, 'sky'], ['valley', 3445, 3440, .2, 'raga'], ['valleySky', 3445, 3440, .2, 'sky']]) {
      const off = new OfflineAudioContext(2, 44100 * 5, 44100), sk = S.create({ ctx: off, mood });
      sk.start(); sk.set({ altitude: alt, ground, exposure: ex }); sk.cue('epic'); sk.cue('call'); sk.cue('chatter');
      const buf = await off.startRendering(); let sum = 0, peak = 0, n = 0;
      for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 44100 * 2; i < d.length; i++) { sum += d[i] * d[i]; peak = Math.max(peak, Math.abs(d[i])); n++; } }
      res[name] = { rms: Math.sqrt(sum / n), peak };
    }
    return res;
  });
  for (const [k, v] of Object.entries(r)) H.check(v.rms > 0.004 && v.peak < 0.99, `${k}: makes sound (rms ${v.rms.toFixed(4)}, peak ${v.peak.toFixed(3)})`);

  // the page follows the dot
  for (const [name, uu] of [['orbit', 1], ['cruise', .78], ['ground', 0.02]]) {
    await page.evaluate((v) => window.__demo.setU(v), uu); await H.hold(page, 700, 'a stand-alone demo page with no ready signal');
    await H.shot(page, 'skyscape-' + name);
  }
  H.check(await page.evaluate(() => window.__demo.alt < 3600), 'dragging to the bottom lands in the valley');
  await page.evaluate(() => window.__demo.place('kala')); await page.waitForFunction(() => window.__demo.alt >= 5640, null, { timeout: 60000 }).catch(() => {});
  H.check(await page.evaluate(() => window.__demo.alt >= 5640), 'choosing Kala Patthar moves the ground up');
  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => window.__demo.setU(.6)); await H.frames(page, 10);
  await H.shot(page, 'skyscape-phone');
  H.check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
});
