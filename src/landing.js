// Landing: the opening (window, clouds, coach marks), the map's postcards and pins, treks, the route strip and keys.
// Runs after the main script and joins it through GameHooks (src/game.js); map and selected (src/home-map.js) are read.
(() => {
const $l = (id) => document.getElementById(id);
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const qs = new URLSearchParams(location.search);
// automated tests open the game straight onto the map unless they ask for the intro (?intro)
// back from a trek film opened in the panorama, when the browser did not keep this page as it was: dive straight back in
const BACK_VP = (() => { try { const id = sessionStorage.getItem('hs-pano-back'); sessionStorage.removeItem('hs-pano-back');
  const nav = performance.getEntriesByType('navigation')[0]; return id && nav && nav.type === 'back_forward' ? id : null; } catch (e) { return null; } })();
// the window plays on the first visit only (owner, 22 Dec); a note in the visitor's own browser remembers it. ?intro shows it again
const SEEN_KEY = 'himalaya-skyline-window', SEEN = (() => { try { return localStorage.getItem(SEEN_KEY) === '1'; } catch (e) { return false; } })();
const RETURNING = SEEN && !qs.has('intro') && !qs.has('nointro') && !BACK_VP;
const SKIP = RETURNING || qs.has('nointro') || !!BACK_VP || (navigator.webdriver && !qs.has('intro'));
const fmtM = (n) => Math.round(n).toLocaleString('en-IN');

// ---------- postcards: real photographs (Wikimedia Commons), shown through an ink-wash filter ----------
const CARDS = {
  gulmarg:      { img: 'assets/postcards/gulmarg.jpg', credit: 'Apharwat Peak, Gulmarg by Malikjavid', lic: 'CC BY-SA 4.0', file: 'Apharwat_Peak_Gulmarg.jpg', tint: '#c8d7e6' },
  kausani:      { img: 'assets/postcards/kausani.jpg', credit: 'Trisul and Nanda Devi from Kausani by Sanjoy Ghosh', lic: 'CC BY 2.0', file: 'Trisul,_Nanda_Devi_and_Himalayan_range_from_Kausani,_Uttarakhand.jpg', tint: '#dbe6da' },
  pangarchulla: { img: 'assets/postcards/pangarchulla.jpg', credit: 'Pangarchulla Peak by ShwethaSulegai', lic: 'CC BY-SA 4.0', file: 'Pangarchulla_Peak.jpg', tint: '#e2dbea' },
  abc:          { img: 'assets/postcards/abc.jpg', credit: 'Annapurna I from Base Camp by Josep M. Gracia', lic: 'CC BY-SA 4.0', file: 'ABC_-_South_face_of_Annapurna_I_from_Annapurna_Base_Camp,_Nepal,_2016.jpg', tint: '#efdccc' },
  kalapatthar:  { img: 'assets/postcards/kalapatthar.jpg', credit: 'Everest from Kala Patthar by Bijay Chaurasia', lic: 'CC BY-SA 4.0', file: 'Close_Up_View_of_Mount_Everest_from_Kala_Patthar_(5644_m)_in_2023-IMG-3485.jpg', tint: '#f4e2d4' },
  tigerhill:    { img: 'assets/postcards/tigerhill.jpg', credit: 'Kangchenjunga from Tiger Hill by AwanGaz', lic: 'CC BY-SA 4.0', file: 'Mount_Kangchenjunga_seen_from_Tiger_Hill.jpg', tint: '#d6e7e4' },
};
const ORDER = VIEWPOINTS.slice().sort((a, b) => a.lon - b.lon);
const mainPeak = (v) => v.peaks.find(p => p[0] === v.main) || v.peaks[0];
const earned = (v) => (/[?&]won/.test(location.search) && v.id === 'pangarchulla') || !!(SAVE.solved[v.id] && SAVE.solved[v.id][v.main] !== undefined);
const earnedCount = () => VIEWPOINTS.filter(earned).length;

// ---------- popups that open on demand (the Treks list) ----------
function togglePop(pop, btn) {
  const open = pop.hidden;
  for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true;
  if (!open) return;
  pop.hidden = false;
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth;
  pop.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.right - w)) + 'px';
  pop.style.top = (r.bottom + 10) + 'px';
}
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.lp-pop, [aria-haspopup]')) for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true;
});

