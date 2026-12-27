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
    if (!def.here) fetch(`assets/data/names/${def.id}.json`).then((r) => (r.ok ? r.json() : []))
      .then((rows) => { names.push(...read(rows)); if (names === list) { room = 0; requestDraw(); } }).catch(() => {});
    return names;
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
  return { load, start, draw };
})();
