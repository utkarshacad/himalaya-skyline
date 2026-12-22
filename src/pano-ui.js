// State this file owns. Other files may read it, and change it only through the functions here.
let miniOn = false, scopeOn = false, tuneOn = false;      // mini map, telescope and settings showing
let flyIdx = 0, flying = null;                            // fly-up: the height step (FLY), and the climb being played
let intro = null;                                         // the reveal between map and panorama, either way: { stage: 'wait' | 'sweep', ... }
function resetPanoUi() { flyIdx = 0; flying = null; selPeak = null; infoPeak = null; }   // a new viewpoint starts clean
function cancelMoves() { flying = null; intro = null; }                                  // leaving: drop a climb or reveal in progress
function beginReveal(o) { intro = o; }
function sweepReveal(dur, t0 = performance.now()) { intro.stage = 'sweep'; intro.t0 = t0; intro.dur = dur; }
function endReveal() { intro = null; }

// =====================================================================================
//  Rivers: traced segments, tested against each strip's depth as it arrives
// =====================================================================================
function prepRivers(g) {
  if (!rivers.verts) return;
  const V = rivers.verts, nv = V.length / 4, eye = g.eye;
  rivers.nv = nv; rivers.ang = new Float32Array(nv * 3); rivers.vis = new Uint8Array(nv);
  rivers.buckets = Array.from({ length: g.n }, () => []);
  rivers.anchors = CUR.def.rivers.map(() => null); rivers.anchorScore = CUR.def.rivers.map(() => Infinity);
  for (let v = 0; v < nv; v++) {
    const [az, d] = azDist(CUR.lat, CUR.lon, V[v * 4 + 1], V[v * 4]);
    rivers.ang[v * 3] = az; rivers.ang[v * 3 + 1] = Math.atan2(V[v * 4 + 2] + 4 - d * d * CURV - eye, d); rivers.ang[v * 3 + 2] = d;
    if (d < 150 || d > g.maxD) continue;
    rivers.buckets[Math.floor(wrap(az) * g.ppr / SW) % g.n].push(v);
  }
}
function stripRivers(g, idx) {
  if (!rivers.buckets || !rivers.buckets[idx]) return;
  const A = rivers.ang, V = rivers.verts;
  for (const v of rivers.buckets[idx]) {
    const d = A[v * 3 + 2], dep = depthAtAng(g, A[v * 3], A[v * 3 + 1] - 0.6 / g.ppr);
    if (!(dep === dep) || dep < d * 0.93 - 150) continue;
    rivers.vis[v] = 1;
    const acc = V[v * 4 + 3];
    CUR.def.rivers.forEach((r, k) => {
      const dd = Math.hypot((V[v * 4 + 1] - r[1]) * K_DEG, (V[v * 4] - r[2]) * K_DEG * Math.cos(r[1] * Math.PI / 180));
      const score = dd - Math.log(acc) * 200;
      if (dd < 4500 && score < rivers.anchorScore[k]) { rivers.anchorScore[k] = score; rivers.anchors[k] = { az: A[v * 3], d, h: V[v * 4 + 2] + 4 }; }
    });
  }
}
// Rivers are continuous smoothed polylines: a calm base stroke, plus sparkles that travel downstream.
function drawRivers(t) {
  const { W, H } = cssSize(), dpr = fx.width / W;
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fctx.clearRect(0, 0, W, H);
  if (!rivers.vis || !CUR || flying || intro) return;
  const p = W / view.hfov, A = rivers.ang, V = rivers.verts, T = CUR.riverT, th = TH();
  const dEye = (GLPano.ok ? rivers.eye : G ? G.eye : CUR.eye) - curEye();
  const zoomK = Math.min(2.2, Math.max(0.7, p / 1100));
  const [r, g, b] = th.river, [gr, gg, gb] = th.glint;
  fctx.lineCap = 'round'; fctx.lineJoin = 'round';
  const runs = [];
  for (const ln of rivers.lines) {
    let run = null;
    for (let j = 0; j < ln.n; j++) {
      const v = ln.o + j;
      const d = A[v * 3 + 2];
      let ok = rivers.vis[v] === 1, x = 0, y = 0;
      if (ok) {
        x = W / 2 + angDiff(A[v * 3], view.heading) * p; y = H / 2 - (A[v * 3 + 1] + dEye / d - view.pitch) * p;
        ok = x > -40 && x < W + 40 && y > -40 && y < H + 40 && (!run || Math.abs(x - run.xs[run.xs.length - 1]) < 90);
      }
      if (ok) {
        if (!run) run = { xs: [], ys: [], acc: 0, d: 0 };
        run.xs.push(x); run.ys.push(y); run.acc = Math.max(run.acc, V[v * 4 + 3]); run.d += d;
        if (run.xs.length >= 14 && j < ln.n - 1) { runs.push(run); run = { xs: [x], ys: [y], acc: 0, d: d }; }   // re-weigh width as it grows
      } else if (run) { if (run.xs.length > 1) runs.push(run); run = null; }
    }
    if (run && run.xs.length > 1) runs.push(run);
  }
  const path = (rn) => {
    fctx.beginPath(); fctx.moveTo(rn.xs[0], rn.ys[0]);
    const n = rn.xs.length;
    for (let j = 1; j < n - 1; j++) fctx.quadraticCurveTo(rn.xs[j], rn.ys[j], (rn.xs[j] + rn.xs[j + 1]) / 2, (rn.ys[j] + rn.ys[j + 1]) / 2);
    fctx.lineTo(rn.xs[n - 1], rn.ys[n - 1]);
  };
  // three passes: a soft wide halo that melts the river into its valley, a thin core, then quiet sparkles
  const maxD = PREFS.vis * 1000;
  for (const rn of runs) {
    rn.big = Math.log10(rn.acc / T + 1); rn.dm = rn.d / rn.xs.length;
    const near = Math.max(0.3, Math.min(1.4, 8000 / rn.dm));
    rn.w = Math.max(0.55, (0.45 + rn.big * 0.95) * near * zoomK);
    rn.fade = Math.max(0, 1 - Math.pow(rn.dm / maxD, 0.8)) * Math.min(1, 0.45 + rn.big * 0.35);   // aerial perspective
  }
  for (const rn of runs) {
    if (rn.fade <= 0.02) continue;
    fctx.strokeStyle = `rgba(${r},${g},${b},${0.13 * rn.fade})`; fctx.lineWidth = rn.w * 3.2 + 1.5;
    path(rn); fctx.stroke();
  }
  for (const rn of runs) {
    if (rn.fade <= 0.02) continue;
    fctx.strokeStyle = `rgba(${r},${g},${b},${0.82 * rn.fade})`; fctx.lineWidth = rn.w;
    path(rn); fctx.stroke();
  }
  if (reduced) return;
  fctx.setLineDash([1.5, 64]);
  for (const rn of runs) {
    if (rn.fade <= 0.1 || rn.big < 0.25) continue;
    fctx.lineDashOffset = -(t * 0.018 * Math.min(1.4, 0.6 + rn.big * 0.4)) % 65.5;
    fctx.strokeStyle = `rgba(${gr},${gg},${gb},${0.55 * rn.fade})`; fctx.lineWidth = rn.w + 0.4;
    path(rn); fctx.stroke();
  }
  fctx.setLineDash([]);
}