const PIN_FILL = ['#c8d7e6', '#dbe6da', '#e2dbea', '#f4e2d4', '#d6e7e4'];
function pinSVG(v, i) {
  const f = (CARDS[v.id] && CARDS[v.id].tint) || PIN_FILL[i % 5];
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#b8734a"/><circle cx="32" cy="32" r="26.5" fill="${f}"/>
  <circle cx="44" cy="22" r="5" fill="#fbf4ea"/><path d="M8 47 L22 28 L28 35 L36 20 L56 47 Z" fill="#5f6b7a"/><path d="M36 20 L31.5 28.5 L35 27 L37.5 30 L40 26.5 L42.6 29 Z" fill="#fbf9f4"/>
  <path d="M22 28 L19 32 L22.5 31 L24 33.5 Z" fill="#fbf9f4"/><path d="M8 47 Q32 41 56 47 L56 49 Q32 55 8 49Z" fill="#b8734a" opacity=".85"/>
  <circle cx="32" cy="32" r="28.2" fill="none" stroke="#fbf4ea" stroke-width="1" stroke-dasharray="1.5 3"/></svg>`;
}

// ---------- contours (drawn on the map) ----------
const topoXY = (lon, lat) => { const [w0, s0, e0, n0] = TOPO.bbox;
  return [(lon - w0) / (e0 - w0) * TOPO.w, (mercN(n0) - mercN(lat)) / (mercN(n0) - mercN(s0)) * TOPO.h]; };
function parseTopo() {
  const out = [];
  for (const L in TOPO.levels) for (const d of TOPO.levels[L]) {
    const m = d.match(/^M(-?\d+) (-?\d+)l(.*)$/); if (!m) continue;
    let x = +m[1], y = +m[2]; const pts = [x / 2, y / 2], nums = m[3].match(/-?\d+/g) || [];
    for (let i = 0; i + 1 < nums.length; i += 2) { x += +nums[i]; y += +nums[i + 1]; pts.push(x / 2, y / 2); }
    out.push({ L: +L, pts });
  }
  return out;
}
// ---------- the opening: the cabin window (src/cabin.js), then the map ----------
// the map waits underneath; the clouds part onto this view only once it has drawn
const startCam = Cabin.startCam;
// where the slow opening drift ends: a little closer and a little north, toward the peaks
function driftCam() { const c = startCam(); return { ...c, center: [c.center[0], c.center[1] + 0.25], zoom: c.zoom + 0.15 }; }
// Under the clouds, put the map on the opening view and let every tile of it draw before they part
let warmed = false, warming = null;
function warmOpen(taken = () => false) {   // taken: the visitor has the map in hand already, leave it where it is
  if (warming) return warming;
  return (warming = (async () => {
    for (let i = 0; i < 150 && (typeof map === 'undefined' || !map); i++) await new Promise((r) => setTimeout(r, 100));   // MapLibre may still be loading
    if (typeof map === 'undefined' || !map) { warmed = true; return; }
    await new Promise((r) => ((map.loaded ? map.loaded() : map.isStyleLoaded()) ? r() : map.once('load', r)));
    // Terra's overview is one bundled picture — nothing streams, so there is nothing to "settle". The MapLibre
    // warm loop below waits on map.once('idle'), but Terra fires idle synchronously inside jumpTo (before the
    // listener attaches) and would only fall through its 6 s timeouts (~17-30 s of grey). Flip warmed as soon
    // as the mosaic is up; the clouds then part onto a complete overview with no wait.
    if (map.isTerra) {
      if (!taken()) try { map.jumpTo(startCam()); } catch (e) {}
      for (let i = 0; i < 120 && !(map.areTilesLoaded && map.areTilesLoaded()); i++) await new Promise((r) => setTimeout(r, 40));
      warmed = true; return;
    }
    const tilesIn = () => !map.areTilesLoaded || map.areTilesLoaded(), still = () => !map.isMoving || !map.isMoving();
    const settle = (ms) => new Promise((res) => { let d = false; const f = () => { if (!d) { d = true; res(); } }; map.once('idle', f); setTimeout(f, ms); });
    // load the end of the drift first, then the start, so both stay in the tile cache; the far peaks sharpen in a second pass
    // once the near ground's heights are known, so each view settles until nothing new arrives
    if (!Cabin.open && !taken()) try { map.jumpTo(startCam()); } catch (e) {}
    for (const cam of [driftCam, startCam]) {
      if (!Cabin.open) break;
      try { map.jumpTo(cam()); } catch (e) { break; }
      for (let i = 0; i < 3; i++) { await settle(6000); await new Promise((r) => setTimeout(r, 900)); if (tilesIn() && still()) { await settle(1500); if (tilesIn()) break; } }
    }
    warmed = true;
  })());
}
function mapReady(t0, now = true) {
  warming = null; warmed = false; if (now) setTimeout(warmOpen, 0);   // on the way back the cabin starts it, once the map is out of sight
  return () => {
    if (performance.now() - t0 > 30000) return true;   // a cap, so a slow network never keeps the clouds closed for good
    if (typeof map !== 'undefined' && map) { try { return warmed && map.isStyleLoaded() && map.areTilesLoaded(); } catch (e) { return true; } }
    return !!document.querySelector('#map .card') || !window.maplibregl && performance.now() - t0 > 4000;
  };
}
// sound is on by default, but a browser only lets it start on a tap or a key, so the first one starts it
function wakeSound(swell) {
  const wake = () => { for (const ev of ['pointerdown', 'keydown', 'touchend']) removeEventListener(ev, wake, true); if (!Sound.wasOff()) Sound.setOn(true, { swell }); };
  for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, wake, true);
}
function runCabin() {
  try { if (typeof map !== 'undefined' && map) map.jumpTo(startCam()); } catch (e) {}
  wakeSound(true);
  Cabin.run(mapReady(performance.now()), () => { try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) {} reveal(); }, () => Sound.bowl());
}
// a later visit opens on the map itself; the way back to the window gets ready once the map is up and nobody is touching it
function openOnMap() {
  try { if (typeof map !== 'undefined' && map) map.jumpTo(startCam()); } catch (e) {}
  let taken = false; for (const ev of ['pointerdown', 'wheel', 'keydown']) addEventListener(ev, () => { taken = true; }, { capture: true, once: true, passive: true });
  wakeSound(false); warmOpen(() => taken).then(() => { if (Cabin.open) return; if (taken) openDeepLink(); else reveal(); }); readyFlight();
}
function readyFlight() {
  if (RM || (navigator.connection && navigator.connection.saveData)) return;
  let last = performance.now(); const evs = ['pointerdown', 'pointermove', 'wheel', 'touchmove', 'keydown'], touch = () => { last = performance.now(); };
  for (const ev of evs) addEventListener(ev, touch, { capture: true, passive: true });
  const look = setInterval(() => { if (performance.now() - last < 3000 || document.hidden || Warm.diving || Cabin.open || $l('home').classList.contains('gone') || !map || (map.isTerra && !map.ready)) return;
    clearInterval(look); for (const ev of evs) removeEventListener(ev, touch, true); Descent.prepare(map); }, 500);
}
// the way back: the wordmark on the map. The camera flies back to the window and its frame closes round the view
// (or, where nothing can fly, clouds close over the map and the window pulls back out of them).
function backToCabin() {
  if (Cabin.open || Warm.diving || !$l('home') || $l('home').classList.contains('gone')) return;
  if (map && map.isTerra) map.suppressDetail(false);
  closeCard(); const c = $l('lp-coach'); if (c) c.remove();
  for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true;
  Sound.tick();
  try { if (map) map.stop(); } catch (e) {}   // the drift ends; warmOpen puts the map back on the whole range once it is out of sight
  Cabin.run(mapReady(performance.now(), false), () => reveal(), () => {}, { back: true, arrived: warmOpen });
}

// ---------- as the clouds part: a slow camera move, then two coach marks ----------
function drift() {
  const stop = () => { for (const ev of ['pointerdown', 'wheel', 'keydown', 'touchstart']) removeEventListener(ev, stop, true); document.removeEventListener('visibilitychange', hid);
    if (map.isEasing() && !Glide.raf) map.stop(); };
  const hid = () => { if (document.hidden) stop(); };
  for (const ev of ['pointerdown', 'wheel', 'keydown', 'touchstart']) addEventListener(ev, stop, true);
  document.addEventListener('visibilitychange', hid);
  map.easeTo({ ...driftCam(), duration: 75000, easing: (t) => t, essential: true });   // a slow glide toward the peaks, over ground already loaded under the clouds
}
// a shared link (?vp=<id>, from a v/<id>/ page) opens that viewpoint's postcard once the clouds part
let deepVp = VIEWPOINTS.find(v => v.id === (BACK_VP || qs.get('vp'))) || null;
// ?trek=<id> (a shared trek, or the way back from its film) opens that trek's postcard over the map; the film never autoplays
let deepTrek = qs.get('trek') || null;
function openDeepLink() {
  const t = deepTrek && Treks.TREKS.find(x => x.id === deepTrek); deepTrek = null;
  if (t) { setTimeout(() => Treks.open(t), RM ? 0 : 500); return true; }
  const v = deepVp; deepVp = null; if (v) setTimeout(() => BACK_VP ? diveInto(v) : selectVp(v), RM ? 0 : 500); return !!v; }
function reveal() {
  if (openDeepLink()) return;
  // one continuous shot: the whole range glides very slowly toward the peaks until the first touch, key or wheel
  try { if (typeof map !== 'undefined' && map && !RM) drift(); } catch (e) {}
  let seen = false; try { seen = localStorage.getItem('himalaya-skyline-coached') === '1'; } catch (e) {}
  if (!seen) setTimeout(coach, RM ? 300 : 2600);
}
const COACH = [
  ['Travel the range', matchMedia('(pointer: coarse)').matches ? 'Drag to roam 2,400 km of mountains. Pinch to zoom, and use two fingers to tilt and turn.'
    : 'Drag to roam 2,400 km of mountains. Scroll to zoom. Shift-drag to tilt and turn, and press ? for the keys.',
    '<svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="25" fill="#dfe7ee"/><path d="M14 27h26M27 14v26M18 23l-4 4 4 4M36 23l4 4-4 4M23 18l4-4 4 4M23 36l4 4 4-4" fill="none" stroke="#2f3540" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'],
  ['Open a postcard', 'Tap a glowing viewpoint to see the view from there. Then dive in and name the peaks to win its summit badge.',
    '<svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="25" fill="#f4e2d4"/><circle cx="27" cy="27" r="10" fill="none" stroke="#b8734a" stroke-width="1.6"/><circle cx="27" cy="27" r="16" fill="none" stroke="#b8734a" stroke-width="1" opacity=".5"/><path d="M19 32l6-8 3 4 3-5 5 9z" fill="#2f3540"/></svg>'],
];
function coach(i = 0) {
  let c = $l('lp-coach'); if (!c) { c = document.createElement('div'); c.id = 'lp-coach'; c.setAttribute('role', 'dialog'); document.body.append(c); }
  const [t, p, svg] = COACH[i];
  c.innerHTML = `${svg}<b>${t}</b><p>${p}</p><div class="row"><span class="dots">${COACH.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</span><button class="lp-btn primary" type="button">${i < COACH.length - 1 ? 'Next' : 'Let’s go'}</button></div>`;
  c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
  c.querySelector('button').onclick = () => { Sound.tick(); if (i < COACH.length - 1) coach(i + 1); else { c.remove(); try { localStorage.setItem('himalaya-skyline-coached', '1'); } catch (e) {} } };
}

// ---------- home chrome: summit badges, sound, theme ----------
function addHomeChrome() {
  // no summit counter in the bar (owner, 19 Dec: there will be 200+ places, counting them means nothing); badges live on the pins and postcards
  const bar = document.querySelector('#home .bar'); if (!bar || bar.querySelector('.lp-icons')) return;
  const icons = document.createElement('div'); icons.className = 'lp-icons';
  icons.innerHTML = `<button class="lp-round lp-sound" type="button"></button><button class="lp-round lp-theme" type="button"></button>`;
  bar.append(icons);
  for (const b of document.querySelectorAll('.lp-theme')) { paintThemeBtn(b); b.onclick = () => { if (b.id === 'theme-btn') cyclePanoLook(); else setAppTheme(PREFS.theme === 'dark' ? 'light' : 'dark'); Sound.tick(); }; }
  // the panorama gets a sound button beside "back to the map"
  const tl = document.querySelector('#play .c-tl');
  if (tl && !tl.querySelector('.lp-sound')) { const b = document.createElement('button'); b.className = 'rb lp-sound'; b.type = 'button'; tl.insertBefore(b, tl.children[1] || null); }
  for (const b of document.querySelectorAll('.lp-sound')) b.onclick = () => Sound.toggle();
  Sound.setOn(Sound.on);
}
function toast(html) {
  const t = $l('lp-toast'); t.innerHTML = html; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 4200);
}

// ---------- postcards and the dive ----------
let cardVp = null, cardTrek = null, cardAlt = null;   // cardAlt: the card's second button's trek (viewpoint card) or viewpoint (trek card)
function openCard(v) {
  const c = CARDS[v.id] || {}, m = mainPeak(v), card = $l('lp-card');
  cardVp = v; trekCardMode(null, v);
  if (!Warm.diving) warmViewpoint(v);                           // build the panorama now, while the postcard is read
  const img = $l('lp-img'); img.alt = `The view from ${v.name}`; img.src = c.img || '';
  img.onerror = () => { img.removeAttribute('src'); };
  const ph = $l('lp-photo'); ph.classList.remove('develop'); void ph.offsetWidth; ph.classList.add('develop');
  $l('lp-stamp-h').textContent = fmtM(m[3]);
  card.querySelector('.lp-stamp small').textContent = m[0];
  $l('lp-card-tag').textContent = v.cellName.replace(' · ', ', ');   // sentence case, a comma not a middle dot (design review)
  $l('lp-card-name').textContent = v.short;
  $l('lp-card-meta').textContent = `${v.state} · ${v.peaks.length} peaks to name`;
  $l('lp-card-blurb').textContent = v.blurb;
  const i = ORDER.indexOf(v);
  $l('lp-card-goal').innerHTML = pinSVG(v, i) + (earned(v) ? `<span><b>Badge earned.</b> You named ${v.main} from here.</span>` : `<span>Name <b>${v.main}</b> from here to win this summit badge.</span>`);
  $l('lp-credit').innerHTML = c.file ? `Photo: ${c.credit}, <a href="https://commons.wikimedia.org/wiki/File:${c.file}" target="_blank" rel="noopener">${c.lic}</a>, via Wikimedia Commons; ink-wash filter applied.` : '';
  card.hidden = false; document.body.classList.add('lp-card-open'); card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
  $l('lp-dive-btn').focus({ preventScroll: true });
}
function closeCard() { $l('lp-card').hidden = true; cardVp = null; if (cardTrek) { cardTrek = null; Treks.focus(null); } document.body.classList.remove('lp-card-open'); }
function dismissCard() { closeCard(); markSelected(null); }
$l('lp-card-close').onclick = dismissCard;
// the postcard goes first, then the camera (src/dive.js)
function diveInto(v) { if (Warm.diving) return; closeCard(); return Dive.into(v, mainPeak(v)); }
$l('lp-dive-btn').onclick = () => { if (cardTrek) Treks.fly(cardTrek); else if (cardVp) diveInto(cardVp); };
// share: each viewpoint has a static page (v/<id>/) whose link preview is that viewpoint's title card; it forwards to ?vp=<id>
const shareUrl = (v) => new URL(v ? `v/${v.id}/` : './', location.href.split(/[?#]/)[0]).href;
$l('lp-share').onclick = async () => {
  const v = cardVp, t = cardTrek; if (!v && !t) return; Sound.tick();
  const url = t ? Treks.link(t) : shareUrl(v), title = t ? `${t.name} trek · Himalaya Skyline` : `${v.short} · Himalaya Skyline`,
    text = t ? `Fly the ${t.days}-day ${t.name} trek in 3D, camp by camp.` : `The view from ${v.name}: name ${v.main} and the peaks around it.`;
  if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast(`<span><b>Link copied</b><small>${url.replace(/^https?:\/\//, '')}</small></span>`); }
  catch (e) { prompt('Copy this link', url); }
};
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$l('lp-card').hidden) dismissCard();
  for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true;
});

