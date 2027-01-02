// Render workers: each draws vertical strips of the 360-degree panorama as a PeakFinder-style line drawing.
// Worker-only: importScripted into the render worker (see makeWorker); not loaded on the page.
let levels = null, vp = null, minGen = 0, busy = false;
const jobs = [];
onmessage = (e) => {
  const m = e.data;
  if (m.cmd === 'init') { levels = m.levels; for (const l of levels) l.data = l.idx ? new Uint16Array(l.n) : new Float32Array(l.w * l.h); vp = m.vp; buildLUT(vp.lat); return; }
  if (m.cmd === 'heights') { levels[m.level].data.set(m.part, m.at); return; }   // the terrain comes in pieces
  if (m.cmd === 'whole') { postMessage({ cmd: 'ready' }); return; }
  if (m.cmd === 'strip') { if (m.gen >= minGen) { jobs.push(m); kick(); } return; }
  if (m.cmd === 'cancel') { minGen = m.gen; for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].gen < minGen) jobs.splice(i, 1); return; }
  if (m.cmd === 'rivers') { postMessage(traceRivers(m)); return; }
  if (m.cmd === 'mesh') {
    const o = buildPolarMesh(levels, vp, m);
    postMessage({ cmd: 'mesh', id: m.id, r0: o.r0, r1: o.r1, pos: o.pos.buffer, attr: o.attr.buffer }, [o.pos.buffer, o.attr.buffer]); return;
  }
  if (m.cmd === 'sector') {
    const o = buildSector(levels, vp, m), pos = m.look ? null : o.pos.buffer, index = m.look ? null : o.index.buffer;   // look: only the shading is new
    postMessage({ cmd: 'sector', id: m.id, c0: o.c0, pos, attr: o.attr.buffer, index, start: o.start }, [o.attr.buffer, ...(pos ? [pos, index] : [])]); return;
  }
  if (m.cmd === 'calm') { const h = calmSurvey(m.n, m.eye, m.maxD); postMessage({ cmd: 'elev', id: m.id, h }, [h.buffer]); return; }
  if (m.cmd === 'skyline') { postMessage({ cmd: 'elev', id: m.id, h: m.azs.map(az => skylineAlt(az, m.eye, m.maxD)) }); return; }
  if (m.cmd === 'elev') { postMessage({ cmd: 'elev', id: m.id, h: elevAtPolar(levels, vp, m.pts) }); return; }
  if (m.cmd === 'los') {
    const v = { lat: vp.lat, lon: vp.lon, eye: m.eye };
    const see = (it) => lineOfSight(levels, v, it.az, it.d, it.h, it.slack) || ownRidge(levels, v, it.az, it.d, it.h);
    postMessage({ cmd: 'los', vis: m.items.map(see) }); return;   // true, the crest seen instead, or null
  }
};
// one strip per macrotask, so 'cancel' messages get through between strips
function kick() { if (!busy) { busy = true; setTimeout(step, 0); } }
function step() {
  let bi = -1;
  for (let i = 0; i < jobs.length; i++) if (bi < 0 || jobs[i].prio < jobs[bi].prio) bi = i;
  if (bi < 0) { busy = false; return; }
  const m = jobs.splice(bi, 1)[0];
  if (m.gen >= minGen) renderStrip(m);
  setTimeout(step, 0);
}

