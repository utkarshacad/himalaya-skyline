// Film finish for the title cards, run inside the browser (canvas) so the tool needs nothing but Node and Playwright.
// Takes the three renders of a card (scene, mask = the window's glass in white, text on transparent) and makes one
// photographic frame: cabin and frame far out of focus, the view sharp, halation on the bright parts, a warm grade with
// teal shadows, a faint lens fringe, a vignette and fine grain. Returns a JPEG data URL.
module.exports = async function film({ scene, mask, text, warm = .02, blur = 13, seed = 1, quality = .86 }) {
  const W = 1200, H = 630, N = W * H;
  const img = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const cv = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const draw = (src, f = 'none') => { const c = cv(), x = c.getContext('2d'); x.filter = f; x.drawImage(src, 0, 0); return x.getImageData(0, 0, W, H).data; };
  const fromF = (F) => { const c = cv(), x = c.getContext('2d'), d = x.createImageData(W, H);
    for (let i = 0; i < N; i++) { d.data[i * 4] = F[i * 3] * 255; d.data[i * 4 + 1] = F[i * 3 + 1] * 255; d.data[i * 4 + 2] = F[i * 3 + 2] * 255; d.data[i * 4 + 3] = 255; }
    x.putImageData(d, 0, 0); return c; };
  const [S, M, T] = await Promise.all([img(scene), img(mask), img(text)]);
  // depth of field: shrink the glass mask a little and feather it, so the blurred frame spills over the view's edge
  let m = draw(M, 'blur(10px)'); const mc = cv(), mx = mc.getContext('2d'), md = mx.createImageData(W, H);
  for (let i = 0; i < N; i++) { const v = m[i * 4] > 214 ? 255 : 0; md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = v; md.data[i * 4 + 3] = 255; }
  mx.putImageData(md, 0, 0); m = draw(mc, 'blur(7px)');
  const sv = draw(S, 'blur(.7px)'), sb = draw(S, `blur(${blur}px)`);
  const I = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const a = m[i * 4] / 255; for (let c = 0; c < 3; c++) I[i * 3 + c] = (sv[i * 4 + c] * a + sb[i * 4 + c] * (1 - a)) / 255; }
  // halation: the bright parts bleed a warm red glow; then a soft overall bloom
  const hiF = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const L = (I[i * 3] + I[i * 3 + 1] + I[i * 3 + 2]) / 3, h = Math.min(1, Math.max(0, (L - .62) / .38)); for (let c = 0; c < 3; c++) hiF[i * 3 + c] = I[i * 3 + c] * h; }
  const hal = draw(fromF(hiF), 'blur(22px)'), tint = [1, .42, .25];
  for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) I[i * 3 + c] = 1 - (1 - I[i * 3 + c]) * (1 - hal[i * 4 + c] / 255 * tint[c] * .55);
  const bl = draw(fromF(I), 'blur(40px)');
  for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) I[i * 3 + c] = 1 - (1 - I[i * 3 + c]) * (1 - bl[i * 4 + c] / 255 * .12);
  // the lettering belongs to the frame: softened a touch, with a faint glow of its own
  const ts = draw(T, 'blur(.45px)'), tg = draw(T, 'blur(6px)');
  for (let i = 0; i < N; i++) { const a = ts[i * 4 + 3] / 255, g = tg[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c++) { let v = I[i * 3 + c] * (1 - a) + ts[i * 4 + c] / 255 * a; I[i * 3 + c] = 1 - (1 - v) * (1 - tg[i * 4 + c] / 255 * g * .15); } }
  // grade: teal shadows, warm highlights, slightly muted colour, soft contrast, lifted (matte) blacks
  const sh = [-.02, .025, .04], hl = [.04 + warm, .015 + warm * .4, -.03];
  for (let i = 0; i < N; i++) { const p = i * 3, L = (I[p] + I[p + 1] + I[p + 2]) / 3;
    let r = I[p] + (1 - L) ** 2 * sh[0] + L * L * hl[0], g = I[p + 1] + (1 - L) ** 2 * sh[1] + L * L * hl[1], b = I[p + 2] + (1 - L) ** 2 * sh[2] + L * L * hl[2];
    const gr = (r + g + b) / 3; r = gr + (r - gr) * .88; g = gr + (g - gr) * .88; b = gr + (b - gr) * .88;
    I[p] = .045 + (.5 + (r - .5) * 1.06) * .94; I[p + 1] = .045 + (.5 + (g - .5) * 1.06) * .94; I[p + 2] = .045 + (.5 + (b - .5) * 1.06) * .94; }
  // grain field: seeded, so the same card renders the same way every time
  let s = seed >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const gc = cv(), gx = gc.getContext('2d'), gd = gx.createImageData(W, H);
  for (let i = 0; i < N; i++) { const n = Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2831853 * rnd()); const v = Math.max(0, Math.min(255, 128 + n * 60)); gd.data[i * 4] = gd.data[i * 4 + 1] = gd.data[i * 4 + 2] = v; gd.data[i * 4 + 3] = 255; }
  gx.putImageData(gd, 0, 0); const G = draw(gc, 'blur(.55px)');
  // lens fringe toward the corners, vignette, grain (strongest in the mid tones)
  const out = cv(), ox = out.getContext('2d'), od = ox.createImageData(W, H), cx = W / 2, cy = H / 2;
  const at = (c, x, y) => { x = Math.max(0, Math.min(W - 1, x)); y = Math.max(0, Math.min(H - 1, y)); const x0 = x | 0, y0 = y | 0, x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), fx = x - x0, fy = y - y0;
    return (I[(y0 * W + x0) * 3 + c] * (1 - fx) + I[(y0 * W + x1) * 3 + c] * fx) * (1 - fy) + (I[(y1 * W + x0) * 3 + c] * (1 - fx) + I[(y1 * W + x1) * 3 + c] * fx) * fy; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, r = at(0, cx + (x - cx) / 1.0025, cy + (y - cy) / 1.0025), g = I[i * 3 + 1], b = at(2, cx + (x - cx) / .9975, cy + (y - cy) / .9975);
    const rr = Math.sqrt(((x - cx) / cx) ** 2 * .8 + ((y - cy) / cy) ** 2 * .6), v = 1 - .38 * Math.max(0, Math.min(1, rr - .35)) ** 1.6;
    const L = (r + g + b) / 3 * v, amt = .055 * Math.max(.35, Math.min(1, 1 - Math.abs(L - .45) * 1.2)), n = (G[i * 4] / 255 - .5) * 3.8 * amt;
    od.data[i * 4] = Math.max(0, Math.min(255, (r * v + n) * 255)); od.data[i * 4 + 1] = Math.max(0, Math.min(255, (g * v + n) * 255));
    od.data[i * 4 + 2] = Math.max(0, Math.min(255, (b * v + n) * 255)); od.data[i * 4 + 3] = 255;
  }
  ox.putImageData(od, 0, 0);
  return out.toDataURL('image/jpeg', quality);
};
