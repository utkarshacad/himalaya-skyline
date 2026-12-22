// =====================================================================================
//  Hooks for the landing page (src/landing.js loads after this file). It joins the game through these instead of
//  reassigning the game's functions: a reassigned selectVp once left window.__game on the old copy (review 13 Dec 2026).
//    refreshHome: [fn()]               run after the home markers are refreshed
//    selectVp: fn(v) or null           shows the viewpoint's card (the postcard)
//    beforeSolve, afterSolve: [fn(p, pts)]   run around naming a peak
//    goHome: [fn()]                    run first, when the panorama goes back to the map
//    enterVp: [fn(def)]                run once a viewpoint's panorama is set up (CUR is ready)
//    treks: []                         the trek list; landing.js fills it (the exploded view reads it)
// =====================================================================================
const GameHooks = { refreshHome: [], selectVp: null, beforeSolve: [], afterSolve: [], goHome: [], enterVp: [], treks: [] };

// =====================================================================================
//  Game: guessing
// =====================================================================================
let guessTarget = null, tries = 0, hintUsed = false, acIndex = -1, acItems = [];
const ALL_NAMES = [...new Set(VIEWPOINTS.flatMap(v => v.peaks.map(p => p[0])))].sort();
const EXTRA_NAMES = ['K2', 'Kanchenjunga', 'Annapurna', 'Dhaulagiri', 'Manaslu', 'Shivling', 'Bandarpunch', 'Saltoro Kangri', 'Nun', 'Kun', 'Stok Kangri', 'Swargarohini', 'Kedarnath', 'Satopanth', 'Thalay Sagar', 'Bhagirathi', 'Hardeol', 'Rajrambha', 'Siniolchu', 'Pauhunri', 'Kangto', 'Gyala Peri', 'Namcha Barwa', 'Shishapangma', 'Gauri Shankar', 'Lobuche', 'Island Peak', 'Kabru Dome', 'Rathong', 'Koktang', 'Deo Tibba', 'Indrasan', 'Hanuman Tibba', 'Rakaposhi', 'Tatakuti', 'Sunset Peak', 'Kazinag', 'Mrigthuni', 'Maiktoli', 'Bethartoli', 'Nanda Khat', 'Rishi Pahar'];
const NAME_POOL = [...new Set([...ALL_NAMES, ...EXTRA_NAMES])].sort();
const ALIASES = { 'kanchenjunga': 'Kangchenjunga', 'khangchendzonga': 'Kangchenjunga', 'kumbhakarna': 'Jannu', 'chomolungma': 'Everest', 'sagarmatha': 'Everest', 'mount everest': 'Everest', 'drongiri': 'Dunagiri', 'dronagiri': 'Dunagiri', 'nilkantha': 'Neelkanth', 'trishul': 'Trisul', 'harmukh': 'Haramukh', 'panchchuli': 'Panchachuli', 'chomolhari': 'Chomolhari', 'jomolhari': 'Chomolhari', 'nandakot': 'Nanda Kot', 'nandadevi': 'Nanda Devi', 'nanda devi main': 'Nanda Devi' };
const norm = (s) => s.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
function canonical(s) { const n = norm(s); if (ALIASES[n]) return ALIASES[n]; const hit = NAME_POOL.find(x => norm(x) === n); return hit || s.trim(); }

const gEl = $('guess'), gIn = $('g-input'), gAc = $('g-ac'), gMsg = $('g-msg');
function openGuess(p) {
  guessTarget = p; tries = 0; hintUsed = false;
  gIn.value = ''; gMsg.textContent = ''; gMsg.className = 'msg'; renderAc();
  $('g-title').textContent = 'Which peak is this?';
  gEl.hidden = false; positionGuess(); requestDraw();
  setTimeout(() => gIn.focus({ preventScroll: true }), 30);
}
function closeGuess() { guessTarget = null; gEl.hidden = true; requestDraw(); }
function positionGuess() {
  if (!guessTarget) return;
  const { W, H } = cssSize();
  const pr = project(guessTarget.az, guessTarget.d, guessTarget.hs);
  const gw = gEl.offsetWidth, gh = gEl.offsetHeight;
  let x = pr.x - gw / 2, y = pr.y + 24;
  if (W < 640) { x = (W - gw) / 2; y = H - gh - 60; }
  x = Math.max(12, Math.min(W - gw - 12, x)); y = Math.max(64, Math.min(H - gh - 50, y));
  gEl.style.left = x + 'px'; gEl.style.top = y + 'px';
}
function renderAc() {
  const q = norm(gIn.value);
  acItems = q ? NAME_POOL.filter(n => norm(n).includes(q)).slice(0, 6) : [];
  if (q && !acItems.length) { const al = Object.keys(ALIASES).filter(a => a.includes(q)).map(a => ALIASES[a]); acItems = [...new Set(al)].slice(0, 6); }
  acIndex = acItems.length ? 0 : -1;
  gAc.innerHTML = '';
  acItems.forEach((n, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = n; if (i === acIndex) b.className = 'on';
    b.onclick = () => { gIn.value = n; submitGuess(); };
    gAc.append(b);
  });
}
gIn.addEventListener('input', renderAc);
gIn.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!acItems.length) return;
    acIndex = (acIndex + (e.key === 'ArrowDown' ? 1 : -1) + acItems.length) % acItems.length;
    [...gAc.children].forEach((b, i) => b.className = i === acIndex ? 'on' : '');
  } else if (e.key === 'Enter') {
    e.preventDefault();
    // first Enter fills from the list, second submits
    if (acIndex >= 0 && acItems[acIndex] && norm(gIn.value) !== norm(acItems[acIndex])) { gIn.value = acItems[acIndex]; renderAc(); return; }
    submitGuess();
  } else if (e.key === 'Escape') closeGuess();
});
function submitGuess() {
  const p = guessTarget; if (!p || !gIn.value.trim()) { gMsg.textContent = 'Type a peak name first.'; gMsg.className = 'msg bad'; return; }
  const g = canonical(gIn.value);
  tries++;
  if (norm(g) === norm(p.name)) {
    const pts = hintUsed ? 1 : tries === 1 ? 3 : tries === 2 ? 2 : 1;
    solve(p, pts);
  } else {
    gMsg.textContent = tries >= 2 ? `Not ${g}. Try the hint, or Show me.` : `Not ${g}. Look again.`;
    gMsg.className = 'msg bad';
    gEl.classList.remove('shake'); void gEl.offsetWidth; gEl.classList.add('shake');
    gIn.select();
  }
}
$('g-hint').onclick = () => {
  const p = guessTarget; if (!p) return; hintUsed = true;
  gMsg.className = 'msg';
  gMsg.textContent = `${fmt(p.h)} m high, ${fmt(p.d / 1000)} km away to the ${dirWord(p.az)}. Starts with "${p.name[0]}".`;
};
$('g-reveal').onclick = () => { if (guessTarget) solve(guessTarget, 0); };
$('g-close').onclick = closeGuess;

function solve(p, pts) {
  for (const f of GameHooks.beforeSolve) f(p, pts);
  const s = vpSolved(CUR.def.id);
  saveSolved(CUR.def.id, p.name, pts);
  closeGuess();
  showPeakInfo(p, pts === 3 ? 'First try · ' : pts === 2 ? 'Got it · ' : pts === 1 ? 'There it is · ' : '', pts);
  updateProgress(); requestDraw();
  const left = CUR.peaks.filter(q => q.visible && !s[q.name]);
  if (!left.length) setTimeout(showDone, 1400);
  for (const f of GameHooks.afterSolve) f(p, pts);
}
function updateProgress() {
  const s = vpSolved(CUR.def.id), vis = CUR.peaks.filter(p => p.visible);
  $('pl-progress').textContent = `${vis.filter(p => s[p.name] !== undefined).length}/${vis.length}`;
}
function showDone() {
  const s = vpSolved(CUR.def.id), vis = CUR.peaks.filter(p => p.visible);
  const got = vis.reduce((a, p) => a + (s[p.name] || 0), 0);
  $('done-score').textContent = `${got} / ${vis.length * 3}`;
  $('done-text').textContent = `You named the skyline from ${CUR.def.name}. ${vis.filter(p => s[p.name] === 3).length} of ${vis.length} on the first try.`;
  $('done').hidden = false;
}
$('done-stay').onclick = () => { $('done').hidden = true; };
$('done-next').onclick = () => {
  $('done').hidden = true;
  const i = VIEWPOINTS.findIndex(v => v.id === CUR.def.id);
  goHome(VIEWPOINTS[(i + 1) % VIEWPOINTS.length]);
};

// =====================================================================================
//  Loading a viewpoint
// =====================================================================================
function showLoader(text, frac) { $('loader').hidden = false; $('ld-text').textContent = text; $('ld-fill').style.width = Math.round(frac * 100) + '%'; }
function hideLoader() { $('loader').hidden = true; }
function fail(title, body) { $('fail').hidden = false; $('fail-title').textContent = title; $('fail-body').textContent = body; hideLoader(); }

async function prepareViewpoint(def, loud = true) {
  forgetTiles();
  const vp = { def, lat: def.lat, lon: def.lon, maxD: 235000 };
  buildLUT(vp.lat);
  const levels = await buildLevels(vp, loud ? (d, n) => showLoader(`Streaming terrain ${d}/${n}`, d / Math.max(1, n)) : () => {});
  // snap viewer to the local high point (summits) and set eye height
  const sn = snapHigh(levels, vp.lat, vp.lon, def.snap);
  vp.lat = sn.lat; vp.lon = sn.lon; vp.eye = sn.h + def.eyeAdd; vp.ground = sn.h;
  // peaks: snap to the highest cell within 1.6 km. Some listed positions are a few km off the real summit (Dunagiri
  // snapped to a 6,112 m shoulder, so its name tag sat inside the mountain): when the terrain there is well below the
  // listed height, look up to 5 km out, but never take a neighbour clearly higher than this peak.
  vp.peaks = def.peaks.map(([name, lat, lon, h, fact], i) => {
    const snap = (fine) => {
      let s = snapHigh(levels, lat, lon, 1600, Infinity, fine);
      if (s.h < h - 250) { const w = snapHigh(levels, lat, lon, 5000, h + 250, fine); if (w.h > s.h + 50) s = w; }
      return s;
    };
    // The refined point places the name tag on the drawn summit. Whether the peak counts as visible is still decided
    // on the coarse point: the sight-line check is tuned to it, and the refined, slightly higher top would let far peaks
    // that the drawn terrain hides (Kamet from Kausani) through.
    const s = snap(true), c = snap(false);
    const [az, d] = azDist(vp.lat, vp.lon, s.lat, s.lon), [cAz, cD] = azDist(vp.lat, vp.lon, c.lat, c.lon);
    return { name, lat: s.lat, lon: s.lon, h, hs: s.h, az, d, fact, rank: i, visible: false, los: { az: cAz, d: cD, h: c.h } };
  });
  return { vp, levels };
}
function snapHigh(levels, lat, lon, radius, hMax = Infinity, refine = false) {
  let best = { lat, lon, h: -1e9 };
  const mPerLon = (la) => K_DEG * Math.cos(la * Math.PI / 180);
  const consider = (la, lo) => {
    const h = elevAt(levels, lo, la, 0);
    if (!(h === h && h > best.h && h <= hMax)) return;
    // with a height cap, only a real top counts (not a point partway up a higher neighbour's slope)
    if (hMax < Infinity && [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, -.7], [.7, -.7], [-.7, .7]].some(([u, v]) =>
      elevAt(levels, lo + u * 250 / mPerLon(la), la + v * 250 / K_DEG, 0) > h)) return;
    best = { lat: la, lon: lo, h };
  };
  const n = Math.max(18, Math.round(radius / 90));       // about 90 m between samples
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const dy = i / n * radius, dx = j / n * radius; if (dx * dx + dy * dy > radius * radius) continue;
    const la = lat + dy / K_DEG; consider(la, lon + dx / mPerLon(la));
  }
  // Refine around the best sample at 15 m steps: the coarse grid is centred on the listed point, so without this
  // a few metres' change to that point moved the snapped summit (Everest from Kala Patthar landed 5 m low, 27 m off).
  if (refine && best.h > -1e8) {
    const c = best, step = radius / n;
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
      const la = c.lat + i * step / 6 / K_DEG; consider(la, c.lon + j * step / 6 / mPerLon(la));
    }
  }
  if (best.h < -1e8) best.h = 0;
  return best;
}

