window.GLSL = {};
window.GLSL['glsl-terrain-vs'] = `#version 300 es
precision highp float;
in vec3 aPos;             // east, north, height (m)
in vec4 aAttr;            // int16: nx·32767, ny·32767, conv·2000, rel m  (rel = −32768 marks a hole)
in vec2 aFloor;           // int16: valley floor m, baked light (shadow·127 high byte, openness·255 low byte)
uniform float uHeading, uPitch, uPpr, uEye, uW, uH, uCurv, uFar;
out float vD, vH, vBehind, vFloor, vAlt;
out vec4 vAttr; out vec2 vBake, vEN;
invariant gl_Position;   // the two looks' grounds are laid over each other during the slow sunset (P.setDusk): same depths
const float PI = 3.14159265358979, TAU = 6.28318530717959;
void main() {
  float d = length(aPos.xy);
  float dx = mod(atan(aPos.x, aPos.y) - uHeading + PI, TAU) - PI;
  float alt = atan(aPos.z - d * d * uCurv - uEye, max(d, 1.0));
  vEN = aPos.xy; vD = d; vH = aPos.z; vAlt = alt; vAttr = vec4(aAttr.xy / 32767.0, aAttr.z / 2000.0, aAttr.w); vFloor = aFloor.x;
  { float b = aFloor.y < 0.0 ? aFloor.y + 65536.0 : aFloor.y; vBake = vec2(floor(b / 256.0) / 127.0, mod(b, 256.0) / 255.0); }
  vBehind = abs(dx) > 2.2 ? 1.0 : 0.0;          // triangles across the seam behind the viewer are dropped
  gl_Position = vec4(dx * uPpr / (uW * 0.5), (alt - uPitch) * uPpr / (uH * 0.5), clamp(d / uFar, 0.0, 1.0) * 2.0 - 1.0, 1.0);
}`;
window.GLSL['glsl-terrain-fs'] = `#version 300 es
precision highp float; precision highp int;   // noise cells pass 16 bits

in float vD, vH, vBehind, vFloor, vAlt;
in vec4 vAttr; in vec2 vBake, vEN;
uniform float uPxM, uRkLine;                         // radians one pixel covers; the snow line here (m)
uniform float uMaxD, uFar;
uniform vec3 uNear, uFarC, uGlow, uDeep, uMist, uHor, uSnow;
uniform float uGlowK, uDeepK, uSun, uCurvK, uHaze, uMistK, uMistLo, uMistHi, uSnowK, uSnowLine, uContA, uContI, uContLev, uSliceA, uSliceN;
uniform vec3 uContCol, uSliceCol;
uniform vec3 uSunDir, uLit; uniform float uFlat, uHazeP, uAlpen;   // Dawn / Dusk look (from the trek fly-through)
uniform float uBake, uShadowK, uAoK, uWarm;                       // baked light (theme field bake; 0 = off)
layout(location = 0) out vec4 oCol;
layout(location = 1) out vec4 oDep;
// #include dither-lib
#ifdef ROCK
// #include snowstone-lib
#endif
// #include dusk-lib
vec4 encDepth(float d) {
  float v = floor(clamp(d / uFar, 0.0, 1.0) * 16777214.0);
  return vec4(floor(v / 65536.0), mod(floor(v / 256.0), 256.0), mod(v, 256.0), 255.0) / 255.0;
}
void main() {
  if (vBehind > 0.0 || vAttr.w < -32000.0 || vD > uMaxD) discard;
  float fd = clamp(vD / uMaxD, 0.0, 1.0);
  vec3 n = normalize(vec3(vAttr.x, vAttr.y, sqrt(max(0.0, 1.0 - vAttr.x * vAttr.x - vAttr.y * vAttr.y))));
  // mist pools above the local valley floor (not at an absolute height), and thickens with distance
  float sm1 = smoothstep(uMistLo, uMistHi, vH - vFloor);
  float pool = 1.0 - sm1;
  float mist = pool * sqrt(pool) * smoothstep(0.015, 0.12, fd) * 0.9 + smoothstep(0.35, 1.0, fd) * 0.35;
#ifdef ROCK                                              // snow and stone (dark): the same ground as the map's
  float occ = mix(0.28, 1.1, smoothstep(0.35, 0.97, vBake.y));
  vec3 rn = normalize(vec3(n.xy, n.z) + vec3(0.0, 0.0, 1e-3));
  vec3 c = snowStone(vH, rn, vEN, vD * uPxM * 1.6, vAttr.w * 0.6 + tanh(vAttr.z) * 260.0, occ, mix(1.0, vBake.x, uShadowK), uSunDir, uRkLine);
  float L = clamp(dot(c, vec3(0.333)), 0.0, 1.0);
  float hz = 1.0 - exp(-pow(vD / uRkK.z, 1.1));         // cold air between the ranges
  c = mix(c, uRk[7], hz * 0.85);
  c = mix(c, uMist, min(0.8, mist * uMistK));
#else
  vec3 SUN = uSunDir;                                   // Ink & Mist / Summit Noir: north-west, 40° up
  float sh = dot(n, SUN) - SUN.z;
  // baked light: in cast shadow a lit face drops to the shade value; low openness darkens gullies and valley floors
  float S = mix(1.0, vBake.x, uBake), AO = mix(1.0, vBake.y, uBake);
  sh = mix(sh, mix(min(sh, -0.12), sh, S), uShadowK);
  float L = clamp(0.5 + sh * 1.4 * uSun + tanh(vAttr.z * uCurvK) * 0.45 - (1.0 - AO) * uAoK, 0.0, 1.0);
  L = mix(L, 0.5, pow(fd, 0.8) * uFlat);                // far ranges flatten into layered silhouettes
  vec3 c = mix(uNear, uFarC, pow(fd, 0.7));
  c = mix(c, uGlow, L * uGlowK * (1.0 - fd * 0.7));
  c = mix(c, uDeep, (1.0 - L) * uDeepK * (1.0 - fd));
  c = mix(c, uDeep, (1.0 - S) * uShadowK * 0.42 * (1.0 - fd));          // cast shadow cools and darkens (fades with distance)
  c *= 1.0 - (1.0 - AO) * uAoK * 0.9 * (1.0 - 0.8 * fd);
  // first light: sunlit rock turns warm; the snow keeps its own alpenglow, so the summits still read as an ink line on the sky
  c = mix(c, uLit, uWarm * S * smoothstep(-0.05, 0.35, sh) * (1.0 - 0.6 * fd) * (1.0 - smoothstep(uSnowLine - 900.0, uSnowLine + 300.0, vH)));
  c = mix(c, uHor, pow(fd, uHazeP) * uHaze);
  // snow tone: the snowline dips on lit, convex ground and pulls back in shadow and in gullies
  float sl = uSnowLine - 450.0 * (L - 0.5) - 260.0 * tanh(0.6 * vAttr.z);
  float snow = smoothstep(sl - 300.0, sl + 1100.0, vH) * (0.55 + 0.45 * L) * (1.0 - 0.55 * fd);
  c = mix(c, uSnow, snow * uSnowK);
  // alpenglow: high faces turned to a low sun catch warm light; the shadow side stays cool
  c = mix(c, uLit, uAlpen * smoothstep(sl - 900.0, sl + 900.0, vH) * clamp(sh * 2.2 + 0.35, 0.0, 1.0) * (1.0 - 0.5 * fd));
  c = mix(c, uMist, min(0.9, mist * uMistK));
#endif
  // contours: height lines whose interval doubles with distance (50 m near → 800 m far), cross-faded between
  // intervals so they never pop, anti-aliased with the screen-space height gradient; every 5th line stronger
  if (uContA > 0.0) {
    float lev = clamp(log2(max(vD, 1.0) / 1500.0), 0.0, uContLev), k0 = floor(lev), t = lev - k0;
    float a = 0.0;
    for (int i = 0; i < 2; i++) {
      float I = uContI * exp2(k0 + float(i)), q = vH / I, w = fwidth(q);
      float line = 1.0 - smoothstep(0.0, 1.2, abs(fract(q - 0.5) - 0.5) / max(w, 1e-4));
      float major = mod(floor(q + 0.5), 5.0) == 0.0 ? 1.0 : 0.55;
      a += line * major * (i == 0 ? 1.0 - t : t) * smoothstep(0.9, 0.25, w);   // fade where lines would crowd
    }
    c = mix(c, uContCol, clamp(a * uContA * (1.0 - 0.6 * fd) * (1.0 - min(0.8, mist * uMistK)), 0.0, 1.0));
  }
  // range slices: lines of equal distance from the viewer, uSliceN per doubling of distance, so they sit evenly on
  // screen and read as cross-sections through the ranges (wire-relief look); faded where they would crowd
  if (uSliceA > 0.0) {
    float q = log2(max(vD, 200.0)) * uSliceN, w = fwidth(q);
    float line = (1.0 - smoothstep(0.0, 1.1, abs(fract(q - 0.5) - 0.5) / max(w, 1e-4))) * smoothstep(0.7, 0.2, w);
    c = mix(c, uSliceCol, clamp(line * uSliceA * (1.0 - 0.5 * fd) * (1.0 - min(0.8, mist * uMistK)), 0.0, 1.0));
  }
  c = dusk(c, vAlt - 0.1 * (1.0 - sqrt(fd)), 0.5 + 0.5 * L * (1.0 - fd));   // near ground first, the far ranges last, then the sky
  oCol = vec4(dither8(c), L);                           // alpha carries the light value for the line composite
  oDep = encDepth(vD);
}`;
window.GLSL['glsl-screen-vs'] = `#version 300 es
precision highp float;
out vec2 vUv;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
window.GLSL['glsl-sky-fs'] = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uPitch, uPpr, uH, uGroundAlt, uFar, uHeading, uW, uSunK, uSunAz;
uniform vec3 uSkyTop, uSkyHor, uNear, uSunC;
layout(location = 0) out vec4 oCol;
layout(location = 1) out vec4 oDep;
// #include dither-lib
// #include dusk-lib
void main() {
  float alt = uPitch + (vUv.y - 0.5) * uH / uPpr;
  if (alt < uGroundAlt) {                               // the ground right under the viewer, inside the first ring
    float v = floor(12.0 / uFar * 16777214.0);
    oCol = vec4(dusk(uNear, alt - 0.1, 0.75), 1.0);   // as the terrain shader does right in front of the viewer
    oDep = vec4(floor(v / 65536.0), mod(floor(v / 256.0), 256.0), mod(v, 256.0), 255.0) / 255.0;
    return;
  }
  float t = pow(smoothstep(-0.02, 0.26, alt), 0.8);
  vec3 c = mix(uSkyHor, uSkyTop, t);
  if (uSunK > 0.0) {                                    // warm band on the horizon, strongest toward the low sun
    float az = uHeading + (vUv.x - 0.5) * uW / uPpr, el = max(alt, 0.0);
    c = mix(c, uSunC, uSunK * exp(-el * 9.0) * (0.3 + 0.7 * pow(max(cos(az - uSunAz), 0.0), 5.0)));
  }
  c = dusk(c, alt, 0.5 * exp(-5.0 * max(alt, 0.0)));   // in the sky it thins out as it rises
  oCol = vec4(dither8(c), 1.0);
  oDep = vec4(1.0);                                     // sky: the largest encoded distance
}`;
window.GLSL['glsl-line-vs'] = `#version 300 es
precision highp float;
in vec3 aP0, aP1;          // east, north, height (m)
in vec4 aB0, aB1;          // u, weight, gully, flag (unsigned bytes, normalised)
uniform float uHeading, uPitch, uPpr, uEye, uW, uH, uCurv, uFar, uMaxD, uHalfW, uWMax, uGullyK, uTier0, uTier1;
out float vA, vSide, vU;
const float PI = 3.14159265358979, TAU = 6.28318530717959;
float sm(float a, float b, float x) { return smoothstep(a, b, x); }
void main() {
  int corner = gl_VertexID;                              // 0..3 triangle strip: (end, side)
  float endK = float(corner >> 1), side = float(corner & 1) * 2.0 - 1.0;
  float d0 = length(aP0.xy), d1 = length(aP1.xy);
  float x0 = mod(atan(aP0.x, aP0.y) - uHeading + PI, TAU) - PI, x1 = mod(atan(aP1.x, aP1.y) - uHeading + PI, TAU) - PI;
  vec2 s0 = vec2(x0, atan(aP0.z - d0 * d0 * uCurv - uEye, max(d0, 1.0)) - uPitch) * uPpr;
  vec2 s1 = vec2(x1, atan(aP1.z - d1 * d1 * uCurv - uEye, max(d1, 1.0)) - uPitch) * uPpr;
  float flag = floor(aB0.w * 255.0 + 0.5), tier = mod(flag, 2.0);
  bool drop = flag >= 2.0 || abs(x0) > 2.2 || abs(x1 - x0) > 1.0 || min(d0, d1) > uMaxD;
  vec3 P = mix(aP0, aP1, endK); vec4 B = mix(aB0, aB1, endK);
  float d = mix(d0, d1, endK); vec2 sp = mix(s0, s1, endK);
  vec2 t = s1 - s0; t = dot(t, t) > 1e-8 ? normalize(t) : vec2(1.0, 0.0);
  vec2 q = sp + vec2(-t.y, t.x) * side * uHalfW;
  float u = B.x, conv = (B.z * 255.0 - 127.0) / 127.0;   // tanh(0.6·conv)
  float a = B.y * uWMax
          * (1.0 - min(1.0, 1.15 * d / uMaxD)) * (0.25 + 0.75 * sm(2000.0, 25000.0, d))
          * sm(0.0, 0.06, u) * sm(0.0, 0.4, 1.0 - u)
          * (1.0 - uGullyK * sm(0.0, 1.0, -conv))
          * (tier < 0.5 ? uTier0 : uTier1);
  vA = drop ? 0.0 : a; vSide = side * uHalfW; vU = u;
  // the mesh sits on the highest point of each ring cell, a little above the true ground the lines follow, so
  // lines pass the depth test within 3 % + 40 m of the terrain in front of them (the spike's visibility rule)
  float z = clamp((d * 0.97 - 40.0) / uFar, 0.0, 1.0) * 2.0 - 1.0;
  gl_Position = drop ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(q.x / (uW * 0.5), q.y / (uH * 0.5), z, 1.0);
}`;
window.GLSL['glsl-line-fs'] = `#version 300 es
precision highp float;
in float vA, vSide, vU;
uniform float uCore, uPx, uFade, uAccK;
out vec4 o;
void main() {
  // box-filtered coverage of a uCore-wide line in a uPx-wide pixel (css px)
  float cov = clamp((uCore * 0.5 + uPx * 0.5 - abs(vSide)) / uPx, 0.0, 1.0) * min(1.0, uCore / uPx);
  o = vec4(vA * cov * uFade * uAccK, 0.0, 0.0, 0.0);
}`;
window.GLSL['glsl-edge-fs'] = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uCol, uDep, uAcc;
uniform float uFar, uMaxD, uEdgeK, uSkyA, uRidgeA, uSweepR, uSkyAlpha, uAccK, uFlowGain, uFlowMax, uMaxC, uFlowBlur, uFlowSoft, uFlowGlow;
uniform float uRho;
uniform vec3 uLine, uFlowCol, uGlowCol;
out vec4 o;
float dist(ivec2 p) {
  ivec2 sz = textureSize(uDep, 0);
  if (p.y >= sz.y) return 1e9;                         // above the top edge: treat as sky
  vec4 e = texelFetch(uDep, clamp(p, ivec2(0), sz - 1), 0) * 255.0;
  float v = round(e.r) * 65536.0 + round(e.g) * 256.0 + round(e.b);
  return v >= 16777215.0 ? 1e9 : v / 16777214.0 * uFar;
}
// line strength of a crest at pixel p (0 if p is not a crest)
float crest(ivec2 p) {
  float dn = dist(p); if (dn > 1e8) return 0.0;
  float df = dist(p + ivec2(0, 1));
  if (df > 1e8) return uSkyA * (1.0 - 0.7 * smoothstep(0.7 * uMaxD, uMaxD, dn));                 // skyline
  float rho = df / dn - 1.0;
  if (rho < uRho || df - dn < 0.025 * dn) return 0.0;
  float w = 0.15 + 0.85 * smoothstep(uRho, 1.0, rho);
  return uRidgeA * w * (1.0 - 0.45 * sqrt(dn / uMaxD)) * (1.0 - smoothstep(0.55 * uMaxD, uMaxD, dn));
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 base = texelFetch(uCol, p, 0);
  vec3 c = base.rgb;
  // flow lines: the accumulated sum compressed (1 − e^(−k·v)), dimmer in shadow (alpha holds the light value)
  if (uAccK > 0.0) {
    float v = texelFetch(uAcc, p, 0).r * uAccK;
    // icy look: blend the lines with a soft 12-tap disc around them (frost), and lay a faint cold glow over the caps
    if (uFlowBlur > 0.0) {
      float b = v * 0.25, r = uFlowBlur;
      for (int i = 0; i < 12; i++) {
        float an = float(i) * 0.5236 + (i >= 6 ? 0.2618 : 0.0), rr = i >= 6 ? r : r * 0.5;
        b += texelFetch(uAcc, p + ivec2(round(vec2(cos(an), sin(an)) * rr)), 0).r * uAccK * (i >= 6 ? 0.0625 : 0.0625);
      }
      float g = uFlowMax * (1.0 - exp(-uFlowGain * b)) * (0.5 + 0.5 * base.a);
      c = mix(c, uGlowCol, g * uFlowGlow);
      v = mix(v, b, uFlowSoft);
    }
    c = mix(c, uFlowCol, uFlowMax * (1.0 - exp(-uFlowGain * v)) * (0.5 + 0.5 * base.a));
  }
  float a = max(crest(p), 0.3 * crest(p + ivec2(0, 1)));     // 1 px line plus a fainter pixel under it
  c = mix(c, uLine, clamp(a * uEdgeK, 0.0, 1.0));
  c = min(c, vec3(uMaxC));                               // never pure white (dark: lines + outlines stay soft)
  // fly-in sweep: ranges appear nearest first out to uSweepR, the sky last (uSweepR < 0: no sweep)
  float d = dist(p), al = d > 1e8 ? uSkyAlpha : (uSweepR < 0.0 ? 1.0 : 1.0 - smoothstep(0.75 * uSweepR, uSweepR + 1.0, d));
  o = vec4(c * al, al);                                 // c is already dithered (terrain and sky write it so)
}`;
window.GLSL['glsl-dusk-lib'] = `// last light (src/last-light.js): a soft band of warm light rises from the bottom of the picture; behind it the colour drains
// to grey. It goes by the angle above the horizon, not by the height of the ground, so it has no edge that follows the terrain mesh.
uniform vec4 uDusk;                        // middle of the band and its half depth (radians), how strong the light, how strong the grey
uniform vec3 uDuskC;
vec3 dusk(vec3 c, float a, float k) {
  if (uDusk.z + uDusk.w <= 0.0) return c;
  const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
  float e = (a - uDusk.x) / uDusk.y;
  c = mix(c, (0.05 + 0.72 * dot(c, LUM)) * vec3(0.96, 0.99, 1.04), uDusk.w * (1.0 - smoothstep(-1.6, 1.2, e)));
  return mix(c, uDuskC * (0.42 + 0.68 * dot(c, LUM)), uDusk.z * k * exp(-e * e));
}`;
window.GLSL['glsl-dither-lib'] = `// anti-banding (Swarm study): about one step of an 8-bit channel of triangular noise, fixed to the pixel so it
// never shimmers. Soft gradients (dawn sky, haze, mist) break into grain too fine to see instead of visible bands.
// The hash needs 32-bit integers: fragment ints default to mediump, which may be 16 bits on phone GPUs.
// Call it once per pixel, on the value that is about to be rounded (for premultiplied output, on c * alpha).
float ditherHash(highp uvec2 q) { q *= uvec2(1597334673u, 3812015801u); highp uint n = (q.x ^ q.y) * 1597334673u; return float(n) / 4294967296.0; }
vec3 dither8(vec3 c) {
  vec2 p = gl_FragCoord.xy;
  float a = fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));   // interleaved gradient noise
  return clamp(c + (a + ditherHash(uvec2(p)) - 1.0) / 255.0, 0.0, 1.0);
}`;
window.GLSL['glsl-depth-lib'] = `uniform sampler2D uDep;
uniform float uFar;
float dist(ivec2 p) {
  ivec2 sz = textureSize(uDep, 0);
  if (p.y >= sz.y) return 1e9;                         // above the top edge: sky
  vec4 e = texelFetch(uDep, clamp(p, ivec2(0), sz - 1), 0) * 255.0;
  float v = round(e.r) * 65536.0 + round(e.g) * 256.0 + round(e.b);
  return v >= 16777215.0 ? 1e9 : v / 16777214.0 * uFar;
}`;
window.GLSL['glsl-crest-fs'] = `#version 300 es
precision highp float;
// #include depth-lib
uniform float uMaxD, uRho, uGap, uEye, uCurv, uPitch, uPpr, uS, uCH, uFocusLo, uFocusHi;
out vec4 o;
float ridge(float dn, float df, float rhoMin, float jump) {
  float rho = df / dn - 1.0;
  if (rho < rhoMin || df - dn < jump * dn) return 0.0;
  return (0.15 + 0.85 * smoothstep(rhoMin, 1.0, rho)) * (1.0 - 0.45 * sqrt(dn / uMaxD)) * (1.0 - smoothstep(0.55 * uMaxD, uMaxD, dn));
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  o = vec4(0.0);
  float dn = dist(p); if (dn > 1e8) return;
  float up = dist(p + ivec2(0, 1)), lx = dist(p + ivec2(1, 0)), rx = dist(p - ivec2(1, 0));
  if (up > 1e8 || lx > 1e8 || rx > 1e8) { o.r = 1.0; return; }
  float l = max(ridge(dn, up, uRho, 0.025), max(ridge(dn, lx, 0.12, 0.04), ridge(dn, rx, 0.12, 0.04)));
  if (l <= 0.0) return;
  for (int k = 2; k <= 12; k++) { if (float(k) > uGap) break; if (dist(p + ivec2(0, k)) > 1e8) return; }
  float alt = uPitch + (gl_FragCoord.y / uS - uCH * 0.5) / uPpr;
  float h = uEye + dn * tan(alt) + dn * dn * uCurv;
  o = vec4(0.0, l, smoothstep(uFocusLo, uFocusHi, h), 0.0);
}`;
window.GLSL['glsl-outline-fs'] = `#version 300 es
precision highp float;
// #include depth-lib
uniform sampler2D uCrest, uCol, uCam;
uniform float uMaxD, uThick, uFillA, uSweepR, uSkyAlpha, uEdgeK, uRidgeA, uLow, uSkyR, uGlowR;
uniform float uCamOn, uCamF, uRoll, uPitch, uPpr, uS, uVW, uVH, uCW, uCH;
uniform vec3 uLine, uSkyLine, uPaper, uPaperFar;
out vec4 o;
// #include dither-lib
// the camera pixel in the direction of buffer pixel f: this view maps azimuth and altitude linearly to x and y;
// the lens is rectilinear (tangents), pitched by uPitch and rolled by uRoll
vec3 camAt(vec2 f) {
  float dx = (f.x / uS - uCW * 0.5) / uPpr, alt = uPitch + (f.y / uS - uCH * 0.5) / uPpr;
  float ca = cos(alt), sa = sin(alt), cp = cos(uPitch), sp = sin(uPitch), cd = cos(dx);
  float fw = ca * cd * cp + sa * sp;
  if (fw < 0.05) return vec3(0.0);
  vec2 t = vec2(ca * sin(dx), sa * cp - ca * cd * sp) / fw;
  vec2 r = mat2(cos(uRoll), sin(uRoll), -sin(uRoll), cos(uRoll)) * t;
  vec2 uv = vec2(0.5 + r.x * uCamF / uVW, 0.5 - r.y * uCamF / uVH);
  return any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))) ? vec3(0.0) : texture(uCam, uv).rgb;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), sz = textureSize(uCrest, 0) - 1;
  bool cam = uCamOn > 0.5;
  float d = dist(p);
  vec3 fill = cam ? camAt(gl_FragCoord.xy) : d > 1e8 ? texelFetch(uCol, p, 0).rgb : mix(uPaper, uPaperFar, pow(clamp(d / uMaxD, 0.0, 1.0), 0.8));
  // the skyline: a fine copper core of radius uSkyR with a soft copper glow out to uGlowR beyond it
  float sky = 0.0, glow = 0.0, a = 0.0, R = uThick + 0.75;
  int r = min(3, int(ceil(max(R, uSkyR + uGlowR))));
  for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) {
    if (abs(i) > r || abs(j) > r) continue;
    float l = length(vec2(i, j));
    vec4 c = texelFetch(uCrest, clamp(p + ivec2(i, j), ivec2(0), sz), 0);
    float w = clamp(R - l, 0.0, 1.0), inner = c.g * (cam ? smoothstep(0.75, 1.0, c.b) : mix(uLow, 1.0, c.b));
    sky = max(sky, c.r * (1.0 - smoothstep(uSkyR - 0.6, uSkyR + 0.6, l)));
    glow = max(glow, c.r * (1.0 - smoothstep(uSkyR, uSkyR + uGlowR, l)));
    a = max(a, inner * w);
  }
  float sa = clamp(sky * uEdgeK, 0.0, 1.0);
  a = clamp(a * uRidgeA * uEdgeK * (cam ? 1.4 : 1.1), 0.0, 1.0);
  float ga = clamp(glow * uEdgeK, 0.0, 1.0) * (cam ? 0.35 : 0.22);
  vec3 c = mix(mix(fill, cam ? uSkyLine : uLine, a), uSkyLine, max(sa, ga));
  float al = cam ? 1.0 : max(uFillA, max(a, max(sa, ga)));
  if (uSweepR >= 0.0) al *= d > 1e8 ? uSkyAlpha : 1.0 - smoothstep(0.75 * uSweepR, uSweepR + 1.0, d);
  // the sky comes from the colour target, already dithered; the paper fill and the camera picture are dithered here
  vec3 pc = c * al;
  o = vec4(cam || d <= 1e8 ? min(dither8(pc), vec3(al)) : pc, al);
}`;
// The dark theme's ground is its own program: the three ground shaders are built twice, with ROCK defined (snow and stone)
// or without (the drawn look), and only the one on screen has to be ready. One program for both made every start wait for both
window.GLSL['glsl-snowstone-lib'] = `// snow on stone, read from height, slope and a little noise (no photo, nothing to download)
uniform vec3 uRk[8];                        // plain, forest, stone, light stone, snow, light colour, sky (shadow) colour, haze
uniform vec3 uRkK;                          // slope gain, light strength, metres to the haze (panorama)
// The noise lies on fixed grids over the whole world, but world metres are too big for the shader's floats (steps of 2 m: a
// woven pattern close to the ground). So m counts from the corner of a 198 km square, and uRkAt says which square it is.
// Every grid size below divides 198,000, so the pattern runs on over a square's edge.
uniform highp ivec2 uRkAt;                  // 0,0 in the panorama, whose metres count from the viewer
ivec2 rkCell(float size){ return uRkAt * int(198000.0 / size + 0.5); }
float rkHash(ivec2 p){ uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return float((h ^ (h >> 16)) & 65535u) / 65535.0; }
float rkNoise(vec2 p, ivec2 at){ vec2 i = floor(p), f = p - i; ivec2 k = ivec2(i) + at; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rkHash(k), rkHash(k + ivec2(1, 0)), f.x), mix(rkHash(k + ivec2(0, 1)), rkHash(k + ivec2(1, 1)), f.x), f.y); }
// h: metres. n: the true slope (not flattened). m: metres on the ground from the square's corner. occ: open sky 0..1. shadow: 0 = in cast shadow. px: metres one screen pixel covers here. open: metres this spot stands above its surroundings
float rkOpen(float open){ return clamp(1.0 + clamp(open, -900.0, 300.0) / 1500.0, 0.35, 1.15); }   // no baked light on the map: valleys are simply darker
float rkSnowLine(vec2 w){ return mix(4700.0, 5700.0, 1.0 - smoothstep(0.4110, 0.4200, w.y - 0.397 * (w.x - 0.7414))) - 550.0 * (1.0 - smoothstep(0.708, 0.722, w.x)); }
const float RIB[5] = float[5](440.0, 165.0, 60.0, 22.5, 9.0);
vec3 snowStone(float h, vec3 n, vec2 m, float px, float open, float occ, float shadow, vec3 sun, float line0){
  // noise octaves fade out before they get smaller than two pixels, so nothing shimmers while the map moves
  float a1 = 1.0 - smoothstep(0.25, 0.6, px / 9000.0), a2 = 1.0 - smoothstep(0.25, 0.6, px / 2200.0), a3 = 1.0 - smoothstep(0.25, 0.6, px / 600.0), a4 = 1.0 - smoothstep(0.25, 0.6, px / 180.0);
  float n1 = a1 > 0.0 ? (rkNoise(m / 9000.0, rkCell(9000.0)) - 0.5) * a1 : 0.0, n2 = a2 > 0.0 ? (rkNoise(m / 2200.0, rkCell(2200.0)) - 0.5) * a2 : 0.0, n3 = a3 > 0.0 ? (rkNoise(m / 600.0, rkCell(600.0)) - 0.5) * a3 : 0.0, n4 = a4 > 0.0 ? (rkNoise(m / 180.0, rkCell(180.0)) - 0.5) * a4 : 0.0;
  // broken rock: small bumps the height data is too coarse to hold, only when close enough to see them
  vec2 bump = vec2(0.0);
  if (a4 > 0.0) { vec2 q = m / 180.0; ivec2 k = rkCell(180.0); float c0 = rkNoise(q, k); bump += vec2(rkNoise(q + vec2(0.35, 0.0), k) - c0, rkNoise(q + vec2(0.0, 0.35), k) - c0) * a4 * 0.55; }
  float a5 = 1.0 - smoothstep(0.25, 0.6, px / 55.0);
  if (a5 > 0.0) { vec2 q = m / 55.0; ivec2 k = rkCell(55.0); float c0 = rkNoise(q, k); n4 += (c0 - 0.5) * a5 * 0.8; bump += vec2(rkNoise(q + vec2(0.35, 0.0), k) - c0, rkNoise(q + vec2(0.0, 0.35), k) - c0) * a5 * 0.5; }
  float a6 = 1.0 - smoothstep(0.25, 0.6, px / 16.5);      // the ground at the viewer's feet
  if (a6 > 0.0) { vec2 q = m / 16.5; ivec2 k = rkCell(16.5); float c0 = rkNoise(q, k), c1 = rkNoise(m / 5.0, rkCell(5.0)); n4 += ((c0 - 0.5) * 0.7 + (c1 - 0.5) * 0.4) * a6; bump += vec2(rkNoise(q + vec2(0.35, 0.0), k) - c0, rkNoise(q + vec2(0.0, 0.35), k) - c0) * a6 * 0.45; }
  float steep = length(n.xy) / max(n.z, 1e-3) * mix(1.0, 2.6, smoothstep(300.0, 1600.0, px));   // slopes read gentler when one pixel covers a kilometre
  float rough = n1 * 0.5 + n2 * 0.7 + n3 * 0.8 + n4 * 0.7;
  // the snow line climbs from the wet southern face to the dry plateau (north), and snow holds on shaded, gentle ground
  float line = line0 + n.y * -250.0;
  float snow = smoothstep(-260.0, 380.0, h - line + rough * 700.0 + clamp(open, -500.0, 500.0) * 0.5);
  vec3 stone = mix(uRk[2], uRk[3], clamp(smoothstep(4300.0, 6200.0, h) * 0.6 + rough * 0.8 + 0.12, 0.0, 1.0));
  // steep faces: gullies and ribs that run down the fall line. Noise on two upright planes, squashed in height, mixed by which way the face looks
  float wall = smoothstep(0.35, 0.95, steep), rib = 0.0; vec2 ribB = vec2(0.0);
  if (wall > 0.0 && px < 242.0) {              // past 0.55 x 440 m a pixel even the widest rib is too small to draw
    vec2 aw = abs(n.xy) / max(abs(n.x) + abs(n.y), 1e-3); float hy = h * 0.22, hw = rkNoise(m / 720.0, rkCell(720.0)) * 160.0;
    float am = 0.55;
    for (int i = 0; i < 5; i++) {
      float sc = RIB[i], on = 1.0 - smoothstep(0.2, 0.55, px / sc);
      if (on > 0.0) {
        ivec2 kx = ivec2(rkCell(sc).x, 0), ky = ivec2(rkCell(sc).y, 0); float e = 0.22, k1 = rkNoise(vec2((m.x + hw) / sc, hy / sc + 7.0), kx), k2 = rkNoise(vec2((m.y + hw) / sc, hy / sc + 31.0), ky);
        rib += (k1 * aw.y + k2 * aw.x - 0.5) * am * on;
        ribB += vec2((rkNoise(vec2((m.x + hw) / sc + e, hy / sc + 7.0), kx) - k1) * aw.y, (rkNoise(vec2((m.y + hw) / sc + e, hy / sc + 31.0), ky) - k2) * aw.x) * on * 0.9;
      }
      am *= 0.86;
    }
    rib *= wall; ribB *= wall;
  }
  stone *= 1.0 + rib * 1.5;
  bump -= ribB;
  snow *= 1.0 - smoothstep(0.84, 1.12, steep + rough * 0.6 + rib * 1.5) * 0.96;
  vec3 g = normalize(vec3(n.xy * uRkK.x + bump * (1.0 - 0.6 * snow), n.z));
  vec3 low = mix(uRk[0], uRk[1], smoothstep(250.0, 1300.0, h));
  vec3 col = mix(low, stone, smoothstep(1700.0, 3700.0, h + rough * 900.0 + steep * 500.0));
  col *= 1.0 + rough * 0.35;
  col = mix(col, uRk[4], snow);
  float d = max(dot(g, normalize(sun)), 0.0) * shadow;
  vec3 lightC = uRk[6] * (0.55 + 0.45 * g.z) * occ + uRk[5] * uRkK.y * pow(d, 1.25) * mix(1.0, occ, 0.5);
  col *= lightC; return col / (1.0 + 0.22 * col * col);   // bright snow rolls off instead of burning out
}`;
window.GLSL['glsl-terra-ground-vs'] = `#version 300 es
precision highp float;
layout(location=0) in vec2 aTex;          // mosaic texcoords [0,1], v grows south
uniform sampler2D uHeight;
uniform vec2 uTexel;                       // 1/mosaicW, 1/mosaicH
uniform vec2 uStep;                        // one mesh cell in texcoords, for the surface normal
uniform vec4 uMos;                         // mosU0, mosV0, mosUspan, mosVspan  (web-mercator normalised)
uniform vec2 uOrigin;                      // target in mercator metres
uniform mat4 uView, uProj;
uniform float uExag;
out float vH; out float vV; out vec3 vN; out float vDist; out vec2 vT;
const float R = 6378137.0, PI = 3.141592653589793;
const float BK = 1.0;                       // must match Terra.BACKDROP: the mesh skirt extent past the mosaic
uniform sampler2D uSoft; uniform float uSoftK;   // the soft first picture, and how far the sharp one has taken over (1 = only uHeight)
float dec1(sampler2D tx, vec2 t){ vec3 c = texture(tx, clamp(t, 0.0, 1.0)).rgb * 255.0; return c.r * 256.0 + c.g + c.b / 256.0 - 32768.0; }
float decode(vec2 t){ float h = dec1(uHeight, t); return uSoftK < 1.0 ? mix(dec1(uSoft, t), h, uSoftK) : h; }
float skirt(vec2 t){ vec2 o = max(-t, t - 1.0); return clamp(max(o.x, o.y) / BK, 0.0, 1.0); }   // 0 inside the mosaic, 1 at the outer skirt
uniform sampler2D uSur;                    // coarse surround mosaic (z4, the whole camera box): real ground in the backdrop
uniform vec4 uSurR;                        // its mercator rect (u0,v0,uspan,vspan)
uniform float uSurOn;                      // 0 until it has loaded
float decodeS(vec2 w){ vec3 c = texture(uSur, clamp((w - uSurR.xy) / uSurR.zw, 0.0, 1.0)).rgb * 255.0; return c.r * 256.0 + c.g + c.b / 256.0 - 32768.0; }
vec3 world(vec2 t, out float hO, out float vO){
  float wu = uMos.x + t.x * uMos.z, wv = uMos.y + t.y * uMos.w;
  float h;
  if (uSurOn > 0.5) {   // the range's own mosaic inside, the surround outside, blended over a thin band inside the edge (no seam)
    vec2 e2 = min(t, 1.0 - t); float m = smoothstep(0.0, 0.02, min(e2.x, e2.y));
    h = max(mix(decodeS(vec2(wu, wv)), decode(t), m), -60.0);         // seas stay a flat, pale water level
  } else h = mix(decode(t), 180.0, smoothstep(0.0, 0.03 / BK, skirt(t)));   // before the surround arrives: a flat foothill base just past the edge (round 7: the edge pixels smeared into streaks)
  float my = PI * (1.0 - 2.0 * wv), sec = cosh(my);
  hO = h; vO = wv;
  return vec3(R * (wu * 2.0 - 1.0) * PI - uOrigin.x, R * my - uOrigin.y, h * sec * uExag);
}
void main(){
  float h, wv; vec3 p = world(aTex, h, wv);
  float a, b; vec3 e1 = world(aTex + vec2(uStep.x, 0.0), a, b), n1 = world(aTex + vec2(0.0, uStep.y), a, b);
  vec3 nrm = normalize(cross(e1 - p, p - n1));     // east x north = up (v grows south)
  nrm = nrm.z < 0.0 ? -nrm : nrm;
  vN = normalize(vec3(nrm.xy * 0.3, nrm.z + 1e-4)); // gentle (low-exaggeration) hillshade, not the full relief slope
  vH = h; vV = wv; vT = aTex;
  vec4 vp = uView * vec4(p, 1.0); vDist = length(vp.xyz);
  gl_Position = uProj * vp;
}`;
window.GLSL['glsl-terra-ground-fs'] = `#version 300 es
precision highp float; precision highp int;   // noise cells pass 16 bits

