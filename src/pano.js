// =====================================================================================
//  Shared helpers (same code as the worker)
// =====================================================================================
const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-IN');
const TAU = Math.PI * 2;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wrap = (a) => ((a % TAU) + TAU) % TAU;
const angDiff = (a, b) => { let d = wrap(a - b); if (d > Math.PI) d -= TAU; return d; };
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const dirWord = (az) => COMPASS[Math.round(wrap(az) / TAU * 16) % 16];

// =====================================================================================
//  Motion: critically damped springs for panels and cards (motion kit, owner's pick 18 Dec)
// =====================================================================================
// x'' = -k(x - to) - 2*sqrt(k)*x'  with k = omega^2: settles fast and never overshoots, and it keeps the
// speed it already has, so a panel opened and closed again mid-way turns round smoothly instead of
// restarting a fixed-time ease. One value u per element: 0 = shown, 1 = put away.
//   Motion.panel(el, { x, y, s, base })  follows the element's .off class (the class stays the state).
//   Motion.enter(el, { y, s })           springs in each time the hidden attribute is removed.
const Motion = (() => {
  const SP = (typeof DESIGN !== 'undefined' && DESIGN.motion && DESIGN.motion.spring) || { omega: 16 };
  const live = new Set(), all = [];
  let raf = 0, last = 0;
  // one step of the spring; pure, so tests can call it. Returns true while still moving.
  function step(s, dt) {
    const k = s.omega * s.omega, a = -k * (s.u - s.to) - 2 * Math.sqrt(k) * s.v;
    s.v += a * dt; s.u += s.v * dt;
    if (Math.abs(s.u - s.to) < 1e-3 && Math.abs(s.v) < 1e-2) { s.u = s.to; s.v = 0; return false; }
    return true;
  }
  function paint(s) {
    const u = s.u, c = s.closed;
    s.el.style.transform = `${s.base} translate(${(c.x * u).toFixed(2)}px, ${(c.y * u).toFixed(2)}px) scale(${(1 - (1 - c.s) * u).toFixed(4)})`;
    s.el.style.opacity = Math.max(0, Math.min(1, 1.15 * (1 - u))).toFixed(3);
  }
  function tick(t) {
    const dt = Math.min(1 / 30, Math.max(1 / 240, (t - (last || t - 16.7)) / 1000)); last = t;
    for (const s of live) { const more = s.drag || step(s, dt); paint(s); if (!more) { live.delete(s); s.el.style.transition = ''; if (s.done) s.done(s); } }
    raf = live.size ? requestAnimationFrame(tick) : 0; if (!raf) last = 0;
  }
  function wake(s) {
    if (s.drag) paint(s);
    if (reduced) { if (!s.drag) { s.u = s.to; s.v = 0; paint(s); if (s.done) s.done(s); } return; }
    s.el.style.transition = 'none'; live.add(s); if (!raf) raf = requestAnimationFrame(tick);
  }
  function make(el, o) {
    const s = { el, u: 0, v: 0, to: 0, omega: o.omega || SP.omega, base: o.base || '', drag: false,
      closed: { x: o.x || 0, y: o.y || 0, s: o.s == null ? 1 : o.s } };
    all.push(s); return s;
  }
  function panel(el, o = {}) {
    const s = make(el, o), off = () => el.classList.contains('off') ? 1 : 0;
    s.u = s.to = off(); paint(s);
    new MutationObserver(() => { const to = off(); if (to !== s.to && !s.drag) { s.to = to; wake(s); } })
      .observe(el, { attributes: true, attributeFilter: ['class'] });
    return s;
  }
  function enter(el, o = {}) {
    const s = make(el, o);
    // the CSS transform (e.g. translateX(-50%) for a centred card) is read each time, with the spring's own cleared
    s.done = (q) => { if (q.to === 0) { q.el.style.transform = ''; q.el.style.opacity = ''; } };
    new MutationObserver(() => {
      if (el.hidden) { live.delete(s); s.u = s.to = 1; s.v = 0; return; }
      el.style.transform = ''; const m = getComputedStyle(el).transform; s.base = m && m !== 'none' ? m : '';
      s.u = 1; s.v = 0; s.to = 0; paint(s); wake(s);
    }).observe(el, { attributes: true, attributeFilter: ['hidden'] });
    return s;
  }
  // drag a panel by hand (pixels along its closed direction); on release it keeps the fling speed
  function dragBy(s, du, vu) { s.drag = true; s.u = Math.max(-0.2, Math.min(1.2, du)); s.v = vu; paint(s); wake(s); }
  function release(s, to) { s.drag = false; s.to = to; wake(s); }
  const state = () => all.map((s) => ({ id: s.el.id, u: +s.u.toFixed(4), v: +s.v.toFixed(4), to: s.to, moving: live.has(s) }));
  return { step, panel, enter, dragBy, release, state, omega: SP.omega };
})();

// ---------- progress (per browser) ----------
let SAVE = { solved: {}, score: 0 };
try { const s = JSON.parse(localStorage.getItem('himalaya-skyline') || 'null'); if (s && s.solved) SAVE = s; } catch (e) {}
function persist() { try { localStorage.setItem('himalaya-skyline', JSON.stringify(SAVE)); } catch (e) {} }
function vpSolved(id) { return SAVE.solved[id] || (SAVE.solved[id] = {}); }
function saveSolved(id, name, pts) { const s = vpSolved(id); if (!s[name]) { s[name] = pts; SAVE.score += pts; persist(); } }   // the first answer counts
function toggleMark(name, kind) {                        // kind: 'fav' or 'flag'; returns whether it is now on
  const m = SAVE.marks[name] || (SAVE.marks[name] = {});
  m[kind] = !m[kind]; if (!m.fav && !m.flag) delete SAVE.marks[name];
  persist(); return m[kind];
}

// =====================================================================================
//  Terrain streaming
// =====================================================================================
const tileCache = new Map();
function forgetTiles() { tileCache.clear(); }
// The tile's heights in metres (Float32Array of 256 x 256). Tiles (src/tiles.js) downloads it, once for the map and the panorama.
function loadTile(z, x, y) {
  const key = z + '/' + x + '/' + y;
  if (tileCache.has(key)) return tileCache.get(key);
  const p = (async () => {
    if (typeof DecompressionStream !== 'undefined') return (await Tiles.get(z, x, y, 'metres')).data;   // never through a canvas: Safari adds noise to that (src/heights.js)
    const bmp = await createImageBitmap(new Blob([(await Tiles.get(z, x, y, 'png')).data])), cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;   // Safari before 16.4: no such noise there
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0);
    return pixelMetres(ctx.getImageData(0, 0, 256, 256).data);
  })();
  tileCache.set(key, p);
  p.catch(() => tileCache.delete(key));
  return p;
}

// for long work on the page's own thread: after a few milliseconds of it, the page gets to draw a frame
function breather() {
  let since = performance.now(), most = 4;
  return async () => {
    const t = performance.now(); if (t - since < most) return;
    await new Promise((go) => setTimeout(go));
    since = performance.now(); most = Math.max(4, (since - t) / 4);   // where a frame takes long, more is done between two: the pauses must not add up to a wait
  };
}
const PIECE = 1 << 18;                                    // heights handled in one go (1 MB)
const TILES_QUIET = 45000;   // no tile at all for this long: go on without the missing ones
// which tiles the panorama of a spot needs: fine ones close by, coarser ones further out. -> { specs, jobs }; src/offline.js saves them
function panoTiles(lat, lon, maxD = 235000) {
  const specs = [{ z: 12, maxD: 7000, cover: 9000 }, { z: 11, maxD: 20000, cover: 23000 }, { z: 10, maxD: 72000, cover: 76000 }, { z: 9, maxD, cover: maxD + 8000 }], jobs = [];
  for (const s of specs) {
    const W = 256 * Math.pow(2, s.z);
    const mpp = 40075016.7 * Math.cos(lat * Math.PI / 180) / W;
    const cx = (lon + 180) / 360 * W, cy = (1 - mercN(lat) / Math.PI) / 2 * W, r = s.cover / mpp;
    const tx0 = Math.floor((cx - r) / 256), tx1 = Math.floor((cx + r) / 256), ty0 = Math.floor((cy - r) / 256), ty1 = Math.floor((cy + r) / 256);
    s.L = { z: s.z, W, maxD: s.maxD, x0: tx0 * 256, y0: ty0 * 256, w: (tx1 - tx0 + 1) * 256, h: (ty1 - ty0 + 1) * 256 };
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      // skip corner tiles that lie fully outside the circle
      const nx = Math.max(tx * 256, Math.min(cx, tx * 256 + 256)), ny = Math.max(ty * 256, Math.min(cy, ty * 256 + 256));
      if (Math.hypot(nx - cx, ny - cy) > r) continue;
      jobs.push({ L: s.L, tx, ty, z: s.z });
    }
  }
  return { specs, jobs };
}
async function buildLevels(vp, onProgress) {
  const { specs, jobs } = panoTiles(vp.lat, vp.lon, vp.maxD), breathe = breather();      // tiles that are already here arrive all at once
  for (const { L } of specs) {
    L.data = new Float32Array(L.w * L.h);
    for (let i = 0; i < L.data.length; i += PIECE) { L.data.fill(NaN, i, i + PIECE); await breathe(); }   // tiles that never arrive stay NaN: elevAt falls through to the coarser level
  }
  let done = 0, failed = 0, over = false, clock = 0, giveUp;
  const quiet = new Promise((go) => { giveUp = go; }), beat = () => { clearTimeout(clock); clock = setTimeout(giveUp, TILES_QUIET); };
  beat();
  onProgress(0, jobs.length);
  const queue = jobs.slice();
  async function worker() {
    while (queue.length) {
      const j = queue.shift();
      try {
        const t = await loadTile(j.z, j.tx, j.ty); await breathe(); if (over) return;
        const ox = j.tx * 256 - j.L.x0, oy = j.ty * 256 - j.L.y0;
        for (let r = 0; r < 256; r++) j.L.data.set(t.subarray(r * 256, r * 256 + 256), (oy + r) * j.L.w + ox);
      } catch (e) { if (over) return; failed++; }
      beat(); done++; onProgress(done, jobs.length);
    }
  }
  await Promise.race([Promise.all(Array.from({ length: 12 }, worker)), quiet]);
  clearTimeout(clock); over = true; queue.length = 0; failed += jobs.length - done;
  vp.tilesMissing = failed;                              // lines traced on holed terrain are not stored
  if (failed > jobs.length * 0.3) throw new Error('tiles');
  return specs.map(s => s.L);
}

// =====================================================================================
//  Panorama engine
//  The full 360° is rendered once into vertical strips by a small pool of workers, so looking
//  around only slides finished images (60 fps, no re-render while dragging). A new "generation"
//  is rendered when zoom, visibility, theme, height or the pitch window change; the previous one
//  stays on screen, scaled, until the new strips land, nearest to the view first.
// =====================================================================================
const pano = $('pano'), fx = $('fx'), stage = $('stage'), labelsEl = $('labels');
const pctx = pano.getContext('2d'), fctx = fx.getContext('2d');
const mini = $('mini'), mctx = mini.getContext('2d');
const compassC = $('compass-c'), cctx = compassC.getContext('2d');

const SW = 256;                         // strip width in render pixels
let workers = [];
let CUR = null;                         // current viewpoint runtime object; set by openViewpoint()
// a new viewpoint is on stage: its terrain, its rivers, and the camera facing the main peak from the ground
function openViewpoint(cur, riv, cam) {
  CUR = cur;
  openRivers(riv);
  PanoCam.resetEye(); PanoCam.lens(cam.hfov); PanoCam.look(cam.heading, cur.startPitch);
}
// Where the panorama looks from: heading, pitch and lens (radians), and the eye's height above the viewpoint (metres).
// Anyone may read these; only PanoCam, below, changes them.
const view = { heading: 0, pitch: 0.03, hfov: 60 * Math.PI / 180 };
let fovTarget = view.hfov;              // the lens eases toward this (zoom)
let G = null, Gprev = null, genId = 0;  // current and fallback panorama generations
// One picture per frame, and only when something changed: anyone may ask for one, the frame loop (tick) takes the request.
let needDraw = false;
function requestDraw() { needDraw = true; }
function takeDraw() { const n = needDraw; needDraw = false; return n; }
let settleT = null;

