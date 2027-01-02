// A peak's name must stand on its own mountain, not on a higher one next to it. Changabang's tag stood on Kalanka and
// Bandarpunch's place was Kalanag's (Jan 2027): their positions had been moved "onto the highest terrain within a few km", and the
// panorama then moved the tag onto the highest ground within 1.6 km, which a sixth number in VIEWPOINTS now narrows. No browser needed.
const fs = require('fs'), path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111.32, (a[1] - b[1]) * 111.32 * Math.cos(a[0] * Math.PI / 180));

// [id, its own summit, the higher neighbour] (positions: OpenStreetMap)
const at = new Map(JSON.parse(rd('assets/data/peaks.json')).peaks.map((p) => [p.id, [p.lat, p.lon]]));
for (const [id, own, other, name] of [['changabang', [30.5004, 79.9267], [30.5030, 79.9393], 'Kalanka'], ['bandarpunch', [31.0035, 78.5531], [31.0274, 78.5732], 'Kalanag'], ['jannu', [27.6840, 88.0440], [27.6880, 88.0595], 'its eastern top']]) {
  const p = at.get(id); check(km(p, own) < 0.3, `${id}: ${km(p, own).toFixed(2)} km from its summit, ${km(p, other).toFixed(2)} km from ${name}`);
}

// the search holds its own copy of the positions (tools/names/places.py makes it)
const list = JSON.parse(rd('assets/data/places.json')).places.map((p) => p.split(';')), D = JSON.parse(rd('assets/data/peaks.json')).peaks;
const off = D.filter((p) => !list.some((q) => q[0] === p.name && q[1] === '1' && km([+q[2], +q[3]], [p.lat, p.lon]) < 0.1)).map((p) => p.name);
check(!off.length, 'the search has every peak where the database has it' + (off.length ? ': not ' + off.join(', ') : ''));
check(['Kalanka', 'Kalanag'].every((n) => list.some((q) => q[0] === n)), 'the higher neighbours have names of their own');

// the panorama's own placing, over made-up ground: a 6,800 m top with a 6,930 m one 1.2 km east of it
const game = rd('src/game.js'), lat0 = 30.5, lon0 = 79.9, k = 111320 * Math.cos(lat0 * Math.PI / 180);
const G = new Function('ground', rd('src/shared.js') + `;const forgetTiles = () => {}, showLoader = () => {}, Ground = { lift() {} }, buildLevels = async () => []; elevAt = ground;` + game.slice(game.indexOf('async function prepareViewpoint('), game.indexOf('// Pre-building a viewpoint')) + ';return prepareViewpoint;')(
  (levels, lon, lat) => { const x = (lon - lon0) * k, y = (lat - lat0) * 111320; return Math.max(3000, 6800 - Math.hypot(x, y), 6930 - Math.hypot(x - 1200, y)); });
for (const [n, r] of [['Changabang', 500], ['Jannu', 500], ['Varaha Shikhar', 500], ['Tharpu Chuli', 500]]) check(new RegExp(`\\['${n}',.*', ${r}\\],`).test(rd('src/topo-data.js')), `${n}: the panorama looks for its top within ${r} m only`);
(async () => {
  const { vp } = await G({ lat: lat0 - 0.2, lon: lon0, snap: 100, eyeAdd: 2, peaks: [['Low', lat0 + 0.0009, lon0, 6864, '', 500], ['Shaved', lat0, lon0 + 0.0005, 7200, '', 500]] }, false);
  for (const p of vp.peaks) check(km([p.lat, p.lon], [lat0, lon0]) < 0.1, `${p.name}: its tag stands on its own top, ${Math.round(km([p.lat, p.lon], [lat0, lon0]) * 1000)} m from it (not on the higher one 1200 m away)`);
  console.log(fails ? 'FAIL' : 'PASS'); process.exit(fails ? 1 : 0);
})();
