// "Draw once, then slide": the panorama maps azimuth to x and height angle to y in a straight line, so
// turning or tilting the view moves the picture without changing it, and zooming only scales it. The finished picture is therefore
// kept in tiles, in the screen's own pixels. A frame that turns lays the tiles out again and draws the ground just for the strip
// that comes into sight; a frame that zooms shows the tiles it has, scaled, while sharper ones for the zoom it is heading to are
// drawn a strip at a time and then take over. A look may cost more per pixel (brush strokes) without costing more per frame.
// The tiles hold for one eye height, light and look; when one of those changes, GLPano draws frames directly.
//   PanoSlide.create(gl, { scene, finish })   scene(view, target) draws sky and ground; finish(target, x, y) draws the last pass
// Everyone gets it since 28 Dec 2026 (owner's yes, 27 Dec). ?pano=1 is the way it was drawn before, whole at every frame: the backup, and
// what ?panotest compares with. If the tiles fail on some device, the page draws whole frames by itself (slideOff in src/pano.js)
const PANO2 = !/[?&]pano=1\b/.test(location.search);
const PanoSlide = (() => {
  const TW = 128, TH = 512, STEP = 4;                     // tile size (narrow: a new one costs little, so no frame stands out); one distance sample per STEP pixels
  const PAD = 8;                                          // drawn all round a run, so a last pass that looks at its neighbours (crest lines, brush strokes) finds them
  const FAR_CODE = 16777215, MOST = 256;                  // layers every WebGL2 device has
  // which tiles a view of w x h pixels with its lower left corner at (ox, oy) touches; pure, so it is unit-tested
  const cover = (ox, oy, w, h) => ({ x0: Math.floor(ox / TW), x1: Math.ceil((ox + w) / TW) - 1, y0: Math.floor(oy / TH), y1: Math.ceil((oy + h) / TH) - 1 });
  // the missing tiles of a block as few runs: whole columns first, then runs along each row. has(x, y): already drawn; pure
  function runs(b, has) {
    const out = [], full = new Set();
    for (let x = b.x0; x <= b.x1; x++) {
      let n = 0; for (let y = b.y0; y <= b.y1; y++) n += has(x, y) ? 0 : 1;
      if (n === b.y1 - b.y0 + 1) { full.add(x); out.push({ x0: x, x1: x, y0: b.y0, y1: b.y1 }); }
    }
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
      if (full.has(x) || has(x, y)) continue;
      const r = { x0: x, x1: x, y0: y, y1: y }; while (r.x1 < b.x1 && !full.has(r.x1 + 1) && !has(r.x1 + 1, y)) r.x1++;
      out.push(r); x = r.x1;
    }
    return out;
  }
  // The zoom the next tiles are drawn for, while the lens moves. q: pixels per radian on screen now, up: those of the tiles shown,
  // goal: of the ones being drawn (0: none), dir: 1 zooming in, -1 out, grow: how many times the zoom will change until new tiles
  // are ready. 0: the tiles shown are still sharp enough. Tiles under way are kept as long as they beat the ones shown: a quick
  // zoom that always started afresh would never get any. Pure
  const IN = 1.2, OUT = 1.3, MOST_IN = 1.6, MOST_OUT = 1.8;
  function aimZoom(q, up, goal, dir, grow = 1) {
    if (dir > 0) {
      if (goal && goal <= q * MOST_IN * 1.05 && (up ? goal >= up * 1.1 : goal >= q * 0.8)) return goal;
      return up && q * grow <= up * 1.04 ? 0 : q * Math.min(MOST_IN, Math.max(IN, grow));
    }
    if (goal && goal >= q / MOST_OUT / 1.05 && (up ? goal <= up / 1.1 : goal <= q * 1.25)) return goal;
    return up && q / grow >= up / 1.04 ? 0 : q / Math.min(MOST_OUT, Math.max(OUT, grow));
  }
  const VS = `#version 300 es
precision highp float;
in vec3 aTile;                                            // lower left corner on screen (px), layer
uniform vec2 uScreen, uSize;                              // the screen and a tile on it, px
flat out vec3 vTile; out vec2 vUv;
void main() { vec2 p = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)); vTile = aTile; vUv = p;
  gl_Position = vec4((aTile.xy + p * uSize) / uScreen * 2.0 - 1.0, 0.0, 1.0); }`;
  // stored with a border of one pixel: the exact pixel at the zoom the tile was drawn for, a smooth one in between
  const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
uniform sampler2DArray uTiles; uniform float uExact;
flat in vec3 vTile; in vec2 vUv; out vec4 o;
void main() {
  if (uExact > 0.5) o = texelFetch(uTiles, ivec3(ivec2(gl_FragCoord.xy) - ivec2(floor(vTile.xy + 0.5)) + 1, int(vTile.z + 0.5)), 0);
  else o = texture(uTiles, vec3((vUv * vec2(${TW}.0, ${TH}.0) + 1.0) / vec2(${TW + 2}.0, ${TH + 2}.0), vTile.z));
}`;

  function create(gl, draw) {
    const S = { stats: { fills: 0, tiles: 0, slid: 0, scaled: 0 }, covered: false };
    let prog = null, U = null, vao = null, quads = null, tex = null, fb = null, layers = 0, w = 0, h = 0, cols = 0, rows = 0, scratch = [], small = null, todo = [];
    let key = [], sets = [], spareLayers = [], reads = [], spare = [], at = null;
    let turn = 0, pitch = 0, lastHeading = null, a0 = 0, dirX = 1, dirY = 1, q = 0, zoom = 1, up = null, goal = null, goingOut = false, beat = false, pace = 0, short = false;
    const quad = new Float32Array(MOST * 3);
    function program() {
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
      gl.bindAttribLocation(p, 0, 'aTile'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      prog = p;
      U = {}; for (const n of ['uScreen', 'uSize', 'uExact', 'uTiles']) U[n] = gl.getUniformLocation(prog, n);
      vao = gl.createVertexArray(); quads = gl.createBuffer();
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, quads); gl.bufferData(gl.ARRAY_BUFFER, quad.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(null);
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
      scratch = []; todo = [];
    }
    function size(bw, bh) {
      if (!(w === bw && h === bh && (tex || todo.length))) make(bw, bh);
      while (todo.length) S.step();
    }
    // one piece of the memory; true while there is more to do
    S.step = () => {
      if (todo.length) try { todo.shift()(); } catch (e) { free(); throw e; }  // GLPano then draws whole frames
      return todo.length > 0;
    };
    function make(bw, bh) {
      free(); w = bw; h = bh; cols = Math.ceil(bw / TW) + 1; rows = Math.ceil(bh / TH) + 1;
      // room for the view, wherever it starts, and what lies beside it or the next zoom; a wide view fills its tall tiles badly
      layers = Math.min(MOST, Math.max(cols * rows + rows, Math.ceil(cols * rows * (bw > bh ? 2.8 : 2.4))));
      todo = [store, () => scratch.push(wiped(target(TW + 2 * PAD, rows * TH + 2 * PAD))), () => scratch.push(wiped(target(cols * TW + 2 * PAD, TH + 2 * PAD))), smaller];
      S.clear();
    }
    // written to once: a driver only sets memory aside at its first use, which held two frames of every dive up, just as the view appeared
    function wiped(t) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.flush(); return t;
    }
    function store() {
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, TW + 2, TH + 2, layers);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, p, gl.LINEAR);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, p, gl.CLAMP_TO_EDGE);
      fb = gl.createFramebuffer();
      // a phone out of graphics memory makes no store and says nothing: tiles from it would be black
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); throw new Error('no memory for the tiles'); }
      wiped({ fbo: fb });
    }
    function smaller() {
      small = { w: cols * TW / STEP, h: rows * TH / STEP }; small.tex = texture(small.w, small.h); small.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, small.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small.tex, 0);
      wiped(small);
    }
    // on the map (GLPano.prepare): built and drawn once, since iOS only finishes a program at its first draw. That fell on the landing
    // of the very first dive. One tile, into the canvas as a real frame does; the caller wipes it
    S.warm = () => {
      if (!prog) program();
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 4, 4, 1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, 4, 4); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.useProgram(prog); gl.uniform1i(U.uTiles, 0); gl.uniform2f(U.uScreen, 4, 4); gl.uniform2f(U.uSize, 4, 4); gl.uniform1f(U.uExact, 1);
      gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1); gl.bindVertexArray(null);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); gl.deleteTexture(t);
    };
    // the memory too, as soon as the size is known: what is left to do is taken in pieces with S.step. A frame that needs it sooner does the rest itself
    S.room = (bw, bh) => { if (!(w === bw && h === bh && (tex || todo.length))) make(bw, bh); };
    // ---- a set: the tiles drawn for one zoom (q pixels per radian). Every set takes its layers from the same store
    const id = (x, y) => x * 4096 + y + 2048;
    const has = (s) => (x, y) => s.tiles.has(id(x, y));
    const newSet = (z) => { const s = { q: z, tiles: new Map() }; sets.push(s); return s; };
    function drop(s) {
      for (const t of s.tiles.values()) { spareLayers.push(t.layer); t.layer = -1; }
      s.tiles.clear(); sets = sets.filter((o) => o !== s); if (up === s) up = null; if (goal === s) goal = null;
    }
    S.clear = () => { sets = []; up = goal = null; spareLayers = Array.from({ length: layers }, (_, i) => layers - 1 - i); for (const a of reads) a.tiles = []; S.covered = false; };
    S.release = () => { free(); w = h = layers = 0; S.clear(); };
    S.lost = () => { tex = null; prog = null; scratch = []; todo = []; small = null; reads = []; spare = []; w = h = layers = 0; S.clear(); };
    // the block of tiles of set s that the view needs; own: a view of the screen's size at the set's own zoom (what a zoom out is heading to)
    function box(s, own) {
      const r = own ? 1 : s.q / q, bw = w * r, bh = h * r;
      if (own || s.q === q) return cover(Math.round(turn * s.q - bw / 2), Math.round(pitch * s.q - bh / 2), Math.round(bw), Math.round(bh));
      return cover(turn * s.q - bw / 2, pitch * s.q - bh / 2, bw, bh);
    }
    // a free layer; when there is none, that of the tile furthest from the view that no set needs now. -1: all are needed
    function layer() {
      if (spareLayers.length) return spareLayers.pop();
      let worst = null, from = null, far = 0;
      for (const s of sets) { const b = box(s, s === goal && goingOut), mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2;
        for (const t of s.tiles.values()) { if ((s === up || s === goal) && t.x >= b.x0 && t.x <= b.x1 && t.y >= b.y0 && t.y <= b.y1) continue;
          const d = (s === up || s === goal ? 0 : 1e6) + Math.abs(t.x - mx) + Math.abs(t.y - my) * 4; if (d > far) { far = d; worst = t; from = s; } } }
      if (!worst) return -1;
      const l = worst.layer; worst.layer = -1; from.tiles.delete(id(worst.x, worst.y)); return l;
    }
    // a zoom out can uncover a longer run than the drawing targets hold: as few pieces of it as fit
    function pieces(r) {
      const out = [];
      for (let y = r.y0; y <= r.y1; y += rows) for (let x = r.x0; x <= r.x1; x += cols) out.push({ x0: x, x1: Math.min(r.x1, x + cols - 1), y0: y, y1: Math.min(r.y1, y + rows - 1) });
      return out;
    }
    // draw one run of set s; false when the store is full
    function fill(s, r) {
      if (r.x1 - r.x0 >= cols) r = { ...r, x1: r.x0 + cols - 1 }; if (r.y1 - r.y0 >= rows) r = { ...r, y1: r.y0 + rows - 1 };
      const k = S.k, tall = r.x0 === r.x1, t = scratch[tall ? 0 : 1], rw = (r.x1 - r.x0 + 1) * TW, rh = (r.y1 - r.y0 + 1) * TH, got = [];
      for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
        const l = layer(); if (l < 0) { for (const g of got) spareLayers.push(g.layer); short = true; return false; }
        got.push({ x, y, layer: l, dist: null });
      }
      const ww = rw + 2 * PAD, hh = rh + 2 * PAD;
      draw.scene({ ...S.v, heading: a0 + (r.x0 * TW + rw / 2) / s.q, pitch: (r.y0 * TH + rh / 2) / s.q, W: ww / k.s, H: hh / k.s, hfov: ww / s.q },
        { fbo: t.fbo, w: ww, h: hh, s: k.s, ppr: s.q / k.s });
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, TW + 2, TH + 2);
      for (const g of got) {
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, g.layer);   // (no invalidate here: some drivers then drop every layer)
        draw.finish(t, (g.x - r.x0) * TW + PAD - 1, (g.y - r.y0) * TH + PAD - 1);
        s.tiles.set(id(g.x, g.y), g);
      }
      S.stats.tiles += got.length; S.drew = true;
      askDistances(got, r, t, rw, rh); S.stats.fills++;
      return true;
    }
    // Distances come back from the GPU a few frames later, without making the page wait for them
    function askDistances(tiles, r, t, rw, rh) {
      const sw = rw / STEP, sh = rh / STEP, bytes = sw * sh * 4;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.fbo); gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, small.fbo);
      gl.blitFramebuffer(PAD, PAD, PAD + rw, PAD + rh, 0, 0, sw, sh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, small.fbo); gl.readBuffer(gl.COLOR_ATTACHMENT0);
      const i = spare.findIndex((o) => o.bytes === bytes); let b = i < 0 ? null : spare.splice(i, 1)[0];
      if (!b) { b = { bytes, buf: gl.createBuffer() }; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b.buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ); }
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b.buf); gl.readPixels(0, 0, sw, sh, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      reads.push({ b, tiles, r, sw, sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) }); gl.flush();
    }
    // take in what has arrived; true when nothing is on its way any more and something came
    S.collect = () => {
      let came = false;
      while (reads.length) {
        const a = reads[0], st = gl.clientWaitSync(a.sync, 0, 0); if (st === gl.TIMEOUT_EXPIRED) return false;
        reads.shift(); gl.deleteSync(a.sync); spare.push(a.b); if (spare.length > 8) gl.deleteBuffer(spare.shift().buf);
        const live = a.tiles.filter((t) => t.layer >= 0); if (!live.length) continue;
        const buf = new Uint8Array(a.b.bytes); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, a.b.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, buf); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        for (const t of live) t.dist = { buf, sw: a.sw, ox: (t.x - a.r.x0) * TW / STEP, oy: (t.y - a.r.y0) * TH / STEP };
        came = true;
      }
      return came;
    };
    S.waiting = () => reads.length;
    // metres to the ground in a direction; Infinity: sky; NaN: not drawn, or not back from the GPU yet
    S.distance = (az, alt) => {
      if (!up || lastHeading == null) return NaN;
      const x = Math.floor((turn + angDiff(az, lastHeading)) * up.q), y = Math.floor(alt * up.q), tx = Math.floor(x / TW), ty = Math.floor(y / TH);
      const t = up.tiles.get(id(tx, ty)), d = t && t.dist; if (!d) return NaN;
      const i = ((d.oy + Math.floor((y - ty * TH) / STEP)) * d.sw + d.ox + Math.floor((x - tx * TW) / STEP)) * 4, e = d.buf[i] * 65536 + d.buf[i + 1] * 256 + d.buf[i + 2];
      return e >= FAR_CODE ? Infinity : e / (FAR_CODE - 1) * GL_FAR;
    };
    // up to n missing runs of block b; true when the block is complete
    function complete(s, b, n) {
      const m = runs(b, has(s)), mid = b.x0 + b.x1, off = (r) => Math.abs(r.x0 + r.x1 - mid);
      if (m.length > n) m.sort((r, o) => off(r) - off(o));   // the middle first: zooming in, the sides may be out of sight before their turn comes
      for (const r of m.slice(0, n)) if (!fill(s, r)) return false;
      return m.length <= n && !runs(b, has(s)).length;
    }
    // The picture of view v, from tiles. k: pixel sizes; list: everything besides direction and zoom that the picture depends on.
    // drawn: this very picture is on the canvas already, drawn straight.
    // 'shown': it is on the canvas, sharp or on its way to it (S.settled says which); 'not yet': some tiles were drawn, not enough to show; 'direct': draw this frame yourself
    S.frame = (v, k, list, still, drawn) => {
      let same = key.length === list.length; for (let i = 0; same && i < list.length; i++) same = key[i] === list[i];
      size(k.bw, k.bh); S.k = k; S.v = v; S.settled = false;
      const z = k.ppr * k.s;
      if (!same) { key = list.slice(); S.clear(); a0 = v.heading; turn = 0; lastHeading = v.heading; q = z; zoom = 1; pace = 0; }
      const d = angDiff(v.heading, lastHeading), moved = z !== q; lastHeading = v.heading;
      turn += d; if (d) dirX = d > 0 ? 1 : -1; if (v.pitch !== pitch) dirY = v.pitch > pitch ? 1 : -1; pitch = v.pitch;   // counted on past 360 degrees, so there is no seam
      if (moved) zoom = z > q ? 1 : -1;
      pace = still ? 0 : pace * 0.6 + Math.log(z / q) * 0.4; q = z;   // how fast the lens moves, a frame
      if (!same && !still) return 'direct';               // the eye or the light is moving: no tile would last longer than this frame
      if (!up && moved && !still) return 'direct';        // zooming with nothing to scale: tiles for this very zoom would be out of date by the next frame
      const exact = sets.find((s) => s.q === q);
      if (!up && !drawn && (still || (beat = !beat))) return 'direct';   // nothing to show yet: the straight draw comes first, and a frame that has one has no time for many tiles
      const got = up && up === exact ? turned() : zoomed(exact, still);
      S.covered = got === 'shown'; return got;
    };
    // a turn at the zoom of the tiles: what is missing comes in at once
    function turned() {
      if (goal && goal !== up) drop(goal); goal = null;
      if (!complete(up, box(up), 9)) return 'direct';
      S.settled = true; return 'shown';
    }
    // another zoom than that of the tiles: show those, scaled, and draw the next ones meanwhile
    function zoomed(exact, still) {
      const fast = Math.abs(pace) * (cols + 2) > 0.2, n = still || fast ? 2 : 1;   // runs a frame
      const want = still || !up ? q : aimZoom(q, up.q, goal ? goal.q : 0, zoom, Math.exp(Math.abs(pace) * (cols + 2) / n));
      if (goal && goal.q !== want) drop(goal);
      goingOut = zoom < 0 && want < q; short = false;
      if (want) {
        goal = goal || exact || newSet(want);
        if (complete(goal, box(goal, goingOut), n)) { const old = up; up = goal; goal = null; if (old && old !== up) drop(old); S.settled = up.q === q; }
      }
      if (short && up) drop(up);                            // no room for both: the old ones give way, or the new ones would never be ready
      if (!up) return still && !short ? 'not yet' : 'direct';
      // the edges of the picture on screen, where a zoom out or a turn uncovers them
      const m = runs(box(up), has(up)); if (m.length > 4) return 'direct';
      for (const r of m) for (const p of pieces(r)) if (!fill(up, p)) { if (goal) drop(up); return 'direct'; }
      return m.length && runs(box(up), has(up)).length ? 'direct' : 'shown';
    }
    // rowsFirst: the strip above comes first (a landing looks up next).
    // one run beyond the view: along the turn first, then the other side, as far as the store allows, then above and below. False: nothing left
    S.ahead = (rowsFirst) => {
      if (!up || up.q !== q || goal) return false;
      const b = box(up), n = b.y1 - b.y0 + 1, room = Math.floor((layers - (b.x1 - b.x0 + 1) * (n + 2)) / n), front = Math.ceil(room * 0.6), back = room - front;
      const side = (dir, far) => {
        for (let i = 1; i <= far; i++) { const x = dir > 0 ? b.x1 + i : b.x0 - i, r = runs({ x0: x, x1: x, y0: b.y0, y1: b.y1 }, has(up))[0]; if (r) return r; }
        return null;
      };
      const row = (y) => (Math.abs((y + .5) * TH / up.q) < 1.6 ? runs({ x0: b.x0, x1: b.x1, y0: y, y1: y }, has(up))[0] : null);
      const above = b.y1 + 1, below = b.y0 - 1, first = dirY > 0 ? above : below;
      const r = (rowsFirst && row(above)) || side(dirX, Math.min(1, front)) || row(first) || side(dirX, front) || side(-dirX, back) || row(above + below - first);
      return !!r && fill(up, r);
    };
    // lay the tiles out on the canvas: one texture read per pixel
    S.show = () => {
      if (!prog) program();
      const exact = up.q === q, r = q / up.q, b = box(up), whole = exact ? Math.round : (x) => x, ox = whole(turn * q - w / 2), oy = whole(pitch * q - h / 2);
      let n = 0;
      for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
        const t = up.tiles.get(id(x, y)); quad[n * 3] = x * TW * r - ox; quad[n * 3 + 1] = y * TH * r - oy; quad[n * 3 + 2] = t.layer; n++;
      }
      at = exact ? { heading: a0 + (ox + w / 2) / q, pitch: (oy + h / 2) / q } : { heading: S.v.heading, pitch: S.v.pitch };
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.useProgram(prog); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.uniform1i(U.uTiles, 0);
      gl.uniform2f(U.uScreen, w, h); gl.uniform2f(U.uSize, TW * r, TH * r); gl.uniform1f(U.uExact, exact ? 1 : 0);
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, quads); gl.bufferSubData(gl.ARRAY_BUFFER, 0, quad, 0, n * 3);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.bindVertexArray(null);
      S.stats.slid++; if (!exact) S.stats.scaled++;
    };
    // the direction the picture on screen really has: whole pixels, at most half a pixel from the one asked for
    S.origin = () => at;
    S.scale = () => (up ? q / up.q : 0);                 // how much the tiles on screen are stretched
    S.megabytes = () => (layers * (TW + 2) * (TH + 2) * 4 + scratch.reduce((a, t) => a + t.w * t.h * 12, 0)) / 1048576;
    return S;
  }
  return { create, cover, runs, aimZoom, TW, TH };
})();