let PREFS = { theme: 'light', style: 'shaded', vis: 150, labels: 'all', ct: { dark: false, light: false } };
try { Object.assign(PREFS, JSON.parse(localStorage.getItem('himalaya-skyline-prefs') || '{}')); } catch (e) {}
// owner, 19 Dec (keep it simple): the Visibility and Contours settings are for the owner's own testing only. Their
// button shows with ?lab; everyone else always gets 150 km and no panorama contours, whatever a lab session saved here.
const LAB = new URLSearchParams(location.search).has('lab');
if (!LAB) { PREFS.vis = 150; PREFS.ct = { dark: false, light: false }; }
PREFS.ct = Object.assign({ dark: false, light: false }, PREFS.ct);
if (!PREFS.keepTheme && !PREFS.themePicked) PREFS.theme = 'light';   // light by default (owner, Dec 2026); dark only when picked with the moon button
// owner, 13 Dec: the settings keep only Visibility and Contours. The panorama is always Shaded (the outline lives on only
// as the copper skyline over the camera, see Cam); names are shown or quizzed with the round ? button, so the old
// "Marked" choice falls back to All.
PREFS.style = 'shaded';
if (PREFS.labels !== 'quiz') PREFS.labels = 'all';
PREFS.lastNames = 'all';
const contoursOn = () => !!(PREFS.ct || {})[PREFS.theme];
// The Contours switch also governs the map's topo (loader-contour) lines, on Terra and MapLibre alike — the owner
// saw it do nothing on the map. lp-topo/lp-topo-dots honour layout visibility in both engines.
// owner, 13 Dec: the map opened washed out because the panorama's Contours switch had hidden the map's lines. The
// map's contour lines are part of the light map's look (on in light, off in Summit Noir); the switch is for the panorama
const mapContoursOn = () => PREFS.theme !== 'dark';
function applyMapContours() { if (!map || !map.getLayer) return; const vis = mapContoursOn() ? 'visible' : 'none';
  for (const id of ['lp-topo', 'lp-topo-dots']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis);
  if (vis === 'none' && map.inkOff) map.inkOff();   // no lines, nothing for the ink to darken
  if (map.triggerRepaint) map.triggerRepaint(); }
function setPrefs(o) { Object.assign(PREFS, o); savePrefs(); }   // the one way to change a setting
function savePrefs() { try { localStorage.setItem('himalaya-skyline-prefs', JSON.stringify(PREFS)); } catch (e) {} }
SAVE.marks = SAVE.marks || {};

// Fly-up: raise the eye above the viewpoint, PeakFinder's "elevation offset"
const FLY = [0, 300, 800, 1600, 3000, 5000];
let eyeOff = 0, eyeTarget = 0;                            // v3: the eye eases toward eyeTarget (drag-to-fly)
const eyeGo = { e: 0, n: 0 };                             // metres east and north of the viewpoint, while flying to another peak (src/peak-fly.js)
const EYE_MAX = 5000;
const FOV_MIN = 2.5 * Math.PI / 180, FOV_MAX = 120 * Math.PI / 180;
function clampPitch(p) { return Math.max(-0.45, Math.min(0.75, p)); }
// The one place that changes the panorama's camera. look, lens and eye set it at once and leave the redraw to the caller
// (viewMoved after a move, newGen after a fresh start); zoomTo and flyTo set a target that step() eases to, frame by frame.
const PanoCam = {
  look(heading, pitch) { view.heading = heading; view.pitch = wish = pitch; holdLedge(); },
  lens(hfov) { view.hfov = fovTarget = hfov; holdLedge(); },
  eye(m) { eyeOff = m; holdLedge(); },
  resetEye() { eyeOff = eyeTarget = eyeGo.e = eyeGo.n = 0; },
  go(e, n, up) { eyeGo.e = e; eyeGo.n = n; eyeOff = eyeTarget = up; },   // the ground was built around the viewpoint: look only straight ahead on the way (drawn are the columns in view from there)
  zoomTo(hfov) { fovTarget = Math.max(FOV_MIN, Math.min(PAINT ? paintFov() : FOV_MAX, hfov)); },
  flyTo(m) { eyeTarget = Math.max(0, Math.min(EYE_MAX, m)); },
  stepZoom(dt) {                                          // true while the lens is still moving
    if (Math.abs(fovTarget - view.hfov) <= 1e-6) return false;
    view.hfov += (fovTarget - view.hfov) * (1 - Math.exp(-dt / 90));
    if (Math.abs(fovTarget - view.hfov) < 1e-5) view.hfov = fovTarget;
    holdLedge();
    return true;
  },
  stepEye(dt) {                                           // true while the eye is still rising or sinking
    if (eyeOff === eyeTarget) return false;
    eyeOff += (eyeTarget - eyeOff) * (1 - Math.exp(-dt / 120));
    if (Math.abs(eyeTarget - eyeOff) < 0.5) eyeOff = eyeTarget;
    holdLedge();
    return true;
  },
};
function setEyeOffset(m) { PanoCam.flyTo(m); if (PANO2 && m > 0) finishMesh(GLPano.mesh); requestDraw(); }
const curEye = () => CUR.eye + eyeOff;
const shownEye = () => (CUR.def.tall || CUR.eye) + eyeOff;   // the height one reads: on a peak its real one, the drawn top is a little lower
// ?paint, a test version: every panorama is painted on the device, once, with a sun that moves. Its files are loaded only with the switch.
const PAINT = /[?&]paint\b/.test(location.search);
// The ground at your feet stays a low strip, LEDGE pixels high, at every zoom, and nobody looks below the foot of the painting (-1.3). In the
// air the strip is gone. Not during the dive or a flight from peak to peak: those bring their own camera and land on a view that keeps to this
const LEDGE = 84;
function ledgePitch(hfov, W, H) { const ppr = W / hfov, k = Math.min(1, eyeOff / 60); return (-.475 - LEDGE / ppr) * (1 - k) - 1.3 * k + H / 2 / ppr; }
let wish = 0;                                             // the tilt the person chose: zooming out may lift it, zooming in again gives it back
function holdLedge() {
  if (!PAINT || !CUR || intro || Warm.diving || eyeGo.e || eyeGo.n) return;
  const { W, H } = cssSize(); view.pitch = Math.max(wish, ledgePitch(view.hfov, W, H));
}
const paintFov = () => { const { W, H } = cssSize(); return Math.min(FOV_MAX, W / H * 2.8); };   // an upright phone saw far past straight up and straight down
const PAINT_EYE = 12;                                     // m above the ground: lower, the slope right in front hides the valley
async function loadPaint() {
  for (const f of ['paint-shaders', 'paint-ground', 'paint-prep', 'pano-paint', 'paint-sun', 'paint-path', 'paint-dust', 'paint-times']) await new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = `src/${f}.js`; s.onload = res; s.onerror = rej; document.head.append(s); });
  if (GLPano.ok) { GLPano.paint = PanoPaint.create(GLPano.gl); PaintSun.start(GLPano.paint); PaintPath.start(GLPano.paint);
    PaintDust.start(GLPano.paint); PaintTimes.start(GLPano.paint); GLPano.paint.warm(); }
}

const THEMES = {
  dark: { skyTop: '#1b1b1d', skyHor: '#252527', near: '#19191b', far: '#313235', lit: '#4c4f54', shadow: '#0b0b0c', snow: '#7d8188', snowAmt: .08,
          glow: '#b3b7be', curv: .5, curvK: .55, halo: .22,
          line: '#ffffff', lineK: 1.05, shade: .32, haze: .7, cont: .08, contMaj: .14, contMinPx: 8, bg: '#1f1f21',
          river: [120, 172, 222], glint: [225, 240, 255], ink: '235,238,242', accent: '#b8734a' },
  light: { skyTop: '#fbf9f4', skyHor: '#ece8de', near: '#efeeeb', far: '#d8d3c8', lit: '#fbf9f4', shadow: '#83888f', snow: '#fbf9f4', snowAmt: .22,
          glow: '#fbf9f4', curv: .3, curvK: .5, halo: .06,
          line: '#0d0e10', lineK: 1.5, shade: .9, haze: .5, cont: .27, contMaj: .44, contMinPx: 4.5, bg: '#f6f3ec',   // paper, never pure white (design tokens)
          river: [38, 102, 168], glint: [255, 255, 255], ink: '21,23,26', accent: '#b8734a' },
};
const hexRGB = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
function themeRGB(name) { const t = THEMES[name], o = {}; for (const k in t) o[k] = typeof t[k] === 'string' && t[k][0] === '#' ? hexRGB(t[k]) : t[k]; return o; }
const TH = () => THEMES[PREFS.theme];

