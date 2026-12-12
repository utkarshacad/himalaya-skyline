// Builds the HTML for one 1200x630 link-preview card. Pure function: (style, data) -> html string.
// data: { kind: 'home'|'vp', title, line, caption, sub, photo (data URL), topo, dot: [x,y] in topo px, elev }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FONTS = 'https://fonts.googleapis.com/css2?family=Forum&family=Pinyon+Script&family=JetBrains+Mono:wght@400;500&display=block';
const GRAIN = `<svg class="grain" width="1200" height="630"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .18  0 0 0 0 .2  0 0 0 0 .25  0 0 0 .55 0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>`;
const INKWASH = `<svg width="0" height="0" style="position:absolute"><filter id="ink" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values=".18"/><feComponentTransfer><feFuncR type="gamma" exponent=".85" amplitude="1.04" offset=".02"/><feFuncG type="gamma" exponent=".85" amplitude="1.04" offset=".02"/><feFuncB type="gamma" exponent=".85" amplitude="1.06" offset=".03"/></feComponentTransfer></filter></svg>`;
const BASE = `*{box-sizing:border-box;margin:0}html,body{width:1200px;height:630px;overflow:hidden}
body{background:#f6f3ec;color:#2f3540;position:relative;font-family:Forum,serif}
.grain{position:absolute;inset:0;opacity:.16;mix-blend-mode:multiply;pointer-events:none;z-index:9}
h1{font:400 92px/1 Forum,serif;letter-spacing:.12em;text-transform:uppercase;white-space:nowrap}
.line{font:400 46px/1.1 "Pinyon Script",cursive;color:#7a6f63}
.cap{font:400 15px/1.7 "JetBrains Mono",monospace;letter-spacing:.08em;color:#6b7380;text-transform:uppercase}
.cap b{font-weight:500;color:#2f3540}.cap i{font-style:normal;color:#b8734a}
.dotc{width:9px;height:9px;border-radius:50%;background:#b8734a;display:inline-block;vertical-align:middle;margin-right:12px}`;

function contours(topo, opts) {
  const ks = Object.keys(topo.levels).map(Number).sort((a, b) => a - b);
  return ks.map((k, i) => {
    const t = i / (ks.length - 1);
    const sw = 0.45 + t * 0.55, a = 0.07 + t * 0.3;
    const fill = i === ks.length - 1 ? 'rgba(255,255,255,.75)' : i === ks.length - 2 ? 'rgba(255,255,255,.35)' : 'none';
    return topo.levels[k].map(d => `<path d="${d}" fill="${fill}" stroke="rgba(47,53,64,${a.toFixed(2)})" stroke-width="${(sw / opts.scale).toFixed(2)}" stroke-linejoin="round"/>`).join('');
  }).join('');
}

function ink(d) {
  // the whole range as real contour lines (the loader's data), a copper dot on the viewpoint
  const s = d.kind === 'home' ? 1.12 : 1.45;
  const [cx, cy] = d.kind === 'home' ? [500, 300] : d.dot;
  // home: the whole arc sits low, under the title; viewpoint: the dot sits right of centre
  const tx = d.kind === 'home' ? 600 - cx * s : 850 - cx * s, ty = d.kind === 'home' ? 380 - cy * s : 330 - cy * s;
  const dot = d.kind === 'vp' ? `<circle cx="${d.dot[0]}" cy="${d.dot[1]}" r="${16 / s}" fill="none" stroke="#b8734a" stroke-width="${1.2 / s}" opacity=".7"/><circle cx="${d.dot[0]}" cy="${d.dot[1]}" r="${5 / s}" fill="#b8734a"/>` : '';
  const map = `<svg width="1200" height="630" style="position:absolute;inset:0"><defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f6f3ec" stop-opacity="0"/><stop offset="1" stop-color="#f6f3ec"/></linearGradient>
  <radialGradient id="glow" cx="${d.kind === 'home' ? .5 : .69}" cy=".55" r=".6"><stop offset="0" stop-color="#e7eef5"/><stop offset=".6" stop-color="#efeae0" stop-opacity=".6"/><stop offset="1" stop-color="#f6f3ec" stop-opacity="0"/></radialGradient></defs>
  <linearGradient id="veil" x1="0" x2="${d.kind === 'home' ? 0 : 1}" y1="0" y2="${d.kind === 'home' ? 1 : 0}"><stop offset="0" stop-color="#f6f3ec" stop-opacity=".97"/><stop offset="${d.kind === 'home' ? .36 : .38}" stop-color="#f6f3ec" stop-opacity=".9"/><stop offset="${d.kind === 'home' ? .62 : .62}" stop-color="#f6f3ec" stop-opacity="0"/></linearGradient></defs>
  <rect width="1200" height="630" fill="url(#glow)"/><g transform="translate(${tx} ${ty}) scale(${s})">${contours(d.topo, { scale: s })}</g><rect width="1200" height="630" fill="url(#veil)"/>
  <g transform="translate(${tx} ${ty}) scale(${s})">${dot}</g></svg>`;
  const text = d.kind === 'home'
    ? `<div style="position:absolute;left:0;right:0;top:64px;text-align:center;z-index:3"><h1 style="font-size:104px">${esc(d.title)}</h1><p class="line" style="margin-top:14px">${esc(d.line)}</p></div>
       <div class="cap" style="position:absolute;left:56px;bottom:40px;z-index:3"><span class="dotc"></span>${d.caption}</div>
       <div class="cap" style="position:absolute;right:56px;bottom:40px;z-index:3">${esc(d.sub)}</div>`
    : `<div style="position:absolute;left:64px;top:92px;width:560px;z-index:3"><div class="cap"><i>${esc(d.tag)}</i></div><h1 style="font-size:${d.title.length > 12 ? 70 : 84}px;margin-top:18px;white-space:normal;line-height:1.02">${esc(d.title)}</h1><p class="line" style="margin-top:16px;font-size:40px">${esc(d.line)}</p></div>
       <div class="cap" style="position:absolute;left:64px;bottom:44px;z-index:3">${d.caption}</div>
       <div class="cap" style="position:absolute;right:56px;top:44px;z-index:3;color:#8d94a0">Himalaya Skyline</div>`;
  return `<style>${BASE}</style>${map}${text}`;
}

