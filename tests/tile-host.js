// The terrain host, played by this machine. The app asks s3.amazonaws.com for its height tiles, and on GitHub now and then
// one of those downloads was cut off ("ERR_CONNECTION_RESET"): the test went red with nothing wrong in the app. Now the test
// browser is sent here instead. A real tile is fetched from the real host once, with retries, kept
// in tests/.tiles, and served from there to every test. The app itself is not changed and does not notice.
// It plays Google's font host too, with an empty style sheet: the prototypes and trek films ask for it, no test needs it.
const http = require('http'), https = require('https'), net = require('net'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const HOSTS = ['s3.amazonaws.com', 'elevation-tiles-prod.s3.amazonaws.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const KEPT = path.join(__dirname, '.tiles'), TILE = /terrarium\/(\d+)\/(\d+)\/(\d+)\.png$/;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const going = new Map();
async function download(z, x, y) {
  const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`; let why;
  for (const wait of [0, 500, 2000, 5000, 10000]) {
    await sleep(wait);
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (r.status === 404 || r.status === 403) return null;   // there is no such tile
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = Buffer.from(await r.arrayBuffer()); if (b.length < 60 || b.readUInt32BE(0) !== 0x89504e47 || !b.includes('IEND', b.length - 12)) throw new Error('not a whole PNG');
      return b;
    } catch (e) { why = e; }
  }
  throw why;
}
async function tile(z, x, y) {
  const file = path.join(KEPT, `${z}-${x}-${y}.png`);
  if (fs.existsSync(file)) return fs.readFileSync(file);
  if (!going.has(file)) going.set(file, download(z, x, y).then((b) => {
    if (b) { fs.mkdirSync(KEPT, { recursive: true }); const part = `${file}.${process.pid}`; fs.writeFileSync(part, b); fs.renameSync(part, file); }   // whole or not at all: tests may run side by side
    return b;
  }).finally(() => going.delete(file)));
  return going.get(file);
}

// starts the host -> the browser switches that lead to it. The certificate is made for this run and trusted by no one else.
// The browser reaches it through a small proxy, which lets it talk to nobody outside: a test depends on this machine only
async function start() {
  const pem = execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', '-', '-out', '-', '-days', '2', '-subj', '/CN=tiles'], { stdio: ['ignore', 'pipe', 'ignore'] });
  const host = https.createServer({ key: pem, cert: pem }, async (req, res) => {
    const m = TILE.exec(req.url.split('?')[0]), head = { 'access-control-allow-origin': '*' };
    if (/^fonts\./.test(req.headers.host)) { res.writeHead(200, { ...head, 'content-type': 'text/css' }); return res.end(); }
    try {
      const b = m && await tile(+m[1], +m[2], +m[3]); if (!b) { res.writeHead(404, head); return res.end(); }
      res.writeHead(200, { ...head, 'content-type': 'image/png', 'content-length': b.length }); res.end(b);
    } catch (e) { console.log(`  info the terrain host does not answer (${e.message}): ${req.url}`); res.writeHead(502, head); res.end(); }
  });
  const proxy = http.createServer((req, res) => { res.writeHead(502); res.end(); });
  proxy.on('connect', (req, socket) => {
    socket.on('error', () => {});
    if (!HOSTS.includes(req.url.replace(/:443$/, ''))) return socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    const to = net.connect(host.address().port, '127.0.0.1', () => { socket.write('HTTP/1.1 200 OK\r\n\r\n'); to.pipe(socket); socket.pipe(to); });
    to.on('error', () => socket.destroy()); socket.on('close', () => to.destroy());
  });
  for (const s of [host, proxy]) { await new Promise((ok, no) => { s.on('error', no); s.listen(0, '127.0.0.1', ok); }); s.unref(); }
  return ['--ignore-certificate-errors', `--proxy-server=http://127.0.0.1:${proxy.address().port}`];
}
module.exports = { start, download };
