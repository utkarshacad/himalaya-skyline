// ?pano=2, "draw once, then slide": the stored tiles must give the picture a straight draw gives, and a turn must not draw the
// ground again. The mesh holds only the triangles in sight, so near ground below the first ring is checked too (Kala Patthar
// looking north: a first version left it out and the sky showed through).
const H = require('./harness');

H.run('pano-slide: stored picture, triangles in sight, no wait at a stop', async (keep) => {
  const { page, browser, errors } = await H.open({ theme: 'light', noMap: true, dpr: 2, viewport: { width: 300, height: 520 }, query: '?pano=2' });
  keep(browser);
  const pure = await page.evaluate(() => {
    const { cover, runs, TW, TH } = PanoSlide, held = new Set(['1,0', '1,1', '2,0']), has = (x, y) => held.has(x + ',' + y);
    return { c: cover(-1, TH, TW + 1, 1), r: runs({ x0: 0, x1: 3, y0: 0, y1: 1 }, has) };
  });
  H.check(pure.c.x0 === -1 && pure.c.x1 === 0 && pure.c.y0 === 1 && pure.c.y1 === 1, 'a view one pixel left of zero touches tiles -1 and 0');
  H.check(pure.r.length === 3 && pure.r[0].x0 === 0 && pure.r[1].x0 === 3 && pure.r[2].x0 === 2 && pure.r[2].y0 === 1, 'missing tiles: whole columns 0 and 3, then the one gap');

  const lens = await page.evaluate(() => { const f = PanoSlide.aimZoom; return { near: f(1000, 1000, 0, 1), further: f(1100, 1000, 0, 1), keep: f(1150, 1000, 1320, 1), behind: f(1400, 1000, 1320, 1), out: f(900, 1000, 0, -1), quick: f(1000, 1000, 0, 1, 1.4) }; });
  H.check(lens.near === 0 && Math.abs(lens.further - 1320) < 1 && lens.keep === 1320 && lens.behind === 1320 && lens.out < 900 && Math.abs(lens.quick - 1400) < 1, `zooming: the next tiles are drawn for where the zoom is heading (${JSON.stringify(lens)})`);

  // before anyone dives in, every program has drawn once, that of the tiles too: iOS finishes a program at its first draw
  const ready = await page.evaluate(() => new Promise((done) => {
    const gl = GLPano.gl, d = gl.drawArraysInstanced; let n = 0; gl.drawArraysInstanced = function (...a) { n++; return d.apply(this, a); };
    const end = () => { delete gl.drawArraysInstanced; done({ n, err: gl.getError() }); }, t0 = performance.now();
    GLPano.prepare(() => true); const wait = () => (n || performance.now() - t0 > 40000 ? setTimeout(end, 50) : setTimeout(wait, 100)); wait();
  }));
  H.check(ready.n === 1 && !ready.err, `the program that shows the tiles has drawn once before the first dive (${ready.n}, GL error ${ready.err})`);

  // the store alone, with a stand-in for WebGL: quick zooms on several screens, each followed by a rest
  const zooms = await page.evaluate(() => {
    const fake = () => new Proxy({}, { get: (_, k) => (k === 'checkFramebufferStatus' ? () => 'FRAMEBUFFER_COMPLETE' : /^[A-Z_0-9]+$/.test(k) ? k : k === 'getProgramParameter' ? () => true : () => ({})) });
    const out = { all: 0, stuck: 0, stretch: 0, direct: 0 };
    for (const [W, H, dpr] of [[393, 700, 3], [430, 800, 3], [852, 393, 3], [1440, 900, 2]]) for (const by of [1 / 4, 1 / 1.8, 1 / 1.5, 1.5, 2, 4]) for (const n of [12, 20, 60]) {
      const S = PanoSlide.create(fake(), { scene() {}, finish() {} }); let hfov = 0.9, drawn = false;
      const step = (still) => { const g = S.frame({ heading: 1, pitch: 0.05, hfov, W, H, dpr }, { bw: W * dpr, bh: H * dpr, s: dpr, ppr: W / hfov }, ['a'], still, drawn); drawn = g === 'shown' || (still && g !== 'not yet') || (drawn && still); return g; };
      for (let i = 0; i < 60; i++) { step(true); S.ahead(); }
      for (let i = 1; i <= n; i++) { hfov = 0.9 * Math.pow(1 / by, i / n); drawn = false; const g = step(false); if (n === 60 && W < 1000 && g === 'direct') out.direct++; if (n === 60 && W < 500 && g === 'shown') out.stretch = Math.max(out.stretch, S.scale()); }
      let rest = 0; while (rest < 120 && !(step(true) === 'shown' && S.settled)) rest++;
      out.all++; if (rest === 120) out.stuck++;
    }
    return out;
  });
  H.check(zooms.stuck === 0, `${zooms.all} quick zooms on four screens: ${zooms.stuck} never became sharp again`);
  H.check(zooms.direct === 0, `zooming for a second, phone upright and sideways: ${zooms.direct} frames without the stored tiles`);
  H.check(zooms.stretch > 1 && zooms.stretch < 1.35, `4 times nearer in a second on a phone: stretched ${zooms.stretch.toFixed(2)} times at most`);

  await H.enter(page, 'kalapatthar');
  await H.panoDrawn(page);
  await page.waitForFunction(() => GLPano.last() && GLPano.last().slid, null, { timeout: 90000, polling: 100 });
  const looks = await page.evaluate(async () => {
    const gl = GLPano.gl, out = [];
    const grab = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    const slidIn = async () => { viewMoved(); for (let i = 0; i < 2000 && !(GLPano.still && !needDraw && GLPano.last().slid); i++) await new Promise(requestAnimationFrame); };
    for (const [heading, pitch] of [[1.84, .2], [6.28, .02], [4.5, -.05]]) {
      PanoCam.look(heading, pitch); await slidIn(); drawGL(); const a = grab(), at = GLPano.slide.origin();
      PanoCam.look(at.heading, at.pitch); GLPano.setStillWhole(true); drawGL(); const b = grab(); GLPano.setStillWhole(false);
      let off = 0, lum = new Set(); for (let i = 0; i < a.length; i += 4) { if (Math.abs(a[i] - b[i]) > 8 || Math.abs(a[i + 2] - b[i + 2]) > 8) off++; if (i % 4000 === 0) lum.add(a[i]); }
      out.push({ heading, share: off / (a.length / 4), tones: lum.size });
    }
    return out;
  });
  for (const l of looks) H.check(l.tones > 5 && l.share < 0.001, `heading ${l.heading}: ${(l.share * 100).toFixed(3)} % of the pixels differ from a straight draw (< 0.1 %), ${l.tones} tones on screen`);

  // every triangle drawn, against only the ones in sight: the same picture
  const seen = await page.evaluate(() => {
    const gl = GLPano.gl, w = $('gl').width, h = $('gl').height, grab = () => { const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    GLPano.setStillWhole(true); GLPano.settle(); const eye = GLPano.mesh.eye, out = { share: GLPano.mesh.seen / stats.meshIndices, worst: 0 };
    for (const heading of [6.28, 4.5, 3]) { PanoCam.look(heading, .02); drawGL(); const a = grab(); GLPano.mesh.eye = -1; drawGL(); const b = grab(); GLPano.mesh.eye = eye;
      let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 2) n++; out.worst = Math.max(out.worst, n / (a.length / 4)); }
    GLPano.setStillWhole(false); return out;
  });
  H.check(seen.share > 0.05 && seen.share < 0.6, `the mesh holds ${(seen.share * 100).toFixed(0)} % of the triangles for a view from the ground`);
  H.check(seen.worst < 0.0005, `left-out triangles change ${(seen.worst * 100).toFixed(4)} % of the pixels (< 0.05 %)`);

  // a small turn lays tiles out again and draws at most a strip; the distances come without reading the whole target back
  const turn = await page.evaluate(async () => {
    const wait = async () => { viewMoved(); for (let i = 0; i < 2000 && !(GLPano.still && !needDraw && GLPano.last().slid && !GLPano.slide.waiting()); i++) await new Promise(requestAnimationFrame); for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame); };
    PanoCam.look(1.84, .2); await wait(); const S = GLPano.slide.stats, t0 = S.tiles, s0 = S.slid; let syncRead = 0; const f = GLPano.readDepthGrid; GLPano.readDepthGrid = (...a) => { syncRead++; return f(...a); };
    for (let i = 0; i < 10; i++) { PanoCam.look(view.heading + .002, view.pitch); drawGL(); }
    const tiles = S.tiles - t0, slid = S.slid - s0; await wait(); GLPano.readDepthGrid = f;
    const ask = () => GLPano.distance(view.heading, view.pitch - .12), mine = ask();   // ground, a little below the middle of the screen
    GLPano.setStillWhole(true); drawGL(); GLPano.readDepthGrid(4); const g = GLPano.grid; GLPano.setStillWhole(false);
    const v = g.view, ref = g.data[Math.floor((v.H / 2 + .12 * v.ppr) * g.s * g.sy) * g.w + Math.floor(v.W / 2 * g.s * g.sx)];
    return { tiles, slid, syncRead, mine, ref };
  });
  H.check(turn.slid === 10 && turn.tiles <= 6, `ten frames of turning drew ${turn.tiles} new tiles (10 frames laid out)`);
  H.check(turn.syncRead === 0, 'a stop does not wait for the distances');
  H.check(Number.isFinite(turn.mine) && Math.abs(turn.mine / turn.ref - 1) < 0.1, `distance to the ground in the middle: ${Math.round(turn.mine)} m, read the slow way ${Math.round(turn.ref)} m`);

  // zooming at a steady pace: the stored tiles are shown larger or smaller, and at rest the picture is the straight one again
  const zoom = await page.evaluate(async () => {
    const gl = GLPano.gl, S = GLPano.slide, h0 = view.hfov, n = { slid: 0, all: 0 }, stretch = [];
    const grab = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    for (let i = 1; i <= 60; i++) { PanoCam.lens(h0 * Math.pow(0.5, i / 60)); GLPano.moving(); clearTimeout(settleT); drawGL(); n.all++; if (GLPano.last().slid) { n.slid++; stretch.push(S.scale()); } }
    viewMoved(); for (let i = 0; i < 3000 && !(GLPano.still && !needDraw && S.settled); i++) await new Promise(requestAnimationFrame);
    drawGL(); const a = grab(), at = S.origin(); PanoCam.look(at.heading, at.pitch); GLPano.setStillWhole(true); drawGL(); const b = grab(); GLPano.setStillWhole(false);
    let off = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 8 || Math.abs(a[i + 2] - b[i + 2]) > 8) off++;
    PanoCam.lens(h0); viewMoved(); for (let i = 0; i < 3000 && !(GLPano.still && !needDraw && S.settled); i++) await new Promise(requestAnimationFrame);
    return { ...n, min: Math.min(...stretch), max: Math.max(...stretch), scale: S.scale(), off: off / (a.length / 4) };
  });
  H.check(zoom.slid === zoom.all && zoom.min > 0.7 && zoom.max < 1.35, `zooming in: ${zoom.slid} of ${zoom.all} frames from stored tiles, stretched ${zoom.min.toFixed(2)} to ${zoom.max.toFixed(2)} times`);
  H.check(zoom.scale === 1 && zoom.off < 0.001, `at rest the picture is sharp again (${(zoom.off * 100).toFixed(3)} % off a straight draw)`);

  // tiles drawn while the ranges are still being revealed must not keep the reveal in them (27 Dec: the sky stayed see-through)
  const landing = await page.evaluate(async () => {
    const gl = GLPano.gl, S = GLPano.slide;
    const grab = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    S.clear(); GLPano.reveal(0.05, 0.1); const f0 = S.stats.fills; for (let i = 0; i < 400; i++) { requestDraw(); drawGL(); }
    const during = S.stats.fills - f0; GLPano.showAll(); drawGL(); const slid = GLPano.last().slid, a = grab(), at = S.origin();
    PanoCam.look(at.heading, at.pitch); GLPano.setStillWhole(true); drawGL(); const b = grab(); GLPano.setStillWhole(false);
    let off = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 8 || Math.abs(a[i + 2] - b[i + 2]) > 8 || Math.abs(a[i + 3] - b[i + 3]) > 8) off++;
    viewMoved(); return { during, slid, off: off / (a.length / 4) };
  });
  H.check(landing.during > 0 && landing.slid && landing.off < 0.001, `landing: ${landing.during} runs drawn during the reveal, the first picture comes from them and is whole (${(landing.off * 100).toFixed(3)} % off a straight draw)`);

  // a flight: its frames are drawn smaller and scaled up, and the canvas is never made anew (that held a frame up at each start and stop)
  const air0 = await page.evaluate(async () => {
    const c = GLPano.canvas, D = HTMLCanvasElement.prototype, size = {}, was = GLPano.bufferScale, frame = () => new Promise(requestAnimationFrame); let made = 0;
    for (const n of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(D, n); size[n] = c[n]; Object.defineProperty(c, n, { configurable: true, get() { return d.get.call(c); }, set(x) { made++; d.set.call(c, x); } }); }
    const grab = () => { const gl = GLPano.gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    GLPano.bufferScale = (...a) => was(...a) * (GLPano.still ? 1 : 2 / 3);
    setEyeOffset(400); for (let i = 0; i < 400 && eyeOff !== 400; i++) await frame();
    clearTimeout(settleT); GLPano.moving(); GLPano.slide.clear(); drawGL(); const soft = grab(), softW = GLPano.last().bw;
    GLPano.settle(); let n = 0; for (; n < 60; n++) { drawGL(); if (GLPano.slide.settled) break; }
    const sharp = grab(); let far = 0; for (let i = 0; i < soft.length; i += 4) far += Math.abs(soft[i] - sharp[i]);
    GLPano.bufferScale = was; delete c.width; delete c.height; setEyeOffset(0); for (let i = 0; i < 400 && eyeOff !== 0; i++) await frame(); onSettle();
    return { made, softW, w: c.width, same: c.width === size.width && c.height === size.height, n, far: far / (soft.length / 4), slid: GLPano.last().slid };
  });
  H.check(air0.made === 0 && air0.same, `a flight keeps its canvas (${air0.made} new sizes)`);
  H.check(air0.softW < air0.w && air0.far < 8, `its frames are drawn smaller (${air0.softW} of ${air0.w} px) and show the same view (mean difference ${air0.far.toFixed(1)} of 255)`);
  H.check(air0.n < 20, `at rest the sharp picture is there after ${air0.n + 1} frames, a strip or two each`);

  // flying up before the rest of the ground has its shading: once it has, the stored picture must be drawn again
  const air = await page.evaluate(async () => {
    const gl = GLPano.gl, m = GLPano.mesh, grab = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    const off = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 8 || Math.abs(a[i + 2] - b[i + 2]) > 8) n++; return n / (a.length / 4); };
    const rest = async () => { for (let i = 0; i < 3000 && !(GLPano.still && !needDraw && GLPano.last().slid); i++) await new Promise(requestAnimationFrame); };
    for (let i = 0; i < 3000 && m.finishing; i++) await new Promise(requestAnimationFrame);
    const done = !!m.whole; m.finishing = true;            // held back, as on a slow phone
    if (done) { m.whole = false; const blank = new Int16Array((SECTOR + 1) * m.rows * 6); for (let c = 0; c < m.cols; c += SECTOR) GLPano.setLook({ c0: c, attr: blank }); }
    PanoCam.look(1.84, -.1); PanoCam.flyTo(800); PanoCam.eye(800); viewMoved(); await rest(); drawGL(); const early = grab();
    m.finishing = false; await finishMesh(m); await rest(); drawGL(); const a = grab(), at = GLPano.slide.origin();
    PanoCam.look(at.heading, at.pitch); GLPano.setStillWhole(true); drawGL(); const b = grab(); GLPano.setStillWhole(false);
    return { whole: m.whole, early: off(early, b), after: off(a, b) };
  });
  H.check(air.early > 0.01, `flown up too early, ${(air.early * 100).toFixed(1)} % of the picture still lacks its shading`);
  H.check(air.whole && air.after < 0.001, `when the shading arrives the picture is drawn again (${(air.after * 100).toFixed(3)} % off a straight draw)`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  return browser;
});
