// Peak and viewpoint database (assets/data/peaks.json): shape checks, no browser needed.
// Every peak the panoramas name must be in the database (by name or aka), with the same viewpoint in seenFrom.
// Summit positions are checked against the terrain separately: node tools/check-peaks.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const D = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/peaks.json'), 'utf8'));
let fails = 0;
const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };

const TAGS = ['everest', 'k2', 'kangchenjunga', 'lhotse', 'makalu', 'cho-oyu', 'dhaulagiri', 'manaslu', 'nanga-parbat', 'annapurna',
  'gasherbrum-1', 'broad-peak', 'gasherbrum-2', 'shishapangma', 'nanda-devi', 'kamet', 'namcha-barwa', 'rakaposhi'];
const byId = new Map(D.peaks.map(p => [p.id, p]));
check(byId.size === D.peaks.length, `${D.peaks.length} peaks, ids unique`);
check(TAGS.every(id => byId.get(id) && byId.get(id).tier === 1) && D.peaks.filter(p => p.tier === 1).length === 18, 'tier 1 is exactly the 18 tagged peaks');
check(TAGS.filter(id => id !== 'kamet' && id !== 'nanda-devi' && id !== 'namcha-barwa' && id !== 'rakaposhi').every(id => byId.get(id).height >= 8000), 'the 14 eight-thousanders are over 8,000 m');

const vps = new Set(D.viewpoints.map(v => v.id));
for (const p of D.peaks) {
  const bad = [];
  if (!(p.height > 4000 && p.height < 8900)) bad.push('height');
  if (!(p.lat > 26 && p.lat < 37 && p.lon > 70 && p.lon < 96)) bad.push('lat/lon');
  if (!p.range || !Array.isArray(p.country) || !p.country.length) bad.push('range/country');
  if (!Array.isArray(p.local) || p.local.some(l => !l.text || !l.lang)) bad.push('local');
  if (p.firstAscent === null ? !p.status : !/^\d{4}(-\d\d){0,2}$/.test(p.firstAscent.date)) bad.push('firstAscent');
  if (typeof p.line !== 'string' || p.line.length < 30 || p.line.length > 170) bad.push(`line (${p.line && p.line.length} chars)`);
  if (/[—–]/.test(p.line)) bad.push('dash in line');
  if (!p.seenFrom.every(v => vps.has(v))) bad.push('seenFrom');
  if (!p.sources.length || !p.sources.every(s => /^https:\/\//.test(s))) bad.push('sources');
  check(!bad.length, `${p.id}${bad.length ? ': ' + bad.join(', ') : ''}`);
}
for (const v of D.viewpoints) check(v.peaks.every(id => byId.has(id)) && byId.has(v.main) && v.peaks.includes(v.main), `viewpoint ${v.id}: ${v.peaks.length} peaks, main ${v.main}`);

// the game's own viewpoint lists (VIEWPOINTS in src/topo-data.js since the split) must all resolve to a database entry,
// and each game peak must sit near the database summit: the page only snaps peaks within 900 m, so a point further off
// tags the wrong ridge (seven peaks were 2-8 km off until Dec 2026).
const MAX_KM = 1.5;
const topo = fs.readFileSync(path.join(root, 'src/topo-data.js'), 'utf8');
const names = new Map();
for (const p of D.peaks) for (const n of [p.name, ...(p.aka || [])]) names.set(n.toLowerCase(), p);
const km = (lat1, lon1, lat2, lon2) => {
  const r = Math.PI / 180, x = (lon2 - lon1) * r * Math.cos((lat1 + lat2) / 2 * r), y = (lat2 - lat1) * r;
  return 6371 * Math.hypot(x, y);
};
const src = topo.slice(topo.indexOf('const VIEWPOINTS = ['));
const blocks = src.split(/\{ id: '/).slice(1);
check(topo.includes('const VIEWPOINTS = [') && blocks.length >= 6, `found ${blocks.length} game viewpoints in src/topo-data.js`);
for (const block of blocks) {
  const vp = block.slice(0, block.indexOf("'"));
  const inGame = [...block.matchAll(/\['([^']+)', ([\d.]+), ([\d.]+), \d+, '/g)];
  const missing = inGame.filter(m => { const p = names.get(m[1].toLowerCase()); return !p || !p.seenFrom.includes(vp); }).map(m => m[1]);
  check(inGame.length > 0 && !missing.length, `game viewpoint ${vp}: ${inGame.length} peaks found in the database${missing.length ? ', missing ' + missing.join(', ') : ''}`);
  const off = inGame.map(m => { const p = names.get(m[1].toLowerCase()); return p && [m[1], km(+m[2], +m[3], p.lat, p.lon)]; })
    .filter(x => x && x[1] > MAX_KM).map(([n, d]) => `${n} ${d.toFixed(1)} km`);
  check(!off.length, `game viewpoint ${vp}: every peak within ${MAX_KM} km of its summit${off.length ? ', off: ' + off.join(', ') : ''}`);
}
console.log(fails ? `\n${fails} failed` : '\npeaks-data: all passed');
process.exit(fails ? 1 : 0);