// Pre-building a viewpoint ("warming"). Everything heavy happens while the postcard is open: terrain tiles, the workers,
// sight lines, rivers, the polar mesh (uploaded to the GPU once the map is still) and the flow lines. Dive in then only
// commits the finished build, so it never waits behind a loading screen. One warm build is kept at a time.
const Warm = { job: null, parked: false, seq: 0, diving: false };
function warmViewpoint(def, opts = {}) {
  const j = Warm.job;
  if (j && j.def === def && !j.failed) return j.p;
  const job = { def, id: ++Warm.seq, failed: false, t0: performance.now(), tReady: 0 };
  Warm.job = job;
  job.p = buildViewpoint(def, job, !!opts.loud).then((S) => { job.tReady = performance.now(); job.S = S; return S; },
    (e) => { job.failed = true; if (Warm.job === job) Warm.job = null; throw e; });
  job.p.catch(() => {});                                    // a warm build nobody waits for fails quietly
  if (!def.here) warmMapTiles(def);
  return job.p;
}
// the map's z8 ground around the viewpoint (the dive's opening pose); the panorama's own build fetches z9 to z12
function warmMapTiles(def) {
  const z = 8, n = 2 ** z, cx = Math.floor((def.lon + 180) / 360 * n), cy = Math.floor((1 - mercN(def.lat) / Math.PI) / 2 * n);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) fetchTilePNG(z, cx + dx, cy + dy).catch(() => {});
}
const warmLive = (job) => { if (Warm.job !== job) throw new Error('warm build replaced'); };
async function buildViewpoint(def, job, loud) {
  const say = loud ? showLoader : () => {};
  Flow.cancel(); GLPano.forgetGrid(); if (GLPano.ok) GLPano.clearLines();
  const { vp, levels } = await prepareViewpoint(def, loud);
  warmLive(job);
  // posting the terrain to the workers copies it on this thread: never in the middle of a map flight
  if (!loud && map && map.isMoving) await waitFor(() => !map.isMoving() || Warm.diving || Warm.job !== job, 4000);
  warmLive(job);
  say('Tracing rivers and sight lines', 1);
  await startWorkers(levels.map(l => ({ z: l.z, W: l.W, maxD: l.maxD, x0: l.x0, y0: l.y0, w: l.w, h: l.h, data: l.data })),
    { lat: vp.lat, lon: vp.lon, eye: vp.eye, maxD: vp.maxD });
  warmLive(job);
  const w0 = workers[0];
  // which quiz peaks can actually be seen (from the ground)
  const vis = await new Promise((res) => { w0._los = res; w0.postMessage({ cmd: 'los', eye: vp.eye, items: vp.peaks.map(p => p.los) }); });
  vp.peaks.forEach((p, i) => { p.visible = vis[i] && p.d < vp.maxD - 5000; });
  // rivers from the terrain (z10 mosaic)
  const lvl = levels.findIndex(l => l.z === 10);
  const rv = RIVERS_ON ? await new Promise((res) => { w0._riv = res; w0.postMessage({ cmd: 'rivers', level: lvl, radius: 48000, threshold: 450 }); })
    : { lines: new ArrayBuffer(0), verts: new ArrayBuffer(0) };
  warmLive(job);
  const main = vp.peaks.find(p => p.name === def.main && p.visible) || vp.peaks.find(p => p.visible) || vp.peaks[0] || null;   // null: the camera, far from every listed peak
  let mesh = null;
  if (GLPano.ok) {
    say('Building the terrain mesh', 1);
    mesh = await buildMesh({ main: main ? main.az : 0 });
    warmLive(job);
    if (!loud && map && map.isMoving) await waitFor(() => !map.isMoving() || Warm.diving || Warm.job !== job, 4000);
    warmLive(job);
    // up to the GPU now (one upload, while the map stands still), kept out of sight until Dive in commits it
    Warm.parked = true; GLPano.setTheme(PREFS.theme); GLPano.setMesh(mesh); mesh = true; relight();
    if (!def.here && GLPano.hasFlow()) Flow.start({ def, tilesMissing: vp.tilesMissing }, main ? main.az : 0);
  }
  return { def, vp, rv, main, mesh };
}
// the panorama for `def`, from the warm build if there is one
async function enterViewpoint(def) {
  $('fail').hidden = true;
  try {
    const S = await warmViewpoint(def, { loud: true });
    commitViewpoint(S);
    return true;
  } catch (e) {
    console.error(e);
    Warm.job = null;
    fail('Terrain data didn\'t arrive', 'The elevation tiles were blocked or there is no internet connection. Open this file in Chrome or Edge with an internet connection; preview panes block outside data.');
    return false;
  }
}
function commitViewpoint(S) {
  const { def, vp, rv, main } = S;
  const lineArr = new Int32Array(rv.lines), verts = new Float32Array(rv.verts), lines = [];
  for (let i = 0; i < lineArr.length; i += 2) { let a = 0; for (let j = 0; j < lineArr[i + 1]; j++) a = Math.max(a, verts[(lineArr[i] + j) * 4 + 3]); lines.push({ o: lineArr[i], n: lineArr[i + 1], acc: a }); }
  // initial view: face the main peak, or north when no listed peak is in reach
  const W = stage.clientWidth || innerWidth;
  const startPitch = !main ? 0.03 : Math.max(0.0, Math.min(0.25, Math.atan2(main.hs - main.d * main.d * CURV - vp.eye, main.d) * 0.6));
  resetPanoUi();
  openViewpoint({ def, ...vp, riverT: 450, startPitch }, { verts: RIVERS_ON ? verts : null, lines }, { heading: main ? main.az : 0, hfov: (W < 640 ? 50 : 62) * Math.PI / 180 });
  addDetailedRiversToMap(def.id, rivers);
  if (GLPano.ok) GLPano.setTheme(PREFS.theme);
  Warm.parked = false;
  $('pl-name').textContent = def.name;
  buildLabelEls(); updateProgress(); updateFlyUI();
  for (const f of GameHooks.enterVp) f(def);
  hideLoader();
}

function showPlay() {
  $('veil').style.transition = 'none'; $('veil').style.opacity = '1';
  $('home').classList.add('fade'); $('play').classList.remove('fade');
  setTimeout(() => $('home').classList.add('gone'), 750);
  resizeCanvases();
  void $('veil').offsetWidth; $('veil').style.transition = '';
  if (GLPano.ok) glPrepRivers();
  newGen(); viewMoved();
  setTimeout(revealPano, 2500);   // never leave the veil up
}
function resizeCanvases() {
  const sp = measureDevice(stage, GLPano.DPR_MAX);          // pano, fx and the GL canvases all fill the stage
  // the 2D canvases (strip fallback, river overlay) keep their 2x cap; below 2x they share the stage's exact size
  const dpr = window.devicePixelRatio || 1, r = dpr > 2 ? stage.getBoundingClientRect() : null;
  const w2 = r ? Math.round(r.width * 2) : sp.w, h2 = r ? Math.round(r.height * 2) : sp.h;
  for (const c of [pano, fx]) { c.width = w2; c.height = h2; }
  const cp = measureDevice(compassC, DPR_OVERLAY, compassC.clientWidth, COMPASS_H); compassC.width = cp.w; compassC.height = cp.h;
  const mw = mini.clientWidth || 168, mp = measureDevice(mini, DPR_OVERLAY, mw, mw); mini.width = mp.w; mini.height = mp.h;
}
function goHome(selectNext) {
  for (const f of GameHooks.goHome) f();
  if (typeof Exploded !== 'undefined') Exploded.close();     // its code loads late (loadExploded)
  Ripple.cancel();
  closeGuess(); closeTune(); hideInfo();
  if (map && map.isTerra) map.suppressDetail(false);   // back on the map: let the streamed detail patch stream again
  if (scopeOn) $('scope-btn').click();
  cancelMoves(); GLPano.showAll(); Flow.cancel(); GLPano.forgetGrid();
  const home = $('home'), play = $('play'), back = map && CUR && !reduced, mist = back && GLPano.ok && GLPano.handoff === 'mist';
  if (back) {
    // put the map exactly where the panorama is looking (grey in the old look), then let the panorama go into it
    home.classList.remove('gone'); home.classList.add('instant', 'grade', 'native'); home.classList.remove('fade'); mapGradeTo(mist ? 0 : 1, 0);
    map.jumpTo(eyeCamera(view.heading, view.pitch));
    void home.offsetWidth; home.classList.remove('instant');
  } else { home.classList.remove('gone'); home.classList.remove('fade'); }
  // mist (the dive in reverse): the panorama sinks into its mist, far ranges first; then the mist thins off the map as it rises
  if (mist) { play.classList.add('intro'); GLPano.veil(1); beginReveal({ stage: 'sweep', gl: true, look: 'mist', back: true, t0: performance.now(), dur: DIVE_BACK.SINK_MS }); }
  else play.classList.add('fade');
  refreshHome();
  const v = CUR && CUR.def;
  Warm.job = null;                                         // this panorama's build is spent; the next postcard warms its own
  setTimeout(() => {
    if (!Warm.job) {                                       // unless a postcard has already started warming the next one
      stopWorkers();
      if (GLPano.ok) { GLPano.clearMesh(); GLPano.clearLines(); }
    }
    home.classList.remove('grade'); if (back && !mist) mapGradeTo(0, reduced ? 0 : 2400);   // colour returns with the flight, drawn by the map itself
    if (mist) {                                            // the veil thins as the camera rises, then the panorama layer goes
      endReveal(); const t0 = performance.now();
      const thin = (now) => { const k = Math.min(1, (now - t0) / DIVE_BACK.THIN_MS);
        if (play.classList.contains('intro')) GLPano.veil(1 - easeIO(k));
        if (k < 1) requestAnimationFrame(thin); else { play.classList.add('fade'); play.classList.remove('intro'); GLPano.veil(-1); GLPano.showAll(); } };
      requestAnimationFrame(thin);
    }
    if (map && v) map.flyTo({ center: [v.lon, v.lat], zoom: 6.4, pitch: 30, bearing: 0, duration: reduced ? 0 : 3600, curve: 1.3, easing: glideIO });
    if (selectNext) setTimeout(() => selectVp(selectNext), reduced ? 0 : 1800);
  }, mist ? DIVE_BACK.SINK_MS : back ? 750 : 0);
}
const DIVE_BACK = { SINK_MS: 1400, THIN_MS: 1600 };   // the way back in the mist look
$('to-map').onclick = () => goHome();

