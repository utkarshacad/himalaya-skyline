// Desktop map controls (owner, 15 Dec: "like Google Maps, Shift+drag changes heading and tilt, and more such shortcuts").
// Shift+drag turns (across) and tilts (up/down) without panning; arrows pan, Shift+arrows turn and tilt, + and - zoom,
// N faces north, U looks straight down, 0 shows the whole range, [ ] step the route, ? lists the keys.
// Runs on MapLibre (the default) and on Terra (?engine=terra).
const H = require('./harness');

const cam = (page) => page.evaluate(() => { const c = map.getCenter(); return { lon: c.lng, lat: c.lat, zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() }; });
const settle = (page, ms = 1300) => H.hold(page, ms, 'a key press takes a moment to start the move');
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const bdiff = (a, b) => ((a - b + 540) % 360) - 180;

async function shiftDrag(page, dx, dy) {
  const r = await page.evaluate(() => { const b = (map.getContainer ? map.getContainer() : map.container).getBoundingClientRect(); return { x: b.left + b.width * 0.55, y: b.top + b.height * 0.6 }; });
  await page.keyboard.down('Shift');
  await page.mouse.move(r.x, r.y); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(r.x + dx * i / 10, r.y + dy * i / 10);
  await page.mouse.up(); await page.keyboard.up('Shift');
  await H.hold(page, 250, 'a drag takes a moment to start the turn');
}
// wait for the camera to come to rest (the zoom spring, an ease or a flight) instead of a fixed sleep: slow CI runners
// take longer than a fast laptop (the + / - checks failed on CI after 900 ms)
async function key(page, k, ms = 300) {
  await page.keyboard.press(k); await settle(page, Math.min(ms, 300));
  await page.waitForFunction(() => !Glide.raf && !(map.isEasing && map.isEasing()) && !(map.isMoving && map.isMoving()), null, { timeout: 30000, polling: 100 });
  await settle(page, 100);
}

