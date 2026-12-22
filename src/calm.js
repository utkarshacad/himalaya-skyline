// Calm: very small ambient movements (owner, 22 Dec 2026: "little subtle changes go a long way"; speed comes first).
//   Night panorama: stars that breathe, a rope party's headlamps on the near crest, now and then a far plane.
//   Compass: the needle trembles and settles.   Postcard (light theme): its corner lifts a little in a draught.
// (The postcard's lamp light in the dark theme is CSS only: #lp-card::before / ::after in css/landing.css.)
// Rules: nothing is downloaded, the terrain is never redrawn for it, it starts after the view is up, and it runs at most
// 30 times a second while the view is still. Off with "reduce motion"; off in tests unless the address has ?calm.
const Calm = (() => {
  const OFF = reduced || (TEST_HOOKS && !/[?&]calm(=|&|$)/.test(location.search));
  const RAD = Math.PI / 180, clamp01 = (v) => Math.max(0, Math.min(1, v));
  const ss = (a, b, v) => { v = clamp01((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (t, k) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return rnd(i + k * 57) * (1 - u) + rnd(i + 1 + k * 57) * u; };

  // ---------- night sky and headlamps: one 2D canvas between the terrain and the names ----------
  const cv = $('calm'), playEl = $('play'), g = cv.getContext('2d'), AZ_N = 720, NEAR_M = 6000;
  // a soft point of light, painted once and stamped
  const stamp = (rgb) => {
    const o = document.createElement('canvas'); o.width = o.height = 48; const q = o.getContext('2d'), r = q.createRadialGradient(24, 24, 0, 24, 24, 24);
    for (const [at, a] of [[0, 1], [.14, .75], [.4, .16], [1, 0]]) r.addColorStop(at, `rgba(${rgb},${a})`);
    q.fillStyle = r; q.fillRect(0, 0, 48, 48); return o;
  };
  const WARM = stamp('255,190,120'), WHITE = stamp('235,240,250'), RED = stamp('255,110,90');
  const STARS = Array.from({ length: 420 }, (_, i) => ({ az: rnd(i + 1) * TAU, alt: (1.5 + rnd(i + 900) ** 1.2 * 50) * RAD, m: .25 + rnd(i + 1800) ** 3 * .75, s: .25 + rnd(i + 2700) * .5 }));
  const CLIMB_S = 170, REST_S = 80, PLANE_S = 62;
  let cur = null, land = null, path = null, plane = null, planeAt = 0, planeXY = null, t0 = 0, lastT = 0, lastView = '', shown = false, drawn = 0, asked = false;

  // ask the terrain worker for the skyline and the near crest, once per viewpoint
  async function survey(c) {
    try {
      const m = await ask(workers[0], { cmd: 'calm', n: AZ_N, eye: c.eye, maxD: 150000, nearD: NEAR_M });
      if (CUR !== c) return;
      land = m.h; path = climbLine(land, c.eye, view.heading);
    } catch (e) { if (CUR === c) land = path = null; }       // no survey: no lights, the panorama is untouched. A late failure from a place already left changes nothing
  }
  // the best stretch of near crest for a rope party: it rises steadily, has no gaps, and lies close to where the view opens
  function climbLine(L, eye, heading) {
    const at = (i) => { const k = ((i % AZ_N) + AZ_N) % AZ_N; return { az: k / AZ_N * TAU, alt: L[k * 3 + 1], d: L[k * 3 + 2] }; };
    let best = null;
    for (let i = 0; i < AZ_N; i++) for (const dir of [1, -1]) {
      const a = at(i), P = [a]; let up = 0;
      if (!(a.d > 500)) continue;
      for (let j = 1; j <= 30; j++) {
        const p = at(i + j * dir), q = P[P.length - 1], dAlt = p.alt - q.alt;
        if (!(p.d > 500) || Math.abs(p.d / q.d - 1) > .25 || dAlt > .6 * RAD || dAlt < -.08 * RAD) break;
        P.push(p); up += dAlt;
      }
      if (P.length < 12 || up < 1.2 * RAD) continue;
      const mid = P[P.length >> 1], score = up / RAD + P.length * .12 - Math.abs(angDiff(mid.az, heading)) / RAD / 12;
      if (!best || score > best.score) best = { score, P };
    }
    return best && best.P.map((p) => ({ az: p.az, d: p.d, h: eye + p.d * Math.tan(p.alt - .05 * RAD) + p.d * p.d * CURV }));
  }
  const skyAt = (az) => land[Math.round(wrap(az) / TAU * AZ_N) % AZ_N * 3];   // the skyline's height angle at an azimuth
  const light = (s, x, y, r, a) => { if (a > .004) { g.globalAlpha = Math.min(1, a); g.drawImage(s, x - r, y - r, r * 2, r * 2); } };

  function night(t, W, H) {
    const p = W / view.hfov, X = (az) => W / 2 + angDiff(az, view.heading) * p, Y = (alt) => H / 2 - (alt - view.pitch) * p;
    let n = 0;
    for (let i = 0; i < STARS.length; i++) {
      const s = STARS[i], x = X(s.az), y = Y(s.alt);
      if (x < -4 || x > W + 4 || y < -4 || y > H) continue;
      const clear = s.alt - skyAt(s.az); if (clear < .5 * RAD) continue;                 // behind a mountain
      light(WHITE, x, y, 2.2 + s.m * 3.4, s.m * (.45 + .55 * noise(t * s.s, i)) * (.2 + .8 * ss(1, 14, clear / RAD))); n++;
    }
    if (path) {                                                                          // three headlamps, a few steps apart
      const c = t % (CLIMB_S + REST_S), last = path.length - 1;
      for (let i = 0; i < 3; i++) {
        const u = c / CLIMB_S - i * .022 - (i === 2 ? .012 : 0) + .004 * noise(t * .5, i); if (u <= 0 || u >= 1) continue;
        const f = u * last, k = Math.min(last - 1, Math.floor(f)), A = path[k], B = path[k + 1], q = f - k;
        const a = project(A.az, A.d, A.h), b = project(B.az, B.d, B.h), x = a.x + (b.x - a.x) * q, y = a.y + (b.y - a.y) * q;
        if (x < -20 || x > W + 20) continue;
        const al = ss(0, .03, u) * (1 - ss(.96, 1, u)) * (.55 + .45 * noise(t * 1.3, i + 20));
        light(WHITE, x, y, 7, al); light(WARM, x, y, 20, al * .28); n++;
      }
    }
    if (!plane && t > planeAt) plane = { t, az: view.heading + view.hfov * .6, w: -view.hfov * 1.2 / PLANE_S, alt: view.pitch + H / p * .36 };
    if (plane) {
      const e = t - plane.t, az = plane.az + plane.w * e, b = e % 1.6, x = X(az), y = Y(plane.alt - e * .008 * RAD); planeXY = [x, y];
      if (e > PLANE_S) { plane = null; planeAt = t + 240 + Math.random() * 120; }
      else if (plane.alt - skyAt(az) > .5 * RAD) { light(WHITE, x, y, 4, .5); if (b < .12) light(RED, x, y, 9, 1); if (b > .8 && b < .88) light(WHITE, x + 1, y, 10, .9); }
    }
    g.globalAlpha = 1; drawn = n;
  }

  // ---------- compass ----------
  let kick = 0, kickAt = 9, needle = 0;
  function stepNeedle(t) {
    if (t > kickAt) { kick = t; kickAt = t + 18 + Math.random() * 14; }
    const e = t - kick, a = kick && e < 6 ? Math.exp(-e * .9) * Math.sin(e * 6.2) * 7 : 0;
    if (Math.abs(a - needle) < .05 && a) return;
    if (a !== needle) { needle = a; drawRose(); }
  }

  // called from the panorama's own frame loop (tick in game.js); t in ms
  function frame(ms) {
    if (OFF) return;
    if (CUR !== cur) { cur = CUR; asked = false; land = path = plane = null; t0 = ms + 1500; planeAt = 45; kick = 0; kickAt = 9; needle = 0; }
    const t = (ms - t0) / 1000, busy = intro || flying || Cam.on || playEl.classList.contains('intro') || (typeof Exploded !== 'undefined' && Exploded.isOpen());   // the class outlives `intro` while the mist thins
    if (t < 0) return;
    if (t > 3 && !land && cur && !asked && PREFS.theme === 'dark' && !busy) { asked = true; survey(cur); }
    if (!busy || needle) stepNeedle(t);                    // a tremble that has begun always settles
    const on = PREFS.theme === 'dark' && !!land && !busy && (!GLPano.ok || GLPano.ready);   // not over an empty scene after a lost graphics context
    if (on !== shown) { shown = on; cv.classList.toggle('on', on); lastView = ''; }
    if (!on) return;
    const { W, H } = cssSize(), v = `${view.heading},${view.pitch},${view.hfov},${curEye()},${W},${H}`;
    if (v === lastView && ms - lastT < 32) return;
    lastView = v; lastT = ms;
    const k = Math.min(1.5, devicePixelRatio || 1), w = Math.round(W * k), h = Math.round(H * k);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); night(t, W, H);
  }

  // ---------- the postcard's corner ----------
  // The bottom left corner is swapped for thin strips of the same paper, placed where a gently rolled sheet would put them.
  // Only transforms and opacity change while it moves. The corner is kept clear of the buttons, so they always work.
  const card = $('lp-card'), curl = $('lp-curl'), STRIPS = 24;
  let timer = 0, raf = 0, strips = null;
  const flat = () => { clearTimeout(timer); cancelAnimationFrame(raf); raf = 0; card.style.clipPath = ''; curl.hidden = true; curl.textContent = ''; strips = null; };
  const later = (s) => { clearTimeout(timer); timer = setTimeout(lift, s * 1000); };
  function cornerSize() {                                   // legs of the free triangle, in px: up to the first button's focus ring
    const b = $('lp-dive-btn'), r = b.offsetHeight / 2, x = b.offsetLeft, y = card.clientHeight - b.offsetTop - b.offsetHeight;
    return Math.min(130, x + y + r * (2 - Math.SQRT2) - 14);
  }
  function build() {
    const a = Math.round(cornerSize()); if (a < 18 || card.scrollHeight > card.clientHeight + 1) return null;
    const cs = getComputedStyle(card), cr = $('lp-credit'), w = card.offsetWidth, h = card.offsetHeight, rad = parseFloat(cs.borderBottomLeftRadius) || 0;
    Object.assign(curl.style, { left: card.offsetLeft + 'px', top: card.offsetTop + 'px', width: w + 'px', height: h + 'px', transform: cs.transform, transformOrigin: cs.transformOrigin });
    const sh = document.createElement('i'); sh.className = 'sh'; sh.style.cssText = `top:${h - a}px;width:${a}px;height:${a}px`; curl.append(sh);
    const R2 = Math.SQRT2, st = a / STRIPS, S = [];
    for (let i = 0; i < STRIPS; i++) {
      const el = document.createElement('div'), s0 = Math.max(0, i * st - .8), s1 = (i + 1) * st + (i < STRIPS - 1 ? .8 : 0);
      el.className = 'st'; el.style.cssText = `top:${h - a}px;width:${a}px;height:${a}px;background:${cs.backgroundColor};border-bottom-left-radius:${rad}px;clip-path:polygon(0 ${s0}px,${a - s0}px ${a}px,${a - s1}px ${a}px,0 ${s1}px)`;
      if (cr.offsetHeight) {
        const c = document.createElement('div'), q = getComputedStyle(cr); c.textContent = cr.textContent;
        c.style.cssText = `position:absolute;left:${cr.offsetLeft}px;top:${cr.offsetTop - (h - a)}px;width:${cr.offsetWidth}px;font-family:${q.fontFamily.replace(/"/g, "'")};font-size:${q.fontSize};font-style:${q.fontStyle};font-weight:${q.fontWeight};line-height:${q.lineHeight};color:${q.color};letter-spacing:${q.letterSpacing};font-size-adjust:${q.fontSizeAdjust}`;
        el.append(c);
      }
      const d = document.createElement('i'); el.append(d); curl.append(el); S.push({ el, d, s: (i + .5) / STRIPS });
    }
    curl.hidden = false;
    const M = 160;                                         // the hole; the margin around it keeps the card's shadow
    card.style.clipPath = `path(evenodd, "M${-M} ${-M}H${w + M}V${h + M}H${-M}ZM-.5 ${h - a + .5}L${a - .5} ${h + .5}H-.5Z")`;
    return { S, sh, len: a / R2 };
  }
  function pose(l) {                                        // l: 0 flat .. 1 lifted
    const { S, sh, len } = strips, n = Math.SQRT1_2, ds = len / STRIPS; let px = 0;
    for (const q of S) {
      const a = 1.15 * l * q.s ** 1.3; px += Math.cos(a) * ds; const back = (S.indexOf(q) + 1) * ds - px;
      q.el.style.transform = `translate(${(back * n).toFixed(2)}px,${(-back * n).toFixed(2)}px)`; q.d.style.opacity = (Math.sin(2 * a) * .13).toFixed(3);
    }
    sh.style.opacity = Math.min(1, l * 2.2).toFixed(3); sh.style.transform = `translate(${(-5 * l).toFixed(2)}px,${(6 * l).toFixed(2)}px)`;
  }
  const liftAt = (t) => ss(0, 1.1, t) * (1 - ss(1.6, 3.6, t)) * (.86 + .14 * Math.sin(t * 7)) + .2 * ss(3.3, 3.8, t) * (1 - ss(3.8, 4.9, t));
  function lift() {
    if (card.hidden || document.hidden || PREFS.theme === 'dark' || card.getAnimations().some((a) => a.playState === 'running')) { if (!card.hidden) later(20); return; }
    strips = build(); if (!strips) return;
    const s = performance.now();
    const step = (ms) => { const t = Math.max(0, ms - s) / 1000; if (t > 4.95) { flat(); later(45 + Math.random() * 30); return; } if (PREFS.theme === 'dark') { flat(); later(20); return; } pose(liftAt(t)); raf = requestAnimationFrame(step); };
    pose(0); raf = requestAnimationFrame(step);
  }
  if (!OFF) {
    // a card opening, closing or changing puts the paper flat and starts the wait again
    new MutationObserver(() => { flat(); if (!card.hidden) later(6); }).observe(card, { attributes: true, attributeFilter: ['hidden', 'class'] });
    addEventListener('resize', () => { if (!card.hidden) { flat(); later(20); } });
  }
  return { frame, needle: () => needle, climbLine,
    state: () => ({ off: OFF, shown, stars: drawn, path: path && path.length, plane: !!plane, lifted: !!strips }),
    test: { plane: () => { planeAt = 0; }, planeOn: (s) => { plane.t -= s; }, planeXY: () => planeXY, lift, climb: () => path, hold: (l) => { flat(); strips = build(); if (strips) pose(l); return !!strips; } } };
})();
