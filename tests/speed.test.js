// Speed trims (owner, 22 Dec 2026: "butter smooth"). Counts, not timings:
//  - the first open's pictures stay light, and the terrain pictures still hold the same heights, byte for byte;
//  - the contour view's code and the panorama's shader programs wait until the map is showing, then get ready unasked;
//  - every panorama program has drawn once before the first dive (iOS finishes building a program at its first draw);
//  - no live blur (backdrop-filter) anywhere: it re-samples the moving mountains behind it on every frame.
const H = require('./harness');
const fs = require('fs'), path = require('path');
const at = (f) => path.join(__dirname, '..', f);

H.run('speed: a light opening, late panorama code, no live blur', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light', viewport: { width: 393, height: 852 }, init: () => {
    // per context: when each program is linked, and which programs have drawn
    const G = WebGL2RenderingContext.prototype, L = (window.__links = []), cur = new WeakMap(); let n = 0;
    const wrap = (k, f) => { const o = G[k]; G[k] = function (...a) { f(this, a); return o.apply(this, a); }; };
    wrap('linkProgram', (gl, [p]) => { p.__id = n++; L.push({ id: p.__id, canvas: gl.canvas.id, t: performance.now(), drew: false }); });
    wrap('useProgram', (gl, [p]) => cur.set(gl, p));
    for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced']) wrap(k, (gl) => { const p = cur.get(gl); if (p) L[p.__id].drew = true; });
  } });
  keep(browser);

  // ---- the panorama's programs ----
  await page.waitForFunction(() => window.__terra && window.__terra.readyAt > 0, null, { timeout: 30000 });
  await page.waitForFunction(() => window.__links.filter((l) => l.canvas === 'gl').length >= 6, null, { timeout: 20000 })
    .catch(() => {});
  const r = await page.evaluate(() => ({ ready: window.__terra.readyAt, gl: window.__links.filter((l) => l.canvas === 'gl') }));
  H.check(r.gl.length === 6, `the panorama's 6 programs are built without opening one (${r.gl.length})`);
  H.check(r.gl.every((l) => l.t > r.ready), `and only after the map's ground is up (map ${r.ready | 0} ms, first program ${Math.min(...r.gl.map((l) => l.t)) | 0} ms)`);
  const drew = await page.waitForFunction(() => { const g = window.__links.filter((l) => l.canvas === 'gl'); return g.length && g.every((l) => l.drew); }, null, { timeout: 15000 }).then(() => true, () => false);
  H.check(drew, 'each has drawn once while the map is still, before any dive');
  H.check(await page.evaluate(() => { const c = document.getElementById('gl'), gl = c.getContext('webgl2'); return !gl.getError() && !gl.isContextLost(); }), 'the warm-up leaves no GL error');
  // Terra's close-up program: warmed with the map's own camera, not a blank draw that shades nothing
  await page.waitForFunction(() => window.__terra._warmedLv && window.__terra._warmedLv[12], null, { timeout: 20000 });
  const cu = await page.evaluate(() => { const t = window.__terra, u = (n) => t.gl.getUniform(t.pDetail, t.uD[n]); return { proj: u('uProj')[0], hf: u('uHFOn'), mix: u('uDetailMix'), shown: t._detailMix || 0, det: t._det }; });
  H.check(cu.proj > 0 && cu.hf === 1 && cu.mix > 0, 'the map\'s close-up program was warmed with the real camera and heights');
  H.check(!cu.det && cu.shown === 0, 'and the warm-up leaves no close-up patch on the overview');
  H.check(await page.evaluate(() => !document.querySelector('#play > canvas:not([id])')), 'the old renderer\'s fly-up surface is not made when the GPU panorama works');

  // ---- the contour view's code ----
  await page.waitForFunction(() => performance.getEntriesByName(new URL('src/exploded.js', location.href).href).length > 0, null, { timeout: 15000 });
  const ex = await page.evaluate(() => ({ t: performance.getEntriesByName(new URL('src/exploded.js', location.href).href)[0].startTime, ready: window.__terra.readyAt }));
  H.check(ex.t > ex.ready, `the contour view's code is fetched after the map is up (${ex.t | 0} ms, map ${ex.ready | 0} ms)`);

  // ---- no live blur: read every rule the page has, whatever theme or panel it belongs to ----
  const blur = await page.evaluate(() => { const out = [], walk = (rules) => { for (const q of rules) { if (q.cssRules && q.cssRules.length) walk(q.cssRules);
    const v = q.style && (q.style.backdropFilter || q.style.webkitBackdropFilter); if (v && !/^(none|unset|initial)$/.test(v)) out.push(q.selectorText); } };
    for (const s of document.styleSheets) walk(s.cssRules); return out; });
  H.check(blur.length === 0, 'no rule blurs what is behind it' + (blur.length ? ': ' + blur.join(' | ') : ''));

  // ---- pictures ----
  const first = ['assets/landing/window-everest.webp', 'assets/terrain/overview-z7-half.webp', 'assets/terrain/surround-z4.webp'];
  const kb = first.map((f) => (fs.existsSync(at(f)) ? fs.statSync(at(f)).size / 1024 : Infinity)), sum = kb.reduce((a, b) => a + b, 0);
  H.check(sum < 2500, `the first open's three pictures weigh ${Math.round(sum)} KB (were 3444 KB, limit 2500)`);
  const soft = fs.statSync(at('assets/terrain/overview-z7-soft.webp')).size / 1024;
  H.check(soft < 230, `the soft ground that comes before them is small (${Math.round(soft)} KB, limit 230)`);
  for (const n of ['overview-z7-soft', 'overview-z7-half', 'surround-z4', 'overview-z7']) {
    const got = await page.evaluate(async (n) => {
      const meta = await (await fetch(`assets/terrain/${n}.json`)).json(), res = await fetch(`assets/terrain/${n}.webp`); if (!res.ok) return { ok: false, why: 'missing' };
      const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const g = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
      const px = g.getImageData(0, 0, bmp.width, bmp.height).data, rgb = new Uint8Array(px.length / 4 * 3);
      for (let i = 0, o = 0; i < px.length; i += 4) { rgb[o++] = px[i]; rgb[o++] = px[i + 1]; rgb[o++] = px[i + 2]; }
      const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', rgb))].map((b) => b.toString(16).padStart(2, '0')).join('');
      return { ok: h === meta.rgbSha256 && bmp.width === meta.width && bmp.height === meta.height, why: h.slice(0, 12) + ' vs ' + String(meta.rgbSha256).slice(0, 12) };
    }, n);
    H.check(got.ok, `${n}.webp decodes to exactly the heights it was made from (${got.why})`);
  }
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
