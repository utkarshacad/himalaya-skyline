// The landing page joins the game through explicit hooks (GameHooks in src/game.js), never by reassigning the
// game's functions. Quality review 13 Dec 2026: landing.js overwrote refreshHome, selectVp, solve and goHome, so the
// test hook window.__game kept the OLD selectVp and opened a legacy card that real users never see.
// Checks: no src file reassigns a game function; __game.selectVp opens the postcard users see (not the legacy card);
// goHome closes the postcard. Runs on the default map (Terra).
const fs = require('fs');
const path = require('path');
const H = require('./harness');

H.run('game-hooks: the landing page joins the game through hooks, not by overwriting its functions', async (keep) => {
  // 1. static: nothing reassigns the game's functions (a declared function only, never `name = function`)
  const src = path.join(__dirname, '..', 'src');
  const hits = [];
  for (const f of fs.readdirSync(src).filter((n) => n.endsWith('.js'))) {
    fs.readFileSync(path.join(src, f), 'utf8').split('\n').forEach((line, i) => {
      if (/^\s*(window\.)?(refreshHome|selectVp|solve|goHome)\s*=[^=]/.test(line)) hits.push(`${f}:${i + 1}`);
    });
  }
  H.check(hits.length === 0, 'no file reassigns refreshHome, selectVp, solve or goHome' + (hits.length ? ': ' + hits.join(', ') : ''));

  // 2. the test hook drives the same code a user's click does
  const { page, browser, errors } = await H.open({ theme: 'light', query: '?engine=terra' });
  keep(browser);
  await page.waitForFunction(() => typeof map !== 'undefined' && map && map.isTerra && window.__game, null, { timeout: 90000, polling: 200 });
  await page.evaluate(() => { const c = document.getElementById('lp-coach'); if (c) c.remove(); });
  await page.evaluate(() => window.__game.selectVp(window.__game.VIEWPOINTS[0]));
  await page.waitForFunction(() => !document.getElementById('lp-card').hidden, null, { timeout: 15000, polling: 100 })
    .catch(() => {});
  const st = await page.evaluate(() => ({ post: !document.getElementById('lp-card').hidden, legacy: !!document.getElementById('vp-card'),
    sel: !!document.querySelector('.sel') }));
  H.check(st.post, '__game.selectVp opens the postcard users see');
  H.check(!st.legacy, 'the legacy viewpoint card is gone (the postcard is the only card)');
  H.check(st.sel, 'selecting marks the viewpoint as selected (refreshHome ran)');

  // 3. going home closes the postcard first (the goHome hook)
  await page.evaluate(() => window.__game.goHome());
  const closed = await page.evaluate(() => document.getElementById('lp-card').hidden);
  H.check(closed, 'goHome closes the postcard');

  // 4. naming a viewpoint's main peak earns its badge (the beforeSolve / afterSolve hooks)
  // (no viewpoint was open, so goHome's clean-up timer is 0 ms: let it run before entering one, or it stops the new build)
  await page.evaluate(() => new Promise((r) => setTimeout(r, 50)));
  const id = await page.evaluate(() => window.__game.VIEWPOINTS[0].id);
  await H.enter(page, id);
  const badge = await page.evaluate(() => {
    const p = CUR.peaks.find((q) => q.name === CUR.def.main); if (!p) return { err: 'main peak not in the list' };
    solve(p, 3);
    const t = document.getElementById('lp-toast');
    return { text: t.textContent, show: t.classList.contains('show'), chip: (document.getElementById('lp-badge-chip') || {}).textContent || '' };
  });
  H.check(badge.show && /Summit badge/.test(badge.text), 'naming the main peak shows the summit badge toast' + (badge.err ? ': ' + badge.err : ` ("${(badge.text || '').slice(0, 60)}")`));
  H.check(/1\s*\/\s*\d/.test(badge.chip), `the badge chip counts it (${badge.chip.trim()})`);

  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
