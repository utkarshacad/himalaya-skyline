// How long each step of a painting took on this device (?paint, a test version): a small note at the top, gone with a tap.
const PaintTimes = (() => {
  const STEPS = [['tiles', 'fine ground here'], ['land', 'land shape'], ['light', 'sun and shade'], ['dive', 'you arrived'], ['rough', 'first picture'], ['sharp', 'fully sharp']];
  function start(paint) {
    const box = document.createElement('button'); box.id = 'painttimes'; box.type = 'button'; box.hidden = true; box.setAttribute('aria-label', 'Painting times. Tap to hide');
    box.style.cssText = `position:absolute;z-index:17;right:12px;top:calc(96px + env(safe-area-inset-top,0px));padding:8px 11px;border:0;border-radius:12px;text-align:left;
      font:600 12px/1.45 system-ui,sans-serif;color:var(--c-ink);background:var(--c-paper);opacity:.9;white-space:pre`;
    box.onclick = () => { box.hidden = true; }; box.addEventListener('pointerdown', (e) => e.stopPropagation()); $('play').append(box);
    paint.onTime = (t) => { box.hidden = false; box.textContent = ['Seconds since you chose it',
      ...STEPS.filter(([k]) => k in t).sort((a, b) => t[a[0]] - t[b[0]]).map(([k, n]) => `${(t[k] / 1000).toFixed(1).padStart(5)}  ${n}`)].join('\n'); };
  }
  return { start };
})();
