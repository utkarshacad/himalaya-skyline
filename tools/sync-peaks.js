// Copies each panorama peak's position and height from the peak database (assets/data/peaks.json)
// into the game's VIEWPOINTS list (src/topo-data.js), so the database is the one place to fix a peak.
// The game keeps its own copy on purpose: VIEWPOINTS is read synchronously at start-up, and fetching the
// database first would delay the first panorama. tests/peaks-data.test.js fails if the two drift apart.
//
// Used: node tools/sync-peaks.js          (rewrites src/topo-data.js, prints what changed)
//       node tools/sync-peaks.js --check  (changes nothing, exits 1 if anything would change)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const file = path.join(root, 'src/topo-data.js');
const D = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/peaks.json'), 'utf8'));
const byName = new Map();
for (const p of D.peaks) for (const n of [p.name, ...(p.aka || [])]) byName.set(n.toLowerCase(), p);

// 4 decimals = about 10 m, well inside the page's 900 m summit snap
const num = (x) => String(Number(x.toFixed(4)));
const changes = [], unknown = [];
const src = fs.readFileSync(file, 'utf8');
const out = src.replace(/\['([^']+)', ([\d.]+), ([\d.]+), (\d+), '/g, (whole, name, lat, lon, h) => {
  const p = byName.get(name.toLowerCase());
  if (!p) { unknown.push(name); return whole; }
  const next = `['${name}', ${num(p.lat)}, ${num(p.lon)}, ${p.height}, '`;
  if (next !== whole) changes.push(`${name}: ${lat}, ${lon}, ${h} -> ${num(p.lat)}, ${num(p.lon)}, ${p.height}`);
  return next;
});

if (unknown.length) { console.error('not in the database: ' + [...new Set(unknown)].join(', ')); process.exit(1); }
if (process.argv.includes('--check')) {
  if (changes.length) { console.log(changes.join('\n') + `\n${changes.length} peak(s) differ from the database: run node tools/sync-peaks.js`); process.exit(1); }
  console.log('sync-peaks: src/topo-data.js matches the database'); process.exit(0);
}
fs.writeFileSync(file, out);
console.log(changes.length ? changes.join('\n') + `\n${changes.length} peak(s) updated` : 'nothing to change');
