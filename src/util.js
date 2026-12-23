// Small page helpers (not the worker), one copy each. Loaded before every other src/ file but tokens.js.
// Before 19 Dec these were copied into terra.js, pano.js, game.js and landing.js (quality review 13 Dec 2026).
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// the dark theme's snow-and-stone palette in the order of the shaders' uRk[8]; air = its map or its panorama half (design/tokens.json)
const snowStoneColours = (air) => { const S = DESIGN.themes.dark.snowStone; return [S.plain, S.forest, air.stone, air.stoneLit, S.snow, S.light, air.shade, air.haze]; };
const easeIO = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;              // cubic in-out
const glideIO = (t) => t < .5 ? 16 * t ** 5 : 1 - Math.pow(-2 * t + 2, 5) / 2;               // for long flights: gentle off, gentle on
// Test hooks (window.__game, __terra, __landing, __treks, __cabin, __diveStats) exist only for automated tests (a browser
// driven by WebDriver, as Playwright does), or when the address has ?test. Visitors get none of them (quality review 13 Dec 2026).
const TEST_HOOKS = navigator.webdriver === true || /[?&]test(&|$)/.test(location.search);
const fmtM = (n) => Math.round(n).toLocaleString('en-IN');   // metres as text: 8,849