// =====================================================================================
//  Labels (PeakFinder style: slanted names on a common band, thin leader lines) and quiz markers
// =====================================================================================
let markerEls = new Map(), selPeak = null;
const marksOf = (name) => SAVE.marks[name] || {};
function buildLabelEls() {
  labelsEl.innerHTML = ''; markerEls.clear();
  for (const p of CUR.peaks) {
    const el = document.createElement('div'); el.className = 'pk';
    el.innerHTML = '<div class="stem"></div><div class="txt"></div>';
    const txt = el.querySelector('.txt');
    txt.addEventListener('pointerdown', (e) => e.stopPropagation());
    txt.addEventListener('click', (e) => { e.stopPropagation(); showPeakInfo(p); });
    const q = document.createElement('button'); q.className = 'q'; q.type = 'button'; q.textContent = '?';
    q.setAttribute('aria-label', 'Name this peak');
    q.addEventListener('pointerdown', (e) => e.stopPropagation());
    q.addEventListener('click', (e) => { e.stopPropagation(); openGuess(p); });
    const qs = document.createElement('div'); qs.className = 'q-stem';
    labelsEl.append(el, qs, q);
    markerEls.set(p, { el, q, qs, txt, stem: el.querySelector('.stem'), key: '' });
  }
  rivers.tagEls = !RIVERS_ON ? [] : CUR.def.rivers.map(([name]) => {
    const t = document.createElement('div'); t.className = 'river-tag'; t.textContent = name; t.hidden = true; labelsEl.append(t); return t;
  });
}
// quiz blanks: one dash per letter, a gap between words, no height
const blankHTML = (p) => p.name.split(/\s+/).map(w => '<span class="lb">' + '<i></i>'.repeat([...w].length) + '</span>').join('');
function labelHTML(p, blank) {
  if (blank) return blankHTML(p);
  const m = marksOf(p.name);
  const mk = (m.fav ? '♥' : '') + (m.flag ? '⚑' : '');
  return (mk ? `<span class="mk">${mk}</span>` : '') + `${p.name}<small>${fmt(p.h)}<i>m</i></small>`;
}
function updateLabels() {
  if (!CUR) return;
  const { W, H } = cssSize(), solved = vpSolved(CUR.def.id), mode = Cam.on ? 'all' : PREFS.labels, maxD = PREFS.vis * 1000;
  const names = [], qs = [];
  for (const p of CUR.peaks) {
    const m = markerEls.get(p); if (!m) continue;
    const pr = project(p.az, p.d, p.hs);
    const on = p.visible && p.d < maxD && pr.x > -30 && pr.x < W + 30 && pr.y > 40 && pr.y < H - 20;
    const isSolved = solved[p.name] !== undefined, mk = marksOf(p.name);
    const wantName = on && (mode === 'all' || (mode === 'quiz' && isSolved) || (mode === 'marked' && isSolved && (mk.fav || mk.flag)));
    const wantQ = on && !isSolved && mode !== 'all';
    if (wantName) names.push({ p, pr, m, isSolved }); else m.el.hidden = true;
    if (wantQ) qs.push({ p, pr, m }); else { m.q.hidden = true; m.qs.hidden = true; }
  }
  // names: one band above the highest labelled summit, decluttered left to right
  const band = Math.max(70, Math.min(...names.map(n => n.pr.y), H) - 34);
  names.sort((a, b) => a.pr.x - b.pr.x);
  const kept = [];
  for (const n of names) {
    const last = kept[kept.length - 1];
    if (last && n.pr.x - last.pr.x < 17) { if (n.p.h > last.p.h) { last.m.el.hidden = true; kept[kept.length - 1] = n; } else n.m.el.hidden = true; }
    else kept.push(n);
  }
  for (const n of kept) {
    const base = Math.min(n.pr.y - 18, band);
    n.m.el.hidden = false;
    n.m.el.style.transform = `translate(${n.pr.x}px, ${base}px)`;
    n.m.stem.style.height = Math.max(0, n.pr.y - base + 1) + 'px';      // to the summit pixel itself
    // Quiz never shows a name (Dec 2026): peaks already named show letter blanks (owner's pick)
    const blank = mode === 'quiz';
    const key = (blank ? '_' : '') + n.p.name + (marksOf(n.p.name).fav ? 1 : 0) + (marksOf(n.p.name).flag ? 1 : 0);
    if (n.m.key !== key) { n.m.txt.innerHTML = labelHTML(n.p, blank); n.m.key = key; }
    n.m.el.classList.toggle('blank', blank);
    n.m.txt.setAttribute('aria-label', blank ? 'Named peak: tap to show its name' : n.p.name);
    n.m.el.classList.toggle('solved', n.isSolved);
    n.m.el.classList.toggle('sel', selPeak === n.p);
  }
  // quiz markers sit on the same band
  qs.sort((a, b) => a.pr.x - b.pr.x);
  let lastX = -1e9, k = 0;
  for (const q of qs) {
    const stagger = q.pr.x - lastX < 34 ? (++k % 2) * 38 : (k = 0);
    lastX = q.pr.x;
    const y = Math.min(q.pr.y - 40, band + 6) - stagger;
    q.m.q.hidden = false; q.m.qs.hidden = false;
    q.m.q.style.transform = `translate(${q.pr.x}px, ${y}px)`;
    q.m.qs.style.left = q.pr.x + 'px'; q.m.qs.style.top = (y + 15) + 'px'; q.m.qs.style.height = Math.max(0, q.pr.y - y - 17) + 'px';
    q.m.q.classList.toggle('active', guessTarget === q.p);
  }
  // river names
  CUR.def.rivers.forEach((r, i) => {
    const t = rivers.tagEls[i]; if (!t) return;
    const a = rivers.anchors && rivers.anchors[i];
    if (!a || (flying && flying.playing)) { t.hidden = true; return; }
    const pr = project(a.az, a.d, a.h);
    t.hidden = !(pr.x > 0 && pr.x < W - 60 && pr.y > 60 && pr.y < H - 50);
    t.style.transform = `translate(${pr.x + 6}px, ${pr.y + 4}px)`;
  });
}

