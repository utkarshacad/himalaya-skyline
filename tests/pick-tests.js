// Decides which tests a pull request needs, from the files it changes. Used by CI (.github/workflows/tests.yml).
//   node pick-tests.js <changed file> ...     (paths from the repo root, e.g. from `git diff --name-only`)
// Prints JSON {"mode": "some" | "none" | "full", "tests": [...], "wide": bool}.
// Pull requests stay fast (owner, 14 Dec: small merges must not wait 20 minutes). The whole 3D suite runs only after
// a merge, on every push to main, or when a pull request edits dozens of tests (MANY). On a pull request:
//   - docs and notes (*.md, docs/, LICENSE)                      -> nothing
//   - the trek database (assets/data/trek*)                    -> trek-catalog.test.js
//   - trek data and its tools (assets/treks/, tools/trek/)     -> the trek tests (trek*.test.js)
//   - a test file itself (tests/<name>.test.js)                -> that test
//   - app files with a short test of their own (RELATED)      -> that test too, at most 3
//   - anything else (index.html, shaders, harness, tokens, CI...) -> the QUICK set below (about a minute of tests)
// QUICK: the data checks plus the fastest browser tests that still open the app in both engines and both themes.
const fs = require('fs');
const path = require('path');

// INSTANT tests open no browser (well under a second each); BROWSER ones cost the time, so that list stays short.
const INSTANT = ['lint.test.js', 'peaks-data.test.js', 'maths.test.js', 'cross-writes.test.js', 'share-data.test.js', 'tokens.test.js', 'pick-tests.test.js', 'pr-notes.test.js', 'no-blind-waits.test.js'];
const BROWSER = ['smoke.test.js', 'terra-opening.test.js', 'terra-firstpaint.test.js', 'copper.test.js', 'gl-edges.test.js'];
const QUICK = [...INSTANT, ...BROWSER];

// Short tests (under ~40 s on a runner) that look at one file's own work, so a break shows before the merge, not after it
const RELATED = {
  'perf/pano.js': ['pano-phone-test.test.js'], 'src/early.js': ['pano-phone-test.test.js'],
  'src/exploded.js': ['exploded.test.js'], 'src/heights.js': ['exact-heights.test.js', 'trek-heights.test.js'], 'src/terra.js': ['terra-camera.test.js', 'terra-still-redraw.test.js', 'tiles-stuck.test.js'], 'src/tiles.js': ['tiles-shared.test.js', 'tiles-stuck.test.js'], 'src/pano.js': ['exact-heights.test.js', 'gl-terrain.test.js'],
<<<<<<< HEAD
  'src/pano-ui.js': ['quiz-names.test.js'], 'src/peak-names.js': ['peak-names.test.js'], 'src/sky-times.js': ['sky-times.test.js'], 'src/landing.js': ['game-hooks.test.js', 'opens-on-map.test.js'], 'src/dive.js': ['dive-hold.test.js', 'pano-dive.test.js'], 'src/home-map.js': ['csp-sri.test.js'], 'src/sound.js': ['sound-button.test.js'], 'src/mesh.js': ['mesh.test.js', 'pano-slide.test.js'], 'src/pano-slide.js': ['pano-slide.test.js', 'pano-dive.test.js'], 'css/app.css': ['type.test.js'], 'index.html': ['csp-sri.test.js'],
=======
  'src/pano-ui.js': ['quiz-names.test.js'], 'src/peak-names.js': ['peak-names.test.js'], 'src/sky-times.js': ['sky-times.test.js'], 'src/search.js': ['search.test.js'], 'src/landing.js': ['game-hooks.test.js', 'opens-on-map.test.js'], 'src/dive.js': ['dive-hold.test.js'], 'src/home-map.js': ['csp-sri.test.js'], 'src/sound.js': ['sound-button.test.js'], 'src/mesh.js': ['mesh.test.js', 'pano-slide.test.js'], 'src/pano-slide.js': ['pano-slide.test.js'], 'css/app.css': ['type.test.js'], 'index.html': ['csp-sri.test.js'],
>>>>>>> d9d8204 (Search any place on the map and open its panorama)
};

const MANY = 25;   // more picked tests than this take one runner too long: the whole suite on its six runners is quicker
function pick(changed, all) {
  const tests = new Set(); let wide = false;
  for (const f of changed) {
    if (/\.md$/i.test(f) || f.startsWith('docs/') || /^LICENSE/.test(f)) continue;
    if (f.startsWith('assets/treks/') || f.startsWith('tools/trek/')) { all.filter((t) => t.startsWith('trek')).forEach((t) => tests.add(t)); continue; }
    if (f.startsWith('assets/data/trek')) { all.filter((t) => t === 'trek-catalog.test.js').forEach((t) => tests.add(t)); continue; }
    const m = /^tests\/([^/]+\.test\.js)$/.exec(f);
    if (m && all.includes(m[1])) { tests.add(m[1]); continue; }
    if (m) continue;                       // a deleted test: nothing to run for it
    wide = true;
  }
  if (wide) [...new Set(changed.flatMap((f) => RELATED[f] || []))].filter((t) => all.includes(t)).slice(0, 3).forEach((t) => tests.add(t));
  if (wide) QUICK.filter((t) => all.includes(t)).forEach((t) => tests.add(t));
  if (tests.size > MANY) return { mode: 'full', tests: [], wide };
  return tests.size ? { mode: 'some', tests: [...tests].sort(), wide } : { mode: 'none', tests: [], wide };
}

// Seconds on a CI runner of the tests that take longer than most (run-all.js prints them); the rest count as TYPICAL.
// Only used to give each shard about the same work, so a rough number is fine.
const TYPICAL = 20;
const SLOW = {
  'perf-kit.test.js': 245, 'golden.test.js': 195, 'treks.test.js': 190, 'dive-mist.test.js': 165,
  'trek-pano.test.js': 150, 'terra-theme-switch.test.js': 120, 'landing.test.js': 110, 'gl-art.test.js': 100,
  'exploded.test.js': 75, 'fallback.test.js': 75, 'gl-build-fail.test.js': 75, 'a11y.test.js': 70,
  'terra-closeup-contrast.test.js': 65, 'dive.test.js': 60, 'terra-level.test.js': 55, 'lab-settings.test.js': 50, 'pixel-exact.test.js': 50,
  'sharp-still.test.js': 50, 'map-keys.test.js': 45, 'trek-film-script.test.js': 45,
};
// the files in n parts of about equal time: the longest first, each to the part with the least work so far
function shards(files, n) {
  const secs = (f) => SLOW[f] || TYPICAL, parts = Array.from({ length: n }, () => ({ t: 0, files: [] }));
  for (const f of files.slice().sort((a, b) => secs(b) - secs(a) || (a < b ? -1 : 1))) { const p = parts.reduce((a, b) => (b.t < a.t ? b : a)); p.files.push(f); p.t += secs(f); }
  return parts.map((p) => p.files.sort());
}

module.exports = { pick, shards, QUICK, INSTANT, BROWSER, RELATED, SLOW, TYPICAL };

if (require.main === module) {
  const all = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).sort();
  const changed = process.argv.slice(2).filter(Boolean);
  // no list at all (e.g. git could not diff): treat it as an app change
  const r = pick(changed.length ? changed : ['index.html'], all);
  console.log(JSON.stringify(r));
}
