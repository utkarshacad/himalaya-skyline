// The sun and its path across the sky of the painted panorama (?paint, a test version): a dotted copper arch with the hours on it, behind
// the ridges, and the sun standing on it. The arch is a drawing and always bends (owner's rule: never a straight line): it leaves the ridge
// where the sun truly comes up at this place and meets it where it truly goes. Light and shadows follow the true sun. It has a sheet of its
// own under the peak names, drawn only when the panorama itself is drawn.
const PaintPath = (() => {
  const RAD = Math.PI / 180, TAU = 2 * Math.PI, N = 2000, FROM = 5, STEP = .125, near = (d) => d - TAU * Math.round(d / TAU);
  let paint = null, cv = null, ctx = null, css = null, arch = null, key = '', wiped = true;
  // one piece of an ellipse through the two ends, walked at an even pace; angles in radians. way: hour -> true place of the sun; edge: height of the land there
  function make(way, edge) {
    const over = (h) => { const s = way(h); return s.al > edge(s.az); }, noon = 12;
    let up = FROM, down = 19; while (!over(up) && up < 11) up += .02; while (!over(down) && down > 13) down -= .02;
    const a = way(up), b = way(down), most = way(noon).al / RAD, mid = way(noon).az, ax = near(a.az - mid), bx = near(b.az - mid);
    const top = Math.max(a.al + 6 * RAD, b.al + 6 * RAD, (12 + 63.75 * (1 - Math.exp((12 - most) / 63.7))) * RAD), foot = Math.min(a.al, b.al) - 2.8 * RAD, tall = top - foot;
    const u = (al) => Math.sqrt(1 - ((al - foot) / tall) ** 2), wide = (bx - ax) / (u(a.al) + u(b.al)), cx = ax + wide * u(a.al);
    const T0 = -.35, T = Math.PI + .7, P = (i) => { const t = T0 + T * i / N; return [cx - wide * Math.cos(t), foot + tall * Math.sin(t)]; };
    const far = new Float32Array(N + 1); for (let i = 0; i < N; i++) { const p = P(i), q = P(i + 1); far[i + 1] = far[i] + Math.hypot(q[0] - p[0], q[1] - p[1]); }
    const mark = (t) => far[Math.round((t - T0) / T * N)], m0 = mark(Math.acos(u(a.al))), m1 = mark(Math.PI - Math.acos(u(b.al)));
    const at = (h) => { const l = m0 + (m1 - m0) * (h - up) / (down - up); let lo = 0, hi = N - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (far[m] <= l) lo = m; else hi = m - 1; }
      const p = P(lo + Math.min(1, Math.max(0, (l - far[lo]) / (far[lo + 1] - far[lo])))); return { az: mid + p[0], al: p[1] }; };
    const line = []; for (let h = up - .75; h <= down + .75; h += STEP) line.push(at(h));
    return { up, down, at, line };
  }
  const spot = (h) => (arch ? arch.at(h) : PanoPaint.sunAt(h));
  // a new place, or a truer edge of the land: the arch is made again. The painter's light comes from where the sun is drawn
  function follow() {
    const k = paint.edge; if (k !== key) { key = k; arch = k ? make(PanoPaint.sunAt, (az) => Math.max(0, paint.skylineAt(az))) : null; }
    const s = spot(paint.hour); paint.spot = [s.az * PanoPaint.PX0, -s.al * PanoPaint.PX0];
  }
  function wipe() { if (!wiped) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); wiped = true; } }
  function disc(x, y, al) {
    const low = Math.min(1, Math.max(0, 1 - al / RAD / 20)), c = (a, b) => Math.round(a + (b - a) * low), R = 21;
    const g = ctx.createRadialGradient(x, y, R * .8, x, y, R * 5.5);
    g.addColorStop(0, `rgba(${c(255, 240)},${c(246, 176)},${c(230, 142)},.62)`); g.addColorStop(1, 'rgba(255,236,214,0)');
    ctx.fillStyle = g; ctx.fillRect(x - R * 6, y - R * 6, R * 12, R * 12);
    ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fillStyle = `rgb(${c(255, 214)},${c(244, 116)},${c(226, 84)})`; ctx.fill(); ctx.lineWidth = 1.3; ctx.strokeStyle = css.deep; ctx.stroke();
  }
  // called for every frame GLPano draws
  function draw(v) {
    if (!cv) return; if (!paint.shown || !arch) return wipe();
    const { W, H } = v, ppr = W / v.hfov, X = (az) => W / 2 + near(az - v.heading) * ppr, Y = (al) => H / 2 - (al - v.pitch) * ppr;
    const sun = spot(paint.hour), sx = X(sun.az), sy = Y(sun.al), pts = arch.line.map((p) => [X(p.az), Y(p.al)]);
    const seen = (x, y, m) => x > -m && x < W + m && y > -m && y < H + m; wipe();
    if (!seen(sx, sy, 130) && !pts.some(([x, y]) => seen(x, y, STEP * .4 * ppr + 40))) return;
    const dpr = Math.min(2, v.dpr || 1), w = Math.round(W * dpr), h = Math.round(H * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    wiped = false; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.save(); ctx.beginPath(); ctx.moveTo(-9, -9);   // only the sky: the land hides the rest
    for (let x = -4; x <= W + 4; x += 4) ctx.lineTo(x, Y(paint.skylineAt(v.heading + (x - W / 2) / ppr)) - .5);
    ctx.lineTo(W + 9, -9); ctx.clip(); ctx.lineCap = ctx.lineJoin = 'round';
    const line = () => { ctx.beginPath(); pts.forEach(([x, y], i) => (i && Math.abs(x - pts[i - 1][0]) < Math.PI * ppr ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
    ctx.globalAlpha = .63; ctx.strokeStyle = css.paper; ctx.lineWidth = 4.5; line(); ctx.globalAlpha = 1;
    ctx.strokeStyle = css.deep; ctx.lineWidth = 2.6; ctx.setLineDash([1, 7]); line(); ctx.setLineDash([]); ctx.textAlign = 'center'; ctx.font = css.font;
    for (let n = 6; n <= 18; n += 2) {                     // the hours of the clock there
      const at = PaintSun.hour(n); if (at < arch.up || at > arch.down) continue; const p = spot(at), x = X(p.az), y = Y(p.al); if (!seen(x, y, 40)) continue;
      ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7); ctx.fillStyle = css.copper; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = css.paper; ctx.stroke();
      if (Math.hypot(x - sx, y - sy) < 60) continue; const text = n === 12 ? 'noon' : `${n % 12} ${n < 12 ? 'am' : 'pm'}`;
      ctx.lineWidth = 4; ctx.globalAlpha = .85; ctx.strokeText(text, x, y - 13); ctx.globalAlpha = 1; ctx.fillStyle = css.ink; ctx.fillText(text, x, y - 13);
    }
    if (seen(sx, sy, 130)) disc(sx, sy, sun.al); ctx.restore();
  }
  function start(p) {
    paint = p; cv = document.createElement('canvas'); cv.id = 'sunpath'; cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; $('fx').before(cv); ctx = cv.getContext('2d');
    const s = getComputedStyle(document.documentElement), c = (n) => s.getPropertyValue(n).trim();
    css = { paper: c('--c-paper'), ink: c('--c-ink'), copper: c('--c-copper'), deep: c('--c-copper-deep'), font: `italic 600 16px ${c('--f-text')}` };
  }
  return { start, follow, draw, spot, make, arch: () => arch };
})();
