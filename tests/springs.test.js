// Springs for panels and cards (motion kit, owner's pick 18 Dec: "Springs and ripple only").
// The info bar, settings card, mini map and the place/quiz/done cards move on a critically damped spring
// (Motion in index.html): no overshoot, and a panel reversed mid-way keeps its speed instead of restarting.
const H = require('./harness');

H.run('springs: panels settle without overshoot and keep their speed when reversed', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, viewport: { width: 1100, height: 700 } });
  keep(browser);

  // 1. the spring itself (pure step)
  const pure = await page.evaluate(() => {
    const step = window.__game.springStep, dt = 1 / 60;
    const s = { u: 1, v: 0, to: 0, omega: 16 }; let min = 1, n = 0;
    while (step(s, dt) && n < 600) { min = Math.min(min, s.u); n++; }
    // reversal: closing, then told to open again mid-way; speed is carried, not reset to zero
    const r = { u: 0, v: 0, to: 1, omega: 16 }; for (let i = 0; i < 6; i++) step(r, dt);
    const vBefore = r.v; r.to = 0; step(r, 1 / 240);   // one short (240 Hz) frame after the reversal
    return { min, frames: n, end: s.u, vBefore, vAfter: r.v };
  });
  H.check(pure.min >= -1e-6 && pure.end === 0, `no overshoot: lowest value ${pure.min.toFixed(5)}, settles exactly at 0`);
  H.check(pure.frames > 10 && pure.frames < 60, `settles in ${pure.frames} frames at 60 Hz (under a second, not instant)`);
  H.check(pure.vBefore > 1 && pure.vAfter > 0.5 * pure.vBefore, `reversed mid-way it keeps moving the same way first (v ${pure.vBefore.toFixed(2)} → ${pure.vAfter.toFixed(2)}), then turns round`);

  await H.enter(page, 'pangarchulla');
  const ids = (await page.evaluate(() => window.__game.motion().map((m) => m.id))).sort().join(',');
  H.check(ids === 'done,guess,info,mini,tune', `panels on springs: ${ids}`);

  // 2. the info bar opens on the spring: frames in between, then fully shown
  const open = await page.evaluate(() => new Promise((res) => {
    const el = document.getElementById('info'), us = [];
    el.classList.remove('off');
    const tick = () => { const m = window.__game.motion().find((x) => x.id === 'info'); us.push(m.u);
      if (m.moving && us.length < 200) requestAnimationFrame(tick); else res({ us, op: +getComputedStyle(el).opacity, tr: el.style.transform }); };
    requestAnimationFrame(tick);
  }));
  const mid = open.us.filter((u) => u > 0.02 && u < 0.98).length;
  H.check(mid >= 3, `info bar: ${mid} frames in between while opening (${open.us.slice(0, 8).map((u) => u.toFixed(2)).join(' ')})`);
  H.check(open.op === 1 && /translateX\(-50%\)/.test(open.tr) && open.us[open.us.length - 1] === 0, `info bar ends fully shown and centred (opacity ${open.op}, ${open.tr})`);
  const box = await page.evaluate(() => { const r = document.getElementById('info').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  await H.shot(page, 'springs-info-open');
  // a visual check that fails on a blank screen: the bar's pixels differ from the same spot with the bar hidden
  const shown = await page.screenshot({ clip: box });
  await page.evaluate(() => { const el = document.getElementById('info'); el.style.visibility = 'hidden'; });
  const hidden = await page.screenshot({ clip: box });
  await page.evaluate(() => { document.getElementById('info').style.visibility = ''; });
  H.check(!shown.equals(hidden), 'info bar is really drawn on screen (differs from the hidden frame)');

  // 3. closed and opened again quickly: no jump between frames (the old CSS transition restarted)
  const mash = await page.evaluate(() => new Promise((res) => {
    const el = document.getElementById('info'), us = []; let f = 0;
    const tick = () => {
      if (f === 0) el.classList.add('off');
      if (f === 5) el.classList.remove('off');
      if (f === 9) el.classList.add('off');
      const m = window.__game.motion().find((x) => x.id === 'info'); us.push(m.u);
      if (++f < 120 && (m.moving || f < 12)) requestAnimationFrame(tick); else res(us);
    };
    requestAnimationFrame(tick);
  }));
  let jump = 0; for (let i = 1; i < mash.length; i++) jump = Math.max(jump, Math.abs(mash[i] - mash[i - 1]));
  H.check(jump < 0.3 && Math.min(...mash) >= -1e-6 && Math.max(...mash) <= 1 + 1e-6, `open/close/open quickly: largest step ${jump.toFixed(3)} per frame, stays within 0..1`);
  H.check(mash[mash.length - 1] === 1, 'ends put away');

  // 4. drag the info bar down: it follows the hand and is put away on release
  await page.evaluate(() => document.getElementById('info').classList.remove('off'));
  await page.waitForFunction(() => !window.__game.motion().find((x) => x.id === 'info').moving);
  const r = await page.evaluate(() => { const b = document.getElementById('info').getBoundingClientRect(); return { x: b.x + 20, y: b.y + b.height / 2 }; });
  await page.mouse.move(r.x, r.y); await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(r.x, r.y + i * 8);
  const during = await page.evaluate(() => window.__game.motion().find((x) => x.id === 'info').u);
  await page.mouse.up();
  await page.waitForFunction(() => !window.__game.motion().find((x) => x.id === 'info').moving, null, { timeout: 60000 });
  const off = await page.evaluate(() => document.getElementById('info').classList.contains('off'));
  H.check(during > 0.5 && during < 1.2, `while dragged 48 px the bar follows the hand (u ${during.toFixed(2)})`);
  H.check(off, 'released after a downward drag: the bar is put away');

  // 4b. the same with a finger (touch-action must let the page have the vertical drag, or the browser cancels it)
  await page.evaluate(() => document.getElementById('info').classList.remove('off'));
  await page.waitForFunction(() => !window.__game.motion().find((x) => x.id === 'info').moving);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: r.x, y }] });
  await touch('touchStart', r.y);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', r.y + i * 8); await H.hold(page, 16, 'the pace of a finger'); }
  await touch('touchEnd', r.y + 64);
  await page.waitForFunction(() => !window.__game.motion().find((x) => x.id === 'info').moving, null, { timeout: 60000 });
  const offTouch = await page.evaluate(() => document.getElementById('info').classList.contains('off'));
  H.check(offTouch, 'a finger dragging the bar down also puts it away');
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });

  // 5. a card shown by the hidden attribute springs in and clears its inline style at rest
  const card = await page.evaluate(() => new Promise((res) => {
    const el = document.getElementById('done'); const us = [];
    el.hidden = false;
    const tick = () => { const m = window.__game.motion().find((x) => x.id === 'done'); us.push(m.u);
      if (m.moving && us.length < 200) requestAnimationFrame(tick); else res({ us, tr: el.style.transform, op: el.style.opacity, cs: getComputedStyle(el).transform }); };
    requestAnimationFrame(tick);
  }));
  H.check(card.us[0] > 0.3 && card.us[card.us.length - 1] === 0, `done card springs in (${card.us.slice(0, 5).map((u) => u.toFixed(2)).join(' ')} … 0)`);
  H.check(card.tr === '' && card.op === '' && card.cs !== 'none', `at rest the card's own CSS position is back (${card.cs})`);
  await page.evaluate(() => { document.getElementById('done').hidden = true; });

  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
});
