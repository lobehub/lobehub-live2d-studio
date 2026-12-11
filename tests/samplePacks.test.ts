import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../public/sample');
const index = JSON.parse(readFileSync(join(root, 'index.json'), 'utf8')) as { samples: { base: string; hidden?: boolean; id: string; thumb?: string }[] };

describe('built-in sample packs', () => {
  it('lists several characters', () => expect(index.samples.length).toBeGreaterThanOrEqual(1));
  for (const s of index.samples.filter((x) => x.id !== 'claude')) {
    it(`${s.id}: every part file exists and the fine layers are there`, () => {
      const m = JSON.parse(readFileSync(join(root, s.base, 'manifest.json'), 'utf8')) as { parts: { file: string; id: string }[] };
      const ids = new Set(m.parts.map((p) => p.id));
      for (const p of m.parts) expect(existsSync(join(root, s.base, p.file)), p.file).toBe(true);
      for (const id of ['face', 'back_hair', 'front_hair', 'hair_side_l', 'hair_side_r', 'hair_tip_l', 'hair_tip_r', 'brow_l', 'brow_r', 'blush', 'nose_shadow', 'mouth_cavity', 'mouth_lip', 'eye_l_iris', 'eye_r_iris', 'eye_l_lashes', 'eye_r_lashes', 'arm_l', 'arm_r', 'body']) expect(ids.has(id), id).toBe(true);
      expect(existsSync(join(root, s.thumb!))).toBe(true);
    });
  }

  // what the studio lists is what people open, so those keep the raw split (layer list, redraw one layer)
  for (const s of index.samples.filter((x) => x.id !== 'claude' && !x.hidden)) {
    it(`${s.id}: keeps its split, so the layer list comes back when it is opened`, () => {
      const m = JSON.parse(readFileSync(join(root, s.base, 'manifest.json'), 'utf8')) as { split?: { layers: { file: string; id: string }[]; source: { file: string }; tier: string } };
      expect(m.split?.tier).toBe('ultra');
      expect(existsSync(join(root, s.base, m.split!.source.file))).toBe(true);
      const ids = new Set(m.split!.layers.map((l) => l.id));
      for (const id of ['back_hair', 'front_hair', 'hair_side_l', 'hair_tip_r', 'body', 'arm_l', 'arm_r', 'face', 'brow', 'eye_iris', 'mouth_a', 'skirt', 'leg_l', 'leg_r', 'headwear', 'waist_ornament']) expect(ids.has(id), id).toBe(true);
      for (const l of m.split!.layers) expect(existsSync(join(root, s.base, l.file)), l.file).toBe(true);
    });
  }
});
