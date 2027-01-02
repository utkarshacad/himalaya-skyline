// The sun on its arc, for the painted panorama (?paint, a test version): pull it and the light goes from dawn to dusk over the finished
// painting. Nothing moves by itself. A plain range input lies over the drawing, so fingers, mouse and keys all work.
const PaintSun = (() => {
  // the ends of the day, where the light changes fast, get more of the arc than noon
  const hourOf = (t) => (t < .30 ? 6.45 + 1.75 * t / .30 : t < .66 ? 8.2 + 7.6 * (t - .30) / .36 : 15.8 + 2.4 * (t - .66) / .34);
  const placeOf = (h) => (h < 8.2 ? (h - 6.45) / 1.75 * .30 : h < 15.8 ? .30 + (h - 8.2) / 7.6 * .36 : .66 + (h - 15.8) / 2.4 * .34);
  const clock = (h) => { const m = Math.round(h * 12) * 5; return `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`; };
  const CSS = `#sunarc { position: absolute; z-index: 16; left: 50%; bottom: calc(92px + env(safe-area-inset-bottom, 0px)); width: 210px; height: 58px; margin-left: -105px; transition: opacity .3s; }
    #sunarc[hidden], #play:is(.cam, .dusk) #sunarc { display: none; }
    #play:is(.intro, .fade) #sunarc, #info:not(.off) ~ #sunarc { opacity: 0; pointer-events: none; }
    #sunarc svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
    #sunarc path { fill: none; stroke-linecap: round; }
    #sunarc output { position: absolute; left: 0; right: 0; bottom: 4px; text-align: center; font-size: 13px; font-weight: 600; color: var(--c-ink);
      text-shadow: 0 0 3px var(--c-paper), 0 0 6px var(--c-paper), 0 0 10px var(--c-paper); pointer-events: none; }
    #sunarc input { position: absolute; inset: -6px -14px; width: calc(100% + 28px); height: calc(100% + 12px); margin: 0; opacity: 0; cursor: grab; touch-action: none; }
    #sunarc input:focus-visible ~ svg circle { stroke-width: 4; }`;
  // the painter counts in sun time (noon: the sun due south); the clock shows the time people there have, on 22 September
  let shift = 0;
  const local = () => { const v = Warm.job ? Warm.job.def : CUR && CUR.def; if (!v) return 0;
    const z = v.zone ? v.zone[1] : /Nepal/.test(v.state || '') ? 5.75 : 5.5; return z - v.lon / 15 - .121; };
  let paint = null, box = null, input = null;
  // the arc in the drawing's own numbers: a parabola from (12, 48) over (105, 8) to (198, 48)
  const spot = (t) => [12 + 186 * t, 48 - 160 * t * (1 - t)];
  function show(t) {
    const h = hourOf(t), [x, y] = spot(t), c = box.querySelector('circle'), text = clock(h + shift);
    c.setAttribute('cx', x); c.setAttribute('cy', y); box.querySelector('output').textContent = text; input.setAttribute('aria-valuetext', text);
    paint.set(h); requestDraw();
  }
  function set(h) { input.value = Math.round(placeOf(h) * 1000); show(placeOf(h)); }
  function start(p) {
    paint = p; const css = document.createElement('style'); css.textContent = CSS; document.head.append(css);
    box = document.createElement('div'); box.id = 'sunarc'; box.hidden = true;
    const d = 'M12 48Q105 -32 198 48';
    box.innerHTML = `<input type="range" min="0" max="1000" aria-label="Time of day"><svg viewBox="0 0 210 58" aria-hidden="true">
      <path d="${d}" stroke="var(--c-paper)" stroke-width="5" opacity=".75"/>
      <path d="${d}" stroke="var(--c-ink)" stroke-width="1.4"/><circle r="11" fill="var(--c-paper-high)" stroke="var(--c-copper)" stroke-width="2.5"/></svg><output></output>`;
    input = box.querySelector('input'); input.oninput = () => { PaintPath.pull(); show(input.value / 1000); };
    input.addEventListener('pointerdown', (e) => { e.stopPropagation(); PaintPath.pull(true); });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel']) input.addEventListener(end, () => PaintPath.pull(false));
    $('play').append(box); set(9.25); p.onHour = (h) => { shift = local(); set(h); };
  }
  // only while the painting is on the screen; called for every frame GLPano draws
  function shown(on) { if (box && box.hidden === on) box.hidden = !on; }
  return { start, set, shown, hour: (clock) => clock - shift };   // hour: the painter's hour for a time on the clock there
})();
