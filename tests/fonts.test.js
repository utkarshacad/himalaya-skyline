// Self-hosted fonts (18 Dec, Exploded View study): the page asks no third-party host for fonts, the families
// the first screen uses really load from assets/fonts/, and text renders in them (not a fallback serif).
const H = require('./harness');

H.run('fonts: self-hosted, loaded, used', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, query: '?intro' });
  keep(browser);
  const asked = [];
  page.on('request', (r) => { if (/fonts\.(googleapis|gstatic)\.com|\.woff2/.test(r.url())) asked.push(r.url()); });
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  const st = await page.evaluate(async () => {
    const fams = ['400 20px Forum', '500 16px "Cormorant Garamond"', 'italic 500 16px "Cormorant Garamond"', '500 12px Fraunces', '400 12px "JetBrains Mono"'];
    await Promise.all(fams.map((f) => document.fonts.load(f)));
    // a word drawn in Forum must differ from the same word in its fallback (Georgia), or the font never applied
    const w = (font) => { const c = document.createElement('canvas').getContext('2d'); c.font = font; return c.measureText('Himalayan Range 8,848 m').width; };
    return { ok: fams.map((f) => [f, document.fonts.check(f)]), forum: w('400 40px Forum'), georgia: w('400 40px Georgia'),
      faces: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')) };
  });
  const third = asked.filter((u) => /googleapis|gstatic/.test(u)), local = asked.filter((u) => /\/assets\/fonts\//.test(u));
  H.check(third.length === 0, `no request to Google's font hosts (${third.length})`);
  H.check(local.length >= 2, `fonts come from assets/fonts/ (${local.length} files: ${local.map((u) => u.split('/').pop()).join(', ')})`);
  for (const [f, ok] of st.ok) H.check(ok, `${f} is loaded`);
  H.check(Math.abs(st.forum - st.georgia) > 4, `text set in Forum measures differently from Georgia (${st.forum.toFixed(0)} vs ${st.georgia.toFixed(0)} px)`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await H.shot(page, 'fonts-landing');
  await browser.close();
  return null;
});
