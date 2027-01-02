// The search on the map: a hike, a peak, a village, a pass, a lake or coordinates; the panorama opens as if one stood there.
// (Owner, 27 Dec 2026.) The names are ours alone (assets/data/places.json, made by tools/names/places.py, about 370 KB packed), loaded
// when the field is first touched: what one types never leaves the phone, and the opening does not wait for it.
const Search = (() => {
  const BOX = { s: 26.4, n: 37.2, w: 71.5, e: 97.6 }, SHOWN = 5, M = 111320;
  // the clocks of the range: a village knows its country, any other spot takes the nearest village's
  const CLOCK = { NP: ['Asia/Kathmandu', 5.75], PK: ['Asia/Karachi', 5], CN: ['Asia/Shanghai', 8], BT: ['Asia/Thimphu', 6],
    AF: ['Asia/Kabul', 4.5], TJ: ['Asia/Dushanbe', 5], BD: ['Asia/Dhaka', 6], MM: ['Asia/Yangon', 6.5] };
  let list = null, coming = null, rows = [], at = -1, soon = 0;

  const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ’'ʻ`]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const km = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) * M / 1000;
  const inside = (la, lo) => la >= BOX.s && la <= BOX.n && lo >= BOX.w && lo <= BOX.e;

  function read({ kinds, places }) {
    return places.map((line) => {
      const [name, k, lat, lon, h, last] = line.split(';'), kind = kinds[+k];
      return { name, kind, key: plain(name), lat: +lat, lon: +lon, h: +h, prom: kind === 'Peak' ? +last : 0, land: kind === 'Peak' ? '' : last };
    });
  }
  const load = () => coming || (coming = fetch('assets/data/places.json').then((r) => { if (!r.ok) throw new Error('places.json ' + r.status); return r.json(); })
    .then((j) => (list = read(j))).catch((e) => { coming = null; throw e; }));

  // "27.9881, 86.9250", "27.9881 N 86.9250 E", "27°59'17"N 86°55'31"E", the longitude first or last -> { lat, lon }, or null
  function coordinates(text) {
    const t = text.trim().toUpperCase().replace(/[,;/()]/g, ' '), out = [];
    if (/[^0-9NSEW°º'′’"″”.\s+-]/.test(t)) return null;
    const number = String.raw`([+-]?\d+(?:\.\d+)?)\s*[°º]?\s*(?:(\d+(?:\.\d+)?)\s*['′’]\s*)?(?:(\d+(?:\.\d+)?)\s*(?:["″”]|['′’]{2})\s*)?`, front = /^[NSEW]/.test(t);
    for (const m of t.matchAll(new RegExp(front ? `([NSEW])\\s*${number}` : `()${number}([NSEW])?`, 'g'))) {
      const side = (front ? m[1] : m[5]) || '', size = Math.abs(+m[2]) + (+m[3] || 0) / 60 + (+m[4] || 0) / 3600;
      out.push({ v: size * (m[2][0] === '-' || side === 'S' || side === 'W' ? -1 : 1), side });
    }
    if (out.length !== 2) return null;
    let [a, b] = out;
    if (/[EW]/.test(a.side) || /[NS]/.test(b.side) || (!a.side && !b.side && !inside(a.v, b.v) && inside(b.v, a.v))) [a, b] = [b, a];
    return Math.abs(a.v) <= 90 && Math.abs(b.v) <= 180 ? { lat: a.v, lon: b.v } : null;
  }

  // how far two words are apart in letters (one wrong, missing, extra or swapped letter counts one), or 9 when it is more than max
  function apart(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return 9;
    let p2 = null, p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const c = [i]; let low = i;
      for (let j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (p2 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
        low = Math.min(low, c[j]);
      }
      if (low > max) return 9;
      p2 = p; p = c;
    }
    return p[b.length];
  }
  // the list is in order of importance, so within one group the first found is the one most people mean
  function find(text) {
    const q = plain(text).replace(/^(mt|mount) (?=.)/, ''), groups = [[], [], [], []]; if (!q || !list) return [];
    for (const p of list) {
      const i = p.key.indexOf(q);
      if (i === 0) groups[p.key.length === q.length ? 0 : 1].push(p); else if (i > 0) groups[p.key[i - 1] === ' ' ? 2 : 3].push(p);
    }
    let out = groups.flat().slice(0, 40);
    if (out.length < 3 && q.length > 3) {                                  // nothing much: forgive a slip of the finger
      const max = q.length > 7 ? 2 : 1, near = [];
      for (const p of list) if (!out.includes(p)) {
        const d = Math.min(apart(q, p.key.slice(0, q.length), max), apart(q, p.key, max));
        if (d <= max) near.push([d, p]);
      }
      out = out.concat(near.sort((a, b) => a[0] - b[0]).map((n) => n[1]));
    }
    // the same place twice (a peak and its viewpoint, a hike and its village) stays: the line under the name tells them apart
    return out.slice(0, SHOWN);
  }
  const nearest = (p, kinds, reach) => {
    let best = null, d = reach;
    for (const q of list || []) if (q !== p && kinds.includes(q.kind)) { const e = km(p, q); if (e < d) { d = e; best = q; } }
    return best && { p: best, d };
  };
  function about(p) {
    if (p.kind === 'Hike') return `Hike, its best view${p.h ? ` at ${fmt(p.h)} m` : ''}`;
    const by = nearest(p, ['Town'], 60);
    return [p.kind, p.h && `${fmt(p.h)} m`, by && `${by.d < 1.5 ? 'at' : `${Math.round(by.d)} km from`} ${by.p.name}`].filter(Boolean).join(' · ');
  }

  // the place as the game knows its viewpoints. tops: the named mountains around it, for PeakNames.survey
  function viewpoint(p) {
    const seen = new Set(), peaks = [], from = (la, lo) => azDist(p.lat, p.lon, la, lo)[1];
    const land = p.land || (nearest(p, ['Village', 'Town'], 80) || { p: {} }).p.land;
    for (const v of VIEWPOINTS) for (const pk of v.peaks) if (!seen.has(pk[0])) {
      seen.add(pk[0]); const d = from(pk[1], pk[2]); if (d < 150000 && d > 1500) peaks.push(pk);
    }
    peaks.sort((a, b) => b[3] - a[3]);
    return { id: `at-${p.lat.toFixed(4)}-${p.lon.toFixed(4)}`, place: true, name: p.name, short: p.name, lat: p.lat, lon: p.lon,
      snap: p.kind === 'Peak' ? 400 : p.kind === 'Hike' ? 150 : 40, eyeAdd: 2,
      zone: CLOCK[land] || null, rivers: [], peaks, main: null, tops: (list || []).filter((t) => t.prom && km(p, t) < 149) };
  }
  function go(p) {
    close(); if (Warm.diving) return;
    const def = viewpoint(p), top = def.tops[0];
    return Dive.into(def, def.peaks[0] || (top ? [top.name, top.lat, top.lon, top.h] : ['', p.lat + 0.5, p.lon, 0]));   // where the flight heads until the best view is known
  }

  // ---------- the field ----------
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.6 15.6 20.5 20.5"/></svg>';
  const box = document.createElement('div'); box.id = 'search'; box.setAttribute('role', 'search');
  box.innerHTML = `<label class="se-field">${ICON}${Paper.strip()}<input type="search" id="se-in" placeholder="Place, hike or coordinates" autocomplete="off"
    autocapitalize="off" autocorrect="off" spellcheck="false"
    enterkeyhint="go" role="combobox" aria-label="Search a place, a hike or coordinates" aria-expanded="false" aria-controls="se-list" aria-autocomplete="list">
    <button type="button" class="se-x" aria-label="Clear" hidden><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg></button></label>
    <p class="se-head" hidden></p><div id="se-list" role="listbox" aria-label="Places" hidden></div><button type="button" class="se-trip" hidden></button><p class="se-say" role="status"></p>`;
  const input = box.querySelector('input'), out = box.querySelector('#se-list'), say = box.querySelector('.se-say'), x = box.querySelector('.se-x');
  const head = box.querySelector('.se-head'), keep = box.querySelector('.se-trip');
  const tell = (t) => { say.textContent = t; };
  function mark(i) {
    at = i; [...out.children].forEach((el, k) => el.setAttribute('aria-selected', k === at));
    if (at >= 0) input.setAttribute('aria-activedescendant', 'se-' + at); else input.removeAttribute('aria-activedescendant');
  }
  function show(found) {
    rows = found; out.innerHTML = '';
    found.forEach((p, i) => {
      const el = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small'); el.id = 'se-' + i; el.setAttribute('role', 'option');
      b.textContent = p.name; s.textContent = p.line || about(p); el.append(b, s); el.onclick = () => pick(p); out.append(el);
    });
    out.hidden = !found.length; input.setAttribute('aria-expanded', !!found.length); mark(found.length ? 0 : -1);
    head.hidden = true; offer((found.find((p) => p.kind === 'Hike') || {}).name);
  }
  const pick = (p) => (p.kind === 'Saved' ? openTrip(p.name) : go(p));

  // ---------- a hike for the trail (src/offline.js) ----------
  const title = (t) => { head.textContent = t; head.hidden = false; };
  let hike = null, mine = false;                            // the hike the button speaks about, and whether its own places are open
  // the button under the list: save this hike, or take it off the device
  function offer(name, saved) {
    hike = name; mine = !!saved;
    keep.hidden = !name || !Offline.can || (Offline.has(name) && !saved); keep.disabled = !!Offline.busy; if (keep.hidden) return;
    keep.textContent = Offline.busy ? `Saving ${Offline.busy}…` : saved ? `Remove ${name} from this device` : `Save ${name} for the trail`;
    const plainly = `Save ${name} for the trail`, size = (mb) => { if (!keep.hidden && !keep.disabled && keep.textContent === plainly) keep.textContent = `${plainly} (${mb} MB)`; };
    if (!saved && !Offline.busy) Offline.size(name).then(size, () => {});
    keep.onclick = saved ? () => { keep.disabled = true; Offline.remove(name).then(saves, () => { offer(name, true); tell(`${name} could not be removed. Try again.`); }); } : () => saveTrip(name);
  }
  // an empty field: the hikes on this device
  function saves() {
    const t = Offline.trips; if (input.value.trim() || !box.classList.contains('on')) return;
    show(t.map(({ name }) => ({ name, kind: 'Saved', line: 'Opens without signal' }))); offer(null); if (t.length) title('Saved on this device');
  }
  async function openTrip(name) {
    const list = await Offline.stops(name).catch(() => null); if (!list) { tell('The places of this hike did not load.'); return; }
    show(list); title(name); offer(name, true); out.scrollTop = 0;
  }
  const APPLE = /iPhone|iPad/.test(navigator.userAgent);     // Safari clears what a site keeps after 7 days of use without a visit to it
  async function saveTrip(name) {
    const said = (t) => { if (box.classList.contains('on') && hike === name) tell(t); };       // the person may be looking at another hike by now
    keep.disabled = true; keep.textContent = `Saving ${name}…`;
    try {
      await Offline.save(name, (k, all) => said(`Saving ${name}: ${Math.floor(k / all * 100)}%`));
      const weekly = APPLE ? ' Open it once a week until then, or Safari clears it.' : '';
      said(`${name} is saved. Without signal, open this page and tap the search field.${weekly}`);
    } catch (e) { said(`${name} is not saved yet. ${e.message} Press again and it goes on from here.`); }
    offer(hike, mine);
  }
  function spot(c) {
    const p = { ...c, name: `${c.lat.toFixed(4)}, ${c.lon.toFixed(4)}`, kind: 'Spot', h: 0 }, by = nearest(p, ['Town', 'Village'], 60);
    p.line = by ? `${by.d < 1 ? 'At' : `${Math.round(by.d)} km from`} ${by.p.name}` : 'This exact spot'; return p;
  }
  async function type() {
    const text = input.value; x.hidden = !text; if (!text.trim()) { show([]); tell(''); saves(); return; }
    const c = coordinates(text);
    if (c && !inside(c.lat, c.lon)) { show([]); tell('That is outside the Himalaya.'); return; }
    if (!list) {
      tell('Getting the names…'); const ok = await load().then(() => true, () => false); if (input.value !== text) return;
      if (!ok && !c) { show([]); tell('The names did not load. Check the connection and type again.'); return; }
    }
    if (c) { tell(''); show([spot(c)]); return; }
    const found = find(text); show(found); tell(found.length ? '' : 'No such name in the Himalaya. Coordinates work too: 27.98, 86.92');
  }
  function close() { clearTimeout(soon); input.value = ''; x.hidden = true; show([]); tell(''); input.blur(); box.classList.remove('on'); }
  function open() {
    box.classList.add('on'); for (const f of GameHooks.search) f();
    input.focus({ preventScroll: true }); load().catch(() => {}); saves();
  }
  input.addEventListener('focus', () => { if (!box.classList.contains('on')) open(); });
  input.addEventListener('input', () => { clearTimeout(soon); soon = setTimeout(type, 90); });      // not on every letter: forgiving slips goes through the whole list
  box.addEventListener('focusout', (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget)) close(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (rows.length) mark((at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length); }
    else if (e.key === 'Enter') { e.preventDefault(); clearTimeout(soon); (input.value.trim() ? type() : Promise.resolve()).then(() => { if (rows[at]) pick(rows[at]); }); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  x.onclick = () => { input.value = ''; type(); input.focus(); };
  document.addEventListener('pointerdown', (e) => { if (box.classList.contains('on') && !box.contains(e.target)) close(); });
  $('home').append(box);
  return { find, coordinates, load, viewpoint, go, open, close, get places() { return list; } };
})();
