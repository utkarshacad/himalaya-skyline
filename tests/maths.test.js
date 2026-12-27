// Maths helpers, no browser: src/util.js (clamp, easeIO, glideIO) and src/shared.js (map projection, terrain sampling,
// geo steps, line of sight). They run in milliseconds, so they are in the quick set. Quality review follow-up, 22 Dec 2026.
const fs = require('fs'), path = require('path'), vm = require('vm');
let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

// the same files the page loads, in one shared scope like classic <script> tags
const ctx = vm.createContext({ navigator: { webdriver: false }, location: { search: '' }, Math, Float64Array });
for (const f of ['util.js', 'shared.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
// top-level const (util.js) is not a property of the context; read it through the script scope
const g = (name) => vm.runInContext(name, ctx);
const clamp = g('clamp'), easeIO = g('easeIO'), glideIO = g('glideIO');
const { mercN, mercFast, buildLUT, sampleLevel, elevAt, geoFrom, azDist, lineOfSight, ownRidge, crestIsOf } = ctx;

console.log('maths: util.js');
check(clamp(5, 0, 1) === 1 && clamp(-5, 0, 1) === 0 && clamp(.3, 0, 1) === .3, 'clamp holds a value between its limits');
for (const [name, fn] of [['easeIO', easeIO], ['glideIO', glideIO]]) {
  check(fn(0) === 0 && fn(1) === 1 && near(fn(.5), .5), name + ' starts at 0, ends at 1, passes the middle at .5');
  let mono = true, sym = true, prev = -1;
  for (let i = 0; i <= 100; i++) { const t = i / 100, v = fn(t); if (v < prev) mono = false; prev = v; if (!near(v + fn(1 - t), 1, 1e-9)) sym = false; }
  check(mono, name + ' never goes backwards (no overshoot)');
  check(sym, name + ' is symmetric: ease-in mirrors ease-out');
}
check(glideIO(.25) < easeIO(.25), 'glideIO leaves more gently than easeIO');

console.log('maths: shared.js projection');
check(near(mercN(0), 0, 1e-15) && near(mercN(30), -mercN(-30), 1e-12), 'Mercator is 0 at the equator and symmetric');
check(near(mercN(45), 0.881373587, 1e-8), 'Mercator at 45 degrees matches the known value');
buildLUT(28);
let worst = 0; for (let lat = 24.1; lat < 31.9; lat += 0.0137) worst = Math.max(worst, Math.abs(mercFast(lat) - mercN(lat)));
check(worst < 1e-6, 'mercFast stays within 1e-6 of the exact value across the range (worst ' + worst.toExponential(1) + ')');
check(mercFast(60) === mercN(60), 'outside the table mercFast falls back to the exact value');

console.log('maths: shared.js geography');
const [la, lo] = geoFrom(28, 84, Math.PI / 2, 10000);   // 10 km due east
check(near(la, 28, 1e-9) && lo > 84, 'due east keeps the latitude and raises the longitude');
for (const az of [0, 1, 2.5, 4, 5.9]) {
  const [la2, lo2] = geoFrom(28, 84, az, 25000), [az2, d2] = azDist(28, 84, la2, lo2);
  check(near(d2, 25000, 30) && near(Math.cos(az2), Math.cos(az), 1e-3) && near(Math.sin(az2), Math.sin(az), 1e-3), 'geoFrom and azDist agree at azimuth ' + az);
}
check(azDist(28, 84, 28.1, 84)[0] === 0 && azDist(28, 84, 27.9, 84)[0] > 3.1, 'azDist: north is 0, south is about pi');
check(near(azDist(28, 84, 28, 83.9)[0], Math.PI * 1.5, 1e-9), 'azDist: west is three quarters of a turn, not negative');
check(near(azDist(28, 84, 29, 84)[1], 111320, 1e-6), 'one degree of latitude is 111.32 km');
check(near(80000 * 80000 * ctx.CURV, 437, 1), 'at 80 km the ground drops 437 m (curvature less 13 % refraction)');

console.log('maths: shared.js terrain');
// a 4 x 4 level covering grid cells (x0, y0)..; height = 100 * column index, so the ground tilts east
const W = 1 << 12, mk = (h, maxD) => { const L = { W, x0: 0, y0: 0, w: 4, h: 4, maxD, data: new Float32Array(16) }; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) L.data[y * 4 + x] = h(x, y); return L; };
const lonAt = (gx) => gx / W * 360 - 180, latAtRow = (gy) => { const m = Math.PI * (1 - 2 * gy / W); return (2 * Math.atan(Math.exp(m)) - Math.PI / 2) * 180 / Math.PI; };
const tilt = mk((x) => 100 * x, 1e6);
check(near(sampleLevel(tilt, lonAt(1), latAtRow(1)), 100, 1e-3), 'sampleLevel reads a grid point exactly');
check(near(sampleLevel(tilt, lonAt(1.5), latAtRow(1)), 150, 1e-2), 'sampleLevel blends between grid points');
check(Number.isNaN(sampleLevel(tilt, lonAt(-1), latAtRow(1))) && Number.isNaN(sampleLevel(tilt, lonAt(3.5), latAtRow(1))), 'sampleLevel says NaN outside the grid');
const near1 = mk(() => 1000, 10000), far1 = mk(() => 2000, 1e6), lon1 = lonAt(1.5), lat1 = latAtRow(1.5);
check(elevAt([near1, far1], lon1, lat1, 5000) === 1000, 'elevAt uses the finest level that reaches the distance');
check(near(elevAt([near1, far1], lon1, lat1, 9000), 1500, 1e-6), 'elevAt blends into the next level over the last 20 percent');
check(elevAt([near1, far1], lon1, lat1, 50000) === 2000, 'elevAt falls through to a coarser level when the near one stops');
check(Number.isNaN(elevAt([near1], lonAt(-5), lat1, 100)), 'elevAt is NaN when no level covers the point');

console.log('maths: shared.js line of sight');
// A viewer sits on the grid's west edge; the target is far to the east. Level coverage is only a few cells wide, so
// build a wide flat level around the viewer instead and compare flat ground with a wall of rock in between.
const vp = { lat: 28, lon: 84, eye: 3000 };
// sample through a lightweight stand-in: elevation 0 everywhere, or a ridge near 20 km east
const ridge = (at, top) => (lat, lon) => { const [, d] = azDist(vp.lat, vp.lon, lat, lon); return Math.abs(d - at) < 600 ? top : 0; };
function los(heightFn, dTarget, hTarget, eye = vp.eye) {
  // lineOfSight asks elevAt, which asks sampleLevel; swap in our own sampleLevel for this check only
  const saved = ctx.sampleLevel;
  ctx.sampleLevel = (L, lon, lat) => heightFn(lat, lon);
  try { return lineOfSight([{ maxD: 1e7 }], { lat: vp.lat, lon: vp.lon, eye }, Math.PI / 2, dTarget, hTarget); } finally { ctx.sampleLevel = saved; }
}
check(los(() => 0, 30000, 4000) === true, 'a clear sight line over flat ground is visible');
check(los(ridge(15000, 6000), 30000, 4000) === false, 'a ridge above the sight line hides the target');
check(los(ridge(15000, 3200), 30000, 4000) === true, 'a ridge below the sight line does not');
check(los(() => 0, 80000, 100, 10) === false, 'Earth curvature hides a low target that is far away');
check(los(() => 0, 80000, 100, 3000) === true, 'a high viewer sees the same target over the curve');

// a top hidden only by a crest of its own mountain keeps its name, on that crest (Nuptse from Kala Patthar, Dec 2026)
console.log('maths: a mountain in front of its own top');
const top = 7800, crest = 7500;                            // top at 7 km, crest at 5.6 km, eye at 5,000 m
const wall = (saddle) => (lat, lon) => { const [, d] = azDist(vp.lat, vp.lon, lat, lon); return Math.abs(d - 7000) < 200 ? top : Math.abs(d - 5600) < 200 ? crest : d > 5600 && d < 7000 ? saddle : 5000; };
function own(heightFn, dTarget, hTarget, eye = 5000) {
  const saved = ctx.sampleLevel;
  ctx.sampleLevel = (L, lon, lat) => heightFn(lat, lon);
  try { return ownRidge([{ maxD: 1e7 }], { lat: vp.lat, lon: vp.lon, eye }, Math.PI / 2, dTarget, hTarget); } finally { ctx.sampleLevel = saved; }
}
check(los(wall(7450), 7000, top, 5000) === false, 'the top itself is hidden');
const cr = own(wall(7450), 7000, top);
check(cr && Math.abs(cr.d - 5400) < 60 && cr.h === crest, 'the crest in front is found, where it is seen');
check(own(wall(6900), 7000, top) === null, 'a deep saddle between them: another mountain, no name');
const high = (lat, lon) => (azDist(vp.lat, vp.lon, lat, lon)[1] < 14800 ? 1000 : 6000);
check(own(high, 30000, 6000, 1000) === null, 'a crest 15 km in front of the top, with no saddle: too far, no name');
const at = (d, az = 1) => ({ los: { az, d } }), big = at(7000), small = at(5500);
check(crestIsOf(big, { az: 1, d: 5600 }, [big, at(9000)]), 'the crest belongs to the nearest listed top');
check(!crestIsOf(big, { az: 1, d: 5600 }, [big, small]), 'a crest beside another listed top does not lend its name (Annapurna behind Fang)');

console.log(fails ? fails + ' failure(s)' : 'PASS');
process.exit(fails ? 1 : 0);