// Front-to-back ray march per column. Each newly visible stretch of terrain is filled with a tone:
// distance haze + sun hillshade (light from the north-west, from the terrain gradient) + a little
// snow. Where terrain reappears after being hidden behind a crest, the crest gets an ink line whose
// weight follows how much ground it hides. Then a per-pixel pass draws height contours (50 m, bold
// every 250 m) from the depth buffer, so they run as continuous lines across the slopes.
function renderStrip(m) {
  const { x0, w, H, ppr, altTop, eye, maxD, T } = m;
  const img = new Uint8ClampedArray(w * H * 4);
  const depth = new Uint16Array(w * H);
  const dep = new Float32Array(w * H).fill(Infinity);
  const lat0 = vp.lat, lon0 = vp.lon;
  const k = m.k || 0.0042, minStep = m.minStep || 8;
  const sky = new Float32Array(H * 3);
  for (let y = 0; y < H; y++) {
    const alt = altTop - (y + 0.5) / ppr;
    const t = Math.pow(Math.max(0, Math.min(1, alt / 0.5)), 0.7);
    for (let c = 0; c < 3; c++) sky[y * 3 + c] = T.skyHor[c] + (T.skyTop[c] - T.skyHor[c]) * t;
  }
  const L0 = T.line[0], L1 = T.line[1], L2 = T.line[2];
  function blend(x, y, a) {
    if (y < 0 || y >= H || a <= 0) return;
    if (a > 1) a = 1;
    const p = (y * w + x) * 4;
    img[p] += (L0 - img[p]) * a; img[p + 1] += (L1 - img[p + 1]) * a; img[p + 2] += (L2 - img[p + 2]) * a;
  }
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lineFade = (d) => (1 - 0.45 * Math.sqrt(d / maxD)) * (1 - smooth(maxD * 0.55, maxD, d));
  const near = T.near, far = T.far, lit = T.lit, shd = T.shadow, snow = T.snow, hor = T.skyHor;
  // sun from the north-west, 40° up (east, north, up)
  const LX = -0.5417, LY = 0.5417, LZ = 0.6428;

  for (let xi = 0; xi < w; xi++) {
    const az = (x0 + xi + 0.5) / ppr, s = Math.sin(az), c = Math.cos(az);
    let top = H, lastD = 0, angTop = 0, prevVis = false, minHid = Infinity, d = 12;
    while (d < maxD) {
      const lat = lat0 + d * c / K_DEG;
      const cl = Math.cos(lat * 0.017453292519943295);
      const lon = lon0 + d * s / (K_DEG * cl);
      const h = elevAt(levels, lon, lat, d);
      if (h === h) {
        const ang = Math.atan2(h - d * d * CURV - eye, d);
        let yi = Math.ceil((altTop - ang) * ppr);
        if (yi < top) {
          if (yi < 0) yi = 0;
          // ---- tone: base by distance, sun hillshade, snow, haze
          const fd = d / maxD, sf = Math.sqrt(fd);
          let r = near[0] + (far[0] - near[0]) * sf, g = near[1] + (far[1] - near[1]) * sf, b = near[2] + (far[2] - near[2]) * sf;
          const e = d < 7000 ? 70 : d < 20000 ? 140 : d < 72000 ? 280 : 560;
          const hE = elevAt(levels, lon + e / (K_DEG * cl), lat, d), hN = elevAt(levels, lon, lat + e / K_DEG, d);
          if (hE === hE && hN === hN) {
            const gx = (hE - h) / e, gy = (hN - h) / e, inv = 1 / Math.sqrt(gx * gx + gy * gy + 1);
            const sh = (-gx * LX - gy * LY + LZ) * inv - LZ;             // >0 faces the sun, <0 in shadow
            const amt = T.shade * (1 - fd * 0.55);
            if (sh > 0) { const q = Math.min(1, sh * 2.1) * amt; r += (lit[0] - r) * q; g += (lit[1] - g) * q; b += (lit[2] - b) * q; }
            else { const q = Math.min(1, -sh * 1.25) * amt; r += (shd[0] - r) * q; g += (shd[1] - g) * q; b += (shd[2] - b) * q; }
            // PeakFinder's look: ridges and spurs glow, gullies sink (curvature of the ground, not the sun)
            const e2 = e * 2.5, dl = e2 / (K_DEG * cl), dt2 = e2 / K_DEG;
            const c1 = elevAt(levels, lon + dl, lat, d), c2 = elevAt(levels, lon - dl, lat, d), c3 = elevAt(levels, lon, lat + dt2, d), c4 = elevAt(levels, lon, lat - dt2, d);
            if (c1 === c1 && c2 === c2 && c3 === c3 && c4 === c4) {
              const conv = (4 * h - c1 - c2 - c3 - c4) / e2;                      // + on ridges and spurs, − in gullies
              const q = Math.tanh(conv * T.curvK) * T.curv * (1 - fd * 0.45);
              if (q > 0) { r += (T.glow[0] - r) * q; g += (T.glow[1] - g) * q; b += (T.glow[2] - b) * q; }
              else { const k2 = -q * 0.7; r += (shd[0] - r) * k2; g += (shd[1] - g) * k2; b += (shd[2] - b) * k2; }
            }
          }
          const sn = Math.max(0, Math.min(1, (h - 4900) / 1300)) * T.snowAmt * (1 - fd * 0.6);
          r += (snow[0] - r) * sn; g += (snow[1] - g) * sn; b += (snow[2] - b) * sn;
          const hz = Math.pow(fd, 1.6) * T.haze;
          r += (hor[0] - r) * hz; g += (hor[1] - g) * hz; b += (hor[2] - b) * hz;
          const dv = Math.min(65534, Math.round(d / 10));
          for (let y = yi; y < top; y++) {
            const i = y * w + xi, p = i * 4; img[p] = r; img[p + 1] = g; img[p + 2] = b; img[p + 3] = 255; depth[i] = dv; dep[i] = d;
          }
          // ---- crest line where terrain reappears behind a ridge
          if (!prevVis && top < H) {
            const dip = angTop - minHid, drop = dip * lastD;
            if (dip > 0.00045 && drop > 3) {
              const a = (0.14 + drop / 140) * T.lineK * lineFade(lastD);
              blend(xi, top, a); blend(xi, top + 1, a * 0.3); blend(xi, top - 1, a * T.halo);
            }
          }
          top = yi; angTop = ang; lastD = d; prevVis = true; minHid = Infinity;
          if (top <= 0) break;
        } else {
          prevVis = false; if (ang < minHid) minHid = ang;
        }
      }
      d += Math.max(minStep, d * k);
    }
    for (let y = 0; y < top; y++) {
      const p = (y * w + xi) * 4; img[p] = sky[y * 3]; img[p + 1] = sky[y * 3 + 1]; img[p + 2] = sky[y * 3 + 2]; img[p + 3] = 255; depth[y * w + xi] = 65535;
    }
    if (top > 0 && top < H) {
      const a = (1 - 0.7 * smooth(maxD * 0.7, maxD, lastD)) * Math.min(1.25, T.lineK);
      blend(xi, top, a); blend(xi, top + 1, a * 0.45); blend(xi, top - 1, a * (0.18 + T.halo));
    }
  }
  // ---- contours: height of every terrain pixel from its depth. The interval doubles (50, 100, 200 … m)
  // wherever lines would come closer than T.contMinPx pixels, so near slopes and far peaks get the same
  // calm density; the newest level fades in, and each line is anti-aliased across the two pixels it falls between.
  if (m.contours) {
    const base = 50, minPx = T.contMinPx, hgt = new Float32Array(w * H), mark = new Float32Array(w * H);
    for (let y = 0; y < H; y++) {
      const tn = Math.tan(altTop - (y + 0.5) / ppr);
      for (let x = 0; x < w; x++) { const i = y * w + x, dd = dep[i]; hgt[i] = dd === Infinity ? NaN : eye + dd * tn + dd * dd * CURV; }
    }
    const test = (i, j) => {
      const d1 = dep[i], d2 = dep[j];
      if (d1 === Infinity || d2 === Infinity || Math.abs(d1 - d2) > Math.max(60, d1 * 0.04)) return;
      const h1 = hgt[i], h2 = hgt[j], dh = Math.abs(h1 - h2);
      if (!(dh > 1e-3)) return;
      let C = base; while (C < dh * minPx) C *= 2;
      if (C > 3200) return;
      const lo = Math.min(h1, h2), L = Math.ceil(lo / C) * C;
      if (L > Math.max(h1, h2)) return;
      let a = (L % 500 === 0 && C <= 100) ? T.contMaj : T.cont;
      if (C > base && Math.round(L / C) % 2 !== 0) a *= Math.min(1, C / (dh * minPx) - 1);   // fade in the newest level
      a *= 1 - 0.85 * smooth(maxD * 0.5, maxD, d1);
      if (a <= 0.004) return;
      const t = (L - h1) / (h2 - h1);                                                   // where the line falls between the pixels
      if (a * (1 - t) > mark[i]) mark[i] = a * (1 - t);
      if (a * t > mark[j]) mark[j] = a * t;
    };
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < w; x++) { const i = y * w + x; test(i, i + w); if (x < w - 1) test(i, i + 1); }
    for (let i = 0; i < w * H; i++) if (mark[i] > 0) blend(i % w, (i / w) | 0, mark[i]);
  }
  postMessage({ cmd: 'strip', kind: m.kind, gen: m.gen, idx: m.idx, w, H, img: img.buffer, depth: depth.buffer }, [img.buffer, depth.buffer]);
}