function postcard(d) {
  // ink-washed photograph as a postcard on paper, with a copper stamp
  return `<style>${BASE}
  .ph{position:absolute;right:48px;top:48px;width:600px;height:534px;overflow:hidden;border-radius:3px;box-shadow:0 0 0 10px #fbf9f4,0 0 0 11px rgba(47,53,64,.16),0 30px 60px -30px rgba(47,53,64,.35);transform:rotate(1.2deg)}
  .ph img{width:100%;height:100%;object-fit:cover;filter:url(#ink) contrast(1.02)}
  .ph:before{content:"";position:absolute;inset:0;z-index:1;background:rgba(246,243,236,.28)}
  .ph:after{content:"";position:absolute;inset:0;z-index:2;mix-blend-mode:multiply;background:linear-gradient(180deg,rgba(200,215,230,.55),rgba(226,219,234,.35) 45%,rgba(244,226,212,.45))}
  .stamp{position:absolute;right:30px;top:24px;z-index:4;width:112px;height:126px;background:#fbf9f4;transform:rotate(5deg);box-shadow:0 0 0 4px #fbf9f4,0 0 0 5px rgba(47,53,64,.2);display:grid;place-items:center;text-align:center;padding:8px}
  .stamp b{font:400 30px/1 Forum,serif;color:#b8734a;display:block}.stamp small{font:500 10px/1.3 "JetBrains Mono",monospace;letter-spacing:.12em;color:#5f6774;text-transform:uppercase}</style>${INKWASH}
  <div class="ph"><img src="${d.photo}"></div><div class="stamp"><div><b>${esc(d.stampBig)}</b><small>${esc(d.stampSmall)}</small></div></div>
  <div style="position:absolute;left:64px;top:0;bottom:0;width:470px;display:flex;flex-direction:column;justify-content:center;z-index:3">
    <div class="cap"><i>${esc(d.tag)}</i></div>
    <h1 style="font-size:${d.title.length > 10 ? 60 : 74}px;white-space:normal;line-height:1.04;margin-top:18px">${esc(d.title)}</h1>
    <p class="line" style="margin-top:18px;font-size:40px">${esc(d.line)}</p>
    <div class="cap" style="margin-top:42px"><span class="dotc"></span>${d.caption}</div></div>`;
}

function windowSeat(d) {
  // the cabin window from the landing, on a pale cabin wall; the view inside is the photograph
  return `<style>${BASE}
  body{background:radial-gradient(120% 90% at 70% 40%,#fbf9f4,#ece6db 70%,#e2dbd0)}
  .win{position:absolute;left:${d.kind === 'home' ? 760 : 770}px;top:40px;width:330px;height:550px;border-radius:150px/170px;overflow:hidden;
    box-shadow:0 0 0 16px #f1ece3,0 0 0 17px rgba(47,53,64,.1),0 0 0 34px #e9e3d8,0 24px 50px 20px rgba(47,53,64,.12),inset 0 0 40px rgba(47,53,64,.35)}
  .win img{width:100%;height:100%;object-fit:cover;filter:url(#ink) contrast(1.03) blur(.4px);transform:scale(1.08)}
  .win:after{content:"";position:absolute;inset:0;background:linear-gradient(160deg,rgba(255,255,255,.35),rgba(255,255,255,0) 35%),linear-gradient(180deg,rgba(200,215,230,.35),rgba(244,226,212,.35));mix-blend-mode:screen}</style>${INKWASH}
  <div class="win"><img src="${d.photo}"></div>
  <div style="position:absolute;left:72px;top:0;bottom:0;width:620px;display:flex;flex-direction:column;justify-content:center;z-index:3">
    ${d.tag ? `<div class="cap" style="margin-bottom:18px"><i>${esc(d.tag)}</i></div>` : ''}
    <h1 style="font-size:${d.kind === 'home' ? 96 : d.title.length > 12 ? 62 : 78}px;white-space:normal;line-height:1.04">${esc(d.title)}</h1>
    <p class="line" style="margin-top:18px">${esc(d.line)}</p></div>
  <div class="cap" style="position:absolute;left:72px;bottom:40px;z-index:3"><span class="dotc"></span>${d.caption}</div>`;
}

module.exports = function card(style, d) {
  let body = { ink, postcard, window: windowSeat }[style](d);
  if (style !== 'ink' && d.credit) body += `<div style="position:absolute;right:20px;bottom:10px;z-index:5;font:400 10px/1 'JetBrains Mono',monospace;color:#9aa0a8;letter-spacing:.04em">Photo ${esc(d.credit)}</div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"></head><body>${body}${GRAIN}</body></html>`;
};