// =====================================================================================
//  Camera stencil: the live camera behind the copper outline, turned by the compass and tilt sensor.
//  The outline is drawn from the GPS spot when it is inside the Himalaya (otherwise from the current viewpoint).
//  Drag lines the outline up with the real ridge (a heading and pitch correction), pinch fixes the lens width,
//  Lock keeps the correction. Everything is drawn on the GPU (GLPano's compose pass samples the camera texture).
// =====================================================================================
const Cam = (() => {
  const C = { on: false };
  const video = $('cam-video'), CAL_KEY = 'himalaya-skyline-cam';
  let stream = null, sensor = null, iosOff = null, locked = false, drag = null, pinch = null, prevStyle = null, prevFov = 0, prevHeading = 0, prevPitch = 0;
  const pts = new Map();
  // the correction the person dialled in (heading, pitch, lens long-side field of view) is kept per device
  let cal = { dh: 0, dp: 0, fov: 67 * Math.PI / 180 };
  try { Object.assign(cal, JSON.parse(localStorage.getItem(CAL_KEY) || '{}')); } catch (e) {}
  const saveCal = () => { try { localStorage.setItem(CAL_KEY, JSON.stringify(cal)); } catch (e) {} };
  const msg = (t) => { $('cam-msg').textContent = t || ''; };
  const deg = (r) => r * 180 / Math.PI;
  const angD = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

  // direction the back camera points (W3C deviceorientation: R = Rz(alpha)·Rx(beta)·Ry(gamma), camera looks along −z)
  function pose(alpha, beta, gamma) {
    const a = alpha * Math.PI / 180, b = beta * Math.PI / 180, g = gamma * Math.PI / 180;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
    const e = -(ca * sg + sa * sb * cg), n = -(sa * sg - ca * sb * cg), u = -cb * cg;
    // the screen's right edge in the world, for the roll (screen rotation turns it within the device plane)
    const th = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * Math.PI / 180;
    const c1 = [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg], c2 = [-sa * cb, ca * cb, sb];
    const rz = Math.cos(th) * c1[2] - Math.sin(th) * c2[2];
    return { heading: wrap(Math.atan2(e, n)), pitch: Math.asin(Math.max(-1, Math.min(1, u))), roll: -Math.asin(Math.max(-1, Math.min(1, rz))) };
  }
  function onOrient(e) {
    if (e.alpha == null) return;
    let alpha = e.alpha;
    // iOS: alpha starts at an arbitrary zero; webkitCompassHeading is the true compass, so learn the offset
    if (e.webkitCompassHeading != null && !e.absolute) {
      const raw = pose(alpha, e.beta, e.gamma).heading, off = angD(e.webkitCompassHeading * Math.PI / 180, raw);
      iosOff = iosOff == null ? off : iosOff + angD(off, iosOff) * 0.05;
      alpha = alpha - deg(iosOff);
    }
    const p = pose(alpha, e.beta, e.gamma);
    if (!sensor) sensor = { ...p };
    else {                                               // light smoothing: steady lines without lag
      sensor.heading = wrap(sensor.heading + angD(p.heading, sensor.heading) * 0.3);
      sensor.pitch += (p.pitch - sensor.pitch) * 0.3; sensor.roll += (p.roll - sensor.roll) * 0.3;
    }
  }
  // the view's width follows the lens so the camera image fills the screen
  function fit() {
    const vw = video.videoWidth, vh = video.videoHeight; if (!vw || !vh) return null;
    const focal = (Math.max(vw, vh) / 2) / Math.tan(cal.fov / 2), { W, H } = cssSize();
    const h = Math.min(2 * Math.atan(vw / 2 / focal), 2 * Math.atan(vh / 2 / focal) * W / H);
    PanoCam.lens(h);
    return focal;
  }
  // every animation frame: a pose change moves the view (a full redraw); a new camera frame alone only re-composes
  let vidNew = true;
  const onVid = () => { vidNew = true; if (C.on) video.requestVideoFrameCallback(onVid); };
  C.frame = () => {
    const focal = fit(); if (!focal) return;
    const base = sensor || { heading: prevHeading, pitch: 0, roll: 0 };
    const h = wrap(base.heading + cal.dh), pt = clampPitch(base.pitch + cal.dp), EPS = 4e-4;   // ~0.02°: sensor noise
    const roll = sensor ? sensor.roll : 0, cam = GLPano.cam;
    const moved = !cam || Math.abs(angD(h, view.heading)) > EPS || Math.abs(pt - view.pitch) > EPS || Math.abs(roll - cam.roll) > EPS || cam.focal !== focal;
    GLPano.setCam({ video, focal, roll: moved || !cam ? roll : cam.roll });
    if (moved) { PanoCam.look(h, pt); viewMoved(); }
    else if (vidNew && !needDraw) drawGL();
    vidNew = !video.requestVideoFrameCallback;          // without the callback, assume every frame is new
  };
  const inHimalaya = (la, lo) => la > 26 && la < 37.5 && lo > 72 && lo < 97.5;
  function hereDef(lat, lon) {
    const seen = new Set(), peaks = [];
    for (const v of VIEWPOINTS) for (const pk of v.peaks) {
      if (seen.has(pk[0])) continue; seen.add(pk[0]);
      if (azDist(lat, lon, pk[1], pk[2])[1] < 230000) peaks.push(pk);
    }
    peaks.sort((a, b) => b[3] - a[3]);
    return { id: `here-${lat.toFixed(3)}-${lon.toFixed(3)}`, here: true, name: 'Where you stand', short: 'Here', lat, lon, snap: 40, eyeAdd: 1.7,
      rivers: [], peaks, main: peaks[0] && peaks[0][0] };
  }
  function locate() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude: la, longitude: lo, accuracy } = pos.coords;
      if (!C.on) return;
      if (!inHimalaya(la, lo)) { msg(`You're outside the Himalaya, so this is the view from ${CUR.def.short || CUR.def.name}. Drag to explore.`); return; }
      if (CUR && azDist(CUR.lat, CUR.lon, la, lo)[1] < Math.max(800, accuracy)) return;
      msg('Drawing the mountains from where you stand…');
      const ok = await enterViewpoint(hereDef(la, lo));
      if (!C.on) return;
      msg(ok ? 'Point at the mountains, then drag the outline onto the real ridge.' : 'The terrain didn\'t load here. Showing the last viewpoint.');
      setTimeout(() => C.on && $('cam-msg').textContent.startsWith('Point') && msg(''), 6000);
    }, () => { if (C.on) msg('No location, so this is the view from ' + (CUR.def.short || CUR.def.name) + '.'); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  }
  C.start = async () => {
    if (C.on || !CUR || !GLPano.ok) { if (!GLPano.ok) alertCard('This phone can\'t run the camera stencil (it needs WebGL 2).'); return; }
    // iOS asks for motion access only from inside the tap, before anything else is awaited
    let motion = 'granted';
    try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') motion = await DeviceOrientationEvent.requestPermission(); } catch (e) { motion = 'denied'; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) { alertCard('The camera is blocked. Allow camera access for this page in your browser settings, then try again.'); return; }
    video.srcObject = stream; try { await video.play(); } catch (e) {}
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onVid);
    C.on = true; sensor = null; iosOff = null; locked = false; paintLock();
    prevStyle = GLPano.style; prevFov = view.hfov; prevHeading = view.heading; prevPitch = view.pitch;
    GLPano.setStyle('outline');
    closeTune(); hideInfo(); if (scopeOn) $('scope-btn').click();
    setEyeOffset(0);
    $('play').classList.add('cam'); $('play').classList.remove('nostencil');
    if (motion === 'granted') { addEventListener('deviceorientationabsolute', onAbs); addEventListener('deviceorientation', onOrientMaybe); }
    msg(motion === 'granted' ? 'Point at the mountains, then drag the outline onto the real ridge.' : 'No compass access: drag to turn the outline by hand.');
    locate();
  };
  // Android sends both events; the absolute one wins once it has arrived
  let gotAbs = false;
  function onAbs(e) { if (e.alpha != null) gotAbs = true; onOrient(e); }
  function onOrientMaybe(e) { if (!gotAbs) onOrient(e); }
  C.stop = () => {
    if (!C.on) return;
    C.on = false;
    removeEventListener('deviceorientationabsolute', onAbs); gotAbs = false; removeEventListener('deviceorientation', onOrientMaybe);
    if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null;
    GLPano.setCam(null); GLPano.setStyle(prevStyle || PREFS.style);
    $('play').classList.remove('cam', 'nostencil'); msg(''); GLPano.setArt({ edges: true }); $('cam-stencil').classList.remove('on');
    PanoCam.lens(prevFov || view.hfov); PanoCam.look(view.heading, clampPitch(view.pitch));
    viewMoved();
  };
  function paintLock() {
    $('cam-lock').classList.toggle('on', locked);
    $('cam-lock-shackle').setAttribute('d', locked ? 'M8 11V8a4 4 0 0 1 8 0v3' : 'M8 11V8a4 4 0 0 1 7.6-1.7');
    $('cam-lock').setAttribute('aria-label', locked ? 'Unlock the alignment' : 'Lock the alignment');
  }
  // drag: one finger moves the outline (heading and pitch correction); two fingers pinch the lens width
  C.down = (e) => {
    stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (locked) return;
    if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, dh: cal.dh, dp: cal.dp };
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: cal.fov }; drag = null; }
  };
  C.move = (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (locked) return;
    const ppr = cssSize().W / view.hfov;
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; C.setFov(pinch.fov * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y))); return; }
    if (!drag) return;
    // the outline follows the finger: dragging right turns the view left
    cal.dh = drag.dh - (e.clientX - drag.x) / ppr; cal.dp = drag.dp + (e.clientY - drag.y) / ppr;
  };
  C.up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { drag = null; saveCal(); } };
  C.zoom = (k) => { if (!locked) { C.setFov(cal.fov / k); saveCal(); } };
  C.setFov = (f) => { cal.fov = Math.max(30 * Math.PI / 180, Math.min(110 * Math.PI / 180, f)); };
  C.cal = () => ({ ...cal }); C.setCal = (o) => { Object.assign(cal, o); };
  C.setSensor = (o) => { sensor = o; };                 // tests

  // the picture: the GL frame (camera + lines) plus the peak names, burned into one image
  async function shoot() {
    drawGL();
    const glc = $('gl'), out = document.createElement('canvas'); out.width = glc.width; out.height = glc.height;
    const x = out.getContext('2d'); x.drawImage(glc, 0, 0);
    const k = glc.width / cssSize().W;
    if (!$('play').classList.contains('nostencil')) {
      x.save(); x.scale(k, k);
      for (const el of document.querySelectorAll('#labels .pk')) {
        if (el.hidden) continue;
        const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(el.style.transform); if (!m) continue;
        const px = +m[1], py = +m[2], stemH = parseFloat(el.querySelector('.stem').style.height) || 0;
        x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(px, py, 1, stemH);
        const name = el.querySelector('.txt').childNodes[0] ? el.querySelector('.txt').childNodes[0].textContent : '';
        const small = el.querySelector('.txt small'); const elev = small ? small.textContent : '';
        x.save(); x.translate(px - 3, py); x.rotate(-52 * Math.PI / 180);
        x.font = '13px -apple-system, "Segoe UI", Roboto, sans-serif'; const w1 = x.measureText(name).width;
        x.font = '10.5px -apple-system, "Segoe UI", Roboto, sans-serif'; const w2 = elev ? x.measureText(elev).width + 5 : 0;
        x.fillStyle = 'rgba(20,21,24,.72)'; x.beginPath(); (x.roundRect ? x.roundRect(0, -10.5, w1 + w2 + 13, 21, 6) : x.rect(0, -10.5, w1 + w2 + 13, 21)); x.fill();
        x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.font = '13px -apple-system, "Segoe UI", Roboto, sans-serif'; x.fillText(name, 6, 0.5);
        if (elev) { x.globalAlpha = .8; x.font = '10.5px -apple-system, "Segoe UI", Roboto, sans-serif'; x.fillText(elev, 6 + w1 + 5, 1); x.globalAlpha = 1; }
        x.restore();
      }
      x.restore();
    }
    // a small credit line, bottom left
    const when = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    x.font = `${12 * k}px -apple-system, "Segoe UI", Roboto, sans-serif`; x.fillStyle = 'rgba(255,255,255,.8)'; x.textBaseline = 'alphabetic';
    x.fillText(`Himalaya Skyline · ${CUR.def.name} · ${when}`, 14 * k, out.height - 14 * k);
    const blob = await new Promise((res) => out.toBlob(res, 'image/jpeg', 0.92));
    const file = new File([blob], `himalaya-skyline-${Date.now()}.jpg`, { type: 'image/jpeg' });
    $('play').classList.add('flash'); setTimeout(() => $('play').classList.remove('flash'), 180);
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Himalaya Skyline' }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  C.shoot = shoot;
  $('cam-btn').onclick = (e) => { e.stopPropagation(); C.start(); };
  $('cam-exit').onclick = () => C.stop();
  $('cam-lock').onclick = () => { locked = !locked; paintLock(); saveCal(); msg(locked ? 'Alignment locked.' : 'Drag the outline onto the real ridge; pinch to fix its size.'); };
  $('cam-stencil').onclick = () => { const off = $('play').classList.toggle('nostencil'); GLPano.setArt({ edges: !off }); $('cam-stencil').classList.toggle('on', off); };
  $('cam-shot').onclick = () => shoot();
  return C;
})();
function alertCard(t) { const m = $('cam-msg'); $('play').classList.add('cam-alert'); m.style.display = 'block'; m.textContent = t; setTimeout(() => { m.style.display = ''; m.textContent = ''; $('play').classList.remove('cam-alert'); }, 5000); }

