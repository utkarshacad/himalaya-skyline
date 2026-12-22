// ---------- sound: everything synthesised here, nothing downloaded ----------
// wind, prayer-flag chimes, a singing bowl, a slow grand swell with a horn call, and a bansuri-like flute far across the valley
const Sound = (() => {
  const ICON = {
    soundOn: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>',
  };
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
