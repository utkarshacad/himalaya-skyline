// Camera stencil: the live camera (Chromium's fake device) under the copper outline, turned by the sensor,
// lined up by drag, and the outline style restored on exit.
const H = require('./harness');
const { chromium } = require('playwright');

H.run('camera: the outline sits over the live camera and follows the sensor', async (keep) => {
  await H.serve();
  const browser = await chromium.launch({ args: [...H.LAUNCH_ARGS, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  keep(browser);
  const context = await browser.newContext({ viewport: { width: 1000, height: 600 }, permissions: ['camera'] });
  const { page, errors } = await H.open({ theme: 'dark', noMap: true, browser, context });
  await H.enter(page, 'pangarchulla');
  await page.evaluate(() => document.getElementById('cam-btn').click());
  await page.waitForFunction(() => Cam.on && document.getElementById('cam-video').videoWidth > 0, null, { timeout: 60000 });
  await page.waitForFunction(() => GLPano.style === 'outline', null, { timeout: 60000 }); await H.frames(page);
  const st = await page.evaluate(() => ({ cls: document.getElementById('play').className, style: GLPano.style, hfov: view.hfov }));
  H.check(/\bcam\b/.test(st.cls) && st.style === 'outline', `camera mode on, outline style (${st.style})`);
  H.check(st.hfov > 0.5 && st.hfov < 1.6, `the view width follows the lens (${(st.hfov * 57.3).toFixed(1)}°)`);
  // the fake camera is a bright moving pattern: the frame is not the dark panorama any more
  const px = await H.pixels(page);
  let bright = 0; for (let y = 100; y < 500; y += 20) for (let x = 50; x < 950; x += 20) { const [r, g, b] = px.px(x, y); if (r + g + b > 110) bright++; }
  H.check(bright > 300, `the camera image shows behind the lines (${bright} bright samples)`);
  // the sensor turns the view; a drag adds a correction on top
  await page.evaluate(() => Cam.setSensor({ heading: 1.0, pitch: 0.02, roll: 0 }));
  await page.waitForFunction(() => Math.abs(view.heading - 1.0) < 0.2, null, { timeout: 60000 }).catch(() => {});   // the check below reports a miss
  const h1 = await page.evaluate(() => view.heading);
  H.check(Math.abs(h1 - 1.0) < 0.2, `the sensor sets the heading (${h1.toFixed(3)})`);
  await page.mouse.move(500, 300); await page.mouse.down(); await page.mouse.move(560, 300, { steps: 4 }); await page.mouse.up();
  const cal = await page.evaluate(() => Cam.cal());
  H.check(cal.dh < -0.01, `dragging right turns the outline (correction ${cal.dh.toFixed(3)} rad)`);
  await page.evaluate(() => Cam.setCal({ dh: 0, dp: 0 }));
  await page.evaluate(() => document.getElementById('cam-exit').click());
  await H.frames(page);
  const after = await page.evaluate(() => ({ on: Cam.on, cls: document.getElementById('play').className, style: GLPano.style }));
  H.check(!after.on && !/\bcam\b/.test(after.cls) && after.style === 'shaded', `closing the camera restores the look (${after.style})`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors[0] : ''));
  await browser.close();
});