// ---- Rivers from the terrain: priority-flood + flow accumulation on the z10 mosaic ----
function traceRivers(m) {
  const L = levels[m.level], radius = m.radius, T = m.threshold;
  const gcx = (vp.lon + 180) / 360 * L.W - L.x0, gcy = (1 - mercN(vp.lat) / Math.PI) / 2 * L.W - L.y0;
  const mpp = 40075016.7 * Math.cos(vp.lat * Math.PI / 180) / L.W;
  const rpx = radius / mpp;
  const x0 = Math.max(1, Math.floor(gcx - rpx)), x1 = Math.min((L.idx ? L.nbx * 64 : L.w) - 2, Math.ceil(gcx + rpx));
  const y0 = Math.max(1, Math.floor(gcy - rpx)), y1 = Math.min((L.idx ? L.nby * 64 : L.h) - 2, Math.ceil(gcy + rpx));
  const w = x1 - x0 + 1, h = y1 - y0 + 1, n = w * h;
  const e = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = L.idx ? blockPixel(L, x + x0, y + y0) : L.data[(y + y0) * L.w + (x + x0)]; e[y * w + x] = v === v ? v : 0; }
  const filled = new Float32Array(n), parent = new Int32Array(n).fill(-1), closed = new Uint8Array(n), order = new Int32Array(n);
  // binary heap
  const hi = new Int32Array(n), hk = new Float32Array(n); let hn = 0, on = 0;
  function push(i, key) {
    let j = hn++; hi[j] = i; hk[j] = key;
    while (j > 0) { const p = (j - 1) >> 1; if (hk[p] <= hk[j]) break; [hi[p], hi[j]] = [hi[j], hi[p]]; [hk[p], hk[j]] = [hk[j], hk[p]]; j = p; }
  }
  function pop() {
    const top = hi[0]; hn--;
    if (hn > 0) {
      hi[0] = hi[hn]; hk[0] = hk[hn]; let j = 0;
      for (;;) { const l = 2 * j + 1, r = l + 1; let s = j;
        if (l < hn && hk[l] < hk[s]) s = l; if (r < hn && hk[r] < hk[s]) s = r;
        if (s === j) break; [hi[s], hi[j]] = [hi[j], hi[s]]; [hk[s], hk[j]] = [hk[j], hk[s]]; j = s; }
    }
    return top;
  }
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) { const i = y * w + x; if (!closed[i]) { closed[i] = 1; filled[i] = e[i]; push(i, e[i]); } }
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) { const i = y * w + x; if (!closed[i]) { closed[i] = 1; filled[i] = e[i]; push(i, e[i]); } }
  const DX = [-1, 0, 1, -1, 1, -1, 0, 1], DY = [-1, -1, -1, 0, 0, 1, 1, 1];
  while (hn > 0) {
    const c = pop(); order[on++] = c;
    const cx = c % w, cy = (c / w) | 0;
    for (let k = 0; k < 8; k++) {
      const nx = cx + DX[k], ny = cy + DY[k];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nb = ny * w + nx; if (closed[nb]) continue;
      closed[nb] = 1; parent[nb] = c;
      filled[nb] = Math.max(e[nb], filled[c] + 0.01);
      push(nb, filled[nb]);
    }
  }
  const acc = new Float32Array(n).fill(1);
  for (let k = on - 1; k >= 0; k--) { const c = order[k], p = parent[c]; if (p >= 0) acc[p] += acc[c]; }
  // chain channel cells into downstream polylines, then smooth away the 8-direction zigzag
  const toLon = (gx) => gx / L.W * 360 - 180;
  const toLat = (gy) => Math.atan(Math.sinh(Math.PI * (1 - 2 * gy / L.W))) * 180 / Math.PI;
  const r2 = rpx * rpx, gcxL = gcx - x0, gcyL = gcy - y0;
  const isCh = new Uint8Array(n), inflow = new Uint8Array(n), seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (acc[i] < T || parent[i] < 0) continue;
    const dx = i % w - gcxL, dy = ((i / w) | 0) - gcyL;
    if (dx * dx + dy * dy <= r2) isCh[i] = 1;
  }
  for (let i = 0; i < n; i++) if (isCh[i]) inflow[parent[i]]++;
  const verts = [], lines = [];
  const mid = L.idx ? 0 : 0.5;                             // a pack's x0, y0 hold the half pixel already
  const pushLine = (cells) => {
    if (cells.length < 2) return;
    let X = cells.map(c => c % w + x0 + L.x0 + mid), Y = cells.map(c => ((c / w) | 0) + y0 + L.y0 + mid);
    let E = cells.map(c => e[c]), A = cells.map(c => acc[c]);
    for (let it = 0; it < 2; it++) {                       // 1-2-1 smoothing, ends pinned
      const sm = (v) => v.map((x, j) => j === 0 || j === v.length - 1 ? x : (v[j - 1] + 2 * x + v[j + 1]) / 4);
      X = sm(X); Y = sm(Y); E = sm(E);
    }
    const nx = [X[0]], ny = [Y[0]], ne = [E[0]], na = [A[0]];  // one Chaikin pass for round bends
    for (let j = 0; j < X.length - 1; j++) {
      nx.push(X[j] * .75 + X[j + 1] * .25, X[j] * .25 + X[j + 1] * .75); ny.push(Y[j] * .75 + Y[j + 1] * .25, Y[j] * .25 + Y[j + 1] * .75);
      ne.push(E[j] * .75 + E[j + 1] * .25, E[j] * .25 + E[j + 1] * .75); na.push(A[j], A[j + 1]);
    }
    nx.push(X[X.length - 1]); ny.push(Y[Y.length - 1]); ne.push(E[E.length - 1]); na.push(A[A.length - 1]);
    lines.push(verts.length / 4, nx.length);
    for (let j = 0; j < nx.length; j++) verts.push(toLon(nx[j]), toLat(ny[j]), ne[j], na[j]);
  };
  // start at channel heads, longest-catchment first doesn't matter: each walk stops where it joins a walked river
  for (let i = 0; i < n; i++) {
    if (!isCh[i] || inflow[i] > 0) continue;
    const cells = []; let c = i;
    while (c >= 0) {
      cells.push(c);
      if (seen[c] || !isCh[c]) break;
      seen[c] = 1; c = parent[c];
    }
    pushLine(cells);
  }
  return { cmd: 'rivers', verts: new Float32Array(verts).buffer, lines: new Int32Array(lines).buffer, cellKm2: (mpp * mpp) / 1e6 };
}
