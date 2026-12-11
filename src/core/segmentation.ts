import { bboxOfMask, clampBox, cropImage, createImage, downscale, fillSoft, inpaint } from './image.ts';
import type { Box, Layout, Part, PartId, RawImage } from '@lobehub/live2d-runtime';

/** order matters: index+1 is the id written into the ownership map */
export const PART_IDS: PartId[] = [
  'back_hair',
  'twintail_l',
  'twintail_r',
  'body',
  'face',
  'eye_l',
  'eye_r',
  'mouth',
  'front_hair',
];

export const PART_Z: Record<PartId, number> = {
  back_hair: 1,
  twintail_l: 2,
  twintail_r: 2,
  body: 3,
  face: 7,
  eye_l: 9,
  eye_r: 9,
  mouth: 9,
  front_hair: 11,
};

export const PART_NAMES: Record<PartId, string> = {
  back_hair: 'Back hair',
  twintail_l: 'Twintail L',
  twintail_r: 'Twintail R',
  body: 'Body',
  face: 'Face',
  eye_l: 'Eye L',
  eye_r: 'Eye R',
  mouth: 'Mouth',
  front_hair: 'Front hair',
};

/** colours used by the mask overlay in the split inspector (RGB) */
export const PART_COLORS: Record<PartId, [number, number, number]> = {
  back_hair: [120, 90, 220],
  twintail_l: [80, 160, 255],
  twintail_r: [60, 210, 230],
  body: [255, 170, 60],
  face: [255, 120, 150],
  eye_l: [70, 230, 120],
  eye_r: [150, 240, 60],
  mouth: [255, 60, 60],
  front_hair: [200, 90, 255],
};

// ---------------------------------------------------------------------------
// colour helpers
// ---------------------------------------------------------------------------

export function isSkin(r: number, g: number, b: number): boolean {
  if (r < 130) return false;
  if (!(r >= g && g > b)) return false;
  const d = r - b;
  if (d < 14 || d > 130) return false;
  const gr = g / r;
  return gr > 0.62 && gr < 0.96;
}

function hsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max / 255];
}

function isVividPink(r: number, g: number, b: number): boolean {
  const [h, s, v] = hsv(r, g, b);
  return s > 0.5 && v > 0.55 && (h > 300 || h < 10);
}

// ---------------------------------------------------------------------------
// foreground
// ---------------------------------------------------------------------------

/** foreground mask (1 = character). Uses alpha when present, otherwise flood-fills the border colour. */
export function extractForeground(img: RawImage): Uint8Array {
  const { width: w, height: h, data } = img;
  const mask = new Uint8Array(w * h);
  let transparent = 0;
  for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] < 250) transparent++;
  if (transparent > w * h * 0.02) {
    for (let i = 0; i < w * h; i++) mask[i] = data[i * 4 + 3] > 24 ? 1 : 0;
    return mask;
  }
  // opaque image: estimate background from the border (median per channel)
  const samples: number[][] = [[], [], []];
  const push = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    samples[0].push(data[i]);
    samples[1].push(data[i + 1]);
    samples[2].push(data[i + 2]);
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  const med = samples.map((s) => s.sort((a, b) => a - b)[s.length >> 1]);
  const tol = 38;
  const isBg = (i: number) => {
    const dr = data[i * 4] - med[0];
    const dg = data[i * 4 + 1] - med[1];
    const db = data[i * 4 + 2] - med[2];
    return Math.sqrt(dr * dr + dg * dg + db * db) < tol;
  };
  const bg = new Uint8Array(w * h);
  const stack: number[] = [];
  const seed = (x: number, y: number) => {
    const i = y * w + x;
    if (!bg[i] && isBg(i)) {
      bg[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    seed(x, 0);
    seed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    seed(0, y);
    seed(w - 1, y);
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    const y = (i / w) | 0;
    if (x > 0) seed(x - 1, y);
    if (x < w - 1) seed(x + 1, y);
    if (y > 0) seed(x, y - 1);
    if (y < h - 1) seed(x, y + 1);
  }
  for (let i = 0; i < w * h; i++) mask[i] = bg[i] ? 0 : 1;
  return mask;
}

// ---------------------------------------------------------------------------
// layout detection
// ---------------------------------------------------------------------------

interface Comp {
  area: number;
  box: Box;
  cx: number;
  cy: number;
}

/** connected components over `mask`; neighbourhood radius `r` (1 = 8-connected, 2 = bridges 1px gaps) */
function components(mask: Uint8Array, w: number, h: number, r: number, region?: Box): Comp[] {
  const rx0 = region ? region.x : 0;
  const ry0 = region ? region.y : 0;
  const rx1 = region ? region.x + region.w : w;
  const ry1 = region ? region.y + region.h : h;
  const seen = new Uint8Array(w * h);
  const out: Comp[] = [];
  for (let y0 = ry0; y0 < ry1; y0++) {
    for (let x0 = rx0; x0 < rx1; x0++) {
      const s = y0 * w + x0;
      if (!mask[s] || seen[s]) continue;
      const stack = [s];
      seen[s] = 1;
      let area = 0;
      let sx = 0;
      let sy = 0;
      let minX = x0;
      let maxX = x0;
      let minY = y0;
      let maxY = y0;
      while (stack.length) {
        const i = stack.pop()!;
        const x = i % w;
        const y = (i / w) | 0;
        area++;
        sx += x;
        sy += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < rx0 || yy < ry0 || xx >= rx1 || yy >= ry1) continue;
            const j = yy * w + xx;
            if (mask[j] && !seen[j]) {
              seen[j] = 1;
              stack.push(j);
            }
          }
        }
      }
      out.push({ area, box: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }, cx: sx / area, cy: sy / area });
    }
  }
  return out;
}