// one animation loop: smooth zoom, momentum, fly-up film, redraw when anything moved, river glints
let lastT = performance.now(), tickOn = true;
function tick(t) {
  const dt = Math.min(64, t - lastT); lastT = t;
  if (CUR && !$('play').classList.contains('fade')) try {
    if (PanoCam.stepZoom(dt)) viewMoved();
    if (stepCoast(dt)) viewMoved();
    if (flying) stepFly(t);
    if (GLPano.ok && PanoCam.stepEye(dt)) { updateFlyUIGL(); viewMoved(); }
    if (intro && intro.gl) stepIntroGL(t);
    if (intro && intro.stage === 'sweep') requestDraw();
    if (Cam.on) Cam.frame();
    if (takeDraw()) {
      drawPano(); drawGL(); updateLabels(); drawCompass(); drawRose(); drawMini();
      if (scopeOn) updateScope(); if (guessTarget) positionGuess();
    }
    drawRivers(t);
  } catch (e) { console.error(e); }
  // on the home map nothing here has work: sleep (no frame callbacks, easier on a phone's battery) until the panorama is shown
  if (!CUR || $('play').classList.contains('fade')) { tickOn = false; return; }
  requestAnimationFrame(tick);
}
function wakeTick() { if (tickOn) return; tickOn = true; lastT = performance.now(); requestAnimationFrame(tick); }
new MutationObserver(wakeTick).observe($('play'), { attributes: true, attributeFilter: ['class'] });
requestAnimationFrame(tick);
// =====================================================================================
//  Home: map, grid, viewpoint cards
// =====================================================================================
let map = null, selected = null;
const vpMarkerEls = {};
const MT_SVG = '<svg class="mt" viewBox="0 0 28 20" aria-hidden="true"><path class="body" d="M1.5 18.5 9.6 6.2l3.5 5L17.6 3l8.9 15.5Z"/><path class="snow" d="M15.5 6.6 17.6 3l2.1 3.7-1.1-.7-1 .9-1-.9Z"/></svg>';
function buildGrid() {
  const g = $('grid'); g.innerHTML = '';
  const div = (cls, txt) => { const d = document.createElement('div'); d.className = cls; if (txt) d.textContent = txt; return d; };
  g.append(div('h'));
  SECTIONS.forEach((s, i) => { const h = div('h', s); h.title = SECTION_RIVERS[i]; g.append(h); });
  BELTS.forEach((b, r) => {
    g.append(div('rh', b));
    SECTIONS.forEach((s, c) => {
      const cell = div('cell' + (r === 1 ? ' greater' : '') + (c === SECTIONS.length - 1 ? ' last' : '') + (r === BELTS.length - 1 ? ' bottom' : ''));
      const here = VIEWPOINTS.filter(v => v.section === c && v.belt === r);
      here.forEach(v => {
        const pip = document.createElement('button'); pip.type = 'button'; pip.className = 'pip'; pip.title = v.name;
        pip.setAttribute('aria-label', v.name); pip.dataset.id = v.id; pip.innerHTML = MT_SVG;
        pip.onclick = () => selectVp(v);
        cell.append(pip);
      });
      if (!here.length) cell.append(div('dot'));
      g.append(cell);
    });
  });
  // the rivers that cut the sections, at the column borders
  g.append(div('rh'));
  const rv = div('rivers');
  ['Indus', 'Sutlej', 'Kali', 'Teesta', 'Dihang'].forEach((n, i) => { const sp = document.createElement('span'); sp.textContent = n; sp.style.left = (i * 25) + '%'; rv.append(sp); });
  g.append(rv);
}
function vpComplete(v) {
  const s = SAVE.solved[v.id]; if (!s) return false;
  return Object.keys(s).length >= Math.max(3, Math.ceil(v.peaks.length * 0.5));
}
function refreshHome() {
  document.querySelectorAll('.pip').forEach(p => {
    const v = VIEWPOINTS.find(x => x.id === p.dataset.id);
    p.classList.toggle('done', vpComplete(v)); p.classList.toggle('sel', selected === v);
  });
  for (const v of VIEWPOINTS) if (vpMarkerEls[v.id]) { vpMarkerEls[v.id].classList.toggle('done', vpComplete(v)); vpMarkerEls[v.id].classList.toggle('sel', selected === v); }
  for (const f of GameHooks.refreshHome) f();
}
// the viewpoint's card is the landing page's postcard (GameHooks.selectVp, src/landing.js); without it, just mark it selected
function selectVp(v) {
  if (GameHooks.selectVp) return GameHooks.selectVp(v);
  selected = v; refreshHome();
}

function addDetailedRiversToMap(id, rv) {
  if (!map || !map.getSource('rivers-detail')) return;
  detailFeatures[id] = rv.lines.map(ln => ({ type: 'Feature', properties: { w: Math.log10(ln.acc / 450 + 1) },
    geometry: { type: 'LineString', coordinates: Array.from({ length: ln.n }, (_, j) => [rv.verts[(ln.o + j) * 4], rv.verts[(ln.o + j) * 4 + 1]]) } }));
  map.getSource('rivers-detail').setData({ type: 'FeatureCollection', features: Object.values(detailFeatures).flat() });
}
const detailFeatures = {};

