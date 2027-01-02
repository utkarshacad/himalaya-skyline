// Panorama test for a real phone, only with ?panotest (loaded at the top of src/early.js). One tap, then hands off: it taps
// Kala Patthar on the map, reads its card for two seconds, taps Dive in, turns, flicks, zooms and flies up, first with one panorama engine and then
// with the other (?pano=1 is the old one: the page loads again for each), and ends with a report to share. A first round that is not
// counted fills the terrain cache, and the order new, old, old, new is fair to both. Like perf.js it watches from outside:
// it wraps functions, and nothing in src/ knows about it.
// With ?panotest&ground=fine it compares the height tiles with the truer heights (src/ground.js) instead, in the same engine.
(() => {
  'use strict';
  const KEY = 'hs-panotest', PLACE = 'kalapatthar';
  const now = () => performance.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), r0 = Math.round;
  const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { return null; } };
  const GROUND = /[?&]ground=fine\b/.test(location.search) || !!(load() || {}).ground;
  const ROUNDS = GROUND ? ['warm old', 'warm', 'new', 'old', 'old', 'new'] : ['warm', 'new', 'old', 'old', 'new'];   // heights: each kind has its own files to fetch first
  const save = (s) => { try { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY); } catch (e) { /* no storage: the report then covers one round */ } };
  const med = (a) => { const s = a.filter((x) => x != null && x === x).sort((x, y) => x - y); const n = s.length; return n ? +((s[n >> 1] + s[(n - 1) >> 1]) / 2).toFixed(1) : null; };
  const addr = (kind) => { const u = new URL(location.href); u.search = '?panotest&nointro' + (/old/.test(kind) ? (GROUND ? '&ground=tiles' : '&pano=1') : GROUND ? '&ground=fine' : ''); u.hash = ''; return u.href; };

  // ---------------- the sheet ----------------
  let box = null;
  function sheet(html) {
    if (!box) {
      const css = document.createElement('style');
      css.textContent = `#pt{position:fixed;z-index:99999;left:0;right:0;bottom:0;max-height:88vh;overflow:auto;background:#f6f3ec;color:#2b2a28;font:400 16px/1.45 system-ui,-apple-system,sans-serif;
        padding:18px 18px calc(18px + env(safe-area-inset-bottom,0px));border-radius:16px 16px 0 0;box-shadow:0 -6px 30px rgba(0,0,0,.25)}
        #pt h3{margin:0 0 6px;font:600 19px/1.3 system-ui,sans-serif}#pt p{margin:0 0 12px}#pt button{font:600 16px/1 system-ui,sans-serif;padding:14px 18px;border-radius:12px;border:1px solid rgba(43,42,40,.2);background:#fffdf8;color:inherit;margin:0 8px 8px 0}
        #pt button.go{background:#b8734a;border-color:#b8734a;color:#fff}#pt table{width:100%;border-collapse:collapse;font-size:14px;margin:0 0 12px}#pt td,#pt th{text-align:right;padding:5px 0 5px 8px;border-top:1px solid rgba(43,42,40,.14)}
        #pt td:first-child,#pt th:first-child{text-align:left;padding-left:0}#pt textarea{width:100%;height:120px;font:12px/1.4 ui-monospace,monospace;box-sizing:border-box;margin:0 0 12px}
        #pt.small{left:auto;right:10px;bottom:auto;top:calc(env(safe-area-inset-top,0px) + 64px);padding:7px 12px;border-radius:12px;font-size:13px;pointer-events:none;opacity:.9}`;
      document.head.appendChild(css); box = document.createElement('div'); box.id = 'pt'; document.body.appendChild(box);
    }
    box.className = ''; box.innerHTML = html; return box;
  }
  const badge = (t) => { sheet(''); box.className = 'small'; box.textContent = t; };

  // ---------------- one round ----------------
  function watchFrames() {
    let last = 0, on = true, rows = [];
    const f = (t) => { if (!on) return; if (last) rows.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
    return { cut() { const a = rows; rows = []; let at = 0; const when = a.map((x) => [at += x, x]).filter(([, x]) => x > 25).slice(0, 12).map(([t, x]) => `${r0(t)}:${r0(x)}`), s = a.slice().sort((x, y) => x - y), n = s.length;
      return n ? { frames: n, median: +s[n >> 1].toFixed(1), p95: +s[Math.floor(n * 0.95)].toFixed(1), worst: r0(s[n - 1]), late: s.filter((x) => x > 25).length, over50: s.filter((x) => x > 50).length, when } : null; }, end() { on = false; } };
  }
  // moves the camera frame by frame for ms, as fingers would: step(share of the time gone, seconds since the last frame)
  const move = (ms, step) => new Promise((res) => { let t0 = 0, last = 0; const f = (t) => { if (!t0) t0 = last = t; const k = Math.min(1, (t - t0) / ms); step(k, Math.min(0.05, (t - last) / 1000)); last = t; viewMoved(); if (k < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  const until = async (ok, ms, why) => { const t = now(); while (!ok()) { if (now() - t > ms) throw new Error(why); await sleep(50); } };
  const quiet = async (ms = 5000) => { const t = now(); await sleep(350); while (now() - t < ms && !(GLPano.still && !needDraw)) await sleep(30); };

  async function round(kind) {
    const def = VIEWPOINTS.find((v) => v.id === PLACE), R = { kind, step: {} }, S = R.step; let t0 = 0;
    const mark = (k) => { if (!(k in S)) S[k] = r0(now() - t0); };
    const start = startWorkers, build = buildMesh, put = GLPano.setMesh, commit = commitViewpoint, into = Dive.into; let dive = null; R.upload = 0;
    startWorkers = async (...a) => { mark('terrain here'); const x = await start(...a); mark('workers have it'); return x; };
    buildMesh = async (...a) => { mark('ground started'); const x = await build(...a); mark('ground built'); return x; };
    // the new engine hands the ground over in parts, as they are built: all of it counts
    for (const n of ['putPart', 'setMesh']) { const f = n === 'setMesh' ? put : GLPano[n]; if (f) GLPano[n] = (...a) => { const t = now(); f.apply(GLPano, a); R.upload += now() - t; if (n === 'setMesh') mark('ground on the chip'); }; }
    Dive.into = (...a) => { mark('dive in tapped'); return (dive = into.apply(Dive, a)); };
    commitViewpoint = (...a) => { mark('place set'); return commit(...a); };
    const W = watchFrames(); let watching = true;
    const look = () => { if (!watching) return; if (GLPano.ready) { mark('first picture'); return; } requestAnimationFrame(look); };
    const button = document.getElementById('lp-dive-btn');
    t0 = now(); look(); vpMarkerEls[def.id].click();
    await until(() => button.offsetWidth > 0, 8000, 'the card did not open'); await sleep(2000);
    R.card = W.cut(); button.click(); if (!dive) throw new Error('the dive did not start');
    await dive; mark('landed'); watching = false; R.upload = r0(R.upload); R.held = (Dive.stats.last || {}).holdReason || ''; R.dive = W.cut();
    await sleep(1500); R.landing = W.cut();
    if (!CUR || !GLPano.ok || !GLPano.ready) throw new Error('the panorama did not open');
    if (/^warm/.test(kind)) { W.end(); return R; }
    await quiet(); W.cut();
    await move(2500, (k, dt) => PanoCam.look(view.heading + 0.25 * dt, view.pitch)); R.slow = W.cut(); R.size = GLPano.canvas.width + ' x ' + GLPano.canvas.height;
    await sleep(700); R.stop = W.cut(); await quiet(); W.cut();
    await move(2000, (k, dt) => PanoCam.look(view.heading + 2.4 * Math.sin(k * Math.PI) * dt, view.pitch)); R.fast = W.cut();
    await quiet(); W.cut(); const h0 = view.hfov;
    await move(4000, (k) => PanoCam.lens(h0 * Math.pow(0.25, 0.5 - 0.5 * Math.cos(k * Math.PI * 4)))); R.zoom = W.cut();
    await quiet(); await sleep(1500); W.cut();
    setEyeOffset(1600); await sleep(1800); setEyeOffset(0); await sleep(1500); R.fly = W.cut(); W.end();
    return R;
  }

  // ---------------- the report ----------------
  const FRAMES = [['card', 'Card open'], ['dive', 'Dive'], ['landing', 'First 1.5 s after landing'], ['slow', 'Slow turn'], ['stop', 'Stopping'], ['fast', 'Fast flick'], ['zoom', 'Zoom'], ['fly', 'Fly up and down']];
  const STEPS = ['dive in tapped', 'terrain here', 'workers have it', 'ground started', 'ground built', 'ground on the chip', 'place set', 'first picture', 'landed'];
  function phone() {
    let gpu = ''; try { const g = GLPano.gl, x = g.getExtension('WEBGL_debug_renderer_info'); gpu = g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER); } catch (e) { gpu = 'n/a'; }
    return `${navigator.userAgent}\nScreen ${screen.width} x ${screen.height} at ${devicePixelRatio}, ${navigator.hardwareConcurrency || '?'} cores, ${gpu}`;
  }
  function numbers(s) {
    const of = (kind, f) => med(s.res.filter((r) => r.kind === kind && !r.failed && !r.hidden).map(f)), rows = [];
    const row = (name, f, unit) => rows.push([name, of('old', f), of('new', f), unit]);
    row('Place tapped to picture ready', (r) => r.step['first picture'], 'ms'); row('Dive in tapped to landed', (r) => r.step.landed - r.step['dive in tapped'], 'ms');
    for (const [k, name] of FRAMES) { row(name + ': late frames', (r) => r[k] && +(100 * r[k].late / r[k].frames).toFixed(1), '%'); row(name + ': longest', (r) => r[k] && r[k].worst, 'ms'); }
    return rows;
  }
  function text(s) {
    const L = [`Himalaya Skyline panorama test${GROUND ? ', the height tiles (old) against the truer heights (new)' : ''}, ` + new Date(s.t).toISOString().slice(0, 16).replace('T', ' ') + ' UTC', phone(), '', 'old | new'];
    for (const [n, a, b, u] of numbers(s)) L.push(`${n}: ${a == null ? '-' : a} | ${b == null ? '-' : b} ${u}`);
    L.push('', 'Every round:');
    s.res.forEach((r, i) => { L.push(`${i} ${r.kind}${r.failed ? ' FAILED: ' + r.failed : ''}${r.hidden ? ' (page was hidden, not counted)' : ''}`); if (r.failed) return;
      L.push('  steps ms: ' + STEPS.filter((k) => k in r.step).map((k) => `${k} ${r.step[k]}`).join(', ') + `; upload ${r.upload}; waited for: ${r.held || 'nothing'}${r.size ? '; picture ' + r.size : ''}`);
      for (const [k] of FRAMES) if (r[k]) L.push(`  ${k}: ${r[k].frames} frames, median ${r[k].median}, p95 ${r[k].p95}, worst ${r[k].worst}, over 25: ${r[k].late}, over 50: ${r[k].over50}${(r[k].when || []).length ? '; late at ' + r[k].when.join(' ') : ''}`); });
    return L.join('\n');
  }
  function report(s) {
    const T = text(s), cell = (x, u) => (x == null ? '-' : u === 'ms' && x >= 1000 ? (x / 1000).toFixed(1) + ' s' : x + ' ' + u);
    sheet(`<h3>Test done, thank you</h3><p>Tap <b>Share report</b> and send it to the chat.</p><button class="go" data-b="share">Share report</button><button data-b="copy">Copy</button><button data-b="again">Run again</button>
      <table><tr><th></th><th>old</th><th>new</th></tr>${numbers(s).map(([n, a, b, u]) => `<tr><td>${n}</td><td>${cell(a, u)}</td><td>${cell(b, u)}</td></tr>`).join('')}</table><textarea readonly></textarea>`);
    const area = box.querySelector('textarea'); area.value = T;
    const copy = async (e) => { try { await navigator.clipboard.writeText(T); e.target.textContent = 'Copied'; } catch (err) { area.focus(); area.select(); } };
    box.onclick = async (e) => { const b = e.target.dataset && e.target.dataset.b;
      if (b === 'copy') copy(e); else if (b === 'again') { save(null); location.href = addr('new'); }
      else if (b === 'share') { if (!navigator.share) return copy(e); try { await navigator.share({ title: 'Panorama test', text: T }); } catch (err) { if (err.name !== 'AbortError') copy(e); } } };
    window.PanoTest.text = T;
  }

  // ---------------- from page load to page load ----------------
  async function go(s) {
    const i = s.res.length, kind = ROUNDS[i]; if (!kind) return report(s);
    if (s.at === i) { s.res.push({ kind, step: {}, failed: 'the page closed or reloaded itself during this round' }); save(s); return next(s); }   // a phone short of memory does that: worth knowing
    s.at = i; save(s); badge(`Test ${i + 1} of ${ROUNDS.length}, hands off`);
    let hid = document.hidden; const seen = () => { hid = hid || document.hidden; }; document.addEventListener('visibilitychange', seen);
    let R; try { await sleep(4000); await until(() => map && map.areTilesLoaded && map.areTilesLoaded(), 40000, 'the map did not load'); R = await Promise.race([round(kind), sleep(90000).then(() => { throw new Error('took longer than 90 s'); })]); } catch (e) { R = { kind, step: {}, failed: String(e && e.message || e).slice(0, 160) }; }
    if (hid) R.hidden = true;
    s.res.push(R); save(s); next(s);
  }
  function next(s) { const k = ROUNDS[s.res.length]; if (k) location.replace(addr(k)); else report(s); }
  function boot() {
    const s = load(); if (s && s.res) return void go(s);
    sheet(`<h3>Panorama test</h3><p>It opens Kala Patthar ${ROUNDS.length} times and moves by itself, ${GROUND ? 'with the height tiles and with the truer heights' : 'in the engine everyone has now and in the old one'}. That takes about ${GROUND ? 'four' : 'three'} minutes.</p>
      <p>Turn low power mode off, keep this page open and <b>don't touch the screen</b> until the report shows.</p><button class="go" data-b="start">Start the test</button>`);
    box.onclick = (e) => { if (e.target.dataset.b === 'start') { box.onclick = null; const n = { t: Date.now(), res: [], at: -1, ground: GROUND }; save(n); if (!load()) { sheet('<h3>This page cannot keep notes</h3><p>Private browsing or blocked storage stops the test. Please open the link in a normal tab.</p>'); return; } if (!GROUND && !/[?&]pano=/.test(location.search) && /nointro/.test(location.search)) go(n); else location.replace(addr(ROUNDS[0])); } };
  }
  window.PanoTest = { numbers, text: '', ROUNDS };
  if (document.readyState === 'complete') boot(); else addEventListener('load', boot);
})();