function padBox(b: Box, px: number, py: number): Box {
  return { x: b.x - b.w * px, y: b.y - b.h * py, w: b.w * (1 + 2 * px), h: b.h * (1 + 2 * py) };
}

function scaleBox(b: Box, k: number): Box {
  return { x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k };
}

/** Proportion-based fallback boxes for the face features. */
export function fallbackFeatureBoxes(face: Box, axisX: number): Pick<Layout, 'eyeL' | 'eyeR' | 'mouth'> {
  const ew = face.w * 0.26;
  const eh = face.h * 0.2;
  const ey = face.y + face.h * 0.5 - eh / 2;
  return {
    eyeL: { x: axisX - face.w * 0.22 - ew / 2, y: ey, w: ew, h: eh },
    eyeR: { x: axisX + face.w * 0.22 - ew / 2, y: ey, w: ew, h: eh },
    mouth: { x: axisX - face.w * 0.11, y: face.y + face.h * 0.78, w: face.w * 0.22, h: face.h * 0.1 },
  };
}

/**
 * Detect face, eyes, mouth and the neck line from a single illustration.
 * Works on a <=512px analysis copy and maps the result back to full resolution.
 */
export function detectLayout(src: RawImage, fgFull?: Uint8Array): Layout | null {
  const fullFg = fgFull ?? extractForeground(src);
  const boundsFull = bboxOfMask(fullFg, src.width, src.height);
  if (!boundsFull) return null;

  const { image: a, scale } = downscale(src, 512);
  const aw = a.width;
  const ah = a.height;
  const fg = scale === 1 ? fullFg : extractForeground(a);
  const bounds = bboxOfMask(fg, aw, ah);
  if (!bounds) return null;

  const skin = new Uint8Array(aw * ah);
  for (let i = 0; i < aw * ah; i++) {
    if (fg[i] && isSkin(a.data[i * 4], a.data[i * 4 + 1], a.data[i * 4 + 2])) skin[i] = 1;
  }
  // restrict the face search to the upper 70% of the character
  const searchBottom = bounds.y + bounds.h * 0.7;
  const search: Box = { x: 0, y: 0, w: aw, h: Math.ceil(searchBottom) };
  const comps = components(skin, aw, ah, 1, search)
    .filter((c) => c.area > aw * ah * 0.002)
    .sort((p, q) => q.area - p.area);
  const best = comps[0];
  if (!best) {
    return fallbackLayout(boundsFull);
  }

  // row widths of that component → widest row, chin cut-off
  const cb = best.box;
  const inComp = new Uint8Array(aw * ah);
  {
    // re-flood to get membership
    const stack: number[] = [];
    const start = Math.round(best.cy) * aw + Math.round(best.cx);
    let s0 = -1;
    if (skin[start]) s0 = start;
    else {
      for (let y = cb.y; y < cb.y + cb.h && s0 < 0; y++) {
        for (let x = cb.x; x < cb.x + cb.w; x++) {
          if (skin[y * aw + x]) {
            s0 = y * aw + x;
            break;
          }
        }
      }
    }
    if (s0 >= 0) {
      stack.push(s0);
      inComp[s0] = 1;
    }
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % aw;
      const y = (i / aw) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= aw || yy >= ah) continue;
          const j = yy * aw + xx;
          if (skin[j] && !inComp[j]) {
            inComp[j] = 1;
            stack.push(j);
          }
        }
      }
    }
  }
  const rowW: number[] = [];
  let maxW = 0;
  let maxRow = cb.y;
  for (let y = cb.y; y < cb.y + cb.h; y++) {
    // span (not pixel count) so eyes/mouth holes inside the face do not look like a narrowing
    let lo = -1;
    let hi = -1;
    for (let x = cb.x; x < cb.x + cb.w; x++) {
      if (inComp[y * aw + x]) {
        if (lo < 0) lo = x;
        hi = x;
      }
    }
    const span = lo < 0 ? 0 : hi - lo + 1;
    rowW[y - cb.y] = span;
    if (span > maxW) {
      maxW = span;
      maxRow = y;
    }
  }
  // chin = last row that is still at least half as wide as the widest row (the neck is narrower)
  let bottom = maxRow + 1;
  for (let y = cb.y + cb.h - 1; y > maxRow; y--) {
    if (rowW[y - cb.y] >= maxW * 0.5) {
      bottom = y + 1;
      break;
    }
  }
  let minX = aw;
  let maxX = 0;
  for (let y = cb.y; y < bottom; y++) {
    for (let x = cb.x; x < cb.x + cb.w; x++) {
      if (inComp[y * aw + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }
  const face: Box = { x: minX, y: cb.y, w: maxX - minX + 1, h: bottom - cb.y };
  const axisX = face.x + face.w / 2;

  // non-skin blobs inside the face box → eyes and mouth
  const nonSkin = new Uint8Array(aw * ah);
  for (let y = face.y; y < face.y + face.h; y++) {
    for (let x = face.x; x < face.x + face.w; x++) {
      const i = y * aw + x;
      if (fg[i] && !skin[i]) nonSkin[i] = 1;
    }
  }
  const blobs = components(nonSkin, aw, ah, 2, face).filter((c) => {
    const b = c.box;
    const touchesSide = b.x <= face.x + 1 || b.x + b.w >= face.x + face.w - 1;
    const strand = touchesSide && b.h > face.h * 0.45;
    return !strand && b.y > face.y + 1 && c.area >= Math.max(6, face.w * face.h * 0.0015);
  });
  const rel = (c: Comp) => (c.cy - face.y) / face.h;
  const eyeCands = blobs.filter((c) => rel(c) > 0.3 && rel(c) < 0.75);
  const pick = (left: boolean) =>
    eyeCands
      .filter((c) => (left ? c.cx < axisX - face.w * 0.08 : c.cx > axisX + face.w * 0.08))
      .sort((p, q) => q.area - p.area)[0];
  const eL = pick(true);
  const eR = pick(false);
  const fb = fallbackFeatureBoxes(face, axisX);
  const inFace = (b: Box): Box => {
    const x0 = Math.max(b.x, face.x);
    const y0 = Math.max(b.y, face.y);
    const x1 = Math.min(b.x + b.w, face.x + face.w);
    const y1 = Math.min(b.y + b.h, face.y + face.h);
    return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  };
  const eyeBox = (c: Comp | undefined, fallback: Box) => (c ? inFace(padBox(c.box, 0.12, 0.2)) : fallback);
  const mouthC = blobs
    .filter((c) => rel(c) > 0.7 && Math.abs(c.cx - axisX) < face.w * 0.25)
    .sort((p, q) => q.area - p.area)[0];
  const eyeLb = eyeBox(eL, fb.eyeL);
  const eyeRb = eyeBox(eR, fb.eyeR);
  // keep the pair level: if only one side was found, mirror its size
  const layout: Layout = {
    bounds: scaleBox(bounds, 1 / scale),
    axisX: axisX / scale,
    face: scaleBox(face, 1 / scale),
    eyeL: scaleBox(eyeLb, 1 / scale),
    eyeR: scaleBox(eyeRb, 1 / scale),
    mouth: scaleBox(mouthC ? inFace(padBox(mouthC.box, 0.25, 0.6)) : fb.mouth, 1 / scale),
    neckY: (face.y + face.h) / scale,
  };
  return sanitizeLayout(layout, src.width, src.height);
}

function fallbackLayout(bounds: Box): Layout {
  const axisX = bounds.x + bounds.w / 2;
  const fw = bounds.w * 0.42;
  const face: Box = { x: axisX - fw / 2, y: bounds.y + bounds.h * 0.08, w: fw, h: bounds.h * 0.2 };
  return { bounds, axisX, face, ...fallbackFeatureBoxes(face, axisX), neckY: face.y + face.h };
}

/** make sure every box is inside the image and has positive size */
export function sanitizeLayout(l: Layout, width: number, height: number): Layout {
  const cb = (b: Box) => clampBox(b, width, height);
  return {
    bounds: cb(l.bounds),
    axisX: l.axisX,
    face: cb(l.face),
    eyeL: cb(l.eyeL),
    eyeR: cb(l.eyeR),
    mouth: cb(l.mouth),
    neckY: Math.max(1, Math.min(height - 1, Math.round(l.neckY))),
  };
}

// ---------------------------------------------------------------------------
// part building
// ---------------------------------------------------------------------------

export interface SplitResult {
  parts: Part[];
  /** per-pixel part index+1 (0 = background) */
  owner: Uint8Array;
  width: number;
  height: number;
  layout: Layout;
}

const inBox = (b: Box, x: number, y: number) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;

function smooth(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Split an illustration into parts from a (possibly hand-adjusted) layout. */
export function buildParts(img: RawImage, layoutIn: Layout): SplitResult {
  const { width: W, height: H, data } = img;
  const layout = sanitizeLayout(layoutIn, W, H);
  const fg = extractForeground(img);
  const { face, eyeL, eyeR, mouth, axisX, neckY } = layout;
  const fw = face.w;
  const fh = face.h;
  const chinExtra = Math.round(fh * 0.12);

  const px = (x: number, y: number): [number, number, number] => {
    const o = (y * W + x) * 4;
    return [data[o], data[o + 1], data[o + 2]];
  };

  // hair colour: non-skin pixels at the top of the head
  let hr = 0;
  let hg = 0;
  let hb = 0;
  let hn = 0;
  for (let y = layout.bounds.y; y < Math.min(H, face.y + fh * 0.2); y++) {
    for (let x = Math.max(0, face.x - fw * 0.4); x < Math.min(W, face.x + fw * 1.4); x++) {
      const i = y * W + x;
      if (!fg[i]) continue;
      const [r, g, b] = px(x, y);
      if (isSkin(r, g, b)) continue;
      hr += r;
      hg += g;
      hb += b;
      hn++;
    }
  }
  const hair = hn > 20 ? [hr / hn, hg / hn, hb / hn] : null;
  const hairlike = (r: number, g: number, b: number) => {
    if (isSkin(r, g, b)) return false;
    if (isVividPink(r, g, b)) return true;
    if (!hair) return true;
    const dr = r - hair[0];
    const dg = g - hair[1];
    const db = b - hair[2];
    return Math.sqrt(dr * dr + dg * dg + db * db) < 40 || (r + g + b) / 3 < 55;
  };

  // per-column fringe line inside the face box: first run of >=4 skin pixels from the top
  const fringe = new Int32Array(W).fill(neckY);
  for (let x = face.x; x < face.x + fw; x++) {
    let run = 0;
    for (let y = face.y; y < neckY; y++) {
      const i = y * W + x;
      const [r, g, b] = px(x, y);
      if (fg[i] && isSkin(r, g, b)) {
        run++;
        if (run >= 4) {
          fringe[x] = y - 3;
          break;
        }
      } else run = 0;
    }
  }

  const owner = new Uint8Array(W * H);
  const tailCand = new Uint8Array(W * H);
  const idx = (id: PartId) => PART_IDS.indexOf(id) + 1;
  const earMargin = Math.round(fw * 0.08);
  const spanX0 = face.x - fw * 0.2;
  const spanX1 = face.x + fw * 1.2;
  // half width of the head (face + side hair) measured at eye level; beyond it hair counts as twintail
  const halves = [0.3, 0.5, 0.7].map((f) => {
    const y = Math.min(H - 1, Math.round(face.y + fh * f));
    let r = Math.round(axisX);
    while (r < W - 1 && fg[y * W + r]) r++;
    let l = Math.round(axisX);
    while (l > 0 && fg[y * W + l]) l--;
    return Math.min(r - axisX, axisX - l);
  });
  halves.sort((a, b) => a - b);
  const tailDist = Math.max(fw * 0.55, Math.min(fw * 0.9, halves[1] + 3));
  const tailTop = face.y + fh * 0.1;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!fg[i]) continue;
      const [r, g, b] = px(x, y);
      const skinPx = isSkin(r, g, b);
      const inFaceCols = x >= face.x && x < face.x + fw;
      const aboveFringe = inFaceCols && y < fringe[x] && !skinPx;
      let id: PartId;

      if (inBox(eyeL, x, y) && !aboveFringe) id = 'eye_l';
      else if (inBox(eyeR, x, y) && !aboveFringe) id = 'eye_r';
      else if (inBox(mouth, x, y) && !aboveFringe) id = 'mouth';
      else if (y < neckY + chinExtra && inFaceCols && y >= face.y && !aboveFringe && (y < neckY || skinPx)) {
        id = 'face';
      } else if (y < neckY && skinPx && x >= face.x - earMargin && x < face.x + fw + earMargin) {
        id = 'face';
      } else if (y < neckY) {
        // hair family above the chin line
        const side = x < axisX ? 'twintail_l' : 'twintail_r';
        if (Math.abs(x - axisX) > tailDist && y >= tailTop) id = side;
        else if (x >= spanX0 && x < spanX1 && y < neckY) id = 'front_hair';
        else id = 'back_hair';
      } else {
        // below the neck line
        const side = x < axisX ? 'twintail_l' : 'twintail_r';
        if (Math.abs(x - axisX) > tailDist && !skinPx && hairlike(r, g, b)) {
          // only becomes a twintail if connected to the hair above (see flood below)
          tailCand[i] = 1;
          id = side === 'twintail_l' ? 'body' : 'body';
        } else id = 'body';
      }
      owner[i] = idx(id);
    }
  }
  {
    const kl = idx('twintail_l');
    const kr = idx('twintail_r');
    const queue: number[] = [];
    for (let i = 0; i < W * H; i++) if (owner[i] === kl || owner[i] === kr) queue.push(i);
    while (queue.length) {
      const i = queue.pop()!;
      const x = i % W;
      const y = (i / W) | 0;
      const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
      for (const j of nb) {
        if (j >= 0 && tailCand[j]) {
          tailCand[j] = 0;
          owner[j] = (j % W) < axisX ? kl : kr;
          queue.push(j);
        }
      }
    }
  }

  // ---- assemble layers -----------------------------------------------------
  const parts: Part[] = [];
  const make = (id: PartId, hole: Uint8Array | null, feather?: Box, solid?: [number, number, number]) => {
    const k = idx(id);
    const union = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) union[i] = owner[i] === k || (hole && hole[i] && fg[i]) ? 1 : 0;
    const box = bboxOfMask(union, W, H);
    if (!box) return;
    const layer = createImage(box.w, box.h);
    const holeCrop = new Uint8Array(box.w * box.h);
    for (let y = 0; y < box.h; y++) {
      for (let x = 0; x < box.w; x++) {
        const si = (y + box.y) * W + (x + box.x);
        const di = y * box.w + x;
        if (owner[si] === k) {
          layer.data.set(data.subarray(si * 4, si * 4 + 4), di * 4);
        } else if (hole && hole[si] && fg[si]) {
          holeCrop[di] = 1;
        }
      }
    }
    if (hole && solid) fillSoft(layer, holeCrop, solid);
    else if (hole) inpaint(layer, holeCrop);
    if (feather) {
      const m = Math.max(2, Math.min(feather.w, feather.h) * 0.22);
      for (let y = 0; y < box.h; y++) {
        for (let x = 0; x < box.w; x++) {
          const gx = x + box.x;
          const gy = y + box.y;
          const d = Math.min(gx - feather.x, feather.x + feather.w - 1 - gx, gy - feather.y, feather.y + feather.h - 1 - gy);
          const o = (y * box.w + x) * 4 + 3;
          layer.data[o] = layer.data[o] * smooth(d / m);
        }
      }
    }
    parts.push({ id, name: PART_NAMES[id], image: layer, x: box.x, y: box.y, z: PART_Z[id] });
  };

  const holeOf = (pred: (i: number, x: number, y: number) => boolean) => {
    const m = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (pred(y * W + x, x, y)) m[y * W + x] = 1;
    return m;
  };
  const kEyeL = idx('eye_l');
  const kEyeR = idx('eye_r');
  const kMouth = idx('mouth');
  const kFace = idx('face');
  const kFront = idx('front_hair');
  const kBack = idx('back_hair');

  // face base: eyes/mouth removed, hair-covered parts filled with skin
  const faceHole = holeOf((i, x, y) => {
    const o = owner[i];
    if (o === kEyeL || o === kEyeR || o === kMouth) return true;
    return o === kFront && x >= face.x && x < face.x + fw && y >= face.y && y < neckY;
  });
  // back hair: everything of the head silhouette that is in front of it
  const backHole = holeOf((i, _x, y) => {
    const o = owner[i];
    return o !== kBack && o !== 0 && y < neckY + chinExtra && (o === kFace || o === kFront || o === kEyeL || o === kEyeR || o === kMouth);
  });
  // body: neck area hidden by the chin
  const bodyHole = holeOf(
    (i, x, y) => owner[i] === kFace && y > neckY - fh * 0.2 && Math.abs(x - axisX) < fw * 0.4,
  );

  // flat skin tone for the hidden parts of the face base (median of visible skin pixels)
  const skinSamples: number[][] = [[], [], []];
  for (let y = face.y; y < Math.min(H, neckY); y += 2) {
    for (let x = face.x; x < face.x + fw; x += 2) {
      const i = y * W + x;
      if (owner[i] !== kFace) continue;
      const [r, g, b] = px(x, y);
      if (!isSkin(r, g, b)) continue;
      skinSamples[0].push(r);
      skinSamples[1].push(g);
      skinSamples[2].push(b);
    }
  }
  const med = (a: number[]) => (a.length ? a.sort((p, q) => p - q)[a.length >> 1] : 235);
  const skinColor: [number, number, number] = [med(skinSamples[0]), med(skinSamples[1]), med(skinSamples[2])];

  for (const id of PART_IDS) {
    if (id === 'face') make(id, faceHole, undefined, skinColor);
    else if (id === 'back_hair') make(id, backHole);
    else if (id === 'body') make(id, bodyHole);
    else if (id === 'eye_l') make(id, null, eyeL);
    else if (id === 'eye_r') make(id, null, eyeR);
    else if (id === 'mouth') make(id, null, mouth);
    else make(id, null);
  }
  return { parts, owner, width: W, height: H, layout };
}

/** Run the full local pipeline: foreground → layout → parts. */
export function autoSplit(img: RawImage): SplitResult | null {
  const layout = detectLayout(img);
  if (!layout) return null;
  return buildParts(img, layout);
}

/** Render the ownership map as a translucent colour overlay (RGBA image) for the inspector. */
export function ownershipOverlay(owner: Uint8Array, width: number, height: number): RawImage {
  const out = createImage(width, height);
  for (let i = 0; i < width * height; i++) {
    const k = owner[i];
    if (!k) continue;
    const c = PART_COLORS[PART_IDS[k - 1]];
    out.data[i * 4] = c[0];
    out.data[i * 4 + 1] = c[1];
    out.data[i * 4 + 2] = c[2];
    out.data[i * 4 + 3] = 150;
  }
  return out;
}

export { cropImage };
