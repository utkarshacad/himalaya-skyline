// The cabin window's Everest photo (owner's pick 18 Dec: photo C, "EVEREST DESDE EL AIRE", Manuel Velazquez,
// CC BY 3.0). Big enough to stay crisp on the push-in, and credited as the licence asks.
const H = require('./harness');
const fs = require('fs'), path = require('path');

H.run('window photo: large Commons photo with its CC BY credit', async (keep) => {
  // the file itself: a JPEG at least 3000 px wide (was 588 px)
  const buf = fs.readFileSync(path.join(__dirname, '..', 'assets/landing/window-everest.jpg'));
  let w = 0; for (let i = 2; i < buf.length - 9; i++) if (buf[i] === 0xFF && (buf[i + 1] === 0xC0 || buf[i + 1] === 0xC2)) { w = buf.readUInt16BE(i + 7); break; }
  H.check(w >= 3000, `window-everest.jpg is ${w} px wide`);
  H.check(buf.length < 800 * 1024, `and stays under 800 KB (${Math.round(buf.length / 1024)} KB)`);

  const { page, browser, errors } = await H.open({ theme: 'light', query: '?intro', noMap: true, viewport: { width: 1200, height: 800 },
    init: () => { const r = Math.random; let n = 0; Math.random = () => (n++ < 400 ? 0.1 : r()); } });   // first window view: Everest
  keep(browser);
  await page.waitForFunction(() => { const c = document.getElementById('lp-cabin'); return c && !c.hidden; }, null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const el = document.getElementById('lc-credit'), a = [...el.querySelectorAll('a')];
    const b = el.getBoundingClientRect();
    return { text: el.textContent, hrefs: a.map((x) => x.href), visible: b.width > 0 && b.bottom <= innerHeight && +getComputedStyle(el).opacity > 0 };
  });
  H.check(/Everest desde el aire/.test(r.text) && /Manuel Velazquez/.test(r.text) && /Wikimedia Commons/.test(r.text) && /CC BY 3\.0/.test(r.text) && /retouched/.test(r.text), `credit names title, photographer, source, licence and the change ("${r.text}")`);
  H.check(r.hrefs.some((h) => /commons\.wikimedia\.org\/wiki\/File:EVEREST_DESDE_EL_AIRE/.test(h)) && r.hrefs.some((h) => /creativecommons\.org\/licenses\/by\/3\.0/.test(h)), 'credit links the file page and the licence');
  H.check(r.visible, 'credit is on screen in the cabin');
  // the photo reached the GPU, and the window really shows it: varied pixels, not the flat placeholder or black
  await page.waitForFunction(() => { const p = window.__landing.cabinPhoto(); return p && p.hasImg === 1; }, null, { timeout: 30000 });
  const ph = await page.evaluate(() => window.__landing.cabinPhoto());
  H.check(Math.abs(ph.aspect - 3840 / 2550) < 0.01, `photo uploaded as a texture (aspect ${ph.aspect.toFixed(3)})`);
  await page.waitForTimeout(800);
  const { PNG } = require('pngjs');
  const png = PNG.sync.read(await page.screenshot({ clip: { x: 1200 * .7 - 60, y: 800 / 2 - 60, width: 120, height: 120 } }));
  let n = 0, sum = 0, sq = 0;
  for (let i = 0; i < png.data.length; i += 4) { const l = .299 * png.data[i] + .587 * png.data[i + 1] + .114 * png.data[i + 2]; sum += l; sq += l * l; n++; }
  const mean = sum / n, sd = Math.sqrt(sq / n - mean * mean);
  H.check(mean > 40 && sd > 12, `the window shows the photo (mean ${mean.toFixed(0)}, spread ${sd.toFixed(1)})`);
  // once the top text fades on the way down, the credit's links stop taking taps
  await page.evaluate(() => { window.__cabinForce = 0.4; });
  await page.waitForFunction(() => getComputedStyle(document.getElementById('lc-credit')).pointerEvents === 'none', null, { timeout: 10000 });
  H.check(true, 'faded credit: links off while descending');
  await page.evaluate(() => { window.__cabinForce = null; });

  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
});
