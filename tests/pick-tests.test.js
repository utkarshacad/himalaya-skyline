// CI test selection (tests/pick-tests.js): small changes run only the tests they need, anything else runs everything.
// No browser: plain node.
const { pick } = require('./pick-tests');

const ALL = ['landing.test.js', 'smoke.test.js', 'terra.test.js', 'trek-abc.test.js', 'trek-data.test.js'];
let failures = 0;
function check(ok, msg) { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) failures++; }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('pick-tests');
check(pick(['index.html'], ALL).mode === 'all', 'index.html runs every test');
check(pick(['docs/treks.md', 'assets/treks/abc/trek.json', 'index.html'], ALL).mode === 'all', 'one wide file among narrow ones still runs every test');
check(pick(['tests/harness.js'], ALL).mode === 'all', 'the shared test harness runs every test');
check(pick(['.github/workflows/tests.yml'], ALL).mode === 'all', 'CI changes run every test');
check(pick(['design/tokens.json'], ALL).mode === 'all', 'design tokens run every test');
check(pick(['assets/data/peaks.json'], ALL).mode === 'all', 'peak data (read by the app) runs every test');

const docs = pick(['docs/HANDOFF.md', 'README.md', 'CLAUDE.md'], ALL);
check(docs.mode === 'none' && docs.tests.length === 0, 'docs-only change runs no browser tests');

const trek = pick(['assets/treks/annapurna-base-camp/trek.json', 'tools/trek/build.py', 'docs/treks.md'], ALL);
check(trek.mode === 'some' && same(trek.tests, ['trek-abc.test.js', 'trek-data.test.js']), 'trek data runs only the trek tests: ' + trek.tests.join(', '));

const one = pick(['tests/terra.test.js'], ALL);
check(one.mode === 'some' && same(one.tests, ['terra.test.js']), 'editing one test runs that test');
check(pick(['tests/gone.test.js', 'docs/x.md'], ALL).mode === 'none', 'a deleted test needs nothing');

console.log(failures ? `${failures} failure(s)` : 'PASS');
process.exit(failures ? 1 : 0);
