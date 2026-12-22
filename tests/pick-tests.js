// Decides which tests a pull request needs, from the files it changes. Used by CI (.github/workflows/tests.yml).
//   node pick-tests.js <changed file> ...     (paths from the repo root, e.g. from `git diff --name-only`)
// Prints JSON {"mode": "some" | "none", "tests": [...], "wide": bool}.
// Pull requests stay fast (owner, 14 Dec: small merges must not wait 20 minutes). The whole 3D suite runs only after
// a merge, on every push to main. On a pull request:
//   - docs and notes (*.md, docs/, LICENSE)                      -> nothing
//   - trek data and its tools (assets/treks/, tools/trek/)     -> the trek tests (trek*.test.js)
//   - a test file itself (tests/<name>.test.js)                -> that test
//   - anything else (index.html, shaders, harness, tokens, CI...) -> the QUICK set below (about a minute of tests)
// QUICK: the data checks plus the fastest browser tests that still open the app in both engines and both themes.
const fs = require('fs');
const path = require('path');

// INSTANT tests open no browser (well under a second each); BROWSER ones cost the time, so that list stays short.
const INSTANT = ['peaks-data.test.js', 'maths.test.js', 'cross-writes.test.js', 'share-data.test.js', 'tokens.test.js', 'pick-tests.test.js', 'pr-notes.test.js'];
const BROWSER = ['smoke.test.js', 'terra-opening.test.js', 'terra-firstpaint.test.js', 'copper.test.js', 'gl-edges.test.js'];
const QUICK = [...INSTANT, ...BROWSER];

function pick(changed, all) {
  const tests = new Set(); let wide = false;
  for (const f of changed) {
    if (/\.md$/i.test(f) || f.startsWith('docs/') || /^LICENSE/.test(f)) continue;
    if (f.startsWith('assets/treks/') || f.startsWith('tools/trek/')) { all.filter((t) => t.startsWith('trek')).forEach((t) => tests.add(t)); continue; }
    const m = /^tests\/([^/]+\.test\.js)$/.exec(f);
    if (m && all.includes(m[1])) { tests.add(m[1]); continue; }
    if (m) continue;                       // a deleted test: nothing to run for it
    wide = true;
  }
  if (wide) QUICK.filter((t) => all.includes(t)).forEach((t) => tests.add(t));
  return tests.size ? { mode: 'some', tests: [...tests].sort(), wide } : { mode: 'none', tests: [], wide };
}

module.exports = { pick, QUICK, INSTANT, BROWSER };

if (require.main === module) {
  const all = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).sort();
  const changed = process.argv.slice(2).filter(Boolean);
  // no list at all (e.g. git could not diff): treat it as an app change
  const r = pick(changed.length ? changed : ['index.html'], all);
  console.log(JSON.stringify(r));
}
