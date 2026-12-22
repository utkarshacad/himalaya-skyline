// The visual board shows parts copied from the game (design/board-parts.json). This opens the game, copies them again and
// fails when their make-up has changed (a class, an id or a kind of element came or went).
// To fix a failure: node tools/board-parts.js
const H = require('./harness');
const { capture } = require('../tools/board-parts');
const SAVED = require('../design/board-parts.json');
// what a part is made of, without numbers, words or places. "tucked" pins depend on how the map settles.
const makeUp = (html) => new Set([...html.matchAll(/<([a-z][\w-]*)([^>]*)>/g)].flatMap(([, tag, a]) => {
  const id = /\sid="([^"]*)"/.exec(a), cls = /\sclass="([^"]*)"/.exec(a);
  return [tag + (id ? '#' + id[1] : ''), ...(cls ? cls[1].split(/\s+/).filter((c) => c && c !== 'tucked').map((c) => tag + '.' + c) : [])]; }));
H.run('board-parts: the visual board still shows the game\'s real parts', async () => {
  const now = await capture({ sizes: ['desk'], themes: ['light'] });
  H.check(Object.keys(now).sort().join() === Object.keys(SAVED).sort().join(), 'the same parts');
  for (const k in now) {
    const a = makeUp(SAVED[k].desk.light), b = makeUp(now[k].desk.light), gone = [...a].filter((x) => !b.has(x)), came = [...b].filter((x) => !a.has(x));
    H.check(!gone.length && !came.length, `${k}${gone.length ? '; gone from the game: ' + gone.join(' ') : ''}${came.length ? '; new in the game: ' + came.join(' ') : ''}`);
  }
});
