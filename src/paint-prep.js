// Everything the painter needs for a place, worked out on the device while the panorama is being built (?paint, a test version):
// heights, the land's shape, the snow and tree line, the ledge at your feet, and the hour to arrive at. Nothing is made beforehand.
//   PaintPrep.tiles(def)        ask for the fine ground close by, as early as possible
//   PaintPrep.make(vp, near)    -> the sheets and the numbers of the place, once the terrain workers are ready
//   PaintPrep.hour(...)         when the sun lights the view from the side
const PaintPrep = (() => {
  const TAU = 2 * Math.PI, RAD = Math.PI / 180, N13 = 256 * 8192, NEAR = 1536, FAR = 1024, COLS = 3072, ROWS = 800, REACH = 150000;
  const pixel = (lat, lon) => [(lon + 180) / 360 * N13, (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2 * N13];
  // the height above which snow stays in late September, at spots along the range (lat, lon, m): our estimates; in between the near ones count most
  const SNOW = [[28, 86.9, 5960], [28.2, 85.6, 5650], [29.5, 82.5, 5450], [30.7, 79.5, 5350], [32.5, 77, 4950], [34.3, 75, 4550], [35.8, 76.5, 5250], [31, 81.3, 5950], [27.7, 88.3, 5650],
    [32, 96, 5400], [29.3, 96.5, 5000], [27.8, 93, 5000], [34, 77.6, 5600], [28.7, 83.9, 5700]];
  function snowLine(lat, lon) {
    let s = 0, n = 0; for (const [a, b, h] of SNOW) { const k = 1 / ((lat - a) ** 2 * 1.5 + ((lon - b) * .87) ** 2 + .02) ** 1.5; s += k * h; n += k; }
    return s / n;
  }
  const treeLine = (lat, lon) => 4000 - Math.max(0, lat - 29) * 70 + Math.max(0, lon - 92) * 60;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  function tiles(def) {
    const [u, v] = pixel(def.lat, def.lon), x0 = Math.round(u) - NEAR / 2, y0 = Math.round(v) - NEAR / 2, jobs = [];
    for (let ty = y0 >> 8; ty <= y0 + NEAR - 1 >> 8; ty++) for (let tx = x0 >> 8; tx <= x0 + NEAR - 1 >> 8; tx++) jobs.push([tx, ty]);
    jobs.sort((a, b) => Math.hypot(a[0] * 256 + 128 - u, a[1] * 256 + 128 - v) - Math.hypot(b[0] * 256 + 128 - u, b[1] * 256 + 128 - v));
    // a tile that does not come is filled in from the coarser ground
    return Promise.all(jobs.map(([tx, ty]) => loadTile(13, tx, ty).then((data) => ({ x: tx * 256, y: ty * 256, data }), () => null))).then((got) => ({ x0, y0, got: got.filter(Boolean) }));
  }

  async function make(vp, coming, tell) {
    const near = await coming; tell('tiles'); const crew = workers.slice(), same = () => { if (crew[0] !== workers[0]) throw new Error('another place'); };
    const [u, v] = pixel(vp.lat, vp.lon), cell = 40075016.7 * Math.cos(vp.lat * RAD) / N13, fx = Math.round(u / 8) - FAR / 2, fy = Math.round(v / 8) - FAR / 2; same();
    const [N, F] = await Promise.all([ask(crew[0], { cmd: 'paint-near', w: NEAR, x0: near.x0, y0: near.y0, tiles: near.got }),
      ask(crew[crew.length - 1], { cmd: 'paint-far', w: FAR, x0: fx, y0: fy, cell: cell * 8 })]); same();
    for (const w of crew) w.postMessage({ cmd: 'paint-sheet', w: NEAR, x0: near.x0, y0: near.y0, bytes: N.bytes });
    const mesh = new Uint8Array(COLS * ROWS * 2), rr = new Float32Array(ROWS), base = new Float32Array(ROWS), q = new Float32Array(ROWS), BAND = 50; let next = 0, ground = 0;
    await Promise.all(crew.map(async (w) => {
      while (next < ROWS) { const r0 = next; next += BAND;
        const p = await ask(w, { cmd: 'paint-land', cols: COLS, rows: ROWS, maxD: REACH, r0, r1: r0 + BAND }); ground = p.ground; mesh.set(p.bytes, r0 * COLS * 2);
        p.rings.forEach(([d, b, s], i) => { rr[r0 + i] = d; base[r0 + i] = b; q[r0 + i] = s; }); }
    })); same(); tell('land');
    const snow = snowLine(vp.lat, vp.lon), on = (ground - snow) / 350 + .35, low = clamp((4700 - ground) / 900) * (1 - .85 * clamp(on)), green = .84;
    return { near: N.bytes, far: F.bytes, mist: F.mist, land: { cols: COLS, rows: ROWS, rr, base, q, ground, stretch: [1, 0, 0], mesh },
      place: { lat: vp.lat, lon: vp.lon, eyeAdd: Math.max(8, vp.eye - ground), near: [near.x0 - .5, near.y0 - .5, NEAR], far: [fx * 8, fy * 8, FAR], cells: { near: cell, far: cell * 8 },
        snow, tree: treeLine(vp.lat, vp.lon), green, ground, ledge: { head: 0, snow: clamp(on), cover: clamp(on, -.6, 1), grass: low, green: green * low } } };
  }

  // The hour with side light (owner, 2 Jan 2027): the sun stands to the side of the view, most of the view is lit, and the sun is not high.
  // when: 512 x 512 x 4 bytes over the far sheet, when the sun reaches and leaves each spot
  function hour(head, { land, place }, when, sunAt) {
    const { rr, base, q, mesh } = land, eye = land.ground + place.eyeAdd, spots = [], [u, v] = pixel(place.lat, place.lon);
    for (let c = -200; c <= 200; c += 4) {
      const col = ((Math.round(head / TAU * COLS) + c) % COLS + COLS) % COLS, az = col / COLS * TAU; let top = -9;
      for (let r = 0; r < ROWS; r++) {
        const i = (r * COLS + col) * 2, d = rr[r], t = (base[r] + (mesh[i] * 256 + mesh[i + 1]) * q[r] - d * d * CURV - eye) / d; if (t <= top) continue;
        const seen = Math.min(.05, t - Math.max(top, -.6)); top = t; if (d < 400 || seen <= 0) continue;
        const x = clamp((u + d * Math.sin(az) / place.cells.near - place.far[0]) / 16 | 0, 0, 511),
          y = clamp((v - d * Math.cos(az) / place.cells.near - place.far[1]) / 16 | 0, 0, 511), k = (y * 512 + x) * 4;
        spots.push([seen * Math.sqrt(Math.min(d, 6000)), when[k] / 255 * 6.8 + 5.8, when[k + 1] / 255 * 6.8 + 11.4]);
      }
    }
    const all = spots.reduce((a, s) => a + s[0], 0) || 1; let best = [-1, 9.25];
    for (let h = 6.5; h <= 17.5; h += .25) {
      const s = sunAt(h), rel = s.az - head; let lit = 0; for (const [w, a, b] of spots) if (a < h && b > h) lit += w / all;
      const good = (.35 + .65 * Math.abs(Math.sin(rel)) ** 1.5) * Math.min(lit, .8) * Math.min(1, s.al / RAD / 8) * (1.25 - s.al / RAD / 60) * (1 - .45 * Math.max(0, Math.cos(rel)));
      if (good > best[0]) best = [good, h];
    }
    return best[1];
  }
  return { tiles, make, hour, snowLine, treeLine };
})();
