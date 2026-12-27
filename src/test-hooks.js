// What the tests may read and call (window.__game). Loaded after the files it reads from; visitors get none of it.
const GameTest = { VIEWPOINTS, exploded: () => (typeof Exploded === 'undefined' ? { open: false } : Exploded.state()), motion: () => Motion.state(), springStep: Motion.step, ripple: () => Ripple.state(), get CUR() { return CUR; }, view, selectVp, enterViewpoint, showPlay, onViewChanged, goHome, animateTo,
  diveStats: () => window.__diveStats && window.__diveStats.last, warmState: () => (Warm.job ? { id: Warm.job.def.id, ready: !!Warm.job.S, ms: Warm.job.tReady ? Math.round(Warm.job.tReady - Warm.job.t0) : null } : null),
  ready: () => !!(CUR && (GLPano.ok ? GLPano.ready : (G && visibleReady(G)))),
  glActive: () => GLPano.ok && !!GLPano.mesh,
  glSetEdges: (on) => { GLPano.setArt({ edges: !!on }); },
  setArt: (o) => { GLPano.setArt(o); requestDraw(); },
  project,
  // terrain cells of the depth grid: css x, y, distance, height and azimuth
  gridInfo: () => { const g = GLPano.readDepthGrid(4), v = g.view, out = [];
    for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const d = g.data[j * g.w + i]; if (d === Infinity) continue;
      const x = (i + 0.5) / g.sx / g.s, y = (j + 0.5) / g.sy / g.s, alt = v.pitch + (v.H / 2 - y) / v.ppr;
      out.push({ x, y, d, h: v.eye + d * Math.tan(alt) + d * d * CURV, az: wrap(v.heading + (x - v.W / 2) / v.ppr) }); }
    return out; },
  // how much each polar point [az, d] faces the sun (the shader's hillshade term), from worker heights
  sunFacing: async (pts) => { const e = 300, q = [];
    for (const [az, d] of pts) { const x = d * Math.sin(az), y = d * Math.cos(az); for (const [dx, dy] of [[e, 0], [-e, 0], [0, e], [0, -e]]) q.push([Math.atan2(x + dx, y + dy), Math.hypot(x + dx, y + dy)]); }
    const h = (await ask(workers[0], { cmd: 'elev', pts: q })).h;
    return pts.map((_, k) => { const gx = (h[k * 4] - h[k * 4 + 1]) / (2 * e), gy = (h[k * 4 + 2] - h[k * 4 + 3]) / (2 * e); return (gx * 0.5417 - gy * 0.5417 + 0.6428) / Math.sqrt(gx * gx + gy * gy + 1) - 0.6428; }); },
  glOn: () => GLPano.ok,
  // not with ?pano=1: a frame that only draws tiles leaves the canvas as it is, and then there is nothing to read back
  glAlphaMin: () => { drawGL(); for (let i = 0; i < 90 && GLPano.slides && !GLPano.slide.settled; i++) drawGL(); const gl = GLPano.gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); let m = 255; for (let i = 3; i < b.length; i += 4) if (b[i] < m) m = b[i]; return m; },
  get guessTarget() { return guessTarget; },
  get eyeOff() { return eyeOff; }, get eyeTarget() { return eyeTarget; }, flyTravel, setEyeOffset,
  depthAtCentre: () => depthAtAng(G, view.heading, view.pitch),
  // css pixels whose grid distance lies in [lo, hi] / distances at css pixels, from the depth grid
  depthPixels: (lo, hi) => { const g = GLPano.readDepthGrid(4), out = []; for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const d = g.data[j * g.w + i]; if (d >= lo && d <= hi) out.push([(i + 0.5) / g.sx / g.s, (j + 0.5) / g.sy / g.s]); } return out; },
  depthAt: (pts) => { const g = GLPano.readDepthGrid(4); return pts.map(([x, y]) => g.data[Math.min(g.h - 1, Math.floor(y * g.s * g.sy)) * g.w + Math.min(g.w - 1, Math.floor(x * g.s * g.sx))]); },
  skyRGB: (y) => { const T = glTheme(PREFS.theme), { W, H } = cssSize(), alt = view.pitch + (H / 2 - y) / (W / view.hfov);
    const sm = Math.max(0, Math.min(1, (alt + 0.02) / 0.28)), t = Math.pow(sm * sm * (3 - 2 * sm), 0.8), a = hexRGB(T.skyHor), b = hexRGB(T.skyTop);
    return a.map((v, i) => v + (b[i] - v) * t); },
  glBufferSize: () => ({ w: $('gl').width, h: $('gl').height }),
  glBufferPixels: () => $('gl').width * $('gl').height,
  glStill: () => GLPano.still, panoMoveStep: (st, ms) => GLPano.moveStep(st, ms), glMoveState: () => GLPano.moveState(),
  PANO: { STILL_PX: GLPano.STILL_PX, MOVE_PX: GLPano.MOVE_PX, MOVE_DPR: GLPano.MOVE_DPR, LEVELS: GLPano.LEVELS },
  glSkylineRows: (xs) => {
    const D = GLPano.readDepth(); if (!D) return xs.map(() => null);
    return xs.map((x) => { const c = Math.min(D.w - 1, Math.round(x * D.s)); for (let y = 0; y < D.h; y++) if (D.data[y * D.w + c] !== Infinity) return y / D.s; return null; });
  },
  cpuSkylineRows: async (xs) => {
    const { W, H } = cssSize(), p = W / view.hfov;
    const azs = xs.map(x => wrap(view.heading + (x - W / 2) / p));
    const alts = (await ask(workers[0], { cmd: 'skyline', azs, eye: curEye(), maxD: PREFS.vis * 1000 })).h;
    return alts.map(a => (a === -Infinity ? null : H / 2 - (a - view.pitch) * p));
  },
  stats: () => ({ ...stats }),
  GLPano,
  setFov,
  askBrokenWorker: () => { const w = wireWorker(new Worker(URL.createObjectURL(new Blob(['onmessage = () => { throw new Error("boom"); };'], { type: 'text/javascript' }))));
    return ask(w, { cmd: 'x' }, [], 30000).then(() => 'answered', (e) => (/failed/.test(e.message) ? 'rejected' : e.message)).finally(() => w.terminate()); },
  askSilentWorker: (ms) => { const w = wireWorker(new Worker(URL.createObjectURL(new Blob(['onmessage = () => {};'], { type: 'text/javascript' }))));
    return ask(w, { cmd: 'x' }, [], ms).then(() => 'answered', (e) => (/timed out/.test(e.message) ? 'timeout' : e.message)).finally(() => w.terminate()); },
  tickAsleep: () => !tickOn,   // the panorama's frame loop sleeps on the home map
  buildMeshForTest: () => buildMesh({ cols: MESH_COLS }),
  elevAtPolarForTest: (pts) => ask(workers[0], { cmd: 'elev', pts }).then(m => m.h) };
if (TEST_HOOKS) window.__game = GameTest;
