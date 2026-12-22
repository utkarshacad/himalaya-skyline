// Landing: the night cabin (scroll down through the clouds) → the map, with postcard route points, summit badges and sound.
// Runs after the main script and joins it through GameHooks (src/game.js): selectVp, solve, refreshHome, goHome; map/selected are read.
(() => {
const $l = (id) => document.getElementById(id);
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const qs = new URLSearchParams(location.search);
// automated tests open the game straight onto the map unless they ask for the intro (?intro)
// back from a trek film opened in the panorama, when the browser did not keep this page as it was: dive straight back in
const BACK_VP = (() => { try { const id = sessionStorage.getItem('hs-pano-back'); sessionStorage.removeItem('hs-pano-back');
  const nav = performance.getEntriesByType('navigation')[0]; return id && nav && nav.type === 'back_forward' ? id : null; } catch (e) { return null; } })();
// the window plays on the first visit only (owner, 22 Dec); a note in the visitor's own browser remembers it. ?intro shows it again
const SEEN_KEY = 'himalaya-skyline-window', SEEN = (() => { try { return localStorage.getItem(SEEN_KEY) === '1'; } catch (e) { return false; } })();
const RETURNING = SEEN && !qs.has('intro') && !qs.has('nointro') && !BACK_VP;
const SKIP = RETURNING || qs.has('nointro') || !!BACK_VP || (navigator.webdriver && !qs.has('intro'));
const fmtM = (n) => Math.round(n).toLocaleString('en-IN');
const lerp = (a, b, t) => a + (b - a) * t;
const ease3 = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

// ---------- postcards: real photographs (Wikimedia Commons), shown through an ink-wash filter ----------
const CARDS = {
  gulmarg:      { img: 'assets/postcards/gulmarg.jpg', credit: 'Apharwat Peak, Gulmarg by Malikjavid', lic: 'CC BY-SA 4.0', file: 'Apharwat_Peak_Gulmarg.jpg', tint: '#c8d7e6' },
  kausani:      { img: 'assets/postcards/kausani.jpg', credit: 'Trisul and Nanda Devi from Kausani by Sanjoy Ghosh', lic: 'CC BY 2.0', file: 'Trisul,_Nanda_Devi_and_Himalayan_range_from_Kausani,_Uttarakhand.jpg', tint: '#dbe6da' },
  pangarchulla: { img: 'assets/postcards/pangarchulla.jpg', credit: 'Pangarchulla Peak by ShwethaSulegai', lic: 'CC BY-SA 4.0', file: 'Pangarchulla_Peak.jpg', tint: '#e2dbea' },
  abc:          { img: 'assets/postcards/abc.jpg', credit: 'Annapurna I from Base Camp by Josep M. Gracia', lic: 'CC BY-SA 4.0', file: 'ABC_-_South_face_of_Annapurna_I_from_Annapurna_Base_Camp,_Nepal,_2016.jpg', tint: '#efdccc' },
  kalapatthar:  { img: 'assets/postcards/kalapatthar.jpg', credit: 'Everest from Kala Patthar by Bijay Chaurasia', lic: 'CC BY-SA 4.0', file: 'Close_Up_View_of_Mount_Everest_from_Kala_Patthar_(5644_m)_in_2023-IMG-3485.jpg', tint: '#f4e2d4' },
  tigerhill:    { img: 'assets/postcards/tigerhill.jpg', credit: 'Kangchenjunga from Tiger Hill by AwanGaz', lic: 'CC BY-SA 4.0', file: 'Mount_Kangchenjunga_seen_from_Tiger_Hill.jpg', tint: '#d6e7e4' },
};
const ORDER = VIEWPOINTS.slice().sort((a, b) => a.lon - b.lon);
const mainPeak = (v) => v.peaks.find(p => p[0] === v.main) || v.peaks[0];
const earned = (v) => (/[?&]won/.test(location.search) && v.id === 'pangarchulla') || !!(SAVE.solved[v.id] && SAVE.solved[v.id][v.main] !== undefined);
const earnedCount = () => VIEWPOINTS.filter(earned).length;

// ---------- popups that open on demand (the Treks list) ----------
function togglePop(pop, btn) {
  const open = pop.hidden;
  for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true;
  if (!open) return;
  pop.hidden = false;
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth;
  pop.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.right - w)) + 'px';
  pop.style.top = (r.bottom + 10) + 'px';
}
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.lp-pop, [aria-haspopup]')) for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true;
});

