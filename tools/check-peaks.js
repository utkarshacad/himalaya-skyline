#!/usr/bin/env node
// Checks assets/data/peaks.json against the terrain: every summit should sit on (or very near) the highest
// ground around it. For each peak it reads Terrarium height tiles at z12 (about 33 m a pixel here), finds the
// highest pixel within 1.5 km, and reports how far that is from the listed point and how its height compares.
// Terrarium (SRTM-based) heights run low on sharp Himalayan summits, often by 50-250 m, so only big gaps matter.
//
//   node tools/check-peaks.js            (needs curl and tests/node_modules/pngjs: cd tests && npm i)
//
// Tiles are cached in /tmp/terrarium-z12. Exit code 1 if any peak is more than 1 km off its summit, unless its
// coordNote starts with "source point kept" (a checked point next to a higher neighbour, or a gap in the terrain).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { PNG } = require(path.join(__dirname, '../tests/node_modules/pngjs'));
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/data/peaks.json'), 'utf8'));
const Z = 12, N = 1 << Z, CACHE = '/tmp/terrarium-z12', R = 1500;
fs.mkdirSync(CACHE, { recursive: true });
const tiles = new Map();
function tile(x, y) {
  const k = x + '/' + y;
  if (!tiles.has(k)) {
    const f = path.join(CACHE, `${x}_${y}.png`);
    if (!fs.existsSync(f)) execFileSync('curl', ['-sf', '-m', '30', '-o', f, `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`]);
    tiles.set(k, PNG.sync.read(fs.readFileSync(f)));
  }
  return tiles.get(k);
}
const px = (lon) => (lon + 180) / 360 * N * 256;
const py = (lat) => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N * 256; };
function elev(gx, gy) {
  const t = tile(Math.floor(gx / 256), Math.floor(gy / 256)), i = ((gy & 255) * 256 + (gx & 255)) * 4;
  return t.data[i] * 256 + t.data[i + 1] + t.data[i + 2] / 256 - 32768;
}
let bad = 0;
const rows = [];
for (const p of [...data.peaks, ...data.viewpoints.map(v => ({ ...v, vp: true }))]) {
  const cx = Math.floor(px(p.lon)), cy = Math.floor(py(p.lat));
  const mpp = 40075016.7 * Math.cos(p.lat * Math.PI / 180) / (N * 256), r = Math.ceil(R / mpp);
  let best = -1e9, bx = cx, by = cy;
  if (!p.vp) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r) continue;
    const e = elev(cx + dx, cy + dy); if (e > best) { best = e; bx = cx + dx; by = cy + dy; }
  }
  const here = elev(cx, cy), off = Math.hypot(bx - cx, by - cy) * mpp;
  const flag = p.vp ? '' : off > 1000 && !/^source point kept/.test(p.coordNote || '') ? 'OFF' : off > 1000 ? 'note' : off > 400 || p.height - best > 300 ? 'check' : 'ok';
  if (flag === 'OFF') bad++;
  rows.push([p.vp ? 'viewpoint' : 'tier ' + p.tier, p.id, p.height, Math.round(here), p.vp ? '' : Math.round(best), p.vp ? '' : Math.round(off), flag]);
}
const head = ['kind', 'id', 'listed m', 'terrain at point', 'highest within 1.5 km', 'offset m', ''];
const w = head.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i]).length)));
for (const r of [head, ...rows]) console.log(r.map((c, i) => String(c).padEnd(w[i])).join('  '));
console.log(bad ? `\n${bad} peak(s) more than 1 km from their summit` : '\nall peaks within 1 km of their summit');
process.exit(bad ? 1 : 0);
