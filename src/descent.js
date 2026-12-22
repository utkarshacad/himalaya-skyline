// One camera between the cabin window and the whole range (owner, 22 Dec: "fly right in and out").
// The window shows a painting of Everest made from the real heights (tools/window/bake.py). When the cabin's frame has slid
// past the edges of the screen, Terra shows that same painting from the same place, laid over the ground it was painted
// from, and backs away: painting, then the same dawn seen from above, then the map. The way back runs the film in reverse.
// Smoothness: everything expensive is in the pictures. A frame is the map's own mesh once or twice, a 25,000-point sheet
// and one sky; the pictures go up to the GPU while the visitor looks out of the window, never during the flight.
var Descent = (() => {
  const K = Terra.kit, D2R = Math.PI / 180, DIR = 'assets/landing/';
  // the painted camera; must match tools/window/bake.py
  const EYE = [86.48546, 27.76489, 8062.6], BEARING = 62 * D2R, PITCH = -4 * D2R, FOCAL = 920 / Math.tan(23 * D2R), MIDDLE = [86.78, 27.9];
  const ABOVE = { half: 520e3, core: 13e3 };
  const HAZE = [.88, .82, .785], LOWEST_SKY = .385;                      // the painting's horizon colour, and its row
  const TAN = [920 / FOCAL, 854 / FOCAL];                                  // half width and half height of the painting, as tangents
  // how many screen pixels one unit of tangent takes when the picture just covers a w x h screen
  const focal = (w, h) => Math.max(w / 2 / TAN[0], h / 2 / TAN[1]);
  // phones get the three-quarter size (about 100 KB): it is as sharp as their screen shows
  const PIC = focal(innerWidth, innerHeight) * Math.min(devicePixelRatio || 1, 1.5) < FOCAL * .85 ? 'everest-small' : 'everest';
  // one lost download on a phone is common: ask again (1, 2, 4 s apart) before giving the flight up
  const load = async (n, wait = 1000) => { try { const r = await fetch(DIR + n + '.webp'); if (!r.ok) throw new Error(n + ' ' + r.status); return await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
    catch (e) { if (wait > 4000) throw e; await new Promise((r) => setTimeout(r, wait)); return load(n, wait * 2); } };
  const OUT_MS = 6000, BACK_MS = 5400, AIM = 2.5e4, STEPS = 200;   // AIM: the point the camera hangs behind at first, metres in front of the window
  const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);
  const tilt = (u) => u * (1 + .9 * u * (1 - u));   // rises as it backs away from the first metre, so the near ridges stay below
  // distance covered at time k (both 0..1): speed rises smoothly over the first `up`, holds, and settles over the last `down`
  const pace = (k, up, down) => { const R = (x) => x * x * x * (1 - x / 2), full = 1 - up / 2 - down / 2;
    return (k < up ? up * R(k / up) : k < 1 - down ? k - up / 2 : full - down * R((1 - k) / down)) / full; };
  const axesOf = (f) => { const r = K.norm(K.cross(f, [0, 0, 1])), u = K.cross(r, f); return new Float32Array([...r, ...u, ...f]); };
  const DIR0 = [Math.sin(BEARING) * Math.cos(PITCH), Math.cos(BEARING) * Math.cos(PITCH), Math.sin(PITCH)], AXES0 = axesOf(DIR0);

  class Flight {
    constructor(terra) { this.t = terra; this.u = 0; this.run = null; this.ready = false; this.failed = false; this.start(); }
    // pictures and programs, one a frame: nobody is moving yet
    async start() {
      const gl = this.t.gl, next = () => new Promise((r) => requestAnimationFrame(r)); this.ready = this.failed = this.warm = false;
      try {
        const [view, depth, above, relief] = await Promise.all([load(PIC), load('everest-depth'), load('everest-above'), load('everest-above-relief')]);
        if (gl.isContextLost()) return;
        const size = [[depth.width, depth.height], [relief.width, relief.height]];
        const g = this.g = { gl }; g.view = this.tex(view, true); await next(); g.depth = this.tex(depth); g.relief = this.tex(relief); await next(); g.above = this.tex(above, true); await next();
        const P = (vs, fs) => this.t._progStart(this.t._src(vs), this.t._src(fs));
        const built = { sheet: P('glsl-descent-sheet-vs', 'glsl-descent-sheet-fs'), aboveP: P('glsl-descent-above-vs', 'glsl-descent-above-fs'), sky: P('glsl-terra-sky-vs', 'glsl-descent-sky-fs') };
        await next(); await next();
        for (const k in built) { const p = this.t._progEnd(built[k]), U = {}; g[k] = { p, u: (n) => U[n] || (U[n] = gl.getUniformLocation(p, n)) }; }
        g.sheetM = this.mesh(g.sheet.p, ...size[0]); g.aboveM = this.mesh(g.aboveP.p, ...size[1]); this.ready = true; this.t._needDraw = true; this.t._wake();   // its first frame is drawn now, unseen, so the flight starts without a hitch
      } catch (e) { if (!gl.isContextLost()) { console.warn('descent', e); this.failed = true; } }
    }
    tex(bmp, mip) { const gl = this.t.gl, x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp); bmp.close && bmp.close(); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return x; }
    mesh(p, W, H) { const gl = this.t.gl, v = new Float32Array(W * H * 2), ix = new Uint32Array((W - 1) * (H - 1) * 6); let k = 0, m = 0;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { v[k++] = i / (W - 1); v[k++] = j / (H - 1); }
      for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + W; ix[m++] = a; ix[m++] = b; ix[m++] = a + 1; ix[m++] = a + 1; ix[m++] = b; ix[m++] = b + 1; }
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
      const at = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: ix.length }; }

    // ---------- called by Terra while the flight owns the camera ----------
    step(now) { const r = this.run; if (!r) return false;
      if (r.t0 == null) r.t0 = now;
      const k = clamp((now - r.t0) / r.ms, 0, 1); this.u = k <= 0 || k >= 1 ? (r.out ? k : 1 - k) : this.at(r.out ? pace(k, .2, .5) : 1 - pace(k, .35, .4));
      if (k < 1) return true; this.run = null; r.done(); return true; }
    // Terra's own camera for the state it is in is the map end of the path; returns the camera at u.
    // The camera hangs behind one point on the ground, and only four things change, each along one smooth curve: how far
    // behind (log scale), how steeply it looks down, which way it faces, and the point itself (Everest to the map's middle)
    camera(map) {
      const v = map.view, e1 = [-(v[0] * v[12] + v[1] * v[13] + v[2] * v[14]), -(v[4] * v[12] + v[5] * v[13] + v[6] * v[14]), -(v[8] * v[12] + v[9] * v[13] + v[10] * v[14])];
      const S = this.scale = this.t._secAt(EYE[1]), W = this.t._W, H = this.t._H, u = this.u, e0 = [K.mercX(EYE[0]) - map.origin[0], K.mercY(EYE[1]) - map.origin[1], EYE[2] * S];
      const D0 = AIM * S, a0 = [e0[0] + DIR0[0] * D0, e0[1] + DIR0[1] * D0, e0[2] + DIR0[2] * D0], out = K.sub([0, 0, map.tgtZ], e1), D1 = Math.hypot(...out);
      const down1 = Math.asin(-out[2] / D1), turn1 = this.turnTo(this.t.getBearing() * Math.PI / 180), D = D0 * Math.pow(D1 / D0, u), w = (D - D0) / (D1 - D0 || 1);
      const down = -PITCH + (down1 + PITCH) * tilt(u), turn = BEARING + (turn1 - BEARING) * tilt(u), c = Math.cos(down), dir = [Math.sin(turn) * c, Math.cos(turn) * c, -Math.sin(down)];
      const aim = [a0[0] * (1 - w), a0[1] * (1 - w), a0[2] + (map.tgtZ - a0[2]) * w], eye = [aim[0] - dir[0] * D, aim[1] - dir[1] * D, aim[2] - dir[2] * D], z = eye[2];
      const f0 = focal(W, H), f1 = H / 2 / Math.tan(K.FOVY / 2), f = f0 * Math.pow(f1 / f0, ease(u));
      const up = u >= 1 ? [v[1], v[5], v[9]] : [0, 0, 1], view = K.M.look([0, 0, z], [dir[0] * D, dir[1] * D, z + dir[2] * D], up);
      const proj = K.M.persp(2 * Math.atan(H / 2 / f), W / H, Math.max(150, z * .03), Math.max(6e5 * S, D * 3 + 3e6));
      this.alt = z / S; this.now = { view, proj, fwd: dir, tan: [W / 2 / f, H / 2 / f], eye0: [e0[0] - eye[0], e0[1] - eye[1], e0[2]] };
      return { view, proj, vp: K.M.mul(proj, view), origin: [map.origin[0] + eye[0], map.origin[1] + eye[1]], d: u >= 1 ? map.d : D, tgtZ: map.tgtZ };
    }
    // The map's own heading (a map looked at from straight above still has one), counted so that the camera turns the short
    // way and never changes its mind on the way: the nearest whole turn to the last one, and at take-off to the window's
    turnTo(b) { const near = this.turn == null ? BEARING : this.turn; return this.turn = b - Math.round((b - near) / (2 * Math.PI)) * 2 * Math.PI; }
    // An even pace for the eye: how far the picture moves on the screen along the path, measured once (at take-off, a few
    // milliseconds), so that the same share of that movement can be given to every moment of the flight
    measure() {
      const map = this.t._ownMatrices(), keep = this.u; this.turn = null; this.shape = this.t._W + 'x' + this.t._H; const part = new Float32Array(STEPS + 1), sum = this.way = new Float32Array(STEPS + 1), A = this.t._W / this.t._H; let before = null;
      for (let i = 0; i <= STEPS; i++) {
        this.u = i / STEPS; const c = this.camera(map), n = this.now, r = K.norm(K.cross(n.fwd, [0, 0, 1])), up = K.cross(r, n.fwd), m = c.vp, z = this.alt * this.scale; let far = 0, k = 0;
        if (before) for (const [x, y, gx, gy] of before) { const X = gx - c.origin[0], Y = gy - c.origin[1], q = m[3] * X + m[7] * Y + m[15]; if (q > 0) { far += Math.hypot(((m[0] * X + m[4] * Y + m[12]) / q - x) * A, (m[1] * X + m[5] * Y + m[13]) / q - y); k++; } }
        part[i] = far / (k || 1); before = [];
        for (const x of [-.7, 0, .7]) for (const y of [-.8, -.4, 0, .4, .8]) { const g = [0, 1, 2].map((j) => n.fwd[j] + r[j] * x * n.tan[0] + up[j] * y * n.tan[1]); if (g[2] < -.01) before.push([x, y, c.origin[0] - g[0] * z / g[2], c.origin[1] - g[1] * z / g[2]]); }
      }
      // averaged over its neighbours twice: one ridge sliding past must not change the pace
      for (let go = 0; go < 2; go++) { const p = part.slice(); for (let i = 1; i <= STEPS; i++) { let t = 0, n = 0; for (let j = Math.max(1, i - 9); j <= Math.min(STEPS, i + 9); j++) { t += p[j]; n++; } part[i] = t / n; } }
      for (let i = 1; i <= STEPS; i++) sum[i] = sum[i - 1] + part[i];
      this.long = clamp(Math.sqrt(sum[STEPS] / 2.7), 1, 1.3); this.u = keep;   // a wide screen shows more movement: it gets a little more time
    }
    // the place on the path where a share (0..1) of the movement is done
    at(share) { const s = this.way, want = share * s[STEPS]; let a = 0, b = STEPS; while (b - a > 1) { const m = (a + b) >> 1; if (s[m] <= want) a = m; else b = m; } return (a + (want - s[a]) / (s[b] - s[a] || 1)) / STEPS; }
    // how much of the finished map look there is at this height (0 window .. 1 map)
    get map() { return Math.max(sst(Math.log(1.6e5), Math.log(1.7e6), Math.log(this.alt || 1)), sst(.6, .85, this.u)); }
    get covers() { return this.ready && this.map <= 0; }   // the pictures hide the whole map: it need not be drawn
    tint(own) { const k = this.map; return own.map((c, i) => HAZE[i] + (c - HAZE[i]) * k); }
    draw(mt) {
      if (!this.ready) return; const gl = this.t.gl, g = this.g, n = this.now, la = Math.log(this.alt), t = this.t, bind = (unit, tex, u) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u, unit); };
      const kMap = this.map, kSheet = this.u > .6 ? 0 : 1 - sst(Math.log(1.15e4), Math.log(3.4e4), la), melt = .3 * sst(0, .012, this.u);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (kMap < 1 && !(this.warm && kSheet >= 1 && melt < .002)) {   // drawn once under the finished painting too: phones build a program at its first draw
        this.warm = true;
        const A = g.aboveP, S = this.scale; gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(A.p); gl.bindVertexArray(g.aboveM.vao); bind(0, g.above, A.u('uPic')); bind(5, g.relief, A.u('uRelief'));
        gl.uniformMatrix4fv(A.u('uView'), false, mt.view); gl.uniformMatrix4fv(A.u('uProj'), false, mt.proj); gl.uniform3f(A.u('uSize'), ABOVE.half, ABOVE.core, S);
        gl.uniform3f(A.u('uMid'), K.mercX(MIDDLE[0]) - mt.origin[0], K.mercY(MIDDLE[1]) - mt.origin[1], 0); gl.uniform3fv(A.u('uHaze'), HAZE); gl.uniform4f(A.u('uK'), 1 - kMap, (1.6e5 + this.alt * 2.2) * S, 7e3 * S, 3.4e4 * S);
        gl.drawElements(gl.TRIANGLES, g.aboveM.n, gl.UNSIGNED_INT, 0);
      }
      if (kSheet > 0) {
        const P = g.sheet; gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P.p); gl.bindVertexArray(g.sheetM.vao); bind(0, g.view, P.u('uPic')); bind(5, g.depth, P.u('uDepth'));
        gl.uniformMatrix3fv(P.u('uAxes'), false, AXES0); gl.uniform2fv(P.u('uTan'), TAN); gl.uniform3fv(P.u('uEye'), n.eye0); gl.uniform1f(P.u('uScale'), this.scale);
        gl.uniformMatrix4fv(P.u('uView'), false, mt.view); gl.uniformMatrix4fv(P.u('uProj'), false, mt.proj); gl.uniform3f(P.u('uK'), kSheet, melt, sst(0, .006, this.u));
        gl.drawElements(gl.TRIANGLES, g.sheetM.n, gl.UNSIGNED_INT, 0);
      }
      gl.disable(gl.BLEND); gl.bindVertexArray(null);
    }
    sky() { if (!this.ready || this.map >= 1) return; const gl = this.t.gl, P = this.g.sky, n = this.now;
      gl.useProgram(P.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.g.view); gl.uniform1i(P.u('uPic'), 0);
      gl.uniform2f(P.u('uRes'), this.t.canvas.width, this.t.canvas.height); gl.uniformMatrix3fv(P.u('uAxes'), false, axesOf(n.fwd)); gl.uniform2fv(P.u('uTan'), n.tan);
      gl.uniform4f(P.u('uBase'), TAN[1], PITCH, LOWEST_SKY, 1 - this.map); gl.uniform4f(P.u('uHaze'), ...HAZE, sst(.004, .08, this.u)); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); }
  }

  let fl = null;
  const flightFor = (map) => { if (!fl || fl.t !== map) { const f = fl = new Flight(map); map.on('restored', () => f.start()); } return fl; };
  return {
    tan: TAN, focal, load: () => load(PIC),
    // is there an engine that can fly? (not MapLibre, no lost context, no failed download)
    can: (map) => !!(map && map.isTerra && !(fl && fl.failed)),
    // get the flight ready behind the window and hold it at the glass (the ground's own download goes first)
    hold(map) { if (!this.can(map) || !map.ready) return; const f = flightFor(map); if (!f.run) { f.u = 0; map.setFlight(f); } },
    // ready means drawn once, unseen: the first draw is the slow one (iPhone, 22 Dec: one 65 ms frame at take-off)
    ready: (map) => !!(fl && fl.t === map && fl.ready && fl.warm && map.ready),
    release(map) { if (map && map.isTerra) map.setFlight(null); if (fl) fl.run = null; },
    out(map, done) { const f = flightFor(map); map.setFlight(f); f.u = 0; f.measure(); f.run = { out: true, ms: OUT_MS * f.long, done: () => { map.setFlight(null); done(); } }; map._wake(); },
    // a map that was zoomed in rises to the whole range (home) while the flight gathers speed
    back(map, home, done) { const f = flightFor(map), far = map.getZoom() > home.zoom + .3; f.u = 1; f.turn = null; map.setFlight(f); if (!f.way || (!far && f.shape !== map._W + 'x' + map._H)) f.measure(); if (far) map.easeTo({ ...home, duration: BACK_MS * .42 }); f.run = { out: false, ms: BACK_MS * f.long, done }; map._wake(); },
    at(map, u) { const f = flightFor(map); f.run = null; f.u = u; map.setFlight(f); },   // tests and renders: one still of the flight
  };
})();
