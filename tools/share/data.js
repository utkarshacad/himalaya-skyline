// Reads the viewpoints, the loader's contour data and the postcard credits straight out of the game's own files, so the cards never drift from the game.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
// since the file split (PR 66) the data lives in src/topo-data.js (VIEWPOINTS, TOPO) and src/landing.js (CARDS)
const topoSrc = fs.readFileSync(path.join(ROOT, 'src', 'topo-data.js'), 'utf8');
const landingSrc = fs.readFileSync(path.join(ROOT, 'src', 'landing.js'), 'utf8');
const topo = Function(topoSrc.slice(topoSrc.indexOf('const TOPO =')).replace(/^const TOPO =/, 'return ').replace(/;\s*$/, ';').split('\n')[0])();
const start = topoSrc.indexOf('const VIEWPOINTS = [');
let i = topoSrc.indexOf('[', start), depth = 0, j = i;
for (; j < topoSrc.length; j++) { const c = topoSrc[j]; if (c === '[') depth++; else if (c === ']' && --depth === 0) break; }
const VIEWPOINTS = Function('return ' + topoSrc.slice(i, j + 1))();
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
function toTopo(lat, lon) {
  const [w0, s0, e0, n0] = topo.bbox;
  return [(lon - w0) / (e0 - w0) * topo.w, (merc(n0) - merc(lat)) / (merc(n0) - merc(s0)) * topo.h];
}
// photo credits of the postcards (Wikimedia Commons), shown small on cards that use the photo
const CREDITS = {};
for (const m of landingSrc.matchAll(/^\s*(\w+):\s*\{ img: '([^']+)', credit: '([^']+)', lic: '([^']+)'/gm)) CREDITS[m[1]] = { img: m[2], by: m[3].split(' by ').pop(), lic: m[4] };
module.exports = { ROOT, topo, VIEWPOINTS, toTopo, CREDITS };
