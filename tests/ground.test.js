// The ground packs (src/ground.js): a viewpoint opens from its one file and every listed top stands at its surveyed height. Where
// a pack never arrives, or its line goes silent, the viewpoint opens on the height tiles, with its tops lifted all the same.
// ?ground=tiles is the way back: tiles only, tops as the tiles have them.
const H = require('./harness');
const fs = require('fs'), http = require('http'), path = require('path');
const PACKS = path.join(__dirname, '..', 'assets', 'ground');

H.run('ground: truer heights, and the ways back', async (keep) => {
  const open = async (o) => { const s = await H.open({ theme: 'light', noMap: true, viewport: { width: 393, height: 600 }, ...o }), packs = []; s.page.on('request', (r) => { if (/assets\/ground\//.test(r.url())) packs.push(r.url()); }); return { ...s, packs }; };
  const look = (page) => page.evaluate(async () => {
    const off = [];                                        // each listed top against the highest ground drawn from within 400 m of it
    for (const [name, lat, lon, h] of CUR.def.peaks) {
      const pts = []; for (let i = -16; i <= 16; i++) for (let j = -16; j <= 16; j++) pts.push(azDist(CUR.lat, CUR.lon, lat + i * 25 / K_DEG, lon + j * 25 / (K_DEG * Math.cos(lat * Math.PI / 180))));
      off.push([name, Math.round(Math.max(...(await window.__game.elevAtPolarForTest(pts)).filter((v) => v === v)) - h)]);
    }
    return { off, rivers: rivers.lines.length };
  });
  const worst = (r) => r.off.reduce((a, b) => (Math.abs(b[1]) > Math.abs(a[1]) ? b : a));
  const far = (r) => r.requests.filter((u) => /terrarium/.test(u) && +u.split('/').slice(-3)[0] > 8);   // z8 is the map's own

  const a = await open({ rivers: true, query: '?ground=tiles' }); keep(a.browser);
  await H.enter(a.page, 'kalapatthar', 180000);
  const now = await look(a.page);
  H.check(!a.packs.length && far(a).length > 0 && Math.abs(worst(now)[1]) > 50, `with ?ground=tiles nothing of it: tiles, no pack, the tops as the tiles have them (worst ${worst(now).join(' ')} m)`);
  await a.page.close();

  const b = await open({ browser: a.browser, rivers: true });
  await H.enter(b.page, 'kalapatthar', 180000);
  const fine = await look(b.page);
  H.check(b.packs.length === 1 && !far(b).length, `by default one file and none of the panorama's height tiles (${b.packs.length} file, ${far(b).length} tiles)`);
  H.check(Math.abs(worst(fine)[1]) <= 15, `every listed top stands at its surveyed height (worst ${worst(fine).join(' ')} m)`);
  H.check(fine.rivers > 10, `rivers trace from a pack too (${fine.rivers})`);
  await b.page.close();

  const c = await open({ browser: a.browser });
  await c.page.route(/assets\/ground\//, (r) => r.abort());
  await H.enter(c.page, 'kalapatthar', 180000);
  const tiles = await look(c.page);
  H.check(far(c).length > 0 && Math.abs(worst(tiles)[1]) <= 15, `a pack that never arrives: the viewpoint opens on the tiles, its tops lifted too (worst ${worst(tiles).join(' ')} m)`);
  const seen = await c.page.evaluate(async () => { const { vp } = await warmViewpoint(VIEWPOINTS.find((v) => v.id === 'pangarchulla')); return vp.peaks.filter((p) => !p.visible).map((p) => p.name); });
  H.check(!seen.length, `and from Pangarchulla every peak of the quiz is in sight on the tiles too (${seen.join(', ') || 'none missing'})`);
  // the tiles are on the device now: a file that does not come is not waited for, not even ten seconds
  await c.page.unroute(/assets\/ground\//); await c.page.route(/assets\/ground\//, () => {});
  const wait = await c.page.evaluate(async () => { const t = performance.now(); await buildLevels({ ...VIEWPOINTS.find((v) => v.id === 'kalapatthar'), def: VIEWPOINTS.find((v) => v.id === 'kalapatthar'), maxD: 235000 }, () => {}); return (performance.now() - t) / 1000; });
  H.check(wait > 4 && wait < 9.5, `with its tiles on the device a viewpoint leaves a weak line after five seconds (${wait.toFixed(1)} s)`);
  await c.page.close();

  const d = await open({ browser: a.browser });
  // on a summit nothing within 60 m stands above the eye: a few steps below it, the slope in front hid half the view
  const over = await d.page.evaluate(async () => { const { vp, levels } = await prepareViewpoint(VIEWPOINTS.find((v) => v.id === 'pangarchulla'), false); let m = -1e9;
    for (let a = 0; a < 360; a += 5) for (let r = 4; r <= 60; r += 4) { const [la, lo] = geoFrom(vp.lat, vp.lon, a * Math.PI / 180, r); m = Math.max(m, Math.atan2(elevAt(levels, lo, la, r) - vp.eye, r) * 57.3); } return { m, eye: vp.eye }; });
  H.check(over.m < -20 && Math.abs(over.eye - 4592) < 5, `on Pangarchulla one stands on the top, at its real height (${over.eye.toFixed(0)} m): the ground around is ${(-over.m).toFixed(0)} degrees down or more`);
  // the lift raises the slopes beside a top too: each name must still stand on its own one
  const tags = await d.page.evaluate(async () => { const { vp } = await prepareViewpoint(VIEWPOINTS.find((v) => v.id === 'abc'), false); return vp.peaks.map((p, i) => [p.name, Math.round(azDist(vp.def.peaks[i][1], vp.def.peaks[i][2], p.lat, p.lon)[1])]); });
  H.check(tags.every(([, m]) => m < 500), `around Annapurna every name stands on its own top (${tags.map((t) => t.join(' ')).join(', ')} m)`);
  await d.page.route(/assets\/ground\//, () => {});            // asked, never answered
  const s = await d.page.evaluate(async () => { const t = performance.now(); return Ground.load(VIEWPOINTS[0], () => {}).then(() => 'loaded', (e) => e.message).then((m) => ({ m, s: (performance.now() - t) / 1000 })); });
  H.check(/silent/.test(s.m) && s.s < 20, `a line that goes silent is given up after ten seconds, not a minute (${s.m}, ${s.s.toFixed(1)} s)`);
  const ids = await d.page.evaluate(() => VIEWPOINTS.map((v) => v.id));
  await d.page.close();

  // a server that lets the browser keep files, as GitHub Pages does (the one of the harness does not)
  const site = http.createServer((q, r) => { const bin = /\.bin$/.test(q.url); r.setHeader('content-type', bin ? 'application/octet-stream' : 'text/html'); r.setHeader('cache-control', 'max-age=0'); r.setHeader('etag', '"1"');
    r.end(bin ? fs.readFileSync(path.join(PACKS, 'abc.bin')) : '<p>'); }).listen(0);
  const e = await (await a.browser.newContext()).newPage();
  await e.goto('http://localhost:' + site.address().port + '/');
  await e.addScriptTag({ content: fs.readFileSync(path.join(__dirname, '..', 'src', 'ground.js'), 'utf8') });
  const load = () => e.evaluate(() => Ground.load({ id: 'abc' }, () => {}).then((l) => l.length + ' levels', (x) => x.message));
  const online = await load(); await e.context().setOffline(true); const offline = await load(); site.close();
  H.check(online === '4 levels' && offline === online, `a place seen before opens again when the signal is gone (${offline})`);

  H.check(!a.errors.length && !b.errors.length, 'no console errors' + [...a.errors, ...b.errors].slice(0, 3).join(' | '));

  H.check(ids.every((id) => fs.existsSync(path.join(PACKS, id + '.bin'))), `every viewpoint has its file (${ids.join(', ')})`);
  return a.browser;
});
