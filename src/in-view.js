// What can I see? (owner, 27 Dec 2026): a list of the mountains in view, the highest first. A tap turns the panorama to one,
// its wing flies there (src/peak-fly.js). It is closed again by the choice, so it never stays over the mountains.
// A tap on a mountain itself, not only on its name, opens its card: InView.tap, asked by the panorama's own taps (src/pano-ui.js).
// In the quiz a peak that is not named yet has no name and no height here either, and the list goes by direction.
const InView = (() => {
  const MOST = 40, SAME = 1200, REACH = 80;               // rows; tops nearer to each other than this are one (m); px from a top that still mean it
  const el = document.createElement('div'); el.id = 'inview'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Mountains in view');
  const btn = document.createElement('button'); btn.className = 'rb'; btn.id = 'inview-btn'; btn.type = 'button'; btn.title = 'What can I see?';
  btn.setAttribute('aria-label', 'What can I see?'); btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 11.5 7.6 4l2.6 4 1.7-2.4 3.6 5.9"/><path d="M3.5 16h17M3.5 20.5h11"/></svg>';
  const WING = '<svg viewBox="0 0 24 24"><path d="M20.5 3.5 3.5 10.6l6.6 3.1 3.2 6.8z"/><path d="m10.1 13.7 4.6-4.6"/></svg>';
  const quiz = () => PREFS.labels === 'quiz';
  const hidden = (p) => quiz() && vpSolved(CUR.def.id)[p.name] === undefined;

  // every mountain with a name that can be seen, no top twice (a mountain can have several names in OpenStreetMap)
  function seen() {
    const maxD = PREFS.vis * 1000, out = CUR.peaks.filter((p) => p.visible && p.d < maxD);
    const near = (a, b) => Math.hypot(a.d - b.d, angDiff(a.az, b.az) * a.d) < SAME;
    if (!quiz()) for (const n of CUR.more || []) if (out.length < MOST && n.d < maxD && !out.some((p) => near(p, n))) out.push(n);
    return quiz() ? out.sort((a, b) => wrap(a.az) - wrap(b.az)) : out.sort((a, b) => b.h - a.h);
  }

  function row(p) {
    const el = (tag) => document.createElement(tag), no = hidden(p);
    const r = el('div'), b = el('button'), dir = el('i'), nm = el('b'), s = el('small');
    r.className = 'iv-row'; b.type = 'button'; dir.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M6.5 9.5 12 4l5.5 5.5"/></svg>';
    dir.style.transform = `rotate(${Math.round(angDiff(p.az, view.heading) * 180 / Math.PI)}deg)`;     // which way to turn, straight up is ahead
    nm.textContent = no ? 'Not named yet' : p.name;
    s.textContent = [!no && p.h ? `${fmt(p.h)} m` : '', `${p.d < 9950 ? (p.d / 1000).toFixed(1) : fmt(p.d / 1000)} km`, dirWord(p.az)].filter(Boolean).join(' · ');
    b.append(dir, nm, s); b.onclick = () => look(p); r.append(b);
    if (!no && PeakFly.can(p)) {
      const f = el('button'); f.type = 'button'; f.className = 'iv-fly'; f.innerHTML = WING; f.title = `Fly to ${p.name}`; f.setAttribute('aria-label', f.title);
      f.onclick = () => { close(); PeakFly.to(p); }; r.append(f);
    }
    return r;
  }
  function look(p) {
    close(); const top = p.crest || { d: p.d, h: p.hs };
    animateTo(p.az, clampPitch(Math.atan2(top.h - top.d * top.d * CURV - curEye(), top.d) * 0.6), 1100);
    if (hidden(p)) openGuess(p); else showPeakInfo(p);
  }
  function open() {
    if (!CUR || intro || flying) return;
    closeGuess(); closeTune(); hideInfo();
    const list = seen(), from = PeakFly.from; el.innerHTML = '';
    const head = document.createElement('p'); head.textContent = list.length ? `${list.length} mountain${list.length > 1 ? 's' : ''} in view` : 'No mountain with a name in view'; el.append(head);
    if (from) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'iv-back';
      b.textContent = quiz() ? 'Fly back' : `Fly back to ${from.short || from.name}`;                  // that top can be a question from here
      b.onclick = () => { close(); PeakFly.home(); }; el.append(b);
    }
    const rows = document.createElement('div'); rows.className = 'iv-rows'; rows.append(...list.map(row)); el.append(rows);
    el.hidden = false; btn.classList.add('on'); btn.setAttribute('aria-expanded', 'true');
    const first = el.querySelector('.iv-row button'); if (first) first.focus({ preventScroll: true });
  }
  function close() {
    if (el.hidden) return; if (el.contains(document.activeElement)) btn.focus({ preventScroll: true });
    el.hidden = true; btn.classList.remove('on'); btn.setAttribute('aria-expanded', 'false');
  }
  // a touch or a press anywhere else closes it, so it never stands over a view that moves; on the picture that touch is used up
  let shut = false;
  for (const t of ['pointerdown', 'click']) document.addEventListener(t, (e) => {
    if (t === 'pointerdown') shut = false;
    if (el.hidden || el.contains(e.target) || btn.contains(e.target)) return;
    shut = t === 'pointerdown'; close();
  }, true);

  // the mountain under a tap at x, y: the nearest top above it or beside it, as long as the ground there is as far as the mountain
  function at(x, y) {
    const { W, H } = cssSize(), p0 = W / view.hfov, d = depthAtAng(G, view.heading + (x - W / 2) / p0, view.pitch + (H / 2 - y) / p0);
    if (d === Infinity) return null;                       // the sky
    let best = null, near = 1;
    for (const p of CUR.peaks.filter((q) => q.visible).concat(quiz() ? [] : (CUR.more || []).filter((n) => n.on))) {
      if (p.d > PREFS.vis * 1000 || hidden(p)) continue;
      const pr = projectPeak(p), dx = Math.abs(pr.x - x), dy = y - pr.y; if (dx > REACH || dy < -14 || dy > REACH * 2.5) continue;
      if (d === d && Math.abs(d - p.d) > Math.max(2500, p.d * 0.3)) continue;
      const k = (dx + Math.max(0, dy) * 0.4) / (REACH * 2); if (k < near) { near = k; best = p; }
    }
    return best;
  }
  function tap(e) {                                        // true when the tap was meant for the list or a mountain
    if (shut) { shut = false; return true; }
    if (!CUR || scopeOn || !e || e.type !== 'pointerup') return false;
    const b = stage.getBoundingClientRect(), p = at(e.clientX - b.left, e.clientY - b.top);
    if (!p || p === infoPeak) return false;
    showPeakInfo(p); return true;
  }
  btn.onclick = (e) => { e.stopPropagation(); if (el.hidden) open(); else close(); };
  el.addEventListener('keydown', (e) => { if (e.key.startsWith('Arrow')) e.stopPropagation(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.hidden) { e.stopPropagation(); close(); } }, true);
  GameHooks.goHome.push(close);
  document.querySelector('#play .c-br').prepend(btn); $('play').append(el);
  return { open, close, tap, at, seen };
})();