// ---------- worker pool ----------
function makeWorker() {
  // Build the render worker from the same modules the page uses, via importScripts (no eval, no inline concat).
  const base = new URL('.', location.href).href;
  const files = ['src/shared.js', 'src/worker.js', 'src/mesh.js', ...(PAINT ? ['src/paint-worker.js'] : [])];
  const boot = 'importScripts(' + files.map(f => JSON.stringify(base + f)).join(', ') + ');';
  const url = URL.createObjectURL(new Blob([boot], { type: 'text/javascript' }));
  const w = new Worker(url);
  return wireWorker(w);
}
// answers go to onWorker; a worker that throws rejects everything it was asked (no request waits for ever)
function wireWorker(w) {
  w.onmessage = (e) => onWorker(w, e.data);
  w.onerror = (e) => {
    e.preventDefault && e.preventDefault();
    console.warn('worker failed: ' + (e.message || 'error'));
    const cb = w._cb || {}; w._cb = {};
    for (const id in cb) { clearTimeout(cb[id].timer); cb[id].rej(new Error('worker failed: ' + (e.message || 'error'))); }
  };
  return w;
}
function onWorker(w, m) {
  if (m.cmd === 'ready') w._ready && w._ready();
  else if (m.cmd === 'strip') (m.kind === 'frame' ? onFlyFrame(m) : onStrip(m));
  else if (m.cmd === 'los') w._los && w._los(m.vis);
  else if (m.cmd === 'rivers') w._riv && w._riv(m);
  else if (m.id) { const cb = w._cb && w._cb[m.id]; if (cb) { delete w._cb[m.id]; clearTimeout(cb.timer); cb.res(m); } }
}
let reqId = 0;
// ask a worker and wait for its answer; rejects if the worker throws or stays silent for timeoutMs
function ask(w, msg, transfer, timeoutMs = 60000) {
  return new Promise((res, rej) => {
    const id = ++reqId, cb = { res, rej, timer: 0 };
    cb.timer = setTimeout(() => { if (w._cb && w._cb[id]) { delete w._cb[id]; rej(new Error('worker timed out: ' + msg.cmd)); } }, timeoutMs);
    (w._cb || (w._cb = {}))[id] = cb;
    w.postMessage({ ...msg, id }, transfer || []);
  });
}
// The polar mesh, built in row bands across the worker pool and stitched here. The index is the same for
// every viewpoint: a wrapped grid (the last column joins the first), column by column, so a frame can draw
// just the contiguous range of columns in view.
let meshIndexCache = null;
function meshIndex(cols, rows) {
  if (meshIndexCache && meshIndexCache.cols === cols && meshIndexCache.rows === rows) return meshIndexCache.index;
  const idx = new Uint32Array(cols * (rows - 1) * 6); let k = 0;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows - 1; r++) {
    const a = r * cols + c, b = r * cols + (c + 1) % cols, a2 = a + cols, b2 = b + cols;
    idx[k++] = a; idx[k++] = b; idx[k++] = a2; idx[k++] = b; idx[k++] = b2; idx[k++] = a2;
  }
  meshIndexCache = { cols, rows, index: idx };
  return idx;
}
// Baked light: cast shadows belong to one light. The light looks use the Dawn sun; the dark one a moon over the viewer's
// shoulder, MOON_LEFT of the main peak, so it rakes across the faces they look at. A mesh remembers which light it holds
// (mesh.light) and where its moon stands; after a light / dark switch relight() bakes the other one in the background.
const MOON_LEFT = 125 * Math.PI / 180;
const meshLight = () => (PREFS.theme === 'dark' ? 'moon' : 'sun');
const bakeSun = (light, moonAz) => { const t = light === 'moon' ? GL_THEMES.dark : GL_THEMES.dawn; return [light === 'moon' ? moonAz : t.sunAz * Math.PI / 180, t.bake.sunEl * Math.PI / 180]; };
async function buildMesh(opts = {}) {
  if (PANO2 && !opts.cols) return buildSeen(opts);
  const light = opts.light || meshLight(), moonAz = opts.moonAz != null ? opts.moonAz : (opts.main || 0) - MOON_LEFT, sun = bakeSun(light, moonAz);
  const t0 = performance.now();
  const cols = opts.cols || MESH_COLS, rows = opts.rows || MESH_ROWS, n = workers.length, nb = n * 4;
  // many small bands, each copied into the final arrays and dropped as it arrives, so little is held twice
  const pos = new Float32Array(cols * rows * 3), attr = new Int16Array(cols * rows * 6);
  let live = pos.byteLength + attr.byteLength, peak = live, next = 0;
  const chain = async (w) => {
    while (next < nb) {
      const k = next++, r0 = Math.round(rows * k / nb), r1 = Math.round(rows * (k + 1) / nb);
      const p = await ask(w, { cmd: 'mesh', cols, rows, r0, r1, sun });
      live += p.pos.byteLength + p.attr.byteLength; peak = Math.max(peak, live + (n - 1) * (p.pos.byteLength + p.attr.byteLength));
      pos.set(new Float32Array(p.pos), r0 * cols * 3); attr.set(new Int16Array(p.attr), r0 * cols * 6);
      live -= p.pos.byteLength + p.attr.byteLength;
    }
  };
  await Promise.all(workers.map(chain));
  stats.meshBuilds++; stats.meshPeakMB = peak / 1048576; stats.meshMs = performance.now() - t0;
  return { cmd: 'mesh', cols, rows, light, moonAz, crew: workers[0], pos, attr, index: meshIndex(cols, rows), rings: meshRings(rows, MESH_D0, MESH_MAXD) };
}
// not with ?pano=1: the same mesh in sectors (buildSector in src/mesh.js), first with the look of the ground in sight only
async function sectors(msg, crews, each) {
  const crew = workers[0], left = Array.from({ length: MESH_COLS / SECTOR }, (_, i) => i * SECTOR);
  await Promise.all(workers.slice(0, crews).map(async (w) => {
    while (left.length && workers[0] === crew) {
      const p = await ask(w, { cmd: 'sector', c0: left.shift(), eye: CUR_EYE, ...msg });
      if (workers[0] === crew) each({ c0: p.c0, start: p.start, attr: new Int16Array(p.attr), pos: p.pos && new Float32Array(p.pos), index: p.index && new Uint16Array(p.index) });
    }
  }));
  if (workers[0] !== crew) throw new Error('the terrain changed');
}
let finishT = 0, CUR_EYE = 0;                                          // the eye the sectors are built for: the viewpoint's own, on the ground
async function buildSeen(opts) {
  const light = opts.light || meshLight(), moonAz = opts.moonAz != null ? opts.moonAz : (opts.main || 0) - MOON_LEFT, t0 = performance.now(), parts = [], up = opts.look ? null : GLPano.startMesh();
  const all = eyeOff > 0 && opts.eye == null;           // seen from the air (a new place starts on the ground: only its build brings its own eye)
  if (opts.eye != null) CUR_EYE = opts.eye;
  await sectors({ sun: bakeSun(light, moonAz), look: !!opts.look, all }, workers.length, (p) => { parts.push(p); if (up) GLPano.putPart(up, p); });
  stats.meshBuilds++; stats.meshMs = performance.now() - t0;
  return { cols: MESH_COLS, rows: MESH_ROWS, light, moonAz, crew: workers[0], parts, up, eye: CUR_EYE, whole: all };
}
// the look of the ground out of sight, for a raised eye: worked out quietly once the panorama is open, by half the workers
async function finishMesh(m) {
  if (!m || !m.eye || m.whole || m.finishing || m.relighting || m.crew !== workers[0]) return;
  m.finishing = true; const light = m.light;
  const each = (p) => { if (GLPano.mesh === m && m.light === light) GLPano.setLook(p); };
  try { await sectors({ sun: bakeSun(light, m.moonAz), look: true, all: true }, Math.max(1, workers.length >> 1), each); m.whole = m.light === light; }
  catch (e) { if (workers[0] === m.crew) console.warn('mesh: ' + e.message); }
  m.finishing = false;
  if (m.whole && eyeOff > 0 && GLPano.mesh === m) { requestDraw(); viewMoved(); }   // already up in the air: the ground that was missing its shading comes in
  if (!m.whole && GLPano.mesh === m && m.light !== light) finishMesh(m);   // the light changed on the way: once more, with the new one
}
// The shadows of the look now on screen, for a mesh that was baked for the other one (a light / dark switch, or a switch
// while the mesh was being built). The view stays live, without cast shadows, and they fade in when the workers are done.
async function relight() {
  const m = GLPano.mesh, light = meshLight(), crew = workers[0];
  if (!GLPano.ok || !m || m.relighting || m.light === light || !crew || m.crew !== crew) return;   // the workers must still hold this mesh's terrain
  m.relighting = true;
  let done = null;
  try { done = await (PANO2 ? buildSeen({ light, moonAz: m.moonAz, look: true }) : buildMesh({ cols: m.cols, rows: m.rows, light, moonAz: m.moonAz })); }
  catch (e) { if (workers[0] === crew) console.warn('shadows: ' + e.message); }   // a new viewpoint took the workers: nothing to do
  m.relighting = false;
  if (!done || GLPano.mesh !== m || workers[0] !== crew) return;
  if (light !== meshLight()) return relight();           // switched back in the meantime: the shadows on screen may already be the right ones
  GLPano.setLight(done); requestDraw(); viewMoved();
}
const stats = { meshBuilds: 0, newGen: 0, glFrames: 0 };
// the silver flow lines (until 22 Dec 2026) were kept in a database of their own: give that space back
try { indexedDB.deleteDatabase('hs-v3'); } catch (e) {}

async function startWorkers(levels, vpMsg) {
  stopWorkers();
  const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
  workers = Array.from({ length: n }, makeWorker);
  // the terrain is some 36 MB and each worker needs its own: copied in one go it held the page up for several frames
  const mine = workers, all = Promise.all(mine.map((w) => new Promise((res) => { w._ready = res; }))), breathe = breather();
  for (const w of mine) {
    w.postMessage({ cmd: 'init', levels: levels.map((l) => ({ ...l, data: null })), vp: vpMsg });
    for (let k = 0; k < levels.length; k++) for (let i = 0; i < levels[k].data.length; i += PIECE) {
      if (workers !== mine) return;                        // another place took over
      const part = levels[k].data.slice(i, i + PIECE); w.postMessage({ cmd: 'heights', level: k, at: i, part }, [part.buffer]); await breathe();
    }
    w.postMessage({ cmd: 'whole' });
  }
  await all;
}
function stopWorkers() { for (const w of workers) w.terminate(); workers = []; dropGen(G); dropGen(Gprev); G = Gprev = null; }

// ---------- generations ----------
function cssSize() { return cssSize.held || { W: stage.clientWidth, H: stage.clientHeight }; }
// One measurement for a whole frame: asked again after a tag has moved, the browser lays the page out anew each time,
// which cost over a quarter of a fly-up on a phone-slow laptop. The size cannot change inside a frame.
cssSize.hold = (on) => { cssSize.held = null; if (on) cssSize.held = cssSize(); };
// Canvas sizes in device pixels (Swarm study, 18 Dec). A canvas whose buffer is a pixel off its on-screen size gets
// resampled by the browser and looks soft. Sizes come from the fractional CSS box (clientWidth rounds), refined by
// ResizeObserver's device-pixel-content-box where the browser reports it; that box only corrects rounding, so it
// is ignored if it disagrees by more than a pixel (device emulation reports CSS pixels there).
// Text and line overlays (compass, mini map) go up to 3x, so iPhones get them at full sharpness; they are cheap.
// Sizes are measured on resize only (measureDevice) and read back per frame without allocating (deviceSize).
const DPR_OVERLAY = 3, devBox = new WeakMap(), devSize = new WeakMap();
let devRefit = 0;
const devObs = typeof ResizeObserver === 'function' ? new ResizeObserver((es) => {
  for (const e of es) { const b = e.devicePixelContentBoxSize && e.devicePixelContentBoxSize[0]; if (b) devBox.set(e.target, [b.inlineSize, b.blockSize]); }
  // the exact box arrives after layout: refit the canvases once it does (one frame later, batched)
  if (!devRefit) devRefit = requestAnimationFrame(() => { devRefit = 0; if (CUR) { resizeCanvases(); requestDraw(); } });
}) : null;
function measureDevice(el, cap, cssW, cssH) {
  const r = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, d = Math.min(cap, dpr);
  const W = cssW != null ? cssW : r.width, H = cssH != null ? cssH : r.height;
  let w = Math.max(1, Math.round(W * d)), h = Math.max(1, Math.round(H * d));
  if (devObs && !devBox.has(el)) { devBox.set(el, null); try { devObs.observe(el, { box: 'device-pixel-content-box' }); } catch (e) {} }
  const bx = d === dpr && cssW == null && devBox.get(el);
  if (bx && Math.abs(bx[0] - w) <= 1 && Math.abs(bx[1] - h) <= 1) { w = bx[0]; h = bx[1]; }
  let o = devSize.get(el); if (!o) devSize.set(el, o = { w: 0, h: 0, cssW: 0, cssH: 0 });
  o.w = w; o.h = h; o.cssW = el.clientWidth; o.cssH = el.clientHeight;
  return o;
}
function deviceSize(el) { return devSize.get(el) || null; }
function dropGen(g) { if (g) for (const s of g.strips) if (s && s.bmp.close) s.bmp.close(); }
function renderScale(W, H, cssPpr) {
  let s = Math.min(2, window.devicePixelRatio || 1);
  while (s > 0.6 && (TAU * cssPpr * s) * (H * 1.7 * s) > 18e6) s -= 0.1;
  return s;
}
function newGen() {
  if (GLPano.ok || !CUR || !workers.length) return null;          // v3: the GPU draws everything live
  stats.newGen++;
  const { W, H } = cssSize(), cssPpr = W / view.hfov, s = renderScale(W, H, cssPpr);
  const n = Math.ceil(TAU * cssPpr * s / SW), ppr = n * SW / TAU, Hs = Math.ceil(H * 1.7 * s);
  const old = G;
  if (old) { if (old.done >= Math.min(3, old.n)) { dropGen(Gprev); Gprev = old; } else dropGen(old); }
  const g = { id: ++genId, s, ppr, n, Hs, altTop: view.pitch + (H * 0.85) / cssPpr, eye: CUR.eye + FLY[flyIdx],
    maxD: PREFS.vis * 1000, theme: PREFS.theme, strips: new Array(n).fill(null), done: 0, t0: performance.now() };
  G = g;
  for (const w of workers) w.postMessage({ cmd: 'cancel', gen: g.id });
  const mid = (i) => Math.abs(angDiff((i + .5) * SW / ppr, view.heading));
  const order = [...Array(n).keys()].sort((a, b) => mid(a) - mid(b));
  const T = themeRGB(g.theme);
  order.forEach((idx, k) => workers[k % workers.length].postMessage({ cmd: 'strip', kind: 'strip', gen: g.id, idx, prio: k,
    x0: idx * SW, w: SW, H: Hs, ppr, altTop: g.altTop, eye: g.eye, maxD: g.maxD, T, contours: contoursOn() }));
  prepRivers(g);
  return g;
}
async function onStrip(m) {
  const g = G; if (!g || m.gen !== g.id) return;
  const bmp = await createImageBitmap(new ImageData(new Uint8ClampedArray(m.img), m.w, m.H));
  if (g !== G) { bmp.close(); return; }
  g.strips[m.idx] = { bmp, depth: new Uint16Array(m.depth) };
  g.done++;
  stripRivers(g, m.idx);
  if (g.done === g.n && Gprev) { dropGen(Gprev); Gprev = null; }
  if (g.done === 1 || visibleReady(g)) revealPano();
  requestDraw();
}
function visibleReady(g) {
  const { W } = cssSize(), half = (W / 2) / (W / view.hfov);
  for (let a = -half; a <= half + 1e-9; a += SW / g.ppr / 2) if (!g.strips[Math.floor(wrap(view.heading + a) * g.ppr / SW) % g.n]) return false;
  return true;
}
// does the current generation still cover the view sharply?
function onSettle() {
  if (GLPano.ok) { cssSize.hold(true); try { glSettle(); } finally { cssSize.hold(false); } return; }
  if (!CUR || !G || flying || intro) return;
  const { W, H } = cssSize(), cssPpr = W / view.hfov;
  const z = cssPpr * G.s / G.ppr;
  const top = view.pitch + (H / 2) / cssPpr, bot = view.pitch - (H / 2) / cssPpr, gBot = G.altTop - G.Hs / G.ppr;
  if (z > 1.3 || z < 0.62 || top > G.altTop || bot < gBot) newGen();
}
function viewMoved() { requestDraw(); GLPano.moving(); clearTimeout(settleT); settleT = setTimeout(onSettle, 240); }

