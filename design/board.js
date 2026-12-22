// The living visual board (design/board.html). Each part sits in its own frame, so the game's rules for the screen size,
// the theme and fixed panels act exactly as in the game. Tweaks are a draft: they are kept in this browser and laid over the
// style sheets, never written to them. "Copy my changes" turns the draft into a list to apply to design/tokens.json and css/.
'use strict';
const $ = (id) => document.getElementById(id);
const make = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

const SCREEN = { desk: [1280, 800], phone: [390, 844] };
// part: name in board-parts.json. back: the still behind it. crop: show only this much of the screen, at real size.
const WALL = [
  ['Whole screens', 'The four places in the game, with everything that sits on them.', [
    { part: 'cabin', back: 'cabin', name: 'Title screen', once: true }, { part: 'map', back: 'map', name: 'Map' }, { part: 'pano', back: 'pano', name: 'Panorama' }, { part: 'sheets', back: 'sheets', name: 'Exploded view' }]],
  ['Postcards', 'What opens when you tap a place or a trek.', [
    { part: 'card', back: 'map', crop: '#lp-card', name: 'A place' }, { part: 'card-won', back: 'map', crop: '#lp-card', name: 'Badge earned' },
    { part: 'card-flyin', back: 'map', crop: '#lp-card', name: 'A place with a film' }, { part: 'card-trek', back: 'map', crop: '#lp-card', name: 'A trek' }]],
  ['Lists', 'Small panels that open on the map.', [
    { part: 'treks', back: 'map', crop: '#lp-treks', name: 'Treks' }, { part: 'keys', back: 'map', crop: '#lp-keys', name: 'Keyboard help' }]],
  ['Peaks', 'Tapping a peak, and looking through the telescope.', [
    { part: 'info', back: 'pano', crop: '#info', name: 'Peak facts' }, { part: 'scope', back: 'pano', name: 'Telescope' }]],
  ['Quiz', 'From the first question mark to the last answer.', [
    { part: 'quiz', back: 'pano', name: 'Quiz on' }, { part: 'guess', back: 'pano', crop: '#guess', name: 'Asking' }, { part: 'guess-list', back: 'pano', crop: '#guess', name: 'Typing' },
    { part: 'guess-wrong', back: 'pano', crop: '#guess', name: 'Wrong answer' }, { part: 'guess-hint', back: 'pano', crop: '#guess', name: 'Hint' }, { part: 'done', back: 'pano', crop: '#done', name: 'All named' }]],
  ['Settings and messages', '', [
    { part: 'tune', back: 'pano', crop: '#tune', name: 'View settings (test mode)' }, { part: 'loader', back: 'pano', crop: '#loader', name: 'Loading' }, { part: 'fail', back: 'pano', crop: '#fail', name: 'No connection' }]],
];

// ---------- the draft ----------
// tokens: { 'color:copper': '#…', 'color:light.ink': '#…', 'font:display': 'Cinzel', 'track': '0.1em', 'ease': 'cubic-bezier(…)' }
// rules: { 'css/landing.css|<media>|<selector>|<property>': { from, to } }
const KEY = 'hs-board-draft', EMPTY = '{"tokens":{},"rules":{}}';
let draft = JSON.parse(EMPTY), past = [], comparing = false;
try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.tokens && d.rules) draft = d; } catch (e) { /* no storage: the draft lives until the page closes */ }
let lastEdit = '';
// one slider drag is one step back: a repeated edit of the same thing joins the one before it
function edit(what, change) {
  if (what !== lastEdit) { past.push(JSON.stringify(draft)); if (past.length > 100) past.shift(); lastEdit = what; }
  change(draft); if (comparing) compare(false); applied();
}
function applied() { try { localStorage.setItem(KEY, JSON.stringify(draft)); } catch (e) { /* as above */ } paint(); listChanges(); }

