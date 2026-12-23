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
// A limit that is long enough here can be too short on GitHub (2 to 4 times slower), and a long one costs nothing when the
// test passes: no wait gives up before a minute (23 Dec 2026)
const short = (s) => (code(s).match(/\btimeout(:| =) \d+\b/g) || []).filter((t) => +t.match(/\d+/)[0] < 60000).length;
check(short('{ timeout: 20000 }') === 1 && short('(page, timeout = 30000)') === 1 && short('{ timeout: 60000 }') === 0, 'the check sees a limit under a minute');
const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.js') && f !== 'harness.js' && f !== path.basename(__filename));
const bad = files.filter((f) => blind(fs.readFileSync(path.join(__dirname, f), 'utf8')));
check(files.length > 80 && !bad.length, `${files.length} test files wait for a state, or say why they can't` + (bad.length ? ': use H.hold or a real signal in ' + bad.join(', ') : ''));
const hasty = [...files, 'harness.js'].filter((f) => short(fs.readFileSync(path.join(__dirname, f), 'utf8')));
check(!hasty.length, 'no wait gives up before a minute' + (hasty.length ? ': ' + hasty.join(', ') : ''));
const vague = files.filter((f) => /real time has to pass/.test(code(fs.readFileSync(path.join(__dirname, f), 'utf8'))));
check(!vague.length, 'every H.hold says what the time is for' + (vague.length ? ': ' + vague.join(', ') : ''));
console.log(failures ? failures + ' failure(s)' : 'PASS');
process.exit(failures ? 1 : 0);
