// Test hooks (window.__game, __terra, __landing, __treks, __cabin, __diveStats) must not reach visitors.
// Quality review 13 Dec 2026: window.__game, with functions like askBrokenWorker, shipped to every user.
// A visitor is a browser that is not driven by WebDriver and has no ?test in the address. Playwright sets
// navigator.webdriver, so this test hides that to act as a visitor. Runs on the default map (Terra).
const H = require('./harness');

const NAMES = ['__game', '__terra', '__landing', '__treks', '__cabin', '__diveStats'];
const present = (page) => page.evaluate((n) => n.filter((k) => window[k] !== undefined), NAMES);

async function visit(label, query, asVisitor) {
  const { page, browser, errors } = await H.open({ theme: 'light', query,
    visitor: asVisitor });
  await page.waitForFunction(() => typeof map !== 'undefined' && map && map.isTerra, null, { timeout: 90000, polling: 200 });
  await page.waitForFunction(() => document.getElementById('lp-card') !== null, null, { timeout: 60000, polling: 100 });
  return { page, browser, errors };
}

H.run('test-hooks: visitors get no test hooks; tests and ?test still do', async (keep) => {
  // 1. a visitor: the app runs, none of the hooks exist
  const v = await visit('visitor', '?engine=terra', true); keep(v.browser);
  const seen = await present(v.page);
  H.check(seen.length === 0, 'a visitor has none of the test hooks' + (seen.length ? ': ' + seen.join(', ') : ''));
  H.check(await v.page.evaluate(() => navigator.webdriver === false), 'the visitor really looks like a visitor (webdriver off)');
  // the exploded view's trek lookup does not depend on a window hook any more
  H.check(await v.page.evaluate(() => GameHooks.treks.length > 0), 'the trek list reaches the exploded view through GameHooks');
  H.check(v.errors.length === 0, 'visitor: no console errors' + (v.errors.length ? ': ' + v.errors.slice(0, 3).join(' | ') : ''));
  await v.browser.close();   // its map glides on and on: three of them drawing at once starve a CI runner

  // 2. ?test turns them on even without WebDriver
  const t = await visit('?test', '?engine=terra&test', true); keep(t.browser);
  const on = await present(t.page);
  H.check(['__game', '__terra', '__landing'].every((k) => on.includes(k)), '?test brings __game, __terra and __landing back: ' + on.join(', '));
  await t.browser.close();

  // 3. WebDriver (every other test) gets them with no extra query
  const w = await visit('webdriver', '?engine=terra', false); keep(w.browser);
  const on2 = await present(w.page);
  H.check(['__game', '__terra', '__landing'].every((k) => on2.includes(k)), 'a WebDriver browser has the hooks: ' + on2.join(', '));
  return w.browser;
});
