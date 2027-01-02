// The dark look (owner, 22 Dec 2026: "A Moonlit, no lines"): moonlit snow on stone, on the map and in the panorama.
// 1. The zoomed-out dark map is the day map in moonlight (owner, 2 Jan 2027): blue, sharp, never black. Nearer it is snow on stone, and
//    between the two it fades without a jump. It used to be shaded from mesh corners ~7 km apart and looked blurred.
//    Close to the ground it is smooth: rounding in the shader used to print a woven, pixel-sized grid on it.
// 2. The dark panorama shows bright snow, dark stone and a night sky.
// 3. Cast shadows belong to one light: after a light / dark switch the panorama must end up as if it had opened that way.
const H = require('./harness');
const VIEW = { width: 900, height: 520 }, CLIP = { x: 120, y: 60, width: 660, height: 380 };
const { PNG } = require('pngjs');
const lum = (p) => { const o = new Float32Array(p.width * p.height); for (let i = 0; i < o.length; i++) o[i] = .299 * p.data[i * 4] + .587 * p.data[i * 4 + 1] + .114 * p.data[i * 4 + 2]; return o; };
const grab = async (page, sel) => PNG.sync.read(await page.locator(sel).first().screenshot({ timeout: 180000 }));
const share = (a, f) => a.reduce((n, v) => n + (f(v) ? 1 : 0), 0) / a.length;
const settled = async (page) => { await page.waitForFunction(() => window.__game.glStill() && !GLPano.fading && GLPano.mesh.light === (PREFS.theme === 'dark' ? 'moon' : 'sun'), null, { timeout: 90000, polling: 200 });
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 60000, polling: 100 }); await H.panoDrawn(page); };
const shoot = async (page) => PNG.sync.read(await page.screenshot({ clip: CLIP, timeout: 180000 }));
const differ = (a, b) => { let n = 0; for (let i = 0; i < a.data.length; i += 4) if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > 12) n++; return n / (a.data.length / 4); };

async function map() {
  const { page, browser, errors } = await H.open({ theme: 'dark', viewport: VIEW, query: '?engine=terra&nointro', drawSwitch: true });
  await page.waitForFunction(() => window.__terra && window.__terra.ready && window.__terra._fullMos, null, { timeout: 120000 });
  await page.evaluate(() => { if (window.Glide && Glide.stop) Glide.stop(); window.__terra.jumpTo({ center: [84, 29], zoom: 5.6, pitch: 20, bearing: 0 }); });
  await page.waitForFunction(() => !window.__terra.anim && !window.__terra._needDraw, null, { timeout: 60000, polling: 200 });
  await page.addStyleTag({ content: '#search { display: none !important; }' });   // the measured patch is bare ground: the search field and its letters lie in it
  const p = await grab(page, '#map canvas'), L = lum(p), w = p.width;
  let fine = 0, n = 0; for (let y = 120; y < 400; y++) for (let x = 200; x < 700; x++) { const i = y * w + x; fine += Math.abs(L[i] * 2 - L[i - 1] - L[i + 1]); n++; }
  H.check(fine / n > 8, `the zoomed-out dark range is sharp (pixel-to-pixel detail ${(fine / n).toFixed(1)}, want > 8)`);
  const tone = (q) => { const c = [0, 0, 0]; for (let i = 0; i < q.data.length; i += 4) for (let j = 0; j < 3; j++) c[j] += q.data[i + j]; return c.map((v) => v / (q.data.length / 4)); };
  const blue = tone(p); H.check(blue[2] - blue[0] > 20 && blue[2] > 90 && share(L, (v) => v < 20) < .05, `far out it is moonlit blue, not black (mean ${blue.map(Math.round)})`);
  const at = async (zoom) => { await page.evaluate((z) => window.__terra.jumpTo({ center: [86.9, 28], zoom: z, pitch: 20, bearing: 0 }), zoom); await H.terraDrawn(page); return grab(page, '#map canvas'); };
  const near = lum(await at(9)); H.check(share(near, (v) => v > 130) > .02 && share(near, (v) => v < 60) > .2, `nearer, bright snow on dark ground (${(100 * share(near, (v) => v > 130)).toFixed(1)}% bright, ${(100 * share(near, (v) => v < 60)).toFixed(0)}% dark)`);
  const steps = []; for (const z of [6.5, 7, 7.5, 8, 8.5]) steps.push(tone(await at(z))[2]);
  const jump = Math.max(...steps.slice(1).map((v, i) => Math.abs(v - steps[i]))); H.check(steps[0] - steps[4] > 15 && jump < 32, `between them it fades, with no jump (blue ${steps.map(Math.round).join(', ')})`);
  await page.evaluate(() => window.__terra.jumpTo({ center: [86.90, 27.97], zoom: 16, pitch: 0, bearing: 0 }));
  await H.drawing(page, false);   // the detail loads and fades in unpainted: slow on GitHub's machines (no graphics card)
  // if it never comes, say what was missing
  await page.waitForFunction(() => { const t = window.__terra; return t._det && t._det.loaded >= t._det.total && t._detailMix > .99; }, null, { timeout: 150000, polling: 200 })
    .catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await page.evaluate(() => { const t = window.__terra, d = t._det; return { loaded: d && d.loaded, total: d && d.total, mix: t._detailMix, shader: !!t.pDetail, warmed: t._warmedLv, running: t._running }; }))); });
  await H.drawing(page, true);
  await H.terraDrawn(page);
  const N = lum(await grab(page, '#map canvas')); let weave = 0, m = 0, mean = 0;
  for (let y = 120; y < 400; y++) for (let x = 200; x < 700; x++) { const i = y * w + x; weave += Math.abs(N[i] * 2 - N[i - 1] - N[i + 1]); mean += N[i]; m++; }
  H.check(mean / m > 25 && weave / m < 1.5, `the ground close up has no woven grid (pixel-to-pixel detail ${(weave / m).toFixed(2)}, want < 1.5; brightness ${(mean / m).toFixed(0)})`);
  H.check(errors.length === 0, 'map: no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
}

