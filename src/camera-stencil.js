// =====================================================================================
//  Camera stencil: the live camera behind the copper outline, turned by the compass and tilt sensor.
//  The outline is drawn from the GPS spot when it is inside the Himalaya (otherwise from the current viewpoint).
//  Drag lines the outline up with the real ridge (a heading and pitch correction), pinch fixes the lens width,
//  Lock keeps the correction. Everything is drawn on the GPU (GLPano's compose pass samples the camera texture).
// =====================================================================================
const Cam = (() => {
  const C = { on: false };
  const video = $('cam-video'), CAL_KEY = 'himalaya-skyline-cam';
  let stream = null, sensor = null, iosOff = null, locked = false, drag = null, pinch = null, prevStyle = null, prevFov = 0, prevHeading = 0, prevPitch = 0;
  const pts = new Map();
  // the correction the person dialled in (heading, pitch, lens long-side field of view) is kept per device
  let cal = { dh: 0, dp: 0, fov: 67 * Math.PI / 180 };
  try { Object.assign(cal, JSON.parse(localStorage.getItem(CAL_KEY) || '{}')); } catch (e) {}
  const saveCal = () => { try { localStorage.setItem(CAL_KEY, JSON.stringify(cal)); } catch (e) {} };
  const msg = (t) => { $('cam-msg').textContent = t || ''; };
  const deg = (r) => r * 180 / Math.PI;
  const angD = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

  // direction the back camera points (W3C deviceorientation: R = Rz(alpha)·Rx(beta)·Ry(gamma), camera looks along −z)
  function pose(alpha, beta, gamma) {
    const a = alpha * Math.PI / 180, b = beta * Math.PI / 180, g = gamma * Math.PI / 180;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
    const e = -(ca * sg + sa * sb * cg), n = -(sa * sg - ca * sb * cg), u = -cb * cg;
    // the screen's right edge in the world, for the roll (screen rotation turns it within the device plane)
    const th = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * Math.PI / 180;
    const c1 = [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg], c2 = [-sa * cb, ca * cb, sb];
    const rz = Math.cos(th) * c1[2] - Math.sin(th) * c2[2];
    return { heading: wrap(Math.atan2(e, n)), pitch: Math.asin(Math.max(-1, Math.min(1, u))), roll: -Math.asin(Math.max(-1, Math.min(1, rz))) };
  }
  function onOrient(e) {
    if (e.alpha == null) return;
    let alpha = e.alpha;
    // iOS: alpha starts at an arbitrary zero; webkitCompassHeading is the true compass, so learn the offset
    if (e.webkitCompassHeading != null && !e.absolute) {
      const raw = pose(alpha, e.beta, e.gamma).heading, off = angD(e.webkitCompassHeading * Math.PI / 180, raw);
      iosOff = iosOff == null ? off : iosOff + angD(off, iosOff) * 0.05;
      alpha = alpha - deg(iosOff);
    }
    const p = pose(alpha, e.beta, e.gamma);
    if (!sensor) sensor = { ...p };
    else {                                               // light smoothing: steady lines without lag
      sensor.heading = wrap(sensor.heading + angD(p.heading, sensor.heading) * 0.3);
      sensor.pitch += (p.pitch - sensor.pitch) * 0.3; sensor.roll += (p.roll - sensor.roll) * 0.3;
    }
  }
  // the view's width follows the lens so the camera image fills the screen
  function fit() {
    const vw = video.videoWidth, vh = video.videoHeight; if (!vw || !vh) return null;
    const focal = (Math.max(vw, vh) / 2) / Math.tan(cal.fov / 2), { W, H } = cssSize();
    const h = Math.min(2 * Math.atan(vw / 2 / focal), 2 * Math.atan(vh / 2 / focal) * W / H);
    PanoCam.lens(h);
    return focal;
  }
  // every animation frame: a pose change moves the view (a full redraw); a new camera frame alone only re-composes
  let vidNew = true;
  const onVid = () => { vidNew = true; if (C.on) video.requestVideoFrameCallback(onVid); };
  C.frame = () => {
    const focal = fit(); if (!focal) return;
    const base = sensor || { heading: prevHeading, pitch: 0, roll: 0 };
    const h = wrap(base.heading + cal.dh), pt = clampPitch(base.pitch + cal.dp), EPS = 4e-4;   // ~0.02°: sensor noise
    const roll = sensor ? sensor.roll : 0, cam = GLPano.cam;
    const moved = !cam || Math.abs(angD(h, view.heading)) > EPS || Math.abs(pt - view.pitch) > EPS || Math.abs(roll - cam.roll) > EPS || cam.focal !== focal;
    GLPano.setCam({ video, focal, roll: moved || !cam ? roll : cam.roll });
    if (moved) { PanoCam.look(h, pt); viewMoved(); }
    else if (vidNew && !needDraw) drawGL();
    vidNew = !video.requestVideoFrameCallback;          // without the callback, assume every frame is new
  };
  const inHimalaya = (la, lo) => la > 26 && la < 37.5 && lo > 72 && lo < 97.5;
  function hereDef(lat, lon) {
    const seen = new Set(), peaks = [];
    for (const v of VIEWPOINTS) for (const pk of v.peaks) {
      if (seen.has(pk[0])) continue; seen.add(pk[0]);
      if (azDist(lat, lon, pk[1], pk[2])[1] < 230000) peaks.push(pk);
    }
    peaks.sort((a, b) => b[3] - a[3]);
    return { id: `here-${lat.toFixed(3)}-${lon.toFixed(3)}`, here: true, name: 'Where you stand', short: 'Here', lat, lon, snap: 40, eyeAdd: 1.7,
      rivers: [], peaks, main: peaks[0] && peaks[0][0] };
  }
  function locate() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude: la, longitude: lo, accuracy } = pos.coords;
      if (!C.on) return;
      if (!inHimalaya(la, lo)) { msg(`You're outside the Himalaya, so this is the view from ${CUR.def.short || CUR.def.name}. Drag to explore.`); return; }
      if (CUR && azDist(CUR.lat, CUR.lon, la, lo)[1] < Math.max(800, accuracy)) return;
      msg('Drawing the mountains from where you stand…');
      const ok = await enterViewpoint(hereDef(la, lo));
      if (!C.on) return;
      msg(ok ? 'Point at the mountains, then drag the outline onto the real ridge.' : 'The terrain didn\'t load here. Showing the last viewpoint.');
      setTimeout(() => C.on && $('cam-msg').textContent.startsWith('Point') && msg(''), 6000);
    }, () => { if (C.on) msg('No location, so this is the view from ' + (CUR.def.short || CUR.def.name) + '.'); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  }
  C.start = async () => {
    if (C.on || !CUR || !GLPano.ok) { if (!GLPano.ok) alertCard('This phone can\'t run the camera stencil (it needs WebGL 2).'); return; }
    // iOS asks for motion access only from inside the tap, before anything else is awaited
    let motion = 'granted';
    try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') motion = await DeviceOrientationEvent.requestPermission(); } catch (e) { motion = 'denied'; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) { alertCard('The camera is blocked. Allow camera access for this page in your browser settings, then try again.'); return; }
    video.srcObject = stream; try { await video.play(); } catch (e) {}
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onVid);
    C.on = true; sensor = null; iosOff = null; locked = false; paintLock();
    prevStyle = GLPano.style; prevFov = view.hfov; prevHeading = view.heading; prevPitch = view.pitch;
    GLPano.setStyle('outline');
    closeTune(); hideInfo(); if (scopeOn) $('scope-btn').click();
    setEyeOffset(0);
    $('play').classList.add('cam'); $('play').classList.remove('nostencil');
    if (motion === 'granted') { addEventListener('deviceorientationabsolute', onAbs); addEventListener('deviceorientation', onOrientMaybe); }
    msg(motion === 'granted' ? 'Point at the mountains, then drag the outline onto the real ridge.' : 'No compass access: drag to turn the outline by hand.');
    locate();
  };
  // Android sends both events; the absolute one wins once it has arrived
  let gotAbs = false;
  function onAbs(e) { if (e.alpha != null) gotAbs = true; onOrient(e); }
  function onOrientMaybe(e) { if (!gotAbs) onOrient(e); }
  C.stop = () => {
    if (!C.on) return;
    C.on = false;
    removeEventListener('deviceorientationabsolute', onAbs); gotAbs = false; removeEventListener('deviceorientation', onOrientMaybe);
    if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null;
    GLPano.setCam(null); GLPano.setStyle(prevStyle || PREFS.style);
    $('play').classList.remove('cam', 'nostencil'); msg(''); GLPano.setArt({ edges: true }); $('cam-stencil').classList.remove('on');
    PanoCam.lens(prevFov || view.hfov); PanoCam.look(view.heading, clampPitch(view.pitch));
    viewMoved();
  };
  function paintLock() {
    $('cam-lock').classList.toggle('on', locked);
    $('cam-lock-shackle').setAttribute('d', locked ? 'M8 11V8a4 4 0 0 1 8 0v3' : 'M8 11V8a4 4 0 0 1 7.6-1.7');
    $('cam-lock').setAttribute('aria-label', locked ? 'Unlock the alignment' : 'Lock the alignment');
  }
  // drag: one finger moves the outline (heading and pitch correction); two fingers pinch the lens width
  C.down = (e) => {
    stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (locked) return;
    if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, dh: cal.dh, dp: cal.dp };
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: cal.fov }; drag = null; }
  };
  C.move = (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (locked) return;
    const ppr = cssSize().W / view.hfov;
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; C.setFov(pinch.fov * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y))); return; }
    if (!drag) return;
    // the outline follows the finger: dragging right turns the view left
    cal.dh = drag.dh - (e.clientX - drag.x) / ppr; cal.dp = drag.dp + (e.clientY - drag.y) / ppr;
  };
  C.up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { drag = null; saveCal(); } };
  C.zoom = (k) => { if (!locked) { C.setFov(cal.fov / k); saveCal(); } };
  C.setFov = (f) => { cal.fov = Math.max(30 * Math.PI / 180, Math.min(110 * Math.PI / 180, f)); };
  C.cal = () => ({ ...cal }); C.setCal = (o) => { Object.assign(cal, o); };
  C.setSensor = (o) => { sensor = o; };                 // tests

  // the picture: the GL frame (camera + lines) plus the peak names, burned into one image
  async function shoot() {
    drawGL();
    const glc = $('gl'), out = document.createElement('canvas'); out.width = glc.width; out.height = glc.height;
    const x = out.getContext('2d'); x.drawImage(glc, 0, 0);
    const k = glc.width / cssSize().W;
    if (!$('play').classList.contains('nostencil')) {
      x.save(); x.scale(k, k);
      for (const el of document.querySelectorAll('#labels .pk')) {
        if (el.hidden) continue;
        const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(el.style.transform); if (!m) continue;
        const px = +m[1], py = +m[2], stemH = parseFloat(el.querySelector('.stem').style.height) || 0;
        x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(px, py, 1, stemH);
        const name = el.querySelector('.txt').childNodes[0] ? el.querySelector('.txt').childNodes[0].textContent : '';
        const small = el.querySelector('.txt small'); const elev = small ? small.textContent : '';
        x.save(); x.translate(px - 3, py); x.rotate(-52 * Math.PI / 180);
        x.font = '13px -apple-system, "Segoe UI", Roboto, sans-serif'; const w1 = x.measureText(name).width;
        x.font = '10.5px -apple-system, "Segoe UI", Roboto, sans-serif'; const w2 = elev ? x.measureText(elev).width + 5 : 0;
        x.fillStyle = 'rgba(20,21,24,.72)'; x.beginPath(); (x.roundRect ? x.roundRect(0, -10.5, w1 + w2 + 13, 21, 6) : x.rect(0, -10.5, w1 + w2 + 13, 21)); x.fill();
        x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.font = '13px -apple-system, "Segoe UI", Roboto, sans-serif'; x.fillText(name, 6, 0.5);
        if (elev) { x.globalAlpha = .8; x.font = '10.5px -apple-system, "Segoe UI", Roboto, sans-serif'; x.fillText(elev, 6 + w1 + 5, 1); x.globalAlpha = 1; }
        x.restore();
      }
      x.restore();
    }
    // a small credit line, bottom left
    const when = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    x.font = `${12 * k}px -apple-system, "Segoe UI", Roboto, sans-serif`; x.fillStyle = 'rgba(255,255,255,.8)'; x.textBaseline = 'alphabetic';
    x.fillText(`Himalaya Skyline · ${CUR.def.name} · ${when}`, 14 * k, out.height - 14 * k);
    const blob = await new Promise((res) => out.toBlob(res, 'image/jpeg', 0.92));
    const file = new File([blob], `himalaya-skyline-${Date.now()}.jpg`, { type: 'image/jpeg' });
    $('play').classList.add('flash'); setTimeout(() => $('play').classList.remove('flash'), 180);
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Himalaya Skyline' }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  C.shoot = shoot;
  $('cam-btn').onclick = (e) => { e.stopPropagation(); C.start(); };
  $('cam-exit').onclick = () => C.stop();
  $('cam-lock').onclick = () => { locked = !locked; paintLock(); saveCal(); msg(locked ? 'Alignment locked.' : 'Drag the outline onto the real ridge; pinch to fix its size.'); };
  $('cam-stencil').onclick = () => { const off = $('play').classList.toggle('nostencil'); GLPano.setArt({ edges: !off }); $('cam-stencil').classList.toggle('on', off); };
  $('cam-shot').onclick = () => shoot();
  return C;
})();
function alertCard(t) { const m = $('cam-msg'); $('play').classList.add('cam-alert'); m.style.display = 'block'; m.textContent = t; setTimeout(() => { m.style.display = ''; m.textContent = ''; $('play').classList.remove('cam-alert'); }, 5000); }