// hooks into the game: a postcard replaces the viewpoint card, badges follow solved peaks
GameHooks.refreshHome.push(() => { for (const v of VIEWPOINTS) if (vpMarkerEls[v.id]) vpMarkerEls[v.id].classList.toggle('earned', earned(v)); paintRoute(); });
const INK_ON = !reduced && (!TEST_HOOKS || /[?&]ink(=|&|$)/.test(location.search));   // off with "reduce motion"; tests ask for it
GameHooks.selectVp = function (v) {
  if (innerWidth < 640) setGrid(false);
  markSelected(v);
  if (map) map.flyTo({ center: [v.lon, v.lat], zoom: 7.2, pitch: 45, bearing: 0, duration: reduced ? 0 : 2400, curve: 1.25, minZoom: 5.2, easing: glideIO, essential: true,
    offset: innerWidth > 640 ? [-Math.min(220, innerWidth * .16), 0] : [0, -Math.round(innerHeight * .22)] });
  if (map && map.inkAt && INK_ON && mapContoursOn()) map.inkAt([v.lon, v.lat]);   // the lines round the picked place darken like wet ink, then dry (Terra only)
  openCard(v); Sound.chime();
};
// The same, by itself, when the mouse passes over a peak or a finger lands on one: every peak the panoramas name, and the viewpoints.
// It shows no name, so it gives nothing away to the quiz.
if (INK_ON) (() => {
  const spots = new Map(); for (const v of VIEWPOINTS) { spots.set(v.id, [v.lon, v.lat]); for (const p of v.peaks) spots.set(p[0], [p[2], p[1]]); }
  const REACH = 24, GAP = 350, home = $l('home'); let over = null, at = -1e9, ev = null, again = 0, press = 0, from = null;   // px round a peak; ms between two starts
  const look = () => { const e = ev; ev = null; if (!e || !map || !map.inkAt || !map.ready || !mapContoursOn() || map.anim || map._flight || map.getZoom() > 8.2) return;   // no contour lines in the dark or closer in, so no ink
    const b = map.canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let hit = null, near = REACH;
    for (const [id, ll] of spots) { const p = map.project(ll), d = Math.hypot(p.x - x, p.y - y); if (d < near) { near = d; hit = id; } }
    // peaks a few pixels apart count as one: nothing new until the pointer has left the last one
    if (hit === over) return;
    if (hit && over) { const p = map.project(spots.get(over)); if (Math.hypot(p.x - x, p.y - y) < REACH) return; }
    if (!hit) { over = null; return; }
    const now = performance.now(); if (now - at < GAP) { clearTimeout(again); again = setTimeout(() => { if (!ev) { ev = e; look(); } }, GAP - now + at + 10); return; }   // a fast sweep starts one now and then, and the peak it ends on
    over = hit; at = now; map.inkAt(spots.get(hit), { px: 95 }); };
  const see = (e) => { clearTimeout(again); if (!map || !map.canvas || !(e.target === map.canvas || e.target.closest && e.target.closest('.vp-marker'))) return; if (!ev) requestAnimationFrame(look); ev = e; };
  home.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) see(e); }, { passive: true });
  // a finger: a tap or a short rest on a peak, not the start of a drag or a pinch
  home.addEventListener('pointerdown', (e) => { clearTimeout(press); clearTimeout(again); if (e.pointerType === 'mouse' || !e.isPrimary) return; from = e; press = setTimeout(() => { over = null; see(e); }, 140); }, { passive: true });
  home.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' && from && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > 8) clearTimeout(press); }, { passive: true });
  GameHooks.enterVp.push(() => { clearTimeout(press); clearTimeout(again); if (map && map.inkOff) map.inkOff(); });   // the panorama is on top now
})();
// ---------- treks: a Treks button, an optional trail layer, and a trek postcard that flies into the 3D film ----------
// Owner, 13 Dec: a labelled Treks button plus trails on the map; trails sit behind a switch that is OFF by default.
// A trek's postcard always shows its own trail (in copper) while it is open. "Fly-In" glides down to the
// trailhead and dissolves into the film's own opening frame (its poster), so the page change reads as one cut.
const TREKS = [
  { id: 'pangarchulla', name: 'Pangarchulla', region: 'Garhwal Himalaya · Tugasi route', vp: 'pangarchulla', dir: 'assets/treks/pangarchulla/',
    days: 6, km: 26.6, climb: 2744, top: 4590, start: [79.5712, 30.5519], frame: { center: [79.60, 30.485], zoom: 10.4 }, head: { zoom: 11.6, pitch: 66, bearing: 196 },
    blurb: 'From Joshimath through oak and birch to Khulara, a day on Kuari Pass, then a 3 AM climb to the summit at first light.' },
];
// Owner, 19 Dec: Dive in and Fly-In sit side by side on ONE postcard (no second card to open first). A viewpoint
// with a trek film shows [Dive in] [Fly-In]; a trek's postcard shows [Fly-In] [Dive in] when it ends on a viewpoint.
// The film button is named "Fly-In" and shows only where a film exists (owner, 19 Dec).
function trekCardMode(t, v) {
  const card = $l('lp-card'), alt = $l('lp-alt-btn');
  cardTrek = t; card.classList.toggle('trek', !!t); Flags.show(!t && !!v && earned(v));   // prayer flags across a won card
  $l('lp-dive-btn').textContent = t ? 'Fly-In' : 'Dive in';   // owner, 19 Dec: the film button is called "Fly-In"
  cardAlt = t ? (VIEWPOINTS.find(x => x.id === t.vp) || null) : (v && TREKS.find(x => x.vp === v.id)) || null;
  alt.hidden = !cardAlt;
  if (!cardAlt) return;
  if (t) { alt.textContent = 'Dive in'; alt.title = `Dive in to the view from ${cardAlt.short}`; if (!Warm.diving) warmViewpoint(cardAlt); }   // build the panorama while the card is read
  else { alt.innerHTML = `${TREK_SVG}<span>Fly-In</span>`; alt.title = `Fly-In: the ${cardAlt.days}-day ${cardAlt.name} trek as a 3D film`; }
}
$l('lp-alt-btn').onclick = () => {
  const a = cardAlt; if (!a) return; Sound.tick();
  if (cardTrek) diveInto(a); else Treks.fly(a);
};
const TREK_SVG = '<svg class="trek-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5c3.4 0 4-4 7.2-4s3.4 2.6 6.3.4" stroke-dasharray="0.1 3"/><path d="M12.6 12.4 16.8 5l4.2 7.4z" fill="currentColor" stroke-width="1.2"/><path d="M16.8 5V2.4l2.4 1-2.4 1" stroke-width="1.3"/></svg>';
const Treks = (() => {
  let on = false; try { on = localStorage.getItem('hs-trails') === '1'; } catch (e) {}
  let focused = null, data = null, loading = null;
  const posterOf = (t) => { let th = PREFS.theme === 'dark' ? 'dark' : null; try { th = th || localStorage.getItem('trek-theme'); } catch (e) {}
    th = ['dark', 'light', 'dawn'].includes(th) ? th : 'dawn'; return { th, src: `${t.dir}poster-${th}-${innerWidth < innerHeight ? 'tall' : 'wide'}.webp` }; };
  // the walking legs of every trek, fetched only when a trail is first shown
  function load() {
    if (data) return Promise.resolve(data); if (loading) return loading;
    return (loading = Promise.all(TREKS.map(t => fetch(t.dir + 'route.geojson').then(r => r.json()).then(g => g.features.map(f => ({ type: 'Feature',
      properties: { trek: t.id, walk: f.properties.mode === 'drive' ? 0 : 1 }, geometry: f.geometry }))).catch(() => []))).then(a => (data = { type: 'FeatureCollection', features: a.flat() })));
  }
  const ink = () => PREFS.theme === 'dark' ? '#e6e9ee' : '#2f3540';
  function paint() {
    if (typeof map === 'undefined' || !map || !map.getLayer || !map.getLayer('hs-treks')) return;
    const show = on || !!focused, f = focused ? focused.id : '';
    for (const id of ['hs-treks', 'hs-treks-road']) map.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none');
    // the open trek in copper and a touch heavier; the rest a faint ink line that only appears once you are close enough to read it
    map.setPaintProperty('hs-treks', 'line-color', focused ? ['case', ['==', ['get', 'trek'], f], '#b8734a', ink()] : ink());
    map.setPaintProperty('hs-treks', 'line-opacity', focused ? ['interpolate', ['linear'], ['zoom'], 5, .5, 8, .95] : ['interpolate', ['linear'], ['zoom'], 6, 0, 7.5, .7]);
    map.setPaintProperty('hs-treks', 'line-width', ['interpolate', ['linear'], ['zoom'], 6, 1.4, 12, focused ? 3.4 : 2.4]);
    map.setPaintProperty('hs-treks-road', 'line-color', ink());
  }
  function addLayers() {
    if (map.getSource('hs-treks')) return paint();
    map.addSource('hs-treks', { type: 'geojson', data: data || { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'hs-treks-road', type: 'line', source: 'hs-treks', filter: ['==', ['get', 'walk'], 0], layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'none' },
      paint: { 'line-color': ink(), 'line-width': 1.3, 'line-dasharray': [.2, 2.4], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0, 10, .45] } });
    map.addLayer({ id: 'hs-treks', type: 'line', source: 'hs-treks', filter: ['==', ['get', 'walk'], 1], layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'none' },
      paint: { 'line-color': ink(), 'line-width': 2, 'line-opacity': .6 } });
    paint();
  }
  function ready() {
    if (typeof map === 'undefined' || !map) return setTimeout(ready, 250);
    const go = () => { addLayers(); if (on) show(); };
    if (map.isStyleLoaded()) go(); else map.once('load', go);
    new MutationObserver(paint).observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
  }
  function show() { return load().then(d => { const s = map && map.getSource && map.getSource('hs-treks'); if (s) s.setData(d); paint(); }); }
  function setOn(v) { on = !!v; try { localStorage.setItem('hs-trails', on ? '1' : '0'); } catch (e) {} if (on) show(); else paint(); renderPop(); }
  function focus(t) { focused = t; if (t) show(); else { paint(); if (!fly.busy) urlTrek(null); } }
  // warm the film while the postcard is read: its poster (the first frame) and the two height files it needs first
  function warm(t) {
    const p = posterOf(t); const im = new Image(); im.src = p.src;
    let slow = false; try { slow = navigator.connection && navigator.connection.saveData; } catch (e) {}
    if (!slow) for (const f of ['heights-near.webp', 'heights-far.webp', 'flythrough.html']) fetch(t.dir + f, { priority: 'low' }).catch(() => {});
  }
  function open(t) {
    for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true;
    dismissCard();
    if (innerWidth < 640) setGrid(false);
    focus(t); warm(t);
    if (map) map.flyTo({ ...t.frame, pitch: 50, bearing: 0, duration: reduced ? 0 : 2600, curve: 1.3, easing: glideIO, essential: true,   // the trail sits clear of the postcard
      offset: innerWidth > 640 ? [-Math.min(300, innerWidth * .2), 0] : [0, -Math.round(innerHeight * .24)] });
    const card = $l('lp-card'), img = $l('lp-img');
    trekCardMode(t); cardVp = null;
    img.alt = `First light from the summit of ${t.name}`; img.src = `${t.dir}card-${posterOf(t).th}.webp`; img.onerror = () => { img.removeAttribute('src'); };
    const ph = $l('lp-photo'); ph.classList.remove('develop'); void ph.offsetWidth; ph.classList.add('develop');
    $l('lp-stamp-h').textContent = fmtM(t.top); card.querySelector('.lp-stamp small').textContent = 'summit';
    $l('lp-card-tag').textContent = t.region.replace(' · ', ', ');
    $l('lp-card-name').textContent = `${t.name} trek`;
    $l('lp-card-meta').textContent = `${t.days} days · ${t.km} km on foot · ${fmtM(t.climb)} m of climbing`;
    $l('lp-card-blurb').textContent = t.blurb;
    $l('lp-card-goal').innerHTML = `${TREK_SVG}<span>A short 3D film, day by day: your camps, the pass and the peaks around you.</span>`;
    $l('lp-credit').textContent = 'Trail © OpenStreetMap contributors · heights: AWS Terrain Tiles';
    card.hidden = false; document.body.classList.add('lp-card-open'); card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
    $l('lp-dive-btn').focus({ preventScroll: true }); Sound.chime();
    urlTrek(t);
  }
  const link = (t) => { const u = new URL(location.href.split(/[?#]/)[0]); u.searchParams.set('trek', t.id); return u.href; };
  // the address follows the open trek postcard (other parameters such as ?engine=terra stay), so a reload or a copied link lands back on it
  const urlTrek = (t) => { try { const u = new URL(location.href); if (t) u.searchParams.set('trek', t.id); else u.searchParams.delete('trek');
    if (u.href !== location.href) history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) {} };
  // Fly-In: down to the trailhead, then the film's own first frame fades up over the map and the film page takes over
  // From the panorama (owner, 19 Dec: "fly in even from the panorama view") there is no map move: the film's first frame
  // fades straight up over the view, and Back from the film returns to the same panorama.
  function fly(t, fromPano) {
    if (fly.busy) return; fly.busy = true;
    const p = posterOf(t), v = $l('trek-veil'); v.style.backgroundImage = `url("${p.src}")`;
    const url = `${t.dir}flythrough.html?from=map${fromPano ? '&back=pano' : ''}${PREFS.theme === 'dark' ? '&theme=dark' : ''}`;   // back=pano: the film's back button says "Back to the panorama"
    const fast = reduced || RM;
    fly.fromPano = !!fromPano;
    if (fly.fromPano) {
      focused = t; Sound.swell(.6); warm(t);
      try { sessionStorage.setItem('hs-pano-back', CUR.def.id); } catch (e) {}
      requestAnimationFrame(() => v.classList.add('on'));
      setTimeout(() => { location.href = url; }, fast ? 450 : 1000);
      return;
    }
    closeCard(); focus(t); Sound.swell(.6);
    try { if (map) map.flyTo({ center: t.start, ...t.head, duration: fast ? 0 : 2400, curve: 1.2, easing: glideIO, essential: true }); } catch (e) {}
    setTimeout(() => v.classList.add('on'), fast ? 0 : 1500);
    setTimeout(() => { location.href = url; }, fast ? 250 : 2450);
  }
  // back from the film (the browser keeps this page as it was): the veil lifts off the trailhead and the camera rises to the trek
  addEventListener('pageshow', (e) => {
    const v = $l('trek-veil'); if (!v || !v.classList.contains('on')) return; fly.busy = false;
    if (fly.fromPano) { fly.fromPano = false; try { sessionStorage.removeItem('hs-pano-back'); } catch (e) {} focused = null; requestAnimationFrame(() => v.classList.remove('on')); return; }   // back into the same panorama
    const t = TREKS.find(x => x === focused) || TREKS[0];
    requestAnimationFrame(() => { v.classList.remove('on'); setTimeout(() => open(t), reduced ? 0 : 500); });
  });
  // the Treks button and its little list, with the trails switch
  function renderPop() {
    const pop = $l('lp-treks'); if (!pop) return;
    pop.innerHTML = '<p class="pop-title">Treks</p>' + TREKS.map(t => `<button type="button" class="tk" data-id="${t.id}"><img alt="" src="${t.dir}card-dawn.webp"><span><b>${t.name}</b><small>${t.days} days · ${t.km} km · ${fmtM(t.top)} m</small></span></button>`).join('') +
      `<div class="tk-sw"><span>Show trails on the map</span><button type="button" role="switch" aria-checked="${on}" aria-label="Show trails on the map"><i></i></button></div>`;
    for (const b of pop.querySelectorAll('.tk')) b.onclick = () => { Sound.tick(); open(TREKS.find(t => t.id === b.dataset.id)); };
    pop.querySelector('[role=switch]').onclick = (e) => { e.stopPropagation(); Sound.tick(); setOn(!on); };
  }
  function addButton() {
    const bar = document.querySelector('#home .bar'); if (!bar || $l('lp-treks-chip')) return;
    const chip = document.createElement('button'); chip.className = 'lp-chip'; chip.id = 'lp-treks-chip'; chip.type = 'button';
    chip.setAttribute('aria-haspopup', 'true'); chip.title = 'Treks: fly a whole trek in 3D'; chip.innerHTML = `${TREK_SVG}<span>Treks</span>`;
    bar.insertBefore(chip, bar.querySelector('.lp-icons'));
    renderPop(); chip.onclick = (e) => { renderPop(); togglePop($l('lp-treks'), e.currentTarget); if (!$l('lp-treks').hidden) Sound.tick(); };
  }
  // the panorama's round trek button: shown only on a viewpoint where a trek ends
  const panoTrek = () => (CUR && TREKS.find(x => x.vp === CUR.def.id)) || null;
  GameHooks.enterVp.push((def) => { const b = $l('trek-btn'), t = TREKS.find(x => x.vp === def.id); if (!b) return;
    b.hidden = !t; if (t) b.title = `Fly-In: the ${t.days}-day ${t.name} trek to this summit as a 3D film`; });
  if ($l('trek-btn')) $l('trek-btn').onclick = () => { const t = panoTrek(); if (t) { Sound.tick(); fly(t, true); } };
  return { TREKS, open, fly, focus, setOn, link, addButton, ready, isOn: () => on };
})();
if (TEST_HOOKS) window.__treks = Treks;
let solveWasEarned = true;
GameHooks.beforeSolve.push(() => { const v = CUR && CUR.def; solveWasEarned = v ? earned(v) : true; });
GameHooks.afterSolve.push(() => {
  const v = CUR && CUR.def;
  if (v && !solveWasEarned && earned(v)) {
    toast(`${pinSVG(v, ORDER.indexOf(v))}<span><b>Summit badge</b><small>${v.short}: you named ${v.main}.</small></span>`);
    Sound.chime(); setTimeout(() => Sound.bowl(), 400);
  }
});
GameHooks.goHome.push(() => closeCard());

// the map: a dashed copper route through the viewpoints, and a click on open ground closes the postcard
(function whenMap() {
  if (typeof map === 'undefined' || !map) return setTimeout(whenMap, 200);
  const add = () => {
    if (map.getSource('lp-route')) return;
    const pts = ORDER.map(v => [v.lon, v.lat]), line = [];
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]], mid = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + Math.abs(b[0] - a[0]) * .12];
      for (let k = 0; k <= 24; k++) { const t = k / 24; line.push([(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * mid[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * mid[1] + t * t * b[1]]); }
    }
    // the loader's contours, laid on the atlas so the map reads like the loading screen; they fade as the terrain's own detail takes over
    const [w0, s0, e0, n0] = TOPO.bbox, ny = mercN(n0), sy = mercN(s0);
    const toLL = (x, y) => [w0 + x / TOPO.w * (e0 - w0), (2 * Math.atan(Math.exp(ny - y / TOPO.h * (ny - sy))) - Math.PI / 2) * 180 / Math.PI];
    const feats = parseTopo().map(({ L, pts }) => { const c = []; for (let i = 0; i < pts.length; i += 2) c.push(toLL(pts[i], pts[i + 1]));
      return { type: 'Feature', properties: { idx: [1200, 3000, 5700].includes(L) ? 1 : 0, dot: [800, 2400, 4200].includes(L) ? 1 : 0 }, geometry: { type: 'LineString', coordinates: c } }; });
    map.addSource('lp-topo', { type: 'geojson', data: { type: 'FeatureCollection', features: feats } });
    const before = map.getLayer('rivers-casing') ? 'rivers-casing' : undefined;
    const fade = (a, b = a) => { const v = (k) => (a === b ? a * k : ['case', ['==', ['get', 'idx'], 1], a * k, b * k]); return ['interpolate', ['linear'], ['zoom'], 3.5, v(1), 6.5, v(.75), 8.2, 0]; };
    map.addLayer({ id: 'lp-topo', type: 'line', source: 'lp-topo', filter: ['==', ['get', 'dot'], 0], layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#544840', 'line-opacity': fade(.85, .5), 'line-width': ['case', ['==', ['get', 'idx'], 1], 1.4, .75] } }, before);
    map.addLayer({ id: 'lp-topo-dots', type: 'line', source: 'lp-topo', filter: ['==', ['get', 'dot'], 1], layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#544840', 'line-opacity': fade(.5), 'line-width': .8, 'line-dasharray': [1, 2.6] } }, before);
    applyMapContours();   // respect the Contours switch for the map's topo lines from the start
    map.addSource('lp-route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } } });
    // owner, 13 Dec: no orange route line across the map (it served no purpose); the layer stays, hidden, for the dive's fade
    map.addLayer({ id: 'lp-route', type: 'line', source: 'lp-route', layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'none' },
      paint: { 'line-color': '#b8734a', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.6, 9, 3], 'line-dasharray': [2, 2.2], 'line-opacity': .85 } });
  };
  if (map.isStyleLoaded()) add(); else map.once('load', add);
  map.on('click', () => { if (!$l('lp-card').hidden) dismissCard(); });
  // Pins stay pinned (owner, 18 Dec: "keep them fixed in place ... treat them how Google Maps does"): every icon sits
  // exactly on its ground spot at one small screen size and never slides. When two would overlap (Pangarchulla and
  // Kausani are 65 km apart, a few pixels at the overview), the one that matters less tucks into a small dot on its own
  // spot and drops its name, like a lower-ranked place on Google Maps; zooming in pulls them apart and it opens again.
  // Rank: the selected pin (it never tucks, see css/landing.css), then high viewpoints before towns. A tucked pin opens only once it is clear by TUCK_GAP
  // more pixels, so a pin on the edge of a clash does not flicker.
  const RANK = ['kalapatthar', 'pangarchulla', 'abc', 'gulmarg', 'tigerhill', 'kausani'], TUCK_GAP = 10;
  let dq = 0;
  const declutter = () => {
    dq = 0; const placed = [];
    const order = VIEWPOINTS.slice().sort((a, b) => (b === selected) - (a === selected) || RANK.indexOf(a.id) - RANK.indexOf(b.id));
    for (const v of order) {
      const el = vpMarkerEls[v.id]; if (!el) continue;
      const p = map.project([v.lon, v.lat]), w = el.offsetWidth, h = el.offsetHeight, was = el.classList.contains('tucked'), m = was ? TUCK_GAP : 0;
      const box = { x: p.x - w / 2 - m, y: p.y - h - m, w: w + 2 * m, h: h + 2 * m };
      const hit = placed.some(b => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y);
      el.classList.toggle('tucked', hit);
      if (!hit) placed.push({ x: p.x - w / 2, y: p.y - h, w, h });
    }
  };
  map.on('move', () => { if (!dq) dq = requestAnimationFrame(declutter); });
  map.once('idle', declutter); declutter();
  // the route strip sits bottom-centre, so the credits start folded into the (i) button
  map.once('idle', () => { const at = document.querySelector('#home .maplibregl-ctrl-attrib'); if (at) at.classList.remove('maplibregl-compact-show'); });
})();

// ---------- the route strip ----------
const ARROW = (d) => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
function buildRoute() {
  const home = $l('home'); if (!home || $l('lp-route')) return;
  const nav = document.createElement('nav'); nav.id = 'lp-route'; nav.setAttribute('aria-label', 'Route stops, west to east');
  nav.innerHTML = `<button class="lp-rt-arrow" type="button" data-step="-1" aria-label="Previous stop">${ARROW('M15 5l-7 7 7 7')}</button><ol>` +
    ORDER.map((v, i) => `<li data-id="${v.id}"><button type="button" title="${v.cellName}"><span class="n">${String(i + 1).padStart(2, '0')}</span><i class="dot"></i><span class="nm">${v.short}</span></button></li>`).join('') +
    `</ol><button class="lp-rt-arrow" type="button" data-step="1" aria-label="Next stop">${ARROW('M9 5l7 7-7 7')}</button>`;
  home.append(nav);
  nav.addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]'); if (li) return selectVp(VIEWPOINTS.find(v => v.id === li.dataset.id));
    const st = e.target.closest('[data-step]'); if (st) step(+st.dataset.step);
  });
}
function step(k) { const i = ORDER.indexOf(selected); selectVp(ORDER[i < 0 ? (k > 0 ? 0 : ORDER.length - 1) : (i + k + ORDER.length) % ORDER.length]); }
function paintRoute() {
  for (const li of document.querySelectorAll('#lp-route li')) { const v = VIEWPOINTS.find(x => x.id === li.dataset.id);
    li.classList.toggle('on', selected === v); li.classList.toggle('earned', earned(v)); li.querySelector('button').setAttribute('aria-current', selected === v ? 'step' : 'false'); }
}
// ---------- keyboard on the map ----------
// Arrows move the map (with Shift they turn and tilt), + and - zoom, N faces north, U looks straight down, 0 shows the
// whole range, [ and ] step along the route stops, ? lists the keys. Inside the route strip the arrows still step.
const KEYS = [['', '← ↑ → ↓', 'Move the map'], ['Shift', '← →', 'Turn'], ['Shift', '↑ ↓', 'Tilt'], ['', '+ −', 'Zoom in and out'], ['Shift', 'drag', 'Turn and tilt with the mouse'],
  ['', 'N', 'Face north'], ['', 'U', 'Look straight down'], ['', '0', 'The whole range'], ['', '[ ]', 'Previous and next stop'], ['', 'Esc', 'Close'], ['', '?', 'These keys']];
