// The trek database (assets/data/treks-catalog.json, trek-lines.json, trek-routes/*.json), built by
// tools/trek/catalog/ (docs/treks.md): shape and cross checks, no browser needed.
const fs = require('fs'), path = require('path');
const data = path.join(__dirname, '..', 'assets/data');
const read = (f) => JSON.parse(fs.readFileSync(path.join(data, f), 'utf8'));
const D = read('treks-catalog.json'), T = D.treks, L = read('trek-lines.json').lines;
let fails = 0;
const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
/** Checks one rule on every row and names the rows that break it. */
const every = (list, ok, msg) => {
  const bad = list.filter(t => !ok(t));
  check(!bad.length, msg + (bad.length ? `: ${bad.length} break it, ${bad.slice(0, 8).map(t => t.id).join(', ')}` : ''));
};
const by = (id) => T.find(t => t.id === id);

// the list
check(T.length >= 200 && D.count === T.length, `${T.length} treks, count field matches`);
check(new Set(T.map(t => t.id)).size === T.length && T.every(t => /^[a-z0-9-]+$/.test(t.id)), 'ids unique and url-safe');
check([1, 2, 3, 4, 5].every(l => T.some(t => t.level === l)), 'every overall level 1-5 used');
every(T, t => D.levels[t.level] === t.levelLabel, 'overall labels match');
check(T.every((t, i) => !i || T[i - 1].level <= t.level), 'sorted easiest to hardest');
const countries = ['India', 'Nepal', 'Pakistan', 'Bhutan', 'China (Tibet)'];
every(T, t => t.name && countries.includes(t.country) && ['himalaya', 'karakoram', 'hindukush'].includes(t.range), 'country and range are known ones');
every(T, t => t.highPoint.m === null || (t.highPoint.m >= 1500 && t.highPoint.m <= 7000), 'high points between 1,500 and 7,000 m');
every(T, t => !t.days || (t.days.min > 0 && t.days.max >= t.days.min), 'day counts make sense');
check(T.filter(t => t.highPoint.m !== null).length >= T.length - 5, 'nearly every trek has a high point');
check(T.filter(t => t.range !== 'himalaya').every(t => t.country === 'Pakistan'), 'only Pakistan has Karakoram / Hindu Kush rows');
const areas = new Set(T.map(t => t.area));
check(areas.size === 21, `21 areas (${areas.size})`);

// path difficulty, the one filter
check([1, 2, 3, 4].every(l => T.some(t => t.path.level === l)), 'every path level 1-4 used');
every(T, t => D.pathLevels[t.path.level] === t.path.label && t.path.why.length > 8 && ['described', 'estimated'].includes(t.path.basis),
  'every trek has a path level with a reason');

// sources
every(T, t => t.sources.every(s => s.name && /^https:\/\/\S+$/.test(s.url) && !s.url.includes('{')), 'every source has a name and an https link');
every(T.filter(t => t.verified), t => t.agree.length >= 2 && t.agree.every(a => a === 'map' || t.sources.some(s => s.name === a)),
  'verified means two of its own sources, or one and the map, agree');
check(T.filter(t => t.verified).length >= 110 && T.filter(t => t.sources.length).length >= 190 && T.filter(t => t.season.length).length >= 125,
  'at least 110 treks verified, 190 with a source, 125 with a season');
every(T, t => t.season.every(m => m >= 1 && m <= 12) && new Set(t.season).size === t.season.length, 'seasons are month numbers');
every(T, t => ['open', 'restricted', 'closed'].includes(t.status), 'the status is a known one');
every(T, t => t.status !== 'closed' || (t.closure && t.closure.kind === 'closed'), 'closed treks say why, with a source');
every(T, t => !t.closure || t.status !== 'open', 'a trek with a limit is not listed as open');
every(T, t => !t.closure || (t.closure.text && /^https:/.test(t.closure.source)), 'closures have a source');

