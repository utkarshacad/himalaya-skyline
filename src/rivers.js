// =====================================================================================
//  Rivers in the panorama: traced segments, hidden where the terrain in front covers them
// =====================================================================================
// Rivers are switched off for now (owner, 10 December 2026: "it doesn't look good"). Tracing and drawing are kept;
// set RIVERS_ON (tests set window.HS_RIVERS) to bring them back.
const RIVERS_ON = window.HS_RIVERS === true;
const NO_RIVERS = { verts: null, lines: null, ang: null, nv: 0, vis: null, buckets: null, anchors: [], tagEls: [] };
let rivers = { ...NO_RIVERS };                            // this file's own; openRivers starts a viewpoint's set
function openRivers({ verts, lines }) { rivers = { ...NO_RIVERS, verts, lines }; }
function makeRiverTags() {
  rivers.tagEls = !RIVERS_ON ? [] : CUR.def.rivers.map(([name]) => {
    const t = document.createElement('div'); t.className = 'river-tag'; t.textContent = name; t.hidden = true; labelsEl.append(t); return t;
  });
}

// ---------- the strip renderer (no WebGL2): each vertex against its strip's depth ----------
function prepRivers(g) {
  if (!rivers.verts) return;
  const V = rivers.verts, nv = V.length / 4, eye = g.eye;
  rivers.nv = nv; rivers.ang = new Float32Array(nv * 3); rivers.vis = new Uint8Array(nv);
  rivers.buckets = Array.from({ length: g.n }, () => []);
  rivers.anchors = CUR.def.rivers.map(() => null); rivers.anchorScore = CUR.def.rivers.map(() => Infinity);
  for (let v = 0; v < nv; v++) {
    const [az, d] = azDist(CUR.lat, CUR.lon, V[v * 4 + 1], V[v * 4]);
    rivers.ang[v * 3] = az; rivers.ang[v * 3 + 1] = Math.atan2(V[v * 4 + 2] + 4 - d * d * CURV - eye, d); rivers.ang[v * 3 + 2] = d;
    if (d < 150 || d > g.maxD) continue;
    rivers.buckets[Math.floor(wrap(az) * g.ppr / SW) % g.n].push(v);
  }
}
function stripRivers(g, idx) {
  if (!rivers.buckets || !rivers.buckets[idx]) return;
  const A = rivers.ang, V = rivers.verts;
  for (const v of rivers.buckets[idx]) {
    const d = A[v * 3 + 2], dep = depthAtAng(g, A[v * 3], A[v * 3 + 1] - 0.6 / g.ppr);
    if (!(dep === dep) || dep < d * 0.93 - 150) continue;
    rivers.vis[v] = 1;
    const acc = V[v * 4 + 3];
    CUR.def.rivers.forEach((r, k) => {
      const dd = Math.hypot((V[v * 4 + 1] - r[1]) * K_DEG, (V[v * 4] - r[2]) * K_DEG * Math.cos(r[1] * Math.PI / 180));
      const score = dd - Math.log(acc) * 200;
      if (dd < 4500 && score < rivers.anchorScore[k]) { rivers.anchorScore[k] = score; rivers.anchors[k] = { az: A[v * 3], d, h: V[v * 4 + 2] + 4 }; }
    });
  }
}
// ---------- the GPU panorama ----------
// rivers in v3: angles for the current eye; each vertex is tested against the depth grid when the view settles
function glPrepRivers() {
  if (!rivers.verts || !CUR) return;
  const V = rivers.verts, nv = V.length / 4, eye = curEye();
  rivers.nv = nv; rivers.eye = eye; rivers.ang = new Float32Array(nv * 3); rivers.vis = new Uint8Array(nv).fill(255);
  rivers.anchors = CUR.def.rivers.map(() => null); rivers.anchorScore = CUR.def.rivers.map(() => Infinity);
  for (let v = 0; v < nv; v++) {
    const [az, d] = azDist(CUR.lat, CUR.lon, V[v * 4 + 1], V[v * 4]);
    rivers.ang[v * 3] = az; rivers.ang[v * 3 + 1] = Math.atan2(V[v * 4 + 2] + 4 - d * d * CURV - eye, d); rivers.ang[v * 3 + 2] = d;
  }
}
function glRivers() {
  if (!rivers.verts) return;
  if (!rivers.ang || Math.abs(rivers.eye - curEye()) > 1) glPrepRivers();
  const A = rivers.ang, V = rivers.verts, maxD = PREFS.vis * 1000, g = GLPano.grid, nudge = GLPano.slides ? 0.6 * view.hfov / stage.clientWidth : g ? 0.6 / g.view.ppr : 0;
  for (let v = 0; v < rivers.nv; v++) {
    const d = A[v * 3 + 2];
    if (d < 150 || d > maxD) { rivers.vis[v] = 0; continue; }
    const dep = glDepthAtAng(A[v * 3], A[v * 3 + 1] - nudge);
    if (!(dep === dep)) continue;                               // off screen: keep what we knew
    if (dep < d * 0.93 - 150) { rivers.vis[v] = 0; continue; }
    rivers.vis[v] = 1;
    const acc = V[v * 4 + 3];
    CUR.def.rivers.forEach((r, k) => {
      const dd = Math.hypot((V[v * 4 + 1] - r[1]) * K_DEG, (V[v * 4] - r[2]) * K_DEG * Math.cos(r[1] * Math.PI / 180));
      const score = dd - Math.log(acc) * 200;
      if (dd < 4500 && score < rivers.anchorScore[k]) { rivers.anchorScore[k] = score; rivers.anchors[k] = { az: A[v * 3], d, h: V[v * 4 + 2] + 4 }; }
    });
  }
}
// ---------- drawing, for both ----------
// Rivers are continuous smoothed polylines: a calm base stroke, plus sparkles that travel downstream.
function drawRivers(t) {
  if (PANO2 && !rivers.verts) return;                      // no rivers on this page: nothing was ever drawn here
  const { W, H } = cssSize(), dpr = fx.width / W;
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fctx.clearRect(0, 0, W, H);
  if (!rivers.vis || !CUR || flying || intro) return;
  const p = W / view.hfov, A = rivers.ang, V = rivers.verts, T = CUR.riverT, th = TH();
  const dEye = (GLPano.ok ? rivers.eye : G ? G.eye : CUR.eye) - curEye();
  const zoomK = Math.min(2.2, Math.max(0.7, p / 1100));
  const [r, g, b] = th.river, [gr, gg, gb] = th.glint;
  fctx.lineCap = 'round'; fctx.lineJoin = 'round';
  const runs = [];
  for (const ln of rivers.lines) {
    let run = null;
    for (let j = 0; j < ln.n; j++) {
      const v = ln.o + j;
      const d = A[v * 3 + 2];
      let ok = rivers.vis[v] === 1, x = 0, y = 0;
      if (ok) {
        x = W / 2 + angDiff(A[v * 3], view.heading) * p; y = H / 2 - (A[v * 3 + 1] + dEye / d - view.pitch) * p;
        ok = x > -40 && x < W + 40 && y > -40 && y < H + 40 && (!run || Math.abs(x - run.xs[run.xs.length - 1]) < 90);
      }
      if (ok) {
        if (!run) run = { xs: [], ys: [], acc: 0, d: 0 };
        run.xs.push(x); run.ys.push(y); run.acc = Math.max(run.acc, V[v * 4 + 3]); run.d += d;
        if (run.xs.length >= 14 && j < ln.n - 1) { runs.push(run); run = { xs: [x], ys: [y], acc: 0, d: d }; }   // re-weigh width as it grows
      } else if (run) { if (run.xs.length > 1) runs.push(run); run = null; }
    }
    if (run && run.xs.length > 1) runs.push(run);
  }
  const path = (rn) => {
    fctx.beginPath(); fctx.moveTo(rn.xs[0], rn.ys[0]);
    const n = rn.xs.length;
    for (let j = 1; j < n - 1; j++) fctx.quadraticCurveTo(rn.xs[j], rn.ys[j], (rn.xs[j] + rn.xs[j + 1]) / 2, (rn.ys[j] + rn.ys[j + 1]) / 2);
    fctx.lineTo(rn.xs[n - 1], rn.ys[n - 1]);
  };
  // three passes: a soft wide halo that melts the river into its valley, a thin core, then quiet sparkles
  const maxD = PREFS.vis * 1000;
  for (const rn of runs) {
    rn.big = Math.log10(rn.acc / T + 1); rn.dm = rn.d / rn.xs.length;
    const near = Math.max(0.3, Math.min(1.4, 8000 / rn.dm));
    rn.w = Math.max(0.55, (0.45 + rn.big * 0.95) * near * zoomK);
    rn.fade = Math.max(0, 1 - Math.pow(rn.dm / maxD, 0.8)) * Math.min(1, 0.45 + rn.big * 0.35);   // aerial perspective
  }
  for (const rn of runs) {
    if (rn.fade <= 0.02) continue;
    fctx.strokeStyle = `rgba(${r},${g},${b},${0.13 * rn.fade})`; fctx.lineWidth = rn.w * 3.2 + 1.5;
    path(rn); fctx.stroke();
  }
  for (const rn of runs) {
    if (rn.fade <= 0.02) continue;
    fctx.strokeStyle = `rgba(${r},${g},${b},${0.82 * rn.fade})`; fctx.lineWidth = rn.w;
    path(rn); fctx.stroke();
  }
  if (reduced) return;
  fctx.setLineDash([1.5, 64]);
  for (const rn of runs) {
    if (rn.fade <= 0.1 || rn.big < 0.25) continue;
    fctx.lineDashOffset = -(t * 0.018 * Math.min(1.4, 0.6 + rn.big * 0.4)) % 65.5;
    fctx.strokeStyle = `rgba(${gr},${gg},${gb},${0.55 * rn.fade})`; fctx.lineWidth = rn.w + 0.4;
    path(rn); fctx.stroke();
  }
  fctx.setLineDash([]);
}
