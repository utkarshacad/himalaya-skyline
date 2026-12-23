// 23 Dec 2026 (owner's iPhone, in a private tab): needles and leopard spots all over the mountains. Heights are stored as
// the red, green and blue of a picture, and the app read them back through a canvas. Safari's fingerprinting protection
// adds noise to every canvas read-back (WebKit, CanvasNoiseInjection.cpp), and one step of red is 256 m.
// Here every canvas read, on the page and in the workers, gets the same kind of noise; the heights must not change.
const H = require('./harness');
const { PNG } = require('pngjs');

// runs in the page before its own scripts: spoils the page's canvases, and puts the same code in front of every worker's
const noisy = () => {
  const noise = () => {
    const spoil = (P) => { if (!P) return; const o = P.prototype.getImageData; P.prototype.getImageData = function (...a) { const im = o.apply(this, a), d = im.data; self.__reads = (self.__reads || 0) + 1;
      // as WebKit does: the step (up to 3) is a hash of the pixel's own colour, the same step for all its channels
      for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { let h = Math.imul(d[i] + 256 * d[i + 1] + 65536 * d[i + 2] + 77, 2654435761) >>> 0; const n = (h >>> 8) % 7 - 3; for (let k = 0; k < 4; k++) d[i + k] = d[i + k] + n; }
      return im; }; };
    spoil(self.CanvasRenderingContext2D); spoil(self.OffscreenCanvasRenderingContext2D);
  };
  noise();
  const B = window.Blob, src = '(' + noise + ')();\n'; window.Blob = class extends B { constructor(parts, o) { super(o && /javascript/.test(o.type) ? [src, ...parts] : parts, o); } };
};
// true heights of a tile, decoded here in Node
const tiles = new Map();
async function truth(z, x, y) {
  const k = `${z}/${x}/${y}`; if (tiles.has(k)) return tiles.get(k);
  const { data: d } = PNG.sync.read(Buffer.from(await (await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${k}.png`)).arrayBuffer()));
  const h = Float32Array.from({ length: 65536 }, (_, i) => d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768); tiles.set(k, h); return h;
}
const worst = (a, b) => { let m = 0; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };

H.run('exact heights: a browser that adds noise to canvas reads cannot bend the mountains', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra&perf', theme: 'light', init: noisy });
  keep(browser);
  // the noise is really there, or this test proves nothing
  const reads = await page.evaluate(() => HSPerf.canvasReads());
  H.check(/changed/.test(reads), `the noise is there, and the phone report would say so (${reads})`);

  // ---- the home map's ground ----
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 60000 });
  const all = await page.evaluate(() => { const t = window.__terra, hs = t.heights; let lo = 1e9, hi = -1e9; for (let i = 0; i < hs.length; i++) { lo = Math.min(lo, hs[i]); hi = Math.max(hi, hs[i]); }
    return { lo, hi }; });
  H.check(all.hi < 8849 && all.lo > -400, `the overview's heights run from ${all.lo | 0} to ${all.hi | 0} m`);
  // ---- streamed tiles ----
  const got = await page.evaluate(async () => { const t = window.__terra, want = [[12, 3037, 1716], [12, 3036, 1717], [10, 759, 429], [8, 189, 107]]; t.tiles.want(want.map(([z, x, y]) => ({ z, x, y })));
    for (let i = 0; i < 300 && !want.every(([z, x, y]) => t.tiles.get(z, x, y)); i++) await new Promise((r) => setTimeout(r, 100));
    return want.map(([z, x, y]) => { const v = t.tiles.get(z, x, y), p = v && v.px; return { z, x, y, h: p ? Array.from({ length: 65536 }, (_, i) => p[i * 4] * 256 + p[i * 4 + 1] + p[i * 4 + 2] / 256 - 32768) : null }; }); });
  for (const g of got) { const d = g.h ? worst(g.h, await truth(g.z, g.x, g.y)) : NaN; H.check(d === 0, `map tile ${g.z}/${g.x}/${g.y} holds the true heights (worst error ${d} m)`); }
  // ---- the panorama ----
  const pano = await page.evaluate(async () => Array.from(await loadTile(12, 3037, 1716)));
  const pd = worst(pano, await truth(12, 3037, 1716)); H.check(pd === 0, `a panorama tile holds the true heights (worst error ${pd} m)`);
  // ---- the bundled heights against the tile they were made from (every 2nd texel, or all once the full-size file is in) ----
  const ov = await page.evaluate(() => { const t = window.__terra, m = t.mos, n = t._hw / (m.x1 + 1 - m.x0), ox = (94 - m.x0) * n, oy = (53 - m.y0) * n, h = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h.push(t.heights[(oy + y) * t._hw + ox + x]); return { h, n }; });
  const z7 = await truth(7, 94, 53), k = 256 / ov.n, od = worst(ov.h, Array.from({ length: ov.n * ov.n }, (_, i) => z7[Math.floor(i / ov.n) * k * 256 + i % ov.n * k]));
  H.check(od <= 1, `the overview around Everest is the real one (worst difference ${od.toFixed(1)} m)`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
