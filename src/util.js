// Small maths helpers for the page (not the worker), one copy each. Loaded before every other src/ file but tokens.js.
// Before 19 Dec these were copied into terra.js, pano.js, game.js and landing.js (quality review 13 Dec 2026).
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const easeIO = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;              // cubic in-out
const glideIO = (t) => t < .5 ? 16 * t ** 5 : 1 - Math.pow(-2 * t + 2, 5) / 2;               // for long flights: gentle off, gentle on
