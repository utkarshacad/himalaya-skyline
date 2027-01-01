// Which of the peaks from peaks.py can be seen from each viewpoint, and where its name points. Step 2 of 2.
//   node tools/names/bake.js /tmp/names        writes assets/data/names/<viewpoint>.json
// It opens the game itself and asks its own functions, so a name stands exactly where the panorama draws the mountain. Run it
// again when a viewpoint, the height tiles or the sight-line rules (src/shared.js) change. Needs tests/node_modules.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..', '..');
const H = require(path.join(root, 'tests', 'harness')), dir = process.argv[2], only = process.argv[3];
const OUT = path.join(root, 'assets', 'data', 'names');
const UNNAMED = /\d|innominate|unnamed|^(point|peak|summit|(north|south|east|west|main|cent(er|ral))(ern)? (summit|peak|pinnacle|point))$/i;   // "Point 5608", "Eastern summit"
const OURS = JSON.parse(fs.readFileSync(path.join(root, 'assets', 'data', 'peaks.json'), 'utf8')).peaks;
const SKIP = new Set(['Dhaulagari']);   // reads as a misspelt Dhaulagiri, which is elsewhere
const OFF = 350;   // metres: a sharp top is lower in the height tiles than in life; a larger gap means a wrong place or a wrong height
// "PATHRI PEAK (POONCH)" -> "Pathri Peak"
const tidy = (n) => n.replace(/\s*\(.*?\)/g, '').replace(/[()]/g, '').replace('Panchchuli', 'Panchachuli').split(' ').map((w) => (w.length > 3 && w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w).replace(/^(peak|top|hill|parbat)$/, (x) => x[0].toUpperCase() + x.slice(1))).join(' ').replace(/^[a-z]/, (c) => c.toUpperCase()).trim();

