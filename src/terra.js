// Terra — a dependency-free WebGL2 terrain engine for the home map. Draws the whole Himalaya from one
// bundled height mosaic as a finished picture, with a spring camera. Exposes the subset of the MapLibre
// verbs the app uses (camera, project, events, theme, overlays) so index.html changes very little.
// The default home map since 18 Dec (owner's go). MapLibre is the fallback: ?engine=maplibre, a browser without WebGL2,
// or Terra failing to start (src/home-map.js startMapLibre). The two never load together.
window.ENGINE_TERRA = new URLSearchParams(location.search).get('engine') !== 'maplibre' && typeof DecompressionStream !== 'undefined' && !!document.createElement('canvas').getContext('webgl2');
(() => {
  const R = 6378137, TILE = 512, D2R = Math.PI / 180, FOVY = 36.87 * D2R;
  const mercX = (lon) => R * lon * D2R;
  const mercY = (lat) => R * Math.asinh(Math.tan(lat * D2R));
  const lonOf = (x) => x / R / D2R;
  const latOf = (y) => Math.atan(Math.sinh(y / R)) / D2R;
  const hex = (c) => { if (typeof c !== 'string' || c[0] !== '#') return [0.5, 0.5, 0.5]; const n = parseInt(c.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  // §13.7 time-of-day skies (light theme): four pastel moods as keyframes at the quarter centres (night 3h, dawn 9h,
  // day 15h, dusk 21h). The sky, horizon glow, hillshade light/shade and mist tint take these; the sun swings from the
  // east at dawn, high in the south by day, to the west at dusk, soft moonlight at night. Blended smoothly by the hour.
  // Time-of-day control points. The sky/mist/shade COLOURS come straight from design/tokens.json
  // (DESIGN.timeOfDay.{night,dawn,day,dusk}) so Terra invents no hex values and tracks PR 27's palette; only the
  // 3-D sun DIRECTION is Terra's own (the tokens carry a 2-D sunPos for the panorama, not a light vector). The
  // between-points blend stays Terra's cosine (see _todPalette) so the owner-approved mid-day sky is unchanged.
  const TOD = (function(){
    const dir = [[-0.2, 0.3, 0.92], [0.72, -0.12, 0.42], [0.0, -0.3, 0.95], [-0.72, -0.12, 0.42]];   // night, dawn, day, dusk
    const names = ['night', 'dawn', 'day', 'dusk'], T = (typeof DESIGN !== 'undefined' && DESIGN.timeOfDay) ? DESIGN.timeOfDay : null;
    if (T) return names.map((nm, i) => { const e = T[nm]; return { c: 3 + i * 6, top: e.skyTop, low: e.skyLow, lit: e.lit, shade: e.shade, mist: e.mist, sun: dir[i] }; });
    return [   // fallback only if the tokens are unavailable (same values as DESIGN.timeOfDay)
      { c: 3,  top: '#a2acc7', low: '#dfe0e8', lit: '#c9d0de', shade: '#77819c', mist: '#dde0e8', sun: dir[0] },
      { c: 9,  top: '#bccae2', low: '#f6dccb', lit: '#e9b9a0', shade: '#8f97b2', mist: '#efe3dc', sun: dir[1] },
      { c: 15, top: '#aecbe0', low: '#f2efe8', lit: '#dfe2e6', shade: '#8a9db0', mist: '#eceee9', sun: dir[2] },
      { c: 21, top: '#b9b2d2', low: '#f7cdb2', lit: '#e3a587', shade: '#7f7f9e', mist: '#eedad0', sun: dir[3] },
    ];
  })();

  // ---- small mat4 kit (column-major) ----
  const M = {
    mul(a, b){ const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++){ let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
    persp(fovy, asp, n, f){ const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; },
    look(e, c, u){ const z = norm(sub(e, c)), x = norm(cross(u, z)), y = cross(z, x), o = new Float32Array(16);
      o[0] = x[0]; o[4] = x[1]; o[8] = x[2]; o[1] = y[0]; o[5] = y[1]; o[9] = y[2]; o[2] = z[0]; o[6] = z[1]; o[10] = z[2];
      o[12] = -dot(x, e); o[13] = -dot(y, e); o[14] = -dot(z, e); o[15] = 1; return o; },
    xform(m, p){ const x = p[0], y = p[1], z = p[2], w = m[3] * x + m[7] * y + m[11] * z + m[15];
      return [(m[0] * x + m[4] * y + m[8] * z + m[12]), (m[1] * x + m[5] * y + m[9] * z + m[13]), (m[2] * x + m[6] * y + m[10] * z + m[14]), w]; },
    inv(m){ const o = new Float32Array(16), a = m;
      o[0] = a[5]*a[10]*a[15]-a[5]*a[11]*a[14]-a[9]*a[6]*a[15]+a[9]*a[7]*a[14]+a[13]*a[6]*a[11]-a[13]*a[7]*a[10];
      o[4] = -a[4]*a[10]*a[15]+a[4]*a[11]*a[14]+a[8]*a[6]*a[15]-a[8]*a[7]*a[14]-a[12]*a[6]*a[11]+a[12]*a[7]*a[10];
      o[8] = a[4]*a[9]*a[15]-a[4]*a[11]*a[13]-a[8]*a[5]*a[15]+a[8]*a[7]*a[13]+a[12]*a[5]*a[11]-a[12]*a[7]*a[9];
      o[12] = -a[4]*a[9]*a[14]+a[4]*a[10]*a[13]+a[8]*a[5]*a[14]-a[8]*a[6]*a[13]-a[12]*a[5]*a[10]+a[12]*a[6]*a[9];
      o[1] = -a[1]*a[10]*a[15]+a[1]*a[11]*a[14]+a[9]*a[2]*a[15]-a[9]*a[3]*a[14]-a[13]*a[2]*a[11]+a[13]*a[3]*a[10];
      o[5] = a[0]*a[10]*a[15]-a[0]*a[11]*a[14]-a[8]*a[2]*a[15]+a[8]*a[3]*a[14]+a[12]*a[2]*a[11]-a[12]*a[3]*a[10];
      o[9] = -a[0]*a[9]*a[15]+a[0]*a[11]*a[13]+a[8]*a[1]*a[15]-a[8]*a[3]*a[13]-a[12]*a[1]*a[11]+a[12]*a[3]*a[9];
      o[13] = a[0]*a[9]*a[14]-a[0]*a[10]*a[13]-a[8]*a[1]*a[14]+a[8]*a[2]*a[13]+a[12]*a[1]*a[10]-a[12]*a[2]*a[9];
      o[2] = a[1]*a[6]*a[15]-a[1]*a[7]*a[14]-a[5]*a[2]*a[15]+a[5]*a[3]*a[14]+a[13]*a[2]*a[7]-a[13]*a[3]*a[6];
      o[6] = -a[0]*a[6]*a[15]+a[0]*a[7]*a[14]+a[4]*a[2]*a[15]-a[4]*a[3]*a[14]-a[12]*a[2]*a[7]+a[12]*a[3]*a[6];
      o[10] = a[0]*a[5]*a[15]-a[0]*a[7]*a[13]-a[4]*a[1]*a[15]+a[4]*a[3]*a[13]+a[12]*a[1]*a[7]-a[12]*a[3]*a[5];
      o[14] = -a[0]*a[5]*a[14]+a[0]*a[6]*a[13]+a[4]*a[1]*a[14]-a[4]*a[2]*a[13]-a[12]*a[1]*a[6]+a[12]*a[2]*a[5];
      o[3] = -a[1]*a[6]*a[11]+a[1]*a[7]*a[10]+a[5]*a[2]*a[11]-a[5]*a[3]*a[10]-a[9]*a[2]*a[7]+a[9]*a[3]*a[6];
      o[7] = a[0]*a[6]*a[11]-a[0]*a[7]*a[10]-a[4]*a[2]*a[11]+a[4]*a[3]*a[10]+a[8]*a[2]*a[7]-a[8]*a[3]*a[6];
      o[11] = -a[0]*a[5]*a[11]+a[0]*a[7]*a[9]+a[4]*a[1]*a[11]-a[4]*a[3]*a[9]-a[8]*a[1]*a[7]+a[8]*a[3]*a[5];
      o[15] = a[0]*a[5]*a[10]-a[0]*a[6]*a[9]-a[4]*a[1]*a[10]+a[4]*a[2]*a[9]+a[8]*a[1]*a[6]-a[8]*a[2]*a[5];
      let d = a[0] * o[0] + a[1] * o[4] + a[2] * o[8] + a[3] * o[12]; if (!d) return o; d = 1 / d; for (let i = 0; i < 16; i++) o[i] *= d; return o; },
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  class TerraMarker {
    constructor(opts = {}){ this.el = opts.element || document.createElement('div'); this.anchor = opts.anchor || 'center'; this.ll = [0, 0]; }
    setLngLat(ll){ this.ll = Array.isArray(ll) ? ll : [ll.lng, ll.lat]; if (this.map) this.map._place(this); return this; }
    addTo(map){ this.map = map; this.wrap = document.createElement('div'); Object.assign(this.wrap.style, { position: 'absolute', top: '0', left: '0', willChange: 'transform', pointerEvents: 'auto', touchAction: 'none' });   // the marker layer is pointer-events:none so pans pass through the gaps; each pin re-enables events on itself so it is clickable
      this.wrap.appendChild(this.el); map._markerLayer.appendChild(this.wrap); map._markers.push(this); map._place(this); return this; }
    remove(){ if (this.wrap && this.wrap.parentNode) this.wrap.parentNode.removeChild(this.wrap); if (this.map) this.map._markers = this.map._markers.filter(m => m !== this); return this; }
    getElement(){ return this.el; }
  }

  // ---- streamed detail tiles (M2): fetch Terrarium z8-z12 around the camera, decode off the main
  // thread, keep an LRU in memory and a persistent IndexedDB cache (hs-tiles-v1).
  // The renderer samples these on top of the always-present overview, so a missing tile is never a hole. ----
  const TKEY = (z, x, y) => z + '/' + x + '/' + y;
  // The tile pipeline runs in a Worker (perf, 13 Dec diagnosis): fetch, the IndexedDB cache (one batched write per
  // burst) and the PNG decode all happen off the page's thread, and each tile comes back as raw RGBA bytes
  // (a transferred ArrayBuffer), so the page only ever does a texSubImage2D from bytes. The same worker unpacks the
  // overview mosaics. The decoding is our own (src/heights.js), never a canvas: Safari adds noise to canvas reads.
  // With no worker at all the page's thread does the same.
  const TERRA_WORKER_SRC = `
    ${[fetchWhole, inflateBytes, pngPixels, pngMetres, unpackHeights].join('\n')}
    let urls = [], db = null, dbReady = null, puts = [], putT = 0;
    // A tile that never answers is never asked for again, and its detail never comes (owner's iPhone, 23 Dec: 42 of a dive's
    // 49 tiles). So every wait here ends. A device store that is silent for 1 s is left alone and opened again, once. A
    // download without a byte is given up and started again, with more patience each time: on a slow line it may only be
    // waiting in the browser's queue behind the panorama's tiles. 'stuck' tells the page (perf report).
    const DB_QUIET = 1000, NET_QUIET = [5000, 12000, 30000], LINES = 6;   // six downloads at a time, as many as a browser gives one host
    const within = (p, ms) => { let t = 0; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('no answer')), ms); })]).finally(() => clearTimeout(t)); };
    let dbBeat = 0, reopened = false, lines = 0; const queue = [], stuck = (what) => postMessage({ stuck: what });
    const dbSilent = () => { db = null; stuck('store'); if (!reopened) { reopened = true; openDB(); } };
    const line = () => new Promise((go) => { if (lines < LINES) { lines++; go(); } else queue.push(go); });
    const lineFree = () => { const next = queue.shift(); if (next) next(); else lines--; };
    async function download(u, nth = 0) { await line(); const ac = new AbortController(); let quiet = 0, silent = false;
      const gone = new Promise((_, no) => { ac.signal.onabort = () => no(new Error('silent')); }); gone.catch(() => {});
      const beat = () => { clearTimeout(quiet); quiet = setTimeout(() => { silent = true; stuck('net'); ac.abort(); }, NET_QUIET[nth]); };
      const load = async () => { beat(); const r = await fetch(u, { signal: ac.signal }); if (!r.ok) return null;
        const parts = [], rd = r.body.getReader(); let n = 0; for (;;) { beat(); const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; }
        const all = new Uint8Array(n); n = 0; for (const p of parts) { all.set(p, n); n += p.length; } return all.buffer; };
      try { return await Promise.race([load(), gone]); } catch (e) { if (!silent) return null; } finally { clearTimeout(quiet); lineFree(); }
      return nth + 1 < NET_QUIET.length ? download(u, nth + 1) : null; }
    const openDB = () => new Promise((res) => { let done = false; const fin = () => { if (!done) { done = true; res(); } };
      try { const r = indexedDB.open('hs-tiles-v1', 1); r.onupgradeneeded = () => { try { r.result.createObjectStore('tiles'); } catch (e) {} };
        r.onsuccess = () => { db = r.result; fin(); }; r.onerror = fin; r.onblocked = fin; setTimeout(fin, 1500); } catch (e) { fin(); } });
    const get = (k) => new Promise((ok) => { if (!db) return ok(null); const mine = db, t0 = performance.now(); let clock = 0;
      const res = (v) => { clearTimeout(clock); ok(v); };
      let due = 0;
      const look = () => { const now = performance.now(); if (due && now - due > 200) dbBeat = now;   // this thread was busy: the answer may be waiting behind this timer
        const left = DB_QUIET - (now - Math.max(t0, dbBeat)); if (left > 0) { due = now + left + 5; clock = setTimeout(look, left + 5); return; } if (db === mine) dbSilent(); res(null); };
      try { const q = db.transaction('tiles', 'readonly').objectStore('tiles').get(k); look();
        q.onsuccess = () => { dbBeat = performance.now(); res(q.result || null); }; q.onerror = () => res(null); } catch (e) { res(null); } });
    const flush = () => { putT = 0; if (!db || !puts.length) { puts = []; return; } const batch = puts; puts = [];
      try { const st = db.transaction('tiles', 'readwrite').objectStore('tiles'); for (const [k, b] of batch) st.put(b, k); } catch (e) {} };
    const put = (k, b) => { puts.push([k, b]); if (!putT) putT = setTimeout(flush, 300); };
    onmessage = async (e) => { const m = e.data;
      if (m.init) { urls = m.init; dbReady = openDB(); return; }
      if (m.tile) { const { key, z, x, y } = m.tile; let src = 'fail', out = null;
        const read = async (buf) => { try { out = (await within(pngPixels(buf), 10000)).px.buffer; } catch (err) {} return !!out; };
        try { await dbReady; const old = await get(key); if (old && await read(old)) src = 'cache';
          // kept only once it could be read: a broken answer must not come back from the cache for good
          for (const u of out ? [] : urls) { const buf = await download(u.replace('{z}', z).replace('{x}', x).replace('{y}', y)); if (buf && await read(buf)) { put(key, buf); src = 'net'; break; } }
        } catch (err) {}
        if (!out) return postMessage({ key, src: 'fail' });
        postMessage({ key, src, px: out }, [out]); return; }
      if (m.metres) { const { id, buf } = m.metres;   // a panorama tile
        try { const h = await pngMetres(buf); postMessage({ metres: id, h }, [h.buffer]); } catch (err) { postMessage({ metres: id, fail: String(err) }); } return; }
      if (m.mosaic) { const { id, url, blob } = m.mosaic;   // a whole overview mosaic: RGBA bytes + the height array
        try { const o = await unpackHeights(await (blob || await fetchWhole(url)).arrayBuffer());
          postMessage({ mosaic: id, ...o }, [o.px.buffer, o.heights.buffer]);
        } catch (err) { postMessage({ mosaic: id, fail: String(err) }); } }
    };`;
  let terraWorker = null;
  function getTerraWorker(){ if (terraWorker !== null) return terraWorker || null;
    try { terraWorker = new Worker(URL.createObjectURL(new Blob([TERRA_WORKER_SRC], { type: 'text/javascript' }))); } catch (e) { terraWorker = false; }
    return terraWorker || null; }
  // a tile's heights in metres, decoded off the page's thread (src/pano.js loadTile)
  let asked = 0; const waiting = new Map();
  function tileMetres(buf){ const w = getTerraWorker(); if (!w) return pngMetres(buf);
    if (!asked) w.addEventListener('message', ({ data: m }) => { const q = m && waiting.get(m.metres); if (!q) return; waiting.delete(m.metres); if (m.fail) q[1](new Error(m.fail)); else q[0](m.h); });
    return new Promise((res, rej) => { waiting.set(++asked, [res, rej]); w.postMessage({ metres: { id: asked, buf } }, [buf]); }); }

  class TileStore {
    constructor(urls, maxMem){ this.urls = urls || []; this.maxMem = maxMem || 160; this.mem = new Map(); this.inflight = new Map(); this.failed = new Map(); this.onready = null;
      this.stats = { cache: 0, net: 0, fail: 0, stuck: { store: 0, net: 0 } };   // cache hits are invisible to the network counter: the perf kit can read these
      this.db = null; this.w = getTerraWorker();
      if (this.w){ this.w.addEventListener('message', (e) => this._msg(e.data)); this.w.postMessage({ init: this.urls.map(u => /^https?:/.test(u) ? u : new URL(u, location.href).href.replace(/%7B/g, '{').replace(/%7D/g, '}')) }); }
      else this.dbReady = this._openDB(); }
    _msg(m){ if (m && m.stuck) this.stats.stuck[m.stuck]++; if (!m || !m.key) return; this.inflight.delete(m.key);
      if (m.src) this.stats[m.src] = (this.stats[m.src] || 0) + 1;
      if (m.src === 'fail'){ this.failed.set(m.key, performance.now()); return; }
      const [z, x, y] = m.key.split('/').map(Number);
      this.mem.set(m.key, { z, x, y, px: new Uint8Array(m.px), t: performance.now() }); this._evict();
      if (this.onready) this.onready(z, x, y); }
    // page-thread fallback (no Worker): the original path
    _openDB(){ return new Promise((res) => { let done = false; const fin = () => { if (!done){ done = true; res(); } };
      try { const r = indexedDB.open('hs-tiles-v1', 1); r.onupgradeneeded = () => { try { r.result.createObjectStore('tiles'); } catch (e) {} };
        r.onsuccess = () => { this.db = r.result; fin(); }; r.onerror = fin; r.onblocked = fin; setTimeout(fin, 1500); } catch (e) { fin(); } }); }
    _cacheGet(key){ return new Promise((res) => { if (!this.db) return res(null); try { const q = this.db.transaction('tiles', 'readonly').objectStore('tiles').get(key);
      q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } }); }
    _cachePut(key, buf){ if (!this.db) return; try { this.db.transaction('tiles', 'readwrite').objectStore('tiles').put(buf, key); } catch (e) {} }
    get(z, x, y){ const t = this.mem.get(TKEY(z, x, y)); if (t) t.t = performance.now(); return t; }
    has(z, x, y){ const k = TKEY(z, x, y); return this.mem.has(k) || this.inflight.has(k); }
    request(z, x, y){ const key = TKEY(z, x, y); if (this.mem.has(key) || this.inflight.has(key)) return;
      const f = this.failed.get(key); if (f && performance.now() - f < 10000) return;   // a failed tile waits 10 s before a retry (no request storm)
      if (this.w){ this.inflight.set(key, true); this.w.postMessage({ tile: { key, z, x, y } }); return; }
      const p = (async () => { await this.dbReady;
        let buf = await this._cacheGet(key); if (buf) this.stats.cache++;
        if (!buf){ for (const u of this.urls){ try { const res = await fetch(u.replace('{z}', z).replace('{x}', x).replace('{y}', y));
          if (res.ok){ buf = await res.arrayBuffer(); this._cachePut(key, buf); this.stats.net++; break; } } catch (e) {} } }
        if (buf){ try { const { px } = await pngPixels(buf); this.mem.set(key, { z, x, y, px, t: performance.now() }); this._evict(); if (this.onready) this.onready(z, x, y); } catch (e) {} }
        else { this.failed.set(key, performance.now()); this.stats.fail++; }
        this.inflight.delete(key); })();
      this.inflight.set(key, p); }
    want(list){ for (const t of list) this.request(t.z, t.x, t.y); }
    _evict(){ if (this.mem.size <= this.maxMem) return; const arr = [...this.mem.entries()].sort((a, b) => a[1].t - b[1].t);
      while (arr.length && this.mem.size > this.maxMem){ this.mem.delete(arr.shift()[0]); } }
    clearMem(){ this.mem.clear(); }
  }

  class Terra {
    constructor(opts){
      this.isTerra = true; this._openCam = { center: opts.center, zoom: opts.zoom, pitch: opts.pitch };
      const c = opts.center || [83, 30];
      this.s = { lon: c[0], lat: c[1], zoom: opts.zoom || 5, pitch: opts.pitch || 0, bearing: opts.bearing || 0 };
      this.t = { ...this.s }; this.vel = { x: 0, y: 0, z: 0 };     // metres/s pan + zoom/s coast
      this.bounds = opts.maxBounds || [[66, 20], [102, 41]];
      this.art = [[70, 25], [98, 38]];   // the bundled picture's extent (replaced by the mosaic's own on load); the camera never shows past it
      this.minZoom = 3.6; this.maxZoom = 20; this.exag = 1.0;   // maxZoom high so the soft floor (not a zoom cap) stops the descent at the ground
      if (opts.dark) this._light = false;                       // opens dark: build that look's programs, not the light ones first
      this.grade = 0; this.anim = null; this.coasting = false; this.ready = false; this.sharp = false; this._needDraw = true;
      this._inks = []; this.ev = {}; this._sources = {}; this._layers = []; this._images = {}; this._markers = [];
      this.sky = { top: [.9, .93, .96], horizon: [.96, .92, .89] };
      this.hill = { sun: Terra.MOON.dir, lit: hex('#ffffff'), shade: hex('#a6a9bb'), str: 0.2 };
      this.ramp = { range: [-400, 7000], tex: null, stops: [[-400, '#dce5e9'], [7000, '#faf9f6']] };
      this.contour = { col: hex('#544840'), int: 500, amt: 0 };
      this._pano = { near: hex('#4b4844'), far: hex('#d8d3c8') }; this._panoBlend = 0;   // §13.4 panorama palette + altitude blend
      this._bigPeaks = null; this._quizNames = null;   // §13.6 big-peak labels (tier-1 peaks, loaded from peaks.json)
      const host = document.getElementById(typeof opts.container === 'string' ? opts.container : 'map');
      this.container = host;
      this.canvas = document.createElement('canvas');
      Object.assign(this.canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block' });
      host.appendChild(this.canvas);
      this._markerLayer = document.createElement('div'); this._markerLayer.className = 'terra-pins';
      Object.assign(this._markerLayer.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden' });
      host.appendChild(this._markerLayer);
      this.overlay = document.createElement('canvas'); this.overlay.className = 'terra-ink';
      Object.assign(this.overlay.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
      host.appendChild(this.overlay);
      this.octx = this.overlay.getContext('2d');
      this._readStyle(opts.style);
      this.tiles = new TileStore(this._demTiles, 160);
      this.tiles.onready = () => { this._needDraw = true; this._wake(); };
      this._streamDetail = this._demTiles && this._demTiles.length > 0;
      this._buildAttrib(opts.attribution);
      const tSet = performance.now(); this.startedAt = tSet;
      this._initGL();
      this.setupMs = performance.now() - tSet;   // GPU program build + meshes; the perf kit's load line shows it
      this._bindContext();
      this._bindInput();
      this._ro = new ResizeObserver(() => this._resize()); this._ro.observe(host);
      this._resize();
      this._loadMosaic();
      this._raf = requestAnimationFrame(this._frame.bind(this));
      this._last = performance.now();
      if (TEST_HOOKS) window.__terra = this;
    }

    // ---------- style ----------
    _readStyle(style){
      if (!style) return;
      this._raster = new Set();
      for (const L of style.layers || []){
        if (L.type === 'background') { this._raster.add(L.id); this._bg = (L.paint || {})['background-color']; }
        else if (L.type === 'color-relief') { this._raster.add(L.id); this._setRamp((L.paint || {})['color-relief-color']); }
        else if (L.type === 'hillshade') { this._raster.add(L.id); this._setHill(L.paint || {}); }
        else if (L.type === 'line' || L.type === 'symbol') this._layers.push({ id: L.id, type: L.type, source: L.source, filter: L.filter, layout: L.layout || {}, paint: L.paint || {}, minzoom: L.minzoom, before: null });
      }
      for (const id in (style.sources || {})) { const s = style.sources[id]; if (s.type === 'geojson') this._sources[id] = { data: s.data }; if (s.attribution && !this._attribText) this._attribText = s.attribution; if (s.type === 'raster-dem' && !this._demTiles) { this._demTiles = s.tiles; this._demMaxzoom = s.maxzoom || 12; } }
      if (style.sky) this.setSky(style.sky);
    }
    _setRamp(expr){ if (!Array.isArray(expr)) return; const stops = []; for (let i = 3; i + 1 < expr.length; i += 2) stops.push([expr[i], expr[i + 1]]);
      if (stops.length) { this.ramp.stops = stops; this.ramp.range = [stops[0][0], stops[stops.length - 1][0]]; this._buildRamp(); } }
    _setHill(p){ const first = (v) => Array.isArray(v) ? v[0] : v;
      if (p['hillshade-shadow-color']) this.hill.shade = hex(first(p['hillshade-shadow-color']));
      if (p['hillshade-highlight-color']) this.hill.lit = hex(first(p['hillshade-highlight-color']));
      if (p['hillshade-exaggeration'] != null) this.hill.str = p['hillshade-exaggeration']; this._needDraw = true; }
    _buildAttrib(attribution){
      const txt = attribution || this._attribText || 'Terrain: Mapzen / AWS Terrain Tiles · Natural Earth';
      const el = this._attrib = document.createElement('div'); el.className = 'terra-attrib';
      const tx = document.createElement('span'); tx.className = 'tx'; tx.textContent = txt;
      const btn = document.createElement('button'); btn.className = 'i'; btn.type = 'button'; btn.textContent = 'i';
      btn.title = 'Data sources'; btn.setAttribute('aria-label', 'Data sources');
      btn.addEventListener('click', () => el.classList.toggle('open'));
      el.appendChild(tx); el.appendChild(btn); this.container.appendChild(el);
    }
    // the detail tiles that cover the view around the camera, at the z-level matched to the current zoom
    // the detail level follows the zoom with hysteresis (it changes only 0.3 past the rounding point), so a pinch
    // that hovers near x.5 doesn't flip levels back and forth (each flip used to rebuild the whole atlas)
    _detailZoom(){ const z = this.s.zoom; let L = this._lvl;
      if (L == null || Math.abs(z - L) > 0.8) L = Math.round(z);
      L = clamp(L, 8, this._demMaxzoom || 12); this._lvl = L; return L; }
    // round 12 (owner: near hills dark and blobby): when tilted, the eye sits 2-3 detail tiles behind the point it looks
    // at, so the near ground (the bottom of the screen) fell outside the detail patch and showed the coarse overview.
    // The patch and its tiles now lean from the look-at point toward the eye, so the ground nearest the viewer is sharp.
    // Near level it leans as far as it takes to hold the eye (z: the patch's level): _draw puts it in front of the coarser patches there.
    _detailC(s, z){ s = s || this.s; let lean = Terra.DETAIL_LEAN * clamp((s.pitch - 30) / 40, 0, 1);
      if (!(lean > 0)) return { lon: s.lon, lat: s.lat };
      const e = this._eyeInfo({ lon: s.lon, lat: s.lat, zoom: s.zoom, pitch: s.pitch, bearing: s.bearing || 0 });
      const hold = 1 - Terra.EXTRA_AHEAD * 2 * Math.PI * R / (1 << (z || this._mixLvl || this._detailZoom())) / (e.d * Math.sin(s.pitch * D2R));
      lean += Math.max(0, hold - lean) * clamp((s.pitch - 50) / 12, 0, 1);
      return { lon: s.lon + (e.elon - s.lon) * lean, lat: s.lat + (e.elat - s.lat) * lean }; }
    _detailTiles(s, z){ z = z || this._detailZoom(); return this._blockTiles(this._detailC(s, z), z); }
    _blockTiles(s, z){ const n = 1 << z;
      const cx = (s.lon + 180) / 360 * n, cy = (1 - Math.asinh(Math.tan(s.lat * D2R)) / Math.PI) / 2 * n;
      const list = [], rad = 2;   // a 5x5 block around the centre (refined once the LOD renderer drives the set)
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++){ const x = Math.floor(cx) + dx, y = Math.floor(cy) + dy;
        if (x < 0 || y < 0 || x >= n || y >= n) continue; list.push({ z, x, y, d: dx * dx + dy * dy }); }
      return list.sort((a, b) => a.d - b.d); }   // centre first
    // a flight asks only for the tiles where it will land, at the tap (owner rule: prefetch at the tap, no streaming
    // of the levels the camera only passes through)
    _prefetch(end){ if (!this._streamDetail || !this.ready || end.zoom < 7.5) return;
      const L = clamp(Math.round(end.zoom), 8, this._demMaxzoom || 12); this.tiles.want(this._detailTiles(end, L));
      // the far ground of the landing too, after the ground it lands on: asked for on arrival, a dive's detail came 12 s late on a slow line (owner's iPhone, 23 Dec)
      if (end.pitch > 65 && !this._diveMode && !this._onePatch) for (const z of Terra.FAR_LEVELS) if (z < L) this.tiles.want(this._extraTiles(this._extraC(z, end, L), z, end)); }
    // M2 detail storage, rebuilt for the phone (13 Dec diagnosis): one "ring" texture per detail level, allocated
    // once (texStorage2D, RGBA8) and never reallocated. Tile (x,y) always lives in cell (x mod 5, y mod 5), so when the
    // camera moves one tile over only the new row/column is uploaded; everything already up stays. Uploads come from
    // raw bytes (decoded in the worker) and are budgeted by time, centre first. The old single RGB8 atlas was thrown
    // away (texImage2D null) at every tile edge or level change and refilled from ImageBitmaps: Safari's slowest path.
    _ring(z){ const r0 = this._rings && this._rings[z]; if (r0) return r0; this._rings = this._rings || {};
      const gl = this.gl, TS = 256, N = 5, tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, N * TS, N * TS);
      // NEAREST on packed Terrarium bytes: bilinear would blend the R/G/B bytes across texels and decode to spikes
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const r = { z, tex, cells: new Array(N * N).fill(null), cellXY: new Int32Array(N * N * 2).fill(-1) };
      return (this._rings[z] = r); }
    _updateDetailAtlas(){ if (!this._streamDetail || !this.ready || !this.gl) return;
      const z = this._detailZoom(); const c = this._detailC(null, z); this._det = this._fillRing(z, this._blockTiles(c, z), c); }
    // The main patch's level follows the zoom, so its triangles fit the ground at the distance of the point looked at. In a
    // low, tilted view that is not enough (owner, 23 Dec 2026: "jagged and triangly"): the ground below the eye is up to ten
    // times nearer and was drawn 2-4 levels too coarse, and past the patch's edge, a few kilometres on, the mountains were the
    // overview's, one height every 2.4 km. So more patches lie along the view, from just behind the eye: up to two finer ones
    // for the near ground (as fine as the nearest visible ground asks for) and, once the horizon is in view, z10 and z8 behind.
    _extraLevels(){ const s = this.s, lvl = this._mixLvl, out = [], on = this._extra;
      if (!this._streamDetail || !this.ready || s.zoom < 7.5 || this.anim || this._diveMode || this._onePatch || this._flight || lvl == null) return out;
      const e = this._eyeInfo(s), down = Math.min(Math.PI / 2, (90 - s.pitch) * D2R + FOVY / 2);
      const want = s.zoom + Math.log2(e.d * Math.sin(down) / (Math.max(e.agl, 30) * this._secAt(s.lat)));
      for (let z = this._demMaxzoom || 12; z > lvl && out.length < 2; z--) if (want >= z - (on[z] ? 0.4 : 0)) out.push(z);   // 0.4 and 3 degrees: a level at its limit doesn't come and go
      for (const z of Terra.FAR_LEVELS) if (z < lvl && s.pitch > (on[z] ? 62 : 65)) out.push(z);
      return out.filter(z => !this._det || z !== this._det.z); }   // the main patch is loading that one
    // an extra patch starts just behind the eye and reaches ahead of it; a near one not past the point looked at
    _extraC(z, s = this.s, lvl = this._mixLvl){ const e = this._eyeInfo(s), br = s.bearing * D2R, tile = 2 * Math.PI * R / (1 << z); let ahead = Terra.EXTRA_AHEAD * tile;
      if (z > lvl) ahead = Math.min(ahead, e.d * Math.sin(s.pitch * D2R));
      const x = mercX(e.elon) + Math.sin(br) * ahead, y = mercY(e.elat) + Math.cos(br) * ahead;
      return { lon: lonOf(x), lat: latOf(y), ex: mercX(e.elon), ey: mercY(e.elat) }; }
    // the tiles of an extra patch that can be on screen: not those well to the side of the view or behind it (about half)
    _extraTiles(c, z, s = this.s){ const n = 1 << z, W = 2 * Math.PI * R, br = s.bearing * D2R, half = Math.atan(Math.tan(FOVY / 2) * this._W / this._H) + 0.25;
      return this._blockTiles(c, z).filter(t => { const dx = ((t.x + 0.5) / n - 0.5) * W - c.ex, dy = (0.5 - (t.y + 0.5) / n) * W - c.ey, dist = Math.hypot(dx, dy) * n / W;
        if (dist < 1) return true; let a = Math.abs(Math.atan2(dx, dy) - br) % (2 * Math.PI); if (a > Math.PI) a = 2 * Math.PI - a; return a < half + Math.asin(Math.min(1, 0.71 / dist)); }); }
    // load, fade in and fade out the extra patches; true while one still fades. this._extra: level -> { mix, up, full, c }
    _stepExtra(dt, ask){ const want = this._extraLevels(), k = 1 - Math.exp(-dt / 0.3); let busy = false;
      for (const z of want) if (!this._extra[z]) this._extra[z] = { mix: 0, up: false, full: false, c: null };
      for (const key in this._extra){ const z = +key, p = this._extra[z], on = want.includes(z);
        if (z === this._mixLvl){ delete this._extra[z]; this._needDraw = true; continue; }   // the main patch draws this level now
        p.c = this._extraC(z);
        if (on){ const list = this._extraTiles(p.c, z); if (ask) this.tiles.want(list);
          const f = this._fillRing(z, list, p.c); p.full = f.solid; if (f.loaded >= f.total * 0.9) p.up = true; }
        else p.full = false;
        const to = on && p.up ? 1 : 0; p.mix += (to - p.mix) * k;
        if (Math.abs(to - p.mix) <= 0.004) p.mix = to; else { busy = true; this._needDraw = true; }
        if (!on && !p.mix) delete this._extra[z]; }
      return busy; }
    // The patches to draw, coarse to fine: { z, ring, c, mix (heights), a (opacity), edge }. The coarsest melts into the overview by
    // height (edge 0). A finer one keeps its own heights and fades as a picture over the coarser one (edge 1); in between while that one arrives.
    _patches(){ const out = [], sh = this._rings && this._rings[this._mixLvl]; if (!this._det || !sh || !this._detailReady()) return out;
      const all = Object.keys(this._extra).map(Number).filter(z => this._extra[z].mix > 0.01).map(z => ({ z, ring: this._rings[z], c: this._extra[z].c, m: this._extra[z].mix, full: this._extra[z].full }));
      if (this._detailMix > 0.01) all.push({ z: sh.z, ring: sh, c: this._detailC(null, sh.z), m: this._detailMix, full: this._det.z === sh.z && !!this._det.solid });
      all.sort((a, b) => a.z - b.z);
      for (const p of all){ const below = out[out.length - 1], e = p.edge = p.z > this._mixLvl ? 1 : below ? below.m : 0;
        p.mix = p.m + (1 - p.m) * e; p.a = 1 + (p.m - 1) * e;
        const n = 1 << p.z, h = Terra.PATCH_R / n, cell = 2 * h / this._dg, snap = (x) => Math.round(x / cell) * cell; p.h = h;
        // in whole mesh cells: a patch that slid along with the camera read other heights each frame, and every ridge crawled
        p.u = snap((p.c.lon + 180) / 360); p.v = snap((1 - Math.asinh(Math.tan(p.c.lat * D2R)) / Math.PI) / 2);
        p.solid = p.full && p.m === 1 && e === 1; out.push(p); }
      return out; }
    // put a level's tiles (a list, the wanted ones first) into its ring; solid: all of them in the patch's solid part, around c, are up
    _fillRing(TZ, list, c){
      const gl = this.gl, N = 5, TS = 256, r = this._ring(TZ);
      gl.bindTexture(gl.TEXTURE_2D, r.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      const t0 = performance.now(); let loaded = 0, total = 0, pending = false, ups = 0;
      for (const { x, y } of list){ total++;
        const ci = (y % N) * N + (x % N), key = TZ + '/' + x + '/' + y;
        if (r.cells[ci] === key){ loaded++; continue; }
        const t = this.tiles.get(TZ, x, y); if (!t) continue;
        if (ups > 0 && performance.now() - t0 > 4){ pending = true; continue; }   // ~4 ms of uploads a frame, then the rest next frame
        try {
          gl.texSubImage2D(gl.TEXTURE_2D, 0, (x % N) * TS, (y % N) * TS, TS, TS, gl.RGBA, gl.UNSIGNED_BYTE, t.px);
          r.cells[ci] = key; r.cellXY[ci * 2] = x; r.cellXY[ci * 2 + 1] = y; loaded++; ups++; this._needDraw = true;
        } catch (e) {} }
      if (pending){ this._needDraw = true; this._wake(); }
      const n = 1 << TZ, h = Terra.PATCH_R * Terra.PATCH_SOLID, u = (c.lon + 180) / 360 * n, v = (1 - Math.asinh(Math.tan(c.lat * D2R)) / Math.PI) / 2 * n;
      const solid = list.every(({ x, y }) => x > u + h || x + 1 < u - h || y > v + h || y + 1 < v - h || r.cells[(y % N) * N + (x % N)] === TZ + '/' + x + '/' + y);
      return { z: TZ, ring: r, loaded, total: total || 1, solid };
    }
    _buildRamp(){ const gl = this.gl; if (!gl) return; const N = 256, data = new Uint8Array(N * 4), [lo, hi] = this.ramp.range, st = this.ramp.stops;
      for (let i = 0; i < N; i++){ const e = lo + (hi - lo) * i / (N - 1); let j = 0; while (j < st.length - 1 && e > st[j + 1][0]) j++;
        const a = st[j], b = st[Math.min(j + 1, st.length - 1)], f = b[0] === a[0] ? 0 : clamp((e - a[0]) / (b[0] - a[0]), 0, 1), ca = hex(a[1]), cb = hex(b[1]);
        data[i * 4] = (ca[0] + (cb[0] - ca[0]) * f) * 255; data[i * 4 + 1] = (ca[1] + (cb[1] - ca[1]) * f) * 255; data[i * 4 + 2] = (ca[2] + (cb[2] - ca[2]) * f) * 255; data[i * 4 + 3] = 255; }
      if (!this.ramp.tex) this.ramp.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.ramp.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); this._needDraw = true; }

    // ---------- gl setup ----------
    _prog(vs, fs){ return this._progEnd(this._progStart(vs, fs)); }
    // start a compile + link without asking for its result: with KHR_parallel_shader_compile the driver builds it in the
    // background, so the question (_progEnd) is only asked once the program is needed
    _progStart(vs, fs){ const gl = this.gl, sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); return x; };
      const p = gl.createProgram(), v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); return { p, v, f }; }
    _progEnd(x){ const gl = this.gl;
      if (!gl.getProgramParameter(x.p, gl.LINK_STATUS)){
        for (const sh of [x.v, x.f]) if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
        throw new Error(gl.getProgramInfoLog(x.p)); }
      return x.p; }
    // 19 Dec (iPhone: GPU setup 1.5 s held the first picture to 3.1 s): the close-up detail program is not needed for the
    // first, whole-range frame. It compiles in the background and is taken into use once ready (never blocking a frame
    // where the driver can tell us it is still building); until then the overview draws without the detail patch.
    _detailReady(quiet){ if (this.pDetail) return true; const gl = this.gl, L = this._looks[this._look], x = L.detP;
      if (this._kpc && !gl.getProgramParameter(x.p, this._kpc.COMPLETION_STATUS_KHR)){ if (!quiet) this._needDraw = true; return false; }   // a frame that wants it asks again next frame; quiet: just a look, no redraw
      this.pDetail = L.pDetail = this._progEnd(x); this.detailBuiltAt = performance.now();
      this.uD = L.uD = this._detailUniforms(L.pDetail);
      return true; }
    _detailUniforms(p){ const u = {}; for (const n of Terra.DETAIL_UNIFORMS) u[n] = this.gl.getUniformLocation(p, n); return u; }
    // The ground has two looks, each with its own two programs: 0 = drawn (light), 1 = snow and stone (dark). A visitor only
    // waits for the one on screen. The other is built at a theme switch, not ahead of time: on an iPhone that background work
    // is the likely cause of 136 and 151 ms pauses while the camera moved (22 Dec). _lookReady keeps the switch from freezing.
    _startLook(k){ const s = (id) => { const x = this._src(id); return k ? x.replace(/^.*\n/, (first) => first + '#define ROCK\n') : x; };
      return this._looks[k] = this._looks[k] || { groundP: this._progStart(s('glsl-terra-ground-vs'), s('glsl-terra-ground-fs')), startDetail: () => this._progStart(s('glsl-terra-detail-vs'), s('glsl-terra-detail-fs')) }; }
    // after a theme switch the last picture stays on screen until the new look's programs are built (true at once where the driver can't say)
    _lookReady(){ const k = this._light === false ? 1 : 0; if (this._look === k || this._badLook === k || !this._kpc || this._blank) return true;   // _blank: a resize has just cleared the picture, so there is nothing to keep
      const L = this._startLook(k), done = (x) => this.gl.isContextLost() || this.gl.getProgramParameter(x.p, this._kpc.COMPLETION_STATUS_KHR); L.detP = L.detP || L.startDetail();
      return !!(done(L.groundP) && (!(this._detailMix > 0.01) || done(L.detP))); }
    _useLook(){ const k = this._light === false ? 1 : 0; if (this._look === k || this._badLook === k) return; const gl = this.gl, L = this._startLook(k), first = this._look < 0;
      // at a theme switch a look that can't be built leaves the old one on the map; at the start it means no Terra (MapLibre takes over)
      try { if (!L.pGround){ const p = this._progEnd(L.groundP); L.uG = {}; for (const n of Terra.GROUND_UNIFORMS) L.uG[n] = gl.getUniformLocation(p, n); L.pGround = p; }
        L.detP = L.detP || L.startDetail();              // see _detailReady
        if (!first && this._detailMix > 0.01 && !L.pDetail) L.pDetail = this._progEnd(L.detP);   // switched close to the ground: the patch must not blink out
      } catch (e) { if (first) throw e; if (!gl.isContextLost()){ this._badLook = k; console.warn('map look', e); } return; }
      this._look = k; this.pGround = L.pGround; this.uG = L.uG; this.pDetail = L.pDetail || null; if (L.pDetail && !L.uD) L.uD = this._detailUniforms(L.pDetail); this.uD = L.uD || {};
      if (!first) setTimeout(() => this._warmDetail(), 400); }   // draw the new close-up shader once at rest, not first in the middle of a dive
    _src(id){ return window.GLSL[id].replace('// #include dither-lib', window.GLSL['glsl-dither-lib']).replace('// #include snowstone-lib', window.GLSL['glsl-snowstone-lib']); }
    _initGL(){
      const gl = this.canvas.getContext('webgl2', { antialias: !/[?&]noaa(&|$)/.test(location.search), depth: true, powerPreference: 'high-performance' });
      this.gl = gl; if (!gl) throw new Error('no webgl2');
      // a restore hands us a brand-new context: every GL object below is created fresh, so drop the
      // stale handles from the dead context (the ramp texture is kept across frames and must be rebuilt).
      this.ramp.tex = null;
      this.pSky = this._prog(this._src('glsl-terra-sky-vs'), this._src('glsl-terra-sky-fs'));
      this._kpc = gl.getExtension('KHR_parallel_shader_compile');
      this._looks = []; this._look = -1; this._badLook = -1; this._useLook();
      this.uS = {}; for (const n of ['uRes', 'uTop', 'uHorizon']) this.uS[n] = gl.getUniformLocation(this.pSky, n);
      // fullscreen triangle for the sky
      this.skyVAO = gl.createVertexArray(); gl.bindVertexArray(this.skyVAO);
      const sb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      // ground grid mesh
      const GW = this._gw = (window.TERRA_MESH && window.TERRA_MESH[0]) || 640, GH = this._gh = (window.TERRA_MESH && window.TERRA_MESH[1]) || 300; this.meshN = GW * GH * 6;
      const verts = new Float32Array((GW + 1) * (GH + 1) * 2); let k = 0;
      // the grid spans a little past the mosaic on every side (aTex in [-BK, 1+BK]) so the map continues as a low
      // "foothill" field into the empty bands above/below the range instead of ending in a hard rectangle (§13 #5 +
      // backdrop). Same vertex count, so no extra triangles. The VS flattens this skirt to a low base; the camera
      // clamp (_clampLL / art) is unchanged, so the skirt is decoration the view never pans into.
      const BK = Terra.BACKDROP;
      // round 5 (owner: still empty bands above and below on a tall phone): the skirt reaches a whole mosaic past each
      // side (lat ~10-50, lon ~42-126, all real ground from the surround mosaic). The grid is not uniform: 64 % of the
      // cells stay on the range itself (more than before), and the coarse skirt cells stretch over the backdrop.
      const F = this._meshF = 0.64, sk = (s) => s < (1 - F) / 2 ? -BK + s / ((1 - F) / 2) * BK : s > (1 + F) / 2 ? 1 + (s - (1 + F) / 2) / ((1 - F) / 2) * BK : (s - (1 - F) / 2) / F;
      for (let j = 0; j <= GH; j++) for (let i = 0; i <= GW; i++){ verts[k++] = sk(i / GW); verts[k++] = sk(j / GH); }
      const idx = new Uint32Array(GW * GH * 6); let m = 0;
      for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++){ const a = j * (GW + 1) + i, b = a + 1, c = a + GW + 1, d = c + 1;
        idx[m++] = a; idx[m++] = c; idx[m++] = b; idx[m++] = b; idx[m++] = c; idx[m++] = d; }
      this.groundVAO = gl.createVertexArray(); gl.bindVertexArray(this.groundVAO);
      const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      // detail patch: a dense camera-centred grid in [-1,1], drawn over the overview for the close-up (M2)
      const DG = this._dg = (window.TERRA_MESH && window.TERRA_MESH[2]) || 224; this.patchN = DG * DG * 6;
      const pv = new Float32Array((DG + 1) * (DG + 1) * 2); let pk = 0;
      for (let j = 0; j <= DG; j++) for (let i = 0; i <= DG; i++){ pv[pk++] = i / DG * 2 - 1; pv[pk++] = j / DG * 2 - 1; }
      const pidx = new Uint32Array(DG * DG * 6); let pm = 0;
      for (let j = 0; j < DG; j++) for (let i = 0; i < DG; i++){ const a = j * (DG + 1) + i, b = a + 1, c = a + DG + 1, d = c + 1;
        pidx[pm++] = a; pidx[pm++] = c; pidx[pm++] = b; pidx[pm++] = b; pidx[pm++] = c; pidx[pm++] = d; }
      this.patchVAO = gl.createVertexArray(); gl.bindVertexArray(this.patchVAO);
      const pvb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pvb); gl.bufferData(gl.ARRAY_BUFFER, pv, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const pib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, pib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, pidx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      gl.enable(gl.DEPTH_TEST);
      this.heightTex = gl.createTexture();
      this._rings = {}; this._det = null; this._extra = {}; this._warmed = false;   // detail rings are rebuilt on context loss
      this._buildRamp();
    }
    _bindContext(){
      this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ready = false; });
      this.canvas.addEventListener('webglcontextrestored', () => { try { this._initGL(); this.surTex = null; this._surP = null; this._sur = null; this._bands = null; this._fullMos = false; this._blend = null; this.hTexF = null; this.sharp = false; this._loadMosaic(); this._emit('restored'); this._needDraw = true; this._wake(); } catch (err) { console.error('Terra restore failed', err); } });
    }
    // Overview mosaic (13 Dec diagnosis): the map opens on a quarter-size copy (22 Dec, _sharpen), then a half-size one (nearest
    // so the Terrarium bytes stay exact), fetched in parallel with its JSON and decoded in the worker, which also
    // builds the CPU height array. The full-size mosaic and the coarse surround (backdrop) follow once the map is up,
    // and the full one goes up to the GPU in bands over several frames, then swaps in. All textures are RGBA8.
    _mosaicPixels(url, blob){ const w = getTerraWorker();
      if (!w) return (async () => unpackHeights(await (blob || await fetchWhole(url)).arrayBuffer()))();
      const id = (this._mid = (this._mid || 0) + 1) + ':' + url;
      return new Promise((res, rej) => { const on = (e) => { const m = e.data; if (!m || m.mosaic !== id) return; w.removeEventListener('message', on);
        if (m.fail) rej(new Error(m.fail)); else res(m); }; w.addEventListener('message', on); w.postMessage({ mosaic: { id, url: new URL(url, location.href).href, blob } }); }); }   // a blob worker can't resolve page-relative URLs
    _texFrom(img, tex, filter){ const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);   // raw Terrarium bytes — never sRGB-convert height data
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, img.w, img.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, img.px);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    // round 11b: the decoded heights as a half-float texture the GPU can filter (the packed Terrarium bytes can't be
    // blended), so the per-pixel shading reads smooth slopes with 4 lookups instead of decoding 16 texels by hand
    _heightFTex(){ const gl = this.gl; if (!gl || !this.heights || gl.isContextLost()) return;
      if (!this.hTexF) this.hTexF = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.hTexF); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, this._hw, this._hh, 0, gl.RED, gl.FLOAT, this.heights);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this._needDraw = true; }
    // without this picture there is no ground, so a failure is tried again (1, 2, 4, 8, then every 15 s, and at once
    // when the phone is back online) until it is there. 'groundwait' tells the page to say so (src/home-map.js)
    // The small picture (GROUND_SOFT) is shown if it is here first; 'sharp' turns true once the real one is on screen. If
    // only the real one fails, the soft ground stays and it is asked for again without a message
    async _loadMosaic(){
      const run = this._mosRun = (this._mosRun || 0) + 1; clearTimeout(this._mosRetry);
      try {
        const early = takeEarlyGround();   // asked for before any of this code arrived (src/early.js); null on a retry
        const metaP = (early ? early.meta : fetchWhole(GROUND_URL + '.json')).then(b => b.text()).then(JSON.parse); metaP.catch(() => {});
        const imgP = this._mosImg = this._mosImg || fetchWhole(GROUND_URL + '.bin').then(b => { this.sharpGotAt = performance.now(); if (this.groundGotAt == null) this.groundGotAt = this.sharpGotAt; return this._mosaicPixels(GROUND_URL + '.bin', b); }); imgP.catch(() => { if (this._mosImg === imgP) this._mosImg = null; });   // kept over a retry unless it was the one that failed
        const softP = this.ready ? null : (early ? early.soft : fetchWhole(GROUND_SOFT)).then(b => { if (this.groundGotAt == null) this.groundGotAt = performance.now(); return this._mosaicPixels(GROUND_SOFT, b); }); if (softP) softP.catch(() => {});
        const meta = await metaP;
        if (!this.ready) this.mos = meta; if (meta.lon && meta.lat){ this.art = [[meta.lon[0], meta.lat[0]], [meta.lon[1], meta.lat[1]]]; this._fitLimits(); }
        const z2 = 1 << meta.z;
        this.mosU0 = meta.x0 / z2; this.mosV0 = meta.y0 / z2; this.mosUspan = (meta.x1 + 1 - meta.x0) / z2; this.mosVspan = (meta.y1 + 1 - meta.y0) / z2;
        const alone = () => run === this._mosRun && !this.gl.isContextLost();
        if (!softP){ const img = await imgP; if (alone()) this._sharpen(img); return; }   // a retry with the soft ground already up
        let small = null; softP.then(m => { small = m; }, () => {});
        const img = await Promise.race([imgP, softP.catch(() => imgP)]).catch(() => softP), soft = img === small; if (!alone()) return;
        if (soft) this.mos = { ...meta, width: img.w, height: img.h }; else this._mosImg = null;
        this._texFrom(img, this.heightTex, this.gl.LINEAR);
        if (!this.heights || img.w >= this._hw){ this.heights = img.heights; this._hw = img.w; this._hh = img.h; this._vhC = null; }
        this._heightFTex();
        this.ready = true; this.groundError = null; if (this.readyAt == null) this.readyAt = performance.now(); this._needDraw = true; this._wake();
        this._emit('ground'); if (!this._loadSent){ this._loadSent = true; this._emit('style.load');   // once, also when the context was lost while waiting
          // the ground can be up before the page's last script has run: 'load' waits for that script, so everything it adds to the map is there
          const loaded = () => this._emit('load');
          if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loaded, { once: true }); else loaded(); }
        this._settleCam(this.t); this._needDraw = true; this._wake();   // now the camera target can sit on the ground
        const sur = () => { if (!this._surP) this._surP = this._loadSurround(); }; imgP.then(sur, sur);   // straight after the sharp picture, so the two don't share the line; retried if it fails
        if (!soft){ this._nowSharp(); return; }
        const fine = await imgP; if (alone()) this._sharpen(fine);
      } catch (e) { if (this.sharp) console.error(e); if (run !== this._mosRun || this.sharp) return;
        this.groundError = String(e && e.message || e); this.groundTries = (this.groundTries || 0) + 1;
        console.warn('Terra: the terrain picture did not load, trying again:', this.groundError); if (!this.ready) this._emit('groundwait');
        const again = () => { clearTimeout(this._mosRetry); removeEventListener('online', again); if (run === this._mosRun) this._loadMosaic(); };
        this._mosRetry = setTimeout(again, Math.min(15000, 500 * 2 ** this.groundTries)); addEventListener('online', again); }
    }
    // the real picture is here while the soft one is on screen: upload it in bands (_stepBands), then blend the heights over
    _sharpen(img){ this._mosImg = null;
      this._bands = { tex: this._bandTex(img), px: img.px, w: img.w, h: img.h, row: 0, heights: img.heights, blend: true }; this._wake(); }
    _nowSharp(){ this.sharp = true; this.groundError = null; if (this.sharpAt == null) this.sharpAt = performance.now();
      // full-size mosaic only on bigger screens, and only once the map has been still for 3 s: on the phone the
      // half picture plus the streamed detail tiles look the same, and the 5.8 MB decode + band uploads were the
      // likeliest cause of the 3.1 s freeze in round 4 ("Ride along the range")
      const phone = (navigator.maxTouchPoints || 0) > 0 && Math.min(screen.width, screen.height) < 900;
      if (!phone && !/[?&]nofullmos/.test(location.search)) this._idleUpgrade(); }
    async _loadSurround(){ try {
        const [meta, img] = await Promise.all([fetch('assets/terrain/surround-z4.json').then(r => r.json()), this._mosaicPixels('assets/terrain/surround-z4.bin')]);
        if (!this.gl || this.gl.isContextLost()) return; const z2 = 1 << meta.z;
        this.surTex = this.surTex || this.gl.createTexture(); this._texFrom(img, this.surTex, this.gl.LINEAR);
        this._sur = [meta.x0 / z2, meta.y0 / z2, (meta.x1 + 1 - meta.x0) / z2, (meta.y1 + 1 - meta.y0) / z2];
        this._needDraw = true; this._wake(); } catch (e) { this._surP = null; this._surTry = (this._surTry || 0) + 1; if (this._surTry < 4) setTimeout(() => { if (!this._surP) this._surP = this._loadSurround(); }, 1500 * this._surTry); } }   // round 7: retry (a slow first open left the bands empty)
    // the full-size mosaic: decoded in the worker, then uploaded into a new texture in 128-row bands (about 1.4 MB
    // each) on frames when no flight is running, and swapped in when complete — never one big upload in one frame
    // run: a job from before a lost WebGL context must not touch the new one's pictures
    _idleUpgrade(run = this._mosRun){ if (!this.gl || run !== this._mosRun || !this.sharp || this._fullMos || this._bands) return;
      const still = performance.now() - (this._lastMove || 0) > 3000 && !this.anim;
      if (still) this._upgradeMosaic(); else setTimeout(() => this._idleUpgrade(run), 1000); }
    async _upgradeMosaic(){ const run = this._mosRun; try {
        const img = await this._mosaicPixels('assets/terrain/overview-z7.bin');
        if (!this.gl || this.gl.isContextLost() || run !== this._mosRun || !this.sharp || this._bands) return;
        this._bands = { tex: this._bandTex(img), px: img.px, w: img.w, h: img.h, row: 0, heights: img.heights }; this._wake(); } catch (e) {} }
    _bandTex(img){ const gl = this.gl, tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, img.w, img.h);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex; }
    _stepBands(){ const b = this._bands, gl = this.gl; if (!b || (this.anim && !(b.blend && this.anim.dur > 10000))) return;   // not during a flight; the opening's 75 s glide is slow enough, and must not stay soft
      // the dive and the window's flight (src/descent.js) move the camera themselves, with no anim: wait for 24 frames without a move (frames, not ms: a slow frame is not a rest)
      const fly = this._flight; if (fly || (b.blend && this.s.zoom > 7.5)){ const at = fly ? fly.u : this._lastMove; b.still = b.at === at ? (b.still || 0) + 1 : 0; b.at = at; if (b.still < 24) return; }
      const ROWS = 128, t0 = performance.now();
      gl.bindTexture(gl.TEXTURE_2D, b.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      while (b.row < b.h && (b.row === 0 || performance.now() - t0 < 3)){ const n = Math.min(ROWS, b.h - b.row);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, b.row, b.w, n, gl.RGBA, gl.UNSIGNED_BYTE, b.px.subarray(b.row * b.w * 4, (b.row + n) * b.w * 4)); b.row += n; break; }
      if (b.row >= b.h){ if (b.blend) this._blend = { tex: this.heightTex, k: 0 }; else gl.deleteTexture(this.heightTex); this.heightTex = b.tex; this.mos = { ...this.mos, width: b.w, height: b.h };
        if (b.heights){ this.heights = b.heights; this._hw = b.w; this._hh = b.h; this._vhC = null; this._heightFTex();
          this._settleCam(this.t); this._settleCam(this.s); }   // finer ground can rise above a low eye: lift it at once, not a frame later
        this._bands = null; if (!b.blend) this._fullMos = true; this._needDraw = true; } }
    // ---------- geometry helpers ----------
    // round 13 (owner: "the mountain icons move too much when I zoom"): icons and peak dots stood at the true height
    // (heightAt), but the overview mesh has ~7 km cells and sits up to ~1 km lower on a summit, so a tilted icon floated
    // above the drawn ground and slid against it as the camera moved. They now stand on the surface the GPU draws:
    // the overview mesh (same vertices and triangles), or the detail patch where it is shown.
    _meshH(lon, lat){ if (!this.heights || !this.mos) return 0; const m = this.mos, z2 = 1 << m.z, F = this._meshF || 0.64, GW = this._gw, GH = this._gh;
      const su = (m.x1 + 1 - m.x0) / z2, sv = (m.y1 + 1 - m.y0) / z2, wu = (lon + 180) / 360, wv = (1 - Math.asinh(Math.tan(lat * D2R)) / Math.PI) / 2;
      const u = (wu - m.x0 / z2) / su, v = (wv - m.y0 / z2) / sv;
      if (!GW || u < 0 || u > 1 || v < 0 || v > 1) return this.heightAt(lon, lat);
      if (!this._vhC || this._vhC.length !== (GW + 1) * (GH + 1)) this._vhC = new Float32Array((GW + 1) * (GH + 1)).fill(NaN);   // vertex heights, filled as asked
      const C = this._vhC, vh = (i, j) => { const k = j * (GW + 1) + i; let h = C[k]; if (h === h) return h;
        const uu = (i / GW - (1 - F) / 2) / F, vv = (j / GH - (1 - F) / 2) / F, ww = m.y0 / z2 + vv * sv;
        return (C[k] = this.heightAt((m.x0 / z2 + uu * su) * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * ww))) / D2R)); };
      const fi = ((1 - F) / 2 + u * F) * GW, fj = ((1 - F) / 2 + v * F) * GH, i = Math.floor(fi), j = Math.floor(fj), x = fi - i, y = fj - j;
      const a = vh(i, j), b = vh(i + 1, j), c = vh(i, j + 1), d = vh(i + 1, j + 1);   // the mesh's two triangles per cell: (a,c,b) and (b,c,d)
      return x + y <= 1 ? a + x * (b - a) + y * (c - a) : d + (1 - x) * (c - d) + (1 - y) * (b - d); }
    // the height of the ground as drawn this frame: detail patch (core: always on top; rim: the higher surface wins) or mesh
    // the patches of the frame on screen (its camera is _mat), so a frame's many labels don't each build the list
    _shown(){ if (!this._mat) return this._patches(); if (!this._shownP || this._shownP.mat !== this._mat) this._shownP = { mat: this._mat, list: this._patches() }; return this._shownP.list; }
    drawnHeightAt(lon, lat){ const ov = this._meshH(lon, lat), P = this._shown(); if (!P.length) return ov;
      const wu = (lon + 180) / 360, wv = (1 - Math.asinh(Math.tan(lat * D2R)) / Math.PI) / 2;
      for (let i = P.length - 1; i >= 0; i--){ const p = P[i], am = Math.max(Math.abs(wu - p.u), Math.abs(wv - p.v)) / p.h; if (am >= 1) continue;
        const rim = (t => t * t * (3 - 2 * t))(clamp((1 - am) / 0.28, 0, 1)), h = this._tileH(p.ring, lon, lat);
        if (p.edge > 0 && (h == null || p.a * (1 + (rim - 1) * p.edge) < 0.5)) continue;   // more of the coarser one shows
        const base = this.heightAt(lon, lat), pH = h == null ? base : base + (h - base) * p.mix * (rim + (1 - rim) * p.edge);
        return p.edge > 0 || am < Terra.PATCH_CORE ? pH : Math.max(pH, ov); }
      return ov; }
    // the height in a ring's own tile there, or null when that tile is not up
    _tileH(ring, lon, lat){ const n = 1 << ring.z, tx = (lon + 180) / 360 * n, ty = (1 - Math.asinh(Math.tan(lat * D2R)) / Math.PI) / 2 * n, x = Math.floor(tx), y = Math.floor(ty), ci = (y % 5) * 5 + (x % 5);
      const t = ring.cellXY[ci * 2] === x && ring.cellXY[ci * 2 + 1] === y ? this.tiles.mem.get(TKEY(ring.z, x, y)) : null; if (!t || !t.px) return null;
      const P = t.px, f = (q) => Math.min(254.999, Math.max(0, q * 256 - 0.5)), fx = f(tx - x), fy = f(ty - y), x0 = Math.floor(fx), y0 = Math.floor(fy), kx = fx - x0, ky = fy - y0;
      const hp = (xx, yy) => { const o = (yy * 256 + xx) * 4; return P[o] * 256 + P[o + 1] + P[o + 2] / 256 - 32768; };
      return (hp(x0, y0) * (1 - kx) + hp(x0 + 1, y0) * kx) * (1 - ky) + (hp(x0, y0 + 1) * (1 - kx) + hp(x0 + 1, y0 + 1) * kx) * ky; }
    heightAt(lon, lat){ if (!this.heights) return 0; const m = this.mos, z2 = 1 << m.z, HW = this._hw, HH = this._hh;
      const wu = (lon + 180) / 360, wv = (1 - Math.asinh(Math.tan(lat * D2R)) / Math.PI) / 2;
      const u = (wu - m.x0 / z2) / ((m.x1 + 1 - m.x0) / z2), v = (wv - m.y0 / z2) / ((m.y1 + 1 - m.y0) / z2);
      if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
      const fx = u * (HW - 1), fy = v * (HH - 1), x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const x1 = Math.min(x0 + 1, HW - 1), y1 = Math.min(y0 + 1, HH - 1), H = this.heights, w = HW;
      const a = H[y0 * w + x0], b = H[y0 * w + x1], c = H[y1 * w + x0], d = H[y1 * w + x1];
      return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty; }
    _secAt(lat){ return 1 / Math.cos(clamp(lat, -85, 85) * D2R); }
    _camDist(zoom, lat){ const mmp = 2 * Math.PI * R / (TILE * Math.pow(2, zoom)); return 0.5 * this._H * mmp / Math.tan(FOVY / 2); }
    // M2 free camera to ground: the eye position and its height above the ground directly under the eye (approx real
    // metres). Used for the soft floor (never underground; ease up over rising ground) and the auto-tilt to the horizon.
    _eyeInfo(s){ s = s || this.s; const lat = s.lat, d = this._camDist(s.zoom, lat), pr = s.pitch * D2R, br = s.bearing * D2R;
      const tgtZ = this.heightAt(s.lon, s.lat) * this._secAt(lat) * this.exag;
      const ex = mercX(s.lon) - Math.sin(br) * d * Math.sin(pr), ey = mercY(s.lat) - Math.cos(br) * d * Math.sin(pr), ez = tgtZ + d * Math.cos(pr);
      const elon = lonOf(ex), elat = latOf(ey), gUnder = this.heightAt(elon, elat) * this._secAt(elat) * this.exag;
      return { d, elon, elat, agl: (ez - gUnder) / this._secAt(lat) }; }
    // src/descent.js hands over a flight: it steps itself each frame, bends the camera (from this state's own) and draws
    // its pictures over the finished frame. Pins, labels and the canvas overlay wait until it lands.
    setFlight(f){ if (this._flight === f) return; this._flight = f; this._mat = null; this._needDraw = true; this._wake(); }
    _matrices(){ const m = this._ownMatrices(); return this._flight ? this._flight.camera(m) : m; }
    _ownMatrices(){
      const s = this.s, lat = s.lat, origin = [mercX(s.lon), mercY(s.lat)];
      const tgtZ = this.heightAt(s.lon, s.lat) * this._secAt(lat) * this.exag;
      const d = this._camDist(s.zoom, lat), pr = s.pitch * D2R, br = s.bearing * D2R;
      const cam = [-Math.sin(br) * d * Math.sin(pr), -Math.cos(br) * d * Math.sin(pr), tgtZ + d * Math.cos(pr)];
      // camera up = the view's 'forward' tipped up; [0,0,1] was parallel to the view at pitch 0 and the map went blank
      // when two fingers flattened it fully (round 10)
      const view = M.look(cam, [0, 0, tgtZ], [Math.sin(br) * Math.cos(pr), Math.cos(br) * Math.cos(pr), Math.sin(pr)]);
      // never past the ground right below a low eye
      const near = Math.max(50, Math.min(d * 0.02, s.zoom > 9 ? this._eyeInfo(s).agl : Infinity)), far = d * 3 + 3.0e6;
      const proj = M.persp(FOVY, this._W / this._H, near, far);
      return { view, proj, vp: M.mul(proj, view), origin, d, tgtZ };
    }
    project(ll){ const lon = Array.isArray(ll) ? ll[0] : ll.lng, lat = Array.isArray(ll) ? ll[1] : ll.lat;
      const mt = this._mat || (this._mat = this._matrices());
      const h = this.drawnHeightAt(lon, lat) * this._secAt(lat) * this.exag;   // round 13: stand on the drawn ground
      const p = [mercX(lon) - mt.origin[0], mercY(lat) - mt.origin[1], h];
      const c = M.xform(mt.vp, p); if (c[3] <= 0) return { x: -1e5, y: -1e5 };
      return { x: (c[0] / c[3] * 0.5 + 0.5) * this._W, y: (1 - (c[1] / c[3] * 0.5 + 0.5)) * this._H }; }
    unproject(px, py){ const mt = this._matrices(), inv = M.inv(mt.vp);
      const ndc = (z) => { const p = M.xform(inv, [px / this._W * 2 - 1, (1 - py / this._H) * 2 - 1, z]); return [p[0] / p[3], p[1] / p[3], p[2] / p[3]]; };
      const a = ndc(-1), b = ndc(1), dir = sub(b, a); const tz = mt.tgtZ;
      if (Math.abs(dir[2]) < 1e-6) return [this.s.lon, this.s.lat];
      const tt = (tz - a[2]) / dir[2], wx = a[0] + dir[0] * tt + mt.origin[0], wy = a[1] + dir[1] * tt + mt.origin[1];
      return [lonOf(wx), latOf(wy)]; }

    // ---------- camera control ----------
    _clampCam(){ this.t.zoom = clamp(this.t.zoom, this.minZoom, this.maxZoom); this._clampLL(this.t, this.t.zoom); this.t.pitch = clamp(this.t.pitch, 0, Terra.pitchCap(this.t.zoom));
      this._settleCam(this.t); }
    // M2 free camera to ground (§13.2): auto-tilt the view toward the horizon as the eye nears the ground (fully
    // level by ~300 m), then a soft floor lifts the eye above the terrain. Reducing zoom alone is non-monotonic at
    // high pitch (the eye swings out over higher ground), so the floor also eases pitch down — toward top-down the
    // eye sits straight above the target and is always above ground, a guaranteed escape — then stops at the surface.
    _settleCam(st){ if (!this.heights) return;
      const agl0 = this._eyeInfo(st).agl, floorP = clamp((1500 - agl0) / 1200, 0, 1) * 85;
      // tilting lowers the eye. One that already looks near level and stands clear is not tilted into the ground: the lift
      // below would raise it again every frame, and a settled camera has to stay settled
      if (st.pitch < floorP){ const p = st.pitch; st.pitch = floorP; if (agl0 >= 2 && p > floorP - 15 && this._eyeInfo(st).agl < 2) st.pitch = p; }
      const tilt = Math.min(floorP, st.pitch);
      for (let k = 0; k < 40; k++){ if (this._eyeInfo(st).agl >= 2) break;
        if (st.zoom > this.minZoom) st.zoom = Math.max(this.minZoom, st.zoom - 0.12);
        if (st.pitch > 0) st.pitch = Math.max(0, st.pitch - 1.5); }
      if (st === this.s) this._tilt = Math.min(tilt, st.pitch); }   // the tilt the ground asks for: the pitch spring aims there, not below it, or the two would pull for ever
    // Keep the screen inside the bundled picture: the farthest zoom-out is the one where the whole range just fills the
    // screen (so its hard edge never floats in view), and the centre stops where an edge would reach the screen's border.
    _fitLimits(){ const W = this._W, H = this._H; if (!(W > 0 && H > 0)) return; const a = this.art;
      const mw = mercX(a[1][0]) - mercX(a[0][0]), mh = mercY(a[1][1]) - mercY(a[0][1]);
      const fitH = H * (1 + Terra.NORTH) / 2 / mh, need = (H > W ? W / mw * 1.6 : Math.max(W / mw, fitH)) * 2 * Math.PI * R / TILE;   // a tall phone fits the range's length (a little closer), not its height, and sees the whole route
      this.minZoom = Math.min(this.maxZoom, Math.log2(need));
      for (const o of [this.s, this.t]){ o.zoom = Math.max(o.zoom, this.minZoom); this._clampLL(o, o.zoom); } this._needDraw = true; }
    _clampLL(o, zoom){ const a = this.art, W = this._W, H = this._H; if (!(W > 0 && H > 0)){ const b = this.bounds; o.lon = clamp(o.lon, b[0][0], b[1][0]); o.lat = clamp(o.lat, b[0][1], b[1][1]); return o; }
      const mpp = 2 * Math.PI * R / (TILE * Math.pow(2, zoom)), hx = W / 2 * mpp, hy = H / 2 * mpp;
      const x0 = mercX(a[0][0]) + hx, x1 = mercX(a[1][0]) - hx, y0 = mercY(a[0][1]) + hy, y1 = mercY(a[1][1]) - hy * Terra.NORTH;
      const x = mercX(o.lon), y = mercY(o.lat);
      o.lon = lonOf(x0 <= x1 ? clamp(x, x0, x1) : (x0 + x1) / 2); o.lat = latOf(y0 <= y1 ? clamp(y, y0, y1) : (y0 + y1) / 2); return o; }
    _norm(cam){ const o = {}; if (cam.center != null){ const c = cam.center; o.lon = Array.isArray(c) ? c[0] : c.lng; o.lat = Array.isArray(c) ? c[1] : c.lat; }
      if (cam.zoom != null) o.zoom = cam.zoom; if (cam.pitch != null) o.pitch = cam.pitch; if (cam.bearing != null) o.bearing = cam.bearing; return o; }
    _applyOffset(to, offset){ if (!offset) return to; const mmp = 2 * Math.PI * R / (TILE * Math.pow(2, to.zoom != null ? to.zoom : this.s.zoom));
      const br = (to.bearing != null ? to.bearing : this.s.bearing) * D2R, dx = offset[0] * mmp, dy = offset[1] * mmp;
      const ex = -(dx * Math.cos(br) + dy * Math.sin(br)), ny = (dx * Math.sin(br) - dy * Math.cos(br));
      const lat = to.lat != null ? to.lat : this.s.lat, lon = to.lon != null ? to.lon : this.s.lon;
      to.lon = lonOf(mercX(lon) - ex); to.lat = latOf(mercY(lat) - ny); return to; }
    jumpTo(cam){ this.stop(); const to = this._applyOffset(this._norm(cam), cam.offset); Object.assign(this.s, to); Object.assign(this.t, this.s); this._clampCam(); Object.assign(this.s, { lon: this.t.lon, lat: this.t.lat, zoom: this.t.zoom, pitch: this.t.pitch });
      this._needDraw = true; this._wake(); this._emit('move'); this._emit('moveend'); this._emit('idle'); return this; }
    easeTo(cam){ return this._fly(cam, cam.duration != null ? cam.duration : 500, cam.easing || glideIO); }
    flyTo(cam){ return this._fly(cam, cam.duration != null ? cam.duration : 1200, cam.easing || glideIO); }
    _fly(cam, dur, easing){ this.coasting = false; const to = this._applyOffset(this._norm(cam), cam.offset);
      const from = { ...this.s }; const end = { ...this.s, ...to };
      end.zoom = clamp(end.zoom, this.minZoom, this.maxZoom); this._clampLL(end, end.zoom); end.pitch = clamp(end.pitch, 0, 85);
      let db = ((end.bearing - from.bearing + 540) % 360) - 180;
      if (!dur){ Object.assign(this.s, end); Object.assign(this.t, end); this._settleCam(this.t); Object.assign(this.s, this.t); this._needDraw = true; this._wake(); this._emit('move'); this._emit('moveend'); this._emit('idle'); return this; }
      this.anim = { from, end, db, t0: performance.now(), dur, easing }; this._prefetch(end); this._wake(); return this; }
    stop(){ this.anim = null; this.coasting = false; Object.assign(this.t, this.s); return this; }
    isEasing(){ return !!this.anim || this.coasting; }
    // place the camera at a given eye (lon,lat,alt) + orientation; returns camera options easeTo understands.
    calculateCameraOptionsFromCameraLngLatAltRotation(lngLat, alt, bearingDeg, pitchDeg, roll){
      const lon = Array.isArray(lngLat) ? lngLat[0] : lngLat.lng, lat = Array.isArray(lngLat) ? lngLat[1] : lngLat.lat;
      const pitch = clamp(pitchDeg, 0, 85), br = bearingDeg;
      // march the eye ray onto the terrain to find the ground point the camera looks at
      const pr = pitch * D2R, brR = br * D2R, fwd = [Math.sin(brR), Math.cos(brR)];
      let dist = 2000, hit = [lon, lat];
      const groundAtCam = this.heightAt(lon, lat);
      for (let step = 0; step < 400; step++){ const g = (step + 1) * 900; const dh = g * Math.cos(pr), down = g * Math.sin(pr);
        const e = mercX(lon) + fwd[0] * dh, n = mercY(lat) + fwd[1] * dh, plon = lonOf(e), plat = latOf(n);
        const camH = alt - down, terr = this.heightAt(plon, plat);
        if (camH <= terr || g > 4.0e5){ hit = [plon, plat]; dist = g; break; }
      }
      const above = Math.max(30, alt - this.heightAt(hit[0], hit[1]));
      const d = above / Math.max(0.05, Math.cos(pr));
      const mmp = 2 * d * Math.tan(FOVY / 2) / this._H, zoom = Math.log2(2 * Math.PI * R / (TILE * mmp));
      return { center: hit, zoom: clamp(zoom, this.minZoom, this.maxZoom), pitch, bearing: br };
    }

    // ---------- getters the app uses ----------
    getCenter(){ return { lng: this.s.lon, lat: this.s.lat }; }
    getZoom(){ return this.s.zoom; } getPitch(){ return this.s.pitch; } getBearing(){ return this.s.bearing; }
    // back to the map's opening view of the whole range, north up (the round "back to the whole range" button, round 10)
    overview(dur){ const o = this._openCam || {}; return this.flyTo({ center: o.center || [83.2, 30.4], zoom: Math.max(this.minZoom, o.zoom != null ? o.zoom : 4.7), pitch: o.pitch != null ? o.pitch : 20, bearing: 0, duration: dur != null ? dur : 1400 }); }
    getMinZoom(){ return this.minZoom; } getMaxZoom(){ return this.maxZoom; }
    getVerticalFieldOfView(){ return FOVY / D2R; }
    isStyleLoaded(){ return true; } areTilesLoaded(){ return this.ready; }

    // ---------- events ----------
    on(type, cb){ (this.ev[type] || (this.ev[type] = [])).push(cb); return this; }
    once(type, cb){ const w = (...a) => { this.off(type, w); cb(...a); }; return this.on(type, w); }
    off(type, cb){ if (this.ev[type]) this.ev[type] = this.ev[type].filter(f => f !== cb); return this; }
    _emit(type, e){ if (type === 'move') this._lastMove = performance.now(); (this.ev[type] || []).slice().forEach(cb => { try { cb(e || { type, target: this }); } catch (err) { console.error(err); } }); }

    // ---------- style verbs (theme, overlays) ----------
    setPaintProperty(id, prop, val){
      if (id === 'bg' && prop === 'background-color') { this._bg = val; this._needDraw = true; return this; }
      if (id === 'relief' && prop === 'color-relief-color') { this._setRamp(val); return this; }
      if (id === 'shade') { this._setHill({ [prop]: val }); return this; }
      const L = this._layers.find(l => l.id === id); if (L) { L.paint = { ...L.paint, [prop]: val }; this._needDraw = true; } return this;
    }
    setLayoutProperty(id, prop, val){ const L = this._layers.find(l => l.id === id); if (L) { L.layout = { ...L.layout, [prop]: val }; this._needDraw = true; } return this; }
    setSky(sky){ if (!sky) return this; if (sky['sky-color']) this.sky.top = hex(sky['sky-color']); if (sky['horizon-color']) this.sky.horizon = hex(sky['horizon-color']);
      if (sky['fog-color']) this._fog = hex(sky['fog-color']); this._needDraw = true; return this; }
    // §13.7: drive the light-theme sky/sun/mist by the local hour; a fixed Summit Noir night in dark. applyMapTheme
    // calls this for Terra after it has set the base theme, so the hour palette overrides the static light sky.
    setDayNight(isLight){ this._light = isLight; clearInterval(this._todTimer); this._todTimer = null;
      // the light theme's hour palette moves the sun and tints the detail mist (_applyTod); dark keeps the fixed sun and
      // the horizon mist, or a switch to dark (even mid-flight) kept the light theme's sun and mist (M5 theme-switch test)
      if (!isLight){ this.hill.sun = Terra.MOON.dir; this._mistCol = null; }
      const gt = GL_THEMES[isLight ? 'light' : 'dark']; this._pano = { near: hex(gt.near), far: hex(gt.far), lit: hex(gt.near), litK: 0, blend: isLight ? 1 : 0, boost: 0 };   // dark is snow and stone at every height
      // round 12 (owner: near hills dark and blobby): the light close-up look, picked from renders; &close=ink|paper|dawn to compare
      if (isLight){ const L = Terra.closeLook(), d = GL_THEMES.dawn;
        if (L === 'paper') Object.assign(this._pano, { blend: 0, boost: 1.5 });
        else if (L === 'dawn') this._pano = { near: hex(d.near), far: hex(d.far), lit: hex(d.lit), litK: 0.35, blend: 1, boost: 1.5 }; }   // §13.4 reuse the panorama's ink-wash / Summit-Noir range tones
      if (isLight){ this._applyTod(); this._todTimer = setInterval(() => this._applyTod(), 60000); }   // step the sky forward through the day
      return this; }
    _todPalette(h){ h = ((h % 24) + 24) % 24; let i = 0; for (; i < TOD.length; i++){ const a = TOD[i], b = TOD[(i + 1) % TOD.length];
      let hc = h; if (b.c < a.c && (h < a.c)) hc = h + 24; const end = b.c < a.c ? b.c + 24 : b.c;
      if (hc >= a.c && hc <= end){ const f = (1 - Math.cos(Math.PI * (hc - a.c) / (end - a.c))) / 2, L = (x, y) => x + (y - x) * f, C = (p, q) => { const u = hex(p), v = hex(q); return [L(u[0], v[0]), L(u[1], v[1]), L(u[2], v[2])]; };
        return { top: C(a.top, b.top), low: C(a.low, b.low), lit: C(a.lit, b.lit), shade: C(a.shade, b.shade), mist: C(a.mist, b.mist), sun: norm([L(a.sun[0], b.sun[0]), L(a.sun[1], b.sun[1]), L(a.sun[2], b.sun[2])]) }; } }
      const p = TOD[0]; return { top: hex(p.top), low: hex(p.low), lit: hex(p.lit), shade: hex(p.shade), mist: hex(p.mist), sun: norm(p.sun) }; }
    _applyTod(){ if (!this._light) return; const d = new Date(), p = this._todPalette(d.getHours() + d.getMinutes() / 60);
      this.sky.top = p.top; this.sky.horizon = p.low; this.hill.lit = p.lit; this.hill.shade = p.shade; this.hill.sun = p.sun; this._mistCol = p.mist;
      this._needDraw = true; this._wake(); }
    // Ink settling: the contour lines round a place darken outwards, then dry. It costs two uniforms on the ground that is
    // drawn anyway; the map redraws until it is dry (Terra.INK_S), then sleeps again.
    // px = the ink's reach on screen (left out: about 145 km). A new place makes the earlier ones dry quickly, so at most
    // four are wet at once.
    inkAt(ll, { px = 0 } = {}){ const now = performance.now(), share = 1 / (TILE * Math.pow(2, this.s.zoom));
      for (const k of this._inks) if (!k.dry) k.dry = now;
      while (this._inks.length > 3) this._inks.shift();
      this._inks.push({ ll, u: mercX(ll[0]) / (2 * Math.PI * R) + 0.5, v: 0.5 - mercY(ll[1]) / (2 * Math.PI * R), r: px ? Math.min(Terra.INK_R, px * share) : Terra.INK_R, t0: now, dry: 0 });
      this._needDraw = true; this._wake(); return this; }
    inkOff(){ if (this._inks.length){ this._inks = []; this._needDraw = true; this._wake(); } }
    // each wet place now: { spread, wet }; the dry ones are dropped
    _inkNow(){ const now = performance.now();
      this._inks = this._inks.filter((k) => now - k.t0 < Terra.INK_S * 1000 && !(k.dry && now - k.dry > Terra.INK_OFF_S * 1000));
      return this._inks.map((k) => { const a = Terra.inkLevel((now - k.t0) / 1000); return { spread: a.spread, wet: k.dry ? a.wet * (1 - Terra.ease01((now - k.dry) / 1000 / Terra.INK_OFF_S)) : a.wet }; }); }
    setGrade(k){ this.grade = k; this._needDraw = true; return this; }
    // §13 / owner rule: during Dive in, fade the streamed detail patch + its mist out so the pull is one clean swoop
    // over the finished overview — no detail "popping" from rough to sharp, no "loading" mist. GLPano brings the close detail.
    // Dive in hook (PR 35): fetch the landing block at the tap, upload it into that level's ring a few tiles a frame,
    // and resolve once it is up (or after 6 s), so the swoop starts with its detail already on the GPU
    prepareDive(end){ const c = end && end.center; if (!c || !this._streamDetail || !this.ready) return Promise.resolve();
      const s = { lon: Array.isArray(c) ? c[0] : c.lng, lat: Array.isArray(c) ? c[1] : c.lat, zoom: end.zoom, pitch: end.pitch || 0, bearing: end.bearing || 0 };
      const L = clamp(Math.round(s.zoom), 8, this._demMaxzoom || 12), list = this._detailTiles(s, L), N = 5, TS = 256;
      this.tiles.want(list); const r = this._ring(L), t0 = performance.now();
      return new Promise((resolve) => { const step = () => { const gl = this.gl; if (!gl || gl.isContextLost()) return resolve();
          const f0 = performance.now(); let left = 0;
          gl.bindTexture(gl.TEXTURE_2D, r.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
          gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
          for (const q of list){ const ci = (q.y % N) * N + (q.x % N), key = L + '/' + q.x + '/' + q.y; if (r.cells[ci] === key) continue;
            const t = this.tiles.get(L, q.x, q.y); if (!t){ if (!this.tiles.failed.has(TKEY(L, q.x, q.y))) left++; continue; }
            if (performance.now() - f0 > 4){ left++; continue; }
            try { gl.texSubImage2D(gl.TEXTURE_2D, 0, (q.x % N) * TS, (q.y % N) * TS, TS, TS, gl.RGBA, gl.UNSIGNED_BYTE, t.px);
              r.cells[ci] = key; r.cellXY[ci * 2] = q.x; r.cellXY[ci * 2 + 1] = q.y; } catch (e) {} }
          if (!left || performance.now() - t0 > 6000) return resolve(); requestAnimationFrame(step); };
        requestAnimationFrame(step); }); }
    // Dive in moves the camera itself, a jump a frame: nothing extra is loaded or drawn for the
    // ground it only passes over. Back on the map suppressDetail(false) ends it
    onePatch(on){ this._onePatch = !!on; this._needDraw = true; this._wake(); return this; }
    suppressDetail(on){ this._diveMode = !!on; if (!on) this._onePatch = false; this._needDraw = true; this._wake(); return this; }
    setTerrain(){ return this; } setFog(){ return this; }
    addSource(id, def){ this._sources[id] = { data: def.data, type: def.type }; this._needDraw = true;
      if (id === 'lp-topo' && def.data && def.data.features){ let a = 1, b = 1, c = 0, d = 0;   // the overlay contours' box, in web-mercator 0..1
        for (const f of def.data.features) for (const p of (f.geometry && f.geometry.coordinates) || []){ const u = (p[0] + 180) / 360, v = (1 - Math.asinh(Math.tan(p[1] * D2R)) / Math.PI) / 2;
          if (u < a) a = u; if (u > c) c = u; if (v < b) b = v; if (v > d) d = v; }
        if (c > a) this._topoBox = [a, b, c, d]; }
      return this; }
    getSource(id){ const self = this, s = this._sources[id]; return s ? { setData(d){ s.data = d; self._needDraw = true; } } : undefined; }
    addLayer(def, before){ const L = { id: def.id, type: def.type, source: def.source, filter: def.filter, layout: def.layout || {}, paint: def.paint || {}, minzoom: def.minzoom };
      const bi = before ? this._layers.findIndex(l => l.id === before) : -1; if (bi >= 0) this._layers.splice(bi, 0, L); else this._layers.push(L); this._needDraw = true; return this; }
    getLayer(id){ return this._layers.find(l => l.id === id) || (this._raster && this._raster.has(id) ? { id } : undefined); }
    removeLayer(id){ this._layers = this._layers.filter(l => l.id !== id); return this; }
    addImage(id, img){ const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.data.buffer || img.data), img.width, img.height), 0, 0); this._images[id] = c; return this; }
    updateImage(id, img){ return this.addImage(id, img); } hasImage(id){ return !!this._images[id]; }
    addControl(){ return this; } removeControl(){ return this; }
    setPixelRatio(){ return this; }
    remove(){ cancelAnimationFrame(this._raf); this._mosRun = -1; clearTimeout(this._mosRetry); clearInterval(this._todTimer); this._ro.disconnect(); this.canvas.remove(); this.overlay.remove(); this._markerLayer.remove(); }
    _place(mk){ const p = this.project(mk.ll); const off = mk.anchor === 'bottom' ? 'translate(-50%,-100%)' : 'translate(-50%,-50%)';
      if (p.x < -1e4) { mk.wrap.style.visibility = 'hidden'; } else { mk.wrap.style.visibility = 'visible'; mk.wrap.style.transform = `translate(${p.x}px,${p.y}px) ${off}`; } }

    // ---------- loop ----------
    // asking for a redraw also wakes the sleeping loop: a still map that only noted the wish kept showing the old picture
    // after a theme or layer change, until the next touch (tests/terra-still-redraw.test.js)
    get _needDraw(){ return this._ask; }
    set _needDraw(v){ this._ask = v; if (v && this.ready) this._wake(); }
    _wake(){ if (!this._running) { this._running = true; this._last = performance.now(); this._raf = requestAnimationFrame(this._frame.bind(this)); } }
    _resize(){ const dpr = Math.min(2, window.devicePixelRatio || 1), W = this.container.clientWidth, H = this.container.clientHeight;
      this._W = W; this._H = H; this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr); this._blank = true;
      this.overlay.width = Math.round(W * dpr); this.overlay.height = Math.round(H * dpr); this._dpr = dpr;
      if (W > 0 && H > 0){ this._fitLimits(); this._needDraw = true; this._wake(); } }   // a size change (e.g. the map revealed after the cabin) must redraw even if the loop had gone to sleep
    _frame(now){ const dt = Math.min(0.05, (now - this._last) / 1000); this._last = now; let moving = false;
      if (this.anim){ const a = this.anim, u = a.dur ? clamp((now - a.t0) / a.dur, 0, 1) : 1, e = a.easing(u);
        this.s.lon = a.from.lon + (a.end.lon - a.from.lon) * e; this.s.lat = a.from.lat + (a.end.lat - a.from.lat) * e;
        this.s.zoom = a.from.zoom + (a.end.zoom - a.from.zoom) * e; this.s.pitch = a.from.pitch + (a.end.pitch - a.from.pitch) * e;
        this.s.bearing = a.from.bearing + a.db * e; Object.assign(this.t, this.s); moving = true; this._needDraw = true;
        this._emit('move'); if (u >= 1){ this.anim = null; this._emit('moveend'); this._emit('idle'); } }
      else if (this.coasting){ const f = Math.exp(-dt / 0.22); this.vel.x *= f; this.vel.y *= f; this.vel.z *= f;
        if (Math.hypot(this.vel.x, this.vel.y) < 2 && Math.abs(this.vel.z) < 0.01){ this.coasting = false; this._emit('moveend'); this._emit('idle'); }
        else { this._panMetres(this.vel.x * dt, this.vel.y * dt); this.s.zoom = clamp(this.s.zoom + this.vel.z * dt, this.minZoom, this.maxZoom); Object.assign(this.t, this.s); moving = true; this._needDraw = true; this._emit('move'); } }
      else { // ease state toward target (zoom/pitch/bearing springs for wheel/keys)
        const k = 1 - Math.exp(-dt / 0.14);
        for (const p of ['zoom', 'pitch', 'bearing']){ const to = p === 'pitch' ? Math.max(this.t.pitch, this._tilt || 0) : this.t[p], d = to - this.s[p]; if (Math.abs(d) > 1e-4){ this.s[p] += d * k; moving = true; this._needDraw = true; } else this.s[p] = to; }
        for (const p of ['lon', 'lat']){ const d = this.t[p] - this.s[p]; if (Math.abs(d) > 1e-9){ this.s[p] += d * k; moving = true; this._needDraw = true; } else this.s[p] = this.t[p]; }
        if (moving) this._emit('move'); else if (this._wasMoving){ this._emit('moveend'); this._emit('idle'); } }
      // round 7 (owner: after standing at eye level and zooming out, the map stayed tipped up like a strip at the horizon
      // and there was no way back to looking down on it): zooming out levels the view to the tilt the zoom allows
      // (Terra.pitchCap), on every path — springs, finger, and the coast after a pinch. Scripted flights are left alone
      if (!this.anim){ const cap = Terra.pitchCap(this.s.zoom); if (this.s.pitch > cap + 0.05){ this.s.pitch += (cap - this.s.pitch) * (1 - Math.exp(-dt / 0.18)); this.t.pitch = Math.min(this.t.pitch, Terra.pitchCap(this.t.zoom), this.s.pitch); this._needDraw = true; moving = true; } }
      this._wasMoving = moving;
      if (this.ready && this.s.zoom > 9){   // safety: the rendered eye never goes underground mid-pan/flight when low (only matters near the ground)
        const s = this.s, t = this.t, z = s.zoom; this._settleCam(s);
        // a slope between the eye and its target lifts it as fast as the spring pulls it down: stay here, or it never comes to rest
        if (s.zoom !== z && !this.anim && !this.coasting && s.lon === t.lon && s.lat === t.lat && s.bearing === t.bearing) t.zoom = s.zoom; }
      else this._tilt = 0;
      // tile requests: while a scripted flight runs, only its landing tiles (asked for once, at the start, by _fly);
      // otherwise the 5x5 block around the camera at the current level
      const ask = this._streamDetail && this.ready && !this.anim && this.s.zoom >= 7.5 && now - (this._lastWant || 0) > 160;
      if (ask){ this._lastWant = now; this.tiles.want(this._detailTiles()); }
      if (this._streamDetail && this.ready && this.s.zoom >= 7.5) this._updateDetailAtlas();
      // M2: ease the detail in/out and the clearing mist here (not in _draw, which _frame resets), so the loop
      // stays awake and keeps drawing until the ease settles — otherwise it freezes when motion stops.
      // Owner rule (no pop-in): the detail level fades in as a whole once (nearly) all of its 5x5 block is up, never
      // tile by tile; a level change fades back to the finished overview first. During a flight there is no loading mist.
      { const zr = (this._streamDetail && !this._diveMode) ? clamp((this.s.zoom - 7.5) / 1.0, 0, 1) : 0;
        const lf = this._det ? this._det.loaded / this._det.total : 0, full = lf >= 0.9 ? 1 : 0;
        // _mixLvl is the level on screen; a new level waits until the old one has faded out, so no tile ever pops
        if (this._det && (this._mixLvl == null || (this._mixLvl !== this._det.z && (this._detailMix || 0) < 0.02))){ this._mixLvl = this._det.z; this._mixReady = false; }
        const sameLvl = this._det && this._mixLvl === this._det.z;
        if (sameLvl && full) this._mixReady = true;   // once a level has filled, panning keeps it (new tiles enter at the patch rim, where detail is faded)
        const mixT = zr * (sameLvl && this._mixReady ? 1 : 0), mistT = (this.anim || this.coasting) ? 0 : zr * clamp(1 - lf, 0, 1) * 0.7;
        const ke = 1 - Math.exp(-dt / 0.3);
        this._detailMix = (this._detailMix || 0) + (mixT - (this._detailMix || 0)) * ke;
        this._mistAmt = (this._mistAmt || 0) + (mistT - (this._mistAmt || 0)) * ke;
        if (Math.abs(this._detailMix - mixT) <= 0.004 && Math.abs(this._mistAmt - mistT) <= 0.004){ this._detailMix = mixT; this._mistAmt = mistT; }
        else { moving = true; this._needDraw = true; } }
      if (this._stepExtra(dt, ask)) moving = true;
      // soft to sharp ground over about half a second, in at least four steps also when frames are slow (never a jump)
      if (this._blend){ const b = this._blend; b.k += Math.min(now - (b.at || now - 16), 125) / 500; b.at = now; if (b.k >= 1){ this.gl.deleteTexture(b.tex); this._blend = null; this._nowSharp(); } this._needDraw = moving = true; }
      if (this._inks.length){ this._inkNow(); this._needDraw = true; }   // the last draw is without ink
      if (this._needDraw && this.ready && this._lookReady()){ if (this._firstDrawReady === undefined) this._firstDrawReady = true; this._mat = null; this._draw(); if (!this._flight) this._drawOverlay(); this._needDraw = !!this._lblFading && !this._flight;
        if (!this._warmed){ this._warmed = true; setTimeout(() => this._warmDetail(), 50); } }
      else if (this._needDraw && this.gl && this.pSky && !this.ready){ if (this._firstDrawReady === undefined) this._firstDrawReady = false; this._drawSky(); this._needDraw = false; }   // first picture: show the sky at once while the mosaic decodes, instead of a blank wait
      if (this._bands) this._stepBands();
      if (!this._flight) for (const mk of this._markers) this._place(mk);
      if (moving || this.anim || this.coasting || this._needDraw || this._bands || this._inks.length) this._raf = requestAnimationFrame(this._frame.bind(this));
      else this._running = false;
    }

    // Build the detail program's GPU pipeline before the first close-up: on iOS (ANGLE on Metal) a program is only
    // fully compiled at its first draw, which used to land in the middle of the dive. Drawing it right after the first
    // picture moves that cost to a moment nobody is looking at. 22 Dec (iPhone: still one 147 ms frame in the first
    // dive): the draw used to be 1x1 with no camera, so nothing was ever shaded. Now it is the real frame with the
    // patch at 2 %, and the plain frame is drawn over it before the screen shows it.
    // round 5: every level's ring is allocated and drawn once here, one level every 400 ms while the map is still,
    // so the first visit to a level never pays for the allocation + WebGL's zero-fill (the 0.5-2 s zoom-pump freeze)
    _warmDetail(z){ const gl = this.gl; if (!gl || gl.isContextLost()) return;
      if (!this._detailReady(true)){ setTimeout(() => this._warmDetail(z), 300); return; }
      const lo = 8, hi = this._demMaxzoom || 12; if (z == null) z = clamp(Math.round(this.s.zoom), lo, hi);
      // not while the page's scripts still arrive (the ground can be up before them) nor while the ground sharpens: these frames are the heaviest
      if (!this.ready || document.readyState === 'loading' || !this._lookReady() || this._blend || this.anim || performance.now() - (this._lastMove || 0) < 600){ setTimeout(() => this._warmDetail(z), 400); return; }
      const next = () => { this._warmedLv = this._warmedLv || {}; this._warmedLv[z] = true;
        for (let k = lo; k <= hi; k++) if (!this._warmedLv[k]){ setTimeout(() => this._warmDetail(k), 400); return; } };
      const keep = [this._det, this._mixLvl, this._detailMix];
      try { const r = this._ring(z), free = r.cells.indexOf(null);
        if (free >= 0){   // a blank tile into a cell no tile claims yet: the first upload into a new texture is the slow one
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, r.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, (free % 5) * 256, Math.floor(free / 5) * 256, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(256 * 256 * 4)); }
        this._det = { z, ring: r, loaded: 0, total: 1 }; this._mixLvl = z; this._detailMix = 0.02; this._mat = null; this._draw();
      } catch (e) {} finally { [this._det, this._mixLvl, this._detailMix] = keep; this._mat = null; this._needDraw = true; this._wake(); } next(); }
    _drawSky(){ const gl = this.gl; if (!gl || !this.pSky) return;   // sky-only pass for the first picture (mosaic not up yet)
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      const bg = hex(this._bg || '#f4f1e9'); gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST); gl.useProgram(this.pSky); gl.bindVertexArray(this.skyVAO);
      gl.uniform2f(this.uS.uRes, this.canvas.width, this.canvas.height); gl.uniform3fv(this.uS.uTop, this.sky.top); gl.uniform3fv(this.uS.uHorizon, this.sky.horizon);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); }
    // the dark theme's ground, moonlit snow on stone (glsl-snowstone-lib), for the overview's program and the close-up's
    _rockUniforms(u, fog, fly, wu, wv){ const gl = this.gl, L = Terra.MOON, dark = this._look === 1; if (!dark) return;
      const far = clamp((9.5 - this.s.zoom) / 3.5, 0, 1), amt = L.fogAmt + (0.95 - L.fogAmt) * (1 - far);   // one pixel covers a kilometre up here: lift the slopes so they read
      gl.uniform3fv(u.uRk, L.rock); gl.uniform3f(u.uRkK, L.gain[0] + (L.gain[1] - L.gain[0]) * far, L.light, 0);
      // the 198 km square of the noise that the camera looks at, and where (wu, wv) lies in it (see glsl-snowstone-lib)
      const W = 40075016, Q = 198000, qx = Math.floor((this.s.lon + 180) / 360 * W / Q), qy = Math.floor((1 - Math.asinh(Math.tan(this.s.lat * Math.PI / 180)) / Math.PI) / 2 * W / Q);
      gl.uniform2i(u.uRkAt, qx, qy); gl.uniform2f(u.uRkO, wu * W - qx * Q, wv * W - qy * Q);
      gl.uniform3fv(u.uFog, fog); gl.uniform1f(u.uFogAmt, fly ? 1 + (amt - 1) * fly.map : amt); }
    _draw(){ const gl = this.gl, mt = this._mat = this._matrices(); this._useLook(); this._blank = false;
      // §13.4 blend into the panorama look as the eye nears the ground: pastel atlas above ~25 km, full ink-wash / Summit Noir below ~3 km (smoothstep on log-altitude).
      // Only at detail zooms — above zoom 9 the eye is always far (blend 0), and skipping _eyeInfo keeps the cabin-intro draw light.
      if (this.ready && this.s.zoom > 9){ const eagl = Math.max(1, this._eyeInfo(this.s).agl), pt = clamp((Math.log(25000) - Math.log(eagl)) / (Math.log(25000) - Math.log(3000)), 0, 1); this._panoBlend = pt * pt * (3 - 2 * pt) * (this._pano.blend == null ? 1 : this._pano.blend); }
      else this._panoBlend = 0;
      // §13 close-up relief: the overview keeps the theme's gentle hillshade, but up close the mountains need real
      // modelling or snow heights wash out to flat white. Ramp the shading strength + shadow depth up with zoom.
      const closeness = clamp((this.s.zoom - 9) / 2, 0, 1);
      // round 5 (owner): with the contour lines off, the light overview washed out to almost blank paper. In light the
      // overview gets ~1.6x the relief and half the fog; up close (closeness 1) both are back to the tuned values
      const lit = this._light !== false ? 1 - closeness : 0;
      const shadeStr = (0.22 + this.hill.str * 0.6) * (1 + 1.9 * closeness) * (1 + 0.6 * lit), shadeDeep = 0.16 + 0.34 * closeness + 0.12 * lit;
      const fogMap = 0.62 - 0.3 * lit, fogAmt = this._flight ? 1 + (fogMap - 1) * this._flight.map : fogMap;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      const bg = hex(this._bg || '#f4f1e9'); gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // sky
      gl.disable(gl.DEPTH_TEST); gl.useProgram(this.pSky); gl.bindVertexArray(this.skyVAO);
      gl.uniform2f(this.uS.uRes, this.canvas.width, this.canvas.height); gl.uniform3fv(this.uS.uTop, this.sky.top); gl.uniform3fv(this.uS.uHorizon, this.sky.horizon);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const fly = this._flight; if (fly) fly.sky();
      const horizon = fly ? fly.tint(this.sky.horizon) : this.sky.horizon, top = fly ? fly.tint(this.sky.top) : this.sky.top, air = this._light === false ? Terra.MOON.fog : this._fog || this.sky.horizon, fog = fly ? fly.tint(air) : air;
      // ground
      gl.enable(gl.DEPTH_TEST); gl.useProgram(this.pGround); gl.bindVertexArray(this.groundVAO);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.heightTex); gl.uniform1i(this.uG.uHeight, 0);
      { const b = this._blend, k = b ? clamp(b.k, 0, 1) : 1; gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, b ? b.tex : null); gl.uniform1i(this.uG.uSoft, 5); gl.uniform1f(this.uG.uSoftK, k * k * (3 - 2 * k)); }
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.ramp.tex); gl.uniform1i(this.uG.uRamp, 1);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.surTex || null); gl.uniform1i(this.uG.uSur, 3);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.hTexF || null); gl.uniform1i(this.uG.uHF, 4); gl.uniform1f(this.uG.uHFOn, this.hTexF ? 1 : 0); { const n = clamp(this.s.zoom - 6.3, 0, 1); gl.uniform1f(this.uG.uPixN, fly ? 1 + (n - 1) * fly.map : n); }
      gl.uniform1f(this.uG.uSurOn, this.surTex && this._sur ? 1 : 0); if (this._sur) gl.uniform4f(this.uG.uSurR, this._sur[0], this._sur[1], this._sur[2], this._sur[3]);
      gl.uniform2f(this.uG.uTexel, 1 / this.mos.width, 1 / this.mos.height);
      // the loader contours continue past their box on the GPU, following the overlay layer's colour, visibility and zoom fade
      { const tl = this._layers.find(l => l.id === 'lp-topo'), tb = this._topoBox;
        const on = tl && tb && (tl.layout || {}).visibility !== 'none', z = this.s.zoom;
        const fade = z <= 3.5 ? 1 : z <= 6.5 ? 1 - 0.25 * (z - 3.5) / 3 : z <= 8.2 ? 0.75 * (1 - (z - 6.5) / 1.7) : 0;
        gl.uniform1f(this.uG.uTopoAmt, on ? fade * (fly ? fly.map : 1) : 0); gl.uniform1f(this.uG.uDpr, this._dpr || 1);
        if (on){ const c = this._ev(tl.paint['line-color'], z); gl.uniform3fv(this.uG.uTopoCol, hex(typeof c === 'string' ? c : '#544840')); gl.uniform4fv(this.uG.uTopoR, tb); } }
      const A = this._inks.length ? this._inkNow() : [], K = this._inks; gl.uniform1i(this.uG.uInkN, K.length);
      if (K.length) gl.uniform4fv(this.uG.uInk, K.flatMap((k, i) => [k.u, k.v, k.r * A[i].spread, A[i].wet]));
      gl.uniform2f(this.uG.uStep, 1 / this._gw, 1 / this._gh);
      gl.uniform4f(this.uG.uMos, this.mosU0, this.mosV0, this.mosUspan, this.mosVspan);
      gl.uniform2f(this.uG.uOrigin, mt.origin[0], mt.origin[1]);
      gl.uniform2f(this.uG.uRes, this.canvas.width, this.canvas.height); gl.uniform3fv(this.uG.uTop, top); gl.uniform3fv(this.uG.uHorizon, horizon);
      gl.uniformMatrix4fv(this.uG.uView, false, mt.view); gl.uniformMatrix4fv(this.uG.uProj, false, mt.proj);
      gl.uniform1f(this.uG.uExag, this.exag);
      gl.uniform2fv(this.uG.uRampRange, this.ramp.range);
      gl.uniform3fv(this.uG.uSun, this.hill.sun); gl.uniform3fv(this.uG.uLit, this.hill.lit); gl.uniform3fv(this.uG.uShade, this.hill.shade);
      gl.uniform3fv(this.uG.uFog, fog); gl.uniform3fv(this.uG.uContourCol, this.contour.col);
      gl.uniform2f(this.uG.uFogRange, mt.d * 0.55, mt.d * 2.6);
      gl.uniform1f(this.uG.uShadeStr, shadeStr); gl.uniform1f(this.uG.uFogAmt, fogAmt);
      gl.uniform1f(this.uG.uShadeDeep, shadeDeep); gl.uniform1f(this.uG.uCloseness, closeness); gl.uniform2f(this.uG.uRelief, 1 + 2.5 * lit + (this._pano.boost || 0) * closeness, lit);
      gl.uniform1f(this.uG.uGrade, this.grade);
      const cz = this.s.zoom, cAmt = this.contour.amt * clamp((8.2 - cz) / 1.7, 0, 1);
      gl.uniform1f(this.uG.uContourAmt, cAmt); gl.uniform1f(this.uG.uContourInt, this.contour.int);
      gl.uniform1f(this.uG.uPano, this._panoBlend); gl.uniform3fv(this.uG.uPanoNear, this._pano.near); gl.uniform3fv(this.uG.uPanoFar, this._pano.far); gl.uniform3fv(this.uG.uPanoLit, this._pano.lit || this._pano.near); gl.uniform1f(this.uG.uPanoLitK, this._pano.litK || 0);
      // Each finer patch has a slice of the depth range in front of the coarser ground: the eye is over every
      // finer patch (_extraC, _detailC), so a line of sight leaves the near ground before it reaches the rest. Coarser ground is left out where a finer patch is solid (its lumps would stand above it).
      const patches = this._shown(), last = patches.length - 1, SLICE = 0.15;
      const box = (u, p, k) => { const h = p ? p.h * k : 0; gl.uniform4f(u, p ? p.u - h : 0, p ? p.v - h : 0, p ? p.u + h : 0, p ? p.v + h : 0); };
      const solid = (u, p) => box(u, p && p.solid ? p : null, Terra.PATCH_SOLID);
      box(this.uG.uPatchR, patches[0], Terra.PATCH_CORE); solid(this.uG.uFineR, patches[1]);
      if (last > 0) gl.depthRange(last * SLICE, 1);
      this._rockUniforms(this.uG, fog, fly, this.mosU0, this.mosV0);
      if (!fly || !fly.covers) gl.drawElements(gl.TRIANGLES, this.meshN, gl.UNSIGNED_INT, 0);
      // ---- M2 close-up: the detail patch over the overview (ease state is maintained in _frame) ----
      if (patches.length){
        gl.useProgram(this.pDetail); gl.bindVertexArray(this.patchVAO);
        gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -1); gl.depthFunc(gl.LEQUAL);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.heightTex); gl.uniform1i(this.uD.uHeight, 0);
        gl.activeTexture(gl.TEXTURE2); gl.uniform1i(this.uD.uDetail, 2);
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.hTexF || null); gl.uniform1i(this.uD.uHF, 4); gl.uniform1f(this.uD.uHFOn, this.hTexF ? 1 : 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.ramp.tex); gl.uniform1i(this.uD.uRamp, 1);
        gl.uniform4f(this.uD.uMos, this.mosU0, this.mosV0, this.mosUspan, this.mosVspan);
        gl.uniform2f(this.uD.uOrigin, mt.origin[0], mt.origin[1]);
        gl.uniformMatrix4fv(this.uD.uView, false, mt.view); gl.uniformMatrix4fv(this.uD.uProj, false, mt.proj);
        gl.uniform1f(this.uD.uExag, this.exag); 
        gl.uniform2fv(this.uD.uRampRange, this.ramp.range);
        gl.uniform3fv(this.uD.uSun, this.hill.sun); gl.uniform3fv(this.uD.uLit, this.hill.lit); gl.uniform3fv(this.uD.uShade, this.hill.shade);
        gl.uniform3fv(this.uD.uFog, this._fog || this.sky.horizon); gl.uniform3fv(this.uD.uContourCol, this.contour.col);
        gl.uniform3fv(this.uD.uMistCol, this._mistCol || this.sky.horizon);
        gl.uniform2f(this.uD.uFogRange, mt.d * 0.55, mt.d * 2.6);
        gl.uniform1f(this.uD.uShadeStr, shadeStr); gl.uniform1f(this.uD.uFogAmt, fogAmt); gl.uniform1f(this.uD.uGrade, this.grade);
        gl.uniform1f(this.uD.uShadeDeep, shadeDeep); gl.uniform1f(this.uD.uCloseness, closeness); gl.uniform2f(this.uD.uRelief, 1 + 2.5 * lit + (this._pano.boost || 0) * closeness, lit);
        gl.uniform1f(this.uD.uContourAmt, cAmt); gl.uniform1f(this.uD.uContourInt, this.contour.int); gl.uniform1f(this.uD.uMistAmt, this._mistAmt);
        gl.uniform1f(this.uD.uPano, this._panoBlend); gl.uniform3fv(this.uD.uPanoNear, this._pano.near); gl.uniform3fv(this.uD.uPanoFar, this._pano.far); gl.uniform3fv(this.uD.uPanoLit, this._pano.lit || this._pano.near); gl.uniform1f(this.uD.uPanoLitK, this._pano.litK || 0);
        gl.activeTexture(gl.TEXTURE2); if (patches[last].edge > 0){ gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); }
        patches.forEach((p, i) => { const n = 1 << p.z; if (i) gl.depthRange((last - i) * SLICE, (last - i + 1) * SLICE);
          gl.bindTexture(gl.TEXTURE_2D, p.ring.tex); gl.uniform1f(this.uD.uDetN, n); gl.uniform2iv(this.uD.uCell, p.ring.cellXY);
          { const x = Math.floor(p.u * n), y = Math.floor(p.v * n); gl.uniform2i(this.uD.uTile0, x, y); gl.uniform2f(this.uD.uTileC, p.u * n - x, p.v * n - y); }
          this._rockUniforms(this.uD, fog, fly, p.u, p.v);
          gl.uniform2f(this.uD.uPatchC, p.u, p.v); gl.uniform2f(this.uD.uPatchH, p.h, p.h); gl.uniform2f(this.uD.uStep, 2 * p.h / this._dg, 2 * p.h / this._dg);
          gl.uniform1f(this.uD.uDetailMix, p.mix); gl.uniform2f(this.uD.uFade, p.a, p.edge); solid(this.uD.uFineR, patches[i + 1]);
          gl.drawElements(gl.TRIANGLES, this.patchN, gl.UNSIGNED_INT, 0); });
        gl.disable(gl.BLEND);
        gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthFunc(gl.LESS);
      }
      gl.depthRange(0, 1);
      if (fly) fly.draw(mt);
      gl.bindVertexArray(null);
    }

    // ---------- overlay: route, contours, rivers, place labels (projected to terrain) ----------
    _ev(expr, zoom, props){ if (!Array.isArray(expr)) return expr; const op = expr[0];
      if (op === 'interpolate'){ const stops = expr.slice(3); let lo = 0; const inp = zoom;
        for (let i = 0; i < stops.length - 2; i += 2){ if (inp >= stops[i] && inp <= stops[i + 2]){ const f = (inp - stops[i]) / (stops[i + 2] - stops[i]);
          const a = this._ev(stops[i + 1], zoom, props), b = this._ev(stops[i + 3], zoom, props); return a + (b - a) * f; } }
        return inp <= stops[0] ? this._ev(stops[1], zoom, props) : this._ev(stops[stops.length - 1], zoom, props); }
      if (op === 'get') return props ? props[expr[1]] : undefined;
      if (op === 'case'){ for (let i = 1; i < expr.length - 1; i += 2) if (this._ev(expr[i], zoom, props)) return this._ev(expr[i + 1], zoom, props); return this._ev(expr[expr.length - 1], zoom, props); }
      if (op === 'match'){ const v = this._ev(expr[1], zoom, props); for (let i = 2; i < expr.length - 1; i += 2) if (expr[i] === v) return this._ev(expr[i + 1], zoom, props); return this._ev(expr[expr.length - 1], zoom, props); }
      if (op === '==') return this._ev(expr[1], zoom, props) === this._ev(expr[2], zoom, props);
      if (op === '*') return this._ev(expr[1], zoom, props) * this._ev(expr[2], zoom, props);
      if (op === '+') return this._ev(expr[1], zoom, props) + this._ev(expr[2], zoom, props);
      if (op === 'literal') return expr[1];
      return expr; }
    _drawOverlay(){ const g = this.octx, dpr = this._dpr, W = this.overlay.width, H = this.overlay.height; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.scale(dpr, dpr);
      const zoom = this.s.zoom;
      for (const L of this._layers){ if (L.minzoom != null && zoom < L.minzoom) continue; if ((L.layout || {}).visibility === 'none') continue;
        if (L.source === 'lp-topo') continue;   // round 9: the ground shader draws every contour line (one look everywhere)
        const src = this._sources[L.source]; if (!src || !src.data) continue;
        const feats = src.data.type === 'FeatureCollection' ? src.data.features : src.data.type === 'Feature' ? [src.data] : [];
        if (L.type === 'line'){ const col = this._ev(L.paint['line-color'], zoom), opac = L.paint['line-opacity'] != null ? this._ev(L.paint['line-opacity'], zoom) : 1;
          if (!(opac > 0.01)) continue;   // faded out (the loader contours are opacity 0 from zoom 8.2): don't project and stroke ~14,500 invisible points a frame
          const dash = L.paint['line-dasharray'];
          for (const ft of feats){ if (L.filter && !this._ev(L.filter, zoom, ft.properties)) continue;
            const w = L.paint['line-width'] != null ? this._ev(L.paint['line-width'], zoom, ft.properties) : 1;
            g.lineWidth = w; g.strokeStyle = typeof col === 'string' ? col : '#888'; g.globalAlpha = opac; g.lineJoin = 'round'; g.lineCap = 'round';
            g.setLineDash(dash ? dash.map(d => d * Math.max(1, w)) : []);
            const geom = ft.geometry; const lines = geom.type === 'MultiLineString' ? geom.coordinates : [geom.coordinates];
            for (const line of lines){ g.beginPath(); let on = false;
              for (const c of line){ const p = this.project(c); if (p.x < -1e4){ on = false; continue; } if (!on){ g.moveTo(p.x, p.y); on = true; } else g.lineTo(p.x, p.y); }
              g.stroke(); } }
          g.setLineDash([]); g.globalAlpha = 1;
        } else if (L.type === 'symbol'){ const imgExpr = (L.layout || {})['icon-image'];
          for (const ft of feats){ const imgId = this._ev(imgExpr, zoom, ft.properties), im = this._images[imgId]; if (!im) continue;
            const p = this.project(ft.geometry.coordinates); if (p.x < -1e4) continue;
            const pr = 2, w = im.width / pr, h = im.height / pr, anchor = this._ev((L.layout || {})['icon-anchor'], zoom, ft.properties) || 'center';
            const op = L.paint && L.paint['icon-opacity'] != null ? this._ev(L.paint['icon-opacity'], zoom, ft.properties) : 1;
            g.globalAlpha = clamp(op, 0, 1); g.drawImage(im, anchor === 'left' ? p.x : p.x - w / 2, p.y - h / 2, w, h); g.globalAlpha = 1; } }
      }
      this._drawPeakLabels(g);
    }

    // ---------- §13.6 big-peak labels: tier-1 giants, slanted serif tags, fading in within ~80 km, snapped to the
    // highest terrain nearby. No spoilers: a peak that is a quiz answer stays unlabelled until the player names it. ----------
    _loadBigPeaks(){ if (this._bigPeaks !== null) return; this._bigPeaks = [];
      fetch('assets/data/peaks.json').then(r => r.ok ? r.json() : null).then(d => {
        if (!d || !d.peaks) return;
        this._bigPeaks = d.peaks.filter(p => p.tier === 1 && p.lat != null && p.lon != null).map(p => ({ name: p.name, lat: p.lat, lon: p.lon, height: p.height || 0 }));
        this._needDraw = true; this._wake();
      }).catch(() => {}); }
    _snapHigh(lon, lat, km){ const latK = 110.574, lonK = Math.max(1, 111.320 * Math.cos(lat * D2R)), dlat = km / latK, dlon = km / lonK;
      let best = { lon, lat, h: this.heightAt(lon, lat) };
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++){ if (!i && !j) continue; const lo = lon + dlon * j / 2, la = lat + dlat * i / 2, h = this.heightAt(lo, la); if (h > best.h) best = { lon: lo, lat: la, h }; }
      return best; }
    _drawPeakLabels(g){ this._loadBigPeaks(); const peaks = this._bigPeaks; if (!peaks || !peaks.length) return;
      const cs = this.s, latK = 110.574, lonK = Math.max(1, 111.320 * Math.cos(cs.lat * D2R));
      if (!this._quizNames){ this._quizNames = new Set(); try { for (const v of VIEWPOINTS) if (v.main) this._quizNames.add(v.main); } catch (e) { this._quizNames = null; } }
      if (!this._quizNames) return;   // VIEWPOINTS not ready yet — do not risk a spoiler
      const named = (n) => { try { return Object.keys(SAVE.solved).some(id => SAVE.solved[id] && SAVE.solved[id][n] !== undefined); } catch (e) { return false; } };
      const ink = this._light === false ? '#eef0f4' : '#26251f', copper = '#b8734a';
      const vis = [];
      for (const pk of peaks){
        if (this._quizNames.has(pk.name) && !named(pk.name)) continue;                 // no spoilers
        const dx = (pk.lon - cs.lon) * lonK, dy = (pk.lat - cs.lat) * latK, dist = Math.hypot(dx, dy);
        if (dist > 80) continue; const a = clamp((80 - dist) / 25, 0, 1); if (a <= 0.02) continue;
        const an = this._snapHigh(pk.lon, pk.lat, 1.6), p = this.project([an.lon, an.lat]);
        if (p.x < -1e4 || p.x < -40 || p.x > this._W + 40 || p.y < -40 || p.y > this._H + 40) continue;
        vis.push({ pk, p, a });
      }
      vis.sort((u, w) => w.pk.height - u.pk.height);   // the tallest win any crowding
      // round 13 (owner: Nanda Devi's name clashed with the Pangarchulla icon): the viewpoint icons and their names
      // claim their space first, so a peak name next to one waits until zooming in pulls them apart, and fades in then
      const placed = [];
      for (const mk of this._markers){ const el = mk.el; if (!el || !el.isConnected) continue;
        if (!mk._sz || !mk._sz[0]){ mk._sz = [el.offsetWidth, el.offsetHeight]; if (!mk._sz[0]) continue; }
        const q = this.project(mk.ll); if (q.x < -1e4) continue; const [w, h] = mk._sz;
        placed.push({ x: q.x - w / 2, y: mk.anchor === 'bottom' ? q.y - h : q.y - h / 2, w, h }); }
      const now = performance.now(), dtL = Math.min(0.1, (now - (this._lblT || now)) / 1000); this._lblT = now;
      const A = this._lblA || (this._lblA = new Map()), shown = new Set(); let fading = false;
      g.save(); g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
      for (const it of vis){
        const fs = 15; g.font = `600 ${fs}px 'Cormorant Garamond', Georgia, 'Times New Roman', serif`;
        const tw = g.measureText(it.pk.name).width, lx = it.p.x, ly = it.p.y, tagX = lx + 9, tagY = ly - 30;
        const box = { x: Math.min(lx - 4, tagX - 2), y: tagY - fs - 4, w: tagX + tw + 6 - Math.min(lx - 4, tagX - 2), h: ly + 4 - (tagY - fs - 4) };   // the slanted name, its leader and the summit dot
        const free = !placed.some(b => !(box.x > b.x + b.w + 5 || box.x + box.w < b.x - 5 || box.y > b.y + b.h + 2 || box.y + box.h < b.y - 2));
        const a0 = A.get(it.pk.name) || 0, a1 = free ? Math.min(1, a0 + dtL / 0.35) : Math.max(0, a0 - dtL / 0.2); A.set(it.pk.name, a1);
        if (a1 !== (free ? 1 : 0)) fading = true;
        if (free) { placed.push(box); shown.add(it.pk.name); }
        if (a1 <= 0.001) continue;
        it.a *= a1 * a1 * (3 - 2 * a1);
        g.beginPath(); g.moveTo(lx, ly); g.lineTo(tagX, tagY + 3); g.strokeStyle = ink; g.lineWidth = 1; g.globalAlpha = it.a * 0.5; g.stroke();   // thin leader
        g.beginPath(); g.arc(lx, ly, 2.3, 0, 7); g.fillStyle = copper; g.globalAlpha = it.a; g.fill();                                            // copper summit dot
        g.save(); g.translate(tagX, tagY); g.rotate(-15 * D2R);                                                                                  // slanted serif tag
        g.globalAlpha = it.a * 0.35; g.fillStyle = this._light === false ? '#0b0e13' : '#f6f3ec'; g.fillText(it.pk.name, 0.6, 0.6);              // faint halo for legibility over terrain
        g.globalAlpha = it.a; g.fillStyle = ink; g.fillText(it.pk.name, 0, 0); g.restore();
      }
      for (const k of A.keys()) if (!vis.some(it => it.pk.name === k)) A.delete(k);   // left the view: start fresh next time
      this._lblFading = fading;
      this._labelNames = [...shown];   // names that hold their place this frame (for tests)
      g.restore(); g.globalAlpha = 1; }

    // ---------- input ----------
    // near the horizon one pixel covers kilometres, so a drag there flung the camera far away (owner got lost, round 10).
    // Limit one move to what the same drag would do a little above the screen centre.
    _capPan(ex, ny, px, py){ const mpp = 2 * Math.PI * R / (TILE * Math.pow(2, this.s.zoom)), lim = (Math.hypot(px, py) + 1) * mpp * 2.5, m = Math.hypot(ex, ny);
      return m > lim ? [ex * lim / m, ny * lim / m] : [ex, ny]; }
    _panMetres(ex, ny){ const o = [mercX(this.s.lon) - ex, mercY(this.s.lat) - ny];
      this.s.lon = lonOf(o[0]); this.s.lat = latOf(o[1]); this._clampLL(this.s, this.s.zoom); }
    _bindInput(){ const el = this.canvas, host = this.container; const pts = new Map(); let drag = null, pinch = null, lastT = 0;
      el.style.touchAction = 'none'; el.style.cursor = 'grab'; host.style.touchAction = 'none';
      const screenMetres = () => 2 * Math.PI * R / (TILE * Math.pow(2, this.s.zoom));   // merc metres per css px
      // round 11 (owner: two-finger tilt "sometimes works, sometimes doesn't"): a finger that landed on a peak tag or a
      // viewpoint mark went to that element, not the canvas, so the map saw one finger and panned instead. Listen on the
      // whole map box; fingers that start on a mark still count (no pointer capture for them, so the mark's tap works)
      host.addEventListener('pointerdown', (e) => { const onMap = e.target === el; if (!onMap && !host.contains(e.target)) return;
        if (onMap){ try { el.setPointerCapture(e.pointerId); } catch (err) {} } pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        this.stop(); if (pts.size === 1){ drag = { x: e.clientX, y: e.clientY, moved: false, t: performance.now(), mk: !onMap }; this.vel = { x: 0, y: 0, z: 0 }; }
        if (pts.size === 2){ const ids = [...pts.keys()], a = pts.get(ids[0]), b = pts.get(ids[1]);
          pinch = { ids, a0: { ...a }, b0: { ...b }, d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.s.zoom, my: (a.y + b.y) / 2, mx: (a.x + b.x) / 2, pm: [(a.x + b.x) / 2, (a.y + b.y) / 2],
            ang: Math.atan2(b.y - a.y, b.x - a.x), pitch: this.t.pitch, bearing: this.t.bearing, mode: null, t0: performance.now(), moved: false }; drag = null; }
        el.style.cursor = 'grabbing'; });
      window.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; const prev = pts.get(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        // Two fingers (owner, round 10): pinch = zoom, twist = turn, both fingers up = flatter (look straight down),
        // both fingers down = tilt toward the horizon. Tilt is picked only when both fingers slide the same way side by
        // side without spreading; everything else is pinch + twist + pan, which work together like a photo map.
        if (pts.size === 2 && pinch){ const a = pts.get(pinch.ids[0]), b = pts.get(pinch.ids[1]); if (!a || !b) return;
          const d = Math.hypot(a.x - b.x, a.y - b.y), my = (a.y + b.y) / 2, mx = (a.x + b.x) / 2;
          const dya = a.y - pinch.a0.y, dyb = b.y - pinch.b0.y, dy = (dya + dyb) / 2, dd = d - pinch.d;
          const da = Math.atan2(b.y - a.y, b.x - a.x) - pinch.ang, twist = Math.atan2(Math.sin(da), Math.cos(da));
          const moveAmt = Math.max(Math.abs(dya), Math.abs(dyb), Math.abs(dd), Math.abs(twist) * pinch.d / 2, Math.abs(mx - pinch.mx));
          if (moveAmt > 4) pinch.moved = true;
          // round 11 (owner: tilt "sometimes works, sometimes doesn't"): the two fingers' events arrive one at a time and
          // one finger usually leads, so judging after 10 px of the first finger often saw "one moved, one still" and
          // locked into zoom. Now: wait until both fingers have moved (or one has gone far), judge on the parallel vertical
          // motion vs spread and twist, and a zoom that hasn't really zoomed yet still switches to tilt when both fingers
          // clearly slide up or down together.
          const dxa = a.x - pinch.a0.x, dxb = b.x - pinch.b0.x;
          const par = dya * dyb > 0 ? Math.min(Math.abs(dya), Math.abs(dyb)) : 0;            // shared vertical slide
          const vert = Math.abs(dya) + Math.abs(dyb) > 1.2 * (Math.abs(dxa) + Math.abs(dxb));    // mostly up/down
          const side = Math.abs(Math.cos(pinch.ang)) > 0.5;                                     // fingers side by side (within 60° of level)
          const tiltish = side && vert && par > Math.abs(dd) * 1.1 && par > Math.abs(twist) * pinch.d * 0.6;
          const both = Math.min(Math.hypot(dxa, dya), Math.hypot(dxb, dyb)) > 5;
          if (!pinch.mode && moveAmt > 10 && (both || moveAmt > 28)){
            pinch.mode = tiltish && par > 4 ? 'tilt' : 'zoom';
            Object.assign(pinch, { a0: { ...a }, b0: { ...b }, d, mx, my, pm: [mx, my], ang: Math.atan2(b.y - a.y, b.x - a.x), zoom: this.s.zoom, pitch: this.t.pitch, bearing: this.t.bearing, z0: this.s.zoom }); return; }
          if (pinch.mode === 'zoom' && !pinch.turned && Math.abs(this.s.zoom - pinch.z0) < 0.12 && tiltish && par > 18){
            this._zoomTo(mx, my, pinch.z0, true);
            pinch.mode = 'tilt'; Object.assign(pinch, { a0: { ...a }, b0: { ...b }, d, mx, my, pitch: this.t.pitch }); return; }
          if (pinch.mode === 'tilt'){ this.t.pitch = clamp(pinch.pitch + dy * 0.32, 0, Terra.pitchCap(this.t.zoom)); this._needDraw = true; this._emit('move'); this._wake(); return; }
          if (pinch.mode === 'zoom'){
            // pan with the fingers' midpoint, then zoom about it, then turn
            const g0 = this.unproject(pinch.pm[0], pinch.pm[1]), g1 = this.unproject(mx, my), dpx = mx - pinch.pm[0], dpy = my - pinch.pm[1]; pinch.pm = [mx, my];
            this._panMetres(...this._capPan(mercX(g1[0]) - mercX(g0[0]), mercY(g1[1]) - mercY(g0[1]), dpx, dpy));
            Object.assign(this.t, { lon: this.s.lon, lat: this.s.lat });
            const nz = clamp(pinch.zoom + Math.log2(d / Math.max(20, pinch.d)), this.minZoom, this.maxZoom);
            if (Math.abs(twist) > 0.1 || pinch.turned){ if (!pinch.turned){ pinch.turned = true; pinch.tw0 = twist; }
              this.t.bearing = this.s.bearing = pinch.bearing - (twist - pinch.tw0) * 180 / Math.PI; }
            this._zoomTo(mx, my, nz, true); }
          return; }
        if (!drag) return;
        if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 4) drag.moved = true;
        // Drag the grabbed ground point to stay under the finger (unproject prev + current onto the target plane),
        // correct at every pitch and bearing — no vertical inversion at high pitch, no foreshortening fudge.
        const g0 = this.unproject(prev.x, prev.y), g1 = this.unproject(e.clientX, e.clientY);
        const [ex, ny] = this._capPan(mercX(g1[0]) - mercX(g0[0]), mercY(g1[1]) - mercY(g0[1]), e.clientX - prev.x, e.clientY - prev.y);
        this._panMetres(ex, ny); Object.assign(this.t, { lon: this.s.lon, lat: this.s.lat });
        const now = performance.now(), dt = Math.max(8, now - (drag.t || now)); drag.t = now; this.vel.x = ex / dt * 1000 * 0.5 + this.vel.x * 0.5; this.vel.y = ny / dt * 1000 * 0.5 + this.vel.y * 0.5;
        this._needDraw = true; this._emit('move'); this._wake(); });
      const up = (e) => { if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
        if (pinch && pts.size === 1){ if (!pinch.moved && performance.now() - pinch.t0 < 300){ this._zoomTo(this._W / 2, this._H / 2, clamp(this.t.zoom - 1, this.minZoom, this.maxZoom), false); pinch.tapped = true; }   // two-finger tap: zoom out
          drag = null; }
        if (pts.size < 2) pinch = null;
        if (pts.size === 0){ el.style.cursor = 'grab'; if (drag && !drag.moved && drag.mk){ drag = null; return; }   // a tap on a mark is the mark's own click
          if (drag && !drag.moved){ const tnow = performance.now();
            if (tnow - lastT < 320){ this._zoomTo(e.clientX, e.clientY, clamp(this.t.zoom + 1, this.minZoom, this.maxZoom), false); lastT = 0; } else lastT = tnow;   // double tap: zoom in there
            this._emit('click', { lngLat: { lng: this.unproject(e.clientX, e.clientY)[0], lat: this.unproject(e.clientX, e.clientY)[1] }, point: { x: e.clientX, y: e.clientY }, target: this }); }
          else if (drag && (Math.abs(this.vel.x) > 20 || Math.abs(this.vel.y) > 20)){ this.coasting = true; this._wake(); }
          else { this._emit('moveend'); this._emit('idle'); } drag = null; } };
      window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      el.addEventListener('wheel', (e) => { e.preventDefault(); this.anim = null; this.coasting = false;
        const nz = clamp(this.t.zoom - e.deltaY * (e.deltaMode === 1 ? 0.08 : 0.0022), this.minZoom, this.maxZoom); this._zoomTo(e.clientX, e.clientY, nz, false); }, { passive: false });
    }
    _zoomTo(px, py, nz, instant){
      // tilted views: zoom about a point pulled toward the screen centre, so a pinch near the horizon doesn't swing the
      // camera across the range (round 10)
      const k = clamp((this.s.pitch - 30) / 35, 0, 1), W2 = this._W / 2, H2 = this._H / 2;
      px += (W2 - px) * k; py += (H2 - py) * k; const anchor = this.unproject(px, py); const cz = instant ? this.s.zoom : this.t.zoom;
      const f = Math.pow(2, cz - nz);
      // keep the anchor under the cursor: shift centre by the ground offset change
      const o0 = [mercX(this.s.lon), mercY(this.s.lat)], an = [mercX(anchor[0]), mercY(anchor[1])], d = [an[0] - o0[0], an[1] - o0[1]];
      const nx = an[0] - d[0] * f, ny = an[1] - d[1] * f;
      if (instant){ this.s.zoom = nz; this.s.lon = lonOf(nx); this.s.lat = latOf(ny); this._clampLL(this.s, nz); Object.assign(this.t, { zoom: nz, lon: this.s.lon, lat: this.s.lat }); }
      else { this.t.zoom = nz; this.t.lon = lonOf(nx); this.t.lat = latOf(ny); this._clampLL(this.t, nz); }
      this._needDraw = true; this._emit('move'); this._wake();
    }
  }
  Terra.Marker = TerraMarker; Terra.tileMetres = tileMetres;
  Terra.NORTH = 1.35;   // the tilted view sees farther past the top edge than the bottom, so keep more picture to the north
  // round 5 (owner): tilting the zoomed-out map showed the sky above the world's edge as an empty band. Hand
  // gestures can tilt at most 35° when zoomed out, opening up to 89° by zoom 7.5 (scripted flights are not limited)
  Terra.pitchCap = (z) => 35 + 54 * clamp((z - 5.5) / 2, 0, 1);
  Terra.closeLook = () => { const m = /[?&]close=(ink|paper|dawn)/.exec(location.search); return m ? m[1] : Terra.CLOSE_LOOK; };
  Terra.GROUND_UNIFORMS = ['uHeight', 'uSoft', 'uSoftK', 'uHF', 'uHFOn', 'uPixN', 'uPatchR', 'uFineR', 'uPanoLit', 'uPanoLitK', 'uSur', 'uSurR', 'uSurOn', 'uTopoR', 'uTopoAmt', 'uTopoCol', 'uInkN', 'uInk', 'uDpr', 'uTexel', 'uStep', 'uMos', 'uOrigin', 'uView', 'uProj', 'uExag', 'uRamp', 'uRampRange', 'uSun', 'uLit', 'uShade', 'uFog', 'uContourCol', 'uFogRange', 'uShadeStr', 'uFogAmt', 'uGrade', 'uContourAmt', 'uContourInt', 'uRes', 'uTop', 'uHorizon', 'uPano', 'uPanoNear', 'uPanoFar', 'uShadeDeep', 'uCloseness', 'uRelief', 'uRk', 'uRkK', 'uRkAt', 'uRkO'];
  Terra.DETAIL_UNIFORMS = ['uHeight', 'uHF', 'uHFOn', 'uPanoLit', 'uPanoLitK', 'uDetail', 'uFade', 'uFineR', 'uMos', 'uDetN', 'uCell', 'uPatchC', 'uTile0', 'uTileC', 'uPatchH', 'uStep', 'uOrigin', 'uView', 'uProj', 'uExag', 'uDetailMix', 'uRamp', 'uRampRange', 'uSun', 'uLit', 'uShade', 'uFog', 'uContourCol', 'uMistCol', 'uFogRange', 'uShadeStr', 'uFogAmt', 'uGrade', 'uContourAmt', 'uContourInt', 'uMistAmt', 'uPano', 'uPanoNear', 'uPanoFar', 'uShadeDeep', 'uCloseness', 'uRelief', 'uRk', 'uRkK', 'uRkAt', 'uRkO'];
  Terra.INK_S = 7; Terra.INK_R = 0.0042;   // seconds until dry; reach as a share of the world's width (about 145 km here)
  Terra.INK_OFF_S = 1.2;   // how fast an earlier place dries when a new one starts
  Terra.ease01 = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
  Terra.inkLevel = (t) => { const ss = (a, b) => Terra.ease01((t - a) / (b - a)); return { spread: 0.12 + 0.88 * ss(0.1, 2.8), wet: ss(0, 0.5) * (1 - ss(3, Terra.INK_S)) }; };
  Terra.CLOSE_LOOK = 'dawn';  // light-theme close-up look (round 12, owner's pick 13 Dec: Dawn); 'ink' (ink-wash, until round 11) and 'paper' stay for &close=
  // the dark theme's light and air (owner, 22 Dec: Moonlit; colours in design/tokens.json noir.snowStone). gain: how much
  // steeper slopes are drawn, close up and zoomed out
  { const S = DESIGN.themes.dark.snowStone; Terra.MOON = { rock: new Float32Array(snowStoneColours(S.map).flatMap(hex)), fog: hex(S.map.haze), fogAmt: 0.4, light: 0.95, dir: norm([-0.62, 0.45, 0.6]), gain: [1.15, 4] }; }
  Terra.DETAIL_LEAN = 0.3;
  Terra.PATCH_CORE = 0.9;    // round 12: inside this fraction of the patch the overview mesh never hides the detail   // round 12: how far the detail patch leans from the look-at point toward the eye when tilted
  Terra.PATCH_R = 2.1;       // half the width of a detail patch, in its own tiles
  Terra.FAR_LEVELS = [10, 8];   // the extra patches toward the horizon
  Terra.EXTRA_AHEAD = 1.4;   // how far ahead of the eye an extra patch is centred, in its own tiles
  Terra.PATCH_SOLID = 0.7;   // inside this fraction a patch is at full strength (the shader's rim starts at 0.72), so coarser ground can be left out there
  Terra.BACKDROP = 1.0; // §13 #5 + backdrop: the ground mesh extends this fraction of the mosaic past each side as a low misty field
  Terra.kit = { M, sub, cross, norm, mercX, mercY, FOVY };   // the engine's maths, for src/descent.js
  window.Terra = Terra;
})();