const PLACE_LABELS = [
  ['New Delhi', 28.61, 77.21, 'city'], ['Lahore', 31.55, 74.34, 'city'], ['Jaipur', 26.91, 75.79, 'city'], ['Lucknow', 26.85, 80.95, 'city'],
  ['Patna', 25.59, 85.14, 'city'], ['Kolkata', 22.57, 88.36, 'city'], ['Kathmandu', 27.72, 85.32, 'city'], ['Thimphu', 27.47, 89.64, 'city'],
  ['Dhaka', 23.81, 90.41, 'city'], ['Lhasa', 29.65, 91.17, 'city'],
  ['Indo-Gangetic Plain', 26.6, 82.6, 'region'], ['Thar Desert', 27.1, 71.4, 'region'], ['Tibetan Plateau', 33.4, 88.5, 'region'],
];
// The overview's height data ships with the page (assets/dem, zoom 0-7, lossless WebP of the same Terrarium tiles), so the whole
// range comes from the site's own fast CDN in one go instead of square by square from a far-away bucket; closer zooms stream as before.
const FOG_GROUND = ['interpolate', ['linear'], ['zoom'], 8, 0.8, 11.5, 0.05];   // close to the ground the fog draws back, so far peaks stand clear as in the window photos
const FOG_HORIZON = ['interpolate', ['linear'], ['zoom'], 8, 0.6, 11.5, 0.3];
const DEM_LOCAL = { maxz: 7, w: 66, e: 102, s: 20, n: 41 };
// plus the closer tiles the two window views and their opening drift need (recorded at 1440 and 1920 px wide), so the clouds
// part onto a finished view; any window photo added later should get its tiles listed here too
const DEM_WINDOW = new Set('10/758/428 10/758/429 10/759/428 10/759/429 10/760/428 10/761/430 10/762/430 10/763/430 11/1516/856 11/1517/856 11/1517/857 11/1517/858 11/1518/856 11/1518/857 11/1518/858 11/1518/859 11/1519/856 11/1519/857 11/1519/858 11/1524/860 11/1524/861 11/1525/860 11/1525/861 11/1525/862 11/1526/860 11/1526/861 11/1526/862 11/1527/860 12/3035/1716 12/3036/1716 12/3036/1717 12/3036/1718 12/3037/1716 12/3037/1717 12/3037/1718 12/3038/1716 12/3050/1722 12/3050/1723 12/3050/1724 12/3051/1722 12/3051/1723 12/3051/1724 12/3051/1725 12/3052/1722 12/3052/1723 12/3052/1724 12/3053/1722 8/189/106 8/190/106 8/190/107 8/191/106 8/191/107 9/378/212 9/378/213 9/379/212 9/379/213 9/379/214 9/380/212 9/380/213 9/380/214 9/380/215 9/381/212 9/381/214 9/381/215 9/382/214'.split(' '));
function demLocal(z, x, y) {
  if (DEM_WINDOW.has(z + '/' + x + '/' + y)) return true;
  if (z > DEM_LOCAL.maxz) return false;
  const n = 2 ** z, lon0 = x / n * 360 - 180, lon1 = (x + 1) / n * 360 - 180;
  const lat = (t) => Math.atan(Math.sinh(Math.PI * (1 - 2 * t / n))) * 180 / Math.PI;
  return lon1 > DEM_LOCAL.w && lon0 < DEM_LOCAL.e && lat(y + 1) < DEM_LOCAL.n && lat(y) > DEM_LOCAL.s;
}
function demProtocol() {
  if (demProtocol.done || !window.maplibregl || !maplibregl.addProtocol) return !!demProtocol.done; demProtocol.done = true;
  addEventListener('beforeunload', () => { demProtocol.leaving = true; }); addEventListener('pageshow', () => { demProtocol.leaving = false; });
  maplibregl.addProtocol('hdem', async (params, abort) => {
    const [z, x, y] = params.url.slice(7).split('/').map(Number);
    const local = demLocal(z, x, y), url = local ? `assets/dem/${z}/${x}/${y}.webp` : TILE_URLS[0].replace('{z}', z).replace('{x}', x).replace('{y}', y);
    // tiles the panorama's warm build already fetched sit in the device store: the dive's close-up ground comes from there, at once
    if (!local) { const store = await openTileStore(); if (store) { try { const hit = await store.match(url); if (hit) return { data: await hit.arrayBuffer() }; } catch (e) {} } }
    let r;
    try {
      r = await fetch(url, { signal: abort.signal });
      if (!r.ok && url.startsWith('assets/')) r = await fetch(TILE_URLS[0].replace('{z}', z).replace('{x}', x).replace('{y}', y), { signal: abort.signal });
    } catch (e) {
      // leaving the page (Fly-In opens the film while tiles still load) cuts these fetches: report it as an abort, which
      // MapLibre drops quietly, instead of a "Failed to fetch" console error (trek-pano.test.js)
      if (demProtocol.leaving) throw new DOMException('page is closing', 'AbortError');
      throw e;
    }
    if (!r.ok) throw new Error('tile ' + r.status);
    return { data: await r.arrayBuffer() };
  });
  return true;
}
// what the first map picture does not need, once that picture is up: the panorama's shader programs and the contour view
// (the map is often up while the window seat still covers it: the best moment, as long as nobody is scrolling through it)
function lateStart() {
  let touched = 0; const on = () => { touched = performance.now(); };
  for (const ev of ['wheel', 'touchmove', 'pointerdown', 'keydown']) addEventListener(ev, on, { passive: true, capture: true });
  const calm = () => performance.now() - touched > 1200;
  GLPano.prepare(calm);
  const code = () => (calm() ? loadExploded().catch(() => {}) : setTimeout(code, 400)); code();
}
function initMap() {
  const DEM = { type: 'raster-dem', tiles: demProtocol() ? ['hdem://{z}/{x}/{y}'] : TILE_URLS.slice(0, 1), encoding: 'terrarium', tileSize: 256, maxzoom: 12,
    attribution: 'Terrain: Mapzen / AWS Terrain Tiles (SRTM, GMTED, ETOPO1) · Rivers: Natural Earth and traced from terrain' };
  const mapOpts = {
    container: 'map',
    style: {
      version: 8,
      transition: { duration: 0, delay: 0 },   // paint changes land at once: a 300 ms colour fade left the terrain's cached drape stuck on the old theme
      sources: { dem: DEM, demArt: DEM,   // terrain keeps its own source (MapLibre's advice); relief and shading share one, so each tile is fetched twice, not three times
        rivers: { type: 'geojson', data: { type: 'FeatureCollection', features: NE_RIVERS.map(c => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } })) } },
        'rivers-detail': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#f6f3ec' } },   // paper from the first frame: no dark flash before the theme applies
        { id: 'relief', type: 'color-relief', source: 'demArt', paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'],
          -400, '#dce5e9', -1, '#e2e9eb', 0, '#ece6d5', 250, '#eeeadb', 500, '#eeede1', 800, '#ebeee4', 2000, '#e4ebe5', 3500, '#e2e7ee', 4800, '#e6e2ee', 5600, '#f0eef4', 7000, '#faf9f6'] } },
        { id: 'shade', type: 'hillshade', source: 'demArt', paint: {
          'hillshade-method': 'multidirectional',
          'hillshade-illumination-direction': [270, 315, 0, 45], 'hillshade-illumination-altitude': [30, 30, 30, 30],
          'hillshade-highlight-color': ['#ffffff', '#f0f6ff', '#ffffff', '#f6f9ff'],
          'hillshade-shadow-color': ['#06090f', '#0a0f18', '#06090f', '#0b1019'], 'hillshade-exaggeration': 0.6 } },
        { id: 'rivers-casing', type: 'line', source: 'rivers', layout: { visibility: RIVERS_ON ? 'visible' : 'none', 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#0b0e13', 'line-opacity': 0.55, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3, 8, 5.5] } },
        { id: 'rivers', type: 'line', source: 'rivers', layout: { visibility: RIVERS_ON ? 'visible' : 'none', 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#7cc8ff', 'line-opacity': 0.95, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.3, 8, 2.8] } },
        { id: 'rivers-detail', type: 'line', source: 'rivers-detail', minzoom: 7, layout: { visibility: RIVERS_ON ? 'visible' : 'none', 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#6ec3ff', 'line-opacity': 0.8,
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, ['*', 0.7, ['+', 0.4, ['get', 'w']]], 13, ['*', 2.2, ['+', 0.4, ['get', 'w']]]] } },
      ],
      terrain: { source: 'dem', exaggeration: 1 },
      sky: { 'sky-color': '#e6edf4', 'horizon-color': '#f4ebe2', 'fog-color': '#f1f1ee', 'sky-horizon-blend': 0.7, 'horizon-fog-blend': FOG_HORIZON, 'fog-ground-blend': FOG_GROUND,
        'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 10, 1, 13, 0] },
    },
    center: [83.2, 30.4], zoom: 4.7, pitch: 20, bearing: 0, maxPitch: 95,
    maxBounds: window.ENGINE_TERRA ? [[55, 4], [112, 47]] : [[55, -4], [112, 50]], attributionControl: { compact: true },   // MapLibre: roomy enough for a tall phone to open on the whole range (rangeCam); Terra keeps its soft-edged region
    pixelRatio: Math.min(devicePixelRatio || 1, 2), fadeDuration: 180, maxTileCacheZoomLevels: 9, refreshExpiredTiles: false,
    cancelPendingTileRequestsWhileZooming: false, maxZoom: 14,   // coarse tiles keep arriving during a flight, so there is always something under the camera
  };
  map = window.ENGINE_TERRA ? new Terra(mapOpts) : new maplibregl.Map(mapOpts);
  if (!window.ENGINE_TERRA) map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  const Mk = window.ENGINE_TERRA ? Terra.Marker : maplibregl.Marker;
  smoothMap(); mapMouseTurn();
  map.once('style.load', applyMapTheme); map.on('load', applyMapTheme);
  for (const v of VIEWPOINTS) {
    const el = document.createElement('div'); el.className = 'vp-marker';
    el.innerHTML = '<div class="nm"></div><div class="badge">' + MT_SVG + '</div>'; el.querySelector('.nm').textContent = v.short;
    el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-label', v.name);
    el.addEventListener('click', (e) => { e.stopPropagation(); selectVp(v); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') selectVp(v); });
    new Mk({ element: el, anchor: 'bottom' }).setLngLat([v.lon, v.lat]).addTo(map);
    vpMarkerEls[v.id] = el;
  }
  // a light hand of geography so the plains read as India from above: a few cities and the great physical regions (no borders)
  // drawn by the map itself (a symbol layer of small pre-rendered images), so they move with the map on the GPU instead of as page elements
  // the label sprites are drawn with Cormorant Garamond: wait for it (at most 4 s) so they never bake in a fallback font
  const fontsIn = () => (document.fonts ? Promise.race([
    Promise.all([document.fonts.load('600 12px "Cormorant Garamond"'), document.fonts.load('italic 500 12px "Cormorant Garamond"')]).catch(() => {}),
    new Promise((res) => setTimeout(res, 4000))]) : Promise.resolve());
  map.on('groundwait', () => mapWaiting(true)); map.on('ground', () => mapWaiting(false));   // Terra only
  map.once('load', () => { fontsIn().then(addPlaceLabels); setTimeout(lateStart, 300); });
  for (const [name, lat, lon] of RIVERS_ON ? MAJOR_RIVERS : []) {
    const el = document.createElement('div'); el.className = 'river-lbl'; el.textContent = name;
    new Mk({ element: el }).setLngLat([lon, lat]).addTo(map);
  }
  refreshHome();
}

// Place labels as map images: no glyph server needed, and no page elements to reposition every frame
// dark: brighter letters with a dark edge, since the ground can be bright snow or black plain (22 Dec)
const placeInk = () => { const N = DESIGN.themes.dark; return PREFS.theme === 'dark' ? [N.ink2, N.labelHalo] : [DESIGN.themes.light.ink3, null]; };
const regionInk = () => (PREFS.theme === 'dark' ? .85 : .6);   // how strong the big region names are
function placeLabelImage(name, kind, [color, halo]) {
  const R = 2, city = kind === 'city', c = document.createElement('canvas'), g = c.getContext('2d');
  const font = city ? `italic 500 ${13.5 * R}px "Cormorant Garamond", Georgia, serif` : `600 ${12 * R}px "Cormorant Garamond", Georgia, serif`;   // the token reading font
  const text = city ? name : name.toUpperCase().split('').join(String.fromCharCode(8202, 8202));   // hair spaces for the tracked caps
  g.font = font; const w = Math.ceil(g.measureText(text).width) + (city ? 9 * R : 0) + 4 * R, h = 16 * R;
  c.width = w; c.height = h; g.font = font; g.fillStyle = color; g.textBaseline = 'middle';
  if (city) { g.globalAlpha = .75; g.beginPath(); g.arc(2 * R + 2 * R, h / 2, 2 * R, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
  if (halo) { g.strokeStyle = halo; g.lineWidth = 3 * R; g.lineJoin = 'round'; g.strokeText(text, city ? 11 * R : 2 * R, h / 2 + R * .5); }
  g.fillText(text, city ? 11 * R : 2 * R, h / 2 + R * .5);
  return { width: w, height: h, data: new Uint8Array(g.getImageData(0, 0, w, h).data.buffer), pixelRatio: R };
}
function addPlaceLabels() {
  if (!map || map.getLayer('place-lbl')) return;
  const color = placeInk();
  for (const [name, , , kind] of PLACE_LABELS) { const im = placeLabelImage(name, kind, color); map.addImage('pl-' + name, { width: im.width, height: im.height, data: im.data }, { pixelRatio: im.pixelRatio }); }
  map.addSource('place-lbl', { type: 'geojson', data: { type: 'FeatureCollection', features: PLACE_LABELS.map(([name, lat, lon, kind]) => ({ type: 'Feature', properties: { img: 'pl-' + name, kind }, geometry: { type: 'Point', coordinates: [lon, lat] } })) } });
  map.addLayer({ id: 'place-lbl', type: 'symbol', source: 'place-lbl', layout: { 'icon-image': ['get', 'img'], 'icon-anchor': ['match', ['get', 'kind'], 'city', 'left', 'center'],
    'icon-offset': ['match', ['get', 'kind'], 'city', ['literal', [-4, 0]], ['literal', [0, 0]]], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'viewport' },
    paint: { 'icon-opacity': ['match', ['get', 'kind'], 'region', regionInk(), 1] } });
}
function recolorPlaceLabels() {
  if (!map || !map.getLayer || !map.getLayer('place-lbl')) return;
  const color = placeInk();
  for (const [name, , , kind] of PLACE_LABELS) { const im = placeLabelImage(name, kind, color); try { map.updateImage('pl-' + name, { width: im.width, height: im.height, data: im.data }); } catch (e) {} }
}

// Smooth map movement, in the spirit of Lenis: the wheel, the trackpad and the zoom buttons only move a target zoom, and a
// critically damped spring carries the camera toward it every frame (frame-rate independent, keeps its speed between wheel
// bursts, never restarts). A released drag glides to rest. Close in, the camera tilts up a little to look across the peaks.
const glide = (t) => 1 - Math.pow(1 - t, 4);                          // fast start, long soft landing
const Glide = { tz: null, v: 0, around: null, raf: 0, own: false, stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.tz = null; this.v = 0; } };
function smoothMap() {
  if (window.ENGINE_TERRA) return;   // Terra drives its own spring camera and has no MapLibre controls to wire
  try {
    map.dragPan.enable({ linearity: .3, easing: glide, deceleration: 2600, maxSpeed: 1600 });
    map.scrollZoom.disable();                         // replaced by the spring below
    map.touchZoomRotate.enableRotation();
  } catch (e) {}
  const OMEGA = 16;                                   // spring stiffness: light and quick, settles in about a quarter of a second
  let last = 0;
  const step = (now) => {
    const dt = Math.min(.05, Math.max(.001, (now - last) / 1000)); last = now;
    const z = map.getZoom(), d = z - Glide.tz, j = Glide.v + OMEGA * d, e = Math.exp(-OMEGA * dt);
    let nz = Glide.tz + (d + j * dt) * e; Glide.v = (Glide.v - OMEGA * j * dt) * e;
    const done = Math.abs(nz - Glide.tz) < .0015 && Math.abs(Glide.v) < .01; if (done) nz = Glide.tz;
    // closer than the range view, lift the eye toward the horizon so peaks are seen across, not from straight above
    const p = map.getPitch(), want = nz > 7 && nz > z ? Math.min(68, 30 + (nz - 6.5) * 6) : p;
    Glide.own = true;
    map.easeTo({ zoom: nz, pitch: want > p ? p + (want - p) * (1 - e) : p, around: Glide.around || undefined, duration: 0 });
    Glide.own = false;
    if (done) { Glide.raf = 0; Glide.tz = null; Glide.v = 0; return; }
    Glide.raf = requestAnimationFrame(step);
  };
  const push = (dz, around) => {
    if (map.isEasing() && !Glide.raf) map.stop();
    const lo = map.getMinZoom(), hi = map.getMaxZoom();
    Glide.tz = Math.max(lo, Math.min(hi, (Glide.tz == null ? map.getZoom() : Glide.tz) + dz)); Glide.around = around;
    if (!Glide.raf) { last = performance.now(); Glide.raf = requestAnimationFrame(step); }
  };
  Glide.push = push;   // the keyboard's + and - feed the same spring
  // any other camera move (a flight, the dive, a drag) takes over from the spring
  map.on('movestart', (e) => { if (!Glide.own && Glide.raf && !(e.originalEvent && e.originalEvent.type === 'wheel')) Glide.stop(); });
  const box = map.getCanvasContainer();
  box.addEventListener('wheel', (e) => {
    e.preventDefault();
    let dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1);
    const dz = Math.max(-1, Math.min(1, -dy / (e.ctrlKey ? 110 : 320)));   // ctrl+wheel is a trackpad pinch: finer deltas
    const r = box.getBoundingClientRect();
    push(dz, map.unproject([e.clientX - r.left, e.clientY - r.top]));
  }, { passive: false });
  // the zoom and compass buttons feed the same spring
  const wire = () => {
    const zi = document.querySelector('#home .maplibregl-ctrl-zoom-in'), zo = document.querySelector('#home .maplibregl-ctrl-zoom-out'), cp = document.querySelector('#home .maplibregl-ctrl-compass');
    if (!zi) return setTimeout(wire, 200);
    const btn = (dz) => (e) => { e.preventDefault(); e.stopPropagation(); push(dz, null); };
    zi.addEventListener('click', btn(1), true); zo.addEventListener('click', btn(-1), true);
    cp.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); Glide.stop(); map.easeTo({ bearing: 0, pitch: 0, duration: 1100, easing: glideIO }); }, true);
  };
  wire();
}

