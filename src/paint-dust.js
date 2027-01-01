// Dust in the sunbeams of the painted panorama (?paint, a test version). A few dozen motes drift through the air round a low sun and
// show only where a beam finds them. They have a place in the sky, not on the screen. They live on a small sheet of their own over the
// picture, so the panorama itself is not drawn again for them; with a high sun, or the sun out of view, nothing runs at all.
const PaintDust = (() => {
  const N = 120, REACH = .5, MS = 33;                      // motes; how far from the sun they show (radians); one step
  let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const motes = Array.from({ length: N }, () => ({ x: rnd(), y: rnd(), near: rnd() ** 2.2, a: rnd() * 6.28, b: rnd() * 6.28, r: rnd() }));
  const ring = PanoPaint.spokes(512), near = (d) => d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
  let paint = null, cv = null, ctx = null, on = false, last = 0;
  const strength = () => (paint && paint.shown && !paint.easing && !intro && !reduced && !document.hidden ? PanoPaint.lightAt(PanoPaint.lightHour(paint.hour)).dust * paint.sunUp() : 0);
  function draw(t) {
    if (!on) return;
    const k = strength(), W = stage.clientWidth, H = stage.clientHeight, ppr = W / view.hfov, sun = PanoPaint.sunAt(paint.hour);
    const sx = W / 2 + near(sun.az - view.heading) * ppr, sy = H / 2 - (sun.al - view.pitch) * ppr, R = REACH * ppr;
    if (k < .02 || sx < -R || sx > W + R || sy < -R || sy > H + R) { on = false; cv.hidden = true; return; }
    requestAnimationFrame(draw); if (t - last < MS) return;
    last = t; const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(W * dpr), h = Math.round(H * dpr), T = t / 1000;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#fff1d2';
    for (const m of motes) {
      const z = .4 + m.near, dx = ((m.x * 2 * REACH + .0016 * z * T + .004 * Math.sin(T * .21 * z + m.a)) % (2 * REACH)) - REACH,
        dy = m.y * 2 * REACH - REACH * .7 + .005 * Math.sin(T * .16 * z + m.b);
      const d = Math.hypot(dx, dy) / REACH; if (d > 1 || d < .04) continue;
      const beam = ring[Math.floor((Math.atan2(dx, dy) / (2 * Math.PI) + 1) % 1 * 512)] / 255, a = (beam * (1 - d) * 2.4 + .16) * k * (1 - .4 * m.near) * (.7 + .3 * Math.sin(T * (.5 + m.r) + m.b));
      ctx.globalAlpha = Math.max(0, Math.min(.85, a)); ctx.beginPath(); ctx.arc(sx + dx * ppr, sy + dy * ppr, .9 + 2.2 * m.near, 0, 7); ctx.fill();
    }
  }
  function wake() { if (on || !cv || strength() < .02) return; on = true; cv.hidden = false; requestAnimationFrame(draw); }   // called whenever the panorama was drawn
  function start(p) {
    paint = p; cv = document.createElement('canvas'); cv.id = 'dust'; cv.hidden = true; cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; $('calm').before(cv); ctx = cv.getContext('2d');
    document.addEventListener('visibilitychange', wake);
  }
  return { start, wake, state: () => ({ on, motes: N }) };
})();
