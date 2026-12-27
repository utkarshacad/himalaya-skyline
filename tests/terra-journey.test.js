// Terra end-to-end user journey (?engine=terra): the real pointer path a player takes, not a render check.
// Opens straight onto the map (Playwright sets navigator.webdriver, so the opening drift is skipped), then for every
// viewpoint synthesises a real mouse click on the pin and asserts the card opens for that viewpoint — this is
// the regression guard for the dead-pin bug (marker layer was pointer-events:none with no pin opt-in). Also
// checks the route-strip pip, a drag-pan and a wheel-zoom. Runs the whole flow in dark and in light.
const H = require('./harness');

async function journey(theme) {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme, drawSwitch: true });
  console.log('  -- theme: ' + theme);
  await page.waitForFunction(() => window.__terra && window.__terra.sharp, null, { timeout: 60000 });

  await H.drawing(page, false);                            // clicks, cards and the camera, no pixels
  const HOME = { center: [83.2, 30.4], zoom: 4.7, pitch: 20, bearing: 0 };
  const reset = async () => { await page.evaluate((h) => window.__terra.jumpTo(h), HOME); await H.terraDrawn(page); };

  const vps = await page.evaluate(() => window.__game.VIEWPOINTS.map(v => ({ id: v.id, name: v.name, short: v.short })));
  H.check(vps.length >= 5, `has ${vps.length} viewpoints`);

  // the core regression: each pin takes a real click and opens its card
  for (const v of vps) {
    await reset();
    // find the pin wrap whose label matches this viewpoint, read its on-screen box
    const box = await page.evaluate((short) => {
      const el = [...document.querySelectorAll('.vp-marker')].find(e => e.querySelector('.nm') && e.querySelector('.nm').textContent === short);
      if (!el) return null; const r = el.getBoundingClientRect();
      return r.width && r.height ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    }, v.short);
    if (!box) { H.check(false, `pin on screen for ${v.short}`); continue; }
    await page.mouse.click(box.x, box.y);
    await page.waitForFunction((n) => !document.getElementById('lp-card').hidden && document.getElementById('lp-card-name').textContent === n, v.short, { timeout: 60000 }).catch(() => {});   // the check below reports a miss
    // a pin click runs the wrapped selectVp → opens the postcard (#lp-card), titled with the viewpoint's short name
    const open = await page.evaluate(() => { const c = document.getElementById('lp-card'); return { shown: c && !c.hidden, name: (document.getElementById('lp-card-name') || {}).textContent }; });
    H.check(open.shown && open.name === v.short, `click pin "${v.short}" opened its postcard (${open.name || 'none'})`);
    await page.evaluate(() => { const b = document.getElementById('lp-card-close'); if (b) b.click(); });
    await page.waitForFunction(() => document.getElementById('lp-card').hidden, null, { timeout: 60000 });
  }

  // the route strip: clicking a pip selects its viewpoint (same selectVp path, different control)
  await reset();
  const pip = await page.evaluate(() => {
    const li = document.querySelector('#lp-route li'); if (!li) return null; const b = li.querySelector('button'); if (!b) return null;
    const r = b.getBoundingClientRect(); return r.width ? { id: li.dataset.id, x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  });
  if (pip) { await page.mouse.click(pip.x, pip.y); await page.waitForFunction(() => !document.getElementById('lp-card').hidden, null, { timeout: 60000 }).catch(() => {});
    const sel = await page.evaluate(() => { const c = document.getElementById('lp-card'); return c && !c.hidden; });
    H.check(sel, `route-strip pip opened a postcard`);
    await page.evaluate(() => { const b = document.getElementById('lp-card-close'); if (b) b.click(); });
  } else H.check(true, 'route strip not present (skipped)');

  // wheel zooms, then (zoomed past the full-range overview, which locks panning by design — #18) a drag pans the centre
  await reset();
  const z0 = await page.evaluate(() => window.__terra.s.zoom);
  await page.mouse.move(640, 320); await page.mouse.wheel(0, -600);
  // the drawn zoom eases toward the wheel's target; wait for it (a fixed 600 ms was too short at CI frame rates)
  const zoomed = await page.waitForFunction((z0) => window.__terra.s.zoom > z0 + 0.3, z0, { timeout: 60000, polling: 50 }).then(() => true, () => false);
  const z1 = await page.evaluate(() => window.__terra.s.zoom);
  H.check(zoomed && z1 > z0 + 0.3, `wheel zoomed (${z0.toFixed(2)} -> ${z1.toFixed(2)})`);
  const lon0 = await page.evaluate(() => window.__terra.s.lon);
  await page.mouse.move(640, 320); await page.mouse.down(); await page.mouse.move(880, 360, { steps: 8 }); await page.mouse.up(); await H.terraIdle(page);
  const lon1 = await page.evaluate(() => window.__terra.s.lon);
  H.check(Math.abs(lon1 - lon0) > 0.2, `drag panned when zoomed in (lon ${lon0.toFixed(2)} -> ${lon1.toFixed(2)})`);

  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
}

H.run('terra: full user journey — pins click, card opens, pan/zoom (dark + light)', async (keep) => {
  let b = await journey('dark'); keep(b); await b.close();
  b = await journey('light'); keep(b);
  return b;
});
