// A browser that, like Safari, changes what a page reads back from a canvas (WebKit, CanvasNoiseInjection.cpp).
// Runs in the page before its own scripts (addInitScript): spoils the page's canvases, and puts the same code in front of every worker's
module.exports = () => {
  const noise = () => {
    const spoil = (P) => { if (!P) return; const o = P.prototype.getImageData; P.prototype.getImageData = function (...a) { const im = o.apply(this, a), d = im.data; self.__reads = (self.__reads || 0) + 1;
      // as WebKit does: the step (up to 3) is a hash of the pixel's own colour, the same step for all its channels
      for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { let h = Math.imul(d[i] + 256 * d[i + 1] + 65536 * d[i + 2] + 77, 2654435761) >>> 0; const n = (h >>> 8) % 7 - 3; for (let k = 0; k < 4; k++) d[i + k] = d[i + k] + n; }
      return im; }; };
    spoil(self.CanvasRenderingContext2D); spoil(self.OffscreenCanvasRenderingContext2D);
  };
  noise();
  const B = window.Blob, src = '(' + noise + ')();\n'; window.Blob = class extends B { constructor(parts, o) { super(o && /javascript/.test(o.type) ? [src, ...parts] : parts, o); } };
};
