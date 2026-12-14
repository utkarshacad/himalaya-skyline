// Decides which tests a pull request needs, from the files it changes. Used by CI (.github/workflows/tests.yml).
//   node pick-tests.js <changed file> ...     (paths from the repo root, e.g. from `git diff --name-only`)
// Prints JSON {"mode": "all" | "some" | "none", "tests": [...]}.
// The rule is conservative: a file that no narrow rule below claims runs the WHOLE suite. Only these are narrow:
//   - docs and notes (*.md, docs/, LICENSE)                      -> no browser tests
//   - trek data and its tools (assets/treks/, tools/trek/)     -> the trek tests (trek*.test.js)
//   - a test file itself (tests/<name>.test.js)                -> that test
// Anything else (index.html, shaders, tests/harness.js, design tokens, CI, packages, other assets...) -> every test.
const fs = require('fs');
const path = require('path');

function pick(changed, all) {
  const tests = new Set();
  for (const f of changed) {
    if (/\.md$/i.test(f) || f.startsWith('docs/') || /^LICENSE/.test(f)) continue;
    if (f.startsWith('assets/treks/') || f.startsWith('tools/trek/')) { all.filter((t) => t.startsWith('trek')).forEach((t) => tests.add(t)); continue; }
    const m = /^tests\/([^/]+\.test\.js)$/.exec(f);
    if (m && all.includes(m[1])) { tests.add(m[1]); continue; }
    if (m) continue;                       // a deleted test: nothing to run for it
    return { mode: 'all', tests: all, why: f };
  }
  return tests.size ? { mode: 'some', tests: [...tests].sort() } : { mode: 'none', tests: [] };
}

module.exports = { pick };

if (require.main === module) {
  const all = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).sort();
  const changed = process.argv.slice(2).filter(Boolean);
  // no list at all (e.g. git could not diff): be safe and run everything
  const r = changed.length ? pick(changed, all) : { mode: 'all', tests: all, why: 'no changed files given' };
  console.log(JSON.stringify(r));
}
