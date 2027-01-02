// From peak to peak (owner, 27 Dec 2026): tap a mountain, press "Fly there", and the eye crosses the real ground to its top.
// The way over is drawn from the ground already on screen (GLPano, moved by PanoCam.go), so nothing is loaded to start and there is
// no cut. The panorama of the other top is built meanwhile; if it is not ready the eye waits close to the top. There the last
// picture of the way fades into the first one of the new panorama, seen from the same spot in the same direction.
const PeakFly = (() => {
  const TURN = 900, ACC = 1.3, WAIT = 0.86, FADE = 700;   // ms, s, part of the way, ms
  const LEVEL = -0.03;                                     // where one looks at the end
  const ABOVE = 60;                                        // the way ends this far over the top (m): its nearest ground is coarse
  const PATIENCE = 1500;                                   // waiting this long (ms), the way back to the map shows
  const AWAY = 1500;                                       // nearer than this it is the place one stands on
  let trip = null, back = [];                              // back: the places one came from, the last one first

  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const seconds = (d) => clamp(3.4 + 1.5 * Math.log10(Math.max(1, d / 5000)), 3.4, 5.8);
  // where the eye is, part u of the way to a top t { az, d, hs }: up first, then on a low arc to the top and over it, so a build that takes long is waited for with a view
  function eyeAt(t, from, u) {
    const lift = clamp(t.d * 0.07, 200, 2600), end = t.hs - t.d * t.d * CURV + ABOVE, up = from.eye + (end - from.eye) * (1 - (1 - u) ** 2.4) + 4 * u * (1 - u) * lift;
    const left = Math.max(1, t.d * (1 - u)), down = clamp(Math.atan2(end - up, left), -0.3, 0.2);
    return { e: Math.sin(t.az) * t.d * u, n: Math.cos(t.az) * t.d * u, up, pitch: from.pitch + (down - from.pitch) * smooth(0, 0.25, u) + (LEVEL - down) * smooth(0.6, 1, u) };
  }
  // the ground out of sight from here has no shading yet when somebody flies off at once; just after a light / dark switch it
  // first gets the shadows of the new look, and those too are made for the ground in sight only
  const whole = () => {
    const m = GLPano.mesh, lit = () => !m.relighting && m.light === meshLight(); if (!m || !m.eye) return null;
    return waitFor(() => GLPano.mesh !== m || (lit() && (m.whole || (finishMesh(m), false))), 6000);
  };

  // t: where to, from here { az, d, hs }; def: the place, or a promise of it
  async function go(t, def, returning) {
    if (trip || !CUR || Warm.diving || intro || flying || Cam.on || $('play').classList.contains('fade')) return false;
    const here = CUR, play = $('play'), me = trip = { u: 0, ready: false, skip: false };
    let landed; const after = new Promise((r) => { landed = r; });
    closeGuess(); closeTune(); InView.close(); hideInfo(); if (scopeOn) $('scope-btn').click(); if (miniOn) $('mini-btn').click(); LastLight.end();
    if (!GLPano.ok) {                                      // without WebGL2: the older renderer, with its loading line
      const ok = await enterViewpoint(await def); trip = null; if (ok) { newGen(); viewMoved(); }
      if (ok && !returning) back.push(here.def); else if (ok) back.pop();
      return ok;
    }
    setDiving(true); beginReveal({ stage: 'fly', gl: true }); const mine = intro; play.classList.add('peakfly'); Ripple.cancel(); Sound.swell(.5);
    const gone = () => intro !== mine;                     // back to the map meanwhile
    setFov((innerWidth < 640 ? 50 : 62) * Math.PI / 180);
    const from = { eye: curEye(), pitch: clamp(view.pitch, -0.1, 0.1) };
    const build = (async () => { const d = await def; await whole(); if (gone()) throw new Error('left'); return warmViewpoint(d, { after }); })();
    build.catch(() => { me.failed = true; });
    // the build itself waits for the landing with its last step: everything before that is what "ready" means
    const ready = () => me.ready || (me.ready = !!(Warm.job && Warm.job.waiting));
    await Promise.all([turn(t.az, from.pitch), whole()]); if (gone()) return left(landed);
    const v = 1 / (seconds(t.d) - ACC), acc = v / ACC; let speed = 0, last = performance.now(), held = 0;
    await new Promise((done) => {
      const step = (now) => {
        if (gone()) return done();
        const dt = Math.min(0.05, (now - last) / 1000) * (me.skip ? 4 : 1), gate = me.failed ? 0 : ready() ? 1 : WAIT; last = now;
        if (reduced) me.u = gate === WAIT ? 0 : gate;
        else {
          const to = gate - me.u, want = Math.sign(to) * Math.min(v, Math.sqrt(2 * acc * Math.abs(to)));
          speed += clamp(want - speed, -acc * dt, acc * dt); me.u = clamp(me.u + speed * dt, 0, 1);
        }
        held = gate === WAIT && me.u > WAIT - 0.02 ? held + dt * 1000 : 0; play.classList.toggle('pf-wait', held > PATIENCE);
        const p = eyeAt(t, from, me.u); PanoCam.look(t.az, p.pitch); PanoCam.go(p.e, p.n, p.up - here.eye); viewMoved();
        if (me.failed ? me.u < 1e-3 : me.u > 1 - 2e-3) return done();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    if (gone()) return left(landed);
    if (me.failed) { PanoCam.go(0, 0, from.eye - here.eye); updateFlyUI(); over(); setInfo({ nm: 'The way there did not load', meta: 'Check the connection and try again.' }); return false; }
    const film = still(); landed();
    let S = null; try { S = await build; } catch (e) { console.warn('peak: ' + e.message); }
    if (gone() || !S) { film.remove(); if (!S && !gone()) { over(); goHome(); } return left(landed); }
    commitViewpoint(S); PanoCam.look(t.az, LEVEL); endReveal(); newGen(); viewMoved();
    if (returning) back.pop(); else back.push(here.def);
    const moved = () => view.heading !== at.az || view.pitch !== at.pitch, at = { az: view.heading, pitch: view.pitch };
    await waitFor(() => GLPano.ready && (GLPano.still || GLPano.slides || moved()), 4000);
    if (moved()) film.style.transitionDuration = '120ms';  // a finger is already turning the new view
    film.style.opacity = 0; setTimeout(() => film.remove(), FADE + 50); over(); Ripple.play(play);
    const ahead = [...CUR.peaks.filter((p) => p.visible), ...CUR.more].some((p) => Math.abs(angDiff(p.az, view.heading)) < view.hfov / 2);
    if (S.best && !ahead) animateTo(S.best.az, LEVEL, 2600);   // nothing with a name ahead: on to the best view
    return true;
  }
  function over() { trip = null; setDiving(false); PanoCam.look(view.heading, view.pitch);
    if (intro && intro.stage === 'fly') endReveal(); $('play').classList.remove('peakfly', 'pf-wait'); viewMoved(); }
  function left(landed) { landed(); trip = null; setDiving(false); $('play').classList.remove('peakfly', 'pf-wait'); return false; }
  function turn(az, pitch) {
    const far = Math.abs(angDiff(az, view.heading)), ms = reduced || far < 0.01 ? 0 : TURN * clamp(far / 0.9, 0.45, 1.5);
    animateTo(az, pitch, Math.max(1, ms)); return new Promise((r) => setTimeout(r, ms + 20));
  }
  // the picture on screen, held over the panorama while the next one takes its place
  function still() {
    const c = document.createElement('canvas'), gl = $('gl'); c.width = gl.width; c.height = gl.height; c.className = 'pf-film'; c.style.transitionDuration = FADE + 'ms';
    drawGL(); c.getContext('2d').drawImage(gl, 0, 0); $('stage').before(c); return c;
  }

  async function placeOf(name, lat, lon, h, face) {
    await Search.load().catch(() => {});                   // without the list of names the view is there all the same
    return { ...Search.viewpoint({ name, kind: 'Peak', lat, lon, h }), face, tall: h || 0, eyeAdd: 12 };          // a man on the drawn top, some 100 m wide and round, sees mostly that
  }
  // p: a peak of the open panorama, a small name included
  function to(p) {
    if (!can(p)) return Promise.resolve(false);
    const [lat, lon] = p.lat != null ? [p.lat, p.lon] : geoFrom(CUR.lat, CUR.lon, p.az, p.d);
    return go(p, placeOf(p.name, lat, lon, p.h, p.az));
  }
  const can = (p) => !!CUR && p.d > AWAY && !Cam.on;
  // the way back to the place one came from
  function home() {
    const d = back[back.length - 1]; if (!d || !CUR) return Promise.resolve(false);
    const [az, dist] = azDist(CUR.lat, CUR.lon, d.lat, d.lon), hs = map && map.isTerra && map.heightAt ? map.heightAt(d.lon, d.lat) : CUR.eye;
    return go({ az, d: dist, hs }, { ...d, face: az }, true);
  }
  function button(p) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mark txtbtn'; b.textContent = 'Fly there'; b.hidden = !can(p);
    b.title = `See the view from ${p.name}`; b.onclick = (e) => { e.stopPropagation(); to(p); };
    return b;
  }
  $('stage').addEventListener('pointerdown', () => { if (trip) trip.skip = true; });      // a touch hurries it along
  GameHooks.goHome.push(() => { back = []; });
  return { to, home, button, can, eyeAt, get from() { return back[back.length - 1] || null; }, get trip() { return trip; } };
})();
