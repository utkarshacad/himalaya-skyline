// Terra is the default home map (owner's go, 18 Dec). MapLibre loads only as the fallback: ?engine=maplibre, a browser
// without WebGL2, or Terra failing to start. The default page never asks a CDN for MapLibre.
const H = require('./harness');
const CDN = /unpkg\.com|cdn\.jsdelivr\.net/;

async function openMap(opts) {
  const o = await H.open({ theme: 'light', viewport: { width: 1100, height: 700 }, ...opts });
  const cdn = []; o.page.on('request', (r) => { if (CDN.test(r.url())) cdn.push(r.url()); });
  // requests made before the listener: the page's own resource list
  await o.page.waitForFunction(() => window.map && (map.isTerra ? map.ready : map.loaded && map.loaded()), null, { timeout: 180000 });
  const early = await o.page.evaluate((re) => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => new RegExp(re).test(n)), CDN.source);
  return { ...o, cdn: [...new Set([...early, ...cdn])] };
}
async function engineOf(page) { return page.evaluate(() => ({ terra: !!(map && map.isTerra), ml: !!window.maplibregl, flag: window.ENGINE_TERRA })); }

H.run('engine-default: Terra by default, MapLibre only as the fallback', async (keep) => {
  let o = await openMap({ query: '?engine=default&nointro' }); keep(o.browser);
  let e = await engineOf(o.page);
  H.check(e.terra && e.flag && !e.ml, `the bare page opens on Terra (${JSON.stringify(e)})`);
  H.check(o.cdn.length === 0, `the default page asks no CDN for MapLibre (${o.cdn.length} requests)`);
  H.check(o.errors.length === 0, 'default: no console errors' + (o.errors.length ? ': ' + o.errors.slice(0, 2).join(' | ') : ''));
  await o.browser.close();

  o = await openMap({ query: '?engine=maplibre&nointro' }); keep(o.browser);
  e = await engineOf(o.page);
  H.check(!e.terra && e.ml && !e.flag, '?engine=maplibre opens the old map');
  H.check(o.errors.length === 0, '?engine=maplibre: no console errors');
  await o.browser.close();

  o = await openMap({ query: '?engine=default&nointro', noWebGL2: true }); keep(o.browser);
  e = await engineOf(o.page);
  H.check(!e.terra && e.ml, 'no WebGL2: MapLibre takes over');
  await o.browser.close();

  // WebGL2 answers the page's probe but Terra's own context fails: MapLibre takes over instead of an empty map
  o = await openMap({ query: '?engine=default&nointro', init: () => {
    const orig = HTMLCanvasElement.prototype.getContext; let n = 0;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type === 'webgl2' && !window.maplibregl && n++ > 0 ? null : orig.call(this, type, ...rest); };
  } }); keep(o.browser);
  e = await engineOf(o.page);
  H.check(!e.terra && e.ml && !e.flag, 'Terra failing to start: MapLibre takes over');
  H.check(await o.page.evaluate(() => !document.querySelector('#map .map-off') && !!document.querySelector('#map canvas.maplibregl-canvas')), 'and the old map draws (no "map unavailable" notice)');
  H.check(o.errors.length === 0, 'Terra failing: no console errors' + (o.errors.length ? ': ' + o.errors.slice(0, 2).join(' | ') : ''));
  return o.browser;
});
