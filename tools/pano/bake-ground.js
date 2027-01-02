// Makes assets/ground/<viewpoint>.bin, the ground packs of src/ground.js: node tools/pano/bake-ground.js <viewpoint>
// Heights: Copernicus GLO-30, read from Mapterhorn's tiles (their z is one less than ours: 512 px a tile). Needs `sharp`
// (npm i sharp, anywhere on NODE_PATH). Tiles are kept in TILE_DIR (default: the system's temp folder).
const fs = require('fs'), path = require('path'), zlib = require('zlib'), os = require('os'), sharp = require('sharp');
const ROOT = path.resolve(__dirname, '../..'), DIR = process.env.TILE_DIR || path.join(os.tmpdir(), 'glo-tiles'); fs.mkdirSync(DIR, { recursive: true });
const rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), game = rd('src/game.js');
const E = new Function(rd('src/shared.js') + rd('src/mesh.js') + game.slice(game.indexOf('function snapHigh('), game.indexOf('// Pre-building a viewpoint')) + rd('src/topo-data.js')
  + ';return { CURV, mercN, buildLUT, elevAt, geoFrom, snapHigh, VIEWPOINTS }')();
// z: our zoom (256 px a tile); disc: all ground this near; maxD: visible ground out to here; q: metres a step
const SPEC = [{ z: 12, disc: 9000, maxD: 50000, q: 0.5 }, { z: 11, disc: 23000, maxD: 150000, q: 1 }, { z: 10, disc: 76000, maxD: 72000, q: 1 }, { z: 9, disc: 243000, maxD: 235000, q: 2 }];
const SLACK = 0.0015, N = 64;                                // ground up to 0.09 degrees behind a ridge is kept too
async function tile(z, x, y) {
  const f = path.join(DIR, `glo-${z}-${x}-${y}.webp`);
  for (let k = 0; !fs.existsSync(f); k++) try {
    const r = await fetch(`https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`, { signal: AbortSignal.timeout(20000) }); if (r.status === 404) return null;
    if (!r.ok) throw new Error('HTTP ' + r.status); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  } catch (e) { if (k > 4) throw e; await new Promise((go) => setTimeout(go, 1000 * (k + 1))); }
  const px = await sharp(fs.readFileSync(f)).removeAlpha().raw().toBuffer(), o = new Float32Array(512 * 512);
  for (let i = 0; i < o.length; i++) o[i] = px[i * 3] * 256 + px[i * 3 + 1] + px[i * 3 + 2] / 256 - 32768;
  return o;
}
async function dense(def, s) {                               // the whole square, every height
  const W = 256 * 2 ** s.z, mpp = 40075016.7 * Math.cos(def.lat * Math.PI / 180) / W, far = Math.max(s.disc, s.maxD), r = far / mpp;
  const cx = (def.lon + 180) / 360 * W, cy = (1 - E.mercN(def.lat) / Math.PI) / 2 * W, a = Math.floor((cx - r) / 512), b = Math.floor((cx + r) / 512), c = Math.floor((cy - r) / 512), d = Math.floor((cy + r) / 512);
  const L = { ...s, W, mpp, cx, cy, px: a * 512, py: c * 512, w: (b - a + 1) * 512, h: (d - c + 1) * 512, x0: a * 512 + 0.5, y0: c * 512 + 0.5 }; L.data = new Float32Array(L.w * L.h).fill(NaN);
  const jobs = []; for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) { const nx = Math.max(x * 512, Math.min(cx, x * 512 + 512)), ny = Math.max(y * 512, Math.min(cy, y * 512 + 512)); if (Math.hypot(nx - cx, ny - cy) <= r) jobs.push([x, y]); }
  await Promise.all(Array.from({ length: 6 }, async () => { while (jobs.length) { const [x, y] = jobs.pop(), t = await tile(s.z - 1, x, y); if (t) for (let k = 0; k < 512; k++) L.data.set(t.subarray(k * 512, k * 512 + 512), (y * 512 - L.py + k) * L.w + x * 512 - L.px); } }));
  return L;
}
(async () => {
  const def = E.VIEWPOINTS.find((v) => v.id === process.argv[2]); E.buildLUT(def.lat);
  const D = []; for (const s of SPEC) D.push(await dense(def, s));
  const sn = E.snapHigh(D, def.lat, def.lon, def.snap, Infinity, true), eye = sn.h + def.eyeAdd;
  for (const L of D) { L.nbx = Math.ceil(L.w / N) - 1; L.nby = Math.ceil(L.h / N) - 1; L.on = new Uint8Array(L.nbx * L.nby);   // the last row and column would lack their extra line
    for (let y = 0; y < L.nby; y++) for (let x = 0; x < L.nbx; x++) { const X = L.px + x * N, Y = L.py + y * N, nx = Math.max(X, Math.min(L.cx, X + N)), ny = Math.max(Y, Math.min(L.cy, Y + N)); if (Math.hypot(nx - L.cx, ny - L.cy) * L.mpp <= L.disc) L.on[y * L.nbx + x] = 1; } }
  // what can be seen: a march along 14,400 directions, over the finest heights there are
  for (let k = 0; k < 14400; k++) { const az = k / 14400 * 2 * Math.PI; let best = -9;
    for (let d = 12; d < 150000; d += Math.max(12, d * 0.0008)) { const g = E.geoFrom(sn.lat, sn.lon, az, d), h = E.elevAt(D, g[1], g[0], d); if (h !== h) continue;
      const a = Math.atan2(h - d * d * E.CURV - eye, d);
      if (a > best - SLACK) for (const L of D) if (d < L.maxD && L.disc < L.maxD) { const x = ((g[1] + 180) / 360 * L.W - L.x0) >> 6, y = ((1 - E.mercN(g[0]) / Math.PI) / 2 * L.W - L.y0) >> 6; if (x >= 0 && y >= 0 && x < L.nbx && y < L.nby) L.on[y * L.nbx + x] = 1; }
      if (a > best) best = a; } }
  // coarse to fine: next to a missing block a level melts into the ones below it, so nothing steps where the detail ends
  const parts = [], levels = [], packed = [];
  for (let l = D.length - 1; l >= 0; l--) {
    const L = D[l], idx = new Int32Array(L.on.length); let n = 0; const missing = (x, y) => x < 0 || y < 0 || x >= L.nbx || y >= L.nby || !L.on[y * L.nbx + x];
    for (let i = 0; i < idx.length; i++) idx[i] = L.on[i] ? n++ : -1;
    const data = new Uint16Array(n * 4225);
    for (let by = 0; by < L.nby; by++) for (let bx = 0; bx < L.nbx; bx++) { const o = idx[by * L.nbx + bx]; if (o < 0) continue;
      const near = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && missing(bx + i, by + j)) near.push([i, j]);
      for (let y = 0; y < 65; y++) for (let x = 0; x < 65; x++) { const X = bx * N + x, Y = by * N + y; let h = L.data[Y * L.w + X], m = 1; if (h !== h) h = 0;
        for (const [i, j] of near) m = Math.min(m, Math.hypot(i < 0 ? x : i > 0 ? N - x : 0, j < 0 ? y : j > 0 ? N - y : 0) / 12);
        if (m < 1 && packed.length) { const lon = (X + L.x0) / L.W * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (Y + L.y0) / L.W))) * 180 / Math.PI, c = E.elevAt(packed, lon, lat, 0); if (c === c) h = c + (h - c) * m; }
        data[o * 4225 + y * 65 + x] = Math.max(0, Math.round((h + 500) / L.q)); } }
    const head = { z: L.z, W: L.W, maxD: L.maxD, x0: L.x0, y0: L.y0, nbx: L.nbx, nby: L.nby, q: L.q }; packed.unshift({ ...head, idx, data }); levels.unshift(head);
    const hi = Buffer.alloc(data.length), lo = Buffer.alloc(data.length);
    for (let i = 0; i < data.length; i++) { const p = i % 4225, x = p % 65, y = (p / 65) | 0, g = x ? (y ? data[i - 1] + data[i - 65] - data[i - 66] : data[i - 1]) : y ? data[i - 65] : 0, d = ((data[i] - g) << 16) >> 16, z = ((d << 1) ^ (d >> 15)) & 65535; hi[i] = z >> 8; lo[i] = z & 255; }
    parts.unshift(Buffer.from(L.on), hi, lo); console.log(def.id, 'z' + L.z, n, 'blocks', (zlib.gzipSync(Buffer.concat([hi, lo]), { level: 9 }).length / 1e6).toFixed(2) + ' MB');
  }
  const head = Buffer.from(JSON.stringify({ id: def.id, source: 'Copernicus GLO-30', levels })), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  const bin = zlib.gzipSync(Buffer.concat([len, head, ...parts]), { level: 9 }); fs.writeFileSync(path.join(ROOT, 'assets/ground', def.id + '.bin'), bin);
  console.log(def.id, 'pack', (bin.length / 1e6).toFixed(2), 'MB');
})();
