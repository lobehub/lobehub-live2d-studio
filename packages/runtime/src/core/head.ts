import type { AnyPartId } from './types.ts';

const HEAD_RE = /^(back_hair|twintail_[lr]|hair_|front_hair|ahoge|cat_ear|ear_|face|blush|nose|eye_|brow_|mouth)/i;

/** parts that turn with the head (used by the head-turn deformer and the rig builder) */
export function isHeadPart(id: AnyPartId): boolean {
  return HEAD_RE.test(id);
}
