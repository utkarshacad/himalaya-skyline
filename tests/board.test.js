// The visual board (design/board.html): the game's own parts and style sheets with no game code. A tweak must show on the
// parts at once, be listed word for word for whoever applies it, survive a reload, and never reach the saved files.
const H = require('./harness');
const { execFileSync } = require('child_process');
const path = require('path');
H.run('board: every part shows, colours and sizes can be tweaked, nothing leaks', async (keep) => {
  const browser = await require('playwright').chromium.launch(); keep(browser);
  const url = await H.serve(), context = await browser.newContext({ viewport: { width: 1500, height: 900 } }), page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(r.status() + ' ' + r.url()); });
  const open = async () => { await page.goto(url + 'design/board.html'); await load(); };
  const load = async () => { await page.waitForFunction(() => frames.length > 30);
    await page.evaluate(() => frames.forEach((f) => { if (!f.el) { watcher.unobserve(f.pane); f.pane.start(); } }));
    await page.waitForFunction(() => frames.every((f) => docOf(f) && docOf(f).readyState === 'complete'), null, { timeout: 60000 });
    await page.evaluate(async () => { await Promise.all(frames.map((f) => docOf(f).fonts.ready)); frames.forEach(fit); }); };
  const look = (part, sel, prop, th = 'light') => page.evaluate(([part, sel, prop, th]) => { const d = docOf(frames.find((f) => f.spec.part === part && f.th === th)); return d.defaultView.getComputedStyle(d.querySelector(sel))[prop]; }, [part, sel, prop, th]);
  const slide = (name, v) => page.evaluate(([name, v]) => { const i = document.querySelector(`#rail input[aria-label="${name}"]`); i.value = v; i.dispatchEvent(new Event('input')); }, [name, v]);

  await open();
  const small = await page.evaluate(() => frames.filter((f) => f.spec.crop).filter((f) => { const r = docOf(f).querySelector(f.spec.crop).getBoundingClientRect(), p = f.pane.getBoundingClientRect(); return r.width < 60 || r.height < 20 || p.width < 80 || !docOf(f).querySelector(f.spec.crop).innerText.trim(); }).map((f) => f.spec.part));
  H.check(!small.length, `every part is there, with its words (${small.join(', ') || 'all'})`);
  H.check(await page.evaluate(() => frames.every((f) => !docOf(f).querySelector('script') && f.el.contentWindow.eval("typeof GLPano + typeof VIEWPOINTS") === 'undefinedundefined')), 'no game code runs behind the parts');
  H.check(await page.evaluate(() => frames.every((f) => docOf(f).querySelector('.board-still').naturalWidth > 0)), 'each part has its mountains behind it');
  await H.shot(page, 'board');

  // a colour: also inside see-through washes, and only in its own theme
  H.check(await look('card', '.lp-stamp b', 'color') === 'rgb(184, 115, 74)', 'before: the stamp is copper');
  await slide('Copper', '#336699');
  H.check(await look('card', '.lp-stamp b', 'color') === 'rgb(51, 102, 153)' && await look('card', '.lp-card-goal', 'backgroundColor') === 'rgba(51, 102, 153, 0.16)', 'copper changes on the stamp and in the soft wash of the badge box');
  H.check(await look('card', '.lp-stamp b', 'color', 'dark') === 'rgb(207, 143, 102)', 'the dark theme keeps its own copper');
  await slide('Copper on dark', '#b8734a');
  H.check(await look('card', '.lp-stamp b', 'color') === 'rgb(51, 102, 153)' && await look('card', '.lp-stamp b', 'color', 'dark') === 'rgb(184, 115, 74)', 'a colour set to another one\'s old value does not follow it');

  // a size, on the part that was clicked
  // a real mouse click, at the button's place on the screen (Playwright's own element click misses inside a moved frame)
  const at = await page.evaluate(() => { const f = frames.find((x) => x.spec.part === 'card' && x.th === 'light'); f.pane.scrollIntoView({ block: 'end' });
    const o = f.el.getBoundingClientRect(), r = docOf(f).getElementById('lp-dive-btn').getBoundingClientRect(), k = o.width / f.el.offsetWidth; return [o.left + (r.left + r.width / 2) * k, o.top + (r.top + r.height / 2) * k]; });
  await page.mouse.click(...at);
  H.check(await page.evaluate(() => document.querySelector('.crumbs [aria-current=true]').textContent) === 'Main button', 'a click picks the button and does not press it');
  await slide('Round corners', '7');
  H.check(await look('card', '#lp-dive-btn', 'borderTopLeftRadius') === '7px' && await look('card-won', '#lp-card-close', 'borderTopLeftRadius', 'dark') === '7px', 'rounding one button rounds every button that shares its style');
  await H.shot(page, 'board-tweaked');
  await page.evaluate(() => navigator.clipboard && (navigator.clipboard.writeText = () => Promise.resolve())); await page.click('#copy'); await page.waitForFunction(() => /^Copied/.test(document.getElementById('draft-hint').textContent));
  const text = await page.evaluate(() => document.getElementById('copied').value);
  H.check(/Copper: #b8734a -> #336699 +\[design\/tokens\.json color copper\]/.test(text) && /999px -> 7px +\[css\/landing\.css \.lp-btn \{ border-radius \}\]/.test(text), 'the copied list says what changed and where it belongs:\n' + text);

  await open();
  H.check(await look('card', '#lp-dive-btn', 'borderTopLeftRadius') === '7px', 'the draft is still there after a reload');
  await page.click('#compare');
  H.check(await look('card', '#lp-dive-btn', 'borderTopLeftRadius') === '999px' && await look('card', '.lp-stamp b', 'color') === 'rgb(184, 115, 74)', '"Show the game today" shows the untouched game');
  await page.click('#compare'); await page.click('#reset');
  H.check(await look('card', '#lp-dive-btn', 'borderTopLeftRadius') === '999px' && await page.evaluate(() => localStorage.getItem('hs-board-draft') === EMPTY), '"Start over" clears the draft');
  await page.click('#undo'); H.check(await look('card', '#lp-dive-btn', 'borderTopLeftRadius') === '7px', '"Undo" brings it back');

  // Every control sits on the rule that really decides: a slider moves its part, also where the size hides in a shorthand
  // with var() or env(), where another file wins, or where the game's code styled the part itself
  await page.click('#reset');
  const pick = (part, sel, th = 'light') => page.evaluate(([part, sel, th]) => { const f = frames.find((x) => x.spec.part === part && x.th === th); pick(f, docOf(f).querySelector(sel)); }, [part, sel, th]);
  const where = () => page.evaluate(() => Object.keys(draft.rules)), offers = (name) => page.evaluate((n) => !!document.querySelector(`#pick-body input[aria-label="${n}"]`), name);
  await pick('map', '.vp-marker .nm'); await slide('Letter size', '30');
  H.check(await look('map', '.vp-marker .nm', 'fontSize') === '30px' && (await where()).every((k) => k.startsWith('css/landing.css|')), `a pin's name grows, in the file that decides (${await where()})`);
  await page.click('#reset'); await pick('map', '#home .bar'); await slide('Room above and below', '30');
  H.check(new Set((await where()).map((k) => k.replace(/[^|]*$/, ''))).size === 1, `room above and below goes to one rule (${await where()})`);
  await page.click('#reset'); await pick('guess', '#g-close');
  H.check(!await offers('Room at the sides') && await offers('Round corners'), 'no slider where the part\'s own style attribute decides');
  await slide('Copper', '#336699'); await pick('card', '.lp-stamp b'); await slide('Letter colour', '#00ff00');
  H.check(await page.evaluate(() => Object.values(draft.rules)[0].from) === 'rgb(184, 115, 74)', '"from" is the saved game\'s value, not an earlier tweak');
  await page.click('#reset');
  const dead = await page.evaluate(() => { const out = [], seen = new Set(); let n = 0;
    for (const f of frames) for (const el of docOf(f).body.querySelectorAll('*')) { const id = named(el) && !el.closest('svg, .board-still') && [f.th, named(el), el.className].join('|'); if (!id || seen.has(id)) continue; seen.add(id);
      pick(f, el); for (const i of [...document.querySelectorAll('#pick-body input[type=range]')]) { const s = SLIDERS.find((x) => x.name === i.getAttribute('aria-label')), was = i.value; i.value = +was > (+i.max) / 2 ? +was * .6 : +was + (+i.max) / 8; if (i.value === was) continue; i.dispatchEvent(new Event('input')); n++;
        const live = { css, rules: draft.rules }, now = peek(f, live, () => s.props.map((p) => parseFloat(docOf(f).defaultView.getComputedStyle(el).getPropertyValue(p))));
        if (!now.some((v) => Math.abs(v - i.value) < 2 || s.box && Math.abs(v - was) > .5)) out.push(`${id}: ${s.name} ${was}->${i.value} shows ${now}`); draft = JSON.parse(EMPTY); frames.forEach((x) => paintFrame(x)); } }
    return { out, n }; });
  H.check(dead.n > 300 && !dead.out.length, `all ${dead.n} sliders move their part ${dead.out.slice(0, 5).join(' ; ')}`);

  // a phone rule that beats the tweaked one in the game beats it on the board too
  await page.evaluate(() => { past = []; restore(EMPTY); }); await pick('pano', '.pk .txt'); await slide('Letter size', '24');
  H.check(await look('pano', '.pk .txt', 'fontSize') === '24px', 'computer: the peak name grows');
  await page.click('#seg-size [data-v=phone]'); await load();
  H.check(await look('pano', '.pk .txt', 'fontSize') === '12px', 'phone: its own rule still decides, as it will in the game');

  // a tweak made while the style sheets are still on their way shows once they are in
  await page.click('#reset'); await page.route(/css\/(app|landing)\.css/, async (r) => { await new Promise((ok) => setTimeout(ok, 1200)); r.continue(); });
  await page.click('#seg-size [data-v=desk]'); await slide('Copper', '#336699'); await load();
  await pick('map', '.vp-marker .nm');
  H.check(await offers('Letter size') && await look('card', '.lp-stamp b', 'color') === 'rgb(51, 102, 153)', 'slow style sheets: the early tweak shows and the parts can be picked');

  // the tweaked variables are the ones the real build writes for the same colour
  const T = JSON.parse(JSON.stringify(require('../design/tokens.json'))), B = require('../design/tokens-build.js'); T.color.copper.value = '#336699';
  H.check(/--copper: #336699; --copper-rgb: 51 102 153;/.test(B.css(B.resolve(T))), 'the real build gives the game the same colour');
  let clean = true; try { execFileSync('node', [path.join(__dirname, '..', 'tools', 'build-tokens.js'), '--check'], { stdio: 'pipe' }); } catch (e) { clean = false; }
  H.check(clean, 'the saved files are untouched');
  H.check(errors.length === 0, 'no errors ' + errors.slice(0, 3).join(' | '));
  return browser;
});
