// The smaller names in the panorama: named tops from OpenStreetMap that can be seen from the viewpoint, between the game's own
// peaks. They are not part of the quiz and carry no story. tools/names/ works out beforehand which ones can be seen, where each
// name points and which matter most (assets/data/names/<viewpoint>.json, a few KB, most telling first), so nothing is computed here.
//   Which names show depends only on the zoom, never on where one looks: turning the view does not make names come and go.
//   Zooming in makes room for more. A game peak always wins over a small one.
const PeakNames = (() => {
  const GAP = 34, NEAR = 32;                      // px between two small names, and between a small name and a game peak's
  let list = [], own = [], room = 0;              // room: the px per radian the choice was made for

  // rows: [name, height or 0, bearing, distance, drawn height, crest distance, crest height] (the last two: see ownRidge)
  const read = (rows) => rows.map(([name, h, az, d, hs, cd, ch]) => ({ name, h, az, d, hs, crest: cd ? { az, d: cd, h: ch } : null, fact: 'Name © OpenStreetMap contributors', on: false, m: null }));
  // the names of a viewpoint, or none: without them the panorama is complete
  const load = (def) => (def.here ? Promise.resolve([]) : fetch(`assets/data/names/${def.id}.json`).then((r) => (r.ok ? r.json() : [])).then(read).catch(() => []));

  function start(cur) { list = cur.more || []; own = cur.peaks.filter((p) => p.visible); room = 0; for (const n of list) n.m = null; }

  function choose(ppr) {
    room = ppr; const kept = [], close = (a, b, gap) => Math.abs(angDiff(a.az, b.az)) * ppr < gap;
    for (const n of list) { n.on = !own.some((p) => close(p, n, NEAR)) && !kept.some((k) => close(k, n, GAP)); if (n.on) kept.push(n); }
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

  // called with every drawn view. band: the line the game peaks' names stand on
  function draw(show, band, maxD) {
    if (!list.length) return;
    const { W, H } = cssSize(), ppr = W / view.hfov;
    if (show && Math.abs(ppr / room - 1) > 0.04) choose(ppr);
    for (const n of list) {
      const pr = show && n.on && n.d < maxD ? projectPeak(n) : null;
      if (!pr || pr.x < -30 || pr.x > W + 30 || pr.y < 40 || pr.y > H - 20) { if (n.m) n.m.el.hidden = true; continue; }
      const m = n.m || (n.m = element(n)), base = Math.min(pr.y - 18, band), key = marksOf(n.name).fav || marksOf(n.name).flag ? 'marked' : 'plain';
      if (m.key !== key) { m.key = key; m.txt.innerHTML = labelHTML(n); m.txt.setAttribute('aria-label', n.name); }
      m.el.hidden = false; m.el.classList.toggle('sel', selPeak === n);
      m.el.style.transform = `translate(${pr.x}px, ${base}px)`;
      m.stem.style.height = Math.max(0, pr.y - base + 1) + 'px';
    }
  }
  return { load, start, draw };
})();