// lines and days
const routes = {};
for (const f of fs.readdirSync(path.join(data, 'trek-routes'))) {
  const A = read('trek-routes/' + f);
  check(areas.has(A.area) && f === A.area.toLowerCase().replace(/ /g, '-') + '.json' && /OpenStreetMap/.test(A.credit), `${f}: named after its area, with the map credit`);
  for (const r of A.treks) routes[r.id] = { ...r, area: A.area };
}
const R = Object.values(routes);
every(T, t => (t.line === 'none') === !routes[t.id] && (t.line === 'none') === !L[t.id], 'a line in the catalog means a line in both files');
every(R, r => by(r.id) && by(r.id).area === r.area, 'routes sit in the file of their area');
every(R, r => {
  const t = by(r.id), good = t.line === 'mapped' || t.line === 'mostly', limits = { mapped: [0, .05], mostly: [.05, .25], partly: [.25, .5], approximate: [.5, 1], sketch: [0, 1] }[t.line];
  return r.unmapped >= limits[0] && r.unmapped <= limits[1] && good === ('measured' in t.km);
}, 'line quality fits the unmapped share, and only good lines give a distance');
every(R, r => {
  const t = by(r.id), k = r.shape === 'there and back' ? 2 : 1;
  return !('measured' in t.km) || (Math.abs(t.km.measured - r.km * k) < .2 && t.climb === r.up + (k === 2 ? r.down : 0) && t.start === r.points[0].name && t.shape === r.shape);
}, 'distance, climb and start in the catalog are those of the line, there and back');
every(T, t => t.highPoint.m === null || !routes[t.id] || t.line === 'sketch' || t.line === 'partly' || t.highPoint.measured || routes[t.id].top - t.highPoint.m <= 120,
  'a line that goes higher than the published figure says so');
every(T, t => !(t.highPoint.measured && t.verified), 'and is not called verified');
const metres = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180), a[1] - b[1]) * 111195;
for (const r of R) {
  const p = [0, 0, 0];
  r.pts = [];
  for (let i = 0; i < r.line.length; i += 3) {
    for (let k = 0; k < 3; k++) p[k] += r.line[i + k];
    r.pts.push([p[0] / 1e5, p[1] / 1e5, p[2]]);
  }
}
every(R, r => r.pts.every(p => p[0] > 71 && p[0] < 98 && p[1] > 26 && p[1] < 38 && p[2] > 300 && p[2] < 7000), 'every point lies in the Himalaya at a real height');
every(R, r => {
  const km = r.pts.reduce((s, p, i) => s + (i ? metres(r.pts[i - 1], p) : 0), 0) / 1000;
  return km <= r.km * 1.01 + .1 && km >= r.km * .87;
}, 'the drawn line is as long as it says');
every(R, r => {
  const gap = r.gaps.reduce((s, [a, b]) => { for (let i = a + 1; i <= b; i++) s += metres(r.pts[i - 1], r.pts[i]); return s; }, 0) / 1000 / r.km;
  return Math.abs(gap - r.unmapped) < .09;
}, 'the gaps add up to the unmapped share');
every(R, r => r.gaps.every(([a, b]) => a < b && b < r.pts.length) && r.points.every(p => r.pts[p.i]), 'gaps and named points are on the line');
every(R, r => {
  const [flat, gaps] = L[r.id], n = flat.length / 2;
  let x = 0, y = 0;
  for (let i = 0; i < flat.length; i += 2) { x += flat[i]; y += flat[i + 1]; }
  const end = r.pts[r.pts.length - 1];
  return gaps.length === r.gaps.length && Math.abs(x / 1e4 - end[0]) < .001 && Math.abs(y / 1e4 - end[1]) < .001 && Math.abs(flat[0] / 1e4 - r.pts[0][0]) < .001 && Math.abs(flat[1] / 1e4 - r.pts[0][1]) < .001 && gaps.every(([a, b]) => a < b && b < n);
}, 'the overview line starts and ends where the detailed one does, with the same gaps');
const D2 = R.filter(r => r.days);
check(D2.length >= 30, `${D2.length} treks are split into days`);
every(D2, r => by(r.id).nights > 0 && r.days.rows.every((d, i) => d.day === i + 1 && (!i || d.from === r.days.rows[i - 1].to)), 'every day starts where the last one ended');
every(D2, r => r.days.rows.every(d => !d.sleep || (d.sleep.at >= 0 && d.sleep.at <= r.km * 1000 + 60 &&
  r.pts.some((p, i) => { const q = r.pts[i - 1] || p; return metres(p, d.sleep.lonLat) + metres(q, d.sleep.lonLat) < metres(p, q) + 60; }))), 'every sleeping place is on the line');