in float vH; in float vV; in vec3 vN; in float vDist; in vec2 vT;
uniform vec4 uMos; uniform float uSurOn;      // same uniforms as the VS
uniform vec4 uTopoR;                        // the loader-contour overlay's box (mercator u0,v0,u1,v1): the canvas draws the lines inside it
uniform int uInkN; uniform vec4 uInk[4];   // wet places: centre and reach (shares of the world), strength 0..1
uniform float uTopoAmt, uDpr; uniform vec3 uTopoCol;
float cline(float h, float fw, float lv, float wpx){ return clamp(wpx * 0.5 + 0.5 - abs(h - lv) / fw, 0.0, 1.0); }
uniform sampler2D uHeight; uniform sampler2D uSur; uniform vec4 uSurR;
uniform sampler2D uSoft; uniform float uSoftK;   // see the vertex shader
float decH(sampler2D tx, vec2 t){ vec3 c = texture(tx, clamp(t, 0.0, 1.0)).rgb * 255.0; return c.r * 256.0 + c.g + c.b / 256.0 - 32768.0; }
// the contour height: the mosaic smoothed by a 3x3 gaussian tap 2.6 z7 pixels apart (the loader's sigma), the surround
// past it, blended over the same thin band as the mesh (no seam); seas held at the flat water level
float topoH(vec2 t){
  vec2 r = vec2(3.4 / 2816.0, 3.4 / 1536.0);
  float m = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ float wgt = (i == 0 ? 2.0 : 1.0) * (j == 0 ? 2.0 : 1.0); vec2 q = t + vec2(float(i), float(j)) * r; float h = decH(uHeight, q); if (uSoftK < 1.0) h = mix(decH(uSoft, q), h, uSoftK); m += wgt * h; }
  m /= 16.0;
  if (uSurOn < 0.5) return m;
  vec2 wv = uMos.xy + t * uMos.zw, e2 = min(t, 1.0 - t);
  float sur = decH(uSur, (wv - uSurR.xy) / uSurR.zw);
  return max(mix(sur, m, smoothstep(0.0, 0.02, min(e2.x, e2.y))), -60.0);
}
// round 11: the shading slope per pixel from the mosaic (the same height the mesh uses), not interpolated between
// mesh vertices, so the far ranges don't show the mesh's flat triangles
uniform vec2 uTexel; uniform float uExag, uPixN;
const float BKF = 1.0, PIF = 3.141592653589793, RF = 6378137.0;
// decode each texel, then interpolate: the GPU's own bilinear blends the packed R/G/B bytes and decodes to false steps
// every 256 m (they showed as stripes along the slopes once the light was read per pixel, round 11b)
float decF(sampler2D tx, ivec2 p){ vec3 c = texelFetch(tx, p, 0).rgb * 255.0; return c.r * 256.0 + c.g + c.b / 256.0 - 32768.0; }
float bilH(sampler2D tx, vec2 uv){ ivec2 sz = textureSize(tx, 0); vec2 f = clamp(uv, 0.0, 1.0) * vec2(sz) - 0.5; vec2 fl = floor(f), w = f - fl;
  ivec2 i0 = clamp(ivec2(fl), ivec2(0), sz - 1), i1 = clamp(ivec2(fl) + 1, ivec2(0), sz - 1);
  return mix(mix(decF(tx, i0), decF(tx, ivec2(i1.x, i0.y)), w.x), mix(decF(tx, ivec2(i0.x, i1.y)), decF(tx, i1), w.x), w.y); }
