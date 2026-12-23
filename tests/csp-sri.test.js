// Security basics (13 Dec 2026 review, fix 5): MapLibre loads only if its bytes match the pinned SRI hashes, and the
// page's Content Security Policy blocks nothing the app needs. (The harness also reports any CSP violation as a
// console error in every other test.)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const H = require('./harness');

H.run('csp-sri: pinned MapLibre hashes, tampered copy refused, no policy violations', async (keep) => {
  // 1. the hashes in loadMapLibre (src/home-map.js) are the real ones for the pinned version; the policy is in index.html
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const game = fs.readFileSync(path.join(__dirname, '..', 'src', 'home-map.js'), 'utf8');
  const dist = path.join(__dirname, 'node_modules', 'maplibre-gl', 'dist');
  const sri = (f) => 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(path.join(dist, f))).digest('base64');
  const js = (game.match(/js: '(sha384-[^']+)'/) || [])[1], css = (game.match(/css: '(sha384-[^']+)'/) || [])[1];
  H.check(js === sri('maplibre-gl.js'), 'maplibre-gl.js hash in src/home-map.js matches 5.24.1');
  H.check(css === sri('maplibre-gl.css'), 'maplibre-gl.css hash in src/home-map.js matches 5.24.1');
  // the CDN URLs ask for the same version the hashes (and the harness copy) come from: 5.24.1 or later carries the
  // DOM.sanitize XSS fix (GHSA advisory, Dependabot alert 1)
  const want = require('maplibre-gl/package.json').version, asked = [...game.matchAll(/maplibre-gl@([\d.]+)\/dist/g)].map(m => m[1]);
  H.check(asked.length === 4 && asked.every(v => v === want), `loadMapLibre asks the CDNs for maplibre-gl@${want} (asks ${[...new Set(asked)].join(', ')})`);
  H.check(want.split('.').map(Number).reduce((a, n) => a * 1000 + n, 0) >= 5024001, `MapLibre is 5.24.1 or later (sanitize fix), have ${want}`);
  H.check(/http-equiv="Content-Security-Policy"/.test(html), 'index.html carries a Content Security Policy');
  H.check(!/'unsafe-eval'/.test((html.match(/http-equiv="Content-Security-Policy" content="([^"]*)"/) || [])[1] || "'unsafe-eval'"), "the policy does not allow 'unsafe-eval' (nothing evaluates strings as code)");

  const scripts = (html.match(/script-src ([^;]*);/) || [])[1] || "'unsafe-inline'";
  H.check(!/'unsafe-inline'/.test(scripts), 'the policy allows no script in the page itself');

  // 2. a normal load: MapLibre runs, the panorama builds, nothing is blocked
  let { page, browser, errors } = await H.open({ theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => !!window.maplibregl && typeof map !== 'undefined' && !!map, null, { timeout: 60000 });
  H.check(true, 'MapLibre loaded with integrity checks on');
  await H.enter(page, 'kausani', 120000);
  H.check(await page.evaluate(() => window.__game.ready()), 'panorama built (workers, tiles, GL) under the policy');
  H.check(errors.length === 0, 'no console errors or CSP violations' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  // what used to stand in the page itself (now the top of src/early.js)
  const start = await page.evaluate(() => { const e = new Event('gesturestart', { cancelable: true, bubbles: true }); document.body.dispatchEvent(e); return [document.documentElement.dataset.pre, e.defaultPrevented]; });
  H.check(start[0] === 'light' && start[1], `light paper while loading, and Safari's page pinch is stopped (${start})`);
  H.check(await page.evaluate((h) => new DOMParser().parseFromString(h, 'text/html').querySelectorAll('script:not([src])').length, html) === 0, 'and there is none');
  // code smuggled into the page as text must not run
  const ran = await page.evaluate(async () => { const s = document.createElement('script'); s.textContent = 'window.__smuggled = 1'; document.body.append(s);
    const d = document.createElement('div'); d.innerHTML = '<img src="data:," onerror="window.__smuggled = 2">'; document.body.append(d); await new Promise((r) => setTimeout(r, 300)); return window.__smuggled; });
  H.check(ran === undefined, `code put into the page as text does not run (${ran})`);
  await browser.close();

  // 3. a tampered MapLibre (one byte added) is refused by every CDN, so the map falls back to its notice
  ({ page, browser, errors } = await H.open({ theme: 'light', mapBody: (f, b) => (f.endsWith('.js') ? Buffer.concat([b, Buffer.from('\n;')]) : b) }));
  keep(browser);
  const fallback = await page.waitForFunction(() => /Map unavailable/.test(document.getElementById('map').textContent), null, { timeout: 60000 }).then(() => true, () => false);
  H.check(fallback && !(await page.evaluate(() => !!window.maplibregl)), 'a tampered MapLibre is refused and the map shows "Map unavailable"');

  // 4. Terra (the app's own engine) under the policy
  await browser.close();
  ({ page, browser, errors } = await H.open({ theme: 'light', query: '?engine=terra&nointro' }));
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 60000 });
  await page.evaluate(() => window.__terra.jumpTo({ center: [79.9, 30.4], zoom: 11, pitch: 60, bearing: 0 }));
  await page.waitForFunction(() => window.__terra.tiles.mem.size >= 4, null, { timeout: 60000 });
  H.check(errors.length === 0, 'Terra streams detail tiles with no CSP violations' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
