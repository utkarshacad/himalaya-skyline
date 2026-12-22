#!/usr/bin/env node
// Takes the visual board's parts from the real game: opens it, brings up each card, pin, label and panel, and saves
// their HTML (design/board-parts.json) and a still of the mountains behind them (design/stills/). The board shows these
// with the game's own style sheets and none of its code.
//   node tools/board-parts.js            parts and stills (needs `cd tests && npm i` once; takes about two minutes)
//   node tools/board-parts.js --parts    parts only
// Run it after changing the HTML of a part. A change to css/ or design/tokens.json needs nothing: the board reads those live.
'use strict';
const fs = require('fs'), path = require('path');
const H = require('../tests/harness');
const DIR = path.join(__dirname, '..', 'design');
const SIZES = { desk: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };
const MARKS = { score: 0, solved: { kalapatthar: { Everest: 3 }, pangarchulla: { Dunagiri: 3 } } };

// Runs in the page: a part's HTML without its canvases (the still stands in for them) and without what only code needs.
const snap = (sel) => document.querySelectorAll(sel).length ? [...document.querySelectorAll(sel)].map((el) => {
  const c = el.cloneNode(true);
  c.querySelectorAll('canvas, video, script, [hidden]:not(#lp-card *), .maplibregl-map canvas').forEach((x) => x.remove());
  // a panel still moving on its spring (Motion writes these three together) is saved where it comes to rest
  for (const x of [c, ...c.querySelectorAll('[style*="transition: none"]')]) if (x.style.transition.startsWith('none')) { for (const k of ['transform', 'opacity', 'transition']) x.style.removeProperty(k); }
  c.hidden = false; c.classList.remove('pop', 'fade', 'gone', 'intro', 'ripple', 'shake');
  const input = el.querySelector('#g-input'); if (input && input.value) c.querySelector('#g-input').setAttribute('value', input.value);
  return c.outerHTML;
}).join('\n') : null;

async function still(page, name) {
  const css = await page.addStyleTag({ content: 'body *, body *::before, body *::after { visibility: hidden !important; } canvas:not(#mini):not(#compass-c) { visibility: visible !important; }' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(DIR, 'stills', name + '.jpg'), type: 'jpeg', quality: 78, timeout: 180000 });
  await css.evaluate((n) => n.remove());
}

