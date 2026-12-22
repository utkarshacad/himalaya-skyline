// No blind waits: a fixed sleep is too short on a slow machine (a false alarm) and too long on a fast one. Tests wait for
// a state (H.panoDrawn, H.terraDrawn, H.homeSettled, waitForFunction) or, when there is nothing to wait for, use
// H.hold(page, ms, why). No browser: reads the test files.
const fs = require('fs'), path = require('path');
let failures = 0;
function check(ok, msg) { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) failures++; }
const code = (s) => s.replace(/^\s*\/\/.*$/gm, '');
const blind = (s) => (code(s).match(/\.waitForTimeout\(/g) || []).length;

console.log('no-blind-waits');
check(blind('a();\nawait page.waitForTimeout(5);') === 1 && blind('// page.waitForTimeout(5)') === 0, 'the check sees a fixed wait, and not a comment about one');
const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.js') && f !== 'harness.js' && f !== path.basename(__filename));
const bad = files.filter((f) => blind(fs.readFileSync(path.join(__dirname, f), 'utf8')));
check(files.length > 80 && !bad.length, `${files.length} test files wait for a state, or say why they can't` + (bad.length ? ': use H.hold or a real signal in ' + bad.join(', ') : ''));
console.log(failures ? failures + ' failure(s)' : 'PASS');
process.exit(failures ? 1 : 0);
