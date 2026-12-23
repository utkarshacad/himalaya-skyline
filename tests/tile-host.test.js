// 23 Dec 2026: runs on GitHub went red because one download from the real terrain host was cut off. The stand-in host asks again
// until the tile is whole, gives up on none too early, and lets the test browser talk to nobody outside.
const { chromium } = require('playwright');
const H = require('./harness'), tiles = require('./tile-host');

H.run('the terrain host of the tests', async (keep) => {
  const whole = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(80), Buffer.from('IEND....')]), real = global.fetch; let n = 0;
  const reply = (b, status = 200) => ({ ok: status < 300, status, arrayBuffer: async () => b });
  global.fetch = async () => { n++; if (n === 1) throw new Error('ECONNRESET'); return reply(n === 2 ? whole.subarray(0, 70) : whole); };
  const got = await tiles.download(9, 1, 1);
  H.check(n === 3 && got.equals(whole), `a lost and a cut-off download are asked for again (${n} requests)`);
  global.fetch = async () => reply(null, 404);
  H.check(await tiles.download(9, 1, 1) === null, 'a tile that does not exist is not asked for twice');
  global.fetch = real;

  const url = await H.serve(), browser = await chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  const page = await browser.newPage(); await page.goto(url + 'tests/package.json');
  const ask = (u) => page.evaluate((u) => fetch(u, { mode: 'cors' }).then(async (r) => [r.status, (await r.arrayBuffer()).byteLength], () => 'no way out'), u);
  const tile = await ask('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/9/371/214.png');
  H.check(tile[0] === 200 && tile[1] > 10000, `the browser gets a real tile (${tile[1]} bytes)`);
  H.check(await ask('https://registry.npmjs.org/') === 'no way out', 'and reaches nobody outside this machine');
  return browser;
});
