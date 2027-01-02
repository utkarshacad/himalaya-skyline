// 22 Dec 2026 (owner's iPhone, live site): the sky was drawn at 1.3 s but the mountains came at 3.6 s, because their
// picture was asked for only after every script had loaded. It must be asked for at once, and only once.
const H = require('./harness');
const PIC = /overview-z7-soft\.bin/, SHARP = /overview-z7-half\.bin/;

H.run('early ground: the terrain picture does not wait for the code', async (keep) => {
  const { chromium } = require('playwright');
  await H.serve();
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  const visit = async (query, hold) => {
    const context = await browser.newContext({ viewport: { width: 414, height: 896 } }), seen = [];
    await context.route(PIC, (r) => { seen.push('picture'); r.continue(); });
    await context.route(SHARP, (r) => { seen.push('sharp'); r.continue(); });
    // the engine's own file arrives only once the picture was asked for (or after 3 s, which the check then reports)
    if (hold) await context.route(/src\/terra\.js/, async (r) => { for (let i = 0; i < 30 && !seen.length; i++) await new Promise((f) => setTimeout(f, 100)); seen.push('engine'); r.continue(); });
    return { ...(await H.open({ browser, context, theme: 'light', query })), seen, context };
  };
  const [t, m] = await Promise.all([visit('?engine=terra', true), visit('?engine=maplibre', false)]);
  await t.page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 60000 });
  H.check(t.seen[0] === 'picture', `the picture is asked for before the map engine's code has arrived (${t.seen.join(', ')})`);
  await H.hold(t.page, 1000, 'a second download would start within this time');
  H.check(t.seen.filter((s) => s === 'picture').length === 1 && t.seen.filter((s) => s === 'sharp').length === 1, 'it and the sharp one are downloaded once, not twice');
  const at = await t.page.evaluate(() => [window.__terra.groundGotAt, window.__terra.readyAt]);
  H.check(at[0] > 0 && at[0] <= at[1], `the phone test can tell the download from the rest (downloaded ${at[0] | 0} ms, on screen ${at[1] | 0} ms)`);
  H.check(m.seen.length === 0, 'the MapLibre fallback does not download them');
  // the ground may now be there before the last script: the map's 'load' still waits for it, or what that script adds to
  // the map would miss the theme (review, 22 Dec: dark theme, contour lines stayed the light theme's brown)
  const late = await browser.newContext({ viewport: { width: 414, height: 896 } });
  let send; const held = new Promise((f) => { send = f; });   // landing.js stays away until the ground was seen, however slow the machine is
  await late.route(/src\/landing\.js/, async (r) => { await held; r.continue(); });
  const page = await late.newPage(); await page.addInitScript(() => localStorage.setItem('himalaya-skyline-prefs', JSON.stringify({ theme: 'dark', keepTheme: true })));
  await page.goto((await H.serve()) + 'index.html?test&nointro&engine=terra', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 60000 });
  H.check(await page.evaluate(() => document.readyState === 'loading'), 'the ground is on screen before the last script has arrived');
  await H.hold(page, 2000, 'the close-up warm-up would run within this time');
  H.check(await page.evaluate(() => !window.__terra._warmedLv), 'the close-up is not warmed up while scripts are still arriving (its frames would hold them up)');
  send();
  await page.waitForFunction(() => window.__terra.getLayer && window.__terra.getLayer('lp-topo') && document.readyState === 'complete', null, { timeout: 60000 });   // every script has run and DOMContentLoaded has fired
  await page.waitForFunction(() => window.__terra._loadSent, null, { timeout: 60000 });
  // the night map is the day map in moonlight (2 Jan 2027), so the lines keep the day's colour; the light and the names on it are the night's
  const got = await page.evaluate(() => { const t = window.__terra, ten = t._todPalette(10); return { light: t._light, sky: String(t.sky.top) === String(ten.top), sun: String(t.hill.sun) === String(ten.sun), sleeps: t._todTimer == null }; });
  H.check(got.light === false && got.sky && got.sun && got.sleeps, `dark theme: the map has the night's light (${JSON.stringify(got)})`);
  const errors = [...t.errors, ...m.errors];
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