// ---------- tokens ----------
let TOKENS = null, PARTS = null;   // design/tokens.json as saved, design/board-parts.json
const SHADES = { paper: 'Paper', paperHigh: 'Card paper', ink: 'Ink', ink2: 'Soft ink', ink3: 'Faint ink' };
const COPPER = { copper: 'Copper', copperLift: 'Copper on dark', copperDeep: 'Copper for small words' };
const themeKey = { light: 'inkmist', dark: 'noir' };
const themeOf = (T, t) => (t === 'dark' ? T.color.themes.noir.options[T.decisions.dark] : T.color.themes.inkmist);
const nums = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
// a colour also lives inside see-through values ("rgba(246,243,236,.88)"): every use of the old one in `node` becomes the new one
function recolour(node, from, to) {
  for (const k in node) {
    const v = node[k];
    if (v && typeof v === 'object') recolour(v, from, to);
    else if (typeof v === 'string' && k[0] !== '_') node[k] = v.toLowerCase() === from ? to : v.replace(`rgba(${nums(from)},`, `rgba(${nums(to)},`);
  }
}
const savedColour = (id) => (id in COPPER ? TOKENS.color[id].value : themeOf(TOKENS, id.split('.')[0])[id.split('.')[1]]).toLowerCase();
function tokensNow() {
  const T = JSON.parse(JSON.stringify(TOKENS)), t = draft.tokens;
  // the new values are only put in after every old one is found, so swapping two colours works
  const jobs = Object.keys(t).filter((k) => k.startsWith('color:')).map((k, i) => ({ id: k.slice(6), to: t[k], mark: '#' + (0xfe0100 + i).toString(16) }));
  for (const j of jobs) recolour(j.id in COPPER ? T.color : themeOf(T, j.id.split('.')[0]), savedColour(j.id), j.mark);
  for (const j of jobs) recolour(T.color, j.mark, j.to);
  if (t['font:display']) T.font.display.family = t['font:display'];
  if (t['font:text']) T.font.text.options[T.decisions.text].family = t['font:text'];
  if (t.track) T.font.display.tracking = t.track;
  if (t.ease) T.motion.ease.glide.value = t.ease;
  return T;
}
// only the variables that differ from the saved ones, so nothing else in the style sheets' order changes
function tokenCss() {
  const build = (T) => window.TokensBuild.css(window.TokensBuild.resolve(T)).split('[data-theme=dark] {').map((block) => new Map([...block.split('@media')[0].matchAll(/(--[\w-]+): ([^;]+);/g)].map((m) => [m[1], m[2]])));
  const was = build(TOKENS), now = build(tokensNow());
  return [':root', '[data-theme=dark]'].map((sel, i) => { const d = [...now[i]].filter(([k, v]) => was[i].get(k) !== v); return d.length ? `${sel} { ${d.map(([k, v]) => `${k}: ${v};`).join(' ')} }` : ''; }).join('\n');
}
function ruleCss() {
  return Object.entries(draft.rules).map(([k, { to, important }]) => { const [, media, sel, prop] = k.split('|'), r = `${sel} { ${prop}: ${to}${important ? ' !important' : ''}; }`; return media ? `@media ${media} { ${r} }` : r; }).join('\n');
}

// ---------- the frames ----------
let theme = 'both', size = innerWidth < 900 ? 'phone' : 'desk', frames = [], watcher = null;
const STAGE = `#map, #play, #exploded { background: none !important; }
  .board-still { position: fixed; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  [data-board-pick] { outline: 2px dashed #b8734a !important; outline-offset: 3px !important; }
  body.board-hold *, body.board-hold *::before, body.board-hold *::after { animation: none !important; }`;
