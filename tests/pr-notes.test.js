// The pull request notes check (tests/pr-notes.js): what it asks for and what it lets through. No browser, no network.
const fs = require('fs'), path = require('path');
const { problems, redMain, MAX_LINES } = require('./pr-notes');

let failures = 0;
function check(ok, msg) { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) failures++; }
const SHA = 'abcdef1234567890abcdef1234567890abcdef12', code = [{ name: 'src/pano.js', lines: 20 }];
const run = (o) => problems({ body: '', files: code, commits: [SHA], mainRed: '', ...o });
const REVIEWED = 'Text\r\n\r\nReviewed: abcdef1 by a fresh Claude session. No blockers.\r\n';

console.log('pr-notes');
check(run({}).length === 1 && /No review/.test(run({})[0]), 'a code change without a review is stopped');
check(run({ body: null }).length === 1, 'an empty description is stopped, not a crash');
check(run({ body: REVIEWED }).length === 0, 'a reviewed code change passes');
check(run({ body: '**Reviewed:** `abcdef1` by a fresh session' }).length === 0, 'bold label and code marks are fine');
check(run({ body: 'Reviewed: yes' }).length === 1, '"Reviewed: yes" is not a review');
check(/not a commit/.test(run({ body: 'Reviewed: 1234567 by someone' })[0]), 'the reviewed commit must be in the pull request');
check(run({ files: [{ name: 'docs/HANDOFF.md', lines: 900 }, { name: 'CLAUDE.md', lines: 2 }], mainRed: 'x' }).length === 0, 'a docs-only change needs no notes');

const form = '<!-- Reviewed: <commit> by <who> -->\nReviewed:\n';
check(run({ body: form + 'Reviewed: abcdef1 by a fresh session. Fine.' }).length === 0, 'a review added below the blank form line counts');
check(run({ body: 'Reviewed: 1234567 by x\nReviewed: abcdef1 by x' }).length === 0, 'a second review counts next to an older one');
check(run({ body: 'Reviewed:\nabcdef1 by x' }).length === 1, 'a blank label does not take the next line');
check(run({ body: '<!-- a\nReviewed: abcdef1 by x\n-->' }).length === 1 && run({ body: '<!-- a\nReviewed: abcdef1 by x' }).length === 1, 'a hidden comment is not a review');
check(run({ body: 'Reviewed: abcdef1 by <who>. <what they found>' }).length === 1, 'a copied placeholder is not a review');

const big = [{ name: 'src/pano.js', lines: MAX_LINES + 1 }];
check(run({ body: REVIEWED, files: [{ name: 'src/pano.js', lines: MAX_LINES }] }).length === 0, 'exactly the limit is not large');
check(/changed lines/.test(run({ body: REVIEWED, files: big })[0]), 'a large change needs a reason');
check(run({ body: REVIEWED + 'Large because: one file moved as it is.', files: big }).length === 0, 'a large change with a reason passes');
check(run({ body: REVIEWED, files: [...code, { name: 'assets/a.json', lines: 9000 }, { name: 'tests/package-lock.json', lines: 9000 }] }).length === 0, 'assets and lock files do not count as size');

check(/main failed/.test(run({ body: REVIEWED, mainRed: 'https://x/1' })[0]), 'a red main must be dealt with first');
check(run({ body: REVIEWED + 'Main red: this fixes it.', mainRed: 'https://x/1' }).length === 0, 'the fix for a red main passes');

const r = (conclusion, html_url) => ({ conclusion, html_url });
check(redMain([r('cancelled', 'a'), r('failure', 'b'), r('success', 'c')]) === 'b', 'a cancelled run is skipped, the failed one behind it counts');
check(redMain([r('success', 'a'), r('failure', 'b')]) === '' && redMain([]) === '', 'a green main, or none yet, is healthy');
check(redMain([r('timed_out', 'a')]) === 'a', 'a run that timed out is not healthy');

const template = fs.readFileSync(path.join(__dirname, '../.github/pull_request_template.md'), 'utf8');
check(run({ body: template, files: big, mainRed: 'x' }).length === 3, 'the unfilled form answers nothing');

console.log(failures ? failures + ' FAILED' : 'all passed');
process.exit(failures ? 1 : 0);
