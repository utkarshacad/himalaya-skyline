// Runs every *.test.js (or some of them), keeps going after a failure, and exits non-zero if anything failed.
// Used by `npm test` and by CI (.github/workflows/tests.yml).
//   node run-all.js                 every test
//   node run-all.js --changed       what a pull request with your changes would run (pick-tests.js, against origin/main)
//   node run-all.js --shard=2/4     the 2nd of 4 parts, split so each takes about as long
//   node run-all.js terra smoke     only files whose name contains one of these words
//   --jobs=3  run 3 at a time (a test that measures time can fail that way: run it alone before believing it)
// Output is short on purpose: one line a test, and for a failure only its failed checks. The full output of each test
// is in out/logs/<test>.log; --verbose prints it as it comes.
// Each test gets TEST_TIMEOUT_MS (default 6 min) before it counts as failed. With GITHUB_STEP_SUMMARY set,
// a results table is written there too.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { pick, shards } = require('./pick-tests');

const args = process.argv.slice(2);
const shardArg = args.find((a) => a.startsWith('--shard='));
const known = /^--(changed|verbose|shard=\d+\/\d+|jobs=[1-9]\d*)$/, odd = args.filter((a) => a.startsWith('--') && !known.test(a));
if (odd.length) { console.error('unknown option ' + odd.join(' ')); process.exit(2); }
const filters = args.filter((a) => !a.startsWith('--'));
const VERBOSE = args.includes('--verbose'), JOBS = +((args.find((a) => a.startsWith('--jobs=')) || '').slice(7)) || 1;
const LOGS = path.join(__dirname, 'out', 'logs');
const TIMEOUT = +process.env.TEST_TIMEOUT_MS || 6 * 60 * 1000;

let files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).sort();
if (filters.length) files = files.filter((f) => filters.some((w) => f.includes(w)));
if (filters.length && !files.length) { console.error('no test file matches ' + filters.join(', ')); process.exit(2); }
if (args.includes('--changed')) {
  const git = (...a) => execFileSync('git', a, { cwd: path.join(__dirname, '..'), encoding: 'utf8' }).split('\n').filter(Boolean);
  const changed = [...git('diff', '--name-only', git('merge-base', 'origin/main', 'HEAD')[0]), ...git('ls-files', '--others', '--exclude-standard')];
  const want = changed.length ? pick(changed, files) : { mode: 'none' };
  if (want.mode !== 'full') files = want.tests || [];
  if (!files.length) { console.log('No tests needed: nothing but docs changed.'); process.exit(0); }
}
if (shardArg) {
  const [i, n] = shardArg.slice(8).split('/').map(Number);
  if (!(i >= 1 && i <= n)) { console.error('bad --shard, want --shard=i/n'); process.exit(2); }
  files = shards(files, n)[i - 1];
}

// the failed checks of a test's output, with the lines after a crash; without any, its last lines
function failures(out) {
  const lines = out.trim().split('\n'), keep = [];
  lines.forEach((l, k) => { if (/FAIL/.test(l)) keep.push(l, ...(/threw/.test(l) ? lines.slice(k + 1, k + 4) : [])); });
  return (keep.length ? keep : lines.slice(-6)).slice(0, 20).map((l) => l.slice(0, 400)).join('\n');
}

function run(file) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const child = spawn(process.execPath, [file], { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const log = path.join(LOGS, file.replace('.test.js', '.log')); fs.writeFileSync(log, '');
    const keep = (d) => { out += d; fs.appendFileSync(log, d); if (VERBOSE) process.stdout.write(d); };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    // on timeout: SIGTERM first so Playwright can close its browser, SIGKILL if it is still there 5 s later
    const timer = setTimeout(() => { out += `\n[run-all] timed out after ${TIMEOUT / 1000} s\n`; child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 5000).unref(); }, TIMEOUT);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ file, ok: code === 0, secs: (Date.now() - t0) / 1000, tail: code === 0 ? '' : failures(out) + (signal ? `\n[run-all] ended by ${signal}` : '') });
    });
  });
}

(async () => {
  const results = [], SUM = process.env.GITHUB_STEP_SUMMARY;
  // the summary table is written row by row, so a job that hits its time limit still shows what ran
  if (SUM) fs.appendFileSync(SUM, `### Tests${shardArg ? ' (shard ' + shardArg.slice(8) + ')' : ''}\n\n| | Test | Time |\n|---|---|---|\n`);
  fs.mkdirSync(LOGS, { recursive: true });
  const queue = files.slice();
  await Promise.all(Array.from({ length: JOBS }, async () => {
    for (let f; (f = queue.shift());) {
      if (VERBOSE) console.log(`\n=== ${f} ===`);
      const r = await run(f); results.push(r);
      console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.file.padEnd(32)} ${r.secs.toFixed(1)} s` + (r.ok ? '' : '\n' + r.tail));
      if (SUM) fs.appendFileSync(SUM, `| ${r.ok ? '✅' : '❌'} | \`${r.file}\` | ${r.secs.toFixed(1)} s |\n`);
    }
  }));
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed` + (failed.length ? ': ' + failed.map((r) => r.file).join(', ') + '. Full output: tests/out/logs/' : ''));
  if (SUM) {
    const fails = failed.map((r) => `<details><summary>${r.file}</summary>\n\n\`\`\`\n${r.tail}\n\`\`\`\n</details>`).join('\n');
    fs.appendFileSync(SUM, `\n**${results.length - failed.length} passed, ${failed.length} failed**\n\n${fails}\n`);
  }
  process.exit(failed.length || !results.length ? 1 : 0);
})();
