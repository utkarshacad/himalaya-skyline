// Which way the phone points, from its compass and tilt sensor: for the camera (src/camera-stencil.js) and for the panorama that
// turns with the phone (src/phone-turn.js).
//   PhonePose.ask()       -> true when the page may read the sensor. iPhones ask the person, and only right inside a tap
//   PhonePose.listen(fn)  -> fn({ heading, pitch, roll }) in radians at every reading, as the back camera looks; returns what stops it
const PhonePose = (() => {
  const angD = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const rad = Math.PI / 180;
  // W3C deviceorientation: R = Rz(alpha)·Rx(beta)·Ry(gamma), the back camera looks along −z
  function pose(alpha, beta, gamma) {
    const a = alpha * rad, b = beta * rad, g = gamma * rad;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
    const e = -(ca * sg + sa * sb * cg), n = -(sa * sg - ca * sb * cg), u = -cb * cg;
    // the screen's right edge in the world, for the roll (screen rotation turns it within the device plane)
    const th = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * rad;
    const c1 = [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg], c2 = [-sa * cb, ca * cb, sb];
    const rz = Math.cos(th) * c1[2] - Math.sin(th) * c2[2];
    return { heading: wrap(Math.atan2(e, n)), pitch: Math.asin(clamp(u, -1, 1)), roll: -Math.asin(clamp(rz, -1, 1)) };
  }
  async function ask() {
    if (!window.DeviceOrientationEvent) return false;
    if (typeof DeviceOrientationEvent.requestPermission !== 'function') return true;
    try { return await DeviceOrientationEvent.requestPermission() === 'granted'; } catch (e) { return false; }
  }
  function listen(fn) {
    let off = null, sure = false, gotAbs = false;
    const read = (e) => {
      if (e.alpha == null) return;
      let alpha = e.alpha;
      // iOS: alpha starts at an arbitrary zero; webkitCompassHeading is the true compass, so learn the offset. That compass speaks of
      // the phone's top edge, which is where the camera looks only when the phone is held upright: sideways it is a quarter turn off.
      // With the top edge near the vertical (upright, or past it) it says little: the camera's way is a first guess until a better reading
      if (e.webkitCompassHeading != null && !e.absolute) {
        const low = Math.abs(e.beta) < 80, now = angD(e.webkitCompassHeading * rad, low ? -alpha * rad : pose(alpha, e.beta, e.gamma).heading);
        if (off == null || (low && !sure)) { off = now; sure = low; } else if ((low || !sure) && Math.abs(angD(now, off)) < Math.PI / 2) off += angD(now, off) * 0.05;
        alpha -= off / rad;
      }
      fn(pose(alpha, e.beta, e.gamma));
    };
    // Android sends both events; the absolute one wins once it has arrived
    const onAbs = (e) => { if (e.alpha != null) gotAbs = true; read(e); }, onAny = (e) => { if (!gotAbs) read(e); };
    addEventListener('deviceorientationabsolute', onAbs); addEventListener('deviceorientation', onAny);
    return () => { removeEventListener('deviceorientationabsolute', onAbs); removeEventListener('deviceorientation', onAny); };
  }
  return { pose, ask, listen };
})();
