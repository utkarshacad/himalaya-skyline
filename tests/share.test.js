// Share pages: link previews (Open Graph) for the home page and one static page per viewpoint, ?vp= deep links, the share button.
const fs = require('fs'), path = require('path');
const H = require('./harness');
const ROOT = path.resolve(__dirname, '..');
const BASE = 'https://utkarshacad.github.io/himalaya-skyline/';
const meta = (html, prop) => { const m = html.match(new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)"`)); return m && m[1]; };
const jpegSize = (buf) => { for (let i = 2; i < buf.length;) { const len = buf.readUInt16BE(i + 2); if (buf[i + 1] >= 0xc0 && buf[i + 1] <= 0xc2) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]; i += 2 + len; } };

H.run('share: link previews, viewpoint pages, ?vp= deep link, share button', async (keep) => {
  const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const imgs = [[meta(home, 'og:image'), 'home']];
  H.check(meta(home, 'og:title') && meta(home, 'og:description') && meta(home, 'twitter:card') === 'summary_large_image', 'the home page has Open Graph and Twitter tags');
  // viewpoints only: their entries carry `short:` (the Treks list added in PR 42 also starts with `{ id: ..., name:`).
  // The VIEWPOINTS list lives in src/topo-data.js since the file split (PR 66).
  const topo = fs.readFileSync(path.join(ROOT, 'src', 'topo-data.js'), 'utf8');
  const ids = [...topo.matchAll(/^\s*\{ id: '(\w+)', name: '[^']*', short:/gm)].map(m => m[1]);
  H.check(ids.length === 6, `found ${ids.length} viewpoints`);
  for (const id of ids) {
    const f = path.join(ROOT, 'v', id, 'index.html');
    if (!fs.existsSync(f)) { H.check(false, `v/${id}/ exists`); continue; }
    const p = fs.readFileSync(f, 'utf8');
    H.check(meta(p, 'og:url') === `${BASE}v/${id}/` && /location\.replace\('\.\.\/\.\.\/\?vp=/.test(p) && !/http-equiv="refresh"/.test(p), `v/${id}/ has its own tags and forwards to ?vp=${id}`);
    imgs.push([meta(p, 'og:image'), id]);
  }
  for (const [url, id] of imgs) {
    const f = path.join(ROOT, (url || '').replace(BASE, ''));
    const ok = url && url.startsWith(BASE) && fs.existsSync(f);
    const buf = ok && fs.readFileSync(f), wh = ok && jpegSize(buf);
    H.check(ok && wh[0] === 1200 && wh[1] === 630 && buf.length < 300 * 1024, `${id} card is a 1200x630 JPEG under 300 KB (${ok ? (buf.length / 1024).toFixed(0) + ' KB' : 'missing'})`);
  }

  // a shared viewpoint page forwards to the game, which opens that viewpoint's postcard
  const { page, browser, errors } = await H.open({ theme: 'light', viewport: { width: 1280, height: 800 },
    init: () => { navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }; } });
  keep(browser);
  await page.goto((await H.serve()) + 'v/kalapatthar/index.html');
  await page.waitForFunction(() => /[?&]vp=kalapatthar/.test(location.search) && window.__game, null, { timeout: 60000 });
  H.check(true, 'v/kalapatthar/ forwards to ?vp=kalapatthar');
  await page.waitForFunction(() => { const c = document.getElementById('lp-card'); return c && !c.hidden; }, null, { timeout: 120000 });
  H.check(await page.evaluate(() => document.getElementById('lp-card-name').textContent) === 'Kala Patthar', 'the Kala Patthar postcard opens');
  await page.click('#lp-share');
  await page.waitForFunction(() => window.__shared, null, { timeout: 60000 });
  const sh = await page.evaluate(() => window.__shared);
  H.check(/\/v\/kalapatthar\/$/.test(sh.url) && /Kala Patthar/.test(sh.title), `the share button shares ${sh.url}`);
  await H.shot(page, 'share-deep-link');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''));
  return browser;
});
