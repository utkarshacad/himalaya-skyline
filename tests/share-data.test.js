// tools/share/data.js feeds the link-preview cards. It broke silently when index.html was split (PR 66) and stayed
// broken until 22 Dec. This checks, without a browser, that it still finds the viewpoints, the contour data and the credits.
const D = require('../tools/share/data.js');
let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
console.log('share-data: card data comes from the split files');
check(D.VIEWPOINTS.length >= 6 && D.VIEWPOINTS.every((v) => v.id && Number.isFinite(v.lat) && Number.isFinite(v.lon)), D.VIEWPOINTS.length + ' viewpoints with positions');
check(D.topo.w === 1000 && Array.isArray(D.topo.bbox) && D.topo.bbox.length === 4 && Object.keys(D.topo.levels).length > 0, 'contour data has a size, a box and levels');
const [x, y] = D.toTopo(28, 84);
check(x > 0 && x < D.topo.w && y > 0 && y < D.topo.h, 'a point in the range lands inside the contour sheet');
const missing = D.VIEWPOINTS.filter((v) => !(D.CREDITS[v.id] && D.CREDITS[v.id].img && D.CREDITS[v.id].by)).map((v) => v.id);
check(missing.length === 0, 'every viewpoint has a postcard photo and its author' + (missing.length ? '; missing: ' + missing.join(', ') : ''));
console.log(fails ? fails + ' failure(s)' : 'PASS');
process.exit(fails ? 1 : 0);
