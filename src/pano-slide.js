// "Draw once, then slide" (?pano=2, a test version): the panorama maps azimuth to x and height angle to y in a straight line, so
// turning or tilting the view moves the picture without changing it. The finished picture is therefore kept in tiles, in the
// screen's own pixels: a frame that only turns lays the tiles out again, and the ground is drawn just for the strip that comes
// into sight, one tile ahead of the finger. A look may cost more per pixel without costing more per frame.
// The tiles hold for one zoom, eye height, light and look; when one of those changes, GLPano draws frames directly, as before.
//   PanoSlide.create(gl, { scene, finish })   scene(view, target) draws sky and ground; finish(target, x, y) draws the last pass
const PANO2 = /[?&]pano=2\b/.test(location.search);
const PanoSlide = (() => {
  const TW = 128, TH = 512, STEP = 4;                     // tile size (narrow: a new one costs little, so no frame stands out); one distance sample per STEP pixels
  const PAD = 8;                                          // drawn all round a run, so a last pass that looks at its neighbours (crest lines, brush strokes) finds them
  const FAR_CODE = 16777215;
  const mod = (a, n) => ((a % n) + n) % n;
  // which tiles a view of w x h pixels with its lower left corner at (ox, oy) touches; pure, so it is unit-tested
  const cover = (ox, oy, w, h) => ({ x0: Math.floor(ox / TW), x1: Math.floor((ox + w - 1) / TW), y0: Math.floor(oy / TH), y1: Math.floor((oy + h - 1) / TH) });
  // the missing tiles of a block as few runs: whole columns first, then runs along each row. has(x, y): already drawn; pure
  function runs(b, has) {
    const out = [], full = new Set();
    for (let x = b.x0; x <= b.x1; x++) { let n = 0; for (let y = b.y0; y <= b.y1; y++) n += has(x, y) ? 0 : 1;
      if (n === b.y1 - b.y0 + 1) { full.add(x); out.push({ x0: x, x1: x, y0: b.y0, y1: b.y1 }); } }
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
      if (full.has(x) || has(x, y)) continue;
      const r = { x0: x, x1: x, y0: y, y1: y }; while (r.x1 < b.x1 && !full.has(r.x1 + 1) && !has(r.x1 + 1, y)) r.x1++;
      out.push(r); x = r.x1;
    }
    return out;
  }
  const VS = `#version 300 es
precision highp float;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
uniform sampler2DArray uTiles; uniform ivec2 uAt, uN;      // the view's corner in the ring of tiles; tiles across and up
out vec4 o;
void main() { ivec2 p = ivec2(gl_FragCoord.xy) + uAt, t = (p / ivec2(${TW}, ${TH})) % uN; o = texelFetch(uTiles, ivec3(p % ivec2(${TW}, ${TH}), t.y * uN.x + t.x), 0); }`;

  function create(gl, draw) {
    const S = { stats: { fills: 0, tiles: 0, slid: 0 } };
    let prog = null, uAt, uN, tex = null, fb = null, nx = 0, ny = 0, w = 0, h = 0, scratch = [], small = null;
    let key = [], held = [], dist = [], turn = 0, lastHeading = null, a0 = 0, dirX = 1, dirY = 1, px = 0, py = 0, epoch = 0, reads = [], spare = [];
    const q = (k) => k.ppr * k.s;                         // tile pixels per radian
    function program() {
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      prog = p;
      uAt = gl.getUniformLocation(prog, 'uAt'); uN = gl.getUniformLocation(prog, 'uN');
    }
    const texture = (tw, th) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, tw, th);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST); return t; };
    // where a run is drawn before its last pass: one target for columns, one for rows
    function target(tw, th) {
      const t = { w: tw, h: th, col: texture(tw, th), dep: texture(tw, th), rb: gl.createRenderbuffer(), fbo: gl.createFramebuffer() };
      gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, tw, th);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.col, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, t.dep, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.rb);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('slide target');
      return t;
    }
    function free() {
      for (const t of scratch) { gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.col); gl.deleteTexture(t.dep); gl.deleteRenderbuffer(t.rb); }
      if (small) { gl.deleteFramebuffer(small.fbo); gl.deleteTexture(small.tex); small = null; }
      if (tex) { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); tex = null; }
      scratch = [];
    }
    function size(bw, bh) {
      if (tex && w === bw && h === bh) return;
      free(); w = bw; h = bh; nx = Math.ceil(bw / TW) + 3; ny = Math.ceil(bh / TH) + 2;   // the view, wherever it starts, and one tile on each side (up and down: on the side it moves to)
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, TW, TH, nx * ny);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, p, gl.NEAREST);
      fb = gl.createFramebuffer();
      scratch = [target(TW + 2 * PAD, (ny - 1) * TH + 2 * PAD), target((nx - 2) * TW + 2 * PAD, TH + 2 * PAD)];
      small = { w: Math.max(TW, (nx - 2) * TW) / STEP, h: (ny - 1) * TH / STEP }; small.tex = texture(small.w, small.h); small.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, small.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small.tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      S.clear();
    }
    const slot = (x, y) => mod(y, ny) * nx + mod(x, nx);
    const has = (x, y) => { const o = held[slot(x, y)]; return !!o && o.x === x && o.y === y; };
    S.clear = () => { held = []; dist = []; epoch++; };
    S.release = () => { free(); w = h = 0; S.covered = false; S.clear(); };
    S.lost = () => { tex = null; prog = null; scratch = []; small = null; reads = []; spare = []; w = h = 0; S.clear(); };
    // Say what the next frames show. k: everything besides direction that the picture depends on. False: it changed, nothing is held
    S.aim = (v, k, list) => {
      let same = key.length === list.length; for (let i = 0; same && i < list.length; i++) same = key[i] === list[i];
      size(k.bw, k.bh);
      if (!same) { key = list.slice(); S.clear(); a0 = v.heading; turn = 0; lastHeading = v.heading; }
      turn += angDiff(v.heading, lastHeading); lastHeading = v.heading;   // counted on past 360 degrees, so there is no seam
      const ox = Math.round(turn * q(k) - k.bw / 2), oy = Math.round(v.pitch * q(k) - k.bh / 2);
      if (ox !== px) dirX = ox > px ? 1 : -1; if (oy !== py) dirY = oy > py ? 1 : -1;
      px = ox; py = oy; S.k = k; S.v = v; S.box = cover(ox, oy, k.bw, k.bh);
      return same;
    };
    function fill(r) {
      const k = S.k, tall = r.x0 === r.x1, t = scratch[tall ? 0 : 1], rw = (r.x1 - r.x0 + 1) * TW, rh = (r.y1 - r.y0 + 1) * TH;
      const ww = rw + 2 * PAD, hh = rh + 2 * PAD;
      draw.scene({ ...S.v, heading: a0 + (r.x0 * TW + rw / 2) / q(k), pitch: (r.y0 * TH + rh / 2) / q(k),
        W: ww / k.s, H: hh / k.s, hfov: ww / q(k) }, { fbo: t.fbo, w: ww, h: hh, s: k.s, ppr: k.ppr });
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, TW, TH);
      for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
        const i = slot(x, y);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, i);   // (no invalidate here: some drivers then drop every layer)
        draw.finish(t, (x - r.x0) * TW + PAD, (y - r.y0) * TH + PAD);
        held[i] = { x, y }; dist[i] = null; S.stats.tiles++; S.drew = true;
      }
      askDistances(r, t, rw, rh); S.stats.fills++;
    }
    // Distances come back from the GPU a few frames later, without making the page wait for them
    function askDistances(r, t, rw, rh) {
      const sw = rw / STEP, sh = rh / STEP, bytes = sw * sh * 4;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.fbo); gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, small.fbo);
      gl.blitFramebuffer(PAD, PAD, PAD + rw, PAD + rh, 0, 0, sw, sh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, small.fbo); gl.readBuffer(gl.COLOR_ATTACHMENT0);
      let i = spare.findIndex((b) => b.bytes === bytes), b = i < 0 ? null : spare.splice(i, 1)[0];
      if (!b) { b = { bytes, buf: gl.createBuffer() }; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b.buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ); }
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b.buf); gl.readPixels(0, 0, sw, sh, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      reads.push({ b, r, sw, sh, epoch, sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) }); gl.flush();
    }
    // take in what has arrived; true when nothing is on its way any more and something came
    S.collect = () => {
      let came = false;
      while (reads.length) {
        const a = reads[0], st = gl.clientWaitSync(a.sync, 0, 0); if (st === gl.TIMEOUT_EXPIRED) return false;
        reads.shift(); gl.deleteSync(a.sync); spare.push(a.b); if (spare.length > 8) gl.deleteBuffer(spare.shift().buf);
        if (a.epoch !== epoch) continue;
        const buf = new Uint8Array(a.b.bytes); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, a.b.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, buf); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        for (let y = a.r.y0; y <= a.r.y1; y++) for (let x = a.r.x0; x <= a.r.x1; x++) if (has(x, y)) dist[slot(x, y)] = { buf, sw: a.sw, ox: (x - a.r.x0) * TW / STEP, oy: (y - a.r.y0) * TH / STEP };
        came = true;
      }
      return came;
    };
    S.waiting = () => reads.length > 0;
    // metres to the ground in a direction; Infinity: sky; NaN: not drawn, or not back from the GPU yet
    S.distance = (az, alt) => {
      if (!S.k || lastHeading == null) return NaN;
      const x = Math.floor((turn + angDiff(az, lastHeading)) * q(S.k)), y = Math.floor(alt * q(S.k)), tx = Math.floor(x / TW), ty = Math.floor(y / TH);
      const d = has(tx, ty) && dist[slot(tx, ty)]; if (!d) return NaN;
      const i = ((d.oy + Math.floor((y - ty * TH) / STEP)) * d.sw + d.ox + Math.floor((x - tx * TW) / STEP)) * 4, e = d.buf[i] * 65536 + d.buf[i + 1] * 256 + d.buf[i + 2];
      return e >= FAR_CODE ? Infinity : e / (FAR_CODE - 1) * GL_FAR;
    };
    // draw up to n missing runs of the view; true when the view is complete
    S.complete = (n) => { const m = runs(S.box, has); for (const r of m.slice(0, n)) fill(r); return m.length <= n; };
    // one run beyond the view, on the side it moves to first; false when there is none left to draw
    S.ahead = () => {
      if (!S.box) return false;
      const b = S.box, side = (x) => runs({ x0: x, x1: x, y0: b.y0, y1: b.y1 }, has)[0];
      const y = dirY > 0 ? b.y1 + 1 : b.y0 - 1;
      const r = side(dirX > 0 ? b.x1 + 1 : b.x0 - 1) || side(dirX > 0 ? b.x0 - 1 : b.x1 + 1) || (b.y1 - b.y0 + 2 <= ny ? runs({ x0: b.x0, x1: b.x1, y0: y, y1: y }, has)[0] : null);
      if (!r) return false;
      fill(r); return true;
    };
    S.warm = () => { if (!prog) program(); };             // built on the map, not in the first frame of a dive (GLPano.prepare)
    // lay the tiles out on the canvas: one texture read per pixel
    S.show = () => {
      if (!prog) program();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.useProgram(prog); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
      gl.uniform2i(uAt, mod(px, nx * TW), mod(py, ny * TH)); gl.uniform2i(uN, nx, ny);
      gl.drawArrays(gl.TRIANGLES, 0, 3); S.stats.slid++;
    };
    // the direction the picture on screen really has: whole pixels, at most half a pixel from the one asked for
    S.origin = () => ({ heading: a0 + (px + w / 2) / q(S.k), pitch: (py + h / 2) / q(S.k) });
    S.megabytes = () => (nx * ny * TW * TH * 4 + scratch.reduce((a, t) => a + t.w * t.h * 12, 0)) / 1048576;
    return S;
  }
  return { create, cover, runs, TW, TH };
})();
