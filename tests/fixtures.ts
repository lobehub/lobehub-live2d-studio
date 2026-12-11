import type { RawImage } from '@lobehub/live2d-runtime';
import { createImage } from '../src/core/image.ts';

type RGB = [number, number, number];

function fill(img: RawImage, shape: (x: number, y: number) => boolean, c: RGB, a = 255) {
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (shape(x, y)) {
        const i = (y * img.width + x) * 4;
        img.data[i] = c[0];
        img.data[i + 1] = c[1];
        img.data[i + 2] = c[2];
        img.data[i + 3] = a;
      }
    }
  }
}

const ell = (cx: number, cy: number, rx: number, ry: number) => (x: number, y: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const rect = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number) => x >= x0 && x < x1 && y >= y0 && y < y1;

export const SYN = {
  width: 400,
  height: 600,
  axis: 200,
  face: { cx: 200, cy: 170, rx: 60, ry: 70 },
  eyeL: { cx: 172, cy: 175 },
  eyeR: { cx: 228, cy: 175 },
  mouth: { cx: 200, cy: 218 },
};

/** a synthetic transparent-background character: hair, skin face, eyes, mouth, body, twin tails */
export function syntheticCharacter(opts: { background?: RGB } = {}): RawImage {
  const img = createImage(SYN.width, SYN.height);
  const hair: RGB = [35, 28, 43];
  const skin: RGB = [246, 217, 202];
  // twintails (outside of the head)
  fill(img, rect(40, 120, 90, 420), hair);
  fill(img, rect(310, 120, 360, 420), hair);
  fill(img, rect(60, 140, 66, 400), [255, 95, 168]);
  // back hair
  fill(img, ell(200, 160, 95, 105), hair);
  // body
  fill(img, rect(172, 236, 228, 270), skin); // neck
  fill(img, rect(120, 262, 280, 420), [233, 169, 190]);
  fill(img, rect(130, 420, 270, 560), [74, 63, 90]);
  // face
  fill(img, ell(SYN.face.cx, SYN.face.cy, SYN.face.rx, SYN.face.ry), skin);
  // eyes: white + iris
  for (const e of [SYN.eyeL, SYN.eyeR]) {
    fill(img, ell(e.cx, e.cy, 18, 12), [255, 255, 255]);
    fill(img, ell(e.cx, e.cy, 9, 11), [214, 50, 93]);
    fill(img, ell(e.cx, e.cy - 14, 17, 3), [30, 24, 34]);
  }
  // mouth
  fill(img, ell(SYN.mouth.cx, SYN.mouth.cy, 12, 5), [192, 86, 106]);
  // bangs
  fill(img, (x, y) => ell(200, 140, 62, 52)(x, y) && y < 128, hair);
  fill(img, rect(140, 100, 260, 128), hair);
  if (opts.background) {
    const bg = opts.background;
    for (let i = 0; i < img.width * img.height; i++) {
      if (img.data[i * 4 + 3] < 255) {
        img.data[i * 4] = bg[0];
        img.data[i * 4 + 1] = bg[1];
        img.data[i * 4 + 2] = bg[2];
        img.data[i * 4 + 3] = 255;
      }
    }
  }
  return img;
}
