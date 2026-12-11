import type { ParamDef } from '@lobehub/live2d-runtime';

/** badge text: signed degrees for angles, signed 2-decimals for bipolar sliders, plain 2-decimals otherwise */
export function formatParam(p: Pick<ParamDef, 'min' | 'max' | 'unit'>, v: number): string {
  if (p.unit) return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}${p.unit}`;
  if (p.min < 0) return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`;
  return v.toFixed(2);
}
