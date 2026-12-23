// Heights from files, decoded by hand. Terrain tiles hold a height in the red, green and blue of a picture (Terrarium:
// h = R*256 + G + B/256 - 32768). Reading them back through a canvas is not safe: Safari's fingerprinting protection adds
// noise to canvas reads (private tabs at least), and one step of red is 256 m: needles all over the mountains (owner's
// iPhone, 23 Dec 2026). So no height may ever pass through getImageData. Test: tests/exact-heights.test.js.
// These functions run on the page, in the trek films (assets/treks/) and, pasted in as text, in Terra's worker
// (src/terra.js): they may use only each other.
async function inflateBytes(parts) {
  return new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
}
// a PNG tile (8-bit RGB or RGBA, not interlaced: what the terrain host serves) -> { px: RGBA bytes, w, h }
async function pngPixels(buf) {
  const b = new Uint8Array(buf), v = new DataView(buf), idat = []; let w = 0, h = 0, n = 3;
  if (v.getUint32(0) !== 0x89504e47) throw new Error('not a PNG');
  for (let o = 8; o + 12 <= b.length;) {
    const len = v.getUint32(o), type = v.getUint32(o + 4), d = o + 8; o = d + len + 4;
    if (type === 0x49484452) { w = v.getUint32(d); h = v.getUint32(d + 4); n = b[d + 9] === 6 ? 4 : 3;   // IHDR
      if (b[d + 8] !== 8 || (b[d + 9] !== 2 && b[d + 9] !== 6) || b[d + 12]) throw new Error('a kind of PNG this cannot read'); }
    else if (type === 0x49444154) idat.push(b.subarray(d, d + len));   // IDAT
  }
  const r = await inflateBytes(idat), row = w * n; if (!w || r.length !== (row + 1) * h) throw new Error('a broken PNG');
  // undo the row filters in place: every byte was stored as its difference from a guess made of its neighbours
  for (let y = 0; y < h; y++) {
    const s = y * (row + 1) + 1, e = s + row, f = r[s - 1], up = row + 1;
    if (f === 1) for (let i = s + n; i < e; i++) r[i] += r[i - n];
    else if (f === 2) { if (y) for (let i = s; i < e; i++) r[i] += r[i - up]; }
    else if (f === 3) for (let i = s; i < e; i++) r[i] += ((i >= s + n ? r[i - n] : 0) + (y ? r[i - up] : 0)) >> 1;
    else if (f === 4) for (let i = s; i < e; i++) {
      const l = i >= s + n, a = l ? r[i - n] : 0, u = y ? r[i - up] : 0, c = l && y ? r[i - up - n] : 0, pa = Math.abs(u - c), pb = Math.abs(a - c), pc = Math.abs(a + u - c - c);
      r[i] += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
    else if (f) throw new Error('a broken PNG');
  }
  const px = new Uint8Array(w * h * 4);
  for (let y = 0, o = 0; y < h; y++) for (let x = 0, i = y * (row + 1) + 1; x < w; x++, i += n, o += 4) { px[o] = r[i]; px[o + 1] = r[i + 1]; px[o + 2] = r[i + 2]; px[o + 3] = 255; }
  return { px, w, h };
}
// the same tile as heights in metres
async function pngMetres(buf) {
  const { px, w, h } = await pngPixels(buf), out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4] * 256 + px[i * 4 + 1] + px[i * 4 + 2] / 256 - 32768;
  return out;
}
// a bundled height file (assets/terrain/*.bin, packed by tools/pack-terrain.py) -> { px: the same RGBA bytes, heights in metres, w, h }
// 'HGT1', width, height (16 bits each), step (8 bits); then, deflated, the high and the low bytes of each height's
// difference from the mean of its left and upper neighbours (the one there is on the first row and column, sea level for the first), sign in the lowest bit. All in whole steps of `step` metres
async function unpackHeights(buf) {
  const v = new DataView(buf); if (v.getUint32(0) !== 0x48475431) throw new Error('not a height file');
  const w = v.getUint16(4), h = v.getUint16(6), step = v.getUint8(8), n = w * h, d = await inflateBytes([new Uint8Array(buf, 9)]);
  if (d.length !== n * 2) throw new Error('a broken height file');
  const q = new Uint16Array(n), px = new Uint8Array(n * 4), heights = new Float32Array(n);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const z = d[i] << 8 | d[n + i], t = (q[i] = (x && y ? q[i - 1] + q[i - w] >> 1 : x ? q[i - 1] : y ? q[i - w] : 32768 / step) + (z & 1 ? -(z + 1 >> 1) : z >> 1)) * step;
    px[i * 4] = t >> 8; px[i * 4 + 1] = t; px[i * 4 + 3] = 255; heights[i] = t - 32768;
  }
  return { px, heights, w, h };
}
// a trek film's height file (assets/treks/<trek>/heights-*.bin, written by save_res in tools/trek/build.py) -> { v: whole steps, b: extra bytes, w, h }
// 'HGT2', width, height (16 bits each), planes (8 bits, 2 or 3); then, deflated, the high and the low bytes of each height's
// difference from the plane through its left, upper and upper left neighbours, sign in the lowest bit, and the extra bytes
async function unpackGrid(buf) {
  const s = new DataView(buf); if (s.getUint32(0) !== 0x48475432) throw new Error('not a film height file');
  const w = s.getUint16(4), h = s.getUint16(6), n = w * h, d = await inflateBytes([new Uint8Array(buf, 9)]);
  if (d.length !== n * s.getUint8(8)) throw new Error('a broken film height file');
  const v = new Int32Array(n);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const z = d[i] << 8 | d[n + i];
    v[i] = (y ? (x ? v[i - 1] + v[i - w] - v[i - w - 1] : v[i - w]) : x ? v[i - 1] : 0) + (z & 1 ? -(z + 1 >> 1) : z >> 1);
  }
  return { v, b: d.length > 2 * n ? d.subarray(2 * n) : null, w, h };
}
