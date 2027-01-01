// The ground packs (src/ground.js), a test version behind ?ground=fine. Off by default: a viewpoint opens on the height tiles as
// ever. On: it opens from its one file, every listed top stands at its surveyed height, and where a pack never arrives the
// viewpoint opens on the tiles, with its tops lifted all the same.
const H = require('./harness');
const fs = require('fs'), path = require('path');
const PACKS = path.join(__dirname, '..', 'assets', 'ground');

H.run('ground: truer heights, only where asked for', async (keep) => {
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

  const a = await open({ rivers: true }); keep(a.browser);
  await H.enter(a.page, 'kalapatthar', 180000);
  const now = await look(a.page);
  H.check(!a.packs.length && far(a).length > 0 && Math.abs(worst(now)[1]) > 50, `by default nothing changes: tiles, no pack, the tops as the tiles have them (worst ${worst(now).join(' ')} m)`);
  await a.page.close();

  const b = await open({ browser: a.browser, rivers: true, query: '?ground=fine' });
  await H.enter(b.page, 'kalapatthar', 180000);
  const fine = await look(b.page);
  H.check(b.packs.length === 1 && !far(b).length, `with ?ground=fine one file and none of the panorama's height tiles (${b.packs.length} file, ${far(b).length} tiles)`);
  H.check(Math.abs(worst(fine)[1]) <= 15, `every listed top stands at its surveyed height (worst ${worst(fine).join(' ')} m)`);
  H.check(fine.rivers > 10, `rivers trace from a pack too (${fine.rivers})`);
  await b.page.close();

  const c = await open({ browser: a.browser, query: '?ground=fine' });
  await c.page.route(/assets\/ground\//, (r) => r.abort());
  await H.enter(c.page, 'kalapatthar', 180000);
  const tiles = await look(c.page);
  H.check(far(c).length > 0 && Math.abs(worst(tiles)[1]) <= 15, `a pack that never arrives: the viewpoint opens on the tiles, its tops lifted too (worst ${worst(tiles).join(' ')} m)`);
  H.check(!a.errors.length && !b.errors.length, 'no console errors' + [...a.errors, ...b.errors].slice(0, 3).join(' | '));

  const ids = await c.page.evaluate(() => VIEWPOINTS.map((v) => v.id));
  H.check(ids.every((id) => fs.existsSync(path.join(PACKS, id + '.bin'))), `every viewpoint has its file (${ids.join(', ')})`);
  return a.browser;
});
