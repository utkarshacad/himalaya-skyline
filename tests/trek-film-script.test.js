// Scripted trek film (Deep Time pattern, owner 18 Dec): while the film plays, one tiny timed line names the day and
// then each place with its height (never the story); when the film ends the camera is handed over ("Yours now"):
// dragging turns the view round the whole route, and play starts the film again. Runs on both treks.
const fs = require('fs');
const H = require('./harness');

H.run('trek film: scripted beats and "Yours now" handback', async (keep) => {
  const { chromium } = require('playwright');
  const base = await H.serve();
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  fs.mkdirSync(H.OUT, { recursive: true });
  for (const trek of ['pangarchulla', 'annapurna-base-camp']) {
    const page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/favicon/.test((m.location() || {}).url || '') && errors.push(m.text()));
    await page.addInitScript(H.DRAW_SWITCH);
    await page.addInitScript(() => { try { localStorage.setItem('trek-theme', 'dawn'); localStorage.setItem('trek-look-tip', '1'); } catch (e) {} });
    await page.goto(base + `assets/treks/${trek}/flythrough.html?capture&noposter`);
    await page.waitForFunction(() => window.__fly && window.__fly.ready, null, { timeout: 90000 });
    const state = () => page.evaluate(() => { const b = document.getElementById('beat'), y = document.getElementById('yours');
      return { beat: b.classList.contains('on') && getComputedStyle(b).opacity === '1', n: b.querySelector('.n').textContent, s: b.querySelector('.t').textContent,
        yours: y.classList.contains('on') && getComputedStyle(y).opacity === '1', credits: document.getElementById('credits').classList.contains('on'),
        film: document.documentElement.dataset.film, eye: __fly.cam().eye.slice(), hand: __fly.handback }; });

    // a hold's beat while playing: the place and its height, in the corner where the paused card goes
    const hold = await page.evaluate(() => { const b = __fly.beats.find((x) => /Pass|Summit|Camp/.test(x.n)); return b && { t: b.t, n: b.n, s: b.s }; });
    H.check(!!hold, `${trek}: the film has place beats (${hold && hold.s})`);
    await page.evaluate((tt) => { __fly.seek(tt + .8, true); __fly.play(); __fly.tick(1 / 30); }, hold.t);
    let s = await state();
    H.check(s.film === 'play' && s.beat && s.s === hold.s && /\d m$/.test(s.s), `${trek}: while playing, the beat line shows "${s.n} · ${s.s}"`);
    await H.shot(page, `trek-beat-${trek}`);
    // pause: the line goes (the paused card takes the corner)
    await page.evaluate(() => { document.getElementById('play').click(); __fly.tick(1 / 30); });
    s = await state();
    H.check(!s.beat, `${trek}: paused, no beat line`);

    // the end: "Yours now", no credits, and a drag turns the camera round the route
    await page.evaluate(() => { __fly.seek(__fly.tAll, true); for (let i = 0; i < 3; i++) __fly.tick(1 / 30); });
    s = await state();
    H.check(s.hand && s.yours && !s.credits, `${trek}: at the end the view is handed over ("Yours now" shows, credits gone)`);
    await H.shot(page, `trek-yours-${trek}`);
    // the picture, not the chrome: average tone step between neighbouring samples above the timeline bar. The dawn haze is soft
    // (whole-screen tone spread passed only thanks to the old charcoal bar), but terrain still has texture: about 15 here, while
    // the same page with its canvases hidden (labels, mini map and text only) measures 5-7 (design review, 19 Dec)
    { const img = await H.pixels(page), yMax = await page.evaluate(() => { const b = document.getElementById('bar'); return b ? b.getBoundingClientRect().top * devicePixelRatio : Infinity; });
      const L = (x, y) => { const c = img.px(x, y); return c[0] + c[1] + c[2]; }; let d = 0, n = 0;
      for (let y = 0; y + 12 < Math.min(img.height, yMax); y += 12) for (let x = 0; x + 12 < img.width; x += 12) { d += Math.abs(L(x, y) - L(x + 12, y)) + Math.abs(L(x, y) - L(x, y + 12)); n++; }
      const tex = d / n;
      H.check(tex > 10, `${trek}: the handed-over view is a real picture of the range (texture ${tex.toFixed(1)})`); }
    await H.drawing(page, false);   // from here on only the camera and the words are checked
    const e0 = s.eye;
    await page.mouse.move(550, 340); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(550 + i * 24, 340 + i * 3); await page.mouse.up();
    await page.evaluate(() => { for (let i = 0; i < 40; i++) __fly.tick(1 / 30); });
    s = await state();
    const moved = Math.hypot(s.eye[0] - e0[0], s.eye[2] - e0[2]);
    H.check(moved > 2000, `${trek}: dragging turns the camera round the whole route (eye moved ${Math.round(moved)} m)`);
    H.check(!s.yours, `${trek}: "Yours now" steps aside once you take over`);
    // going back into the film by any route (here a seek) forgets the orbit, so the next ending hands over afresh
    await page.evaluate(() => { __fly.seek(__fly.tFilm * .5, true); __fly.tick(1 / 30); __fly.seek(__fly.tAll, true); for (let i = 0; i < 3; i++) __fly.tick(1 / 30); });
    s = await state();
    const o = await page.evaluate(() => ({ ...__fly.orb }));
    H.check(s.yours && o.yaw === 0 && o.pitch === 0 && o.zoom === 1, `${trek}: after going back into the film, the next ending says "Yours now" again with the orbit reset`);
    await page.mouse.move(550, 340); await page.mouse.down(); await page.mouse.move(700, 360); await page.mouse.up();
    // play again: back to the start of the film, orbit forgotten
    await page.evaluate(() => { document.getElementById('play').click(); __fly.tick(1 / 30); });
    const r = await page.evaluate(() => ({ t: __fly.t, orb: { ...__fly.orb } }));
    H.check(r.t < 1 && r.orb.yaw === 0 && r.orb.pitch === 0 && r.orb.zoom === 1 && !r.orb.used, `${trek}: play starts the film again from the beginning (t ${r.t.toFixed(2)})`);
    H.check(errors.length === 0, `${trek}: no errors` + (errors.length ? ': ' + errors[0] : ''));
    await page.close();
  }
  await browser.close();
  return null;
});
