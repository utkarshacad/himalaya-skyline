// Calm movements (src/calm.js): night lights in the dark panorama, the trembling compass, the postcard's lifted corner and
// lamp light. They must stay out of the way: off in light mode, off with reduced motion, never over a button.
const H = require('./harness');
const C = (page, f) => page.evaluate(f);
H.run('calm movements: night lights, compass, paper corner', async (keep) => {
  // --- night panorama and compass
  const { page, browser, errors } = await H.open({ theme: 'dark', noMap: true, query: '?calm', viewport: { width: 1280, height: 760 } });
  keep(browser);
  await H.enter(page, 'pangarchulla');
  await page.waitForFunction(() => Calm.state().shown && Calm.state().stars > 0, null, { timeout: 60000, polling: 200 });
  const st = await C(page, () => Calm.state());
  H.check(st.stars > 25, `stars are out (${st.stars} in view)`);
  H.check(st.path >= 12, `the headlamps have a crest to climb (${st.path} points)`);
  await page.waitForTimeout(16000);
  await C(page, () => Calm.test.plane()); await page.waitForTimeout(1500);
  H.check((await C(page, () => Calm.state())).plane, 'the far plane sets off');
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
  const hit = await C(B.page, () => { const b = document.getElementById('lp-dive-btn'), r = b.getBoundingClientRect(), bad = []; const n = 14;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const X = (i / n) * 2 - 1, Y = (j / n) * 2 - 1; if (Math.hypot(Math.max(0, Math.abs(X) * r.width / 2 - r.width / 2 + r.height / 2), Y * r.height / 2) > r.height / 2 - 4) continue;
      const e = document.elementFromPoint(r.x + r.width * i / n, r.y + r.height * j / n); if (!e || !b.contains(e)) bad.push([i, j]); } return bad.length; });
  H.check(hit === 0, `Dive in can be pressed all over while the paper is up (${hit} dead spots)`);
  await C(B.page, () => Calm.test.lift());
  await B.page.waitForFunction(() => !Calm.state().lifted, null, { timeout: 30000 });
  H.check(await C(B.page, () => document.getElementById('lp-card').style.clipPath === '' && !document.getElementById('lp-curl').childElementCount), 'it settles and cleans up');
  await C(B.page, () => { Calm.test.hold(1); document.getElementById('lp-card-close').click(); }); await B.page.waitForTimeout(100);
  H.check(await C(B.page, () => document.getElementById('lp-curl').hidden), 'closing the card takes the corner with it');
  await B.page.close();

  // --- off by default in tests, so every other picture stays the same; off for people who ask for less motion
  const D = await H.open({ browser, theme: 'dark', noMap: true });
  H.check(await C(D.page, () => Calm.state().off), 'off without ?calm in tests');
  await D.page.emulateMedia({ reducedMotion: 'reduce' }); await D.page.goto(D.page.url() + (D.page.url().includes('?') ? '&' : '?') + 'calm'); await D.page.waitForFunction(() => typeof Calm !== 'undefined');
  H.check(await C(D.page, () => Calm.state().off), 'off with reduced motion');
  const all = [...errors, ...B.errors, ...D.errors]; H.check(!all.length, 'no console errors ' + all.slice(0, 2).join(' | '));
});
