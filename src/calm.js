// Calm: very small ambient movements (owner, 22 Dec 2026: "little subtle changes go a long way"; speed comes first).
//   Night panorama: pin-point stars that breathe, a rope party's headlamps on the near crest, now and then a far plane or a shooting star.
//   Panorama, day and night: a small camp on a flat part of the near ridge, its cloth pulling in the wind.
//   Compass: the needle trembles and settles.   Postcard (light theme): its corner lifts a little in a draught.
// (The postcard's lamp light in the dark theme is CSS only: #lp-card::before / ::after in css/landing.css.)
// Rules: nothing is downloaded, the terrain is never redrawn for it, it starts after the view is up, and it runs at most
// 15 times a second while the view is still (30 while the plane crosses, every frame for the second a shooting star lasts). Off with "reduce motion"; off in tests unless the address has ?calm.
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
  // brightest first; spread evenly over the picture (the panorama is a flat strip, so a tall phone sees far past "straight up")
  const SKY_TOP = 160 * RAD, STARS = Array.from({ length: 8000 }, (_, i) => ({ az: rnd(i + 1) * TAU, alt: rnd(i + 10000) * SKY_TOP, w: TAU / (4 + rnd(i + 20000) * 6), ph: rnd(i + 30000) * TAU, c: rnd(i + 40000) }));
  const INK = ['#eef2fa', '#ffe9cf', '#cfdcff'], DOT = [.72, .55, .45], GLOW = [1, .9, .7];                   // nearly all white, a few warm or blue; radius in css px, by brightness
  const CLIMB_S = 170, REST_S = 80, PLANE_S = 62;
  let cur = null, land = null, path = null, camp = null, nightOn = false, plane = null, planeAt = 0, planeXY = null, star = null, starAt = 0, t0 = 0, lastT = 0, lastView = '', upAt = 0, shown = false, drawn = 0, asked = false;

  // ask the terrain worker for the skyline and the near crest, once per viewpoint
  async function survey(c) {
    try {
      const m = await ask(workers[0], { cmd: 'calm', n: AZ_N, eye: c.eye, maxD: 150000, nearD: NEAR_M });
      if (CUR !== c) return;
      land = m.h; path = climbLine(land, c.eye, view.heading);
      const at = GLPano.ok ? campSite(land, view.heading) : null; if (!at) return;
      // the same crest again, much finer, so the tents stand on it at any zoom
      const fine = await ask(workers[0], { cmd: 'calm', n: CAMP_N, eye: c.eye, maxD: NEAR_M, nearD: NEAR_M, only: [at.az - CAMP_R, at.az + CAMP_R] });
      if (CUR === c) camp = campLine(fine.h, c.eye, at);
    } catch (e) { if (CUR === c) land = path = camp = null; }       // no survey: no lights, the panorama is untouched. A late failure from a place already left changes nothing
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
  // a shoulder of the near crest flat enough to pitch tents on: level, unbroken, not too far, and near where the view opens
  const CAMP_N = 121, CAMP_R = 5 * RAD;                    // the crest is read again 5° to either side of it
  function campSite(L, heading) {
    let best = null;
    for (let i = 0; i < AZ_N; i++) {
      let lo = 9, hi = -9, ok = true, last = 0;
      for (let j = -3; j <= 3 && ok; j++) {
        const k = (i + j + AZ_N) % AZ_N, alt = L[k * 3 + 1], d = L[k * 3 + 2];
        ok = d > 250 && d < 5000 && (!last || Math.abs(d / last - 1) < .2); lo = Math.min(lo, alt); hi = Math.max(hi, alt); last = d;
      }
      if (!ok || hi - lo > .9 * RAD) continue;
      const az = i / AZ_N * TAU, score = -(hi - lo) / RAD * 6 - Math.abs(angDiff(az, heading)) / RAD / 9;
      if (!best || score > best.score) best = { score, az };
    }
    return best;
  }
  // the crest round the camp as points on the ground, as far to each side as it runs unbroken; r = the shorter side, in radians
  function campLine(F, eye, at) {
    const mid = CAMP_N >> 1, step = 2 * CAMP_R / (CAMP_N - 1), pt = (i) => { const alt = F[i * 3 + 1], d = F[i * 3 + 2]; return { az: at.az + (i - mid) * step, d, h: eye + d * Math.tan(alt) + d * d * CURV }; };
    let a = mid, b = mid; const ok = (i, j) => F[i * 3 + 2] > 250 && Math.abs(F[i * 3 + 2] / F[j * 3 + 2] - 1) < .12;
    while (a > 0 && ok(a - 1, a)) a--; while (b < CAMP_N - 1 && ok(b + 1, b)) b++;
    const pts = []; for (let i = a; i <= b; i++) pts.push(pt(i));
    return { az: at.az, d: F[mid * 3 + 2], mid: mid - a, r: Math.min(mid - a, b - mid) * step, pts };
  }
  const skyAt = (az) => land[Math.round(wrap(az) / TAU * AZ_N) % AZ_N * 3];   // the skyline's height angle at an azimuth
  const light = (s, x, y, r, a) => { if (a > .004) { g.globalAlpha = Math.min(1, a); g.drawImage(s, x - r, y - r, r * 2, r * 2); } };

  function night(t, W, H, k) {
    const p = W / view.hfov, X = (az) => W / 2 + angDiff(az, view.heading) * p, Y = (alt) => H / 2 - (alt - view.pitch) * p;
    // as on a star chart, a narrower view shows fainter stars, so there are about as many on screen at any zoom
    const count = Math.min(STARS.length, (60 + W / 11) * TAU * SKY_TOP / (view.hfov * Math.min(H / p, SKY_TOP))), up = t - upAt;
    let n = 0;
    for (let i = 0; i < count; i++) {
      const s = STARS[i], x = X(s.az), y = Y(s.alt);
      if (x < -2 || x > W + 2 || y < -2 || y > H) continue;
      const clear = s.alt - skyAt(s.az); if (clear < .5 * RAD) continue;                 // behind a mountain
      const rank = i / count, out = ss(rank * 9, rank * 9 + 3, up) * Math.min(1, (1 - rank) * 12); if (out <= 0) continue;   // they come out one after another, the brightest first
      const big = rank < .06 ? 0 : rank < .3 ? 1 : 2, breath = .5 + .5 * Math.sin(t * s.w + s.ph);
      g.globalAlpha = out * GLOW[big] * (.35 + .65 * breath) * (.35 + .65 * ss(.5, 8, clear / RAD));
      g.fillStyle = INK[s.c < .8 ? 0 : s.c < .9 ? 1 : 2]; g.beginPath(); g.arc(x, y, Math.max(DOT[big], .8 / k), 0, TAU); g.fill(); n++;
    }
    if (path) {                                                                          // three headlamps, a few steps apart
      const c = t % (CLIMB_S + REST_S), last = path.length - 1;
      for (let i = 0; i < 3; i++) {
        const u = c / CLIMB_S - i * .022 - (i === 2 ? .012 : 0) + .004 * noise(t * .5, i); if (u <= 0 || u >= 1) continue;
        const f = u * last, k = Math.min(last - 1, Math.floor(f)), A = path[k], B = path[k + 1], q = f - k;
        const a = project(A.az, A.d, A.h), b = project(B.az, B.d, B.h), x = a.x + (b.x - a.x) * q, y = a.y + (b.y - a.y) * q;
        if (x < -20 || x > W + 20) continue;
        const al = ss(0, .03, u) * (1 - ss(.96, 1, u)) * (.55 + .45 * noise(t * 1.3, i + 20));
        light(WHITE, x, y, 5, al); light(WARM, x, y, 15, al * .25); n++;
      }
    }
    if (!plane && t > planeAt) plane = { t, az: view.heading + view.hfov * .6, w: -view.hfov * 1.2 / PLANE_S, alt: view.pitch + H / p * .24 };
    if (plane) {
      const e = t - plane.t, az = plane.az + plane.w * e, b = e % 1.6, x = X(az), y = Y(plane.alt - e * .008 * RAD); planeXY = [x, y];
      if (e > PLANE_S) { plane = null; planeAt = t + 240 + Math.random() * 120; }
      else if (plane.alt - skyAt(az) > .5 * RAD) { light(WHITE, x, y, 3, .6); if (b < .12) light(RED, x, y, 6, 1); if (b > .8 && b < .88) light(WHITE, x + 1, y, 6, 1); }
    }
    if (!star && t > starAt) { star = shoot(t, H / p); starAt = t + (star ? 180 + Math.random() * 180 : 5); }   // every 3 to 6 minutes
    if (star) {
      const e = t - star.t, a = ss(0, .12, e) * (1 - ss(.6, 1.1, e)) * star.glow, head = ss(0, .62, e), tail = ss(.16, 1, e);
      if (e > 1.1) star = null;
      else if (a > .004 && head > tail) {
        const at = (f) => [X(star.az + star.dAz * f), Y(star.alt - star.drop * f)], [x0, y0] = at(tail), [x1, y1] = at(head), q = g.createLinearGradient(x0, y0, x1, y1);
        q.addColorStop(0, 'rgba(244,246,252,0)'); q.addColorStop(1, 'rgba(244,246,252,1)');
        g.globalAlpha = a; g.strokeStyle = q; g.lineWidth = 1.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); n++;
      }
    }
    g.globalAlpha = 1; drawn = n;
  }

  // Three tents. Their colours are the mountain's own (the near and far ground of the look on screen), so they belong to the ridge.
  const TENTS = [[-1.45, .84, 1.7], [0, 1, 2.6], [1.3, .74, 3.4]];   // place along the ridge (tent widths), size, its own beat
  const cloth = (T, k) => hexMix(T.near, T.far, k);
  function drawCamp(t, W) {
    const p = W / view.hfov, dx = angDiff(camp.az, view.heading) * p; if (Math.abs(dx) > W / 2 + 60) return 0;
    // never wider than the ridge it stands on; too small to read (a very wide view) = not drawn
    const w0 = Math.min(Math.max(13, Math.min(26, p * .014)), camp.r * p / 2.1); if (w0 < 5) return 0;
    const day = GL_THEMES[panoLightLook() === 'paper' ? 'light' : 'dawn'], dark = GL_THEMES.dark, n = LastLight.night();
    const lit = hexMix(cloth(day, .5), hexMix(dark.far, dark.snow, .3), n), shade = hexMix(cloth(day, .24), cloth(dark, .75), n), door = hexMix(day.deep, dark.deep, n);
    const pts = camp.pts.map((c) => project(c.az, c.d, c.h)), crest = (x) => { let i = 0; while (i < pts.length - 2 && pts[i + 1].x < x) i++; const a = pts[i], b = pts[i + 1], f = Math.max(0, Math.min(1, (x - a.x) / (b.x - a.x || 1))); return a.y + (b.y - a.y) * f; };
    g.globalAlpha = 1; g.lineJoin = 'round';
    for (const [at, size, beat] of TENTS) {
      const w = w0 * size, h = w * .54, x = pts[camp.mid].x + at * w0, y = crest(x) + 1.5, gust = .35 + .65 * noise(t * .5, beat * 10 | 0);
      const f = (o) => gust * Math.sin(t * (4.6 + beat * .4) + o) * w * .024, sway = gust * w * .045 + f(1) * .5, tx = x - w * .06 + sway, ty = y - h;
      g.strokeStyle = door; g.lineWidth = .5; g.globalAlpha = .55; g.beginPath(); g.moveTo(x - w * .72, y); g.lineTo(tx, ty); g.lineTo(x + w * .78, y); g.stroke(); g.globalAlpha = 1;
      const left = () => { g.beginPath(); g.moveTo(x - w * .5, y); g.bezierCurveTo(x - w * .4 + f(0), y - h * .45 + f(2), x - w * .24 + f(1.3), y - h * .92, tx, ty); };
      left(); g.bezierCurveTo(x + w * .2 + f(2.2), y - h * .95 + f(.6), x + w * .42 + f(3), y - h * .5 + f(1.8), x + w * .52, y); g.closePath(); g.fillStyle = shade; g.fill();
      left(); g.quadraticCurveTo(x - w * .12 + f(2.8), y - h * .4, x - w * .02 + f(3.6) * .7, y); g.closePath(); g.fillStyle = lit; g.fill();
      g.beginPath(); g.moveTo(tx + w * .01, y - h * .72); g.quadraticCurveTo(x + w * .03 + f(4), y - h * .3, x + w * .1 + f(5) * 1.6, y); g.lineTo(x - w * .06, y); g.closePath(); g.fillStyle = door; g.fill();
    }
    campXY = [pts[camp.mid].x, pts[camp.mid].y]; campW = w0; return 1;
  }
  let campXY = null, campSeen = 0, campW = 0;

  // a shooting star somewhere in the open sky on screen: its place, slant, length and brightness are different every time
  function shoot(t, span) {
    const top = Math.min(view.pitch + span / 2, SKY_TOP), size = Math.min(view.hfov, span);
    for (let i = 0; i < 12; i++) {
      const len = size * (.16 + .16 * Math.random()), slant = (18 + 27 * Math.random()) * RAD, dAz = len * Math.cos(slant) * (Math.random() < .5 ? -1 : 1), drop = len * Math.sin(slant);
      const az = view.heading + (Math.random() - .5) * view.hfov * .6, alt = top - (.06 + .5 * Math.random()) * span;
      if ([0, .2, .4, .6, .8, 1].every((f) => alt - drop * f > skyAt(az + dAz * f) + 2 * RAD)) return { t, az, alt, dAz, drop, glow: .55 + .35 * Math.random() };
    }
    return null;                                           // looking at rock: try again soon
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
    if (CUR !== cur) { cur = CUR; asked = false; land = path = camp = plane = star = null; nightOn = false; t0 = ms + 1500; planeAt = 45; starAt = 60 + Math.random() * 60; if (shown) { shown = false; cv.classList.remove('on'); } kick = 0; kickAt = 9; needle = 0; }
    const t = (ms - t0) / 1000, busy = intro || flying || Cam.on || playEl.classList.contains('intro') || (typeof Exploded !== 'undefined' && Exploded.isOpen());   // the class outlives `intro` while the mist thins
    if (t < 0) return;
    if (t > 3 && !land && cur && !asked && !busy && (GLPano.ok || PREFS.theme === 'dark')) { asked = true; survey(cur); }
    if (!busy || needle) stepNeedle(t);                    // a tremble that has begun always settles
    const scene = !!land && !busy && (!GLPano.ok || GLPano.ready);   // not over an empty scene after a lost graphics context
    const dark = scene && PREFS.theme === 'dark' && !LastLight.on(), tents = scene && !!camp && GLPano.ok && GLPano.style !== 'outline', on = dark || tents;
    if (dark !== nightOn) { nightOn = dark; upAt = t; lastView = ''; }
    if (on !== shown) { shown = on; cv.classList.toggle('on', on); lastView = ''; }
    if (!on) { campSeen = 0; return; }                     // hidden (it keeps the last picture while it fades out)
    const { W, H } = cssSize(), v = `${view.heading},${view.pitch},${view.hfov},${curEye()},${W},${H}`;
    if (v === lastView && (!dark && !campSeen || ms - lastT < (dark && star ? 0 : dark && plane ? 32 : 66))) return;   // by day with the camp out of sight there is nothing to move
    lastView = v; lastT = ms;
    const k = Math.min(3, devicePixelRatio || 1), w = Math.round(W * k), h = Math.round(H * k);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); drawn = 0;
    campSeen = tents ? drawCamp(t, W) : 0; if (dark) night(t, W, H, k);
  }

  // ---------- the postcard's corner ----------
  // The bottom left corner is swapped for thin strips showing the same paper, buttons and all, placed where a gently rolled
  // sheet would put them. Only transforms and opacity change while it moves. Reach for the corner and the paper lies down;
  // a press on it goes to the button underneath, so nothing ever stops working.
  const card = $('lp-card'), curl = $('lp-curl'), STRIPS = 20;
  const LOOK = ['display', 'box-sizing', 'width', 'height', 'padding', 'gap', 'align-items', 'justify-content', 'place-items', 'flex', 'margin', 'transform', 'transform-origin', 'text-transform', 'font-family', 'font-size', 'font-style', 'font-weight', 'line-height', 'letter-spacing',
    'font-size-adjust', 'text-align', 'text-decoration', 'white-space', 'color', 'background-color', 'border', 'border-radius', 'box-shadow', 'outline', 'outline-offset', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin'];
  let timer = 0, raf = 0, strips = null, settle = 0, held = 0, level = 0, freed = 0;
  const flat = () => { clearTimeout(timer); cancelAnimationFrame(raf); raf = settle = level = 0; card.style.clipPath = ''; curl.hidden = true; curl.textContent = ''; strips = null; };
  const later = (s) => { clearTimeout(timer); timer = setTimeout(lift, s * 1000); };
  // a picture of one of the card's rows: same look, no ids, nothing to focus
  function mirror(el) {
    const c = el.cloneNode(true), A = [el, ...el.querySelectorAll('*')], B = [c, ...c.querySelectorAll('*')];
    A.forEach((a, i) => { const q = getComputedStyle(a), b = B[i]; b.removeAttribute('id'); for (const k of LOOK) b.style.setProperty(k, q.getPropertyValue(k)); if (b.tagName === 'BUTTON' || b.tagName === 'A') b.tabIndex = -1; });
    c.style.position = 'absolute'; c.style.margin = 0; return c;
  }
  function build() {
    const cs = getComputedStyle(card), w = card.offsetWidth, h = card.offsetHeight, a = Math.round(Math.min(150, w * .36)), rad = parseFloat(cs.borderBottomLeftRadius) || 0;
    if (card.scrollHeight > card.clientHeight + 1) return null;
    Object.assign(curl.style, { left: card.offsetLeft + 'px', top: card.offsetTop + 'px', width: w + 'px', height: h + 'px', transform: cs.transform, transformOrigin: cs.transformOrigin });
    const sh = document.createElement('i'); sh.className = 'sh'; sh.style.cssText = `top:${h - a}px;width:${a}px;height:${a}px`; curl.append(sh);
    const rows = [...card.querySelectorAll('.lp-card-body > *')].filter((r) => r.offsetHeight && r.offsetTop + r.offsetHeight > h - a)
      .map((r) => { const m = mirror(r); m.style.left = r.offsetLeft + 'px'; m.style.top = r.offsetTop - (h - a) + 'px';
        const y = r.offsetTop - (h - a); return { m, lo: y - r.offsetLeft - r.offsetWidth, hi: y + r.offsetHeight - r.offsetLeft }; });   // where it lies across the strips
    const R2 = Math.SQRT2, st = a / STRIPS, S = [];
    for (let i = 0; i < STRIPS; i++) {
      const el = document.createElement('div'), s0 = Math.max(0, i * st - .8), s1 = (i + 1) * st + (i < STRIPS - 1 ? .8 : 0);
      el.className = 'st'; el.style.cssText = `top:${h - a}px;width:${a}px;height:${a}px;background:${cs.backgroundColor};border-bottom-left-radius:${rad}px;clip-path:polygon(0 ${s0}px,${a - s0}px ${a}px,${a - s1}px ${a}px,0 ${s1}px)`;
      for (const q of rows) if (q.hi > s0 - 6 && q.lo < s1 + 6) el.append(q.m.cloneNode(true));
      const d = document.createElement('i'); d.className = 'dk'; el.append(d); curl.append(el); S.push({ el, d, s: (i + .5) / STRIPS });
    }
    curl.hidden = false;
    const M = 160;                                         // the hole; the margin around it keeps the card's shadow
    card.style.clipPath = `path(evenodd, "M${-M} ${-M}H${w + M}V${h + M}H${-M}ZM-.5 ${h - a + .5}L${a - .5} ${h + .5}H-.5Z")`;
    return { S, sh, len: a / R2 };
  }
  function pose(l) {                                        // l: 0 flat .. 1 lifted
    level = l; const { S, sh, len } = strips, n = Math.SQRT1_2, ds = len / STRIPS; let px = 0;
    S.forEach((q, i) => {                                   // each strip is squeezed towards the crease by its tilt, so a line drawn across the paper stays one line
      const a = 1.15 * l * q.s ** 1.3, c = Math.cos(a), h = (c - 1) / 2, k = (px - c * i * ds) * n; px += c * ds;
      q.el.style.transform = `matrix(${1 + h},${-h},${-h},${1 + h},${-k},${k})`; q.d.style.opacity = (Math.sin(2 * a) * .13).toFixed(3);
    });
    sh.style.opacity = Math.min(1, l * 2.2).toFixed(3); sh.style.transform = `translate(${(-5 * l).toFixed(2)}px,${(6 * l).toFixed(2)}px)`;
  }
  const liftAt = (t) => ss(0, 1.1, t) * (1 - ss(1.6, 3.6, t)) * (.86 + .14 * Math.sin(t * 7)) + .2 * ss(3.3, 3.8, t) * (1 - ss(3.8, 4.9, t));
  function lift() {
    if (card.hidden || document.hidden || PREFS.theme === 'dark' || card.querySelector('button:hover') || card.getAnimations().some((a) => a.playState === 'running')) { if (!card.hidden) later(6); return; }
    flat(); strips = build(); if (!strips) { later(35); return; }
    const s = performance.now(); let hushed = null;
    const step = (ms) => { const t = Math.max(0, ms - s) / 1000; if (t > 4.95 && !held && !hushed) { flat(); later(35 + Math.random() * 25); return; } if (PREFS.theme === 'dark') { flat(); later(6); return; }
      if (settle && !hushed) hushed = { ms, l: level }; const k = hushed && 1 - (ms - hushed.ms) / 160; if (hushed && k <= 0 && !held && ms - freed > 60) { flat(); later(35); return; }
      if (held) freed = ms; pose(hushed ? hushed.l * Math.max(0, k) : liftAt(t)); raf = requestAnimationFrame(step); };
    pose(0); raf = requestAnimationFrame(step);
  }
  if (!OFF) {
    // a card opening, closing or changing puts the paper flat and starts the wait again
    new MutationObserver(() => { flat(); if (!card.hidden) later(5); }).observe(card, { attributes: true, attributeFilter: ['hidden', 'class'] });
    addEventListener('resize', () => { if (!card.hidden) { flat(); later(6); } });
    // the browser decides what counts as a click (not a scroll, not a right click); the strips stay until the finger is up
    curl.addEventListener('pointerover', () => { settle = 1; });
    card.addEventListener('pointerover', (e) => { if (strips && e.target.closest('button, a')) settle = 1; });   // a button must not be half hovered, half copy
    card.addEventListener('focusin', () => { if (strips) settle = 1; });     // the focus ring must not be hidden under the paper
    curl.addEventListener('pointerdown', () => { held = settle = 1; });
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { held = 0; });
    curl.addEventListener('click', (e) => { flat(); later(35); const b = document.elementFromPoint(e.clientX, e.clientY), press = b && b.closest('#lp-card button, #lp-card a'); if (press) press.click(); });
  }
  return { frame, needle: () => needle, climbLine,
    state: () => ({ off: OFF, shown, night: nightOn, camp: camp && { seen: !!campSeen, xy: campXY, az: camp.az, d: camp.d, r: camp.r, w: campW }, stars: drawn, path: path && path.length, plane: !!plane, star: star && { ...star }, lifted: !!strips }),
    test: { level: () => level, star: () => { starAt = 0; }, plane: () => { planeAt = 0; }, planeOn: (s) => { plane.t -= s; }, planeXY: () => planeXY, lift, climb: () => path, hold: (l) => { flat(); strips = build(); if (strips) pose(l); return !!strips; } } };
})();
