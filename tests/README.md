# Tests

Headless Chromium (software WebGL via SwiftShader) driving the real `index.html` on real Terrarium tiles.

```bash
cd tests && npm i
node smoke.test.js          # one test
npm test                    # every *.test.js, keeps going after a failure, prints a summary
node run-all.js terra       # only files whose name contains 'terra'
```

- `harness.js` serves the repo on a local http server (the Cache API needs a real origin), routes the
  `maplibre-gl@*` CDN URLs to `node_modules/maplibre-gl/dist`, records console errors and tile requests. `tile-host.js` hands out the terrain.
- Screenshots go to `tests/out/` (git-ignored).
- Automated browsers skip the opening's drift and how-to cards; `open({ visitor: true })` keeps them (see `opens-on-map.test.js`).
- Frame timing in headless runs is not meaningful (software rasteriser); check smoothness on a real device.
- **Frame stepping:** `open({ clock: true })` puts the page's time under the test's control. Time flows normally
  until `H.pauseClock(page)`; after that only `H.stepFrames(page, n)` moves it, one 16 ms animation frame per step,
  so a motion can be checked frame by frame and two runs draw the same pixels. See `test-clock.test.js`.

## CI

`.github/workflows/tests.yml` runs a quick set on each pull request (`pick-tests.js`) and every test on each push to `main`, split into 6 parallel shards (`node run-all.js --shard=i/6`). The **All tests** check is green only when everything it ran passed; never merge red. Each run uploads `tests/out/` screenshots as artifacts (open the run, scroll to *Artifacts*), and the run's summary page lists every test with pass/fail and time.