// ---------- drawing ----------
function drawGen(g, W, H, cssPpr, dpr, ctx = pctx) {
  const sc = cssPpr / g.ppr, y = H / 2 - (g.altTop - view.pitch) * cssPpr, wS = SW * sc, hS = g.Hs * sc, full = TAU * cssPpr;
  for (let i = 0; i < g.n; i++) {
    const st = g.strips[i]; if (!st) continue;
    const x = W / 2 + angDiff(i * SW / g.ppr, view.heading) * cssPpr;
    for (const xx of [x, x - full, x + full]) {
      if (xx >= W || xx + wS <= 0) continue;
      const px = Math.floor(xx * dpr), pw = Math.ceil((xx + wS) * dpr) - px + 1;
      ctx.drawImage(st.bmp, px, Math.round(y * dpr), pw, Math.round(hS * dpr));
    }
  }
}
let paperUp = '';                                         // not with ?pano=1: the paper colour now on the canvas under the GPU picture
function repaintPaper() { paperUp = ''; }
function drawPano() {
  const { W, H } = cssSize(), dpr = pano.width / W, cssPpr = W / view.hfov;
  if (PANO2 && GLPano.ok && !flying && !intro) {           // the GPU picture covers it: one fill of paper lasts until the size or the theme changes
    if (paperUp === TH().bg) return; paperUp = TH().bg;
  } else paperUp = '';
  pctx.setTransform(1, 0, 0, 1, 0, 0);
  pctx.fillStyle = TH().bg; pctx.fillRect(0, 0, pano.width, pano.height);
  pctx.imageSmoothingEnabled = true; pctx.imageSmoothingQuality = 'high';
  if (flying && flying.playing) { drawFly(W, H, dpr); return; }
  if (intro) { drawIntro(W, H, dpr); return; }
  if (Gprev) drawGen(Gprev, W, H, cssPpr, dpr);
  if (G) drawGen(G, W, H, cssPpr, dpr);
}
// the snow line (m) climbs from the wet southern face to the dry plateau; the map's shader has the same rule (rkSnowLine)
function snowLineAt(lat, lon) {
  const x = (lon + 180) / 360, y = (1 - mercN(lat) / Math.PI) / 2, sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  return 4700 + 1000 * sm(.42, .411, y - .397 * (x - .7414)) - 550 * sm(.722, .708, x);
}
function drawGL() {
  if (!GLPano.ok || !GLPano.mesh || !CUR || Warm.parked) return;   // a warm build's mesh waits unseen until Dive in
  const V = drawGL.v || (drawGL.v = {});
  V.heading = view.heading; V.pitch = view.pitch; V.hfov = view.hfov; V.eye = curEye(); V.maxD = PREFS.vis * 1000;
  V.ground = eyeGo.e || eyeGo.n ? null : CUR.ground; V.east = eyeGo.e; V.north = eyeGo.n;
  const { W, H } = cssSize(); V.W = W; V.H = H; V.dpr = window.devicePixelRatio || 1;
  V.snowLine = snowLineAt(CUR.def.lat, CUR.def.lon); V.place = CUR.def.id; V.up = eyeOff;
  if (!GLPano.still) GLPano.frameTime(performance.now());   // moving: time the frames and adapt the budget
  if (GLPano.paint) PaintPath.follow();
  GLPano.render(V);
  if (GLPano.fading) requestDraw();
  if (GLPano.paint) { PaintSun.shown(GLPano.paint.shown); PaintPath.draw(V); PaintDust.wake(); }
  stats.glFrames++;
  if (GLPano.ready) revealPano();
}
// distance along a direction, from the depth grid read at the last settle (directions don't depend on heading)
function glDepthAtAng(az, alt) {
  if (GLPano.slides) return GLPano.distance(az, alt);
  const g = GLPano.grid; if (!g) return NaN;
  const v = g.view, x = v.W / 2 + angDiff(az, v.heading) * v.ppr, y = v.H / 2 - (alt - v.pitch) * v.ppr;
  const i = Math.floor(x * g.s * g.sx), j = Math.floor(y * g.s * g.sy);
  if (i < 0 || j < 0 || i >= g.w || j >= g.h) return NaN;
  return g.data[j * g.w + i];
}
function glSettle() {
  GLPano.settle();
  if (!CUR || !GLPano.mesh || !GLPano.ready) { requestDraw(); return; }
  drawGL();                                              // the one sharp frame, drawn before the grid is read from it
  if (!GLPano.slides) GLPano.readDepthGrid(4);           // the tiles bring their own distances, without a wait
  glRivers();
  if (scopeOn) updateScope(true);
  // never during a dive: the map needs the processor then, and the landing settles once more
  if (PANO2) { clearTimeout(finishT); finishT = setTimeout(() => { if (!Warm.diving && !intro) finishMesh(GLPano.mesh); }, 1500); }
  drawPano(); updateLabels(); drawCompass(); drawRose(); drawMini();   // the rest of a frame, without drawing the GL one twice
}
function revealPano() { const v = $('veil'); if (v.style.opacity !== '0') v.style.opacity = '0'; }

// =====================================================================================
//  Projection of points into the current view
// =====================================================================================
function project(az, d, h) {
  const { W, H } = cssSize(), p = W / view.hfov;
  const alt = Math.atan2(h - d * d * CURV - curEye(), d);
  return { x: W / 2 + angDiff(az, view.heading) * p, y: H / 2 - (alt - view.pitch) * p, alt };
}
// Where a peak's name points: its top, or the crest of its own mountain while that hides the top (p.crest, ownRidge).
// Flying up, the top rises past the crest and takes the name back, without a jump: both are drawn in the top's direction.
function projectPeak(p) {
  const top = project(p.az, p.d, p.hs), crest = p.crest && project(p.az, p.crest.d, p.crest.h);
  return crest && crest.y < top.y ? crest : top;
}
function depthAtAng(g, az, alt) {
  if (GLPano.ok) return glDepthAtAng(az, alt);
  if (!g) return NaN;
  const px = wrap(az) * g.ppr, idx = Math.floor(px / SW) % g.n, st = g.strips[idx];
  if (!st) return NaN;
  const col = Math.min(SW - 1, Math.floor(px - idx * SW)), row = Math.floor((g.altTop - alt) * g.ppr);
  if (row < 0 || row >= g.Hs) return NaN;
  const v = st.depth[row * SW + col]; return v === 65535 ? Infinity : v * 10;
}

