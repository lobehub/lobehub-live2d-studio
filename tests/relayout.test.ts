import { describe, expect, it } from 'vitest';

import type { Layout, Part, RawImage } from '@lobehub/live2d-runtime';
import { relayoutPlan } from '../src/ui/model.ts';

const img = (w: number, h: number): RawImage => ({ data: new Uint8ClampedArray(w * h * 4), height: h, width: w });
const box = { h: 10, w: 10, x: 0, y: 0 };
const layout = (axisX: number): Layout => ({ axisX, bounds: box, eyeL: box, eyeR: box, face: box, mouth: box, neckY: 5 });
const parts = ['face', 'back_hair', 'eye_l_iris'].map((id, i) => ({ id, image: img(4, 4), name: id, x: i, y: i, z: i }) as Part);

describe('moving the face, eye and mouth boxes', () => {
  it('keeps the part pictures of a layered model and only changes its layout', () => {
    const plan = relayoutPlan({ mode: 'layered', notes: ['n'], owner: null, parts, source: img(8, 8) }, layout(7));
    expect(plan.parts).toBe(parts);
    expect(plan.parts.map((p) => p.image)).toEqual(parts.map((p) => p.image));
    expect(plan.layout.axisX).toBe(7);
    expect(plan.mode).toBe('layered');
    expect(plan.notes).toEqual(['n']);
  });
});