// Desktop map controls, like a photo map: Shift+drag (or right-drag) turns and tilts, and the keyboard moves the camera.
// One small set of camera steps that work the same on MapLibre and on Terra; the landing's key handler calls them.
const RANGE = { w: 72.5, e: 96, s: 26, n: 36.5 };   // the whole range, Nanga Parbat to Namcha Barwa, with the plains below
const mercDeg = (lat) => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI;
// the camera that shows the whole range on this screen (zoomed so it fits, with a margin), facing north, lightly tilted
function rangeCam() {
  const el = map ? (map.getContainer ? map.getContainer() : map.container) : null, W = (el && el.clientWidth) || innerWidth, H = (el && el.clientHeight) || innerHeight;
  const zw = Math.log2(W * 360 / (512 * (RANGE.e - RANGE.w))), zh = Math.log2(H * 360 / (512 * (mercDeg(RANGE.n) - mercDeg(RANGE.s))));
  const lo = map && map.getMinZoom ? map.getMinZoom() : 0;
  return { center: [(RANGE.w + RANGE.e) / 2, (RANGE.s + RANGE.n) / 2], zoom: Math.max(lo, Math.min(zw, zh) - 0.25), pitch: 20, bearing: 0 };
}
const MapNav = {
  maxPitch() { return map.isTerra ? Terra.pitchCap(map.getZoom()) : Math.min(85, map.getMaxPitch()); },
  ease(cam, ms = 320) { if (Glide.raf) Glide.stop(); map.easeTo({ ...cam, duration: reduced ? 0 : ms, easing: glide }); },
  // a step of the screen in pixels: turned by the bearing into a move of the centre (good enough at every zoom on the range)
  pan(dx, dy) {
    const c = map.getCenter(), b = map.getBearing() * Math.PI / 180, k = 360 / (512 * Math.pow(2, map.getZoom()));
    const ex = dx * Math.cos(b) - dy * Math.sin(b), ny = dx * Math.sin(b) + dy * Math.cos(b);
    this.ease({ center: [c.lng + ex * k, c.lat - ny * k * Math.cos(c.lat * Math.PI / 180)] }, 260);
  },
  zoom(dz) { if (Glide.push) Glide.push(dz, null); else this.ease({ zoom: Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), map.getZoom() + dz)) }, 380); },
  turn(deg) { this.ease({ bearing: map.getBearing() + deg }); },
  tilt(deg) { this.ease({ pitch: Math.max(0, Math.min(this.maxPitch(), map.getPitch() + deg)) }); },
  north() { this.ease({ bearing: 0 }, 900); },
  flat() { this.ease({ pitch: 0 }, 900); },
  range() { if (Glide.raf) Glide.stop(); map.flyTo({ ...rangeCam(), duration: reduced ? 0 : 1600, curve: 1.2, easing: glideIO, essential: true }); },
};
// Shift+drag with the mouse: across turns the map, up and down tilts it. Caught before the map's own handlers, so
// MapLibre's Shift box-zoom and Terra's pan never start.
function mapMouseTurn() {
  const host = map.getContainer ? map.getContainer() : map.container; let d = null;
  try { if (map.boxZoom) map.boxZoom.disable(); if (map.keyboard) map.keyboard.disable(); } catch (e) {}   // the page's own keys drive both engines (see KEYS)
  const down = (e) => {
    if (!e.shiftKey || e.button !== 0 || (e.pointerType && e.pointerType !== 'mouse')) return;
    if (e.target.closest('.vp-marker, .maplibregl-ctrl, button, a')) return;
    const home = document.getElementById('home'); if (home && home.classList.contains('gone')) return;
    e.preventDefault(); e.stopPropagation();
    if (e.type === 'mousedown') return;   // the pointerdown already started it
    if (Glide.raf) Glide.stop(); map.stop();
    d = { x: e.clientX, y: e.clientY, b: map.getBearing(), p: map.getPitch() }; document.body.classList.add('map-turning');
  };
  host.addEventListener('pointerdown', down, true); host.addEventListener('mousedown', down, true);
  addEventListener('pointermove', (e) => {
    if (!d) return;
    const b = d.b + (e.clientX - d.x) * 0.5, p = Math.max(0, Math.min(MapNav.maxPitch(), d.p - (e.clientY - d.y) * 0.4));
    map.jumpTo({ bearing: b, pitch: p });
  });
  const up = () => { if (!d) return; d = null; document.body.classList.remove('map-turning'); };
  addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up);
}