function toggleKeys() {
  let k = $l('lp-keys');
  if (!k) { k = document.createElement('div'); k.className = 'lp-pop'; k.id = 'lp-keys'; k.setAttribute('role', 'dialog'); k.setAttribute('aria-label', 'Keyboard shortcuts'); k.hidden = true;
    k.innerHTML = '<p class="pop-title">Keys</p><dl>' + KEYS.map(([m, ks, what]) => `<div><dt>${m ? `<kbd>${m}</kbd><i>+</i>` : ''}${ks.split(' ').map(x => `<kbd>${x}</kbd>`).join('')}</dt><dd>${what}</dd></div>`).join('') + '</dl>';
    document.body.append(k); }
  const open = k.hidden; for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true; k.hidden = !open;
}
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, [contenteditable]')) return;
  if (!$l('home') || $l('home').classList.contains('gone') || Warm.diving || Cabin.open || typeof map === 'undefined' || !map) return;
  const k = e.key, inRoute = e.target.closest('#lp-route');
  if (inRoute && (k === 'ArrowLeft' || k === 'ArrowRight')) { step(k === 'ArrowRight' ? 1 : -1); return; }
  const P = 120, act = {
    ArrowLeft: () => e.shiftKey ? MapNav.turn(-15) : MapNav.pan(-P, 0), ArrowRight: () => e.shiftKey ? MapNav.turn(15) : MapNav.pan(P, 0),
    ArrowUp: () => e.shiftKey ? MapNav.tilt(10) : MapNav.pan(0, -P), ArrowDown: () => e.shiftKey ? MapNav.tilt(-10) : MapNav.pan(0, P),
    '+': () => MapNav.zoom(0.75), '=': () => MapNav.zoom(0.75), '-': () => MapNav.zoom(-0.75), '_': () => MapNav.zoom(-0.75),
    n: () => MapNav.north(), N: () => MapNav.north(), u: () => MapNav.flat(), U: () => MapNav.flat(), 0: () => MapNav.range(), Home: () => MapNav.range(),
    '[': () => step(-1), ']': () => step(1), '?': toggleKeys,
  }[k];
  if (!act) return;
  e.preventDefault(); act();
});

// ---------- start ----------
buildRoute();
const LandingTest = { Sound, openCard, closeCard, earnedCount, SKIP, treks: TREKS };
addHomeChrome();
Treks.addButton(); Treks.ready();
$l('home-brand').onclick = backToCabin;
LandingTest.backToCabin = backToCabin;
LandingTest.cabinView = () => Cabin.view();
LandingTest.startCam = startCam; LandingTest.drift = drift; LandingTest.reveal = reveal;
LandingTest.shareUrl = shareUrl;
if (TEST_HOOKS) window.__landing = LandingTest;
GameHooks.treks.push(...TREKS);   // the exploded view finds a viewpoint's trek here
if (RETURNING) { openOnMap(); return; }
if (BACK_VP) readyFlight();
if (SKIP) { if (deepVp || deepTrek) warmOpen().then(openDeepLink); return; }
runCabin();
})();