(async () => {
  await H.serve();
  const browser = await require(path.join(root, 'tests', 'node_modules', 'playwright')).chromium.launch({ args: H.LAUNCH_ARGS });
  fs.mkdirSync(OUT, { recursive: true });
  await Promise.all(fs.readdirSync(dir).filter((f) => f.endsWith('.json') && (!only || f === only + '.json')).map(async (f) => {
    const list = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).map((p) => ({ ...p, name: tidy(p.name) })).filter((p) => p.name && !SKIP.has(p.name) && !UNNAMED.test(p.name) && (p.ele ? Math.abs(p.ele - p.top) < OFF : p.prom >= 150));   // no height known: the name alone, for a clear top
    const { page } = await H.open({ browser, theme: 'light', noMap: true, viewport: { width: 1400, height: 760 } });
    const out = await page.evaluate(async ([id, list, ours]) => {
      const { vp, levels } = await prepareViewpoint(VIEWPOINTS.find((v) => v.id === id), false), all = [];
      const km = (a, b) => azDist(a.lat, a.lon, b.lat, b.lon)[1];
      for (const p of list) {
        // a mountain we know from another viewpoint is spelled the same here
        const same = ours.find((q) => (km(p, q) < 1500 && !(p.ele > q.h + 30)) || (km(p, q) < 6000 && [q.name, ...q.aka].some((n) => n.toLowerCase() === p.name.toLowerCase())));
        if (same) { if (all.some((q) => q.name === same.name)) continue; p.name = same.name; p.ele = same.h; }
        // the game's own peaks keep their names: nothing else within 1.2 km of one, or with the same name
        if (vp.peaks.some((q) => km(p, q) < 1200 || q.name === p.name)) continue;
        const s = snapHigh(levels, p.lat, p.lon, 500, Infinity, true), [az, d] = azDist(vp.lat, vp.lon, s.lat, s.lon);
        const c = snapHigh(levels, p.lat, p.lon, 500), [cAz, cD] = azDist(vp.lat, vp.lon, c.lat, c.lon);   // sight lines go to the coarse top, as in prepareViewpoint
        if (d < 1500 || d > 149000) continue;
        all.push({ ...p, hs: s.h, az, d, los: { az: cAz, d: cD, h: c.h } });
      }
      const every = all.concat(vp.peaks), out = [];
      // stricter than the game's own lineOfSight, which lets 0.03 degrees of ground in front pass: a small name must be sure
      const clear = (t) => {
        const up = Math.atan2(t.h - t.d * t.d * CURV - vp.eye, t.d);
        for (let d = 60; d < t.d - Math.min(1200, t.d * 0.03); d += Math.max(20, d * 0.002)) {
          const [la, lo] = geoFrom(vp.lat, vp.lon, t.az, d), h = elevAt(levels, lo, la, d);
          if (h === h && Math.atan2(h - d * d * CURV - vp.eye, d) > up) return false;
        }
        return true;
      };
      for (const p of all) {
        let crest = null;
        if (!clear(p.los)) {
          crest = ownRidge(levels, vp, p.los.az, p.los.d, p.los.h);
          if (!crest || !crestIsOf(p, crest, every)) continue;
        }
        // on the skyline: no ground behind it stands higher in the picture
        const at = crest || { d: p.d, h: p.hs }, up = Math.atan2(at.h - at.d * at.d * CURV - vp.eye, at.d); let sky = true;
        for (let d = p.d + 400; d < 150000 && sky; d += Math.max(60, d * 0.004)) {
          const [la, lo] = geoFrom(vp.lat, vp.lon, p.az, d), h = elevAt(levels, lo, la, d);
          if (h === h && Math.atan2(h - d * d * CURV - vp.eye, d) > up) sky = false;
        }
        out.push({ ...p, crest, sky, up });
      }
      return out;
    }, [f.slice(0, -5), list, OURS.map((p) => ({ name: p.name, aka: p.aka || [], lat: p.lat, lon: p.lon, h: p.height }))]);
    // most telling first: how big the part that stands out looks from here, and twice that on the skyline (panorama-cpp's rule)
    for (const p of out) p.score = Math.atan2(Math.min(p.prom, 1500), p.d) * (p.sky ? 2 : 1);
    const best = out.filter((p) => p.score > 0.004).sort((a, b) => b.score - a.score).filter((p, i, all) => all.findIndex((q) => q.name === p.name) === i);
    // last, the picture itself: ground a few steps away can hide more than the sight line knows (it starts at 60 m)
    await H.enter(page, f.slice(0, -5)); const drawn = new Set();
    for (let i = 0; i < 16; i++) {                    // all the way round, then again looking up: close walls stand high
      await page.evaluate((i) => { PanoCam.look(i * Math.PI / 4, i < 8 ? 0.08 : 0.48); PanoCam.lens(0.86); window.__game.onViewChanged(); }, i); await H.panoDrawn(page);
      for (const n of await page.evaluate((list) => {
        const D = window.__game.GLPano.readDepth();
        return list.filter((n) => {
          const p = projectPeak(n), at = n.crest || n; if (p.x < 5 || p.x > innerWidth - 5) return false;
          for (let y = Math.max(0, Math.round((p.y - 5) * D.s)); y < Math.min(D.h, (p.y + 5) * D.s); y++) for (let x = Math.round((p.x - 4) * D.s); x <= (p.x + 4) * D.s; x++) if (Math.abs(D.data[y * D.w + x] - at.d) < 0.15 * at.d) return true;
          return false;
        }).map((n) => n.name);
      }, best)) drawn.add(n);
    }
    const keep = best.filter((p) => drawn.has(p.name));
    const row = (p) => [p.name, Math.round(p.ele || 0), +p.az.toFixed(5), Math.round(p.d), Math.round(p.hs)].concat(p.crest ? [Math.round(p.crest.d), Math.round(p.crest.h)] : []);
    fs.writeFileSync(path.join(OUT, f), '[\n' + keep.map((p) => JSON.stringify(row(p))).join(',\n') + '\n]\n');
    console.log(f, list.length, 'names,', out.length, 'in sight,', keep.length, 'kept:', keep.slice(0, 25).map((p) => p.name + (p.sky ? '*' : '')).join(', '));
    await page.close();
  }));
  await browser.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