// ---------- sound: everything synthesised here, nothing downloaded ----------
// wind, prayer-flag chimes, a singing bowl, a slow grand swell with a horn call, and a bansuri-like flute far across the valley
const Sound = (() => {
  let ctx = null, master, wet, dry, echoIn, on = false, timers = [], windG, windF, whistleG, whistleF, noise;
  const SKEY = 'himalaya-skyline-sound';
  const rnd = (a, b) => a + Math.random() * (b - a);
  function impulse(sec, decay) {
    const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }
  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    master = ctx.createGain(); master.gain.value = 0; master.connect(comp); comp.connect(ctx.destination);
    const rev = ctx.createConvolver(); rev.buffer = impulse(5.5, 2.4);
    wet = ctx.createGain(); wet.gain.value = 0.55; wet.connect(rev); rev.connect(master);
    dry = ctx.createGain(); dry.gain.value = 1; dry.connect(master);
    // a valley echo: a long feedback delay, darker on every bounce
    echoIn = ctx.createGain(); const dl = ctx.createDelay(2), fb = ctx.createGain(), lp = ctx.createBiquadFilter();
    dl.delayTime.value = 0.68; fb.gain.value = 0.34; lp.type = 'lowpass'; lp.frequency.value = 1600;
    echoIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet);
    const len = ctx.sampleRate * 4; noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const nd = noise.getChannelData(0); let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; nd[i] = last * 3.5; }   // brown noise
    startWind();
    return true;
  }
  function out(node, d, w, pan) {
    let n = node;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; }
    const gd = ctx.createGain(), gw = ctx.createGain(); gd.gain.value = d; gw.gain.value = w; n.connect(gd); gd.connect(dry); n.connect(gw); gw.connect(wet);
    return n;
  }
  function startWind() {
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 420; windF.Q.value = 0.6;
    windG = ctx.createGain(); windG.gain.value = 0.0;
    src.connect(windF); windF.connect(windG); out(windG, 0.9, 0.25);
    const src2 = ctx.createBufferSource(); src2.buffer = noise; src2.loop = true; src2.playbackRate.value = 1.7;
    whistleF = ctx.createBiquadFilter(); whistleF.type = 'bandpass'; whistleF.frequency.value = 1400; whistleF.Q.value = 9;
    whistleG = ctx.createGain(); whistleG.gain.value = 0;
    src2.connect(whistleF); whistleF.connect(whistleG); out(whistleG, 0.6, 0.4, -0.3);
    src.start(); src2.start();
  }
  function gust() {
    if (!ctx) return; const t = ctx.currentTime, g = rnd(0.12, 0.34);
    windG.gain.setTargetAtTime(g, t, rnd(1.2, 2.6)); windF.frequency.setTargetAtTime(rnd(260, 720), t, 2.2);
    whistleG.gain.setTargetAtTime(g > 0.26 ? rnd(0.02, 0.05) : 0.004, t, 2.5); whistleF.frequency.setTargetAtTime(rnd(1100, 1900), t, 3);
    if (g > 0.24 && Math.random() < 0.7) chimes(Math.round(rnd(3, 6)));
  }
  // a metal chime: inharmonic partials with long, separate decays
  function bell(f, t, v, pan, len = 4) {
    const env = ctx.createGain(); env.gain.value = 0; const o = out(env, 0.35, 0.9, pan);
    for (const [r, a] of [[1, 1], [2.01, .45], [2.76, .3], [5.4, .14], [8.93, .06]]) {
      const osc = ctx.createOscillator(), g = ctx.createGain(); osc.type = 'sine'; osc.frequency.value = f * r;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len / Math.sqrt(r));
      osc.connect(g); g.connect(env); osc.start(t); osc.stop(t + len + 0.1);
    }
    env.gain.setValueAtTime(1, t);
  }
  const PENTA = [587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.51, 1479.98];   // D major pentatonic
  function chimes(n) {
    if (!ctx) return; let t = ctx.currentTime + 0.05;
    for (let i = 0; i < n; i++) { bell(PENTA[Math.floor(Math.random() * PENTA.length)] * 1.5, t, rnd(0.025, 0.06), rnd(-0.7, 0.7), rnd(2.5, 4.5)); t += rnd(0.08, 0.45); }
  }
  function bowl() {
    if (!ctx) return; const t = ctx.currentTime + 0.05, f = 196;
    for (const [r, a, d] of [[1, .07, 11], [1.008, .05, 11], [2.71, .025, 7], [5.12, .01, 4]]) {
      const osc = ctx.createOscillator(), g = ctx.createGain(); osc.frequency.value = f * r;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(g); out(g, 0.4, 0.8, rnd(-0.3, 0.3)); osc.start(t); osc.stop(t + d + 0.1);
    }
  }
  // the grand swell: open fifths that bloom slowly, with a choir-like formant and an original horn call over it
  function swell(level = 1) {
    if (!ctx) return; const t = ctx.currentTime + 0.05, dur = 10;
    const notes = [73.42, 110, 146.83, 220, 329.63, 440];   // D2 A2 D3 A3 E4 A4: a wide, open sus chord
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.setValueAtTime(260, t); filt.frequency.linearRampToValueAtTime(1500, t + 4); filt.frequency.linearRampToValueAtTime(500, t + dur);
    const form = ctx.createBiquadFilter(); form.type = 'bandpass'; form.frequency.value = 760; form.Q.value = 2.2;
    const env = ctx.createGain(); env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.05 * level, t + 3.5); env.gain.setValueAtTime(0.05 * level, t + 6); env.gain.linearRampToValueAtTime(0, t + dur);
    for (const f of notes) for (const det of [-6, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(filt); o.connect(form); o.start(t); o.stop(t + dur + 0.2); }
    filt.connect(env); const fg = ctx.createGain(); fg.gain.value = 0.6; form.connect(fg); fg.connect(env); out(env, 0.35, 1);
    // horn: D3, A3, then a long D4 that falls back to C4 and resolves on D4
    const hornLine = [[146.83, 0, 1.4], [220, 1.5, 1.4], [293.66, 3, 2.4], [261.63, 5.4, 0.9], [293.66, 6.3, 2.8]];
    const ho = ctx.createOscillator(), hf = ctx.createBiquadFilter(), hg = ctx.createGain(); ho.type = 'sawtooth'; hf.type = 'lowpass'; hf.frequency.value = 650; hf.Q.value = 1.2;
    hg.gain.value = 0; ho.connect(hf); hf.connect(hg); out(hg, 0.25, 1, 0.15);
    for (const [f, s, d] of hornLine) {
      ho.frequency.setTargetAtTime(f, t + 1.2 + s, 0.06);
      hg.gain.setTargetAtTime(0.045 * level, t + 1.2 + s, 0.25); hg.gain.setTargetAtTime(0.012 * level, t + 1.2 + s + d * 0.8, 0.3);
    }
    hg.gain.setTargetAtTime(0, t + 10.5, 0.8); ho.start(t); ho.stop(t + 14);
  }
  // bansuri-like flute: one breath per phrase, notes slurred with meend glides, delayed vibrato, breath noise
  const SA = 329.63, SW = { S_: .5, R_: .5625, G_: .625, P_: .75, D_: .8333, S: 1, R: 1.125, G: 1.25, P: 1.5, D: 1.6667, 'S^': 2, 'R^': 2.25 };   // raga Bhupali
  const PHRASES = [
    [['G', 1.2], ['R', .4], ['S', 1.6], ['D_', .7], ['S', 2.6]],
    [['S', .5], ['R', .5], ['G', 1.4], ['P', .6], ['G', .5], ['R', .5], ['G', 2.4]],
    [['P', .9], ['D', .5], ['S^', 1.8], ['D', .5], ['P', .6], ['G', 2.2]],
    [['D_', .6], ['S', .6], ['R', .6], ['G', 1.2], ['R', .5], ['S', .5], ['D_', .7], ['S', 2.8]],
    [['G', .5], ['P', .5], ['D', 1.1], ['S^', .5], ['R^', .5], ['S^', 1.4], ['D', .5], ['P', 2.4]],
  ];
  function flute() {
    if (!ctx) return; const ph = PHRASES[Math.floor(Math.random() * PHRASES.length)], beat = rnd(0.5, 0.62), t0 = ctx.currentTime + 0.1;
    const total = ph.reduce((s, n) => s + n[1], 0) * beat;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
    const env = ctx.createGain(), tone = ctx.createBiquadFilter(), far = ctx.createGain();
    tone.type = 'lowpass'; tone.frequency.value = 2400; far.gain.value = 0.55;
    o1.type = 'sine'; o2.type = 'triangle'; g2.gain.value = 0.16; vib.frequency.value = 5.3; vg.gain.value = 0;
    vib.connect(vg); vg.connect(o1.frequency); vg.connect(o2.frequency);
    o1.connect(env); o2.connect(g2); g2.connect(env);
    const br = ctx.createBufferSource(), bf = ctx.createBiquadFilter(), bg = ctx.createGain(); br.buffer = noise; br.loop = true; bf.type = 'bandpass'; bf.Q.value = 1.4; bg.gain.value = 0.05;
    br.connect(bf); bf.connect(bg); bg.connect(env);
    env.connect(tone); tone.connect(far); const o = out(far, 0.18, 1, rnd(0.25, 0.65)); o.connect(echoIn);
    env.gain.setValueAtTime(0, t0); env.gain.linearRampToValueAtTime(0.06, t0 + 0.12);
    let t = t0;
    ph.forEach(([n, d], i) => {
      const f = SA * SW[n];
      if (i === 0) { o1.frequency.setValueAtTime(f, t); o2.frequency.setValueAtTime(f, t); bf.frequency.setValueAtTime(f, t); }
      else { if (Math.random() < 0.3) { o1.frequency.setTargetAtTime(f * 1.06, t - 0.06, 0.012); }   // a quick grace note
        o1.frequency.setTargetAtTime(f, t, 0.045); o2.frequency.setTargetAtTime(f, t, 0.045); bf.frequency.setTargetAtTime(f, t, 0.05); }
      vg.gain.setValueAtTime(0, t); if (d > 0.9) vg.gain.linearRampToValueAtTime(f * 0.007, t + d * beat);   // vibrato blooms on long notes
      env.gain.setTargetAtTime(0.06 * (d > 1 ? 1 : 0.85), t + 0.02, 0.08);
      t += d * beat;
    });
    env.gain.setTargetAtTime(0, t - 0.15, 0.22);
    for (const n of [o1, o2, vib, br]) { n.start(t0); n.stop(t0 + total + 1.5); }
  }
  function loop(fn, a, b, first) { const go = () => { fn(); timers.push(setTimeout(go, rnd(a, b) * 1000)); }; timers.push(setTimeout(go, (first ?? rnd(a, b)) * 1000)); }
  function schedule() {
    clearAll(); loop(gust, 3.5, 7, 0.2); loop(() => chimes(Math.round(rnd(2, 5))), 6, 12, 2.5); loop(bowl, 28, 44, 9); loop(flute, 18, 32, 6.5);
  }
  function clearAll() { for (const t of timers) clearTimeout(t); timers = []; }
  function setOn(v, opts = {}) {
    on = !!v; try { sessionStorage.setItem(SKEY, on ? '1' : '0'); } catch (e) {}
    for (const b of document.querySelectorAll('.lp-sound')) { b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Turn the sound off' : 'Turn the sound on'); b.title = on ? 'Sound on' : 'Sound off'; b.innerHTML = on ? ICON.soundOn : ICON.soundOff; }
    if (on) {
      if (!init()) return; ctx.resume(); const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0.9, t, 0.8);
      schedule(); if (opts.swell) swell();
    } else if (ctx) { const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0, t, 0.25); clearAll(); }
  }
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (on) ctx.resume(); });
  return {
    setOn, get on() { return on; },
    toggle: () => setOn(!on, { swell: false }),
    swell: (l) => on && swell(l), chime: () => on && chimes(3), tick: () => on && bell(1760, ctx.currentTime + 0.01, 0.025, 0, 1.2),
    note: (i) => on && bell(PENTA[i % PENTA.length], ctx.currentTime + 0.01, 0.05, (i / 4) - 0.6, 3.5),
    bowl: () => on && bowl(), flute: () => on && flute(),
    wasOff: () => { try { return sessionStorage.getItem(SKEY) === '0'; } catch (e) { return false; } },
  };
})();

