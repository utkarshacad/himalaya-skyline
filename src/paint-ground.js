// The top of Kala Patthar itself, in front of the painted panorama (?paint, a test version): a low rim of dark broken rock with a little
// dry grass and old snow. The blocks are real shapes standing 1.5 to 7 m away, seen from standing height, so every face knows which way
// it looks and the same light falls on it as on the mountains. They are drawn once, into the painted pieces (src/pano-paint.js): no
// extra picture to store, nothing extra to draw while turning.
//   PaintGround.build() -> { data, count }   triangles, far ones first; one vertex = STRIDE numbers, named in ATTRS
const PaintGround = (() => {
  const TAU = 2 * Math.PI, EYE = 2.4;                     // m: standing on the highest block
  const ATTRS = { aAt: 2, aMid: 1, aN: 3, aKind: 1, aSeed: 1, aEdge: 1 }, STRIDE = 9;   // aAt: azimuth, height angle. aEdge: 0 on an edge, 1 inside
  const KIND = { ground: 0, side: 1, top: 2, skirt: 3, grass: 4 };
  const mod = (a, n) => ((a % n) + n) % n;
  // the height angle where our own ground ends and the drop begins: uneven, never far from 25 degrees down
  // It dips where the view opens and rises a little on both sides of it. L: head (that direction), snow, grass, green (0 to 1), seed
  let head = 0;
  const crest = (az) => -.475 - .05 * Math.cos(5 * (az - head)) + .022 * Math.sin(3 * az + 1) + .018 * Math.sin(8 * az + 2.2) + .011 * Math.sin(19 * az) + .006 * Math.sin(43 * az + .6);
  const reach = (az) => EYE / Math.tan(-crest(az));       // the same, in metres from the feet

  function build(L) {
    let s = L.seed || 4; head = L.head; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, span = (a, b) => a + (b - a) * rnd();
    const bell = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(TAU * rnd()), things = [];
    // a corner [east, north, up] as seen from the eye; mid keeps a shape in one piece where the circle closes
    const seen = ([x, y, z], mid) => { const a = Math.atan2(x, y); return [mid + mod(a - mid + Math.PI, TAU) - Math.PI, Math.atan2(z - EYE, Math.hypot(x, y))]; };
    const tri = (out, mid, n, kind, sd, corners) => { for (const [p, e] of corners) out.push(...seen(p, mid), mid, ...n, kind, sd, e); };
    function face(out, mid, kind, sd, pts, centre, rim = 0) {       // a flat many-sided face, as a fan round its middle
      const c = pts.reduce((a, p) => a.map((v, i) => v + p[i] / pts.length), [0, 0, 0]), u = pts[1].map((v, i) => v - pts[0][i]), w = c.map((v, i) => v - pts[0][i]);
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1;
      if (n.reduce((a, v, i) => a + v * (c[i] - centre[i]), 0) < 0) n = n.map((v) => -v);
      n = n.map((v) => v / l); if (n[0] * -c[0] + n[1] * -c[1] + n[2] * (EYE - c[2]) <= 0) return;   // turned away from the eye
      pts.forEach((p, i) => tri(out, mid, n, kind, sd, [[c, 1], [p, rim], [pts[(i + 1) % pts.length], rim]]));
    }
    function block(az, d, size) {
      const cx = d * Math.sin(az), cy = d * Math.cos(az), k = 7 + Math.floor(rnd() * 4), sd = rnd(), out = [],
        tall = size * span(.12, .30), dip = Math.min(.6, Math.abs(.24 + .2 * bell())), strike = 5.4 + .5 * bell();
      const turn = rnd() * TAU, flat = span(.42, .85),
        plan = Array.from({ length: k }, (_, i) => { const a = turn + (i + span(-.3, .3)) / k * TAU, r = size * .5 * span(.78, 1.15); return [r * Math.cos(a), r * Math.sin(a) * flat]; });
      const lean = ([x, y]) => (x * Math.sin(strike) + y * Math.cos(strike)) * Math.tan(dip), low = plan.map(([x, y]) => [cx + x, cy + y, -.05]);
      const high = plan.map(([x, y]) => { const t = span(.55, .76); return [cx + x * t, cy + y * t, Math.max(.03, tall + .5 * lean([x, y]) + size * span(-.03, .05))]; }),
        mid = plan.map(([x, y], i) => { const t = span(.84, 1.02), f = span(.45, .72); return [cx + x * t, cy + y * t, Math.max(.02, high[i][2] * f)]; }), mid3 = [cx, cy, tall * .4];
      // a dark, ragged wash where the stone meets the ground
      face(out, az, KIND.skirt, sd, plan.map(([x, y]) => [cx + x * 1.35, cy + y * 1.35, .004]), [cx, cy, -1]);
      low.forEach((p, i) => { const j = (i + 1) % k; face(out, az, KIND.side, sd + i * .03, [p, low[j], mid[j], mid[i]], mid3, 0);
        face(out, az, KIND.top, sd + i * .004, [mid[i], mid[j], high[j]], mid3, .025); face(out, az, KIND.top, sd + i * .004, [mid[i], high[j], high[i]], mid3, .025); });
      face(out, az, KIND.top, sd, high, mid3, .025); things.push([d, out]);
    }
    function tuft(az, d) {
      const x = d * Math.sin(az), y = d * Math.cos(az), out = [];
      for (let i = 0; i < 13; i++) {
        const a = rnd() * TAU, r = .07 * rnd(), h = span(.07, .20) * (1 + .7 * L.grass), b = [x + r * Math.cos(a), y + r * Math.sin(a), 0],
          w = .008, sx = Math.cos(az) * w, sy = -Math.sin(az) * w, bend = .11 * bell();
        tri(out, az, [0, 0, 1], KIND.grass, rnd(), [[[b[0] - sx, b[1] - sy, 0], 0], [[b[0] + sx, b[1] + sy, 0], 0], [[b[0] + Math.cos(az) * bend, b[1] - Math.sin(az) * bend, h], 1]]);
      }
      things.push([d, out]);
    }
    const g = Array.from({ length: 6 }, bell), heap = (a) => [3, 5, 8, 13, 21].reduce((o, k, i) => o + Math.sin(k * a + g[i]) / k ** .35, 0) / 2;   // stones lie in heaps
    const open_ = (az) => .5 - .5 * Math.cos(5 * (az - head));  // 0 where the view opens, 1 at the sides of it
    for (let i = 0; i < 1500; i++) {
      const az = rnd() * TAU, far = reach(az), rim = rnd() < .45, d = rim ? far * span(.90, 1.02) : span(1.7, far), h = heap(az);
      if (h < span(-.5, 1.2) && rnd() > .08) continue;
      if (rnd() < Math.max(.66, .74 * L.snow, .80 * L.grass) * (1.15 - .6 * open_(az))) continue;   // snow and turf cover most of the stones
      block(az, d, Math.min(1.25, Math.exp(-1.0 + .6 * bell()) * (rim ? 1.15 : .85) * (d < 2.6 ? .6 : 1)));
    }
    // two or three big stones stand on the lip, to the left and right of the view
    for (let k = 0; k < 5; k++) for (const [t, size] of [[-.37, 1.5], [-.25, .6], [.24, .45], [.34, 1.1], [.46, 1.5]]) {
      const az = head + k * TAU / 5 + t + .05 * bell(); block(mod(az, TAU), reach(az) * span(.9, .97), size * span(.85, 1.1)); }
    const many = Math.round((620 + 900 * L.grass) * (1 - .75 * L.snow));
    for (let i = 0; i < many; i++) { const az = rnd() * TAU, lip = rnd() < .4; if (heap(az + .4) < .75 + .25 * L.grass) tuft(az, lip ? reach(az) * span(.93, 1) : span(1.5, reach(az))); }
    things.sort((a, b) => b[0] - a[0]);
    const floor = [], N = 720;
    for (let i = 0; i < N; i++) {
      const [a, b] = [i / N * TAU, (i + 1) / N * TAU], v = (az, alt) => floor.push(az, alt, (a + b) / 2, 0, 0, 1, KIND.ground, 0, alt < -1 ? 1 : 0);
      v(a, -1.5); v(b, -1.5); v(a, crest(a)); v(a, crest(a)); v(b, -1.5); v(b, crest(b));
    }
    const data = Float32Array.from(floor.concat(...things.map((t) => t[1])));
    return { data, count: data.length / STRIDE };
  }
  return { build, ATTRS, STRIDE, EYE, TOP: -.25 };         // TOP: nothing of it stands higher than this height angle
})();
