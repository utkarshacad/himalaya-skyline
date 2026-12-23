#!/usr/bin/env node
// Build the bundled overview height mosaic for the Terra map engine.
//
// Stitches Terrarium elevation tiles for the whole Himalaya into one lossless PNG,
// so the engine can draw the entire range as a finished picture on the first frame
// (no tile-by-tile patchwork). RGB is kept byte-exact, so the Terrarium height
// encoding (h = R*256 + G + B/256 - 32768) survives intact.
//
// Usage:  node tools/make-mosaic.js [zoom]      -> assets/terrain/overview-z<zoom>.png + .json (bounds + tile extents)
//         node tools/make-mosaic.js half        -> overview-z7-half.png + .json: every second texel of the z7 mosaic
//                                                  (nearest, so Terrarium bytes stay exact); the small first picture
//         node tools/make-mosaic.js soft        -> overview-z7-soft.png + .json: the half mosaic averaged 2x2 and rounded to
//                                                  4 m, so it is small; on screen only until the half one has arrived
//         node tools/make-mosaic.js surround [z] -> surround-z<z>.png + .json (default z4): coarse heights for the whole
//                                                  camera box (lon 55-112E, lat 4-47N), drawn as the backdrop around the range
//
// The page loads smaller lossless copies (.bin): run `python3 tools/pack-terrain.py` afterwards (then the half, soft and surround PNGs can go).
//
// Dependency-free: a minimal PNG decoder/encoder on Node's built-in zlib.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const MODE = process.argv[2] === 'half' || process.argv[2] === 'soft' ? process.argv[2] : process.argv[2] === 'surround' ? 'surround' : 'overview';
const Z = MODE === 'surround' ? parseInt(process.argv[3] || '4', 10) : parseInt(MODE === 'half' || MODE === 'soft' ? '7' : (process.argv[2] || '7'), 10);
// The camera region (decision 1 in the brief): lon 70-98E, lat 25-38N covers the whole arc.
// The surround covers the whole camera box (Terra maxBounds) so the backdrop shows real ground all around.
const [LON0, LON1, LAT0, LAT1] = MODE === 'surround' ? [40, 130, 4, 52] : [70, 98, 25, 38];
const HOSTS = [
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium',
  'https://elevation-tiles-prod.s3.amazonaws.com/terrarium',
];

const lon2tx = (lon, z) => (lon + 180) / 360 * (1 << z);
const lat2ty = (lat, z) => {
  const r = lat * Math.PI / 180;
  return (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * (1 << z);
};

// ---- minimal PNG (8-bit, colour type 2/6, no interlace) ----
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; }
const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };

function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let off = 8, w = 0, h = 0, bd = 0, ct = 0; const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString('ascii', off + 4, off + 8), data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bd = data[8]; ct = data[9]; if (bd !== 8 || (ct !== 2 && ct !== 6) || data[12] !== 0) throw new Error('unsupported PNG (bd ' + bd + ' ct ' + ct + ')'); }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 3, stride = w * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const rgb = Buffer.alloc(w * h * 3), prev = Buffer.alloc(stride), cur = Buffer.alloc(stride);
  let p = 0;
  for (let y = 0; y < h; y++) {
    const ft = raw[p++];
    for (let x = 0; x < stride; x++) {
      const rawv = raw[p + x], a = x >= bpp ? cur[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      let v;
      if (ft === 0) v = rawv; else if (ft === 1) v = rawv + a; else if (ft === 2) v = rawv + b;
      else if (ft === 3) v = rawv + ((a + b) >> 1); else if (ft === 4) v = rawv + paeth(a, b, c); else throw new Error('bad filter ' + ft);
      cur[x] = v & 0xff;
    }
    p += stride;
    for (let x = 0, o = y * w * 3; x < w; x++) { rgb[o + x * 3] = cur[x * bpp]; rgb[o + x * 3 + 1] = cur[x * bpp + 1]; rgb[o + x * 3 + 2] = cur[x * bpp + 2]; }
    cur.copy(prev);
  }
  return { w, h, rgb };
}

function encodePNG(w, h, rgb) {
  const bpp = 3, stride = w * bpp, filtered = Buffer.alloc((stride + 1) * h), prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const row = rgb.subarray(y * stride, y * stride + stride), o = y * (stride + 1);
    filtered[o] = 4;   // Paeth: terrain RGB varies smoothly, so this compresses well
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? row[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      filtered[o + 1 + x] = (row[x] - paeth(a, b, c)) & 0xff;
    }
    row.copy(prev);
  }
  const idat = zlib.deflateSync(filtered, { level: 9 });
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type, 'ascii'), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