const ICON = {
  soundOn: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>',
};
const PIN_FILL = ['#c8d7e6', '#dbe6da', '#e2dbea', '#f4e2d4', '#d6e7e4'];
function pinSVG(v, i) {
  const f = (CARDS[v.id] && CARDS[v.id].tint) || PIN_FILL[i % 5];
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#b8734a"/><circle cx="32" cy="32" r="26.5" fill="${f}"/>
  <circle cx="44" cy="22" r="5" fill="#fbf4ea"/><path d="M8 47 L22 28 L28 35 L36 20 L56 47 Z" fill="#5f6b7a"/><path d="M36 20 L31.5 28.5 L35 27 L37.5 30 L40 26.5 L42.6 29 Z" fill="#fbf9f4"/>
  <path d="M22 28 L19 32 L22.5 31 L24 33.5 Z" fill="#fbf9f4"/><path d="M8 47 Q32 41 56 47 L56 49 Q32 55 8 49Z" fill="#b8734a" opacity=".85"/>
  <circle cx="32" cy="32" r="28.2" fill="none" stroke="#fbf4ea" stroke-width="1" stroke-dasharray="1.5 3"/></svg>`;
}

// ---------- contours (drawn on the map) ----------
const topoXY = (lon, lat) => { const [w0, s0, e0, n0] = TOPO.bbox;
  return [(lon - w0) / (e0 - w0) * TOPO.w, (mercN(n0) - mercN(lat)) / (mercN(n0) - mercN(s0)) * TOPO.h]; };
function parseTopo() {
  const out = [];
  for (const L in TOPO.levels) for (const d of TOPO.levels[L]) {
    const m = d.match(/^M(-?\d+) (-?\d+)l(.*)$/); if (!m) continue;
    let x = +m[1], y = +m[2]; const pts = [x / 2, y / 2], nums = m[3].match(/-?\d+/g) || [];
    for (let i = 0; i + 1 < nums.length; i += 2) { x += +nums[i]; y += +nums[i + 1]; pts.push(x / 2, y / 2); }
    out.push({ L: +L, pts });
  }
  return out;
}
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
    const el = $l('lp-cabin'), cv = $l('lc-gl');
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
    let fly = !RM && !!gl, flying = false, waited = 0, lost = 0, bare = false;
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
    const cap = $l('lc-cap'), tick = () => { cap.innerHTML = `<b>✈ over the Himalaya · 10,600 m</b><br>${new Date().toLocaleTimeString('en-GB')} local`; };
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
    const setBare = (on) => { if (on !== bare) { bare = on; $l('home').classList.toggle('flying', on); } };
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
      } else if (auto) PS = .62 + .38 * easeIO(clamp((t - auto) / (RM ? .3 : 2.4), 0, 1));
      else PS = Math.min(.62 * cur / SPAN(), fly ? FLY_AT : 1);
      if (TEST_HOOKS && window.__cabinForce != null) PS = window.__cabinForce;   // tests and renders only
      setBare(fly && PS > .15);
      const a = sst(0, .5, PS), lift = sst(0, .14, PS), top = 1 - sst(.02, .2, PS), shut = fly ? 0 : sst(.3, .58, PS), cover = closed += (shut - closed) * (waited ? 1 - Math.exp(-dt * 3) : 1), open = sst(.62, .98, PS);
      const pw = L.ww * .62, ph = L.wh * .71, Z = 1 + (Math.max(L.w / pw, L.h / ph) * 1.5 - 1) * a * a, ease = a * (2 - a);
      const kk = 1 - Math.exp(-dt * 3); vx += (mx * 8 - nx) * kk; vy += (my * 6 - ny) * kk; vx *= .8; vy *= .8; nx += vx * kk * 2; ny += vy * kk * 2;
      const still = RM ? 0 : 1 - a, bx = (Math.sin(t * .37) * 1.6 + Math.sin(t * .91 + 1) * .7 + nx) * still, by = (Math.sin(t * .29 + 2) * 1.3 + Math.sin(t * 1.13) * .5 + ny) * still;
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
  return { run, get open() { return !$l('lp-cabin').hidden; }, view: () => (S && S.gl ? { hasImg: S.hasImg } : null) };
})();

// the map waits underneath; the clouds part only once it has drawn
const START_CAM = { center: [80.6, 29.6], zoom: 4.15, pitch: 0, bearing: 0 };
// the clouds part onto the whole range, zoomed out (owner, 18 Dec: "open on the zoomed-out full Himalaya", not the window's close view)
function startCam() { try { return rangeCam(); } catch (e) { return START_CAM; } }
// where the slow opening drift ends: a little closer and a little north, toward the peaks
function driftCam() { const c = startCam(); return { ...c, center: [c.center[0], c.center[1] + 0.25], zoom: c.zoom + 0.15 }; }
// Under the clouds, put the map on the opening view and let every tile of it draw before they part
let warmed = false, warming = null;
function warmOpen(taken = () => false) {   // taken: the visitor has the map in hand already, leave it where it is
  if (warming) return warming;
  return (warming = (async () => {
    for (let i = 0; i < 150 && (typeof map === 'undefined' || !map); i++) await new Promise((r) => setTimeout(r, 100));   // MapLibre may still be loading
    if (typeof map === 'undefined' || !map) { warmed = true; return; }
    await new Promise((r) => ((map.loaded ? map.loaded() : map.isStyleLoaded()) ? r() : map.once('load', r)));
    // Terra's overview is one bundled picture — nothing streams, so there is nothing to "settle". The MapLibre
    // warm loop below waits on map.once('idle'), but Terra fires idle synchronously inside jumpTo (before the
    // listener attaches) and would only fall through its 6 s timeouts (~17-30 s of grey). Flip warmed as soon
    // as the mosaic is up; the clouds then part onto a complete overview with no wait.
    if (map.isTerra) {
      if (!taken()) try { map.jumpTo(startCam()); } catch (e) {}
      for (let i = 0; i < 120 && !(map.areTilesLoaded && map.areTilesLoaded()); i++) await new Promise((r) => setTimeout(r, 40));
      warmed = true; return;
    }
    const tilesIn = () => !map.areTilesLoaded || map.areTilesLoaded(), still = () => !map.isMoving || !map.isMoving();
    const settle = (ms) => new Promise((res) => { let d = false; const f = () => { if (!d) { d = true; res(); } }; map.once('idle', f); setTimeout(f, ms); });
    // load the end of the drift first, then the start, so both stay in the tile cache; the far peaks sharpen in a second pass
    // once the near ground's heights are known, so each view settles until nothing new arrives
    if (!Cabin.open && !taken()) try { map.jumpTo(startCam()); } catch (e) {}
    for (const cam of [driftCam, startCam]) {
      if (!Cabin.open) break;
      try { map.jumpTo(cam()); } catch (e) { break; }
      for (let i = 0; i < 3; i++) { await settle(6000); await new Promise((r) => setTimeout(r, 900)); if (tilesIn() && still()) { await settle(1500); if (tilesIn()) break; } }
    }
    warmed = true;
  })());
}
function mapReady(t0, now = true) {
  warming = null; warmed = false; if (now) setTimeout(warmOpen, 0);   // on the way back the cabin starts it, once the map is out of sight
  return () => {
    if (performance.now() - t0 > 30000) return true;   // a cap, so a slow network never keeps the clouds closed for good
    if (typeof map !== 'undefined' && map) { try { return warmed && map.isStyleLoaded() && map.areTilesLoaded(); } catch (e) { return true; } }
    return !!document.querySelector('#map .card') || !window.maplibregl && performance.now() - t0 > 4000;
  };
}
// sound is on by default, but a browser only lets it start on a tap or a key, so the first one starts it
function wakeSound(swell) {
  const wake = () => { for (const ev of ['pointerdown', 'keydown', 'touchend']) removeEventListener(ev, wake, true); if (!Sound.wasOff()) Sound.setOn(true, { swell }); };
  for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, wake, true);
}
function runCabin() {
  try { if (typeof map !== 'undefined' && map) map.jumpTo(startCam()); } catch (e) {}
  wakeSound(true);
  Cabin.run(mapReady(performance.now()), () => { try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) {} reveal(); }, () => Sound.bowl());
}
// a later visit opens on the map itself; the way back to the window gets ready once the map is up and nobody is touching it
function openOnMap() {
  try { if (typeof map !== 'undefined' && map) map.jumpTo(startCam()); } catch (e) {}
  let taken = false; for (const ev of ['pointerdown', 'wheel', 'keydown']) addEventListener(ev, () => { taken = true; }, { capture: true, once: true, passive: true });
  wakeSound(false); warmOpen(() => taken).then(() => { if (Cabin.open) return; if (taken) openDeepLink(); else reveal(); }); readyFlight();
}
function readyFlight() {
  if (RM || (navigator.connection && navigator.connection.saveData)) return;
  let last = performance.now(); const evs = ['pointerdown', 'pointermove', 'wheel', 'touchmove', 'keydown'], touch = () => { last = performance.now(); };
  for (const ev of evs) addEventListener(ev, touch, { capture: true, passive: true });
  const look = setInterval(() => { if (performance.now() - last < 3000 || document.hidden || diving || Cabin.open || $l('home').classList.contains('gone') || !map || (map.isTerra && !map.ready)) return;
    clearInterval(look); for (const ev of evs) removeEventListener(ev, touch, true); Descent.prepare(map); }, 500);
}
// the way back: the wordmark on the map. The camera flies back to the window and its frame closes round the view
// (or, where nothing can fly, clouds close over the map and the window pulls back out of them).
function backToCabin() {
  if (Cabin.open || diving || !$l('home') || $l('home').classList.contains('gone')) return;
  if (map && map.isTerra) map.suppressDetail(false);
  closeCard(); const c = $l('lp-coach'); if (c) c.remove();
  for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true;
  Sound.tick();
  try { if (map) map.stop(); } catch (e) {}   // the drift ends; warmOpen puts the map back on the whole range once it is out of sight
  Cabin.run(mapReady(performance.now(), false), () => reveal(), () => {}, { back: true, arrived: warmOpen });
}

// ---------- as the clouds part: a slow camera move, then two coach marks ----------
function drift() {
  const stop = () => { for (const ev of ['pointerdown', 'wheel', 'keydown', 'touchstart']) removeEventListener(ev, stop, true); document.removeEventListener('visibilitychange', hid);
    if (map.isEasing() && !Glide.raf) map.stop(); };
  const hid = () => { if (document.hidden) stop(); };
  for (const ev of ['pointerdown', 'wheel', 'keydown', 'touchstart']) addEventListener(ev, stop, true);
  document.addEventListener('visibilitychange', hid);
  map.easeTo({ ...driftCam(), duration: 75000, easing: (t) => t, essential: true });   // a slow glide toward the peaks, over ground already loaded under the clouds
}
// a shared link (?vp=<id>, from a v/<id>/ page) opens that viewpoint's postcard once the clouds part
let deepVp = VIEWPOINTS.find(v => v.id === (BACK_VP || qs.get('vp'))) || null;
// ?trek=<id> (a shared trek, or the way back from its film) opens that trek's postcard over the map; the film never autoplays
let deepTrek = qs.get('trek') || null;
function openDeepLink() {
  const t = deepTrek && Treks.TREKS.find(x => x.id === deepTrek); deepTrek = null;
  if (t) { setTimeout(() => Treks.open(t), RM ? 0 : 500); return true; }
  const v = deepVp; deepVp = null; if (v) setTimeout(() => BACK_VP ? diveInto(v) : selectVp(v), RM ? 0 : 500); return !!v; }
function reveal() {
  if (openDeepLink()) return;
  // one continuous shot: the whole range glides very slowly toward the peaks until the first touch, key or wheel
  try { if (typeof map !== 'undefined' && map && !RM) drift(); } catch (e) {}
  let seen = false; try { seen = localStorage.getItem('himalaya-skyline-coached') === '1'; } catch (e) {}
  if (!seen) setTimeout(coach, RM ? 300 : 2600);
}
const COACH = [
  ['Travel the range', matchMedia('(pointer: coarse)').matches ? 'Drag to roam 2,400 km of mountains. Pinch to zoom, and use two fingers to tilt and turn.'
    : 'Drag to roam 2,400 km of mountains. Scroll to zoom. Shift-drag to tilt and turn, and press ? for the keys.',
    '<svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="25" fill="#dfe7ee"/><path d="M14 27h26M27 14v26M18 23l-4 4 4 4M36 23l4 4-4 4M23 18l4-4 4 4M23 36l4 4 4-4" fill="none" stroke="#2f3540" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'],
  ['Open a postcard', 'Tap a glowing viewpoint to see the view from there. Then dive in and name the peaks to win its summit badge.',
    '<svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="25" fill="#f4e2d4"/><circle cx="27" cy="27" r="10" fill="none" stroke="#b8734a" stroke-width="1.6"/><circle cx="27" cy="27" r="16" fill="none" stroke="#b8734a" stroke-width="1" opacity=".5"/><path d="M19 32l6-8 3 4 3-5 5 9z" fill="#2f3540"/></svg>'],
];
function coach(i = 0) {
  let c = $l('lp-coach'); if (!c) { c = document.createElement('div'); c.id = 'lp-coach'; c.setAttribute('role', 'dialog'); document.body.append(c); }
  const [t, p, svg] = COACH[i];
  c.innerHTML = `${svg}<b>${t}</b><p>${p}</p><div class="row"><span class="dots">${COACH.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</span><button class="lp-btn primary" type="button">${i < COACH.length - 1 ? 'Next' : 'Let’s go'}</button></div>`;
  c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
  c.querySelector('button').onclick = () => { Sound.tick(); if (i < COACH.length - 1) coach(i + 1); else { c.remove(); try { localStorage.setItem('himalaya-skyline-coached', '1'); } catch (e) {} } };
}

// ---------- home chrome: summit badges, sound, theme ----------
function addHomeChrome() {
  // no summit counter in the bar (owner, 19 Dec: there will be 200+ places, counting them means nothing); badges live on the pins and postcards
  const bar = document.querySelector('#home .bar'); if (!bar || bar.querySelector('.lp-icons')) return;
  const icons = document.createElement('div'); icons.className = 'lp-icons';
  icons.innerHTML = `<button class="lp-round lp-sound" type="button"></button><button class="lp-round lp-theme" type="button"></button>`;
  bar.append(icons);
  for (const b of document.querySelectorAll('.lp-theme')) { paintThemeBtn(b); b.onclick = () => { if (b.id === 'theme-btn') cyclePanoLook(); else setAppTheme(PREFS.theme === 'dark' ? 'light' : 'dark'); Sound.tick(); }; }
  // the panorama gets a sound button beside "back to the map"
  const tl = document.querySelector('#play .c-tl');
  if (tl && !tl.querySelector('.lp-sound')) { const b = document.createElement('button'); b.className = 'rb lp-sound'; b.type = 'button'; tl.insertBefore(b, tl.children[1] || null); }
  for (const b of document.querySelectorAll('.lp-sound')) b.onclick = () => Sound.toggle();
  Sound.setOn(Sound.on);
}
function toast(html) {
  const t = $l('lp-toast'); t.innerHTML = html; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 4200);
}

// ---------- postcards and the dive ----------
let cardVp = null, cardTrek = null, cardAlt = null;   // cardAlt: the card's second button's trek (viewpoint card) or viewpoint (trek card)
function openCard(v) {
  const c = CARDS[v.id] || {}, m = mainPeak(v), card = $l('lp-card');
  cardVp = v; trekCardMode(null, v);
  if (!diving) warmViewpoint(v);                           // build the panorama now, while the postcard is read
  const img = $l('lp-img'); img.alt = `The view from ${v.name}`; img.src = c.img || '';
  img.onerror = () => { img.removeAttribute('src'); };
  const ph = $l('lp-photo'); ph.classList.remove('develop'); void ph.offsetWidth; ph.classList.add('develop');
  $l('lp-stamp-h').textContent = fmtM(m[3]);
  card.querySelector('.lp-stamp small').textContent = m[0];
  $l('lp-card-tag').textContent = v.cellName.replace(' · ', ', ');   // sentence case, a comma not a middle dot (design review)
  $l('lp-card-name').textContent = v.short;
  $l('lp-card-meta').textContent = `${v.state} · ${v.peaks.length} peaks to name`;
  $l('lp-card-blurb').textContent = v.blurb;
  const i = ORDER.indexOf(v);
  $l('lp-card-goal').innerHTML = pinSVG(v, i) + (earned(v) ? `<span><b>Badge earned.</b> You named ${v.main} from here.</span>` : `<span>Name <b>${v.main}</b> from here to win this summit badge.</span>`);
  $l('lp-credit').innerHTML = c.file ? `Photo: ${c.credit}, <a href="https://commons.wikimedia.org/wiki/File:${c.file}" target="_blank" rel="noopener">${c.lic}</a>, via Wikimedia Commons; ink-wash filter applied.` : '';
  card.hidden = false; document.body.classList.add('lp-card-open'); card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
  $l('lp-dive-btn').focus({ preventScroll: true });
}
function closeCard() { $l('lp-card').hidden = true; cardVp = null; if (cardTrek) { cardTrek = null; Treks.focus(null); } document.body.classList.remove('lp-card-open'); }
$l('lp-card-close').onclick = () => { closeCard(); selected = null; refreshHome(); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);   // smootherstep: no jolt at either end of the pull
function camNow() { const c = map.getCenter(); return { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() }; }
function camLerp(a, b, t) {
  const c = (b.center.lng !== undefined) ? [b.center.lng, b.center.lat] : b.center;
  let db = ((b.bearing - a.bearing + 540) % 360) - 180;
  return { center: [a.center[0] + (c[0] - a.center[0]) * t, a.center[1] + (c[1] - a.center[1]) * t], zoom: a.zoom + (b.zoom - a.zoom) * t,
    pitch: a.pitch + (b.pitch - a.pitch) * t, bearing: a.bearing + db * t };
}
let diving = false;
// Dive in: one unbroken camera move from the map down to the summit, then the panorama sweeps in over the last of it.
// The build was warmed while the postcard was open (warmViewpoint), so there is no loading screen. The move is driven
// frame by frame along one path (u from 0 to 1) with a smooth speed: it starts at once with a gentle turn and lean toward
// the peak, and if the build or the map engine isn't ready yet it eases to a stop at HOLD_U, a calm finished frame, then
// carries on when everything is in. The path's end is the eye-level camera at the viewpoint, first estimated from the
// postcard's own numbers and blended to the exact one when the build is in.
// LOOK: the hand-off look (GLPano.handoff; owner's pick 18 Dec 'mist': a veil of the panorama's mist rises from VEIL_U,
// then the ranges sweep in through it)
const DIVE = { DUR: 7600, ACC: 2.2, HOLD_U: .12, PANO_U: .7, SWEEP_U: .8, SWEEP_MS: 2600, BLEND_MS: 1400, VEIL_U: [.4, .8], LOOK: GLPano.handoff };
// Hooks for the map engine (Terra). All optional, none needed by MapLibre:
//  map.prepareDive(endCam) -> Promise   the dive holds at its calm opening pose until this resolves (at most 15 s)
//  window events 'hs-dive' with detail { phase: 'start' | 'hold' | 'swoop' | 'land', id, end }
function diveEvent(phase, v, end) { try { window.dispatchEvent(new CustomEvent('hs-dive', { detail: { phase, id: v.id, end: end || null } })); } catch (e) {} }
function eyeCamAt(lon, lat, eye, heading, pitch) {
  return map.calculateCameraOptionsFromCameraLngLatAltRotation([lon, lat], eye, heading * 180 / Math.PI, Math.max(30, Math.min(89, 90 + pitch * 180 / Math.PI)), 0);
}
// the copper route line belongs to the atlas: it thins away as the camera leaves the overview, and is back for the return
let routeK = 1;
function routeFade(k) { if (Math.abs(k - routeK) < .01 && k !== 0 && k !== 1) return; routeK = k; try { if (map && map.getLayer && map.getLayer('lp-route')) map.setPaintProperty('lp-route', 'line-opacity', .85 * k); } catch (e) {} }
function camOf(c) { const ce = c.center.lng !== undefined ? [c.center.lng, c.center.lat] : c.center; return { center: [ce[0], ce[1]], zoom: c.zoom, pitch: c.pitch, bearing: c.bearing }; }
async function diveInto(v) {
  if (diving) return; diving = Warm.diving = true;
  const RMd = RM || reduced, home = $('home'), play = $('play');
  closeCard(); document.body.classList.add('lp-diving');
  selected = v; refreshHome(); Sound.swell(.7);
  const tTap = performance.now(); diveStats.last = { id: v.id, tap: tTap, warmAtTap: !!(Warm.job && Warm.job.def === v && Warm.job.S) };
  const done = (ok) => { diving = Warm.diving = false; document.body.classList.remove('lp-diving'); diveStats.last.total = performance.now() - tTap; diveStats.last.ok = ok; };
  const build = enterViewpoint(v);                         // finishes the warm build (or starts one) and commits it
  if (!map || !GLPano.ok) {                                // no map or no WebGL2: wait, then the older reveal
    const ok = await build; done(ok); if (ok) return map ? playIntro() : showPlay(); return;
  }
  const W = cssSize().W, main = mainPeak(v), az0 = azDist(v.lat, v.lon, main[1], main[2])[0];
  const pitch0 = -0.035, hfov = Math.max(0.7, Math.min(1.75, mapHfov()));
  let endEst = null;
  try { const g = map.queryTerrainElevation ? map.queryTerrainElevation([v.lon, v.lat]) : null;
    endEst = camOf(eyeCamAt(v.lon, v.lat, (g > 0 ? g : 4500) + (v.eyeAdd || 2), az0, pitch0)); } catch (e) {}
  const start = camOf(camNow());
  if (!endEst) endEst = { ...start };
  let end = endEst, endReal = null, tReal = 0, ready = false, engineReady = !map.prepareDive, held = false;
  diveEvent('start', v, endEst);
  build.then((ok) => {
    if (!ok || !CUR || CUR.def !== v) return;
    // the panorama, set up for its sweep (transparent until then); the path's end becomes the exact eye-level camera
    beginReveal({ stage: 'wait', gl: true, look: DIVE.LOOK }); GLPano.reveal(0, 0);
    play.classList.add('intro'); play.classList.remove('fade'); resizeCanvases();
    PanoCam.look(view.heading, pitch0); PanoCam.lens(hfov); requestDraw();
    endReal = camOf(eyeCamera(view.heading, view.pitch)); tReal = performance.now();
    if (map.prepareDive) Promise.race([Promise.resolve(map.prepareDive(endReal)).catch(() => {}), sleep(15000)]).then(() => { engineReady = true; });
    ready = true; diveStats.last.built = performance.now() - tTap;
  });
  // the camera: a smooth speed along one path, braking to a stop wherever it has to wait
  const T = DIVE.DUR / 1000, vNom = 1 / (T - DIVE.ACC), acc = vNom / DIVE.ACC;
  let u = 0, vel = 0, last = performance.now(), sweepOn = false, graded = false, failed = false, lastU = -1, lastEnd = null;
  build.then((ok) => { if (!ok) failed = true; });
  await new Promise((resolve) => {
    const frame = (now) => {
      if (failed) return resolve();
      const dt = Math.min(.25, (now - last) / 1000); last = now; diveStats.last.frames = (diveStats.last.frames || 0) + 1;
      if (endReal && end !== endReal) { const k = Math.min(1, (now - tReal) / DIVE.BLEND_MS); end = k >= 1 ? endReal : camLerp(endEst, endReal, smoother(k)); }
      const gate = !(ready && engineReady) ? DIVE.HOLD_U : GLPano.ok && !GLPano.ready ? DIVE.PANO_U : 1;   // not ok any more: the older renderer takes over, don't wait for the GPU one
      if (RMd) { if (gate >= 1) u = 1; }
      else {
        const want = Math.min(vNom, Math.sqrt(2 * acc * Math.max(0, gate - u)));
        vel += Math.max(-acc * dt, Math.min(acc * dt, want - vel));
        u = Math.min(gate, u + vel * dt);
      }
      if (gate < 1 && u >= gate - 1e-3 && vel < 1e-3 && !held) { held = true; diveStats.last.held = true; diveStats.last.holdReason = !ready ? 'build' : !engineReady ? 'engine' : 'pano'; diveEvent('hold', v, end); }
      if (u !== lastU || end !== lastEnd) { lastU = u; lastEnd = end; map.jumpTo(camLerp(start, end, u)); }   // held still: the map can sleep
      if (routeK > 0) routeFade(1 - smoother(Math.min(1, u / .3)));
      if (intro && DIVE.LOOK === 'mist' && !sweepOn) GLPano.veil(smoother(Math.max(0, Math.min(1, (u - DIVE.VEIL_U[0]) / (DIVE.VEIL_U[1] - DIVE.VEIL_U[0])))));
      if (ready && !graded && u > 0) { graded = true; home.classList.add('grade', 'native'); mapGradeTo(DIVE.LOOK === 'grey' ? 1 : 0, RMd ? 0 : 2400); diveEvent('swoop', v, endReal); }
      if (!sweepOn && intro && u >= DIVE.SWEEP_U) { sweepOn = true; sweepReveal(RMd ? 0 : DIVE.SWEEP_MS, now); }
      if (u >= 1 && (!intro || intro.done || !sweepOn)) return resolve();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  if (failed || !intro) { GLPano.veil(-1); done(false); routeFade(1); return; }
  await waitFor(() => !intro || intro.done, 8000);
  if (!GLPano.ok) newGen();                                // the GPU panorama gave up during the dive: draw the older one
  done(!!intro);
  if (!intro) return;
  diveEvent('land', v, endReal);
  home.classList.add('fade');
  GLPano.showAll(); endReveal(); GLPano.veil(-1); GLPano.fade(''); play.classList.remove('intro'); Ripple.play(play); requestDraw(); viewMoved();
  setTimeout(() => { home.classList.remove('grade', 'native'); home.classList.add('gone'); mapGradeTo(0, 0); routeFade(1); }, 800);
  animateTo(view.heading, CUR.startPitch, 1800);
}
const diveStats = { last: null };
if (TEST_HOOKS) window.__diveStats = diveStats;
$l('lp-dive-btn').onclick = () => { if (cardTrek) Treks.fly(cardTrek); else if (cardVp) diveInto(cardVp); };
// share: each viewpoint has a static page (v/<id>/) whose link preview is that viewpoint's title card; it forwards to ?vp=<id>
const shareUrl = (v) => new URL(v ? `v/${v.id}/` : './', location.href.split(/[?#]/)[0]).href;
$l('lp-share').onclick = async () => {
  const v = cardVp, t = cardTrek; if (!v && !t) return; Sound.tick();
  const url = t ? Treks.link(t) : shareUrl(v), title = t ? `${t.name} trek · Himalaya Skyline` : `${v.short} · Himalaya Skyline`,
    text = t ? `Fly the ${t.days}-day ${t.name} trek in 3D, camp by camp.` : `The view from ${v.name}: name ${v.main} and the peaks around it.`;
  if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast(`<span><b>Link copied</b><small>${url.replace(/^https?:\/\//, '')}</small></span>`); }
  catch (e) { prompt('Copy this link', url); }
};
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$l('lp-card').hidden) { closeCard(); selected = null; refreshHome(); }
  for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true;
});

