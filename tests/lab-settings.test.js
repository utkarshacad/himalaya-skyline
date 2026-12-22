// The panorama's settings button (Visibility + Contours) is for the owner's testing only (owner, 19 Dec: keep it simple).
// Without ?lab it is hidden and everyone gets 150 km and no panorama contours, even if a lab session saved other values
// on this device; with ?lab the button shows and the saved values apply.
const H = require('./harness');
const SAVED = () => localStorage.setItem('himalaya-skyline-prefs', JSON.stringify({ vis: 60, ct: { dark: true, light: true } }));
const state = (page) => page.evaluate(() => { const b = document.getElementById('tune-btn');
  return { shown: !b.hidden && b.getBoundingClientRect().width > 0, vis: PREFS.vis, contours: contoursOn(), gl: GLPano.ok ? GLPano.art.contours : null }; });

H.run('lab-settings: the Visibility / Contours button only with ?lab', async (keep) => {
  const A = await H.open({ theme: 'light', query: '?nointro', viewport: { width: 1100, height: 600 }, init: SAVED });
  keep(A.browser);
  await H.enter(A.page, 'pangarchulla'); await H.panoDrawn(A.page);
  const a = await state(A.page);
  H.check(!a.shown, 'the normal site has no settings button in the panorama');
  H.check(a.vis === 150 && !a.contours && a.gl === false, `and uses 150 km with contours off, ignoring the saved lab values (${JSON.stringify(a)})`);
  await H.shot(A.page, 'lab-settings-off');

  const B = await H.open({ browser: A.browser, theme: 'light', query: '?nointro&lab', viewport: { width: 1100, height: 600 }, init: SAVED });
  await H.enter(B.page, 'pangarchulla'); await H.panoDrawn(B.page);
  const b = await state(B.page);
  H.check(b.shown, '?lab shows the settings button');
  H.check(b.vis === 60 && b.contours, `and keeps the values saved in lab mode (${JSON.stringify(b)})`);
  await B.page.evaluate(() => document.getElementById('tune-btn').click()); await B.page.waitForFunction(() => !document.getElementById('tune').classList.contains('off') && document.getElementById('tune').getAnimations().length === 0, null, { timeout: 20000 }).catch(() => {});
  H.check(await B.page.evaluate(() => !document.getElementById('tune').classList.contains('off')), 'the button opens Visibility and Contours');
  await H.shot(B.page, 'lab-settings-on');

  const C = await H.open({ browser: A.browser, theme: 'light', query: '?nointro', viewport: { width: 1100, height: 600 } });
  const c = await C.page.evaluate(() => ({ vis: PREFS.vis, contours: contoursOn() }));
  H.check(c.vis === 150 && !c.contours, `a first visit has 150 km and no contours (${JSON.stringify(c)})`);
  const errs = [...A.errors, ...B.errors, ...C.errors];
  H.check(errs.length === 0, 'no console errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  return A.browser;
});
