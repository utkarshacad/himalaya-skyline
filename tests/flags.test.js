// Prayer flags (src/flags.js) hang across the photo of a postcard whose badge is won, and nowhere else.
const H = require('./harness');
const WON = `try{localStorage.setItem('himalaya-skyline', JSON.stringify({score:10, solved:{pangarchulla:{Dunagiri:10}}}));}catch(e){}`;
// what is painted: how many pixels, how many of the five colours, where the lowest one is, and how much lies under the stamp's text
const look = (page) => page.evaluate(() => { const c = document.getElementById('lp-flags'); if (c.hidden || !c.width) return { on: false }; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, W = c.width, seen = new Set(); let n = 0, low = 0, sum = 0;
  const C = [[74, 111, 148], [240, 236, 226], [172, 78, 58], [108, 138, 110], [205, 166, 88]].map((q) => q.map((v) => v * (document.body.dataset.theme === 'dark' ? .82 : 1)));   // a little darker at night
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; n++; low = Math.max(low, (i / 4 / W | 0) / c.height); sum = (sum * 31 + d[i] + d[i + 1] * 3 + i) % 1e9;
    C.forEach((q, k) => { if (Math.hypot(d[i] - q[0], d[i + 1] - q[1], d[i + 2] - q[2]) < 26) seen.add(k); }); }
  return { on: true, share: n / (W * c.height), colours: seen.size, low, sum }; });
const open = (page, id) => page.evaluate((id) => GameHooks.selectVp(VIEWPOINTS.find((v) => v.id === id)), id);
const drawnMore = async (page, n) => { const was = await page.evaluate(() => Flags.state().drawn); await page.waitForFunction((n) => Flags.state().drawn >= n, was + n, { timeout: 60000 }); };
H.run('prayer flags: on won postcards only', async (keep) => {
  let browser; const errs = [];
  for (const [theme, w, h] of [['light', 1280, 760], ['dark', 390, 844]]) {
    const o = await H.open({ browser, theme, query: '?engine=terra&nointro&flags', init: WON, viewport: { width: w, height: h } }); if (!browser) keep(browser = o.browser);
    const p = o.page; errs.push(o.errors);
    await p.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 60000, polling: 200 });
    await open(p, 'pangarchulla'); await p.waitForFunction(() => Flags.state().drawn > 3, null, { timeout: 60000 }); await p.waitForFunction(() => Motion.state().every((s) => !s.moving), null, { timeout: 60000, polling: 100 });
    const a = await look(p); await H.shot(p, `flags-${theme}`); await drawnMore(p, 5); const b = await look(p);
    H.check(a.on && a.colours === 5 && a.share > .04 && a.share < .2, `${theme}: a won card has flags in all five colours (${a.colours}, ${(a.share * 100).toFixed(0)} % of the photo)`);
    H.check(a.low < .45, `${theme}: they keep to the top of the photo (down to ${(a.low * 100).toFixed(0)} %)`);
    H.check(a.sum !== b.sum, `${theme}: they move`);
    H.check(await p.evaluate(() => { const s = document.querySelector('#lp-card .lp-stamp').getBoundingClientRect(); return +getComputedStyle(document.querySelector('#lp-card .lp-stamp')).zIndex > +getComputedStyle(document.getElementById('lp-flags')).zIndex && s.width > 0; }), `${theme}: the height stamp lies over them`);
    await open(p, 'kausani'); await p.waitForFunction(() => document.getElementById('lp-card-name').textContent === VIEWPOINTS.find((v) => v.id === 'kausani').short, null, { timeout: 60000 }); await H.frames(p, 5); H.check(!(await look(p)).on, `${theme}: a card not won stays plain`);
    await open(p, 'pangarchulla'); await drawnMore(p, 2); await p.evaluate(() => document.getElementById('lp-card-close').click()); await p.waitForFunction(() => !Flags.state().moving, null, { timeout: 60000 });
    const n = await p.evaluate(() => Flags.state().drawn); await H.hold(p, 500, 'proves nothing is drawn'); H.check(await p.evaluate((n) => Flags.state().drawn === n && !Flags.state().moving, n), `${theme}: nothing is drawn once the card is closed`);
    await p.close();
  }
  const s = await H.open({ browser, theme: 'light', query: '?engine=terra&nointro&flags', init: WON, viewport: { width: 390, height: 844 } }); errs.push(s.errors);
  await s.page.emulateMedia({ reducedMotion: 'reduce' }); await s.page.reload();
  await s.page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout: 60000, polling: 200 });
  await open(s.page, 'pangarchulla'); await s.page.waitForFunction(() => Flags.state().drawn > 0, null, { timeout: 60000 }); await H.hold(s.page, 400, 'proves they are not drawn again');
  H.check((await look(s.page)).colours === 5 && await s.page.evaluate(() => Flags.state().drawn) === 1, 'with reduced motion they hang still, drawn once');
  H.check(!errs.flat().length, 'no console errors ' + errs.flat().slice(0, 2).join(' | '));
});
