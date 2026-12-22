// The cabin window and the map are one world (owner, 22 Dec 2026): the window shows our own painting of Everest, and one
// camera flies from it to the whole range and back (src/descent.js, pictures from tools/window/bake.py).
// Checks: the window really shows the painting; the map engine takes over with the same picture; the flight goes only up
// and ends on exactly the map that is there without it; the wordmark flies back in and gives the window back; a failed
// download falls back to the clouds and leaves a normal map. Time is stepped, so a slow machine sees the same frames.
//   node descent.test.js [out|back|fallback]     one part alone
const H = require('./harness');
const { PNG } = require('pngjs');
const W = 480, HT = 720, only = process.argv[2];
const grab = async (page) => PNG.sync.read(await page.screenshot());
const diff = (a, b) => { let s = 0, n = 0; for (let y = 0; y < HT; y += 3) for (let x = 0; x < W; x += 3) { const i = (y * W + x) * 4; for (let c = 0; c < 3; c++) s += Math.abs(a.data[i + c] - b.data[i + c]); n += 3; } return s / n; };
const spread = (a) => { const v = []; for (let y = 0; y < HT; y += 6) for (let x = 0; x < W; x += 6) { const i = (y * W + x) * 4; v.push(.3 * a.data[i] + .59 * a.data[i + 1] + .11 * a.data[i + 2]); } const m = v.reduce((p, q) => p + q) / v.length; return Math.sqrt(v.reduce((p, q) => p + (q - m) ** 2, 0) / v.length); };
const open = async (keep, more = {}) => { const o = await H.open({ theme: 'light', query: '?engine=terra&intro', viewport: { width: W, height: HT }, clock: true, ...more }); keep(o.browser); return o; };
const armed = (page) => page.waitForFunction(() => window.__landing && window.__landing.cabinView() && window.__landing.cabinView().hasImg && Descent.ready(map), null, { timeout: 90000 });
const state = (page) => page.evaluate(() => ({ p: window.__cabin.p, u: map._flight ? map._flight.u : null, alt: map._flight ? map._flight.alt : null, hidden: document.getElementById('lp-cabin').hidden, flying: document.getElementById('home').classList.contains('flying') }));
const clean = (errors, what) => H.check(errors.length === 0, what + ': no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));

H.run('descent: one camera from the window to the map and back', async (keep) => {
  if (!only || only === 'out') {
    const { page, browser, errors } = await open(keep);
    await armed(page); H.check(await page.evaluate(() => map._flight.warm && !map._flight.run), 'every program has been drawn once before the flight may start'); await H.pauseClock(page);
    // scroll to where the frame has slid past the screen but the camera has not left (the last stretch of the scroll starts it)
    await page.evaluate(() => { window.__cabinForce = .3; }); await H.stepFrames(page, 30); await page.evaluate(() => { window.__cabinForce = .4; }); await H.stepFrames(page, 4);
    const cabin = await grab(page); H.check(spread(cabin) > 20, `the window shows the painting, not a blank (spread ${spread(cabin).toFixed(0)})`);
    await page.evaluate(() => { document.getElementById('lp-cabin').style.visibility = 'hidden'; document.getElementById('lc-gl').style.visibility = 'hidden'; }); await H.stepFrames(page, 1);   // at once: no pin or button may still be fading
    const held = await grab(page), d0 = diff(cabin, held);
    H.check(d0 < 4, `the map engine shows the same picture at the hand-over (difference ${d0.toFixed(2)} of 255)`);
    H.check(spread(held) > 20, 'and it is a real picture');
    await page.evaluate(() => { document.getElementById('lp-cabin').style.visibility = ''; document.getElementById('lc-gl').style.visibility = ''; window.__cabinForce = null; });
    // the flight itself
    await page.keyboard.press('End');
    const seen = []; let st;
    for (let i = 0; i < 70; i++) { await H.stepFrames(page, 1, 192); st = await state(page); if (st.hidden) break; if (st.flying) seen.push(st); }
    H.check(st.hidden && !st.flying && st.u === null, 'the flight ends on the map, with the window gone');
    H.check(seen.length > 8 && seen.every((s, i) => !i || s.alt >= seen[i - 1].alt - 1), `the camera only climbs (${seen.length} steps, ${Math.round(seen[0] && seen[0].alt)} m to ${Math.round((seen.at(-1) || {}).alt / 1000)} km)`);
    // an even pace (owner, 22 Dec: "much much much more smooth"): how far the picture moves per step rises once, holds and settles, never a second surge
    const sp = await page.evaluate(() => { const f = map._flight || (Descent.at(map, 0), map._flight), own = map._ownMatrices(), S = []; f.measure();
      const cam = (k) => { f.u = f.at(k); return f.camera(own); };
      for (let i = 0; i < 40; i++) { const a = cam(i / 40), ra = { ...f.now, alt: f.alt }, b = cam((i + 1) / 40); let s = 0, n = 0;
        for (const x of [-.6, .2, .6]) for (const y of [-.7, -.3, .1, .5]) { const r = Terra.kit.norm(Terra.kit.cross(ra.fwd, [0, 0, 1])), up = Terra.kit.cross(r, ra.fwd), g = [0, 1, 2].map((j) => ra.fwd[j] + r[j] * x * ra.tan[0] + up[j] * y * ra.tan[1]); if (g[2] > -.01) continue;
          const z = ra.alt * f.scale, X = a.origin[0] - g[0] * z / g[2] - b.origin[0], Y = a.origin[1] - g[1] * z / g[2] - b.origin[1], m = b.vp, q = m[3] * X + m[7] * Y + m[15]; if (q <= 0) continue;
          s += Math.hypot(((m[0] * X + m[4] * Y + m[12]) / q - x) * innerWidth / innerHeight, (m[1] * X + m[5] * Y + m[13]) / q - y); n++; }
        S.push(s / n); } Descent.release(map); return S; });
    const mid = sp.slice(4), hi = Math.max(...mid), lo = Math.min(...mid);
    H.check(lo > 0 && hi / lo < 1.6, `equal shares of the flight move the picture equally (fastest is ${(hi / lo).toFixed(2)} times the slowest)`);
    // the last flight frame and the map without a flight are the same frame
    const same = await page.evaluate(() => { const px = () => { map._mat = null; map._draw(); const g = map.gl, a = new Uint8Array(200 * 200 * 4); g.readPixels(100, 200, 200, 200, g.RGBA, g.UNSIGNED_BYTE, a); return a; };
      map.stop(); const a = px(); Descent.at(map, 1); const b = px(); Descent.release(map); let m = 0, v = 0; for (let i = 0; i < a.length; i++) { m += Math.abs(a[i] - b[i]) / a.length * 4 / 3; v = Math.max(v, Math.abs(a[i] - a[i % 4])); } return { m, v }; });
    H.check(same.m < .5 && same.v > 10, `it lands on exactly the map's own picture (average difference ${same.m.toFixed(3)} of 255, picture range ${same.v})`);
    clean(errors, 'out'); await browser.close();
  }
  if (!only || only === 'back') {
    const { page, browser, errors } = await open(keep, { query: '?engine=terra&intro', theme: 'dark' });
    await armed(page); await H.pauseClock(page);
    await page.evaluate(() => { const real = Descent.out; Descent.out = (m, d) => { Descent.release(m); d(); Descent.out = real; }; });   // the way out has its own part
    await page.keyboard.press('End');
    for (let i = 0; i < 40 && !(await state(page)).hidden; i++) await H.stepFrames(page, 1, 192);
    // from a zoomed-in place, not only from the opening view
    await page.evaluate(() => { map.stop(); map.jumpTo({ center: [79.6, 30.5], zoom: 7.5, pitch: 30, bearing: 0 }); }); await H.stepFrames(page, 4);
    // a map turned round and seen from straight above: the flight starts on that very picture and turns the short way
    const turn = await page.evaluate(() => { map.stop(); map.jumpTo({ center: [83.2, 30.4], zoom: 4.7, pitch: 0, bearing: -150 }); const f = map._flight || (Descent.at(map, 1), map._flight), own = map._ownMatrices(), dirs = [];
      f.turn = null; for (let i = 0; i <= 40; i++) { f.u = 1 - i / 40; f.camera(own); if (f.u > 0) dirs.push(Math.atan2(f.now.fwd[0], f.now.fwd[1]) * 180 / Math.PI); } Descent.release(map);
      let sum = 0, step = 0; for (let i = 1; i < dirs.length; i++) { const d = Math.abs((dirs[i] - dirs[i - 1] + 540) % 360 - 180); sum += d; step = Math.max(step, d); } return { sum, step }; });
    H.check(turn.sum < 181 && turn.step < 15, `a turned map turns back the short way (${turn.sum.toFixed(0)} degrees, at most ${turn.step.toFixed(1)} a step)`);
    const off = await page.evaluate(() => { map.jumpTo({ center: [83.2, 30.4], zoom: 4.7, pitch: 20, bearing: 70 }); Descent.at(map, 1); const f = map._flight, own = map._ownMatrices(), v = own.view; f.turn = null; f.u = .9999; f.camera(own);
      const d = f.now.fwd[0] * -v[2] + f.now.fwd[1] * -v[6] + f.now.fwd[2] * -v[10]; Descent.release(map); return Math.acos(Math.min(1, d)) * 180 / Math.PI; });
    H.check(off < .5, `and it starts out looking where the map looks (${off.toFixed(2)} degrees off)`);
    await page.evaluate(() => map.jumpTo({ center: [79.6, 30.5], zoom: 7.5, pitch: 30, bearing: 0 })); await H.stepFrames(page, 4);
    await page.evaluate(() => { const j = map.jumpTo.bind(map); window.__jump = []; map.jumpTo = (...a) => { window.__jump.push(map._flight ? map._flight.u : null); return j(...a); }; });
    await page.evaluate(() => document.getElementById('home-brand').click());
    const seen = []; let st;
    for (let i = 0; i < 50; i++) { await H.stepFrames(page, 1, 256); st = await state(page); seen.push(st); if (st.u === 0 && st.p < .01) break; }
    H.check(seen.some((s) => s.u > .2 && s.u < .9), 'the wordmark flies the camera back');
    H.check(await page.evaluate(() => window.__jump.length > 0 && window.__jump.every((u) => u === 0)), 'the map is put back on the whole range only once the window hides it');
    // one swipe finishes the move by itself, but scrolling up still turns it round
    await page.keyboard.press('PageDown'); await H.stepFrames(page, 4, 32); await page.keyboard.press('PageDown'); await H.stepFrames(page, 10, 32); const on = await state(page);
    await page.keyboard.press('ArrowUp'); for (let i = 0; i < 40; i++) await H.stepFrames(page, 1, 64); st = await state(page);
    H.check(on.p > .02 && !st.flying && !st.hidden && st.u === 0 && st.p < on.p, `scrolling up stops the take-off (progress ${on.p.toFixed(2)}, then ${st.p.toFixed(2)})`);
    await page.keyboard.press('Home'); for (let i = 0; i < 40; i++) await H.stepFrames(page, 1, 96); st = await state(page);
    H.check(!st.hidden && st.p < .02, `and the frame closes round the view (progress ${st.p.toFixed(2)})`);
    const a = await grab(page); H.check(spread(a) > 12, `the window is back with its view (spread ${spread(a).toFixed(0)})`);
    // the phone takes the map's surface away while the visitor sits at the window: the flight must get ready again
    await page.evaluate(() => { const x = map.gl.getExtension('WEBGL_lose_context'); window.__lose = x; x.loseContext(); }); await H.stepFrames(page, 4);
    H.check(await page.evaluate(() => !Descent.ready(map)), 'a lost surface means not ready');
    await page.evaluate(() => window.__lose.restoreContext());
    let back = false; for (let i = 0; i < 100 && !back; i++) { await H.stepFrames(page, 4); await new Promise((r) => setTimeout(r, 150)); back = await page.evaluate(() => Descent.ready(map)); }
    H.check(back, 'and the flight is ready again once it comes back');
    // and if it never comes back: the clouds take over, and the map keeps its pins and buttons
    await page.evaluate(() => { Descent.ready = () => false; }); await page.keyboard.press('End');
    for (let i = 0; i < 160 && !(st = await state(page)).hidden; i++) await H.stepFrames(page, 1, 192);
    H.check(st.hidden && !st.flying, 'without a flight the clouds part, and the map has its pins and buttons back');
    clean(errors, 'back'); await browser.close();
  }
  if (!only || only === 'fallback') {
    const { page, browser, errors } = await open(keep, { init: () => { const f = window.fetch; window.fetch = (u, ...r) => /everest-above/.test(String(u)) ? Promise.reject(new Error('offline')) : f(u, ...r); } });
    await page.waitForFunction(() => map && map.ready && window.__landing.cabinView().hasImg && !Descent.can(map), null, { timeout: 90000 }); await H.pauseClock(page);
    await H.stepFrames(page, 4);
    H.check((await state(page)).u === null, 'a failed download hands the camera back to the map');
    await page.keyboard.press('End');
    let st, cover = 0; for (let i = 0; i < 90; i++) { await H.stepFrames(page, 1, 192); st = await state(page); cover = Math.max(cover, st.p); if (st.hidden) break; }
    H.check(st.hidden && cover > .62, 'the clouds part onto the map instead');
    const a = await grab(page); H.check(spread(a) > 8, `which is drawn (spread ${spread(a).toFixed(0)})`);
    clean(errors, 'fallback'); await browser.close();
  }
});
