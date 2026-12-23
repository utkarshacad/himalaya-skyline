// The automatic code checker (no browser): ESLint reads every file in src/ and fails on mistakes (a value that is never
// used, a case that falls through, a duplicate key, ...). It also keeps the code from getting harder to read: the
// functions and lines that were already too big on 23 Dec 2026 are counted below, and those numbers may only go down.
// Made one smaller? Lower its number here.
const fs = require('fs'), path = require('path'), { Linter } = require('eslint');
const SRC = path.join(__dirname, '..', 'src');

// how many ways through one function (if, ?:, &&, loops). Above 40 nobody can check it by reading
const MOST_PATHS = 40, BIG = { 'cabin.js': [83], 'exploded.js': [75], 'mesh.js': [57], 'pano.js': [54], 'terra.js': [82, 51] };
// lines longer than 200 characters
const LONG = { 'cabin.js': 12, 'calm.js': 11, 'camera-stencil.js': 3, 'descent.js': 5, 'dive.js': 2, 'early.js': 1, 'exploded.js': 29, 'flags.js': 1, 'game.js': 4, 'home-map.js': 15, 'landing.js': 19, 'last-light.js': 3, 'mesh.js': 1, 'pano-ui.js': 7, 'pano.js': 5, 'shaders.js': 10, 'skyscape.js': 8, 'sound.js': 4, 'terra.js': 54, 'test-hooks.js': 6, 'tiles.js': 2, 'treks.js': 3 };
const DATA = ['tokens.js', 'topo-data.js'];   // tables, not code

const on = 'error';
const RULES = {
  'no-unused-vars': [on, { args: 'none', caughtErrors: 'none', vars: 'local' }], 'no-useless-assignment': on, 'no-unreachable': on, 'no-fallthrough': on,
  'no-dupe-keys': on, 'no-dupe-args': on, 'no-dupe-class-members': on, 'no-duplicate-case': on, 'no-dupe-else-if': on, 'no-redeclare': on, 'no-const-assign': on,
  'no-func-assign': on, 'no-self-assign': on, 'no-cond-assign': [on, 'except-parens'], 'no-unsafe-finally': on, 'no-unsafe-negation': on, 'no-sparse-arrays': on,
  'no-loss-of-precision': on, 'no-debugger': on, 'no-eval': on, 'no-implied-eval': on, 'array-callback-return': on, 'getter-return': on, 'use-isnan': on, 'valid-typeof': on,
  eqeqeq: [on, 'always', { null: 'ignore' }], complexity: [on, MOST_PATHS],
};

function check(name, src) {
  const out = [], big = [];
  const found = new Linter({ configType: 'flat' }).verify(src, { languageOptions: { ecmaVersion: 2023, sourceType: 'script' }, linterOptions: { noInlineConfig: true }, rules: RULES }, name);
  for (const m of found) if (m.ruleId === 'complexity') big.push({ n: +/complexity of (\d+)/.exec(m.message)[1], line: m.line }); else out.push(`${name}:${m.line} ${m.message}`);
  const may = BIG[name] || [];
  big.sort((a, b) => b.n - a.n).forEach((b, i) => { if (b.n > (may[i] || 0)) out.push(`${name}:${b.line} this function has ${b.n} ways through it, at most ${may[i] || MOST_PATHS} allowed: split it`); });
  const long = DATA.includes(name) ? [] : src.split('\n').flatMap((l, i) => (l.length > 200 ? [i + 1] : []));
  if (long.length > (LONG[name] || 0)) out.push(`${name} has ${long.length} lines over 200 characters, at most ${LONG[name] || 0} allowed: lines ${long.join(', ')}`);
  return out;
}

if (require.main === module) {
  let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
  // the checker itself: it must see a mistake in each of its three ways
  ok(check('x.js', 'function f() { const a = 1; }').length === 1, 'sees a value that is never used');
  ok(check('x.js', 'function f(a) { ' + 'if (a) a--; '.repeat(41) + '}\n').some((m) => /ways through/.test(m)), 'sees a function that is too complicated');
  ok(check('x.js', '//' + ' '.repeat(200)).length === 1, 'sees a line that is too long');
  const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.js')), all = files.flatMap((f) => check(f, fs.readFileSync(path.join(SRC, f), 'utf8')));
  ok(files.length > 20 && !all.length, `${files.length} files checked, ${all.length} problems` + all.map((m) => '\n       ' + m).join(''));
  console.log(bad ? 'FAIL' : 'PASS'); process.exit(bad ? 1 : 0);
}