// =====================================================================================
//  Info bar, telescope, marks
// =====================================================================================
const info = $('info');
let infoTimer = null, infoPeak = null, infoSticky = false;
// panels and cards move on springs (Motion); the .off class / hidden attribute stays the state
const infoSpring = Motion.panel(info, { base: 'translateX(-50%)', y: 48 });
Motion.panel($('tune'), { x: -6, y: 10, s: .94 });
Motion.panel($('mini'), { s: .4 });
Motion.enter($('guess'), { y: 14, s: .97 });
Motion.enter($('done'), { y: 14, s: .97 });
// drag the info bar down to put it away; a flick keeps its speed
{
  let d = null;
  info.addEventListener('pointerdown', (e) => {
    if (e.button || scopeOn || e.target.closest('button, a, input') || info.classList.contains('off')) return;
    d = { y0: e.clientY, ly: e.clientY, lt: e.timeStamp, v: 0, moved: false }; info.setPointerCapture(e.pointerId);
  });
  info.addEventListener('pointermove', (e) => {
    if (!d) return;
    if (!d.moved && Math.abs(e.clientY - d.y0) < 4) return;
    d.moved = true; clearTimeout(infoTimer);
    const dt = Math.max(1, e.timeStamp - d.lt); d.v = (e.clientY - d.ly) / dt * 1000; d.ly = e.clientY; d.lt = e.timeStamp;
    Motion.dragBy(infoSpring, (e.clientY - d.y0) / 48, d.v / 48);
  });
  const up = () => {
    if (!d) return; const was = d; d = null; if (!was.moved) return;
    if (infoSpring.u > .4 || was.v > 600) hideInfo();
    else if (!infoSticky) infoTimer = setTimeout(hideInfo, 9000);   // snapped back: the auto-hide starts again
    Motion.release(infoSpring, info.classList.contains('off') ? 1 : 0);
  };
  // lostpointercapture also ends a drag cut short (the bar hidden mid-drag), so it never stays stuck
  info.addEventListener('pointerup', up); info.addEventListener('pointercancel', up); info.addEventListener('lostpointercapture', up);
}
const ICON = {
  fav: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  flag: '<svg viewBox="0 0 24 24"><path d="M6 21V4M6 4h11l-2.5 4L17 12H6"/></svg>',
};
function setInfo({ nm, sub = '', meta = '', txt = '', acts = [] }, sticky) {
  $('info-nm').innerHTML = ''; $('info-nm').textContent = nm;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; $('info-nm').append(s); }
  $('info-meta').textContent = meta; $('info-txt').textContent = txt;
  const ac = $('info-acts'); ac.innerHTML = ''; acts.forEach(a => ac.append(a));
  info.classList.remove('off'); $('vpbar').classList.add('off');
  clearTimeout(infoTimer); infoSticky = !!sticky; if (!sticky) infoTimer = setTimeout(hideInfo, 9000);
}
function hideInfo() {
  clearTimeout(infoTimer); infoPeak = null; selPeak = null;
  if (scopeOn) { updateScope(true); return; }
  info.classList.add('off'); $('vpbar').classList.remove('off'); requestDraw();
}
function markBtn(p, kind) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'mark' + (marksOf(p.name)[kind] ? ' on' : '');
  b.innerHTML = ICON[kind]; b.title = kind === 'fav' ? 'Favourite' : 'Flag: climbed or want to climb';
  b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', !!marksOf(p.name)[kind]);
  b.onclick = (e) => {
    e.stopPropagation();
    const m = SAVE.marks[p.name] || (SAVE.marks[p.name] = {});
    m[kind] = !m[kind]; if (!m.fav && !m.flag) delete SAVE.marks[p.name];
    persist();
    b.classList.toggle('on', !!m[kind]); b.setAttribute('aria-pressed', !!m[kind]);
    if (!reduced) { b.classList.add('pop'); setTimeout(() => b.classList.remove('pop'), 220); }
    requestDraw(); if (miniOn) drawMini();
  };
  return b;
}
const peakMeta = (p) => `${fmt(p.d / 1000)} km · ${(wrap(p.az) * 180 / Math.PI).toFixed(1)}° ${dirWord(p.az)}`;
function showPeakInfo(p, praise, pts) {
  infoPeak = p; selPeak = p;
  setInfo({ nm: (praise || '') + p.name, sub: `${fmt(p.h)} m`, meta: peakMeta(p) + (pts !== undefined ? ` · +${pts}` : ''), txt: p.fact,
    acts: [markBtn(p, 'fav'), markBtn(p, 'flag')] }, scopeOn);
  requestDraw();
}
// telescope: what is under the crosshair right now
let scopeKey = '';
function updateScope(force) {
  if (!scopeOn || !CUR) return;
  const { W, H } = cssSize();
  $('scope-rd').textContent = `↔ ${(wrap(view.heading) * 180 / Math.PI).toFixed(1)}°   ↕ ${(view.pitch * 180 / Math.PI).toFixed(1)}°`;
  // nearest list peak inside the ring
  let best = null, bd = 60;
  for (const p of CUR.peaks) {
    if (!p.visible) continue;
    const pr = project(p.az, p.d, p.hs), dd = Math.hypot(pr.x - W / 2, pr.y - H / 2);
    if (dd < bd) { bd = dd; best = p; }
  }
  if (best) {
    const solved = vpSolved(CUR.def.id)[best.name] !== undefined;
    const key = 'p' + best.name + solved;
    if (key === scopeKey && !force) return; scopeKey = key;
    if (solved) { showPeakInfo(best); return; }
    const go = document.createElement('button'); go.type = 'button'; go.className = 'mark txtbtn'; go.textContent = 'Name it';
    go.onclick = (e) => { e.stopPropagation(); openGuess(best); };
    selPeak = null;
    setInfo({ nm: 'Unnamed peak', sub: '?', meta: peakMeta(best), txt: 'One of the peaks on this skyline. Do you know it?', acts: [go] }, true);
    return;
  }
  const d = depthAtAng(G, view.heading, view.pitch);
  if (!(d === d) || d === Infinity) {
    const key = 'sky'; if (key === scopeKey && !force) return; scopeKey = key;
    setInfo({ nm: 'Open sky', meta: `${(wrap(view.heading) * 180 / Math.PI).toFixed(1)}° ${dirWord(view.heading)}` }, true); return;
  }
  const h = curEye() + d * Math.tan(view.pitch) + d * d * CURV;
  const key = 't' + Math.round(d / 50) + '_' + Math.round(h / 10); if (key === scopeKey && !force) return; scopeKey = key;
  setInfo({ nm: 'Terrain', sub: `${fmt(h)} m`, meta: `${d < 10000 ? (d / 1000).toFixed(1) : fmt(d / 1000)} km · ${(wrap(view.heading) * 180 / Math.PI).toFixed(1)}° ${dirWord(view.heading)}` }, true);
}
$('scope-btn').onclick = () => {
  scopeOn = !scopeOn; scopeKey = '';
  $('scope-btn').classList.toggle('on', scopeOn); $('scope').classList.toggle('off', !scopeOn);
  if (scopeOn) updateScope(true); else { info.classList.add('off'); $('vpbar').classList.remove('off'); selPeak = null; requestDraw(); }
};