async function fetchTile(z, x, y) {
  for (let attempt = 0; attempt < 4; attempt++) {
    for (const host of HOSTS) {
      try {
        const res = await fetch(`${host}/${z}/${x}/${y}.png`);
        if (res.ok) return Buffer.from(await res.arrayBuffer());
      } catch (e) { /* retry */ }
    }
    await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
  }
  throw new Error(`tile ${z}/${x}/${y} failed`);
}

function half() {
  const dir = path.join(__dirname, '..', 'assets', 'terrain');
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'overview-z7.json'), 'utf8'));
  const { w, h, rgb } = decodePNG(fs.readFileSync(path.join(dir, 'overview-z7.png')));
  const W = w >> 1, H = h >> 1, out = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) rgb.copy(out, (y * W + x) * 3, ((y * 2) * w + x * 2) * 3, ((y * 2) * w + x * 2) * 3 + 3);
  const png = encodePNG(W, H, out), p = path.join(dir, 'overview-z7-half.png');
  fs.writeFileSync(p, png);
  fs.writeFileSync(path.join(dir, 'overview-z7-half.json'), JSON.stringify({ ...meta, width: W, height: H, scale: 0.5, generated: new Date().toISOString().slice(0, 10) }, null, 2));
  console.log(`wrote ${p}  ${W}x${H}  (${(png.length / 1048576).toFixed(2)} MB)`);
}

function soft() {
  const dir = path.join(__dirname, '..', 'assets', 'terrain'), meta = JSON.parse(fs.readFileSync(path.join(dir, 'overview-z7.json'), 'utf8'));
  const { w, h, rgb } = decodePNG(fs.readFileSync(path.join(dir, 'overview-z7.png')));
  const W = w >> 2, H = h >> 2, out = Buffer.alloc(W * H * 3);
  const at = (x, y) => { const i = (y * w + x) * 3; return rgb[i] * 256 + rgb[i + 1] + rgb[i + 2] / 256; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {   // the four texels the half mosaic keeps
    const X = x * 4, Y = y * 4, v = Math.round((at(X, Y) + at(X + 2, Y) + at(X, Y + 2) + at(X + 2, Y + 2)) / 16) * 4;
    out[(y * W + x) * 3] = v >> 8; out[(y * W + x) * 3 + 1] = v & 255;
  }
  fs.writeFileSync(path.join(dir, 'overview-z7-soft.png'), encodePNG(W, H, out));
  fs.writeFileSync(path.join(dir, 'overview-z7-soft.json'), JSON.stringify({ ...meta, rgbSha256: undefined, width: W, height: H, scale: 0.25, generated: new Date().toISOString().slice(0, 10) }, null, 2));
  console.log(`wrote overview-z7-soft.png  ${W}x${H}`);
}

if (MODE === 'half') { half(); return; }
if (MODE === 'soft') { soft(); return; }
(async () => {
  const x0 = Math.floor(lon2tx(LON0, Z)), x1 = Math.floor(lon2tx(LON1, Z));
  const y0 = Math.floor(lat2ty(LAT1, Z)), y1 = Math.floor(lat2ty(LAT0, Z));   // y grows south
  const cols = x1 - x0 + 1, rows = y1 - y0 + 1, W = cols * 256, H = rows * 256;
  console.log(`z${Z}  tiles x[${x0}..${x1}] y[${y0}..${y1}]  =  ${cols}x${rows} = ${cols * rows} tiles  ->  ${W}x${H}px`);
  const mosaic = Buffer.alloc(W * H * 3);
  let done = 0;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const { w, h, rgb } = decodePNG(await fetchTile(Z, tx, ty));
      if (w !== 256 || h !== 256) throw new Error(`tile ${Z}/${tx}/${ty} is ${w}x${h}`);
      const ox = (tx - x0) * 256, oy = (ty - y0) * 256;
      for (let r = 0; r < 256; r++) rgb.copy(mosaic, ((oy + r) * W + ox) * 3, r * 256 * 3, r * 256 * 3 + 256 * 3);
      process.stdout.write(`\r  ${++done}/${cols * rows}`);
    }
  }
  process.stdout.write('\n');
  const outDir = path.join(__dirname, '..', 'assets', 'terrain');
  fs.mkdirSync(outDir, { recursive: true });
  const png = encodePNG(W, H, mosaic);
  const name = MODE === 'surround' ? `surround-z${Z}` : `overview-z${Z}`, pngPath = path.join(outDir, name + '.png');
  fs.writeFileSync(pngPath, png);
  const meta = { z: Z, x0, x1, y0, y1, width: W, height: H, lon: [LON0, LON1], lat: [LAT0, LAT1], encoding: 'terrarium', generated: new Date().toISOString().slice(0, 10) };
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify(meta, null, 2));
  console.log(`wrote ${pngPath}  (${(png.length / 1048576).toFixed(2)} MB)`);
})().catch(e => { console.error('\n' + e.message); process.exit(1); });
