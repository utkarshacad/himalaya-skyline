// One type system on every surface (design review, 16 Dec 2026): the panorama and the trek film use the token fonts,
// Cormorant Garamond for words and JetBrains Mono for numbers, never the system sans or system mono.
const H = require('./harness');
const fs = require('fs'), path = require('path');

H.run('type: panorama and trek film use the token fonts', async (keep) => {
  const root = path.join(__dirname, '..');
  const css = fs.readFileSync(path.join(root, 'css/app.css'), 'utf8');
  H.check(!/--f-mono:\s*ui-monospace/.test(css), 'css/app.css does not override the token mono with the system mono');
  for (const f of ['tools/trek/flythrough.template.html', 'assets/treks/pangarchulla/flythrough.html', 'assets/treks/annapurna-base-camp/flythrough.html']) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    H.check(!/"Inter"|system-ui/.test(src.slice(0, src.indexOf('</style>'))), `${f}: no system sans in the page styles`);
  }
  for (const theme of ['light', 'dark']) {
    const { page, browser, errors } = await H.open({ theme, noMap: true });
    keep(browser);
    await H.enter(page, 'kausani');
    const f = await page.evaluate(() => {
      const ff = (el) => el ? getComputedStyle(el).fontFamily : '';
      return { tag: ff(document.querySelector('.pk .txt')), num: ff(document.querySelector('.pk .txt small')),
        pill: ff(document.querySelector('#play .pill')), hand: [...document.querySelectorAll('#vpbar, #fly-alt')].map(ff) };
    });
    H.check(/Cormorant/.test(f.tag), `${theme}: peak tags are Cormorant (${f.tag})`);
    H.check(/JetBrains/.test(f.num), `${theme}: peak heights are JetBrains Mono (${f.num})`);
    H.check([f.pill, ...f.hand].every((x) => /^"?IM Fell English/.test(x)), `${theme}: the paper slips, the place's name and the bird's height are IM Fell English (${f.pill})`);
    H.check(errors.filter(e => !/fonts/.test(e)).length === 0, `${theme}: no console errors`);
    await browser.close();
  }
});
