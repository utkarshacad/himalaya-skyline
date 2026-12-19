// =====================================================================================
//  Exploded mountain (owner's pick 18 Dec: "Terrain bands", remade 19 Dec as paper sheets). The real ground
//  around a viewpoint, about 11 x 11 km from z13 Terrarium tiles, cut into 12 flat sheets of card, one per
//  height band. Closed they lie flat on each other like a paper map; scrolling pulls them apart on a spring,
//  and each sheet throws its shadow on the ones below. A trek route that crosses it is a ribbon on its sheet.
//  Scroll (two fingers) to pull apart, sideways swipe or drag to turn, pinch or Ctrl + scroll to zoom.
//  Opens on demand over the panorama (#exploded) and closes with its button or Escape.
//  Uses from the page at call time: loadTile (terrain tiles, shared cache), Motion.step, DESIGN, reduced.
// =====================================================================================
const Exploded = (() => {
  const Z = 13, HALF_KM = +(new URLSearchParams(location.search).get('exkm') || 5.5), C = 160, N = 13, OMEGA = 7.7;
  const TH = .0098, GAP = .036, EX0 = 1, OVER = .15, AREA = +(new URLSearchParams(location.search).get('exarea') || .2);   // each sheet's full thickness and its widest gap, as parts of the width; opening spread
  const sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const qs = new URLSearchParams(location.search), LEV = qs.get('exlev') || 'area', EDGE = qs.get('exedge') || 'island';
  // Where each sheet is cut (owner, 19 Dec: evenly spaced heights left the low sheets as full squares, a solid
  // block). 'area' cuts mostly by share of ground, so every sheet is smaller than the one below; 'even' = equal heights.
  // The mountain (owner, 19 Dec: "lift every contour up piece by piece", the ground around stays a flat map, "make a
  // bigger chunk of terrain explode"): from the highest ground within 1 km of the centre the level comes down until
  // the ground joined to it above that level covers AREA of the square. That ground is cut into sheets 1..N-1.
  // Sheet 0 is a base plate one cut lower, which only lifts when the reader keeps scrolling past fully open.
  // Returns the two levels and masks (cells inside), or null for flat ground.
  function island(H, lo, km) {
    const r = Math.round(C / km), c0 = C >> 1; let s0 = c0 * C + c0;
    for (let j = c0 - r; j <= c0 + r; j++) for (let i = c0 - r; i <= c0 + r; i++) if (H[j * C + i] > H[s0]) s0 = j * C + i;
    const fill = (lev) => { const M = new Uint8Array(C * C), q = [s0]; M[s0] = 1; let n = 1;
      while (q.length) { const k = q.pop(), i = k % C;
        for (const m of [k - 1, k + 1, k - C, k + C]) if (m >= 0 && m < C * C && !M[m] && Math.abs((m % C) - i) <= 1 && H[m] >= lev) { M[m] = 1; n++; q.push(m); } }
      return { M, n }; };
    let lev1 = H[s0] - .03, f1 = fill(lev1);
    while (lev1 - .02 > lo && f1.n < AREA * C * C) { lev1 -= .02; f1 = fill(lev1); }
    if (lev1 > H[s0] - .3) return null;                               // under 300 m of mountain: not worth lifting
    const lev0 = Math.max(lo, lev1 - (H[s0] - lev1) / (N - 1) * 1.5);
    return { lev0, lev1, M0: fill(lev0).M, M1: f1.M };
  }
  // where each sheet is cut: mostly by share of the mountain's ground, so every sheet is smaller than the one below
  function levels(H, isl, lo, hi) {
    const M = isl && isl.M1, v = []; for (let k = 0; k < C * C; k++) if (!M || M[k]) v.push(H[k]);
    v.sort((a, b) => a - b);
    const b0 = isl ? isl.lev1 : lo - (hi - lo) / N, n = isl ? N - 1 : N, e = (hi - b0) / n, L = isl ? [isl.lev0, b0] : [b0];
    for (let b = 1; b < n; b++) { const even = b0 + b * e, q = v[Math.floor(v.length * b / n)]; L.push(LEV === 'even' ? even : .3 * even + .7 * q); }
    L.push(hi + 1e-4); return L;
  }
  let ui = null, st = null, gen = 0, glc = null, opener = null;   // st is set only while a view is ready to draw

  // ---------- heights: an evenly spaced C x C grid (km), north up, centred on the viewpoint ----------
  async function heights(lat, lon, half = HALF_KM, z = Z) {
    const W = 256 * Math.pow(2, z), mpp = 40075016.7 * Math.cos(lat * Math.PI / 180) / W;
    const cx = (lon + 180) / 360 * W, cy = (1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) / 2 * W;
    const r = half * 1000 / mpp, tx0 = Math.floor((cx - r) / 256), tx1 = Math.floor((cx + r) / 256), ty0 = Math.floor((cy - r) / 256), ty1 = Math.floor((cy + r) / 256);
    const tiles = new Map();
    await Promise.all([...Array((tx1 - tx0 + 1) * (ty1 - ty0 + 1)).keys()].map(async (i) => {
      const tx = tx0 + i % (tx1 - tx0 + 1), ty = ty0 + Math.floor(i / (tx1 - tx0 + 1));
      tiles.set(tx + ',' + ty, await loadTile(z, tx, ty));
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
  // Each band is a flat sheet of card (owner, 19 Dec: "like theirs"): its top is the part of the ground above
  // the band's lower contour, flat at the sheet's own height; its cut wall runs along that contour. Closed, the
  // sheets lie one card thick on each other, a flat map; open, they float apart. Sunlight is marched up
  // through the sheets above, so each sheet throws its shadow on the ones below and on the paper under it all.
  const HEAD = `#version 300 es
precision highp float;
uniform sampler2D uH; uniform mat4 uM; uniform float uK, uStep, uRound, uZ[${N}], uT[${N}], uL[${N + 1}]; uniform vec4 uBox[${N}];   // uBox: each sheet's extent in uv (min x, min y, max x, max y)   // uZ: top of each sheet, uT: its thickness, uL: the height each sheet is cut at (uL[N] = the top)
uniform vec3 uSun;
float hAt(vec2 uv){ return texture(uH, clamp(uv, 0., 1.)).r; }
bool outBox(vec2 uv, int b){ vec4 r = uBox[b]; return uv.x < r.x || uv.y < r.y || uv.x > r.z || uv.y > r.w; }
float inIsland(vec2 uv, int b){ vec4 t = texture(uH, clamp(uv, 0., 1.)); return uRound > .5 ? step(.5, b == 0 ? t.g : t.b) : 1.; }
vec3 world(vec2 uv, float z){ return vec3((uv.x - .5) * uK, (.5 - uv.y) * uK, z); }
`;
  const LIGHT = `
uniform vec3 uSunC, uBg, uLo3, uHi3, uSnow, uWall, uLine; uniform float uDark;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// sky still seen past an edge at distance d (negative: underneath it) of something h above
float edgeOcc(float d, float h){ return .5 * (1. - d / sqrt(d * d + h * h + 1e-6)); }
// march the sun ray up through every sheet from 'from' upward: dense next to what casts it, softer far away
float sunVis(vec2 uv, float z, int from){
  vec2 d = uSun.xy / max(uSun.z, .05); float dl = length(d), vis = 1.;
  for (int j = 0; j < ${N}; j++) {
    if (j < from) continue;
    float dz = uZ[j] - uT[j] - z; if (dz <= uK * .0004) continue;
    vec2 q = uv + vec2(d.x, -d.y) * dz / uK; if (outBox(q, j)) continue;   // cheap: most rays miss most sheets
    float run = dz * dl, pw = uK * .002 + run * .03;
    float m = min(min(q.x, 1. - q.x), min(q.y, 1. - q.y)) * uK;      // km inside the square
    float edge = smoothstep(-pw, pw, m); if (edge <= 0.) continue;
    float w = uStep * (.04 + run / uK * 1.2);
    float on = smoothstep(-w, w, hAt(q) - uL[j]) * inIsland(q, j);
    vis *= 1. - .3 * edge * on / (1. + run / uK * 4.);
  }
  return vis;
}
vec3 finish(vec3 c){ return c + (hash(gl_FragCoord.xy) - .5) / 255.; }
`;
  // sheet tops
  const T_VS = HEAD + `
in vec2 aUv; uniform float uBand; out vec2 vUv; out vec3 vP;
void main(){ int b = int(uBand); vUv = clamp(mix(uBox[b].xy, uBox[b].zw, aUv), .5 / ${C}., 1. - .5 / ${C}.); vec3 p = world(vUv, uZ[b]); vP = p; gl_Position = uM * vec4(p, 1.); }`;
  const T_FS = HEAD + LIGHT + `
uniform float uBand; in vec2 vUv; in vec3 vP; out vec4 o;
void main(){
  int b = int(uBand); if (outBox(vUv, b)) discard;
  float h = hAt(vUv), lev = uL[b], up = uL[b + 1] - lev;
  if (h < lev || inIsland(vUv, b) < .5) discard;                                      // the sheet is cut along its contour
  vec2 e = 1. / vec2(textureSize(uH, 0));
  vec2 gr = vec2(hAt(vUv + vec2(e.x, 0.)) - hAt(vUv - vec2(e.x, 0.)), hAt(vUv - vec2(0., e.y)) - hAt(vUv + vec2(0., e.y))) / (2. * e * uK);
  float g = max(length(gr), 1e-3), t = uBand / ${(N - 1).toFixed(1)};
  vec3 alb = mix(uLo3, uHi3, pow(t, .85));
  alb = mix(alb, uSnow, smoothstep(4.15, 4.45, lev) * .55);
  float ao = 1.;
  if (b < ${N - 1}) {                                                 // shade under the sheet above, strongest at its edge
    float gapUp = uZ[b + 1] - uT[b + 1] - uZ[b], din = (lev + up - h) / g;
    float open = smoothstep(0., uK * .02, gapUp);                    // lying flat there is only the card's own step
    ao = 1. - mix(.1 * exp(-max(din, 0.) / (uK * .0012)), min(.24, .6 * edgeOcc(din, gapUp * .35 + uT[b + 1] * 1.5 + uK * .002)), open);
  }
  float vis = sunVis(vUv, vP.z, b + 1);
  vec3 c = alb * mix(vec3(.8, .81, .86) + .04 * uDark, uSunC, vis) * ao;
  float f = (h - lev) / (up * .5), fw = fwidth(f);                // one fine contour halfway up each sheet, like the paper map
  c = mix(c, c * (1. - .09 - .08 * uDark), (1. - smoothstep(.4, 1.2, abs(fract(f + .5) - .5) / max(fw, 1e-4))) * step(.5, f) * step(f, 1.5) * smoothstep(1.5, .6, fw));
  float fe = (h - lev) / max(fwidth(h), 1e-5);                       // the cut edge, one fine ink line
  if (b > 0) c = mix(c, uLine, (1. - smoothstep(.6, 1.8, fe)) * .55);
  c *= 1. + (vnoise(vP.xy / uK * 900.) - .5) * .035 + (vnoise(vP.xy / uK * 60. + uBand * 7.) - .5) * .03;   // paper tooth
  o = vec4(finish(c), 1.);
}`;
  // cut walls: vertical strips along each sheet's contour, one card thick
  const W_VS = HEAD + `
in vec2 aUv; in vec2 aN; in vec2 aBF; out vec2 vUv; out vec2 vN; out float vF; out float vB; out float vZ;
void main(){ int b = int(aBF.x); vec3 p = world(aUv, uZ[b] - aBF.y * uT[b]); vUv = aUv; vN = aN; vF = aBF.y; vB = aBF.x; vZ = p.z; gl_Position = uM * vec4(p, 1.); }`;
  const W_FS = HEAD + LIGHT + `
in vec2 vUv; in vec2 vN; in float vF; in float vB; in float vZ; out vec4 o;
void main(){
  vec3 n = normalize(vec3(vN, .12)); float ndl = max(dot(n, normalize(uSun)), 0.);
  float vis = sunVis(vUv + vec2(vN.x, -vN.y) * .004, vZ, int(vB + .5) + 1);
  vec3 alb = mix(uLo3, uHi3, pow(vB / ${(N - 1).toFixed(1)}, .85));
  alb = mix(alb, uWall, .38) * .955;                                   // the cut card: a paler fibrous core
  vec2 wp = vUv * uK;
  alb *= 1. + (vnoise(vec2(dot(wp, vec2(31., 23.)), vZ / uK * 900. + vB * 5.)) - .5) * .05;   // faint laminations
  alb *= 1. + .06 * (1. - smoothstep(0., .22, vF));                   // burnished top edge
  vec3 c = alb * (.55 + .55 * ndl * vis * uSunC) * (1. - .22 * vF * vF);
  o = vec4(finish(c), 1.);
}`;
  // the paper under it all, which takes the whole stack's shadow
  const P_VS = HEAD + `
in vec2 aUv; out vec2 vUv; out vec3 vP;
void main(){ vUv = aUv; vec3 p = world(aUv, uZ[0] - uT[0] - uK * .0004); vP = p; gl_Position = uM * vec4(p, 1.); }`;
  // the flat map around the mountain, drawn once into a texture (3 x the square, centred on it): drawing it
  // fresh every frame over the whole screen was too slow for phones
  const M_VS = HEAD + `
in vec2 aUv; out vec2 vUv;
void main(){ vUv = aUv; gl_Position = vec4((aUv + 1.) / 3. * 2. - 1., 0., 1.); }`;
  const M_FS = HEAD + LIGHT + `
uniform sampler2D uS; uniform float uRing;
in vec2 vUv; out vec4 o;
// the sharp grid in the square, the wide coarse ring around it, blended across the square's rim
float mapH(vec2 uv){
  float C = ${C}.; vec2 s = ((C - 1.) + uv * C - .5) / 3. + .5; s /= C;
  vec2 q = abs(uv - .5); float w = uRing > .5 ? smoothstep(.5, .46, max(q.x, q.y)) : 1.;
  return mix(texture(uS, s).r, hAt(uv), w);
}
void main(){
  float far = uRing > .5 ? 1.5 : .5, rim = max(abs(vUv.x - .5), abs(vUv.y - .5)) - far;   // uv outside the drawn ground
  vec2 e = vec2(1.2 / ${C}.); float h = mapH(vUv);
  vec2 gr = vec2(mapH(vUv + vec2(e.x, 0.)) - mapH(vUv - vec2(e.x, 0.)), mapH(vUv - vec2(0., e.y)) - mapH(vUv + vec2(0., e.y))) / (2. * e * uK);
  vec3 n = normalize(vec3(-gr * 1.6, 1.)); float sh = dot(n, normalize(vec3(-.6, .6, .7)));
  float t = clamp((h - uL[0] + 2.5 * uStep) / (3. * uStep), 0., 1.);
  vec3 m = mix(uBg, uBg * (.95 + .06 * sh), .7) * mix(vec3(1.), mix(uLo3, uBg, .5) / max(uBg, vec3(.05)), .12 * t);   // faint: it is only the setting
  float f = h / .1, fw = fwidth(f);                                   // a fine contour line every 100 m, as on the paper map
  m = mix(m, uLine, (1. - smoothstep(.5, 1.4, abs(fract(f + .5) - .5) / max(fw, 1e-4))) * (.07 - .035 * uDark));
  o = vec4(m, smoothstep(0., uRing > .5 ? .4 : .06, -rim));           // fades out into the paper toward the edge
}`;
  const P_FS = HEAD + LIGHT + `
uniform sampler2D uMap;
in vec2 vUv; in vec3 vP; out vec4 o;
void main(){
  vec2 q = abs(vUv - .5) - .5; float sd = (length(max(q, 0.)) + min(max(q.x, q.y), 0.)) * uK;   // km outside the square
  float vis = sunVis(vUv, vP.z, 0);
  float ao = uRound > .5 ? 1. : 1. - .35 * exp(-max(sd, 0.) / (uK * .006)) - .12 * exp(-max(sd, 0.) / (uK * .05));
  vec3 c = uBg;
  vec2 s3 = (vUv + 1.) / 3.;
  if (uRound > .5 && s3.x > 0. && s3.y > 0. && s3.x < 1. && s3.y < 1.) { vec4 m = texture(uMap, s3); c = mix(uBg, m.rgb, m.a); }
  c *= mix(vec3(.8, .81, .85) + .1 * uDark, vec3(1.), vis) * ao;
  o = vec4(finish(c), 1.);
}`;
  const R_VS = HEAD + `
in vec3 aP; in float aB;
void main(){ vec3 p = world(aP.xy, (aB < 0. ? uZ[0] - uT[0] - uK * .0004 : uZ[int(aB)]) + uK * .0008); gl_Position = uM * vec4(p, 1.); }`;
  const R_FS = `#version 300 es
precision highp float; out vec4 o; uniform vec3 uCol; void main(){ o = vec4(uCol, 1.); }`;

  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  function palette() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark';
    const T = DESIGN.themes[dark ? 'dark' : 'light'], A = DESIGN.alert[dark ? 'dark' : 'light'];
    // lo/hi = the lowest and highest sheet, wall = how much darker the cut card core is, line = the cut edges.
    // Dark is Summit Noir: charcoal sheets with white edges.
    // colour schemes (owner, 19 Dec: "the off white looks very basic")
    const SCHEMES = {
      copper: { lo: '#6e3f24', hi: '#e9c9a6', snow: '#f7eee4', wall: '#8a4f2e', line: '#f3e3d0', bg: '#2a231f', route: '#f0b48a', deep: true },
      glacier: { lo: '#7d93a6', hi: '#e9f0f5', snow: '#ffffff', wall: '#9fb2c2', line: '#24364a', bg: '#dfe7ed', route: '#b8734a' },
      night: { lo: '#2f3a4c', hi: '#c9d3df', snow: '#eef3f8', wall: '#1f2836', line: '#cf8f66', bg: '#151b26', route: '#cf8f66', deep: true },
      atlas: { lo: '#8fa58a', hi: '#d9c7a4', snow: '#f8f6f1', wall: '#b59f7d', line: '#3b3a33', bg: '#f1ede3', route: '#a3473b' },
    };
    // owner's pick, 19 Dec: Atlas by day, Copper dusk in dark mode (&expal= still tries the others)
    const sc = SCHEMES[new URLSearchParams(location.search).get('expal') || (dark ? 'copper' : 'atlas')];
    if (sc && sc.deep && dark) sc.bg = T.paper;                           // owner, 19 Dec: the ground stays dark mode's charcoal
    if (sc) return { lo: hex(sc.lo), hi: hex(sc.hi), snow: hex(sc.snow), wall: hex(sc.wall), line: hex(sc.line), bg: hex(sc.bg), route: hex(sc.route), sunC: [1.04, 1.01, .96], dark: !!sc.deep, css: sc };
    return dark ? { lo: hex(T.paperHigh), hi: hex('#4a525d'), snow: hex(T.snow), wall: hex(T.groundDeep), line: hex(T.ridgeLine), bg: hex(T.paper), route: hex(A.danger), sunC: [1.05, 1.03, 1], dark }
      : { lo: hex(T.groundFar), hi: hex(T.paperHigh), snow: hex('#eef0f2'), wall: [.87, .78, .68], line: hex(T.ink), bg: hex(T.paper), route: hex(A.danger), sunC: [1.04, 1.01, .96], dark };
  }

  // contour of the height grid at one level, as segments in uv. The grid is padded with a very low rim, so a
  // sheet that reaches the edge of the square is closed along the edge too.
  function contour(H, lev, out, band, M) {
    const P = C + 2, pad = -1e3, g = (I, J) => (I < 1 || J < 1 || I > C || J > C || (M && !M[(J - 1) * C + I - 1]) ? pad : H[(J - 1) * C + I - 1]);
    const uvOf = (I, J) => [(I - .5) / C, (J - .5) / C];
    const cut = (I0, J0, I1, J1) => { const a = g(I0, J0), b = g(I1, J1), t = Math.min(1, Math.max(0, (lev - a) / (b - a))), p = uvOf(I0, J0), q = uvOf(I1, J1); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
    for (let J = 0; J < P - 1; J++) for (let I = 0; I < P - 1; I++) {
      const k = (g(I, J) >= lev ? 8 : 0) | (g(I + 1, J) >= lev ? 4 : 0) | (g(I + 1, J + 1) >= lev ? 2 : 0) | (g(I, J + 1) >= lev ? 1 : 0);
      if (k === 0 || k === 15) continue;
      const T = () => cut(I, J, I + 1, J), R = () => cut(I + 1, J, I + 1, J + 1), B = () => cut(I, J + 1, I + 1, J + 1), L = () => cut(I, J, I, J + 1);
      const segs = { 1: [[L, B]], 2: [[B, R]], 3: [[L, R]], 4: [[T, R]], 5: [[L, T], [B, R]], 6: [[T, B]], 7: [[L, T]], 8: [[L, T]], 9: [[T, B]], 10: [[T, R], [L, B]], 11: [[T, R]], 12: [[L, R]], 13: [[B, R]], 14: [[L, B]] }[k];
      for (const [fa, fb] of segs) {
        const a = fa(), b = fb(); let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        // outward = toward the lower ground: test which side of the segment is below the level
        const m = [(a[0] + b[0]) / 2 + nx * .3 / C, (a[1] + b[1]) / 2 + ny * .3 / C], I2 = m[0] * C + .5, J2 = m[1] * C + .5;
        if (g(Math.round(I2), Math.round(J2)) >= lev) { nx = -nx; ny = -ny; }
        // aN is in world axes (x east, y north): uv v runs south
        const v = (p, f) => out.push(p[0], p[1], nx, -ny, band, f);
        v(a, 0); v(b, 0); v(a, 1); v(b, 0); v(b, 1); v(a, 1);
      }
    }
  }

  function build(gl, H, legs, uv) {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const prog = (v, f) => { const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
      gl.deleteShader(a); gl.deleteShader(b); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
    const g = { pT: prog(T_VS, T_FS), pW: prog(W_VS, W_FS), pP: prog(P_VS, P_FS), pR: prog(R_VS, R_FS), pM: prog(M_VS, M_FS), bufs: [], vaos: [] };
    const buf = () => { const b = gl.createBuffer(); g.bufs.push(b); return b; };
    const vao = () => { const v = gl.createVertexArray(); g.vaos.push(v); gl.bindVertexArray(v); return v; };
    const attr = (p, name, n, stride, off) => { const l = gl.getAttribLocation(p, name); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, stride, off); };
    g.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, g.tex);
    const HM = new Float32Array(C * C * 4), I = uv.isl;
    for (let k = 0; k < C * C; k++) { HM[k * 4] = H[k]; HM[k * 4 + 1] = !I || I.M0[k] ? 1 : 0; HM[k * 4 + 2] = !I || I.M1[k] ? 1 : 0; HM[k * 4 + 3] = 1; }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, C, C, 0, gl.RGBA, gl.FLOAT, HM);   // r: height, g: inside the base plate, b: inside the mountain. 16F filters linearly
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    g.ring = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, g.ring);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, C, C, 0, gl.RED, gl.FLOAT, uv.ring || H);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    g.ringOn = !!uv.ring;
    g.mvao = vao(); gl.bindBuffer(gl.ARRAY_BUFFER, buf());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 2, -1, -1, 2, 2, -1, 2, 2, -1, 2]), gl.STATIC_DRAW); attr(g.pM, 'aUv', 2, 0, 0);
    // sheet tops: each is flat, so one quad over the sheet's extent (uBox), drawn once per band at its height
    g.vao = vao();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); attr(g.pT, 'aUv', 2, 0, 0);
    // cut walls
    const w = []; for (let b = 0; b < N; b++) contour(H, uv.L[b], w, b, uv.isl && (b ? uv.isl.M1 : uv.isl.M0));
    g.wN = w.length / 6; g.wvao = vao();
    // a few points along each sheet's cut edge, where its height label can sit (the one nearest the viewer wins)
    g.cand = []; for (let b = 0; b < N; b++) g.cand.push([]);
    for (let i = 0; i < w.length; i += 36) g.cand[w[i + 4]].push(w[i], w[i + 1]);
    g.cand = g.cand.map((c) => { const k = Math.max(1, Math.floor(c.length / 2 / 48)), o = []; for (let i = 0; i < c.length; i += 2 * k) o.push(c[i], c[i + 1]); return o; });
    gl.bindBuffer(gl.ARRAY_BUFFER, buf()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(w), gl.STATIC_DRAW);
    attr(g.pW, 'aUv', 2, 24, 0); attr(g.pW, 'aN', 2, 24, 8); attr(g.pW, 'aBF', 2, 24, 16);
    // the paper underneath: a wide square around the model
    g.pvao = vao(); gl.bindBuffer(gl.ARRAY_BUFFER, buf());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-4, -4, 5, -4, -4, 5, 5, -4, 5, 5, -4, 5]), gl.STATIC_DRAW); attr(g.pP, 'aUv', 2, 0, 0);
    // route ribbon: quads along each leg, on the sheet its ground falls in
    g.rN = 0;
    if (legs.length) {
      const out = [], wkm = .03 * 11 / uv.km;
      const band = (u, v) => uv.bandOf(uv.hAt(u, v), u, v);
      for (const leg of legs) for (let i = 0; i < leg.length - 1; i++) {
        const [u0, v0] = leg[i], [u1, v1] = leg[i + 1];
        const dx = u1 - u0, dy = v1 - v0, L = Math.hypot(dx, dy) || 1, nx = -dy / L * wkm / 11, ny = dx / L * wkm / 11;
        const bb = band((u0 + u1) / 2, (v0 + v1) / 2), pt = (u, v, s) => [u + nx * s, v + ny * s, 0, bb];
        const a = pt(u0, v0, 1), b = pt(u0, v0, -1), c = pt(u1, v1, 1), d = pt(u1, v1, -1);
        out.push(...a, ...b, ...c, ...b, ...d, ...c);
      }
      g.rN = out.length / 4; g.rvao = vao();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
      attr(g.pR, 'aP', 3, 16, 0); attr(g.pR, 'aB', 1, 16, 12);
    }
    gl.bindVertexArray(null);
    const U = (p) => { const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); } return u; };
    g.uT = U(g.pT); g.uW = U(g.pW); g.uP = U(g.pP); g.uR = U(g.pR); g.uMp = U(g.pM);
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
      <div class="ex-bar"><label>Pull apart <input id="ex-ex" type="range" min="0" max="1" step="0.01" value="${EX0}"></label></div>
      <div class="ex-note" id="ex-note"></div>
      <div class="ex-hint" id="ex-hint" aria-hidden="true"></div>`;
    return el;
  }

  // how to use it (owner, 19 Dec): shown for a few seconds each time the view opens, gone at the first touch
  let hintT = 0;
  function showHint() {
    const h = ui.querySelector('#ex-hint'), touch = matchMedia('(pointer: coarse)').matches;
    const tips = touch
      ? [['Two fingers up', 'pull apart'], ['One finger', 'turn'], ['Pinch', 'zoom'], ['Keep pulling', 'lifts the base']]
      : [['Scroll', 'pull apart'], ['Drag', 'turn and tilt'], ['Ctrl + scroll', 'zoom'], ['Keep scrolling', 'lifts the base']];
    h.innerHTML = tips.map(([k, v]) => `<span><b>${k}</b> ${v}</span>`).join('');
    clearTimeout(hintT); h.classList.add('on');
    const hide = () => { clearTimeout(hintT); h.classList.remove('on'); for (const ev of ['pointerdown', 'wheel', 'keydown']) ui.removeEventListener(ev, hide, true); };
    for (const ev of ['pointerdown', 'wheel', 'keydown']) ui.addEventListener(ev, hide, true);
    hintT = setTimeout(hide, 3500);
  }
  async function open({ host, lat, lon, name, peaks = [], trek = null, secret = [] }) {
    close(); const my = ++gen; opener = document.activeElement;
    if (!ui) { ui = makeUI(); host.append(ui); wire(); }
    else if (ui.parentNode !== host) host.append(ui);
    ui.hidden = false; ui.classList.add('loading'); document.addEventListener('keydown', onKey, true);
    ui.querySelector('#ex-title').textContent = name;
    ui.querySelector('#ex-sub').textContent = matchMedia('(pointer: coarse)').matches ? 'Two fingers up or down pull the sheets apart, one finger turns' : 'Scroll to pull the sheets apart, swipe sideways or drag to turn';
    ui.querySelector('#ex-note').textContent = 'Loading the ground…';
    ui.querySelector('#ex-tags').innerHTML = '';
    const cv = ui.querySelector('#ex-cv');
    const gl = glc || (glc = cv.getContext('webgl2', { antialias: true }));
    if (!gl || gl.isContextLost()) { ui.querySelector('#ex-note').textContent = 'This view needs WebGL2, which this browser does not offer.'; ui.classList.remove('loading'); return false; }
    let hd, ring = null, legs = [], stops = [];
    try {
      // the ground around, three times as wide and coarser: drawn as the flat map out to the screen's edges
      [hd, ring] = await Promise.all([heights(lat, lon), heights(lat, lon, HALF_KM * 3, Z - 3).catch(() => null)]);
      if (trek) {                                                        // a trek ending here: its trail and its named stops
        const [g, t] = await Promise.all([fetch(trek + 'route.geojson').then((r) => r.json()), fetch(trek + 'trek.json').then((r) => r.json()).catch(() => ({}))]);
        legs = g.features.filter((f) => f.geometry.type === 'LineString').map((f) => f.geometry.coordinates.map(([lo, la]) => hd.uv(lo, la)));
        // in the quiz a stop named after a peak not yet named ("Annapurna Base Camp") would give it away
        stops = (t.waypoints || []).filter((w) => !secret.some((n) => w.name.includes(n))).map((w) => ({ n: w.name, la: w.lonlat[1], lo: w.lonlat[0], ele: w.ele, stop: true }));
      }
    } catch (e) { if (my === gen) { ui.querySelector('#ex-note').textContent = 'The ground could not be loaded. Check the connection and try again.'; ui.classList.remove('loading'); } return false; }
    if (my !== gen) return false;
    const SM = +(new URLSearchParams(location.search).get('exsmooth') ?? 1.5) || 0;   // cells; owner, 19 Dec: theirs looked smoother
    if (SM > 0) {                                                       // soften the ground before cutting it: smoother contour lines
      const r = Math.ceil(SM * 2.5), k = []; let ks = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * SM * SM)); k.push(v); ks += v; }
      const A = hd.H, B = new Float32Array(C * C), cl = (i) => Math.max(0, Math.min(C - 1, i));
      for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { let a = 0; for (let t = -r; t <= r; t++) a += A[j * C + cl(i + t)] * k[t + r]; B[j * C + i] = a / ks; }
      for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { let a = 0; for (let t = -r; t <= r; t++) a += B[cl(j + t) * C + i] * k[t + r]; A[j * C + i] = a / ks; }
    }
    let lo = Infinity, hi = -Infinity; for (const h of hd.H) { if (h < lo) lo = h; if (h > hi) hi = h; }
    const isl = EDGE === 'island' ? island(hd.H, lo, hd.km) : null, round = !!isl, M = isl && isl.M1;
    let ctr = [0, 0], size = hd.km, yaw0 = 1.25;                                      // the mountain's middle (km from the centre) and width
    if (isl) {
      hi = -Infinity; let n = 0, x0 = C, x1 = 0, y0 = C, y1 = 0;
      for (let k = 0; k < C * C; k++) if (M[k]) { const i = k % C, j = (k / C) | 0; if (hd.H[k] > hi) hi = hd.H[k]; ctr[0] += i; ctr[1] += j; n++; x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
      ctr = [((ctr[0] / n + .5) / C - .5) * hd.km, (.5 - (ctr[1] / n + .5) / C) * hd.km];
      size = hd.km * .4;
      // where the mountain runs off the square it is cut straight: look at it from the other side, so that cut is at the back
      let ex = 0, ey = 0;
      for (let k = 0; k < C * C; k++) if (M[k]) { const i = k % C, j = (k / C) | 0; if (i < 2 || j < 2 || i > C - 3 || j > C - 3) { ex += i / C - .5; ey += .5 - j / C; } }
      if (ex || ey) yaw0 = Math.atan2(-ex, ey);
    }
    const L = levels(hd.H, isl, lo, hi), step = (hi - L[0]) / N;
    const box = []; for (let b = 0; b < N; b++) {                        // each sheet's extent, so the shaders can skip it
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0; const m = isl && (b ? isl.M1 : isl.M0);
      for (let k = 0; k < C * C; k++) if (hd.H[k] >= L[b] && (!m || m[k])) { const u = (k % C + .5) / C, v = (((k / C) | 0) + .5) / C; x0 = Math.min(x0, u); y0 = Math.min(y0, v); x1 = Math.max(x1, u); y1 = Math.max(y1, v); }
      const p = 2 / C; box.push(x0 - p, y0 - p, x1 + p, y1 + p);
    }
    const bandOf = (h, u, v) => { let b = 0; if (round) { const k = Math.min(C - 1, Math.max(0, Math.floor(v * C))) * C + Math.min(C - 1, Math.max(0, Math.floor(u * C))); if (h < L[0] || !isl.M0[k]) return -1; if (h < L[1] || !isl.M1[k]) return 0; b = 1; } while (b < N - 1 && h >= L[b + 1]) b++; return b; };
    const hAt = (u, v) => { const fx = Math.min(C - 1.001, Math.max(0, u * C - .5)), fy = Math.min(C - 1.001, Math.max(0, v * C - .5)), i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, p = (ii, jj) => hd.H[jj * C + ii];
      return (p(i, j) * (1 - a) + p(i + 1, j) * a) * (1 - b) + (p(i, j + 1) * (1 - a) + p(i + 1, j + 1) * a) * b; };
    // keep only route points inside the square, split where it leaves
    const legsIn = []; for (const leg of legs) { let cur = []; for (const p of leg) { if (p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1) cur.push(p); else if (cur.length) { if (cur.length > 1) legsIn.push(cur); cur = []; } } if (cur.length > 1) legsIn.push(cur); }
    let g;
    try { g = build(gl, hd.H, legsIn, { km: hd.km, hAt, lo, step, L, bandOf, isl, ring: ring && ring.H }); }
    catch (e) { ui.querySelector('#ex-note').textContent = 'This view could not start here.'; ui.classList.remove('loading'); return false; }
    const tagsEl = ui.querySelector('#ex-tags');
    const near = (a, b) => Math.hypot(a.uv[0] - b.uv[0], a.uv[1] - b.uv[1]) * hd.km < .4;   // closer than 400 m: one tag is enough
    const marks = [];
    for (const m of [{ n: name, here: true, la: lat, lo: lon }, ...peaks.map((p) => ({ n: p.name, la: p.lat, lo: p.lon })), ...stops]) {
      const k = { ...m, uv: hd.uv(m.lo, m.la) };
      if (k.uv[0] > .02 && k.uv[0] < .98 && k.uv[1] > .02 && k.uv[1] < .98 && !marks.some((o) => near(o, k))) marks.push(k);
    }
    const tags = marks.map((m) => { const e = document.createElement('div'); e.className = 'ex-tag' + (m.here ? ' here' : m.stop ? ' stop' : ''); e.textContent = m.here ? 'You are here' : m.n + (m.ele ? ` · ${m.ele.toLocaleString('en')} m` : ''); tagsEl.append(e); return { m, e }; });
    // heights: every second sheet of the mountain gets its cut height on its front edge, shown once the sheets are apart
    const hts = [];
    for (let b = round ? 1 : 0; b < N; b += 2) {
      if (!g.cand[b] || !g.cand[b].length) continue;
      const e = document.createElement('div'); e.className = 'ex-h'; e.textContent = `${(Math.round(L[b] * 100) * 10).toLocaleString('en')} m`; tagsEl.append(e);
      hts.push({ b, e });
    }
    st = { gl, cv, g, km: hd.km, lo, hi, step, L, bandOf, round, ctr, size, box: new Float32Array(box), hAt, tags, heights: hts, pal: palette(), ex: { u: 0, v: 0, to: EX0, omega: OMEGA }, yaw: yaw0, pitch: .58, dist: 1.05 * hd.km, need: true, raf: 0, last: 0, legs: legsIn.length };
    ui.querySelector('#ex-ex').value = EX0;
    ui.style.setProperty('--ex-bg', st.pal.css ? st.pal.css.bg : ''); ui.classList.toggle('ex-deep', !!(st.pal.css && st.pal.css.deep));   // the page's text follows the scheme
    ui.querySelector('#ex-note').textContent = `${Math.round(hd.km)} × ${Math.round(hd.km)} km · ${round ? N - 1 : N} sheets of ${Math.round(step * 1000)} m` + (legsIn.length ? ' · red: the trek' : '');
    ui.classList.remove('loading');
    if (reduced) st.ex.u = st.ex.to;
    kick(); ui.querySelector('#ex-close').focus({ preventScroll: true });
    showHint();
    return true;
  }

  // Pulling apart runs in two parts: up to 0.4 the flat sheets gain thickness, lowest first, and stack into a solid
  // mountain; after that gaps open between them, from the top down. Returns each sheet's top and its thickness.
  const zOf = (km, ex, plate) => {
    const a = ex / .4, b = (ex - .4) / .6, over = sm((ex - 1) / OVER), Z = [], T = []; let z = 0;
    for (let k = 0; k < N; k++) {
      const u = k / (N - 1), th = TH * km * sm(a * 1.5 - .5 * u), gap = b <= 0 ? 0 : GAP * km * sm(b * 1.6 - .6 * (1 - u));
      // the base plate: lifts only past fully open, against a stiff spring; the mountain rests on it
      const g = plate ? (k === 0 ? GAP * km * 1.3 * over : k === 1 ? 0 : gap) : (k ? gap : 0);
      z += th + g + km * .00006; Z.push(z); T.push(th);
    }
    return [Z, T];
  };
  function frame() {
    const { gl, cv, g, km, lo, step, pal } = st;
    const dpr = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h);
    const ex = st.ex.u, [Zs, Ts] = zOf(st.size, Math.max(0, ex), st.round), zc = Zs[N - 1] * .4; st.Zs = Zs; st.Ts = Ts;
    const tgt = [st.ctr[0] * .85, st.ctr[1] * .85, zc - km * .04], e = [tgt[0] + st.dist * Math.cos(st.pitch) * Math.sin(st.yaw), tgt[1] - st.dist * Math.cos(st.pitch) * Math.cos(st.yaw), zc + st.dist * Math.sin(st.pitch)];
    const M = st.M = mul(persp(.62, w / h, km * .05, km * 14), lookAt(e, tgt, [0, 0, 1]));
    gl.clearColor(pal.bg[0], pal.bg[1], pal.bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    // one fixed afternoon sun from the north-west, the way maps are lit, low enough for long shadows
    const az = -Math.PI / 4, el = .62, sun = [Math.cos(el) * Math.sin(az), Math.cos(el) * Math.cos(az), Math.sin(el)];
    const common = (U) => {
      gl.uniformMatrix4fv(U.uM, false, M); gl.uniform1f(U.uK, km); gl.uniform1f(U.uStep, step); gl.uniform1fv(U.uL, st.L); if (U.uRound) gl.uniform1f(U.uRound, st.round ? 1 : 0); gl.uniform1fv(U.uT, st.Ts);
      gl.uniform1fv(U.uZ, Zs); if (U.uBox) gl.uniform4fv(U.uBox, st.box); if (U.uSun) gl.uniform3fv(U.uSun, sun);
      for (const [u, v] of [['uBg', pal.bg], ['uLo3', pal.lo], ['uHi3', pal.hi], ['uSnow', pal.snow], ['uWall', pal.wall], ['uLine', pal.line], ['uSunC', pal.sunC]]) if (U[u]) gl.uniform3fv(U[u], v);
      if (U.uDark) gl.uniform1f(U.uDark, pal.dark ? 1 : 0);
      if (U.uH) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.tex); gl.uniform1i(U.uH, 0); }
      if (U.uS) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, g.ring); gl.uniform1i(U.uS, 1); gl.uniform1f(U.uRing, g.ringOn ? 1 : 0); gl.activeTexture(gl.TEXTURE0); }
    };
    if (st.round && !g.map) {                                          // the flat map, drawn once
      const MS = 1024, fb = gl.createFramebuffer(); g.map = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, g.map); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, MS, MS, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, g.map, 0);
      gl.viewport(0, 0, MS, MS); gl.disable(gl.DEPTH_TEST);
      gl.useProgram(g.pM); common(g.uMp); gl.bindVertexArray(g.mvao); gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.viewport(0, 0, w, h); gl.enable(gl.DEPTH_TEST);
      gl.bindTexture(gl.TEXTURE_2D, g.map); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const af = gl.getExtension('EXT_texture_filter_anisotropic'); if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    gl.useProgram(g.pP); common(g.uP); if (g.uP.uMap) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, g.map || g.tex); gl.uniform1i(g.uP.uMap, 2); gl.activeTexture(gl.TEXTURE0); }
    gl.bindVertexArray(g.pvao); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.useProgram(g.pT); common(g.uT); gl.bindVertexArray(g.vao);
    for (let b = 0; b < N; b++) { gl.uniform1f(g.uT.uBand, b); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.useProgram(g.pW); common(g.uW); gl.bindVertexArray(g.wvao); gl.drawArrays(gl.TRIANGLES, 0, g.wN);
    if (g.rN) { gl.useProgram(g.pR); common(g.uR); gl.uniform3fv(g.uR.uCol, pal.route); gl.bindVertexArray(g.rvao); gl.drawArrays(gl.TRIANGLES, 0, g.rN); }
    gl.bindVertexArray(null);
    const r = cv.getBoundingClientRect();
    for (const t of st.tags) {
      const b = st.bandOf(st.hAt(t.m.uv[0], t.m.uv[1]), t.m.uv[0], t.m.uv[1]), z = (b < 0 ? 0 : Zs[b]) + km * .002;
      const p = [(t.m.uv[0] - .5) * km, (.5 - t.m.uv[1]) * km, z], c = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) c[i] = M[i] * p[0] + M[4 + i] * p[1] + M[8 + i] * p[2] + M[12 + i];
      const x = (c[0] / c[3] * .5 + .5) * r.width, y = (.5 - c[1] / c[3] * .5) * r.height;
      t.x = x; t.y = y; t.on = c[3] > 0;
      t.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    const proj = (u, v, z) => { const p = [(u - .5) * km, (.5 - v) * km, z], c = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) c[i] = M[i] * p[0] + M[4 + i] * p[1] + M[8 + i] * p[2] + M[12 + i]; return c[3] > 0 ? [(c[0] / c[3] * .5 + .5) * r.width, (.5 - c[1] / c[3] * .5) * r.height] : null; };
    const apart = Math.max(0, Math.min(1, (ex - .5) / .25));                 // heights fade in once the gaps open
    for (const t of st.heights) {
      const c = g.cand[t.b], z = Zs[t.b] - Ts[t.b] * .5; t.qs = [];
      if (apart > 0) for (let i = 0; i < c.length; i += 2) { const q = proj(c[i], c[i + 1], z); if (q && q[0] > 30 && q[0] < r.width - 30 && q[1] > 30 && q[1] < r.height - 80) t.qs.push(q); }
      t.qs.sort((a, b) => b[1] - a[1]); t.qs.length = Math.min(t.qs.length, 12);   // the edge points nearest the viewer first
    }
    // a tag that would sit on top of an earlier one (the summit first, then peaks, then stops) waits until there is room
    const shown = [];
    for (const t of st.tags) {
      const w = t.w || (t.w = t.e.offsetWidth + 6), clash = shown.some((o) => Math.abs(o.y - t.y) < 22 && t.x < o.x + o.w && o.x < t.x + w);
      const on = t.on && !clash; t.e.style.opacity = on ? 1 : 0; if (on) shown.push(t);
    }
    for (const t of st.heights) {                                         // heights come last and give way to every tag
      const w = t.w || (t.w = t.e.offsetWidth + 6);
      // boxes on screen: a tag sits up and right of its point (css margin -30px 0 0 6px), a height just under its point
      const hit = (q) => shown.some((o) => { const oy = o.h ? o.y + 7 : o.y - 20, ox = o.h ? o.x : o.x + 6; return Math.abs(oy - (q[1] + 7)) < 19 && q[0] - w / 2 < ox + o.w && ox < q[0] + w / 2; });
      const q = t.qs.find((q) => !hit(q));
      t.e.style.opacity = q ? apart : 0;
      if (q) { t.e.style.transform = `translate(${q[0].toFixed(1)}px, ${q[1].toFixed(1)}px)`; shown.push({ x: q[0] - w / 2, y: q[1], w, h: true }); }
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
    else if (st && !(e.target instanceof HTMLInputElement)) {                // arrows turn and tilt, + and - pull apart and put back
      const k = { ArrowLeft: () => { st.yaw += .12; }, ArrowRight: () => { st.yaw -= .12; }, ArrowUp: () => { st.pitch = Math.min(1.45, st.pitch + .08); }, ArrowDown: () => { st.pitch = Math.max(.12, st.pitch - .08); },
        '+': () => spread(.1), '=': () => spread(.1), '-': () => spread(-.1) }[e.key];
      if (k) { e.preventDefault(); k(); st.need = true; kick(); }
    }
    if (!(e.target instanceof HTMLInputElement) && e.key !== 'Tab') e.stopPropagation();
  }
  function wire() {
    const cv = ui.querySelector('#ex-cv'), pts = new Map(); let pinch = 0, midY = null;
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (st && st.raf) cancelAnimationFrame(st.raf); st = null; glc = null; if (ui && !ui.hidden) ui.querySelector('#ex-note').textContent = 'The graphics reset. Close and open again.'; });
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
    cv.addEventListener('pointermove', (e) => {
      if (!st || !pts.has(e.pointerId)) return;
      const [px, py] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) {                                             // two fingers: pinch zooms, moving both up or down pulls apart
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), my = (a[1] + b[1]) / 2;
        if (pinch) st.dist = Math.max(st.km * .6, Math.min(st.km * 3.2, st.dist * pinch / d));
        if (midY !== null) spread((midY - my) / 260);
        pinch = d; midY = my;
      }
      else { st.yaw -= (e.clientX - px) * .006; st.pitch = Math.max(.12, Math.min(1.45, st.pitch + (e.clientY - py) * .005)); }
      st.need = true; kick();
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) { pinch = 0; midY = null; } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    // trackpad: two fingers up or down pull the sheets apart, sideways turns, a pinch (Ctrl + wheel) zooms; a mouse wheel pulls apart
    cv.addEventListener('wheel', (e) => {
      e.preventDefault(); if (!st) return;
      const px = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * px, dy = e.deltaY * px;
      if (e.ctrlKey) st.dist = Math.max(st.km * .6, Math.min(st.km * 3.2, st.dist * Math.exp(dy * .01)));
      else if (Math.abs(dx) > Math.abs(dy)) st.yaw += dx * .005;
      else spread(dy * .0018);
      st.need = true; kick();
    }, { passive: false });
    ui.querySelector('#ex-ex').addEventListener('input', (e) => { if (!st) return; st.ex.to = +e.target.value; kick(); });
    ui.querySelector('#ex-close').addEventListener('click', close);
    new ResizeObserver(() => { if (st) { st.need = true; kick(); } }).observe(cv);
  }

  // move the spread target and the slider together
  // past fully open the base plate comes away against a stiff spring and settles back when the scrolling stops
  let overT = 0;
  function spread(d) {
    if (!st) return;
    const t = st.ex.to;
    if (st.round && d > 0 && t + d > 1) st.ex.to = Math.min(1 + OVER, Math.max(t, 1) + Math.max(0, t + d - Math.max(t, 1)) * .35 * (1 + OVER - Math.max(t, 1)) / OVER);
    else st.ex.to = Math.max(0, Math.min(1, t + d));
    clearTimeout(overT); if (st.ex.to > 1) overT = setTimeout(() => { if (st && st.ex.to > 1) { st.ex.to = 1; kick(); } }, 260);
    ui.querySelector('#ex-ex').value = Math.min(1, st.ex.to); kick();
  }

  function close() {
    gen++;
    if (!ui || ui.hidden) return;
    ui.hidden = true; document.removeEventListener('keydown', onKey, true);
    if (st && st.raf) cancelAnimationFrame(st.raf);
    if (st && st.g && !st.gl.isContextLost()) { const { gl, g } = st; gl.deleteTexture(g.tex); gl.deleteTexture(g.ring); if (g.map) gl.deleteTexture(g.map); for (const p of [g.pT, g.pW, g.pP, g.pR, g.pM]) gl.deleteProgram(p); for (const v of g.vaos) gl.deleteVertexArray(v); for (const b of g.bufs) gl.deleteBuffer(b); }
    st = null;
    if (opener && opener.isConnected) opener.focus({ preventScroll: true }); opener = null;
    ui.dispatchEvent(new Event('exploded-close', { bubbles: true }));
  }

  const state = () => (st && st.g ? { open: !ui.hidden, km: st.km, lo: st.lo, hi: st.hi, ex: +st.ex.u.toFixed(3), exTo: st.ex.to, stack: st.Zs ? +(st.Zs[N - 1] / st.km).toFixed(4) : 0, walls: st.g.wN, tags: st.tags.map((t) => t.e.textContent), heights: st.heights.filter((t) => +t.e.style.opacity > .5).map((t) => t.e.textContent), legs: st.legs, frames: st.frames || 0, moving: !!st.raf } : { open: !!(ui && !ui.hidden) });
  return { open, close, state, isOpen: () => !!(ui && !ui.hidden) };
})();
