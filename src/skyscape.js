// ---------- Skyscape: the sound of the dive, from orbit down to the valley floor ----------
// Dormant: nothing here runs until an engine calls Skyscape.create(). Everything is synthesised with Web Audio, no files.
// Drive it with one value, the camera's altitude in metres above sea level, plus what lies under the camera:
//   const sky = Skyscape.create({ ctx, destination });   // both optional; pass Sound's context to share one
//   sky.start();  sky.set({ altitude: 9400, ground: 3440, exposure: 0.3, speed: 120 });  sky.stop();
//   ground   = terrain height under the camera (m). Defaults to 3,000 m.
//   exposure = 0 deep valley … 1 bare ridge or summit. Valleys get water and bells, ridges get wind. Defaults to 0.4.
//   speed    = camera speed in m/s, for the rush of air during a fast dive. Defaults to 0.
// Layers, top to bottom: orbit (earth rumble, thin shimmer) → cabin hum (the window seat) → wind and spindrift
// near the summits → prayer flags and chimes on the passes → yak bells, a stream and valley life (water drops, people
// talking and laughing far off, a herd boy's call echoing) down low. A soft score runs through all of it and thins out
// as you climb; an epic theme (horns over strings) plays now and then on the way down, and on sky.cue('epic'). Moods: 'raga' (tanpura drone + far bansuri), 'sky' (open-fifth
// pads + horn call, the landing's swell), 'none'. Choose with sky.mood('raga'); sky.cabin(false) drops the hum.
var Skyscape = (() => {
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rnd = (a, b) => a + Math.random() * (b - a);

  // the mix for a camera state: pure numbers, so an engine (or a test) can read it without any audio
  function mix(s, mood = 'raga', cabinOn = true) {
    const alt = s.altitude, agl = Math.max(0, alt - s.ground), ex = s.exposure;
    const near = 1 - smooth(150, 1600, agl);                               // close to the ground
    const space = smooth(16000, 38000, alt);
    const cabin = cabinOn ? smooth(6500, 9500, alt) * (1 - smooth(13000, 21000, alt)) : 0;
    const high = smooth(3200, 5600, alt) * (1 - smooth(9500, 15000, alt));  // the summit band
    const wind = Math.min(1, high * (0.35 + 0.65 * Math.max(near * (0.4 + 0.6 * ex), 1 - smooth(5500, 9000, alt))) + near * ex * 0.5);
    const flags = near * smooth(2700, 3500, alt) * (1 - smooth(5600, 6400, alt)) * (0.4 + 0.6 * smooth(0.15, 0.6, ex));
    const bells = near * smooth(2200, 2900, alt) * (1 - smooth(4700, 5300, alt)) * (1 - smooth(0.5, 0.95, ex));
    const stream = (1 - smooth(120, 900, agl)) * (1 - smooth(4900, 5600, alt)) * (1 - smooth(0.35, 0.85, ex));
    const life = (1 - smooth(200, 1400, agl)) * smooth(2000, 2700, alt) * (1 - smooth(4700, 5400, alt)) * (1 - smooth(0.55, 0.95, ex));
    const rush = smooth(20, 400, s.speed || 0) * (1 - cabin) * (1 - space * 0.8);
    const score = mood === 'none' ? 0 : 1;
    const scoreLow = score * (1 - smooth(4500, 11000, alt));
    const scoreHigh = score * smooth(3500, 9000, alt);
    return { space, cabin, wind, flags, bells, stream, life, rush, scoreLow, scoreHigh, muffle: cabin };
  }

  function create(opts = {}) {
    let ctx = opts.ctx || null, master, wet, dry, echoIn, brown, white, on = false, timers = [], tickId = 0;
    let moodName = opts.mood || 'raga', cabinOn = opts.cabin !== false, lastApply = 0, dirty = true;
    const state = { altitude: 36000, ground: 3000, exposure: 0.4, speed: 0 };
    const L = {};   // layer gains, driven by mix()
    let windF, whistleF, gustG, flagG, flagLfo = [], chimeBus, muffleF, bed, scoreF, tanpuraG, skyG, fluteBus, epicBus, mtnEcho;
    let gust = 0.6, cur = mix(state, moodName, cabinOn);

    function impulse(sec, decay) {
      const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
      return b;
    }
    function noiseBuf(kind) {
      const len = ctx.sampleRate * 4, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w * 0.5; }
      return b;
    }
    function loopSrc(buf, rate = 1) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.loopStart = 0; s.start(0, Math.random() * 3.5); return s; }
    function gain(v = 0) { const g = ctx.createGain(); g.gain.value = v; return g; }
    function filt(type, f, q = 0.7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
    // to the dry and reverb buses, optionally panned
    function out(node, d, w, pan, via) {
      let n = node;
      if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; }
      const gd = gain(d), gw = gain(w); n.connect(gd); gd.connect(via || dry); n.connect(gw); gw.connect(wet);
      return n;
    }
    // sounds outside the plane: through the cabin's low-pass, then dry and a little reverb
    function outside(node, pan, toBed) {
      let n = node; if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; }
      n.connect(toBed ? bed : muffleF); return n;
    }
    // the steady beds (wind, flags, stream) step back while something worth hearing plays
    function duck(t, len, depth = 0.45) {
      bed.gain.setTargetAtTime(depth, t, 0.8); bed.gain.setTargetAtTime(1, t + len, 2.5);
    }

    function build() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!ctx) { if (!AC) return false; ctx = new AC(); }
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.4;
      master = gain(0); master.connect(comp); comp.connect(opts.destination || ctx.destination);
      const rev = ctx.createConvolver(); rev.buffer = impulse(6, 2.6);
      wet = gain(0.5); wet.connect(rev); rev.connect(master);
      dry = gain(1); dry.connect(master);
      echoIn = gain(1); const dl = ctx.createDelay(2), fb = gain(0.32), lp = filt('lowpass', 1500);   // the valley echo
      dl.delayTime.value = 0.72; echoIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet);
      brown = noiseBuf('brown'); white = noiseBuf('white');
      // the mountain echo: a long, dark return from the far side of the valley, for the flute and the herd boy
      mtnEcho = gain(1); { const dl = ctx.createDelay(3), fb = gain(0.4), lp = filt('lowpass', 1300), ed = gain(0.35);
        dl.delayTime.value = 1.15; mtnEcho.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); lp.connect(ed); ed.connect(dry); }
      for (const k of ['space', 'cabin', 'wind', 'flags', 'bells', 'stream', 'life', 'rush', 'scoreLow', 'scoreHigh']) L[k] = gain(0);

      // orbit: the earth's low rumble far below, and a thin high shimmer
      { const r = loopSrc(brown, 0.5), lp = filt('lowpass', 70); r.connect(lp); const g = gain(0.5); lp.connect(g); g.connect(L.space); out(L.space, 0.8, 0.6); }

      // the cabin: engine hum (two near-unison tones beating), duct rumble and air-conditioning hiss
      { const body = loopSrc(brown, 0.8), lp = filt('lowpass', 210, 0.9); body.connect(lp); const bg = gain(0.55); lp.connect(bg); bg.connect(L.cabin);
        for (const [f, a] of [[57.5, 0.05], [58.2, 0.05], [115.6, 0.02], [173, 0.006]]) { const o = ctx.createOscillator(); o.frequency.value = f; const g = gain(a); o.connect(g); g.connect(L.cabin); o.start(); }
        const hs = loopSrc(white), bp = filt('bandpass', 2600, 0.5), hg = gain(0.035); hs.connect(bp); bp.connect(hg); hg.connect(L.cabin);
        out(L.cabin, 0.9, 0.08); }

      // everything outside the plane goes through one low-pass, closed while the cabin is around you
      muffleF = filt('lowpass', 12000, 0.5); bed = gain(1); bed.connect(muffleF); const od = gain(0.9), ow = gain(0.3); muffleF.connect(od); od.connect(dry); muffleF.connect(ow); ow.connect(wet);

      // wind: a soft, breathy roar with a faint low moan, moved by slow gusts. No sharp whistle: the owner found it piercing.
      { gustG = gain(0.6); L.wind.connect(gustG); const soft = filt('lowpass', 950, 0.5); gustG.connect(soft);
        const s = loopSrc(brown); windF = filt('bandpass', 380, 0.5); s.connect(windF); const g1 = gain(0.9); windF.connect(g1); g1.connect(L.wind);
        const s2 = loopSrc(brown, 1.3); whistleF = filt('bandpass', 620, 2.2); s2.connect(whistleF); const g2 = gain(0.08); whistleF.connect(g2); g2.connect(L.wind);
        const sp = loopSrc(white, 0.9), bp = filt('bandpass', 3200, 0.6), g3 = gain(0.012); sp.connect(bp); bp.connect(g3); g3.connect(gustG);   // a whisper of spindrift
        outside(soft, 0, true); }

      // prayer flags: cloth snapping in the wind, two strings of flags either side
      { for (const [pan, rate] of [[-0.45, 9.5], [0.5, 12.5]]) {
          const s = loopSrc(white, rnd(0.8, 1.2)), bp = filt('bandpass', rnd(650, 1000), 0.8), am = gain(0.5);
          const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = rate; const depth = gain(0.45); lfo.connect(depth); depth.connect(am.gain); lfo.start();
          const lfo2 = ctx.createOscillator(); lfo2.frequency.value = rate * 0.37; const d2 = gain(0.2); lfo2.connect(d2); d2.connect(am.gain); lfo2.start();
          s.connect(bp); bp.connect(am); const g = gain(0.5); am.connect(g); g.connect(L.flags); flagLfo.push(lfo);
          if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.disconnect(); g.connect(p); p.connect(L.flags); }
        }
        flagG = gain(0.6); L.flags.connect(flagG); outside(flagG, 0, true); }

      // the stream: a wash of water and many small bubbles (scheduled in bubbles())
      { const s = loopSrc(white, 0.7), lp = filt('lowpass', 850, 0.4), hp = filt('highpass', 240, 0.5), g = gain(0.12);
        s.connect(lp); lp.connect(hp); hp.connect(g); g.connect(L.stream); outside(L.stream, 0.15, true); }

      chimeBus = gain(1); outside(chimeBus); const cw = gain(0.8); chimeBus.connect(cw); cw.connect(wet);
      outside(L.bells); const bw = gain(0.6); L.bells.connect(bw); bw.connect(wet);   // far away: extra reverb

      // rush of air in a fast dive
      { const s = loopSrc(white, 0.6), bp = filt('bandpass', 700, 0.4), g = gain(0.3); s.connect(bp); bp.connect(g); g.connect(L.rush); outside(L.rush); }

      // score: a low bank (the mood's own voice) and a shared high shimmer, through one breathing low-pass
      scoreF = filt('lowpass', 2400, 0.5); const sbus = gain(1); scoreF.connect(sbus); out(sbus, 0.35, 1);
      L.scoreLow.connect(scoreF); L.scoreHigh.connect(scoreF);
      { // high shimmer: A4 D5 E5 A5 sines, each with its own slow swell
        for (const f of [440, 587.33, 659.25, 880]) {
          const o = ctx.createOscillator(); o.frequency.value = f; o.detune.value = rnd(-4, 4);
          const g = gain(0.012), lfo = ctx.createOscillator(), d = gain(0.01); lfo.frequency.value = rnd(0.04, 0.11); lfo.connect(d); d.connect(g.gain);
          o.connect(g); g.connect(L.scoreHigh); o.start(); lfo.start();
        }
      }
      tanpuraG = gain(moodName === 'raga' ? 1 : 0); tanpuraG.connect(L.scoreLow);
      fluteBus = gain(1); fluteBus.connect(tanpuraG);
      epicBus = gain(0.9); out(epicBus, 0.4, 0.9);
      outside(L.life); { const lw = gain(0.7); L.life.connect(lw); lw.connect(wet); }   // far away: mostly reverb
      skyG = gain(moodName === 'sky' ? 1 : 0); skyG.connect(L.scoreLow);
      { // open sky: the landing swell's open fifths (D2 A2 D3 A3 E4), held, detuned, breathing
        const lp = filt('lowpass', 700, 0.6), form = filt('bandpass', 760, 2.2), fg = gain(0.4), pg = gain(0.022);
        for (const f of [73.42, 110, 146.83, 220, 329.63]) for (const det of [-7, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.connect(form); o.start(); }
        lp.connect(pg); form.connect(fg); fg.connect(pg); pg.connect(skyG);
        const lfo = ctx.createOscillator(), d = gain(350); lfo.frequency.value = 0.05; lfo.connect(d); d.connect(lp.frequency); lfo.start();
      }
      return true;
    }

    // ---- events ----
    function bell(f, t, v, pan, len, parts, dest) {
      const env = gain(1); let n = env; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; env.connect(p); n = p; } n.connect(dest);
      for (const [r, a] of parts) {
        const o = ctx.createOscillator(), g = gain(0); o.frequency.value = f * r;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len / Math.sqrt(r));
        o.connect(g); g.connect(env); o.start(t); o.stop(t + len + 0.1);
      }
    }
    const CHIME = [[1, 1], [2.01, 0.45], [2.76, 0.3], [5.4, 0.14], [8.93, 0.06]];
    const YAK = [[1, 1], [2.32, 0.55], [4.25, 0.25], [6.8, 0.1]];   // a hollow, dented iron bell
    const PENTA = [587.33, 659.25, 739.99, 880, 987.77, 1174.66];
    function chimes() {
      const lv = cur.flags * gust; if (lv < 0.05) return; let t = ctx.currentTime + 0.05;
      for (let i = 0, n = Math.round(rnd(2, 5)); i < n; i++) { bell(PENTA[Math.floor(Math.random() * PENTA.length)] * 1.5, t, 0.05 * lv, rnd(-0.7, 0.7), rnd(2.5, 4.5), CHIME, chimeBus); t += rnd(0.1, 0.5); }
    }
    function herd() {   // a few animals walking past: uneven clonks, each bell its own pitch
      const lv = cur.bells; if (lv < 0.05) return; let t = ctx.currentTime + 0.05; const pan = rnd(-0.8, 0.8), drift = rnd(-0.25, 0.25);
      const pitches = [rnd(470, 540), rnd(600, 700), rnd(380, 430)];
      for (let i = 0, n = Math.round(rnd(4, 9)); i < n; i++) {
        bell(pitches[Math.floor(Math.random() * pitches.length)], t, rnd(0.03, 0.06) * lv, Math.max(-1, Math.min(1, pan + drift * i / 6)), rnd(0.9, 1.6), YAK, L.bells);
        t += rnd(0.35, 1.1);
      }
    }
    function bubbles() {   // ~40 tiny rising chirps a second make running water
      const lv = cur.stream; if (lv < 0.03) return; const t0 = ctx.currentTime + 0.05;
      for (let i = 0; i < 10; i++) {
        const t = t0 + Math.random() * 0.25, f = rnd(480, 1500), d = rnd(0.025, 0.07);
        const o = ctx.createOscillator(), g = gain(0); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * rnd(1.4, 2.4), t + d);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(rnd(0.003, 0.009), t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        let n = g; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = rnd(-0.6, 0.6); g.connect(p); n = p; }
        o.connect(g); n.connect(L.stream); o.start(t); o.stop(t + d + 0.02);
      }
    }
    function gusts() {
      const t = ctx.currentTime; gust = rnd(0.4, 0.82);
      gustG.gain.setTargetAtTime(gust, t, rnd(2.5, 4.5)); flagG.gain.setTargetAtTime(0.25 + gust * 0.6, t, 1.5);
      windF.frequency.setTargetAtTime(rnd(260, 520), t, 3.5); whistleF.frequency.setTargetAtTime(rnd(520, 760), t, 4);
      for (const l of flagLfo) l.frequency.setTargetAtTime(rnd(7, 14) * (0.6 + gust * 0.5), t, 1.5);
      if (gust > 0.7 && Math.random() < 0.6) chimes();
    }
    // tanpura: Pa Sa Sa Sa (A2 D3 D3 D2), each pluck a buzzing string (jawari) that sweeps down as it rings
    let pluckI = 0;
    function pluck() {
      if (moodName !== 'raga' || cur.scoreLow < 0.03) return;
      const f = [110, 146.83, 146.83, 73.42][pluckI++ % 4], t = ctx.currentTime + 0.03, len = 5.5;
      const env = gain(0), lp = filt('lowpass', 1800, 0.4), jaw = filt('bandpass', f * 14, 7), jg = gain(0.5);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.03, t + 0.01); env.gain.exponentialRampToValueAtTime(0.0001, t + len);
      jaw.frequency.setValueAtTime(f * 16, t); jaw.frequency.exponentialRampToValueAtTime(f * 5, t + len * 0.8);
      for (const det of [-3, 3]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.connect(jaw); o.start(t); o.stop(t + len + 0.1); }
      lp.connect(env); jaw.connect(jg); jg.connect(env); env.connect(tanpuraG);
    }
    // the far bansuri in raga Bhupali (the same voice as the landing's flute), only low in the valleys
    const SA = 293.66, SW = { D_: .8333, S: 1, R: 1.125, G: 1.25, P: 1.5, D: 1.6667, 'S^': 2 };
    const PHRASES = [[['G', 1.2], ['R', .4], ['S', 1.6], ['D_', .7], ['S', 2.6]], [['S', .5], ['R', .5], ['G', 1.4], ['P', .6], ['G', .5], ['R', .5], ['G', 2.4]], [['P', .9], ['D', .5], ['S^', 1.8], ['D', .5], ['P', .6], ['G', 2.2]]];
    function flute() {
      if (moodName !== 'raga' || cur.scoreLow < 0.2) return;
      const ph = PHRASES[Math.floor(Math.random() * PHRASES.length)], beat = rnd(0.55, 0.68), t0 = ctx.currentTime + 0.1;
      const o = ctx.createOscillator(), vib = ctx.createOscillator(), vg = gain(0), env = gain(0), tone = filt('lowpass', 1900);
      o.type = 'triangle'; vib.frequency.value = 5.2; vib.connect(vg); vg.connect(o.frequency); o.connect(tone); tone.connect(env);
      const far = gain(0.65); env.connect(far); let fo = far;
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = rnd(0.35, 0.8) * (Math.random() < 0.5 ? -1 : 1); far.connect(p); fo = p; }
      fo.connect(fluteBus); fo.connect(mtnEcho);
      env.gain.setValueAtTime(0, t0); let t = t0;
      ph.forEach(([k, d], i) => { const f = SA * SW[k]; if (i === 0) o.frequency.setValueAtTime(f, t); else o.frequency.setTargetAtTime(f, t, 0.05);
        vg.gain.setValueAtTime(0, t); if (d > 0.9) vg.gain.linearRampToValueAtTime(f * 0.007, t + d * beat); env.gain.setTargetAtTime(0.07, t + 0.02, 0.1); t += d * beat; });
      env.gain.setTargetAtTime(0, t - 0.15, 0.25); for (const x of [o, vib]) { x.start(t0); x.stop(t + 1.5); } duck(t0, t - t0, 0.6);
    }
    // the landing's horn call, rare, over the open-sky pads
    function horn() {
      if (moodName !== 'sky' || cur.scoreLow < 0.4) return;
      const t = ctx.currentTime + 0.1, line = [[146.83, 0, 1.4], [220, 1.5, 1.4], [293.66, 3, 2.4], [261.63, 5.4, 0.9], [293.66, 6.3, 2.8]];
      const o = ctx.createOscillator(), f = filt('lowpass', 650, 1.2), g = gain(0); o.type = 'sawtooth'; o.connect(f); f.connect(g); g.connect(skyG);
      for (const [fr, s, d] of line) { o.frequency.setTargetAtTime(fr, t + s, 0.06); g.gain.setTargetAtTime(0.5, t + s, 0.25); g.gain.setTargetAtTime(0.14, t + s + d * 0.8, 0.3); }
      g.gain.setTargetAtTime(0, t + 9.3, 0.8); o.start(t); o.stop(t + 13);
    }
    // ---- the epic theme: an original horn tune over strings and a soft timpani, for the big moment of the descent.
    // The tune keeps to D E F# A B, the notes of raga Bhupali, so it sits on the tanpura's drone.
    const EPIC = [[220, 1], [293.66, 1.5], [329.63, .5], [369.99, 2], [440, 1], [369.99, 1], [329.63, 1.5], [293.66, .5], [329.63, 3],
      [369.99, 1], [440, 1.5], [493.88, .5], [587.33, 2], [493.88, 1], [440, 1], [369.99, 1.5], [329.63, .5], [293.66, 4]];
    const EPIC_CHORDS = [[73.42, 146.83, 220, 293.66, 369.99], [73.42, 146.83, 246.94, 293.66, 392], [73.42, 146.83, 220, 329.63, 440], [73.42, 146.83, 220, 293.66, 369.99]];
    let epicUntil = 0;
    function boom(t, v) {   // a soft timpani: a falling sine and a short roll of low noise before it
      const o = ctx.createOscillator(), g = gain(0); o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(41, t + 2.5);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5); o.connect(g); g.connect(epicBus); o.start(t); o.stop(t + 3.6);
      const n = loopSrc(brown, 0.6), lp = filt('lowpass', 140), ng = gain(0); n.connect(lp); lp.connect(ng); ng.connect(epicBus);
      ng.gain.setValueAtTime(0, Math.max(ctx.currentTime, t - 1.8)); ng.gain.linearRampToValueAtTime(v * 1.6, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.2); n.stop(t + 1.3);
    }
    function epic(force) {
      if (!ctx || moodName === 'none' || ctx.currentTime < epicUntil) return;
      if (!force && (state.altitude > 14000 || cur.cabin > 0.5)) return;
      const beat = 0.8, t0 = ctx.currentTime + 1.9, total = EPIC.reduce((a, n) => a + n[1], 0) * beat, cl = total / EPIC_CHORDS.length;
      epicUntil = t0 + total + 6;
      // strings: each chord swells in slowly and hands over to the next
      EPIC_CHORDS.forEach((ch, i) => {
        const ts = t0 + i * cl, lp = filt('lowpass', 1200, 0.5), env = gain(0); lp.connect(env); env.connect(epicBus);
        env.gain.setValueAtTime(0, ts - 1); env.gain.linearRampToValueAtTime(0.012, ts + 2.2); env.gain.setValueAtTime(0.012, ts + cl - 0.5); env.gain.linearRampToValueAtTime(0, ts + cl + (i === EPIC_CHORDS.length - 1 ? 5 : 2));
        for (const f of ch) for (const det of [-8, 7]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(ts - 1); o.stop(ts + cl + 5.5); }
      });
      // horns: the tune, doubled an octave down, slurred, with a slow vibrato on long notes
      const hl = filt('lowpass', 1000, 1), henv = gain(0); hl.connect(henv); henv.connect(epicBus);
      const h1 = ctx.createOscillator(), h2 = ctx.createOscillator(), h2g = gain(0.5), vib = ctx.createOscillator(), vg = gain(0);
      h1.type = h2.type = 'sawtooth'; vib.frequency.value = 4.8; vib.connect(vg); vg.connect(h1.frequency); h1.connect(hl); h2.connect(h2g); h2g.connect(hl);
      let t = t0 + cl * 0.5; henv.gain.setValueAtTime(0, t);
      EPIC.forEach(([f, d], i) => {
        if (i === 0) { h1.frequency.setValueAtTime(f, t); h2.frequency.setValueAtTime(f / 2, t); }
        else { h1.frequency.setTargetAtTime(f, t, 0.05); h2.frequency.setTargetAtTime(f / 2, t, 0.05); }
        henv.gain.setTargetAtTime(0.04, t, 0.12); henv.gain.setTargetAtTime(0.027, t + d * beat * 0.6, 0.3);
        vg.gain.setValueAtTime(0, t); if (d >= 1.5) vg.gain.linearRampToValueAtTime(f * 0.006, t + d * beat);
        t += d * beat;
      });
      henv.gain.setTargetAtTime(0, t, 1.2); for (const x of [h1, h2, vib]) { x.start(t0); x.stop(t + 6); }
      boom(t0, 0.09); boom(t0 + cl * 2, 0.07); duck(t0 - 1, total + 2, 0.35);
    }

    // ---- valley life: small sounds from far away. Voices are a buzzing source through three vowel formants.
    const VOW = { a: [800, 1150, 2900], o: [450, 800, 2830], u: [325, 700, 2530], e: [400, 1700, 2600], i: [300, 2200, 3000] };
    function voiceRig(t, end, dist, pan, echo) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; const env = gain(0), lp = filt('lowpass', dist, 0.5), fs = [];
      [1, 0.45, 0.2].forEach((a, i) => { const f = filt('bandpass', 500, 7 + i * 3), g = gain(a); o.connect(f); f.connect(g); g.connect(env); fs.push(f); });
      const boost = gain(3.2); env.connect(lp); lp.connect(boost); let n = boost; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; boost.connect(p); n = p; }
      n.connect(L.life); if (echo) n.connect(echo); o.start(t); o.stop(end);
      const vowel = (v, at, tc = 0.04) => VOW[v].forEach((f, i) => fs[i].frequency.setTargetAtTime(f, at, tc));
      return { o, env, vowel };
    }
    function herdBoy() {   // a boy calling his herd across the valley: "o-hooo-u ... hey-yaa"
      if (cur.life < 0.2) return; const t0 = ctx.currentTime + 0.1, f = rnd(300, 360), pan = rnd(-0.85, 0.85);
      const v = voiceRig(t0, t0 + 6, 2000, pan, mtnEcho), vib = ctx.createOscillator(), vg = gain(0); vib.frequency.value = 5.6; vib.connect(vg); vg.connect(v.o.frequency); vib.start(t0); vib.stop(t0 + 6);
      const call = [['o', 1, .32, .03], ['o', 1.335, 1.15, .045], ['u', .89, .5, .03], [null, 0, .45, 0], ['e', 1.2, .28, .035], ['a', 1.5, .9, .045], ['a', 1.12, .35, .025]];
      let t = t0; v.env.gain.setValueAtTime(0, t);
      for (const [vw, r, d, a] of call) {
        if (!vw) { v.env.gain.setTargetAtTime(0, t, 0.05); t += d; continue; }
        v.vowel(vw, t); v.o.frequency.setTargetAtTime(f * r, t, 0.07); v.env.gain.setTargetAtTime(a * cur.life, t, 0.04);
        vg.gain.setValueAtTime(0, t); if (d > 0.6) vg.gain.linearRampToValueAtTime(f * r * 0.02, t + d);
        t += d; v.env.gain.setTargetAtTime(a * 0.35 * cur.life, t - 0.06, 0.03);
      }
      v.env.gain.setTargetAtTime(0, t, 0.12); duck(t0, t - t0 + 2, 0.5);
    }
    function laugh(t0, pan) {   // a few falling "ha"s
      const f = rnd(210, 300), n = Math.round(rnd(4, 7)), v = voiceRig(t0, t0 + n * 0.19 + 0.4, 1400, pan);
      v.vowel(Math.random() < 0.5 ? 'a' : 'e', t0, 0.01); v.env.gain.setValueAtTime(0, t0);
      for (let i = 0, t = t0; i < n; i++, t += rnd(0.15, 0.2)) {
        v.o.frequency.setValueAtTime(f * (1.1 - i * 0.05), t);
        v.env.gain.setTargetAtTime(0.03 * cur.life, t, 0.015); v.env.gain.setTargetAtTime(0, t + 0.08, 0.03);
      }
    }
    function chatter() {   // two or three people talking softly a long way off, sometimes a laugh
      if (cur.life < 0.2) return; const t0 = ctx.currentTime + 0.1, pan = rnd(-0.7, 0.7), len = rnd(3.5, 6.5);
      for (let k = 0, m = Math.round(rnd(2, 3)); k < m; k++) {
        const start = t0 + rnd(0, 1.2), v = voiceRig(start, start + len + 0.5, 850, pan + rnd(-0.12, 0.12)); let f = rnd(115, 230), t = start;
        v.env.gain.setValueAtTime(0, t);
        while (t < start + len) {
          if (Math.random() < 0.15) { v.env.gain.setTargetAtTime(0, t, 0.05); t += rnd(0.3, 0.8); continue; }   // a pause
          const d = rnd(0.11, 0.24); f *= rnd(0.92, 1.08); v.o.frequency.setTargetAtTime(f, t, 0.03);
          v.vowel('aoeiu'[Math.floor(Math.random() * 5)], t, 0.03);
          v.env.gain.setTargetAtTime(rnd(0.012, 0.022) * cur.life, t, 0.025); v.env.gain.setTargetAtTime(0.002, t + d * 0.7, 0.03);
          t += d;
        }
        v.env.gain.setTargetAtTime(0, t, 0.1);
      }
      duck(t0, len + 1, 0.55);
      if (Math.random() < 0.55) laugh(t0 + len * rnd(0.5, 0.95), pan + rnd(-0.1, 0.1));
    }
    function drops() {   // water dripping off rock: small plinks, a few at a time, into the valley echo
      const lv = Math.max(cur.life, cur.stream * 0.7); if (lv < 0.1) return;
      let t = ctx.currentTime + 0.05;
      for (let i = 0, n = Math.round(rnd(1, 3)); i < n; i++) {
        const f = rnd(900, 2300), o = ctx.createOscillator(), g = gain(0);
        o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * rnd(1.4, 1.9), t + 0.04);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03 * lv, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        let nn = g; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = rnd(-0.8, 0.8); g.connect(p); nn = p; }
        o.connect(g); nn.connect(L.life); nn.connect(echoIn); o.start(t); o.stop(t + 0.25); t += rnd(0.25, 0.9);
      }
    }

    function loop(fn, a, b, first) { const go = () => { if (!on) return; fn(); timers.push(setTimeout(go, rnd(a, b) * 1000)); }; timers.push(setTimeout(go, (first ?? rnd(a, b)) * 1000)); }

    // ---- the mix ----
    function apply(now) {
      if (!ctx) return; cur = mix(state, moodName, cabinOn);
      const t = ctx.currentTime, k = 0.5;
      const lv = { space: 0.5, cabin: 0.75, wind: 0.5, flags: 0.3, bells: 1, stream: 0.28, life: 1.3, rush: 0.4, scoreLow: 1, scoreHigh: 1 };
      for (const key in lv) L[key].gain.setTargetAtTime(cur[key] * lv[key], t, k);
      muffleF.frequency.setTargetAtTime(12000 * Math.pow(500 / 12000, cur.muffle), t, k);
      scoreF.frequency.setTargetAtTime(900 + 3600 * smooth(3000, 12000, state.altitude), t, 1.2);
      lastApply = now; dirty = false;
    }
    function tick() { const now = performance.now(); if (dirty) apply(now); }

    const api = {
      start() {
        if (!master && !build()) return false;
        if (ctx.state === 'suspended' && ctx.resume && !(window.OfflineAudioContext && ctx instanceof OfflineAudioContext)) ctx.resume();
        on = true; apply(performance.now());
        const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(opts.volume ?? 0.85, t, 1);
        clearInterval(tickId); tickId = setInterval(tick, 80);
        for (const x of timers) clearTimeout(x); timers = [];
        loop(gusts, 3.5, 7, 0.1); loop(chimes, 7, 14, 3); loop(herd, 12, 26, 2); loop(() => bubbles(), 0.22, 0.26, 0.05);
        loop(pluck, 1.05, 1.15, 0.3); loop(flute, 12, 22, 4); loop(horn, 35, 60, 8);
        loop(herdBoy, 22, 45, 6); loop(chatter, 18, 36, 10); loop(drops, 1.2, 4, 1); loop(() => epic(false), 80, 140, 25);
        return true;
      },
      stop() {
        on = false; clearInterval(tickId); for (const x of timers) clearTimeout(x); timers = [];
        if (master) { const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0, t, 0.4); }
      },
      // call as often as you like (every frame is fine): changes are gathered and applied ~12 times a second
      set(s) {
        for (const k of ['altitude', 'ground', 'exposure', 'speed']) if (s && typeof s[k] === 'number' && isFinite(s[k])) state[k] = s[k];
        dirty = true; if (on && performance.now() - lastApply > 80) apply(performance.now());
      },
      mood(m) { if (m == null) return moodName; moodName = ['raga', 'sky', 'none'].includes(m) ? m : 'raga';
        if (ctx && tanpuraG) { const t = ctx.currentTime; tanpuraG.gain.setTargetAtTime(moodName === 'raga' ? 1 : 0, t, 1.2); skyG.gain.setTargetAtTime(moodName === 'sky' ? 1 : 0, t, 1.2); }
        dirty = true; return moodName; },
      // moments an engine can trigger: 'epic' (the horn theme, e.g. as the dive begins), 'call' (the herd boy), 'chatter'
      cue(name) { if (!on || !ctx) return; if (dirty) apply(performance.now()); ({ epic: () => epic(true), call: herdBoy, chatter, flute: () => flute() })[name]?.(); },
      cabin(v) { if (v == null) return cabinOn; cabinOn = !!v; dirty = true; return cabinOn; },
      volume(v) { opts.volume = v; if (master && on) master.gain.setTargetAtTime(v, ctx.currentTime, 0.3); },
      levels() { return mix(state, moodName, cabinOn); },
      get state() { return { ...state }; },
      get on() { return on; },
      get ctx() { return ctx; },
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!ctx || !on || !ctx.suspend) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });
    return api;
  }
  return { create, mix };
})();
