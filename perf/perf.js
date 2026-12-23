// Phone performance kit for the home map. Loaded only when the URL has ?perf (see the one-line loader
// in index.html's <head>). It never touches engine code: it watches from outside.
//  - wraps the WebGL prototypes before any context exists, to count draw calls and estimate GPU memory
//  - its own requestAnimationFrame loop measures frame times (main-thread or GPU stalls show up as long frames)
//  - PerformanceObserver for tile requests and long tasks; performance.memory for the JS heap (Chrome only)
//  - a scripted camera run (overview, glide, dive to Everest, ride along the range, zoom pump), a free-play
//    recorder, and a report card scored against docs/phone-perf-checklist.md, with copy/share buttons.
// Works the same on Terra (default) and MapLibre (?engine=maplibre), so the two can be compared on one phone.
// URL options: perf (show the kit) · perfrun (start the scripted run once the map is up) · perfbar=strict|30
(() => {
  'use strict';
  if (window.HSPerf) return;
  const qs = new URLSearchParams(location.search);
  const now = () => performance.now();
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  // ---------------- targets (keep in step with docs/phone-perf-checklist.md) ----------------
  // bar "smooth" (default): 60 fps feel with a 30 fps floor. "strict": 60 everywhere. "30": a steady 30 is enough.
  const BARS = {
    smooth: { label: '60 fps feel, 30 fps floor', median: 18, p95: 33.4, hitchPct: 1, worst: 200 },
    strict: { label: 'strict 60 fps', median: 17.5, p95: 20, hitchPct: 0.5, worst: 100 },
    '30': { label: 'steady 30 fps', median: 33.4, p95: 40, hitchPct: 2, worst: 300 },
  };
  const BAR = BARS[qs.get('perfbar')] || BARS.smooth;
  const T = {
    firstPicture: [1500, 3000],     // ms from opening the link to the first map picture: [great, pass]
    settle: [2000, 5000],           // ms after the dive stops until detail has finished loading
    idleDraws: [0.5, 2],            // map redraws per second while nothing moves (battery)
    drawCalls: [80, 200],           // draw calls in one map frame
    heap: [120, 250],               // MB of JavaScript heap at the peak (Chrome/Android only)
    gpu: [150, 300],                // MB of GPU memory (estimate) at the peak
    tiles: [120, 300],              // tile requests over the whole scripted run
  };

  // ---------------- state ----------------
  const S = {
    t0: now(), firstMapDraw: null, mapReady: null,
    draws: 0, mapDraws: 0, drawsThisFrame: 0, mapDrawsThisFrame: 0,
    gpuBytes: 0, gpuPeak: 0, heapPeak: 0, tex: 0, buf: 0, rb: 0,
    tileReqs: 0, tileBytes: 0, tileBytesHidden: 0, longTasks: [],
    frames: [],                 // recent [time, dt, mapDraws] for the live readout
    rec: null,                  // the segment being recorded
  };
  const isMapCanvas = (c) => { try { return !!(c && c.closest && c.closest('#map')); } catch (e) { return false; } };

  // ---------------- WebGL instrumentation ----------------
  const ctxState = new WeakMap(), texBytes = new WeakMap(), bufBytes = new WeakMap(), rbBytes = new WeakMap(), contexts = [];
  const st = (gl) => { let s = ctxState.get(gl); if (!s) { s = { unit: 0, tex: new Map(), buf: new Map(), rb: null, map: isMapCanvas(gl.canvas) }; ctxState.set(gl, s); contexts.push(gl); } return s; };
  const addGPU = (d) => { S.gpuBytes += d; if (S.gpuBytes > S.gpuPeak) S.gpuPeak = S.gpuBytes; };
  function bpp(gl, ifmt) {
    const c = gl, m = {
      [c.RGBA]: 4, [c.RGB]: 4, [c.LUMINANCE]: 1, [c.ALPHA]: 1, [c.LUMINANCE_ALPHA]: 2,
      [c.RGBA8]: 4, [c.SRGB8_ALPHA8]: 4, [c.RGB8]: 4, [c.R8]: 1, [c.RG8]: 2, [c.R16F]: 2, [c.RG16F]: 4, [c.RGBA16F]: 8,
      [c.R32F]: 4, [c.RG32F]: 8, [c.RGBA32F]: 16, [c.R8UI]: 1, [c.R16UI]: 2, [c.R32UI]: 4, [c.RGBA8UI]: 4, [c.R11F_G11F_B10F]: 4,
      [c.DEPTH_COMPONENT16]: 2, [c.DEPTH_COMPONENT24]: 4, [c.DEPTH_COMPONENT32F]: 4, [c.DEPTH24_STENCIL8]: 4, [c.DEPTH_COMPONENT]: 4,
      [c.DEPTH_STENCIL]: 4, [c.RGBA4]: 2, [c.RGB565]: 2, [c.RGB5_A1]: 2, [c.STENCIL_INDEX8]: 1,
    };
    return m[ifmt] || 4;
  }
  const bindKey = (gl, s, target) => {
    const cube = gl.TEXTURE_CUBE_MAP_POSITIVE_X; const t = (target >= cube && target <= cube + 5) ? gl.TEXTURE_CUBE_MAP : target;
    return s.unit + ':' + t;
  };
  const setTexLevel = (gl, target, level, bytes) => {
    const s = st(gl), tex = s.tex.get(bindKey(gl, s, target)); if (!tex) return;
    let rec = texBytes.get(tex); if (!rec) { rec = { lv: {}, total: 0 }; texBytes.set(tex, rec); S.tex++; }
    const k = target + ':' + level, old = rec.lv[k] || 0; rec.lv[k] = bytes; rec.total += bytes - old; addGPU(bytes - old);
  };
  const srcDims = (src) => src ? [src.width || src.videoWidth || src.naturalWidth || src.displayWidth || 0, src.height || src.videoHeight || src.naturalHeight || src.displayHeight || 0] : [0, 0];

  function wrap(proto) {
    if (!proto || proto.__hsPerf) return; proto.__hsPerf = true;
    const W = (name, after) => { const orig = proto[name]; if (typeof orig !== 'function') return;
      proto[name] = function () { const r = orig.apply(this, arguments); try { after(this, arguments, r); } catch (e) {} return r; }; };
    const onDraw = (gl) => { S.draws++; S.drawsThisFrame++; const s = st(gl);
      if (s.map) { S.mapDraws++; S.mapDrawsThisFrame++; if (S.firstMapDraw == null) S.firstMapDraw = now(); } };
    ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements'].forEach(n => W(n, onDraw));
    W('activeTexture', (gl, a) => { st(gl).unit = a[0] - gl.TEXTURE0; });
    W('bindTexture', (gl, a) => { const s = st(gl); s.tex.set(s.unit + ':' + a[0], a[1]); });
    W('texImage2D', (gl, a) => {
      let w, h; if (a.length >= 8) { w = a[3]; h = a[4]; } else { [w, h] = srcDims(a[5]); }
      setTexLevel(gl, a[0], a[1], w * h * bpp(gl, a[2]));
    });
    W('texStorage2D', (gl, a) => { let w = a[3], h = a[4], tot = 0; for (let l = 0; l < a[1]; l++) { tot += Math.max(1, w) * Math.max(1, h) * bpp(gl, a[2]); w >>= 1; h >>= 1; }
      setTexLevel(gl, a[0], 'all', tot * (a[0] === gl.TEXTURE_CUBE_MAP ? 6 : 1)); });
    W('texImage3D', (gl, a) => setTexLevel(gl, a[0], a[1], a[3] * a[4] * a[5] * bpp(gl, a[2])));
    W('texStorage3D', (gl, a) => { let w = a[3], h = a[4], d = a[5], tot = 0; for (let l = 0; l < a[1]; l++) { tot += Math.max(1, w) * Math.max(1, h) * Math.max(1, d) * bpp(gl, a[2]); w >>= 1; h >>= 1; if (a[0] === gl.TEXTURE_3D) d >>= 1; }
      setTexLevel(gl, a[0], 'all', tot); });
    W('compressedTexImage2D', (gl, a) => { const d = a[a.length - 1]; setTexLevel(gl, a[0], a[1], (d && d.byteLength) || a[3] * a[4] / 2); });
    W('deleteTexture', (gl, a) => { const rec = a[0] && texBytes.get(a[0]); if (rec) { addGPU(-rec.total); texBytes.delete(a[0]); S.tex--; } });
    W('bindBuffer', (gl, a) => { st(gl).buf.set(a[0], a[1]); });
    W('bufferData', (gl, a) => { const b = st(gl).buf.get(a[0]); if (!b) return;
      const size = typeof a[1] === 'number' ? a[1] : (a[1] ? (a.length >= 5 && a[4] ? a[4] * (a[1].BYTES_PER_ELEMENT || 1) : a[1].byteLength) : 0);
      const old = bufBytes.get(b); if (old == null) S.buf++; bufBytes.set(b, size); addGPU(size - (old || 0)); });
    W('deleteBuffer', (gl, a) => { const old = a[0] && bufBytes.get(a[0]); if (old != null) { addGPU(-old); bufBytes.delete(a[0]); S.buf--; } });
    W('bindRenderbuffer', (gl, a) => { st(gl).rb = a[1]; });
    const rbSet = (gl, bytes) => { const rb = st(gl).rb; if (!rb) return; const old = rbBytes.get(rb); if (old == null) S.rb++; rbBytes.set(rb, bytes); addGPU(bytes - (old || 0)); };
    W('renderbufferStorage', (gl, a) => rbSet(gl, a[2] * a[3] * bpp(gl, a[1])));
    W('renderbufferStorageMultisample', (gl, a) => rbSet(gl, Math.max(1, a[1]) * a[3] * a[4] * bpp(gl, a[2])));
    W('deleteRenderbuffer', (gl, a) => { const old = a[0] && rbBytes.get(a[0]); if (old != null) { addGPU(-old); rbBytes.delete(a[0]); S.rb--; } });
  }
  wrap(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype);
  wrap(window.WebGLRenderingContext && WebGLRenderingContext.prototype);
  // the canvases' own colour + depth buffers (double-buffered), which no texture call reports
  const canvasBytes = () => { let b = 0; for (const gl of contexts) { const c = gl.canvas; if (c && c.width) b += c.width * c.height * 4 * 3; } return b; };
  const gpuMB = () => (S.gpuBytes + canvasBytes()) / 1048576;
  const gpuPeakMB = () => (S.gpuPeak + canvasBytes()) / 1048576;

  // ---------------- network + long tasks ----------------
  const TILE_RE = /terrarium|\/\d+\/\d+\/\d+(@2x)?\.(png|webp|jpg|pbf|mvt)(\?|$)|hdem:|\/tiles?\//i;
  const onTile = (bytes) => { S.tileReqs++; if (S.rec) S.rec.tiles++; if (bytes > 0) S.tileBytes += bytes; else S.tileBytesHidden++; S.lastTileAt = now(); };
  try {
    new PerformanceObserver((list) => { for (const e of list.getEntries()) if (TILE_RE.test(e.name)) onTile(e.transferSize || e.encodedBodySize || 0); })
      .observe({ type: 'resource', buffered: true });
  } catch (e) {}
  try {
    new PerformanceObserver((list) => { for (const e of list.getEntries()) { S.longTasks.push(e.duration); if (S.rec) S.rec.longTasks.push(e.duration); } })
      .observe({ type: 'longtask', buffered: true });
  } catch (e) {}

  // ---------------- map access (read-only) ----------------
  const getMap = () => { try { /* global map */ if (typeof map !== 'undefined' && map) return map; } catch (e) {} return window.__terra || null; };
  const engineName = () => { const m = getMap(); return m && m.isTerra ? 'Terra' : (window.ENGINE_TERRA ? 'Terra' : 'MapLibre'); };
  let mlTileHooked = false;
  function hookMap(m) {
    // MapLibre fetches tiles in web workers, which the page's resource timeline cannot see: count its tile events instead
    if (!mlTileHooked && m && !m.isTerra && m.on) { mlTileHooked = true; m.on('dataloading', (e) => { if (e && e.tile && e.dataType === 'source') onTile(0); }); }
  }
  const detailBusy = () => { const m = getMap(); if (!m) return false;
    if (m.isTerra && m.tiles && m.tiles.inflight) return m.tiles.inflight.size > 0;
    if (m.areTilesLoaded) return !m.areTilesLoaded(); return false; };
  const tilesInMemory = () => { const m = getMap(); return m && m.isTerra && m.tiles && m.tiles.mem ? m.tiles.mem.size : null; };

  // ---------------- frame loop ----------------
  let lastT = null, heapNow = null;
  function tick(t) {
    if (lastT != null) {
      const dt = t - lastT;
      S.frames.push([t, dt, S.mapDrawsThisFrame, S.drawsThisFrame]); while (S.frames.length && S.frames[0][0] < t - 2000) S.frames.shift();
      const r = S.rec; if (r) { if (groundMissing(getMap())) r.noGround = true; r.dts.push(dt); if (dt > 100 && r.dts.length > 1) r.pauses.push([dt, now()]); if (S.mapDrawsThisFrame) { r.drawn++; r.mapDraws += S.mapDrawsThisFrame; if (S.mapDrawsThisFrame > r.maxDraws) r.maxDraws = S.mapDrawsThisFrame; } }
    }
    lastT = t; S.drawsThisFrame = 0; S.mapDrawsThisFrame = 0;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  // a hidden tab stops rAF: drop the gap so it does not count as a freeze
  document.addEventListener('visibilitychange', () => { lastT = null; if (document.hidden && S.rec) S.rec.hidden = true; });
  setInterval(() => {
    const pm = performance.memory; if (pm) { heapNow = pm.usedJSHeapSize / 1048576; if (heapNow > S.heapPeak) S.heapPeak = heapNow; }
    const m = getMap(); if (m) { hookMap(m); if (S.mapReady == null && S.firstMapDraw != null && (!m.isStyleLoaded || m.isStyleLoaded())) S.mapReady = now(); }
  }, 250);

  // ---------------- recording ----------------
  // tiles served from an engine's own cache (Terra's IndexedDB) make no network request, but they still decode and
  // upload: count them too, from tiles.stats when the engine exposes it, so "0 tiles" can't hide that work
  // A Terra build that fetches tiles in a Worker makes requests the page's resource timeline can't see: take its own
  // network count (tiles.stats.net) then, whichever is larger.
  const tstat = (k) => { const m = getMap(); return m && m.isTerra && m.tiles && m.tiles.stats ? m.tiles.stats[k] || 0 : null; };
  const cacheHits = () => tstat('cache');
  const newRec = (name, kind) => ({ name, kind, t0: now(), dts: [], drawn: 0, mapDraws: 0, maxDraws: 0, tiles: 0, cache0: cacheHits(), net0: tstat('net'), cached: null, longTasks: [], pauses: [] });
  function begin(name, kind) { end(); S.rec = newRec(name, kind); return S.rec; }
  function end() { const r = S.rec; if (!r) return null; r.t1 = now(); const c = cacheHits(), n = tstat('net');
    if (c != null && r.cache0 != null) r.cached = c - r.cache0;
    if (n != null && r.net0 != null && n - r.net0 > r.tiles) r.tiles = n - r.net0;
    S.rec = null; if (run) run.segs.push(r); return r; }
  const pct = (arr, p) => { if (!arr.length) return null; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p / 100 * a.length))]; };
  function segStats(r) {
    const d = r.dts.slice(1);   // the first tick after a camera call can include the call itself; skip it
    const secs = (r.t1 - r.t0) / 1000;
    return { name: r.name, kind: r.kind, secs, frames: d.length, median: pct(d, 50), p95: pct(d, 95), worst: d.length ? Math.max(...d) : null,
      hitchPct: d.length ? 100 * d.filter(x => x > 50).length / d.length : null, fps: d.length / Math.max(0.001, d.reduce((s, x) => s + x, 0) / 1000),
      drawsPerSec: r.drawn / Math.max(0.001, secs), drawsPerFrame: r.drawn ? r.mapDraws / r.drawn : 0, maxDraws: r.maxDraws, tiles: r.tiles, cached: r.cached,
      longTasks: r.longTasks.length, longest: r.longTasks.length ? Math.max(...r.longTasks) : 0, settle: r.settle, hidden: !!r.hidden };
  }

  // ---------------- scripted camera run ----------------
  const EVEREST = [86.925, 27.988];
  let run = null, running = false, aborted = false;
  async function moveDone(ms) { await sleep(ms + 120); const m = getMap(), t = now(); while (m && m.isEasing && m.isEasing() && now() - t < 4000) await sleep(60); }
  async function waitMap(timeout = 30000) { const t = now(); while (now() - t < timeout) { const m = getMap(); if (m && S.firstMapDraw != null && (!m.isStyleLoaded || m.isStyleLoaded())) return m; await sleep(150); } return getMap(); }
  // Terra draws an empty sky until its terrain picture arrives. Never score that: it is one cheap draw call, so it always
  // looks smooth (22 Dec, iPhone: a run with no ground read 60 fps). MapLibre has no such state.
  const groundMissing = (m) => !!(m && m.isTerra && !m.ready);
  const noGround = (m) => UI.status('No score: the ground never arrived' + (m.groundError ? ' (' + m.groundError + ')' : '') + '. Check the connection, reload and run again.');
  async function waitGround(m, timeout = 30000) { const t = now(); while (groundMissing(m) && !aborted && now() - t < timeout) await sleep(150); return !groundMissing(m); }
  function overviewCam(m) { const z = Math.max(4.4, (m.getMinZoom ? m.getMinZoom() : 4) + 0.35); return { center: [84.2, 29.6], zoom: z, pitch: 35, bearing: 0 }; }
  async function scripted(opts = {}) {
    if (running) return; running = true; aborted = false; run = null; UI.status('Starting… hands off the screen for about 50 s');
    const m = await waitMap(); if (!m) { UI.status('No map found'); running = false; return; }
    if (groundMissing(m)) UI.status('Waiting for the mountains to load…');
    const up = await waitGround(m); if (aborted) { running = false; UI.status('Stopped'); return; }
    if (!up) { running = false; noGround(m); return; }
    if (m.isTerra) { const t = now(); while (!m.sharp && !aborted && now() - t < 15000) await sleep(150); if (aborted) { running = false; UI.status('Stopped'); return; } }   // the soft first ground is still being sharpened: not part of the ride
    hookMap(m);
    run = { kind: 'scripted', started: Date.now(), segs: [], engine: engineName() };
    const step = async (name, kind, fn) => { if (aborted) return; UI.status(name + '…'); begin(name, kind); await fn(); end(); };
    try {
      m.stop && m.stop();
      const ov = overviewCam(m);
      await step('Still overview', 'idle', async () => { m.jumpTo(ov); await sleep(900); S.rec.t0 = now(); S.rec.dts = []; S.rec.drawn = 0; S.rec.mapDraws = 0; S.rec.pauses = []; await sleep(4000); });
      await step('Glide across the range', 'motion', async () => {
        m.easeTo({ center: [80.5, 31.0], zoom: ov.zoom + 0.6, pitch: 45, bearing: -8, duration: 3200 }); await moveDone(3200);
        m.easeTo({ center: [88.5, 28.2], zoom: ov.zoom + 0.6, pitch: 45, bearing: 8, duration: 3600 }); await moveDone(3600); });
      await step('Dive to Everest', 'motion', async () => { m.flyTo({ center: EVEREST, zoom: 12.4, pitch: 68, bearing: 15, duration: 7000, essential: true }); await moveDone(7000); });
      await step('Detail fills in', 'settle', async () => { const t = now(), failed = tstat('fail') || 0; let quietSince = now();
        while (now() - t < 12000) { if (detailBusy() || (S.lastTileAt && now() - S.lastTileAt < 500)) quietSince = now(); else if (now() - quietSince > 700) break; await sleep(100); }
        S.rec.settle = Math.max(0, quietSince - t); if ((tstat('fail') || 0) > failed) S.rec.settle = 12000; });   // a tile that was given up is not finished detail
      await step('Ride along the range', 'motion', async () => {
        const legs = [[88.147, 27.703, 30], [86.925, 27.988, 0], [83.82, 28.6, -20], [79.97, 30.37, -35]];
        m.easeTo({ zoom: 8.6, pitch: 62, duration: 1500 }); await moveDone(1500);
        for (const [lon, lat, b] of legs) { if (aborted) break; m.easeTo({ center: [lon, lat], zoom: 8.6, pitch: 62, bearing: b, duration: 4200 }); await moveDone(4200); } });
      await step('Zoom pump', 'motion', async () => {
        for (const z of [6, 11.5, 5.2]) { if (aborted) break; m.easeTo({ zoom: Math.max(z, m.getMinZoom ? m.getMinZoom() : 0), duration: 1500 }); await moveDone(1500); } });
      await step('Back to overview', 'motion', async () => { m.flyTo({ ...ov, duration: 3500, essential: true }); await moveDone(3500); });
      // the flight between the cabin window and the map (src/descent.js), out and back
      const D = window.Descent, home = document.getElementById('home');
      if (D && D.can(m) && !aborted) {
        UI.status('Getting the window ready…'); const t = now(); while (!D.ready(m) && D.can(m) && !aborted && now() - t < 20000) { D.hold(m); await sleep(100); }
        if (D.ready(m)) { home.classList.add('flying');
          // the visitor's scroll drives this flight; here a clock does
          const fly = (ms, way) => new Promise((r) => { const t0 = now(), go = () => { const k = Math.min(1, (now() - t0) / ms); D.go(m, way(k)); if (k < 1 && !aborted) requestAnimationFrame(go); else r(); }; go(); });
          await step('Window to map', 'motion', () => fly(5200, (k) => k));
          await step('Map to window', 'motion', () => fly(4600, (k) => 1 - k)); }
        D.release(m); home.classList.remove('flying');
      }
    } catch (e) { console.warn('[perf] run stopped:', e); }
    end(); running = false; finish(aborted ? 'Stopped early' : 'Done');
  }
  function freeStart() { if (running) return; const m0 = getMap(); if (groundMissing(m0)) { noGround(m0); return; } run = { kind: 'free', started: Date.now(), segs: [], engine: engineName() }; running = true; aborted = false;
    begin('Free play (your fingers)', 'motion'); UI.status('Recording… move the map around, then tap Stop'); UI.mode('recording'); }
  function stopAny() { if (!running) return; aborted = true; if (run && run.kind === 'free') { end(); running = false; finish('Done'); } else UI.status('Stopping after this step…'); }

  // ---------------- scoring ----------------
  // lower is better: [great, pass] → 'great' | 'pass' | 'fail'
  const grade = (v, [great, pass]) => v == null || Number.isNaN(v) ? 'na' : v <= great ? 'great' : v <= pass ? 'pass' : 'fail';
  function summarise() {
    const segs = run.segs.map(segStats), mo = segs.filter(s => s.kind === 'motion');
    const all = []; run.segs.filter(r => r.kind === 'motion').forEach(r => all.push(...r.dts.slice(1)));
    const idle = segs.find(s => s.kind === 'idle'), settle = segs.find(s => s.kind === 'settle');
    const med = pct(all, 50), p95 = pct(all, 95), worst = all.length ? Math.max(...all) : null, hitch = all.length ? 100 * all.filter(x => x > 50).length / all.length : null;
    const m = getMap(), first = m && m.isTerra ? m.readyAt : S.firstMapDraw;   // Terra's first draw is only sky: the picture counts when the ground is there
    const maxDraws = Math.max(0, ...segs.map(s => s.maxDraws));
    const rows = [
      ['Smooth while moving (median frame)', med, 'ms', grade(med, [BAR.median * 0.94, BAR.median]), `≤ ${BAR.median} ms`],
      ['Slow frames (95th percentile)', p95, 'ms', grade(p95, [BAR.p95 * 0.6, BAR.p95]), `≤ ${BAR.p95} ms`],
      ['Visible hitches (frames over 50 ms)', hitch, '%', grade(hitch, [BAR.hitchPct / 4, BAR.hitchPct]), `≤ ${BAR.hitchPct} %`],
      ['Longest freeze', worst, 'ms', grade(worst, [BAR.worst / 2, BAR.worst]), `≤ ${BAR.worst} ms`],
      ['First map picture after opening', first, 'ms', grade(first, T.firstPicture), `≤ ${T.firstPicture[1] / 1000} s`],
      ['Detail finished after the dive', settle ? settle.settle : null, 'ms', grade(settle ? settle.settle : null, T.settle), `≤ ${T.settle[1] / 1000} s`],
      ['Redraws while still (battery)', idle ? idle.drawsPerSec : null, '/s', grade(idle ? idle.drawsPerSec : null, T.idleDraws), `≤ ${T.idleDraws[1]} /s`],
      ['Draw calls in one frame (peak)', maxDraws || null, '', grade(maxDraws || null, T.drawCalls), `≤ ${T.drawCalls[1]}`],
      ['GPU memory, estimate (peak)', gpuPeakMB(), 'MB', grade(gpuPeakMB(), T.gpu), `≤ ${T.gpu[1]} MB`],
      ['JavaScript memory (peak)', performance.memory ? S.heapPeak : null, 'MB', grade(performance.memory ? S.heapPeak : null, T.heap), `≤ ${T.heap[1]} MB`],
      ['Tile requests during the run', segs.reduce((s, x) => s + x.tiles, 0), '', grade(segs.reduce((s, x) => s + x.tiles, 0), T.tiles), `≤ ${T.tiles[1]}`],
    ];
    if (run.kind === 'free') rows.splice(4, 3);    // load/settle/idle only mean something in the scripted run
    const fails = rows.filter(r => r[3] === 'fail').length;
    return { segs, rows, verdict: fails ? 'fail' : rows.every(r => r[3] === 'great' || r[3] === 'na') ? 'great' : 'pass', fails, avgFps: mo.length ? mo.reduce((s, x) => s + x.fps, 0) / mo.length : null };
  }
  function device() {
    let gpu = ''; try { const c = document.createElement('canvas').getContext('webgl'); const x = c && c.getExtension('WEBGL_debug_renderer_info'); gpu = x ? c.getParameter(x.UNMASKED_RENDERER_WEBGL) : (c ? c.getParameter(c.RENDERER) : 'no WebGL'); } catch (e) {}
    const ua = navigator.userAgent, os = (ua.match(/Android [\d.]+|iPhone OS [\d_]+|iPad|Mac OS X [\d_]+|Windows NT [\d.]+/) || [''])[0].replace(/_/g, '.');
    const br = (ua.match(/(CriOS|Chrome|Firefox|FxiOS|Version)\/[\d.]+/) || [''])[0];
    return { os, browser: br.replace('Version', 'Safari'), gpu, screen: `${screen.width}×${screen.height} @${devicePixelRatio}x`, cores: navigator.hardwareConcurrency || '?', ram: navigator.deviceMemory ? navigator.deviceMemory + ' GB+' : '?' };
  }
  const fmt = (v, u) => v == null || Number.isNaN(v) ? 'n/a' : u === 'ms' && v >= 1000 ? (v / 1000).toFixed(1) + ' s' : (v >= 100 || Number.isInteger(v) ? Math.round(v) : (+v).toFixed(1)) + (u ? (u === '%' || u === '/s' ? '' : ' ') + u : '');
  const MARK = { great: '✓✓', pass: '✓', fail: '✗', na: '–' };

  // ---------------- UI ----------------
  const CSS = `
  #hsperf { position: fixed; z-index: 2147483000; left: 50%; transform: translateX(-50%); top: calc(8px + env(safe-area-inset-top, 0px)); font: 500 11px/1.35 "JetBrains Mono", ui-monospace, monospace; color: #2b2a28; -webkit-user-select: none; user-select: none; }
  #hsperf .pill { color: #2b2a28; font-size: inherit; height: auto; display: flex; align-items: center; gap: 8px; background: rgba(246,243,236,.92); border: 1px solid rgba(43,42,40,.18); border-radius: 18px; padding: 4px 6px 4px 12px; box-shadow: 0 2px 10px rgba(0,0,0,.12); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); white-space: nowrap; }
  #hsperf .pill.min { padding: 0; border-radius: 50%; }
  #hsperf { width: max-content; max-width: calc(100vw - 16px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)); }
  #hsperf .live { white-space: normal; min-width: 0; flex: 1 1 auto; }
  @media (max-width: 560px) { #hsperf { font-size: 10px; top: calc(100px + env(safe-area-inset-top, 0px)); }   /* below the game's corner buttons (owner, 13 Dec): they stay tappable during a run */ #hsperf .pill { flex-wrap: wrap; justify-content: center; row-gap: 4px; border-radius: 14px; padding: 5px 8px; } #hsperf .live { flex-basis: 100%; text-align: center; } #hsperf button { padding: 3px 9px; } }
  #hsperf .live b { font-weight: 500; color: #b8734a; }
  #hsperf button { font: inherit; color: inherit; background: none; border: 1px solid rgba(43,42,40,.25); border-radius: 14px; padding: 4px 10px; cursor: pointer; }
  #hsperf button.go { background: #b8734a; border-color: #b8734a; color: #fff; }
  #hsperf button.round { width: 28px; height: 28px; padding: 0; border-radius: 50%; border: 0; font-size: 14px; }
  #hsperf .status { text-align: center; margin-top: 6px; background: rgba(246,243,236,.92); border-radius: 12px; padding: 3px 10px; display: none; }
  #hsperf-card { position: fixed; z-index: 2147483001; inset: 0; display: none; align-items: center; justify-content: center; background: rgba(30,28,26,.35); }
  #hsperf-card .sheet { width: min(560px, calc(100vw - 20px)); max-height: calc(100vh - 30px); overflow: auto; background: #f6f3ec; color: #2b2a28; border-radius: 16px; padding: 16px 16px 12px; font: 400 12.5px/1.45 "JetBrains Mono", ui-monospace, monospace; box-shadow: 0 10px 40px rgba(0,0,0,.25); }
  #hsperf-card h3 { margin: 0 0 2px; font: 600 15px/1.3 system-ui, sans-serif; }
  #hsperf-card .sub { opacity: .65; margin-bottom: 10px; }
  #hsperf-card .verdict { display: inline-block; border-radius: 10px; padding: 1px 9px; margin-left: 6px; color: #fff; font: 600 12px/1.6 system-ui, sans-serif; }
  #hsperf-card .v-great { background: #4f7a5a; } #hsperf-card .v-pass { background: #b8734a; } #hsperf-card .v-fail { background: #9b3f3a; }
  #hsperf-card table { width: 100%; border-collapse: collapse; margin: 6px 0 10px; }
  #hsperf-card td { padding: 4px 4px; border-bottom: 1px solid rgba(43,42,40,.1); vertical-align: top; }
  #hsperf-card td.v { text-align: right; white-space: nowrap; } #hsperf-card td.t { opacity: .55; white-space: nowrap; text-align: right; }
  #hsperf-card td.m { width: 26px; text-align: center; font-weight: 700; } .m-great { color: #4f7a5a; } .m-pass { color: #b8734a; } .m-fail { color: #9b3f3a; } .m-na { opacity: .4; }
  #hsperf-card details { margin: 4px 0 8px; } #hsperf-card summary { cursor: pointer; opacity: .8; }
  #hsperf-card input { accent-color: #b8734a; }
  #hsperf-card label { display: flex; gap: 8px; align-items: flex-start; padding: 3px 0; }
  #hsperf-card .row { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; margin-top: 10px; }
  #hsperf-card button { font: 500 12.5px/1 system-ui, sans-serif; padding: 9px 14px; border-radius: 18px; border: 1px solid rgba(43,42,40,.25); background: none; color: inherit; cursor: pointer; }
  #hsperf-card button.go { background: #b8734a; border-color: #b8734a; color: #fff; }
  /* round 7 (owner): on the iPhone the report overflowed and the eye checks rendered huge (Safari's text autosizing).
     Fixed sizes, a smaller type on phones, and the buttons stay pinned at the bottom of the sheet */
  #hsperf, #hsperf-card { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
  @media (max-width: 560px) { #hsperf-card .sheet { font-size: 10.5px; padding: 12px 12px 0; max-height: calc(100vh - 20px); max-height: calc(100dvh - 20px); }
    #hsperf-card td { padding: 3px 2px; } #hsperf-card label { padding: 2px 0; } #hsperf-card button { padding: 8px 12px; font-size: 11.5px; }
    #hsperf-card .row { position: sticky; bottom: 0; background: #f6f3ec; padding: 8px 0 10px; margin-top: 6px; } }
  #hsperf-card textarea { width: 100%; box-sizing: border-box; min-height: 54px; font: inherit; border: 1px solid rgba(43,42,40,.2); border-radius: 8px; background: #fffdf8; padding: 6px; }
  `;
  const EYE = [
    ['holes', 'No holes, gaps or missing ground, at any zoom'],
    ['pops', 'No sudden pops: detail fades or mists in, it never jumps'],
    ['flash', 'No white or black flash, no flicker at tile edges'],
    ['tags', 'Peak tags and markers stay glued to their peaks while moving'],
    ['touch', 'Pinch and drag follow the finger, no lag or overshoot'],
    ['heat', 'Phone is not hot and the battery did not visibly drop'],
  ];
  const UI = {
    root: null, live: null, st: null, card: null, minimised: false,
    build() {
      if (this.root || !document.body) return;
      const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
      const r = this.root = document.createElement('div'); r.id = 'hsperf';
      r.innerHTML = `<div class="pill"><span class="live">…</span><button class="go" data-a="run">Run test</button><button data-a="free">Free play</button><button class="round" data-a="min" title="Hide" aria-label="Hide">×</button></div><div class="status"></div>`;
      document.body.appendChild(r); this.live = r.querySelector('.live'); this.st = r.querySelector('.status'); this.pill = r.querySelector('.pill');
      r.addEventListener('click', (e) => { const a = e.target.closest('button') && e.target.closest('button').dataset.a; if (!a) return; e.stopPropagation();
        if (a === 'run') running ? stopAny() : scripted(); else if (a === 'free') running ? stopAny() : freeStart(); else if (a === 'min') this.toggleMin(); else if (a === 'open') this.toggleMin(); });
      const c = this.card = document.createElement('div'); c.id = 'hsperf-card'; document.body.appendChild(c);
      c.addEventListener('click', (e) => { if (e.target === c) c.style.display = 'none'; });
      setInterval(() => this.refresh(), 500);
    },
    toggleMin() { this.minimised = !this.minimised; this.pill.classList.toggle('min', this.minimised);
      this.pill.innerHTML = this.minimised ? `<button class="round" data-a="open" title="Performance" aria-label="Performance">⏱</button>` : `<span class="live">…</span><button class="go" data-a="run">${running ? 'Stop' : 'Run test'}</button><button data-a="free">Free play</button><button class="round" data-a="min" title="Hide" aria-label="Hide">×</button>`;
      this.live = this.pill.querySelector('.live'); },
    mode(m) { if (this.minimised) this.toggleMin(); const [rb, fb] = this.pill.querySelectorAll('button'); if (!rb) return;
      rb.textContent = running && run && run.kind === 'scripted' ? 'Stop' : 'Run test'; fb.textContent = running && run && run.kind === 'free' ? 'Stop' : 'Free play'; },
    status(t) { if (!this.st) return; this.st.textContent = t || ''; this.st.style.display = t ? 'block' : 'none'; this.mode(); },
    refresh() {
      if (!this.live) return; const f = S.frames, n = f.length, span = n ? (f[n - 1][0] - f[0][0]) / 1000 : 0;
      const fps = span > 0.2 ? (n - 1) / span : 0, p95 = pct(f.map(x => x[1]), 95) || 0, drawn = f.filter(x => x[2] > 0).length / Math.max(0.5, span);
      const peakDraws = Math.max(0, ...f.map(x => x[2])), tm = tilesInMemory();
      this.live.innerHTML = `${engineName()} <b>${fps.toFixed(0)}</b> fps · p95 <b>${p95.toFixed(0)}</b> ms · draws <b>${drawn.toFixed(0)}</b>/s×<b>${peakDraws}</b>` +
        ` · GPU <b>${gpuMB().toFixed(0)}</b> MB` + (performance.memory && heapNow ? ` · JS <b>${heapNow.toFixed(0)}</b> MB` : '') +
        ` · tiles <b>${Math.max(S.tileReqs, tstat('net') || 0)}</b>` + (tm != null ? ` (${tm} kept)` : '');
    },
    report(res, dev, label) {
      const prev = loadHistory().find(h => h.engine === run.engine && h.kind === run.kind && h.when !== run.started);
      const rows = res.rows.map(r => { const p = prev && prev.rows && prev.rows.find(x => x[0] === r[0]);
        return `<tr><td>${r[0]}${p ? `<br><span style="opacity:.5">last time ${fmt(p[1], p[2])}</span>` : ''}</td><td class="v">${fmt(r[1], r[2])}</td><td class="t">${r[4]}</td><td class="m m-${r[3]}">${MARK[r[3]]}</td></tr>`; }).join('');
      const segs = res.segs.map(s => `<tr><td>${s.name}${s.hidden ? ' (tab was hidden)' : ''}</td><td class="v">${s.kind === 'settle' ? fmt(s.settle, 'ms') : fmt(s.fps, '') + ' fps'}</td><td class="t">${s.kind === 'settle' ? '' : 'p95 ' + fmt(s.p95, 'ms')}</td><td class="t">${s.tiles} tiles${s.cached ? ` +${s.cached} cached` : ""}</td></tr>`).join('');
      const eye = EYE.map(([k, t]) => `<label><input type="checkbox" data-eye="${k}"> <span>${t}</span></label>`).join('');
      this.card.innerHTML = `<div class="sheet"><h3>${run.engine} on this phone <span class="verdict v-${res.verdict}">${res.verdict === 'great' ? 'Great' : res.verdict === 'pass' ? 'Pass' : res.fails + ' to fix'}</span></h3>
        <div class="sub">${label} · bar: ${BAR.label} · ${dev.os} ${dev.browser} · ${dev.screen}</div>
        <table>${rows}</table>
        <details><summary>Each step</summary><table>${segs}</table></details>
        <div style="margin:6px 0 4px;font-weight:600;font-family:system-ui,sans-serif">Your eyes (tick what was true)</div>${eye}
        <textarea placeholder="Anything else you noticed (optional)"></textarea>
        <div class="row"><button data-b="close">Close</button><button data-b="again">Run again</button><button data-b="copy">Copy</button><button class="go" data-b="share">Share results</button></div></div>`;
      this.card.style.display = 'flex';
      const text = () => shareText(res, dev, label, [...this.card.querySelectorAll('[data-eye]')].map(i => [i.dataset.eye, i.checked]), this.card.querySelector('textarea').value);
      this.card.querySelector('.row').addEventListener('click', async (e) => { const b = e.target.dataset && e.target.dataset.b; if (!b) return;
        if (b === 'close') this.card.style.display = 'none';
        else if (b === 'again') { this.card.style.display = 'none'; run && run.kind === 'free' ? freeStart() : scripted(); }
        else if (b === 'copy') { try { await navigator.clipboard.writeText(text()); e.target.textContent = 'Copied'; } catch (err) { this.card.querySelector('textarea').value = text(); } }
        else if (b === 'share') { const t = text(); try { if (navigator.share) await navigator.share({ title: 'Himalaya Skyline phone test', text: t }); else { await navigator.clipboard.writeText(t); e.target.textContent = 'Copied'; } } catch (err) {} } });
    },
  };
  // how long the page itself took to arrive and parse, so a slow host (e.g. a githack preview) shows apart from the engine
  function pageLoad() { const n = performance.getEntriesByType && performance.getEntriesByType('navigation')[0]; if (!n) return 'Page load: n/a';
    // where the parse time went: this kit's own script (fetched blocking from the same host), the map engine start, and
    // the engine's GPU setup (shader build + meshes). The rest of "parsed" is the page's own scripts and the network.
    const kitE = (performance.getEntriesByType('resource') || []).find(e => /perf\/perf\.js/.test(e.name));
    const m = getMap(), eng = m && m.setupMs != null ? `, engine start ${fmt(m.startedAt, 'ms')}, GPU setup ${fmt(m.setupMs, 'ms')}` : '';
    return `Page load: document ${fmt(n.responseEnd, 'ms')}, kit script ${fmt(kitE ? kitE.responseEnd : S.t0, 'ms')}${eng}, parsed ${fmt(n.domInteractive, 'ms')}, first draw ${fmt(S.firstMapDraw, 'ms')}${m && m.readyAt != null ? `, ground ${fmt(m.readyAt, 'ms')}${m.groundGotAt != null ? ` (its picture downloaded ${fmt(m.groundGotAt, 'ms')})` : ''}${m.groundTries ? ` (after ${m.groundTries} failed tries)` : ''}${m.sharpAt != null ? `, sharp ${fmt(m.sharpAt, 'ms')} (downloaded ${fmt(m.sharpGotAt, 'ms')})` : ''}` : ''}`; }
  // does this browser change what a page reads back from a canvas (Safari's fingerprinting protection)? src/heights.js is why it matters
  function canvasReads() { try { const N = 32, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), want = []; let off = 0;
    for (let i = 0; i < N * N; i++) { const q = [100 + i % 90, (i * 37) % 256, (i * 91) % 256]; want.push(q); g.fillStyle = `rgb(${q})`; g.fillRect(i % N, i / N | 0, 1, 1); }
    const d = g.getImageData(0, 0, N, N).data; want.forEach((q, i) => { for (let k = 0; k < 3; k++) off = Math.max(off, Math.abs(d[i * 4 + k] - q[k])); });
    return off ? `Canvas reads: changed by the browser (up to ${off} of 255)` : 'Canvas reads: exact'; } catch (e) { return 'Canvas reads: n/a'; } }
  // Terra only: how often a silent tile store or download had to be given up (src/terra.js)
  function stuckTiles() { const s = tstat('stuck'); return s ? [`Silent and asked again: ${s.net} tile downloads, device store ${s.store} times; tiles given up: ${tstat('fail')}`] : []; }
  // when each long pause came, counted from the opening, to match it with what the page does then
  function pauses() { const all = run.segs.flatMap((r) => r.pauses.map(([ms, at]) => `${fmt(ms, 'ms')} at ${fmt(at, 'ms')} (${r.name})`)); return all.length ? ['Pauses over 100 ms: ' + all.slice(0, 5).join(', ')] : []; }
  function shareText(res, dev, label, eye, note) {
    const L = [`Himalaya Skyline phone test: ${run.engine}, ${res.verdict.toUpperCase()}${res.fails ? ` (${res.fails} to fix)` : ''}`,
      `${label} · bar: ${BAR.label} · ${new Date(run.started).toISOString().slice(0, 16).replace('T', ' ')} UTC`,
      `Phone: ${dev.os} · ${dev.browser} · ${dev.screen} · ${dev.cores} cores · RAM ${dev.ram} · GPU ${dev.gpu}`,
      `Page: ${location.href}`, pageLoad(), canvasReads(), ...stuckTiles(), ...pauses(), ''];
    for (const r of res.rows) L.push(`${MARK[r[3]].padEnd(2)} ${r[0]}: ${fmt(r[1], r[2])} (target ${r[4]})`);
    L.push('', 'Steps:'); for (const s of res.segs) L.push(`- ${s.name}: ` + (s.kind === 'settle' ? fmt(s.settle, 'ms') : `${fmt(s.fps, '')} fps, median ${fmt(s.median, 'ms')}, p95 ${fmt(s.p95, 'ms')}, worst ${fmt(s.worst, 'ms')}, ${s.tiles} tiles${s.cached ? ` (+${s.cached} from cache)` : ''}, ${fmt(s.drawsPerSec, '')} redraws/s`));
    L.push('', 'Eyes:'); for (const [k, v] of eye) L.push(`${v ? '✓' : '?'} ${EYE.find(x => x[0] === k)[1]}`);
    if (note && note.trim()) L.push('', 'Notes: ' + note.trim());
    return L.join('\n');
  }
  const HKEY = 'hs-perf-history';
  const loadHistory = () => { try { return JSON.parse(localStorage.getItem(HKEY)) || []; } catch (e) { return []; } };
  function finish(label) {
    if (run && run.segs.some(s => s.noGround)) { noGround(getMap()); return; }   // the ground was gone for part of the run
    UI.status(''); if (!run || !run.segs.length) return;
    const res = summarise(), dev = device();
    try { const h = loadHistory(); h.unshift({ when: run.started, engine: run.engine, kind: run.kind, verdict: res.verdict, rows: res.rows, url: location.href, dev }); localStorage.setItem(HKEY, JSON.stringify(h.slice(0, 12))); } catch (e) {}
    window.HSPerf.last = { ...res, device: dev, engine: run.engine, kind: run.kind, label };
    UI.report(res, dev, (run.kind === 'scripted' ? 'Scripted run' : 'Free play') + (label === 'Done' ? '' : ' · ' + label));
  }

  // ---------------- boot ----------------
  const boot = () => { UI.build(); if (qs.has('perfrun')) scripted(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.HSPerf = { canvasReads, scripted, freeStart, stop: stopAny, summarise: () => run && summarise(), state: S, gpuMB, gpuPeakMB, targets: { bar: BAR, ...T }, isRunning: () => running, history: loadHistory };
})();