// =====================================================================================
//  Mini map (toggled from the compass rose), rose, degree ruler
// =====================================================================================
function drawMini() {
  if (!CUR || !miniOn) return;
  const s = mini.width, ctx = mctx, R = s / 2, range = 45000, k = (R - 6) / range, u = s / 168;
  const L = PREFS.theme === 'light', ink = L ? '24,26,30' : '232,235,239';
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, s, s);
  ctx.save(); ctx.beginPath(); ctx.arc(R, R, R - 1, 0, TAU); ctx.clip();
  const toXY = (lat, lon) => { const [az, d] = azDist(CUR.lat, CUR.lon, lat, lon); return [R + Math.sin(az) * d * k, R - Math.cos(az) * d * k]; };
  // range rings
  ctx.strokeStyle = `rgba(${ink},.12)`; ctx.lineWidth = u;
  for (const rr of [15000, 30000]) { ctx.beginPath(); ctx.arc(R, R, rr * k, 0, TAU); ctx.stroke(); }
  // view cone
  const g = ctx.createRadialGradient(R, R, 0, R, R, R);
  g.addColorStop(0, `rgba(${ink},.26)`); g.addColorStop(1, `rgba(${ink},.04)`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(R, R);
  ctx.arc(R, R, R, view.heading - Math.PI / 2 - view.hfov / 2, view.heading - Math.PI / 2 + view.hfov / 2); ctx.closePath(); ctx.fill();
  // rivers as smooth grey lines
  if (rivers.lines) {
    ctx.strokeStyle = `rgba(${ink},.42)`; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const ln of rivers.lines) {
      ctx.lineWidth = Math.max(0.5, Math.log10(ln.acc / CUR.riverT + 1) * 1.1) * u;
      ctx.beginPath();
      for (let j = 0; j < ln.n; j++) { const v = (ln.o + j) * 4, [x, y] = toXY(rivers.verts[v + 1], rivers.verts[v]); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    }
  }
  const solved = vpSolved(CUR.def.id);
  for (const p of CUR.peaks) {
    if (!p.visible || p.d > range * 1.02) continue;
    const [x, y] = toXY(p.lat, p.lon), mk = marksOf(p.name), done = solved[p.name] !== undefined;
    ctx.fillStyle = `rgba(${ink},${done ? 1 : .6})`;
    ctx.beginPath(); ctx.moveTo(x, y - 4 * u); ctx.lineTo(x - 3.5 * u, y + 3 * u); ctx.lineTo(x + 3.5 * u, y + 3 * u); ctx.fill();
    if (mk.fav || mk.flag) { ctx.strokeStyle = `rgba(${ink},.9)`; ctx.lineWidth = u; ctx.beginPath(); ctx.arc(x, y, 6.5 * u, 0, TAU); ctx.stroke(); }
  }
  ctx.restore();
  ctx.fillStyle = `rgb(${ink})`; ctx.beginPath(); ctx.arc(R, R, 3.2 * u, 0, TAU); ctx.fill();
  ctx.fillStyle = `rgba(${ink},.85)`; ctx.font = `600 ${11 * u}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillText('N', R, 15 * u);
  ctx.fillStyle = `rgba(${ink},.55)`; ctx.font = `${10 * u}px system-ui, sans-serif`; ctx.fillText('45 km', R, s - 10 * u);
}
$('mini-btn').onclick = () => {
  miniOn = !miniOn; mini.classList.toggle('off', !miniOn); $('mini-btn').classList.toggle('on', miniOn);
  $('mini-btn').setAttribute('aria-label', miniOn ? 'Hide the mini map' : 'Show the mini map'); if (miniOn) drawMini();
};
$('rose').onclick = () => { if (CUR && !flying) animateTo(0, view.pitch, 1300); };
function drawRose() {
  const deg = wrap(view.heading) * 180 / Math.PI;
  $('rose-needle').setAttribute('transform', `rotate(${-deg})`);
  $('rose-deg').textContent = Math.round(deg) % 360 + '°';
}
// the degree strip along the bottom (owner, 15 Dec: taller and easier to read, and its ends turn the view)
const COMPASS_H = 46;
// a press on either end of the strip turns the view by half the field of view, so the edge comes to the middle
function compassTurn(dir) { if (!CUR || flying || intro) return; animateTo(wrap(view.heading + dir * view.hfov / 2), view.pitch, 700); }
$('cmp-left').onclick = () => compassTurn(-1);
$('cmp-right').onclick = () => compassTurn(1);
function drawCompass() {
  const w = compassC.width, h = compassC.height, B = COMPASS_H, dpr = h / B, ctx = cctx, th = TH();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
  const W = w / dpr, p = cssSize().W / view.hfov;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const degPx = p * Math.PI / 180;
  const minor = degPx > 18 ? 1 : degPx > 6 ? 5 : 10, major = minor === 1 ? 5 : minor === 5 ? 15 : 30;
  const left = view.heading - (W / 2) / p, right = view.heading + (W / 2) / p;
  const startDeg = Math.floor(left * 180 / Math.PI / minor) * minor;
  ctx.font = '500 12px ui-monospace, Menlo, monospace'; ctx.lineWidth = 1.2; ctx.textAlign = 'center';
  // no band behind the ruler (owner, 19 Dec): only a blur of the panorama. The ranges along the bottom are the darkest
  // part of both themes, so ticks and numbers are light (paper) with a soft dark halo: legible on dark ridges and pale sky alike
  const ink = PREFS.theme === 'light' ? '251,249,244' : th.ink;
  ctx.shadowColor = 'rgba(12,13,15,.55)'; ctx.shadowBlur = 3;
  for (let dg = startDeg; dg <= right * 180 / Math.PI + minor; dg += minor) {
    const x = W / 2 + (dg * Math.PI / 180 - view.heading) * p;
    const norm = ((dg % 360) + 360) % 360, isMajor = norm % major === 0;
    ctx.strokeStyle = `rgba(${ink},${isMajor ? .9 : .55})`;
    ctx.beginPath(); ctx.moveTo(x, B); ctx.lineTo(x, B - (isMajor ? 12 : 6)); ctx.stroke();
    if (isMajor) {
      const card = norm % 45 === 0 ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][norm / 45] : null;
      ctx.fillStyle = card ? th.accent : `rgba(${ink},.95)`;
      ctx.fillText(card || (norm + '°'), x, B - 18);
    }
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = th.accent; ctx.beginPath(); ctx.moveTo(W / 2 - 6, B); ctx.lineTo(W / 2 + 6, B); ctx.lineTo(W / 2, B - 8); ctx.fill();
}

// =====================================================================================
//  Fly-up: low-resolution frames at rising heights play as a cross-fading film while
//  the full-quality panorama for the new height renders behind them
// =====================================================================================
// the height the panorama is seen from (viewpoint + fly height), in feet, shown under the height slider (owner, Dec 2026)
const M_TO_FT = 3.28084;
function flyAltText(eye) { return CUR ? `${fmt((eye == null ? curEye() : eye) * M_TO_FT)}<small>ft</small>` : ''; }
function flyTravel() { return Math.max(1, $('fly-track').clientHeight - 28); }
function updateFlyUIGL() {
  const f = eyeOff / EYE_MAX, tr = flyTravel();
  $('fly-handle').style.transform = `translateY(${-f * tr}px)`;
  $('fly-fill').style.height = (f * 100).toFixed(2) + '%';
  $('fly-track').setAttribute('aria-valuenow', Math.round(eyeOff));
  const a = $('fly-alt'); a.innerHTML = flyAltText(); a.classList.toggle('up', eyeOff >= 1);
  $('pl-elev').textContent = `${fmt(curEye())} m`;
}
function updateFlyUI() {
  if (GLPano.ok) return updateFlyUIGL();
  $('fly-up').disabled = flyIdx >= FLY.length - 1 || !!flying;
  $('fly-down').disabled = flyIdx <= 0 || !!flying;
  const a = $('fly-alt'); a.innerHTML = flyAltText(CUR ? CUR.eye + FLY[flyIdx] : null);
  a.classList.toggle('up', flyIdx > 0);
  $('pl-elev').textContent = `${fmt(curEye())} m`;
}
function flyStepFilm(dir) {
  if (flying || intro || !CUR || !workers.length) return;
  const idx = Math.max(0, Math.min(FLY.length - 1, flyIdx + dir)); if (idx === flyIdx) return;
  const from = eyeOff, to = FLY[idx];
  // freeze the current picture as frame 0
  const snap = document.createElement('canvas'); snap.width = pano.width; snap.height = pano.height; snap.getContext('2d').drawImage(pano, 0, 0);
  flyIdx = idx;
  const gid = genId + 1;                                   // the generation newGen() is about to start
  const { W, H } = cssSize(), cssPpr = W / view.hfov, s = Math.min(1, 1400 / W), ppr = cssPpr * s;   // full resolution: no blur mid-climb
  const nF = reduced ? 1 : 20, T = themeRGB(PREFS.theme);
  const x0 = Math.floor(wrap(view.heading - (W / 2) / cssPpr) * ppr);
  flying = { gen: gid, from, to, nF, frames: new Array(nF).fill(null), ready: 0, snap, s, x0, altTop: view.pitch + (H / 2) / cssPpr,
    tStart: performance.now(), playing: false, t0: 0, last: 0, pos: 0, endT: 0, dur: reduced ? 0 : 2400 + Math.abs(to - from) * 0.12 };
  for (let i = 0; i < nF; i++) {
    const e = easeIO((i + 1) / nF), eye = CUR.eye + from + (to - from) * e;
    workers[i % workers.length].postMessage({ cmd: 'strip', kind: 'frame', gen: gid, idx: i, prio: -1000 + i, x0, w: Math.ceil(W * s) + 2,
      H: Math.ceil(H * s), ppr, altTop: flying.altTop, eye, maxD: PREFS.vis * 1000, T, contours: contoursOn(), k: 0.0075, minStep: 18 });
  }
  newGen();                                                // full-quality strips queue behind the film frames
  closeGuess(); updateFlyUI();
}
async function onFlyFrame(m) {
  const f = flying; if (!f || m.gen !== f.gen) return;
  if (f.warp) { flyGL.setSource('B', new ImageData(new Uint8ClampedArray(m.img), m.w, m.H), frameDepthGrid(m, f)); f.hasB = true; return; }
  f.frames[m.idx] = await createImageBitmap(new ImageData(new Uint8ClampedArray(m.img), m.w, m.H));
  (f.log || (f.log = [])).push(Math.round(performance.now() - f.tStart));
  while (f.ready < f.nF && f.frames[f.ready]) f.ready++;
  if (!f.playing && f.ready >= Math.min(f.nF, 3)) { f.playing = true; f.last = performance.now(); requestDraw(); }
}
// the film clock only runs while the next frame exists, so a slow frame pauses the climb instead of jumping it
function stepFly(t) {
  const f = flying; if (f && f.warp) return stepWarp(t);
  if (!f || !f.playing) return;
  const dt = Math.max(0, t - f.last); f.last = t;
  if (!f.endT) {
    const rate = f.dur ? f.nF / f.dur : Infinity;
    f.pos = Math.min(f.ready, f.nF, f.pos + dt * rate);
    PanoCam.eye(f.from + (f.to - f.from) * (f.pos / f.nF >= 1 ? 1 : easeIO(f.pos / f.nF)));
    if (f.pos >= f.nF && G && (visibleReady(G) || (f.wait = (f.wait || 0) + dt) > 2500)) f.endT = t;
  } else if (t - f.endT > 320) {
    for (const b of f.frames) b && b.close && b.close();
    PanoCam.eye(f.to); flying = null; updateFlyUI();
  }
  requestDraw();
  $('pl-elev').textContent = `${fmt(curEye())} m`;
}
function drawFly(W, H, dpr) {
  const f = flying, pos = f.pos;                          // 0 = snapshot, 1..nF = frames
  const i = Math.min(f.nF, Math.floor(pos)), a = pos - i;
  const draw = (k, alpha) => {
    if (alpha <= 0) return;
    pctx.globalAlpha = alpha;
    if (k === 0) pctx.drawImage(f.snap, 0, 0, pano.width, pano.height);
    else { const b = f.frames[k - 1]; if (!b) return; pctx.drawImage(b, 0, 0, b.width / f.s * dpr, b.height / f.s * dpr); }
  };
  draw(i, 1); if (i < f.nF) draw(i + 1, a);
  if (f.endT) { pctx.globalAlpha = Math.min(1, (performance.now() - f.endT) / 320); if (G) drawGen(G, W, H, W / view.hfov, dpr); }
  pctx.globalAlpha = 1;
}

// =====================================================================================
//  Fly-up on the GPU (WebGL2). The current picture and its per-pixel distance become a mesh; raising
//  the eye by Δ moves every point down by atan(z−Δ, d), so near ridges drop fast and far ranges barely
//  move: real parallax at 60 fps from the first frame. One true render at the target height (B) is
//  warped back the other way and cross-faded in, so what is revealed behind ridges ends up exact.
// =====================================================================================
const flyGL = (() => {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none;opacity:1;transition:opacity .3s ease';
  $('play').insertBefore(cv, $('fx'));
  const gl = cv.getContext('webgl2', { antialias: true, premultipliedAlpha: false });
  if (!gl) return null;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  let prog = null, lost = false; const U = {};
  function initGL() {   // the program: made once, and again if the phone takes the context away and gives it back
  prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, `#version 300 es
    in vec2 a; uniform sampler2D dep; uniform vec2 res; uniform float ppr, pitch, dEye, maxD; out vec2 uv;
    void main() {
      uv = a; float d = texture(dep, a).r; vec2 px = a * res;
      float y2 = px.y, z = 0.999;
      if (d < 1e8) {
        float alt = pitch + (res.y * 0.5 - px.y) / ppr;
        float h = d * tan(alt);                       // height above the source eye (curvature cancels at equal d)
        y2 = res.y * 0.5 - (atan(h - dEye, d) - pitch) * ppr;
        z = clamp(d / maxD, 0.0, 0.998);
      }
      gl_Position = vec4(a.x * 2.0 - 1.0, 1.0 - 2.0 * y2 / res.y, z * 2.0 - 1.0, 1.0);
    }`));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; uniform sampler2D col; uniform float alpha; in vec2 uv; out vec4 o;
    void main() { o = vec4(texture(col, uv).rgb, alpha); }`));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  for (const n of ['dep', 'col', 'res', 'ppr', 'pitch', 'dEye', 'maxD', 'alpha']) U[n] = gl.getUniformLocation(prog, n);
  return true;
  }
  if (!initGL()) return null;
  let GW = 0, GH = 0, nIdx = 0, vao = null;
  const src = { A: null, B: null };
  // a lost context takes every texture and buffer with it: stop drawing; on return rebuild the program, and the next fly sets its sources again
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  cv.addEventListener('webglcontextrestored', () => { src.A = src.B = null; GW = GH = 0; vao = null; lost = !initGL(); });
  function mesh(gw, gh) {
    if (gw === GW && gh === GH) return;
    GW = gw; GH = gh;
    const v = new Float32Array(gw * gh * 2);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { v[(j * gw + i) * 2] = i / (gw - 1); v[(j * gw + i) * 2 + 1] = j / (gh - 1); }
    const idx = new Uint32Array((gw - 1) * (gh - 1) * 6); let k = 0;
    for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) { const p = j * gw + i; idx.set([p, p + 1, p + gw, p + 1, p + gw + 1, p + gw], k); k += 6; }
    nIdx = idx.length;
    vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  }
  function tex(old, image, w, h, data) {
    const t = old || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, w, h, 0, gl.RED, gl.FLOAT, data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    const f = data ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  return {
    grid: (W, H) => [Math.ceil(W / 3) + 1, Math.ceil(H / 3) + 1],   // a vertex every 3 px: ~190k triangles
    get lost() { return lost; },
    setSource(k, image, dg) {
      if (lost) return;
      mesh(dg.gw, dg.gh);
      const o = src[k] || {};
      src[k] = { col: tex(o.col, image), dep: tex(o.dep, null, dg.gw, dg.gh, dg.data), eye: dg.eye };
    },
    clearB() { src.B = null; },
    show() { cv.style.transition = 'none'; cv.style.opacity = '1'; cv.style.display = 'block'; },
    hide() { cv.style.transition = ''; cv.style.opacity = '0'; setTimeout(() => { if (!flying) cv.style.display = 'none'; }, 320); },
    draw(eye, wB) {
      if (lost) return;
      const { W, H } = cssSize(), ex = deviceSize(stage), d = Math.min(2, window.devicePixelRatio || 1), exact = ex && ex.cssW === W && ex.cssH === H && d === (window.devicePixelRatio || 1);
      const pw = exact ? ex.w : Math.round(W * d), ph = exact ? ex.h : Math.round(H * d);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      gl.viewport(0, 0, cv.width, cv.height);
      const bg = hexRGB(TH().bg); gl.clearColor(bg[0] / 255, bg[1] / 255, bg[2] / 255, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(prog); gl.bindVertexArray(vao); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
      gl.uniform2f(U.res, W, H); gl.uniform1f(U.ppr, W / view.hfov); gl.uniform1f(U.pitch, view.pitch); gl.uniform1f(U.maxD, PREFS.vis * 1000 + 20000);
      gl.uniform1i(U.dep, 0); gl.uniform1i(U.col, 1);
      const pass = (S, alpha) => {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.dep);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, S.col);
        gl.uniform1f(U.dEye, eye - S.eye); gl.uniform1f(U.alpha, alpha);
        gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_INT, 0);
      };
      gl.disable(gl.BLEND);
      if (src.A) pass(src.A, 1);
      if (src.B && wB > 0) { gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); pass(src.B, wB); }
    },
  };
})();
// distance at each mesh vertex, from the current panorama generation
function viewDepthGrid(g, eye) {
  const { W, H } = cssSize(), p = W / view.hfov, [gw, gh] = flyGL.grid(W, H), data = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) {
    const alt = view.pitch + (H / 2 - j / (gh - 1) * H) / p;
    for (let i = 0; i < gw; i++) { const d = depthAtAng(g, view.heading + (i / (gw - 1) * W - W / 2) / p, alt); data[j * gw + i] = d === d && d !== Infinity ? d : 1e9; }
  }
  return { gw, gh, data, eye };
}
// distance at each mesh vertex, from the target-height frame a worker rendered
function frameDepthGrid(m, f) {
  const { W, H } = cssSize(), [gw, gh] = flyGL.grid(W, H), data = new Float32Array(gw * gh), dep = new Uint16Array(m.depth);
  for (let j = 0; j < gh; j++) {
    const row = Math.min(m.H - 1, Math.round(j / (gh - 1) * H * f.s));
    for (let i = 0; i < gw; i++) { const v = dep[row * m.w + Math.min(m.w - 1, Math.round(i / (gw - 1) * W * f.s + f.dx))]; data[j * gw + i] = v === 65535 ? 1e9 : v * 10; }
  }
  return { gw, gh, data, eye: CUR.eye + f.to };
}
function flyStep(dir) {
  if (!flyGL || flyGL.lost) return flyStepFilm(dir);
  if (flying || intro || !CUR || !workers.length || !G) return;
  const idx = Math.max(0, Math.min(FLY.length - 1, flyIdx + dir)); if (idx === flyIdx) return;
  const from = eyeOff, to = FLY[idx];
  const { W, H } = cssSize(), cssPpr = W / view.hfov;
  drawPano();
  flyGL.clearB(); flyGL.setSource('A', pano, viewDepthGrid(G, CUR.eye + from));
  flyIdx = idx;
  const gid = genId + 1, s = Math.min(1, 1400 / W), ppr = cssPpr * s;
  const xs = wrap(view.heading - (W / 2) / cssPpr) * ppr, x0 = Math.floor(xs);
  flying = { warp: true, gen: gid, from, to, s, dx: xs - x0, clock: 0, last: performance.now(), hasB: false, endT: 0, dur: reduced ? 0 : 1500 + Math.abs(to - from) * 0.12 };
  workers[0].postMessage({ cmd: 'strip', kind: 'frame', gen: gid, idx: 0, prio: -1000, x0, w: Math.ceil(W * s) + 2, H: Math.ceil(H * s), ppr,
    altTop: view.pitch + (H / 2) / cssPpr, eye: CUR.eye + to, maxD: PREFS.vis * 1000, T: themeRGB(PREFS.theme), contours: contoursOn() });
  newGen();
  flyGL.show(); flyGL.draw(CUR.eye + from, 0);
  closeGuess(); updateFlyUI(); requestDraw();
}
function stepWarp(t) {
  const f = flying, dt = Math.max(0, Math.min(100, t - f.last)); f.last = t;
  // the climb only waits for the target frame at the gate, so it never stalls at the start
  if (f.hasB || f.clock < f.dur * 0.35) f.clock += dt;
  const u = f.dur ? Math.min(1, f.clock / f.dur) : 1;
  PanoCam.eye(f.from + (f.to - f.from) * easeIO(u));
  flyGL.draw(CUR.eye + eyeOff, f.hasB ? easeIO(Math.max(0, Math.min(1, (u - 0.3) / 0.6))) : 0);
  if (u >= 1 && !f.endT && f.hasB && G && (visibleReady(G) || (f.wait = (f.wait || 0) + dt) > 2500)) { f.endT = t; PanoCam.eye(f.to); requestDraw(); flyGL.hide(); }
  if (f.endT && t - f.endT > 320) { flying = null; updateFlyUI(); }
  requestDraw();
  $('pl-elev').textContent = `${fmt(curEye())} m`;
}