every(D2, r => r.days.rows.every(d => !d.sleep || !d.sleep.publishedM || d.sleep.position === 'rough' || Math.abs(d.sleep.m - d.sleep.publishedM) <= 330),
  'measured and published sleeping heights fit together');
every(D2, r => r.days.source && /^https:/.test(r.days.source.url) && by(r.id).line !== 'sketch', 'every day plan links its itinerary, none on a mere sketch');
every(D2, r => {
  const full = r.days.rows.every(d => d.km !== null) && !r.days.source.adapted, sum = r.days.rows.reduce((s, d) => s + d.km, 0);
  return !full || (sum > r.km * .85 && sum < r.km * 2.4);
}, 'the days add up to the trek');
every(D2, r => r.days.rows.every(d => d.km === null || d.up + d.down <= d.km * 700 + 100), 'no day climbs more than its distance allows');
every(D2, r => r.days.rows.every(d => d.km === null || (d.km >= 0 && d.km <= 35 && d.up >= 0 && d.down >= 0)), 'no day is longer than 35 km');
every(D2, r => r.days.rows.every((d, i) => i === 0 || d.km !== 0 || !!d.rest + !!d.side + !!d.stay === 1), 'a day without distance is a rest, a side walk, or marked as not checked');
check(routes['valley-of-flowers-hemkund'].days.rows.some(d => d.side && d.side.name === 'Valley of Flowers'), 'the Valley of Flowers trek visits the valley');

