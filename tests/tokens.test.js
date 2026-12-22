// Design tokens (design/tokens.json) are the one source for colour, type and motion.
// Checks: generated files are current, no yellow, no pure-white paper, no overshooting curve, DESIGN.tod works.
const path = require('path'), { execFileSync } = require('child_process');
let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
console.log('tokens: design system');
try { execFileSync('node', [path.join(__dirname, '..', 'tools', 'build-tokens.js'), '--check'], { stdio: 'pipe' }); check(true, 'tokens.css and tokens.js match tokens.json'); }
catch (e) { check(false, String(e.stderr || e.message).trim()); }
const T = require('../design/tokens.json'), D = require('../design/tokens.js');
const hexes = JSON.stringify(T).match(/#[0-9a-f]{6}/gi) || [];
const hue = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < .12) return null; let x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(x * 60 + 360) % 360, d / (1 - Math.abs(mx + mn - 1) || 1)]; };
const yellow = hexes.filter((h) => { const v = hue(h); return v && v[0] > 45 && v[0] < 68 && v[1] > .45; });
check(yellow.length === 0, 'no yellow anywhere' + (yellow.length ? ': ' + yellow.join(' ') : ''));
check(D.themes.light.paper.toLowerCase() !== '#ffffff' && D.themes.light.skyTop.toLowerCase() !== '#ffffff', 'light paper and sky are never pure white');
check(D.accent.copper === '#b8734a', 'accent is copper #b8734a');
const bez = Object.values(T.motion.ease).filter((e) => e.value && e.value.startsWith('cubic')).map((e) => e.value.match(/[-\d.]+/g).map(Number));
check(bez.every(([, y1, , y2]) => y1 >= 0 && y1 <= 1 && y2 >= 0 && y2 <= 1), 'no easing overshoots (no bounce)');
check(D.tod(9).skyTop === T.color.timeOfDay.dawn.skyTop && D.tod(15).skyTop === T.color.timeOfDay.day.skyTop, 'DESIGN.tod picks the quarter of the day');
check(/^#[0-9a-f]{6}$/.test(D.tod(5.95).skyTop) && D.tod(5.95).skyTop !== T.color.timeOfDay.night.skyTop, 'DESIGN.tod blends across a quarter change');
for (const k of Object.keys(T.decisions).filter((k) => k[0] !== '_')) {
  const opts = k === 'dark' ? T.color.themes.noir.options : k === 'timeOfDay' ? T.color.timeOfDay.options : T.font.text.options;
  check(T.decisions[k] in opts, `decision ${k} = ${T.decisions[k]} names a real option`);
}
// a palette colour typed by hand into the style sheets would not follow a change of the token (or a tweak on the visual board)
const fs = require('fs'), B = require('../design/tokens-build.js'), R = B.resolve(T), root = path.join(__dirname, '..');
const palette = ['light', 'dark'].flatMap((t) => ['paper', 'paperDeep', 'paperHigh', 'ink', 'ink2', 'ink3'].map((k) => R.themes[t][k])).concat(R.accent.copper, R.accent.lift, R.accent.deep).map((h) => h.toLowerCase());
const own = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\* design-tokens-css:begin[\s\S]*design-tokens-css:end \*\//, '').replace(/\/\*[\s\S]*?\*\//g, '');
for (const f of ['css/app.css', 'css/landing.css']) {
  const typed = [...own(f).matchAll(/#[0-9a-f]{6}\b|rgba?\( *(\d+)[, ]+(\d+)[, ]+(\d+)[^)]*\)/gi)].filter((m) => palette.includes(m[1] ? '#' + [1, 2, 3].map((i) => (+m[i]).toString(16).padStart(2, '0')).join('') : m[0].toLowerCase())).map((m) => m[0]);
  check(!typed.length, `${f} takes the palette from the tokens${typed.length ? ', but types ' + [...new Set(typed)].join(' ') + ' (use var(--light-ink) or rgb(var(--light-ink-rgb) / .5), names in design/tokens.css)' : ''}`);
}
if (fails) { console.log(fails + ' failed'); process.exit(1); } else console.log('all passed');
