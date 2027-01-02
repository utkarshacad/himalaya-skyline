// The smaller names in the panorama (owner, 27 Dec 2026): each stands on the mountain it names, they keep apart, turning the view
// does not make them come and go, zooming in makes room for more, and the quiz neither shows nor counts them.
const fs = require('fs'), path = require('path'), H = require('./harness');
H.run('peak-names: the smaller names', async (keep) => {
  const dir = path.join(__dirname, '..', 'assets', 'data', 'names'), peaks = require('../assets/data/peaks.json');
  for (const v of peaks.viewpoints) {
    const rows = JSON.parse(fs.readFileSync(path.join(dir, v.id + '.json'), 'utf8')), names = rows.map((r) => r[0]);
    const own = v.peaks.map((id) => peaks.peaks.find((p) => p.id === id).name);
    H.check(rows.length > 0 && new Set(names).size === names.length && !names.some((n) => own.includes(n)), `${v.id}: ${rows.length} names, none twice, none of the game's own peaks`);
  }
  await H.serve();
  const browser = await require('playwright').chromium.launch({ args: H.LAUNCH_ARGS });
  keep(browser);
  for (const vp of ['pangarchulla', 'tigerhill']) {
    const { page, errors } = await H.open({ browser, theme: 'light', noMap: true, viewport: { width: 1400, height: 760 } });
    await H.enter(page, vp);
    const look = async (turn, lens) => {
      await page.evaluate(([t, l]) => { setLabels('all'); PanoCam.look(CUR.peaks.find((p) => p.name === CUR.def.main).az + t, view.pitch); PanoCam.lens(l); window.__game.onViewChanged(); }, [turn, lens]);
      await H.panoDrawn(page);
      return page.evaluate(() => {
        const D = window.__game.GLPano.readDepth(), of = (el) => el.querySelector('.stem').getBoundingClientRect();
        const more = [...document.querySelectorAll('.pk.more')].filter((e) => !e.hidden).map((el) => {
          const n = CUR.more.find((m) => m.m && m.m.el === el), at = n.crest || n, s = of(el); let top = null;
          for (let y = Math.max(0, Math.round((s.bottom - 40) * D.s)); y < Math.min(D.h, (s.bottom + 40) * D.s) && top == null; y++)
            for (let x = Math.round((s.left - 4) * D.s); x <= (s.left + 4) * D.s; x++) { const d = D.data[y * D.w + x]; if (d !== Infinity && Math.abs(d - at.d) < 0.15 * at.d) { top = y / D.s; break; } }
          return { name: n.name, x: s.left, gap: top == null ? null : top - s.bottom, tol: Math.max(4, 40 / at.d * innerWidth / view.hfov) };
        });
        return { more, own: [...document.querySelectorAll('.pk:not(.more)')].filter((e) => !e.hidden).map((el) => of(el).left) };
      });
    };
    const a = await look(0, 1.08), b = await look(0.2, 1.08), c = await look(0, 0.5);
    H.check(a.more.length >= 4, `${vp}: ${a.more.length} small names beside ${a.own.length} of the game's peaks`);
    for (const n of a.more.filter((m) => m.x > 5 && m.x < 1395)) H.check(n.gap != null && Math.abs(n.gap) <= n.tol, `${vp}: ${n.name} ends ${n.gap == null ? '?' : n.gap.toFixed(1)} px from its top (± ${n.tol.toFixed(1)})`);
    const xs = a.more.map((n) => n.x).concat(a.own).sort((p, q) => p - q), smallGap = Math.min(...a.more.map((n) => Math.min(...xs.filter((x) => x !== n.x).map((x) => Math.abs(x - n.x)))));
    H.check(smallGap > 28, `${vp}: names keep ${smallGap.toFixed(0)} px apart`);
    // both views show the stretch between them: the same names there
    const px = 1400 / 1.08 * 0.2, inBoth = a.more.filter((n) => n.x > px + 30 && n.x < 1370).map((n) => n.name).sort().join(), then = b.more.filter((n) => n.x > 30 && n.x < 1370 - px).map((n) => n.name).sort().join();
    H.check(inBoth.length > 0 && inBoth === then, `${vp}: turning keeps the names (${inBoth})`);
    const half = 1400 / 1.08 * 0.25, before = a.more.filter((n) => Math.abs(n.x - 700) < half).length;
    H.check(c.more.length >= before, `${vp}: zoomed in, ${c.more.length} names where ${before} fitted`);
    // a tap opens the card, with the credit
    await page.evaluate(() => { const n = CUR.more.find((m) => m.m && !m.m.el.hidden); window.__tapped = n.name; n.m.txt.click(); });
    H.check(await page.evaluate(() => document.getElementById('info-nm').textContent.startsWith(window.__tapped) && /OpenStreetMap/.test(document.getElementById('info-txt').textContent)), `${vp}: a tap opens its card, with the credit`);
    // each mark shows on its own (one key for all marks kept the first icon)
    const marks = await page.evaluate(async () => {
      const n = CUR.more.find((m) => m.name === window.__tapped), out = [], next = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      for (const k of ['fav', 'flag', 'fav', 'flag']) { toggleMark(n.name, k); window.__game.onViewChanged(); await next(); updateLabels(); out.push((n.m.txt.querySelector('.mk') || { textContent: '' }).textContent); }
      return out;
    });
    H.check(marks[0] && marks[1] !== marks[0] && marks[2] && marks[2] !== marks[0] && marks[3] === '', `${vp}: marks follow (${JSON.stringify(marks)})`);
    await page.evaluate(() => { hideInfo(); document.getElementById('quiz-btn').click(); window.__game.onViewChanged(); }); await H.panoDrawn(page);
    H.check(await page.evaluate(() => ![...document.querySelectorAll('.pk.more')].some((e) => !e.hidden) && document.getElementById('pl-progress').textContent.endsWith('/' + CUR.peaks.filter((p) => p.visible).length)), `${vp}: the quiz hides them and does not count them`);
    H.check(errors.length === 0, `${vp}: no console errors`);
    await page.close();
  }
  // these two pointed 9 and 8 px above their tops after the ground packs came: the lists are measured on the packs
  for (const [vp, name] of [['gulmarg', 'Khare ka neza'], ['kalapatthar', 'Ombigaichen']]) {
    const { page } = await H.open({ browser, theme: 'light', noMap: true, viewport: { width: 1400, height: 760 } });
    await H.enter(page, vp); await page.waitForFunction(() => CUR.more, null, { timeout: 60000 });
    await page.evaluate((n) => { const q = CUR.more.find((m) => m.name === n); PanoCam.look(q.az, 0.05); PanoCam.lens(0.8); window.__game.onViewChanged(); }, name); await H.panoDrawn(page);
    const off = await page.evaluate((n) => { const s = projectPeak(CUR.more.find((m) => m.name === n)), D = window.__game.GLPano.readDepth(), x = Math.round(s.x * D.s);
      let y = 0; while (y < D.h && D.data[y * D.w + x] === Infinity) y++; return y / D.s - s.y; }, name);
    H.check(Math.abs(off) <= 4, `${vp}: ${name} ends ${off.toFixed(1)} px from the skyline (± 4)`);
    await page.close();
  }
  // a names file that never comes must not hold the panorama up; one that comes late still counts
  {
    const { page, errors } = await H.open({ browser, theme: 'light', noMap: true, viewport: { width: 1400, height: 760 } });
    let go; const late = new Promise((ok) => { go = ok; });
    await page.route('**/assets/data/names/*.json', async (r) => { await late; await r.continue(); });
    await H.enter(page, 'tigerhill'); await H.panoDrawn(page);
    H.check(await page.evaluate(() => !!CUR && CUR.more.length === 0), 'the panorama opens while the names are still on their way');
    go(); await page.waitForFunction(() => document.querySelectorAll('.pk.more:not([hidden])').length > 3);
    H.check(errors.length === 0, 'late names: no console errors'); await page.close();
  }
  return browser;
});
