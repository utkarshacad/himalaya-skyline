// First script of the page, before the style sheets and everything else.

// The phone performance kit, only with ?perf (perf/perf.js, docs/phone-perf-checklist.md). Written into the page so that it
// runs next, before any WebGL context
if (/[?&]perf(run|bar)?(=|&|$)/.test(location.search)) document.write('<script src="perf/perf.js"></script>');
// The panorama test for a phone, only with ?panotest (perf/pano.js)
if (/[?&]panotest(=|&|$)/.test(location.search)) document.write('<script src="perf/pano.js"></script>');
// Round 7 (owner: the first open sat on a black screen): while the page loads, the light theme shows paper, not the dark ink
{
  let dark = false;
  try { dark = JSON.parse(localStorage.getItem('himalaya-skyline-prefs') || '{}').theme === 'dark'; } catch (e) { /* no storage: the light theme, as everywhere */ }
  if (!dark) document.documentElement.setAttribute('data-pre', 'light');
}
// Round 11 (owner: the peak card was cut off on the iPhone): a pinch that started on a card or button zoomed the whole
// page in Safari, so the app's own pinch/twist never got it and the page stayed zoomed with its left side off screen.
// Safari ignores user-scalable=no, but cancelling its gesture events keeps the page at 1x; the map and panorama still
// get the raw two-finger touches
['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault(), { passive: false }));

// Ask for the home map's ground before anything else arrives. On the owner's iPhone (22 Dec)
// the sky was up at 1.3 s and the ground at 3.6 s, because this download waited for every other script.
// One terrain file, whole or not at all: an error page is an error, and a connection that goes silent for 10 s is
// given up so the caller can ask again (22 Dec, iPhone: one failed download left the map as empty sky for good).
// Its source is also pasted into the tile worker (src/tiles.js), so it may use nothing from outside itself.
async function fetchWhole(url) {
  const ac = new AbortController(); let quiet = 0;
  const beat = () => { clearTimeout(quiet); quiet = setTimeout(() => ac.abort(), 10000); };
  try {
    beat(); const r = await fetch(url, { signal: ac.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const parts = [], rd = r.body.getReader();
    for (;;) { beat(); const { done, value } = await rd.read(); if (done) break; parts.push(value); }
    return new Blob(parts);
  } catch (e) { throw ac.signal.aborted ? new Error('no answer for 10 s') : e; } finally { clearTimeout(quiet); }
}
var GROUND_URL = 'assets/terrain/overview-z7-half';
var GROUND_SOFT = 'assets/terrain/overview-z7-soft.bin';   // the same ground at a quarter of the size: shown until the sharp picture is there (Terra._sharpen)
// Only the small picture goes this early: the sharp one (1.1 MB) would share the line with the code, and is asked for
// when Terra starts. { meta, soft } promises, handed over once: Terra's _loadMosaic takes them, and a retry asks again. The MapLibre fallback
// (asked for, no WebGL2, or a browser too old to unpack them) has no use for them
var earlyGround = /[?&]engine=maplibre\b/.test(location.search) || typeof WebGL2RenderingContext === 'undefined' || typeof DecompressionStream === 'undefined' ? null : { meta: fetchWhole(GROUND_URL + '.json'), soft: fetchWhole(GROUND_SOFT) };
if (earlyGround) { earlyGround.meta.catch(() => {}); earlyGround.soft.catch(() => {}); }   // _loadMosaic handles a failure
function takeEarlyGround() { const g = earlyGround; earlyGround = null; return g; }
