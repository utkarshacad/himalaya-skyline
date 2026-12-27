// The smaller names in the panorama: named tops from OpenStreetMap that can be seen from the viewpoint, between the game's own
// peaks. They are not part of the quiz and carry no story. tools/names/ works out beforehand which ones can be seen, where each
// name points and which matter most (assets/data/names/<viewpoint>.json, a few KB, most telling first), so nothing is computed here.
//   Which names show depends only on the zoom, never on where one looks: turning the view does not make names come and go.
//   Zooming in makes room for more. A game peak always wins over a small one.
const PeakNames = (() => {
  const GAP = 34, NEAR = 32;                      // px between two small names, and between a small name and a game peak's
  let list = [], own = [], room = 0, reach = 0;   // room and reach: the px per radian and the distance the choice was made for
  let level = null, at = 0;                       // height of the line the names stand on, and when it last moved

  // rows: [name, height or 0, bearing, distance, drawn height, crest distance, crest height] (the last two: see ownRidge)
  const read = (rows) => rows.map(([name, h, az, d, hs, cd, ch]) => ({ name, h, az, d, hs, crest: cd ? { az, d: cd, h: ch } : null, fact: 'Name © OpenStreetMap contributors', on: false, m: null }));
  // the names of a viewpoint: a list that is empty until its file has come. If it never comes, the panorama is complete without
  function load(def) {
    const names = [];
    if (!def.here && !def.place) fetch(`assets/data/names/${def.id}.json`).then((r) => (r.ok ? r.json() : []))
      .then((rows) => { names.push(...read(rows)); if (names === list) { room = 0; requestDraw(); } }).catch(() => {});
    return names;
  }

  // A place from the search (src/search.js) has no list made beforehand: the same choice, worked out while its panorama is built.
  // -> { names, main }: what can be seen, most telling first, and where to look first: the best 50 degrees, at their best mountain
  async function survey(vp, levels, worker) {
    const apart = (a, b) => azDist(a.lat, a.lon, b.lat, b.lon)[1], all = [];
    const near = vp.def.tops.map((t) => ({ ...t, d: apart(vp, t) }))
      .filter((t) => t.d > 1500 && t.d < 149000 
        && !vp.peaks.some((q) => q.name === t.name || apart(q, t) < 1200));
    for (const t of near.sort((a, b) => b.prom / b.d - a.prom / a.d).slice(0, 160)) {
      if (all.length % 20 === 19) await new Promise((r) => setTimeout(r, 0));        // the flight is on its way: let its pictures through
      const s = snapHigh(levels, t.lat, t.lon, 500, Infinity, true), c = snapHigh(levels, t.lat, t.lon, 500);
      const [az, d] = azDist(vp.lat, vp.lon, s.lat, s.lon), [cAz, cD] = azDist(vp.lat, vp.lon, c.lat, c.lon);
      all.push({ name: t.name, lat: s.lat, lon: s.lon, h: t.h, az, d, hs: s.h, los: { az: cAz, d: cD, h: c.h }, prom: t.prom });
    }
    const vis = await new Promise((res) => { worker._los = res; worker.postMessage({ cmd: 'los', eye: vp.eye, items: all.map((p) => p.los) }); }), every = all.concat(vp.peaks);
    const names = all.filter((p, i) => {
      if (vis[i] === true) { p.crest = null; return inSight(levels, vp, p.los); }
      p.crest = vis[i] && vis[i].d && crestIsOf(p, vis[i], every) ? vis[i] : null; return !!p.crest && inSight(levels, vp, p.crest);
    });
    for (const p of names) p.w = Math.atan2(Math.min(p.prom, 1500), p.d);
    names.sort((a, b) => b.w - a.w);
    const seen = names.concat(vp.peaks.filter((p) => p.visible).map((p) => ({ ...p, w: Math.atan2(1500, p.d) })));
    let main = null, best = 0;
    for (const p of seen) { const sum = seen.reduce((n, q) => n + (Math.abs(angDiff(p.az, q.az)) < 0.44 ? q.w : 0), 0) + p.w; if (sum > best) { best = sum; main = p; } }
    const label = ({ name, h, az, d, hs, crest }) => ({ name, h, az, d, hs, crest, fact: 'Name © OpenStreetMap contributors', on: false, m: null });
    return { names: names.map(label), main: main || widest(levels, vp) };
  }
  // stricter than lineOfSight, which starts 60 m out and lets a little ground pass: a small name must be sure (as in tools/names/bake.js)
  function inSight(levels, vp, t) {
    const up = Math.atan2(t.h - t.d * t.d * CURV - vp.eye, t.d);
    for (let d = 14; d < t.d - Math.min(1200, t.d * 0.03); d += Math.max(8, d * 0.003)) {
      const [la, lo] = geoFrom(vp.lat, vp.lon, t.az, d), h = elevAt(levels, lo, la, d);
      if (h === h && Math.atan2(h - d * d * CURV - vp.eye, d) > up) return false;
    }
    return true;
  }
  // no name in sight: look where the land opens the widest
  function widest(levels, vp) {
    let best = null;
    for (let i = 0; i < 48; i++) {
      const az = i / 48 * TAU; let top = -9, far = null;
      for (let d = 14; d < 100000; d *= 1.04) {
        const [la, lo] = geoFrom(vp.lat, vp.lon, az, d), h = elevAt(levels, lo, la, d), up = Math.atan2(h - d * d * CURV - vp.eye, d);
        if (up > top) { top = up; far = { az, d, hs: h }; }
      }
      if (far && (!best || far.d > best.d)) best = far;
    }
    return best;
  }

  function start(cur) { list = cur.more || []; own = cur.peaks.filter((p) => p.visible); room = 0; level = null; for (const n of list) n.m = null; }

  function choose(ppr, maxD) {
    room = ppr; reach = maxD; const kept = [], close = (a, b, gap) => Math.abs(angDiff(a.az, b.az)) * ppr < gap;
    for (const n of list) { n.on = n.d < maxD && !own.some((p) => p.d < maxD && close(p, n, NEAR)) && !kept.some((k) => close(k, n, GAP)); if (n.on) kept.push(n); }
  }

  // the line the names stand on is that of the game's peaks on the screen; it jumps when one of those comes or goes. Glide to it
  function glide(to) {
    const now = performance.now(), dt = Math.min(50, now - at); at = now;
    level = level === null || reduced ? to : level + (to - level) * (1 - Math.exp(-dt / 90));
    if (Math.abs(to - level) < 0.5) level = to; else requestDraw();
  }

  function element(n) {
    const el = document.createElement('div'); el.className = 'pk more'; el.hidden = true;
    el.innerHTML = '<div class="stem"></div><div class="txt"></div>';
    const txt = el.querySelector('.txt');
    txt.addEventListener('pointerdown', (e) => e.stopPropagation());
    txt.addEventListener('click', (e) => { e.stopPropagation(); showPeakInfo(n); });
    labelsEl.append(el);
    return { el, txt, stem: el.querySelector('.stem'), key: '' };
  }

  // called with every drawn view. band: the line the game peaks' names stand on, null without one on the screen
  function draw(show, band, maxD) {
    if (!list.length) return;
    const { W, H } = cssSize(), ppr = W / view.hfov, seen = [];
    if (show && (maxD !== reach || Math.abs(ppr / room - 1) > 0.04)) choose(ppr, maxD);
    for (const n of list) {
      const pr = show && n.on ? projectPeak(n) : null;
      if (pr && pr.x > -30 && pr.x < W + 30 && pr.y > 40 && pr.y < H - 20) seen.push([n, pr]); else if (n.m) n.m.el.hidden = true;
    }
    if (!seen.length) { level = null; return; }
    glide(band === null ? Math.max(70, Math.min(...seen.map(([, pr]) => pr.y)) - 34) : band);
    for (const [n, pr] of seen) {
      const m = n.m || (n.m = element(n)), base = Math.min(pr.y - 18, level), mk = marksOf(n.name), key = 'k' + (mk.fav ? 1 : 0) + (mk.flag ? 1 : 0);
      if (m.key !== key) { m.key = key; m.txt.innerHTML = labelHTML(n); m.txt.setAttribute('aria-label', n.name); }
      m.el.hidden = false; m.el.classList.toggle('sel', selPeak === n);
      m.el.style.transform = `translate(${pr.x}px, ${base}px)`;
      m.stem.style.height = Math.max(0, pr.y - base + 1) + 'px';
    }
  }
  return { load, survey, start, draw };
})();
