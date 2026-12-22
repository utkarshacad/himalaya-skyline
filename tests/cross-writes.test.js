// Who changes whose state? The page's scripts share one global scope, so any file can change another file's variables.
// That made the panorama hard to change safely (architecture work, 22 Dec 2026). This test reads the code (no browser) and
// counts every place where a file changes a global that another file declares: `name = ...`, `name.prop = ...`, `name++`.
// Reading another file's globals is fine; changing them belongs to the file that owns them, through a function it offers.
// ALLOWED is what is left today. The count may only go down: when you remove some, lower the number here; never raise one.
const fs = require('fs'), path = require('path');
const acorn = require('acorn'), eslintScope = require('eslint-scope');
const ROOT = path.join(__dirname, '..');

// 'owner name': places outside the owner that change it
const ALLOWED = {
  'game.js selected': 6,
  'game.js Warm': 2,
  'pano-ui.js selPeak': 1,
  'pano-ui.js infoPeak': 1,
  'pano-ui.js vel': 1,
  'pano-ui.js coasting': 1,
  'pano.js GLPano': 33,
  'pano.js needDraw': 28,
  'pano.js view': 24,
  'pano.js intro': 19,
  'pano.js rivers': 14,
  'pano.js PREFS': 9,
  'pano.js eyeOff': 8,
  'pano.js fovTarget': 7,
  'pano.js flying': 6,
  'pano.js flyIdx': 4,
  'pano.js SAVE': 3,
  'pano.js tuneOn': 2,
  'pano.js eyeTarget': 2,
  'pano.js CUR': 2,
  'pano.js scopeOn': 1,
  'pano.js miniOn': 1,
  'pano.js flowKeep': 1,
};
// not state: canvases, their drawing pens and a DOM box are output that several files draw into; GameHooks exists to be filled
const NOT_STATE = ['pano.js fctx', 'pano.js pctx', 'pano.js labelsEl', 'pano.js compassC', 'pano.js mini', 'game.js GameHooks'];

// files: [{ name, src }] in load order -> { 'owner name': ['file:line', ...] }
function crossWrites(files) {
  const own = new Map(), scopes = [];
  for (const { name, src } of files) {
    const ast = acorn.parse(src, { ecmaVersion: 2023, locations: true, ranges: true });
    const m = eslintScope.analyze(ast, { ecmaVersion: 2023 });
    scopes.push({ name, ast, through: m.globalScope.through });
    for (const v of m.globalScope.variables) own.set(v.name, name);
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
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.name === 'Object' && n.callee.property.name === 'assign') { const a = n.arguments[0]; if (a && a.type === 'Identifier') roots.add(a); else target(a); }
      for (const k in n) if (k !== 'loc' && k !== 'range') walk(n[k]);
    })(ast);
    for (const r of through) { const id = r.identifier, o = own.get(id.name);
      if (!o || o === name || !(r.isWrite() || roots.has(id))) continue;
      (out[o + ' ' + id.name] = out[o + ' ' + id.name] || []).push(name + ':' + id.loc.start.line); }
  }
  return out;
}

let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
console.log('cross-writes: files change only their own state');

// the counter itself: it must see each kind of change, and must not count reads or a local with the same name
const demo = crossWrites([{ name: 'a.js', src: 'let n = 0, o = { p: 1, q: {} }, seen = 1;' },
  { name: 'b.js', src: 'n = 1; n++; o.p = 2; o.q.r = 3; Object.assign(o, {}); delete o.p; [n] = [4]; const x = seen + o.p; function f() { let n = 5; n = 6; const o = {}; o.p = 1; }' }]);
check((demo['a.js n'] || []).length === 3 && (demo['a.js o'] || []).length === 4 && !demo['a.js seen'], 'the counter sees direct, nested, assign, delete and destructured changes, and skips reads and locals');

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="(src\/[\w-]+\.js)"/g)].map((m) => ({ name: path.basename(m[1]), src: fs.readFileSync(path.join(ROOT, m[1]), 'utf8') }));
check(files.length >= 12, files.length + ' page scripts read, in load order');
const now = crossWrites(files);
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
