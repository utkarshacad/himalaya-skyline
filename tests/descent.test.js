// The cabin window and the map are one world (owner, 22 Dec 2026): the window shows our own painting of Everest, and one
// camera flies from it to the whole range and back (src/descent.js, pictures from tools/window/bake.py).
// Checks: the window really shows the painting; the map engine takes over with the same picture; the flight goes only up
// and ends on exactly the map that is there without it; the wordmark flies back in and gives the window back; a failed
// download falls back to the clouds and leaves a normal map. Time is stepped, so a slow machine sees the same frames.
//   node descent.test.js [out|control|back|again|fallback]     one part alone
const H = require('./harness');
const { PNG } = require('pngjs');
const W = 480, HT = 720, only = process.argv[2];
const grab = async (page) => PNG.sync.read(await page.screenshot());
const diff = (a, b) => { let s = 0, n = 0; for (let y = 0; y < HT; y += 3) for (let x = 0; x < W; x += 3) { const i = (y * W + x) * 4; for (let c = 0; c < 3; c++) s += Math.abs(a.data[i + c] - b.data[i + c]); n += 3; } return s / n; };
const spread = (a) => { const v = []; for (let y = 0; y < HT; y += 6) for (let x = 0; x < W; x += 6) { const i = (y * W + x) * 4; v.push(.3 * a.data[i] + .59 * a.data[i + 1] + .11 * a.data[i + 2]); } const m = v.reduce((p, q) => p + q) / v.length; return Math.sqrt(v.reduce((p, q) => p + (q - m) ** 2, 0) / v.length); };
const open = async (keep, more = {}) => { const o = await H.open({ theme: 'light', query: '?engine=terra&intro', viewport: { width: W, height: HT }, clock: true, drawSwitch: true, ...more }); keep(o.browser); return o; };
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
    await H.drawing(page, false);   // the steps on the way only read where the camera is
    await page.keyboard.press('End');
    const seen = []; let st;
    for (let i = 0; i < 70; i++) { await H.stepFrames(page, 1, 192); st = await state(page); if (st.hidden) break; if (st.flying) seen.push(st); }
    H.check(st.hidden && !st.flying && st.u === null, 'the flight ends on the map, with the window gone');
    H.check(seen.length > 8 && seen.every((s, i) => !i || s.alt >= seen[i - 1].alt - 1), `the camera only climbs (${seen.length} steps, ${Math.round(seen[0] && seen[0].alt)} m to ${Math.round((seen.at(-1) || {}).alt / 1000)} km)`);
    await H.drawing(page, true);
    // the last flight frame and the map without a flight are the same frame
    const same = await page.evaluate(() => { const px = () => { map._mat = null; map._draw(); const g = map.gl, a = new Uint8Array(200 * 200 * 4); g.readPixels(100, 200, 200, 200, g.RGBA, g.UNSIGNED_BYTE, a); return a; };
      map.stop(); const a = px(); Descent.at(map, 1); const b = px(); Descent.release(map); let m = 0, v = 0; for (let i = 0; i < a.length; i++) { m += Math.abs(a[i] - b[i]) / a.length * 4 / 3; v = Math.max(v, Math.abs(a[i] - a[i % 4])); } return { m, v }; });
    H.check(same.m < .5 && same.v > 10, `it lands on exactly the map's own picture (average difference ${same.m.toFixed(3)} of 255, picture range ${same.v})`);
    clean(errors, 'out'); await browser.close();
  }
  // the visitor is in control (owner, 22 Dec: "very responsive to the touch or mouse"): the scroll moves the camera, both ways, and nothing moves by itself
  if (!only || only === 'control') {
    const { page, browser, errors } = await open(keep);
    await armed(page); await H.pauseClock(page); await H.drawing(page, false); await page.mouse.move(W / 2, HT / 2);   // this part reads positions only
    const wheel = async (d, n = 1) => { for (let i = 0; i < n; i++) { await page.mouse.wheel(0, d); await H.stepFrames(page, 2); } }, still = () => H.stepFrames(page, 40);
    await wheel(100, 17); await still(); const a = await state(page);
    H.check(a.u > .2 && a.u < .9 && !a.hidden, `scrolling flies the camera (${a.u && a.u.toFixed(2)} of the way)`);
    await H.stepFrames(page, 40); const b = await state(page); H.check(b.u === a.u, 'and it stays where the visitor stops');
    await page.mouse.wheel(0, 100); await H.stepFrames(page, 6); const c = await state(page); await still(); const d = await state(page);
    H.check(c.u - a.u > .5 * (d.u - a.u) && d.u > a.u, `one notch is mostly there after a tenth of a second (${((c.u - a.u) / (d.u - a.u) * 100).toFixed(0)} %)`);
    await wheel(-100, 1); await H.stepFrames(page, 2); const e = await state(page); H.check(e.u < d.u, 'scrolling up turns the camera round at once');
    // a held mouse button (the same code as a finger) pulls it along, and holding still holds the picture still
    await still(); const f = await state(page); await page.mouse.down(); await page.mouse.move(W / 2, HT / 2 - 60, { steps: 3 }); await H.stepFrames(page, 8); const g = await state(page); await H.stepFrames(page, 30); const h = await state(page); await page.mouse.up(); await still(); const i = await state(page);
    H.check(g.u > f.u + .01 && Math.abs(h.u - g.u) < .01 && Math.abs(i.u - h.u) < .001, `dragging moves it, holding holds it (${f.u.toFixed(3)}, ${g.u.toFixed(3)}, ${h.u.toFixed(3)}, ${i.u.toFixed(3)})`);
    await wheel(-200, 12); await still(); const j = await state(page); H.check(j.u === 0 && !j.hidden && j.p < .4 && !(await page.evaluate(() => document.getElementById('lc-gl').style.visibility)), `scrolling up all the way brings the window back (progress ${j.p.toFixed(2)})`);
    await wheel(200, 22); await H.stepFrames(page, 20); const k = await state(page); H.check(k.hidden && k.u === null && !k.flying, 'and scrolling on lands on the map');
    // a flick whose last touch slips back a pixel still lands; what is scrolled at a shut gate is not saved up; a turned phone keeps its ride
    const again = async (ready) => { await page.evaluate((r) => { if (!window.__rdy) window.__rdy = Descent.ready; Descent.ready = r ? window.__rdy : () => false; }, ready); };
    await page.evaluate(() => document.getElementById('home-brand').click()); await H.stepFrames(page, 130); const l = await state(page); await page.setViewportSize({ width: W + 20, height: HT - 80 }); await H.stepFrames(page, 6); const m = await state(page);
    H.check(l.u > .1 && Math.abs(m.u - l.u) < .12, `a resized window goes on with the ride (${l.u.toFixed(2)}, ${m.u && m.u.toFixed(2)})`);
    await page.setViewportSize({ width: W, height: HT }); for (let q = 0; q < 60; q++) { await H.stepFrames(page, 1, 192); if ((await state(page)).p < .01) break; }
    await again(false); await wheel(200, 40); await H.stepFrames(page, 20); await again(true); await H.stepFrames(page, 60); const n = await state(page);
    H.check(!n.hidden && !(n.u > .05), `a flight that was not ready does not rush off when it is (${n.u})`);
    const T = (type, y) => page.evaluate(([type, y]) => { const el = document.getElementById('lp-cabin'), touches = y == null ? [] : [new Touch({ identifier: 1, target: el, clientX: 200, clientY: y })]; el.dispatchEvent(new TouchEvent(type, { touches, changedTouches: touches, bubbles: true, cancelable: true })); }, [type, y]);
    let o; for (let q = 0; q < 8; q++) { await T('touchstart', 650); for (let y = 600; y >= 100; y -= 50) { await T('touchmove', y); await H.stepFrames(page, 1); } await T('touchmove', 101); await T('touchend'); await H.stepFrames(page, 90); o = await state(page); if (o.hidden) break; }
    H.check(o.hidden && !o.flying, 'a flick with a slip at the end still lands');
    clean(errors, 'control'); await browser.close();
  }
  if (!only || only === 'back') {
    const { page, browser, errors } = await open(keep, { query: '?engine=terra&intro', theme: 'dark' });
    await armed(page); await H.pauseClock(page); await H.drawing(page, false);   // pictures only where one is compared
    await page.keyboard.press('End');
    for (let i = 0; i < 40 && !(await state(page)).hidden; i++) await H.stepFrames(page, 1, 192);
    // from a zoomed-in place, not only from the opening view
    await page.evaluate(() => { map.stop(); map.jumpTo({ center: [79.6, 30.5], zoom: 7.5, pitch: 30, bearing: 0 }); }); await H.stepFrames(page, 4);
    // a map turned round: the flight starts on that very picture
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

    H.check(!st.hidden && st.p < .02, `and the frame closes round the view (progress ${st.p.toFixed(2)})`);
    await H.drawing(page, true); await H.stepFrames(page, 3);
    const a = await grab(page); H.check(spread(a) > 12, `the window is back with its view (spread ${spread(a).toFixed(0)})`);
    // the phone takes the map's surface away while the visitor sits at the window: the flight must get ready again
    await page.evaluate(() => { const x = map.gl.getExtension('WEBGL_lose_context'); window.__lose = x; x.loseContext(); }); await H.stepFrames(page, 4);
    H.check(await page.evaluate(() => !Descent.ready(map)), 'a lost surface means not ready');
    await page.evaluate(() => window.__lose.restoreContext());
    let back = false; for (let i = 0; i < 100 && !back; i++) { await H.stepFrames(page, 4); await new Promise((r) => setTimeout(r, 150)); back = await page.evaluate(() => Descent.ready(map)); }
    H.check(back, 'and the flight is ready again once it comes back');
    // and if it never comes back: the clouds take over, and the map keeps its pins and buttons
    await H.drawing(page, false); await page.evaluate(() => { Descent.ready = () => false; }); await page.keyboard.press('End');
    for (let i = 0; i < 160 && !(st = await state(page)).hidden; i++) await H.stepFrames(page, 1, 192);
    H.check(st.hidden && !st.flying, 'without a flight the clouds part, and the map has its pins and buttons back');
    clean(errors, 'back'); await browser.close();
  }
  // the window plays on the first visit only; later visits open on the map, and the wordmark still flies back
  if (!only || only === 'again') {
    const o = await H.open({ theme: 'light', query: '?engine=terra&test', viewport: { width: W, height: HT }, visitor: true }); keep(o.browser); const { page } = o;
    await armed(page); H.check(await page.evaluate(() => !document.getElementById('lp-cabin').hidden), 'the first visit opens at the window');
    const again = async () => { await page.reload(); await page.waitForFunction(() => window.map && map.ready && window.__landing, null, { timeout: 90000 }); return page.evaluate(() => !document.getElementById('lp-cabin').hidden); };
    H.check(await again(), 'leaving before the map keeps the first visit');
    await armed(page); await page.keyboard.press('End'); await page.waitForFunction(() => document.getElementById('lp-cabin').hidden, null, { timeout: 90000 });
    H.check(!(await again()), 'the second visit opens on the map');
    H.check(!(await page.evaluate(() => document.cookie)), 'without any cookie');
    // the ground may be up before landing.js arrives: the map must stand in its place already then
    await page.route('**/src/landing.js', async (r) => { await new Promise((k) => setTimeout(k, 4000)); await r.continue(); }); await page.reload({ waitUntil: 'commit' });
    const early = await (await page.waitForFunction(() => typeof map !== 'undefined' && map && map.ready && [map.getZoom(), map.getCenter().lng, !!window.__landing], null, { timeout: 60000 })).jsonValue(); await page.unroute('**/src/landing.js');
    await page.waitForFunction(() => window.__landing, null, { timeout: 60000 }); const home = await page.evaluate(() => { const c = window.__landing.startCam(); return [c.zoom, c.center[0]]; });
    H.check(!early[2] && Math.abs(early[0] - home[0]) < .02 && Math.abs(early[1] - home[1]) < .2, `and never jumps into place (zoom ${early[0].toFixed(2)} before the last script, ${home[0].toFixed(2)} after)`);
    const a = await grab(page); H.check(spread(a) > 8 && !(await page.evaluate(() => map._flight)), `and the map is drawn (spread ${spread(a).toFixed(0)})`);
    await page.waitForFunction(() => Descent.loaded(map), null, { timeout: 90000 });
    // its first draw, at the map end of the way, warms every program and changes nothing on the screen
    const first = await page.evaluate(() => { map.stop(); const px = () => { map._mat = null; map._draw(); const g = map.gl, a = new Uint8Array(200 * 200 * 4); g.readPixels(100, 200, 200, 200, g.RGBA, g.UNSIGNED_BYTE, a); return a; };
      Descent.at(map, 1); const cold = !map._flight.warm, a = px(), warm = map._flight.warm, b = px(); Descent.release(map); let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return { cold, warm, m }; });
    H.check(first.cold && first.warm && first.m === 0, `the flight's first draw goes unseen (${JSON.stringify(first)})`);
    await page.evaluate(() => document.getElementById('home-brand').click()); await page.waitForFunction(() => map._flight && map._flight.u > 0 && map._flight.u < .9, null, { timeout: 60000 });
    await page.waitForFunction(() => window.__cabin.p < .01 && !document.getElementById('lp-cabin').hidden, null, { timeout: 90000 }); await H.frames(page, 3);
    const b = await grab(page); H.check(spread(b) > 12, `the wordmark flies back to the window (spread ${spread(b).toFixed(0)})`);
    clean(o.errors, 'again'); await o.browser.close();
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
