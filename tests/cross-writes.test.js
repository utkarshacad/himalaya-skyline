// Who changes whose state? The page's scripts share one global scope, so any file can change another file's variables.
// That made the panorama hard to change safely (architecture work, 22 Dec 2026). This test reads the code (no browser) and
// counts every place where a file changes a global that another file declares: `name = ...`, `name.prop = ...`, `name++`.
// Reading another file's globals is fine; changing them belongs to the file that owns them, through a function it offers.
// None are left (22 Dec 2026), so ALLOWED is empty. Keep it that way: add a function to the owner's file and call that.
const fs = require('fs'), path = require('path');
const acorn = require('acorn'), eslintScope = require('eslint-scope');
const ROOT = path.join(__dirname, '..');

// 'owner name': places outside the owner that change it
const ALLOWED = {};
// not state: canvases, their drawing pens and a DOM box are output that several files draw into; GameHooks exists to be filled
const NOT_STATE = ['pano.js fctx', 'pano.js pctx', 'pano.js labelsEl', 'pano.js compassC', 'pano.js mini', 'game.js GameHooks'];

// what the browser itself provides
const BROWSER = new Set(('DeviceOrientationEvent DOMParser HTMLInputElement Image ImageData MutationObserver ResizeObserver WebGL2RenderingContext Worker addEventListener ' +
  'caches cancelAnimationFrame createImageBitmap devicePixelRatio document getComputedStyle history indexedDB innerHeight innerWidth localStorage location ' +
  'maplibregl matchMedia module prompt removeEventListener requestAnimationFrame screen self sessionStorage window').split(' '));
const WORKER = { 'mesh.js': ['levels', 'vp'] };   // the worker's own names, in a file that also runs there

const CHANGERS = new Set(['push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill', 'clear', 'delete', 'set', 'add']);

// It reads names, not meaning, so it cannot see a change made through another name (const p = PREFS; p.x = 1) or through a
// function's result (vpSolved(id)[name] = 1). Reviews still have to look for those.
// files: [{ name, src }] in load order -> { 'owner name': ['file:line', ...] }
function crossWrites(files) {
  const own = new Map(), scopes = [], unknown = new Set(), offered = new Set();
  for (const { name, src } of files) {
    const ast = acorn.parse(src, { ecmaVersion: 2023, locations: true, ranges: true });
    const m = eslintScope.analyze(ast, { ecmaVersion: 2023 });
    scopes.push({ name, ast, through: m.globalScope.through });
    for (const v of m.globalScope.variables) own.set(v.name, name);
    for (const w of src.matchAll(/\bwindow\.(\w+) = /g)) offered.add(w[1]);   // window.Terra = ... is seen by every file too
  }
  const out = {};
  for (const { name, ast, through } of scopes) {
    // assignment targets of the form a.b.c = / a[b]++ : the identifier at the root of the chain
    const roots = new Set();
    const target = (n) => { if (!n) return;
      if (n.type === 'MemberExpression') { let o = n; while (o.type === 'MemberExpression') o = o.object; if (o.type === 'Identifier') roots.add(o); }
      else if (n.type === 'ArrayPattern') n.elements.forEach(target);
      else if (n.type === 'ObjectPattern') n.properties.forEach((p) => target(p.value || p.argument));
      else if (n.type === 'AssignmentPattern') target(n.left); else if (n.type === 'RestElement') target(n.argument); };
    (function walk(n) {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n.type === 'AssignmentExpression') target(n.left);
      if (n.type === 'UpdateExpression' || (n.type === 'UnaryExpression' && n.operator === 'delete')) target(n.argument);
      if ((n.type === 'ForOfStatement' || n.type === 'ForInStatement') && n.left.type !== 'VariableDeclaration') target(n.left);
      // list.push(x), cache.clear(): changes made by calling the thing's own method
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.type === 'Identifier' && !n.callee.computed && CHANGERS.has(n.callee.property.name)) roots.add(n.callee.object);
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.name === 'Object' && n.callee.property.name === 'assign') { const a = n.arguments[0]; if (a && a.type === 'Identifier') roots.add(a); else target(a); }
      for (const k in n) if (k !== 'loc' && k !== 'range') walk(n[k]);
    })(ast);
    for (const r of through) { const id = r.identifier, o = own.get(id.name);
      if (!o && !(id.name in globalThis) && !BROWSER.has(id.name) && !offered.has(id.name) && !(WORKER[name] || []).includes(id.name)) unknown.add(name + ' ' + id.name);
      if (!o || o === name || !(r.isWrite() || roots.has(id))) continue;
      (out[o + ' ' + id.name] = out[o + ' ' + id.name] || []).push(name + ':' + id.loc.start.line); }
  }
  Object.defineProperty(out, 'unknown', { value: [...unknown] });   // names no script declares (not listed with the owners)
  return out;
}

