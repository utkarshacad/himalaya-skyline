// The panorama's shader programs are built after the map shows (speed trims, 22 Dec 2026), so a phone whose graphics
// driver refuses one only finds out late, maybe in the middle of a dive. The dive must still arrive, in the older renderer.
const H = require('./harness');

H.run('a panorama program that will not build: the dive still lands, in the older renderer', async (keep) => {
  const { page, browser } = await H.open({ theme: 'light', query: '?engine=terra', viewport: { width: 640, height: 420 }, init: () => {
    // hold the background build back until the dive is under way, then break the terrain program
    const G = WebGL2RenderingContext.prototype, o = G.shaderSource;
    G.shaderSource = function (s, src) { return o.call(this, s, this.canvas.id === 'gl' ? 'broken' : src); };
    const g = G.getProgramParameter; G.getProgramParameter = function (p, k) { return this.canvas.id === 'gl' && k === 0x91B1 ? false : g.call(this, p, k); };   // "still compiling"
    const e = G.getExtension; G.getExtension = function (n) { return this.canvas.id === 'gl' && n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 0x91B1 } : e.call(this, n); };
  } });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 60000 });
  await page.evaluate(() => window.__game.selectVp(window.__game.VIEWPOINTS.find((v) => v.id === 'pangarchulla')));
  await page.waitForSelector('#lp-card:not([hidden])', { timeout: 60000 });
  H.check(await page.evaluate(() => window.__game.glOn()), 'at the tap the GPU panorama still looks fine');
  await page.evaluate(() => document.getElementById('lp-dive-btn').click());
  const landed = await page.waitForFunction(() => { const s = window.__diveStats && window.__diveStats.last; return s && s.ok === true; }, null, { timeout: 150000, polling: 500 }).then(() => true, () => false);
  H.check(landed, 'the dive arrives');
  H.check(await page.evaluate(() => !window.__game.glOn() && !document.getElementById('play').classList.contains('gl')), 'and the older renderer has taken over');
  const drawn = await page.waitForFunction(() => window.__game.ready(), null, { timeout: 120000, polling: 500 }).then(() => true, () => false);
  H.check(drawn, 'its view is drawn');
  const s = await H.pixels(page); let n = 0, sum = 0, sq = 0;
  for (let y = s.height * .2; y < s.height * .8; y += 5) for (let x = s.width * .25; x < s.width * .75; x += 5) { const c = s.px(x, y), l = (c[0] + c[1] + c[2]) / 3; n++; sum += l; sq += l * l; }
  const sd = Math.sqrt(sq / n - (sum / n) ** 2);
  H.check(sd > 6, `and shows mountains, not an empty sheet (spread ${sd.toFixed(1)})`);
  return browser;
});
