// "Can't show this here": with no WebGL at all the home map can't start. The page says so in the map's place
// (no blank screen, no uncaught error) and a viewpoint still plays from the bottom bar (2D strip renderer).
// With WebGL1 only, ?engine=terra falls back to MapLibre.
const H = require('./harness');

const noWebGL = () => {
  const o = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...r) { return /webgl/.test(t) ? null : o.call(this, t, ...r); };
};

H.run('no-webgl: honest map notice, viewpoints still play', async (keep) => {
  for (const theme of ['light', 'dark']) {
    const { page, browser, errors } = await H.open({ theme, init: noWebGL });
    keep(browser);
    await page.waitForSelector('#map .map-off', { timeout: 30000 });
    const box = await page.evaluate(() => {
      const el = document.querySelector('#map .map-off'), r = el.getBoundingClientRect(), p = el.querySelector('p');
      const cs = getComputedStyle(p), bg = getComputedStyle(el).backgroundColor;
      return { text: el.innerText, w: r.width, h: r.height, cx: r.x + r.width / 2, vw: innerWidth, color: cs.color, bg,
        top: document.elementFromPoint(r.x + r.width / 2, r.y + 10) === el || el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 10)) };
    });
    H.check(/WebGL/.test(box.text) && /viewpoint/.test(box.text), `${theme}: the map's place explains why it is empty ("${box.text.slice(0, 60)}…")`);
    H.check(box.w > 200 && box.h > 60 && Math.abs(box.cx - box.vw / 2) < 4 && box.top, `${theme}: the notice is centred and on top (${Math.round(box.w)}×${Math.round(box.h)})`);
    const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
    H.check(Math.abs(lum(box.color) - lum(box.bg)) > 90, `${theme}: its text stands out from its card (${box.color} on ${box.bg})`);
    await H.shot(page, 'no-webgl-' + theme);
    if (theme === 'light') {
      await page.click('#lp-route li[data-id=kausani] button'); await page.click('#lp-dive-btn');
      await page.waitForFunction(() => window.__game.CUR && window.__game.ready(), null, { timeout: 120000, polling: 250 });
      const st = await page.evaluate(() => ({ gl: window.__game.glActive(), gens: window.__game.stats().newGen, id: window.__game.CUR.def.id }));
      H.check(st.id === 'kausani' && !st.gl && st.gens >= 1, `a viewpoint plays without WebGL (${st.id}, strip renderer, ${st.gens} generation(s))`);
      // and it really draws ranges: the lower half has a spread of tones, not one flat colour
      const img = await H.pixels(page), ls = [];
      for (let y = img.height * 0.45; y < img.height * 0.85; y += 6) for (let x = 80; x < img.width - 80; x += 9) { const c = img.px(x, y); ls.push(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]); }
      ls.sort((a, b) => a - b);
      const spread = ls[Math.floor(ls.length * 0.95)] - ls[Math.floor(ls.length * 0.05)];
      H.check(spread > 40, `the strip panorama draws terrain (tone spread ${spread.toFixed(0)})`);
      await H.shot(page, 'no-webgl-panorama');
    }
    H.check(errors.length === 0, `${theme}: no console errors` + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    await browser.close();
  }
  // Terra needs WebGL2: a WebGL1-only browser asking for ?engine=terra gets the MapLibre map, not the notice
  const noGL2 = () => {
    const o = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...r) { return t === 'webgl2' ? null : o.call(this, t, ...r); };
  };
  const { page, browser, errors } = await H.open({ theme: 'light', init: noGL2, query: '?engine=terra' });
  keep(browser);
  await page.waitForSelector('#map .maplibregl-canvas', { timeout: 60000 });
  H.check(!(await page.$('#map .map-off')), 'terra on a WebGL1-only browser: MapLibre draws the map, no notice');
  // MapLibre's own WebGL1 path can fail one optional shader on CI's software GL ("'while': this type of loop is not
  // allowed"); that is the library's WebGL1 limit, not this fallback, so only other errors count here
  const mine = errors.filter((e) => !/Could not compile (fragment|vertex) shader/.test(e));
  H.check(mine.length === 0, 'terra fallback: no console errors' + (mine.length ? ': ' + mine.slice(0, 3).join(' | ') : ''));
  await browser.close();
  return null;
});