// Light / dark home map, matching the panorama theme
// The grey "film" grade of the dive and the way back, done in the map's own paint (0 = colour, 1 = grey) instead of a CSS
// filter: a filter over a moving WebGL canvas is re-composited every frame and stutters on phones.
let MAP_GRADE = 0, gradeAnim = 0;
function gradeHex(c) {
  if (!MAP_GRADE || typeof c !== 'string' || c[0] !== '#') return c;
  const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, L = PREFS.theme !== 'dark';
  let y = (.299 * r + .587 * g + .114 * b) / 255;
  y = L ? (y * 1.12 - .5) * .9 + .5 : (y * .9 - .5) * 1.08 + .5;   // the old filter's brightness and contrast
  const t = Math.max(0, Math.min(255, y * 255)), k = MAP_GRADE;
  const h = (v) => Math.round(v).toString(16).padStart(2, '0');
  return '#' + h(r + (t - r) * k) + h(g + (t - g) * k) + h(b + (t - b) * k);
}
function mapGradeTo(target, ms) {
  cancelAnimationFrame(gradeAnim);
  const from = MAP_GRADE, t0 = performance.now(); let last = -1e9;
  const step = (now) => {
    const k = ms > 0 ? Math.min(1, (now - t0) / ms) : 1;
    if (k >= 1 || now - last >= 32) { last = now; MAP_GRADE = from + (target - from) * glideIO(k); if (map && map.isTerra) map.setGrade(MAP_GRADE); else applyMapTheme(true); }   // ~30 steps a second is plenty for a colour fade
    if (k < 1) gradeAnim = requestAnimationFrame(step); else if (!MAP_GRADE) $('home').classList.remove('native');
  };
  step(t0);
}
function applyMapTheme(gradeOnly) {
  if (!map || !map.getLayer || !map.getLayer('relief')) return;
  const L = PREFS.theme !== 'dark';   // pastel atlas by default; the moon button switches map and panorama together
  if (map.isTerra) map.setGrade(MAP_GRADE);
  const G = map.isTerra ? (c => c) : gradeHex, Ga = (a) => a.map(G);
  try {
    // colours from the design tokens: the pastel atlas by day, Summit Noir charcoal by night (owner, 12 Dec 2026)
    const A = DESIGN.themes.atlas, N = DESIGN.themes.dark, tod = L ? todNow() : null, r = DESIGN.timeOfDay.reach;
    const four = (c) => [c, c, c, c];
    map.setPaintProperty('bg', 'background-color', G(L ? A.paper : N.paper));
    map.setPaintProperty('relief', 'color-relief-color', ['interpolate', ['linear'], ['elevation'], ...[].concat(...(L ? A.relief : N.relief).map(([e, c]) => [e, G(c)]))]);
    map.setPaintProperty('shade', 'hillshade-shadow-color', Ga(L ? ['#a6a9bb', '#b0b2c2', '#a6a9bb', '#b4b6c6'] : four(N.hillShadow)));
    map.setPaintProperty('shade', 'hillshade-exaggeration', L ? A.hillStrength : N.hillStrength);
    map.setPaintProperty('rivers', 'line-color', G(L ? A.river : N.river));
    map.setPaintProperty('rivers-casing', 'line-color', G(L ? A.riverCasing : N.paperDeep));
    map.setPaintProperty('rivers-casing', 'line-opacity', L ? 0.8 : 0.55);
    map.setPaintProperty('shade', 'hillshade-highlight-color', Ga(four(L ? A.hillHighlight : N.hillHighlight)));
    map.setPaintProperty('rivers-detail', 'line-color', G(L ? A.river : N.river));
    const sky = L ? { top: tod ? hexMix(A.skyTop, tod.skyTop, r.sky * .85) : A.skyTop, hor: tod ? hexMix(A.skyHorizon, tod.skyLow, r.sky) : A.skyHorizon, fog: tod ? hexMix(A.fog, tod.mist, r.mist) : A.fog }
      : { top: N.skyTop, hor: N.skyHorizon, fog: N.fog };
    map.setSky({ 'sky-color': G(sky.top), 'horizon-color': G(sky.hor), 'fog-color': G(sky.fog), 'sky-horizon-blend': 0.7, 'horizon-fog-blend': FOG_HORIZON, 'fog-ground-blend': FOG_GROUND, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 10, 1, 13, 0] });
    for (const id of ['lp-topo', 'lp-topo-dots']) if (map.getLayer(id)) map.setPaintProperty(id, 'line-color', G(L ? A.contour : N.contour));
    if (map.getLayer('place-lbl')) map.setPaintProperty('place-lbl', 'icon-opacity', ['match', ['get', 'kind'], 'region', regionInk() * (1 - MAP_GRADE), 1 - MAP_GRADE]);
    if (map.isTerra) map.setDayNight(L);   // §13.7: Terra drives the light sky/sun by the local hour (fixed night in dark)
    if (!gradeOnly) recolorPlaceLabels();
    if (map.terrain) { map.terrain.tileManager.freeRtt(); map.triggerRepaint(); }   // redraw the drape over the 3D terrain now, not at the next move
  } catch (e) { console.warn(e); }
}

