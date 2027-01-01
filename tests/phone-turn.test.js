// The panorama turns with the phone (owner, 27 Dec 2026): a tap on the compass and the view looks where the phone points; by hand or
// with a second tap it ends. The readings here are made up: what a real compass says, only a real phone can tell.
const H = require('./harness');
const near = (a, b, e = 0.01) => Math.abs(((a - b + 540) % 360) - 180) < e * 180 / Math.PI;
H.run('phone-turn: the view follows the phone', async (keep) => {
  await H.serve();
  const browser = await require('playwright').chromium.launch({ args: H.LAUNCH_ARGS }); keep(browser);
  const { page, errors } = await H.open({ browser, theme: 'light', noMap: true, context: await browser.newContext({ viewport: { width: 393, height: 700 }, hasTouch: true, isMobile: true, permissions: ['accelerometer', 'gyroscope', 'magnetometer'] }) });
  await H.enter(page, 'kalapatthar'); await H.panoDrawn(page);
  // alpha counts against the clock: a phone held upright at alpha a looks at 360 - a
  const point = (alpha, beta, more = {}, name = 'deviceorientationabsolute') => page.evaluate(([n, o]) => { dispatchEvent(Object.assign(new Event(n), { alpha: 0, beta: 90, gamma: 0, ...o })); }, [name, { alpha, beta, ...more }]);
  const look = () => page.evaluate(() => ({ h: view.heading * 180 / Math.PI, p: view.pitch * 180 / Math.PI, on: PhoneTurn.on }));
  const settle = async () => { await page.evaluate(() => { window.__s = null; }); return page.waitForFunction(() => { const s = window.__s || (window.__s = {}), same = s.h === view.heading && s.p === view.pitch; s.h = view.heading; s.p = view.pitch; s.n = same ? (s.n || 0) + 1 : 0; return s.n > 8; }, null, { polling: 30 }); };
  if (!await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) throw new Error('this page must be a touch screen');
  await page.click('#rose'); await page.waitForFunction(() => PhoneTurn.on); await H.shot(page, 'phone-turn');
  await point(270, 100); await settle(); let v = await look();
  H.check(near(v.h, 90) && Math.abs(v.p - 10) < 0.3, `held towards the east, ten degrees up, it looks there (${v.h.toFixed(1)}, ${v.p.toFixed(1)})`);
  await point(300, 90); await settle(); v = await look(); H.check(near(v.h, 60) && Math.abs(v.p) < 0.3, `and follows (${v.h.toFixed(1)}, ${v.p.toFixed(1)})`);
  const frames = await page.evaluate(() => stats.glFrames); await point(300.02, 90); await H.hold(page, 300, 'nothing may be drawn, so there is nothing to wait for');
  H.check(await page.evaluate((f) => stats.glFrames - f, frames) <= 1, 'the trembling of the sensor draws nothing');
  // by hand
  await page.mouse.move(200, 110); await page.mouse.down(); await page.mouse.move(120, 110, { steps: 4 }); await page.mouse.up(); await page.waitForFunction(() => !PhoneTurn.on);
  const h = (await look()).h; await point(90, 90); await settle(); H.check(!near((await look()).h, 270), `a drag takes over (from ${h.toFixed(0)})`);
  // the compass once more: on, then off and north
  await page.click('#rose'); await page.waitForFunction(() => PhoneTurn.on); await point(180, 90); await settle(); H.check(near((await look()).h, 180), 'on again');
  await page.click('#rose'); await settle(); v = await look(); H.check(!v.on && near(v.h, 0), 'a second tap ends it and faces north');
  await page.evaluate(() => animateTo(2, 0, 1300)); await page.click('#rose'); await page.waitForFunction(() => PhoneTurn.on); await point(200, 90); await settle(); v = await look();
  H.check(v.on && near(v.h, 160), `a view that still glides does not switch it off (${v.on}, ${v.h.toFixed(0)})`);
  // sideways the compass still speaks of the top edge, a quarter turn from where the camera looks
  const side = await page.evaluate(() => [-90, 90].map((gamma) => { let got = null; const stop = PhonePose.listen((p) => { got = p.heading * 180 / Math.PI; });
    dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: 0, beta: 0, gamma, webkitCompassHeading: 30 })); stop(); return got; }));
  H.check(near(side[0], 120) && near(side[1], 300), `an iPhone held sideways looks a quarter turn from its top edge (${side.map((x) => x.toFixed(0))})`);
  // an iPhone: alpha has any zero, the true compass comes beside it; past the upright it may turn round
  const ios = await page.evaluate(() => { const out = []; const stop = PhonePose.listen((p) => out.push(p.heading * 180 / Math.PI));
    const say = (alpha, beta, c) => dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha, beta, gamma: 0, webkitCompassHeading: c }));
    say(10, 60, 120); for (let i = 0; i < 40; i++) say(10, 95, 300); say(340, 85, 150); stop(); return [out[0], out[40], out[41]]; });
  H.check(near(ios[0], 120) && near(ios[1], 120) && near(ios[2], 150), `an iPhone's own zero is learned, a compass turned round is not (${ios.map((x) => x.toFixed(0))})`);
  H.check(errors.length === 0, 'no console errors ' + errors.join(' | ').slice(0, 200));
  return browser;
});
