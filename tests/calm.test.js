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
  await C(page, () => failOld()); await page.waitForTimeout(400);
  H.check(await C(page, () => Calm.state().shown && !!Calm.state().path), 'a late failure from the last place does not put the lights out');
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
  // nothing is painted on the mountains except along the climbers' crest
  const over = await C(page, async () => {
    const cv = document.getElementById('calm'), k = cv.width / innerWidth, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const xs = []; for (let x = 4; x < innerWidth; x++) xs.push(x);
    const rows = window.__game.glSkylineRows(xs), lamps = Calm.test.climb().map((p) => project(p.az, p.d, p.h));
    let sky = 0, land = 0;
    xs.forEach((x, i) => { for (let y = 0; y < innerHeight; y++) { if (d[((Math.round(y * k) * cv.width) + Math.round(x * k)) * 4 + 3] < 40) continue;
      if (rows[i] === null || y < rows[i]) sky++; else if (!lamps.some((q) => Math.hypot(q.x - x, q.y - y) < 45)) land++; } });
    return { sky, land };
  });
  H.check(over.sky > 5 && over.land === 0, `lights sit in the sky, none on the mountains (${over.sky} sky, ${over.land} on land)`);
  await H.shot(page, 'calm-night');
  const turns = await C(page, async () => { const n = document.getElementById('rose-needle'), S = new Set(); const t = performance.now(); while (performance.now() - t < 34000 && S.size < 5) { S.add(n.getAttribute('transform')); await new Promise((r) => setTimeout(r, 60)); } return S.size; });
  H.check(turns >= 5, 'the compass needle trembles on its own');
  H.check(await page.waitForFunction(() => Calm.needle() === 0, null, { timeout: 15000, polling: 50 }).then(() => true, () => false), 'and settles back on north');
  // while the panorama hands over to the map its shell keeps the class "intro": no lights over the map
  const hid = await C(page, async () => { const p = document.getElementById('play'); p.classList.add('intro'); await new Promise((r) => setTimeout(r, 500)); const o = Calm.state().shown || +getComputedStyle(document.getElementById('calm')).opacity > 0; p.classList.remove('intro'); return !o; });
  H.check(hid, 'the lights stay out while the view hands over to the map');
  await C(page, () => setAppTheme('light'));
  await page.waitForFunction(() => !Calm.state().shown, null, { timeout: 10000 });
  H.check(await C(page, () => getComputedStyle(document.getElementById('calm')).display === 'none'), 'light mode has no night lights');
  await page.close();

  // --- the postcard, light: the corner lifts and nothing stops working
  const B = await H.open({ browser, theme: 'light', query: '?engine=terra&nointro&calm&vp=pangarchulla', viewport: { width: 1280, height: 760 } });
  await B.page.waitForFunction(() => !document.getElementById('lp-card').hidden, null, { timeout: 90000, polling: 300 });
  await B.page.waitForTimeout(1500);
  const box = { x: 800, y: 540, width: 300, height: 220 }, before = await B.page.screenshot({ clip: box });
  H.check(await C(B.page, () => Calm.test.hold(1)), 'the corner lifts');
  const lifted = await B.page.screenshot({ clip: box });
  await H.shot(B.page, 'calm-paper');
  H.check(!before.equals(lifted), 'the lifted corner shows');
  const paper = await C(B.page, () => { const c = document.getElementById('lp-card').getBoundingClientRect(), el = document.querySelector('#lp-curl .sh'), a = parseFloat(el.style.width), s = [...document.querySelectorAll('#lp-curl .st')];
    // most of the strips are the card's own paper, and a tap there does not fall through to the map or the route strip
    const same = s.filter((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).backgroundColor === getComputedStyle(document.getElementById('lp-card')).backgroundColor).length;
    const k = document.elementFromPoint(c.left + a * .42, c.bottom - a * .42); return { same, all: s.length, hit: !!k && !!k.closest('#lp-curl') }; });
  H.check(paper.all > 10 && paper.same === paper.all, `the corner is made of the card's paper (${paper.same} of ${paper.all} strips)`);
  H.check(paper.hit, 'a tap on the lifted paper does not reach what is behind the card');
  const hit = await C(B.page, () => { const b = document.getElementById('lp-dive-btn'), r = b.getBoundingClientRect(), bad = []; const n = 14;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const X = (i / n) * 2 - 1, Y = (j / n) * 2 - 1; if (Math.hypot(Math.max(0, Math.abs(X) * r.width / 2 - r.width / 2 + r.height / 2), Y * r.height / 2) > r.height / 2 - 4) continue;
      const e = document.elementFromPoint(r.x + r.width * i / n, r.y + r.height * j / n); if (!e || !b.contains(e)) bad.push([i, j]); } return bad.length; });
  H.check(hit === 0, `Dive in can be pressed all over while the paper is up (${hit} dead spots)`);
  await C(B.page, () => Calm.test.lift());
  await B.page.waitForFunction(() => !Calm.state().lifted, null, { timeout: 30000 });
  H.check(await C(B.page, () => document.getElementById('lp-card').style.clipPath === '' && !document.getElementById('lp-curl').childElementCount), 'it settles and cleans up');
  await C(B.page, () => { Calm.test.lift(); }); await B.page.waitForFunction(() => Calm.state().lifted, null, { timeout: 5000 });
  await C(B.page, () => setAppTheme('dark')); await B.page.waitForTimeout(300);
  H.check(!(await C(B.page, () => Calm.state())).lifted, 'turning dark puts the light paper away at once');
  await C(B.page, () => setAppTheme('light'));
  await C(B.page, () => { Calm.test.hold(1); document.getElementById('lp-card-close').click(); }); await B.page.waitForTimeout(100);
  H.check(await C(B.page, () => document.getElementById('lp-curl').hidden && document.getElementById('lp-card').style.clipPath === ''), 'closing the card takes the corner with it');
  await B.page.close();

  // --- off by default in tests, so every other picture stays the same; off for people who ask for less motion
  const D = await H.open({ browser, theme: 'dark', noMap: true });
  H.check(await C(D.page, () => Calm.state().off), 'off without ?calm in tests');
  await D.page.emulateMedia({ reducedMotion: 'reduce' }); await D.page.goto(D.page.url() + (D.page.url().includes('?') ? '&' : '?') + 'calm'); await D.page.waitForFunction(() => typeof Calm !== 'undefined');
  H.check(await C(D.page, () => Calm.state().off), 'off with reduced motion');
  const all = [...errors, ...B.errors, ...D.errors]; H.check(!all.length, 'no console errors ' + all.slice(0, 2).join(' | '));
});
