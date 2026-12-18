// Trek catalog (assets/data/treks-catalog.json, built by tools/trek/build-catalog.py): shape checks, no browser needed.
const fs = require('fs'), path = require('path');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets/data/treks-catalog.json'), 'utf8'));
let fails = 0;
const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
const T = D.treks;
check(T.length >= 200 && D.count === T.length, `${T.length} treks, count field matches`);
check(new Set(T.map(t => t.id)).size === T.length && T.every(t => /^[a-z0-9-]+$/.test(t.id)), 'ids unique and url-safe');
check([1, 2, 3, 4, 5].every(l => T.some(t => t.level === l)) && T.every(t => D.levels[t.level] === t.levelLabel), 'every level 1-5 used, labels match');
check(T.every((t, i) => !i || T[i - 1].level <= t.level), 'sorted easiest to hardest');
const countries = new Set(['India', 'Nepal', 'Pakistan', 'Bhutan', 'China (Tibet)']);
const bad = T.filter(t => !t.name || !countries.has(t.country) || !['himalaya', 'karakoram', 'hindukush'].includes(t.range) ||
  !['open', 'restricted', 'closed'].includes(t.status) || typeof t.verified !== 'boolean' ||
  (t.highPoint.m !== null && !(t.highPoint.m >= 1500 && t.highPoint.m <= 7000)) || (t.days && !(t.days.min > 0 && t.days.max >= t.days.min)));
check(!bad.length, `every trek has a valid country, range, status, high point and days${bad.length ? ': ' + bad.map(t => t.id).join(', ') : ''}`);
check(T.filter(t => t.highPoint.m !== null).length >= T.length - 5, 'nearly every trek has a high point in metres');
// spot checks against the research (Dec 2026)
const by = (s) => T.find(t => t.name.startsWith(s));
check(by('KGL').status === 'closed' && by('Kalindi Khal').status === 'closed', 'Kashmir Great Lakes and Kalindi Khal are closed');
check(by('Everest Base Camp').level === 4 && by('Snowman').level === 5 && by('Triund').level === 1, 'EBC 4, Snowman 5, Triund 1');
check(T.filter(t => t.range !== 'himalaya').every(t => t.country === 'Pakistan'), 'only Pakistan has Karakoram / Hindu Kush rows');
console.log(fails ? `\n${fails} failed` : '\ntrek-catalog: all passed');
process.exit(fails ? 1 : 0);
