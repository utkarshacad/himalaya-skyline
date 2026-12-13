// Terra M2 time-of-day skies (§13.7, light theme): the sky, horizon glow, hillshade light/shade and mist tint
// follow the local hour — night/dawn/day/dusk — blended smoothly. The sun swings east (dawn) → south (day) →
// west (dusk). Dark theme keeps a fixed Summit Noir night. Changing the hour tints the pastel atlas, never
// replacing it, and never errors.
const H = require('./harness');

H.run('terra: time-of-day skies tint the light theme by the local hour', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });

  // the four quarters are distinct, and the sun swings across the day
  const q = await page.evaluate(() => { const t = window.__terra; const f = (h) => t._todPalette(h);
    return { dawn: f(9), day: f(15), dusk: f(21), night: f(3) }; });
  const warm = (c) => c.low[0] - c.low[2];   // red minus blue of the horizon glow
  H.check(warm(q.dawn) > warm(q.day), `dawn horizon is warmer than midday (${warm(q.dawn).toFixed(2)} > ${warm(q.day).toFixed(2)})`);
  H.check(warm(q.dusk) > warm(q.day), `dusk horizon is warmer than midday (${warm(q.dusk).toFixed(2)} > ${warm(q.day).toFixed(2)})`);
  H.check(q.dawn.sun[0] > 0.3 && q.dusk.sun[0] < -0.3, `sun swings east at dawn (${q.dawn.sun[0].toFixed(2)}) to west at dusk (${q.dusk.sun[0].toFixed(2)})`);

  // the light theme is actually driven by the hour (applyMapTheme handed off to setDayNight)
  const lit = await page.evaluate(() => { const t = window.__terra; return { light: t._light === true, mist: Array.isArray(t._mistCol), sky: t.sky.horizon.slice() }; });
  H.check(lit.light && lit.mist, 'light theme is in time-of-day mode (mist colour set)');

  // forcing a specific hour changes the live sky, and the ground still renders (tint, not replace)
  await page.evaluate(() => { const t = window.__terra; const p = t._todPalette(21); t.sky.top = p.top; t.sky.horizon = p.low; t.hill.sun = p.sun; t._mistCol = p.mist; t._needDraw = true; t._mat = null; t._draw(); });
  const pic = await H.pixels(page); const lum = [];
  for (let y = 120; y < 520; y += 20) for (let x = 200; x < 1130; x += 40) { const [r, g, b] = pic.px(x, y); lum.push(0.299 * r + 0.587 * g + 0.114 * b); }
  H.check((Math.max(...lum) - Math.min(...lum)) > 10, 'ground still shows relief under the dusk sky (tinted, not blanked)');

  // dark theme: fixed night, no hour timer
  await page.evaluate(() => window.__terra.setDayNight(false));
  H.check(await page.evaluate(() => window.__terra._light === false), 'dark theme leaves time-of-day mode (fixed Summit Noir night)');

  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