uniform sampler2D uHF; uniform float uHFOn;    // the same heights decoded to half floats (filterable)
float mosH(vec2 t){ float h = uHFOn > 0.5 ? texture(uHF, clamp(t, 0.0, 1.0)).r : bilH(uHeight, t); return uSoftK < 1.0 ? mix(bilH(uSoft, t), h, uSoftK) : h; }
float groundH(vec2 t){
  vec2 wv = uMos.xy + t * uMos.zw;
  if (uSurOn > 0.5){ vec2 e2 = min(t, 1.0 - t); float m = smoothstep(0.0, 0.02, min(e2.x, e2.y));   // read only the texture(s) this pixel needs
    if (m >= 1.0) return max(mosH(t), -60.0);
    if (m <= 0.0) return max(bilH(uSur, (wv - uSurR.xy) / uSurR.zw), -60.0);
    return max(mix(bilH(uSur, (wv - uSurR.xy) / uSurR.zw), mosH(t), m), -60.0); }
  vec2 o = max(-t, t - 1.0); return mix(mosH(t), 180.0, smoothstep(0.0, 0.03 / BKF, clamp(max(o.x, o.y) / BKF, 0.0, 1.0)));
}
vec3 pixRaw(out float hm){   // the slope here, and the mean height of the four spots it is read from
  // central differences one REAL texel either side (the phone loads the half-size mosaic): a one-sided step inside a
  // texel gave a constant slope per texel, which showed as blocky squares on the phone (round 11b)
  // while the first, soft picture sharpens, the step shrinks with it: one texel of the sharp one inside a soft texel is a flat square
  vec2 e = 1.0 / vec2(textureSize(uHeight, 0)); if (uSoftK < 1.0) e = mix(1.0 / vec2(textureSize(uSoft, 0)), e, uSoftK);
  float sec = cosh(PIF * (1.0 - 2.0 * (uMos.y + vT.y * uMos.w)));
  float a = groundH(vT + vec2(e.x, 0.0)), b = groundH(vT - vec2(e.x, 0.0)), c = groundH(vT + vec2(0.0, e.y)), d = groundH(vT - vec2(0.0, e.y)), hx = a - b, hy = c - d; hm = 0.25 * (a + b + c + d);
  float mx = 4.0 * PIF * RF * e.x * uMos.z, my = 4.0 * PIF * RF * e.y * uMos.w;
  return normalize(vec3(-hx * sec * uExag / mx, hy * sec * uExag / my, 1.0));
}
vec3 pixN(vec3 fallback){ float hm; vec3 n = pixRaw(hm); return normalize(vec3(n.xy * 0.3, n.z + 1e-4)); }
uniform sampler2D uRamp;
uniform vec2 uRes; uniform vec3 uTop, uHorizon;   // the sky behind, so the picture's border melts into it
uniform vec2 uRampRange;
uniform vec3 uSun, uLit, uShade, uFog, uContourCol;
uniform vec2 uFogRange;
uniform float uShadeStr, uFogAmt, uGrade, uContourAmt, uContourInt;
uniform float uPano, uPanoLitK; uniform vec3 uPanoNear, uPanoFar, uPanoLit;          // §13.4 blend into the panorama look near the ground
uniform float uShadeDeep, uCloseness; uniform vec2 uRelief;                          // §13 shadow depth + how "close-up" we are (0 overview .. 1 on the ground)
out vec4 o;
// #include dither-lib
#ifdef ROCK
// #include snowstone-lib
#endif
// round 12 (owner: near hills dark and blobby): inside the close-up detail patch the coarse overview mesh rode above the
// fine valleys and hid them, so the near ground showed big smooth lumps. There the overview is pushed to the back of the
// depth range: the patch always wins, and the overview still fills any sliver the patch leaves (no holes).
uniform vec4 uFineR;                        // the solid part of the finer patch around the eye, same form: nothing is drawn under it
uniform vec2 uRkO;                          // where the mosaic's corner lies in the noise's square (m)
uniform vec4 uPatchR;                       // detail patch core (mercator u0,v0,u1,v1); u1 <= u0 when there is none
void main(){
  { vec2 wq = uMos.xy + vT * uMos.zw;
    if (all(greaterThan(wq, uFineR.xy)) && all(lessThan(wq, uFineR.zw))) discard;
    gl_FragDepth = (uPatchR.z > uPatchR.x && all(greaterThan(wq, uPatchR.xy)) && all(lessThan(wq, uPatchR.zw))) ? 0.99999 : gl_FragCoord.z; }
  vec3 col;
#ifdef ROCK
  {
    vec2 rw = uMos.xy + vT * uMos.zw, m = uRkO + vT * uMos.zw * 40075016.0; float px = max(length(dFdx(m)), length(dFdy(m))), hh = vH, open = 0.0; vec3 n = vec3(vN.xy / 0.3, vN.z);
    if (gl_FragDepth < 0.99999) {                // under the close-up patch only slivers show: the mesh's own slope will do
      vec2 q = vec2(9.0 / 2816.0, 9.0 / 1536.0);   // ~8 km around: how far this spot stands above its valleys
      n = pixRaw(hh); open = hh - 0.25 * (groundH(vT + vec2(q.x, q.y)) + groundH(vT + vec2(-q.x, q.y)) + groundH(vT + vec2(q.x, -q.y)) + groundH(vT - q));
    } else px = 1e5;
    col = snowStone(hh, n, m, px, open, rkOpen(open), 1.0, uSun, rkSnowLine(rw));
  }
#else
  {                                                               // the drawn look
    float t = clamp((vH - uRampRange.x) / (uRampRange.y - uRampRange.x), 0.0, 1.0);
    vec3 base = texture(uRamp, vec2(t, 0.5)).rgb;
    vec2 oo = max(-vT, vT - 1.0); float bd = smoothstep(0.0, 0.06, max(oo.x, oo.y));   // 0 on the range's own mosaic, 1 in the backdrop
    // round 7 (owner: one unified map): the backdrop's coarse z4 heights get most of the light-overview relief too (a little less, so they don't speckle)
    // zoomed out, the mesh is finer than the screen, so the vertex slope is enough (and keeps the overview as cheap as
    // before); from zoom ~6.5 the per-pixel slope fades in
    vec3 nP = uPixN > 0.001 ? normalize(mix(vN, pixN(vN), uPixN)) : vN;
    float lum = clamp(0.5 + 0.5 * dot(normalize(vec3(nP.xy * mix(uRelief.x, 1.0 + (uRelief.x - 1.0) * 0.6, bd), nP.z)), normalize(uSun)), 0.0, 1.0);
    // overview brightens + darkens (gentle); up close switch to darken-only so lit snow keeps its tone instead of blowing to flat white
    float relief = mix(1.0 - uShadeStr * 0.5 + uShadeStr * lum, 1.0 - uShadeStr * (1.0 - lum), max(uCloseness, uRelief.y));   // light overview: darken-only too, so paper stays paper and slopes read
    col = base * relief;                                      // relief that keeps the base hue
    col = mix(col, uShade, (1.0 - lum) * uShadeDeep);              // shadow colour in the lee (deeper up close)
    col = mix(col, uLit, smoothstep(0.7, 1.0, lum) * 0.12 * (1.0 - uCloseness));   // faint highlight only at overview (it would blow out up close)
    if (uPano > 0.0) {                                             // dissolve the pastel elevation atlas into the ink-wash / Summit-Noir distance tones
      float wash = clamp((vDist - uFogRange.x) / max(1.0, uFogRange.y - uFogRange.x), 0.0, 1.0);
      vec3 pano = mix(uPanoNear, uPanoFar, wash) * relief;
      pano = mix(pano, uPanoLit, smoothstep(0.45, 1.0, lum) * uPanoLitK * (1.0 - 0.6 * wash));   // round 12: sunlit faces catch light, so near hills keep their shape
      col = mix(col, pano, uPano);
    }
  }
#endif
  if (uContourAmt > 0.0) {
    float g = vH / uContourInt, w = fwidth(g), f = abs(fract(g + 0.5) - 0.5);
    col = mix(col, uContourCol, (1.0 - smoothstep(0.0, max(w, 1e-4), f)) * uContourAmt);
  }
  // round 9 (owner: "make the map look unified like a single thing"): every contour line on the Terra map is drawn
  // here, one way, everywhere: from the height smoothed the way the loader's contours were traced (a gaussian of
  // ~2.6 z7 pixels, done as a 3x3 tap), read per pixel from the range's mosaic and, past it, from the surround.
  // The canvas no longer strokes the lp-topo lines on Terra; that layer only gives these lines their colour, its
  // visibility and its zoom fade (uTopoAmt). Weights match the loader: index 1200/3000/5700 at 1.4 px .85, plain
  // 400/1800/3600/5000 at .75 px .5, dotted 800/2400/4200 at .8 px .5, the coast faint; lines fade where they crowd.
  if (uTopoAmt > 0.0) {
    float h = topoH(vT), fw = max(fwidth(h), 1e-3), a = 0.0;
    // ink settling (owner, 22 Dec): the lines round a freshly picked place run dark like wet ink, then dry (see inkAt in terra.js)
    float ink = 0.0;
    for (int i = 0; i < uInkN; i++) { if (uInk[i].w <= 0.0) continue; vec2 q = (uMos.xy + vT * uMos.zw - uInk[i].xy) / uInk[i].z; ink = max(ink, uInk[i].w * (1.0 - smoothstep(0.35, 1.0, length(q) + 0.09 * sin(q.x * 21.8 + 2.0 * sin(q.y * 13.0))))); }
    float wd = uDpr * (1.0 + 0.2 * ink);
    float dots = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) / (3.4 * uDpr)));
    a = max(a, cline(h, fw, 1.0, 0.9 * wd) * 0.45);
    a = max(a, max(cline(h, fw, 1200.0, 1.4 * wd), max(cline(h, fw, 3000.0, 1.4 * wd), cline(h, fw, 5700.0, 1.4 * wd))) * 0.85);
    a = max(a, max(max(cline(h, fw, 400.0, 0.75 * wd), cline(h, fw, 1800.0, 0.75 * wd)), max(cline(h, fw, 3600.0, 0.75 * wd), cline(h, fw, 5000.0, 0.75 * wd))) * 0.5);
    a = max(a, max(cline(h, fw, 800.0, 0.8 * wd), max(cline(h, fw, 2400.0, 0.8 * wd), cline(h, fw, 4200.0, 0.8 * wd))) * 0.5 * dots);
    a = max(a, cline(h, fw, 200.0, 0.8 * wd) * 0.3 * dots);   // a faint dotted 200 m line, so the flat plains get a shape too
    a = min(1.0, a * (1.0 + 0.3 * ink));
    col = mix(col, uTopoCol * (1.0 - 0.55 * ink), a * mix(uTopoAmt, max(uTopoAmt, 0.8 * smoothstep(0.0, 0.3, uTopoAmt)), ink) * (1.0 - smoothstep(400.0, 1200.0, fw)));   // only where lines would fuse into a solid fill
  }
  float fog = clamp((vDist - uFogRange.x) / max(1.0, uFogRange.y - uFogRange.x), 0.0, 1.0);
  col = mix(col, uFog, fog * uFogAmt);
  // the map continues past the range as a low foothill field (backdrop), then melts into the sky at the far skirt
  // edge over a fixed SCREEN width (fwidth gives UV-per-pixel), so a tilted view never ends in a hard diagonal
  // border the way a fixed UV band did near the range's south edge (§13 #5). BK=1.0 -> outer border at vT = -1 / 2.
  vec2 duv = vec2(min(vT.x + 1.0, 2.0 - vT.x), min(vT.y + 1.0, 2.0 - vT.y));
  vec2 ppx = max(fwidth(vT), vec2(1e-6));
  float edge = smoothstep(0.0, 1.0, clamp(min(duv.x / ppx.x, duv.y / ppx.y) / 70.0, 0.0, 1.0));
  vec3 sky = mix(uHorizon, uTop, smoothstep(0.0, 1.0, gl_FragCoord.y / uRes.y));
  col = mix(sky, col, edge);
  col = mix(col, vec3(dot(col, vec3(0.299, 0.587, 0.114))), uGrade);
  o = vec4(dither8(col), 1.0);
}`;
window.GLSL['glsl-terra-detail-vs'] = `#version 300 es
precision highp float;
// M2 close-up: a camera-centred dense patch drawn over the overview. It samples streamed z8-z12 detail
// height where tiles have arrived and morphs back to the overview toward its rim and where detail is
// missing, so its own height and shading both match the overview there — no crack, no square edge.
layout(location=0) in vec2 aPatch;        // [-1,1]^2 patch space
uniform sampler2D uHeight;                 // overview mosaic (Terrarium RGB)
uniform sampler2D uDetail;                 // detail ring atlas: 5x5 cells of 256 px; tile (x,y) lives in cell (x mod 5, y mod 5)
uniform vec4 uMos;                         // overview mercator rect (u0,v0,uspan,vspan)
uniform float uDetN;                       // tiles across the world at the detail level (2^z)
uniform ivec2 uCell[25];                   // which tile each ring cell holds right now; (-1,-1) = empty
uniform vec2 uPatchC;                      // patch centre, web-mercator normalised (wu,wv)
uniform vec2 uPatchH;                      // patch half-size, web-mercator normalised
uniform vec2 uRkO; out vec2 vM;             // the patch centre in the noise's square, and this spot in it (m)
uniform vec2 uTileC; out vec2 vTile;        // the patch centre, and this spot, in detail tiles counted from tile uTile0 (small numbers stay exact; world ones step by 2 m)
uniform vec2 uStep;                        // normal sample step in patch space
uniform vec2 uOrigin; uniform mat4 uView, uProj; uniform float uExag, uDetailMix;
uniform vec2 uFade; out float vA;          // opacity, and how the patch ends: 0 = its heights morph to the overview, 1 = it keeps them and fades as a picture (vA) over a coarser patch
out float vH; out vec3 vN; out float vDist; out float vDet; out vec2 vW; out float vRim;
const float R = 6378137.0, PI = 3.141592653589793;
float ov(vec2 w){ vec3 c = texture(uHeight, (w - uMos.xy) / uMos.zw).rgb * 255.0; return c.r * 256.0 + c.g + c.b / 256.0 - 32768.0; }
float samp(vec2 w, float rim, out float det){
  float o = ov(w);
  vec2 tp = w * uDetN, ti = floor(tp); ivec2 it = ivec2(ti), cc = ivec2(it.x % 5, it.y % 5);
  float inside = uCell[cc.y * 5 + cc.x] == it ? 1.0 : 0.0;          // the cell really holds this tile (not a stale neighbour)
  vec2 uv = (vec2(cc) + clamp(tp - ti, 0.5 / 256.0, 255.5 / 256.0)) / 5.0;
  vec3 c = texture(uDetail, uv).rgb * 255.0;
  float d = c.r * 256.0 + c.g + c.b / 256.0 - 32768.0;
  float valid = inside * uDetailMix * rim;
  det = valid;
  return mix(o, d, valid);
}
vec3 world(vec2 w, float rim, out float hO, out float det){
  float h = samp(w, rim, det); hO = h;
  float my = PI * (1.0 - 2.0 * w.y), sec = cosh(my);
  return vec3(R * (w.x * 2.0 - 1.0) * PI - uOrigin.x, R * my - uOrigin.y, h * sec * uExag);
}
void main(){
  float rim = smoothstep(1.0, 0.72, max(abs(aPatch.x), abs(aPatch.y)));   // fade detail to overview by the patch edge
  vA = uFade.x * mix(1.0, rim, uFade.y); rim = mix(rim, 1.0, uFade.y);
  vec2 w = uPatchC + aPatch * uPatchH; vM = uRkO + aPatch * uPatchH * 40075016.0; vTile = uTileC + aPatch * uPatchH * uDetN;
  float h, det; vec3 p = world(w, rim, h, det);
  float a, b; vec3 e1 = world(w + vec2(uStep.x, 0.0), rim, a, b), n1 = world(w + vec2(0.0, uStep.y), rim, a, b);
  vec3 nrm = normalize(cross(e1 - p, p - n1)); nrm = nrm.z < 0.0 ? -nrm : nrm;
  vN = normalize(vec3(nrm.xy * mix(0.3, 0.72, det), nrm.z + 1e-4));   // slope morphs with detail so shading matches overview at det=0
  vH = h; vDet = det; vW = w; vRim = rim;
  vec4 vp = uView * vec4(p, 1.0); vDist = length(vp.xyz);
  gl_Position = uProj * vp;
}`;
window.GLSL['glsl-terra-detail-fs'] = `#version 300 es
precision highp float; precision highp int;   // noise cells pass 16 bits

