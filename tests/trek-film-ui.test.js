// Trek film controls that sit over the 3D view (owner, 16-18 Dec): the line mini map in the top-right corner, and the
// ~10 stops (numbered pins on the 3D trail + beads on the height bar; a click pauses the film at that stop), and the paused
// view (story card with an ink line to the stop's pin, numbered row; both step aside while you look around).
// Runs on both treks, since they share tools/trek/flythrough.template.html.
const fs = require('fs');
const path = require('path');
const H = require('./harness');

// copper-ish pixels (the walked line) inside a box of a screenshot: r clearly above b, and not grey
function copperCount(img, box) {
  let n = 0;
  for (let y = box.y; y < box.y + box.height; y++) for (let x = box.x; x < box.x + box.width; x++) {
    const [r, g, b] = img.px(x, y); if (r - b > 45 && r > 140 && g < r - 15) n++;
  }
  return n;
}

// Pangarchulla's stops, in film order (Bikat's Tugasi plan; Khulara is the camp you come back to three times)
const PANG_STOPS = ['Tugasi', 'Guling', 'Khulara', 'Shrine at the fork', 'Kuari Pass', 'Khulara', 'Foot of the summit ridge', 'Pangarchulla summit', 'Khulara', 'Joshimath'];

H.run('trek film UI: mini map and stops', async (keep) => {
  const { chromium } = require('playwright');
  const base = await H.serve();
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  fs.mkdirSync(H.OUT, { recursive: true });
  for (const trek of ['pangarchulla', 'annapurna-base-camp']) {
    const page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/favicon/.test((m.location() || {}).url || '') && errors.push(m.text() + ' ' + ((m.location() || {}).url || '')));
    await page.addInitScript(H.DRAW_SWITCH);
    await page.addInitScript(() => { try { localStorage.setItem('trek-theme', 'dawn'); } catch (e) {} });
    await page.goto(base + `assets/treks/${trek}/flythrough.html?capture&noposter`);
    await page.waitForFunction(() => window.__fly && window.__fly.ready, null, { timeout: 90000 });
    await H.drawing(page, false);   // almost everything here is about the controls; the 3D picture is drawn for the two screenshots
    const picture = async (name) => { await H.drawing(page, true); await page.evaluate(() => __fly.tick(1 / 30)); await page.screenshot({ path: path.join(H.OUT, name), timeout: 180000 }); await H.drawing(page, false); };
    const at = async (f) => page.evaluate((f) => { __fly.seek(__fly.tFilm * f, true); __fly.tick(1 / 30); const m = document.getElementById('mini');
      const done = [...m.querySelectorAll('.done')].map((e) => parseFloat(e.getAttribute('stroke-dasharray')));
      const me = m.querySelector('.me'); return { done, me: [+me.getAttribute('cx'), +me.getAttribute('cy')], op: getComputedStyle(m).opacity, ways: m.querySelectorAll('.way').length }; }, f);
    const a = await at(0.3), b = await at(0.6);
    H.check(errors.length === 0, `${trek}: film runs without errors` + (errors.length ? ': ' + errors[0] : ''));
    H.check(a.ways > 0 && a.op === '1', `${trek}: mini map draws the trail (${a.ways} legs) while the film plays`);
    // the walked part grows: legs behind are full copper, the leg underway is part copper, legs ahead none
    const full = (d) => d.filter((u) => u === 1).length;
    H.check(full(b.done) > full(a.done), `${trek}: more of the trail is copper later in the film (${full(a.done)} -> ${full(b.done)} legs)`);
    H.check(a.done.some((u) => u === 0) && a.done.every((u) => u >= 0 && u <= 1), `${trek}: legs ahead are not yet copper`);
    H.check(Math.hypot(a.me[0] - b.me[0], a.me[1] - b.me[1]) > 3, `${trek}: the dot moves along the trail`);
    // blank-screen guard: the corner really shows copper line pixels, not just an empty box
    const box = await page.evaluate(() => { const r = document.getElementById('mini').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }; });
    // measured over the plain page with the 3D view hidden, so the copper trail in the scene behind it doesn't count
    await page.evaluate(() => { for (const id of ['gl', 'labels']) document.getElementById(id).style.visibility = 'hidden'; });
    const n = copperCount(await H.pixels(page), box);
    await page.evaluate(() => { for (const id of ['gl', 'labels']) document.getElementById(id).style.visibility = ''; });
    H.check(n > 40, `${trek}: copper line visible in the mini map (${n} px)`);
    await picture(`trek-mini-${trek}.png`);
    // the opening and closing drives can run off the walk's box; the dot must stay on the card, never clipped away
    const inside = await page.evaluate(() => [0.5, __fly.tFilm - 0.5].every((tt) => { __fly.seek(tt, true); __fly.tick(1 / 30);
      const me = document.querySelector('#mini .me'), vb = document.getElementById('mini').viewBox.baseVal, x = +me.getAttribute('cx'), y = +me.getAttribute('cy');
      return x >= 0 && x <= vb.width && y >= 0 && y <= vb.height; }));
    H.check(inside, `${trek}: the dot stays inside the mini map at the start and end of the film`);
    // ---- stops ----
    const stops = await page.evaluate(() => __fly.stops);
    if (trek === 'pangarchulla') H.check(JSON.stringify(stops.map((s) => s.name)) === JSON.stringify(PANG_STOPS), `pangarchulla: the 10 planned stops in order (${stops.map((s) => s.name).join(', ')})`);
    else H.check(stops.length >= 8 && stops.length <= 14, `${trek}: about ten stops (${stops.length})`);
    H.check(stops.every((s, i) => !i || (s.t > stops[i - 1].t && s.km >= stops[i - 1].km)), `${trek}: stops run forward in time and distance`);
    const beads = await page.evaluate(() => { const pr = document.getElementById('prof').getBoundingClientRect(); return [...document.querySelectorAll('#beads button')].map((b) => { const r = b.getBoundingClientRect(), y = r.y + r.height / 2; return { x: r.x + r.width / 2, w: r.width, onBar: y >= pr.top && y <= pr.bottom, done: b.classList.contains('done') }; }); });
    H.check(beads.length === stops.length && beads.every((b) => b.w >= 8), `${trek}: one visible bead per stop on the height bar (${beads.length})`);
    H.check(beads.every((b, i) => !i || b.x > beads[i - 1].x), `${trek}: beads sit left to right in walking order`);
    H.check(beads.every((b) => b.onBar), `${trek}: every bead sits on the height bar, none below it`);
    const doneAt = (f) => page.evaluate((f) => { __fly.seek(__fly.tFilm * f, true); __fly.tick(1 / 30); return document.querySelectorAll('#beads button.done').length; }, f);
    const d1 = await doneAt(0.3), d2 = await doneAt(0.6);
    H.check(d2 > d1 && d1 > 0, `${trek}: beads behind turn copper as the film goes (${d1} -> ${d2})`);
    // a real click on bead 5 pauses the film right at that stop
    await page.evaluate(() => { __fly.seek(0, true); __fly.play(); __fly.tick(1 / 30); });
    await page.locator('#beads button').nth(4).click();
    const clicked = await page.evaluate(() => { __fly.tick(1 / 30); return { t: __fly.t, playing: __fly.playing, here: [...document.querySelectorAll('#beads button')].findIndex((b) => b.classList.contains('here')) }; });
    H.check(!clicked.playing && Math.abs(clicked.t - stops[4].t) < 0.05, `${trek}: clicking bead 5 pauses the film at ${stops[4].name} (t ${clicked.t.toFixed(1)} vs ${stops[4].t.toFixed(1)})`);
    H.check(clicked.here === 4, `${trek}: the clicked stop's bead is marked`);
    // pins: at a stop some numbered pins stand on the trail, and clicking one goes to one of its stops
    for (let i = 0; i < 40; i++) await page.evaluate(() => __fly.tick(1 / 30));
    const pin = await page.evaluate(() => { for (const b of document.querySelectorAll('.st.on button')) { const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (document.elementFromPoint(x, y) === b) return { x, y, label: b.textContent }; } return null; });
    H.check(!!pin, `${trek}: a numbered pin stands on the trail in view at a stop, on top` + (pin ? ` (first: ${pin.label})` : ''));
    if (pin) {
      await page.mouse.click(pin.x, pin.y);
      const after = await page.evaluate(() => ({ t: __fly.t, playing: __fly.playing }));
      const nums = pin.label.split(' · ').map(Number);
      H.check(!after.playing && nums.some((n) => Math.abs(stops[n - 1].t - after.t) < 0.05), `${trek}: clicking pin ${pin.label} goes to its stop`);
    }
    await picture(`trek-stops-${trek}.png`);
    // ---- paused view (owner, 16 Dec): no story while flying; on pause the ink-line card + numbered row; looking around folds them ----
    await page.emulateMedia({ reducedMotion: 'reduce' });   // states switch at once, so computed styles are final
    const ui = () => page.evaluate(() => { const v = (id) => { const c = getComputedStyle(document.getElementById(id)); return c.visibility !== 'hidden' && +c.opacity > 0.5; };
      return { film: document.documentElement.dataset.film, card: v('card'), chip: v('chip'), row: v('row'), ink: v('ink'), t: __fly.t, playing: __fly.playing,
        name: document.querySelector('#cap .t') && document.querySelector('#cap .t').textContent, chipText: document.getElementById('chip').textContent,
        rowN: document.querySelectorAll('#row button').length, rowHere: [...document.querySelectorAll('#row button')].findIndex((b) => b.classList.contains('here')) }; });
    const settle = async () => { for (let i = 0; i < 4; i++) await page.evaluate(() => __fly.tick(1 / 30)); await H.hold(page, 500, 'the film times its card by the clock, not by ticks'); await page.evaluate(() => __fly.tick(1 / 30)); };
    await page.evaluate(() => { __fly.seek(1, true); __fly.play(); __fly.tick(1 / 30); });
    let u = await ui();
    H.check(u.film === 'play' && !u.card && !u.row, `${trek}: while the film flies there is no story card and no row (${u.film})`);
    await page.locator('#beads button').nth(4).click(); await settle();
    u = await ui();
    H.check(u.film === 'rest' && u.card && u.name === stops[4].name, `${trek}: paused at a stop, the card shows ${stops[4].name} (${u.name})`);
    H.check(u.row && u.rowN === stops.length && u.rowHere === 4, `${trek}: the numbered row shows all ${stops.length} stops, stop 5 marked`);
    if (trek === 'pangarchulla') H.check(u.ink, 'pangarchulla: the copper ink line runs from the card to the Kuari Pass pin');
    await page.click('#next'); await settle(); u = await ui();
    H.check(!u.playing && Math.abs(u.t - stops[5].t) < 0.05 && u.name === stops[5].name, `${trek}: › goes to the next stop (${u.name})`);
    await page.click('#prev'); await settle(); u = await ui();
    H.check(Math.abs(u.t - stops[4].t) < 0.05, `${trek}: ‹ goes back a stop`);
    // look around: drag the view; the card folds to a chip, the row steps aside; 2 s still and they come back
    const c = await page.evaluate(() => [innerWidth * 0.72, innerHeight * 0.5]);
    await page.mouse.move(c[0], c[1]); await page.mouse.down(); await page.mouse.move(c[0] + 140, c[1] + 10, { steps: 6 });
    await page.evaluate(() => __fly.tick(1 / 30)); u = await ui();
    H.check(u.film === 'look' && !u.card && !u.row && u.chip && u.chipText.includes(stops[4].name), `${trek}: looking around folds the card to a chip (${u.chipText}) and hides the row` + (u.film === 'look' ? '' : ` [${JSON.stringify(u)}]`));
    // let go, let the coast die out (frames), then hold still for 2 s
    await page.mouse.up(); await page.evaluate(() => { for (let i = 0; i < 40; i++) __fly.tick(1 / 30); }); await H.hold(page, 2200, 'the film waits 2 s of stillness'); await page.evaluate(() => __fly.tick(1 / 30)); u = await ui();
    H.check(u.film === 'rest' && u.card && u.row, `${trek}: after 2 s still the card and row come back`);
    // the view is still turned from the look; a stop click glides it home, and the spring back is not "looking"
    await page.click('#next'); for (let i = 0; i < 3; i++) await page.evaluate(() => __fly.tick(1 / 30)); u = await ui();
    H.check(u.film === 'rest' && u.card, `${trek}: › after looking around keeps the card up while the view glides home (${u.film})`);
    await page.click('#prev'); await settle();
    // the chip's BACK: look, tap the chip, and the card is back at once
    await page.mouse.move(c[0], c[1]); await page.mouse.down(); await page.mouse.move(c[0] + 140, c[1] + 10, { steps: 6 }); await page.mouse.up();
    await page.evaluate(() => __fly.tick(1 / 30)); await page.click('#chip'); for (let i = 0; i < 3; i++) await page.evaluate(() => __fly.tick(1 / 30)); u = await ui();
    H.check(u.film === 'rest' && u.card, `${trek}: the chip's BACK brings the card straight back (${u.film})`);
    await page.click('#walk'); await page.evaluate(() => __fly.tick(1 / 30)); u = await ui();
    H.check(u.playing && u.film === 'play' && !u.card, `${trek}: Walk on plays the film and puts the card away`);
    // keyboard: focus doesn't stay on the hidden Walk on, so Space pauses the film
    await page.keyboard.press(' '); await page.evaluate(() => __fly.tick(1 / 30)); u = await ui();
    H.check(!u.playing && u.film === 'rest', `${trek}: Space after Walk on pauses the film (not the hidden button)`);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const end = await page.evaluate(() => { __fly.seek(__fly.tAll, true); __fly.tick(1 / 30); return document.getElementById('mini').style.opacity; });
    H.check(end === '0', `${trek}: mini map hides for the closing credits`);
    await page.close();
  }
  return browser;
});