// =====================================================================================
//  Fly-in: the 3D map lands on the viewpoint at eye level (matching heading, pitch and field of
//  view) and turns grey; then the panorama's ranges sweep in over it, nearest first, the sky last,
//  and the map fades away underneath. Going back plays the same move in reverse.
// =====================================================================================
const waitFor = (fn, ms) => new Promise((res) => { const t0 = performance.now(); const chk = () => (fn() || performance.now() - t0 > ms) ? res() : requestAnimationFrame(chk); chk(); });
function mapHfov() {
  const { W, H } = cssSize(), v = (map && map.getVerticalFieldOfView ? map.getVerticalFieldOfView() : 36.87) * Math.PI / 180;
  return 2 * Math.atan(Math.tan(v / 2) * W / H);
}
function eyeCamera(heading, pitch) {
  return map.calculateCameraOptionsFromCameraLngLatAltRotation([CUR.lon, CUR.lat], curEye(), heading * 180 / Math.PI, Math.max(30, Math.min(89, 90 + pitch * 180 / Math.PI)), 0);
}
async function buildRevealFrames(K) {
  const { W, H } = cssSize(), q = Math.min(1.25, window.devicePixelRatio || 1), cw = Math.round(W * q), ch = Math.round(H * q);
  const off = document.createElement('canvas'); off.width = cw; off.height = ch;
  const octx = off.getContext('2d'); octx.imageSmoothingEnabled = true;
  if (Gprev) drawGen(Gprev, W, H, W / view.hfov, q, octx);
  drawGen(G, W, H, W / view.hfov, q, octx);
  const base = octx.getImageData(0, 0, cw, ch).data, p = W / view.hfov, dpx = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    const alt = view.pitch + (H / 2 - (y + 0.5) / q) / p;
    for (let x = 0; x < cw; x++) dpx[y * cw + x] = depthAtAng(G, view.heading + ((x + 0.5) / q - W / 2) / p, alt);
  }
  const out = [];
  for (let k = 1; k <= K; k++) {
    const R = k === K ? Infinity : G.maxD * Math.pow(k / K, 2.2), a = new Uint8ClampedArray(base);
    for (let i = 0; i < cw * ch; i++) {
      const d = dpx[i];
      const al = d === d && d !== Infinity ? (R === Infinity ? 1 : 1 - Math.max(0, Math.min(1, (d - R * 0.75) / (R * 0.25)))) : (k === K ? 1 : 0);
      a[i * 4 + 3] = al * 255;
    }
    out.push(await createImageBitmap(new ImageData(a, cw, ch)));
  }
  return out;
}
function drawIntro(W, H) {
  pctx.clearRect(0, 0, pano.width, pano.height);
  const f = intro; if (!f || f.stage !== 'sweep' || !f.frames) return;
  const u = f.dur ? Math.min(1, (performance.now() - f.t0) / f.dur) : 1, K = f.frames.length, pos = easeIO(u) * K;
  const i = Math.min(K, Math.floor(pos)), a = pos - i;
  const draw = (k, al) => { if (k < 1 || al <= 0) return; pctx.globalAlpha = al; pctx.drawImage(f.frames[k - 1], 0, 0, pano.width, pano.height); };
  draw(i, 1); if (i < K) draw(i + 1, a);
  pctx.globalAlpha = 1;
  if (u >= 1) f.done = true;
}
function stepIntroGL(t) {
  const f = intro; if (f.stage !== 'sweep') return;
  const u = f.dur ? Math.min(1, (t - f.t0) / f.dur) : 1, e = easeIO(f.back ? 1 - u : u);
  if (f.back) {                                          // the way back (mist): the sky goes first, then the far ranges, the nearest last
    GLPano.sweep = Math.max(0.002, Math.pow(e, 2.2)); GLPano.skyAlpha = Math.max(0, Math.min(1, (1 - u - 0.8) / 0.2)); GLPano.veil(1);
    GLPano.moving(); requestDraw(); if (u >= 1) f.done = true; return;
  }
  if (f.look === 'dissolve') { GLPano.sweep = 4; GLPano.skyAlpha = 1; GLPano.canvas.style.opacity = e; }   // &dive=dissolve: all at once
  else { GLPano.sweep = Math.max(0.002, Math.pow(e, 2.2)); GLPano.skyAlpha = Math.max(0, Math.min(1, (u - 0.8) / 0.2)); }
  if (f.look === 'mist') GLPano.veil(1);                 // the veil is fully up before the ranges sweep in through it
  GLPano.moving(); requestDraw();                      // the sweep is motion: budgeted frames, sharp once it settles
  if (u >= 1) f.done = true;
}
// =====================================================================================
//  Ripple reveal (motion kit, owner's pick 18 Dec): when the panorama opens, its tags, buttons and compass
//  appear in a wave from the point you came in (the screen centre after a dive), each rising a few pixels and
//  sharpening from a soft blur. Under reduced motion everything simply fades in as before.
// =====================================================================================
const Ripple = (() => {
  const SEL = '#play .corner:not(.cam-ui) > *, #compass > *, #vpbar, #labels > *';   // children of the containers, which keep their own CSS fades
  const RP = (typeof DESIGN !== 'undefined' && DESIGN.motion && DESIGN.motion.ripple) || { start: 120, spread: 900, duration: 700, rise: 10, blur: 6 };
  let anims = [], last = null, gen = 0;
  function cancel() { gen++; anims.forEach((a) => a.cancel()); anims = []; const p = $('play'); if (p) p.classList.remove('ripple'); }
  function play(el, ox, oy) {
    cancel();
    if (reduced || !el.animate) { last = { count: 0, reduced: true }; return; }
    const my = gen;
    el.classList.add('ripple');                     // containers shown at once, their children held back
    requestAnimationFrame(() => requestAnimationFrame(() => {   // labels get their places in the first frames
      if (my !== gen) return;                       // left or restarted meanwhile
      const { W, H } = cssSize(), diag = Math.hypot(W, H), ease = DESIGN.motion.ease.glide.value;
      if (ox == null) { ox = W / 2; oy = H / 2; }
      el.classList.remove('ripple');                 // same task as the animations below: no frame is painted between
      const host = el.getBoundingClientRect(), items = [];
      for (const n of el.querySelectorAll(SEL)) {
        const tag = !!n.closest('#labels');
        let cx, cy;
        if (tag && n.hidden) {
          // tags hidden now may show while the pitch settles: they join the wave at the point it reaches them
          const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px/.exec(n.style.transform || ''); if (!m) continue;
          cx = +m[1]; cy = +m[2];
        } else {
          if (n.hidden || n.classList.contains('off')) continue;
          const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;   // put-away panels stay away
          const r = n.getBoundingClientRect(); if (!r.width && !r.height && !n.classList.contains('pk')) continue;   // a tag's box is its anchor point
          cx = r.left - host.left + r.width / 2; cy = r.top - host.top + r.height / 2;
        }
        if (cx < -40 || cy < -40 || cx > W + 40 || cy > H + 40) continue;
        const d = Math.hypot(cx - ox, cy - oy) / diag;          // 0 at the origin, about .5-.7 at the corners
        items.push({ n, d, tag, delay: RP.start + RP.spread * d });
      }
      for (const { n, tag, delay } of items) {
        // one keyframe: each piece ends on its own opacity (some tags are dimmed), not on 1. Tags skip the blur:
        // there can be dozens of them, and a blur each is costly on a phone while the camera settles
        const from = { offset: 0, opacity: 0, translate: `0 ${RP.rise}px` }; if (!tag) from.filter = `blur(${RP.blur}px)`;
        anims.push(n.animate([from], { duration: RP.duration, delay, easing: ease, fill: 'backwards' }));
      }
      last = { count: items.length, animations: anims.length, origin: [Math.round(ox), Math.round(oy)], t0: performance.now(),
        items: items.map((i) => ({ d: +i.d.toFixed(3), delay: Math.round(i.delay), tag: i.tag, hidden: !!i.n.hidden })) };
    }));
  }
  return { play, cancel, state: () => last };
})();
async function playIntroGL() {
  const play = $('play'), home = $('home');
  beginReveal({ stage: 'wait', gl: true });
  GLPano.sweep = 0; GLPano.skyAlpha = 0;                  // fully transparent until the sweep starts
  play.classList.add('intro'); play.classList.remove('fade');
  resizeCanvases();
  PanoCam.look(view.heading, -0.035);
  PanoCam.lens(Math.max(0.7, Math.min(1.75, mapHfov())));
  requestDraw();
  await waitFor(() => GLPano.ready, 6000);
  if (!reduced) {
    home.classList.add('grade');
    await new Promise((res) => { map.once('moveend', res); map.easeTo({ ...eyeCamera(view.heading, view.pitch), duration: 2700, easing: easeIO }); });
  }
  if (!intro) return;
  sweepReveal(reduced ? 0 : 2000);
  await waitFor(() => !intro || intro.done, 6000);
  if (!intro) return;
  home.classList.add('fade');
  GLPano.sweep = null; endReveal(); play.classList.remove('intro'); Ripple.play(play); requestDraw(); viewMoved();
  setTimeout(() => { home.classList.remove('grade'); home.classList.add('gone'); }, 800);
  animateTo(view.heading, CUR.startPitch, 1600);
}
async function playIntro() {
  if (GLPano.ok) return playIntroGL();
  const play = $('play'), home = $('home');
  beginReveal({ stage: 'wait' });
  play.classList.add('intro'); play.classList.remove('fade');
  resizeCanvases();
  PanoCam.look(view.heading, -0.035); // land looking just below the horizon, like the map can
  PanoCam.lens(Math.max(0.7, Math.min(1.75, mapHfov())));
  newGen();
  await waitFor(() => G && visibleReady(G), 6000);
  if (!reduced) {
    home.classList.add('grade');
    await new Promise((res) => { map.once('moveend', res); map.easeTo({ ...eyeCamera(view.heading, view.pitch), duration: 2700, easing: easeIO }); });
  }
  intro.frames = await buildRevealFrames(9);
  sweepReveal(reduced ? 0 : 2000);
  requestDraw();
  await waitFor(() => !intro || intro.done, 6000);
  if (!intro) return;
  home.classList.add('fade');
  for (const b of intro.frames) b.close && b.close();
  endReveal(); play.classList.remove('intro'); Ripple.play(play); requestDraw();
  setTimeout(() => { home.classList.remove('grade'); home.classList.add('gone'); }, 800);
  animateTo(view.heading, CUR.startPitch, 1600);
}

