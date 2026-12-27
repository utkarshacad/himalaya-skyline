// The search on the map (owner, 27 Dec 2026): names, slips of the finger and coordinates find the place; its panorama opens with
// names, looking at mountains, with no sky showing through the ground; what is typed goes to nobody.
const H = require('./harness');
// the whole way with the real map and the newer panorama (?pano=2): an open postcard makes room, the field is gone in flight and back on the map
async function flight(browser) {
  const { page, errors } = await H.open({ browser, theme: 'light', query: '?engine=terra&nointro&pano=2', viewport: { width: 393, height: 760 } });
  await page.waitForFunction(() => map && document.querySelector('.lp-icons')); await page.evaluate(() => selectVp(VIEWPOINTS[1]));
  await page.waitForFunction(() => !document.getElementById('lp-card').hidden); await page.evaluate(() => Search.open());
  H.check(await page.evaluate(() => document.getElementById('lp-card').hidden), 'the postcard closes when the search opens');
  await page.fill('#se-in', 'mt goecha la'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('home').classList.contains('grade'));
  H.check(await page.evaluate(() => getComputedStyle(document.getElementById('search')).visibility === 'hidden'), 'the field is gone during the flight');
  await page.waitForFunction(() => Dive.stats.last && Dive.stats.last.ok && CUR.def.name.startsWith('Goecha')); await H.panoDrawn(page); await H.shot(page, 'search-goecha');
  H.check(await page.evaluate(() => CUR.more.length > 2 && GLPano.mesh && !!GLPano.mesh.eye), 'it lands in the panorama of the new engine, with names');
  await page.click('#to-map'); await page.waitForFunction(() => !document.getElementById('home').classList.contains('grade') && getComputedStyle(document.getElementById('search')).visibility === 'visible');
  H.check(errors.length === 0, 'the flight: no console errors ' + errors.join(' | ').slice(0, 200)); await page.close();
}
// a first visitor on a short phone screen: the how-to is up, the field moves to the top, the whole list can be tapped, and a tap on a row opens the place
async function firstVisit(browser) {
  const { page, errors } = await H.open({ browser, visitor: true, theme: 'light', query: '?engine=terra', viewport: { width: 393, height: 660 } });
  await page.waitForFunction(() => document.getElementById('lp-coach') && document.getElementById('lp-coach').offsetHeight);
  await page.click('.se-field svg'); await page.fill('#se-in', 'tilicho'); await page.waitForFunction(() => document.querySelectorAll('#se-list > div').length > 3);
  const r = await page.evaluate(() => { const rows = [...document.querySelectorAll('#se-list > div')], mid = (e) => { const b = e.getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); };
    return { top: document.querySelector('.se-field').getBoundingClientRect().top, clear: rows.every((e) => e.contains(mid(e))) }; });
  H.check(r.top < 40, 'a tap on the magnifier takes the field to the top of a phone'); H.check(r.clear, 'nothing lies over the list, not even the how-to'); await H.shot(page, 'search-first-visit');
  await page.click('#se-list > div:nth-child(2)'); await page.waitForFunction(() => document.getElementById('home').classList.contains('grade'));
  H.check(await page.evaluate(() => document.getElementById('lp-coach').offsetHeight === 0), 'a tap on a row opens the place, and the how-to does not come along');
  H.check(errors.length === 0, 'first visit: no console errors ' + errors.join(' | ').slice(0, 200)); await page.close();
}
H.run('search: any place, and its panorama', async (keep) => {
  await H.serve();
  const browser = await require('playwright').chromium.launch({ args: H.LAUNCH_ARGS });
  keep(browser);
  const asked = [], { page, errors } = await H.open({ browser, theme: 'light', noMap: true, viewport: { width: 393, height: 760 } });
  page.on('request', (r) => asked.push(r.url()));
  H.check(await page.evaluate(() => Search.places === null), 'the names are not loaded before the field is touched');
  await page.click('#se-in'); await page.waitForFunction(() => Search.places);
  const first = (q) => page.evaluate((q) => { const p = Search.find(q)[0]; return p ? `${p.kind}: ${p.name}` : ''; }, q);
  for (const [q, want] of [['everest', 'Peak: Everest'], ['Sagarmatha', 'Peak: Sagarmatha'], ['namche', 'Village: Namche Bazaar'], ['kedarkanta', 'Hike: Kedarkantha'], ['khardung la', 'Pass: Khardung La'], ['tilicho lake', 'Lake: Tilicho Lake'], ['leh', 'Town: Leh'], ['poon hil', 'Hike: Poon Hill / Ghorepani']]) {
    const got = await first(q); H.check(got === want, `"${q}" finds ${want} (${got})`);
  }
  const at = (q) => page.evaluate((q) => Search.coordinates(q), q), near = (c, la, lo) => !!c && Math.abs(c.lat - la) < 1e-3 && Math.abs(c.lon - lo) < 1e-3;
  for (const q of ['27.9881, 86.9253', '27.9881 86.9253', '27.9881N, 86.9253E', 'N27.9881 E86.9253', '86.9253, 27.9881', '86.9253E 27.9881N', '27°59\'17"N 86°55\'31"E', '27°59.286\'N 86°55.518\'E']) H.check(near(await at(q), 27.9881, 86.9253), `coordinates: ${q}`);
  for (const q of ['28.6', 'camp 2', '27.9, 86.9, 12', '']) H.check(await at(q) === null, `not coordinates: "${q}"`);
  const says = () => page.evaluate(() => [document.querySelectorAll('#se-list > div').length, document.querySelector('.se-say').textContent]);
  await page.fill('#se-in', '48.85, 2.35'); await page.waitForFunction(() => /outside/.test(document.querySelector('.se-say').textContent)); H.check((await says())[0] === 0, 'a spot far away is refused in words');
  await page.fill('#se-in', 'zzqqxx'); await page.waitForFunction(() => /No such name/.test(document.querySelector('.se-say').textContent)); H.check((await says())[0] === 0, 'an unknown name says so');
  // the way a visitor does it: type, choose with the keyboard
  await page.fill('#se-in', 'namche'); await page.waitForFunction(() => document.querySelectorAll('#se-list > div').length > 1); await H.shot(page, 'search-list');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => CUR && CUR.def.name === 'Namche Bazaar' && window.__game.ready()); await H.panoDrawn(page); await H.shot(page, 'search-namche');
  const seen = await page.evaluate(() => {
    return { names: CUR.more.length, sum: CUR.more.map((n) => n.name).join(', '), zone: CUR.def.zone && CUR.def.zone[0], look: CUR.more.concat(CUR.peaks.filter((p) => p.visible)).some((n) => Math.abs(angDiff(n.az, view.heading)) < 0.05) };
  });
  H.check(seen.names >= 3 && /Kongde Ri/.test(seen.sum), `the mountains around have names (${seen.sum})`);
  H.check(seen.look, 'it opens looking at one of them'); H.check(seen.zone === 'Asia/Kathmandu', 'the place keeps its own time');
  // from the skyline down to the feet there must be ground, never the sky again
  let holes = 0;
  for (let i = 0; i < 6; i++) {
    await page.evaluate((i) => { PanoCam.look(i * Math.PI / 3, -0.1); window.__game.onViewChanged(); }, i); await H.panoDrawn(page);
    holes += await page.evaluate(() => {
      const D = window.__game.GLPano.readDepth(); let n = 0; const far = 200000;      // the sky holds the far end of the depth picture
      for (let x = 0; x < D.w; x += 3) { let ground = false; for (let y = 0; y < D.h; y++) { const sky = !(D.data[y * D.w + x] < far); if (!sky) ground = true; else if (ground) n++; } }
      return n;
    });
  }
  H.check(holes === 0, `no sky under the mountains, all the way round (${holes} px)`);
  H.check(!asked.some((u) => /namche/i.test(u)) && !asked.some((u) => !/localhost|127\.0\.0\.1|elevation-tiles|terrarium/.test(u)), 'what is typed goes to nobody');
  await flight(browser); await firstVisit(browser);
  H.check(errors.length === 0, 'no console errors ' + errors.join(' | ').slice(0, 200));
  return browser;
});
