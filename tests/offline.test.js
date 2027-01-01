// Works without signal (owner, 27 Dec 2026): a hike saved with a connection opens without one, from a cold start, at a place along
// the trail, with its mountains and names; nobody who saves nothing gets a service worker; removing it gives the space back.
const H = require('./harness');
const NAME = 'Poon Hill / Ghorepani';
H.run('offline: a saved hike opens without a connection', async (keep) => {
  await H.serve();
  const browser = await require('playwright').chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  const context = await browser.newContext({ viewport: { width: 393, height: 700 } }), query = '?engine=terra&nointro';
  const first = await H.open({ browser, context, theme: 'light', query }), page = first.page;
  const ready = (p) => p.waitForFunction(() => window.map && document.querySelector('.lp-icons') && map.isStyleLoaded());
  await ready(page); H.check(await page.evaluate(async () => !(await navigator.serviceWorker.getRegistration()) && !(await caches.keys()).length), 'a visitor who saves nothing gets nothing installed');
  await page.evaluate(() => Search.open()); await page.fill('#se-in', 'poon hill'); await page.waitForFunction(() => /MB/.test(document.querySelector('.se-trip').textContent)); await H.shot(page, 'offline-offer');
  // a line that breaks: not called saved, and said so
  await page.route(/terrarium/, (r) => r.abort()); await context.route(/terrarium/, (r) => r.abort());
  await page.click('.se-trip'); await page.waitForFunction(() => !Offline.busy && /not saved yet/.test(document.querySelector('.se-say').textContent));
  H.check(await page.evaluate(async () => !Offline.trips.length && !(await caches.keys()).length && !(await navigator.serviceWorker.getRegistration())), 'a download that breaks off is not called saved, and installs nothing');
  await page.evaluate(() => document.querySelector('script[src="src/in-view.js"]').remove());     // as if this page were older than the site, before in-view.js came
  await page.unroute(/terrarium/); await context.unroute(/terrarium/);
  await page.click('.se-trip'); await page.waitForFunction(() => /is saved/.test(document.querySelector('.se-say').textContent));
  H.check(await page.evaluate((n) => Offline.has(n), NAME), 'the second try goes through'); await H.shot(page, 'offline-saved');
  H.check(await page.evaluate(async () => !!await caches.match('src/in-view.js')), 'the copy holds the files of the site as it is now, not of the page that is open');
  H.check(await page.evaluate(() => { const was = localStorage.getItem('hs-trips'); localStorage.setItem('hs-trips', JSON.stringify([...JSON.parse(was), { name: 'Of another tab' }])); const ok = Offline.has('Of another tab'); localStorage.setItem('hs-trips', was); return ok; }), 'a hike saved in another tab is known here');
  H.check(first.errors.filter((e) => !/Failed to load resource/.test(e)).length === 0, 'no console errors ' + first.errors.join(' | ').slice(0, 200)); await page.close();
  // at home on a slow line, after a release: the new page waits for its new files and takes none from the copy
  let slow = 0; await context.route('**/src/in-view.js', async (r) => { slow++; const a = await r.fetch(); const text = await a.text(); setTimeout(() => r.fulfill({ response: a, body: text + '\nwindow.RELEASE = 2;' }).catch(() => {}), 5500); });
  const home = (await H.open({ browser, context, theme: 'light', query })).page; await ready(home);
  H.check(slow > 0 && await home.evaluate(() => window.RELEASE === 2), 'a slow file of a new release is waited for, not taken from the copy'); await home.close(); await context.unroute('**/src/in-view.js');
  // on the trail: no connection, a fresh start
  await context.setOffline(true);
  const { page: trail, errors } = await H.open({ browser, context, theme: 'light', query });
  await ready(trail); H.check(await trail.evaluate(() => fetch('LICENSE').then(() => false, () => true)), 'there is really no connection');
  await trail.reload(); await ready(trail); H.check(true, 'pressing reload opens it again');
  await trail.evaluate(() => Search.open()); await trail.waitForFunction(() => document.querySelectorAll('#se-list > div').length === 1); await H.shot(trail, 'offline-list');
  await trail.click('#se-list > div'); await trail.waitForFunction(() => document.querySelectorAll('#se-list > div').length > 5); await H.shot(trail, 'offline-places');
  await trail.click('#se-list > div:has-text("Ghandruk")'); await trail.waitForFunction(() => Dive.stats.last && Dive.stats.last.ok && CUR && CUR.def.name === 'Ghandruk'); await H.panoDrawn(trail); await H.shot(trail, 'offline-ghandruk');
  const view = await trail.evaluate(() => ({ names: CUR.more.map((n) => n.name).concat(CUR.peaks.filter((p) => p.visible).map((p) => p.name)), missing: CUR.tilesMissing, mesh: GLPano.ready }));
  H.check(view.mesh && view.missing === 0 && view.names.some((n) => /Annapurna|Machapuchare|Hiunchuli/.test(n)), `its panorama is whole, with names (${view.missing} tiles missing; ${view.names.slice(0, 4)})`);
  // home again, on a line that says nothing: the daily refresh hangs, and removing does not wait for it
  await context.setOffline(false); await context.route('**/index.html', () => {});
  await trail.evaluate(async () => { const [n] = (await caches.keys()).filter((k) => k.startsWith('hs-shell-')), old = await caches.open('hs-shell-' + String(Date.now() - 2 * 864e5).padStart(15, '0')), box = await caches.open(n);
    for (const k of await box.keys()) await old.put(k, await box.match(k)); await caches.delete(n); window.__fresh = Offline.freshen().then(() => 'done', () => 'stopped'); });
  await trail.waitForFunction(async () => (await navigator.locks.query()).held.length === 1);
  // removed, and the space is free
  const left = await trail.evaluate(async (n) => { const k = [...panoTiles(28.3768, 83.80708).jobs].map((t) => [t.z, t.tx, t.ty]); await Offline.remove(n); let tiles = 0; for (const t of k) if (await Tiles.stored(...t)) tiles++;
    return { tiles, caches: (await caches.keys()).length, sw: !!(await navigator.serviceWorker.getRegistration()) }; }, NAME);
  H.check(!left.tiles && !left.caches && !left.sw, `removing it leaves nothing behind (${JSON.stringify(left)})`);
  const real = errors.filter((e) => !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(e)); H.check(real.length === 0, 'no console errors on the trail ' + real.join(' | ').slice(0, 300));
  return browser;
});
