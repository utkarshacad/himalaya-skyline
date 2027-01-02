// The painted panorama (?paint, a test version): any place, painted on the device from its heights, once; then only the light moves.
// The circle is cut into square pieces of 512 dots, like a map, at up to five levels of closeness. Each piece is painted ONCE, by the
// shaders in src/paint-shaders.js, and kept in four layers: how it looks in the sun, how it looks in the shade, which way the ground
// leans, and when the sun reaches and leaves it. A frame lays the pieces out and works the light out over them, so turning, zooming
// and moving the sun never paint anything again.
//   S.begin(def) -> { land(vp), aim(az, pitch) }   a place is being built (src/game.js): what is needed is prepared, and painted ahead of the dive
//   PanoPaint.create(gl) -> S      S.start() load and begin   S.frame(v, w, h, scale, alpha) draw into the bound target
//   S.work(gentle) paint a little more, true if the picture changed   S.open(v) true once view v can be shown   S.release()  S.lost()
// GLPano (src/pano.js) decides when it is shown. It draws in GLPano's context and leaves the drawing state as it found it.
const PanoPaint = (() => {
  const TAU = 2 * Math.PI, RAD = Math.PI / 180, N13 = 256 * 2 ** 13;
  // the place on the easel. begin() fills it in: where its two sheets of heights start (zoom 13 pixels), how wide their dots are (m),
  // its snow line and tree line, and the eye above the ground (m). Nothing of it is made by hand or beforehand
  const NEAR = 1536, FAR = 1024;
  const PLACE = { id: '', lat: 0, lon: 0, eyeAdd: 12, near: [0, 0, NEAR], far: [0, 0, FAR], cells: { near: 17, far: 136 }, snow: 5500, tree: 4000, green: .84, ground: 4000, ledge: null };
  const DEC = .64 * RAD;                                  // every place is painted for the sun of 22 September (owner, 2 Jan 2027: one rule, not today's date)
  const PX0 = 2400 / (74 * RAD) * 2532 / 1400;            // dots of the painting in one radian: the size its brush strokes are measured in
  const Q = 512, EDGE = 2, M = 64;                        // dots across a piece; its border; the land around it the brush may look at
  const RING = 5, ROWS = 2, P0 = Q * RING / TAU;          // the roughest level: five pieces round, two up, so ten hold the whole circle
  const TOP = 1.165, LO = TOP - ROWS * Q / P0;            // height angles the pieces cover
  const STROKE = 2;                                       // one brush for every level: a sharper copy shows the same strokes, only finer
  const MID = 2, CLIMB = 300;                             // the level the climb and the contours read; how far up the second painting was made (m)
  const SKY = [-.14, 1.5];                                // and the sky
  const WAIT_MS = 7000, FADE_MS = 700, RISE = 150, REST_MS = 250;   // longest wait at the first look; its fade; metres of climb over which it gives way; a stop that long is painted anew
  const pixelOf = (p) => [(p.lon + 180) / 360 * N13, (1 - Math.asinh(Math.tan(p.lat * RAD)) / Math.PI) / 2 * N13];
  const mod = (a, n) => ((a % n) + n) % n;
  const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ---- the light, hour by hour: which sky, the colour of sun, shade, haze and mist, and how strong the beams are ----
  const KEYS = [
    { h: 6.50, sky: [1, 0, 0, 0, 0], tint: '#c6cae2', cool: '#8d93b8', castK: .86, castFar: .55, form: '#98a1c4', formK: .5, key: '#ffe2bd', keyK: .30,
      add: .10, far: .9, haze: '#c9c6d2', hazeK: .34, mist: '#b9bccb', mistK: 1, ray: 0, dust: 0, warm: .25, rim: .2 },
    { h: 6.95, sky: [1, 0, 0, 0, 0], tint: '#ffffff', cool: '#8d93b8', castK: .86, castFar: .36, form: '#98a1c4', formK: .5, key: '#ffe2bd', keyK: .34,
      add: .16, far: 1, haze: '#e9d3bf', hazeK: .34, mist: '#cbc8ca', mistK: 1, ray: 1, dust: 1, warm: 1, rim: 1 },
    { h: 8.10, sky: [.42, .58, 0, 0, 0], tint: '#ffffff', cool: '#939bbf', castK: .80, castFar: .78, form: '#98a1c4', formK: .6, key: '#ffe9cc', keyK: .32,
      add: .15, far: .35, haze: '#e2d1c6', hazeK: .42, mist: '#cccaca', mistK: .92, ray: .8, dust: 0.9, warm: .55, rim: .5 },
    { h: 9.50, sky: [0, 1, 0, 0, 0], tint: '#ffffff', cool: '#98a1c4', castK: .74, castFar: 1, form: '#98a1c4', formK: .7, key: '#fff0dc', keyK: .30,
      add: .13, far: 0, haze: '#dccfce', hazeK: .50, mist: '#c9cbcd', mistK: .85, ray: 0, dust: 0.25, warm: .1, rim: 0 },
    { h: 12.0, sky: [0, 0, 1, 0, 0], tint: '#ffffff', cool: '#a3aed0', castK: .64, castFar: 1, form: '#a3aed0', formK: .62, key: '#fdf8ee', keyK: .30,
      add: .09, far: 0, haze: '#e3e1de', hazeK: .44, mist: '#c6cfcd', mistK: .42, ray: 0, dust: 0, warm: 0, rim: 0 },
    { h: 15.5, sky: [0, 0, 0, 1, 0], tint: '#ffffff', cool: '#8f97c0', castK: .68, castFar: 1, form: '#8f97c0', formK: .66, key: '#f6d3ac', keyK: .46,
      add: .10, far: 0, haze: '#ecd8c2', hazeK: .46, mist: '#d3cec0', mistK: .55, ray: 0, dust: 0.1, warm: 0, rim: 0 },
    { h: 17.0, sky: [0, 0, 0, .35, .65], tint: '#ffffff', cool: '#8690ba', castK: .78, castFar: 1, form: '#a99db8', formK: .64, key: '#f1c49f', keyK: .60,
      add: .11, far: 0, haze: '#e7cebb', hazeK: .44, mist: '#cbc6c4', mistK: .70, ray: .5, dust: 0.6, warm: .45, rim: .4 },
    { h: 17.45, sky: [0, 0, 0, .12, .88], tint: '#ffffff', cool: '#828db7', castK: .82, castFar: 1, form: '#b0a0b6', formK: .63, key: '#efbe9a', keyK: .67,
      add: .12, far: .2, haze: '#e4c8b7', hazeK: .43, mist: '#c1c1c7', mistK: .75, ray: .7, dust: 0.7, warm: .7, rim: .7 },
    { h: 17.78, sky: [0, 0, 0, 0, 1], tint: '#ffffff', cool: '#7f8bb4', castK: .86, castFar: 1, form: '#b7a3b4', formK: .62, key: '#eeb995', keyK: .74,
      add: .12, far: 0, haze: '#e2c3b4', hazeK: .42, mist: '#b6bcca', mistK: .80, ray: 0, dust: 0.45, warm: .3, rim: .2 },
    { h: 18.20, sky: [0, 0, 0, 0, 1], tint: '#b9bfdb', cool: '#7681ae', castK: .94, castFar: 1, form: '#9a98b8', formK: .62, key: '#e0a890', keyK: .74,
      add: .06, far: .25, haze: '#a9abc6', hazeK: .40, mist: '#9ea6c0', mistK: .90, ray: 0, dust: 0, warm: 0, rim: 0 }];
  for (const k of KEYS) for (const n in k) if (typeof k[n] === 'string') k[n] = hexRGB(k[n]).map((v) => v / 255);
  function lightAt(h) {
    let i = 0; while (i < KEYS.length - 2 && h > KEYS[i + 1].h) i++;
    const a = KEYS[i], b = KEYS[i + 1], q = Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h))), f = q * q * (3 - 2 * q) * .5 + q * .5, o = {};
    for (const n in a) o[n] = Array.isArray(a[n]) ? a[n].map((v, j) => v + (b[n][j] - v) * f) : a[n] + (b[n] - a[n]) * f;
    return o;
  }
  // the real sun of 22 September over this place, Nepal time
  function sunAt(h) {
    const dec = DEC, a = (h - 12) * 15 * RAD, L = PLACE.lat * RAD;
    const al = Math.asin(Math.sin(L) * Math.sin(dec) + Math.cos(L) * Math.cos(dec) * Math.cos(a));
    const az = mod(Math.atan2(-Math.sin(a) * Math.cos(dec), Math.sin(dec) * Math.cos(L) - Math.cos(dec) * Math.sin(L) * Math.cos(a)), TAU);
    return { az, al, dir: [Math.cos(al) * Math.sin(az), Math.cos(al) * Math.cos(az), Math.sin(al)] };
  }

  // KEYS were painted for the sun of late September at 28 degrees north: the same sun height there tells which of them fits here
  function lightHour(h) {
    const e = sunAt(h).al / RAD, top = sunAt(12).al / RAD, t = step(Math.min(18, top * .5), top, e), eq = Math.min(62, e + (62 - e) * t), s = Math.min(1, Math.max(-1, Math.sin(eq * RAD) / .8846));
    const w = Math.acos(s) / RAD / 15; return h < 12 ? 12 - w : 12 + w * .985;
  }
  // ---- small sheets made on the spot: paper grain, washes, and the spokes of the sunbeams ----
  function noises(n) {
    let s = 7;
    const rnd = () => { s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0; const t = Math.imul(s ^ s >>> 13, 3266489917); return ((t ^ t >>> 16) >>> 0) / 4294967296; };
    const bell = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd()), ease = (v) => v * v * (3 - 2 * v);
    const field = (cells, octs) => {
      const o = new Float32Array(n * n); let amp = 1;
      for (let k = 0; k < octs; k++, amp *= .52) {
        const c = cells << k, g = Float32Array.from({ length: c * c }, bell), u = c / n;
        for (let y = 0; y < n; y++) {
          const j = Math.floor(y * u), sy = ease(y * u - j), a = (j % c) * c, b = ((j + 1) % c) * c;
          for (let x = 0; x < n; x++) {
            const i = Math.floor(x * u), sx = ease(x * u - i), l = i % c, r = (i + 1) % c;
            o[y * n + x] += amp * ((g[a + l] * (1 - sx) + g[a + r] * sx) * (1 - sy) + (g[b + l] * (1 - sx) + g[b + r] * sx) * sy);
          }
        }
      }
      let q = 0; for (const v of o) q += v * v;
      q = Math.sqrt(q / o.length); return o.map((v) => v / q);
    };
    const pack = (...f) => { const o = new Uint8Array(n * n * 4).fill(255);
      f.forEach((a, c) => { for (let i = 0; i < a.length; i++) o[i * 4 + c] = Math.max(0, Math.min(255, 127.5 + a[i] * 31.875)); }); return o; };
    return { hair: pack(field(n / 2, 1), field(n / 4, 2)), wash: pack(field(8, 4), field(8, 4), field(8, 3)) };
  }
  function spokes(n) {
    let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647, o = new Float32Array(n);
    for (let k = 0; k < 64; k++) { const c = r() * n, w = (.8 + r() * 3.8) * n / 360, a = .35 + r() * .65;
      for (let i = 0; i < n; i++) { let d = Math.abs(i - c); d = Math.min(d, n - d); o[i] += a * Math.exp(-(d / w) * (d / w) * 1.4); } }
    return Uint8Array.from(o, (v) => Math.min(1, v) * 255);
  }

  function create(gl) {
    // lift: metres above the hill (0 to CLIMB). lines: height lines, 0 to 1. fx: how strong each effect is. more: numbers a page's own land shader wants
    const S = { state: 'off', more: null, lift: 0, lines: 0, climbing: false, stats: { pieces: 0, frames: 0, size: 0 }, hour: 8, fx: { hollows: 1, soft: .6, grain: 1, relief: 1 } };
    let T = {}, prog = null, land = null, top = null, edges = null, none = null, keep = null, wet = null, dry = null, fbs = null, keepFb = null, desks = new Map(), sky = null, fore = null;
    let building = null, site = {}, coming = null, aimed = null, lead = null, has = new Map(), free = [], job = null, list = null, sig = '', near = 0, deep = 5, touch = false, epoch = 0;
    let from = 0; // from: metres above the viewpoint that the pieces are painted from
    let budget = 5e5, now_ = 0, sync = null, sent = 0, took = 0, sentWork = 0, opened = false, view = null, movedAt = 0;

    // ---- WebGL in short ----
    const compile = (vs, fs) => { const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); }
      Object.keys(PaintGround.ATTRS).forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); return p; };
    function linked(p) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p).map((x) => gl.getShaderInfoLog(x)).join('\n') + gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i), n = a.name.replace('[0]', '');
        u[n] = { at: gl.getUniformLocation(p, n), type: a.type, size: a.size }; }
      return { p, u };
    }
    function tex(fill, filter, wrap = gl.CLAMP_TO_EDGE, mips = false) {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); fill();
      if (mips) gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [['MIN_FILTER', mips ? gl.LINEAR_MIPMAP_LINEAR : filter], ['MAG_FILTER', filter],
        ['WRAP_S', wrap], ['WRAP_T', wrap]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], v);
      return t;
    }
    const store = (levels, format, w, h, filter) => tex(() => gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h), filter);
    function use(P, vals, more = {}) {
      gl.useProgram(P.p); let unit = 0;
      for (const k in P.u) {
        const { at, type, size } = P.u[k], many = type === gl.SAMPLER_2D_ARRAY;
        if (many || type === gl.SAMPLER_2D || type === gl.UNSIGNED_INT_SAMPLER_2D) {
          gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(many ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, more[k] || T[k]); gl.uniform1i(at, unit++); continue;
        }
        const x = k in vals ? vals[k] : site[k]; if (x === undefined) continue;
        if (type === gl.INT) gl.uniform1i(at, x);
        else if (type === gl.FLOAT) { if (size > 1) gl.uniform1fv(at, x); else gl.uniform1f(at, x); } else gl['uniform' + x.length + 'fv'](at, x);
      }
    }
    function into(texs) {
      const f = fbs[texs.length - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      texs.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
      if (texs.length > 1) gl.drawBuffers(texs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    }
    const full = () => { gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    // the drawing state GLPano's own passes start from
    function tidy() {
      gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
      gl.depthFunc(gl.LESS); gl.activeTexture(gl.TEXTURE0);
    }
    const fence = () => { sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); sent = performance.now(); };
    function idle() {                                      // has the graphics card finished what it was last given?
      if (!sync) return true;
      if (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
      gl.deleteSync(sync); sync = null; took = performance.now() - sent; return true;
    }

    // ---- loading: the prepared land, the programs, and the slopes worked out from the heights ----
    const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
    async function buildPrograms(alive) {
      const G = window.GLSL.paint({ PX0, NB: NEAR, FB: FAR }), kpc = gl.getExtension('KHR_parallel_shader_compile');
      const pairs = { sky: [G.FULL, G.SKY], tile: [G.LIGHTV, G.TILE], air: [G.LIGHTV, G.AIR], land: [G.LANDV, G.LAND], mesh: [G.MESHV, G.SPOT], gap0: [G.FULL, G.GAP0], gap: [G.FULL, G.GAP],
        haze: [G.FULL, G.HAZE], lean: [G.FULL, G.LEAN], when: [G.FULL, G.WHEN], paint: [G.FULL, G.PAINT], dab: [G.FULL, G.DAB], fore: [G.FOREV, G.FORE], file: [G.FULL, G.FILE] }, out = {};
      const jobs = Object.entries(pairs).map(([n, s]) => [n, compile(...s)]);   // all at once: the driver works while the map still flies
      for (const [n, p] of jobs) { while (kpc && alive() && !gl.getProgramParameter(p, kpc.COMPLETION_STATUS_KHR)) await nextFrame(); if (!alive()) return null; out[n] = linked(p); }
      return out;
    }
    async function slopes(alive) {                         // in strips, so a phone is never held up for long
      const jobs = [['nA', 'nB', 'nH', PLACE.near[2], { unit: .5, cell: PLACE.cells.near, s1: 1.3, s2: 4.3, s3: 11, big: 2, reach: 90 }],
        ['fA', 'fB', 'fH', PLACE.far[2], { unit: 1, cell: PLACE.cells.far, s1: .55, s2: .8, s3: 1.6, big: 1, reach: 24 }]];
      for (const [a, b, h, w, vals] of jobs) {
        for (const n of [a, b]) T[n] = store(11, gl.RGBA8, w, w, gl.LINEAR);
        for (let y = 0; y < w; y += 256) {
          into([T[a], T[b]]); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.viewport(0, 0, w, w); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, w, 256);
          use(prog.lean, vals, { hs: T[h] }); full(); fence(); tidy();
          do await nextFrame(); while (alive() && !idle());
          if (!alive()) return;
        }
        for (const n of [a, b]) { gl.bindTexture(gl.TEXTURE_2D, T[n]); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
      }
    }
    // when the sun comes and goes, for every spot of both sheets: worked out on the graphics card, in strips
    async function hours(alive) {
      for (const [n, w, grid, wide] of [['nW', NEAR / 2, 2, 0], ['fW', FAR / 2, 16, 1]]) {
        T[n] = store(1, gl.RGBA8, w, w, gl.LINEAR);
        for (let y = 0; y < w; y += 64) {
          into([T[n]]); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.viewport(0, 0, w, w); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, w, 64);
          use(prog.when, { grid, wide, dec: [Math.cos(DEC), Math.sin(DEC)] }); full(); fence(); tidy();
          do await nextFrame(); while (alive() && !idle());
          if (!alive()) return null;
        }
      }
      const w = FAR / 2, px = new Uint8Array(w * w * 4); into([T.fW]); gl.readPixels(0, 0, w, w, gl.RGBA, gl.UNSIGNED_BYTE, px); tidy(); return px;
    }
    const heights = (bytes, w, h) => { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      const t = tex(() => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, w, h, 0, gl.RG, gl.UNSIGNED_BYTE, bytes), gl.NEAREST); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); return t; };
    function shape(L) {                                    // the land itself, as rings of heights round the hill
      land = L; T.mesh = heights(L.mesh, L.cols, L.rows);
      const R = new Float32Array(L.rows * 4); for (let j = 0; j < L.rows; j++) R.set([L.rr[j], L.base[j], L.q[j], 0], j * 4);
      T.rings = tex(() => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, L.rows, 1, 0, gl.RGBA, gl.FLOAT, R), gl.NEAREST);
    }
    // for the climb: which spots of the land the hill can see. Read back from the sheet of heights itself
    function sights() {
      const { rows, cols, rr, base, q, stretch: k } = land, e = eyeAt();
      const f = gl.createFramebuffer(), px = new Uint8Array(rows * cols * 4), o = new Uint8Array(rows * cols); const crest = [0, 1, 2, 3].map(() => new Float32Array(cols));
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.mesh, 0);
      gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.deleteFramebuffer(f);
      for (let i = 0; i < cols; i++) {
        const az = i / cols * TAU, lean = k[0] + k[1] * Math.cos(2 * az) + k[2] * Math.cos(az), high = [-9, -9, -9, -9]; let most = -9;
        for (let j = 0; j < rows; j++) {
          const n = (j * cols + i) * 4, d = rr[j] * lean, z = base[j] + (px[n] * 256 + px[n + 1]) * q[j] - d * d * 6.828e-8 - e, f = Math.max(d, 1), y = z / f;
          o[n / 4] = Math.max(0, Math.min(255, 128 + (y - most) * 12800)); if (y > most) most = y;
          for (let u = 0; u < 4; u++) high[u] = Math.max(high[u], (z - u * CLIMB / 3) / f);
        }
        high.forEach((y, u) => { crest[u][i] = Math.atan(y); });
      }
      edges = edges || crest;
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      T.seen = tex(() => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, o), gl.NEAREST);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      T.book = tex(() => gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8UI, RING << MID, 2 * ROWS << MID), gl.NEAREST);
    }
    // the climb and the contours need to know what the hill can see: worked out when first asked for
    S.needLand = () => { if (land && !T.seen) { sights(); tidy(); } };
    async function load(alive) {
      if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no fine colours');
      if (gl.getParameter(gl.MAX_DRAW_BUFFERS) < 5) throw new Error('too few layers at once');
      const [P, A] = await Promise.all([prog || building || (building = buildPrograms(() => !gl.isContextLost())), coming]);
      if (!alive()) return;
      prog = P; none = none || gl.createVertexArray(); fbs = fbs || [0, 1, 2, 3, 4].map(() => gl.createFramebuffer());
      const N = noises(512); for (const n of ['hair', 'wash']) T[n] = tex(() => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, N[n]), gl.LINEAR, gl.REPEAT, true);
      T.ring = tex(() => { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 512, 1, 0, gl.RED, gl.UNSIGNED_BYTE, spokes(512));
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }, gl.LINEAR, gl.REPEAT);
      touch = matchMedia('(pointer: coarse)').matches;
      Object.assign(PLACE, A.place);
      const [u, v] = pixelOf(PLACE), [nx, ny] = PLACE.near, [fx, fy] = PLACE.far;
      site = { uv0: [u - nx, v - ny], fo: [nx - fx, ny - fy], globe: [Math.cos(PLACE.lat * RAD), Math.sin(PLACE.lat * RAD), 0],
        cellN: PLACE.cells.near, snowAt: PLACE.snow, treeAt: PLACE.tree, green: PLACE.green, groundAt: PLACE.ground };
      shape(A.land); T.nH = heights(A.near, NEAR, NEAR); T.fH = heights(A.far, FAR, FAR); T.mS = heights(A.mist, FAR / 4, FAR / 4);
      await slopes(alive); if (!alive()) return; const when = await hours(alive); if (!alive()) return; stamp('light');
      const way = await aimed; if (!alive()) return; PLACE.ledge.head = way.heading; deep = touch ? 4 : 5; skyline();
      S.hour = PaintPrep.hour(way.heading, A, when, sunAt); if (S.onHour) S.onHour(S.hour);
      hills();
      let n = touch ? 46 : 96;                              // 2.7 MB each: a phone keeps the view, the climb and the circle in rough, a laptop the circle
      while (!drawer(n)) n = Math.round(n * .7);
      S.stats.size = n; free = Array.from({ length: n }, (_, i) => i);
      bakeSky(touch ? 2048 : 4096); tidy();
    }

    // ---- the drawer of finished pieces, and the desk a piece is painted on ----
    function drawer(n) {                                   // four sheets a piece, 2.7 MB in all
      while (gl.getError()); const W = Q + 2 * EDGE;
      keep = [W, W, W / 2, W / 2].map((w) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, w, w, n);
        for (const [k, v] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR],
          ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl['TEXTURE_' + k], v);
        return t; });
      if (gl.getError()) { keep.forEach((t) => gl.deleteTexture(t)); keep = null; if (n < 20) throw new Error('not enough graphics memory'); return false; }
      keepFb = gl.createFramebuffer();
      return true;
    }
    // the sheets a piece is painted on. They are put away whenever there is nothing left to paint
    function tools() {
      if (wet) return;
      wet = [0, 1, 2, 3, 4].map(() => { const t = store(10, gl.RGBA8, Q + 2 * M, Q + 2 * M, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; });
      dry = [0, 1, 2, 3].map(() => store(1, gl.RGBA8, Q + 2 * EDGE, Q + 2 * EDGE, gl.NEAREST));
      makeFront();
    }
    function putAway() {
      if (!wet) return;
      [...wet, ...dry, ...Object.values(fore.layers)].forEach((t) => gl.deleteTexture(t)); desks.forEach(dropDesk); desks = new Map();
      gl.deleteBuffer(fore.b); gl.deleteVertexArray(fore.va); wet = dry = fore = null;
    }
    const dropDesk = (o) => { [o.spot, ...o.g].forEach((t) => gl.deleteTexture(t)); gl.deleteRenderbuffer(o.dep); gl.deleteFramebuffer(o.f); };
    function depthTarget(t, w, h) {
      const f = gl.createFramebuffer(), dep = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, dep); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, dep); return { f, dep };
    }
    // room for one piece plus the land around it that decides its mist and strokes. One per level, the two newest are kept
    function desk(P) {
      let s = desks.get(P); if (s) { desks.delete(P); desks.set(P, s); return s; }
      const k = P / PX0, up32 = (x) => Math.ceil(x / 32) * 32, mx = up32(M + 80 * Math.max(1, k)), mb = up32(M + 512 * k), w = Q + 2 * mx, h = Q + M + mb;
      const spot = store(1, gl.RG32UI, w, h, gl.NEAREST);
      s = { w, h, mx, mb, spot, g: [0, 1].map(() => store(1, gl.RG16F, w, h, gl.LINEAR)), ...depthTarget(spot, w, h) };
      desks.set(P, s); if (desks.size > (touch ? 1 : 2)) { const [p, o] = desks.entries().next().value; dropDesk(o); desks.delete(p); }
      return s;
    }
    // which spot of the land every dot looks at. cam: middle azimuth, middle height angle, dots per radian
    const eyeAt = (up) => land.ground + PLACE.eyeAdd + from + (up ? CLIMB : 0);
    function spots(f, w, h, cam, half, eye) {
      const c0 = Math.floor((cam[0] - half) / TAU * land.cols), n = Math.ceil(half / Math.PI * land.cols) + 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.depthMask(true); gl.clearBufferuiv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
      use(prog.mesh, { cam, box: [w, h], eye, c0, lean: land.stretch }); gl.bindVertexArray(none);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (n + 1), land.rows - 1); gl.disable(gl.DEPTH_TEST); return n;
    }
    // how high the land stands all the way round, so pieces of empty sky are never painted
    function skyline() {
      const w = 1024, ppr = w / TAU, h = Math.ceil((TOP - LO) * ppr), t = store(1, gl.RG32UI, w, h, gl.NEAREST), d = depthTarget(t, w, h), buf = new Uint32Array(w * h * 4);
      spots(d.f, w, h, [Math.PI, LO + h / 2 / ppr, ppr, 0], Math.PI, eyeAt()); gl.readPixels(0, 0, w, h, gl.RGBA_INTEGER, gl.UNSIGNED_INT, buf);
      top = new Float32Array(w).fill(LO);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (buf[(y * w + x) * 4] || buf[(y * w + x) * 4 + 1]) top[x] = LO + (y + 3) / ppr;
      gl.deleteTexture(t); gl.deleteFramebuffer(d.f); gl.deleteRenderbuffer(d.dep);
    }
    function hills() {
      const w = top.length; T.hills = store(1, gl.R16F, w, 1, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);   // so a place not painted yet lies in mist
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, 1, gl.RED, gl.FLOAT, top);
    }
    function bakeSky(w) {                                  // how thick each wash of the sky lies, once; the hour colours it
      const h = Math.round(w * (SKY[1] - SKY[0]) / TAU);
      sky = store(1, gl.RGBA16F, w, h, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      into([sky]); gl.viewport(0, 0, w, h); use(prog.sky, { b0: [...SKY, 0, 0], box: [w, h] }); full();
    }

    // the ground in front, over one piece: drawn on its own sheets, twice as fine, and laid over the strokes in the last step
    function makeFront() {
      const g = PaintGround.build(PLACE.ledge), b = gl.createBuffer(), va = gl.createVertexArray(), W = 2 * (Q + 2 * EDGE); let at = 0;
      gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, g.data, gl.STATIC_DRAW);
      Object.values(PaintGround.ATTRS).forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, PaintGround.STRIDE * 4, at * 4); at += n; });
      gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
      const [fa, fb, fc, fd] = [0, 1, 2, 3].map(() => store(1, gl.RGBA8, W, W, gl.LINEAR));
      fore = { b, va, W, count: g.count, layers: { fa, fb, fc, fd } };
    }
    function drawFront(P, az, alt) {
      const { W, va, count, layers } = fore; let sunUp = 12, sunGone = 12;   // when the sun reaches and leaves the spot itself
      const over = (h) => { const q = sunAt(h); return q.al > Math.max(.01, S.skylineAt(q.az)); };
        while (sunUp > 5.8 && over(sunUp - .05)) sunUp -= .05; while (sunGone < 18.2 && over(sunGone + .05)) sunGone += .05;
      into(Object.values(layers)); gl.viewport(0, 0, W, W); for (let i = 0; i < 4; i++) gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0]);
      use(prog.fore, { cam: [az, alt, P, 0], dots: [Q + 2 * EDGE, Q + 2 * EDGE], z0: 1, eyeH: PaintGround.EYE,
        cover: PLACE.ledge.cover, grassy: PLACE.ledge.grass, fresh: PLACE.ledge.green,
          face_: [Math.sin(PLACE.ledge.head), Math.cos(PLACE.ledge.head)], day: [(sunUp - 5.8) / 6.8, (sunGone - 11.4) / 6.8] });
      gl.bindVertexArray(va); gl.drawArrays(gl.TRIANGLES, 0, count); gl.bindVertexArray(none);
    }

    // a finished piece goes into its drawer: two sheets as they are, two half as fine
    function file(lay, P, from) {
      gl.disable(gl.BLEND);
      for (const fine of [1, 0]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, keepFb); const o = fine ? 0 : 2, w = (Q + 2 * EDGE) / (fine ? 1 : 2);
        for (const i of [0, 1]) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, keep[o + i], 0, lay);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.viewport(0, 0, w, w); use(P, { fine }, from); full();
      }
    }
    // ---- painting one piece, as a list of small steps; each tells about how much work it was ----
    function* inStrips(H, cost, draw) {
      for (let y = 0; y < H;) { const k = Math.min(H - y, Math.max(16, Math.round(now_ / H / cost)));
        gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, H, k); draw(); gl.disable(gl.SCISSOR_TEST); y += k; yield k * H * cost; }
    }
    function* paint(lay, P, X, Y, up) {                    // up: from CLIMB metres higher, without the stones at your feet
      tools();
      const s = desk(P), { w, h, mx, mb } = s, box = [w, h], z = PX0 / P, z0 = Math.max(STROKE, 2 ** Math.floor(Math.log2(z) + .5)), A = w * h, W = Q + 2 * M;
      const cam = [(X * Q - mx + w / 2) / P, LO + (Y * Q - mb + h / 2) / P, P, 0], eye = eyeAt(up), n = spots(s.f, w, h, cam, w / 2 / P + .01, eye);
      yield 2e4 + n * 90;
      let [cur, nxt] = s.g;
      const go = (p, vals, more) => { into([nxt]); gl.viewport(0, 0, w, h); use(p, vals, { spot: s.spot, gap: cur, ...more }); full(); [cur, nxt] = [nxt, cur]; };
      go(prog.gap0, { s: z });
      for (let st = 1; st < 512 / z; st *= 2) { go(prog.gap, { s: z, st }); yield A * .02; }
      for (const q of [1, 5]) { go(prog.haze, { s: z, st: q > 1 ? Math.max(1, Math.round(q / z)) : 1, first: q === 1 ? 1 : 0 }); yield A * .15; }
      const U = { cam, box, off: [mx - M, mb - M], z0, mode: 2, busy: 1, inkK: .9, aoK: S.fx.hollows, relief: S.fx.relief, grainK: S.fx.grain, size: .8,
        Sa: sunAt(11.5).dir, S1: sunAt(9.2).dir, S2: sunAt(15.6).dir,
        eye, pb: [W, W], at: [EDGE - M, EDGE - M] };
      yield* inStrips(W, 1, () => { into(wet); gl.viewport(0, 0, W, W); use(prog.paint, U, { spot: s.spot, gap: cur }); full(); });
      gl.activeTexture(gl.TEXTURE0); for (const t of wet) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); }
      yield 4e4;
      const [a, b, c, d, e] = wet, K = Q + 2 * EDGE, front = !up && !from && LO + Y * Q / P < PaintGround.TOP;
      if (front) { drawFront(P, (X + .5) * Q / P, LO + (Y + .5) * Q / P); yield 1.5e5; }
      yield* inStrips(K, 1.2, () => {
        into(dry); gl.viewport(0, 0, K, K); use(prog.dab, { ...U, front: front ? 1 : 0 }, { spot: s.spot, a, b, c, d, e, ...fore.layers }); full();
      });
      if (S.onPiece) S.onPiece(dry);                       // the baker (tools/paint/) takes it from here
      file(lay, prog.file, { a: dry[0], b: dry[1], c: dry[2], d: dry[3] });
    }

    // ---- which pieces are wanted. A piece is named level/column/row ----
    function empty(n, i, j) {                              // nothing but sky in it
      const c = RING << n, a = Math.floor(mod(i, c) / c * 1024) - 1, b = Math.ceil((mod(i, c) + 1) / c * 1024) + 1, y = LO + j * Q / (P0 * 2 ** n);
      for (let x = a; x <= b; x++) if (top[mod(x, 1024)] > y) return false;
      return true;
    }
    const raised = () => S.lift > 0 || S.lines > 0 || !!S.more;   // the painting lies on the land itself, not on the sky's ball
    function range(n, more = 0) {
      const v = view, P = P0 * 2 ** n, w = v.W / 2 / v.ppr * (1 + more), h = v.H / 2 / v.ppr * (1 + more * .3), last_ = ROWS * 2 ** n - 1, row = (y) => Math.floor((y - LO) * P / Q);
      return [Math.floor((v.heading - w) * P / Q), Math.floor((v.heading + w) * P / Q), Math.max(0, row(v.pitch - h)), Math.min(last_, row(v.pitch + h))];
    }
    function cells(n, more) {                              // the ones in view (and `more` around it), middle first
      const [i0, i1, j0, j1] = range(n, more), c = RING << n, k = P0 * 2 ** n / Q, ci = view.heading * k - .5, cj = (view.pitch - LO) * k - .5, o = [], seen = new Set();
      for (let i = i0; i <= Math.min(i1, i0 + c - 1); i++) for (let j = j0; j <= j1; j++) {
        const k = empty(n, i, j) ? '' : [n, mod(i, c), j].join('/'); if (k && !seen.has(k)) { seen.add(k); o.push([Math.hypot(i - ci, j - cj), k]); }
      }
      return o.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    }
    function above() {                                     // the pieces of the second painting this height looks at
      const [i0, i1, , j1] = range(MID), c = RING << MID, o = [], y = view.pitch - view.H / 2 / view.ppr - .16 * Math.max(0, 1 - S.lift / CLIMB);
      const j0 = Math.max(0, Math.floor((y - LO) * P0 * 2 ** MID / Q));
      for (let j = j1; j >= j0; j--) for (let i = i0; i <= i1; i++) { const k = ['u' + MID, mod(i, c), j].join('/'); if (LO + j * Q / (P0 * 2 ** MID) < .3) o.push(k); }
      return o;
    }
    function level() {
      let n = 0; while (n < deep && P0 * 2 ** n < view.dots * (touch ? .75 : .9)) n++;
      while (n > 0 && cells(n).length + (touch ? cells(0).length : 0) > S.stats.size * (touch ? .95 : .5)) n--;
      return raised() || S.climbing ? Math.min(n, MID) : n;
    }
    // everything worth having, best first; never more than the drawer holds, so nothing is thrown away only to be painted again
    function plan() {
      const n = level(), calm = performance.now() - movedAt > 1500, s = [n, calm, S.lift > 0 || S.climbing, ...range(n), ...range(0)].join(); if (list && sig === s) return list;
      sig = s; near = n; const out = new Set(), size = S.stats.size, add = (a) => a.forEach((k) => out.size < size - 1 && out.add(k));
      add(cells(0)); add(cells(n)); if (S.lift > 0 || S.climbing) add(above()); add(cells(0, 1e3)); add(cells(n, .4)); if (touch) return (list = [...out]);
      const fits = (a) => a.filter((q) => !out.has(q)).length < size - out.size;
      let k = n; while (k > 0 && !fits(cells(k, 1e3))) k--;
      add(cells(k, 1e3));                                  // the whole circle as sharp as the drawer can hold: turning back never paints again
      if (n < deep && calm) add(cells(n + 1, -.45));       // and, at rest, the next step closer
      return (list = [...out]);
    }
    function next() {
      const l = plan(), wait = l.filter((q) => !has.has(q));
      const k = wait[0]; if (k === undefined) return null;
      if (!free.length) {
        const want = new Set(l); let old = null; for (const [q, t] of has) if (!want.has(q) && (!old || t.used < old[1].used)) old = [q, t];
        if (!old) return null;
        has.delete(old[0]); free.push(old[1].lay);
      }
      const at = free.pop(), up = k[0] === 'u', [n, i, j] = k.slice(up ? 1 : 0).split('/').map(Number), t = { lay: at, born: 0, used: performance.now() }; has.set(k, t);
      return { k, t, it: paint(at, P0 * 2 ** n, i, j, up) };
    }
    // a little painting between two frames, as much as the graphics card managed last time without falling behind
    S.work = (gentle) => {
      if (S.state !== 'ready' || !view || gl.isContextLost() || !idle()) return false;
      if (goal !== from && S.shown) { if (performance.now() - goalAt < REST_MS) return false; raise(); return true; }
      if (sentWork) budget = Math.max(opened ? 2e4 : 2e5, Math.min(4e6, budget * (took < 20 ? (opened ? 1.35 : 2) : took < 30 ? 1 : took < 45 ? .75 : .5)));
      sentWork = 0; now_ = budget * (gentle ? .3 : 1);
      if (job && !plan().includes(job.k)) { has.delete(job.k); free.push(job.t.lay); job = null; }
      let did = 0, landed = false;
      while (did < now_) {
        job = job || next(); if (!job) { if (performance.now() - movedAt > 1500) putAway(); break; }
        const r = job.it.next(); if (!r.done) { did += r.value; continue; }
        job.t.born = performance.now(); S.stats.pieces++; job = null; landed = true;
        if (cells(0).every((k) => has.has(k) && has.get(k).born)) stamp('rough'); if (S.inView()) stamp('sharp');
      }
      if (did) { sentWork = did > now_ * .8 && !gentle ? 1 : 0; fence(); }
      tidy(); return landed;
    };

    // ---- a frame ----
    // the best finished piece for a place: itself, else a rougher one that holds it
    function best(n, i, j, from = n) { for (let k = from; k >= 0; k--) { const t = has.get([k, i >> n - k, j >> n - k].join('/')); if (t && t.born) return { t, k }; } return null; }
    function hourLight(v, scale, w, h) {
      const clock = S.hour, sun = sunAt(clock), H = lightHour(clock), K = lightAt(H), s = sun.dir, sunUp = S.sunUp;
      return { ...K, sk: K.sky, cam: [v.heading, v.pitch, v.ppr * scale, 0], box: [w, h], hour: clock, S: s, sunp: [...(S.spot || [sun.az * PX0, -sun.al * PX0]), 0, 0], mode: 2, grain: 1.3,
        up: sunUp(H), th: .40 * s[2] + .055 + .17 * step(10.5, 13.5, H) * step(16.8, 15.5, H),
        noon: .42 + (.16 - .42) * step(10.5, 13, H) * step(17.2, 16, H), softK: S.fx.soft, relief: S.fx.relief, gr: Math.log2(PX0 / (v.ppr * scale)), b0: [...SKY, 0, 0] };
    }
    function look(v, scale) {                              // takes the view over; the pieces are planned from it
      const n = { heading: v.heading, pitch: v.pitch, ppr: v.W / v.hfov, W: v.W, H: v.H, dots: v.W / v.hfov * Math.min(scale, touch ? 2.5 : Math.max(1, Math.sqrt(3.4e6 / (v.W * v.H)))) };
      if (!view || ['heading', 'pitch', 'ppr', 'W', 'H'].some((k) => view[k] !== n[k])) movedAt = performance.now();
      view = n;
    }
    // how much of the picture GLPano should take from here: -1 not yet (wait for it), 0 none, 1 all. up: metres above the ground eye
    let share = 0, askedAt = 0, stepAt = 0, goal = 0, goalAt = 0;
    S.shown = S.easing = false;
    S.share = (v, off, up) => {
      S.shown = S.easing = false; if (!PLACE.id || v.place !== PLACE.id || S.state === 'failed') { share = askedAt = 0; return 0; }
      const t = performance.now(); if (!askedAt) { askedAt = t; stamp('dive'); }
      S.shown = !off; if (up !== goal) { goal = up; goalAt = t; }
      const ready = S.open(v, Math.min(2.5, v.dpr || 1));
      if (!ready) stepAt = 0;
      if (!ready) return !off && !share && t - askedAt < WAIT_MS ? -1 : 0;
      const to = off ? 0 : 1; if (!share && !off && t - askedAt < WAIT_MS) share = 1;   // it came in time: no fade
      const d = stepAt ? Math.min(.1, (t - stepAt) / FADE_MS) : 0; share = to > share ? Math.min(to, share + d) : Math.max(to, share - d); stepAt = t;
      S.easing = share !== to; return share * Math.max(0, 1 - Math.abs(up - from) / RISE);
    };
    // the eye has come to rest at another height: the same land, sun hours and rules, painted again from there
    function raise() {
      from = goal; job = list = null; opened = false; share = stepAt = 0; has = new Map(); free = Array.from({ length: S.stats.size }, (_, i) => i);
      for (const k of ['hills', 'seen', 'book']) { gl.deleteTexture(T[k]); delete T[k]; }
      edges = null; skyline(); hills(); tidy();
    }
    // true once every piece in view stands, at least in rough
    S.open = (v, scale) => { if (S.state !== 'ready') return false; look(v, scale); return (opened = opened || cells(0).every((k) => { const t = has.get(k); return t && t.born; })); };
    // the steps of the newest place, in ms since it was chosen: what the phone test shows (src/paint-times.js)
    S.times = {}; let t0 = 0; const stamp = (n) => { if (!(n in S.times)) { S.times[n] = Math.round(performance.now() - t0); if (S.onTime) S.onTime(S.times); } };
    // the painting laid over the land itself, for the climb and the contours. The bound target needs a depth sheet
    function landPass(U, sheets, hw, alpha) {
      const cw = RING << MID, ch = ROWS << MID, page = new Uint8Array(cw * ch * 8);
      for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { const f = best(MID, i, j), g = has.get(['u' + MID, i, j].join('/')), n = (j * cw + i) * 4;
        if (f) page.set([f.t.lay + 1, MID - f.k], n); if (g && g.born) { page[n + cw * ch * 4] = g.lay + 1; g.used = performance.now(); } }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.book); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cw, 2 * ch, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, page);
      const half = hw + .01, c0 = Math.floor((view.heading - half) / TAU * land.cols), n = Math.ceil(half / Math.PI * land.cols) + 1;
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
      use(prog.land, { ...U, fade: alpha, layer: 0, c0, lean: land.stretch, eyes: [eyeAt(), eyeAt(1)], eye: eyeAt() + S.lift,
        grid: [P0 * 2 ** MID / Q, LO], lines: S.lines, rise: step(20, 220, S.lift), ...S.more }, sheets);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (n + 1), land.rows - 1); gl.disable(gl.DEPTH_TEST);
    }
    // draws the view over what the bound target holds; alpha: 1 covers it. Returns true while a new piece is still fading in
    S.frame = (v, w, h, scale, alpha) => {
      look(v, scale); plan();
      const now = performance.now(), n = near, U = hourLight(view, scale, w, h), hw = view.W / 2 / view.ppr, hh = view.H / 2 / view.ppr, tp = prog.tile, P = P0 * 2 ** n, c = RING << n;
      let fading = false; S.stats.frames++;
      gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(none);
      use(prog.air, { ...U, bare: raised() ? 0 : 1, fade: alpha, r: [view.heading - hw, view.pitch - hh, view.heading + hw, view.pitch + hh], q: [0, 0, 1, 1] }, { s0: sky, s1: sky });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const sheets = { a: keep[0], b: keep[1], c: keep[2], d: keep[3] }, risen = raised() && T.seen;
      if (risen) landPass(U, sheets, hw, alpha);
      use(tp, { ...U, slide: 0 }, sheets);
      const put = (f, r, i, j, fade) => {
        const g = n - f.k, u = 1 / (1 << g), x = (i & (1 << g) - 1) * u, y = (j & (1 << g) - 1) * u, e = (q) => (EDGE + q * Q) / (Q + 2 * EDGE), a = has.get([f.k, i >> g, (j >> g) + 1].join('/'));
        gl.uniform4f(tp.u.r.at, ...r); gl.uniform4f(tp.u.q.at, e(x), e(y), e(x + u), e(y + u)); gl.uniform1f(tp.u.layer.at, f.t.lay); gl.uniform1f(tp.u.fade.at, fade * alpha);
        gl.uniform1f(tp.u.above.at, a && a.born ? a.lay : -1); gl.uniform1f(tp.u.rimK.at, P0 * 2 ** f.k / (Q + 2 * EDGE)); f.t.used = now; gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      const [i0, i1, j0, j1] = range(n);
      if (risen) {                                         // only the stones at your feet are left to draw, on their way down
        const slide = 1e-5 + S.lift * .03; gl.uniform1f(tp.u.slide.at, slide);
        if (slide < 1.3) for (let i = i0; i <= i1; i++) for (let j = 0; LO + j * Q / P < PaintGround.TOP; j++) { const m = mod(i, c), y = LO + j * Q / P - slide, f = best(n, m, j);
          if (f && y + Q / P > view.pitch - hh) put(f, [i * Q / P, y, (i + 1) * Q / P, y + Q / P], m, j, 1); }
        tidy(); return false;
      }
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const m = mod(i, c), r = [i * Q / P, LO + j * Q / P, (i + 1) * Q / P, LO + (j + 1) * Q / P], f = empty(n, m, j) ? null : best(n, m, j); if (!f) continue;
        const age = f.k === n ? (now - f.t.born) / 260 : 1, under = age < 1 && best(n, m, j, n - 1);
        if (age < 1) fading = true;
        if (under) put(under, r, m, j, 1);
        put(f, r, m, j, under ? step(0, 1, Math.max(.01, age)) : 1);
      }
      tidy(); return fading;
    };

    S.settled = () => S.state === 'ready' && !!view && !job && !plan().some((k) => !has.has(k));
    S.inView = () => S.state === 'ready' && !!view && plan() && cells(near).every((k) => has.has(k) && has.get(k).born);   // everything on the screen, at its full sharpness
    S.canClimb = () => S.inView() && !!T.seen && above().every((k) => (has.has(k) && has.get(k).born));
    S.names = () => [...has].filter(([, t]) => t.born).map(([k]) => k);   // the finished pieces (tests)
    // where the land ends against the sky (height angle), `up` metres above the hill: exact once the land or its edge has been read
    Object.defineProperty(S, 'edge', { get: () => (edges ? `${PLACE.id} ${from} fine` : top ? `${PLACE.id} ${from}` : '') });   // which edge that is: changes with the place and its height
    S.skylineAt = (az, up = 0) => {
      if (!edges && !top) return 0;
      if (!edges) return Math.max(...[-2, -1, 0, 1, 2].map((i) => top[mod(Math.round(az / TAU * 1024) + i, 1024)])) - 2 * TAU / 1024;
      const n = edges[0].length, x = mod(az / TAU, 1) * n, i = Math.floor(x), f = x - i, h = Math.min(2.999, Math.max(0, up / CLIMB * 3)), u = Math.floor(h);
      const at = (e) => e[i % n] * (1 - f) + e[(i + 1) % n] * f; return at(edges[u]) * (1 - h + u) + at(edges[u + 1]) * (h - u);
    };
    S.sunUp = () => { const s = sunAt(S.hour); return step(-.004, .008, s.al - S.skylineAt(s.az)); };   // is it over the ridges, 0 to 1
    S.set = (hour) => { S.hour = hour; };

    // ---- life ----
    // A place is being built. Preparing starts at once; as soon as the way to look is known the view is painted, in small steps, while the map is still up
    S.begin = (def, wait) => {
      S.release(); const mine = ++epoch, alive = () => mine === epoch && !gl.isContextLost(); let ready, turn; t0 = performance.now(); S.times = {}; PLACE.id = def.id; S.state = 'loading';
      aimed = new Promise((r) => { turn = r; }); const near = PaintPrep.tiles(def);
      coming = new Promise((r) => { ready = r; }).then((vp) => PaintPrep.make(vp, near, (n) => alive() && stamp(n)));
      const bad = (e) => { if (mine !== epoch) return; console.warn('painted panorama: ' + e.message); S.release(); S.state = 'failed'; };
      load(alive).then(() => { if (!alive()) return; S.state = 'ready'; ahead(mine); }, bad);
      return { land: (vp) => ready({ lat: vp.lat, lon: vp.lon, eye: vp.eye }), aim: (v) => { if (mine === epoch) { lead = v; turn(v); } } };
    };
    function ahead(mine) {
      if (mine !== epoch || askedAt || !lead || S.state !== 'ready') return;
      if (!(map && map.isMoving && map.isMoving())) { look(lead, Math.min(2.5, window.devicePixelRatio || 1)); if (S.settled()) return; S.work(true); }
      requestAnimationFrame(() => ahead(mine));
    }
    // the programs are the same for every place: built quietly once the page is at rest
    S.warm = () => { if (!prog && !building) building = buildPrograms(() => !gl.isContextLost()).catch((e) => { building = null; console.warn('painted panorama: ' + e.message); }); };
    function forget() {
      epoch++; T = {}; keep = wet = dry = sky = fore = view = list = job = sync = null; share = askedAt = stepAt = goal = from = 0; S.shown = S.easing = false;
      desks = new Map(); has = new Map(); 
      land = edges = coming = aimed = lead = null; PLACE.id = ''; S.times = {}; free = []; opened = false; sentWork = 0; budget = 5e5; S.state = 'off'; }
    S.release = () => {                                    // back on the map: the memory goes back; the programs stay
      if (!gl.isContextLost()) { Object.values(T).concat(keep || [], sky || []).forEach((t) => gl.deleteTexture(t)); putAway();
        if (keepFb) gl.deleteFramebuffer(keepFb);
        if (sync) gl.deleteSync(sync); }
      keepFb = null; forget();
    };
    S.lost = () => { forget(); building = prog = none = fbs = keepFb = null; };
    return S;
  }
  return { create, PLACE, PX0, sunAt, lightHour, lightAt, spokes };
})();
