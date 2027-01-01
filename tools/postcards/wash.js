// The postcards' photographs, with the ink wash in the file: node tools/postcards/wash.js [id ...]
// assets/postcards/<id>.jpg (the photograph) -> assets/postcards/wash/<id>.jpg (what the card shows). Run it after adding or changing one.
// The page used to put this filter on the photograph itself. An iPhone works such a filter out again whenever the layer of an animated card
// comes or goes, which froze an opening card four times.
const fs = require('fs'), path = require('path');
const { chromium } = require(path.join(__dirname, '../../tests/node_modules/playwright'));
const DIR = path.join(__dirname, '../../assets/postcards'), WIDTH = 340, DPR = 3;   // a phone's card: 314 wide, a laptop's 376 at 2

const FILTER = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
  <!-- ink-wash: almost no colour, soft posterised washes, lifted blacks, paper grain -->
  <filter id="lp-inkwash" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer><feFuncR type="table" tableValues="0 .1 .32 .62 .86 1"/><feFuncG type="table" tableValues="0 .1 .32 .62 .86 1"/><feFuncB type="table" tableValues="0 .1 .32 .62 .86 1"/></feComponentTransfer>
    <feGaussianBlur stdDeviation="0.6"/>
    <feComponentTransfer>
      <feFuncR type="discrete" tableValues=".24 .33 .42 .52 .62 .71 .79 .86 .92 .96 .975"/>
      <feFuncG type="discrete" tableValues=".26 .35 .44 .54 .63 .72 .80 .865 .915 .95 .965"/>
      <feFuncB type="discrete" tableValues=".31 .40 .49 .58 .66 .74 .81 .86 .905 .935 .945"/>
    </feComponentTransfer>
    <feGaussianBlur stdDeviation="0.45" result="wash"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="7" result="grain"/>
    <feColorMatrix in="grain" type="matrix" values="0 0 0 0 .5  0 0 0 0 .47  0 0 0 0 .43  0 0 0 -1.2 .6" result="grainA"/>
    <feBlend in="wash" in2="grainA" mode="multiply"/>
  </filter>
</svg>`;

(async () => {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(DIR).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4));
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), page = await browser.newPage({ deviceScaleFactor: DPR, viewport: { width: 400, height: 400 } });
  fs.mkdirSync(path.join(DIR, 'wash'), { recursive: true });
  for (const id of ids) {
    const photo = fs.readFileSync(path.join(DIR, id + '.jpg')).toString('base64');
    await page.setContent(`<body style="margin:0">${FILTER}<img src="data:image/jpeg;base64,${photo}" style="display:block;width:${WIDTH}px;filter:url(#lp-inkwash) contrast(1.02)">`);
    await page.evaluate(() => document.querySelector('img').decode());
    await page.locator('img').screenshot({ path: path.join(DIR, 'wash', id + '.jpg'), type: 'jpeg', quality: 80 });
    console.log(id, (fs.statSync(path.join(DIR, 'wash', id + '.jpg')).size / 1024).toFixed(0) + ' KB');
  }
  await browser.close();
})();
