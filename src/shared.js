// Code shared by the page and the render worker.
// Loaded on the page as <script src> and importScripted into the render worker (see makeWorker).
// Declare shared globals with var so the same code works in both scopes.
var R_EARTH = 6371000, K_DEG = 111320, REFR = 0.13, CURV = (1 - REFR) / (2 * R_EARTH);
var LUT = null, LUT_LAT0 = 0, LUT_STEP = 0.0005, LUT_N = 0;
function mercN(lat) { const p = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + p / 2)); }
function buildLUT(lat0) {
  LUT_LAT0 = lat0 - 4; LUT_N = Math.ceil(8 / LUT_STEP) + 2; LUT = new Float64Array(LUT_N);
  for (let i = 0; i < LUT_N; i++) LUT[i] = mercN(LUT_LAT0 + i * LUT_STEP);
}
function mercFast(lat) {
  const f = (lat - LUT_LAT0) / LUT_STEP, i = f | 0;
  if (!LUT || i < 0 || i >= LUT_N - 1) return mercN(lat);
  const t = f - i; return LUT[i] * (1 - t) + LUT[i + 1] * t;
}
function sampleLevel(L, lon, lat) {
  if (L.idx) return sampleBlocks(L, lon, lat);
  const gx = (lon + 180) / 360 * L.W - L.x0;
  const gy = (1 - mercFast(lat) / Math.PI) / 2 * L.W - L.y0;
  if (gx < 0 || gy < 0 || gx >= L.w - 1 || gy >= L.h - 1) return NaN;
  const ix = gx | 0, iy = gy | 0, fx = gx - ix, fy = gy - iy, i = iy * L.w + ix, d = L.data, w = L.w;
  return (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + w] * (1 - fx) + d[i + w + 1] * fx) * fy;
}
// A level from a ground pack (src/ground.js): only some 64 px blocks are there, each kept with one more row and column, so
// a lookup never leaves its block. Its pixels are read at their centres (x0, y0 hold the half pixel). A missing block is NaN.
function sampleBlocks(L, lon, lat) {
  const gx = (lon + 180) / 360 * L.W - L.x0, gy = (1 - mercFast(lat) / Math.PI) / 2 * L.W - L.y0;
  if (!(gx >= 0 && gy >= 0)) return NaN;
  const ix = gx | 0, iy = gy | 0, bx = ix >> 6, by = iy >> 6;
  if (bx >= L.nbx || by >= L.nby) return NaN;
  const o = L.idx[by * L.nbx + bx]; if (o < 0) return NaN;
  const fx = gx - ix, fy = gy - iy, d = L.data, i = o * 4225 + (iy & 63) * 65 + (ix & 63);
  return ((d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + 65] * (1 - fx) + d[i + 66] * fx) * fy) * L.q - 500;
}
// one pixel of such a level, NaN where its block is missing
function blockPixel(L, x, y) { const o = L.idx[(y >> 6) * L.nbx + (x >> 6)]; return o < 0 ? NaN : L.data[o * 4225 + (y & 63) * 65 + (x & 63)] * L.q - 500; }
function elevAt(levels, lon, lat, dist) {
  for (let k = 0; k < levels.length; k++) {
    const L = levels[k];
    if (dist <= L.maxD) {
      const v = sampleLevel(L, lon, lat);
      if (v === v) {
        // fade into the next (coarser) level over the last 20 % so no seam shows as a shading band
        const f0 = L.maxD * 0.8, N = levels[k + 1];
        if (dist > f0 && N) { const v2 = sampleLevel(N, lon, lat); if (v2 === v2) { const t = (dist - f0) / (L.maxD - f0); return v + (v2 - v) * t; } }
        return v;
      }
    }
  }
  const last = levels[levels.length - 1]; const v = sampleLevel(last, lon, lat);
  return v === v ? v : NaN;
}
function geoFrom(lat0, lon0, az, d) {
  const lat = lat0 + d * Math.cos(az) / K_DEG;
  const lon = lon0 + d * Math.sin(az) / (K_DEG * Math.cos(lat * Math.PI / 180));
  return [lat, lon];
}
function azDist(lat0, lon0, lat, lon) {
  const dy = (lat - lat0) * K_DEG, dx = (lon - lon0) * K_DEG * Math.cos(lat * Math.PI / 180);
  let az = Math.atan2(dx, dy); if (az < 0) az += Math.PI * 2;
  return [az, Math.hypot(dx, dy)];
}
// true if nothing between viewer and target rises above the sight line. slack (radians): how far it may, as the height tiles
// shave summits off; below 0, by how much the top has to clear it
function lineOfSight(levels, vp, az, dTarget, hTarget, slack = 0.0006) {
  const angT = Math.atan2(hTarget - dTarget * dTarget * CURV - vp.eye, dTarget);
  let d = 60;
  while (d < dTarget * 0.985 - 150) {
    const [la, lo] = geoFrom(vp.lat, vp.lon, az, d);
    const h = elevAt(levels, lo, la, d);
    if (h === h && Math.atan2(h - d * d * CURV - vp.eye, d) > angT + slack) return false;
    d += Math.max(20, d * 0.004);
  }
  return true;
}
// For a top that lineOfSight calls hidden: the crest that hides it, if that is the same mountain. The same mountain means
// close to the top, with no saddle between them deeper than OWN_SADDLE. Nuptse's top stands 1.3 km behind the wall one
// sees from Kala Patthar, and the ground between them drops 26 m. Null: another mountain is in the way.
var OWN_NEAR = 2500, OWN_SADDLE = 150;
function ownRidge(levels, vp, az, dTarget, hTarget) {
  const ground = (d) => { const [la, lo] = geoFrom(vp.lat, vp.lon, az, d); return elevAt(levels, lo, la, d); };
  let best = -Infinity, crest = null;
  for (let d = 60; d < dTarget; d += Math.max(20, d * 0.004)) {
    const h = ground(d), t = Math.atan2(h - d * d * CURV - vp.eye, d);
    if (h === h && t > best) { best = t; crest = { az, d, h }; }
  }
  if (!crest || dTarget - crest.d > OWN_NEAR) return null;
  for (let d = crest.d; d < dTarget; d += 30) if (!(ground(d) > Math.min(crest.h, hTarget) - OWN_SADDLE)) return null;
  return crest;
}
// Two listed mountains can share a high ridge (Annapurna and Fang, 2 km and a 70 m dip apart): the crest belongs to the
// nearest listed top. p and peaks carry the sight line's own { az, d } in .los
function crestIsOf(p, crest, peaks) {
  const off = (q) => Math.hypot(q.los.d - crest.d * Math.cos(q.los.az - crest.az), crest.d * Math.sin(q.los.az - crest.az)), mine = off(p);
  return peaks.every((q) => q === p || off(q) >= mine);
}
