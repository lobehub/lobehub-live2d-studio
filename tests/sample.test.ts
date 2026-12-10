import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { buildRig } from '../src/core/rig.ts';
import { PART_IDS, autoSplit } from '../src/core/segmentation.ts';

describe('built-in sample illustration (public/sample/sample-character.png)', () => {
  const png = PNG.sync.read(readFileSync(new URL('../public/sample/sample-character.png', import.meta.url)));
  const img = { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) };
  const split = autoSplit(img)!;

  it('is split fully automatically into all nine parts', () => {
    expect(split.parts.map((p) => p.id).sort()).toEqual([...PART_IDS].sort());
  });
  it('places eyes inside the face and the mouth below the eyes', () => {
    const { face, eyeL, eyeR, mouth } = split.layout;
    for (const e of [eyeL, eyeR]) {
      expect(e.x).toBeGreaterThanOrEqual(face.x);
      expect(e.y).toBeGreaterThan(face.y);
      expect(e.y + e.h).toBeLessThan(face.y + face.h);
    }
    expect(mouth.y).toBeGreaterThan(eyeL.y + eyeL.h);
  });
  it('builds a rig with meshes for every part', () => {
    const rig = buildRig(split.parts, split.layout, { width: img.width, height: img.height });
    expect(rig.parts).toHaveLength(9);
    expect(rig.parts.reduce((n, p) => n + p.mesh.triangles.length / 3, 0)).toBeGreaterThan(500);
  });
});