function frameDoc(spec, th) {
  const p = PARTS[spec.part][size], html = p[th] || p.light;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><base href="${new URL('..', location.href).href}"><link rel="stylesheet" href="css/fonts.css"><link rel="stylesheet" href="css/app.css"><link rel="stylesheet" href="css/landing.css">
<style>${STAGE}</style><style id="b-tokens"></style><style id="b-rules"></style></head><body data-theme="${th}"><img class="board-still" alt="" src="design/stills/${spec.back}-${spec.once ? 'light' : th}-${size}.jpg">${document.getElementById('b-svg').outerHTML}${html}</body></html>`;
}
function buildWall() {
  if (watcher) watcher.disconnect();
  frames = []; forget(); const wall = $('wall'); wall.replaceChildren();
  watcher = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { watcher.unobserve(e.target); e.target.start(); } }), { rootMargin: '600px' });
  for (const [title, text, specs] of WALL) {
    const set = make('div', { className: 'set' });
    wall.append(make('h2', { textContent: title }), make('p', { textContent: text }), set);
    for (const spec of specs) set.append(make('div', { className: 'pair' }, ...(theme === 'both' ? (spec.once ? ['dark'] : ['light', 'dark']) : [theme]).map((th) => figure(spec, th))));
  }
}
const roomNow = () => $('wall').clientWidth - (innerWidth < 900 ? 28 : 56);
function figure(spec, th) {
  const [W, H] = SCREEN[size], pane = make('div', { className: 'pane' }), f = { spec, th, pane, el: null };
  const fig = make('figure', {}, make('figcaption', { textContent: spec.name + (theme === 'both' && !spec.once ? (th === 'light' ? ', light' : ', dark') : '') }), pane);
  const all = roomNow(), pair = theme === 'both' && !spec.once && (all - 24) / 2 >= Math.min(W, 460), room = pair ? Math.min((all - 24) / 2, W) : Math.min(all, size === 'desk' ? 960 : W);
  f.scale = spec.crop ? 1 : Math.min(1, room / W);
  pane.style.width = (spec.crop ? Math.min(all, 420) : W * f.scale) + 'px'; pane.style.height = (spec.crop ? 300 : H * f.scale) + 'px';
  pane.start = () => {
    f.el = make('iframe', { title: spec.name, srcdoc: frameDoc(spec, th) });
    Object.assign(f.el.style, { width: W + 'px', height: H + 'px', transform: f.scale === 1 ? '' : `scale(${f.scale})` });
    f.el.onload = () => { wire(f); paintFrame(f); fit(f); f.el.contentDocument.fonts.ready.then(() => fit(f)); };
    pane.append(f.el);
  };
  frames.push(f); watcher.observe(pane);
  return fig;
}
const docOf = (f) => f.el && f.el.contentDocument && f.el.contentDocument.getElementById('b-rules') ? f.el.contentDocument : null;
// a cropped part: the pane frames it with a little of the scene around it
function fit(f) {
  const d = docOf(f), t = d && f.spec.crop && d.querySelector(f.spec.crop); if (!t) return;
  const [W, H] = SCREEN[size], r = t.getBoundingClientRect(), room = roomNow();
  const x0 = Math.max(0, r.left - 26), y0 = Math.max(0, r.top - 26), x1 = Math.min(W, r.right + 26), y1 = Math.min(H, r.bottom + 26);
  if (x1 <= x0 || y1 <= y0) return;
  const k = Math.min(1, room / (x1 - x0));
  Object.assign(f.pane.style, { width: (x1 - x0) * k + 'px', height: (y1 - y0) * k + 'px' });
  f.el.style.transform = `translate(${-x0 * k}px, ${-y0 * k}px) scale(${k})`;
}
let css = ['', ''];
function paintFrame(f) {
  const d = docOf(f); if (!d) return;
  for (const [id, text] of [['b-tokens', comparing ? '' : css[0]], ['b-rules', comparing ? '' : css[1]]]) { const s = d.getElementById(id); if (s.textContent !== text) s.textContent = text; }
}
function paint() { css = [tokenCss(), ruleCss()]; for (const f of frames) { paintFrame(f); if (f.spec.crop) fit(f); } }
function compare(on) { comparing = on; $('compare').setAttribute('aria-pressed', on); paint(); }

// ---------- picking a part ----------
// Clicks never reach a button or a link: there is no game behind them. The part under the pointer is picked instead.
let picked = null;   // { f, el }
function wire(f) {
  const d = docOf(f); if (!d) return;
  for (const t of ['click', 'submit']) d.addEventListener(t, (e) => { e.preventDefault(); e.stopPropagation(); if (t === 'click') pick(f, e.target); }, true);
}
function forget() { if (picked) picked.el.removeAttribute('data-board-pick'); picked = null; $('pick-hint').hidden = false; $('pick-body').hidden = true; }
function pick(f, el) {
  const d = docOf(f), svg = el.closest('svg'); if (svg) el = svg.parentElement;
  if (el === d.body || el.className === 'board-still' || !named(el)) return forget();
  if (picked) picked.el.removeAttribute('data-board-pick');
  picked = { f, el }; el.setAttribute('data-board-pick', ''); lastEdit = ''; showPick(); $('rail').scrollTop = 0;
}
const WORDS = [['#lp-card', 'Postcard'], ['.lp-photo', 'Photo'], ['.lp-stamp', 'Stamp'], ['#lp-card-name', 'Place name'], ['.lp-card-tag', 'Region line'], ['.lp-card-meta', 'Small line'], ['.lp-card-blurb', 'Story'], ['.lp-card-goal', 'Badge box'],
  ['.lp-card-row', 'Button row'], ['.lp-credit', 'Photo credit'], ['.lp-btn.primary', 'Main button'], ['.lp-btn', 'Button'], ['.lp-round', 'Round button'], ['#lp-treks-chip', 'Treks button'], ['#lp-treks', 'Treks list'], ['.tk', 'Trek row'], ['.tk-sw', 'Trails switch'],
  ['.pop-title', 'List title'], ['#lp-keys', 'Keyboard help'], ['kbd', 'Key'], ['.vp-marker .nm', 'Pin name'], ['.vp-marker .badge', 'Pin mountain'], ['.vp-marker', 'Map pin'], ['#lp-route .dot', 'Stop dot'], ['#lp-route .nm', 'Stop name'], ['#lp-route .n', 'Stop number'],
  ['.lp-rt-arrow', 'Arrow'], ['#lp-route', 'Route strip'], ['#home .bar', 'Top bar'], ['.brand span', 'Title line'], ['.brand', 'Title'], ['.pk .txt small', 'Peak height'], ['.pk .txt', 'Peak name'], ['.pk .stem', 'Peak stem'], ['.q', 'Question mark'], ['#rose-deg', 'Direction'],
  ['.rb', 'Round button'], ['.fly .alt', 'Eye height'], ['.fly', 'Fly-up control'], ['#vpbar', 'Place bar'], ['.pill', 'Pill'], ['#info .nm', 'Peak name'], ['#info .meta', 'Distance line'], ['#info .txt', 'Peak story'], ['#info', 'Peak facts'], ['.mark', 'Mark button'],
  ['#guess .top', 'Question'], ['#g-input', 'Answer box'], ['.ac button', 'Suggestion'], ['#guess .msg', 'Reply'], ['#guess', 'Quiz card'], ['.btn.primary', 'Main button'], ['.btn', 'Button'], ['#done .big', 'Score'], ['#done', 'Score card'], ['.tag', 'Small heading'],
  ['#tune', 'View settings'], ['.chips button', 'Choice'], ['#loader', 'Loading bar'], ['.fail', 'Message'], ['.lc-title h1', 'Title'], ['.lc-title p', 'Title line'], ['.lc-cap', 'Clock'], ['.lc-cue', 'Scroll hint'], ['.ex-head h2', 'Title'], ['.ex-head p', 'Title line'], ['.ex-tag', 'Tag'], ['.ex-h', 'Sheet height'], ['.ex-bar', 'Slider bar'], ['.ex-hint', 'How-to line'],
  ['h2', 'Heading'], ['p', 'Text'], ['b', 'Bold words'], ['small', 'Small words'], ['a', 'Link'], ['img', 'Picture'], ['span', 'Words']];
const named = (el) => { const w = WORDS.find(([s]) => el.matches(s)); return w && w[1]; };

// the style rules of the game that dress `el`, strongest last. A rule under the pointer (:hover) is not its resting look.
function rulesFor(el, d) {
  const out = []; let order = 0;
  const walk = (rules, file, media) => {
    for (const r of rules) {
      if (r.type === CSSRule.MEDIA_RULE) { if (d.defaultView.matchMedia(r.conditionText).matches) walk(r.cssRules, file, r.conditionText); continue; }
      if (!r.selectorText) continue;
      for (const sel of splitSel(r.selectorText)) {
        if (/:(hover|active|focus|before|after)|::/.test(sel) || !el.matches(sel)) continue;
        out.push({ file, media, sel, style: r.style, weight: weigh(sel), order: order++ });
      }
    }
  };
  for (const s of d.styleSheets) if (/css\/(app|landing)\.css/.test(s.href || '')) walk(s.cssRules, 'css/' + s.href.split('/').pop(), '');
  return out.sort((a, b) => a.weight - b.weight || a.order - b.order);
}
const splitSel = (s) => { const out = ['']; let depth = 0; for (const c of s) { if (c === '(') depth++; if (c === ')') depth--; if (c === ',' && !depth) out.push(''); else out[out.length - 1] += c; } return out.map((x) => x.trim()); };
const weigh = (sel) => { const s = sel.replace(/:not\(([^)]*)\)/g, ' $1'); const n = (re) => (s.match(re) || []).length; return n(/#[\w-]+/g) * 1e4 + n(/\.[\w-]+|\[[^\]]+\]|:[\w-]+/g) * 100 + n(/(^|[\s>+~])[a-z][\w-]*/gi); };
const SHORT = { 'font-size': 'font', 'line-height': 'font', 'background-color': 'background', 'padding-top': 'padding', 'padding-left': 'padding', 'column-gap': 'gap' };
const sets = (st, p) => !!(st.getPropertyValue(p) || (SHORT[p] && st.getPropertyValue(SHORT[p])) || new RegExp(`(^|[; ])${SHORT[p] || p}:`).test(st.cssText));
// where a tweak of `prop` belongs: the rule that sets it today, else the part's own strongest rule
function homeOf(el, d, prop) {
  const rs = rulesFor(el, d), own = rs.filter((r) => sets(r.style, prop));
  const imp = own.filter((r) => r.style.getPropertyPriority(prop) === 'important'), r = imp.pop() || own.pop() || rs.filter((x) => x.weight >= 100).pop() || rs.pop();
  return r && { key: [r.file, r.media, r.sel].join('|'), sel: r.sel, important: r.style.getPropertyPriority(prop) === 'important' };
}
const SLIDERS = [
  { name: 'Letter size', props: ['font-size'], min: 8, max: 72, step: .5, text: true }, { name: 'Letter spacing', props: ['letter-spacing'], min: -1, max: 12, step: .1, text: true },
  { name: 'Room above and below', props: ['padding-top', 'padding-bottom'], min: 0, max: 60, step: 1 }, { name: 'Room at the sides', props: ['padding-left', 'padding-right'], min: 0, max: 60, step: 1 },
  { name: 'Gap between things', props: ['row-gap', 'column-gap'], min: 0, max: 50, step: 1, gap: true }, { name: 'Round corners', props: ['border-radius'], min: 0, max: 60, step: 1 },
  { name: 'Width', props: ['width'], min: 4, max: 700, step: 1, box: true }, { name: 'Height', props: ['height'], min: 4, max: 400, step: 1, box: true }, { name: 'How solid', props: ['opacity'], min: 0, max: 1, step: .05, unit: '' }];
const hex = (c) => { const m = c.match(/[\d.]+/g); return m ? '#' + m.slice(0, 3).map((v) => Math.round(+v).toString(16).padStart(2, '0')).join('') : '#000000'; };

function showPick() {
  const { f, el } = picked, d = docOf(f), cs = d.defaultView.getComputedStyle(el), body = $('pick-body');
  $('pick-hint').hidden = true; body.hidden = false; body.replaceChildren();
  const chain = []; for (let e = el; e && e !== d.body; e = e.parentElement) if (named(e)) chain.unshift(e);
  body.append(make('div', { className: 'crumbs' }, ...chain.slice(-4).map((e) => { const b = make('button', { type: 'button', textContent: named(e), onclick: () => pick(f, e) }); b.setAttribute('aria-current', e === el); return b; })));
  const main = homeOf(el, d, 'color'); if (!main) return;
  const same = frames.reduce((n, x) => { const dd = docOf(x); return n + (dd ? dd.querySelectorAll(main.sel).length : 0); }, 0);
  if (same > 1) body.append(make('p', { className: 'hint', textContent: `The game uses this style in more than one place: ${same} on this page.` }));
  const words = [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || el.matches('input');
  const set = (props, value, shown) => edit(props[0] + shown, (dr) => {
    for (const p of props) { const h = homeOf(el, d, p), k = h.key + '|' + p, was = dr.rules[k]; dr.rules[k] = { from: was ? was.from : cs.getPropertyValue(p), to: value, name: named(el), what: shown, important: h.important }; }
  });
  for (const s of SLIDERS) {
    const now = parseFloat(cs.getPropertyValue(s.props[s.props.length - 1])), unit = s.unit === undefined ? 'px' : s.unit;
    if (s.text && !words || s.gap && !/flex|grid/.test(cs.display) || s.box && cs.display === 'inline') continue;
    const v = Number.isFinite(now) ? now : 0, out = make('output', { textContent: +v.toFixed(2) + unit });
    const r = make('input', { type: 'range', min: s.min, max: Math.max(s.max, Math.ceil(v)), step: s.step }); r.value = v; r.setAttribute('aria-label', s.name);
    const row = make('label', { className: 'ctl' + (isSet(s.props[0]) ? ' on' : '') }, make('span', { textContent: s.name }), out, r);
    r.oninput = () => { out.textContent = r.value + unit; row.classList.add('on'); set(s.props, r.value + unit, s.name); };
    body.append(row);
  }
  for (const [name, p] of [['Letter colour', 'color'], ['Background', 'background-color']]) {
    if (p === 'color' && !words && !el.querySelector('svg')) continue;
    const row = swatch(name, hex(cs.getPropertyValue(p)), (v) => { row.classList.add('on'); set([p], v, name); }); if (isSet(p)) row.classList.add('on');
    body.append(row);
  }
  function isSet(p) { const h = homeOf(el, d, p); return !!h && (h.key + '|' + p) in draft.rules; }
}
function swatch(name, value, onChange) {
  const out = make('output', { textContent: value }), i = make('input', { type: 'color', value }); i.setAttribute('aria-label', name);
  i.oninput = () => { out.textContent = i.value; onChange(i.value); };
  const row = make('label', { className: 'ctl' }, make('span', { textContent: name }), make('span', {}, out, ' ', i)); return row;
}

// ---------- controls for everything at once ----------
const FACES = ['Forum', 'Cinzel', 'Cormorant Garamond'];   // the families the game already carries (css/fonts.css)
const CURVES = { 'cubic-bezier(.16,1,.3,1)': 'Glide', 'cubic-bezier(.33,1,.68,1)': 'Softer', 'cubic-bezier(.65,0,.35,1)': 'Slow in, slow out', 'cubic-bezier(.22,.61,.36,1)': 'Plain', linear: 'Even' };
const setToken = (k, v, saved) => edit(k, (d) => { if (v === saved) delete d.tokens[k]; else d.tokens[k] = v; });
function buildRail() {
  const col = $('colours'); col.replaceChildren();
  const add = (id, name) => { const k = 'color:' + id, row = swatch(name, draft.tokens[k] || savedColour(id), (v) => { setToken(k, v, savedColour(id)); row.classList.toggle('on', k in draft.tokens); }); row.classList.toggle('on', k in draft.tokens); col.append(row); };
  for (const id in COPPER) add(id, COPPER[id]);
  for (const t of ['light', 'dark']) { col.append(make('h3', { textContent: t === 'light' ? 'Light theme' : 'Dark theme' })); for (const s in SHADES) add(t + '.' + s, SHADES[s]); }
  const choose = (box, name, k, options, saved) => {
    const sel = make('select', {}, ...Object.entries(options).map(([v, l]) => make('option', { value: v, textContent: l }))); sel.value = draft.tokens[k] || saved;
    const row = make('label', { className: 'ctl' + (k in draft.tokens ? ' on' : '') }, make('span', { textContent: name }), sel);
    sel.onchange = () => { setToken(k, sel.value, saved); row.classList.toggle('on', k in draft.tokens); if (k === 'ease') replay(); }; box.append(row);
  };
  const faces = Object.fromEntries(FACES.map((f) => [f, f])), fonts = $('fonts'); fonts.replaceChildren(); $('motion').replaceChildren();
  choose(fonts, 'Titles', 'font:display', faces, TOKENS.font.display.family);
  choose(fonts, 'Reading', 'font:text', faces, TOKENS.font.text.options[TOKENS.decisions.text].family);
  const was = parseFloat(TOKENS.font.display.tracking), out = make('output', { textContent: (draft.tokens.track || was + 'em') }), r = make('input', { type: 'range', min: 0, max: .3, step: .01 });
  r.value = parseFloat(draft.tokens.track || was); r.setAttribute('aria-label', 'Space between title letters');
  r.oninput = () => { out.textContent = r.value + 'em'; setToken('track', r.value + 'em', was + 'em'); };
  fonts.append(make('label', { className: 'ctl' }, make('span', { textContent: 'Space between title letters' }), out, r));
  choose($('motion'), 'How things arrive', 'ease', CURVES, TOKENS.motion.ease.glide.value);
}
// play the arrivals again: the game's own entrance classes, on the parts that have one
function replay() {
  for (const f of frames) {
    const d = docOf(f); if (!d) continue;
    const c = d.getElementById('lp-card'); if (c) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); c.addEventListener('animationend', () => { c.classList.remove('pop'); fit(f); }, { once: true }); }
    const cab = d.getElementById('lp-cabin'); if (cab) { cab.classList.remove('on'); setTimeout(() => cab.classList.add('on'), 900); }
    const g = f.spec.part === 'guess-wrong' && d.getElementById('guess'); if (g) { g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake'); }
  }
}

// ---------- my changes ----------
function changeList() {
  const label = (k) => { const id = k.slice(6); return id in COPPER ? COPPER[id] : `${SHADES[id.split('.')[1]]} (${id.split('.')[0]} theme)`; };
  const rows = Object.entries(draft.tokens).map(([k, v]) => {
    if (k.startsWith('color:')) return { name: label(k), from: savedColour(k.slice(6)), to: v, where: 'design/tokens.json color ' + k.slice(6) };
    if (k === 'font:display') return { name: 'Title letters', from: TOKENS.font.display.family, to: v, where: 'design/tokens.json font.display' };
    if (k === 'font:text') return { name: 'Reading letters', from: TOKENS.font.text.options[TOKENS.decisions.text].family, to: v, where: 'design/tokens.json font.text' };
    if (k === 'track') return { name: 'Space between title letters', from: TOKENS.font.display.tracking, to: v, where: 'design/tokens.json font.display.tracking' };
    return { name: 'How things arrive', from: CURVES[TOKENS.motion.ease.glide.value] || TOKENS.motion.ease.glide.value, to: CURVES[v] || v, value: v, where: 'design/tokens.json motion.ease.glide' };
  });
  for (const [k, r] of Object.entries(draft.rules)) { const [file, media, sel, prop] = k.split('|'); rows.push({ name: `${r.name}: ${r.what.toLowerCase()}`, from: r.from, to: r.to, where: `${file} ${media ? `@media ${media} ` : ''}${sel} { ${prop} }` }); }
  return rows;
}
function listChanges() {
  const rows = changeList(), seen = new Set(), n = rows.length;
  $('changes').replaceChildren(...rows.filter((r) => !seen.has(r.name + r.to) && seen.add(r.name + r.to)).map((r) => make('li', {}, make('b', { textContent: r.name }), ` ${r.from} to ${r.to}`)));
  $('draft-hint').textContent = n ? 'Only you see these. To put them in the game, copy them, paste them in the project chat and say “use this”.' : 'Nothing changed yet. Whatever you try here stays here: the game does not change.';
  for (const id of ['copy', 'reset', 'compare']) $(id).disabled = !n;
  $('undo').disabled = !past.length; $('copied').hidden = true;
}
async function copyChanges() {
  const text = 'Use this (from the visual board):\n' + changeList().map((r, i) => `${i + 1}. ${r.name}: ${r.from} -> ${r.value || r.to}   [${r.where}]`).join('\n');
  const box = $('copied'); box.value = text; box.hidden = false;
  try { await navigator.clipboard.writeText(text); $('draft-hint').textContent = 'Copied. Paste it in the project chat and say “use this”.'; }
  catch (e) { box.focus(); box.select(); $('draft-hint').textContent = 'Your browser did not allow copying. Copy the text below yourself.'; }
}
function restore(json) { draft = JSON.parse(json); lastEdit = ''; if (comparing) compare(false); applied(); buildRail(); if (picked) showPick(); }

function segs() { for (const [id, v] of [['seg-theme', theme], ['seg-size', size]]) for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v); }
async function start() {
  const get = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r; });
  try {
    const [t, p, page] = await Promise.all([get('tokens.json').then((r) => r.json()), get('board-parts.json').then((r) => r.json()), get('../index.html').then((r) => r.text())]);
    TOKENS = t; PARTS = p;
    // the postcards' photo wash is an SVG filter that lives in the game's page
    const svg = new DOMParser().parseFromString(page, 'text/html').getElementById('lp-inkwash').closest('svg'); svg.id = 'b-svg'; document.body.append(document.importNode(svg, true));
  } catch (e) { $('wall').append(make('p', { textContent: `The board could not load its parts (${e.message}). Open it from the website or a local web server, not as a file.` })); return; }
  $('seg-theme').onclick = (e) => { if (e.target.dataset.v) { theme = e.target.dataset.v; segs(); buildWall(); } };
  $('seg-size').onclick = (e) => { if (e.target.dataset.v) { size = e.target.dataset.v; segs(); buildWall(); } };
  $('replay').onclick = replay; $('compare').onclick = () => compare(!comparing); $('copy').onclick = copyChanges;
  $('undo').onclick = () => { if (past.length) restore(past.pop()); };
  $('reset').onclick = () => { past.push(JSON.stringify(draft)); restore(EMPTY); };
  segs(); buildRail(); css = [tokenCss(), ruleCss()]; listChanges(); buildWall();
}
start();
