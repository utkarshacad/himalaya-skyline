// 22 Dec 2026 (owner: "yeah build this"): the mountains' picture is 1.1 MB, so a quarter-size one is shown first and the
// sharp one blends in when it has arrived. It must never cost the ground, jump, or say that something is missing.
const H = require('./harness');
const SHARP = /overview-z7-half\.bin/, SOFT = /overview-z7-soft\.bin/;

H.run('soft ground: a small picture first, then the sharp one, with no jump', async (keep) => {
  const { chromium } = require('playwright');
  await H.serve();
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  // 3D drawing is off except where the picture itself is checked (paint): a software frame takes seconds on a CI runner
  const off = () => { window.__draw = false; };
  const visit = async (sharp, soft, sur = (r) => r.continue(), paint = false) => {
    const context = await browser.newContext({ viewport: { width: 414, height: 896 }, isMobile: true, hasTouch: true });
    let n = 0; await context.route(SHARP, (r) => sharp(r, ++n)); await context.route(SOFT, soft); await context.route(/surround-z4\.bin/, sur);
    return { ...(await H.open({ browser, context, theme: 'light', query: '?engine=terra&nointro', drawSwitch: true, init: paint ? null : off })), asked: () => n };
  };
  const wait = (o, what, timeout = 90000) => o.page.waitForFunction((w) => window.__terra && window.__terra[w], what, { timeout, polling: 100 }).then(() => true, () => false);
  const state = (o) => o.page.evaluate(() => { const t = window.__terra; return { sharp: !!t.sharp, w: t._hw, mos: t.mos && t.mos.width, wait: !!document.querySelector('.map-wait'), load: !!t._loadSent }; });
  const go = (r) => r.continue();

  const slow = async () => {   // the sharp picture is held back until the soft ground was seen
    let let_go; const held = new Promise((f) => { let_go = f; });
    const o = await visit(async (r) => { await held; r.continue(); }, go, () => {}, true);   // no surround: it comes in at once (as before), which is not what is measured
    H.check(await wait(o, 'ready'), 'the ground is up while the big picture is still on its way');
    const a = await state(o); H.check(a.w === 704 && a.mos === 704 && !a.sharp && a.load && !a.wait, `it is the small picture, and the map works with it (${JSON.stringify(a)})`);
    await H.hold(o.page, 1500, 'the soft map stays a while, for the picture'); await H.shot(o.page, 'soft-ground-soft');
    // every frame from here on is read back, to see that the change is spread over many small steps
    await o.page.evaluate(() => { const t = window.__terra, gl = t.gl, d = t._draw; let last = null; window.__steps = []; window.__first = null;
      t._draw = function () { d.apply(t, arguments); const w = t.canvas.width, h = 300, px = new Uint8Array(w * h * 4); gl.readPixels(0, t.canvas.height >> 1, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const diff = (p) => { let s = 0; for (let i = 0; i < px.length; i += 4) s += Math.abs(px[i] - p[i]); return s / (w * h); };
        if (last) window.__steps.push(diff(last)); else window.__first = px; window.__total = diff(window.__first); last = px; };
      t._needDraw = true; t._wake(); });
    await H.frames(o.page, 3); let_go();
    H.check(await wait(o, 'sharp'), 'the sharp picture takes over when it has arrived');
    const b = await state(o); H.check(b.w === 1408 && b.mos === 1408, `with all its heights (${JSON.stringify(b)})`);
    const s = await o.page.evaluate(() => ({ max: Math.max(...window.__steps), total: window.__total, n: window.__steps.filter((x) => x > 0.01).length }));
    H.check(s.total > 0.5 && s.n >= 3 && s.max < 0.5 * s.total, `it sharpens in small steps, no jump (largest ${s.max.toFixed(2)} of ${s.total.toFixed(2)}, ${s.n} steps)`);
    await H.shot(o.page, 'soft-ground-sharp'); return o;
  };
  const flaky = async () => {   // the sharp picture fails twice: tried again quietly, the soft ground stays
    const o = await visit((r, n) => (n < 3 ? r.abort() : r.continue()), go);
    await wait(o, 'ready'); const a = await state(o);
    H.check(a.w === 704 && !a.wait, `a failed big picture leaves the soft ground up, with no message (${JSON.stringify(a)})`);
    await o.page.evaluate(() => { const c = window.__terra.getCenter(); window.__terra.easeTo({ center: [c.lng, c.lat + 0.25], duration: 75000, easing: (t) => t, essential: true }); });   // like the opening's 75 s glide
    H.check(await wait(o, 'sharp') && (await state(o)).w === 1408, `and it is tried again until it is there (${o.asked()} requests)`);
    H.check(await o.page.evaluate(() => !!window.__terra.anim), 'also while the opening glides slowly, which lasts over a minute');
  };
  const noSoft = async () => {   // the small picture is only a help: without it all is as before
    const o = await visit(go, (r) => r.abort());
    H.check(await wait(o, 'sharp') && (await state(o)).w === 1408, 'without the small picture the sharp one is shown alone'); return o;
  };
  const late = async () => {   // a small picture that arrives last must not replace the sharp one
    let let_go; const held = new Promise((f) => { let_go = f; });
    const o = await visit(go, async (r) => { await held; r.continue(); });
    await wait(o, 'sharp'); let_go(); await H.hold(o.page, 1500, 'a late small picture would be shown within this time');
    const a = await state(o); H.check(a.sharp && a.w === 1408 && a.mos === 1408, `a late small picture changes nothing (${JSON.stringify(a)})`); return o;
  };
  const lost = async () => {   // the phone drops the WebGL context: both pictures go into the new one, nothing old is reused
    const o = await visit(go, go); await wait(o, 'sharp');
    await o.page.evaluate(() => { window.__lose = window.__terra.gl.getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
    await o.page.waitForFunction(() => !window.__terra.ready, null, { timeout: 90000 }); await H.hold(o.page, 300, 'the context stays lost for a moment');
    await o.page.evaluate(() => window.__lose.restoreContext());
    await o.page.waitForFunction(() => window.__terra.ready && window.__terra._surP, null, { timeout: 90000 });
    H.check(await wait(o, 'sharp'), 'after a lost WebGL context the ground comes back sharp');
    H.check(await o.page.evaluate(() => { const t = window.__terra; while (t.gl.getError()); t._draw(); return t.gl.getError(); }) === 0, 'and it draws with no WebGL error');
  };
  const diving = async (what) => {   // the dive and the window's flight steer the camera themselves, frame by frame: nothing is swapped in until it rests
    let let_go; const held = new Promise((f) => { let_go = f; });
    const o = await visit(async (r) => { await held; r.continue(); }, go); await wait(o, 'ready');
    await o.page.evaluate((w) => { const t = window.__terra; let i = 0; const f = () => { if (window.__landed) return; i++; if (w === 'dive') t.jumpTo({ center: [86.9, 27.9 + 1e-4 * (i % 50)], zoom: 11, pitch: 50 }); else Descent.at(t, 0.5 + 1e-3 * (i % 50)); requestAnimationFrame(f); }; f(); }, what);
    let_go(); await o.page.waitForFunction(() => window.__terra._bands || window.__terra._blend || window.__terra.sharp, null, { timeout: 90000 }); await H.hold(o.page, 1500, 'an upload would start within this time');
    const mid = await o.page.evaluate(() => { const t = window.__terra; return { row: t._bands && t._bands.row, sharp: t.sharp, zoom: t.getZoom(), rest: performance.now() - t._lastMove | 0 }; });
    H.check(mid.row === 0 && !mid.sharp, `nothing is uploaded or swapped during a ${what} (${JSON.stringify(mid)})`);
    await o.page.evaluate(() => { window.__landed = true; });
    H.check(await wait(o, 'sharp'), `and the map sharpens once the camera rests (${what})`);
  };
  const desktop = async () => {   // bigger screens go on to the full picture, also when the WebGL context is lost while that one downloads
    let let_full, let_half, is_asked, full = 0, half = 0; const asked = new Promise((f) => { is_asked = f; }); const hf = new Promise((f) => { let_full = f; }), hh = new Promise((f) => { let_half = f; });
    const context = await browser.newContext({ viewport: { width: 900, height: 600 } });
    await context.route(/overview-z7\.bin/, async (r) => { is_asked(); if (++full === 1) await hf; r.continue(); });
    await context.route(SHARP, async (r) => { if (++half > 1) await hh; r.continue(); });
    const o = await H.open({ browser, context, theme: 'light', query: '?engine=terra&nointro', drawSwitch: true, init: off }); await wait(o, 'sharp');
    await asked;
    await o.page.evaluate(() => { window.__lose = window.__terra.gl.getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
    await o.page.waitForFunction(() => !window.__terra.ready, null, { timeout: 90000 }); await H.hold(o.page, 300, 'the context stays lost for a moment');
    await o.page.evaluate(() => window.__lose.restoreContext()); await wait(o, 'ready');
    let_full(); await wait(o, '_fullMos', 8000); let_half();   // the old job must not get in while only the soft ground is up
    H.check(await wait(o, 'sharp'), 'desktop: sharp again after a lost WebGL context');
    H.check(await wait(o, '_fullMos') && (await state(o)).w === 2816, `and then the full picture (${JSON.stringify(await state(o))})`);
  };
  // one after the other: pages side by side only slow each other down
  const a = await slow(); await noSoft(); const d = await late(); await lost(); await desktop();
  await flaky(); await diving('dive'); await diving('window flight');
  const errors = [...a.errors, ...d.errors];
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
