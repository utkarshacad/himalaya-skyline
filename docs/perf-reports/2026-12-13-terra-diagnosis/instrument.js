// Probe injected before the page scripts (diagnosis 2026-12-13). Times Terra methods, WebGL uploads, decodes; counts atlas resets and uploads per perf-kit step.
// injected before page scripts: times Terra methods, GL uploads, decode, readbacks
(() => {
  const P = window.__P = { calls: {}, slow: [], marks: {}, t0: performance.now() };
  const rec = (name, ms, extra) => { const c = P.calls[name] || (P.calls[name] = { n: 0, total: 0, max: 0 }); c.n++; c.total += ms; if (ms > c.max) c.max = ms;
    if (ms > 12) P.slow.push({ name, ms: +ms.toFixed(1), at: +(performance.now()).toFixed(0), extra: extra || '' }); };
  P.rec = rec; P.mark = (k) => { if (!(k in P.marks)) P.marks[k] = +performance.now().toFixed(0); };
  const wrapFn = (obj, name, label, extraFn) => { const o = obj[name]; if (typeof o !== 'function' || o.__w) return;
    const f = function () { const t = performance.now(); const r = o.apply(this, arguments); rec(label, performance.now() - t, extraFn ? extraFn.call(this, arguments) : ''); return r; }; f.__w = 1; obj[name] = f; };
  const G = WebGL2RenderingContext.prototype;
  const dims = (a) => { const s = a[a.length - 1]; return s && s.width ? s.width + 'x' + s.height + (s.constructor ? ' ' + s.constructor.name : '') : (a.length >= 9 ? a[3] + 'x' + a[4] + ' ' + (a[8] === null ? 'null' : 'buf') : ''); };
  ['texImage2D', 'texSubImage2D'].forEach(n => wrapFn(G, n, 'gl.' + n, function (a) { return dims(a); }));
  ['compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'bufferData', 'drawElements', 'drawArrays', 'readPixels', 'finish'].forEach(n => wrapFn(G, n, 'gl.' + n));
  wrapFn(CanvasRenderingContext2D.prototype, 'getImageData', 'ctx2d.getImageData', function (a) { return a[2] + 'x' + a[3]; });
  wrapFn(CanvasRenderingContext2D.prototype, 'drawImage', 'ctx2d.drawImage', function (a) { const s = a[0]; return s && s.width ? s.width + 'x' + s.height : ''; });
  const cib = window.createImageBitmap; window.createImageBitmap = function (src) { const t = performance.now(); const p = cib.apply(this, arguments);
    const sz = src && src.size ? src.size : (src && src.width ? src.width + 'x' + src.height : ''); p.then((b) => { const ms = performance.now() - t; const c = P.calls['createImageBitmap(async wall)'] || (P.calls['createImageBitmap(async wall)'] = { n: 0, total: 0, max: 0 }); c.n++; c.total += ms; c.max = Math.max(c.max, ms); if (b.width > 1000) P.marks['bigBitmap ' + b.width + 'x' + b.height + ' decoded'] = +performance.now().toFixed(0); }).catch(() => {}); return p; };
  const of = window.fetch; window.fetch = function (u) { const s = String(u && u.url || u); if (/overview-z7\.png/.test(s)) P.mark('mosaic fetch start'); const p = of.apply(this, arguments);
    if (/overview-z7\.png/.test(s)) p.then(r => r.clone().blob()).then(() => P.mark('mosaic bytes in')).catch(() => {}); return p; };
  let T; Object.defineProperty(window, 'Terra', { configurable: true, get() { return T; }, set(v) { T = v; P.mark('Terra class defined');
    const pr = v.prototype;
    ['_frame', '_draw', '_drawOverlay', '_updateDetailAtlas', '_settleCam', '_place', '_uploadMosaic', '_initGL', '_buildRamp', '_resize', '_matrices', '_eyeInfo', 'setPaintProperty', 'setSky', '_fitLimits', 'project', '_detailTiles'].forEach(n => wrapFn(pr, n, 'Terra.' + n));
    const of2 = pr._frame; pr._frame = function (now) { if (this.ready) P.mark('first frame with ready=true (ground drawn)'); if (this.heights) P.mark('CPU heights ready'); return of2.apply(this, arguments); };
  } });
  document.addEventListener('DOMContentLoaded', () => P.mark('DOMContentLoaded'));
  window.addEventListener('load', () => P.mark('window load'));
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { (P.long || (P.long = [])).push({ at: Math.round(e.startTime), ms: Math.round(e.duration) }); } }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
})();
(() => { const P = window.__P; P.seg = 'boot'; P.bySeg = {};
  const bump = (k, v = 1) => { const s = P.bySeg[P.seg] || (P.bySeg[P.seg] = {}); s[k] = (s[k] || 0) + v; };
  P.bump = bump; P.uploaded = new Set();
  const G = WebGL2RenderingContext.prototype, ti = G.texImage2D, ts = G.texSubImage2D;
  G.texImage2D = function () { if (arguments.length >= 9 && arguments[8] === null && arguments[3] >= 1000) bump('atlasReset(texImage2D null ' + arguments[3] + ')'); return ti.apply(this, arguments); };
  G.texSubImage2D = function () { bump('tileUpload'); return ts.apply(this, arguments); };
  const watch = () => { const st = document.querySelector('#hsperf .status'); if (!st) return setTimeout(watch, 300);
    new MutationObserver(() => { const t = st.textContent.replace('…', '').trim(); if (t) P.seg = t; }).observe(st, { childList: true, characterData: true, subtree: true }); };
  document.addEventListener('DOMContentLoaded', watch);
  const tick = () => { const m = window.__terra; if (m && m.tiles && !m.tiles.__w) { m.tiles.__w = 1; const orq = m.tiles.request.bind(m.tiles);
      m.tiles.request = (z, x, y) => { const k = z + '/' + x + '/' + y; if (!m.tiles.mem.has(k) && !m.tiles.inflight.has(k)) bump('tileRequest(new, z' + z + ')'); return orq(z, x, y); }; }
    setTimeout(tick, 200); }; tick();
})();
