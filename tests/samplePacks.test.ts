import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../public/sample');
const index = JSON.parse(readFileSync(join(root, 'index.json'), 'utf8')) as { samples: { base: string; id: string; thumb?: string }[] };

describe('built-in sample packs', () => {
  it('lists several characters', () => expect(index.samples.length).toBeGreaterThanOrEqual(4));
  for (const s of index.samples.filter((x) => x.id !== 'claude')) {
    it(`${s.id}: every part file exists and the fine layers are there`, () => {
      const m = JSON.parse(readFileSync(join(root, s.base, 'manifest.json'), 'utf8')) as { parts: { file: string; id: string }[] };
      const ids = new Set(m.parts.map((p) => p.id));
      for (const p of m.parts) expect(existsSync(join(root, s.base, p.file)), p.file).toBe(true);
      for (const id of ['face', 'back_hair', 'front_hair', 'hair_side_l', 'hair_side_r', 'hair_tip_l', 'hair_tip_r', 'brow_l', 'brow_r', 'blush', 'nose_shadow', 'mouth_cavity', 'mouth_lip', 'eye_l_iris', 'eye_r_iris', 'eye_l_lashes', 'eye_r_lashes', 'arm_l', 'arm_r', 'body']) expect(ids.has(id), id).toBe(true);
      expect(existsSync(join(root, s.thumb!))).toBe(true);
    });
  }
});

describe('ultra sample packs', () => {
  for (const s of index.samples.filter((x) => x.id.endsWith('-ultra'))) {
    it(`${s.id}: skirt, legs, headwear and the redrawn body are separate layers`, () => {
      const m = JSON.parse(readFileSync(join(root, s.base, 'manifest.json'), 'utf8')) as { parts: { id: string }[] };
      const ids = new Set(m.parts.map((p) => p.id));
      for (const id of ['skirt', 'leg_l', 'leg_r', 'headwear', 'body', 'front_hair']) expect(ids.has(id), id).toBe(true);
    });
  }
});

describe('ultra accessories', () => {
  it('headwear, ornaments and the neck bow are listed under accessories', () => {
    for (const s of index.samples.filter((x) => x.id.endsWith('-ultra'))) {
      const m = JSON.parse(readFileSync(join(root, s.base, 'manifest.json'), 'utf8')) as { parts: { group?: string; id: string }[] };
      for (const p of m.parts.filter((q) => ['headwear', 'hair_ornament', 'chest_bow', 'waist_ornament'].includes(q.id))) expect(p.group, `${s.id}/${p.id}`).toBe('accessory');
    }
  });
});