// Load MapLibre from the first CDN that answers. The game still works without it (no fly-in).
function loadMapLibre() {
  // sha384 of maplibre-gl@5.24.1 dist/maplibre-gl.js and .css (npm tarball = what unpkg and jsdelivr serve);
  // tests/csp-sri.test.js checks them against tests/node_modules/maplibre-gl.
  const MAPLIBRE_SRI = {
    js: 'sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL',
    css: 'sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK',
  };
  const SRC = [
    ['https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.js', 'https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.css'],
    ['https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.js', 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.css'],
  ];
  return new Promise((resolve) => {
    let i = 0;
    const next = () => {
      if (window.maplibregl) return resolve(true);
      if (i >= SRC.length) return resolve(false);
      const [js, css] = SRC[i++];
      // Subresource Integrity: the browser refuses a copy whose bytes differ from the pinned 5.24.1 release (a tampered
      // or swapped CDN file then counts as a failed CDN and the next one is tried). Update both hashes with the version.
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = css; l.integrity = MAPLIBRE_SRI.css; l.crossOrigin = 'anonymous'; document.head.append(l);
      const s = document.createElement('script'); s.src = js; s.integrity = MAPLIBRE_SRI.js; s.crossOrigin = 'anonymous'; s.onload = () => resolve(!!window.maplibregl); s.onerror = next; document.head.append(s);
    };
    next();
  });
}

function setGrid(open) {
  const gp = $('grid-panel'); gp.classList.toggle('tucked', !open);
  $('gp-tab').setAttribute('aria-expanded', open); $('gp-tab').setAttribute('aria-label', open ? 'Hide the Himalaya grid' : 'Show the Himalaya grid');
}
$('gp-tab').onclick = () => setGrid($('grid-panel').classList.contains('tucked'));
setTimeout(() => setGrid(true), reduced ? 0 : 900);
buildGrid();
// "Can't show this here": when the map can't start (its library didn't load, the browser has no WebGL, or the
// engine failed to build), say so plainly in the map's place and point to what still works. The viewpoints play
// without the map.
const MAP_OFF_TEXT = {
  webgl: 'This browser can\'t draw the 3D map: WebGL is switched off or not supported here. Pick a viewpoint below to play. Turning on hardware acceleration, or opening the page in Chrome, Edge or Safari, brings the map back.',
  library: 'The map library didn\'t load, so there\'s no fly-in. Pick a viewpoint below to play.',
  error: 'The map couldn\'t start in this browser. Pick a viewpoint below to play.',
};
function mapUnavailable(why) {
  const box = document.createElement('div'), tag = document.createElement('span'), p = document.createElement('p');
  box.className = 'card map-off'; box.setAttribute('role', 'status'); tag.className = 'tag';
  tag.textContent = 'Map unavailable'; p.textContent = MAP_OFF_TEXT[why] || MAP_OFF_TEXT.error;
  box.append(tag, p); $('map').replaceChildren(box);
}
// Terra's terrain picture failed to arrive and is being asked for again: say so instead of showing an empty sky
function mapWaiting(on) {
  const old = $('map').querySelector('.map-wait'); if (!on) { if (old) old.remove(); return; }
  if (old) return;
  const p = document.createElement('p'); p.className = 'map-wait'; p.setAttribute('role', 'status');
  p.textContent = 'The mountains haven\'t loaded yet. The map keeps trying.'; $('map').append(p);
}
function canvasHas(type) { try { return !!document.createElement('canvas').getContext(type); } catch (e) { return false; } }
function startMap() {
  try { initMap(); } catch (e) {
    if (map) { console.error(e); return; }                // a late error: the map itself is up and stays usable
    const noGL = !canvasHas('webgl2') && !canvasHas('webgl');
    if (noGL) console.warn('map: no WebGL', e && e.message); else console.error(e);
    mapUnavailable(noGL ? 'webgl' : 'error');
  }
}
// MapLibre loads only for its own engine: ?engine=maplibre, no WebGL2, or Terra failing to start (then it takes over)
function startMapLibre() {
  takeEarlyGround();   // let go of Terra's picture, if it was asked for
  return loadMapLibre().then((ok) => {
    if (ok) startMap();
    else mapUnavailable('library');
    refreshHome();
  });
}
if (window.ENGINE_TERRA) {
  try { initMap(); } catch (e) { console.warn('map: Terra could not start, falling back to MapLibre:', e && e.message); map = null; }
  if (!map) { window.ENGINE_TERRA = false; $('map').replaceChildren(); startMapLibre(); }
  if (map && map.overview) { const rb = $('map-reset'); rb.hidden = false; rb.onclick = () => { if (typeof Glide !== 'undefined' && Glide.stop) Glide.stop(); map.overview(reduced ? 0 : 1400); try { Sound.tick(); } catch (e) {} }; }
  if (map) { map.jumpTo(rangeCam()); refreshHome(); }   // the whole range on this screen, from the first picture on: it may be up before landing.js has run
} else startMapLibre();
const GameTest = { VIEWPOINTS, exploded: () => (typeof Exploded === 'undefined' ? { open: false } : Exploded.state()), motion: () => Motion.state(), springStep: Motion.step, ripple: () => Ripple.state(), get CUR() { return CUR; }, view, selectVp, enterViewpoint, showPlay, onViewChanged, goHome, animateTo,
  diveStats: () => window.__diveStats && window.__diveStats.last, warmState: () => (Warm.job ? { id: Warm.job.def.id, ready: !!Warm.job.S, ms: Warm.job.tReady ? Math.round(Warm.job.tReady - Warm.job.t0) : null } : null),
  ready: () => !!(CUR && (GLPano.ok ? GLPano.ready : (G && visibleReady(G)))),
  glActive: () => GLPano.ok && !!GLPano.mesh,
  glSetEdges: (on) => { GLPano.setArt({ edges: !!on }); },
  setArt: (o) => { GLPano.setArt(o); requestDraw(); },
  project,
  // terrain cells of the depth grid: css x, y, distance, height and azimuth
  gridInfo: () => { const g = GLPano.readDepthGrid(4), v = g.view, out = [];
    for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const d = g.data[j * g.w + i]; if (d === Infinity) continue;
      const x = (i + 0.5) / g.sx / g.s, y = (j + 0.5) / g.sy / g.s, alt = v.pitch + (v.H / 2 - y) / v.ppr;
      out.push({ x, y, d, h: v.eye + d * Math.tan(alt) + d * d * CURV, az: wrap(v.heading + (x - v.W / 2) / v.ppr) }); }
    return out; },
  // how much each polar point [az, d] faces the sun (the shader's hillshade term), from worker heights
  sunFacing: async (pts) => { const e = 300, q = [];
    for (const [az, d] of pts) { const x = d * Math.sin(az), y = d * Math.cos(az); for (const [dx, dy] of [[e, 0], [-e, 0], [0, e], [0, -e]]) q.push([Math.atan2(x + dx, y + dy), Math.hypot(x + dx, y + dy)]); }
    const h = (await ask(workers[0], { cmd: 'elev', pts: q })).h;
    return pts.map((_, k) => { const gx = (h[k * 4] - h[k * 4 + 1]) / (2 * e), gy = (h[k * 4 + 2] - h[k * 4 + 3]) / (2 * e); return (gx * 0.5417 - gy * 0.5417 + 0.6428) / Math.sqrt(gx * gx + gy * gy + 1) - 0.6428; }); },
  glOn: () => GLPano.ok,
  glAlphaMin: () => { drawGL(); const gl = GLPano.gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); let m = 255; for (let i = 3; i < b.length; i += 4) if (b[i] < m) m = b[i]; return m; },
  get guessTarget() { return guessTarget; },
  get eyeOff() { return eyeOff; }, get eyeTarget() { return eyeTarget; }, flyTravel, setEyeOffset,
  depthAtCentre: () => depthAtAng(G, view.heading, view.pitch),
  // css pixels whose grid distance lies in [lo, hi] / distances at css pixels, from the depth grid
  depthPixels: (lo, hi) => { const g = GLPano.readDepthGrid(4), out = []; for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const d = g.data[j * g.w + i]; if (d >= lo && d <= hi) out.push([(i + 0.5) / g.sx / g.s, (j + 0.5) / g.sy / g.s]); } return out; },
  depthAt: (pts) => { const g = GLPano.readDepthGrid(4); return pts.map(([x, y]) => g.data[Math.min(g.h - 1, Math.floor(y * g.s * g.sy)) * g.w + Math.min(g.w - 1, Math.floor(x * g.s * g.sx))]); },
  skyRGB: (y) => { const T = glTheme(PREFS.theme), { W, H } = cssSize(), alt = view.pitch + (H / 2 - y) / (W / view.hfov);
    const sm = Math.max(0, Math.min(1, (alt + 0.02) / 0.28)), t = Math.pow(sm * sm * (3 - 2 * sm), 0.8), a = hexRGB(T.skyHor), b = hexRGB(T.skyTop);
    return a.map((v, i) => v + (b[i] - v) * t); },
  glBufferSize: () => ({ w: $('gl').width, h: $('gl').height }),
  glBufferPixels: () => $('gl').width * $('gl').height,
  glStill: () => GLPano.still, panoMoveStep: (st, ms) => GLPano.moveStep(st, ms), glMoveState: () => GLPano.moveState(),
  PANO: { STILL_PX: GLPano.STILL_PX, MOVE_PX: GLPano.MOVE_PX, MOVE_DPR: GLPano.MOVE_DPR, LEVELS: GLPano.LEVELS },
  glSkylineRows: (xs) => {
    const D = GLPano.readDepth(); if (!D) return xs.map(() => null);
    return xs.map((x) => { const c = Math.min(D.w - 1, Math.round(x * D.s)); for (let y = 0; y < D.h; y++) if (D.data[y * D.w + c] !== Infinity) return y / D.s; return null; });
  },
  cpuSkylineRows: async (xs) => {
    const { W, H } = cssSize(), p = W / view.hfov;
    const azs = xs.map(x => wrap(view.heading + (x - W / 2) / p));
    const alts = (await ask(workers[0], { cmd: 'skyline', azs, eye: curEye(), maxD: PREFS.vis * 1000 })).h;
    return alts.map(a => (a === -Infinity ? null : H / 2 - (a - view.pitch) * p));
  },
  stats: () => ({ ...stats }),
  Flow, FlowStore, flowLog, GLPano,
  flowSettled: () => { const s = Flow.state(); return s.done === FLOW_SECTORS && !s.tracing && !GLPano.fading && !needDraw; },
  flowMode: () => GLPano.flowMode,
  setFov,
  keepFlow: keepFlowCopies,
  // a synthetic flow-line sector: 10 identical bright lines across the azimuth at a point; returns its css position
  synthLine: (k, az, d, h) => {
    const n = 8, reps = 10, buf = new ArrayBuffer(n * reps * FLOW_BYTES), F = new Float32Array(buf), B = new Uint8Array(buf);
    for (let r = 0; r < reps; r++) for (let j = 0; j < n; j++) { const i = r * n + j, a = az + (j - (n - 1) / 2) * 0.0015;
      F[i * 4] = d * Math.sin(a); F[i * 4 + 1] = d * Math.cos(a); F[i * 4 + 2] = h;
      B[i * 16 + 12] = j === n - 1 ? 255 : Math.round(j / (n - 1) * 254); B[i * 16 + 13] = 255; B[i * 16 + 14] = 255; B[i * 16 + 15] = j === n - 1 ? 2 : 0; }
    GLPano.setFlowSector(k, buf, false); requestDraw();
    return project(az, d, h);
  },
  // the most concave terrain on screen between 3 and 40 km (gully bottoms): css positions
  concaveCells: async (n) => {
    const g = GameTest.gridInfo().filter(c => c.d > 3000 && c.d < 40000 && c.x > 12 && c.x < cssSize().W - 12 && c.y > 4);
    const pick = g.filter((_, k) => k % Math.max(1, Math.floor(g.length / 2500)) === 0), q = [];
    for (const c of pick) { const e2 = (c.d < 7000 ? 70 : c.d < 20000 ? 140 : 280) * 2.5, x = c.d * Math.sin(c.az), y = c.d * Math.cos(c.az);
      for (const [dx, dy] of [[0, 0], [e2, 0], [-e2, 0], [0, e2], [0, -e2]]) q.push([Math.atan2(x + dx, y + dy), Math.hypot(x + dx, y + dy)]); }
    const h = (await ask(workers[0], { cmd: 'elev', pts: q })).h;
    const cv = pick.map((c, k) => ({ x: c.x, y: c.y, conv: (4 * h[k * 5] - h[k * 5 + 1] - h[k * 5 + 2] - h[k * 5 + 3] - h[k * 5 + 4]) / ((c.d < 7000 ? 70 : c.d < 20000 ? 140 : 280) * 2.5) }));
    return cv.filter(c => c.conv === c.conv).sort((a, b) => a.conv - b.conv).slice(0, n);
  },
  // line vertices (kept with keepFlow, or re-read from the store) that sit behind nearer terrain: css positions
  hiddenLinePoints: async (n) => {
    let bufs = flowKeep && flowKeep.length ? flowKeep : null;
    if (!bufs) { const r = await FlowStore.get(CUR.def.id + '@' + FLOW_ALGO); bufs = r ? r.sectors : []; }
    const g = GLPano.readDepthGrid(4), v = g.view, out = [];
    for (const b of bufs) { if (!b) continue; const F = new Float32Array(b);
      for (let i = 0; i < F.length / 4 && out.length < n; i += 7) {
        const e = F[i * 4], no = F[i * 4 + 1], h = F[i * 4 + 2], d = Math.hypot(e, no); if (d > v.maxD * 0.8 || d < 2000) continue;
        const p = project(wrap(Math.atan2(e, no)), d, h); if (p.x < 8 || p.y < 8 || p.x > v.W - 8 || p.y > v.H - 8) continue;
        let near = Infinity; for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) { const gi = Math.floor((p.x + k * 2) * g.s * g.sx), gj = Math.floor((p.y + j * 2) * g.s * g.sy); if (gi >= 0 && gj >= 0 && gi < g.w && gj < g.h) near = Math.max(near === Infinity ? 0 : near, g.data[gj * g.w + gi]); }
        if (near < d * 0.8) out.push({ x: p.x, y: p.y }); } }
    return out;
  },
  FLOW: { PPR: FLOW_PPR, D0: FLOW_D0, SECTORS: FLOW_SECTORS, ALGO: FLOW_ALGO },
  traceForTest: (o = {}) => ask(workers[0], { cmd: 'flow', sector: 0, az0: view.heading, tiers: o.tiers || 2, budget: o.budget, occ: null }, [], 240000),
  askBrokenWorker: () => { const w = wireWorker(new Worker(URL.createObjectURL(new Blob(['onmessage = () => { throw new Error("boom"); };'], { type: 'text/javascript' }))));
    return ask(w, { cmd: 'x' }, [], 30000).then(() => 'answered', (e) => (/failed/.test(e.message) ? 'rejected' : e.message)).finally(() => w.terminate()); },
  askSilentWorker: (ms) => { const w = wireWorker(new Worker(URL.createObjectURL(new Blob(['onmessage = () => {};'], { type: 'text/javascript' }))));
    return ask(w, { cmd: 'x' }, [], ms).then(() => 'answered', (e) => (/timed out/.test(e.message) ? 'timeout' : e.message)).finally(() => w.terminate()); },
  tickAsleep: () => !tickOn,   // the panorama's frame loop sleeps on the home map
  buildMeshForTest: () => buildMesh(),
  elevAtPolarForTest: (pts) => ask(workers[0], { cmd: 'elev', pts }).then(m => m.h) };
if (TEST_HOOKS) window.__game = GameTest;