// hooks into the game: a postcard replaces the viewpoint card, badges follow solved peaks
GameHooks.refreshHome.push(() => { for (const v of VIEWPOINTS) if (vpMarkerEls[v.id]) vpMarkerEls[v.id].classList.toggle('earned', earned(v)); paintRoute(); });
const INK_ON = !reduced && (!TEST_HOOKS || /[?&]ink(=|&|$)/.test(location.search));   // off with "reduce motion"; tests ask for it
GameHooks.selectVp = function (v) {
  selected = v;
  if (innerWidth < 640) setGrid(false);
  refreshHome();
  if (map) map.flyTo({ center: [v.lon, v.lat], zoom: 7.2, pitch: 45, bearing: 0, duration: reduced ? 0 : 2400, curve: 1.25, minZoom: 5.2, easing: glideIO, essential: true,
    offset: innerWidth > 640 ? [-Math.min(220, innerWidth * .16), 0] : [0, -Math.round(innerHeight * .22)] });
  if (map && map.inkAt && INK_ON) map.inkAt([v.lon, v.lat], { ink: mapContoursOn() });   // the lines round the picked place darken like wet ink, then dry (Terra only)
  openCard(v); Sound.chime();
};
// The same, by itself, when the mouse passes over a peak or a finger lands on one: every peak the panoramas name, and the viewpoints.
// It shows no name, so it gives nothing away to the quiz.
if (INK_ON) (() => {
  const spots = new Map(); for (const v of VIEWPOINTS) { spots.set(v.id, [v.lon, v.lat]); for (const p of v.peaks) spots.set(p[0], [p[2], p[1]]); }
  const REACH = 24, GAP = 350, home = $l('home'); let over = null, at = -1e9, ev = null, again = 0, press = 0, from = null;   // px round a peak; ms between two starts
  const look = () => { const e = ev; ev = null; if (!e || !map || !map.inkAt || !map.ready || map.anim || map._flight || map.getZoom() > 7.4) return;   // closer in, the detailed ground is on top
    const b = map.canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let hit = null, near = REACH;
    for (const [id, ll] of spots) { const p = map.project(ll), d = Math.hypot(p.x - x, p.y - y); if (d < near) { near = d; hit = id; } }
    // peaks a few pixels apart count as one: nothing new until the pointer has left the last one
    if (hit === over) return;
    if (hit && over) { const p = map.project(spots.get(over)); if (Math.hypot(p.x - x, p.y - y) < REACH) return; }
    if (!hit) { over = null; return; }
    const now = performance.now(); if (now - at < GAP) { clearTimeout(again); again = setTimeout(() => { if (!ev) { ev = e; look(); } }, GAP - now + at + 10); return; }   // a fast sweep starts one now and then, and the peak it ends on
    over = hit; at = now; map.inkAt(spots.get(hit), { px: 95, ink: mapContoursOn() }); };
  const see = (e) => { clearTimeout(again); if (!map || !map.canvas || !(e.target === map.canvas || e.target.closest && e.target.closest('.vp-marker'))) return; if (!ev) requestAnimationFrame(look); ev = e; };
  home.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) see(e); }, { passive: true });
  // a finger: a tap or a short rest on a peak, not the start of a drag or a pinch
  home.addEventListener('pointerdown', (e) => { clearTimeout(press); clearTimeout(again); if (e.pointerType === 'mouse' || !e.isPrimary) return; from = e; press = setTimeout(() => { over = null; see(e); }, 140); }, { passive: true });
  home.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' && from && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > 8) clearTimeout(press); }, { passive: true });
  GameHooks.enterVp.push(() => { clearTimeout(press); clearTimeout(again); if (map && map.inkOff) map.inkOff(); });   // the panorama is on top now
})();
// ---------- treks: a Treks button, an optional trail layer, and a trek postcard that flies into the 3D film ----------
// Owner, 13 Dec: a labelled Treks button plus trails on the map; trails sit behind a switch that is OFF by default.
// A trek's postcard always shows its own trail (in copper) while it is open. "Fly-In" glides down to the
// trailhead and dissolves into the film's own opening frame (its poster), so the page change reads as one cut.
const TREKS = [
  { id: 'pangarchulla', name: 'Pangarchulla', region: 'Garhwal Himalaya · Tugasi route', vp: 'pangarchulla', dir: 'assets/treks/pangarchulla/',
    days: 6, km: 26.6, climb: 2744, top: 4590, start: [79.5712, 30.5519], frame: { center: [79.60, 30.485], zoom: 10.4 }, head: { zoom: 11.6, pitch: 66, bearing: 196 },
    blurb: 'From Joshimath through oak and birch to Khulara, a day on Kuari Pass, then a 3 AM climb to the summit at first light.' },
];
// Owner, 19 Dec: Dive in and Fly-In sit side by side on ONE postcard (no second card to open first). A viewpoint
// with a trek film shows [Dive in] [Fly-In]; a trek's postcard shows [Fly-In] [Dive in] when it ends on a viewpoint.
// The film button is named "Fly-In" and shows only where a film exists (owner, 19 Dec).
function trekCardMode(t, v) {
  const card = $l('lp-card'), alt = $l('lp-alt-btn');
  cardTrek = t; card.classList.toggle('trek', !!t); Flags.show(!t && !!v && earned(v));   // prayer flags across a won card
  $l('lp-dive-btn').textContent = t ? 'Fly-In' : 'Dive in';   // owner, 19 Dec: the film button is called "Fly-In"
  cardAlt = t ? (VIEWPOINTS.find(x => x.id === t.vp) || null) : (v && TREKS.find(x => x.vp === v.id)) || null;
  alt.hidden = !cardAlt;
  if (!cardAlt) return;
  if (t) { alt.textContent = 'Dive in'; alt.title = `Dive in to the view from ${cardAlt.short}`; if (!diving) warmViewpoint(cardAlt); }   // build the panorama while the card is read
  else { alt.innerHTML = `${TREK_SVG}<span>Fly-In</span>`; alt.title = `Fly-In: the ${cardAlt.days}-day ${cardAlt.name} trek as a 3D film`; }
}
$l('lp-alt-btn').onclick = () => {
  const a = cardAlt; if (!a) return; Sound.tick();
  if (cardTrek) diveInto(a); else Treks.fly(a);
};
const TREK_SVG = '<svg class="trek-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5c3.4 0 4-4 7.2-4s3.4 2.6 6.3.4" stroke-dasharray="0.1 3"/><path d="M12.6 12.4 16.8 5l4.2 7.4z" fill="currentColor" stroke-width="1.2"/><path d="M16.8 5V2.4l2.4 1-2.4 1" stroke-width="1.3"/></svg>';
const Treks = (() => {
  let on = false; try { on = localStorage.getItem('hs-trails') === '1'; } catch (e) {}
  let focused = null, data = null, loading = null;
  const posterOf = (t) => { let th = PREFS.theme === 'dark' ? 'dark' : null; try { th = th || localStorage.getItem('trek-theme'); } catch (e) {}
    th = ['dark', 'light', 'dawn'].includes(th) ? th : 'dawn'; return { th, src: `${t.dir}poster-${th}-${innerWidth < innerHeight ? 'tall' : 'wide'}.webp` }; };
  // the walking legs of every trek, fetched only when a trail is first shown
  function load() {
    if (data) return Promise.resolve(data); if (loading) return loading;
    return (loading = Promise.all(TREKS.map(t => fetch(t.dir + 'route.geojson').then(r => r.json()).then(g => g.features.map(f => ({ type: 'Feature',
      properties: { trek: t.id, walk: f.properties.mode === 'drive' ? 0 : 1 }, geometry: f.geometry }))).catch(() => []))).then(a => (data = { type: 'FeatureCollection', features: a.flat() })));
  }
  const ink = () => PREFS.theme === 'dark' ? '#e6e9ee' : '#2f3540';
  function paint() {
    if (typeof map === 'undefined' || !map || !map.getLayer || !map.getLayer('hs-treks')) return;
    const show = on || !!focused, f = focused ? focused.id : '';
    for (const id of ['hs-treks', 'hs-treks-road']) map.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none');
    // the open trek in copper and a touch heavier; the rest a faint ink line that only appears once you are close enough to read it
    map.setPaintProperty('hs-treks', 'line-color', focused ? ['case', ['==', ['get', 'trek'], f], '#b8734a', ink()] : ink());
    map.setPaintProperty('hs-treks', 'line-opacity', focused ? ['interpolate', ['linear'], ['zoom'], 5, .5, 8, .95] : ['interpolate', ['linear'], ['zoom'], 6, 0, 7.5, .7]);
    map.setPaintProperty('hs-treks', 'line-width', ['interpolate', ['linear'], ['zoom'], 6, 1.4, 12, focused ? 3.4 : 2.4]);
    map.setPaintProperty('hs-treks-road', 'line-color', ink());
  }
  function addLayers() {
    if (map.getSource('hs-treks')) return paint();
    map.addSource('hs-treks', { type: 'geojson', data: data || { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'hs-treks-road', type: 'line', source: 'hs-treks', filter: ['==', ['get', 'walk'], 0], layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'none' },
      paint: { 'line-color': ink(), 'line-width': 1.3, 'line-dasharray': [.2, 2.4], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0, 10, .45] } });
    map.addLayer({ id: 'hs-treks', type: 'line', source: 'hs-treks', filter: ['==', ['get', 'walk'], 1], layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'none' },
      paint: { 'line-color': ink(), 'line-width': 2, 'line-opacity': .6 } });
    paint();
  }
  function ready() {
    if (typeof map === 'undefined' || !map) return setTimeout(ready, 250);
    const go = () => { addLayers(); if (on) show(); };
    if (map.isStyleLoaded()) go(); else map.once('load', go);
    new MutationObserver(paint).observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
  }
  function show() { return load().then(d => { const s = map && map.getSource && map.getSource('hs-treks'); if (s) s.setData(d); paint(); }); }
  function setOn(v) { on = !!v; try { localStorage.setItem('hs-trails', on ? '1' : '0'); } catch (e) {} if (on) show(); else paint(); renderPop(); }
  function focus(t) { focused = t; if (t) show(); else { paint(); if (!fly.busy) urlTrek(null); } }
  // warm the film while the postcard is read: its poster (the first frame) and the two height files it needs first
  function warm(t) {
    const p = posterOf(t); const im = new Image(); im.src = p.src;
    let slow = false; try { slow = navigator.connection && navigator.connection.saveData; } catch (e) {}
    if (!slow) for (const f of ['heights-near.webp', 'heights-far.webp', 'flythrough.html']) fetch(t.dir + f, { priority: 'low' }).catch(() => {});
  }
  function open(t) {
    for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true;
    closeCard(); selected = null; refreshHome();
    if (innerWidth < 640) setGrid(false);
    focus(t); warm(t);
    if (map) map.flyTo({ ...t.frame, pitch: 50, bearing: 0, duration: reduced ? 0 : 2600, curve: 1.3, easing: glideIO, essential: true,   // the trail sits clear of the postcard
      offset: innerWidth > 640 ? [-Math.min(300, innerWidth * .2), 0] : [0, -Math.round(innerHeight * .24)] });
    const card = $l('lp-card'), img = $l('lp-img');
    trekCardMode(t); cardVp = null;
    img.alt = `First light from the summit of ${t.name}`; img.src = `${t.dir}card-${posterOf(t).th}.webp`; img.onerror = () => { img.removeAttribute('src'); };
    const ph = $l('lp-photo'); ph.classList.remove('develop'); void ph.offsetWidth; ph.classList.add('develop');
    $l('lp-stamp-h').textContent = fmtM(t.top); card.querySelector('.lp-stamp small').textContent = 'summit';
    $l('lp-card-tag').textContent = t.region.replace(' · ', ', ');
    $l('lp-card-name').textContent = `${t.name} trek`;
    $l('lp-card-meta').textContent = `${t.days} days · ${t.km} km on foot · ${fmtM(t.climb)} m of climbing`;
    $l('lp-card-blurb').textContent = t.blurb;
    $l('lp-card-goal').innerHTML = `${TREK_SVG}<span>A short 3D film, day by day: your camps, the pass and the peaks around you.</span>`;
    $l('lp-credit').textContent = 'Trail © OpenStreetMap contributors · heights: AWS Terrain Tiles';
    card.hidden = false; document.body.classList.add('lp-card-open'); card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
    $l('lp-dive-btn').focus({ preventScroll: true }); Sound.chime();
    urlTrek(t);
  }
  const link = (t) => { const u = new URL(location.href.split(/[?#]/)[0]); u.searchParams.set('trek', t.id); return u.href; };
  // the address follows the open trek postcard (other parameters such as ?engine=terra stay), so a reload or a copied link lands back on it
  const urlTrek = (t) => { try { const u = new URL(location.href); if (t) u.searchParams.set('trek', t.id); else u.searchParams.delete('trek');
    if (u.href !== location.href) history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) {} };
  // Fly-In: down to the trailhead, then the film's own first frame fades up over the map and the film page takes over
  // From the panorama (owner, 19 Dec: "fly in even from the panorama view") there is no map move: the film's first frame
  // fades straight up over the view, and Back from the film returns to the same panorama.
  function fly(t, fromPano) {
    if (fly.busy) return; fly.busy = true;
    const p = posterOf(t), v = $l('trek-veil'); v.style.backgroundImage = `url("${p.src}")`;
    const url = `${t.dir}flythrough.html?from=map${fromPano ? '&back=pano' : ''}${PREFS.theme === 'dark' ? '&theme=dark' : ''}`;   // back=pano: the film's back button says "Back to the panorama"
    const fast = reduced || RM;
    fly.fromPano = !!fromPano;
    if (fly.fromPano) {
      focused = t; Sound.swell(.6); warm(t);
      try { sessionStorage.setItem('hs-pano-back', CUR.def.id); } catch (e) {}
      requestAnimationFrame(() => v.classList.add('on'));
      setTimeout(() => { location.href = url; }, fast ? 450 : 1000);
      return;
    }
    closeCard(); focus(t); Sound.swell(.6);
    try { if (map) map.flyTo({ center: t.start, ...t.head, duration: fast ? 0 : 2400, curve: 1.2, easing: glideIO, essential: true }); } catch (e) {}
    setTimeout(() => v.classList.add('on'), fast ? 0 : 1500);
    setTimeout(() => { location.href = url; }, fast ? 250 : 2450);
  }
  // back from the film (the browser keeps this page as it was): the veil lifts off the trailhead and the camera rises to the trek
  addEventListener('pageshow', (e) => {
    const v = $l('trek-veil'); if (!v || !v.classList.contains('on')) return; fly.busy = false;
    if (fly.fromPano) { fly.fromPano = false; try { sessionStorage.removeItem('hs-pano-back'); } catch (e) {} focused = null; requestAnimationFrame(() => v.classList.remove('on')); return; }   // back into the same panorama
    const t = TREKS.find(x => x === focused) || TREKS[0];
    requestAnimationFrame(() => { v.classList.remove('on'); setTimeout(() => open(t), reduced ? 0 : 500); });
  });
  // the Treks button and its little list, with the trails switch
  function renderPop() {
    const pop = $l('lp-treks'); if (!pop) return;
    pop.innerHTML = '<p class="pop-title">Treks</p>' + TREKS.map(t => `<button type="button" class="tk" data-id="${t.id}"><img alt="" src="${t.dir}card-dawn.webp"><span><b>${t.name}</b><small>${t.days} days · ${t.km} km · ${fmtM(t.top)} m</small></span></button>`).join('') +
      `<div class="tk-sw"><span>Show trails on the map</span><button type="button" role="switch" aria-checked="${on}" aria-label="Show trails on the map"><i></i></button></div>`;
    for (const b of pop.querySelectorAll('.tk')) b.onclick = () => { Sound.tick(); open(TREKS.find(t => t.id === b.dataset.id)); };
    pop.querySelector('[role=switch]').onclick = (e) => { e.stopPropagation(); Sound.tick(); setOn(!on); };
  }
  function addButton() {
    const bar = document.querySelector('#home .bar'); if (!bar || $l('lp-treks-chip')) return;
    const chip = document.createElement('button'); chip.className = 'lp-chip'; chip.id = 'lp-treks-chip'; chip.type = 'button';
    chip.setAttribute('aria-haspopup', 'true'); chip.title = 'Treks: fly a whole trek in 3D'; chip.innerHTML = `${TREK_SVG}<span>Treks</span>`;
    bar.insertBefore(chip, bar.querySelector('.lp-icons'));
    renderPop(); chip.onclick = (e) => { renderPop(); togglePop($l('lp-treks'), e.currentTarget); if (!$l('lp-treks').hidden) Sound.tick(); };
  }
  // the panorama's round trek button: shown only on a viewpoint where a trek ends
  const panoTrek = () => (CUR && TREKS.find(x => x.vp === CUR.def.id)) || null;
  GameHooks.enterVp.push((def) => { const b = $l('trek-btn'), t = TREKS.find(x => x.vp === def.id); if (!b) return;
    b.hidden = !t; if (t) b.title = `Fly-In: the ${t.days}-day ${t.name} trek to this summit as a 3D film`; });
  if ($l('trek-btn')) $l('trek-btn').onclick = () => { const t = panoTrek(); if (t) { Sound.tick(); fly(t, true); } };
  return { TREKS, open, fly, focus, setOn, link, addButton, ready, isOn: () => on };
})();
if (TEST_HOOKS) window.__treks = Treks;
let solveWasEarned = true;
GameHooks.beforeSolve.push(() => { const v = CUR && CUR.def; solveWasEarned = v ? earned(v) : true; });
GameHooks.afterSolve.push(() => {
  const v = CUR && CUR.def;
  if (v && !solveWasEarned && earned(v)) {
    toast(`${pinSVG(v, ORDER.indexOf(v))}<span><b>Summit badge</b><small>${v.short}: you named ${v.main}.</small></span>`);
    Sound.chime(); setTimeout(() => Sound.bowl(), 400);
  }
});
GameHooks.goHome.push(() => closeCard());

// the map: a dashed copper route through the viewpoints, and a click on open ground closes the postcard
(function whenMap() {
  if (typeof map === 'undefined' || !map) return setTimeout(whenMap, 200);
  const add = () => {
    if (map.getSource('lp-route')) return;
    const pts = ORDER.map(v => [v.lon, v.lat]), line = [];
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]], mid = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + Math.abs(b[0] - a[0]) * .12];
      for (let k = 0; k <= 24; k++) { const t = k / 24; line.push([(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * mid[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * mid[1] + t * t * b[1]]); }
    }
    // the loader's contours, laid on the atlas so the map reads like the loading screen; they fade as the terrain's own detail takes over
    const [w0, s0, e0, n0] = TOPO.bbox, ny = mercN(n0), sy = mercN(s0);
    const toLL = (x, y) => [w0 + x / TOPO.w * (e0 - w0), (2 * Math.atan(Math.exp(ny - y / TOPO.h * (ny - sy))) - Math.PI / 2) * 180 / Math.PI];
    const feats = parseTopo().map(({ L, pts }) => { const c = []; for (let i = 0; i < pts.length; i += 2) c.push(toLL(pts[i], pts[i + 1]));
      return { type: 'Feature', properties: { idx: [1200, 3000, 5700].includes(L) ? 1 : 0, dot: [800, 2400, 4200].includes(L) ? 1 : 0 }, geometry: { type: 'LineString', coordinates: c } }; });
    map.addSource('lp-topo', { type: 'geojson', data: { type: 'FeatureCollection', features: feats } });
    const before = map.getLayer('rivers-casing') ? 'rivers-casing' : undefined;
    const fade = (a, b = a) => { const v = (k) => (a === b ? a * k : ['case', ['==', ['get', 'idx'], 1], a * k, b * k]); return ['interpolate', ['linear'], ['zoom'], 3.5, v(1), 6.5, v(.75), 8.2, 0]; };
    map.addLayer({ id: 'lp-topo', type: 'line', source: 'lp-topo', filter: ['==', ['get', 'dot'], 0], layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#544840', 'line-opacity': fade(.85, .5), 'line-width': ['case', ['==', ['get', 'idx'], 1], 1.4, .75] } }, before);
    map.addLayer({ id: 'lp-topo-dots', type: 'line', source: 'lp-topo', filter: ['==', ['get', 'dot'], 1], layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#544840', 'line-opacity': fade(.5), 'line-width': .8, 'line-dasharray': [1, 2.6] } }, before);
    applyMapContours();   // respect the Contours switch for the map's topo lines from the start
    map.addSource('lp-route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } } });
    // owner, 13 Dec: no orange route line across the map (it served no purpose); the layer stays, hidden, for the dive's fade
    map.addLayer({ id: 'lp-route', type: 'line', source: 'lp-route', layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'none' },
      paint: { 'line-color': '#b8734a', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.6, 9, 3], 'line-dasharray': [2, 2.2], 'line-opacity': .85 } });
  };
  if (map.isStyleLoaded()) add(); else map.once('load', add);
  map.on('click', () => { if (!$l('lp-card').hidden) { closeCard(); selected = null; refreshHome(); } });
  // Pins stay pinned (owner, 18 Dec: "keep them fixed in place ... treat them how Google Maps does"): every icon sits
  // exactly on its ground spot at one small screen size and never slides. When two would overlap (Pangarchulla and
  // Kausani are 65 km apart, a few pixels at the overview), the one that matters less tucks into a small dot on its own
  // spot and drops its name, like a lower-ranked place on Google Maps; zooming in pulls them apart and it opens again.
  // Rank: the selected pin (it never tucks, see css/landing.css), then high viewpoints before towns. A tucked pin opens only once it is clear by TUCK_GAP
  // more pixels, so a pin on the edge of a clash does not flicker.
  const RANK = ['kalapatthar', 'pangarchulla', 'abc', 'gulmarg', 'tigerhill', 'kausani'], TUCK_GAP = 10;
  let dq = 0;
  const declutter = () => {
    dq = 0; const placed = [];
    const order = VIEWPOINTS.slice().sort((a, b) => (b === selected) - (a === selected) || RANK.indexOf(a.id) - RANK.indexOf(b.id));
    for (const v of order) {
      const el = vpMarkerEls[v.id]; if (!el) continue;
      const p = map.project([v.lon, v.lat]), w = el.offsetWidth, h = el.offsetHeight, was = el.classList.contains('tucked'), m = was ? TUCK_GAP : 0;
      const box = { x: p.x - w / 2 - m, y: p.y - h - m, w: w + 2 * m, h: h + 2 * m };
      const hit = placed.some(b => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y);
      el.classList.toggle('tucked', hit);
      if (!hit) placed.push({ x: p.x - w / 2, y: p.y - h, w, h });
    }
  };
  map.on('move', () => { if (!dq) dq = requestAnimationFrame(declutter); });
  map.once('idle', declutter); declutter();
  // the route strip sits bottom-centre, so the credits start folded into the (i) button
  map.once('idle', () => { const at = document.querySelector('#home .maplibregl-ctrl-attrib'); if (at) at.classList.remove('maplibregl-compact-show'); });
})();

// ---------- the route strip ----------
const ARROW = (d) => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
function buildRoute() {
  const home = $l('home'); if (!home || $l('lp-route')) return;
  const nav = document.createElement('nav'); nav.id = 'lp-route'; nav.setAttribute('aria-label', 'Route stops, west to east');
  nav.innerHTML = `<button class="lp-rt-arrow" type="button" data-step="-1" aria-label="Previous stop">${ARROW('M15 5l-7 7 7 7')}</button><ol>` +
    ORDER.map((v, i) => `<li data-id="${v.id}"><button type="button" title="${v.cellName}"><span class="n">${String(i + 1).padStart(2, '0')}</span><i class="dot"></i><span class="nm">${v.short}</span></button></li>`).join('') +
    `</ol><button class="lp-rt-arrow" type="button" data-step="1" aria-label="Next stop">${ARROW('M9 5l7 7-7 7')}</button>`;
  home.append(nav);
  nav.addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]'); if (li) return selectVp(VIEWPOINTS.find(v => v.id === li.dataset.id));
    const st = e.target.closest('[data-step]'); if (st) step(+st.dataset.step);
  });
}
function step(k) { const i = ORDER.indexOf(selected); selectVp(ORDER[i < 0 ? (k > 0 ? 0 : ORDER.length - 1) : (i + k + ORDER.length) % ORDER.length]); }
function paintRoute() {
  for (const li of document.querySelectorAll('#lp-route li')) { const v = VIEWPOINTS.find(x => x.id === li.dataset.id);
    li.classList.toggle('on', selected === v); li.classList.toggle('earned', earned(v)); li.querySelector('button').setAttribute('aria-current', selected === v ? 'step' : 'false'); }
}
// ---------- keyboard on the map ----------
// Arrows move the map (with Shift they turn and tilt), + and - zoom, N faces north, U looks straight down, 0 shows the
// whole range, [ and ] step along the route stops, ? lists the keys. Inside the route strip the arrows still step.
const KEYS = [['', '← ↑ → ↓', 'Move the map'], ['Shift', '← →', 'Turn'], ['Shift', '↑ ↓', 'Tilt'], ['', '+ −', 'Zoom in and out'], ['Shift', 'drag', 'Turn and tilt with the mouse'],
  ['', 'N', 'Face north'], ['', 'U', 'Look straight down'], ['', '0', 'The whole range'], ['', '[ ]', 'Previous and next stop'], ['', 'Esc', 'Close'], ['', '?', 'These keys']];
