// =====================================================================================
//  Exploded mountain (owner's pick 18 Dec: "Terrain bands"). The real ground around a viewpoint, about
//  11 x 11 km from z13 Terrarium tiles, cut into 12 height bands that drift apart on a spring. A trek route
//  that crosses it is drawn as a ribbon on the band it sits on. Drag to turn, scroll or pinch to zoom, the
//  sun slider moves the light from dawn to dusk (shadows marched over the height field).
//  Opens on demand over the panorama (#exploded) and closes with its button or Escape.
//  Uses from the page at call time: loadTile (terrain tiles, shared cache), Motion.step, DESIGN, reduced.
// =====================================================================================
const Exploded = (() => {
  const Z = 13, HALF_KM = 5.5, C = 160, N = 12, EXAG = 1.3, OMEGA = 7.7;
  let ui = null, st = null, gen = 0, glc = null, opener = null;   // st is set only while a view is ready to draw

  // ---------- heights: an evenly spaced C x C grid (km), north up, centred on the viewpoint ----------
  async function heights(lat, lon) {
    const W = 256 * Math.pow(2, Z), mpp = 40075016.7 * Math.cos(lat * Math.PI / 180) / W;
    const cx = (lon + 180) / 360 * W, cy = (1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) / 2 * W;
    const r = HALF_KM * 1000 / mpp, tx0 = Math.floor((cx - r) / 256), tx1 = Math.floor((cx + r) / 256), ty0 = Math.floor((cy - r) / 256), ty1 = Math.floor((cy + r) / 256);
    const tiles = new Map();
    await Promise.all([...Array((tx1 - tx0 + 1) * (ty1 - ty0 + 1)).keys()].map(async (i) => {
      const tx = tx0 + i % (tx1 - tx0 + 1), ty = ty0 + Math.floor(i / (tx1 - tx0 + 1));
      tiles.set(tx + ',' + ty, await loadTile(Z, tx, ty));
    }));
    const px = (x, y) => { const tx = Math.floor(x / 256), ty = Math.floor(y / 256), t = tiles.get(tx + ',' + ty);
      return t ? t[(Math.min(255, Math.floor(y - ty * 256))) * 256 + Math.min(255, Math.floor(x - tx * 256))] : 0; };
    const H = new Float32Array(C * C);
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
      const x = cx - r + 2 * r * i / (C - 1), y = cy - r + 2 * r * j / (C - 1), x0 = Math.floor(x - .5), y0 = Math.floor(y - .5), a = x - .5 - x0, b = y - .5 - y0;
      H[j * C + i] = ((px(x0, y0) * (1 - a) + px(x0 + 1, y0) * a) * (1 - b) + (px(x0, y0 + 1) * (1 - a) + px(x0 + 1, y0 + 1) * a) * b) / 1000;
    }
    // lon/lat -> grid uv (0..1, v down = south)
    // grid point i sits at texel centre (i + .5) / C, where the mesh and hAt read it
    const tex = (f) => (f * (C - 1) + .5) / C;
    const uv = (lo, la) => [tex(((lo + 180) / 360 * W - (cx - r)) / (2 * r)), tex(((1 - Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) / Math.PI) / 2 * W - (cy - r)) / (2 * r))];
    return { H, uv, km: 2 * r * mpp / 1000 };
  }

  // ---------- GL ----------
  const COMMON = `#version 300 es
precision highp float;
uniform sampler2D uH; uniform mat4 uM; uniform float uK, uEx, uLo, uStep, uGap, uBand;
float hAt(vec2 uv){ return texture(uH, uv).r; }
vec3 world(vec2 uv, float h){ return vec3((uv.x - .5) * uK, (.5 - uv.y) * uK, h * ${EXAG.toFixed(2)}); }
`;
  const T_VS = COMMON + `
in vec2 aUv; out vec2 vUv; out float vH;
void main(){ vUv = aUv; float h = hAt(aUv); vH = h; vec3 p = world(aUv, h); p.z += uBand * uGap * uEx; gl_Position = uM * vec4(p, 1.); }`;
  const T_FS = `#version 300 es
precision highp float;
uniform sampler2D uH; uniform float uK, uLo, uStep, uBand, uN; uniform vec3 uSun, uSunC, uPaper, uInk, uLine, uSnow;
in vec2 vUv; in float vH; out vec4 o;
float hAt(vec2 uv){ return texture(uH, uv).r; }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float lev = uLo + uBand * uStep, top = lev + uStep;
  if (vH < lev || (uBand < uN - 1.5 && vH >= top)) discard;          // each band keeps only its slice of the real surface
  vec2 e = 1. / vec2(textureSize(uH, 0));
  float hx = hAt(vUv + vec2(e.x, 0.)) - hAt(vUv - vec2(e.x, 0.)), hy = hAt(vUv - vec2(0., e.y)) - hAt(vUv + vec2(0., e.y));
  vec3 n = normalize(vec3(-hx * ${EXAG.toFixed(2)} / (2. * e.x * uK), -hy * ${EXAG.toFixed(2)} / (2. * e.y * uK), 1.));
  float sh = 1.;                                                       // sun shadow: march over the height field
  if (uSun.z > .02) {
    vec2 hz = normalize(uSun.xy); float climb = uSun.z / max(length(uSun.xy), .02) / ${EXAG.toFixed(2)}, s = .04;
    for (int i = 0; i < 36; i++) {
      vec2 q = vUv + vec2(hz.x, -hz.y) / uK * s;
      if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) break;
      if (hAt(q) > vH + s * climb) { sh = .4; break; }
      s *= 1.14;
    }
  }
  float lam = max(dot(n, normalize(uSun)), 0.);
  vec3 c = mix(uInk, uPaper, .38 + .62 * lam * sh);
  float snow = smoothstep(3.9, 4.25, vH) * smoothstep(.35, .7, n.z);
  c = mix(c, mix(uSnow, uPaper, lam * sh), snow * .7);
  c = mix(c, c * uSunC, .35 * lam * sh);
  c *= mix(1., .955, mod(uBand, 2.));                                  // alternate bands read apart
  float d = vH - lev, w = fwidth(vH);
  c = mix(c, uLine, (1. - smoothstep(0., w * 1.4, d)) * .85);           // the cut edge of each band
  c += (hash(gl_FragCoord.xy) - .5) / 255.;                            // no banding in the soft tones
  o = vec4(c, 1.);
}`;
  const R_VS = COMMON + `
in vec3 aP; in float aB;
void main(){ vec3 p = world(aP.xy, aP.z); p.z += aB * uGap * uEx + .012; gl_Position = uM * vec4(p, 1.); }`;
  const R_FS = `#version 300 es
precision highp float; out vec4 o; uniform vec3 uCol; void main(){ o = vec4(uCol, 1.); }`;

  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  function palette() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark';
    const T = DESIGN.themes[dark ? 'dark' : 'light'], A = DESIGN.alert[dark ? 'dark' : 'light'];
    // paper = lit ground, ink = shade, line = the cut edges. Dark is Summit Noir: charcoal ground, white edges.
    return dark ? { paper: hex(T.groundFar), ink: hex(T.groundDeep), line: hex(T.ridgeLine), snow: hex(T.snow), bg: hex(T.paper), route: hex(A.danger), dark }
      : { paper: hex(T.paper), ink: hex(T.ink), line: hex(T.ink), snow: hex(T.snow), bg: hex(T.paper), route: hex(A.danger), dark };
  }

  function build(gl, H, legs, uv) {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const prog = (v, f) => { const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
      gl.deleteShader(a); gl.deleteShader(b); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
    const g = { pT: prog(T_VS, T_FS), pR: prog(R_VS, R_FS), bufs: [] };
    const buf = () => { const b = gl.createBuffer(); g.bufs.push(b); return b; };
    g.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, g.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, C, C, 0, gl.RED, gl.FLOAT, H);   // R16F filters linearly (R32F would need an extension)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const uvs = new Float32Array(C * C * 2); for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { uvs[(j * C + i) * 2] = (i + .5) / C; uvs[(j * C + i) * 2 + 1] = (j + .5) / C; }
    const idx = new Uint16Array((C - 1) * (C - 1) * 6); let k = 0;
    for (let j = 0; j < C - 1; j++) for (let i = 0; i < C - 1; i++) { const a = j * C + i; idx.set([a, a + 1, a + C, a + 1, a + C + 1, a + C], k); k += 6; }
    g.n = idx.length;
    g.vao = gl.createVertexArray(); gl.bindVertexArray(g.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf()); gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
    const la = gl.getAttribLocation(g.pT, 'aUv'); gl.enableVertexAttribArray(la); gl.vertexAttribPointer(la, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    // route ribbon: quads along each leg, on the band its ground falls in
    g.rvao = gl.createVertexArray(); g.rN = 0;
    if (legs.length) {
      const out = [], wkm = .03 * 11 / uv.km;
      for (const leg of legs) for (let i = 0; i < leg.length - 1; i++) {
        const [u0, v0] = leg[i], [u1, v1] = leg[i + 1];
        const dx = u1 - u0, dy = v1 - v0, L = Math.hypot(dx, dy) || 1, nx = -dy / L * wkm / 11, ny = dx / L * wkm / 11;
        const pt = (u, v, s) => { const h = uv.hAt(u, v), b = Math.max(0, Math.min(N - 1, Math.floor((h - uv.lo) / uv.step))); return [u + nx * s, v + ny * s, h, b]; };
        const a = pt(u0, v0, 1), b = pt(u0, v0, -1), c = pt(u1, v1, 1), d = pt(u1, v1, -1);
        out.push(...a, ...b, ...c, ...b, ...d, ...c);
      }
      g.rN = out.length / 4;
      gl.bindVertexArray(g.rvao); gl.bindBuffer(gl.ARRAY_BUFFER, buf()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
      const ap = gl.getAttribLocation(g.pR, 'aP'), ab = gl.getAttribLocation(g.pR, 'aB');
      gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 3, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(ab); gl.vertexAttribPointer(ab, 1, gl.FLOAT, false, 16, 12);
    }
    gl.bindVertexArray(null);
    g.uT = {}; g.uR = {};
    for (const n of ['uH', 'uM', 'uK', 'uEx', 'uLo', 'uStep', 'uGap', 'uBand', 'uN', 'uSun', 'uSunC', 'uPaper', 'uInk', 'uLine', 'uSnow']) g.uT[n] = gl.getUniformLocation(g.pT, n);
    for (const n of ['uM', 'uK', 'uEx', 'uGap', 'uCol']) g.uR[n] = gl.getUniformLocation(g.pR, n);
    return g;
  }

  // ---------- maths ----------
  const persp = (f, a, n, fa) => { const t = 1 / Math.tan(f / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0]; };
  const mul = (a, b) => { const o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
  const lookAt = (e, t, up) => { const z = norm(sub(e, t)), x = norm(cross(up, z)), y = cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]; };

  // ---------- overlay ----------
  function makeUI() {
    const el = document.createElement('div'); el.id = 'exploded'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Exploded view of the ground around you');
    el.innerHTML = `<canvas id="ex-cv" aria-hidden="true"></canvas><div id="ex-tags"></div>
      <div class="ex-head"><h2 id="ex-title"></h2><p id="ex-sub"></p></div>
      <button class="rb" id="ex-close" type="button" aria-label="Close the exploded view" title="Close (Esc)"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <div class="ex-bar"><label>Explode <input id="ex-ex" type="range" min="0" max="1" step="0.01" value="0.7"></label>
        <label>Sun <input id="ex-sun" type="range" min="0" max="1" step="0.005" value="0.32"></label></div>
      <div class="ex-note" id="ex-note"></div>`;
    return el;
  }

  async function open({ host, lat, lon, name, peaks = [], trek = null, secret = [] }) {
    close(); const my = ++gen; opener = document.activeElement;
    if (!ui) { ui = makeUI(); host.append(ui); wire(); }
    else if (ui.parentNode !== host) host.append(ui);
    ui.hidden = false; ui.classList.add('loading'); document.addEventListener('keydown', onKey, true);
    ui.querySelector('#ex-title').textContent = name;
    ui.querySelector('#ex-sub').textContent = 'The ground around you, cut into height bands';
    ui.querySelector('#ex-note').textContent = 'Loading the ground…';
    ui.querySelector('#ex-tags').innerHTML = '';
    const cv = ui.querySelector('#ex-cv');
    const gl = glc || (glc = cv.getContext('webgl2', { antialias: true }));
    if (!gl || gl.isContextLost()) { ui.querySelector('#ex-note').textContent = 'This view needs WebGL2, which this browser does not offer.'; ui.classList.remove('loading'); return false; }
    let hd, legs = [], stops = [];
    try {
      hd = await heights(lat, lon);
      if (trek) {                                                        // a trek ending here: its trail and its named stops
        const [g, t] = await Promise.all([fetch(trek + 'route.geojson').then((r) => r.json()), fetch(trek + 'trek.json').then((r) => r.json()).catch(() => ({}))]);
        legs = g.features.filter((f) => f.geometry.type === 'LineString').map((f) => f.geometry.coordinates.map(([lo, la]) => hd.uv(lo, la)));
        // in the quiz a stop named after a peak not yet named ("Annapurna Base Camp") would give it away
        stops = (t.waypoints || []).filter((w) => !secret.some((n) => w.name.includes(n))).map((w) => ({ n: w.name, la: w.lonlat[1], lo: w.lonlat[0], stop: true }));
      }
    } catch (e) { if (my === gen) { ui.querySelector('#ex-note').textContent = 'The ground could not be loaded. Check the connection and try again.'; ui.classList.remove('loading'); } return false; }
    if (my !== gen) return false;
    let lo = Infinity, hi = -Infinity; for (const h of hd.H) { if (h < lo) lo = h; if (h > hi) hi = h; }
    const step = (hi - lo + 1e-4) / N;
    const hAt = (u, v) => { const fx = Math.min(C - 1.001, Math.max(0, u * C - .5)), fy = Math.min(C - 1.001, Math.max(0, v * C - .5)), i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, p = (ii, jj) => hd.H[jj * C + ii];
      return (p(i, j) * (1 - a) + p(i + 1, j) * a) * (1 - b) + (p(i, j + 1) * (1 - a) + p(i + 1, j + 1) * a) * b; };
    // keep only route points inside the square, split where it leaves
    const legsIn = []; for (const leg of legs) { let cur = []; for (const p of leg) { if (p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1) cur.push(p); else if (cur.length) { if (cur.length > 1) legsIn.push(cur); cur = []; } } if (cur.length > 1) legsIn.push(cur); }
    let g;
    try { g = build(gl, hd.H, legsIn, { km: hd.km, hAt, lo, step }); }
    catch (e) { ui.querySelector('#ex-note').textContent = 'This view could not start here.'; ui.classList.remove('loading'); return false; }
    const tagsEl = ui.querySelector('#ex-tags');
    const near = (a, b) => Math.hypot(a.uv[0] - b.uv[0], a.uv[1] - b.uv[1]) * hd.km < .4;   // closer than 400 m: one tag is enough
    const marks = [];
    for (const m of [{ n: name, here: true, la: lat, lo: lon }, ...peaks.map((p) => ({ n: p.name, la: p.lat, lo: p.lon })), ...stops]) {
      const k = { ...m, uv: hd.uv(m.lo, m.la) };
      if (k.uv[0] > .02 && k.uv[0] < .98 && k.uv[1] > .02 && k.uv[1] < .98 && !marks.some((o) => near(o, k))) marks.push(k);
    }
    const tags = marks.map((m) => { const e = document.createElement('div'); e.className = 'ex-tag' + (m.here ? ' here' : m.stop ? ' stop' : ''); e.textContent = m.here ? 'You are here' : m.n; tagsEl.append(e); return { m, e }; });
    st = { gl, cv, g, km: hd.km, lo, hi, step, hAt, tags, pal: palette(), ex: { u: 0, v: 0, to: .7, omega: OMEGA }, sun: .32, yaw: 1.25, pitch: .5, dist: 1.9 * hd.km, need: true, raf: 0, last: 0, legs: legsIn.length };
    ui.querySelector('#ex-ex').value = .7; ui.querySelector('#ex-sun').value = .32;
    ui.querySelector('#ex-note').textContent = `${Math.round(hd.km)} × ${Math.round(hd.km)} km · ${N} bands of ${Math.round(step * 1000)} m · heights × ${EXAG}` + (legsIn.length ? ' · red: the trek' : '');
    ui.classList.remove('loading');
    if (reduced) st.ex.u = st.ex.to;
    kick(); ui.querySelector('#ex-close').focus({ preventScroll: true });
    return true;
  }

  function frame() {
    const { gl, cv, g, km, lo, hi, step, pal } = st;
    const dpr = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h);
    const ex = st.ex.u, gap = (hi - lo) * EXAG * .22 / N + .05;
    const zc = (lo + hi) / 2 * EXAG + ex * gap * N / 2;
    const tgt = [0, 0, zc], e = [st.dist * Math.cos(st.pitch) * Math.sin(st.yaw), -st.dist * Math.cos(st.pitch) * Math.cos(st.yaw), zc + st.dist * Math.sin(st.pitch)];
    const M = st.M = mul(persp(.62, w / h, km * .05, km * 12), lookAt(e, tgt, [0, 0, 1]));
    gl.clearColor(pal.bg[0], pal.bg[1], pal.bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    const s = st.sun, az = Math.PI / 2 + s * Math.PI, el = Math.sin(Math.PI * s) * .9 + .08;   // dawn east, noon south, dusk west
    const sun = [Math.cos(el) * Math.sin(az), Math.cos(el) * Math.cos(az), Math.sin(el)], warm = 1 - Math.sin(Math.PI * s);
    const U = g.uT;
    gl.useProgram(g.pT); gl.bindVertexArray(g.vao);
    gl.uniformMatrix4fv(U.uM, false, M); gl.uniform1f(U.uK, km); gl.uniform1f(U.uEx, ex); gl.uniform1f(U.uLo, lo); gl.uniform1f(U.uStep, step);
    gl.uniform1f(U.uGap, gap); gl.uniform1f(U.uN, N); gl.uniform3fv(U.uSun, sun); gl.uniform3f(U.uSunC, 1, 1 - .18 * warm, 1 - .38 * warm);
    gl.uniform3fv(U.uPaper, pal.paper); gl.uniform3fv(U.uInk, pal.ink); gl.uniform3fv(U.uLine, pal.line); gl.uniform3fv(U.uSnow, pal.snow);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.tex); gl.uniform1i(U.uH, 0);
    for (let b = 0; b < N; b++) { gl.uniform1f(U.uBand, b); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0); }
    if (g.rN) {
      const V = g.uR; gl.useProgram(g.pR); gl.bindVertexArray(g.rvao);
      gl.uniformMatrix4fv(V.uM, false, M); gl.uniform1f(V.uK, km); gl.uniform1f(V.uEx, ex); gl.uniform1f(V.uGap, gap); gl.uniform3fv(V.uCol, pal.route);
      gl.drawArrays(gl.TRIANGLES, 0, g.rN);
    }
    gl.bindVertexArray(null);
    const r = cv.getBoundingClientRect();
    for (const t of st.tags) {
      const hh = st.hAt(t.m.uv[0], t.m.uv[1]), b = Math.max(0, Math.min(N - 1, Math.floor((hh - lo) / step))), z = hh * EXAG + b * gap * ex + .05;
      const p = [(t.m.uv[0] - .5) * km, (.5 - t.m.uv[1]) * km, z], c = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) c[i] = M[i] * p[0] + M[4 + i] * p[1] + M[8 + i] * p[2] + M[12 + i];
      const x = (c[0] / c[3] * .5 + .5) * r.width, y = (.5 - c[1] / c[3] * .5) * r.height;
      t.x = x; t.y = y; t.on = c[3] > 0;
      t.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    // a tag that would sit on top of an earlier one (the summit first, then peaks, then stops) waits until there is room
    const shown = [];
    for (const t of st.tags) {
      const w = t.w || (t.w = t.e.offsetWidth + 6), clash = shown.some((o) => Math.abs(o.y - t.y) < 22 && t.x < o.x + o.w && o.x < t.x + w);
      const on = t.on && !clash; t.e.style.opacity = on ? 1 : 0; if (on) shown.push(t);
    }
  }
  function loop(t) {
    if (!st || ui.hidden) return; st.raf = 0;
    const dt = Math.min(1 / 30, Math.max(1 / 240, (t - (st.last || t - 16.7)) / 1000)); st.last = t;
    const moving = reduced ? false : Motion.step(st.ex, dt); if (reduced) { st.ex.u = st.ex.to; st.ex.v = 0; }
    frame(); st.frames = (st.frames || 0) + 1;
    if (moving || st.need) { st.need = false; kick(); } else st.last = 0;
  }
  function kick() { if (st && !st.raf) st.raf = requestAnimationFrame(loop); }

  // while open, every key stops here: Escape closes, the rest must not turn the panorama behind
  function onKey(e) {
    if (!ui || ui.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (!(e.target instanceof HTMLInputElement) && e.key !== 'Tab') e.stopPropagation();
  }
  function wire() {
    const cv = ui.querySelector('#ex-cv'), pts = new Map(); let pinch = 0;
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (st && st.raf) cancelAnimationFrame(st.raf); st = null; glc = null; if (ui && !ui.hidden) ui.querySelector('#ex-note').textContent = 'The graphics reset. Close and open again.'; });
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
    cv.addEventListener('pointermove', (e) => {
      if (!st || !pts.has(e.pointerId)) return;
      const [px, py] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) st.dist = Math.max(st.km * .6, Math.min(st.km * 3.2, st.dist * pinch / d)); pinch = d; }
      else { st.yaw -= (e.clientX - px) * .006; st.pitch = Math.max(.12, Math.min(1.45, st.pitch + (e.clientY - py) * .005)); }
      st.need = true; kick();
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); if (!st) return; st.dist = Math.max(st.km * .6, Math.min(st.km * 3.2, st.dist * Math.exp(e.deltaY * .001))); st.need = true; kick(); }, { passive: false });
    ui.querySelector('#ex-ex').addEventListener('input', (e) => { if (!st) return; st.ex.to = +e.target.value; kick(); });
    ui.querySelector('#ex-sun').addEventListener('input', (e) => { if (!st) return; st.sun = +e.target.value; st.need = true; kick(); });
    ui.querySelector('#ex-close').addEventListener('click', close);
    new ResizeObserver(() => { if (st) { st.need = true; kick(); } }).observe(cv);
  }

  function close() {
    gen++;
    if (!ui || ui.hidden) return;
    ui.hidden = true; document.removeEventListener('keydown', onKey, true);
    if (st && st.raf) cancelAnimationFrame(st.raf);
    if (st && st.g && !st.gl.isContextLost()) { const { gl, g } = st; gl.deleteTexture(g.tex); gl.deleteProgram(g.pT); gl.deleteProgram(g.pR); gl.deleteVertexArray(g.vao); gl.deleteVertexArray(g.rvao); for (const b of g.bufs) gl.deleteBuffer(b); }
    st = null;
    if (opener && opener.isConnected) opener.focus({ preventScroll: true }); opener = null;
    ui.dispatchEvent(new Event('exploded-close', { bubbles: true }));
  }

  const state = () => (st && st.g ? { open: !ui.hidden, km: st.km, lo: st.lo, hi: st.hi, ex: +st.ex.u.toFixed(3), exTo: st.ex.to, tags: st.tags.map((t) => t.e.textContent), legs: st.legs, frames: st.frames || 0, moving: !!st.raf } : { open: !!(ui && !ui.hidden) });
  return { open, close, state, isOpen: () => !!(ui && !ui.hidden) };
})();