// =====================================================================================
//  Interaction: drag to look around (with momentum), wheel / pinch / buttons to zoom smoothly
// =====================================================================================
const pointers = new Map();
let dragStart = null, pinchStart = null, vel = 0, lastMoveT = 0, coasting = false;
stage.addEventListener('pointerdown', (e) => {
  if (Cam.on) return Cam.down(e);
  if (!CUR || flying || intro) return;
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) { dragStart = { x: e.clientX, y: e.clientY, h: view.heading, p: view.pitch, moved: false }; vel = 0; coasting = false; lastMoveT = performance.now(); }
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchStart = { dist: Math.hypot(a.x - b.x, a.y - b.y), hfov: view.hfov, cy: (a.y + b.y) / 2, eye: eyeTarget, mode: null }; }
  stage.classList.add('dragging');
});
stage.addEventListener('pointermove', (e) => {
  if (Cam.on) return Cam.move(e);
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2 && pinchStart) {
    const [a, b] = [...pointers.values()], dist = Math.hypot(a.x - b.x, a.y - b.y), dy = (a.y + b.y) / 2 - pinchStart.cy;
    // the first clear movement decides: fingers spreading = zoom, both fingers sliding vertically = fly (v3)
    if (!pinchStart.mode && (Math.abs(dist - pinchStart.dist) > 14 || Math.abs(dy) > 14)) pinchStart.mode = GLPano.ok && Math.abs(dy) > Math.abs(dist - pinchStart.dist) * 1.5 ? 'fly' : 'zoom';
    if (pinchStart.mode === 'zoom') setFov(pinchStart.hfov * pinchStart.dist / Math.max(20, dist), true);
    if (pinchStart.mode === 'fly') setEyeOffset(pinchStart.eye - dy * 12);
    return;
  }
  if (!dragStart) return;
  const p = cssSize().W / view.hfov;
  const dxp = e.clientX - dragStart.x, dyp = e.clientY - dragStart.y;
  if (Math.abs(dxp) + Math.abs(dyp) > 4) dragStart.moved = true;
  const now = performance.now(), dt = Math.max(6, now - lastMoveT); lastMoveT = now;
  const v = -(e.clientX - prev.x) / p / dt; vel = vel * 0.5 + v * 0.5;   // smoothed release velocity
  PanoCam.look(wrap(dragStart.h - dxp / p), clampPitch(dragStart.p + dyp / p));
  viewMoved();
});
function endPointer(e) {
  if (Cam.on) return Cam.up(e);
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchStart = null;
  if (pointers.size === 0) {
    stage.classList.remove('dragging');
    if (dragStart && !dragStart.moved) { closeGuess(); if (!scopeOn) hideInfo(); closeTune(); }
    if (dragStart && performance.now() - lastMoveT > 90) vel = 0;
    dragStart = null;
    if (!reduced && Math.abs(vel) > 0.0002) coasting = true;
  }
}
stage.addEventListener('pointerup', endPointer);
stage.addEventListener('pointercancel', endPointer);
stage.addEventListener('wheel', (e) => { e.preventDefault(); if (Cam.on) return Cam.zoom(Math.exp(-e.deltaY * 0.0015)); if (!flying) setFov(fovTarget * Math.exp(e.deltaY * 0.0015)); }, { passive: false });
$('z-in').onclick = () => setFov(fovTarget / 1.6);
$('z-out').onclick = () => setFov(fovTarget * 1.6);
// after a flick the view glides on and slows down; true while it still moves
function stepCoast(dt) {
  if (!coasting || dragStart) return false;
  PanoCam.look(wrap(view.heading + vel * dt), view.pitch); vel *= Math.exp(-dt / 260);
  if (Math.abs(vel) < 0.00003) coasting = false;
  return true;
}
function setFov(f, immediate) {
  PanoCam.zoomTo(f);
  if (immediate || reduced) { PanoCam.lens(fovTarget); viewMoved(); }
}
function animateTo(heading, pitch, dur = 1100) {
  const h0 = view.heading, p0 = view.pitch, dh = angDiff(heading, h0), t0 = performance.now();
  if (reduced) { PanoCam.look(heading, pitch); viewMoved(); return; }
  const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = easeIO(k);
    PanoCam.look(wrap(h0 + dh * e), p0 + (pitch - p0) * e); viewMoved(); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function onViewChanged() { viewMoved(); }
window.addEventListener('resize', () => { if (!CUR) return; resizeCanvases(); newGen(); viewMoved(); });
window.addEventListener('keydown', (e) => {
  if (!CUR || flying) return;
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  if ($('play').classList.contains('fade')) return;
  const p = 8 * Math.PI / 180;
  if (e.key === 'ArrowLeft') animateTo(wrap(view.heading - p), view.pitch, 420);
  if (e.key === 'ArrowRight') animateTo(wrap(view.heading + p), view.pitch, 420);
  if (e.key === 'ArrowUp' && e.shiftKey) { if (GLPano.ok) setEyeOffset(eyeTarget + 250); else flyStep(1); }
  if (e.key === 'ArrowDown' && e.shiftKey) { if (GLPano.ok) setEyeOffset(eyeTarget - 250); else flyStep(-1); }
  if (e.key === '+' || e.key === '=') setFov(fovTarget / 1.6);
  if (e.key === '-') setFov(fovTarget * 1.6);
});
// drag-to-fly: the handle's travel maps linearly to 0–5,000 m; a double-click or double-tap lands
(() => {
  const tr = $('fly-track'); let start = null, lastTap = 0;
  tr.addEventListener('pointerdown', (e) => {
    if (!CUR || intro) return;
    e.preventDefault(); e.stopPropagation(); tr.setPointerCapture(e.pointerId);
    const now = performance.now();
    if (now - lastTap < 320) { lastTap = 0; start = null; setEyeOffset(0); return; }
    lastTap = now; start = { y: e.clientY, eye: eyeTarget };
  });
  tr.addEventListener('pointermove', (e) => {
    if (!start) return;
    if (Math.abs(e.clientY - start.y) > 3) lastTap = 0;
    setEyeOffset(start.eye + (start.y - e.clientY) / flyTravel() * EYE_MAX);
  });
  const end = () => { start = null; };
  tr.addEventListener('pointerup', end); tr.addEventListener('pointercancel', end);
  tr.addEventListener('dblclick', (e) => { e.preventDefault(); setEyeOffset(0); });
  tr.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); e.stopPropagation(); setEyeOffset(eyeTarget + (e.key === 'PageUp' ? 1000 : 250)); }
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); e.stopPropagation(); setEyeOffset(eyeTarget - (e.key === 'PageDown' ? 1000 : 250)); }
    if (e.key === 'Home') { e.preventDefault(); setEyeOffset(0); }
  });
})();
$('fly-up').onclick = () => flyStep(1);
$('fly-down').onclick = () => flyStep(-1);