function toggleKeys() {
  let k = $l('lp-keys');
  if (!k) { k = document.createElement('div'); k.className = 'lp-pop'; k.id = 'lp-keys'; k.setAttribute('role', 'dialog'); k.setAttribute('aria-label', 'Keyboard shortcuts'); k.hidden = true;
    k.innerHTML = '<p class="pop-title">Keys</p><dl>' + KEYS.map(([m, ks, what]) => `<div><dt>${m ? `<kbd>${m}</kbd><i>+</i>` : ''}${ks.split(' ').map(x => `<kbd>${x}</kbd>`).join('')}</dt><dd>${what}</dd></div>`).join('') + '</dl>';
    document.body.append(k); }
  const open = k.hidden; for (const p of document.querySelectorAll('.lp-pop')) p.hidden = true; k.hidden = !open;
}
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, [contenteditable]')) return;
  if (!$l('home') || $l('home').classList.contains('gone') || diving || Cabin.open || typeof map === 'undefined' || !map) return;
  const k = e.key, inRoute = e.target.closest('#lp-route');
  if (inRoute && (k === 'ArrowLeft' || k === 'ArrowRight')) { step(k === 'ArrowRight' ? 1 : -1); return; }
  const P = 120, act = {
    ArrowLeft: () => e.shiftKey ? MapNav.turn(-15) : MapNav.pan(-P, 0), ArrowRight: () => e.shiftKey ? MapNav.turn(15) : MapNav.pan(P, 0),
    ArrowUp: () => e.shiftKey ? MapNav.tilt(10) : MapNav.pan(0, -P), ArrowDown: () => e.shiftKey ? MapNav.tilt(-10) : MapNav.pan(0, P),
    '+': () => MapNav.zoom(0.75), '=': () => MapNav.zoom(0.75), '-': () => MapNav.zoom(-0.75), '_': () => MapNav.zoom(-0.75),
    n: () => MapNav.north(), N: () => MapNav.north(), u: () => MapNav.flat(), U: () => MapNav.flat(), 0: () => MapNav.range(), Home: () => MapNav.range(),
    '[': () => step(-1), ']': () => step(1), '?': toggleKeys,
  }[k];
  if (!act) return;
  e.preventDefault(); act();
});

// ---------- start ----------
buildRoute();
const LandingTest = { Sound, openCard, closeCard, earnedCount, SKIP, treks: TREKS };
addHomeChrome();
Treks.addButton(); Treks.ready();
$l('home-brand').onclick = backToCabin;
LandingTest.backToCabin = backToCabin;
LandingTest.cabinView = () => Cabin.view();
LandingTest.startCam = startCam; LandingTest.drift = drift; LandingTest.reveal = reveal;
LandingTest.shareUrl = shareUrl;
if (TEST_HOOKS) window.__landing = LandingTest;
GameHooks.treks.push(...TREKS);   // the exploded view finds a viewpoint's trek here
if (RETURNING) { openOnMap(); return; }
if (BACK_VP) readyFlight();
if (SKIP) { if (deepVp || deepTrek) warmOpen().then(openDeepLink); return; }
runCabin();
})();
