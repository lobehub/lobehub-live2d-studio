import type { Box, RawImage } from '@lobehub/live2d-runtime';

export function createImage(width: number, height: number): RawImage {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

export function cloneImage(img: RawImage): RawImage {
  return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
}

export function cropImage(img: RawImage, box: Box): RawImage {
  const out = createImage(box.w, box.h);
  for (let y = 0; y < box.h; y++) {
    const sy = y + box.y;
    if (sy < 0 || sy >= img.height) continue;
    for (let x = 0; x < box.w; x++) {
      const sx = x + box.x;
      if (sx < 0 || sx >= img.width) continue;
      const si = (sy * img.width + sx) * 4;
      const di = (y * box.w + x) * 4;
      out.data[di] = img.data[si];
      out.data[di + 1] = img.data[si + 1];
      out.data[di + 2] = img.data[si + 2];
      out.data[di + 3] = img.data[si + 3];
    }
  }
  return out;
}

/** Box-filter downscale so the longest side is <= maxDim. Returns the scale (<=1). */
export function downscale(img: RawImage, maxDim: number): { image: RawImage; scale: number } {
  const longest = Math.max(img.width, img.height);
  if (longest <= maxDim) return { image: img, scale: 1 };
  const scale = maxDim / longest;
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const out = createImage(w, h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y / h) * img.height);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) / h) * img.height));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x / w) * img.width);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) / w) * img.width));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * img.width + xx) * 4;
          const al = img.data[i + 3];
          r += img.data[i] * al;
          g += img.data[i + 1] * al;
          b += img.data[i + 2] * al;
          a += al;
          n++;
        }
      }
      const o = (y * w + x) * 4;
      if (a > 0) {
        out.data[o] = r / a;
        out.data[o + 1] = g / a;
        out.data[o + 2] = b / a;
      }
      out.data[o + 3] = a / n;
    }
  }
  return { image: out, scale };
}

export function bboxOfMask(mask: Uint8Array, width: number, height: number): Box | null {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export function clampBox(b: Box, width: number, height: number): Box {
  const x0 = Math.max(0, Math.min(width - 1, Math.round(b.x)));
  const y0 = Math.max(0, Math.min(height - 1, Math.round(b.y)));
  const x1 = Math.max(x0 + 1, Math.min(width, Math.round(b.x + b.w)));
  const y1 = Math.max(y0 + 1, Math.min(height, Math.round(b.y + b.h)));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function iou(a: Box, b: Box): number {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  return inter / (a.w * a.h + b.w * b.h - inter || 1);
}

/** Diffusion inpaint: fill `hole` pixels (alpha set to 255) from known neighbours. Known = !hole && alpha>8. */
export function inpaint(img: RawImage, hole: Uint8Array, maxIter = 400): void {
  const { width: w, height: h, data } = img;
  const known = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) known[i] = !hole[i] && data[i * 4 + 3] > 8 ? 1 : 0;
  let remaining = 0;
  for (let i = 0; i < w * h; i++) if (hole[i] && !known[i]) remaining++;
  for (let it = 0; it < maxIter && remaining > 0; it++) {
    const newly: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!hole[i] || known[i]) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            const j = yy * w + xx;
            if (!known[j]) continue;
            r += data[j * 4];
            g += data[j * 4 + 1];
            b += data[j * 4 + 2];
            n++;
          }
        }
        if (n) {
          const o = i * 4;
          data[o] = r / n;
          data[o + 1] = g / n;
          data[o + 2] = b / n;
          data[o + 3] = 255;
          newly.push(i);
        }
      }
    }
    if (!newly.length) break;
    for (const i of newly) known[i] = 1;
    remaining -= newly.length;
  }
}

/** fill `hole` with a flat colour, then soften the seam with a small blur limited to the hole + a 3px ring */
export function fillSoft(img: RawImage, hole: Uint8Array, color: [number, number, number]): void {
  const { width: w, height: h, data } = img;
  for (let i = 0; i < w * h; i++) {
    if (hole[i]) {
      data[i * 4] = color[0];
      data[i * 4 + 1] = color[1];
      data[i * 4 + 2] = color[2];
      data[i * 4 + 3] = 255;
    }
  }
  // blur only pixels inside the hole, 3 passes of a 3x3 mean using opaque neighbours
  for (let pass = 0; pass < 3; pass++) {
    const copy = new Uint8ClampedArray(data);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (!hole[i]) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const j = ((y + dy) * w + (x + dx)) * 4;
            if (copy[j + 3] < 128) continue;
            r += copy[j];
            g += copy[j + 1];
            b += copy[j + 2];
            n++;
          }
        }
        if (n) {
          data[i * 4] = r / n;
          data[i * 4 + 1] = g / n;
          data[i * 4 + 2] = b / n;
        }
      }
    }
  }
}
