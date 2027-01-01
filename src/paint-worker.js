// The painter's share of a terrain worker (?paint, a test version; loaded into the workers by makeWorker in src/pano.js, after mesh.js).
// It turns the terrain the worker already holds, and the finer tiles close by, into what src/pano-paint.js paints from:
//   paint-near  the near sheet: 1536 x 1536 heights of zoom 13, without the needles that faults in the data leave
//   paint-far   the far sheet: 1024 x 1024 heights of zoom 10, and how high the valley mist lies (256 x 256)
//   paint-land  a band of rings of the land's shape
var paintNear = null;
// heights as two bytes, in steps of q metres, the way the shaders read them
function twoBytes(h, q, base) {
  const o = new Uint8Array(h.length * 2);
  for (let i = 0; i < h.length; i++) { const v = Math.max(0, Math.min(65535, Math.round((h[i] - base) / q))); o[i * 2] = v >> 8; o[i * 2 + 1] = v & 255; }
  return o;
}
// zoom z pixel (the game reads the value of a pixel at its corner) -> height from the levels, at a made-up distance that chooses the level
function heightAtPixel(x, y, W, d) { return elevAt(levels, x / W * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / W))) * 180 / Math.PI, d); }
function nearSheet(m) {
  const w = m.w, h = new Float32Array(w * w).fill(NaN), W = 256 * 8192;
  for (const t of m.tiles) for (let y = Math.max(0, m.y0 - t.y), e = Math.min(256, m.y0 + w - t.y); y < e; y++) {
    const a = Math.max(0, m.x0 - t.x), b = Math.min(256, m.x0 + w - t.x); if (b > a) h.set(t.data.subarray(y * 256 + a, y * 256 + b), (t.y + y - m.y0) * w + t.x + a - m.x0);
  }
  for (let i = 0; i < h.length; i++) if (h[i] !== h[i]) { const v = heightAtPixel(m.x0 + i % w, m.y0 + (i / w | 0), W, 0); h[i] = v === v ? v : 0; }
  // a needle: far above all eight spots round it, much more than those differ among themselves. The ground round it takes its place
  const R = 8, ring = [[R, 0], [-R, 0], [0, R], [0, -R], [6, 6], [-6, -6], [6, -6], [-6, 6]].map(([x, y]) => y * w + x), flat = [];
  for (let y = R; y < w - R; y += 2) for (let x = R; x < w - R; x += 2) {
    const i = y * w + x, v = h[i]; if (v < h[i + R] + 150 || v < h[i - R] + 150) continue;
    let hi = -1e9, lo = 1e9, sum = 0; for (const r of ring) { const u = h[i + r]; sum += u / 8; if (u > hi) hi = u; if (u < lo) lo = u; }
    if (v - hi > 150 && v - hi > .9 * (hi - lo)) flat.push([i, sum]);
  }
  for (const [i, v] of flat) for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) h[i + y * w + x] = v;
  return h;
}
// the valley bottoms, and an eighth of the way up their walls: lowest and highest ground within 3.5 km, evened out
function mistSheet(h, w, cell) {
  const n = w >> 2, s = new Float32Array(n * n), R = Math.round(3500 / cell), lo = new Float32Array(n * n), sum = (a, x, y) => a[Math.max(0, Math.min(n - 1, y)) * n + Math.max(0, Math.min(n - 1, x))];
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) s[(y >> 2) * n + (x >> 2)] += h[y * w + x] / 16;
  const half = Array.from({ length: 2 * R + 1 }, (_, i) => Math.floor(Math.sqrt(R * R - (i - R) * (i - R))));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let a = 1e9, b = -1e9;
    for (let j = Math.max(0, y - R); j <= Math.min(n - 1, y + R); j++) { const k = half[j - y + R];
      for (let i = Math.max(0, x - k); i <= Math.min(n - 1, x + k); i++) { const v = s[j * n + i]; if (v < a) a = v; if (v > b) b = v; } }
    lo[y * n + x] = a + Math.max(90, .12 * (b - a));
  }
  const sg = 2500 / cell, K = Math.ceil(sg * 2.5), g = Array.from({ length: 2 * K + 1 }, (_, i) => Math.exp(-((i - K) ** 2) / (2 * sg * sg))), all = g.reduce((a, v) => a + v, 0);
  let cur = lo;
  for (const [dx, dy] of [[1, 0], [0, 1]]) { const o = new Float32Array(n * n); for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) { let v = 0; for (let k = -K; k <= K; k++) v += sum(cur, x + dx * k, y + dy * k) * g[k + K]; o[y * n + x] = v / all; } cur = o; }
  return cur;
}
addEventListener('message', (e) => {
  const m = e.data;
  if (m.cmd === 'paint-near') {
    const h = nearSheet(m), bytes = twoBytes(h, .5, 0); postMessage({ cmd: 'paint', id: m.id, bytes }, [bytes.buffer]);
  } else if (m.cmd === 'paint-far') {
    const w = m.w, W = 256 * 1024, h = new Float32Array(w * w);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const v = heightAtPixel(m.x0 + x + .5, m.y0 + y + .5, W, 30000); h[y * w + x] = v === v ? v : 0; }
    const bytes = twoBytes(h, 1, 0), mist = twoBytes(mistSheet(h, w, m.cell * 4), 1, 0); postMessage({ cmd: 'paint', id: m.id, bytes, mist }, [bytes.buffer, mist.buffer]);
  } else if (m.cmd === 'paint-sheet') {                    // the near sheet, for the land's shape: every worker needs it
    const data = new Float32Array(m.w * m.w); for (let i = 0; i < data.length; i++) data[i] = (m.bytes[i * 2] * 256 + m.bytes[i * 2 + 1]) * .5;
    paintNear = { z: 13, W: 256 * 8192, x0: m.x0, y0: m.y0, w: m.w, h: m.w, maxD: 11000, data };
  } else if (m.cmd === 'paint-land') {
    const M = mesher([paintNear, ...levels], vp, { cols: m.cols, rows: m.rows, maxD: m.maxD }),
      n = m.r1 - m.r0, out = new Uint8Array(n * m.cols * 2), P = new Float32Array(3), line = new Float32Array(m.cols), rings = [];
    for (let r = m.r0; r < m.r1; r++) {
      let lo = 1e9, hi = -1e9, d = 0;
      for (let c = 0; c < m.cols; c++) { M.place(r, c, P, 0); const v = Math.max(0, P[2]); line[c] = v; d += M.dist(); if (v < lo) lo = v; if (v > hi) hi = v; }
      d /= m.cols; const base = Math.floor(lo), q = Math.max((hi - base) / 65000, Math.min(.5, Math.max(.01, d / 25000)));
      rings.push([d, base, q]); out.set(twoBytes(line, q, base), (r - m.r0) * m.cols * 2);
    }
    postMessage({ cmd: 'paint', id: m.id, bytes: out, rings, ground: elevAt([paintNear, ...levels], vp.lon, vp.lat, 0) }, [out.buffer]);
  }
});
