import { describe, expect, it } from 'vitest';
import { iou } from '../src/core/image.ts';
import { PART_IDS, autoSplit, buildParts, detectLayout, extractForeground, fallbackFeatureBoxes, isSkin } from '../src/core/segmentation.ts';
import { SYN, syntheticCharacter } from './fixtures.ts';

describe('foreground extraction', () => {
  it('uses alpha when the image is transparent', () => {
    const img = syntheticCharacter();
    const fg = extractForeground(img);
    const count = fg.reduce((a, b) => a + b, 0);
    expect(count).toBeGreaterThan(40000);
    expect(fg[0]).toBe(0);
    expect(fg[(170 * SYN.width) + 200]).toBe(1);
  });
  it('flood-fills a flat opaque background', () => {
    const img = syntheticCharacter({ background: [250, 250, 250] });
    const fg = extractForeground(img);
    expect(fg[0]).toBe(0);
    expect(fg[(170 * SYN.width) + 200]).toBe(1);
    expect(fg[(300 * SYN.width) + 5]).toBe(0);
  });
});

describe('skin classifier', () => {
  it('accepts skin tones and rejects hair / pink fabric / white', () => {
    expect(isSkin(246, 217, 202)).toBe(true);
    expect(isSkin(35, 28, 43)).toBe(false);
    expect(isSkin(233, 169, 190)).toBe(false);
    expect(isSkin(255, 255, 255)).toBe(false);
  });
});

describe('layout detection', () => {
  const img = syntheticCharacter();
  const layout = detectLayout(img)!;
  it('finds the face box', () => {
    const truth = { x: 140, y: 100, w: 120, h: 140 };
    expect(layout).not.toBeNull();
    expect(iou(layout.face, truth)).toBeGreaterThan(0.55);
    expect(Math.abs(layout.axisX - SYN.axis)).toBeLessThan(8);
  });
  it('finds both eyes left/right of the axis and the mouth below them', () => {
    expect(layout.eyeL.x + layout.eyeL.w / 2).toBeLessThan(layout.axisX);
    expect(layout.eyeR.x + layout.eyeR.w / 2).toBeGreaterThan(layout.axisX);
    expect(Math.abs(layout.eyeL.y + layout.eyeL.h / 2 - SYN.eyeL.cy)).toBeLessThan(14);
    expect(layout.mouth.y).toBeGreaterThan(layout.eyeL.y + layout.eyeL.h);
    expect(Math.abs(layout.mouth.x + layout.mouth.w / 2 - SYN.mouth.cx)).toBeLessThan(10);
  });
  it('falls back to proportions when there is no skin', () => {
    const f = fallbackFeatureBoxes({ x: 100, y: 100, w: 100, h: 120 }, 150);
    expect(f.eyeL.x).toBeLessThan(f.eyeR.x);
    expect(f.mouth.y).toBeGreaterThan(f.eyeL.y);
  });
});

describe('part building', () => {
  const img = syntheticCharacter();
  const res = autoSplit(img)!;
  const by = new Map(res.parts.map((p) => [p.id, p]));

  it('produces the nine expected parts, each non-empty', () => {
    expect(res.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort());
    for (const p of res.parts) {
      let opaque = 0;
      for (let i = 3; i < p.image.data.length; i += 4) if (p.image.data[i] > 16) opaque++;
      expect(opaque, p.id).toBeGreaterThan(30);
    }
  });
  it('assigns every foreground pixel to exactly one part (exclusive ownership)', () => {
    const fg = extractForeground(img);
    let unowned = 0;
    for (let i = 0; i < fg.length; i++) if (fg[i] && !res.owner[i]) unowned++;
    expect(unowned).toBe(0);
  });
  it('puts eyes, mouth, face, twintails in the right places', () => {
    const eyeL = by.get('eye_l')!;
    const eyeR = by.get('eye_r')!;
    expect(eyeL.x + eyeL.image.width / 2).toBeLessThan(res.layout.axisX);
    expect(eyeR.x + eyeR.image.width / 2).toBeGreaterThan(res.layout.axisX);
    const tl = by.get('twintail_l')!;
    const tr = by.get('twintail_r')!;
    expect(tl.x + tl.image.width).toBeLessThan(res.layout.axisX - 40);
    expect(tr.x).toBeGreaterThan(res.layout.axisX + 40);
    expect(by.get('front_hair')!.z).toBeGreaterThan(by.get('face')!.z);
    expect(by.get('body')!.z).toBeLessThan(by.get('face')!.z);
  });
  it('removes the eyes from the face base and fills the hole with skin', () => {
    const face = by.get('face')!;
    const px = SYN.eyeL.cx - face.x;
    const py = SYN.eyeL.cy - face.y;
    const i = (py * face.image.width + px) * 4;
    expect(face.image.data[i + 3]).toBe(255);
    // skin-like (not the red iris or white sclera)
    expect(isSkin(face.image.data[i], face.image.data[i + 1], face.image.data[i + 2])).toBe(true);
  });
  it('feathers the eye part edges so it blends into the face', () => {
    const eye = by.get('eye_l')!;
    const edge = (0 * eye.image.width + 0) * 4 + 3;
    const centre = (Math.floor(eye.image.height / 2) * eye.image.width + Math.floor(eye.image.width / 2)) * 4 + 3;
    expect(eye.image.data[edge]).toBeLessThan(eye.image.data[centre] + 1);
  });
  it('rebuilds with a hand-adjusted layout (manual fine-tuning)', () => {
    const moved = buildParts(img, { ...res.layout, eyeL: { ...res.layout.eyeL, x: res.layout.eyeL.x - 6, w: res.layout.eyeL.w + 6 } });
    expect(moved.parts.find((p) => p.id === 'eye_l')!.image.width).toBeGreaterThan(by.get('eye_l')!.image.width - 1);
  });
  it('works for an opaque image with a flat background colour', () => {
    const r = autoSplit(syntheticCharacter({ background: [240, 240, 240] }))!;
    expect(r.parts.length).toBe(9);
  });
});
