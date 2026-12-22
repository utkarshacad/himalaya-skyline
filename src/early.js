// First script of the page: ask for the home map's ground before anything else arrives. On the owner's iPhone (22 Dec)
// the sky was up at 1.3 s and the ground at 3.6 s, because this download waited for every other script.
// One terrain file, whole or not at all: an error page is an error, and a connection that goes silent for 10 s is
// given up so the caller can ask again (22 Dec, iPhone: one failed download left the map as empty sky for good).
// Its source is also pasted into Terra's worker (src/terra.js), so it may use nothing from outside itself.
async function fetchWhole(url) {
  const ac = new AbortController(); let quiet = 0;
  const beat = () => { clearTimeout(quiet); quiet = setTimeout(() => ac.abort(), 10000); };
  try {
    beat(); const r = await fetch(url, { signal: ac.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const parts = [], rd = r.body.getReader();
    for (;;) { beat(); const { done, value } = await rd.read(); if (done) break; parts.push(value); }
    return new Blob(parts, { type: /\.webp$/.test(url) ? 'image/webp' : 'application/json' });
  } catch (e) { throw ac.signal.aborted ? new Error('no answer for 10 s') : e; } finally { clearTimeout(quiet); }
}
var GROUND_URL = 'assets/terrain/overview-z7-half';
var GROUND_SOFT = 'assets/terrain/overview-z7-soft.webp';   // the same ground at a quarter of the size: shown until the sharp picture is there (Terra._sharpen)
// Only the small picture goes this early: the sharp one (1.1 MB) would share the line with the code, and is asked for
// when Terra starts. { meta, soft } promises, handed over once: Terra's _loadMosaic takes them, and a retry asks again. The MapLibre fallback
// (asked for, or no WebGL2) has no use for them
var earlyGround = /[?&]engine=maplibre\b/.test(location.search) || typeof WebGL2RenderingContext === 'undefined' ? null : { meta: fetchWhole(GROUND_URL + '.json'), soft: /[?&]before\b/.test(location.search) ? Promise.reject(new Error('before')) : fetchWhole(GROUND_SOFT), pic: /[?&]before\b/.test(location.search) ? fetchWhole(GROUND_URL + '.webp') : null };
if (earlyGround) { earlyGround.meta.catch(() => {}); earlyGround.soft.catch(() => {}); }   // _loadMosaic handles a failure
function takeEarlyGround() { const g = earlyGround; earlyGround = null; return g; }