// ---------- sliders popover ----------
function closeTune() { tuneOn = false; $('tune').classList.add('off'); $('tune-btn').classList.remove('on'); $('play').classList.remove('tuning'); }
$('tune-btn').onclick = (e) => { e.stopPropagation(); tuneOn = !tuneOn; $('tune').classList.toggle('off', !tuneOn); $('tune-btn').classList.toggle('on', tuneOn); $('play').classList.toggle('tuning', tuneOn); };
const visFill = () => $('vis').style.setProperty('--fill', (($('vis').value - 20) / 210 * 100).toFixed(1) + '%');
function segInit(id, cur, onPick) {
  const el = $(id);
  const paint = (v) => el.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  paint(cur); el._paint = paint;
  el.querySelectorAll('button').forEach(b => b.onclick = () => { paint(b.dataset.v); onPick(b.dataset.v); });
}
let visT = null;
$('vis').value = PREFS.vis; $('vis-val').textContent = PREFS.vis + ' km'; visFill();
$('vis').addEventListener('input', () => {
  PREFS.vis = +$('vis').value; $('vis-val').textContent = PREFS.vis + ' km'; visFill(); savePrefs();
  if (GLPano.ok) { if (CUR) viewMoved(); return; }                  // v3: visibility is a uniform
  clearTimeout(visT); visT = setTimeout(() => { if (CUR && !flying) { newGen(); updateLabels(); } }, 160);
});
segInit('seg-theme', PREFS.theme, (v) => setAppTheme(v));
// owner, 13 Dec: peaks start named (All); the quiz is a round button in the corner that hides the names, tap again to show them
if (!PREFS.lv2) { PREFS.labels = 'all'; PREFS.lv2 = 1; savePrefs(); }   // one-time move off the old Quiz default
// the "Peaks named" count shows only during the quiz (owner, 19 Dec)
function paintQuizBtn() { const b = $('quiz-btn'), on = PREFS.labels === 'quiz'; $('pl-progress').parentElement.style.display = on ? '' : 'none'; if (!b) return; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'End the quiz and show the names' : 'Start the quiz'); }
function setLabels(v) { if (v !== 'quiz') PREFS.lastNames = v; PREFS.labels = v; savePrefs(); requestDraw(); paintQuizBtn(); }
// exploded mountain: the ground around this viewpoint in height bands (src/exploded.js). In the quiz only named
// peaks get a tag, so the view never gives a name away.
$('ex-btn').onclick = (e) => {
  e.stopPropagation(); if (!CUR) return;
  const d = CUR.def, solved = vpSolved(d.id), quiz = PREFS.labels === 'quiz';
  const tk = GameHooks.treks.find((t) => t.vp === d.id);   // the landing script owns the trek list
  Exploded.open({ host: $('play'), lat: d.lat, lon: d.lon, name: d.short || d.name,
    peaks: d.peaks.filter(([n]) => !quiz || solved[n] !== undefined).map(([name, lat, lon]) => ({ name, lat, lon })), trek: tk ? tk.dir : null,
    secret: quiz ? d.peaks.map(([n]) => n).filter((n) => solved[n] === undefined) : [] });
  try { Sound.tick(); } catch (err) {}
};
$('quiz-btn').onclick = () => { setLabels(PREFS.labels === 'quiz' ? (PREFS.lastNames || 'all') : 'quiz'); try { Sound.tick(); } catch (e) {} };
paintQuizBtn();
PREFS.ct = Object.assign({ dark: false, light: false }, PREFS.ct);
$('tune-btn').hidden = !LAB;   // the settings button: lab mode only (see LAB in pano.js)
segInit('seg-contours', contoursOn() ? 'on' : 'off', (v) => { PREFS.ct[PREFS.theme] = v === 'on'; savePrefs(); GLPano.art.contours = contoursOn(); applyMapContours(); requestDraw(); if (CUR && !flying) newGen(); });
// the moon / sun button: one switch for the map, the panorama and the chrome
function setAppTheme(v) {
  document.documentElement.setAttribute('data-pre', v === 'dark' ? 'dark' : 'light');
  PREFS.theme = v; PREFS.themePicked = true; savePrefs();
  $('seg-theme')._paint && $('seg-theme')._paint(v);
  GLPano.setTheme(v); GLPano.art.contours = contoursOn(); $('seg-contours')._paint && $('seg-contours')._paint(contoursOn() ? 'on' : 'off');
  applyTheme(); applyMapContours();   // each theme keeps its own Contours choice: show or hide the map's lines to match (round 5: they stayed as the other theme left them)
  if (CUR && !flying) newGen(); requestDraw();
  for (const b of document.querySelectorAll('.lp-theme')) paintThemeBtn(b);
}
// the panorama's button steps through the fly-through's three looks: paper -> dawn -> dark -> paper (the map's button
// stays a plain light / dark switch). Like the fly-through, it shows the look the next tap brings.
const SUN_SVG = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>';
const DAWN_SVG = '<svg viewBox="0 0 24 24"><path d="M2.5 18h19M6.5 15a5.5 5.5 0 0 1 11 0M12 4.5v3M4.6 8.6l1.8 1.8M19.4 8.6l-1.8 1.8"/></svg>';
const MOON_SVG = '<svg viewBox="0 0 24 24"><path d="M20 14.2A8 8 0 0 1 9.8 4a8 8 0 1 0 10.2 10.2z"/></svg>';
const panoLook = () => PREFS.theme === 'dark' ? 'dark' : panoLightLook();
function cyclePanoLook() {
  const next = { paper: 'dawn', dawn: 'dark', dark: 'paper' }[panoLook()];
  if (next !== 'dark') setPanoLightLook(next);
  setAppTheme(next === 'dark' ? 'dark' : 'light');
}
function paintThemeBtn(b) {
  if (b.id === 'theme-btn') {
    const next = { paper: 'dawn', dawn: 'dark', dark: 'paper' }[panoLook()], name = { paper: 'Paper look', dawn: 'Dawn look', dark: 'Dark mode' }[next];
    b.innerHTML = next === 'dark' ? MOON_SVG : next === 'dawn' ? DAWN_SVG : SUN_SVG;
    b.setAttribute('aria-label', 'Switch to ' + name.toLowerCase()); b.title = name; b.dataset.look = panoLook();
    b.setAttribute('aria-pressed', PREFS.theme === 'dark'); return;
  }
  const dark = PREFS.theme === 'dark';
  b.innerHTML = dark ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M20 14.2A8 8 0 0 1 9.8 4a8 8 0 1 0 10.2 10.2z"/></svg>';
  b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode'); b.title = dark ? 'Light mode' : 'Dark mode';
  b.setAttribute('aria-pressed', dark);
}
function applyTheme() {
  document.body.dataset.theme = PREFS.theme;
  document.querySelector('meta[name=theme-color]') && document.querySelector('meta[name=theme-color]').setAttribute('content', TH().bg);
  try { applyMapTheme(); } catch (e) {}   // the map may not exist yet; it themes itself on load
}
document.body.dataset.theme = PREFS.theme;
document.body.dataset.style = PREFS.style; GLPano.style = PREFS.style;
if (GLPano.init($('gl'))) { $('play').classList.add('gl'); GLPano.setTheme(PREFS.theme); GLPano.art.contours = contoursOn(); }
// context restored: rebuild the mesh from the workers (they keep the terrain), then redraw
GLPano.onRestore = (had) => {
  if (!had || !CUR || !workers.length) return;
  buildMesh().then((m) => { if (GLPano.ok && CUR) { GLPano.setTheme(PREFS.theme); GLPano.setMesh(m); requestDraw(); viewMoved(); } });
};
// the context never came back: the v2.4 strip renderer takes over for the rest of the session
GLPano.onGiveUp = () => {
  $('play').classList.remove('gl'); PanoCam.resetEye(); flyIdx = 0; GLPano.sweep = null;
  if (CUR && workers.length) { resizeCanvases(); newGen(); viewMoved(); }
  updateFlyUI();
};
