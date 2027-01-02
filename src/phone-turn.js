// The panorama turns with the phone (owner, 27 Dec 2026): a tap on the compass, and it looks where the phone points, without the
// camera. A second tap ends it and faces north, as the compass always did. Moving the view by hand, or anything else that moves it,
// ends it too. Only on touch screens; with a mouse the compass faces north as before.
const PhoneTurn = (() => {
  const REST = 4e-4, WAKE = 1.5e-3, EASE = 90, QUIET = 2000;   // rad: the sensor's noise is let go; ms: how softly it follows; ms without a reading: no compass
  const btn = $('rose'), able = () => 'DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches;
  let stop = null, to = null, mine = null, moving = false, clock = 0;
  // a word beside the compass, gone by itself
  const note = document.createElement('span'); note.id = 'turn-say'; note.className = 'pill'; note.setAttribute('role', 'status'); document.querySelector('.tr-row').after(note); let hush = 0;
  const say = (t) => { note.textContent = t; note.classList.add('on'); clearTimeout(hush); hush = setTimeout(() => note.classList.remove('on'), 4500); };

  function paint() {
    btn.classList.toggle('follows', !!stop); btn.setAttribute('aria-pressed', !!stop);
    btn.title = !able() ? 'Face true north' : stop ? 'Stop turning with the phone' : 'Turn with the phone'; btn.setAttribute('aria-label', btn.title);
  }
  function end() { if (!stop) return; stop(); stop = to = mine = null; moving = false; clearTimeout(clock); paint(); }
  async function start() {
    const may = await PhonePose.ask(); if (stop || !CUR) return;
    if (!may) { say('Allow motion for this page, then tap again'); return; }
    stopGlide(); stop = PhonePose.listen((p) => { to = p; }); paint();
    clock = setTimeout(() => { if (!to) { end(); say('No compass found in this device'); } }, QUIET);
    if (!PREFS.turned) { setPrefs({ turned: 1 }); say('Turning with your phone. Drag to end'); }
  }
  // once per drawn frame: glide to where the phone points
  function frame(dt) {
    if (!stop) return;
    if (Cam.on || (mine && (mine.h !== view.heading || mine.p !== view.pitch))) { end(); return; }       // somebody else moved the view
    if (!to || flying || intro) return;
    const dh = angDiff(to.heading, view.heading), dp = clampPitch(to.pitch) - view.pitch, off = Math.hypot(dh, dp);
    moving = off > (moving ? REST : WAKE); if (!moving) return;
    const k = reduced ? 1 : 1 - Math.exp(-dt / EASE);
    PanoCam.look(wrap(view.heading + dh * k), view.pitch + dp * k); mine = { h: view.heading, p: view.pitch }; viewMoved();
  }
  btn.onclick = () => {
    if (!CUR || flying || intro) return;
    if (able() && !stop) { start(); return; }
    end(); animateTo(0, view.pitch, 1300);
  };
  GameHooks.goHome.push(end); paint();
  return { frame, end, get on() { return !!stop; } };
})();