// software drawing can't say whether a program is still being built, as a phone can: say so for it (done, unless __busy)
const TELLS = () => { const G = WebGL2RenderingContext.prototype, ext = G.getExtension, get = G.getProgramParameter;
  G.getExtension = function (n) { return n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 37297 } : ext.call(this, n); };
  G.getProgramParameter = function (p, q) { if (q !== 37297) return get.call(this, p, q); window.__asked = (window.__asked || 0) + 1; return !window.__busy; }; };

async function pano(theme, other) {
  const { page, browser, errors } = await H.open({ theme, noMap: true, viewport: VIEW, init: TELLS });
  await H.enter(page, 'kalapatthar'); await settled(page);
  const own = await shoot(page);
  if (theme === 'dark') {
    const L = lum(own), W = own.width, sky = L.slice(0, W * 40).sort(), top = sky[sky.length >> 1];   // the middle value: buttons and names stand in it
    H.check(top < 60, `a night sky (brightness ${top.toFixed(0)})`);
    H.check(share(L, (v) => v > 140) > .08 && share(L.slice(W * 160), (v) => v < 80) > .1, `snow and stone (${(100 * share(L, (v) => v > 140)).toFixed(0)}% snow, ${(100 * share(L.slice(W * 160), (v) => v < 80)).toFixed(0)}% dark stone and shadow)`);
  }
  // a switch while the other ground is still being built: the last picture stays (nothing is drawn, nothing waits), then it changes
  const held = await page.evaluate(async (v) => { const gl = GLPano.gl, d = gl.drawArrays.bind(gl); let n = 0;
    gl.drawArrays = (...a) => { n++; return d(...a); }; __busy = true; __asked = 0;
    const frame = () => new Promise((r) => requestAnimationFrame(r)); setAppTheme(v);
    try { for (let i = 0; i < 6; i++) await frame(); const first = n, asked = __asked; __busy = false; for (let i = 0; i < 200 && n === first; i++) await frame(); return { asked, first, then: n }; }
    finally { __busy = false; delete gl.drawArrays; } }, other);
  H.check(held.asked > 1 && held.first === 0 && held.then > 0, `a switch keeps the last picture until the new ground is built (${JSON.stringify(held)})`);
  await settled(page); await page.evaluate((v) => setAppTheme(v), theme); await settled(page);
  const builds = (await page.evaluate(() => window.__game.stats())).meshBuilds;
  await page.evaluate((v) => setAppTheme(v), other); await settled(page);
  const turned = await shoot(page), b2 = (await page.evaluate(() => window.__game.stats())).meshBuilds;
  H.check(b2 === builds + 1, `${theme} to ${other}: the shadows are baked once more (${b2 - builds})`);
  // a second switch while the first one's shadows are still being made ends up right too
  await page.evaluate(([a, b]) => { setAppTheme(a); setAppTheme(b); setAppTheme(a); }, [theme, other]); await settled(page);
  // there and back before the new shadows are ready: the ones on screen were right all along and must never be swapped
  await page.evaluate(([a, b]) => { window.__set = []; const f = GLPano.setLight; GLPano.setLight = function (d) { __set.push(d.light); return f.apply(this, arguments); }; setAppTheme(b); setAppTheme(a); }, [theme, other]);
  await page.waitForFunction(() => !GLPano.mesh.relighting, null, { timeout: 90000, polling: 100 }); await settled(page);
  const swaps = await page.evaluate(() => __set);
  H.check(swaps.length === 0, `a quick there and back keeps the shadows (${swaps.length} swaps${swaps.length ? ': ' + swaps : ''})`);
  const back = differ(own, await shoot(page));
  H.check(back < .01, `and back to ${theme}: the opening picture again (${(100 * back).toFixed(2)}% of pixels differ)`);
  H.check(errors.length === 0, `panorama: no console errors` + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
  return { own, turned };
}

H.run('dark look: moonlit snow and stone', async () => {
  await map();
  const dark = await pano('dark', 'light'), light = await pano('light', 'dark');
  const a = differ(dark.turned, light.own), b = differ(light.turned, dark.own);
  H.check(a < .01, `switched to light = opened in light (${(100 * a).toFixed(2)}% of pixels differ)`);
  H.check(b < .01, `switched to dark = opened in dark (${(100 * b).toFixed(2)}% of pixels differ)`);
  H.check(differ(dark.own, light.own) > .5, 'the two looks are different pictures');
});
