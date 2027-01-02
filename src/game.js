// =====================================================================================
//  Hooks for the landing page (src/landing.js loads after this file). It joins the game through these instead of
//  reassigning the game's functions: a reassigned selectVp once left window.__game on the old copy (review 13 Dec 2026).
//    refreshHome: [fn()]               run after the home markers are refreshed
//    selectVp: fn(v) or null           shows the viewpoint's card (the postcard)
//    beforeSolve, afterSolve: [fn(p, pts)]   run around naming a peak
//    goHome: [fn()]                    run first, when the panorama goes back to the map
//    enterVp: [fn(def)]                run once a viewpoint's panorama is set up (CUR is ready)
//    search: [fn()]                    run when the search field on the map opens
//    treks: []                         the trek list; treks.js fills it (the exploded view reads it)
// =====================================================================================
const GameHooks = { refreshHome: [], selectVp: null, beforeSolve: [], afterSolve: [], goHome: [], enterVp: [], search: [], treks: [] };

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
  const pr = projectPeak(guessTarget);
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
  vp.lat = sn.lat; vp.lon = sn.lon; vp.eye = sn.h + (PAINT ? Math.max(PAINT_EYE, def.eyeAdd) : def.eyeAdd); vp.ground = sn.h;
  // peaks: snap to the highest cell within 1.6 km. Some listed positions are a few km off the real summit (Dunagiri
  // snapped to a 6,112 m shoulder, so its name tag sat inside the mountain): when the terrain there is well below the
  // listed height, look up to 5 km out, but never take a neighbour clearly higher than this peak. near: another top
  // stands so close that the tag would move onto it (Changabang's stood on Kalanka), so the search stays within this many metres.
  vp.peaks = def.peaks.map(([name, lat, lon, h, fact, near], i) => {
    const snap = (fine) => {
      if (near) return snapHigh(levels, lat, lon, near, Infinity, fine);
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
// sight lines, rivers and the polar mesh (uploaded to the GPU once the map is still). Dive in then only
// commits the finished build, so it never waits behind a loading screen. One warm build is kept at a time.
const Warm = { job: null, parked: false, seq: 0, diving: false };
function setDiving(on) { Warm.diving = on; }              // the dive (dive.js) says when it starts and ends
function warmViewpoint(def, opts = {}) {
  const j = Warm.job;
  if (j && j.def === def && !j.failed) return j.p;
  const job = { def, id: ++Warm.seq, failed: false, t0: performance.now(), tReady: 0, after: opts.after };   // after: the picture on screen still needs its ground until this promise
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
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) Tiles.get(z, cx + dx, cy + dy, 'keep').catch(() => {});
}
const warmLive = (job) => { if (Warm.job !== job) throw new Error('warm build replaced'); };
async function buildViewpoint(def, job, loud) {
  const say = loud ? showLoader : () => {};
  GLPano.forgetGrid();
  const asked = prepareViewpoint(def, loud), painting = GLPano.paint && GLPano.paint.begin(def), { vp, levels } = await asked;
  warmLive(job);
  // posting the terrain to the workers copies it on this thread: never in the middle of a map flight
  if (!loud && map && map.isMoving) await waitFor(() => !map.isMoving() || Warm.diving || Warm.job !== job, 4000);
  warmLive(job);
  say('Tracing rivers and sight lines', 1);
  await startWorkers(levels.map(l => ({ z: l.z, W: l.W, maxD: l.maxD, x0: l.x0, y0: l.y0, w: l.w, h: l.h, data: l.data })),
    { lat: vp.lat, lon: vp.lon, eye: vp.eye, maxD: vp.maxD });
  warmLive(job);
  if (painting) painting.land(vp);
  const w0 = workers[0];
  vp.more = PeakNames.load(def);     // empty now, filled when the file is here: the panorama never waits for it
  // which quiz peaks can actually be seen (from the ground)
  const vis = await new Promise((res) => { w0._los = res; w0.postMessage({ cmd: 'los', eye: vp.eye, items: vp.peaks.map(p => p.los) }); });
  vp.peaks.forEach((p, i) => {
    p.crest = vis[i] && vis[i].d && crestIsOf(p, vis[i], vp.peaks) ? vis[i] : null;
    p.visible = (vis[i] === true || !!p.crest) && p.d < vp.maxD - 5000;
  });
  // rivers from the terrain (z10 mosaic)
  const lvl = levels.findIndex(l => l.z === 10);
  const rv = RIVERS_ON ? await new Promise((res) => { w0._riv = res; w0.postMessage({ cmd: 'rivers', level: lvl, radius: 48000, threshold: 450 }); })
    : { lines: new ArrayBuffer(0), verts: new ArrayBuffer(0) };
  warmLive(job);
  const found = def.place ? await PeakNames.survey(vp, levels, w0) : null;    // a place from the search: its names and the best way to look
  if (found) { warmLive(job); vp.more = found.names; }
  const best = found && found.main;
  const listed = () => vp.peaks.find(p => p.name === def.main && p.visible) || vp.peaks.find(p => p.visible) || vp.peaks[0] || null;   // null: the camera, far from every listed peak
  const main = def.face != null ? { az: def.face, d: 40000, hs: vp.eye } : found ? best : listed();   // face: the way the flight was heading
  if (painting) painting.aim(startView(main, vp));
  let mesh = null;
  if (GLPano.ok) {
    say('Building the terrain mesh', 1);
    mesh = await buildMesh({ main: main ? main.az : 0, eye: vp.eye });
    warmLive(job);
    if (!loud && map && map.isMoving) await waitFor(() => !map.isMoving() || Warm.diving || Warm.job !== job, 4000);
    warmLive(job);
    if (job.after) { job.waiting = true; await job.after; warmLive(job); }
    // up to the GPU now (one upload, while the map stands still), kept out of sight until Dive in commits it
    Warm.parked = true; GLPano.setTheme(PREFS.theme); GLPano.setMesh(mesh); mesh = true; relight();
  }
  return { def, vp, rv, main, mesh, best };
}
// the panorama for `def`, from the warm build if there is one
async function enterViewpoint(def) {
  $('fail').hidden = true;
  try {
    const S = await warmViewpoint(def, { loud: true });
    commitViewpoint(S);
    return true;
  } catch (e) {
    if (e.message === 'warm build replaced') { hideLoader(); return false; }     // left meanwhile, or another place took over: nothing failed
    console.error(e);
    Warm.job = null;
    fail('Terrain data didn\'t arrive', 'The elevation tiles were blocked or there is no internet connection. Open this file in Chrome or Edge with an internet connection; preview panes block outside data.');
    return false;
  }
}
// the first look: face the main peak, or north when no listed peak is in reach
function startView(main, vp) {
  const W = stage.clientWidth || innerWidth, H = stage.clientHeight || innerHeight;
  const level = !main ? 0.03 : Math.max(0.0, Math.min(0.25, Math.atan2(main.hs - main.d * main.d * CURV - vp.eye, main.d) * 0.6));
  const hfov = (W < 640 ? 50 : 62) * Math.PI / 180, pitch = PAINT ? -.475 - LEDGE / (W / hfov) + H / 2 / (W / hfov) : level;   // the ledge shows at every arrival
  return { heading: main ? main.az : 0, pitch, hfov, W, H };
}
function commitViewpoint(S) {
  const { def, vp, rv, main } = S;
  const lineArr = new Int32Array(rv.lines), verts = new Float32Array(rv.verts), lines = [];
  for (let i = 0; i < lineArr.length; i += 2) { let a = 0; for (let j = 0; j < lineArr[i + 1]; j++) a = Math.max(a, verts[(lineArr[i] + j) * 4 + 3]); lines.push({ o: lineArr[i], n: lineArr[i + 1], acc: a }); }
  const { heading, pitch: startPitch, hfov } = startView(main, vp);
  resetPanoUi();
  openViewpoint({ def, ...vp, riverT: 450, startPitch }, { verts: RIVERS_ON ? verts : null, lines }, { heading, hfov });
  addDetailedRiversToMap(def.id, rivers);
  if (GLPano.ok) { GLPano.setTheme(PREFS.theme); GLPano.makeRoom(); }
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
  for (const c of [pano, fx]) { c.width = w2; c.height = h2; } repaintPaper();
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
  cancelMoves(); GLPano.showAll(); GLPano.forgetGrid();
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
      if (GLPano.ok) GLPano.clearMesh();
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

// one animation loop: smooth zoom, momentum, fly-up film, redraw when anything moved, river glints
let lastT = performance.now(), tickOn = true;
function tick(t) {
  const dt = Math.min(64, t - lastT); lastT = t;
  if (CUR && !$('play').classList.contains('fade')) try {
    cssSize.hold(true);
    if (PanoCam.stepZoom(dt)) viewMoved();
    if (stepCoast(dt)) viewMoved();
    if (flying) stepFly(t);
    if (GLPano.ok && PanoCam.stepEye(dt)) { updateFlyUIGL(); viewMoved(); }
    if (intro && intro.gl) stepIntroGL(t);
    if (intro && intro.stage === 'sweep') requestDraw();
    if (Cam.on) Cam.frame();
    PhoneTurn.frame(dt);
    LastLight.frame(t);
    if (takeDraw()) {
      drawPano(); drawGL(); updateLabels(); drawCompass(); drawRose(); drawMini();
      if (scopeOn) updateScope(); if (guessTarget) positionGuess();
    }
    if ((PANO2 || PAINT) && GLPano.idle(scopeOn)) { glRivers(); if (scopeOn) updateScope(true); }   // the distances of the view at rest have arrived
    drawRivers(t);
    Calm.frame(t);
  } catch (e) { console.error(e); } finally { cssSize.hold(false); }
  // on the home map nothing here has work: sleep (no frame callbacks, easier on a phone's battery) until the panorama is shown
  if (!CUR || $('play').classList.contains('fade')) { tickOn = false; return; }
  requestAnimationFrame(tick);
}
function wakeTick() { if (tickOn) return; tickOn = true; lastT = performance.now(); requestAnimationFrame(tick); }
new MutationObserver(wakeTick).observe($('play'), { attributes: true, attributeFilter: ['class'] });
requestAnimationFrame(tick);
