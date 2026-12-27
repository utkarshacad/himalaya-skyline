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