in float vH; in vec3 vN; in float vDist; in float vDet; in vec2 vW, vM, vTile; in float vRim;
in float vA; uniform vec2 uFade; uniform vec4 uFineR;   // see the vertex shader; uFineR: the solid part of the next finer patch, nothing is drawn under it
uniform sampler2D uRamp; uniform vec2 uRampRange;
// round 11 (owner: "zoomed-in mountains look like just triangles"): the slope for the shading is read per pixel from the
// detail heights (one texel apart) instead of interpolated between mesh vertices ~200 m apart, so the light follows the
// real ground and the mesh's flat triangles stop showing
uniform sampler2D uHeight, uDetail; uniform vec4 uMos; uniform float uDetN, uDetailMix, uExag; uniform highp ivec2 uCell[25], uTile0;
const float R = 6378137.0, PI = 3.141592653589793;
// decode each texel, then interpolate (the atlas is NEAREST, so at close range a plain lookup showed every height
// texel as a flat square; the GPU's own bilinear can't be used on packed bytes), round 11b
float decF(sampler2D tx, ivec2 p){ vec3 c = texelFetch(tx, p, 0).rgb * 255.0; return c.r * 256.0 + c.g + c.b / 256.0 - 32768.0; }
float bilH(sampler2D tx, vec2 uv){ ivec2 sz = textureSize(tx, 0); vec2 f = clamp(uv, 0.0, 1.0) * vec2(sz) - 0.5; vec2 fl = floor(f), w = f - fl;
  ivec2 i0 = clamp(ivec2(fl), ivec2(0), sz - 1), i1 = clamp(ivec2(fl) + 1, ivec2(0), sz - 1);
  return mix(mix(decF(tx, i0), decF(tx, ivec2(i1.x, i0.y)), w.x), mix(decF(tx, ivec2(i0.x, i1.y)), decF(tx, i1), w.x), w.y); }
