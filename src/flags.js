// Flags: a string of prayer flags across the photo of a postcard whose summit badge is won (owner, 22 Dec 2026). Other cards
// stay plain. One small 2D canvas in #lp-photo, drawn at most 30 times a second and only while such a card is open.
// With "reduce motion" the flags hang still; so they do in tests, unless the address has ?flags.
const Flags = (() => {
  const STILL = reduced || (TEST_HOOKS && !/[?&]flags(=|&|$)/.test(location.search));
  // cotton faded by sun, always in this order: sky, air, fire, water, earth (color.prayerFlags in design/tokens.json)
  const CLOTH = [[74, 111, 148], [240, 236, 226], [172, 78, 58], [108, 138, 110], [205, 166, 88]];
  const cv = $('lp-flags'), g = cv.getContext('2d'), ROWS = 6;
  let raf = 0, last = 0, drawn = 0, W = 0, H = 0;
  const smooth = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
  // gusts that come and go: three slow waves that never line up
  const gust = (t) => .4 + .6 * smooth(.5 + .3 * Math.sin(t * .43) + .22 * Math.sin(t * .71 + 2) + .14 * Math.sin(t * 1.13 + 4));

  function size() {
    const k = Math.min(3, devicePixelRatio || 1), w = cv.offsetWidth, h = cv.offsetHeight, a = Math.round(w * k), b = Math.round(h * k);
    if (cv.width !== a || cv.height !== b) { cv.width = a; cv.height = b; }
    W = w; H = h; g.setTransform(k, 0, 0, k, 0, 0);
  }
  function draw(t) {
    size(); if (!W || !H) return;
    g.clearRect(0, 0, W, H);
    // from the photo's top left edge to behind the height stamp
    const n = Math.max(10, Math.round(W / 23)), A = [-4, H * .1], B = [W + 4, H * .05], sag = H * .1, sz = Math.min(W / n * .78, H * .13), wind = gust(t), dim = PREFS.theme === 'dark' ? .82 : 1;
    const at = (u) => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u + Math.sin(u * Math.PI) * (sag + Math.sin(t * 1.1 + u * 3) * 1.4 * wind)];
    for (let i = 0; i < n; i++) {
      const p = at((i + .11) / n), q = at((i + .89) / n), c = CLOTH[i % 5], w = t * 4.1 - i * .85;
      const edge = (P, s, ph) => [P[0] + wind * sz * s * (s * .3 + Math.sin(w - s * 2.6 + ph) * .15), P[1] + sz * 1.14 * s * (1 - .1 * wind * s) + Math.cos(w - s * 2.2 + ph) * s * sz * .05 * wind];
      const quad = (s0, s1) => { const a = edge(p, s0, 0), b = edge(q, s0, -.7), d = edge(q, s1, -.7), e = edge(p, s1, 0); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(d[0], d[1]); g.lineTo(e[0], e[1]); g.fill(); };
      for (let j = 0; j < ROWS; j++) {                      // the cloth in strips, each lit by how it leans
        const s0 = j / ROWS, lit = dim * (1 + .13 * Math.sin(w - s0 * 2.6 + 1.2) * wind - .05 * s0);
        g.fillStyle = `rgb(${c.map((v) => Math.min(255, v * lit) | 0)})`; quad(s0, Math.min(1, (j + 1.12) / ROWS));
      }
      g.fillStyle = 'rgba(30,28,34,.2)'; quad(.26, .3); quad(.44, .6); quad(.74, .78);   // woodblock print, only hinted at
    }
    g.strokeStyle = 'rgba(47,45,48,.8)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 30; i++) { const p = at(i / 30); g.lineTo(p[0], p[1]); } g.stroke();
    drawn++;
  }
  function frame(ms) {
    if (ms - last < 32) { raf = requestAnimationFrame(frame); return; }
    if (cv.hidden || !cv.offsetWidth) { raf = 0; return; }   // the card has closed
    raf = requestAnimationFrame(frame); last = ms; draw(ms / 1000);
  }
  // called for every card that opens; on = its badge is won
  function show(on) {
    cancelAnimationFrame(raf); raf = 0; cv.hidden = !on; if (!on) return;
    raf = requestAnimationFrame((ms) => { raf = 0; if (STILL) draw(1.6); else frame(ms); });   // a frame later, when the card has its size
  }
  if (STILL) {
    const again = () => { if (!cv.hidden) draw(1.6); };
    addEventListener('resize', again); new MutationObserver(again).observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
  }
  return { show, state: () => ({ on: !cv.hidden, moving: !!raf && !STILL, drawn }) };
})();