// Opens the game once per size and theme and returns { part: { desk: { light: html, dark: html }, phone: … } }.
async function capture({ sizes = Object.keys(SIZES), themes = ['light', 'dark'], stills = false, log = () => {} } = {}) {
  const browser = await require('../tests/node_modules/playwright').chromium.launch({ args: H.LAUNCH_ARGS }), parts = {};
  const put = (name, size, theme, html) => { const p = parts[name] = parts[name] || {}; (p[size] = p[size] || {})[theme] = html; };
  const job = async (size, theme) => {
    const save = async (name, sel) => { const html = await page.evaluate(snap, sel); if (!html) throw new Error(`${name}: nothing matches ${sel}`); put(name, size, theme, html); log(`${size} ${name} ${theme}`); };
    const pic = async (name) => { if (stills) { await still(page, `${name}-${theme}-${size}`); log(`${size} still ${name} ${theme}`); } };
    const game = (fn, arg) => page.evaluate(fn, arg);
    const init = `try { localStorage.setItem('himalaya-skyline', ${JSON.stringify(JSON.stringify(MARKS))}); } catch (e) {}`;
    const { page } = await H.open({ browser, theme, viewport: SIZES[size], query: '?engine=terra&nointro', init });

    // the map, its lists and postcards
    await page.waitForFunction(() => window.__terra && document.querySelectorAll('.vp-marker').length > 3 && document.getElementById('lp-route'), null, { timeout: 180000 });
    await H.terraIdle(page, 120000); await page.waitForTimeout(3000);
    await pic('map'); await save('map', '#home');
    const card = async (name, open, arg) => { await game(open, arg); await page.waitForFunction(() => { const c = document.getElementById('lp-card'); return !c.hidden && document.getElementById('lp-card-name').textContent; }, null, { timeout: 60000 }); await page.waitForTimeout(400); await save(name, '#lp-card'); await game(() => document.getElementById('lp-card-close').click()); };
    const openVp = (id) => selectVp(window.__game.VIEWPOINTS.find((v) => v.id === id));
    await card('card', openVp, 'kausani'); await card('card-won', openVp, 'kalapatthar'); await card('card-flyin', openVp, 'pangarchulla');
    await game(() => document.getElementById('lp-treks-chip').click()); await save('treks', '#lp-treks');
    await card('card-trek', () => document.querySelector('#lp-treks .tk').click());
    await game(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }))); await save('keys', '#lp-keys');

    // the panorama and everything that opens over it
    await H.enter(page, 'pangarchulla', 240000); await page.waitForTimeout(2500);
    const look = (name) => game((name) => { const g = window.__game, p = g.CUR.peaks.find((q) => q.name === name); g.view.heading = p.az; g.onViewChanged(); }, name);
    await look('Changabang'); await page.waitForTimeout(2500);
    await pic('pano'); await save('pano', '#play');
    await game(() => showPeakInfo(window.__game.CUR.peaks.find((q) => q.name === 'Dunagiri'))); await page.waitForTimeout(1200); await save('info', '#play');
    await game(() => hideInfo()); await game(() => document.getElementById('scope-btn').click()); await page.waitForTimeout(1200); await save('scope', '#play');
    await game(() => document.getElementById('scope-btn').click());
    await game(() => { document.getElementById('tune-btn').hidden = false; document.getElementById('tune-btn').click(); }); await page.waitForTimeout(1200); await save('tune', '#tune');
    await game(() => document.getElementById('tune-btn').click()); await page.waitForTimeout(600);
    await game(() => document.getElementById('quiz-btn').click()); await page.waitForTimeout(1500); await save('quiz', '#play');
    const type = (v) => game((v) => { const i = document.getElementById('g-input'); i.value = v; i.dispatchEvent(new Event('input')); }, v);
    await game(() => openGuess(window.__game.CUR.peaks.find((q) => q.name === 'Changabang'))); await save('guess', '#guess');
    await type('nan'); await save('guess-list', '#guess');
    await type('Everest'); await game(() => submitGuess()); await type(''); await save('guess-wrong', '#guess');
    await game(() => document.getElementById('g-hint').click()); await save('guess-hint', '#guess');
    await game(() => closeGuess()); await game(() => showDone()); await save('done', '#done');
    await game(() => { document.getElementById('done').hidden = true; });
    await game(() => { showLoader('Streaming terrain', .62); }); await save('loader', '#loader'); await save('fail', '#fail');
    await game(() => { hideLoader(); document.getElementById('ex-btn').click(); });
    await page.waitForFunction(() => { const e = document.getElementById('exploded'); return e && !e.hidden && !e.classList.contains('loading') && e.querySelector('.ex-tag'); }, null, { timeout: 120000 }); await page.waitForTimeout(4000);
    await pic('sheets'); await save('sheets', '#exploded');
    await page.close();

    // the title screen: the same cabin in both themes
    if (theme === 'light') {
      const c = await H.open({ browser, theme, viewport: SIZES[size], query: '?engine=terra&intro' });
      await c.page.waitForFunction(() => document.querySelector('#lp-cabin.on'), null, { timeout: 180000 }); await c.page.waitForTimeout(6000);
      if (stills) { await still(c.page, `cabin-light-${size}`); log(`${size} still cabin`); }
      put('cabin', size, theme, await c.page.evaluate(snap, '#lp-cabin')); await c.page.close();
    }
  };
  await H.serve();   // once, before the pages open side by side
  try {
    // all sizes and themes side by side: most of the time is waiting for software-drawn frames
    await Promise.all(sizes.flatMap((size) => themes.map((theme) => job(size, theme))));
  } finally { await browser.close(); }
  return parts;
}

module.exports = { capture };
if (require.main === module) (async () => {
  fs.mkdirSync(path.join(DIR, 'stills'), { recursive: true });
  const parts = await capture({ stills: !process.argv.includes('--parts'), log: console.log });
  fs.writeFileSync(path.join(DIR, 'board-parts.json'), JSON.stringify(parts, null, 1) + '\n');
  console.log('wrote design/board-parts.json'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
