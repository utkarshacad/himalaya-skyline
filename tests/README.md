# Tests

Headless Chromium (software WebGL via SwiftShader) driving the real `index.html` on real Terrarium tiles.

```bash
cd tests && npm i
node smoke.test.js          # one test
npm test                    # every *.test.js, keeps going after a failure, prints a summary
node run-all.js terra       # only files whose name contains 'terra'
```

- `harness.js` serves the repo on a local http server (the Cache API needs a real origin), routes the
  `maplibre-gl@*` CDN URLs to `node_modules/maplibre-gl/dist`, records console errors and tile requests.
- Screenshots go to `tests/out/` (git-ignored).
- Automated browsers skip the landing intro; `open({ query: '?intro' })` keeps it (see `landing.test.js`).
- Frame timing in headless runs is not meaningful (software rasteriser); check smoothness on a real device.

## CI

`.github/workflows/tests.yml` runs every test on each pull request and each push to `main`, split into 4 parallel shards (`node run-all.js --shard=i/4`). The **All tests** check is green only when every shard passed, and `main` requires it before a merge. Each run uploads `tests/out/` screenshots as artifacts (open the run, scroll to *Artifacts*), and the run's summary page lists every test with pass/fail and time.
