// Terra M2 blend into the panorama look by altitude (§13.4): high over the range the ground keeps the pastel
// elevation atlas; as the eye descends toward the ground it dissolves into the panorama's distance-wash — the
// Ink & Mist ink tones (light) / Summit Noir charcoal (dark) that GLPano uses (GL_THEMES near/far). The blend is
// a smoothstep on log-altitude (0 above ~25 km, 1 below ~3 km) and tints the ground, never blanks the relief.
const H = require('./harness');

function band(pic) { const a = []; for (let y = 360; y < 600; y += 20) for (let x = 260; x < 1040; x += 30) { const [r, g, b] = pic.px(x, y); a.push([r, g, b]); } return a; }

H.run('terra: ground dissolves into the panorama look as the eye nears the ground', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 30000 });

  // a fixed near-peak view so the same pixels are terrain in both draws; isolate the shader by forcing the altitude
  await page.evaluate(() => window.__terra.jumpTo({ center: [86.925, 27.98], zoom: 12, pitch: 70, bearing: 0 }));
  await page.waitForTimeout(150);

  const hi = await page.evaluate(() => { const t = window.__terra; t._eyeInfo = () => ({ agl: 1e5 }); t._needDraw = true; t._mat = null; t._draw(); return t._panoBlend; });
  const A = band(await H.pixels(page));
  const lo = await page.evaluate(() => { const t = window.__terra; t._eyeInfo = () => ({ agl: 400 }); t._needDraw = true; t._mat = null; t._draw(); return t._panoBlend; });
  const B = band(await H.pixels(page));
  await page.evaluate(() => { delete window.__terra._eyeInfo; });   // restore the real eye-altitude (it is on the prototype)

  H.check(hi < 0.05, `pastel atlas high over the range (blend ${hi.toFixed(3)} ~ 0)`);
  H.check(lo > 0.9, `full panorama look near the ground (blend ${lo.toFixed(3)} ~ 1)`);

  let changed = 0; for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i][0] - B[i][0]) + Math.abs(A[i][1] - B[i][1]) + Math.abs(A[i][2] - B[i][2]); if (d > 12) changed++; }
  H.check(changed / A.length > 0.08, `the ground retoned into the ink-wash near the ground (${(100 * changed / A.length).toFixed(0)}% of samples shifted)`);

  const lumB = B.map(([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b);
  H.check((Math.max(...lumB) - Math.min(...lumB)) > 10, 'relief still reads under the panorama blend (tinted, not blanked)');

  // the real altitude path drives it too: overview ~0, descent high
  const bHi = await page.evaluate(() => { const t = window.__terra; t.jumpTo({ center: [83.2, 30.4], zoom: 6, pitch: 20, bearing: 0 }); t._needDraw = true; t._mat = null; t._draw(); return t._panoBlend; });
  H.check(bHi < 0.1, `blend near zero at the overview (${bHi.toFixed(3)})`);
  const bLo = await page.evaluate(() => { const t = window.__terra; t.jumpTo({ center: [86.925, 27.98], zoom: 18, pitch: 80, bearing: 0 }); t._needDraw = true; t._mat = null; t._draw(); return t._panoBlend; });
  H.check(bLo > 0.5, `blend high when the eye is near the ground (${bLo.toFixed(3)})`);

  // dark theme reuses the Summit Noir charcoal range tones (near is dark)
  await page.evaluate(() => window.__terra.setDayNight(false));
  const darkNear = await page.evaluate(() => window.__terra._pano.near);
  H.check(darkNear[0] + darkNear[1] + darkNear[2] < 0.4, `dark theme uses the charcoal near-tone (${darkNear.map(v => v.toFixed(2)).join(',')})`);

  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
