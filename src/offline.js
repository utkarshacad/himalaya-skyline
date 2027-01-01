// Works without signal (owner, 27 Dec 2026): save a hike at home, open the panoramas along it on the trail. The search offers it
// (src/search.js). Saving keeps two things on the device: the site itself, which sw.js hands back when there is no connection, and the
// terrain tiles around every place of the hike, in the store the map and the panorama use anyway (src/tiles.js).
//   Offline.trips                 -> [{ name, tiles }] the hikes on this device
//   Offline.stops(name)           -> the hike's places, as the search knows places; the best view first
//   Offline.size(name)            -> about how many megabytes that is
//   Offline.save(name, tell)      -> saves it; tell(done, all) as it goes. Broken off, it goes on from there the next time
//   Offline.remove(name)          -> takes it off the device again, but for the tiles another saved hike needs
const Offline = (() => {
  const KEY = 'hs-trips', SHELL = 'hs-shell-', READY = '__ready', FRESH = 864e5, LINES = 8;
  // what the page fetches after its start, or only in some cases, stands in this list: everything else is found in the page itself
  const LATE = 'assets/data/offline-files.json';
  const can = 'serviceWorker' in navigator && 'caches' in window && window.isSecureContext;
  let busy = null, hikes = null;
  // read anew every time, and changed by one tab at a time: another tab may have saved a hike meanwhile
  const trips = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  const note = (list) => localStorage.setItem(KEY, JSON.stringify(list));
  const alone = (fn) => (navigator.locks ? navigator.locks.request(KEY, fn) : fn());
  const has = (name) => trips().some((t) => t.name === name);

  async function stops(name) {
    const list = await Search.load();
    if (!hikes) hikes = (await fetch('assets/data/trek-stops.json').then((r) => { if (!r.ok) throw new Error('trek-stops.json ' + r.status); return r.json(); })).hikes;
    const best = list.find((p) => p.kind === 'Hike' && p.name === name);
    return [...(best ? [{ ...best, line: `Best view${best.h ? ` · ${fmt(best.h)} m` : ''}` }] : []),
      ...(hikes[name] || []).map(([nm, lat, lon, h]) => ({ name: nm, kind: 'Stop', lat, lon, h, land: '', prom: 0, line: `${fmt(h)} m` }))];
  }
  async function tilesOf(name) {
    const all = new Map();
    for (const p of await stops(name)) for (const t of panoTiles(p.lat, p.lon).jobs) all.set(`${t.z}/${t.tx}/${t.ty}`, t);
    return all;
  }
  // about how many megabytes saving it takes: a tile is some 75 KB, the site 4.6 MB
  const size = async (name) => Math.ceil((await tilesOf(name)).size * 0.075 + (trips().length ? 0 : 4.6));
  async function each(items, fn) { const q = [...items]; await Promise.all(Array.from({ length: LINES }, async () => { while (q.length) await fn(q.shift()); })); }

  // ---------- the copy of the site ----------
  const copies = async () => (await caches.keys()).filter((n) => n.startsWith(SHELL)).sort();
  const whole = async (n) => !!await (await caches.open(n)).match(READY);
  let quiet = null;                                        // the daily refresh while it runs: whatever the person asks for stops it
  const giveWay = () => { if (quiet) quiet.abort(); };
  const fromSite = async (f) => {
    let ctl = quiet; if (!ctl) { ctl = new AbortController(); setTimeout(() => ctl.abort(), 3e5); }      // five minutes: a slow line may take long, a dead one must end
    const r = await fetch(f, { cache: 'no-cache', headers: { 'x-keep': '1' }, signal: ctl.signal });
    if (!r.ok) throw new Error(f + ' ' + r.status);
    return r;
  };
  const here = (u) => { const a = new URL(u, document.baseURI), b = new URL('.', document.baseURI); return a.href.startsWith(b.href) ? a.pathname.slice(b.pathname.length) : ''; };
  // the page as the server has it now, which can be newer than the one that is open; the stamp changes with every release
  async function front() { const r = await fromSite('index.html'), text = await r.clone().text(); return { r, text, stamp: r.headers.get('last-modified') + text }; }

  // the files of the site in a copy of their own, marked READY when it is whole. Older copies stay: the open page may come from one (tidy)
  async function keepSite(again = true) {
    const first = await front(), doc = new DOMParser().parseFromString(first.text, 'text/html');
    const files = new Set([LATE, ...await (await fromSite(LATE)).json(), ...VIEWPOINTS.map((v) => `assets/data/names/${v.id}.json`)]);
    for (const n of doc.querySelectorAll('script[src], link[rel=stylesheet]')) { const f = here(n.getAttribute('src') || n.getAttribute('href')); if (f) files.add(f); }
    const name = SHELL + String(Date.now()).padStart(15, '0'), box = await caches.open(name); let moved = false;
    try {
      const take = async (f) => {
        const r = await fromSite(f);
        if (f.endsWith('.css')) {                          // its fonts and pictures
          const css = await r.clone().text(), more = [...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => m[1]).filter((u) => !/^(data:|#)/.test(u)).map((u) => here(new URL(u, r.url)));
          await each(more.filter((u) => u && !files.has(u) && files.add(u)), take);
        }
        await box.put(f, r);
      };
      await each(files, take); await box.put('index.html', first.r);
      moved = (await front()).stamp !== first.stamp; if (moved) throw new Error('The site changed meanwhile.');
      await box.put(READY, new Response('1'));
    } catch (e) { await caches.delete(name); if (moved && again) return keepSite(false); throw e; }
    return undefined;
  }
  const aged = async () => { const last = (await copies()).pop(); return !last || !await whole(last) || Date.now() - +last.slice(SHELL.length) > FRESH; };
  async function clear() {
    for (const n of await caches.keys()) if (n.startsWith(SHELL) || n === 'hs-opened') await caches.delete(n);
    const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.unregister();
  }

  // ---------- hikes ----------
  const save = (name, tell = () => {}) => {
    if (!can) return Promise.reject(new Error('This browser cannot save hikes.'));
    if (busy) return Promise.reject(new Error('One hike at a time.'));
    busy = name; giveWay(); return alone(() => fetchHike(name, tell)).finally(() => { busy = null; });
  };
  // the terrain first, the site last: broken off, nothing is installed
  async function fetchHike(name, tell) {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});   // asks the browser not to clear it when space runs low
    const tiles = await tilesOf(name), all = tiles.size + 1; let done = 0; tell(0, all);
    const fetchAll = async (list) => {
      const lost = []; await each(list, async (t) => { try { await Tiles.get(t.z, t.tx, t.ty, 'keep'); tell(++done, all); } catch (e) { lost.push(t); } });
      return lost;
    };
    let lost = await fetchAll(tiles.values()); if (lost.length) lost = await fetchAll(lost);
    if (!lost.length) await each(tiles.values(), async (t) => { if (!await Tiles.stored(t.z, t.tx, t.ty)) lost.push(t); });      // really on the device? A full one refuses silently
    if (lost.length) throw new Error(`${lost.length} of ${tiles.size} pieces of the terrain are missing.`);
    if (await aged()) await keepSite();
    await navigator.serviceWorker.register('sw.js');
    note(trips().filter((t) => t.name !== name).concat({ name, tiles: tiles.size })); tell(all, all);
  }
  const remove = (name) => { giveWay(); return alone(() => takeOff(name)); };
  async function takeOff(name) {
    const gone = await tilesOf(name), rest = trips().filter((t) => t.name !== name);
    for (const t of rest) for (const k of (await tilesOf(t.name)).keys()) gone.delete(k);
    note(rest); await Tiles.drop([...gone.keys()]); if (!rest.length) await clear();
  }
  // A while after the start, out of everybody's way. Nothing saved: what a broken save left goes. A saved hike: older copies of the
  // site go (the page that just opened did not come from them), and at home the copy is brought up to date, at most once a day
  const freshen = () => alone(async () => {
    if (!trips().length) { if ((await copies()).length) await clear(); return; }
    const list = await copies(), good = []; for (const n of list) if (await whole(n)) good.push(n);
    for (const n of list) if (n !== good[good.length - 1]) await caches.delete(n);
    if (navigator.onLine === false || !await aged()) return;
    quiet = new AbortController(); const clock = setTimeout(giveWay, 12e4);
    try { await keepSite(); } finally { clearTimeout(clock); quiet = null; }
  });
  if (can) setTimeout(() => freshen().catch(() => {}), 20000);

  return { can, stops, size, save, remove, has, freshen, get trips() { return trips(); }, get busy() { return busy; } };
})();
