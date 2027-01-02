// ---------- treks: a Treks button, an optional trail layer, and a trek postcard that flies into the 3D film ----------
// Owner, 13 Dec: a labelled Treks button plus trails on the map; trails sit behind a switch that is OFF by default.
// A trek's postcard always shows its own trail (in copper) while it is open. "Fly-In" glides down to the
// trailhead and dissolves into the film's own opening frame (its poster), so the page change reads as one cut.
// The postcard itself belongs to src/landing.js, which hands it over with Treks.start().
const Treks = (() => {
  const TREKS = [
    { id: 'pangarchulla', name: 'Pangarchulla', region: 'Garhwal Himalaya · Tugasi route', vp: 'pangarchulla', dir: 'assets/treks/pangarchulla/',
      days: 6, km: 26.6, climb: 2744, top: 4590, start: [79.5712, 30.5519], frame: { center: [79.60, 30.485], zoom: 10.4 }, head: { zoom: 11.6, pitch: 66, bearing: 196 },
      blurb: 'From Joshimath through oak and birch to Khulara, a day on Kuari Pass, then a 3 AM climb to the summit at first light.' },
  ];
  GameHooks.treks.push(...TREKS);   // the exploded view finds a viewpoint's trek here
  const TREK_SVG = '<svg class="trek-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5c3.4 0 4-4 7.2-4s3.4 2.6 6.3.4" stroke-dasharray="0.1 3"/><path d="M12.6 12.4 16.8 5l4.2 7.4z" fill="currentColor" stroke-width="1.2"/><path d="M16.8 5V2.4l2.4 1-2.4 1" stroke-width="1.3"/></svg>';
  let on = false; try { on = localStorage.getItem('hs-trails') === '1'; } catch (e) {}
  let focused = null, data = null, loading = null, card = null;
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
    if (!slow) for (const f of ['heights-near.bin', 'heights-far.bin', 'flythrough.html']) fetch(t.dir + f, { priority: 'low' }).catch(() => {});
  }
  function open(t) {
    for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true;
    if (Warm.diving) return;                               // as selectVp
    card.dismiss();
    if (innerWidth < 640) setGrid(false);
    focus(t); warm(t);
    if (map) map.flyTo({ ...t.frame, pitch: 50, bearing: 0, duration: reduced ? 0 : 2600, curve: 1.3, easing: glideIO, essential: true,   // the trail sits clear of the postcard
      offset: innerWidth > 640 ? [-Math.min(300, innerWidth * .2), 0] : [0, -Math.round(innerHeight * .24)] });
    card.open(t, `${t.dir}card-${posterOf(t).th}.webp`);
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
    const p = posterOf(t), v = $('trek-veil'); v.style.backgroundImage = `url("${p.src}")`;
    const url = `${t.dir}flythrough.html?from=map${fromPano ? '&back=pano' : ''}${PREFS.theme === 'dark' ? '&theme=dark' : ''}`;   // back=pano: the film's back button says "Back to the panorama"
    const fast = reduced;
    fly.fromPano = !!fromPano;
    if (fly.fromPano) {
      focused = t; Sound.swell(.6); warm(t);
      try { sessionStorage.setItem('hs-pano-back', CUR.def.id); } catch (e) {}
      requestAnimationFrame(() => v.classList.add('on'));
      setTimeout(() => { location.href = url; }, fast ? 450 : 1000);
      return;
    }
    card.close(); focus(t); Sound.swell(.6);
    try { if (map) map.flyTo({ center: t.start, ...t.head, duration: fast ? 0 : 2400, curve: 1.2, easing: glideIO, essential: true }); } catch (e) {}
    setTimeout(() => v.classList.add('on'), fast ? 0 : 1500);
    setTimeout(() => { location.href = url; }, fast ? 250 : 2450);
  }
  // back from the film (the browser keeps this page as it was): the veil lifts off the trailhead and the camera rises to the trek
  addEventListener('pageshow', (e) => {
    const v = $('trek-veil'); if (!v || !v.classList.contains('on')) return; fly.busy = false;
    if (fly.fromPano) { fly.fromPano = false; try { sessionStorage.removeItem('hs-pano-back'); } catch (e) {} focused = null; requestAnimationFrame(() => v.classList.remove('on')); return; }   // back into the same panorama
    const t = TREKS.find(x => x === focused) || TREKS[0];
    requestAnimationFrame(() => { v.classList.remove('on'); setTimeout(() => open(t), reduced ? 0 : 500); });
  });
  // the list opens on demand; a press anywhere else closes it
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
  // the Treks button and its little list, with the trails switch
  function renderPop() {
    const pop = $('lp-treks'); if (!pop) return;
    pop.innerHTML = '<p class="pop-title">Treks</p>' + TREKS.map(t => `<button type="button" class="tk" data-id="${t.id}"><img alt="" src="${t.dir}card-dawn.webp"><span><b>${t.name}</b><small>${t.days} days · ${t.km} km · ${fmtM(t.top)} m</small></span></button>`).join('') +
      `<div class="tk-sw"><span>Show trails on the map</span><button type="button" role="switch" aria-checked="${on}" aria-label="Show trails on the map"><i></i></button></div>`;
    for (const b of pop.querySelectorAll('.tk')) b.onclick = () => { Sound.tick(); open(TREKS.find(t => t.id === b.dataset.id)); };
    pop.querySelector('[role=switch]').onclick = (e) => { e.stopPropagation(); Sound.tick(); setOn(!on); };
  }
  function addButton() {
    const bar = document.querySelector('#home .bar'); if (!bar || $('lp-treks-chip')) return;
    const chip = document.createElement('button'); chip.className = 'lp-chip'; chip.id = 'lp-treks-chip'; chip.type = 'button';
    chip.setAttribute('aria-haspopup', 'true'); chip.title = 'Treks: fly a whole trek in 3D'; chip.innerHTML = `${TREK_SVG}<span>Treks</span>`;
    bar.insertBefore(chip, bar.querySelector('.lp-icons'));
    renderPop(); chip.onclick = (e) => { renderPop(); togglePop($('lp-treks'), e.currentTarget); if (!$('lp-treks').hidden) Sound.tick(); };
  }
  // the panorama's round trek button: shown only on a viewpoint where a trek ends
  const panoTrek = () => (CUR && TREKS.find(x => x.vp === CUR.def.id)) || null;
  GameHooks.enterVp.push((def) => { const b = $('trek-btn'), t = TREKS.find(x => x.vp === def.id); if (!b) return;
    b.hidden = !t; if (t) b.title = `Fly-In: the ${t.days}-day ${t.name} trek to this summit as a 3D film`; });
  if ($('trek-btn')) $('trek-btn').onclick = () => { const t = panoTrek(); if (t) { Sound.tick(); fly(t, true); } };
  // the landing hands over its postcard once its own part of the page stands: { open(trek, picture), close(), dismiss() }
  function start(postcard) { card = postcard; addButton(); ready(); }
  return { TREKS, ICON: TREK_SVG, open, fly, focus, setOn, link, start };
})();
if (TEST_HOOKS) window.__treks = Treks;
