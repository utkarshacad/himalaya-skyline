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
function markSelected(v) { selected = v; refreshHome(); }   // v: a viewpoint, or null for none
// the viewpoint's card is the landing page's postcard (GameHooks.selectVp, src/landing.js); without it, just mark it selected
function selectVp(v) {
  if (Warm.diving) return;                                 // a touch on the map while the camera flies into a place
  if (GameHooks.selectVp) return GameHooks.selectVp(v);
  markSelected(v);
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
    if (!local) { const data = await Tiles.stored(z, x, y); if (data) return { data }; }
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
// (only while nobody is touching the map)
function lateStart() {
  let touched = 0; const on = () => { touched = performance.now(); };
  for (const ev of ['wheel', 'touchmove', 'pointerdown', 'keydown']) addEventListener(ev, on, { passive: true, capture: true });
  const calm = () => performance.now() - touched > 1200;
  GLPano.prepare(calm);
  const code = () => (calm() ? loadExploded().catch(() => {}) : setTimeout(code, 400)); code();
}
function initMap() {
  const DEM = { type: 'raster-dem', tiles: demProtocol() ? ['hdem://{z}/{x}/{y}'] : TILE_URLS.slice(0, 1), encoding: 'terrarium', tileSize: 256, maxzoom: 12,
    attribution: 'Terrain: Mapzen / AWS Terrain Tiles (SRTM, GMTED, ETOPO1); panoramas: Copernicus DEM, '
      + '© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved'
      + ' · Rivers: Natural Earth and traced from terrain' };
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
  map = window.ENGINE_TERRA ? new Terra({ ...mapOpts, dark: PREFS.theme === 'dark' }) : new maplibregl.Map(mapOpts);
  if (!window.ENGINE_TERRA) map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showZoom: false }), 'top-right');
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
// dark: brighter letters with a dark edge, since the ground can be bright snow or night blue
const placeInk = () => { const N = DESIGN.themes.dark, cut = (n) => getComputedStyle(document.documentElement).getPropertyValue('--cut-' + n).trim();
  return PREFS.theme === 'dark' ? (window.ENGINE_TERRA ? [cut('snow'), cut('night')] : [N.ink2, N.labelHalo]) : [DESIGN.themes.light.ink3, null]; };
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
  // MapLibre's own compass button ends the spring first (Terra has none; the + and - are the page's: #map-tools)
  const wire = () => {
    const cp = document.querySelector('#home .maplibregl-ctrl-compass'); if (!cp) return;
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
  const L = map.isTerra || PREFS.theme !== 'dark';   // pastel atlas by default; the moon button switches map and panorama together
  if (map.isTerra) map.setGrade(MAP_GRADE);
  const G = map.isTerra ? (c => c) : gradeHex, Ga = (a) => a.map(G);
  try {
    // colours from the design tokens: the pastel atlas by day, Summit Noir charcoal by night (owner, 12 Dec 2026)
    const A = DESIGN.themes.atlas, N = DESIGN.themes.dark, tod = L && PREFS.theme !== 'dark' ? todNow() : null, r = DESIGN.timeOfDay.reach;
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
    if (map.isTerra) map.setDayNight(PREFS.theme !== 'dark');   // §13.7: Terra drives the light sky/sun by the local hour (fixed night in dark)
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
  box.append(tag, p); $('map').replaceChildren(box); $('map-tools').hidden = true;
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
// the paper buttons at the bottom right, for both map engines
for (const [id, go] of [['map-in', () => MapNav.zoom(0.75)], ['map-out', () => MapNav.zoom(-0.75)],
  ['map-reset', () => { if (!map.overview) return MapNav.range(); Glide.stop(); map.overview(reduced ? 0 : 1400); }]])
  $(id).onclick = () => { if (!map) return; go(); try { Sound.tick(); } catch (e) {} };
if (window.ENGINE_TERRA) {
  try { initMap(); } catch (e) { console.warn('map: Terra could not start, falling back to MapLibre:', e && e.message); map = null; }
  if (!map) { window.ENGINE_TERRA = false; $('map').replaceChildren(); startMapLibre(); }
  if (map) { map.jumpTo(rangeCam()); refreshHome(); }   // the whole range on this screen, from the first picture on: it may be up before landing.js has run
} else startMapLibre();