uniform sampler2D uHF; uniform float uHFOn;
float ovF(vec2 w){ vec2 t = (w - uMos.xy) / uMos.zw; return uHFOn > 0.5 ? texture(uHF, clamp(t, 0.0, 1.0)).r : bilH(uHeight, t); }
// the height at texel g of the whole detail level; a texel whose tile is not here yet takes the nearest one of tile own
float decT(ivec2 g, ivec2 own){ ivec2 t = g >> 8, c = ivec2(t.x % 5, t.y % 5);
  if (uCell[c.y * 5 + c.x] != t) { g = clamp(g, own * 256, own * 256 + 255); c = ivec2(own.x % 5, own.y % 5); }
  return decF(uDetail, c * 256 + (g & 255)); }
float sampF(vec2 tp){                       // tp: detail tiles counted from uTile0
  vec2 ti = floor(tp), w = vW + (tp - vTile) / uDetN; ivec2 it = uTile0 + ivec2(ti), cc = ivec2(it.x % 5, it.y % 5);
  float inside = uCell[cc.y * 5 + cc.x] == it ? 1.0 : 0.0;
  vec2 f = (tp - ti) * 256.0 - 0.5, fl = floor(f), k = f - fl; ivec2 a = ivec2(fl), b = cc * 256 + a;
  float wgt = inside * uDetailMix * vRim;
  if (wgt <= 0.0) return ovF(w);
  // half a texel from a tile's edge two of the four heights belong to the next tile: read them there. Holding on to this
  // tile's last row made the slope flat along every tile edge, a thin double line across the mountains (22 Dec)
  if (a.x < 0 || a.y < 0 || a.x > 254 || a.y > 254) { ivec2 g = it * 256 + a;
    return mix(ovF(w), mix(mix(decT(g, it), decT(g + ivec2(1, 0), it), k.x), mix(decT(g + ivec2(0, 1), it), decT(g + ivec2(1, 1), it), k.x), k.y), wgt); }
  float d = mix(mix(decF(uDetail, b), decF(uDetail, b + ivec2(1, 0)), k.x), mix(decF(uDetail, b + ivec2(0, 1)), decF(uDetail, b + ivec2(1, 1)), k.x), k.y);
  return wgt >= 1.0 ? d : mix(ovF(w), d, wgt);
}
vec3 pixRaw(out float hm){   // the slope here, and the mean height of the four spots it is read from
  float e = 1.0 / 256.0, sec = cosh(PI * (1.0 - 2.0 * vW.y)), m = 4.0 * PI * R * e / uDetN;
  float a = sampF(vTile + vec2(e, 0.0)), b = sampF(vTile - vec2(e, 0.0)), c = sampF(vTile + vec2(0.0, e)), d = sampF(vTile - vec2(0.0, e)), hx = a - b, hy = c - d; hm = 0.25 * (a + b + c + d);   // central differences: smooth across texels
  return normalize(vec3(-hx * sec * uExag / m, hy * sec * uExag / m, 1.0));   // v grows south
}
vec3 pixN(vec3 n){ return normalize(vec3(n.xy * mix(0.3, 0.72, vDet), n.z + 1e-4)); }
uniform vec3 uSun, uLit, uShade, uFog, uContourCol, uMistCol;
uniform vec2 uFogRange;
uniform float uShadeStr, uFogAmt, uGrade, uContourAmt, uContourInt, uMistAmt;
uniform float uPano, uPanoLitK; uniform vec3 uPanoNear, uPanoFar, uPanoLit;          // §13.4 blend into the panorama look near the ground
uniform float uShadeDeep, uCloseness; uniform vec2 uRelief;
out vec4 o;
// #include dither-lib
#ifdef ROCK
// #include snowstone-lib
#endif
void main(){
  if (all(greaterThan(vW, uFineR.xy)) && all(lessThan(vW, uFineR.zw))) discard;
  if (uFade.y > 0.5) { ivec2 it = ivec2(floor(vW * uDetN)), cc = ivec2(it.x % 5, it.y % 5); if (vA <= 0.0 || uCell[cc.y * 5 + cc.x] != it) discard; }   // no tile yet: the coarser ground shows
  vec3 col;
#ifdef ROCK
  {
    float px = max(length(dFdx(vM)), length(dFdy(vM))); vec2 q = vec2(8000.0 / 40075016.0);
    float hh; vec3 n = pixRaw(hh);
    float open = hh - 0.25 * (ovF(vW + q) + ovF(vW - q) + ovF(vW + vec2(q.x, -q.y)) + ovF(vW + vec2(-q.x, q.y)));
    col = snowStone(hh, n, vM, px, open, rkOpen(open), 1.0, uSun, rkSnowLine(vW));
  }
#else
  {                                                               // the drawn look
    float t = clamp((vH - uRampRange.x) / (uRampRange.y - uRampRange.x), 0.0, 1.0);
    vec3 base = texture(uRamp, vec2(t, 0.5)).rgb;
    float hm; vec3 nP = pixN(pixRaw(hm));
    float lum = clamp(0.5 + 0.5 * dot(normalize(vec3(nP.xy * uRelief.x, nP.z)), normalize(uSun)), 0.0, 1.0);   // uRelief.x: steeper slopes for the light overview
    float relief = mix(1.0 - uShadeStr * 0.5 + uShadeStr * lum, 1.0 - uShadeStr * (1.0 - lum), max(uCloseness, uRelief.y));   // light overview: darken-only too, so paper stays paper and slopes read
    col = base * relief;
    col = mix(col, uShade, (1.0 - lum) * uShadeDeep);
    col = mix(col, uLit, smoothstep(0.7, 1.0, lum) * 0.12 * (1.0 - uCloseness));
    col = mix(col, uLit, smoothstep(0.7, 1.0, lum) * 0.12);
    if (uPano > 0.0) {
      float wash = clamp((vDist - uFogRange.x) / max(1.0, uFogRange.y - uFogRange.x), 0.0, 1.0);
      vec3 pano = mix(uPanoNear, uPanoFar, wash) * relief;
      pano = mix(pano, uPanoLit, smoothstep(0.45, 1.0, lum) * uPanoLitK * (1.0 - 0.6 * wash));   // round 12: sunlit faces catch light, so near hills keep their shape
      col = mix(col, pano, uPano);
    }
  }
#endif
  if (uContourAmt > 0.0) { float g = vH / uContourInt, w = fwidth(g), f = abs(fract(g + 0.5) - 0.5);
    col = mix(col, uContourCol, (1.0 - smoothstep(0.0, max(w, 1e-4), f)) * uContourAmt); }
  float fog = clamp((vDist - uFogRange.x) / max(1.0, uFogRange.y - uFogRange.x), 0.0, 1.0);
  col = mix(col, uFog, fog * uFogAmt);
  // §13.8: detail still arriving reads as a soft mist that clears; strongest where detail has not landed yet
  col = mix(col, uMistCol, uMistAmt * (1.0 - 0.6 * vDet));
  col = mix(col, vec3(dot(col, vec3(0.299, 0.587, 0.114))), uGrade);
  o = vec4(dither8(col), vA);
}`;
window.GLSL['glsl-terra-sky-vs'] = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0, 1); }`;
window.GLSL['glsl-terra-sky-fs'] = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform vec3 uTop, uHorizon;
out vec4 o;
// #include dither-lib
void main(){ float t = gl_FragCoord.y / uRes.y; o = vec4(dither8(mix(uHorizon, uTop, smoothstep(0.0, 1.0, t))), 1.0); }`;
// ---- the flight between the cabin window and the map (src/descent.js) ----
// the painted window view laid back over its own ground: a sheet of points, each at the distance the picture says
window.GLSL['glsl-descent-sheet-vs'] = `#version 300 es
precision highp float;
in vec2 a;                                  // [0,1]^2 across the picture, v down
uniform highp sampler2D uDepth;             // 2000 m / distance, 16 bits in red and green
uniform mat3 uAxes;                         // the painted camera: right, up, forward
uniform vec2 uTan;                          // half width and half height of the picture, as tangents
uniform vec3 uEye;                          // painted eye relative to the camera now, engine units
uniform float uScale;                       // engine units per metre there
uniform mat4 uView, uProj;
out vec2 vT; out float vL;
void main(){
  ivec2 n = textureSize(uDepth, 0);
  vec2 d = texelFetch(uDepth, ivec2(a * vec2(n - 1) + .5), 0).rg * 255.;
  float t = 2000. / max((d.r * 256. + d.g) / 65535., .005);
  vec3 dir = normalize(uAxes * vec3((a.x * 2. - 1.) * uTan.x, (1. - a.y * 2.) * uTan.y, 1.));
  vT = a; vL = log(t); gl_Position = uProj * uView * vec4(uEye + dir * t * uScale, 1.);
}`;
window.GLSL['glsl-descent-sheet-fs'] = `#version 300 es
precision highp float;
in vec2 vT; in float vL; uniform sampler2D uPic; uniform vec3 uK;   // opacity, how far the edges melt in, how torn
out vec4 o;
void main(){ vec4 c = texture(uPic, vT); float wisp = .5 * sin(vT.y * 17. + 3. * sin(vT.y * 7. + vT.x * 9.)) + textureLod(uPic, vT, 4.).b;
  // its sides end in wisps of cloud, not in a straight cut
  vec2 e = min(vT, 1. - vT) / max(uK.y * vec2(1. + .5 * wisp, .4), vec2(1e-4)); e = smoothstep(0., 1., e); float al = uK.x * e.x * e.y;
  // where a ridge hides what is behind it the sheet stretches between the two: let it tear there instead
  vec2 gx = vec2(dFdx(vT.x), dFdy(vT.x)), gy = vec2(dFdx(vT.y), dFdy(vT.y)), gd = vec2(dFdx(vL), dFdy(vL));
  float det = gx.x * gy.y - gx.y * gy.x; vec2 g = vec2(gd.x * gy.y - gd.y * gy.x, gd.y * gx.x - gd.x * gx.y) / (abs(det) > 1e-14 ? det : 1e-14);
  al *= 1. - uK.z * max(smoothstep(4., 14., length(g)), smoothstep(12.2, 12.6, vL));   // nor carry its sky along
  o = vec4(c.rgb * al, al); }`;
// the same dawn from above: one mesh with the painting's own relief (the cloud sea is part of it), crowded around Everest
window.GLSL['glsl-descent-above-vs'] = `#version 300 es
precision highp float;
in vec2 a; uniform highp sampler2D uRelief; uniform vec3 uSize, uMid; uniform mat4 uView, uProj;   // half width, dense core, engine units per metre; its middle relative to the camera
out vec2 vT; out float vDist;
void main(){ vec2 d = texelFetch(uRelief, ivec2(a * vec2(textureSize(uRelief, 0) - 1) + .5), 0).rg * 255.;
  vec2 q = (a * 2. - 1.) * asinh(uSize.x / uSize.y), m = uSize.y * sinh(q) * vec2(1., -1.);
  vec4 v = uView * vec4(uMid.xy + m * uSize.z, (d.r * 256. + d.g) * 4. * uSize.z, 1.); vT = a; vDist = length(v.xyz); gl_Position = uProj * v; }`;
window.GLSL['glsl-descent-above-fs'] = `#version 300 es
precision highp float;
in vec2 vT; in float vDist; uniform sampler2D uPic; uniform vec3 uHaze; uniform vec4 uK;   // opacity; haze distance; what is nearer than z..w is lost in passing cloud (this picture is too coarse there)
out vec4 o;
void main(){ vec2 e = abs(vT * 2. - 1.); float al = uK.x * smoothstep(1., .72, max(e.x, e.y));
  vec3 c = mix(uHaze + vec3(-.02, .02, .05), texture(uPic, vT).rgb, smoothstep(uK.z, uK.w, vDist));
  o = vec4(mix(c, uHaze, 1. - exp(-pow(vDist / uK.y, 1.25))) * al, al); }`;
// the painted sky, carried on in every direction: the picture's own column of colours, looked up by height above the horizon
window.GLSL['glsl-descent-sky-fs'] = `#version 300 es
precision highp float;
uniform sampler2D uPic; uniform vec2 uRes; uniform mat3 uAxes; uniform vec2 uTan; uniform vec4 uBase, uHaze;   // camera axes and tangents now; picture's half height, its tilt, lowest sky row, opacity; the haze the far ground ends in, and how much of it
out vec4 o;
// #include dither-lib
void main(){ vec2 p = gl_FragCoord.xy / uRes * 2. - 1.; vec3 d = normalize(uAxes * vec3(p * uTan, 1.));
  float el = asin(clamp(d.z, -1., 1.)), v = .5 - tan(clamp(el - uBase.y, -.1, .5)) / (2. * uBase.x);
  vec3 c = textureLod(uPic, vec2(.5, clamp(v, .004, uBase.z)), 2.5).rgb;
  o = vec4(dither8(mix(c, uHaze.rgb, uHaze.a * exp(-max(el, 0.) / .09))), 1.) * uBase.w; }`;