async function suite(label, query) {
  const { page, browser, errors } = await H.open({ theme: 'light', query, drawSwitch: true });
  await page.waitForFunction(() => typeof map !== 'undefined' && map && (map.isTerra || map.loaded()), null, { timeout: 90000, polling: 200 });
  await page.evaluate(() => { const c = document.getElementById('lp-coach'); if (c) c.remove(); });
  await settle(page, 1500);
  await H.drawing(page, false);                            // the camera is what is checked; the picture is drawn for the screenshot
  // the map opens on the whole range (owner, 18 Dec), on this engine too: the ends of the range are on screen
  const opening = await page.evaluate(() => { map.jumpTo(window.__landing.startCam()); const el = map.getContainer ? map.getContainer() : map.container, r = el.getBoundingClientRect();
    const inside = (ll) => { const p = map.project(ll); const x = p.x != null ? p.x : p[0], y = p.y != null ? p.y : p[1]; return x > 0 && x < r.width && y > 0 && y < r.height; };
    return { zoom: map.getZoom(), ends: inside([74.59, 35.24]) && inside([95.06, 29.63]) }; });
  H.check(opening.zoom < 6 && opening.ends, `${label}: opens on the whole range (zoom ${opening.zoom.toFixed(2)}, Nanga Parbat and Namcha Barwa on screen: ${opening.ends})`);
  await settle(page, 600);
  await page.evaluate(() => map.jumpTo({ center: [84, 29.5], zoom: 6, pitch: 30, bearing: 0 }));
  await settle(page, 600);

  let a = await cam(page);
  await shiftDrag(page, 160, 0);
  let b = await cam(page);
  H.check(bdiff(b.bearing, a.bearing) > 40, `${label}: Shift+drag across turns the map (bearing ${a.bearing.toFixed(1)} -> ${b.bearing.toFixed(1)})`);
  H.check(near(b.lon, a.lon, 0.05) && near(b.lat, a.lat, 0.05), `${label}: ... without panning (centre ${a.lon.toFixed(2)},${a.lat.toFixed(2)} -> ${b.lon.toFixed(2)},${b.lat.toFixed(2)})`);
  H.check(near(b.zoom, a.zoom, 0.05), `${label}: ... and without a box zoom (zoom ${a.zoom.toFixed(2)} -> ${b.zoom.toFixed(2)})`);

  a = b; await shiftDrag(page, 0, -60); b = await cam(page);
  H.check(b.pitch > a.pitch + 10, `${label}: Shift+drag up tilts toward the horizon (pitch ${a.pitch.toFixed(1)} -> ${b.pitch.toFixed(1)})`);

  await key(page, 'n'); b = await cam(page);
  H.check(Math.abs(bdiff(b.bearing, 0)) < 1, `${label}: N faces north (bearing ${b.bearing.toFixed(1)})`);
  await key(page, 'u'); b = await cam(page);
  H.check(b.pitch < 1, `${label}: U looks straight down (pitch ${b.pitch.toFixed(1)})`);

  a = b; await key(page, 'ArrowRight', 700); b = await cam(page);
  H.check(b.lon > a.lon + 0.05 && near(b.lat, a.lat, 0.05), `${label}: → moves the map east (lon ${a.lon.toFixed(2)} -> ${b.lon.toFixed(2)})`);
  a = b; await key(page, 'ArrowUp', 700); b = await cam(page);
  H.check(b.lat > a.lat + 0.03, `${label}: ↑ moves the map north (lat ${a.lat.toFixed(2)} -> ${b.lat.toFixed(2)})`);
  a = b; await key(page, 'Shift+ArrowLeft', 700); b = await cam(page);
  H.check(near(bdiff(b.bearing, a.bearing), -15, 2), `${label}: Shift+← turns 15° (bearing ${a.bearing.toFixed(1)} -> ${b.bearing.toFixed(1)})`);
  a = b; await key(page, 'Shift+ArrowUp', 700); b = await cam(page);
  H.check(near(b.pitch - a.pitch, 10, 1.5), `${label}: Shift+↑ tilts 10° (pitch ${a.pitch.toFixed(1)} -> ${b.pitch.toFixed(1)})`);
  a = b; await key(page, '+', 900); b = await cam(page);
  H.check(b.zoom > a.zoom + 0.5, `${label}: + zooms in (zoom ${a.zoom.toFixed(2)} -> ${b.zoom.toFixed(2)})`);
  a = b; await key(page, '-', 900); b = await cam(page);
  H.check(b.zoom < a.zoom - 0.5, `${label}: - zooms out (zoom ${a.zoom.toFixed(2)} -> ${b.zoom.toFixed(2)})`);

  await key(page, '0', 2400); b = await cam(page);
  const want = await page.evaluate(() => rangeCam());
  H.check(near(b.zoom, want.zoom, 0.15) && near(b.lon, want.center[0], 0.3) && Math.abs(bdiff(b.bearing, 0)) < 1, `${label}: 0 flies to the whole range (zoom ${b.zoom.toFixed(2)} ≈ ${want.zoom.toFixed(2)}, lon ${b.lon.toFixed(2)})`);

  await key(page, '?', 200);
  H.check(await page.evaluate(() => { const k = document.getElementById('lp-keys'); return !!k && !k.hidden && k.querySelectorAll('kbd').length > 10; }), `${label}: ? opens the list of keys`);
  await H.drawing(page, true); await page.evaluate(() => map.jumpTo({ zoom: map.getZoom() })); await H.shot(page, `map-keys-${label}`); await H.drawing(page, false);
  await key(page, 'Escape', 200);
  H.check(await page.evaluate(() => document.getElementById('lp-keys').hidden), `${label}: Esc closes it`);

  // typing in a field never moves the map
  a = await cam(page);
  await page.evaluate(() => { const i = document.createElement('input'); i.id = 'tmp-in'; document.body.append(i); i.focus(); });
  await key(page, 'ArrowLeft', 500); b = await cam(page);
  H.check(near(b.lon, a.lon, 0.001), `${label}: arrows in a text field leave the map alone`);
  await page.evaluate(() => document.getElementById('tmp-in').remove());
  await key(page, ']', 400);
  H.check(await page.evaluate(() => !document.getElementById('lp-card').hidden), `${label}: ] opens the next route stop`);

  H.check(errors.length === 0, `${label}: no console errors` + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
}

H.run('map-keys: Shift+drag turns and tilts, the keyboard drives the map', async (keep) => {
  let br = await suite('maplibre', ''); keep(br); await br.close();
  br = await suite('terra', '?engine=terra'); keep(br);
  return br;
});
