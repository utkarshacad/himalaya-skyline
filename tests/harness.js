// Headless Chromium harness for Himalaya Skyline.
// Serves the repo over a local http server (the Cache API needs a real origin), routes the MapLibre CDN to
// tests/node_modules, and records console errors and Terrarium tile requests.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
const ML = path.join(__dirname, 'node_modules', 'maplibre-gl', 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };

let server = null, base = '';
function serve() {
  if (server) return Promise.resolve(base);
  server = http.createServer((req, res) => {
    const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise((res) => server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}/`; server.unref(); res(base); }));
}

const LAUNCH_ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];

// open({ theme, viewport, noWebGL2, noMap, dpr, browser, context, blockTiles, init, lines, rivers, clock, visitor, drawSwitch })  drawSwitch: see drawing()  visitor: act as a real visitor (no WebDriver flag, so no test hooks)  clock: frame stepping, see pauseClock  rivers: switch the (default-off) rivers on  lines: 'silver' brings back the drawn dark look with its flow lines (no look uses them since 22 Dec 2026); true keeps whatever lines the look has  init: a function run before the page's scripts
// noMap: MapLibre fails to load, so only the panorama's own tile fetches show up in `requests` → { page, browser, context, errors, requests }
async function open(opts = {}) {
  const url = await serve();
  const browser = opts.browser || await chromium.launch({ args: LAUNCH_ARGS });
  const context = opts.context || await browser.newContext({ viewport: opts.viewport || { width: 1330, height: 640 }, deviceScaleFactor: opts.dpr || 1 });
  const page = await context.newPage();
  const errors = [], requests = [];
  // noMap serves an empty MapLibre with no CORS header, so the integrity-checked load is refused: expected there, so it isn't counted
  page.on('console', (m) => { if (m.type() === 'error' && !(opts.noMap && /integrity/.test(m.text()))) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e)));
  // Content Security Policy violations count as console errors in every test
  await page.exposeFunction('__cspViolation', (m) => errors.push('CSP: ' + m));
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.__cspViolation(e.violatedDirective + ' blocked ' + e.blockedURI)));
  page.on('request', (r) => { if (/terrarium/.test(r.url())) requests.push(r.url()); });
  await page.route(/maplibre-gl@[^/]+\/dist\/(.+)$/, (route) => {
    const f = path.join(ML, route.request().url().match(/dist\/([^?]+)/)[1]);
    if (opts.noMap) return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });   // loads, defines nothing
    if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
    const body = opts.mapBody ? opts.mapBody(f, fs.readFileSync(f)) : fs.readFileSync(f);   // mapBody: a test can alter the served bytes
    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'text/plain', headers: { 'access-control-allow-origin': '*' }, body });   // the CDNs send CORS headers (needed for SRI)
  });
  if (opts.blockTiles) await page.route(/terrarium/, (route) => (opts.blockTiles(route.request().url()) ? route.abort() : route.continue()));
  // the app opens in the light theme by default; keepTheme pins the theme a test asks for (dark unless it says light)
  await page.addInitScript(({ theme, noWebGL2, rivers }) => {
    if (rivers) window.HS_RIVERS = true;                 // rivers are off by default (owner, Dec 2026)
    try { localStorage.setItem('himalaya-skyline-prefs', JSON.stringify({ theme: theme || 'dark', keepTheme: true })); } catch (e) {}
    if (noWebGL2) {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type === 'webgl2' ? null : orig.call(this, type, ...rest); };
    }
  }, { theme: opts.theme, noWebGL2: !!opts.noWebGL2, rivers: !!opts.rivers });
  // clock: put the page's time (performance.now, Date, timers, requestAnimationFrame) under the test's control.
  // Time still flows normally until a test calls pauseClock(page); then only stepFrames(page, …) moves it, so a
  // motion can be checked frame by frame and two runs draw the same frame (Exploded View's test hook, 18 Dec)
  if (opts.clock) await page.clock.install();
  if (opts.visitor) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));   // looks like a visitor: no test hooks (tests/test-hooks.test.js)
  if (opts.drawSwitch) await page.addInitScript(DRAW_SWITCH);
  if (opts.init) await page.addInitScript(opts.init);
  // Terra is the default map since 18 Dec. Most tests were written on MapLibre (the old default) and use its API, so a
  // query that names no engine is pinned to ?engine=maplibre; Terra tests ask for engine=terra, and engine=default
  // opens the bare page (tests/engine-default.test.js).
  let q = opts.query || '';
  if (/[?&]engine=default\b/.test(q)) q = q.replace(/[?&]engine=default\b/, '').replace(/^&/, '?');
  else if (!/[?&]engine=/.test(q)) q = q ? q + '&engine=maplibre' : '?engine=maplibre';
  await page.goto(url + 'index.html' + q);   // opts.query: appended to the url, e.g. '?intro' keeps the landing intro
  if (!opts.visitor || /[?&]test(&|$)/.test(q)) await page.waitForFunction(() => !!window.__game);
  page.__lines = opts.lines;
  // the drawn dark look the silver lines were tuned on (owner's picks, 10-13 Dec), until flow lines go altogether
  if (opts.lines === 'silver') await page.evaluate(() => { Object.assign(GL_THEMES.dark, { rock: null, bake: { shadow: 0, ao: 0, warm: 0, sunEl: 20 }, skyTop: '#0b0d11', skyHor: '#2b313a', glow: '#8d939c', mist: '#3a414b', mistK: 1, line: '#ffffff', skyA: .58, ridgeA: .55, sunEl: 40,
    flowCol: '#cfd8e2', flowGain: 1.5, flowMax: .55, flowBlur: 2, flowSoft: .35, flowGlow: .25, glowCol: '#bfd4ea', gullyK: .7 }); GLPano.setTheme(PREFS.theme); });
  return { page, browser, context, errors, requests };
}

// A software-drawn 3D frame takes seconds on a CI runner. Steps that only read the app's state (positions, counters, which
// card is up) can run with drawing off: every WebGL2 draw call returns at once, all other code runs as usual. Never read
// pixels or depth while it is off, and draw a new frame after switching it on. Needs open({ drawSwitch: true }), or
// page.addInitScript(H.DRAW_SWITCH) before the page loads.
const DRAW_SWITCH = () => {
  const P = WebGL2RenderingContext.prototype; window.__draw = true;
  for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) { const f = P[k]; P[k] = function (...a) { if (window.__draw) return f.apply(this, a); }; }
};
async function drawing(page, on) {
  if (!await page.evaluate((on) => typeof window.__draw === 'boolean' && ((window.__draw = on), true), on)) throw new Error('drawing(): this page was opened without the draw switch');
}

// enter a viewpoint directly (no map fly-in) and wait until the visible view is fully drawn
async function enter(page, id, timeout = 90000) {
  const ok = await page.evaluate(async (id) => {
    const def = window.__game.VIEWPOINTS.find(v => v.id === id);
    const ok = await window.__game.enterViewpoint(def);
    if (ok) window.__game.showPlay();
    return ok;
  }, id);
  if (!ok) throw new Error('enterViewpoint failed for ' + id);
  await page.waitForFunction(() => window.__game.ready(), null, { timeout, polling: 200 });
  // software GL draws flow lines slowly: tests that don't look at them switch them off (open({ lines: true }) keeps them)
  if (!page.__lines) await page.evaluate(() => window.__game.setArt({ flow: false }));
}

// after game.goHome(): wait until the panorama's frame loop sleeps (tickAsleep), not for a fixed time. With no map, reduced
// motion or a non-mist look the loop sleeps before the CSS fade and goHome's clean-up timer end: don't use it to check those
async function homeSettled(page, timeout = 180000) {   // the way back is a few seconds of heavy frames, minutes on a slow runner
  await page.waitForFunction(() => window.__game.tickAsleep(), null, { timeout, polling: 50 });
}

// Terra camera at rest (it cannot see a finger still held down): no fly animation, no coasting after a swipe, and the spring has reached its target
// The frames on the way are not painted (see terraDrawn)
async function terraIdle(page, timeout = 30000) {
  await page.waitForFunction(() => !!window.__terra, null, { timeout, polling: 50 });
  await unpainted(page, () => page.waitForFunction(() => { const t = window.__terra; return !t.anim && !t.coasting && ['lon', 'lat', 'zoom', 'pitch', 'bearing'].every((p) => Math.abs(t.s[p] - t.t[p]) < 1e-3); }, null, { timeout, polling: 50 }));
}

// n animation frames of the page: "after the next redraw", however slow the machine is
async function frames(page, n = 2) {
  await page.evaluate(async (n) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);
}

// the open panorama has come to rest and its latest state is drawn: the view has settled (sharp frame, depth grid read)
// and no redraw is waiting. Call it after anything that moves the view or changes a layer
async function panoDrawn(page, timeout = 60000) {
  await page.waitForFunction(() => (GLPano.ok && GLPano.mesh ? GLPano.still && !needDraw : window.__game.ready() && !needDraw), null, { timeout, polling: 50 });
  await frames(page);
}

// the same for Terra's map: its frame loop sleeps, so the camera, the close-up detail and the mist have all stopped easing,
// and the result is drawn. _needDraw alone is not enough: it is off between two frames of an ease. The ease needs about 60
// frames, and a CI runner may take 2 s to paint one, so the frames on the way are not painted, only the one at rest
async function terraDrawn(page, timeout = 60000) {
  await page.waitForFunction(() => window.__terra && window.__terra.ready, null, { timeout, polling: 50 });
  await unpainted(page, () => terraAsleep(page, timeout), true);
  await terraAsleep(page, timeout);
  await frames(page);
}
// only waits for the loop to sleep and never asks for a picture: for a test that checks that the map redraws by itself
async function terraAsleep(page, timeout = 60000) {
  await frames(page);
  await page.waitForFunction(() => window.__terra.ready && !window.__terra._running, null, { timeout, polling: 50 });
}
// run a wait while Terra's loop runs as usual but paints nothing; then ask for a picture, if one was missed or `redraw`
async function unpainted(page, wait, redraw = false) {
  await page.evaluate(() => { const t = window.__terra; t.__missed = false; t._draw = () => { t.__missed = true; }; });
  try { await wait(); } finally { await page.evaluate((redraw) => { const t = window.__terra; delete t._draw; if (redraw || t.__missed) t._needDraw = true; }, redraw); }
}

// a fixed wait, only for what has no signal to wait for: proving that nothing happens, or the pace of a person's input.
// tests/no-blind-waits.test.js keeps page.waitForTimeout out of the tests
async function hold(page, ms, why) {
  if (!why) throw new Error('hold(): say why nothing can be waited for');
  await page.waitForTimeout(ms);
}

// a screenshot waits for the next drawn frame; on a CI runner one software-WebGL frame of the landing can take
// longer than Playwright's 30 s default, which failed landing.test.js on main (c5a2d34) with no real bug
const SHOT_MS = 180000;

async function shot(page, name) {
  fs.mkdirSync(OUT, { recursive: true });
  const f = path.join(OUT, name + '.png');
  await page.screenshot({ path: f, timeout: SHOT_MS });
  return f;
}

// decode a screenshot into { width, height, px(x, y) → [r, g, b] }
async function pixels(page) {
  const { PNG } = require('pngjs');
  const png = PNG.sync.read(await page.screenshot({ timeout: SHOT_MS }));
  return { width: png.width, height: png.height, data: png.data,
    px: (x, y) => { const i = (Math.round(y) * png.width + Math.round(x)) * 4; return [png.data[i], png.data[i + 1], png.data[i + 2]]; } };
}

// frame stepping (needs open({ clock: true })): freeze the page's time, then advance it n frames of ms each.
// Each 16 ms step fires one animation frame with the stepped time, as a real frame would.
async function pauseClock(page) {
  // 1 s ahead of the page (the clock can only move forward; timers due in that second fire on the way). On a busy
  // CI runner more than 1 s can pass between reading the page's time and pausing (then Playwright refuses with
  // "Cannot fast-forward to the past"): read the time again and retry with a wider margin.
  for (let tries = 0, ahead = 1000; ; tries++, ahead *= 3) {
    const t = await page.evaluate(() => Date.now());
    try { await page.clock.pauseAt(t + ahead); break; }
    catch (e) { if (tries >= 2 || !/fast-forward to the past/.test(e.message)) throw e; }
  }
  // the fake clock fires animation frames on a 16 ms grid of performance.now(); start on a grid point so a motion
  // begun now samples the same times in every run
  const now = await page.evaluate(() => performance.now()), r = now % FRAME_MS;
  if (r) await page.clock.runFor(FRAME_MS - r);
}
const FRAME_MS = 16;
async function stepFrames(page, n = 1, ms = FRAME_MS) {
  for (let i = 0; i < n; i++) await page.clock.runFor(ms);
}

// tiny assertion helpers that keep test output readable
let failures = 0;
function check(cond, msg) { if (cond) console.log('  ok   ' + msg); else { failures++; console.log('  FAIL ' + msg); } }
function done(browser) { return (browser ? browser.close() : Promise.resolve()).then(() => { console.log(failures ? `${failures} failure(s)` : 'PASS'); process.exit(failures ? 1 : 0); }); }
async function run(name, fn) {
  console.log(name);
  let browser = null;
  try { browser = await fn((b) => (browser = b)); } catch (e) { failures++; console.log('  FAIL threw: ' + (e && e.stack || e)); }
  await done(browser);
}

module.exports = { open, enter, DRAW_SWITCH, drawing, homeSettled, terraIdle, frames, panoDrawn, terraDrawn, terraAsleep, hold, shot, pixels, check, run, serve, pauseClock, stepFrames, LAUNCH_ARGS, OUT };
