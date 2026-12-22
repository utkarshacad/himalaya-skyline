// 22 Dec 2026: Sound lived inside landing.js, so the panorama's and the map's own buttons called a Sound they could not
// see, and the click was lost in a try/catch. Also: the sound button must show its picture, not "undefined".
const H = require('./harness');
H.run('sound: every file can play it, and its button shows a picture', async (keep) => {
  const { page, errors, browser } = await H.open({ theme: 'light', query: '?engine=terra', drawSwitch: true }); keep(browser);
  await H.homeSettled(page); await H.drawing(page, false);
  const got = await page.evaluate(() => {
    const box = document.querySelector('.lp-sound'), plays = []; const tick = Sound.tick; Sound.tick = () => plays.push(1);
    document.getElementById('map-reset').click(); document.getElementById('quiz-btn').click(); Sound.tick = tick;
    return { svg: !!box.querySelector('svg'), text: box.textContent.trim(), plays: plays.length };
  });
  H.check(got.svg && !got.text, `the sound button is a picture without stray text (${JSON.stringify(got.text)})`);
  H.check(got.plays === 2, `the map's reset button and the quiz button play their click (${got.plays})`);
  H.check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors[0] : ''));
  return browser;
});
