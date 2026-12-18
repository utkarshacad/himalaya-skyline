// Trek film controls that sit over the 3D view (owner, 16-18 Dec): the line mini map in the top-right corner.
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

H.run('trek film UI: mini map', async (keep) => {
  const { chromium } = require('playwright');
  const base = await H.serve();
  const browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  fs.mkdirSync(H.OUT, { recursive: true });
  for (const trek of ['pangarchulla', 'annapurna-base-camp']) {
    const page = await browser.newPage({ viewport: { width: 1100, height: 680 } });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/favicon/.test((m.location() || {}).url || '') && errors.push(m.text() + ' ' + ((m.location() || {}).url || '')));
    await page.addInitScript(() => { try { localStorage.setItem('trek-theme', 'dawn'); } catch (e) {} });
    await page.goto(base + `assets/treks/${trek}/flythrough.html?capture&noposter`);
    await page.waitForFunction(() => window.__fly && window.__fly.ready, null, { timeout: 90000 });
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
    await page.screenshot({ path: path.join(H.OUT, `trek-mini-${trek}.png`), timeout: 180000 });
    // the opening and closing drives can run off the walk's box; the dot must stay on the card, never clipped away
    const inside = await page.evaluate(() => [0.5, __fly.tFilm - 0.5].every((tt) => { __fly.seek(tt, true); __fly.tick(1 / 30);
      const me = document.querySelector('#mini .me'), vb = document.getElementById('mini').viewBox.baseVal, x = +me.getAttribute('cx'), y = +me.getAttribute('cy');
      return x >= 0 && x <= vb.width && y >= 0 && y <= vb.height; }));
    H.check(inside, `${trek}: the dot stays inside the mini map at the start and end of the film`);
    const end = await page.evaluate(() => { __fly.seek(__fly.tAll, true); __fly.tick(1 / 30); return document.getElementById('mini').style.opacity; });
    H.check(end === '0', `${trek}: mini map hides for the closing credits`);
    await page.close();
  }
  return browser;
});
