// Security basics (13 Dec 2026 review, fix 5): MapLibre loads only if its bytes match the pinned SRI hashes, and the
// page's Content Security Policy blocks nothing the app needs. (The harness also reports any CSP violation as a
// console error in every other test.)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const H = require('./harness');

H.run('csp-sri: pinned MapLibre hashes, tampered copy refused, no policy violations', async (keep) => {
  // 1. the hashes in loadMapLibre (src/game.js) are the real ones for the pinned version; the policy is in index.html
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const game = fs.readFileSync(path.join(__dirname, '..', 'src', 'game.js'), 'utf8');
  const dist = path.join(__dirname, 'node_modules', 'maplibre-gl', 'dist');
  const sri = (f) => 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(path.join(dist, f))).digest('base64');
  const js = (game.match(/js: '(sha384-[^']+)'/) || [])[1], css = (game.match(/css: '(sha384-[^']+)'/) || [])[1];
  H.check(js === sri('maplibre-gl.js'), 'maplibre-gl.js hash in src/game.js matches 5.24.0');
  H.check(css === sri('maplibre-gl.css'), 'maplibre-gl.css hash in src/game.js matches 5.24.0');
  H.check(/http-equiv="Content-Security-Policy"/.test(html), 'index.html carries a Content Security Policy');
  H.check(!/'unsafe-eval'/.test((html.match(/http-equiv="Content-Security-Policy" content="([^"]*)"/) || [])[1] || "'unsafe-eval'"), "the policy does not allow 'unsafe-eval' (nothing evaluates strings as code)");

  // 2. a normal load: MapLibre runs, the panorama builds, nothing is blocked
  let { page, browser, errors } = await H.open({ theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => !!window.maplibregl && typeof map !== 'undefined' && !!map, null, { timeout: 60000 });
  H.check(true, 'MapLibre loaded with integrity checks on');
  await H.enter(page, 'kausani', 120000);
  H.check(await page.evaluate(() => window.__game.ready()), 'panorama built (workers, tiles, GL) under the policy');
  H.check(errors.length === 0, 'no console errors or CSP violations' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();

  // 3. a tampered MapLibre (one byte added) is refused by every CDN, so the map falls back to its notice
  ({ page, browser, errors } = await H.open({ theme: 'light', mapBody: (f, b) => (f.endsWith('.js') ? Buffer.concat([b, Buffer.from('\n;')]) : b) }));
  keep(browser);
  const fallback = await page.waitForFunction(() => /Map unavailable/.test(document.getElementById('map').textContent), null, { timeout: 30000 }).then(() => true, () => false);
  H.check(fallback && !(await page.evaluate(() => !!window.maplibregl)), 'a tampered MapLibre is refused and the map shows "Map unavailable"');

  // 4. Terra (the app's own engine) under the policy
  await browser.close();
  ({ page, browser, errors } = await H.open({ theme: 'light', query: '?engine=terra&nointro' }));
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 30000 });
  await page.evaluate(() => window.__terra.jumpTo({ center: [79.9, 30.4], zoom: 11, pitch: 60, bearing: 0 }));
  await page.waitForFunction(() => window.__terra.tiles.mem.size >= 4, null, { timeout: 30000 });
  H.check(errors.length === 0, 'Terra streams detail tiles with no CSP violations' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