let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
console.log('cross-writes: files change only their own state');

// the counter itself: it must see each kind of change, and must not count reads or a local with the same name
const demo = crossWrites([{ name: 'a.js', src: 'let n = 0, o = { p: 1, q: {} }, seen = 1, list = [];' },
  { name: 'b.js', src: 'n = 1; n++; o.p = 2; o.q.r = 3; Object.assign(o, {}); delete o.p; [n] = [4]; const x = seen + o.p; function f() { let n = 5; n = 6; const o = {}; o.p = 1; } list.push(1); for (o.p of [1]) ; list.slice();' }]);
check((demo['a.js n'] || []).length === 3 && (demo['a.js o'] || []).length === 5 && (demo['a.js list'] || []).length === 1 && !demo['a.js seen'], 'the counter sees direct, nested, assign, delete, destructured, loop and method changes, and skips reads and locals');

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="(src\/[\w-]+\.js)"/g)].map((m) => ({ name: path.basename(m[1]), src: fs.readFileSync(path.join(ROOT, m[1]), 'utf8') }));
files.push({ name: 'exploded.js', src: fs.readFileSync(path.join(ROOT, 'src/exploded.js'), 'utf8') });   // loaded late, by loadExploded() in pano-ui.js
for (const name of ['paint-shaders.js', 'paint-ground.js', 'paint-prep.js', 'pano-paint.js', 'paint-sun.js', 'paint-path.js', 'paint-dust.js', 'paint-times.js']) files.push({ name, src: fs.readFileSync(path.join(ROOT, 'src', name), 'utf8') });   // and these by loadPaint() in pano.js
check(crossWrites([{ name: 'a.js', src: '(() => { const hidden = 1; window.shown = 2; })();' }, { name: 'b.js', src: 'hidden; shown; document;' }]).unknown.join() === 'b.js hidden', 'the counter sees a name hidden inside another file');
check(files.length >= 12, files.length + ' page scripts read, in load order');
const now = crossWrites(files);
// a name declared nowhere (or hidden inside another file's own scope) fails only when that line runs, often in silence:
// until 22 Dec the panorama's buttons called Sound.tick(), which lived inside landing.js where they could not see it
check(!now.unknown.length, 'every name used is declared in some script' + (now.unknown.length ? ': not found: ' + now.unknown.join(', ') + ' (a new browser name goes in BROWSER)' : ''));
for (const k of NOT_STATE) delete now[k];
if (process.argv.includes('--print')) { console.log(JSON.stringify(Object.fromEntries(Object.entries(now).map(([k, v]) => [k, v.length])), null, 1)); console.log(now); }
let total = 0;
for (const k of new Set([...Object.keys(ALLOWED), ...Object.keys(now)])) {
  const n = (now[k] || []).length, a = ALLOWED[k] || 0; total += n;
  if (n > a) check(false, `${k}: changed from other files in ${n} places, ${a} allowed (${now[k].join(', ')}). Add a function to its own file and call that`);
  if (n < a) check(false, `${k}: down to ${n}, well done. Lower ALLOWED from ${a} to ${n} so it stays there`);
}
check(true, total + ' changes to another file\'s state are left');
console.log(fails ? fails + ' failure(s)' : 'PASS');
process.exit(fails ? 1 : 0);
