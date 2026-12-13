// Terra M4 (dive + way back): the engine's side of the dive hand-off and the reverse path.
// 1) eye-camera hand-off: calculateCameraOptionsFromCameraLngLatAltRotation(lon,lat,alt,bearing,pitch) must place
//    the eye back at that lon/lat (so the GLPano sweep lines up with the map — brief M4 acceptance). We apply the
//    returned camera and read the eye position back; it must round-trip, and pitch/bearing must be preserved.
// 2) dawn blend: in light the close-up now blends toward the panorama's DAWN tones (PR 45), so the map matches the
//    panorama at the hand-off. Dark keeps Summit Noir.
// 3) reverse path: the way back resumes streamed detail — suppressDetail(false) clears dive mode.
const H = require('./harness');

H.run('terra M4: eye-camera hand-off round-trips, light blends to Dawn, reverse resumes detail', async (keep) => {
  const { page, browser, errors } = await H.open({ query: '?engine=terra', theme: 'light' });
  keep(browser);
  await page.waitForFunction(() => window.__terra && window.__terra.ready, { timeout: 30000 });

  // --- eye-camera hand-off round-trip ---
  const rt = await page.evaluate(() => {
    const m = window.__terra;
    const lon = 86.925, lat = 27.98, pitch = 68, bearing = 24;
    const alt = m.heightAt(lon, lat) + 1500;                 // camera 1.5 km above the summit
    const opts = m.calculateCameraOptionsFromCameraLngLatAltRotation([lon, lat], alt, bearing, pitch, 0);
    m.jumpTo(opts);                                          // apply it (instant)
    const eye = m._eyeInfo(m.s);                             // where the eye actually ended up
    return { lon, lat, pitch, bearing, elon: eye.elon, elat: eye.elat, sPitch: m.s.pitch, sBearing: m.s.bearing };
  });
  const dLon = Math.abs(rt.elon - rt.lon), dLat = Math.abs(rt.elat - rt.lat);
  H.check(dLon < 0.08 && dLat < 0.08, `the eye round-trips to the requested lon/lat (Δlon ${dLon.toFixed(3)}, Δlat ${dLat.toFixed(3)})`);
  H.check(Math.abs(rt.sPitch - rt.pitch) < 0.5 && Math.abs(rt.sBearing - rt.bearing) < 0.5, `pitch/bearing preserved through the hand-off (pitch ${rt.sPitch.toFixed(1)} vs ${rt.pitch}, bearing ${rt.sBearing.toFixed(1)} vs ${rt.bearing})`);

  // --- dawn blend in light, Summit Noir in dark ---
  const dawn = await page.evaluate(() => {
    const m = window.__terra, hex = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
    m.setDayNight(true);
    const want = hex(GL_THEMES.dawn.near);
    const near = m._pano.near;
    const close = Math.abs(near[0] - want[0]) + Math.abs(near[1] - want[1]) + Math.abs(near[2] - want[2]);
    m.setDayNight(false);
    const darkNear = m._pano.near, darkWant = hex(GL_THEMES.dark.near);
    const darkClose = Math.abs(darkNear[0] - darkWant[0]) + Math.abs(darkNear[1] - darkWant[1]) + Math.abs(darkNear[2] - darkWant[2]);
    m.setDayNight(true);
    return { close, darkClose };
  });
  H.check(dawn.close < 0.01, `light close-up blends toward the panorama DAWN near-tone (Δ ${dawn.close.toFixed(3)})`);
  H.check(dawn.darkClose < 0.01, `dark close-up keeps the Summit Noir near-tone (Δ ${dawn.darkClose.toFixed(3)})`);

  // --- reverse path: detail streaming resumes ---
  const rev = await page.evaluate(() => {
    const m = window.__terra; m.suppressDetail(true); const during = m._diveMode; m.suppressDetail(false); return { during, after: m._diveMode };
  });
  H.check(rev.during === true && rev.after === false, `the way back resumes streamed detail (suppressDetail true->false, diveMode ${rev.during}->${rev.after})`);

  H.check(await page.evaluate(() => !window.__terra.gl.isContextLost()), 'GL context healthy');
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
  return browser;
});
