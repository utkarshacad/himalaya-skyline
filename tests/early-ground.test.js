// 22 Dec 2026 (owner's iPhone, live site): the sky was drawn at 1.3 s but the mountains came at 3.6 s, because their
// picture was asked for only after every script had loaded. It must be asked for at once, and only once.
const H = require('./harness');
const PIC = /overview-z7-half\.webp/;

H.run('early ground: the terrain picture does not wait for the code', async (keep) => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  const visit = async (query, hold) => {
    const context = await browser.newContext({ viewport: { width: 414, height: 896 } }), seen = [];
    await context.route(PIC, (r) => { seen.push('picture'); r.continue(); });
    // the engine's own file arrives only once the picture was asked for (or after 3 s, which the check then reports)
    if (hold) await context.route(/src\/terra\.js/, async (r) => { for (let i = 0; i < 30 && !seen.length; i++) await new Promise((f) => setTimeout(f, 100)); seen.push('engine'); r.continue(); });
    return { ...(await H.open({ browser, context, theme: 'light', query })), seen, context };
  };
  const [t, m] = await Promise.all([visit('?engine=terra', true), visit('?engine=maplibre', false)]);
  await t.page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });
  H.check(t.seen[0] === 'picture', `the picture is asked for before the map engine's code has arrived (${t.seen.join(', ')})`);
  await t.page.waitForTimeout(1000);
  H.check(t.seen.filter((s) => s === 'picture').length === 1, 'and it is downloaded once, not twice');
  const at = await t.page.evaluate(() => [window.__terra.groundGotAt, window.__terra.readyAt]);
  H.check(at[0] > 0 && at[0] <= at[1], `the phone test can tell the download from the rest (downloaded ${at[0] | 0} ms, on screen ${at[1] | 0} ms)`);
  H.check(m.seen.length === 0, 'the MapLibre fallback does not download it');
  const errors = [...t.errors, ...m.errors];
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
