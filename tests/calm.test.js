// Calm movements (src/calm.js): night lights in the dark panorama, the trembling compass, the postcard's lifted corner and
// lamp light. They must stay out of the way: off in light mode, off with reduced motion, never over a button.
const H = require('./harness');
const C = (page, f) => page.evaluate(f);
H.run('calm movements: night lights, compass, paper corner', async (keep) => {
  // --- night panorama and compass
  const { page, browser, errors } = await H.open({ theme: 'dark', noMap: true, query: '?calm', viewport: { width: 1280, height: 760 } });
  keep(browser);
  // leave one place before its survey answers; when that survey fails later, the next place keeps its lights
  await C(page, () => { const real = window.ask; window.ask = (w, m, ...a) => m.cmd === 'calm' ? new Promise((_, no) => { window.failOld = () => no(new Error('late')); }) : real(w, m, ...a); window.askBack = () => { window.ask = real; }; });
  await H.enter(page, 'kalapatthar');
  await page.waitForFunction(() => window.failOld, null, { timeout: 60000, polling: 200 });
  await C(page, () => { askBack(); goHome(); }); await H.homeSettled(page);
  await H.enter(page, 'pangarchulla');
  await page.waitForFunction(() => Calm.state().shown && Calm.state().stars > 0, null, { timeout: 60000, polling: 200 });
  await C(page, () => failOld()); await H.hold(page, 400, 'real time has to pass');
  H.check(await C(page, () => Calm.state().shown && !!Calm.state().path), 'a late failure from the last place does not put the lights out');
  await page.waitForFunction(() => Calm.state().stars > 25, null, { timeout: 20000, polling: 200 }).catch(() => {});   // they come out one after another
  const st = await C(page, () => Calm.state());
  H.check(st.stars > 25, `stars are out (${st.stars} in view)`);
  H.check(st.path >= 12, `the headlamps have a crest to climb (${st.path} points)`);
  const litNear = (what) => page.waitForFunction((what) => {
    const cv = document.getElementById('calm'), k = cv.width / innerWidth, pts = what === 'plane' ? [Calm.test.planeXY()] : Calm.test.climb().map((p) => project(p.az, p.d, p.h)).map((p) => [p.x, p.y]);
    return pts.some((p) => { if (!p || p[0] < 4 || p[1] < 4 || p[0] > innerWidth - 4 || p[1] > innerHeight - 4) return false; const d = cv.getContext('2d').getImageData(Math.round((p[0] - 3) * k), Math.round((p[1] - 3) * k), Math.ceil(6 * k), Math.ceil(6 * k)).data; let m = 0; for (let i = 3; i < d.length; i += 4) m = Math.max(m, d[i]); return m > 60; });
  }, what, { timeout: 40000, polling: 200 }).then(() => true, () => false);
  H.check(await litNear('lamps'), 'headlamps are lit on the crest');
  await C(page, () => Calm.test.plane()); await page.waitForFunction(() => Calm.state().plane, null, { timeout: 10000 });
  await C(page, () => Calm.test.planeOn(20));
  H.check(await litNear('plane'), 'the far plane crosses the sky');
  // shooting stars: one short streak at a time, in open sky, never the same twice, then the sky is still again
  const seen = [];
  for (let i = 0; i < 4; i++) {
    await C(page, () => Calm.test.star());
    const s = await page.waitForFunction(() => Calm.state().star, null, { timeout: 20000 }).then((h) => h.jsonValue()).catch(() => null);
    if (s) seen.push(s);
    await page.waitForFunction(() => !Calm.state().star, null, { timeout: 20000 }).catch(() => {});
  }
  H.check(seen.length === 4 && new Set(seen.map((s) => s.az.toFixed(4) + s.alt.toFixed(4) + s.dAz.toFixed(4))).size === 4, `shooting stars come one at a time, each in its own place (${seen.length})`);
  H.check(!(await C(page, () => Calm.state().star)), 'and the sky is still again after each');
  // nothing is painted on the mountains except along the climbers' crest and at the camp
  const over = await C(page, async () => {
    const cv = document.getElementById('calm'), k = cv.width / innerWidth, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const xs = []; for (let x = 4; x < innerWidth; x++) xs.push(x);
    const rows = window.__game.glSkylineRows(xs), lamps = Calm.test.climb().map((p) => project(p.az, p.d, p.h)), tents = Calm.state().camp && Calm.state().camp.xy;
    let sky = 0, land = 0;
    xs.forEach((x, i) => { for (let y = 0; y < innerHeight; y++) { if (d[((Math.round(y * k) * cv.width) + Math.round(x * k)) * 4 + 3] < 40) continue;
      if (rows[i] === null || y < rows[i]) sky++; else if (!lamps.some((q) => Math.hypot(q.x - x, q.y - y) < 45) && !(tents && Math.hypot(tents[0] - x, tents[1] - y) < 60)) land++; } });
    return { sky, land };
  });
  H.check(over.sky > 5 && over.land === 0, `lights sit in the sky, none on the mountains (${over.sky} sky, ${over.land} on land)`);
  await H.shot(page, 'calm-night');
  // stars are pin-points (no blur), reach the top of the picture, and stay few at any zoom
  const sky = await C(page, () => { const cv = document.getElementById('calm'), g = cv.getContext('2d'), W = cv.width, H = cv.height, d = g.getImageData(0, 0, W, H).data, seen = new Uint8Array(W * H), dots = [], k0 = W / innerWidth, tents = Calm.state().camp && Calm.state().camp.xy;
    for (let i = 0; i < W * H; i++) { if (seen[i] || d[i * 4 + 3] < 24) continue; const st = [i]; seen[i] = 1; let n = 0, y0 = H;
      while (st.length) { const q = st.pop(), x = q % W, y = q / W | 0; n++; y0 = Math.min(y0, y); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, k = Y * W + X; if (X >= 0 && X < W && Y >= 0 && Y < H && !seen[k] && d[k * 4 + 3] >= 24) { seen[k] = 1; st.push(k); } } }
      if (!tents || Math.hypot(i % W / k0 - tents[0], (i / W | 0) / k0 - tents[1]) > 60) dots.push([n, y0 / H]); }   // the camp is not a light
    const small = dots.filter((q) => q[0] <= 12); return { n: small.length, big: dots.length - small.length }; });
  H.check(sky.n >= 12 && sky.n < 170 && sky.big <= 5, `stars are pin-points, not blurs, and not a crowd (${sky.n} points, ${sky.big} larger lights)`);
  // each star fades in and out, so one glance can miss some: count the different ones seen over a few breaths
  const top = await C(page, async () => { const cv = document.getElementById('calm'), g = cv.getContext('2d'), W = cv.width, h = cv.height * .15 | 0, seen = new Set();
    for (let n = 0; n < 12; n++) { const d = g.getImageData(0, 0, W, h).data; for (let i = 0; i < W * h; i++) if (d[i * 4 + 3] >= 24) seen.add((i % W >> 4) + ',' + ((i / W | 0) >> 4)); await new Promise((r) => setTimeout(r, 500)); } return seen.size; });
  H.check(top >= 3, `stars go right up to the top of the picture (${top} seen in the top 15 %)`);
  const zoom = await C(page, async () => { const o = view.hfov, r = []; for (const f of [2.1, 1.2, .7]) { PanoCam.lens(f); view.hfov = f; await new Promise((q) => setTimeout(q, 700)); r.push(Calm.state().stars); } PanoCam.lens(o); view.hfov = o; return r; });
  H.check(Math.min(...zoom) >= 20 && Math.max(...zoom) < 180, `wide or narrow, there are about as many (${zoom})`);
  const turns = await C(page, async () => { const n = document.getElementById('rose-needle'), S = new Set(); const t = performance.now(); while (performance.now() - t < 34000 && S.size < 5) { S.add(n.getAttribute('transform')); await new Promise((r) => setTimeout(r, 60)); } return S.size; });
  H.check(turns >= 5, 'the compass needle trembles on its own');
  H.check(await page.waitForFunction(() => Calm.needle() === 0, null, { timeout: 15000, polling: 50 }).then(() => true, () => false), 'and settles back on north');
  // while the panorama hands over to the map its shell keeps the class "intro": no lights over the map
  const hid = await C(page, async () => { const p = document.getElementById('play'); p.classList.add('intro'); await new Promise((r) => setTimeout(r, 500)); const o = Calm.state().shown || +getComputedStyle(document.getElementById('calm')).opacity > 0; p.classList.remove('intro'); return !o; });
  H.check(hid, 'the lights stay out while the view hands over to the map');
  await C(page, () => setAppTheme('light'));
  await page.waitForFunction(() => !Calm.state().night, null, { timeout: 10000 });
  // the camp: three small tents on flat ground, day and night, moving in the wind, and asking for nothing when they are out of sight
  await page.waitForFunction(() => Calm.state().camp && Calm.state().camp.seen, null, { timeout: 15000 });
  const camp = await C(page, async () => { const cv = document.getElementById('calm'), g = cv.getContext('2d'), k = cv.width / innerWidth, [x, y] = Calm.state().camp.xy, R = 60;
    const look = () => g.getImageData((x - R) * k, (y - R) * k, 2 * R * k, 2 * R * k).data, a = look(); let drawn = 0, other = 0; for (let i = 3; i < a.length; i += 4) if (a[i]) drawn++;
    const all = g.getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < all.length; i += 4) if (all[i]) other++;
    await new Promise((r) => setTimeout(r, 900)); const b = look(); let moved = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 8) moved++; return { drawn, other: other - drawn, moved, share: drawn / all.length * 4, d: Calm.state().camp.d }; });
  H.check(camp.drawn > 60 && camp.share < .004, `by day a small camp stands on the ridge (${camp.drawn} pixels)`);
  H.check(camp.moved > 10, `its cloth moves in the wind (${camp.moved})`);
  H.check(camp.other === 0, 'light mode has no night lights');
  const zooms = []; for (const deg of [100, 40, 6]) zooms.push(await page.evaluate(async (deg) => { const h = view.hfov, hd = view.heading; PanoCam.lens(deg * Math.PI / 180); view.heading = Calm.state().camp.az; await new Promise((r) => setTimeout(r, 500)); const c = Calm.state().camp, p = innerWidth / view.hfov; PanoCam.lens(h); view.heading = hd; return !c.seen || 2.1 * c.w <= c.r * p + .01; }, deg));
  H.check(zooms.every(Boolean), 'zoomed out or in, the tents never reach past the ridge they stand on');
  const away = await C(page, async () => { const h = view.heading; view.heading = Calm.state().camp.az + Math.PI; await new Promise((r) => setTimeout(r, 600)); const g = document.getElementById('calm').getContext('2d'), real = g.clearRect; let n = 0; g.clearRect = function () { n++; return real.apply(this, arguments); }; await new Promise((r) => setTimeout(r, 700)); delete g.clearRect; const seen = Calm.state().camp.seen; view.heading = h; return { n, seen }; });
  H.check(!away.seen && away.n === 0, `by day, with the camp out of sight, nothing is drawn (${away.n})`);
  await page.close();

  // --- the postcard, light: the corner lifts and nothing stops working
  const B = await H.open({ browser, theme: 'light', query: '?engine=terra&nointro&calm&vp=pangarchulla', viewport: { width: 1280, height: 760 } });
  await B.page.waitForFunction(() => !document.getElementById('lp-card').hidden, null, { timeout: 90000, polling: 300 });
  await H.hold(B.page, 1500, 'real time has to pass');
  const box = { x: 800, y: 540, width: 300, height: 220 }, before = await B.page.screenshot({ clip: box });
  H.check(await C(B.page, () => Calm.test.hold(1)), 'the corner lifts');
  const lifted = await B.page.screenshot({ clip: box });
  await H.shot(B.page, 'calm-paper');
  H.check(!before.equals(lifted), 'the lifted corner shows');
  const paper = await C(B.page, () => { const c = document.getElementById('lp-card').getBoundingClientRect(), el = document.querySelector('#lp-curl .sh'), a = parseFloat(el.style.width), s = [...document.querySelectorAll('#lp-curl .st')];
    // most of the strips are the card's own paper, and a tap there does not fall through to the map or the route strip
    const w = document.getElementById('lp-card').offsetWidth, same = s.filter((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).backgroundColor === getComputedStyle(document.getElementById('lp-card')).backgroundColor).length;
    const k = document.elementFromPoint(c.left + a * .42, c.bottom - a * .42); return { same, all: s.length, big: a / w, hit: !!k && !!k.closest('#lp-curl') }; });
  H.check(paper.big > .3, `the corner is large enough to notice (${Math.round(paper.big * 100)} % of the card)`);
  H.check(paper.all > 10 && paper.same === paper.all, `the corner is made of the card's paper (${paper.same} of ${paper.all} strips)`);
  // every row under the corner is on the paper too, also on a short card (a won one has a one-line goal)
  const rows = await C(B.page, () => { const g = document.getElementById('lp-card-goal'), was = g.innerHTML; g.textContent = 'Won'; document.getElementById('lp-card-blurb').hidden = true; Calm.test.hold(1);
    const c = document.getElementById('lp-card'), a = parseFloat(document.querySelector('#lp-curl .sh').style.width), under = [...document.querySelectorAll('.lp-card-body > *')].filter((r) => r.offsetHeight && r.offsetTop + r.offsetHeight - r.offsetLeft > c.offsetHeight - a + 4).map((r) => r.className || r.tagName);
    const miss = under.filter((n) => ![...document.querySelectorAll('#lp-curl .st > *')].some((m) => (m.className || m.tagName) === n)); g.innerHTML = was; document.getElementById('lp-card-blurb').hidden = false; Calm.test.hold(1); return { under: under.length, miss }; });
  H.check(rows.under >= 3 && !rows.miss.length, `every row the corner covers is drawn on it (${rows.under} rows, missing: ${rows.miss})`);
  H.check(paper.hit, 'a tap on the lifted paper does not reach what is behind the card');
  // the lifted corner covers part of Dive in: a press there still works, and nothing in the copy can be focused
  await C(B.page, () => { window.pressed = 0; document.getElementById('lp-dive-btn').onclick = () => { window.pressed++; }; });
  const at = await C(B.page, () => { const c = document.getElementById('lp-card').getBoundingClientRect(), b = document.getElementById('lp-dive-btn').getBoundingClientRect(); for (let y = b.bottom - 6; y > b.top; y -= 2) for (let x = b.left + 14; x < b.right - 14; x += 3) if (document.elementFromPoint(x, y).closest('#lp-curl')) return [x, y]; return null; });
  const press = async (how) => { await C(B.page, () => { window.pressed = 0; }); await B.page.mouse.move(5, 5); await C(B.page, () => Calm.test.lift()); await B.page.waitForFunction(() => Calm.test.level() > .5, null, { timeout: 5000, polling: 'raf' }).catch(async () => { console.log('  no lift for', how.toString().slice(0, 90), await C(B.page, () => [Calm.state().lifted, Calm.test.level(), !!document.querySelector('#lp-card button:hover')].join())); });
    await how(at[0], at[1]); await H.hold(B.page, 250, 'real time has to pass'); return C(B.page, () => window.pressed); };
  const cdp = await B.page.context().newCDPSession(B.page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] });
  const tap = async (x, y) => { await touch('touchStart', x, y); await touch('touchEnd'); };
  const got = at ? { click: await press((x, y) => B.page.mouse.click(x, y)), slow: await press((x, y) => B.page.mouse.click(x, y, { delay: 600 })), right: await press((x, y) => B.page.mouse.click(x, y, { button: 'right' })),
    tap: await press(tap), cancel: await press(async (x, y) => { await touch('touchStart', x, y); await touch('touchCancel'); }), after: await press(async (x, y) => { await touch('touchStart', x, y); await touch('touchCancel'); await H.hold(B.page, 400, 'real time has to pass'); await tap(x, y); }) } : {};
  H.check(got.click === 1 && got.slow === 1 && got.tap === 1 && got.after === 1 && got.right === 0 && got.cancel === 0, `the lifted paper over Dive in presses it once, and only for a real click or tap (${JSON.stringify(got)})`);
  await B.page.waitForFunction(() => !Calm.state().lifted, null, { timeout: 6000 }).catch(() => {});
  H.check(await C(B.page, () => !Calm.state().lifted), 'and the paper lies down');
  H.check(await C(B.page, () => { Calm.test.hold(1); const r = document.querySelectorAll('#lp-curl [id]').length + [...document.querySelectorAll('#lp-curl button, #lp-curl a')].filter((e) => e.tabIndex !== -1).length; Calm.test.hold(0); return r; }) === 0, 'the copy on the paper has no ids and no tab stops');
  await C(B.page, () => Calm.test.lift());
  await B.page.waitForFunction(() => !Calm.state().lifted, null, { timeout: 30000 });
  H.check(await C(B.page, () => document.getElementById('lp-card').style.clipPath === '' && !document.getElementById('lp-curl').childElementCount), 'it settles and cleans up');
  await C(B.page, () => { Calm.test.lift(); }); await B.page.waitForFunction(() => Calm.state().lifted, null, { timeout: 5000 });
  await C(B.page, () => setAppTheme('dark')); await H.hold(B.page, 300, 'real time has to pass');
  H.check(!(await C(B.page, () => Calm.state())).lifted, 'turning dark puts the light paper away at once');
  await C(B.page, () => setAppTheme('light'));
  await C(B.page, () => { Calm.test.hold(1); document.getElementById('lp-card-close').click(); }); await H.hold(B.page, 100, 'real time has to pass');
  H.check(await C(B.page, () => document.getElementById('lp-curl').hidden && document.getElementById('lp-card').style.clipPath === ''), 'closing the card takes the corner with it');
  await B.page.close();

  // --- off by default in tests, so every other picture stays the same; off for people who ask for less motion
  const D = await H.open({ browser, theme: 'dark', noMap: true });
  H.check(await C(D.page, () => Calm.state().off), 'off without ?calm in tests');
  await D.page.emulateMedia({ reducedMotion: 'reduce' }); await D.page.goto(D.page.url() + (D.page.url().includes('?') ? '&' : '?') + 'calm'); await D.page.waitForFunction(() => typeof Calm !== 'undefined');
  H.check(await C(D.page, () => Calm.state().off), 'off with reduced motion');
  const all = [...errors, ...B.errors, ...D.errors]; H.check(!all.length, 'no console errors ' + all.slice(0, 2).join(' | '));
});
