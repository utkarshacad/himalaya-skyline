// The "last light" title card (owner's pick 8C, Dec 2026): a dark aircraft cabin, one angled window, golden light outside.
// The warm glow around the window is drawn in the scene and again in the text layer, where it lands on top of the
// finished frame: that second, unblurred pass is what gives the picked version its golden air.
// card(d, mode) -> html. The page is screenshotted three times (mode scene | mask | text) and film.js turns the three into
// one photographic frame: the cabin far out of focus, only the view sharp, then halation, grade, lens and grain.
// d: { title, tag?, line, caption, credit?, photo (data URL), img: {w,x,y} placement in the pane, warm (pane filter strength 0..1) }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FONTS = 'https://fonts.googleapis.com/css2?family=Forum&family=Pinyon+Script&family=JetBrains+Mono:wght@400;500&display=block';
const CSS = `*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;position:relative;background:#121315;color:#ece6dc}
.wall{position:absolute;inset:0;background:radial-gradient(90% 120% at 30% 50%,#26272b 0%,#18191c 45%,#0d0e10 100%)}
h1{font:400 84px/1.04 Forum,serif;letter-spacing:.12em;text-transform:uppercase;color:#ece6dc}
.line{font:400 44px/1.1 "Pinyon Script",cursive;color:#c9bfb1;margin-top:14px}
.cap{font:400 13.5px/1.7 "JetBrains Mono",monospace;letter-spacing:.09em;color:#8d867c;text-transform:uppercase}.cap b{font-weight:500;color:#d8d1c6}.cap i{font-style:normal;color:#cf8f66}
.tag{margin-bottom:16px}
.dot{width:8px;height:8px;border-radius:50%;background:#cf8f66;display:inline-block;margin-right:12px;vertical-align:middle;box-shadow:0 0 10px #cf8f66}
.credit{position:absolute;right:22px;bottom:12px;font:400 10px/1 "JetBrains Mono",monospace;color:#6f6a63;letter-spacing:.04em}
.stage{position:absolute;left:0;top:0;width:1200px;height:630px;perspective:1300px;transform-style:preserve-3d}
.win{position:absolute;transform-style:preserve-3d}
.pane{position:absolute;overflow:hidden;background:#7d9ac0}.pane img{position:absolute;max-width:none}
.glass{position:absolute;inset:0;background:linear-gradient(120deg,rgba(255,255,255,.16),rgba(255,255,255,0) 28%,rgba(255,255,255,0) 72%,rgba(255,255,255,.07));box-shadow:inset 0 0 40px rgba(10,20,40,.45)}
body.mask *{visibility:hidden}body.mask{background:#000}body.mask .wall{display:none}
body.mask .pane{visibility:visible;background:#fff!important}body.mask .pane *{visibility:hidden}
body.text{background:transparent}body.text .wall,body.text .stage,body.text .fx{display:none}
body.scene .txt{display:none}`;

// an aircraft window turned away from the seat; the frame is a stack of rings, so turning it shows the moulded tunnel
function win({ x, y, w, h, rot, img, photo, filter, depth = 64 }) {
  const t = Math.round(w * .085), pw = w - 2 * t, ph = h - 2 * t;
  const R = (ww, hh) => `${Math.round(ww * .46)}px/${Math.round(hh * .34)}px`;
  let rings = '';
  for (let i = 0, N = 18; i < N; i++) {
    const k = i / (N - 1), c = [150 - k * 110, 140 - k * 104, 124 - k * 94].map(Math.round);
    rings += `<div style="position:absolute;left:${t}px;top:${t}px;width:${pw}px;height:${ph}px;border-radius:${R(pw, ph)};box-shadow:0 0 0 ${2 + Math.round(k * 3)}px rgb(${c});transform:translateZ(${-k * depth}px)"></div>`;
  }
  return `<div class="stage" style="perspective-origin:${x + w / 2}px ${y + h / 2}px;z-index:1">
  <div class="win" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform:rotateY(${rot}deg)">
   <div class="pane" style="left:${t}px;top:${t}px;width:${pw}px;height:${ph}px;border-radius:${R(pw, ph)};transform:translateZ(${-depth}px)">
     <img src="${photo}" style="width:${img.w * pw}px;left:${img.x * pw}px;top:${img.y * ph}px;filter:${filter}"><div class="glass"></div></div>
   ${rings}
   <div style="position:absolute;inset:0;border-radius:${R(w, h)};box-shadow:inset 0 0 0 ${t}px #1e1f22,inset 0 0 0 ${t + 2}px rgba(200,190,170,.25)"></div>
  </div></div>`;
}

module.exports = function card(d, mode = 'scene') {
  const warm = d.warm || 0;
  const filter = warm ? `sepia(${.5 * warm}) saturate(${1 + .35 * warm}) hue-rotate(${-8 * warm}deg) brightness(${1 - .05 * warm}) contrast(1.03)` : 'none';
  const long = d.title.length > 11;
  return `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>${CSS}</style></head><body class="${mode}"><div class="wall"></div>
  <div class="glow" style="position:absolute;left:400px;top:-160px;width:920px;height:920px;border-radius:50%;background:radial-gradient(closest-side,rgba(230,170,110,.26),rgba(0,0,0,0))"></div>
  ${win({ x: 640, y: 30, w: 450, h: 590, rot: -30, img: d.img, photo: d.photo, filter })}
  <div class="txt" style="position:absolute;left:70px;top:${d.tag ? 150 : 190}px;width:560px;z-index:10">
    ${d.tag ? `<div class="cap tag"><i>${esc(d.tag)}</i></div>` : ''}<h1 style="font-size:${long ? 66 : 84}px">${esc(d.title)}</h1><p class="line">${esc(d.line)}</p></div>
  <div class="txt cap" style="position:absolute;left:70px;bottom:40px;z-index:10"><span class="dot"></span>${d.caption}</div>
  ${d.credit ? `<div class="txt credit">Photo ${esc(d.credit)}</div>` : ''}
  </body></html>`;
};
