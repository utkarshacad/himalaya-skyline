// ---------- the night cabin: a window seat over the range; scrolling pushes in, clouds close and part onto the live map ----------
// Built for smoothness: ONE WebGL2 canvas draws the cabin, the window, the drifting view, the clouds and the grain, so every
// change (scroll, sway, zoom) is a handful of uniforms; nothing on the page is laid out, resized or repainted while it moves.
// Scrolling is virtual and eased (wheel, touch and keys feed a target; the view glides to it at the display's refresh rate).
// Noise is a tileable texture built once, so the shader does a few texture reads instead of dozens of hash calls.
// The canvas renders at up to 1.5x (phones) or 1.75x (desktops) and steps its resolution down if frames run long.
// The view outside is our own painting of Everest (tools/window/bake.py). It stays put while the frame slides past it, so
// once the frame is off the screen the map engine can take over with the same picture and fly on (src/descent.js).
// Where nothing can fly (MapLibre, reduced motion, a failed download) the clouds close and part onto the map as before.
const Cabin = (() => {
  const START_CAM = { center: [80.6, 29.6], zoom: 4.15, pitch: 0, bearing: 0 };
  // the clouds part onto the whole range, zoomed out (owner, 18 Dec: "open on the zoomed-out full Himalaya", not the window's close view)
  function startCam() { try { return rangeCam(); } catch (e) { return START_CAM; } }
  const FS = `#version 300 es
precision highp float;
uniform sampler2D uImg, uNoise;
uniform vec2 uRes, uCs;
uniform vec4 uWin;
uniform vec4 uPic;                            // the painting: its middle on the screen, and picture widths and heights per pixel
uniform float uZ, uT, uLift, uCover, uOpen, uGlass, uSeed, uP, uGrain, uHasImg;
out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float R(vec2 p){ return texture(uNoise, p * .25).r; }        // billows, one cell per unit
float G(vec2 p){ return texture(uNoise, p * .0625).g; }      // fine detail, one cell per unit
float se(vec2 l, vec2 hs, float n){ vec2 a = abs(l) / hs; return pow(pow(a.x, n) + pow(a.y, n), 1. / n) - 1.; }   // aircraft-window superellipse, 0 on the edge
vec3 view(vec2 px){ return mix(vec3(.62, .71, .84), texture(uImg, .5 + (px - uPic.xy) * uPic.zw).rgb, uHasImg); }
void main(){
  vec2 suv = gl_FragCoord.xy / uRes; float ar = uRes.x / uRes.y;
  vec2 cp = vec2(suv.x * ar, suv.y), drift = vec2(uT * .012, -uP * 1.7);
  float d = R(cp * 1.5 + drift) * .65 + G(cp * 4.2 + drift * 1.5 + 3.) * .35;
  float ca = smoothstep(.15, .55, d + uCover * 2.5 - 1.1 - suv.y * .9);                       // clouds rise from below, then fill
  ca *= smoothstep(uOpen * 1.6 - .44, uOpen * 1.6 - .18, length((suv - .5) * vec2(ar * .72, 1.3)) + (d - .5) * .5);   // then part
  vec3 cc = mix(vec3(.64, .69, .77), vec3(.97, .97, .96), smoothstep(.3, .85, d + (suv.y - .5) * .15));
  cc = mix(cc, vec3(.95, .955, .96), uCover * uCover * .45);
  vec2 gq = floor(gl_FragCoord.xy / 1.25);
  float g = (h(gq + fract(uSeed) * 913.) + h(gq * 1.7 + fract(uSeed * 1.37) * 577.) - 1.) * uGrain;
  if (uOpen > .02) {                                   // behind full cloud now: only the clouds, the map shows through the hole
    vec4 cl = vec4(cc * ca, ca), gr = g > 0. ? vec4(vec3(g), g) : vec4(0, 0, 0, -g);
    o = gr * ca + cl * (1. - gr.a * ca); return;
  }
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 l = (px - uCs) / uZ, W = uWin.zw * .5;
  // the wall, lit only by the window
  vec3 c = mix(vec3(.039, .035, .031), vec3(.063, .059, .051), smoothstep(0., .55, suv.x)) * (1. - .3 * smoothstep(.55, 1., suv.x));
  vec2 gl = l / (W * vec2(2.2, 1.5)); float r2 = dot(gl, gl);
  c += vec3(.62, .72, .85) * (.15 * exp(-r2 * 1.6) + .045 * exp(-r2 * .35));
  float fs = se(l, W, 2.5), fr = se(l, W * vec2(.75, .82), 2.6), fp = se(l, W * vec2(.62, .71), 2.75);
  float es = fwidth(fs) * 1.2, er = fwidth(fr) * 1.2, ep = fwidth(fp) * 1.2;
  c *= 1. - .55 * smoothstep(.3, 0., fs) * step(0., fs) * smoothstep(-.4, .9, l.y / W.y);          // the surround's shadow on the wall
  vec2 ln = l / W;
  vec3 sur = mix(vec3(.165, .173, .192), vec3(.071, .071, .075), smoothstep(.1, 1.05, length(ln * vec2(1., 1.15))));
  sur += .03 * smoothstep(es * 2., 0., abs(fs));
  vec3 rev = mix(vec3(.071, .071, .078), vec3(.165, .188, .224), smoothstep(-1., 1., ln.y / .82));
  rev += vec3(.62, .72, .85) * .22 * smoothstep(.45, 0., fp);
  rev *= mix(.55, 1., smoothstep(0., .2, -fr)) * mix(.6, 1., smoothstep(0., er * 3., abs(fr)));
  vec2 pu = l / (W * vec2(.62, .71)) * .5 + .5;
  vec3 pane = view(px);
  float sh = .17 * (1. - uLift);                                                                    // the pulled-down shade
  vec3 shade = mix(vec3(.082, .082, .09), vec3(.125, .13, .145), pu.y / max(sh, 1e-3));
  shade = mix(shade, vec3(.2), smoothstep(sh - .012, sh - .004, pu.y) * .6);
  shade *= 1. - .8 * step(abs(pu.x - .5), .06) * smoothstep(sh - .035, sh - .02, pu.y) * step(pu.y, sh - .012);
  pane = mix(pane, shade, step(pu.y, sh));
  pane *= 1. - .35 * smoothstep(.025, 0., pu.y - sh) * step(sh, pu.y) * step(.001, sh);              // its shadow on the glass
  float k = dot((pu - .5) * vec2(W.x * .62 / (W.y * .71), 1.), vec2(.55, .84));                    // two soft diagonal reflections on the glass
  pane += (.035 * smoothstep(.09, 0., abs(k + .12)) + .022 * smoothstep(.06, 0., abs(k - .22))) * uGlass;
  pane *= 1. - .5 * smoothstep(.09, 0., -fp) * uGlass;
  pane += (h(gq * 1.3 + fract(uSeed * 2.1) * 311.) - .5) * .05 * uGlass;                            // a little film grain on the view
  c = mix(c, sur, smoothstep(es, -es, fs));
  c = mix(c, rev, smoothstep(er, -er, fr));
  float inn = smoothstep(ep, -ep, fp); c = mix(c, pane, inn); g *= 1. - inn * (1. - .3 * uGlass) * (1. - ca);
  c = mix(c, cc, ca);
  c = g > 0. ? c * (1. - g) + g : c * (1. + g);
  o = vec4(c, 1);
}`;
  const VS = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0, 1); }`;
  const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // tileable value-noise fbm: R starts at 4 cells across the texture, G at 16 (so the shader's R/G read one cell per unit)
  function noise(N = 256) {
    const lat = (P, seed) => { const a = new Float32Array(P * P); let s = seed; for (let i = 0; i < a.length; i++) { s = (s * 16807) % 2147483647; a[i] = s / 2147483647; } return a; };
    const O = [4, 8, 16, 32, 64, 128].map((P, i) => ({ P, g: lat(P, 9 + i * 7919) }));
    const vn = (o, u, v) => { const fx = u * o.P, fy = v * o.P, ix = Math.floor(fx), iy = Math.floor(fy); let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const x0 = ix % o.P, y0 = iy % o.P, x1 = (x0 + 1) % o.P, y1 = (y0 + 1) % o.P, g = o.g, a = g[y0 * o.P + x0], b = g[y0 * o.P + x1], c = g[y1 * o.P + x0], e = g[y1 * o.P + x1];
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + e) * tx * ty; };
    const out = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N; let r = 0, g = 0, amp = .5;
      for (let i = 0; i < 5; i++, amp *= .5) r += amp * vn(O[i], u, v);
      amp = .5; for (let i = 2; i < 6; i++, amp *= .5) g += amp * vn(O[i], u, v);
      const j = (y * N + x) * 4; out[j] = r * 255; out[j + 1] = g * 255 / .9375 * .97; out[j + 2] = 0; out[j + 3] = 255;
    }
    return { N, out };
  }
  let S = null;    // the one live scene: { gl, u, el, ... }
  function setup() {
    const el = $('lp-cabin'), cv = $('lc-gl');
    const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) return { el, gl: null };
    const s = { el, gl, u: null, cv, hasImg: 0, scale: 1, lost: false };
    // the GPU resources are made by build(), and made again after the phone takes the drawing surface away and gives it back
    function build() {
      s.hasImg = 0;
      const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const U = {}, u = s.u = (k) => U[k] || (U[k] = gl.getUniformLocation(pr, k));
      const tex = (unit, w, h, data, fmt, wrap, mip) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
        if (data instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, fmt, gl.UNSIGNED_BYTE, data); else gl.texImage2D(gl.TEXTURE_2D, 0, fmt, fmt, gl.UNSIGNED_BYTE, data);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        if (mip) gl.generateMipmap(gl.TEXTURE_2D); };   // mipmaps keep the ridges from shimmering as the frame sways
      const n = noise(); tex(1, n.N, n.N, n.out, gl.RGBA, gl.REPEAT);
      tex(0, 1, 1, new Uint8Array([158, 184, 220, 255]), gl.RGBA, gl.CLAMP_TO_EDGE);
      gl.uniform1i(u('uImg'), 0); gl.uniform1i(u('uNoise'), 1);
      Descent.load().then((bmp) => { tex(0, 0, 0, bmp, gl.RGBA, gl.CLAMP_TO_EDGE, true); if (gl.getError() !== gl.NO_ERROR) return;   // decoded off the page's thread
        s.hasImg = 1; bmp.close && bmp.close(); }).catch((e) => console.warn('window view', e));
    }
    try { build(); } catch (e) { console.warn('cabin', e); return { el, gl: null }; }
    // iPhones take the context away when the app goes to the background: stop drawing, then rebuild when it comes back
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); s.lost = true; });
    cv.addEventListener('webglcontextrestored', () => { try { build(); gl.viewport(0, 0, cv.width, cv.height); s.lost = false; } catch (e) { console.warn('cabin restore', e); } });
    return s;
  }
  // where the window sits (CSS px), the same rules as the type around it
  function layout() {
    const w = innerWidth, h = innerHeight, phone = w <= 900, wh = phone ? Math.min(.64 * h, 1.12 * w) : Math.min(.8 * h, 1.18 * w), ww = wh * .68;
    return { w, h, ww, wh, cx: phone ? w / 2 : w * .7, cy: phone ? .06 * h + wh / 2 : h / 2, phone };
  }

  function run(ready, opened, done, opts = {}) {
    if (!S) S = setup();
    const s = S, el = s.el, st = el.style, gl = s.gl;
    el.hidden = false; el.classList.remove('done'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    let L = layout(), tgt = 0, cur = 0, PS = 0, auto = 0, back = opts.back ? performance.now() / 1000 : 0, fin = false, told = !!opts.back, glide = false, vel = 0, mx = 0, my = 0, nx = 0, ny = 0, vx = 0, vy = 0;
    const SPAN = () => innerHeight * 2.4, FLY_AT = .4;   // FLY_AT: where the frame has just left the screen (upright, square and wide)
    let fly = !reduced && !!gl, flying = false, waited = 0, lost = 0, bare = false;
    if (back) { tgt = cur = SPAN(); PS = 1; }
    // Virtual scroll: wheel, touch, mouse drag and keys move a target, and the view follows it closely. With the flight, one
    // scroll drives the whole way: the frame first (0 .. EDGE), then the camera (EDGE .. EDGE + FLIGHT). Nothing plays by
    // itself, so the visitor can stop or turn round anywhere; only a key or the map's name starts a ride, and any touch takes over
    const EDGE = () => SPAN() * FLY_AT / .62, FLIGHT = () => innerHeight * 2, LEN = () => fly ? EDGE() + FLIGHT() : SPAN();
    let up = false, ride = null, fling = 0, ty = null, tt = 0, tv = 0;
    const scroll = (d) => { if (!d) return; if (ride) { ride = null; tgt = cur; } glide = false; up = d < 0; tgt = clamp(tgt + d, 0, LEN()); };
    const rideTo = (to, ms) => { ride = { from: cur, to, ms: Math.max(700, ms * Math.abs(to - cur) / LEN()), t0: null }; up = to < cur; };
    const wheel = (e) => { e.preventDefault(); if (auto || back) return; fling = 0; scroll(e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1)); };
    const grab = (y) => { ty = y; tt = performance.now(); tv = fling = 0; if (ride) { ride = null; tgt = cur; } };   // a finger down holds the picture still
    const drag = (y) => { const now = performance.now(), d = (ty - y) * 1.5; scroll(d); tv += (d / Math.max(1, now - tt) - tv) * .4; ty = y; tt = now; };
    const drop = () => { if (ty != null && !auto && !back && performance.now() - tt < 80) { fling = clamp(tv * 1000, -innerHeight * 3, innerHeight * 3); if (fling) up = fling < 0; } ty = null; };   // let go while moving: it carries on and slows down
    const tend = (e) => { if (e.touches.length) grab(e.touches[0].clientY); else drop(); };   // one of two fingers lifted: the other goes on
    const tstart = (e) => { if (e.touches.length === 1) grab(e.touches[0].clientY); };
    const tmove = (e) => { if (ty == null || auto || back) return; e.preventDefault(); drag(e.touches[0].clientY); };
    const mdown = (e) => { if (e.button === 0 && !auto && !back && !e.target.closest('button, a')) grab(e.clientY); };
    const mmove = (e) => { if (ty != null) { if (e.buttons & 1) drag(e.clientY); else drop(); } };
    const key = (e) => { if (auto || back || e.target.closest('input, textarea')) return;
      const k = { ArrowDown: .35, ArrowUp: -.35, PageDown: .9, PageUp: -.9, ' ': e.shiftKey ? -.9 : .9, End: 9, Escape: 9, Home: -9 }[e.key];
      if (k == null) return; e.preventDefault(); fling = 0; if (fly && Math.abs(k) > 1) rideTo(k > 0 ? LEN() : 0, 7000); else scroll(k * innerHeight); };
    const move = (e) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; };
    const resize = () => { const k = innerHeight / L.h; tgt *= k; cur *= k; vel *= k; if (ride) { ride.from *= k; ride.to *= k; } L = layout(); sizeCanvas(); };   // stay at the same place of the way
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('touchstart', tstart, { passive: true });
    el.addEventListener('touchmove', tmove, { passive: false }); el.addEventListener('touchend', tend); el.addEventListener('touchcancel', drop); addEventListener('keydown', key);
    el.addEventListener('mousedown', mdown); addEventListener('mousemove', mmove); addEventListener('mouseup', drop);
    addEventListener('pointermove', move, { passive: true }); addEventListener('resize', resize);
    const off = () => { el.removeEventListener('wheel', wheel); el.removeEventListener('touchstart', tstart); el.removeEventListener('touchmove', tmove); el.removeEventListener('touchend', tend); el.removeEventListener('touchcancel', drop);
      el.removeEventListener('mousedown', mdown); removeEventListener('mousemove', mmove); removeEventListener('mouseup', drop);
      removeEventListener('keydown', key); removeEventListener('pointermove', move); removeEventListener('resize', resize); };
    const cap = $('lc-cap'), tick = () => { cap.innerHTML = `<b>✈ over the Himalaya · 10,600 m</b><br>${new Date().toLocaleTimeString('en-GB')} local`; };
    tick(); const clock = setInterval(tick, 1000);
    el.focus({ preventScroll: true });
    // resolution: device pixels up to a cap, stepped down if frames run long
    const MAXD = L.phone ? 1.5 : 1.75;
    function sizeCanvas() {
      if (!gl) return; const d = Math.min(devicePixelRatio || 1, MAXD) * s.scale, w = Math.round(innerWidth * d), h = Math.round(innerHeight * d);
      if (s.cv.width !== w || s.cv.height !== h) { s.cv.width = w; s.cv.height = h; gl.viewport(0, 0, w, h); }
    }
    sizeCanvas();
    let ema = 1 / 60, slow = 0, fast = 0, frames = 0, lastTop = '', lastTy = '', closed = 0;
    // pins, lines and buttons go while the cabin still covers the map, so none shows over the painting at the hand-over
    const setBare = (on) => { if (on !== bare) { bare = on; $('home').classList.toggle('flying', on); } };
    const land = () => { if (fin) return; fin = true; clearInterval(clock); off(); el.classList.add('done'); s.cv.style.visibility = ''; setBare(false); el.hidden = true; el.classList.remove('on'); Descent.release(map); hush(); opened(); done(); };
    // the last of a trackpad's sweep still arrives after the landing: it must not zoom the map
    const hush = () => { const t0 = performance.now(); let last = t0; const h = (e) => { const n = performance.now(); if (n - last > 120 || n - t0 > 1200) return end(); last = n; e.preventDefault(); e.stopImmediatePropagation(); };
      const end = () => removeEventListener('wheel', h, true); addEventListener('wheel', h, { capture: true, passive: false }); setTimeout(end, 1300); };
    if (fly && opts.back && Descent.loaded(map)) {      // from the map: a ride back to the glass; a map that was zoomed in rises to the whole range meanwhile
      back = 0; told = false; flying = true; setBare(true); s.cv.style.visibility = 'hidden'; const home = startCam(); if (map.getZoom() > home.zoom + .3) map.easeTo({ ...home, duration: 1900 });
      tgt = cur = LEN(); Descent.go(map, 1); rideTo(0, 7000);
    } else if (opts.back) { fly = false; setTimeout(opts.arrived, 1700); }   // the clouds have closed over the map by then
    const noFlight = () => { fly = false; ride = null; vel = fling = 0; tgt = Math.min(tgt, SPAN()); cur = Math.min(cur, SPAN()); Descent.release(map); };   // the clouds take over from here
    function frame(t, dt) {
      if (innerHeight !== L.h || innerWidth !== L.w) resize();   // a phone's bars may change the height before its event arrives: the place on the way is counted in screens
      if (fly && map && !flying) { if (!Descent.can(map)) noFlight(); else if (!Descent.ready(map)) Descent.hold(map); }
      // the phone took the map's surface away and never gave it back: don't leave the visitor stuck
      if (flying && !Descent.ready(map)) { if ((lost += dt) > 8) { flying = false; tgt = cur = 0; s.cv.style.visibility = ''; noFlight(); if (opts.arrived) { opts.arrived(); opts.arrived = null; } } } else lost = 0;
      if (!fly && !back && !auto && !glide && tgt >= SPAN() * .99 && .62 * cur / SPAN() >= .615 && ready()) auto = t;
      if (fling) { tgt = clamp(tgt + fling * dt, 0, LEN()); fling *= Math.exp(-dt / .38); if (Math.abs(fling) < 8) fling = 0; }
      if (fly) {
        const shut = !flying && !(Descent.ready(map) && ready()), gate = shut ? EDGE() : LEN(), before = cur; if (!ride) tgt = Math.min(tgt, gate);   // what was scrolled at a shut gate is not saved up
        if (shut) {   // the last download is still on its way: wait at the open view, not longer than 8 s
          if (cur > EDGE() - 1) { waited += dt; if (waited > 8) { noFlight(); tgt = SPAN(); return true; } } else waited = 0; }
        if (ride) { ride.t0 = ride.t0 == null ? t : ride.t0 + (shut && cur >= gate ? dt : 0); const k = clamp((t - ride.t0) * 1000 / ride.ms, 0, 1), to = ride.to; cur = Math.min(gate, ride.from + (to - ride.from) * easeIO(k)); vel = (cur - before) / dt; tgt = to; if (k >= 1) ride = null; }
        else {
          if (!up && ty == null && tgt > EDGE() + FLIGHT() * .88) tgt = LEN();   // as good as there
          // a spring without any bounce, close behind a finger and a little softer behind a wheel's notches
          const w = ty != null ? 30 : 20, aim = Math.min(tgt, gate), x = cur - aim, e = Math.exp(-w * dt), j = (vel + w * x) * dt; vel = (vel - w * j) * e; cur = clamp(aim + (x + j) * e, 0, LEN());
          if (Math.abs(cur - aim) < .05 && Math.abs(vel) < 2) { cur = aim; vel = 0; }   // at rest: nothing is drawn again
        }
        const share = (cur - EDGE()) / FLIGHT();
        if (share > 0 && gate > EDGE()) { if (!flying) { flying = true; setBare(true); s.cv.style.visibility = 'hidden'; } if (share >= .985 && !up) { land(); return false; } PS = FLY_AT; Descent.go(map, share); return true; }
        if (flying) { flying = false; s.cv.style.visibility = ''; Descent.go(map, 0); if (opts.arrived) { opts.arrived(); opts.arrived = null; } }   // back at the glass: the frame slides in again
      } else cur += (tgt - cur) * (1 - Math.exp(-dt * (glide ? 2.4 : 6.5)));
      if (glide && cur < 2) glide = false;
      if (Math.abs(tgt - cur) < .05) cur = tgt;
      if (back) {   // the way back: clouds close over the map, then the window pulls back out
        const k = t - back;
        if (k < 1.5) { PS = 1 - .38 * easeIO(k / 1.5); cur = tgt = SPAN(); }
        else { back = 0; glide = true; tgt = 0; told = false; PS = .62; }
      } else if (auto) PS = .62 + .38 * easeIO(clamp((t - auto) / (reduced ? .3 : 2.4), 0, 1));
      else PS = Math.min(.62 * cur / SPAN(), fly ? FLY_AT : 1);
      if (TEST_HOOKS && window.__cabinForce != null) PS = window.__cabinForce;   // tests and renders only
      setBare(fly && PS > .15);
      const a = sst(0, .5, PS), lift = sst(0, .14, PS), top = 1 - sst(.02, .2, PS), shut = fly ? 0 : sst(.3, .58, PS), cover = closed += (shut - closed) * (waited ? 1 - Math.exp(-dt * 3) : 1), open = sst(.62, .98, PS);
      const pw = L.ww * .62, ph = L.wh * .71, Z = 1 + (Math.max(L.w / pw, L.h / ph) * 1.5 - 1) * a * a, ease = a * (2 - a);
      const kk = 1 - Math.exp(-dt * 3); vx += (mx * 8 - nx) * kk; vy += (my * 6 - ny) * kk; vx *= .8; vy *= .8; nx += vx * kk * 2; ny += vy * kk * 2;
      const still = reduced ? 0 : 1 - a, bx = (Math.sin(t * .37) * 1.6 + Math.sin(t * .91 + 1) * .7 + nx) * still, by = (Math.sin(t * .29 + 2) * 1.3 + Math.sin(t * 1.13) * .5 + ny) * still;
      const ts = top.toFixed(3), tys = `${(-a * 8 * L.h / 100 + by * .3).toFixed(1)}px`;
      if (ts !== lastTop) { st.setProperty('--lc-top', ts); lastTop = ts; }
      if (tys !== lastTy) { st.setProperty('--lc-ty', tys); lastTy = tys; }
      if (open > .5 && !told) { told = true; opened(); }
      el.classList.toggle('done', open > .02);
      if (gl && !s.lost) {
        const d = s.cv.width / innerWidth, u = s.u;
        gl.uniform2f(u('uRes'), s.cv.width, s.cv.height);
        gl.uniform4f(u('uWin'), L.cx * d, L.cy * d, L.ww * d, L.wh * d);
        gl.uniform2f(u('uCs'), (L.cx + (L.w / 2 - L.cx) * ease + bx) * d, (L.cy + (L.h / 2 - L.cy) * ease + by) * d);
        // the painting's own middle: over the window at rest, over the screen (and at rest there) by the time the frame has gone
        const b = sst(0, FLY_AT, PS), eb = b * (2 - b), f0 = Descent.focal(L.w, L.h) / (1.18 - .18 * b), ox = L.cx + (L.w / 2 - L.cx) * eb, oy = L.cy + .035 * f0 * (1 - eb) + (L.h / 2 - L.cy) * eb;
        const f = Math.max(f0, sst(.3, .7, b) * Math.max(Math.max(ox, L.w - ox) / Descent.tan[0], Math.max(oy, L.h - oy) / Descent.tan[1]));   // never past the painting's edge
        gl.uniform4f(u('uPic'), ox * d, oy * d, 1 / (2 * Descent.tan[0] * f * d), 1 / (2 * Descent.tan[1] * f * d)); gl.uniform1f(u('uHasImg'), s.hasImg);
        gl.uniform1f(u('uZ'), Z); gl.uniform1f(u('uT'), t); gl.uniform1f(u('uLift'), lift); gl.uniform1f(u('uCover'), cover); gl.uniform1f(u('uOpen'), open);
        gl.uniform1f(u('uGlass'), 1 - b); gl.uniform1f(u('uP'), PS);
        gl.uniform1f(u('uSeed'), Math.floor(t * 24) / 24 * 1.618); gl.uniform1f(u('uGrain'), .16 - .14 * open);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
        // keep it fluid: if frames keep running long, draw fewer pixels
        ema += (dt - ema) * .05; frames++;
        if (frames > 60) {                       // skip the first second: page-load hiccups are not the GPU
          if (ema > 1 / 48 && s.scale > .55) { if (++slow > 45) { s.scale = Math.max(.55, s.scale * .85); slow = 0; fast = 0; sizeCanvas(); } } else slow = 0;
          if (ema < 1 / 57 && s.scale < 1) { if (++fast > 150) { s.scale = Math.min(1, s.scale / .85); fast = 0; sizeCanvas(); } } else fast = 0;
        }
      } else if (cover > .3 && !auto) { tgt = cur = SPAN(); }     // no WebGL2: nothing to draw the clouds with, go straight to the map
      if (PS >= .999 && !back && (auto || !gl) && !fin) {
        fin = true; clearInterval(clock); off(); el.classList.add('done');
        setTimeout(() => { el.hidden = true; el.classList.remove('on'); }, 60);
        if (!told) opened(); done(); return false;
      }
      return true;
    }
    let last = performance.now();
    const loop = (now) => { const dt = Math.min(.05, Math.max(.001, (now - last) / 1000)); last = now; if (frame(now / 1000, dt)) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    if (TEST_HOOKS) window.__cabin = { get p() { return PS; }, get scale() { return s.scale; } };
  }
  return { run, startCam, get open() { return !$('lp-cabin').hidden; }, view: () => (S && S.gl ? { hasImg: S.hasImg } : null) };
})();