// =====================================================================================
//  GL panorama (v3): the whole 360° terrain is a polar mesh on the GPU. Panning, zoom, visibility and
//  eye height are uniforms, so nothing re-renders on the processor. Terrain draws into an offscreen
//  target (colour + encoded distance); a full-screen pass composes it to the canvas.
// =====================================================================================
const GL_FAR = 300000;                                  // distance encoding range (m)
// Outline look: crests below OUTLINE_FOCUS[0] m are foothills, above [1] m the main range; foothill lines are drawn at
// OUTLINE_LOW strength on paper and not at all over the camera, so the range stays in focus
const OUTLINE_FOCUS = [3000, 5200], OUTLINE_LOW = 0.22;
const NOIR = DESIGN.themes.dark, SNOWSTONE = NOIR.snowStone;
const GL_THEMES = {
  // Moonlit snow on stone (owner, 22 Dec: "A Moonlit, no lines"), the same ground as the dark map's. Colours: design/tokens.json
  // noir.snowStone. near/far/glow/snow only colour the ground at the viewer's feet and the parts the snow and stone replace.
  // The silver flow lines (13 Dec) and the white ridge lines went with this pick.
  dark: { near: NOIR.groundNear, far: NOIR.groundFar, glow: SNOWSTONE.panorama.stoneLit, deep: NOIR.groundDeep, snow: NOIR.snow,
          skyTop: SNOWSTONE.panorama.skyTop, skyHor: SNOWSTONE.panorama.skyHorizon, mist: SNOWSTONE.panorama.mist, line: SNOWSTONE.panorama.line,
          glowK: .18, deepK: .3, sun: 1, curvK: .55, haze: 0, mistK: .3, mistLo: 120, mistHi: 1100, skyA: .1, ridgeA: .04,
          snowK: .5, snowLine: 4900, maxC: .89, sunEl: 26,
          rock: snowStoneColours(SNOWSTONE.panorama), rockSun: 1, rockGain: 1.35, rockHaze: 90000,   // light strength, slope gain, metres to the haze
          bake: { shadow: .85, ao: 0, warm: 0, sunEl: 20 },
          // height contours, drawn only when the Contours setting is on (off by default in dark, owner's option 4)
          contA: .3, contCol: NOIR.contour,
          dusk: '#ea9e6d',   // the band of last light while day turns to night (timeOfDay.dusk.sun with a third of the brand copper)
          paper: NOIR.paper, paperFar: NOIR.paperHigh, inkLine: NOIR.inkLine, skyLine: NOIR.skyLine },
  // Ink & Mist: warm paper, ink-wash ranges that lighten with distance, paper-coloured mist in the valleys
  light: { skyTop: '#f6f3ec', skyHor: '#ece8de', near: '#4b4844', far: '#d8d3c8', glow: '#bcb7ad', deep: '#2f2d2a', mist: '#e6e2d8',
          glowK: .4, deepK: .55, sun: 1, curvK: .5, haze: .25, mistK: 1.15, mistLo: 120, mistHi: 1100, line: '#1d1c1a', skyA: .8, ridgeA: .7,
          snow: '#d8d4ca', snowK: .25, snowLine: 4900, maxC: .972,
          // height contours in fine ink when the Contours setting is on (round 5: light had none, so the switch did nothing)
          contA: .45, contCol: '#22211f',
          paper: '#f6f3ec', paperFar: '#eeeae1', inkLine: '#22211f', skyLine: '#a5623b' },
  // Dawn: the trek fly-through's default look (owner, 13 Dec; tools/trek/flythrough.template.html THEMES.dawn), from
  // design/tokens.json timeOfDay.dawn. Ranges stack as flat layers that pale and cool with distance, no outlines, a
  // warm band on the horizon toward the low sun, alpenglow on the high snow.
  dawn: { skyTop: '#bccae2', skyHor: '#f6dccb', near: '#2f3540', far: '#8f97b2', glow: '#a2acc7', deep: '#2f3540', mist: '#efe3dc',
          glowK: .12, deepK: .45, sun: 1, curvK: .3, haze: .85, hazeP: .75, flat: .85, mistK: .35, mistLo: 120, mistHi: 1100, line: '#f6dccb', skyA: .22, ridgeA: .1,
          snow: '#dfe0e8', snowK: .3, snowLine: 4900, lit: '#e9b9a0', alpen: .9, sunC: '#ffc79e', sunK: .55, sunAz: 100, sunEl: 8, maxC: 1,
          contA: .3, contCol: '#2f3540',
          // baked light, owner's pick 18 Dec "First light": soft cast shadows, darker valleys, warm sunlit faces.
          // The shadows are cast by a sun 12° up (the renders he picked from), the shading keeps sunEl.
          bake: { shadow: 1, ao: .45, warm: .55, sunEl: 12 },
          paper: '#f6dccb', paperFar: '#efe3dc', inkLine: '#2f3540', skyLine: '#a5623b' },
};
// Design tokens (owner, 12 Dec 2026): in the light theme the map's sky follows the viewer's clock (four quarters:
// night, dawn, day, dusk). The panorama keeps plain paper unless timeOfDay.reach.panorama is set. DESIGN comes from design/tokens.json.
const hexMix = (a, b, k) => '#' + [1, 3, 5].map((i) => { const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16); return Math.round(x + (y - x) * k).toString(16).padStart(2, '0'); }).join('');
function todNow() { const d = new Date(); return typeof DESIGN === 'undefined' ? null : DESIGN.tod(d.getHours() + d.getMinutes() / 60); }
// The light panorama has two looks, the same two the trek fly-through offers: 'dawn' (default since 13 Dec) and 'paper'
// (plain Ink & Mist paper, GL_THEMES.light). The choice is shared with the fly-through through its 'trek-theme' key,
// so the paper look picked in a trek film is the look the next Dive in lands in, and the other way round.
function panoLightLook() { let t = null; try { t = localStorage.getItem('trek-theme'); } catch (e) {} return t === 'light' ? 'paper' : 'dawn'; }
function setPanoLightLook(v) { try { localStorage.setItem('trek-theme', v === 'paper' ? 'light' : 'dawn'); } catch (e) {} }
function glTheme(name) {
  const t = GL_THEMES[name] || GL_THEMES.dark, tod = name === 'light' ? todNow() : null;
  const r = tod && DESIGN.timeOfDay.reach;
  if (!tod || !r.panorama) return t;   // owner, 12 Dec: the panorama keeps its plain paper sky
  return Object.assign({}, t, { skyTop: hexMix(t.skyTop, tod.skyTop, r.sky * .85), skyHor: hexMix(t.skyHor, tod.skyLow, r.sky), mist: hexMix(t.mist, tod.mist, r.mist) });
}
const GLPano = (() => {
  const P = { ok: false, ready: false, canvas: null, gl: null, style: 'shaded', fillA: 1, fading: false, art: { edges: true, snow: true, rivers: true } };
  // the look: other files change it through these, then ask for a redraw
  P.reveal = (sweep, skyAlpha) => { P.sweep = sweep; P.skyAlpha = skyAlpha; };   // ranges drawn out to sweep x the far distance, and the sky's opacity
  P.showAll = () => { P.sweep = null; };                                         // no reveal running: everything is drawn
  P.fade = (k) => { P.canvas.style.opacity = k; };                               // '' gives the opacity back to the stylesheet
  P.setStyle = (v) => { P.style = v; };
  P.setArt = (o) => { Object.assign(P.art, o); };
  P.setCam = (c) => { P.cam = c; };                                              // the camera overlay's picture, or null
  P.whenContext = (o) => { P.onRestore = o.restored; P.onGiveUp = o.lostForGood; };   // what the page does when the graphics context returns, or never does
  P.forgetGrid = () => { P.grid = null; };                                       // the depth grid belongs to a view that is gone
  let gl, progT, progSky, progEdge, progCrest, progOutl, crestFbo = null, texCrest = null, vao = null, nIdx = 0, fbo = null, texCol = null, texDep = null, rbDepth = null, fw = 0, fh = 0;
  const LIGHT_MS = 600;
  let litAt = 0, theme = null, last = null, depthCache = null, lastKey = '';
  const rgb = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const src = (id) => window.GLSL[id].replace('// #include depth-lib', window.GLSL['glsl-depth-lib']).replace('// #include dither-lib', window.GLSL['glsl-dither-lib']).replace('// #include snowstone-lib', window.GLSL['glsl-snowstone-lib']).replace('// #include dusk-lib', window.GLSL['glsl-dusk-lib']);
  // Programs are built in two steps, like Terra's: start() asks for the compile, finish() asks for the result. Asking
  // straight away makes the page wait (it cost iPhones part of the first map picture), so the panorama's programs are
  // started once the map shows (P.prepare) and finished when the driver is done, or at the first render if that is sooner.
  // The ground's program is built for one look: drawn, or with ROCK defined, the dark theme's snow and stone. Only the one
  // on screen has to be ready; the other is built at a theme switch, while the last picture stays up (see P.render)
  function start([vsId, fsId], rock) {
    const sh = (type, s) => { if (rock) s = s.replace(/^.*\n/, (first) => first + '#define ROCK\n'); const o = gl.createShader(type); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const p = gl.createProgram(), shaders = [sh(gl.VERTEX_SHADER, src(vsId)), sh(gl.FRAGMENT_SHADER, src(fsId))];
    for (const o of shaders) gl.attachShader(p, o);
    gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aAttr'); gl.bindAttribLocation(p, 2, 'aFloor');
    gl.linkProgram(p);
    return { p, shaders };
  }
  function finish(job) {
    if (job.done) return job.done;
    const { p, shaders } = job;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      for (const o of shaders) if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      throw new Error(gl.getProgramInfoLog(p));
    }
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
    return (job.done = { p, u });
  }
  const PROGRAMS = [['glsl-terrain-vs', 'glsl-terrain-fs'], ['glsl-screen-vs', 'glsl-sky-fs'], ['glsl-screen-vs', 'glsl-edge-fs'],
    ['glsl-screen-vs', 'glsl-crest-fs'], ['glsl-screen-vs', 'glsl-outline-fs']];
  let jobs = null, built = false, kpc = null, grounds = [];
  const rockLook = () => (P.style !== 'outline' && (theme ? !!theme.rock : PREFS.theme === 'dark') ? 1 : 0);
  const startGround = (k) => (grounds[k] = grounds[k] || start(PROGRAMS[0], !!k));
  const startAll = () => PROGRAMS.map((p, i) => (i ? start(p) : startGround(rockLook())));
  // every program, now: true once all five are usable. If one can't be built the page switches to the v2.4 renderer
  function build() {
    if (built) return true;
    try {
      jobs = jobs || startAll();
      [progT, progSky, progEdge, progCrest, progOutl] = jobs.map(finish);
      jobs = null; return (built = true);
    } catch (e) {
      if (gl.isContextLost()) return false;                   // the restore starts again
      console.warn('WebGL2 panorama unavailable', e); jobs = null; P.ok = false; P.onGiveUp && P.onGiveUp(); return false;
    }
  }
  // build them in the background and draw each once, before anyone dives in: called when the map is up (see lateStart).
  // One small step every 100 ms, and only while calm() says nobody is scrolling or dragging, so no frame carries it all
  P.prepare = (calm) => {
    if (!P.ok || built || jobs || !gl || gl.isContextLost()) return;
    jobs = startAll(); const mine = jobs; let steps = null;
    const next = () => setTimeout(poll, 100);
    const poll = () => {
      if (gl.isContextLost() || last || !P.ok || (!steps && jobs !== mine && !built)) return;   // a view has been drawn, or the context went away
      if (!calm()) return next();
      const left = built ? null : mine.find((j) => !j.done && (!kpc || !gl.getProgramParameter(j.p, kpc.COMPLETION_STATUS_KHR)));
      if (left) {                                             // still building; a driver that can't say so gets one program at a time
        if (!kpc) try { finish(left); } catch (e) { build(); return; }
        return next();
      }
      if (!steps) { if (!build() || !target(4, 4)) return; steps = warmSteps(); return next(); }
      steps.shift()(); if (steps.length) next();
    };
    next();
  };
  // iOS only finishes a program at its first draw, which used to fall in the middle of the first dive. One triangle
  // through each program, into the same kinds of target the real frame uses, at 4 x 4 px; nothing reaches the screen.
  // Each step leaves the drawing state as a real frame expects it.
  function warmSteps() {
    const draw = (prog, to) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.viewport(0, 0, 4, 4); gl.useProgram(prog.p); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };
    const filled = (layout, f) => {
      const va = gl.createVertexArray(), b = gl.createBuffer();
      gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, 256, gl.STATIC_DRAW); layout(b);
      gl.enable(gl.DEPTH_TEST); f(); gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(null); gl.deleteVertexArray(va); gl.deleteBuffer(b);
    };
    const flat = (prog, to) => {
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      for (let i = 0; i < 4; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, i === 1 ? texDep : texCol); }
      gl.activeTexture(gl.TEXTURE0); draw(prog, to);
      if (!to) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    };
    return [
      () => { gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); draw(progSky, fbo); },
      () => filled((b) => meshAttribs(b, b), () => { gl.disable(gl.BLEND); gl.depthMask(true); gl.depthFunc(gl.LESS); draw(progT, fbo); }),
      () => flat(progCrest, crestFbo), () => flat(progEdge, null), () => flat(progOutl, null),
      ...(PANO2 ? [() => {
        try { if (!slide) makeSlide(); slide.warm(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
        catch (e) { console.warn('panorama tiles: ' + e.message); slideOff = true; } }] : []),
    ];
  }
  // how the mesh's numbers are laid out, for the vertex array being filled
  function meshAttribs(posBuf, attrBuf, at = 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, at);
    gl.bindBuffer(gl.ARRAY_BUFFER, attrBuf); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.SHORT, false, 12, at);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.SHORT, false, 12, at + 8);
  }
  function setup() {
    jobs = null; built = false; grounds = []; kpc = gl.getExtension('KHR_parallel_shader_compile');
    vao = null; nIdx = 0; fbo = null; crestFbo = null; texCrest = null; coming = null; P.texCam = null; lastKey = ''; fw = fh = 0; P.halved = false;
      if (slide) slide.lost(); if (P.paint) P.paint.lost();
  }
  P.init = (canvas) => {
    P.canvas = canvas;
    try {
      gl = canvas.getContext('webgl2', { antialias: false, alpha: true, depth: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      if (!gl) return (P.ok = false);
      P.gl = gl; setup();
      P.ok = true;
      // a lost context (phone backgrounded, GPU reset) is restored in place; if it never comes back the
      // page switches to the v2.4 renderer for the session
      // the 8 s only count while the tab is visible: a phone restores a backgrounded tab's context on return
      const arm = () => {
        clearTimeout(P._giveUp);
        if (P.lost && P.ok && document.visibilityState !== 'hidden') P._giveUp = setTimeout(() => { if (P.lost) { P.ok = false; P.onGiveUp && P.onGiveUp(); } }, 8000);
      };
      document.addEventListener('visibilitychange', arm);
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); P.ready = false; P.lost = true; arm(); });
      canvas.addEventListener('webglcontextrestored', () => {
        clearTimeout(P._giveUp);
        if (!P.ok) return;                                    // already handed over to v2.4
        try { setup(); P._bufs = []; P.lost = false; const had = P.mesh; P.mesh = null; P.onRestore && P.onRestore(had); }
        catch (e) { console.warn('WebGL restore failed', e); P.ok = false; P.onGiveUp && P.onGiveUp(); }
      });
    } catch (e) { console.warn('WebGL2 panorama unavailable', e); P.ok = false; }
    return P.ok;
  };
  // not with ?pano=1: the ground in sectors of 64 columns, each with buffers of its own, filled in one go: no driver has to copy the whole
  // ground to change a part. Numbers inside a sector fit 16 bits, so one short index serves them all, and each has a second
  // one with only the triangles in sight. A sector goes up as soon as its worker is done, so no single frame carries them all.
  let coming = null;                                       // the mesh on its way; setMesh puts it to use, and one that never arrives makes room for the next
  const buffer = (kind, data) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
  const dropSectors = (m) => { if (m) for (const S of m.sec) if (S) { gl.deleteVertexArray(S.va); for (const b of S.bufs) gl.deleteBuffer(b); } };
  P.startMesh = () => { dropSectors(coming); return (coming = { sec: [] }); };
  P.putPart = (up, p) => {
    if (up !== coming || gl.isContextLost()) return;
    gl.bindVertexArray(null);
    const pos = buffer(gl.ARRAY_BUFFER, p.pos), attr = buffer(gl.ARRAY_BUFFER, p.attr), seen = buffer(gl.ELEMENT_ARRAY_BUFFER, p.index), va = gl.createVertexArray();
    gl.bindVertexArray(va); meshAttribs(pos, attr); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    up.sec[p.c0 / SECTOR] = { va, bufs: [pos, attr, seen], start: p.start };
  };
  function setSectors(m) {
    const { cols, rows } = m; let up = m.up;
    if (!up || up !== coming) { up = P.startMesh(); for (const p of m.parts) P.putPart(up, p); }   // the graphics context was lost on the way
    coming = null;
    P.mesh = { cols, rows, light: m.light, moonAz: m.moonAz, crew: m.crew, eye: m.eye, whole: !!m.whole, sec: up.sec }; aimMoon();
    const all = new Uint16Array(SECTOR * (rows - 1) * 6); let k = 0;
    for (let c = 0; c < SECTOR; c++) for (let a = c * rows; a < (c + 1) * rows - 1; a++) for (const v of [a, a + rows, a + 1, a + rows, a + rows + 1, a + 1]) all[k++] = v;
    gl.bindVertexArray(null); P._bufs = [buffer(gl.ELEMENT_ARRAY_BUFFER, all)]; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    vao = up.sec.map((S) => S.va); nIdx = cols * (rows - 1) * 6; P.mesh.seen = up.sec.reduce((n, S) => n + S.start[SECTOR], 0);
  }
  // the tiles' memory too, before the first frame needs it: while the place's card is read, or else at the tap. A card put away gives it back
  P.dropRoom = () => { wanted = false; if (slide && !P.ready && !Warm.diving) slide.release(); };
  // Some 50 MB in one go, in the frame of the tap, made the canvas beside it wait for the driver: one piece every third frame.
  let taking = false, wanted = false;
  P.makeRoom = () => {
    wanted = true; if (!PANO2 || !vao || slideOff || taking) return;
    let n = 0; taking = true; measureDevice(stage, P.DPR_MAX);   // the browser tells the exact size a frame later
    const piece = () => {
      taking = false; if (!wanted || !vao || slideOff || gl.isContextLost()) return;
      let more = true;
      if (++n % 3 === 0) try {
        if (n === 3) {
          const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
          if (!slide) makeSlide();
          measureDevice(stage, P.DPR_MAX); const k = still3({ W, H, dpr: devicePixelRatio || 1 }); slide.room(k.bw, k.bh);
        }
        more = slide.step();
      } catch (e) { slideOff = !gl.isContextLost(); return; }
      if (more) { taking = true; requestAnimationFrame(piece); }
    };
    requestAnimationFrame(piece);
  };
  P.setLook = (p) => { gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, P.mesh.sec[p.c0 / SECTOR].bufs[1]); gl.bufferData(gl.ARRAY_BUFFER, p.attr, gl.STATIC_DRAW); };
  // columns c .. c+n-1 (no further than the last one), of all the ground or of the part in sight; returns the indices drawn
  function drawSectors(c, n, seen) {
    const per = (P.mesh.rows - 1) * 6; let drawn = 0;
    while (n > 0) {
      const i = Math.floor(c / SECTOR), a = c - i * SECTOR, k = Math.min(n, SECTOR - a), S = P.mesh.sec[i];
      const from = seen ? S.start[a] : a * per, count = seen ? S.start[a + k] - S.start[a] : k * per;
      gl.bindVertexArray(S.va); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, seen ? S.bufs[2] : P._bufs[0]); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, from * 2);
      drawn += count; c += k; n -= k;
    }
    return drawn;
  }
  const freeMesh = () => { if (P.mesh && P.mesh.sec) dropSectors(P.mesh); else if (vao) gl.deleteVertexArray(vao); vao = null; for (const b of P._bufs || []) gl.deleteBuffer(b); P._bufs = []; };
  P.setMesh = (m) => {
    if (m.parts) { P.ready = false; litAt = 0; freeMesh(); return setSectors(m); }
    P.ready = false; P.mesh = { cols: m.cols, rows: m.rows, light: m.light, moonAz: m.moonAz, crew: m.crew }; litAt = 0; aimMoon();   // the arrays live on the GPU only
    if (vao) gl.deleteVertexArray(vao);
    for (const b of P._bufs || []) gl.deleteBuffer(b);
    vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.pos, gl.STATIC_DRAW);
    const ab = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ab); gl.bufferData(gl.ARRAY_BUFFER, m.attr, gl.STATIC_DRAW);
    meshAttribs(vb, ab);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    P._bufs = [vb, ab, ib]; nIdx = m.index.length;
  };
  // the same ground under the other look's light: only the numbers that hold the shadows go up again
  P.setLight = (m) => {
    if (m.parts) { for (const p of m.parts) P.setLook(p); P.mesh.light = m.light; P.mesh.whole = !!m.whole; litAt = performance.now(); return; }
    gl.bindBuffer(gl.ARRAY_BUFFER, P._bufs[1]); gl.bufferData(gl.ARRAY_BUFFER, m.attr, gl.STATIC_DRAW); P.mesh.light = m.light; litAt = performance.now(); };
  P.clearMesh = () => { P.ready = false; dropPaint(); if (PANO2) { freeMesh(); dropSectors(coming); coming = null; P.slides = false; if (slide) slide.release(); }   // the tiles' memory goes back too
    P.mesh = null;
    if (vao && gl) gl.deleteVertexArray(vao); for (const b of P._bufs || []) gl.deleteBuffer(b); P._bufs = []; vao = null; nIdx = 0; };
  // every colour of a theme as a Float32Array, prepared once (nothing is converted per frame)
  // the dark look's light stands where the mesh's shadows were cast from
  const aimMoon = (o = theme) => { if (!o || !o.rock || !P.mesh) return; const a = P.mesh.moonAz, c = Math.cos(o.sunEl * Math.PI / 180);
    o.sunDir[0] = Math.sin(a) * c; o.sunDir[1] = Math.cos(a) * c; };
  const prepare = (name) => {
    const t = glTheme(name), o = { name: GL_THEMES[name] ? name : 'dark' };
    for (const k in t) o[k] = typeof t[k] === 'string' ? new Float32Array(rgb(t[k])) : Array.isArray(t[k]) ? new Float32Array(t[k].flatMap(rgb)) : t[k];
    const az = (t.sunAz != null ? t.sunAz : 315) * Math.PI / 180, el = (t.sunEl != null ? t.sunEl : 40) * Math.PI / 180;
    o.sunDir = new Float32Array([Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)]);
    aimMoon(o);
    stats.themeBuilds = (stats.themeBuilds || 0) + 1;
    return o;
  };
  P.setTheme = (name) => {
    // owner, 13 Dec: the light panorama is drawn in the Dawn look (the fly-through's palette); the chrome stays Ink & Mist
    // owner, 18 Dec: the plain paper look is back as a choice (the fly-through's Light), picked with the panorama's theme button
    if (name === 'light' && panoLightLook() !== 'paper') name = 'dawn';
    theme = prepare(name);
    if (built && !gl.isContextLost()) startGround(rockLook());   // on the map: ready before the next dive
  };
  // Last light (src/last-light.js): the picture part way from the look it had to the night look. o = { night, light, grey: 0..1,
  // level: how far up the band of light is and band: half its depth, both in radians }, null = off. Both looks are prepared once; a step writes numbers
  // into one object that is reused, so a frame allocates nothing.
  // The night look's ground (snow and stone) is a shader of its own, so for the ground the numbers alone can't get there: it is
  // laid over the day look's ground, as see-through as night is far (P.render, ground()).
  let dusk = null;
  const setDuskU = (u, T) => { gl.uniform4f(u.uDusk, dusk ? dusk.level : 0, dusk ? dusk.band : 1, dusk ? dusk.light : 0, dusk ? dusk.grey : 0); if (dusk) gl.uniform3fv(u.uDuskC, T.dusk); };
  P.setDusk = (o) => {
    if (!o) { dusk = null; return; }
    if (!dusk) {
      // a colour or strength only one look has: the colour is shared, the strength starts from (or fades to) nothing
      const A = { ...theme }, B = prepare('dark'), ALIKE = { lit: 'glow', sunC: 'skyHor' }, KEEP = { hazeP: 1.6, maxC: 1 }, mix = { ...A, ...B }, nums = [], cols = [];
      for (const [X, Y] of [[A, B], [B, A]]) for (const k in X) if (Y[k] == null && k !== 'rock') Y[k] = X[k] instanceof Float32Array ? (ALIKE[k] ? Y[ALIKE[k]] : X[k]) : typeof X[k] === 'number' ? (/^sun(Az|El)$/.test(k) ? X[k] : KEEP[k] || 0) : typeof X[k] === 'object' ? { shadow: 0, ao: 0, warm: 0 } : X[k];
      for (const k in A) if (A[k] instanceof Float32Array) { mix[k] = new Float32Array(3); cols.push(k); } else if (typeof A[k] === 'number') nums.push(k);
      mix.bake = { shadow: 0, ao: 0, warm: 0 }; mix.name = 'dusk'; mix.rock = null; dusk = { A, B, mix, nums, cols };
      if (built && !gl.isContextLost()) startGround(1);     // has about 5 s, until night begins to show
    }
    const { A, B, mix, nums, cols } = dusk, n = o.night;
    for (const k of nums) mix[k] = A[k] + (B[k] - A[k]) * n;
    for (const k of cols) for (let i = 0; i < 3; i++) mix[k][i] = A[k][i] + (B[k][i] - A[k][i]) * n;
    // the sun's shadows are gone before the controls change over, when the workers bake the moon's in their place
    const day = Math.max(0, 1 - n / 0.35); for (const k of ['shadow', 'ao', 'warm']) mix.bake[k] = A.bake ? A.bake[k] * (k === 'ao' ? 1 - n : day) : 0;
    aimMoon(B); dusk.night = n;
    dusk.light = o.light; dusk.grey = o.grey; dusk.level = o.level; dusk.band = o.band;
  };
  // The drawing buffer (Swarm study, 18 Dec): sharp when still, budgeted while moving. A still view is drawn at the
  // screen's own resolution (css size × dpr, up to 3x and P.STILL_PX), so an iPhone or a retina laptop gets a
  // full-sharpness picture. While the view moves, frames are drawn at a budget (P.MOVE_PX and 2x, then scaled by
  // P.moveK, which adapts to frame time: see P.moveStep); one sharp frame follows when it settles. The peak tags,
  // compass and buttons are HTML, so they stay sharp throughout.
  // Budget: still frames up to 3x and 8.3 M px (a 4K screen); moving frames up to 2x and 4.2 M px (the old fixed
  // cap), times the adaptive factor P.moveK.
  P.DPR_MAX = 3; P.STILL_PX = 8.3e6; P.MOVE_DPR = 2; P.MOVE_PX = 4.2e6; P.LEVELS = [1, 0.8, 0.64, 0.5];
  P.still = true; P.moveK = 1;
  // Adaptive moving resolution, pure so it is unit-tested. st = { level, good, ceil, up }, ms = the last 30 moving
  // frame times. A median over 18 ms (the phone checklist's target) steps down a level. Three windows in a row at
  // the screen's rate (<= 17.5 ms, so 60 Hz screens can recover) step back up, but never above `ceil`: a level
  // that failed right after a step up is remembered, so it doesn't flip back and forth.
  P.moveStep = (st, ms) => {
    const r = { level: st.level, good: st.good, ceil: st.ceil, up: st.up };
    if (ms.length < 30) return r;
    const m = ms.slice().sort((a, b) => a - b)[ms.length >> 1];
    if (m > 18) {
      if (r.level < P.LEVELS.length - 1) { if (r.up) r.ceil = r.level + 1; r.level++; }
      r.good = 0; r.up = false;
    } else if (m <= 17.5) {
      r.up = false;
      if (++r.good >= 3 && r.level > r.ceil) { r.level--; r.good = 0; r.up = true; }
    } else r.good = 0;
    return r;
  };
  const mv = { level: 0, good: 0, ceil: 0, up: false, ms: new Array(30).fill(0), n: 0, last: 0 };
  // Dive in, mist veil (owner's pick 18 Dec): the canvas's own background turns the theme's mist colour (k 0..1, at most
  // .92) while the panorama is still transparent, so the coarse map behind it fades into haze and the ranges sweep in
  // through it. k < 0 clears it. The colour is the look the panorama is about to draw (dark, paper or dawn).
  // the dive's hand-off look, both ways: 'mist' (default), or &dive=grey (until 18 Dec: the map greys itself), colour, dissolve
  P.handoff = (/[?&]dive=(grey|colour|dissolve|mist)\b/.exec(location.search) || [])[1] || 'mist';
  P.veil = (k) => {
    if (!P.canvas) return;
    if (k < 0) { P.canvas.style.background = ''; return; }
    const t = GL_THEMES[PREFS.theme === 'dark' ? 'dark' : panoLightLook() === 'paper' ? 'light' : 'dawn'].mist, n = parseInt(t.slice(1), 16);
    P.canvas.style.background = `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${(0.92 * Math.max(0, Math.min(1, k))).toFixed(3)})`;
  };
  P.moving = () => { if (P.still) { P.still = false; mv.n = 0; mv.last = 0; } };   // each gesture times its own frames
  P.settle = () => { P.still = true; mv.last = 0; };
  P.frameTime = (t) => {                                 // gaps over 50 ms are pauses in the input, not slow frames
    if (mv.last && t - mv.last < 50) {
      mv.ms[mv.n % 30] = t - mv.last;
      if (++mv.n % 30 === 0) { const r = P.moveStep(mv, mv.ms); mv.level = r.level; mv.good = r.good; mv.ceil = r.ceil; mv.up = r.up; P.moveK = P.LEVELS[mv.level]; }
    }
    mv.last = t;
  };
  P.moveState = () => ({ level: mv.level, ceil: mv.ceil, k: P.moveK });
  let maxTex = 0;
  P.bufferScale = (W, H, dpr) => {
    if (!maxTex) maxTex = gl ? Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)) : 4096;
    const px = Math.max(1, W * H), full = Math.min(P.DPR_MAX, dpr || 1);
    const k = P.still ? Math.min(full, Math.sqrt(P.STILL_PX / px)) : Math.min(full, P.MOVE_DPR, Math.sqrt(P.MOVE_PX / px)) * P.moveK;
    return Math.min(k, maxTex / Math.max(1, W), maxTex / Math.max(1, H)) * (P.halved ? 0.5 : 1);
  };
  function target(w, h) {
    if (fbo && fw === w && fh === h) return true;
    if (fbo) { gl.deleteFramebuffer(fbo); gl.deleteTexture(texCol); gl.deleteTexture(texDep); gl.deleteRenderbuffer(rbDepth); }
    const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    texCol = tex(); texDep = tex();
    if (crestFbo) { gl.deleteFramebuffer(crestFbo); gl.deleteTexture(texCrest); }
    texCrest = tex(); crestFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, crestFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texCrest, 0);
    rbDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rbDepth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texCol, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, texDep, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbDepth);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    fw = w; fh = h;
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); fbo = null; fw = fh = 0; return false; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return true;
  }
  // render({ heading, pitch, hfov, eye, maxD, W, H, dpr }) — W/H in css pixels
  // Outline look: pass 1 classifies every pixel (skyline / inner crest / range focus), pass 2 widens and colours it
  function composeOutline(v, s, ppr, T, bw, bh, crest) {
    const cam = P.cam && P.cam.video && P.cam.video.readyState >= 2 ? P.cam : null, thick = Math.max(1, Math.min(2, Math.round(s * 0.75)));
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texDep);
    if (crest) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, crestFbo); gl.viewport(0, 0, bw, bh);
      gl.useProgram(progCrest.p); const u = progCrest.u;
      gl.uniform1i(u.uDep, 1); gl.uniform1f(u.uFar, GL_FAR); gl.uniform1f(u.uMaxD, v.maxD); gl.uniform1f(u.uRho, 0.035);
      gl.uniform1f(u.uGap, thick * 5 + 2); gl.uniform1f(u.uEye, v.eye); gl.uniform1f(u.uCurv, CURV);
      gl.uniform1f(u.uPitch, v.pitch); gl.uniform1f(u.uPpr, ppr); gl.uniform1f(u.uS, s); gl.uniform1f(u.uCH, v.H);
      gl.uniform1f(u.uFocusLo, OUTLINE_FOCUS[0]); gl.uniform1f(u.uFocusHi, OUTLINE_FOCUS[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, bw, bh);
    gl.useProgram(progOutl.p); const u = progOutl.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texCol); gl.uniform1i(u.uCol, 0);
    gl.uniform1i(u.uDep, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texCrest); gl.uniform1i(u.uCrest, 2);
    gl.activeTexture(gl.TEXTURE3);
    if (cam) {
      if (!P.texCam) {
        P.texCam = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, P.texCam);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      gl.bindTexture(gl.TEXTURE_2D, P.texCam);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cam.video); } catch (e) {}
      gl.uniform1f(u.uCamF, cam.focal); gl.uniform1f(u.uRoll, cam.roll || 0); gl.uniform1f(u.uVW, cam.video.videoWidth); gl.uniform1f(u.uVH, cam.video.videoHeight);
    } else gl.bindTexture(gl.TEXTURE_2D, texCol);
    gl.uniform1i(u.uCam, 3); gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(u.uCamOn, cam ? 1 : 0); gl.uniform1f(u.uPitch, v.pitch); gl.uniform1f(u.uPpr, ppr); gl.uniform1f(u.uS, s);
    gl.uniform1f(u.uCW, v.W); gl.uniform1f(u.uCH, v.H);
    gl.uniform1f(u.uFar, GL_FAR); gl.uniform1f(u.uMaxD, v.maxD); gl.uniform1f(u.uThick, thick); gl.uniform1f(u.uSkyR, Math.max(0.6, 0.8 * s)); gl.uniform1f(u.uGlowR, Math.min(2.2, 1.4 * s)); gl.uniform1f(u.uFillA, P.fillA);
    gl.uniform1f(u.uEdgeK, P.art.edges ? 1 : 0); gl.uniform1f(u.uRidgeA, T.ridgeA); gl.uniform1f(u.uLow, cam ? 0 : OUTLINE_LOW);
    gl.uniform3fv(u.uLine, T.inkLine); gl.uniform3fv(u.uSkyLine, T.skyLine); gl.uniform3fv(u.uPaper, T.paper); gl.uniform3fv(u.uPaperFar, T.paperFar);
    gl.uniform1f(u.uSweepR, P.sweep == null ? -1 : P.sweep * v.maxD); gl.uniform1f(u.uSkyAlpha, P.sweep == null ? 1 : P.skyAlpha || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function skyPass(v, to, T) {
    const { ppr } = to;
    gl.useProgram(progSky.p); const us = progSky.u;
    gl.uniform1f(us.uPitch, v.pitch); gl.uniform1f(us.uPpr, ppr); gl.uniform1f(us.uH, v.H);
    gl.uniform3fv(us.uSkyTop, T.skyTop); gl.uniform3fv(us.uSkyHor, T.skyHor); gl.uniform3fv(us.uNear, T.near);
    gl.uniform1f(us.uHeading, v.heading); gl.uniform1f(us.uW, v.W); gl.uniform1f(us.uSunK, T.sunK || 0); gl.uniform1f(us.uSunAz, (T.sunAz != null ? T.sunAz : 315) * Math.PI / 180);
    gl.uniform3fv(us.uSunC, T.sunC || T.skyHor);
    setDuskU(us, T);
    gl.uniform1f(us.uFar, GL_FAR); gl.uniform1f(us.uGroundAlt, v.ground == null ? -10 : Math.atan2(v.ground - v.eye, 12) + 0.004);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // sky and ground of view v into a target { fbo, w, h, s, ppr }: colour and distance. Returns how far the cast shadows have faded in, -1 if it failed
  function scene(v, to) {
    const { s, ppr } = to, T = dusk ? dusk.mix : theme;
    let lit = 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo); gl.viewport(0, 0, to.w, to.h);
    if (PANO2) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);   // all of it is drawn again: a phone need not fetch the old picture first
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
    if (!PANO2 || !vao || !nIdx) skyPass(v, to, T);
    // terrain
    if (vao && nIdx) {
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
      const rock = dusk && !dusk.A.rock ? 0 : rockLook();
      // one ground, drawn by the program of the look T has
      const ground = (pr, T, rock) => {
        gl.useProgram(pr.p); const u = pr.u;
        gl.uniform1f(u.uHeading, v.heading); gl.uniform1f(u.uPitch, v.pitch); gl.uniform1f(u.uPpr, ppr); gl.uniform1f(u.uEye, v.eye); gl.uniform2f(u.uGo, v.east || 0, v.north || 0);
        gl.uniform1f(u.uW, v.W); gl.uniform1f(u.uH, v.H); gl.uniform1f(u.uCurv, CURV); gl.uniform1f(u.uFar, GL_FAR); gl.uniform1f(u.uMaxD, v.maxD);
        gl.uniform3fv(u.uNear, T.near); gl.uniform3fv(u.uGlow, T.glow); gl.uniform3fv(u.uDeep, T.deep); gl.uniform3fv(u.uMist, T.mist);
        gl.uniform3fv(u.uFarC, T.far); gl.uniform3fv(u.uHor, T.skyHor);
        gl.uniform3fv(u.uSnow, T.snow); gl.uniform1f(u.uSnowK, P.art.snow && P.style !== 'outline' ? T.snowK : 0); gl.uniform1f(u.uSnowLine, T.snowLine);
        gl.uniform1f(u.uGlowK, T.glowK); gl.uniform1f(u.uDeepK, T.deepK); gl.uniform1f(u.uSun, T.sun); gl.uniform1f(u.uCurvK, T.curvK);
        gl.uniform1f(u.uContA, P.art.contours ? (T.contA || 0) : 0); if (T.contCol) gl.uniform3fv(u.uContCol, T.contCol);
        gl.uniform1f(u.uContI, T.contI || 50); gl.uniform1f(u.uContLev, T.contLev != null ? T.contLev : 4);
        gl.uniform1f(u.uSliceA, P.style !== 'outline' ? (T.sliceA || 0) : 0); gl.uniform1f(u.uSliceN, T.sliceN || 20); gl.uniform3fv(u.uSliceCol, T.sliceCol || T.line);
        // cast shadows only from the light they were baked for; after a switch they fade in (relight)
        const B = T.bake, own = !!B && P.mesh.light === (T.rock ? 'moon' : 'sun'), f = own ? Math.min(1, (performance.now() - litAt) / LIGHT_MS) : 1; lit = Math.min(lit, f);
        gl.uniform1f(u.uBake, B ? 1 : 0); gl.uniform1f(u.uShadowK, own ? B.shadow * f : 0); gl.uniform1f(u.uAoK, B ? B.ao : 0); gl.uniform1f(u.uWarm, B ? B.warm : 0);
        if (rock) { gl.uniform3fv(u['uRk[0]'], T.rock); gl.uniform3f(u.uRkK, T.rockGain, T.rockSun, T.rockHaze); gl.uniform1f(u.uPxM, 1 / (ppr * s)); gl.uniform1f(u.uRkLine, v.snowLine); }
        gl.uniform3fv(u.uSunDir, T.sunDir); gl.uniform3fv(u.uLit, T.lit || T.glow); gl.uniform1f(u.uFlat, T.flat || 0); gl.uniform1f(u.uHazeP, T.hazeP || 1.6); gl.uniform1f(u.uAlpen, T.alpen || 0);
        gl.uniform1f(u.uHaze, T.haze); gl.uniform1f(u.uMistK, T.mistK); gl.uniform1f(u.uMistLo, T.mistLo); gl.uniform1f(u.uMistHi, T.mistHi);
        setDuskU(u, T);
        // only the columns in view (x depends on azimuth alone), plus a margin; two ranges across the seam
        const secs = P.mesh.sec, seen = !!secs && v.eye === P.mesh.eye && !v.east && !v.north;   // from the ground: only the triangles in sight
        if (!secs) gl.bindVertexArray(vao);
        const cols = P.mesh.cols, per = nIdx / cols, colW = TAU / cols, half = v.hfov / 2;
        const c0 = Math.floor((v.heading - half) / colW) - 2, n = Math.floor((v.heading + half) / colW) + 2 - c0 + 1;
        let drawn = 0;
        const range = (c, k) => {
          if (secs) { drawn += drawSectors(c, k, seen); return; }
          gl.drawElements(gl.TRIANGLES, k * per, gl.UNSIGNED_INT, c * per * 4); drawn += k * per; };
        if (n >= cols) range(0, cols);
        else { const s0 = ((c0 % cols) + cols) % cols; if (s0 + n <= cols) range(s0, n); else { range(s0, cols - s0); range(0, n - (cols - s0)); } }
        stats.glIndices = drawn; stats.meshIndices = nIdx;
      };
      try { progT = finish(startGround(rock)); ground(progT, T, rock);
        if (dusk && !rock && dusk.night > 0 && (!kpc || gl.getProgramParameter(startGround(1).p, kpc.COMPLETION_STATUS_KHR))) {
          // the last light: the night ground over it, in the picture only (distances are the same); both have the same shape
          const night = finish(startGround(1)), now = performance.now(); dusk.at = dusk.at || (dusk.night < 0.02 ? 1 : now);
          const a = dusk.night * Math.min(1, (now - dusk.at) / 1500);   // a phone that was slow to build it: it still fades in
          gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
          gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, a); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
          ground(night, dusk.B, 1);
          gl.disable(gl.BLEND); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        } }
      catch (e) { if (gl.isContextLost()) return -1; console.warn('WebGL2 panorama unavailable', e); P.ok = false; P.onGiveUp && P.onGiveUp(); return -1; }
      gl.bindVertexArray(null);
      if (PANO2) { gl.depthRange(1, 1); gl.depthFunc(gl.LEQUAL); skyPass(v, to, T); gl.depthRange(0, 1); gl.depthFunc(gl.LESS); }   // the sky last, only where no ground stands before it
      gl.disable(gl.DEPTH_TEST);
      if (PANO2) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    }
    return lit;
  }
  // the last pass: crest lines, the brightest tone and the sweep, from a colour and a distance picture, into the bound target. x, y: where it starts to read
  function finishPass(v, T, col, dep, x, y) {
    gl.useProgram(progEdge.p); const ue = progEdge.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, col); gl.uniform1i(ue.uCol, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dep); gl.uniform1i(ue.uDep, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(ue.uMaxC, T.maxC || 1);
    gl.uniform1f(ue.uFar, GL_FAR); gl.uniform1f(ue.uMaxD, v.maxD); gl.uniform1f(ue.uEdgeK, P.art.edges ? 1 : 0);
    gl.uniform1f(ue.uSkyA, T.skyA); gl.uniform1f(ue.uRidgeA, T.ridgeA); gl.uniform3fv(ue.uLine, T.line);
    gl.uniform1f(ue.uRho, 0.06);
    gl.uniform1f(ue.uSweepR, P.sweep == null ? -1 : P.sweep * v.maxD); gl.uniform1f(ue.uSkyAlpha, P.sweep == null ? 1 : P.skyAlpha || 0);
    gl.uniform2i(ue.uOff, x, y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function remember(v, bw, bh, s, ppr) {
    if (!last) last = {};
    last.mesh = P.mesh; last.slid = false; last.painted = false; if (PANO2) last.key = lookKey(v);
    last.heading = v.heading; last.pitch = v.pitch; last.hfov = v.hfov; last.eye = v.eye; last.ground = v.ground; last.maxD = v.maxD;
    last.W = v.W; last.H = v.H; last.dpr = v.dpr; last.bw = bw; last.bh = bh; last.s = s; last.ppr = ppr; depthCache = null;
  }
  // the tiles (src/pano-slide.js): usable while the picture depends on nothing but the direction
  let slide = null, slideOff = false;
  // a tile outlives the reveal it may be drawn in, so it is drawn as if there were none
  const bare = (f) => { const s = P.sweep; P.sweep = null; try { return f(); } finally { P.sweep = s; } };
  const makeSlide = () => { slide = P.slide = PanoSlide.create(gl, {
    scene: (sv, to) => { if (bare(() => scene(sv, to)) < 0) throw new Error('scene'); }, finish: (t, x, y) => bare(() => finishPass(v0, theme, t.col, t.dep, x, y)) }); };
  const still3 = (v) => { const k = Math.min(P.DPR_MAX, v.dpr || 1, Math.sqrt(P.STILL_PX / Math.max(1, v.W * v.H))) * (P.halved ? 0.5 : 1), ex = deviceSize(stage);
    return ex && k >= Math.min(P.DPR_MAX, v.dpr || 1) && ex.cssW === v.W && ex.cssH === v.H ? { bw: ex.w, bh: ex.h, s: ex.w / v.W } : { bw: Math.round(v.W * k), bh: Math.round(v.H * k), s: k }; };
  const lightDone = () => { const B = theme && theme.bake, own = !!B && P.mesh.light === (theme.rock ? 'moon' : 'sun'); return !own || performance.now() - litAt >= LIGHT_MS; };
  // ?paint (src/pano-paint.js, a test version): the painted picture of this place lies over the land, all of it (1), part of it while
  // it fades or the eye rises, or none (0). At the first look it is waited for (-1), behind the dive's mist
  P.paint = null;
  function dropPaint() { if (P.paint) P.paint.release(); }
  const paintShare = (v) => (P.paint && theme ? P.paint.share(v, !!theme.rock || !!dusk || P.style === 'outline' || !!P.cam, v.up) : 0);
  function drawPaint(v, k) {
    const t = still3(v), whole = k === 1, a = P.sweep == null ? k : k * easeIO(Math.min(1, P.sweep));
    if (whole && (P.canvas.width !== t.bw || P.canvas.height !== t.bh)) { P.canvas.width = t.bw; P.canvas.height = t.bh; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (whole) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    P.fading = P.paint.frame(v, P.canvas.width, P.canvas.height, P.canvas.width / v.W, a) || P.fading && !whole;
    if (!whole) return;
    remember(v, t.bw >> 1, t.bh >> 1, t.s / 2, v.W / v.hfov); last.painted = true;   // distances are asked for rarely: half as fine will do
    if (vao && nIdx) P.ready = true;
  }
  // true: this frame came from the tiles (or the picture already up is right and they are nearly ready)
  function slideFrame(v) {
    filling = roomy = false;
    const can = PANO2 && !slideOff && !!vao && !!nIdx && !dusk && !v.east && !v.north && P.style !== 'outline' && !!theme && lightDone();
    P.slides = can && P.sweep == null; roomy = can;
    if (!P.slides && !(can && P.ready && ++sweeps % 5 === 0)) return false;   // while the ranges are being revealed, a strip every few frames: at the landing the picture is ready
    try {
      if (!slide) makeSlide();
      const k = still3(v); k.ppr = v.W / v.hfov; v0 = v;
      const up = !!last && last.key === lookKey(v);        // this very picture is on screen already; a softer frame of a move stays until its tiles are there
      const got = slide.frame(v, k, [k.s, k.bw, k.bh, v.eye, v.ground, v.maxD, v.snowLine, theme,
        P.mesh, P.mesh.light, v.eye === P.mesh.eye || !!P.mesh.whole, P.art.edges, P.art.snow, P.art.contours], P.still || !P.slides, up || !P.slides);
      if (!P.slides) { if (got === 'shown') slide.ahead(true); return false; }
      if (got === 'direct') { filling = P.still; return false; }
      filling = P.fading = !slide.settled;                 // sharper tiles are on their way: a run a frame
      if (got === 'not yet') return up;                    // the picture on screen stays until they are there
      if (P.canvas.width !== k.bw || P.canvas.height !== k.bh) { P.canvas.width = k.bw; P.canvas.height = k.bh; }
      slide.show(); P.ready = true;
      remember(v, k.bw, k.bh, k.s, k.ppr); last.slid = true;
      return true;
    } catch (e) { if (!gl.isContextLost()) { console.warn('panorama tiles: ' + e.message); slideOff = true; P.slides = false; } return false; }
  }
  let v0 = null, roomy = false, filling = false, sweeps = 0, rest = false;
  const lookKey = (v) => [v.heading, v.pitch, v.hfov, v.eye, v.maxD, v.W, v.H, theme && theme.name, P.mesh && P.mesh.light, P.art.edges, P.art.snow, P.art.contours, P.style].join();
  // between frames, when nobody asked for a picture: the next tile beyond the view, and the distances that have arrived
  P.idle = (ask) => {                                      // ask: somebody wants distances during a move too
    if (P.paint && P.paint.shown) { if (P.paint.work(!P.still)) requestDraw(); if (!P.slides || last && last.painted) return false; }
    else if (P.paint && P.still && !P.paint.settled()) P.paint.work(true);   // the dark look is up: the painting is finished quietly, ready for the light one
    if (!slide || !P.slides || !slide.covered || !vao || gl.isContextLost() || groundWaits()) return false;
    if ((P.still || ask || slide.waiting() > 12) && slide.collect() && !slide.waiting() && P.still) return true;
    if (slide.drew) slide.drew = false; else if (P.still || (rest = !rest)) slide.ahead();   // a frame that had to draw a strip itself is not given a second one
    return false;
  };
  P.setStillWhole = (on) => { slideOff = on; };           // tests: the same view without the tiles
  P.distance = (az, alt) => slide.distance(az, alt);
  // the whole view drawn at once into the colour and distance target, for reading it back: the tiles leave that target alone
  const drawWhole = () => {
    if (last && last.painted) { const { bw, bh, s, ppr } = last; if (build() && target(bw, bh)) { scene(last, { fbo, w: bw, h: bh, s, ppr }); gl.bindFramebuffer(gl.FRAMEBUFFER, null); } return; }
    if (!last || !last.slid) return; const v = { ...v0, ...slide.origin() }, off = slideOff; slideOff = true; P.render(v); slideOff = off; };
  // is the ground's program still being built? The driver is asked only until it has been used once: P.idle comes by at every frame
  const groundWaits = () => {
    if (!kpc || !last || dusk || last.mesh !== P.mesh) return false;
    const g = startGround(rockLook()); return !g.done && !gl.getProgramParameter(g.p, kpc.COMPLETION_STATUS_KHR);
  };
  function drawLand(v) {
    if (!P.ok || !gl || gl.isContextLost() || !build()) return;
    // just after a theme switch: the view's last picture stays up until the driver has built the other ground, so nothing freezes
    if (groundWaits()) { P.fading = true; return; }
    if (slideFrame(v)) return;
    let s = P.bufferScale(v.W, v.H, v.dpr), bw = Math.max(1, Math.round(v.W * s)), bh = Math.max(1, Math.round(v.H * s));
    const ex = deviceSize(stage);                          // full scale: match the screen exactly (measured on resize)
    if (ex && s >= Math.min(P.DPR_MAX, v.dpr || 1) && ex.cssW === v.W && ex.cssH === v.H) { bw = ex.w; bh = ex.h; s = bw / v.W; }
    // not with ?pano=1: a frame drawn smaller, while the eye moves, is scaled up onto a canvas that keeps its full size. Making the canvas and
    // the targets anew at each start and stop of a flight held a frame up every time (iPhone 16, 27 Dec 2026)
    const full = roomy ? still3(v) : null, grow = !!full && bw < full.bw && bh < full.bh, cw = grow ? full.bw : bw, ch = grow ? full.bh : bh;
    if (P.canvas.width !== cw || P.canvas.height !== ch) { P.canvas.width = cw; P.canvas.height = ch; }
    if (!target(bw, bh)) {
      // the colour/distance target can't be built at this size: halve the scale once, then hand over to v2.4
      if (!P.halved) { P.halved = true; return P.render(v); }
      P.ok = false; P.onGiveUp && P.onGiveUp(); return;
    }
    if (!theme) P.setTheme('dark');
    const ppr = v.W / v.hfov, T = dusk ? dusk.mix : theme, outl = P.style === 'outline';
    // camera stencil: when only the camera frame changed, the terrain, distance and crest targets still hold,
    // so a new frame costs one full-screen pass
    const key = outl && [v.heading, v.pitch, v.hfov, v.eye, v.maxD, v.W, v.H, bw, bh, theme.name, P.sweep, nIdx, P.art.edges].join();
    if (P.cam && key && key === lastKey) { P.fading = false; composeOutline(v, s, ppr, T, bw, bh, false); return; }
    lastKey = key || '';
    const lit = scene(v, { fbo, w: bw, h: bh, s, ppr });
    if (lit < 0) return;
    P.fading = lit < 1 || filling;
    // compose to the canvas
    if (outl) composeOutline(v, s, ppr, T, bw, bh, true);
    else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, grow ? crestFbo : null); gl.viewport(0, 0, bw, bh);
      finishPass(v, T, texCol, texDep, 0, 0);
      if (grow) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, crestFbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
        gl.blitFramebuffer(0, 0, bw, bh, 0, 0, cw, ch, gl.COLOR_BUFFER_BIT, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
    }
    remember(v, bw, bh, s, ppr);
    if (vao && nIdx) P.ready = true;
  }
  P.render = (v) => {
    const k = paintShare(v);
    if (k < 0) { P.fading = true; return; }
    if (k < 1) drawLand(v); else { P.fading = false; P.slides = false; }
    if (k > 0 && P.ok && !gl.isContextLost()) drawPaint(v, k);
    if (P.paint && P.paint.easing) P.fading = true;
  };
  // distance (m) at every pixel of the last frame, Infinity for sky; read only when the view settles
  P.readDepth = () => {
    drawWhole();
    if (!last || !fbo || P.lost || gl.isContextLost()) return null;
    if (depthCache) return depthCache;
    const { bw, bh } = last, buf = new Uint8Array(bw * bh * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.readBuffer(gl.COLOR_ATTACHMENT1);
    gl.readPixels(0, 0, bw, bh, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const out = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const i = ((bh - 1 - y) * bw + x) * 4, v = buf[i] * 65536 + buf[i + 1] * 256 + buf[i + 2];   // flip: row 0 = top
      out[y * bw + x] = v >= 16777215 ? Infinity : v / 16777214 * GL_FAR;
    }
    return (depthCache = { w: bw, h: bh, s: last.s, data: out, view: { ...last } });
  };
  // distance (m) on a grid every `step` buffer pixels, Infinity for sky; read when the view settles
  // The GPU first shrinks the distance target (nearest sample, 1/step per side), so a settle reads back
  // 1/16 of the pixels and decodes nothing else. sx, sy: grid cells per buffer pixel.
  let gFbo = null, gTex = null, gw = 0, gh = 0, gBuf = null;
  P.readDepthGrid = (step = 4) => {
    drawWhole();
    if (!last || !fbo || P.lost || gl.isContextLost()) return null;
    const { bw, bh } = last, w = Math.ceil(bw / step), h = Math.ceil(bh / step);
    if (!gFbo || gw !== w || gh !== h) {
      if (gFbo) { gl.deleteFramebuffer(gFbo); gl.deleteTexture(gTex); }
      gTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, gTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      gFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, gFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gTex, 0);
      gw = w; gh = h; gBuf = new Uint8Array(w * h * 4);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo); gl.readBuffer(gl.COLOR_ATTACHMENT1);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, gFbo); gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    gl.blitFramebuffer(0, 0, bw, bh, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, gFbo); gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, gBuf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    stats.depthReadPixels = w * h;
    const data = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = ((h - 1 - j) * w + i) * 4, e = gBuf[k] * 65536 + gBuf[k + 1] * 256 + gBuf[k + 2];   // row 0 = top
      data[j * w + i] = e >= 16777215 ? Infinity : e / 16777214 * GL_FAR;
    }
    return (P.grid = { w, h, step, s: last.s, sx: w / bw, sy: h / bh, data, view: { ...last } });
  };
  P.last = () => last;
  return P;
})();

