// Accessibility check with axe-core: labels, names, landmarks, heading order, tap-target size, keyboard roles.
// Quality review follow-up (22 Dec 2026): a11y was B- with no automatic check at all.
// Colour contrast is NOT checked here: the colour palette is decided in the "Unify the whole site's look" thread.
// Tucked map pins are left out of the tap-target rule on purpose: they are dots under a higher-ranked pin
// (PR 99) and open to full size on hover, selection and keyboard focus.
const fs = require('fs');
const H = require('./harness');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

async function scan(page, label) {
  await page.evaluate(AXE);
  const found = await page.evaluate(async () => {
    const r = await axe.run({ include: [document], exclude: [['.vp-marker.tucked']] }, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
      rules: { 'color-contrast': { enabled: false } } });
    return r.violations.map((v) => v.id + ' (' + v.impact + ') x' + v.nodes.length + ': ' + v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', '));
  });
  H.check(found.length === 0, label + ': no accessibility violations' + (found.length ? '\n    ' + found.join('\n    ') : ''));
}

H.run('a11y: axe finds no violations on the map, panorama and exploded view', async (keep) => {
  let last;
  for (const [name, vp, dpr] of [['phone', { width: 390, height: 844 }, 2], ['desktop', { width: 1200, height: 800 }, 1]]) {
    const { page, browser } = await H.open({ theme: 'light', query: '?engine=terra', viewport: vp, dpr });
    keep(browser); last = browser;
    await page.waitForFunction(() => typeof map !== 'undefined' && map && map.isTerra, null, { timeout: 90000, polling: 200 });
    await page.waitForFunction(() => document.getElementById('lp-card') !== null, null, { timeout: 60000, polling: 100 });
    await scan(page, name + ' home map');
    await H.enter(page, 'pangarchulla');
    H.check(await page.evaluate(() => document.querySelectorAll('button, [role=button], a[href]').length > 5), name + ': the panorama has real controls to scan');
    await scan(page, name + ' panorama');
    const opened = await page.evaluate(() => { const b = document.getElementById('ex-btn'); if (b) b.click(); return !!b; });
    H.check(opened, name + ': the exploded view button exists in the panorama');
    if (opened) {
      await page.waitForFunction(() => { const e = document.getElementById('exploded'); return e && !e.hidden && !e.classList.contains('loading'); }, null, { timeout: 90000, polling: 200 });
      await scan(page, name + ' exploded view');
    }
    await browser.close();
  }
  return last;
});
