// The one downloader of terrain tiles, for the home map (src/terra.js), the panorama (src/pano.js) and the exploded view.
// Until 23 Dec 2026 the map and the panorama each had their own: every dive asked for the same ground twice, and the
// panorama's waited for ever on a lost download and kept broken answers on the device. Here a tile that two of them want
// is downloaded once, every wait ends, and a tile is kept only after it could be read.
//   Tiles.get(z, x, y, as)  -> { data, src: 'cache' | 'net' }, or an error. as: 'px' (RGBA bytes, for the map), 'metres'
//                              (heights), 'png' (the file itself), 'keep' (only put it on the device)
//   Tiles.stored(z, x, y)   -> the file, if this device has it, else null
//   Tiles.unpack(url, blob) -> a bundled height file, unpacked ({ px, heights, w, h })
//   Tiles.stuck             -> how often a download or the device's store went silent (perf report)
// Tests: tests/tiles-stuck.test.js, tests/tiles-shared.test.js.
const Tiles = (() => {
  // The work itself: download, device store (IndexedDB hs-tiles-v1) and decoding. It runs in a worker, off the page's
  // thread, and is pasted in there as text, so it may use only what KIT brings along. If there can be no worker, the same
  // function runs on the page. send(answer, buffers to move)
  function tileDesk(send, urls) {
    let db = null, puts = [], putT = 0;
    // A tile that never answers is never asked for again, and its detail never comes (owner's iPhone, 23 Dec: 42 of a dive's
    // 49 tiles). So every wait here ends. A device store that is silent for 1 s is left alone and opened again, once. A
    // download without a byte is given up and started again, with more patience each time: the line may only be slow.
    const DB_QUIET = 1000, NET_QUIET = [5000, 12000, 30000], LINES = 6;   // six downloads at a time, as many as a browser gives one host
    const within = (p, ms) => { let t = 0; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('no answer')), ms); })]).finally(() => clearTimeout(t)); };
    let dbBeat = 0, reopened = false;
    const stuck = (what) => send({ stuck: what });
    const dbSilent = () => { db = null; stuck('store'); if (!reopened) { reopened = true; openDB(); } };

    // the six lines, handed out in turn to the map and to whoever else waits, so neither holds the other up
    let lines = 0, mapNext = false; const queue = [];
    const line = (t) => new Promise((go) => { if (lines < LINES) { lines++; go(); } else queue.push({ t, go }); });
    const lineFree = () => {
      if (!queue.length) { lines--; return; }
      mapNext = !mapNext; const i = queue.findIndex((q) => q.t.map === mapNext);
      queue.splice(Math.max(0, i), 1)[0].go();
    };
    async function download(u, t, nth = 0) {
      await line(t);
      const ac = new AbortController(); let quiet = 0, silent = false;
      const gone = new Promise((_, no) => { ac.signal.onabort = () => no(new Error('silent')); }); gone.catch(() => {});
      const beat = () => { clearTimeout(quiet); quiet = setTimeout(() => { silent = true; stuck('net'); ac.abort(); }, NET_QUIET[nth]); };
      const load = async () => {
        beat(); const r = await fetch(u, { signal: ac.signal }); if (!r.ok) return null;
        const parts = [], rd = r.body.getReader();
        for (;;) { beat(); const { done, value } = await rd.read(); if (done) break; parts.push(value); }
        return new Blob(parts).arrayBuffer();
      };
      try { return await Promise.race([load(), gone]); } catch (e) { if (!silent) return null; } finally { clearTimeout(quiet); lineFree(); }
      return nth + 1 < NET_QUIET.length ? download(u, t, nth + 1) : null;
    }

    const openDB = () => new Promise((res) => {
      let done = false; const fin = () => { if (!done) { done = true; res(); } };
      try {
        const r = indexedDB.open('hs-tiles-v1', 1); r.onupgradeneeded = () => { try { r.result.createObjectStore('tiles'); } catch (e) {} };
        r.onsuccess = () => { db = r.result; fin(); }; r.onerror = fin; r.onblocked = fin; setTimeout(fin, 1500);
      } catch (e) { fin(); }
    });
    const dbReady = openDB();
    const kept = async (k) => {
      await dbReady; const waiting = puts.find((p) => p[0] === k); if (waiting) return waiting[1];
      return new Promise((ok) => {
        if (!db) return ok(null);
        const mine = db, t0 = performance.now(); let clock = 0, due = 0;
        const res = (v) => { clearTimeout(clock); ok(v); };
        const look = () => {
          const now = performance.now(); if (due && now - due > 200) dbBeat = now;   // this thread was busy: the answer may be waiting behind this timer
          const left = DB_QUIET - (now - Math.max(t0, dbBeat)); if (left > 0) { due = now + left + 5; clock = setTimeout(look, left + 5); return; }
          if (db === mine) dbSilent(); res(null);
        };
        try {
          const q = db.transaction('tiles', 'readonly').objectStore('tiles').get(k); look();
          q.onsuccess = () => { dbBeat = performance.now(); res(q.result || null); }; q.onerror = () => res(null);
        } catch (e) { res(null); }
      });
    };
    const flush = () => {   // one write per burst of tiles
      putT = 0; const batch = puts; puts = []; if (!db) return;
      try { const st = db.transaction('tiles', 'readwrite').objectStore('tiles'); for (const [k, b] of batch) st.put(b, k); } catch (e) {}
    };
    const keep = (k, b) => { puts.push([k, b]); if (!putT) putT = setTimeout(flush, 300); };

    const read = async (buf) => {   // the picture, or null for anything that is not one
      if (typeof DecompressionStream === 'undefined') return buf.byteLength > 8 && new DataView(buf).getUint32(0) === 0x89504e47 ? { px: null } : null;   // Safari before 16.4: only 'png' and 'keep' are asked for
      try { return await within(pngPixels(buf), 10000); } catch (e) { return null; }
    };
    async function load(t) {
      let buf = await kept(t.key), pic = buf && await read(buf); if (pic) return { buf, px: pic.px, src: 'cache' };
      for (const u of urls) {
        buf = await download(u.replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y), t); pic = buf && await read(buf);
        if (pic) { keep(t.key, buf); return { buf, px: pic.px, src: 'net' }; }
      }
      buf = await kept(t.key); pic = buf && await read(buf); if (pic) return { buf, px: pic.px, src: 'cache' };     // no connection, and the store was only slow to answer
      throw new Error('no tile ' + t.key);
    }
    const going = new Map();   // tiles on their way: whoever asks for one meanwhile shares it
    async function tile({ id, z, x, y, as }) {
      const key = z + '/' + x + '/' + y; let t = going.get(key); const joined = !!t;
      if (joined) { t.users++; if (as !== 'px') t.map = false; }
      else { t = { key, z, x, y, users: 1, map: as === 'px' }; going.set(key, t); t.p = load(t).finally(() => going.delete(key)); }
      const { buf, px, src } = await t.p, got = { id, src: joined ? 'cache' : src };
      if (as === 'keep') return send(got);
      if (as === 'png') { got.data = buf.slice(0); return send(got, [got.data]); }
      if (as === 'metres') { got.data = pixelMetres(px); return send(got, [got.data.buffer]); }
      got.data = t.users > 1 ? px.slice() : px; send(got, [got.data.buffer]);
    }
    async function unpack({ id, url, blob }) {
      const data = await unpackHeights(await (blob || await fetchWhole(url)).arrayBuffer());
      send({ id, data }, [data.px.buffer, data.heights.buffer]);
    }
    const drop = ({ id, keys }) => dbReady.then(() => {
      if (db) try { const st = db.transaction('tiles', 'readwrite').objectStore('tiles'); for (const k of keys) st.delete(k); } catch (e) {}
      send({ id });
    });
    return (m) => (m.keys ? drop(m) : m.url ? unpack(m) : m.as === 'stored' ? kept(m.z + '/' + m.x + '/' + m.y).then((b) => send({ id: m.id, data: b })) : tile(m))
      .catch((e) => send({ id: m.id, fail: String(e && e.message || e) }));
  }
  const KIT = [fetchWhole, inflateBytes, pngPixels, pixelMetres, unpackHeights, tileDesk];

  const asked = new Map(), stuck = { store: 0, net: 0 }; let desk = null, last = 0;
  function answer(m) {
    if (m.stuck) { stuck[m.stuck]++; return; }
    const q = asked.get(m.id); if (!q) return; asked.delete(m.id);
    if (m.fail) q.no(new Error(m.fail)); else q.ok(m);
  }
  function openDesk() {
    const urls = TILE_URLS, onPage = () => { const work = tileDesk(answer, urls); desk = work; for (const q of asked.values()) work(q.m); };
    try {
      const w = new Worker(URL.createObjectURL(new Blob([KIT.join('\n') + `\nonmessage = ({ data }) => { const work = tileDesk((m, move) => postMessage(m, move || []), data); onmessage = (e) => work(e.data); };`], { type: 'text/javascript' })));
      w.onmessage = (e) => answer(e.data); w.postMessage(urls);
      w.onerror = (e) => { e.preventDefault(); w.onerror = null; w.terminate(); onPage(); };   // it could not start, or broke: the page does the work, also what was already asked
      desk = (m) => w.postMessage(m);
    } catch (e) { onPage(); }
    // the panorama's own store, until 23 Dec 2026: the same tiles a second time, broken ones too
    try { if (self.caches) caches.delete('hs-tiles-v1').catch(() => {}); } catch (e) {}
  }
  const ask = (m) => new Promise((ok, no) => { if (!desk) openDesk(); m.id = ++last; asked.set(m.id, { m, ok, no }); desk(m); });
  return {
    get: (z, x, y, as) => ask({ z, x, y, as }),
    stored: (z, x, y) => ask({ z, x, y, as: 'stored' }).then((m) => m.data, () => null),
    drop: (keys) => ask({ keys }),                         // off the device again (a saved hike, src/offline.js)
    unpack: (url, blob) => ask({ url: new URL(url, location.href).href, blob }).then((m) => m.data),   // a blob: worker can't resolve page-relative addresses
    stuck,
  };
})();
