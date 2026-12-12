// Reads the viewpoints and the loader's contour data straight out of index.html, so the cards never drift from the game.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const topo = JSON.parse(html.match(/<script type="application\/json" id="topo-data">([\s\S]*?)<\/script>/)[1]);
const start = html.indexOf('const VIEWPOINTS = [');
let i = html.indexOf('[', start), depth = 0, j = i;
for (; j < html.length; j++) { const c = html[j]; if (c === '[') depth++; else if (c === ']' && --depth === 0) break; }
const VIEWPOINTS = Function('return ' + html.slice(i, j + 1))();
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
function toTopo(lat, lon) {
  const [w0, s0, e0, n0] = topo.bbox;
  return [(lon - w0) / (e0 - w0) * topo.w, (merc(n0) - merc(lat)) / (merc(n0) - merc(s0)) * topo.h];
}
// photo credits of the postcards (Wikimedia Commons), shown small on cards that use the photo
const CREDITS = {};
for (const m of html.matchAll(/^\s*(\w+):\s*\{ img: '([^']+)', credit: '([^']+)', lic: '([^']+)'/gm)) CREDITS[m[1]] = { img: m[2], by: m[3].split(' by ').pop(), lic: m[4] };
module.exports = { ROOT, html, topo, VIEWPOINTS, toTopo, CREDITS };
