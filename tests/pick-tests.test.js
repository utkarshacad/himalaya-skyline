// CI test selection (tests/pick-tests.js): pull requests run only quick, relevant tests; the full suite runs on main.
// No browser: plain node.
const fs = require('fs'), path = require('path');
const { pick, shards, QUICK, INSTANT, BROWSER, RELATED, SLOW, TYPICAL } = require('./pick-tests');

const ALL = ['copper.test.js', 'golden.test.js', 'landing.test.js', 'peaks-data.test.js', 'smoke.test.js', 'terra.test.js', 'tokens.test.js', 'trek-abc.test.js', 'trek-data.test.js'];
let failures = 0;
function check(ok, msg) { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) failures++; }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const quickHere = QUICK.filter((t) => ALL.includes(t)).sort();

console.log('pick-tests');
const app = pick(['index.html'], ALL);
check(app.mode === 'some' && app.wide && same(app.tests, quickHere), 'an app change runs the quick set: ' + app.tests.join(', '));
check(!app.tests.includes('landing.test.js') && !app.tests.includes('golden.test.js'), 'the slow 3D tests (landing, golden) never run on a pull request');
check(pick(['tests/harness.js'], ALL).wide, 'the shared harness counts as an app change');
check(pick(['.github/workflows/tests.yml'], ALL).wide, 'a CI change counts as an app change');
check(BROWSER.length <= 5, 'the quick set stays quick: at most 5 browser tests');
check(INSTANT.every((t) => !/require\(['"](\.\/harness|playwright)['"]\)/.test(fs.readFileSync(path.join(__dirname, t), 'utf8'))), 'the instant tests open no browser');

const docs = pick(['docs/HANDOFF.md', 'README.md', 'CLAUDE.md'], ALL);
check(docs.mode === 'none' && docs.tests.length === 0, 'docs-only change runs nothing');

const trek = pick(['assets/treks/annapurna-base-camp/trek.json', 'tools/trek/build.py', 'docs/treks.md'], ALL);
check(trek.mode === 'some' && !trek.wide && same(trek.tests, ['trek-abc.test.js', 'trek-data.test.js']), 'trek data runs only the trek tests: ' + trek.tests.join(', '));

const db = pick(['assets/data/trek-routes/everest.json', 'assets/data/treks-catalog.json'], [...ALL, 'trek-catalog.test.js']);
check(!db.wide && same(db.tests, ['trek-catalog.test.js']), 'the trek database runs its own test: ' + db.tests.join(', '));
const mixed = pick(['assets/treks/x/trek.json', 'index.html'], ALL);
check(mixed.tests.includes('trek-data.test.js') && mixed.tests.includes('smoke.test.js'), 'trek data plus an app change runs both sets');

const one = pick(['tests/terra.test.js'], ALL);
check(one.mode === 'some' && same(one.tests, ['terra.test.js']), 'editing one test runs that test');
check(pick(['tests/gone.test.js', 'docs/x.md'], ALL).mode === 'none', 'a deleted test needs nothing');

const real = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).sort();
check(pick(real.slice(0, 40).map((t) => 'tests/' + t), real).mode === 'full', 'editing dozens of tests runs the whole suite on its six runners');
const ex = pick(['src/exploded.js'], real);
check(ex.tests.includes('exploded.test.js') && ex.tests.length === QUICK.length + 1, 'an app file adds its own short test to the quick set');
check(pick(Object.keys(RELATED), real).tests.length <= QUICK.length + 3, 'at most 3 such tests are added');
check([...QUICK, ...Object.values(RELATED).flat(), ...Object.keys(SLOW)].every((t) => real.includes(t)), 'every test named in the lists exists');

// shards: every test in exactly one, and none much longer than another
const parts = shards(real, 6), secs = parts.map((p) => p.reduce((s, f) => s + (SLOW[f] || TYPICAL), 0));
check(same(parts.flat().sort(), real), 'the shards hold every test once');
check(Math.max(...secs) - Math.min(...secs) <= Math.max(TYPICAL, 60), `the shards take about as long (${secs.join(', ')} s)`);

console.log(failures ? `${failures} failure(s)` : 'PASS');
process.exit(failures ? 1 : 0);
