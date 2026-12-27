// Polar terrain mesh (v3): a grid of azimuth columns x geometric distance rings around the viewer,
// in a local east-north-up frame (metres); the GPU projects it. Runs on the page and in the worker.
var MESH_COLS = 2048, MESH_ROWS = 600, MESH_D0 = 12, MESH_MAXD = 235000;
function meshRings(rows, d0, maxD) {
  const r = new Float32Array(rows), k = Math.log(maxD / d0) / (rows - 1);
  for (let i = 0; i < rows; i++) r[i] = d0 * Math.exp(k * i);
  return r;
}
// rows r0..r1-1 of the mesh: pos (east, north, height; float) and attr (6 × int16 per vertex):
// nx·32767, ny·32767, conv·2000, rel (m), floor (m, the local valley floor), baked light (o.sun given, else 0):
// soft cast shadow toward the sun ·127 in the high byte, sky openness (ambient occlusion) ·255 in the low byte.
// Each vertex stays on its column's ray but moves to the highest of 5 points inside its ring cell
// (rings[r]·q^±½), so crests and summits between two rings are never cut off the skyline.
// Missing heights are written as h = −1e4 with rel = −32768, so the shader drops them and nothing is NaN.
function buildPolarMesh(levels, vp, o) {
  const M = mesher(levels, vp, o), { cols, rows, rings } = M, r0 = o.r0 || 0, r1 = o.r1 == null ? rows : o.r1, n = (r1 - r0) * cols;
  const pos = new Float32Array(n * 3), attr = new Int16Array(n * 6);
  for (let r = r0; r < r1; r++) for (let c = 0; c < cols; c++) {
    const i = (r - r0) * cols + c, h = M.place(r, c, pos, i);
    M.look(r, c, M.dist(), h, attr, i, !!o.sun && !(c & 1) && (!(r & 1) || r === r0 || r === r1 - 1));   // the last one: this vertex gets its own baked light
  }
  // The light is soft, so it is worked out on every other column and ring (about 30 m and 1.7 % apart at 10 km) and
  // the rest take the mean of their two neighbours: a quarter of the cost. Rings first (even columns), then columns.
  if (o.sun) {
    for (let r = r0 + 1; r < r1 - 1; r++) if (r & 1) for (let c = 0; c < cols; c += 2) { const i = (r - r0) * cols + c; meanLight(attr, i, i - cols, i + cols); }
    for (let r = r0; r < r1; r++) for (let c = 1; c < cols; c += 2) { const i = (r - r0) * cols + c; meanLight(attr, i, i - 1, (r - r0) * cols + (c + 1) % cols); }
  }
  return { cols, rows, r0, r1, rings, pos, attr };
}
function meanLight(attr, i, a, b) {
  if (attr[i * 6 + 3] === -32768) return;
  const ha = attr[a * 6 + 3] !== -32768, hb = attr[b * 6 + 3] !== -32768, A = attr[a * 6 + 5], B = attr[b * 6 + 5];
  attr[i * 6 + 5] = ha && hb ? ((((A >> 8) + (B >> 8)) >> 1) << 8) + (((A & 255) + (B & 255)) >> 1) : ha ? A : hb ? B : 32767;
}
// The two steps for one vertex: place() finds its spot and height, look() everything the shading needs. They are separate because a
// view from the ground needs the look of the ground it can see only (buildSector)
function mesher(levels, vp, o) {
  const cols = o.cols || MESH_COLS, rows = o.rows || MESH_ROWS, rings = meshRings(rows, o.d0 || MESH_D0, o.maxD || MESH_MAXD);
  const i16 = (v) => v > 32767 ? 32767 : v < -32767 ? -32767 : Math.round(v);
  const LOW = new Float64Array(3), HOR = new Float64Array(8);   // HOR: highest horizon slope per direction (baked light)
  const sun = o.sun, sx = sun ? Math.sin(sun[0]) : 0, sy = sun ? Math.cos(sun[0]) : 0, te = sun ? Math.tan(sun[1]) : 0;
  const sMax = sun ? Math.min(45000, 7000 / Math.max(te, 0.05)) : 0;
  const SIN = new Float64Array(cols), COS = new Float64Array(cols);
  for (let c = 0; c < cols; c++) { const az = 2 * Math.PI * c / cols; SIN[c] = Math.sin(az); COS[c] = Math.cos(az); }
  const RD = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, -.7], [.7, -.7], [-.7, .7]];
  const lat0 = vp.lat, lon0 = vp.lon, q = Math.sqrt(rings[1] / rings[0]);
  const SUB = [1, Math.pow(q, -0.75), Math.pow(q, -0.375), Math.pow(q, 0.375), Math.pow(q, 0.75)];
  let at = 0;                                              // how far out the vertex just placed is
  const feet = elevAt(levels, lon0, lat0, 0);              // the sky shader paints the ground inside the first ring as level: see place()
  function place(r, c, pos, i) {                           // returns its height, NaN where there is none
    const dr = rings[r], s = SIN[c], co = COS[c], nSub = r === 0 || r === rows - 1 ? 1 : 5;   // the first and last rings stay exact
    let d = dr, h = NaN;
    for (let k = 0; k < nSub; k++) {
      const dk = dr * SUB[k], la = lat0 + dk * co / K_DEG, lo = lon0 + dk * s / (K_DEG * Math.cos(la * 0.017453292519943295));
      const hk = elevAt(levels, lo, la, dk);
      if (hk === hk && !(hk <= h)) { h = hk; d = dk; }
    }
    pos[i * 3] = d * s; pos[i * 3 + 1] = d * co; pos[i * 3 + 2] = h !== h ? -1e4 : h; at = d;
    // on a slope that rises from the viewer the first ring stands above that level ground, and the sky showed in between: hang it down to it
    if (r === 0 && h > feet) pos[i * 3 + 2] = feet;
    return h;
  }
  function look(r, c, d, h, attr, i, bk) {
    if (h !== h) { attr[i * 6 + 3] = -32768; return; }
    const dr = rings[r], s = SIN[c], co = COS[c], e = dr < 7000 ? 70 : dr < 20000 ? 140 : dr < 72000 ? 280 : 560, e2 = e * 2.5, R = Math.max(1200, 0.06 * dr), RF = Math.max(1500, 0.08 * dr);
    const lat = lat0 + d * co / K_DEG, cl = Math.cos(lat * 0.017453292519943295), lon = lon0 + d * s / (K_DEG * cl);
    const dLon = 1 / (K_DEG * cl), dLat = 1 / K_DEG;
    // normal from the e-spaced central gradient
    const hE = elevAt(levels, lon + e * dLon, lat, d), hW = elevAt(levels, lon - e * dLon, lat, d);
    const hN = elevAt(levels, lon, lat + e * dLat, d), hS = elevAt(levels, lon, lat - e * dLat, d);
    let gx = 0, gy = 0;
    if (hE === hE && hW === hW) gx = (hE - hW) / (2 * e);
    if (hN === hN && hS === hS) gy = (hN - hS) / (2 * e);
    const inv = 1 / Math.sqrt(gx * gx + gy * gy + 1);
    attr[i * 6] = i16(-gx * inv * 32767); attr[i * 6 + 1] = i16(-gy * inv * 32767);
    // curvature as v2.4: + on ridges and spurs, − in gullies
    const c1 = elevAt(levels, lon + e2 * dLon, lat, d), c2 = elevAt(levels, lon - e2 * dLon, lat, d);
    const c3 = elevAt(levels, lon, lat + e2 * dLat, d), c4 = elevAt(levels, lon, lat - e2 * dLat, d);
    attr[i * 6 + 2] = (c1 === c1 && c2 === c2 && c3 === c3 && c4 === c4) ? i16((4 * h - c1 - c2 - c3 - c4) / e2 * 2000) : 0;
    // relief above the surroundings (mean of 8 samples at radius R)
    let sum = 0, k = 0;
    if (bk) HOR.fill(0);
    for (let j = 0; j < 8; j++) { const v = elevAt(levels, lon + RD[j][0] * R * dLon, lat + RD[j][1] * R * dLat, d); if (v === v) { sum += v; k++; if (bk && v > h) HOR[j] = Math.max(HOR[j], (v - h) / Math.sqrt((v - h) * (v - h) + R * R)); } }
    attr[i * 6 + 3] = k ? Math.max(-32000, Math.min(32000, Math.round(h - sum / k))) : 0;
    // the local valley floor: the mean of the 3 lowest of 16 samples on two rings (RF and RF/2), never above the vertex
    LOW[0] = LOW[1] = LOW[2] = h;
    for (let j = 0; j < 16; j++) {
      const rr = j < 8 ? RF : RF * 0.5, v = elevAt(levels, lon + RD[j & 7][0] * rr * dLon, lat + RD[j & 7][1] * rr * dLat, d);
      if (bk && v === v && v > h) HOR[j & 7] = Math.max(HOR[j & 7], (v - h) / Math.sqrt((v - h) * (v - h) + rr * rr));
      if (v === v && v < LOW[2]) { if (v < LOW[0]) { LOW[2] = LOW[1]; LOW[1] = LOW[0]; LOW[0] = v; } else if (v < LOW[1]) { LOW[2] = LOW[1]; LOW[1] = v; } else LOW[2] = v; }
    }
    attr[i * 6 + 4] = i16((LOW[0] + LOW[1] + LOW[2]) / 3);
    if (bk) attr[i * 6 + 5] = bakeLight(levels, lon, lat, h, d, e, dLon, dLat, sx, sy, te, sMax, HOR);
  }
  return { cols, rows, rings, place, look, dist: () => at };
}
// ---------- not with ?pano=1: the mesh in sectors of columns, stored column by column ----------
// Heights everywhere, but the look and the triangles only for the ground that can be seen from the eye: 14 to 41 % of it at our
// viewpoints. The nearer ground of two columns is one unbroken sheet, so it covers everything between any two of its ring lines: a
// triangle pair is left out when one nearer line stands above all four corners and another lies below them. (Below matters too:
// where the ground falls away from the viewer's feet, the land under the first ring is in sight.) The picture stays the same. all: the look of every vertex, for a raised eye (after the opening).
// pos and attr hold SECTOR + 1 columns: the last one is the next sector's first, so a sector can be drawn from its own buffers.
// index: 16 bit, counted from the sector's first column; start[k]: where column k's triangles begin.
var SECTOR = 64;
function buildSector(levels, vp, o) {
  const M = mesher(levels, vp, o), { cols, rows } = M, c0 = o.c0, n = SECTOR + 2, wrapC = (k) => (c0 - 1 + k + cols) % cols;   // one more column on each side
  const P = new Float32Array(n * rows * 3), A = new Int16Array(n * rows * 6), D = new Float64Array(n * rows), H = new Float64Array(n * rows), T = new Float64Array(n * rows);
  for (let k = 0; k < n; k++) for (let r = 0; r < rows; r++) {
    const i = k * rows + r, h = H[i] = M.place(r, wrapC(k), P, i), d = D[i] = M.dist();
    T[i] = h === h ? (P[i * 3 + 2] - d * d * CURV - o.eye) / d : -1e9;   // how high it stands in the view (a slope)
  }
  const want = new Uint8Array(n * rows), index = new Uint16Array(SECTOR * (rows - 1) * 6), start = new Uint32Array(SECTOR + 1);
  let m = 0;
  for (let k = 0; k < n - 1; k++) {
    const a = k * rows, b = a + rows;
    if (k) start[k - 1] = m;
    let l0, l1, r0, r1, s0, s1, f0, f1, g0, g1;            // nearer lines, left and right end: highest at the left, at the right, in the middle; lowest at the left, at the right
    const begin = () => { l0 = l1 = r0 = r1 = s0 = s1 = -1e9; f0 = f1 = g0 = g1 = 1e9; };
    begin();
    for (let r = 0; r < rows - 1; r++) {
      const x = T[a + r], y = T[b + r], x2 = T[a + r + 1], y2 = T[b + r + 1], hl = Math.max(x, x2), hr = Math.max(y, y2), ll = Math.min(x, x2), lr = Math.min(y, y2);
      const over = (l0 > hl && l1 > hr) || (r0 > hl && r1 > hr) || (s0 > hl && s1 > hr), under = (f0 < ll && f1 < lr) || (g0 < ll && g1 < lr);
      if (!(over && under)) {
        want[a + r] = want[a + r + 1] = want[b + r] = want[b + r + 1] = 1;
        if (k) { const p = a - rows + r, q = p + rows; index[m++] = p; index[m++] = q; index[m++] = p + 1; index[m++] = q; index[m++] = q + 1; index[m++] = p + 1; }
      }
      if (x === -1e9 || y === -1e9) { begin(); continue; }   // missing heights tear the sheet: it starts again behind them
      if (x > l0) { l0 = x; l1 = y; } if (y > r1) { r0 = x; r1 = y; } if (x + y > s0 + s1) { s0 = x; s1 = y; }
      if (x < f0) { f0 = x; f1 = y; } if (y < g1) { g0 = x; g1 = y; }
    }
  }
  start[SECTOR] = m;
  // the baked light of a vertex in between comes from its neighbours, so those are looked at too
  if (o.all) want.fill(1);
  const bk = new Uint8Array(n * rows), lastR = rows - 1;
  if (o.sun) for (let k = 1; k <= SECTOR + 1; k++) for (let r = 0; r < rows; r++) if (want[k * rows + r]) {
    const odd = wrapC(k) & 1;
    for (const kk of odd ? [k - 1, k + 1] : [k]) { const i = kk * rows + r; if (r & 1 && r !== lastR) bk[i - 1] = bk[i + 1] = 1; else bk[i] = 1; }
  }
  for (let k = 0; k < n; k++) for (let r = 0; r < rows; r++) {
    const i = k * rows + r;
    if (H[i] !== H[i]) { A[i * 6 + 3] = -32768; continue; }
    if (o.sun) A[i * 6 + 5] = 32767;                       // until it is looked at: open and unshadowed, so it does not stand out if the eye rises early
    if (bk[i] || (want[i] && k)) M.look(r, wrapC(k), D[i], H[i], A, i, !!bk[i]);
  }
  if (o.sun) for (const odd of [0, 1]) for (let k = 0; k < n; k++) if ((wrapC(k) & 1) === odd) for (let r = 0; r < rows; r++) {
    const i = k * rows + r;
    if (!odd) { if (r & 1 && r !== lastR && bk[i - 1] && bk[i + 1]) meanLight(A, i, i - 1, i + 1); } else if (k && k <= SECTOR && want[i]) meanLight(A, i, i - rows, i + rows);
  }
  return { c0, pos: P.slice(rows * 3), attr: A.slice(rows * 6), index: index.slice(0, m), start };
}
// Baked light, worked out once per viewpoint while the mesh is built (owner's pick 18 Dec: "First light").
// Shadow: march toward the sun; the steepest ridge in the way, against a penumbra of ±3.4° (BAKE_PEN), gives a soft edge.
// Openness: the highest horizon slope in 8 directions at 4 radii; the far two (R, RF) were already sampled for
// relief and valley floor (HOR), so only the near two (gullies) cost new lookups.
var BAKE_PEN = 0.06;
function bakeLight(levels, lon, lat, h, d, e, dLon, dLat, sx, sy, te, sMax, HOR) {
  let sh = 1;
  for (let s = Math.max(60, e); s < sMax && sh > 0.002 && h + s * te < 8900; s *= 1.3) {   // past 8,900 m nothing is higher
    const t = elevAt(levels, lon + sx * s * dLon, lat + sy * s * dLat, d);
    if (t === t && t > h) { const a = Math.atan2(t - h - s * te, s); sh = Math.min(sh, Math.max(0, Math.min(1, 0.5 - a / (2 * BAKE_PEN)))); }
  }
  let occ = 0;
  for (let j = 0; j < 8; j++) {
    let best = HOR[j];
    for (let k = 0; k < 2; k++) {
      const r = k ? e * 4 : e * 1.5, t = elevAt(levels, lon + BAKE_DIRS[j][0] * r * dLon, lat + BAKE_DIRS[j][1] * r * dLat, d);
      if (t === t && t > h) best = Math.max(best, (t - h) / Math.sqrt((t - h) * (t - h) + r * r));
    }
    occ += best;
  }
  const ao = 1 - occ / 8;
  return Math.round(sh * 127) * 256 + Math.round(Math.max(0, Math.min(1, ao)) * 255);   // at most 127·256 + 255 = 32767: fits int16
}
var BAKE_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, -.7], [.7, -.7], [-.7, .7]];
// highest elevation angle along an azimuth (a fine CPU ray march, used to check the GPU skyline)
function skylineAlt(az, eye, maxD) {
  let best = -Infinity, d = 12;
  while (d < maxD) {
    const [la, lo] = geoFrom(vp.lat, vp.lon, az, d), h = elevAt(levels, lo, la, d);
    if (h === h) { const a = Math.atan2(h - d * d * CURV - eye, d); if (a > best) best = a; }
    d += Math.max(4, d * 0.0015);
  }
  return best;
}
// for the small night lights (src/calm.js): the skyline's height angle all round the horizon
function calmSurvey(n, eye, maxD) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const az = i / n * 2 * Math.PI; let best = -1.5;
    for (let d = 30; d < (i % 2 ? 6000 : maxD); d += Math.max(8, d * 0.01)) {   // the far skyline only every other step: the lights keep clear of it
      const [la, lo] = geoFrom(vp.lat, vp.lon, az, d), h = elevAt(levels, lo, la, d); if (h !== h) continue;
      best = Math.max(best, Math.atan2(h - d * d * CURV - eye, d));
    }
    out[i] = best;
  }
  for (let i = 1; i < n; i += 2) out[i] = Math.max(out[i], out[i - 1], out[(i + 1) % n]);
  return out;
}
function elevAtPolar(levels, vp, pts) {
  return pts.map(([az, d]) => { const [la, lo] = geoFrom(vp.lat, vp.lon, az, d); return elevAt(levels, lo, la, d); });
}
