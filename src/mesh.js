// Polar terrain mesh (v3): a grid of azimuth columns x geometric distance rings around the viewer,
// in a local east-north-up frame (metres); the GPU projects it. Runs on the page and in the worker.
var MESH_COLS = 2048, MESH_ROWS = 600, MESH_D0 = 12, MESH_MAXD = 235000;
function meshRings(rows, d0, maxD) {
  const r = new Float32Array(rows), k = Math.log(maxD / d0) / (rows - 1);
  for (let i = 0; i < rows; i++) r[i] = d0 * Math.exp(k * i);
  return r;
}
// rows r0..r1-1 of the mesh: pos (east, north, height; float) and attr (6 × int16 per vertex):
// nx·32767, ny·32767, conv·2000, rel (m), floor (m, the local valley floor), 0.
// Each vertex stays on its column's ray but moves to the highest of 5 points inside its ring cell
// (rings[r]·q^±½), so crests and summits between two rings are never cut off the skyline.
// Missing heights are written as h = −1e4 with rel = −32768, so the shader drops them and nothing is NaN.
function buildPolarMesh(levels, vp, o) {
  const cols = o.cols || MESH_COLS, rows = o.rows || MESH_ROWS, d0 = o.d0 || MESH_D0, maxD = o.maxD || MESH_MAXD;
  const r0 = o.r0 || 0, r1 = o.r1 == null ? rows : o.r1, n = (r1 - r0) * cols;
  const rings = meshRings(rows, d0, maxD);
  const pos = new Float32Array(n * 3), attr = new Int16Array(n * 6);
  const i16 = (v) => v > 32767 ? 32767 : v < -32767 ? -32767 : Math.round(v);
  const LOW = new Float64Array(3);
  const SIN = new Float64Array(cols), COS = new Float64Array(cols);
  for (let c = 0; c < cols; c++) { const az = 2 * Math.PI * c / cols; SIN[c] = Math.sin(az); COS[c] = Math.cos(az); }
  const RD = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, -.7], [.7, -.7], [-.7, .7]];
  const lat0 = vp.lat, lon0 = vp.lon, q = Math.sqrt(rings[1] / rings[0]);
  const SUB = [1, Math.pow(q, -0.75), Math.pow(q, -0.375), Math.pow(q, 0.375), Math.pow(q, 0.75)];
  for (let r = r0; r < r1; r++) {
    const dr = rings[r], e = dr < 7000 ? 70 : dr < 20000 ? 140 : dr < 72000 ? 280 : 560, e2 = e * 2.5, R = Math.max(1200, 0.06 * dr), RF = Math.max(1500, 0.08 * dr);
    const nSub = r === 0 || r === rows - 1 ? 1 : 5;        // the first and last rings stay exact
    for (let c = 0; c < cols; c++) {
      const i = (r - r0) * cols + c, s = SIN[c], co = COS[c];
      let d = dr, h = NaN;
      for (let k = 0; k < nSub; k++) {
        const dk = dr * SUB[k], la = lat0 + dk * co / K_DEG, lo = lon0 + dk * s / (K_DEG * Math.cos(la * 0.017453292519943295));
        const hk = elevAt(levels, lo, la, dk);
        if (hk === hk && !(hk <= h)) { h = hk; d = dk; }
      }
      const lat = lat0 + d * co / K_DEG, cl = Math.cos(lat * 0.017453292519943295), lon = lon0 + d * s / (K_DEG * cl);
      const dLon = 1 / (K_DEG * cl), dLat = 1 / K_DEG;
      pos[i * 3] = d * s; pos[i * 3 + 1] = d * co;
      if (h !== h) { pos[i * 3 + 2] = -1e4; attr[i * 6 + 3] = -32768; continue; }
      pos[i * 3 + 2] = h;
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
      for (let j = 0; j < 8; j++) { const v = elevAt(levels, lon + RD[j][0] * R * dLon, lat + RD[j][1] * R * dLat, d); if (v === v) { sum += v; k++; } }
      attr[i * 6 + 3] = k ? Math.max(-32000, Math.min(32000, Math.round(h - sum / k))) : 0;
      // the local valley floor: the mean of the 3 lowest of 16 samples on two rings (RF and RF/2), never above the vertex
      LOW[0] = LOW[1] = LOW[2] = h;
      for (let j = 0; j < 16; j++) {
        const rr = j < 8 ? RF : RF * 0.5, v = elevAt(levels, lon + RD[j & 7][0] * rr * dLon, lat + RD[j & 7][1] * rr * dLat, d);
        if (v === v && v < LOW[2]) { if (v < LOW[0]) { LOW[2] = LOW[1]; LOW[1] = LOW[0]; LOW[0] = v; } else if (v < LOW[1]) { LOW[2] = LOW[1]; LOW[1] = v; } else LOW[2] = v; }
      }
      attr[i * 6 + 4] = i16((LOW[0] + LOW[1] + LOW[2]) / 3);
      if (o.sun) attr[i * 6 + 5] = bakeLight(levels, lon, lat, h, d, e, dLon, dLat, o.sun);
    }
  }
  return { cols, rows, r0, r1, rings, pos, attr };
}
// Baked light (prototype): soft cast shadow toward the sun + ambient occlusion from 8 horizon directions,
// worked out once per viewpoint while the mesh is built. Packed: shadow·127 in the high byte, AO·255 in the low.
var BAKE_PEN = 0.06;   // penumbra half-width (rad, ~2°): soft shadow edges
var AO_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7071, .7071], [-.7071, -.7071], [.7071, -.7071], [-.7071, .7071]];
function bakeLight(levels, lon, lat, h, d, e, dLon, dLat, sun) {
  const sx = Math.sin(sun[0]), sy = Math.cos(sun[0]), te = Math.tan(sun[1]);
  let sh = 1, s = Math.max(60, e * 0.8);
  const sMax = Math.min(45000, 7000 / Math.max(te, 0.05));
  while (s < sMax && sh > 0.002) {
    const t = elevAt(levels, lon + sx * s * dLon, lat + sy * s * dLat, d);
    if (t === t) { const a = Math.atan2(t - h - s * te, s); sh = Math.min(sh, Math.max(0, Math.min(1, 0.5 - a / (2 * BAKE_PEN)))); }
    s *= 1.18;
  }
  const R = [e * 1.5, e * 4, e * 10, e * 24];
  let occ = 0;
  for (let j = 0; j < 8; j++) {
    let best = 0;
    for (let k = 0; k < 4; k++) {
      const t = elevAt(levels, lon + AO_DIRS[j][0] * R[k] * dLon, lat + AO_DIRS[j][1] * R[k] * dLat, d);
      if (t === t) best = Math.max(best, (t - h) / Math.hypot(t - h, R[k]));
    }
    occ += best;
  }
  const ao = 1 - occ / 8;
  return Math.round(sh * 127) * 256 + Math.round(Math.max(0, Math.min(1, ao)) * 255);
}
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
function elevAtPolar(levels, vp, pts) {
  return pts.map(([az, d]) => { const [la, lo] = geoFrom(vp.lat, vp.lon, az, d); return elevAt(levels, lo, la, d); });
}
