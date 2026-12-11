import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { layoutHintOf, scaleLayoutHint } from '../src/lib/samples.ts';

/** Opening a kept split again cut its close-ups where a fresh detection landed (wrong on pale hair), so changing the tier shrank the face. */
describe('the layout a work was tuned to travels with its split', () => {
  const manifest = JSON.parse(readFileSync('public/sample/moon-pianist-ultra/manifest.json', 'utf8'));

  it('is read from a built-in pack manifest', () => {
    const hint = layoutHintOf(manifest);
    expect(hint?.canvasWidth).toBe(1664);
    expect(hint?.layout.face).toEqual(manifest.layout.face);
    expect(hint?.layout.axisX).toBe(manifest.layout.axisX);
  });

  it('is left out when the manifest has none or a partial one', () => {
    expect(layoutHintOf(null)).toBeUndefined();
    expect(layoutHintOf({ canvas: { width: 100 } })).toBeUndefined();
    expect(layoutHintOf({ canvas: { width: 100 }, layout: { face: { h: 1, w: 1, x: 0, y: 0 } } })).toBeUndefined();
  });

  it('is rescaled to the picture it is used with', () => {
    const hint = layoutHintOf(manifest)!;
    const half = scaleLayoutHint(hint, 832);
    expect(half.face).toEqual({ h: manifest.layout.face.h / 2, w: manifest.layout.face.w / 2, x: manifest.layout.face.x / 2, y: manifest.layout.face.y / 2 });
    expect(half.axisX).toBe(manifest.layout.axisX / 2);
    expect(half.neckY).toBe(manifest.layout.neckY / 2);
  });
});
