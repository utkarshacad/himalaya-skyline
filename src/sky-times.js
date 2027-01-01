// When the sun and the moon stand clear of the mountains here, on any day: a tap on the place's name opens the card.
// The positions come from MeeusJs (MIT, (c) 2016 Fabio Soldati, www.peakfinder.org; src/vendor/meeus.min.js, 23 KB), loaded with
// the first tap. The ridge is the one the panorama draws, asked of the terrain worker. Nothing runs before the tap.
// Times are the place's own ("Where you stand", from the camera, takes the phone's). Clouds, and trees and houses in the way, are not known.
const SkyTimes = (() => {
  const DAY = 86400e3, STEP = 120e3, AZ_N = 720, DISC = 0.267 * Math.PI / 180;   // DISC: half the width of the sun, and of the moon
  let ridge = null, ridgeOf = null;

  const lib = () => lib.p || (lib.p = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'src/vendor/meeus.min.js'; s.onload = () => ok(window.A);
    s.onerror = () => { lib.p = null; s.remove(); no(new Error('meeus.min.js did not load')); }; document.head.append(s);
  }));
  // Nepal keeps its own time, a quarter of an hour ahead of India
  const zoneOf = (def) => (def.zone ? def.zone : def.here ? [undefined, -new Date().getTimezoneOffset() / 60] : /Nepal/.test(def.state || '') ? ['Asia/Kathmandu', 5.75] : ['Asia/Kolkata', 5.5]);
  const clock = (t, zone) => new Date(t).toLocaleTimeString('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' });
  const today = (hours) => new Date(Date.now() + hours * 3600e3).toISOString().slice(0, 10);

  // where a body stands at a moment, seen from here -> { az from north, alt }, radians, with the air's bending
  function place(A, body, t, at) {
    const p = A[body].topocentricPosition(new A.JulianDay(new Date(t)), at, true).hz;
    return { az: wrap(p.az + Math.PI), alt: p.alt };
  }
  // the stretches between t0 and t1 with the upper edge above the ridge -> [[from, to], ...]
  function clear(A, body, t0, t1, at, land) {
    const over = (t) => { const p = place(A, body, t, at); return p.alt + DISC > land[Math.round(p.az / TAU * AZ_N) % AZ_N]; }, out = [];
    let from = over(t0) ? t0 : null;
    for (let t = t0 + STEP; t <= t1; t += STEP) {
      const up = over(t);
      if (up && from === null) from = t; else if (!up && from !== null) { out.push([from, t]); from = null; }
    }
    if (from !== null) out.push([from, t1]);
    return out.filter(([a, b]) => b - a > 5 * 60e3);        // not a flash between two rocks
  }
  // the moon at a moment -> how much of it is lit (0..1), and whether it is growing
  function moonLit(A, t, at) {
    const k = (u) => {
      const jd = new A.JulianDay(new Date(u));
      return A.MoonIllum.illuminated(A.MoonIllum.phaseAngleEq2(A.Moon.topocentricPosition(jd, at, true).eq, A.Solar.apparentTopocentric(jd, at)));
    };
    const lit = k(t); return { lit, growing: k(t + 6 * 3600e3) > lit };
  }
  const moonName = ({ lit, growing }) => (lit > 0.985 ? 'Full moon' : lit < 0.015 ? 'New moon' : `${growing ? 'Growing' : 'Shrinking'} moon, ${Math.round(lit * 100)}% lit`);

  // everything the card says about one day ("2026-12-27") at a place
  function times(A, date, def, lat, lon, height, land) {
    const [zone, hours] = zoneOf(def), t0 = Date.parse(date + 'T00:00:00Z') - hours * 3600e3, at = A.EclCoord.fromWgs84(lat, lon, height);
    return { zone, sun: clear(A, 'Solar', t0, t0 + DAY, at, land),
      moon: clear(A, 'Moon', t0 + DAY / 2, t0 + DAY * 1.5, at, land),
      night: [t0 + DAY / 2, t0 + DAY * 1.5], phase: moonLit(A, t0 + DAY, at) };
  }
  function words({ zone, sun, moon, night, phase }) {
    const c = (t) => clock(t, zone), lit = sun.reduce((n, [a, b]) => n + b - a, 0) / 3600e3;
    const s = sun.length ? `Sun ${sun.map(([a, b]) => `${c(a)} to ${c(b)}`).join(', ')}` : 'No sun over the ridge';
    const part = ([a, b]) => (a <= night[0] ? `until ${c(b)}` : b >= night[1] ? `from ${c(a)}` : `${c(a)} to ${c(b)}`);
    const m = moon.length ? `over the ridge ${moon.map(part).join(', then ')}` : 'behind the mountains all night';
    return { meta: s, txt: `${sun.length ? `${lit.toFixed(1)} hours of sun, if the sky is clear. ` : ''}${moonName(phase)}, ${m}.` };
  }

  // the card stays one card while the day changes, so the date can be typed; an answer that comes after it was closed is dropped
  function open(date) {
    const c = CUR; if (!c || flying) return;
    const mine = document.createElement('input'); mine.type = 'date'; mine.className = 'day'; mine.setAttribute('aria-label', 'Day');
    mine.value = date || today(zoneOf(c.def)[1]);
    mine.onchange = () => { if (mine.value) tell(c, mine); };
    setInfo({ nm: c.def.name, sub: `${fmt(c.def.tall || c.eye)} m`, meta: 'Following the sun…', acts: [mine] }, true);
    return tell(c, mine);
  }
  async function tell(c, mine) {
    const date = mine.value, crew = workers[0];
    const say = (meta, txt) => {
      if (CUR !== c || !mine.isConnected || mine.value !== date || info.classList.contains('off')) return;
      $('info-meta').textContent = meta; $('info-txt').textContent = txt;
    };
    try {
      const [A, land] = await Promise.all([lib(), ridgeOf === c ? ridge : ask(crew, { cmd: 'calm', n: AZ_N, eye: c.eye, maxD: 150000 }).then((m) => m.h)]);
      if (workers[0] === crew && CUR === c) { ridge = land; ridgeOf = c; }      // not the ridge of the next place
      const w = words(times(A, date, c.def, c.lat, c.lon, c.ground, land)); say(w.meta, w.txt);
    } catch (e) { say('The sun times did not load', 'Tap the place again to retry.'); }
  }
  $('vpbar').onclick = (e) => { open(); if (!e.detail) $('info').querySelector('.day')?.focus(); };       // opened with the keyboard: go on in the card
  return { open, times, words, lib };
})();
