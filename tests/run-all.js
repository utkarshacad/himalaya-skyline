// Runs every *.test.js (or one shard of them), keeps going after a failure, prints a summary and exits
// non-zero if anything failed. Used by `npm test` and by CI (.github/workflows/tests.yml).
//   node run-all.js                 every test
//   node run-all.js --shard=2/4     the 2nd quarter of the tests (alphabetical, round-robin)
//   node run-all.js terra smoke     only files whose name contains one of these words
// Each test gets TEST_TIMEOUT_MS (default 6 min) before it counts as failed. With GITHUB_STEP_SUMMARY set,
// a results table is written there too.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const shardArg = args.find((a) => a.startsWith('--shard='));
const filters = args.filter((a) => !a.startsWith('--'));
const TIMEOUT = +process.env.TEST_TIMEOUT_MS || 6 * 60 * 1000;

let files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).sort();
if (filters.length) files = files.filter((f) => filters.some((w) => f.includes(w)));
if (filters.length && !files.length) { console.error('no test file matches ' + filters.join(', ')); process.exit(2); }
if (shardArg) {
  const [i, n] = shardArg.slice(8).split('/').map(Number);
  if (!(i >= 1 && i <= n)) { console.error('bad --shard, want --shard=i/n'); process.exit(2); }
  files = files.filter((_, k) => k % n === i - 1);
}

function run(file) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const child = spawn(process.execPath, [file], { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const keep = (d) => { out += d; process.stdout.write(d); };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    // on timeout: SIGTERM first so Playwright can close its browser, SIGKILL if it is still there 5 s later
    const timer = setTimeout(() => { out += `\n[run-all] timed out after ${TIMEOUT / 1000} s\n`; child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 5000).unref(); }, TIMEOUT);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ file, ok: code === 0, code: signal || code, secs: (Date.now() - t0) / 1000, tail: out.trim().split('\n').slice(-6).join('\n') });
    });
  });
}

(async () => {
  const results = [], SUM = process.env.GITHUB_STEP_SUMMARY;
  // the summary table is written row by row, so a job that hits its time limit still shows what ran
  if (SUM) fs.appendFileSync(SUM, `### Tests${shardArg ? ' (shard ' + shardArg.slice(8) + ')' : ''}\n\n| | Test | Time |\n|---|---|---|\n`);
  for (const f of files) {
    console.log(`\n=== ${f} ===`);
    const r = await run(f); results.push(r);
    if (SUM) fs.appendFileSync(SUM, `| ${r.ok ? '✅' : '❌'} | \`${r.file}\` | ${r.secs.toFixed(1)} s |\n`);
  }
  const failed = results.filter((r) => !r.ok);
  console.log('\n=== Summary ===');
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.file.padEnd(32)} ${r.secs.toFixed(1)} s`);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  if (SUM) {
    const fails = failed.map((r) => `<details><summary>${r.file}</summary>\n\n\`\`\`\n${r.tail}\n\`\`\`\n</details>`).join('\n');
    fs.appendFileSync(SUM, `\n**${results.length - failed.length} passed, ${failed.length} failed**\n\n${fails}\n`);
  }
  process.exit(failed.length ? 1 : 0);
})();
