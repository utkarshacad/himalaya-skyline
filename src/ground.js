// Ground packs (?ground=tiles turns them off): one file per viewpoint with the heights its panorama needs, made by
// tools/pano/bake-ground.js from Copernicus GLO-30. The same four levels as buildLevels, and the fine ones reach further
// out, but only over ground that can be seen from the viewpoint. Read by sampleBlocks in src/shared.js.
//   Ground.has(def)   -> is there a pack for this viewpoint, and are packs on
//   Ground.load(def, onProgress, tilesHere) -> its levels
//   Ground.lift(levels, peaks) lifts the listed tops to their surveyed heights, on packs and on tiles
// File, gzipped: u32 length, that many bytes of JSON, then for each level its blocks' map (1 byte each) and its numbers,
// all high bytes before all low ones. A number is the difference from what its left, upper and upper-left neighbours suggest.
const Ground = (() => {
  const ON = new URLSearchParams(location.search).get('ground') !== 'tiles', IDS = ['gulmarg', 'kausani', 'pangarchulla', 'abc', 'kalapatthar', 'tigerhill'];
  const has = (def) => ON && !!def && IDS.includes(def.id) && typeof DecompressionStream !== 'undefined';
  // Fetches and unpacks one file. It runs in a worker of its own, from its source: on the page it held up the opening card for
  // up to 80 ms at a time. So it may use nothing from outside itself.
  // A line that is silent for ten seconds ends it, a slow one does not. No line at all: the browser's own copy from an earlier visit.
  async function unpack(url, say) {
    const ac = new AbortController(); let clock = 0, got = 0;
    const beat = () => { clearTimeout(clock); clock = setTimeout(() => ac.abort(new Error('the line went silent')), 10000); };
    beat();
    const kept = (x) => fetch(url, { cache: 'only-if-cached', mode: 'same-origin', signal: AbortSignal.timeout(3000) }).catch(() => { throw ac.signal.reason || x; });
    const r = await fetch(url, { signal: ac.signal }).catch(kept);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const size = +r.headers.get('content-length') || 0;
    const count = new TransformStream({ transform(part, to) { beat(); got += part.length; say(size ? Math.min(1, got / size) : 0); to.enqueue(part); } });
    const buf = await new Response(r.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), u8 = new Uint8Array(buf);
    const len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + len))), out = [];
    clearTimeout(clock);
    let p = 4 + len;
    for (const L of head.levels) {
      const nb = L.nbx * L.nby, idx = new Int32Array(nb); let n = 0;
      for (let i = 0; i < nb; i++) idx[i] = u8[p + i] ? n++ : -1;
      p += nb;
      const N = n * 4225, data = new Uint16Array(N), hi = u8.subarray(p, p + N), lo = u8.subarray(p + N, p + 2 * N); p += 2 * N;
      if (lo.length !== N) throw new Error('cut short');
      for (let b = 0; b < n; b++) for (let y = 0, i = b * 4225; y < 65; y++) for (let x = 0; x < 65; x++, i++) {
        const z = hi[i] << 8 | lo[i], guess = x ? (y ? data[i - 1] + data[i - 65] - data[i - 66] : data[i - 1]) : y ? data[i - 65] : 0;
        data[i] = guess + (z >> 1 ^ -(z & 1));
      }
      out.push({ ...L, idx, data });
    }
    return out;
  }
  // One file at a time: asking for another viewpoint ends the download of the one before. A worker that says nothing for
  // twenty seconds is taken for dead (a phone short of memory ends one without a word).
  let busy = null;
  const aside = (url, say) => new Promise((ok, no) => {
    const src = URL.createObjectURL(new Blob([`${unpack}
      onmessage = (e) => unpack(e.data, (at) => postMessage({ at })).then(
        (l) => postMessage({ l }, l.flatMap((x) => [x.idx.buffer, x.data.buffer])), (x) => postMessage({ fail: x.message }));`], { type: 'text/javascript' }));
    const w = new Worker(src), me = { url, stop: (x) => end(no, x) }; let clock = 0;
    const end = (f, x) => { clearTimeout(clock); w.terminate(); URL.revokeObjectURL(src); if (busy === me) busy = null; f(x); };
    const beat = () => { clearTimeout(clock); clock = setTimeout(() => me.stop(new Error('the worker went silent')), 20000); };
    if (busy && busy.url !== url) busy.stop(Object.assign(new Error('another viewpoint was asked for'), { replaced: true }));
    busy = me; beat();
    w.onmessage = ({ data }) => { beat(); if ('at' in data) say(data.at, me); else if (data.l) end(ok, data.l); else me.stop(new Error(data.fail)); };
    w.onerror = (e) => { e.preventDefault(); me.stop(new Error('the worker broke')); };
    w.postMessage(url);
    say(0, me);
  });
  // tilesHere: does this device already have the viewpoint's height tiles (a saved hike, an earlier visit)? Asked when after
  // five seconds the file would still take longer than five more: then the tiles are quicker than a weak line.
  async function load(def, onProgress, tilesHere) {
    let at = 0, job = null, slow = 0; const t0 = performance.now();
    const look = async () => {
      const t = performance.now() - t0; if (!tilesHere || at === 1) return;
      if (at && t / at - t < 5000) slow = setTimeout(look, 5000);      // nearly here
      else if (await tilesHere() && at < 1) job.stop(new Error('a slow line, and the tiles are here'));
    };
    slow = setTimeout(look, 5000);
    try {
      return await aside(new URL('assets/ground/' + def.id + '.bin', location.href).href,           // a blob: worker can't resolve page-relative addresses
        (x, me) => { at = x; job = me; onProgress(Math.round(x * 100), 100); });
    } finally { clearTimeout(slow); }
  }
  // Both height maps there are shave off sharp summits (Everest 100 m, Makalu 240, Jannu 350), so each listed top is lifted to its
  // surveyed height. The lift fades out over about four times what was missing, on top of the ground's own ridges; ground that is
  // already higher than the top stays as it is. Every level by itself, so they agree where one takes over from the next.
  const NEAR = 400, MOST = 450;                            // a top is looked for this near its listed place (m); more missing than this is a wrong place, not a shaved top
  function lift(levels, peaks) {
    if (!ON) return;
    for (const [, lat, lon, top] of peaks.slice().sort((a, b) => b[3] - a[3])) for (const L of levels) {
      const mpp = 40075016.7 * Math.cos(lat * Math.PI / 180) / L.W;
      const X = (lon + 180) / 360 * L.W - L.x0, Y = (1 - mercN(lat) / Math.PI) / 2 * L.W - L.y0, w = L.idx ? L.nbx * 64 : L.w, h = L.idx ? L.nby * 64 : L.h;
      const around = (x0, y0, r, each) => {
        const k = r / mpp;
        for (let y = Math.max(0, Math.ceil(y0 - k)); y <= Math.min(h - 1, y0 + k); y++)
          for (let x = Math.max(0, Math.ceil(x0 - k)); x <= Math.min(w - 1, x0 + k); x++) { const d = Math.hypot(x - x0, y - y0) * mpp; if (d < r) each(x, y, d); } };
      const at = (x, y) => (L.idx ? blockPixel(L, x, y) : L.data[y * L.w + x]);
      let best = -1e9, bx = 0, by = 0;
      around(X, Y, Math.max(NEAR, mpp * 1.5), (x, y) => { const v = at(x, y); if (v > best) { best = v; bx = x; by = y; } });
      const miss = top - best; if (!(miss > 5 && miss < MOST)) continue;
      const R = Math.max(250, 4 * miss, 3 * mpp);
      around(bx, by, R, (x, y, d) => { const v = at(x, y), s = 1 - d * d / (R * R); if (v < top) put(L, x, y, Math.min(top, v + miss * s * s)); });
    }
  }
  function put(L, x, y, v) {
    if (!L.idx) { L.data[y * L.w + x] = v; return; }
    const n = Math.round((v + 500) / L.q);                 // a pixel on a block's edge is kept by its neighbours too
    for (let by = y >> 6; by >= 0 && by * 64 + 64 >= y; by--) for (let bx = x >> 6; bx >= 0 && bx * 64 + 64 >= x; bx--) {
      const o = L.idx[by * L.nbx + bx]; if (o >= 0) L.data[o * 4225 + (y - by * 64) * 65 + x - bx * 64] = n; }
  }
  return { has, load, lift };
})();