// spot checks against the sources (Dec 2026)
check(['kgl', 'kalindi-khal', 'kedartal'].every(i => by(i).status === 'closed'), 'Kashmir Great Lakes, Kalindi Khal and Kedartal are closed');
check(by('everest-base-camp').level === 4 && by('snowman-trek').level === 5 && by('triund').level === 1, 'overall: EBC 4, Snowman 5, Triund 1');
check(by('triund').path.level === 1 && by('everest-base-camp').path.level === 2 && ['kalindi-khal', 'gondogoro-la', 'pin-parvati-pass', 'biafo-hispar-snow-lake'].every(i => by(i).path.level === 4), 'path: Triund easy, EBC mountain path, the glacier treks level 4');
check(routes['hampta-pass'].line.length > 100 && Math.abs(routes['hampta-pass'].top - 4287) < 60, 'the Hampta line crosses the pass at its published height');
check(Math.abs(by('triund').highPoint.m - 2850) < 60 && by('everest-base-camp').highPoint.m === 5545, 'Triund and Everest Base Camp have their known heights');
check(['kalpeshwar-rudranath', 'panch-kedar-circuit'].every(i => { const p = routes[i].points.find(p => p.name === 'Rudranath'); return Math.abs(p.m - 3600) < 100; }), 'Rudranath is at the temple, not at the bridge "Dumak to Rudranath" below it');
check((p => p.indexOf('Panar') >= 0 && p.indexOf('Panar') < p.indexOf('Rudranath'))(routes['kalpeshwar-rudranath'].points.map(p => p.name)), 'the Kalpeshwar line reaches the Panar camp before Rudranath, as its day plan does');
check(by('kuari-pass').line === 'mapped' && Math.abs(routes['kuari-pass'].points.find(p => p.name === 'Kuari Pass').m - 3815) < 60, 'the Kuari Pass line crosses the pass on the mapped trail, not a slope south of it');
check((d => d.top < 4600 && d.sleep.m < 4600 && routes['manaslu-circuit'].points[0].m < 800)(routes['manaslu-circuit'].days.rows.find(d => d.to === 'Dharamsala')), 'the Manaslu Circuit starts in the valley at Soti Khola and sleeps at Dharamsala before Larkya La');
check((d => d.top > 5600 && d.top < 5750)(routes['dolpo-to-mustang'].days.rows.find(d => d.to === 'Camp below the pass')) && routes['dolpo-to-mustang'].gaps.length > 0, 'Dolpo to Mustang crosses the Ghami pass near its published 5,694 m and marks that stretch as unmapped');
check([['kang-la', 'Kang La Base Camp', 5000], ['dhumdhar-kandi-pass', 'Camp 2', 5100], ['kalindi-khal', 'Kalindi Base Camp', 5750], ['dolpo-to-mustang', 'High Camp', 5550]].every(([id, camp, limit]) => routes[id].days.rows.find(d => d.to === camp).top < limit), 'the last camp before a pass is not placed behind it');
const shown = T.filter(t => t.shown);
check(shown.length >= 50 && shown.length <= 70, `the game shows about 60 treks (${shown.length}), the rest stay hidden`);
check(['kgl', 'tarsar-marsar', 'gaumukh-tapovan', 'kedartal'].every(i => by(i).shown && by(i).status === 'closed' && by(i).closure.text), 'closed treks the owner wants are shown, with the reason for their stamp');
every(shown, t => (t.line === 'mapped' || t.line === 'mostly') && t.nights && t.season.length && t.sources.length, 'every trek the game shows has a real trail, a day plan, months and a source');
every(T.filter(t => t.line === 'approximate'), t => t.verified && routes[t.id].days.rows.every(d => !d.sleep || !d.sleep.publishedM || Math.abs(d.sleep.m - d.sleep.publishedM) <= 60), 'an approximate line has its height confirmed twice and every camp within 60 m of the published height');
const placed = fs.readFileSync(path.join(__dirname, '../tools/trek/catalog/waypoints.txt'), 'utf8').trim().split('\n').flatMap(row => {
  const [id, , all] = row.split('|');
  return all.split(';').map(x => /^\s*(.+)@([\d.]+),([\d.]+)[!~]$/.exec(x)).filter(m => m && m[1] !== '-' && routes[id]).map(m => ({ id: id + ' ' + m[1], r: routes[id], name: m[1], at: [+m[3], +m[2]] }));
});
every(placed, w => w.r.points.some(p => p.name === w.name && metres(w.r.pts[p.i], w.at) < 260), `the ${placed.length} places we set by hand are where we set them on the line`);
const top = (id, name) => routes[id].points.find(p => p.name === name) || {};
check(routes['ranthan-kharak'].points[0].name === 'Gogina' && Math.abs(top('ranthan-kharak', 'Ranthan Top').m - 3928) < 60, 'Ranthan Kharak starts in Gogina and reaches its top at the published height, not a ridge 30 km away');
check(routes['phulara-ridge'].pts.every(p => p[1] < 31.09) && Math.abs(routes['phulara-ridge'].top - 3734) < 60, 'Phulara Ridge lies south of Sankri, at its published height');
check(Math.abs(top('biafo-hispar-snow-lake', 'Hispar La').m - 5151) < 60, 'the Snow Lake trek crosses Hispar La at its published height');
const flags = read('trek-summits.json').summits, walks = flags.filter(f => f.kind === 'walk'), climbs = flags.filter(f => f.kind === 'climb');
check(walks.length >= 7 && climbs.length >= 8 && walks.length + climbs.length === flags.length && new Set(flags.map(f => f.id)).size === flags.length, `${walks.length} walk-up tops and ${climbs.length} climbing peaks get a flag`);
every(walks, f => by(f.trek).shown && routes[f.trek].pts.some(p => metres(p, f.lonLat) < 300), 'every walk-up flag stands on the trail of a trek the game shows');
every(climbs, f => f.trek === null && f.m > 5000, 'climbing peaks stay apart from the treks');
every(flags, f => (f.status === 'closed') === !!(f.closure && f.closure.text && /^https:/.test(f.closure.source)), 'a closed summit says why, with a source');
check(flags.find(f => f.id === 'stok-kangri').status === 'closed', 'Stok Kangri is closed');
check(by('aancha-top').start === 'Ranachatti' && by('aancha-top').line !== 'mapped', 'Aancha Top starts in the Yamunotri valley, not at Lohajung');
check(routes['nandi-kund'].points.at(-1).m < 2300 && !routes['manimahesh-lake'].points.some(p => p.name === 'Dhancho'), 'the Nandi Kund line ends in Urgam village, and no trail sign stands in for Dhancho');
check(!by('georgia-atsunta-pass'), 'no trek from another mountain range');
console.log(fails ? `\n${fails} failed` : '\ntrek-catalog: all passed');
process.exit(fails ? 1 : 0);
